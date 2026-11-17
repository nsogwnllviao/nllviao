process.env.NODE_ENV = 'test';
process.env.PORT = '3001';
process.env.DATABASE_URL =
  process.env.AUTH_TEST_DATABASE_URL ??
  'postgresql://signalo:signalo@127.0.0.1:55432/signalo_test?schema=public';
process.env.REDIS_URL =
  process.env.AUTH_TEST_REDIS_URL ?? 'redis://127.0.0.1:56379/15';
process.env.LOG_LEVEL = 'error';
process.env.BILLING_MODE = 'disabled';

if (!process.env.JWT_ACCESS_SECRET) {
  process.env.JWT_ACCESS_SECRET =
    'test-only-jwt-access-secret-0123456789abcdef0123456789abcdef';
}

process.env.JWT_ACCESS_TTL_SECONDS = '900';
process.env.REFRESH_TOKEN_TTL_DAYS = '30';
process.env.FORECAST_SWEEPER_ENABLED = 'false';
process.env.FORECAST_JOBS_STREAM = 'forecast:jobs';
process.env.FORECAST_POLL_AFTER_MS = '1500';
process.env.FORECAST_PUBLISH_GRACE_SECONDS = '5';
process.env.FORECAST_JOB_TIMEOUT_SECONDS = '900';
process.env.FORECAST_RESULTS_CONSUMER_ENABLED = 'false';
process.env.FORECAST_RESULTS_STREAM = 'forecast:results';
process.env.FORECAST_DLQ_STREAM = 'forecast:dlq';
process.env.FORECAST_RESULTS_CONSUMER_GROUP = 'forecast-api';
process.env.FORECAST_RESULTS_CONSUMER_NAME = 'api-test';
process.env.FORECAST_RESULTS_BLOCK_MS = '100';
process.env.FORECAST_RESULTS_CLAIM_IDLE_MS = '0';
process.env.FORECAST_MAX_RESULT_BYTES = '524288';
process.env.FORECAST_RETRY_ENABLED = 'true';
process.env.FORECAST_MAX_ATTEMPTS = '3';
process.env.FORECAST_RETRY_BASE_SECONDS = '5';
process.env.FORECAST_RETRY_MAX_SECONDS = '300';
process.env.FORECAST_RESULTS_TRIM_ENABLED = 'true';
process.env.FORECAST_RESULTS_TRIM_EVERY = '100';
process.env.FORECAST_RETENTION_ENABLED = 'false';
process.env.THROTTLE_ENABLED = 'false';
process.env.ENABLE_SWAGGER = 'false';
