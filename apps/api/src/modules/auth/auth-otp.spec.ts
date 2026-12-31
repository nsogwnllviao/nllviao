import { createHash } from 'node:crypto';
import { AuthService } from './auth.service';

function hash(code: string): string {
  return createHash('sha256').update(code, 'utf8').digest('hex');
}

function makeService(
  overrides: {
    challenge?: Record<string, unknown> | null;
    user?: Record<string, unknown> | null;
  } = {},
) {
  const now = new Date();
  const challenge =
    'challenge' in overrides
      ? overrides.challenge
      : {
          id: 'otp-1',
          email: 'user@example.com',
          codeHash: hash('483920'),
          expiresAt: new Date(now.getTime() + 60_000),
          attempts: 0,
          consumedAt: null,
          createdAt: now,
        };

  const otpCreate = jest.fn().mockResolvedValue({});
  const otpUpdateMany = jest.fn().mockResolvedValue({ count: 0 });
  const otpFindFirst = jest.fn().mockResolvedValue(challenge);
  const otpUpdate = jest.fn().mockResolvedValue({});
  const userFindUnique = jest.fn().mockResolvedValue(overrides.user ?? null);
  const userUpdate = jest.fn().mockResolvedValue({});
  const refreshCreate = jest.fn().mockResolvedValue({});
  const send = jest.fn().mockResolvedValue(undefined);

  const prisma: Record<string, unknown> = {
    otpChallenge: {
      findFirst: otpFindFirst,
      create: otpCreate,
      updateMany: otpUpdateMany,
      update: otpUpdate,
    },
    user: { findUnique: userFindUnique, update: userUpdate },
    refreshToken: { create: refreshCreate },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn(prisma),
    ),
  };

  const usersService = {
    create: jest.fn().mockResolvedValue({
      id: 'user-new',
      email: 'user@example.com',
      displayName: null,
      role: 'USER',
      emailVerifiedAt: null,
      createdAt: now,
    }),
    toPublicUser: (user: Record<string, unknown>) => ({
      id: user.id,
      email: user.email,
      displayName: user.displayName ?? null,
      role: user.role ?? 'USER',
      emailVerifiedAt: user.emailVerifiedAt ?? null,
      createdAt: user.createdAt,
    }),
  };
  const subscriptionsService = {
    createFreeForUser: jest.fn().mockResolvedValue({}),
  };
  const passwordHasher = {
    hash: jest.fn().mockResolvedValue('random-hash'),
    verify: jest.fn(),
    verifyDummy: jest.fn().mockResolvedValue(undefined),
  };
  const jwtService = { signAsync: jest.fn().mockResolvedValue('access-token') };
  const mailService = { configured: true, send };
  const authTokenService = {
    issue: jest.fn(),
    consume: jest.fn(),
    invalidateForUser: jest.fn().mockResolvedValue(undefined),
  };
  const config = {
    getOrThrow: jest.fn(
      (key: string) =>
        ({
          REFRESH_TOKEN_TTL_DAYS: 30,
          REFRESH_TOKEN_REUSE_GRACE_SECONDS: 10,
          WEB_PUBLIC_URL: 'https://example.test',
          REQUIRE_VERIFIED_EMAIL: false,
        })[key],
    ),
  };

  const service = new AuthService(
    prisma as never,
    usersService as never,
    subscriptionsService as never,
    passwordHasher,
    jwtService as never,
    mailService as never,
    authTokenService as never,
    config as never,
  );

  return {
    service,
    otpCreate,
    otpUpdateMany,
    otpUpdate,
    userFindUnique,
    send,
    usersService,
    subscriptionsService,
  };
}

describe('AuthService email OTP', () => {
  it('stores only the SHA-256 hash and mails the raw code once', async () => {
    const ctx = makeService({ challenge: null });

    await ctx.service.requestOtp('User@Example.com');

    expect(ctx.otpUpdateMany).toHaveBeenCalled();
    const created = ctx.otpCreate.mock.calls[0][0].data;
    expect(created.email).toBe('user@example.com');
    expect(created.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(created.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(ctx.send).toHaveBeenCalledTimes(1);
    const message = ctx.send.mock.calls[0][0];
    expect(message.to).toBe('user@example.com');
    // Raw code appears only in the mail body; the row stores its SHA-256.
    const code = /\n\n(\d{6})\n/.exec(message.text)?.[1];
    expect(code).toMatch(/^[0-9]{6}$/);
    expect(created.codeHash).toBe(hash(code as string));
    expect(JSON.stringify(created)).not.toContain(code);
  });

  it('verifies a correct code and issues a session for an existing user', async () => {
    const ctx = makeService({
      user: {
        id: 'user-1',
        email: 'user@example.com',
        displayName: null,
        role: 'USER',
        emailVerifiedAt: new Date(),
        createdAt: new Date(),
        disabledAt: null,
      },
    });

    const session = await ctx.service.verifyOtp('user@example.com', '483920');

    expect(session.accessToken).toBe('access-token');
    expect(ctx.otpUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'otp-1' },
        data: { consumedAt: expect.any(Date) },
      }),
    );
  });

  it('creates the account with a free subscription for a new email', async () => {
    const ctx = makeService({ user: null });

    const session = await ctx.service.verifyOtp('user@example.com', '483920');

    expect(session.accessToken).toBe('access-token');
    expect(ctx.usersService.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'user@example.com' }),
      expect.anything(),
    );
    expect(ctx.subscriptionsService.createFreeForUser).toHaveBeenCalledWith(
      expect.anything(),
      'user-new',
    );
  });

  it('increments attempts on a wrong code and rejects with INVALID_OTP', async () => {
    const ctx = makeService();

    await expect(
      ctx.service.verifyOtp('user@example.com', '000000'),
    ).rejects.toMatchObject({ status: 401 });

    expect(ctx.otpUpdate).toHaveBeenCalledWith({
      where: { id: 'otp-1' },
      data: { attempts: 1 },
    });
  });

  it('rejects disabled accounts', async () => {
    const ctx = makeService({
      user: {
        id: 'user-9',
        email: 'user@example.com',
        displayName: null,
        role: 'USER',
        emailVerifiedAt: new Date(),
        createdAt: new Date(),
        disabledAt: new Date(),
      },
    });

    await expect(
      ctx.service.verifyOtp('user@example.com', '483920'),
    ).rejects.toMatchObject({ status: 403 });
  });
});
