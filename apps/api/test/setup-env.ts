process.env.NODE_ENV = 'test';
process.env.PORT = '3001';
process.env.DATABASE_URL =
  'postgresql://signalo:signalo@localhost:5432/signalo_test?schema=public';
process.env.REDIS_URL = 'redis://localhost:6379/15';
process.env.LOG_LEVEL = 'error';
