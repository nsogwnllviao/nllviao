-- Idempotent SaaS plan seed (T21, pricing updated in T70).
--
-- Apply with:
--   npm --prefix apps/api run prisma:seed
--
-- This file only creates the baseline plans on a fresh database. It never
-- overwrites an existing row: from the admin panel release onward the database
-- is the source of truth for plan quotas, prices and availability. Prices are
-- in Toman (currency IRT); the Pro amount is the sandbox checkout amount used
-- by the Zarinpal gateway.

INSERT INTO "plans" (
  "id",
  "name",
  "monthly_job_quota",
  "daily_job_quota",
  "max_candles",
  "max_concurrent_jobs",
  "allowed_analyses",
  "allowed_methods",
  "price_toman",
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
    'IRT',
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
    190000,
    'IRT',
    true
  )
ON CONFLICT ("id") DO NOTHING;
