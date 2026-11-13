const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;
const LOG_LEVEL_VALUES = ['error', 'warn', 'log', 'debug', 'verbose'] as const;
const BILLING_MODE_VALUES = ['disabled', 'manual'] as const;

export type NodeEnv = (typeof NODE_ENV_VALUES)[number];
export type LogLevel = (typeof LOG_LEVEL_VALUES)[number];
export type BillingMode = (typeof BILLING_MODE_VALUES)[number];

const DEFAULT_NODE_ENV: NodeEnv = 'development';
const DEFAULT_PORT = 3001;
const DEFAULT_LOG_LEVEL: LogLevel = 'log';
const DEFAULT_JWT_ACCESS_TTL_SECONDS = 900;
const DEFAULT_REFRESH_TOKEN_TTL_DAYS = 30;
const DEFAULT_BILLING_MODE: BillingMode = 'disabled';
const DEFAULT_FORECAST_JOBS_STREAM = 'forecast:jobs';
const DEFAULT_FORECAST_POLL_AFTER_MS = 1500;
const DEFAULT_FORECAST_PUBLISH_GRACE_SECONDS = 5;
const DEFAULT_FORECAST_SWEEPER_ENABLED = true;

const JWT_ACCESS_SECRET_MIN_LENGTH = 32;
const FORECAST_JOBS_STREAM_MAX_LENGTH = 128;

export interface EnvConfig {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  LOG_LEVEL: LogLevel;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL_SECONDS: number;
  REFRESH_TOKEN_TTL_DAYS: number;
  BILLING_MODE: BillingMode;
  FORECAST_JOBS_STREAM: string;
  FORECAST_POLL_AFTER_MS: number;
  FORECAST_PUBLISH_GRACE_SECONDS: number;
  FORECAST_SWEEPER_ENABLED: boolean;
}

function isOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return (
    typeof value === 'string' && (allowed as readonly string[]).includes(value)
  );
}

function isConnectionUrl(value: string, protocols: readonly string[]): boolean {
  try {
    const url = new URL(value);
    return protocols.includes(url.protocol) && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function readOptionalString(
  config: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = config[key];
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  return typeof value === 'string' ? value : undefined;
}

function readBoundedInteger(
  config: Record<string, unknown>,
  key: string,
  defaultValue: number,
  min: number,
  max: number,
  errors: string[],
): number {
  const raw = config[key];

  if (raw === undefined || raw === null || raw === '') {
    return defaultValue;
  }

  let parsed: number | undefined;

  if (typeof raw === 'number' && Number.isInteger(raw)) {
    parsed = raw;
  } else if (typeof raw === 'string' && /^\d+$/.test(raw)) {
    parsed = Number(raw);
  }

  if (parsed === undefined || parsed < min || parsed > max) {
    errors.push(`${key} must be an integer between ${min} and ${max}`);
    return defaultValue;
  }

  return parsed;
}

function readBoundedString(
  config: Record<string, unknown>,
  key: string,
  defaultValue: string,
  maxLength: number,
  errors: string[],
): string {
  const raw = config[key];

  if (raw === undefined || raw === null) {
    return defaultValue;
  }

  if (
    typeof raw !== 'string' ||
    raw.trim().length === 0 ||
    raw.length > maxLength
  ) {
    errors.push(
      `${key} must be a non-empty string of at most ${maxLength} characters`,
    );
    return defaultValue;
  }

  return raw;
}

function readStrictBoolean(
  config: Record<string, unknown>,
  key: string,
  defaultValue: boolean,
  errors: string[],
): boolean {
  const raw = config[key];

  if (raw === undefined || raw === null || raw === '') {
    return defaultValue;
  }

  if (raw === true || raw === 'true') {
    return true;
  }

  if (raw === false || raw === 'false') {
    return false;
  }

  errors.push(`${key} must be true or false`);
  return defaultValue;
}

function readRequiredUrl(
  config: Record<string, unknown>,
  key: 'DATABASE_URL' | 'REDIS_URL',
  protocols: readonly string[],
  errors: string[],
): string {
  const raw = config[key];

  if (raw === undefined || raw === null || raw === '') {
    errors.push(`${key} is required`);
    return '';
  }

  if (typeof raw !== 'string' || !isConnectionUrl(raw, protocols)) {
    const allowedFormats = protocols
      .map((protocol) => `${protocol}//`)
      .join(' or ');
    errors.push(`${key} must be a valid ${allowedFormats} URL`);
    return '';
  }

  return raw;
}

function readJwtAccessSecret(
  config: Record<string, unknown>,
  errors: string[],
): string {
  const raw = config['JWT_ACCESS_SECRET'];

  if (raw === undefined || raw === null || raw === '') {
    errors.push('JWT_ACCESS_SECRET is required');
    return '';
  }

  if (
    typeof raw !== 'string' ||
    raw.trim().length < JWT_ACCESS_SECRET_MIN_LENGTH
  ) {
    errors.push(
      `JWT_ACCESS_SECRET must be at least ${JWT_ACCESS_SECRET_MIN_LENGTH} characters`,
    );
    return '';
  }

  return raw;
}

/**
 * Validates and normalizes environment variables.
 *
 * Error messages intentionally contain only key names and allowed formats.
 * Input values are never included so secrets cannot leak through startup logs.
 */
export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const errors: string[] = [];

  const nodeEnvRaw = readOptionalString(config, 'NODE_ENV') ?? DEFAULT_NODE_ENV;
  const nodeEnv = isOneOf(nodeEnvRaw, NODE_ENV_VALUES)
    ? nodeEnvRaw
    : (() => {
        errors.push('NODE_ENV must be one of development, test, production');
        return DEFAULT_NODE_ENV;
      })();

  const port = readBoundedInteger(
    config,
    'PORT',
    DEFAULT_PORT,
    1,
    65535,
    errors,
  );

  const databaseUrl = readRequiredUrl(
    config,
    'DATABASE_URL',
    ['postgresql:', 'postgres:'],
    errors,
  );

  const redisUrl = readRequiredUrl(
    config,
    'REDIS_URL',
    ['redis:', 'rediss:'],
    errors,
  );

  const logLevelRaw =
    readOptionalString(config, 'LOG_LEVEL') ?? DEFAULT_LOG_LEVEL;
  const logLevel = isOneOf(logLevelRaw, LOG_LEVEL_VALUES)
    ? logLevelRaw
    : (() => {
        errors.push(
          'LOG_LEVEL must be one of error, warn, log, debug, verbose',
        );
        return DEFAULT_LOG_LEVEL;
      })();

  const jwtAccessSecret = readJwtAccessSecret(config, errors);

  const jwtAccessTtlSeconds = readBoundedInteger(
    config,
    'JWT_ACCESS_TTL_SECONDS',
    DEFAULT_JWT_ACCESS_TTL_SECONDS,
    60,
    86400,
    errors,
  );

  const refreshTokenTtlDays = readBoundedInteger(
    config,
    'REFRESH_TOKEN_TTL_DAYS',
    DEFAULT_REFRESH_TOKEN_TTL_DAYS,
    1,
    365,
    errors,
  );

  const billingModeRaw =
    readOptionalString(config, 'BILLING_MODE') ?? DEFAULT_BILLING_MODE;
  const billingMode = isOneOf(billingModeRaw, BILLING_MODE_VALUES)
    ? billingModeRaw
    : (() => {
        errors.push('BILLING_MODE must be one of disabled, manual');
        return DEFAULT_BILLING_MODE;
      })();

  if (nodeEnv === 'production' && billingMode === 'manual') {
    errors.push('BILLING_MODE must be disabled when NODE_ENV=production');
  }

  const forecastJobsStream = readBoundedString(
    config,
    'FORECAST_JOBS_STREAM',
    DEFAULT_FORECAST_JOBS_STREAM,
    FORECAST_JOBS_STREAM_MAX_LENGTH,
    errors,
  );

  const forecastPollAfterMs = readBoundedInteger(
    config,
    'FORECAST_POLL_AFTER_MS',
    DEFAULT_FORECAST_POLL_AFTER_MS,
    100,
    60000,
    errors,
  );

  const forecastPublishGraceSeconds = readBoundedInteger(
    config,
    'FORECAST_PUBLISH_GRACE_SECONDS',
    DEFAULT_FORECAST_PUBLISH_GRACE_SECONDS,
    0,
    300,
    errors,
  );

  const forecastSweeperEnabled = readStrictBoolean(
    config,
    'FORECAST_SWEEPER_ENABLED',
    DEFAULT_FORECAST_SWEEPER_ENABLED,
    errors,
  );

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration: ${errors.join('; ')}`);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    LOG_LEVEL: logLevel,
    JWT_ACCESS_SECRET: jwtAccessSecret,
    JWT_ACCESS_TTL_SECONDS: jwtAccessTtlSeconds,
    REFRESH_TOKEN_TTL_DAYS: refreshTokenTtlDays,
    BILLING_MODE: billingMode,
    FORECAST_JOBS_STREAM: forecastJobsStream,
    FORECAST_POLL_AFTER_MS: forecastPollAfterMs,
    FORECAST_PUBLISH_GRACE_SECONDS: forecastPublishGraceSeconds,
    FORECAST_SWEEPER_ENABLED: forecastSweeperEnabled,
  };
}
