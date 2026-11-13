process.env.NODE_ENV = 'test';
process.env.PORT = '3001';
process.env.DATABASE_URL =
  'postgresql://signalo:signalo@localhost:5432/signalo_test?schema=public';
process.env.REDIS_URL = 'redis://localhost:6379/15';
process.env.LOG_LEVEL = 'error';
process.env.BILLING_MODE = 'disabled';
process.env.JWT_ACCESS_SECRET =
  'test-only-jwt-access-secret-0123456789abcdef0123456789abcdef';
process.env.JWT_ACCESS_TTL_SECONDS = '900';
process.env.REFRESH_TOKEN_TTL_DAYS = '30';
process.env.FORECAST_SWEEPER_ENABLED = 'false';
process.env.FORECAST_JOBS_STREAM = 'forecast:jobs';
process.env.FORECAST_POLL_AFTER_MS = '1500';
process.env.FORECAST_PUBLISH_GRACE_SECONDS = '5';
