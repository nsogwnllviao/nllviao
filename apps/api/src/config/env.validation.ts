const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;
const LOG_LEVEL_VALUES = ['error', 'warn', 'log', 'debug', 'verbose'] as const;

export type NodeEnv = (typeof NODE_ENV_VALUES)[number];
export type LogLevel = (typeof LOG_LEVEL_VALUES)[number];

const DEFAULT_NODE_ENV: NodeEnv = 'development';
const DEFAULT_PORT = 3001;
const DEFAULT_LOG_LEVEL: LogLevel = 'log';

export interface EnvConfig {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  LOG_LEVEL: LogLevel;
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

function readPort(config: Record<string, unknown>, errors: string[]): number {
  const raw = config['PORT'];

  if (raw === undefined || raw === null || raw === '') {
    return DEFAULT_PORT;
  }

  let port: number | undefined;

  if (typeof raw === 'number' && Number.isInteger(raw)) {
    port = raw;
  } else if (typeof raw === 'string' && /^\d+$/.test(raw)) {
    port = Number(raw);
  }

  if (port === undefined || port < 1 || port > 65535) {
    errors.push('PORT must be an integer between 1 and 65535');
    return DEFAULT_PORT;
  }

  return port;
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

  const port = readPort(config, errors);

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

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration: ${errors.join('; ')}`);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    LOG_LEVEL: logLevel,
  };
}
