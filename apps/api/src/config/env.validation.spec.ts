import { validateEnv } from './env.validation';

const VALID_JWT_ACCESS_SECRET = '0123456789abcdef'.repeat(4);

const VALID_ENV = {
  DATABASE_URL: 'postgresql://signalo:signalo@localhost:5432/signalo_test',
  REDIS_URL: 'redis://localhost:6379/15',
  JWT_ACCESS_SECRET: VALID_JWT_ACCESS_SECRET,
};

describe('validateEnv', () => {
  it('applies defaults for optional values', () => {
    const result = validateEnv({ ...VALID_ENV });

    expect(result).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      DATABASE_URL: VALID_ENV.DATABASE_URL,
      REDIS_URL: VALID_ENV.REDIS_URL,
      LOG_LEVEL: 'log',
      JWT_ACCESS_SECRET: VALID_JWT_ACCESS_SECRET,
      JWT_ACCESS_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
      BILLING_MODE: 'disabled',
    });
  });

  it('accepts explicit valid values', () => {
    const result = validateEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      DATABASE_URL: 'postgres://user:pass@db:5432/signalo',
      REDIS_URL: 'rediss://redis:6380/0',
      LOG_LEVEL: 'warn',
      JWT_ACCESS_SECRET: 'explicit-test-secret-that-is-long-enough',
      JWT_ACCESS_TTL_SECONDS: '3600',
      REFRESH_TOKEN_TTL_DAYS: '45',
    });

    expect(result).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      DATABASE_URL: 'postgres://user:pass@db:5432/signalo',
      REDIS_URL: 'rediss://redis:6380/0',
      LOG_LEVEL: 'warn',
      JWT_ACCESS_SECRET: 'explicit-test-secret-that-is-long-enough',
      JWT_ACCESS_TTL_SECONDS: 3600,
      REFRESH_TOKEN_TTL_DAYS: 45,
      BILLING_MODE: 'disabled',
    });
  });

  it('defaults BILLING_MODE to disabled', () => {
    const result = validateEnv({ ...VALID_ENV });

    expect(result.BILLING_MODE).toBe('disabled');
  });

  it('allows BILLING_MODE=manual in test', () => {
    const result = validateEnv({
      ...VALID_ENV,
      NODE_ENV: 'test',
      BILLING_MODE: 'manual',
    });

    expect(result.BILLING_MODE).toBe('manual');
  });

  it('rejects BILLING_MODE=manual in production', () => {
    expect(() =>
      validateEnv({
        ...VALID_ENV,
        NODE_ENV: 'production',
        BILLING_MODE: 'manual',
      }),
    ).toThrow('BILLING_MODE must be disabled when NODE_ENV=production');
  });

  it.each(['live', 'stripe', 'enabled', 'MANUAL'])(
    'rejects invalid BILLING_MODE: %s',
    (billingMode) => {
      expect(() =>
        validateEnv({ ...VALID_ENV, BILLING_MODE: billingMode }),
      ).toThrow('BILLING_MODE must be one of disabled, manual');
    },
  );

  it('fails when DATABASE_URL is missing', () => {
    expect(() =>
      validateEnv({
        REDIS_URL: VALID_ENV.REDIS_URL,
        JWT_ACCESS_SECRET: VALID_ENV.JWT_ACCESS_SECRET,
      }),
    ).toThrow('DATABASE_URL is required');
  });

  it('fails when REDIS_URL is missing', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: VALID_ENV.DATABASE_URL,
        JWT_ACCESS_SECRET: VALID_ENV.JWT_ACCESS_SECRET,
      }),
    ).toThrow('REDIS_URL is required');
  });

  it('fails when JWT_ACCESS_SECRET is missing', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: VALID_ENV.DATABASE_URL,
        REDIS_URL: VALID_ENV.REDIS_URL,
      }),
    ).toThrow('JWT_ACCESS_SECRET is required');
  });

  it('fails when JWT_ACCESS_SECRET is shorter than 32 characters', () => {
    expect(() =>
      validateEnv({
        ...VALID_ENV,
        JWT_ACCESS_SECRET: 'a'.repeat(31),
      }),
    ).toThrow('JWT_ACCESS_SECRET must be at least 32 characters');
  });

  it.each([
    'http://localhost:5432/signalo',
    'mysql://localhost:5432/signalo',
    'not-a-url',
  ])('fails for invalid DATABASE_URL format: %s', (databaseUrl) => {
    expect(() =>
      validateEnv({ ...VALID_ENV, DATABASE_URL: databaseUrl }),
    ).toThrow('DATABASE_URL must be a valid');
  });

  it.each([
    'http://localhost:6379',
    'postgresql://localhost:6379',
    'not-a-url',
  ])('fails for invalid REDIS_URL format: %s', (redisUrl) => {
    expect(() => validateEnv({ ...VALID_ENV, REDIS_URL: redisUrl })).toThrow(
      'REDIS_URL must be a valid',
    );
  });

  it.each(['0', '65536', 'abc', '-1', '3.5'])(
    'fails for invalid PORT: %s',
    (port) => {
      expect(() => validateEnv({ ...VALID_ENV, PORT: port })).toThrow(
        'PORT must be an integer between 1 and 65535',
      );
    },
  );

  it.each(['staging', 'dev'])('fails for invalid NODE_ENV: %s', (nodeEnv) => {
    expect(() => validateEnv({ ...VALID_ENV, NODE_ENV: nodeEnv })).toThrow(
      'NODE_ENV must be one of development, test, production',
    );
  });

  it('fails for an invalid LOG_LEVEL', () => {
    expect(() => validateEnv({ ...VALID_ENV, LOG_LEVEL: 'trace' })).toThrow(
      'LOG_LEVEL must be one of error, warn, log, debug, verbose',
    );
  });

  it.each(['59', '86401', 'abc', '3.5'])(
    'fails for invalid JWT_ACCESS_TTL_SECONDS: %s',
    (ttl) => {
      expect(() =>
        validateEnv({ ...VALID_ENV, JWT_ACCESS_TTL_SECONDS: ttl }),
      ).toThrow(
        'JWT_ACCESS_TTL_SECONDS must be an integer between 60 and 86400',
      );
    },
  );

  it.each(['0', '366', 'abc', '2.5'])(
    'fails for invalid REFRESH_TOKEN_TTL_DAYS: %s',
    (ttl) => {
      expect(() =>
        validateEnv({ ...VALID_ENV, REFRESH_TOKEN_TTL_DAYS: ttl }),
      ).toThrow('REFRESH_TOKEN_TTL_DAYS must be an integer between 1 and 365');
    },
  );

  it('never includes secret values in validation errors', () => {
    const databaseSecret = 'super-secret-password';
    const invalidDatabaseUrl = `http://user:${databaseSecret}@localhost:5432/signalo`;
    const shortJwtSecret = 'short-jwt-secret';

    let thrown: unknown;
    try {
      validateEnv({
        ...VALID_ENV,
        DATABASE_URL: invalidDatabaseUrl,
        PORT: 'not-a-port',
        JWT_ACCESS_SECRET: shortJwtSecret,
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    const message = (thrown as Error).message;
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('PORT');
    expect(message).toContain('JWT_ACCESS_SECRET');
    expect(message).not.toContain(databaseSecret);
    expect(message).not.toContain(invalidDatabaseUrl);
    expect(message).not.toContain(shortJwtSecret);
  });
});
