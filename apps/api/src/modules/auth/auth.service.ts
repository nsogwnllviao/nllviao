import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { UsersService } from '../users/users.service';
import { PublicUser } from '../users/users.types';
import { ACCESS_TOKEN_TYPE } from './auth.constants';
import { AccessTokenPayload, SessionResult } from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { PasswordHasher } from './services/password-hasher.service';
import { generateRefreshToken, hashRefreshToken } from './utils/refresh-token';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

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

@Injectable()
export class AuthService {
  private readonly refreshTokenTtlDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    this.refreshTokenTtlDays = config.getOrThrow<number>(
      'REFRESH_TOKEN_TTL_DAYS',
    );
  }

  async register(dto: RegisterDto): Promise<SessionResult> {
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

      return await this.issueSession(user);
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

  async login(dto: LoginDto): Promise<SessionResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.usersService.findAuthByEmail(email);

    if (!user) {
      throw invalidCredentials();
    }

    const passwordMatches = await this.passwordHasher.verify(
      user.passwordHash,
      dto.password,
    );

    if (!passwordMatches) {
      throw invalidCredentials();
    }

    return this.issueSession(this.usersService.toPublicUser(user));
  }

  async refresh(rawToken: string | undefined): Promise<SessionResult> {
    if (!rawToken) {
      throw invalidRefreshToken();
    }

    const tokenHash = hashRefreshToken(rawToken);

    return this.prisma.$transaction(async (transaction) => {
      const stored = await transaction.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });

      const now = new Date();

      if (
        !stored ||
        stored.revokedAt !== null ||
        stored.expiresAt.getTime() <= now.getTime()
      ) {
        throw invalidRefreshToken();
      }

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
          tokenHash: hashRefreshToken(nextRefreshToken),
          expiresAt: this.refreshExpiry(now),
        },
      });

      const user = this.usersService.toPublicUser(stored.user);
      const accessToken = await this.signAccessToken(user);

      return {
        user,
        accessToken,
        refreshToken: nextRefreshToken,
      };
    });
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

  private async issueSession(user: PublicUser): Promise<SessionResult> {
    const accessToken = await this.signAccessToken(user);
    const refreshToken = await this.createRefreshToken(user.id);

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

  private async createRefreshToken(userId: string): Promise<string> {
    const rawToken = generateRefreshToken();

    await this.prisma.refreshToken.create({
      data: {
        userId,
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
