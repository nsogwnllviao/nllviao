import { validateEnv } from './env.validation';

const VALID_ENV = {
  DATABASE_URL: 'postgresql://signalo:signalo@localhost:5432/signalo_test',
  REDIS_URL: 'redis://localhost:6379/15',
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
    });
  });

  it('accepts explicit valid values', () => {
    const result = validateEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      DATABASE_URL: 'postgres://user:pass@db:5432/signalo',
      REDIS_URL: 'rediss://redis:6380/0',
      LOG_LEVEL: 'warn',
    });

    expect(result).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      DATABASE_URL: 'postgres://user:pass@db:5432/signalo',
      REDIS_URL: 'rediss://redis:6380/0',
      LOG_LEVEL: 'warn',
    });
  });

  it('fails when DATABASE_URL is missing', () => {
    expect(() => validateEnv({ REDIS_URL: VALID_ENV.REDIS_URL })).toThrow(
      'DATABASE_URL is required',
    );
  });

  it('fails when REDIS_URL is missing', () => {
    expect(() => validateEnv({ DATABASE_URL: VALID_ENV.DATABASE_URL })).toThrow(
      'REDIS_URL is required',
    );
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

  it('never includes secret values in validation errors', () => {
    const secret = 'super-secret-password';
    const invalidDatabaseUrl = `http://user:${secret}@localhost:5432/signalo`;

    let thrown: unknown;
    try {
      validateEnv({
        ...VALID_ENV,
        DATABASE_URL: invalidDatabaseUrl,
        PORT: 'not-a-port',
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    const message = (thrown as Error).message;
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('PORT');
    expect(message).not.toContain(secret);
    expect(message).not.toContain(invalidDatabaseUrl);
  });
});
