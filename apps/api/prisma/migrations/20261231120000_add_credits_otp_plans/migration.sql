-- Credit billing, phone OTP accounts, plan credits and payment duration.
--
-- Hand-written to preserve the hand-managed partial/trgm indexes that Prisma
-- cannot express (subscriptions_one_active_per_user,
-- jobs_retention_created_at_idx, the pg_trgm GIN indexes). This migration does
-- not touch those indexes, tables' existing columns or constraints beyond the
-- statements below.

-- CreateEnum
ALTER TYPE "AuthTokenPurpose" ADD VALUE 'OTP_LOGIN';

-- AlterTable users: phone-only accounts (OTP login) have no password.
ALTER TABLE "users" ADD COLUMN "phone" VARCHAR(20);
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- AlterTable auth_tokens: failed OTP verification attempts.
ALTER TABLE "auth_tokens" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;

-- AlterTable plans: monthly credit allowance (0 = legacy count-based plan).
ALTER TABLE "plans" ADD COLUMN "monthly_credits" INTEGER NOT NULL DEFAULT 0;

-- Backfill the seeded plans so existing databases match seed.sql.
UPDATE "plans" SET "monthly_credits" = 2000 WHERE "id" = 'free';
UPDATE "plans" SET "monthly_credits" = 20000 WHERE "id" = 'pro';

-- AlterTable payments: purchased duration in months (1, 6 or 12).
ALTER TABLE "payments" ADD COLUMN "duration_months" INTEGER NOT NULL DEFAULT 1;

-- AlterTable usage_ledger: credit formula audit fields + idempotency.
-- job_id stops being unique (a signal-finder job writes one row per symbol)
-- and becomes a plain index.
ALTER TABLE "usage_ledger"
  ADD COLUMN "feature_id" VARCHAR(64),
  ADD COLUMN "complexity_level" INTEGER,
  ADD COLUMN "time_score" DOUBLE PRECISION,
  ADD COLUMN "base_credits" INTEGER,
  ADD COLUMN "elapsed_ms" INTEGER,
  ADD COLUMN "time_multiplier" DOUBLE PRECISION,
  ADD COLUMN "credits_charged" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "idempotency_key" VARCHAR(128);

DROP INDEX "usage_ledger_job_id_key";
CREATE INDEX "usage_ledger_job_id_idx" ON "usage_ledger"("job_id");
CREATE UNIQUE INDEX "usage_ledger_idempotency_key_key" ON "usage_ledger"("idempotency_key");

-- Backfills for rows written before credit billing existed.
UPDATE "usage_ledger"
SET "idempotency_key" = 'job:' || "job_id"::text
WHERE "job_id" IS NOT NULL AND "idempotency_key" IS NULL;

UPDATE "usage_ledger"
SET "credits_charged" = "cost_units"
WHERE "credits_charged" = 0;

-- Trader plans (same values as prisma/seed.sql) so existing databases match.
INSERT INTO "plans" (
  "id",
  "name",
  "monthly_job_quota",
  "daily_job_quota",
  "max_candles",
  "max_concurrent_jobs",
  "allowed_analyses",
  "allowed_methods",
  "monthly_credits",
  "price_toman",
  "currency",
  "is_active"
)
VALUES
  (
    'trader_starter',
    'تریدر تازه‌کار',
    500,
    50,
    5000,
    5,
    ARRAY['technical', 'fundamental', 'candle', 'indicator'],
    ARRAY['ml', 'dl'],
    20000,
    1470000,
    'IRT',
    true
  ),
  (
    'trader_base',
    'تریدر مبنا',
    500,
    100,
    5000,
    5,
    ARRAY['technical', 'fundamental', 'candle', 'indicator'],
    ARRAY['ml', 'dl'],
    40000,
    1830000,
    'IRT',
    true
  ),
  (
    'trader_plus',
    'Trader Plus',
    500,
    150,
    5000,
    5,
    ARRAY['technical', 'fundamental', 'candle', 'indicator'],
    ARRAY['ml', 'dl'],
    48000,
    2160000,
    'IRT',
    true
  ),
  (
    'trader_pro',
    'Trader Pro',
    500,
    300,
    5000,
    10,
    ARRAY['technical', 'fundamental', 'candle', 'indicator'],
    ARRAY['ml', 'dl'],
    60000,
    3240000,
    'IRT',
    true
  )
ON CONFLICT ("id") DO NOTHING;
