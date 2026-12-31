-- Credit system (PDF pricing), spot plan catalog and email OTP challenges.
--
-- Plans: the free plan becomes a small-credit trial (2000 credits) so the
-- registration flow is unchanged; the legacy `pro` plan is deactivated
-- (rows/payments keep their FK); four trader plans carry the PDF prices
-- (final payable Toman, no extra tax applied).
--
-- Existing ACTIVE subscriptions are granted their plan's monthly credit
-- quota as the opening balance so metering starts from a sane state.

ALTER TABLE "plans" ADD COLUMN "monthly_credit_quota" INTEGER NOT NULL DEFAULT 0;

UPDATE "plans" SET "monthly_credit_quota" = 2000 WHERE "id" = 'free';
UPDATE "plans" SET "is_active" = false WHERE "id" = 'pro';

INSERT INTO "plans" (
  "id", "name", "monthly_credit_quota", "monthly_job_quota", "daily_job_quota",
  "max_candles", "max_concurrent_jobs", "allowed_analyses", "allowed_methods",
  "price_toman", "currency", "is_active"
) VALUES
  ('trader_beginner', 'Trader Beginner', 20000, 5000, 500, 5000, 5,
   ARRAY['technical', 'fundamental', 'candle', 'indicator'], ARRAY['ml', 'dl'], 1470000, 'IRT', true),
  ('trader', 'Trader', 40000, 10000, 1000, 5000, 10,
   ARRAY['technical', 'fundamental', 'candle', 'indicator'], ARRAY['ml', 'dl'], 1830000, 'IRT', true),
  ('trader_plus', 'Trader Plus', 48000, 12000, 1200, 5000, 15,
   ARRAY['technical', 'fundamental', 'candle', 'indicator'], ARRAY['ml', 'dl'], 2160000, 'IRT', true),
  ('trader_pro', 'Trader Pro', 60000, 15000, 1500, 5000, 20,
   ARRAY['technical', 'fundamental', 'candle', 'indicator'], ARRAY['ml', 'dl'], 3240000, 'IRT', true)
ON CONFLICT ("id") DO NOTHING;

ALTER TABLE "subscriptions" ADD COLUMN "credit_balance" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "subscriptions" ADD COLUMN "credit_balance_at_purchase" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "subscriptions" ADD COLUMN "renewal_window_ends_at" TIMESTAMPTZ(6);
ALTER TABLE "subscriptions" ADD COLUMN "carried_credit_amount" INTEGER NOT NULL DEFAULT 0;

UPDATE "subscriptions" s
SET "credit_balance" = p."monthly_credit_quota",
    "credit_balance_at_purchase" = p."monthly_credit_quota",
    "renewal_window_ends_at" = s."current_period_end" - INTERVAL '3 days'
FROM "plans" p
WHERE s."plan_id" = p."id" AND s."status" = 'ACTIVE';

ALTER TABLE "usage_ledger" ADD COLUMN "feature_id" VARCHAR(64);
ALTER TABLE "usage_ledger" ADD COLUMN "elapsed_ms" INTEGER;
ALTER TABLE "usage_ledger" ADD COLUMN "base_credits" INTEGER;
ALTER TABLE "usage_ledger" ADD COLUMN "complexity_level" DOUBLE PRECISION;
ALTER TABLE "usage_ledger" ADD COLUMN "time_score" DOUBLE PRECISION;
ALTER TABLE "usage_ledger" ADD COLUMN "time_multiplier" DOUBLE PRECISION;
ALTER TABLE "usage_ledger" ADD COLUMN "charged_credits" INTEGER;

ALTER TABLE "payments" ADD COLUMN "duration_months" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(320) NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "otp_challenges_email_created_at_idx" ON "otp_challenges"("email", "created_at" DESC);
CREATE INDEX "otp_challenges_expires_at_idx" ON "otp_challenges"("expires_at");
