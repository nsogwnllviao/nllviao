import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthTokenPurpose, Prisma } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import {
  emailChangeEmail,
  emailChangedEmail,
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
} from '../mail/templates';
import { SmsService } from '../sms/sms.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { UsersService } from '../users/users.service';
import { PublicUser } from '../users/users.types';
import { ACCESS_TOKEN_TYPE } from './auth.constants';
import {
  AccessTokenPayload,
  RegisterResult,
  SessionResult,
  SessionSummary,
} from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AuthTokenService, hashAuthToken } from './services/auth-token.service';
import { PasswordHasher } from './services/password-hasher.service';
import { generateRefreshToken, hashRefreshToken } from './utils/refresh-token';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/**
 * Result of the refresh transaction. The reuse case is returned (not thrown)
 * so the transaction commits the family revocation before the caller turns it
 * into a 401.
 */
type RefreshTransactionOutcome =
  | { kind: 'session'; session: SessionResult }
  | {
      kind: 'reuse';
      userId: string;
      sessionId: string;
      revokedTokens: number;
    };

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'UNAUTHORIZED',
    message: 'invalid email or password',
  });
}

function invalidRefreshToken(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'UNAUTHORIZED',
    message: 'invalid refresh token',
  });
}

function accountDisabled(): ForbiddenException {
  return new ForbiddenException({
    code: 'ACCOUNT_DISABLED',
    message: 'account is disabled',
  });
}

function emailNotVerified(): ForbiddenException {
  return new ForbiddenException({
    code: 'EMAIL_NOT_VERIFIED',
    message: 'email verification required',
  });
}

function emailTaken(): ConflictException {
  return new ConflictException({
    code: 'EMAIL_TAKEN',
    message: 'email is already registered',
  });
}

const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_ATTEMPTS = 5;

function invalidPhone(): BadRequestException {
  return new BadRequestException({
    code: 'INVALID_PHONE',
    message: 'invalid phone number',
  });
}

function invalidOtp(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'INVALID_OTP',
    message: 'invalid otp code',
  });
}

function smsNotConfigured(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: 'SMS_NOT_CONFIGURED',
    message: 'sms delivery is not configured',
  });
}

export function passwordNotSet(): ConflictException {
  return new ConflictException({
    code: 'PASSWORD_NOT_SET',
    message:
      'account uses OTP login; set a password after OTP verification is not available yet',
  });
}

function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function uniqueViolationTarget(error: unknown): string {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    const meta = error.meta as { target?: unknown } | undefined;
    const target = meta?.target;

    if (Array.isArray(target)) {
      return target.map((entry) => String(entry)).join(',');
    }

    if (typeof target === 'string') {
      return target;
    }
  }

  return '';
}

/**
 * Normalizes an Iranian mobile number to the canonical `09xxxxxxxxx` form.
 * Accepts `+98…`, `98…`, `0098…` and `09…` inputs (spaces/dashes tolerated,
 * Persian/Arabic digits folded to ASCII). Returns null for anything else.
 */
export function normalizeIranianPhone(input: unknown): string | null {
  if (typeof input !== 'string') {
    return null;
  }

  const ascii = input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s\-()]/g, '');

  const international =
    /^\+98(9\d{9})$/.exec(ascii) ??
    /^0098(9\d{9})$/.exec(ascii) ??
    /^98(9\d{9})$/.exec(ascii);

  if (international) {
    return `0${international[1]}`;
  }

  return /^09\d{9}$/.test(ascii) ? ascii : null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly refreshTokenTtlDays: number;
  private readonly refreshReuseGraceMs: number;
  private readonly webPublicUrl: string;
  private readonly requireVerifiedEmail: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly authTokenService: AuthTokenService,
    config: ConfigService,
    // Optional only so the pre-existing unit harnesses (which construct this
    // service positionally without SMS) keep compiling; Nest always injects
    // the real SmsService and the OTP paths reject when it is missing.
    private readonly smsService?: SmsService,
  ) {
    this.refreshTokenTtlDays = config.getOrThrow<number>(
      'REFRESH_TOKEN_TTL_DAYS',
    );
    this.refreshReuseGraceMs =
      config.getOrThrow<number>('REFRESH_TOKEN_REUSE_GRACE_SECONDS') * 1000;
    this.webPublicUrl = config.getOrThrow<string>('WEB_PUBLIC_URL');
    this.requireVerifiedEmail = config.getOrThrow<boolean>(
      'REQUIRE_VERIFIED_EMAIL',
    );
  }

  async register(
    dto: RegisterDto,
    userAgent?: string,
  ): Promise<RegisterResult> {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await this.passwordHasher.hash(dto.password);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await this.usersService.create(
          { email, passwordHash },
          tx,
        );

        await this.subscriptionsService.createFreeForUser(tx, created.id);

        return created;
      });

      // With the flag on, registration must not hand out a usable session:
      // login/refresh stay blocked until the address is verified (issue #38).
      const result: RegisterResult = this.requireVerifiedEmail
        ? { user, requiresEmailVerification: true }
        : await this.issueSession(user, userAgent);

      // Verification is deliberately non-blocking. A mail failure must never
      // roll back a successfully created account.
      if (this.mailService.configured) {
        await this.sendVerificationEmail(user).catch((error: unknown) => {
          this.logger.warn(
            `verification_mail_failed userId=${user.id} errorName=${
              error instanceof Error ? error.name : 'UnknownError'
            }`,
          );
        });
      }

      return result;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'email already registered',
        });
      }

      throw error;
    }
  }

  async login(dto: LoginDto, userAgent?: string): Promise<SessionResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.usersService.findAuthByEmail(email);

    if (!user || user.passwordHash === null) {
      // Pay the same Argon2id cost as the wrong-password path below:
      // skipping it made unknown emails answer in ~1ms instead of ~30ms,
      // which leaks whether an address is registered (issue #70). Phone-only
      // (OTP) accounts land here too: they have no password credential.
      await this.passwordHasher.verifyDummy(dto.password);
      throw invalidCredentials();
    }

    const passwordMatches = await this.passwordHasher.verify(
      user.passwordHash,
      dto.password,
    );

    if (!passwordMatches) {
      throw invalidCredentials();
    }

    if (user.disabledAt !== null) {
      throw accountDisabled();
    }

    if (this.requireVerifiedEmail && user.emailVerifiedAt === null) {
      throw emailNotVerified();
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueSession(this.usersService.toPublicUser(user), userAgent);
  }

  /**
   * Requests a 6-digit OTP code for a mobile number. Unknown numbers get a
   * phone-only account (synthetic internal email, no password, verified
   * phone, free subscription) created in the same transaction that
   * invalidates any previous unused code and stores the new code's SHA-256
   * hash (5-minute expiry). Delivery goes through SmsService; when SMS is
   * disabled the request fails with 503 before anything is written.
   */
  async requestOtp(phoneInput: string): Promise<void> {
    const phone = normalizeIranianPhone(phoneInput);

    if (!phone) {
      throw invalidPhone();
    }

    if (!this.smsService?.configured) {
      throw smsNotConfigured();
    }

    let code = generateOtpCode();
    let tokenHash = hashAuthToken(code);
    // Set when a previous attempt lost the find-or-create race (P2002 on
    // phone/email): the retry re-fetches the winner's account in a fresh
    // transaction (the failed attempt's transaction is aborted by Postgres)
    // and ensures its free subscription idempotently instead of creating
    // a duplicate.
    let userRaceRefetch = false;
    const maxAttempts = 5;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const now = new Date();

      try {
        await this.prisma.$transaction(async (tx) => {
          let user = await tx.user.findUnique({ where: { phone } });

          if (!user) {
            user = await tx.user.create({
              data: {
                phone,
                email: `otp+${phone}@phone.signalo.invalid`,
                passwordHash: null,
                emailVerifiedAt: now,
              },
            });

            await this.subscriptionsService.createFreeForUser(tx, user.id);
          } else if (user.disabledAt !== null) {
            throw accountDisabled();
          } else if (userRaceRefetch) {
            await this.subscriptionsService.ensureActiveSubscriptionInTransaction?.(
              tx,
              user.id,
            );
          }

          await tx.authToken.updateMany({
            where: {
              userId: user.id,
              purpose: AuthTokenPurpose.OTP_LOGIN,
              usedAt: null,
            },
            data: { usedAt: now },
          });

          await tx.authToken.create({
            data: {
              userId: user.id,
              purpose: AuthTokenPurpose.OTP_LOGIN,
              tokenHash,
              attempts: 0,
              expiresAt: new Date(now.getTime() + OTP_TTL_MS),
            },
          });
        });
        break;
      } catch (error) {
        if (!isUniqueConstraintError(error) || attempt === maxAttempts - 1) {
          throw error;
        }

        const target = uniqueViolationTarget(error).toLowerCase();

        if (target.includes('token')) {
          // Hash collision with an existing token row: regenerate the code
          // (no SMS has been sent yet) and retry in a fresh transaction.
          code = generateOtpCode();
          tokenHash = hashAuthToken(code);
        } else if (
          target.includes('phone') ||
          target.includes('email') ||
          target.includes('subscription')
        ) {
          userRaceRefetch = true;
        } else {
          // Unknown P2002 target could be either case; regenerating the
          // code is safe here and the refetch path ensures the subscription.
          code = generateOtpCode();
          tokenHash = hashAuthToken(code);
          userRaceRefetch = true;
        }
      }
    }

    await this.smsService.sendOtpCode(phone, code);
  }

  /**
   * Verifies an OTP code (constant-time hash comparison, max 5 attempts,
   * single use) and issues a session exactly like password login.
   */
  async verifyOtp(
    phoneInput: string,
    code: string,
    userAgent?: string,
  ): Promise<SessionResult> {
    const phone = normalizeIranianPhone(phoneInput);

    if (!phone || !/^\d{6}$/.test(code)) {
      throw invalidOtp();
    }

    const candidate = Buffer.from(hashAuthToken(code), 'hex');
    const now = new Date();

    // Outcomes are returned (not thrown) so the attempts increment commits
    // even when the code is wrong; the 401 is raised after the transaction.
    const outcome = await this.prisma.$transaction(async (tx) => {
      const account = await tx.user.findUnique({ where: { phone } });

      if (!account) {
        return { kind: 'invalid' as const };
      }

      if (account.disabledAt !== null) {
        return { kind: 'disabled' as const };
      }

      // Lock the AuthToken row before reading attempts/usedAt so concurrent
      // verify attempts serialize: wrong-code increments and the single-use
      // consume below cannot race each other or a parallel verify.
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          token_hash: string;
          attempts: number;
          expires_at: Date;
          used_at: Date | null;
        }>
      >`
        SELECT id, token_hash, attempts, expires_at, used_at
        FROM "auth_tokens"
        WHERE user_id = ${account.id}::uuid
          AND purpose = 'OTP_LOGIN'::"AuthTokenPurpose"
          AND used_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
      `;
      const locked = lockedRows[0];

      if (!locked) {
        return { kind: 'invalid' as const };
      }

      const tokenId = locked.id;
      const tokenAttempts = locked.attempts;

      if (locked.expires_at.getTime() <= now.getTime()) {
        return { kind: 'invalid' as const };
      }

      const stored = Buffer.from(locked.token_hash, 'hex');
      const matches =
        stored.length === candidate.length &&
        timingSafeEqual(stored, candidate);

      if (!matches) {
        const attempts = tokenAttempts + 1;

        await tx.authToken.update({
          where: { id: tokenId },
          data:
            attempts >= OTP_MAX_ATTEMPTS
              ? { attempts, usedAt: now }
              : { attempts },
        });

        return { kind: 'invalid' as const };
      }

      const consumed = await tx.authToken.updateMany({
        where: { id: tokenId, usedAt: null },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        return { kind: 'invalid' as const };
      }

      await tx.user.update({
        where: { id: account.id },
        data: { lastLoginAt: now },
      });

      return { kind: 'session' as const, user: account };
    });

    if (outcome.kind === 'disabled') {
      throw accountDisabled();
    }

    if (outcome.kind === 'invalid') {
      throw invalidOtp();
    }

    return this.issueSession(
      this.usersService.toPublicUser(outcome.user),
      userAgent,
    );
  }

  async refresh(
    rawToken: string | undefined,
    userAgent?: string,
  ): Promise<SessionResult> {
    if (!rawToken) {
      throw invalidRefreshToken();
    }

    const tokenHash = hashRefreshToken(rawToken);

    const outcome = await this.prisma.$transaction(
      async (transaction): Promise<RefreshTransactionOutcome> => {
        const stored = await transaction.refreshToken.findUnique({
          where: { tokenHash },
          include: { user: true },
        });

        const now = new Date();

        if (!stored) {
          throw invalidRefreshToken();
        }

        if (stored.revokedAt !== null) {
          // A revoked token is either a replay of an already-rotated token or
          // the loser of a concurrent refresh. Only a replay outside the grace
          // window is treated as theft: inside it we reject without touching
          // the session family, so a legitimate double-refresh stays harmless.
          const outsideGrace =
            now.getTime() - stored.revokedAt.getTime() >
            this.refreshReuseGraceMs;

          if (outsideGrace) {
            // Revoke every still-active token of this session family. The
            // returned outcome commits the revocation before the 401.
            const family = await transaction.refreshToken.updateMany({
              where: {
                userId: stored.userId,
                sessionId: stored.sessionId,
                revokedAt: null,
              },
              data: { revokedAt: now },
            });

            return {
              kind: 'reuse',
              userId: stored.userId,
              sessionId: stored.sessionId,
              revokedTokens: family.count,
            };
          }

          throw invalidRefreshToken();
        }

        if (stored.expiresAt.getTime() <= now.getTime()) {
          throw invalidRefreshToken();
        }

        if (stored.user.disabledAt !== null) {
          throw accountDisabled();
        }

        if (this.requireVerifiedEmail && stored.user.emailVerifiedAt === null) {
          throw emailNotVerified();
        }

        // Arbitration for the legitimate double-refresh race: exactly one
        // request can flip revokedAt from null, every other one gets a 401.
        const revoked = await transaction.refreshToken.updateMany({
          where: {
            id: stored.id,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          data: { revokedAt: now },
        });

        if (revoked.count !== 1) {
          throw invalidRefreshToken();
        }

        const nextRefreshToken = generateRefreshToken();

        await transaction.refreshToken.create({
          data: {
            userId: stored.userId,
            sessionId: stored.sessionId,
            userAgent: userAgent ?? stored.userAgent,
            tokenHash: hashRefreshToken(nextRefreshToken),
            expiresAt: this.refreshExpiry(now),
          },
        });

        const user = this.usersService.toPublicUser(stored.user);
        const accessToken = await this.signAccessToken(user);

        return {
          kind: 'session',
          session: {
            user,
            accessToken,
            refreshToken: nextRefreshToken,
          },
        };
      },
    );

    if (outcome.kind === 'reuse') {
      // Structured security event: identifiers only, never token values or
      // hashes. The family revocation has already been committed.
      this.logger.warn(
        `refresh_token_reuse_detected userId=${outcome.userId} sessionId=${
          outcome.sessionId
        } revokedTokens=${outcome.revokedTokens} action=${
          outcome.revokedTokens > 0
            ? 'session_family_revoked'
            : 'reuse_no_active_tokens'
        }`,
      );
      throw invalidRefreshToken();
    }

    return outcome.session;
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) {
      return;
    }

    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash: hashRefreshToken(rawToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    currentRawToken?: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || user.disabledAt !== null) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    // Phone-only (OTP) accounts have no current password to verify.
    if (user.passwordHash === null) {
      throw invalidCredentials();
    }

    const matches = await this.passwordHasher.verify(
      user.passwordHash,
      currentPassword,
    );

    if (!matches) {
      throw invalidCredentials();
    }

    const samePassword = await this.passwordHasher.verify(
      user.passwordHash,
      newPassword,
    );

    if (samePassword) {
      throw new BadRequestException({
        code: 'PASSWORD_UNCHANGED',
        message: 'new password must be different',
      });
    }

    const passwordHash = await this.passwordHasher.hash(newPassword);
    const now = new Date();
    const currentTokenHash = currentRawToken
      ? hashRefreshToken(currentRawToken)
      : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });

      await tx.refreshToken.updateMany({
        where: {
          userId: user.id,
          revokedAt: null,
          ...(currentTokenHash ? { tokenHash: { not: currentTokenHash } } : {}),
        },
        data: { revokedAt: now },
      });

      // Outstanding reset/email-change links are credentials too: whoever
      // holds one could undo this change. API keys are deliberately kept:
      // the product copy promises only other sessions are closed, and the
      // caller is already authenticated with the current password.
      await this.invalidateCredentialTokens(user.id, tx);
    });

    await this.mailService
      .send(passwordChangedEmail(user.email))
      .catch(() => undefined);
  }

  async requestPasswordReset(emailInput: string): Promise<void> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Never reveal whether the account exists. Token issuance and mail
    // delivery are fire-and-forget for the same reason: they only run for a
    // known address, so awaiting them would make the 202 measurably slower
    // and turn the endpoint into an enumeration oracle (issue #70).
    if (!user || user.disabledAt !== null) {
      return;
    }

    // Phone-only (OTP) accounts have no password to reset and their synthetic
    // address must never receive mail. This intentionally breaks the silent
    // 202 above for this known dead end so the caller gets a clear error.
    if (user.passwordHash === null) {
      throw passwordNotSet();
    }

    void this.deliverPasswordResetEmail(user).catch((error: unknown) => {
      // The endpoint still returns 202 to prevent enumeration.
      this.logger.warn(
        `password_reset_mail_failed userId=${user.id} errorName=${
          error instanceof Error ? error.name : 'UnknownError'
        }`,
      );
    });
  }

  async resetPassword(rawToken: string, newPassword: string): Promise<void> {
    const user = await this.prisma.$transaction(async (tx) => {
      const token = await this.authTokenService.consume(
        tx,
        rawToken,
        AuthTokenPurpose.PASSWORD_RESET,
      );
      const passwordHash = await this.passwordHasher.hash(newPassword);
      const target = await tx.user.findUnique({
        where: { id: token.userId },
        select: { id: true, email: true, disabledAt: true },
      });

      if (!target) {
        throw new BadRequestException({
          code: 'INVALID_TOKEN',
          message: 'token is invalid or expired',
        });
      }

      if (target.disabledAt !== null) {
        throw accountDisabled();
      }

      await tx.user.update({
        where: { id: target.id },
        data: { passwordHash },
      });

      const now = new Date();

      // Recovery must leave no other way back in: every refresh session and
      // every non-revoked API key dies with the old password, and pending
      // reset/email-change links are burned. A new key can be minted after
      // logging in with the new password.
      await tx.refreshToken.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.apiKey.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.invalidateCredentialTokens(target.id, tx);

      return target;
    });

    await this.mailService
      .send(passwordChangedEmail(user.email))
      .catch(() => undefined);
  }

  async requestEmailVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        emailVerifiedAt: true,
        disabledAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    if (user.disabledAt !== null) {
      throw accountDisabled();
    }

    if (user.emailVerifiedAt !== null) {
      return;
    }

    if (!this.mailService.configured) {
      throw new ServiceUnavailableException({
        code: 'EMAIL_NOT_CONFIGURED',
        message: 'email delivery is not configured',
      });
    }

    await this.sendVerificationEmail(user);
  }

  async verifyEmail(rawToken: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const token = await this.authTokenService.consume(
        tx,
        rawToken,
        AuthTokenPurpose.EMAIL_VERIFICATION,
      );

      await tx.user.updateMany({
        where: { id: token.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
    });
  }

  async requestEmailChange(
    userId: string,
    currentPassword: string,
    newEmailInput: string,
  ): Promise<void> {
    const newEmail = newEmailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user || user.disabledAt !== null) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    if (user.passwordHash === null) {
      throw invalidCredentials();
    }

    const matches = await this.passwordHasher.verify(
      user.passwordHash,
      currentPassword,
    );

    if (!matches) {
      throw invalidCredentials();
    }

    if (newEmail === user.email) {
      throw new BadRequestException({
        code: 'EMAIL_UNCHANGED',
        message: 'new email must be different',
      });
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: newEmail },
      select: { id: true },
    });

    if (existing) {
      throw emailTaken();
    }

    const token = await this.authTokenService.issue(
      user.id,
      AuthTokenPurpose.EMAIL_CHANGE,
      { newEmail },
    );

    await this.mailService.send(
      emailChangeEmail(this.webPublicUrl, newEmail, token),
    );
  }

  async confirmEmailChange(rawToken: string): Promise<void> {
    let result: { oldEmail: string; newEmail: string };

    try {
      result = await this.prisma.$transaction(async (tx) => {
        const token = await this.authTokenService.consume(
          tx,
          rawToken,
          AuthTokenPurpose.EMAIL_CHANGE,
        );

        if (!token.newEmail) {
          throw new BadRequestException({
            code: 'INVALID_TOKEN',
            message: 'token is invalid or expired',
          });
        }

        const user = await tx.user.findUnique({
          where: { id: token.userId },
          select: { id: true, email: true, disabledAt: true },
        });

        if (!user) {
          throw new BadRequestException({
            code: 'INVALID_TOKEN',
            message: 'token is invalid or expired',
          });
        }

        if (user.disabledAt !== null) {
          throw accountDisabled();
        }

        const existing = await tx.user.findUnique({
          where: { email: token.newEmail },
          select: { id: true },
        });

        if (existing && existing.id !== user.id) {
          throw emailTaken();
        }

        await tx.user.update({
          where: { id: user.id },
          data: {
            email: token.newEmail,
            emailVerifiedAt: new Date(),
          },
        });

        await tx.refreshToken.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        // The confirmed token is already consumed; burn any sibling pending
        // links (a second email change, a password reset) so the old address
        // cannot be used to steer the account afterwards.
        await this.invalidateCredentialTokens(user.id, tx);

        return { oldEmail: user.email, newEmail: token.newEmail };
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw emailTaken();
      }

      throw error;
    }

    await this.mailService
      .send(
        emailChangedEmail(result.oldEmail, result.oldEmail, result.newEmail),
      )
      .catch(() => undefined);
  }

  async listSessions(
    userId: string,
    currentRawToken?: string,
  ): Promise<SessionSummary[]> {
    const now = new Date();
    const tokens = await this.prisma.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        tokenHash: true,
        sessionId: true,
        userAgent: true,
        createdAt: true,
      },
    });

    const currentHash = currentRawToken
      ? hashRefreshToken(currentRawToken)
      : null;
    const groups = new Map<string, SessionSummary>();

    for (const token of tokens) {
      const existing = groups.get(token.sessionId);

      if (!existing) {
        groups.set(token.sessionId, {
          id: token.sessionId,
          userAgent: token.userAgent,
          createdAt: token.createdAt,
          lastUsedAt: token.createdAt,
          current: currentHash !== null && token.tokenHash === currentHash,
        });
        continue;
      }

      if (token.createdAt.getTime() < existing.createdAt.getTime()) {
        existing.createdAt = token.createdAt;
      }

      if (token.createdAt.getTime() > existing.lastUsedAt.getTime()) {
        existing.lastUsedAt = token.createdAt;
        existing.userAgent = token.userAgent ?? existing.userAgent;
      }

      if (currentHash !== null && token.tokenHash === currentHash) {
        existing.current = true;
      }
    }

    return [...groups.values()].sort(
      (left, right) => right.lastUsedAt.getTime() - left.lastUsedAt.getTime(),
    );
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const result = await this.prisma.refreshToken.updateMany({
      where: { userId, sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (result.count === 0) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'session not found',
      });
    }
  }

  async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      // "Log out everywhere" is the panic button: pending reset/email-change
      // links would otherwise stay usable. API keys are kept because the UI
      // copy (and the endpoint contract) is about sessions only; keys are
      // listed and revoked separately in the API-keys section.
      await this.invalidateCredentialTokens(userId, tx);
    });
  }

  requiresVerifiedEmail(): boolean {
    return this.requireVerifiedEmail;
  }

  canDeliverEmail(): boolean {
    return this.mailService.configured;
  }

  /**
   * Issues the reset token and sends the mail. Runs detached from the
   * request (see requestPasswordReset): failures are logged by the caller.
   */
  private async deliverPasswordResetEmail(user: {
    id: string;
    email: string;
  }): Promise<void> {
    const token = await this.authTokenService.issue(
      user.id,
      AuthTokenPurpose.PASSWORD_RESET,
    );

    await this.mailService.send(
      passwordResetEmail(this.webPublicUrl, user.email, token),
    );
  }

  /**
   * Burns every outstanding credential link for the user. Both purposes can
   * change how the account is accessed (reset the password, move the email),
   * so any credential change or "log out everywhere" invalidates both.
   * EMAIL_VERIFICATION is intentionally left alone: it only marks the
   * current address as verified and grants no access.
   */
  private async invalidateCredentialTokens(
    userId: string,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    await this.authTokenService.invalidateForUser(
      userId,
      AuthTokenPurpose.PASSWORD_RESET,
      tx,
    );
    await this.authTokenService.invalidateForUser(
      userId,
      AuthTokenPurpose.EMAIL_CHANGE,
      tx,
    );
  }

  private async sendVerificationEmail(user: {
    id: string;
    email: string;
    displayName: string | null;
  }): Promise<void> {
    if (!this.mailService.configured) {
      return;
    }

    const token = await this.authTokenService.issue(
      user.id,
      AuthTokenPurpose.EMAIL_VERIFICATION,
    );

    await this.mailService.send(
      verificationEmail(this.webPublicUrl, user.email, token),
    );
  }

  private async issueSession(
    user: PublicUser,
    userAgent?: string,
  ): Promise<SessionResult> {
    const accessToken = await this.signAccessToken(user);
    const refreshToken = await this.createRefreshToken(
      user.id,
      undefined,
      userAgent,
    );

    return { user, accessToken, refreshToken };
  }

  private signAccessToken(user: PublicUser): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      type: ACCESS_TOKEN_TYPE,
    };

    return this.jwtService.signAsync(payload);
  }

  private async createRefreshToken(
    userId: string,
    sessionId: string | undefined,
    userAgent?: string,
  ): Promise<string> {
    const rawToken = generateRefreshToken();

    await this.prisma.refreshToken.create({
      data: {
        userId,
        sessionId: sessionId ?? randomUUID(),
        userAgent: userAgent?.slice(0, 255) ?? null,
        tokenHash: hashRefreshToken(rawToken),
        expiresAt: this.refreshExpiry(new Date()),
      },
    });

    return rawToken;
  }

  private refreshExpiry(from: Date): Date {
    return new Date(from.getTime() + this.refreshTokenTtlDays * DAY_IN_MS);
  }
}
