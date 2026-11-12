-- Idempotent MVP plan seed (T21).
--
-- Apply with:
--   npm --prefix apps/api run prisma:seed
--
-- Re-running this file keeps exactly the two MVP plans and refreshes their
-- quota/config fields. Billing is out of scope for T21; the Pro price is a
-- display-only placeholder until T70.

INSERT INTO "plans" (
  "id",
  "name",
  "monthly_job_quota",
  "daily_job_quota",
  "max_candles",
  "max_concurrent_jobs",
  "allowed_analyses",
  "allowed_methods",
  "price_cents",
  "currency",
  "is_active"
)
VALUES
  (
    'free',
    'Free',
    20,
    5,
    1000,
    2,
    ARRAY['technical', 'fundamental', 'candle', 'indicator'],
    ARRAY['ml', 'dl'],
    0,
    'USD',
    true
  ),
  (
    'pro',
    'Pro',
    500,
    50,
    5000,
    5,
    ARRAY['technical', 'fundamental', 'candle', 'indicator'],
    ARRAY['ml', 'dl'],
    1900,
    'USD',
    true
  )
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "monthly_job_quota" = EXCLUDED."monthly_job_quota",
  "daily_job_quota" = EXCLUDED."daily_job_quota",
  "max_candles" = EXCLUDED."max_candles",
  "max_concurrent_jobs" = EXCLUDED."max_concurrent_jobs",
  "allowed_analyses" = EXCLUDED."allowed_analyses",
  "allowed_methods" = EXCLUDED."allowed_methods",
  "price_cents" = EXCLUDED."price_cents",
  "currency" = EXCLUDED."currency",
  "is_active" = EXCLUDED."is_active";
