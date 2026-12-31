import {
  ConflictException,
  ForbiddenException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

import { HttpException } from '@nestjs/common';
import { AuthTokenPurpose, Prisma } from '@prisma/client';
import { AuthService, normalizeIranianPhone } from './auth.service';
import { hashAuthToken } from './services/auth-token.service';
import { hashRefreshToken } from './utils/refresh-token';

function makeService(options: {
  requireVerifiedEmail: boolean;
  emailVerifiedAt: Date | null;
}) {
  const user = {
    id: 'user-1',
    email: 'user@example.com',
    displayName: null,
    role: 'USER',
    emailVerifiedAt: options.emailVerifiedAt,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    passwordHash: 'stored-hash',
    disabledAt: null,
    deletionRequestedAt: null,
  };

  const signAsync = jest.fn().mockResolvedValue('access-token');
  const updateUser = jest.fn().mockResolvedValue(user);
  const createRefreshTokenRow = jest.fn().mockResolvedValue({});
  const configValues: Record<string, unknown> = {
    REFRESH_TOKEN_TTL_DAYS: 30,
    REFRESH_TOKEN_REUSE_GRACE_SECONDS: 10,
    WEB_PUBLIC_URL: 'https://example.test',
    REQUIRE_VERIFIED_EMAIL: options.requireVerifiedEmail,
  };

  const service = new AuthService(
    {
      user: { update: updateUser },
      refreshToken: { create: createRefreshTokenRow },
    } as never,
    {
      findAuthByEmail: jest.fn().mockResolvedValue(user),
      toPublicUser: (record: typeof user) => ({
        id: record.id,
        email: record.email,
        displayName: record.displayName,
        role: record.role,
        emailVerifiedAt: record.emailVerifiedAt,
        createdAt: record.createdAt,
      }),
    } as never,
    {} as never,
    { verify: jest.fn().mockResolvedValue(true) } as never,
    { signAsync } as never,
    { configured: false } as never,
    {} as never,
    {
      getOrThrow: (key: string) => configValues[key],
    } as never,
  );

  return { service, signAsync, updateUser };
}

async function expectEmailNotVerified(
  promise: Promise<unknown>,
): Promise<void> {
  const error = (await promise.catch((caught: unknown) => caught)) as Error;
  expect(error).toBeInstanceOf(ForbiddenException);
  expect((error as ForbiddenException).getResponse()).toEqual(
    expect.objectContaining({ code: 'EMAIL_NOT_VERIFIED' }),
  );
}

describe('AuthService verified-email gate', () => {
  it('blocks login when REQUIRE_VERIFIED_EMAIL is on and the email is unverified', async () => {
    const { service, signAsync, updateUser } = makeService({
      requireVerifiedEmail: true,
      emailVerifiedAt: null,
    });

    await expectEmailNotVerified(
      service.login({ email: 'user@example.com', password: 'secret-password' }),
    );
    expect(signAsync).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('allows login when REQUIRE_VERIFIED_EMAIL is on and the email is verified', async () => {
    const { service } = makeService({
      requireVerifiedEmail: true,
      emailVerifiedAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    const session = await service.login({
      email: 'user@example.com',
      password: 'secret-password',
    });

    expect(session.accessToken).toBe('access-token');
  });

  it('allows login when REQUIRE_VERIFIED_EMAIL is off and the email is unverified', async () => {
    const { service } = makeService({
      requireVerifiedEmail: false,
      emailVerifiedAt: null,
    });

    const session = await service.login({
      email: 'user@example.com',
      password: 'secret-password',
    });

    expect(session.accessToken).toBe('access-token');
  });

  it('blocks refresh when REQUIRE_VERIFIED_EMAIL is on and the email is unverified', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const transactionalService = new AuthService(
      {
        $transaction: (callback: (tx: unknown) => unknown) =>
          Promise.resolve(
            callback({
              refreshToken: {
                findUnique: jest.fn().mockResolvedValue({
                  id: 'refresh-1',
                  userId: 'user-1',
                  sessionId: 'session-1',
                  userAgent: null,
                  revokedAt: null,
                  expiresAt: new Date(Date.now() + 60_000),
                  user: {
                    id: 'user-1',
                    email: 'user@example.com',
                    displayName: null,
                    role: 'USER',
                    emailVerifiedAt: null,
                    createdAt: new Date('2026-01-01T00:00:00.000Z'),
                    disabledAt: null,
                  },
                }),
                updateMany,
                create: jest.fn().mockResolvedValue({}),
              },
            }),
          ),
        user: { update: jest.fn().mockResolvedValue({}) },
        refreshToken: { create: jest.fn().mockResolvedValue({}) },
      } as never,
      {
        toPublicUser: (record: { id: string }) => record,
      } as never,
      {} as never,
      { verify: jest.fn().mockResolvedValue(true) } as never,
      { signAsync: jest.fn().mockResolvedValue('access-token') } as never,
      { configured: false } as never,
      {} as never,
      {
        getOrThrow: (key: string) =>
          key === 'REQUIRE_VERIFIED_EMAIL'
            ? true
            : key === 'REFRESH_TOKEN_TTL_DAYS'
              ? 30
              : key === 'REFRESH_TOKEN_REUSE_GRACE_SECONDS'
                ? 10
                : 'https://example.test',
      } as never,
    );

    await expectEmailNotVerified(
      transactionalService.refresh('raw-refresh-token'),
    );
    expect(updateMany).not.toHaveBeenCalled();
  });
});

function makeRegisterService(options: { requireVerifiedEmail: boolean }) {
  const user = {
    id: 'user-1',
    email: 'user@example.com',
    displayName: null,
    role: 'USER' as const,
    emailVerifiedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const signAsync = jest.fn().mockResolvedValue('access-token');
  const createRefreshTokenRow = jest.fn().mockResolvedValue({});
  const createUser = jest.fn().mockResolvedValue(user);
  const createFreeForUser = jest.fn().mockResolvedValue({});
  const transactionClient = {};
  const configValues: Record<string, unknown> = {
    REFRESH_TOKEN_TTL_DAYS: 30,
    REFRESH_TOKEN_REUSE_GRACE_SECONDS: 10,
    WEB_PUBLIC_URL: 'https://example.test',
    REQUIRE_VERIFIED_EMAIL: options.requireVerifiedEmail,
  };

  const service = new AuthService(
    {
      $transaction: (callback: (tx: unknown) => unknown) =>
        Promise.resolve(callback(transactionClient)),
      refreshToken: { create: createRefreshTokenRow },
    } as never,
    {
      create: createUser,
      toPublicUser: (record: typeof user) => ({
        id: record.id,
        email: record.email,
        displayName: record.displayName,
        role: record.role,
        emailVerifiedAt: record.emailVerifiedAt,
        createdAt: record.createdAt,
      }),
    } as never,
    { createFreeForUser } as never,
    { hash: jest.fn().mockResolvedValue('password-hash') } as never,
    { signAsync } as never,
    { configured: false } as never,
    {} as never,
    {
      getOrThrow: (key: string) => configValues[key],
    } as never,
  );

  return {
    service,
    signAsync,
    createRefreshTokenRow,
    createUser,
    createFreeForUser,
  };
}

describe('AuthService register session gating', () => {
  const dto = { email: 'User@Example.com', password: 'password123' };

  it('withholds the session when REQUIRE_VERIFIED_EMAIL is on', async () => {
    const { service, signAsync, createRefreshTokenRow, createUser } =
      makeRegisterService({ requireVerifiedEmail: true });

    const result = await service.register(dto, 'agent/1');

    expect(result).toEqual({
      user: expect.objectContaining({
        id: 'user-1',
        email: 'user@example.com',
      }),
      requiresEmailVerification: true,
    });
    expect(result).not.toHaveProperty('accessToken');
    expect(result).not.toHaveProperty('refreshToken');
    expect(signAsync).not.toHaveBeenCalled();
    expect(createRefreshTokenRow).not.toHaveBeenCalled();
    // The account itself is still created (verification email needs it).
    expect(createUser).toHaveBeenCalledTimes(1);
  });

  it('keeps the session response when REQUIRE_VERIFIED_EMAIL is off', async () => {
    const { service } = makeRegisterService({ requireVerifiedEmail: false });

    const result = await service.register(dto, 'agent/1');

    expect(result).toEqual({
      user: expect.objectContaining({ id: 'user-1' }),
      accessToken: 'access-token',
      refreshToken: expect.any(String),
    });
    expect(result).not.toHaveProperty('requiresEmailVerification');
  });
});

interface FakeRefreshRow {
  id: string;
  userId: string;
  sessionId: string;
  userAgent: string | null;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

interface RefreshUpdateWhere {
  id?: string;
  userId?: string;
  sessionId?: string;
  revokedAt?: null;
  expiresAt?: { gt: Date };
}

const REFRESH_USER = {
  id: 'user-1',
  email: 'user@example.com',
  displayName: null,
  role: 'USER',
  emailVerifiedAt: new Date('2026-01-02T00:00:00.000Z'),
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  disabledAt: null,
};

function fakeRefreshRow(
  overrides: Partial<FakeRefreshRow> & { tokenHash: string },
): FakeRefreshRow {
  return {
    id: `refresh-${overrides.tokenHash.slice(0, 8)}`,
    userId: REFRESH_USER.id,
    sessionId: 'session-1',
    userAgent: null,
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

/**
 * In-memory stand-in for the refresh_tokens table. `updateManyResults` can
 * pre-answer calls to emulate the row-lock arbitration of two concurrent
 * transactions.
 */
function makeRefreshService(options: {
  rows: FakeRefreshRow[];
  graceSeconds?: number;
  updateManyResults?: Array<{ count: number }>;
}) {
  const rows = options.rows;
  const queuedResults = [...(options.updateManyResults ?? [])];
  const updateManyCalls: Array<{
    where: RefreshUpdateWhere;
    data: { revokedAt: Date };
  }> = [];

  const findUnique = jest.fn(({ where }: { where: { tokenHash: string } }) => {
    const row = rows.find(
      (candidate) => candidate.tokenHash === where.tokenHash,
    );

    return row ? { ...row, user: REFRESH_USER } : null;
  });

  const updateMany = jest.fn(
    ({
      where,
      data,
    }: {
      where: RefreshUpdateWhere;
      data: { revokedAt: Date };
    }) => {
      updateManyCalls.push({ where, data });

      const queued = queuedResults.shift();

      if (queued) {
        return queued;
      }

      let count = 0;

      for (const row of rows) {
        if (where.id !== undefined && row.id !== where.id) {
          continue;
        }

        if (where.userId !== undefined && row.userId !== where.userId) {
          continue;
        }

        if (
          where.sessionId !== undefined &&
          row.sessionId !== where.sessionId
        ) {
          continue;
        }

        if (where.revokedAt === null && row.revokedAt !== null) {
          continue;
        }

        if (
          where.expiresAt &&
          row.expiresAt.getTime() <= where.expiresAt.gt.getTime()
        ) {
          continue;
        }

        row.revokedAt = data.revokedAt;
        count += 1;
      }

      return { count };
    },
  );

  const create = jest.fn(
    ({
      data,
    }: {
      data: Omit<FakeRefreshRow, 'id' | 'revokedAt' | 'createdAt'>;
    }) => {
      rows.push({
        ...data,
        id: `refresh-created-${rows.length + 1}`,
        revokedAt: null,
        createdAt: new Date(),
      });

      return {};
    },
  );

  const transactionClient = {
    refreshToken: { findUnique, updateMany, create },
  };
  const prisma = {
    $transaction: jest.fn(
      (callback: (transaction: typeof transactionClient) => unknown) =>
        callback(transactionClient),
    ),
  };

  const service = new AuthService(
    prisma as never,
    {
      toPublicUser: (record: typeof REFRESH_USER) => ({
        id: record.id,
        email: record.email,
        displayName: record.displayName,
        role: record.role,
        emailVerifiedAt: record.emailVerifiedAt,
        createdAt: record.createdAt,
      }),
    } as never,
    {} as never,
    {} as never,
    { signAsync: jest.fn().mockResolvedValue('access-token') } as never,
    { configured: false } as never,
    {} as never,
    {
      getOrThrow: (key: string) => {
        switch (key) {
          case 'REFRESH_TOKEN_TTL_DAYS':
            return 30;
          case 'REFRESH_TOKEN_REUSE_GRACE_SECONDS':
            return options.graceSeconds ?? 10;
          case 'WEB_PUBLIC_URL':
            return 'https://example.test';
          case 'REQUIRE_VERIFIED_EMAIL':
            return false;
          default:
            throw new Error(`unexpected config key: ${key}`);
        }
      },
    } as never,
  );

  return { service, rows, updateMany, create, updateManyCalls };
}

describe('AuthService refresh-token reuse detection', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rotates an active token inside the same session family', async () => {
    const rawToken = 'active-refresh-token';
    const row = fakeRefreshRow({
      tokenHash: hashRefreshToken(rawToken),
      sessionId: 'session-1',
    });
    const { service, rows, updateManyCalls } = makeRefreshService({
      rows: [row],
    });

    const session = await service.refresh(rawToken, 'agent/1');

    expect(session.accessToken).toBe('access-token');
    expect(session.refreshToken).not.toBe(rawToken);
    expect(row.revokedAt).toBeInstanceOf(Date);
    expect(
      rows.find(
        (candidate) =>
          candidate.tokenHash === hashRefreshToken(session.refreshToken),
      ),
    ).toEqual(
      expect.objectContaining({
        userId: REFRESH_USER.id,
        sessionId: 'session-1',
        userAgent: 'agent/1',
        revokedAt: null,
      }),
    );
    // Only the id-guarded rotation ran, never a family revocation.
    expect(
      updateManyCalls.every((call) => call.where.sessionId === undefined),
    ).toBe(true);
  });

  it('lets exactly one of two parallel refreshes with the same cookie win', async () => {
    const rawToken = 'parallel-refresh-token';
    const row = fakeRefreshRow({ tokenHash: hashRefreshToken(rawToken) });
    const { service, create, updateManyCalls } = makeRefreshService({
      rows: [row],
      // First transaction flips revokedAt, the second loses the guard.
      updateManyResults: [{ count: 1 }, { count: 0 }],
    });

    const results = await Promise.allSettled([
      service.refresh(rawToken),
      service.refresh(rawToken),
    ]);

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);

    const rejected = results.find((result) => result.status === 'rejected');
    expect(rejected).toBeDefined();

    if (rejected?.status === 'rejected') {
      expect(rejected.reason).toBeInstanceOf(UnauthorizedException);
    }

    expect(create).toHaveBeenCalledTimes(1);
    expect(updateManyCalls).toHaveLength(2);
    expect(updateManyCalls.every((call) => call.where.id !== undefined)).toBe(
      true,
    );
    expect(
      updateManyCalls.some((call) => call.where.sessionId !== undefined),
    ).toBe(false);
  });

  it('revokes the whole session family when a rotated token is replayed after the grace window', async () => {
    const now = Date.now();
    const replayedToken = 'replayed-refresh-token';
    const successorToken = 'successor-refresh-token';
    const otherSessionToken = 'other-session-refresh-token';
    const rows = [
      fakeRefreshRow({
        id: 'refresh-replayed',
        sessionId: 'session-1',
        tokenHash: hashRefreshToken(replayedToken),
        revokedAt: new Date(now - 11_000),
      }),
      fakeRefreshRow({
        id: 'refresh-successor',
        sessionId: 'session-1',
        tokenHash: hashRefreshToken(successorToken),
      }),
      fakeRefreshRow({
        id: 'refresh-other-session',
        sessionId: 'session-2',
        tokenHash: hashRefreshToken(otherSessionToken),
      }),
    ];
    const { service, updateManyCalls } = makeRefreshService({
      rows,
      graceSeconds: 10,
    });
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    await expect(service.refresh(replayedToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(rows[1]?.revokedAt).toBeInstanceOf(Date);
    // Family revocation is scoped to the replayed token's session id.
    expect(rows[2]?.revokedAt).toBeNull();
    expect(
      updateManyCalls.filter((call) => call.where.sessionId !== undefined),
    ).toHaveLength(1);

    const messages = warn.mock.calls.map((call) => String(call[0])).join('\n');
    expect(messages).toContain('refresh_token_reuse_detected');
    expect(messages).toContain('sessionId=session-1');
    expect(messages).toContain('action=session_family_revoked');
    expect(messages).not.toContain(replayedToken);
    expect(messages).not.toContain(hashRefreshToken(replayedToken));

    // The token minted by the legitimate rotation is dead as well.
    await expect(service.refresh(successorToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(
      updateManyCalls.filter((call) => call.where.sessionId !== undefined),
    ).toHaveLength(1);
  });

  it('does not revoke the family when a rotated token is replayed inside the grace window', async () => {
    const now = Date.now();
    const replayedToken = 'just-rotated-refresh-token';
    const successorToken = 'live-successor-refresh-token';
    const rows = [
      fakeRefreshRow({
        id: 'refresh-replayed',
        sessionId: 'session-1',
        tokenHash: hashRefreshToken(replayedToken),
        revokedAt: new Date(now - 5_000),
      }),
      fakeRefreshRow({
        id: 'refresh-successor',
        sessionId: 'session-1',
        tokenHash: hashRefreshToken(successorToken),
      }),
    ];
    const { service, updateManyCalls } = makeRefreshService({
      rows,
      graceSeconds: 10,
    });
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    await expect(service.refresh(replayedToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(rows[1]?.revokedAt).toBeNull();
    expect(updateManyCalls).toHaveLength(0);
    expect(warn).not.toHaveBeenCalled();

    // A concurrent refresh is rejected only for the loser; the winner's
    // token still works because the family was left untouched.
    const session = await service.refresh(successorToken);
    expect(session.accessToken).toBe('access-token');
  });
});

interface CredentialHarnessOptions {
  prismaUser?: Record<string, unknown> | null;
  transactionUserLookups?: Array<Record<string, unknown> | null>;
  consumeResult?: { userId: string; newEmail: string | null };
}

/**
 * Minimal transaction-client stand-in for the credential flows. It records
 * which tables are touched so the tests can pin the revocation matrix.
 */
function makeCredentialHarness(options: CredentialHarnessOptions = {}) {
  const apiKeyUpdateMany = jest.fn().mockResolvedValue({ count: 2 });
  const refreshTokenUpdateMany = jest.fn().mockResolvedValue({ count: 3 });
  const userUpdate = jest.fn().mockResolvedValue({});
  const txUserFindUnique = jest.fn();

  for (const lookup of options.transactionUserLookups ?? []) {
    txUserFindUnique.mockResolvedValueOnce(lookup);
  }

  const tx = {
    user: { findUnique: txUserFindUnique, update: userUpdate },
    refreshToken: { updateMany: refreshTokenUpdateMany },
    apiKey: { updateMany: apiKeyUpdateMany },
  };
  const transaction = jest.fn(
    (callback: (client: typeof tx) => unknown) =>
      Promise.resolve(callback(tx)) as unknown,
  );
  const prisma = {
    $transaction: transaction,
    user: {
      findUnique: jest.fn().mockResolvedValue(options.prismaUser ?? null),
    },
  };
  const invalidateForUser = jest.fn().mockResolvedValue(undefined);
  const authTokenService = {
    consume: jest
      .fn()
      .mockResolvedValue(
        options.consumeResult ?? { userId: 'user-1', newEmail: null },
      ),
    invalidateForUser,
  };
  const send = jest.fn().mockResolvedValue(undefined);
  const configValues: Record<string, unknown> = {
    REFRESH_TOKEN_TTL_DAYS: 30,
    REFRESH_TOKEN_REUSE_GRACE_SECONDS: 10,
    WEB_PUBLIC_URL: 'https://example.test',
    REQUIRE_VERIFIED_EMAIL: false,
  };

  const service = new AuthService(
    prisma as never,
    {} as never,
    {} as never,
    {
      hash: jest.fn().mockResolvedValue('new-hash'),
      verify: jest
        .fn()
        .mockResolvedValueOnce(true) // current password matches
        .mockResolvedValueOnce(false), // new password differs
      verifyDummy: jest.fn(),
    },
    { signAsync: jest.fn() } as never,
    { configured: false, send } as never,
    authTokenService as never,
    { getOrThrow: (key: string) => configValues[key] } as never,
  );

  return {
    service,
    apiKeyUpdateMany,
    refreshTokenUpdateMany,
    invalidateForUser,
    transaction,
    userUpdate,
    txUserFindUnique,
  };
}

describe('AuthService credential-change revocation', () => {
  it('resetPassword revokes refresh tokens and API keys and burns pending credential tokens in one transaction', async () => {
    const harness = makeCredentialHarness({
      transactionUserLookups: [
        { id: 'user-1', email: 'user@example.com', disabledAt: null },
      ],
    });

    await harness.service.resetPassword('raw-reset-token', 'NewPassword123!');

    expect(harness.transaction).toHaveBeenCalledTimes(1);
    expect(harness.refreshTokenUpdateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(harness.apiKeyUpdateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });

    const refreshArgs = harness.refreshTokenUpdateMany.mock.calls[0]?.[0] as {
      data: { revokedAt: Date };
    };
    const apiKeyArgs = harness.apiKeyUpdateMany.mock.calls[0]?.[0] as {
      data: { revokedAt: Date };
    };

    // One timestamp for both tables, so no key slips in between.
    expect(apiKeyArgs.data.revokedAt).toBe(refreshArgs.data.revokedAt);
    expect(harness.invalidateForUser.mock.calls).toEqual([
      ['user-1', AuthTokenPurpose.PASSWORD_RESET, expect.anything()],
      ['user-1', AuthTokenPurpose.EMAIL_CHANGE, expect.anything()],
    ]);
  });

  it('changePassword burns pending credential tokens but keeps API keys', async () => {
    const harness = makeCredentialHarness({
      prismaUser: {
        id: 'user-1',
        email: 'user@example.com',
        passwordHash: 'stored-hash',
        disabledAt: null,
      },
    });

    await harness.service.changePassword(
      'user-1',
      'current-password',
      'NewPassword123!',
      'raw-refresh-token',
    );

    expect(harness.apiKeyUpdateMany).not.toHaveBeenCalled();
    expect(harness.refreshTokenUpdateMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        revokedAt: null,
        tokenHash: { not: hashRefreshToken('raw-refresh-token') },
      },
      data: { revokedAt: expect.any(Date) },
    });
    expect(harness.invalidateForUser.mock.calls.map((call) => call[1])).toEqual(
      [AuthTokenPurpose.PASSWORD_RESET, AuthTokenPurpose.EMAIL_CHANGE],
    );
  });

  it('confirmEmailChange burns sibling pending links and keeps API keys', async () => {
    const harness = makeCredentialHarness({
      consumeResult: { userId: 'user-1', newEmail: 'new@example.com' },
      transactionUserLookups: [
        { id: 'user-1', email: 'old@example.com', disabledAt: null },
        null, // the new email is free
      ],
    });

    await harness.service.confirmEmailChange('raw-email-token');

    expect(harness.apiKeyUpdateMany).not.toHaveBeenCalled();
    expect(harness.invalidateForUser.mock.calls.map((call) => call[1])).toEqual(
      [AuthTokenPurpose.PASSWORD_RESET, AuthTokenPurpose.EMAIL_CHANGE],
    );
  });

  it('revokeAllSessions revokes refresh sessions and pending credential tokens but keeps API keys', async () => {
    const harness = makeCredentialHarness();

    await harness.service.revokeAllSessions('user-1');

    expect(harness.refreshTokenUpdateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(harness.apiKeyUpdateMany).not.toHaveBeenCalled();
    expect(harness.invalidateForUser).toHaveBeenCalledTimes(2);
  });
});

const TIMING_CONFIG: Record<string, unknown> = {
  REFRESH_TOKEN_TTL_DAYS: 30,
  REFRESH_TOKEN_REUSE_GRACE_SECONDS: 10,
  WEB_PUBLIC_URL: 'https://example.test',
  REQUIRE_VERIFIED_EMAIL: false,
};

const TIMING_USER = {
  id: 'user-1',
  email: 'user@example.com',
  displayName: null,
  role: 'USER',
  emailVerifiedAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  passwordHash: 'stored-hash',
  disabledAt: null,
  deletionRequestedAt: null,
};

function flushAsyncWork(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function makeLoginService(user: typeof TIMING_USER | null) {
  const verify = jest.fn().mockResolvedValue(false);
  const verifyDummy = jest.fn().mockResolvedValue(undefined);

  const service = new AuthService(
    {
      user: { update: jest.fn().mockResolvedValue({}) },
      refreshToken: { create: jest.fn().mockResolvedValue({}) },
    } as never,
    {
      findAuthByEmail: jest.fn().mockResolvedValue(user),
      toPublicUser: (record: unknown) => record,
    } as never,
    {} as never,
    { verify, verifyDummy } as never,
    { signAsync: jest.fn().mockResolvedValue('access-token') } as never,
    { configured: false } as never,
    {} as never,
    { getOrThrow: (key: string) => TIMING_CONFIG[key] } as never,
  );

  return { service, verify, verifyDummy };
}

describe('AuthService login timing', () => {
  it('verifies a dummy hash when the email is unknown', async () => {
    const { service, verifyDummy } = makeLoginService(null);

    const error = (await service
      .login({ email: 'missing@example.com', password: 'secret-password' })
      .catch((caught: unknown) => caught)) as UnauthorizedException;

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toEqual({
      code: 'UNAUTHORIZED',
      message: 'invalid email or password',
    });
    expect(verifyDummy).toHaveBeenCalledWith('secret-password');
  });

  it('returns the same 401 body for a wrong password on a known email', async () => {
    const { service, verify, verifyDummy } = makeLoginService(TIMING_USER);

    const error = (await service
      .login({ email: 'user@example.com', password: 'wrong-password' })
      .catch((caught: unknown) => caught)) as UnauthorizedException;

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect(error.getResponse()).toEqual({
      code: 'UNAUTHORIZED',
      message: 'invalid email or password',
    });
    expect(verify).toHaveBeenCalledWith('stored-hash', 'wrong-password');
    expect(verifyDummy).not.toHaveBeenCalled();
  });
});

function makeForgotPasswordService(options: {
  user: {
    id: string;
    email: string;
    disabledAt: Date | null;
    passwordHash?: string | null;
  } | null;
  send: jest.Mock;
  issue?: jest.Mock;
}) {
  const issue = options.issue ?? jest.fn().mockResolvedValue('reset-token');
  const findUnique = jest.fn().mockResolvedValue(options.user);

  const service = new AuthService(
    { user: { findUnique }, refreshToken: { create: jest.fn() } } as never,
    {} as never,
    {} as never,
    { verify: jest.fn(), verifyDummy: jest.fn() } as never,
    {} as never,
    { configured: true, send: options.send } as never,
    { issue } as never,
    { getOrThrow: (key: string) => TIMING_CONFIG[key] } as never,
  );

  return { service, issue, findUnique };
}

describe('AuthService password reset request timing', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not wait for token issuance or mail delivery', async () => {
    // Never resolves: awaiting it would hang the request path.
    const pendingMail = new Promise<void>(() => undefined);
    const send = jest.fn().mockReturnValue(pendingMail);
    const { service, issue } = makeForgotPasswordService({
      user: { id: 'user-1', email: 'user@example.com', disabledAt: null },
      send,
    });

    await expect(
      service.requestPasswordReset(' User@Example.com '),
    ).resolves.toBeUndefined();

    await flushAsyncWork();

    expect(issue).toHaveBeenCalledWith(
      'user-1',
      AuthTokenPurpose.PASSWORD_RESET,
    );
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('logs a warning when the detached mail fails', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const send = jest.fn().mockRejectedValue(new Error('smtp down'));
    const { service } = makeForgotPasswordService({
      user: { id: 'user-1', email: 'user@example.com', disabledAt: null },
      send,
    });

    await service.requestPasswordReset('user@example.com');
    await flushAsyncWork();

    const messages = warn.mock.calls.map((call) => String(call[0])).join('\n');
    expect(messages).toContain('password_reset_mail_failed');
    expect(messages).toContain('userId=user-1');
    expect(messages).toContain('errorName=Error');
  });

  it('does nothing for an unknown or disabled account', async () => {
    const users = [
      null,
      { id: 'user-1', email: 'user@example.com', disabledAt: new Date() },
    ];

    for (const user of users) {
      const send = jest.fn();
      const { service, issue } = makeForgotPasswordService({ user, send });

      await service.requestPasswordReset('user@example.com');
      await flushAsyncWork();

      expect(issue).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    }
  });

  it('throws 409 PASSWORD_NOT_SET for a phone-only account without mailing it', async () => {
    const send = jest.fn();
    const { service, issue } = makeForgotPasswordService({
      user: {
        id: 'user-otp',
        email: 'otp+09123456789@phone.signalo.invalid',
        disabledAt: null,
        passwordHash: null,
      },
      send,
    });

    const error = (await service
      .requestPasswordReset('otp+09123456789@phone.signalo.invalid')
      .catch((caught: unknown) => caught)) as ConflictException;

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({
      code: 'PASSWORD_NOT_SET',
      message:
        'account uses OTP login; set a password after OTP verification is not available yet',
    });
    expect(issue).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});

describe('normalizeIranianPhone', () => {
  it.each([
    ['09123456789', '09123456789'],
    ['+989123456789', '09123456789'],
    ['989123456789', '09123456789'],
    ['00989123456789', '09123456789'],
    ['+98 912-345 6789', '09123456789'],
    ['۰۹۱۲۳۴۵۶۷۸۹', '09123456789'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizeIranianPhone(input)).toBe(expected);
  });

  it.each(['8123456789', '0912345678', '091234567890', 'abc', ''])(
    'rejects %s',
    (input) => {
      expect(normalizeIranianPhone(input)).toBeNull();
    },
  );
});

const OTP_USER = {
  id: 'user-otp',
  email: 'otp+09123456789@phone.signalo.invalid',
  phone: '09123456789',
  displayName: null,
  role: 'USER' as const,
  emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  passwordHash: null,
  disabledAt: null,
  deletionRequestedAt: null,
};

function makeOtpHarness(options: {
  existingUser?: typeof OTP_USER | null;
  token?: Record<string, unknown> | null;
  smsConfigured?: boolean;
}) {
  const txUserFindUnique = jest
    .fn()
    .mockResolvedValue(options.existingUser ?? null);
  const txUserCreate = jest.fn().mockResolvedValue(OTP_USER);
  const txUserUpdate = jest.fn().mockResolvedValue({});
  const txAuthUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
  const txAuthCreate = jest.fn().mockResolvedValue({});
  const txAuthFindFirst = jest.fn().mockResolvedValue(options.token ?? null);
  const txAuthUpdate = jest.fn().mockResolvedValue({});
  // Locked-row read: mirrors the snake_case columns of the raw SELECT.
  const txQueryRaw = jest.fn().mockImplementation(() =>
    Promise.resolve(
      options.token
        ? [
            {
              id: options.token['id'] ?? 'token-1',
              token_hash: options.token['tokenHash'] ?? '',
              attempts: options.token['attempts'] ?? 0,
              expires_at: options.token['expiresAt'] ?? new Date(),
              used_at: options.token['usedAt'] ?? null,
            },
          ]
        : [],
    ),
  );

  const tx = {
    $queryRaw: txQueryRaw,
    user: {
      findUnique: txUserFindUnique,
      create: txUserCreate,
      update: txUserUpdate,
    },
    authToken: {
      updateMany: txAuthUpdateMany,
      create: txAuthCreate,
      findFirst: txAuthFindFirst,
      update: txAuthUpdate,
    },
  };

  const createFreeForUser = jest.fn().mockResolvedValue({});
  const ensureActiveSubscriptionInTransaction = jest.fn().mockResolvedValue({});
  const sendOtpCode = jest.fn().mockResolvedValue(undefined);
  const signAsync = jest.fn().mockResolvedValue('access-token');

  const service = new AuthService(
    {
      $transaction: (callback: (client: typeof tx) => unknown) =>
        Promise.resolve(callback(tx)),
      user: { update: jest.fn().mockResolvedValue({}) },
      refreshToken: { create: jest.fn().mockResolvedValue({}) },
    } as never,
    {
      toPublicUser: (record: typeof OTP_USER) => ({
        id: record.id,
        email: record.email,
        displayName: record.displayName,
        role: record.role,
        emailVerifiedAt: record.emailVerifiedAt,
        createdAt: record.createdAt,
      }),
    } as never,
    { createFreeForUser, ensureActiveSubscriptionInTransaction } as never,
    {
      hash: jest.fn(),
      verify: jest.fn(),
      verifyDummy: jest.fn().mockResolvedValue(undefined),
    },
    { signAsync } as never,
    { configured: false } as never,
    {} as never,
    { getOrThrow: (key: string) => TIMING_CONFIG[key] } as never,
    {
      configured: options.smsConfigured ?? true,
      sendOtpCode,
    } as never,
  );

  return {
    service,
    txUserFindUnique,
    txUserCreate,
    txUserUpdate,
    txAuthUpdateMany,
    txAuthCreate,
    txAuthFindFirst,
    txAuthUpdate,
    txQueryRaw,
    createFreeForUser,
    ensureActiveSubscriptionInTransaction,
    sendOtpCode,
    signAsync,
  };
}

async function captureOtpError(
  promise: Promise<unknown>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(HttpException);
    const httpError = error as HttpException;
    return {
      status: httpError.getStatus(),
      body: httpError.getResponse() as Record<string, unknown>,
    };
  }
  throw new Error('expected promise to reject');
}

function makeOtpToken(overrides: Record<string, unknown> = {}) {
  return {
    id: 'token-1',
    userId: OTP_USER.id,
    purpose: AuthTokenPurpose.OTP_LOGIN,
    tokenHash: hashAuthToken('123456'),
    attempts: 0,
    expiresAt: new Date(Date.now() + 5 * 60_000),
    usedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

describe('AuthService phone OTP', () => {
  it('creates a phone-only account with a free subscription for an unknown number', async () => {
    const harness = makeOtpHarness({ existingUser: null });

    await harness.service.requestOtp('+989123456789');

    expect(harness.txUserCreate).toHaveBeenCalledWith({
      data: {
        phone: '09123456789',
        email: 'otp+09123456789@phone.signalo.invalid',
        passwordHash: null,
        emailVerifiedAt: expect.any(Date),
      },
    });
    expect(harness.createFreeForUser).toHaveBeenCalledWith(
      expect.anything(),
      OTP_USER.id,
    );
    expect(harness.txAuthUpdateMany).toHaveBeenCalledWith({
      where: {
        userId: OTP_USER.id,
        purpose: AuthTokenPurpose.OTP_LOGIN,
        usedAt: null,
      },
      data: { usedAt: expect.any(Date) },
    });

    expect(harness.sendOtpCode).toHaveBeenCalledTimes(1);
    const [phone, code] = harness.sendOtpCode.mock.calls[0] as [string, string];
    expect(phone).toBe('09123456789');
    expect(code).toMatch(/^\d{6}$/);

    const createData = harness.txAuthCreate.mock.calls[0][0].data as {
      tokenHash: string;
      purpose: AuthTokenPurpose;
      attempts: number;
      expiresAt: Date;
    };
    expect(createData.tokenHash).toBe(hashAuthToken(code));
    expect(createData.purpose).toBe(AuthTokenPurpose.OTP_LOGIN);
    expect(createData.attempts).toBe(0);
    const ttlMs = createData.expiresAt.getTime() - Date.now();
    expect(ttlMs).toBeGreaterThan(4 * 60_000);
    expect(ttlMs).toBeLessThanOrEqual(5 * 60_000);
  });

  it('reuses the existing account without creating a subscription again', async () => {
    const harness = makeOtpHarness({ existingUser: OTP_USER });

    await harness.service.requestOtp('09123456789');

    expect(harness.txUserCreate).not.toHaveBeenCalled();
    expect(harness.createFreeForUser).not.toHaveBeenCalled();
    expect(harness.sendOtpCode).toHaveBeenCalledTimes(1);
  });

  it('retries with a regenerated code when the token hash collides (P2002)', async () => {
    const harness = makeOtpHarness({ existingUser: OTP_USER });
    harness.txAuthCreate
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('unique constraint', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['token_hash'] },
        }),
      )
      .mockResolvedValueOnce({});

    await harness.service.requestOtp('09123456789');

    expect(harness.txAuthCreate).toHaveBeenCalledTimes(2);
    const firstHash = (
      harness.txAuthCreate.mock.calls[0][0] as { data: { tokenHash: string } }
    ).data.tokenHash;
    const secondHash = (
      harness.txAuthCreate.mock.calls[1][0] as { data: { tokenHash: string } }
    ).data.tokenHash;
    expect(secondHash).not.toBe(firstHash);
    expect(harness.sendOtpCode).toHaveBeenCalledTimes(1);
    const [, sentCode] = harness.sendOtpCode.mock.calls[0] as [string, string];
    expect(hashAuthToken(sentCode)).toBe(secondHash);
  });

  it('re-fetches the existing user when find-or-create loses the race (P2002)', async () => {
    const harness = makeOtpHarness({ existingUser: null });
    harness.txUserFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(OTP_USER);
    harness.txUserCreate.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('unique constraint', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['phone'] },
      }),
    );

    await harness.service.requestOtp('09123456789');

    // The winner created the account (and its free subscription); the retry
    // reuses it and ensures the subscription idempotently, without creating
    // a second free subscription.
    expect(harness.createFreeForUser).not.toHaveBeenCalled();
    expect(harness.ensureActiveSubscriptionInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      OTP_USER.id,
    );
    expect(harness.txAuthCreate).toHaveBeenCalledTimes(1);
    expect(harness.sendOtpCode).toHaveBeenCalledTimes(1);
  });

  it('rejects with 503 SMS_NOT_CONFIGURED when SMS delivery is disabled', async () => {
    const harness = makeOtpHarness({
      existingUser: null,
      smsConfigured: false,
    });

    const error = await captureOtpError(
      harness.service.requestOtp('09123456789'),
    );

    expect(error.status).toBe(503);
    expect(error.body).toMatchObject({ code: 'SMS_NOT_CONFIGURED' });
    expect(harness.txUserCreate).not.toHaveBeenCalled();
    expect(harness.sendOtpCode).not.toHaveBeenCalled();
  });

  it('rejects an invalid phone number with 400', async () => {
    const harness = makeOtpHarness({ existingUser: null });

    const error = await captureOtpError(
      harness.service.requestOtp('8123456789'),
    );

    expect(error.status).toBe(400);
    expect(error.body).toMatchObject({ code: 'INVALID_PHONE' });
  });

  it('verifies a correct code, consumes the token and starts a session', async () => {
    const harness = makeOtpHarness({
      existingUser: OTP_USER,
      token: makeOtpToken(),
    });

    const session = await harness.service.verifyOtp(
      '+989123456789',
      '123456',
      'agent/1',
    );

    expect(session.accessToken).toBe('access-token');
    expect(session.user.id).toBe(OTP_USER.id);
    // The AuthToken row is locked (SELECT ... FOR UPDATE) before the
    // single-use consume via updateMany guarded on usedAt being null.
    const [lockStrings] = harness.txQueryRaw.mock.calls[0] as [
      string[],
      ...unknown[],
    ];
    expect(lockStrings.join('')).toContain('"auth_tokens"');
    expect(lockStrings.join('')).toContain('FOR UPDATE');
    expect(harness.txQueryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      harness.txAuthUpdateMany.mock.invocationCallOrder[0] ?? 0,
    );
    expect(harness.txAuthUpdateMany).toHaveBeenCalledWith({
      where: { id: 'token-1', usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
    expect(harness.txAuthUpdate).not.toHaveBeenCalled();
    expect(harness.txUserUpdate).toHaveBeenCalledWith({
      where: { id: OTP_USER.id },
      data: { lastLoginAt: expect.any(Date) },
    });
  });

  it('rejects with 401 when the token was already consumed by a concurrent verify', async () => {
    const harness = makeOtpHarness({
      existingUser: OTP_USER,
      token: makeOtpToken(),
    });
    harness.txAuthUpdateMany.mockResolvedValueOnce({ count: 0 });

    const error = await captureOtpError(
      harness.service.verifyOtp('09123456789', '123456'),
    );

    expect(error.status).toBe(401);
    expect(error.body).toMatchObject({ code: 'INVALID_OTP' });
    expect(harness.signAsync).not.toHaveBeenCalled();
    expect(harness.txUserUpdate).not.toHaveBeenCalled();
  });

  it('rejects a wrong code with 401 and increments attempts', async () => {
    const harness = makeOtpHarness({
      existingUser: OTP_USER,
      token: makeOtpToken({ attempts: 0 }),
    });

    const error = await captureOtpError(
      harness.service.verifyOtp('09123456789', '000000'),
    );

    expect(error.status).toBe(401);
    expect(error.body).toMatchObject({ code: 'INVALID_OTP' });
    // The increment happens under the FOR UPDATE lock taken before it.
    expect(harness.txQueryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      harness.txAuthUpdate.mock.invocationCallOrder[0] ?? 0,
    );
    expect(harness.txAuthUpdate).toHaveBeenCalledWith({
      where: { id: 'token-1' },
      data: { attempts: 1 },
    });
  });

  it('invalidates the token after the fifth wrong attempt', async () => {
    const harness = makeOtpHarness({
      existingUser: OTP_USER,
      token: makeOtpToken({ attempts: 4 }),
    });

    const error = await captureOtpError(
      harness.service.verifyOtp('09123456789', '000000'),
    );

    expect(error.status).toBe(401);
    expect(harness.txAuthUpdate).toHaveBeenCalledWith({
      where: { id: 'token-1' },
      data: { attempts: 5, usedAt: expect.any(Date) },
    });
  });

  it('rejects an expired code with 401 without counting an attempt', async () => {
    const harness = makeOtpHarness({
      existingUser: OTP_USER,
      token: makeOtpToken({
        expiresAt: new Date(Date.now() - 1000),
      }),
    });

    const error = await captureOtpError(
      harness.service.verifyOtp('09123456789', '123456'),
    );

    expect(error.status).toBe(401);
    expect(error.body).toMatchObject({ code: 'INVALID_OTP' });
    expect(harness.txAuthUpdate).not.toHaveBeenCalled();
  });

  it('rejects password login for a phone-only account (null passwordHash)', async () => {
    const verify = jest.fn().mockResolvedValue(false);
    const verifyDummy = jest.fn().mockResolvedValue(undefined);
    const service = new AuthService(
      {
        user: { update: jest.fn().mockResolvedValue({}) },
        refreshToken: { create: jest.fn().mockResolvedValue({}) },
      } as never,
      {
        findAuthByEmail: jest.fn().mockResolvedValue(OTP_USER),
        toPublicUser: (record: unknown) => record,
      } as never,
      {} as never,
      { verify, verifyDummy } as never,
      { signAsync: jest.fn().mockResolvedValue('access-token') } as never,
      { configured: false } as never,
      {} as never,
      { getOrThrow: (key: string) => TIMING_CONFIG[key] } as never,
    );

    const error = await captureOtpError(
      service.login({
        email: OTP_USER.email,
        password: 'secret-password',
      }),
    );

    expect(error.status).toBe(401);
    expect(error.body).toMatchObject({
      code: 'UNAUTHORIZED',
      message: 'invalid email or password',
    });
    expect(verify).not.toHaveBeenCalled();
    expect(verifyDummy).toHaveBeenCalledWith('secret-password');
  });
});
