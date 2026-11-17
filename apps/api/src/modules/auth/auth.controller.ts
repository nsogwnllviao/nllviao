import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { ApiErrorResponse } from '../../common/swagger/api-errors.decorator';
import {
  RATE_LIMIT_BLOCK_DURATION_MS,
  RATE_LIMIT_WINDOW_MS,
  RATE_LIMITS,
} from '../rate-limit/rate-limit.constants';
import { Public } from './decorators/public.decorator';
import { AuthService } from './auth.service';
import {
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE_PATH,
} from './auth.constants';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import type { PublicUser } from '../users/users.types';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

interface AuthSessionResponse {
  user: PublicUser;
  accessToken: string;
}

interface RefreshResponse {
  accessToken: string;
}

const AUTH_SESSION_EXAMPLE = {
  user: {
    id: '3f1c2a9e-8b7d-4c1e-9a2f-0d5e6b7c8a91',
    email: 'user@example.com',
    createdAt: '2026-11-17T10:00:00.000Z',
  },
  accessToken: '<access-token>',
};

const ACCESS_TOKEN_EXAMPLE = { accessToken: '<access-token>' };

@ApiTags('auth')
@Controller('auth')
@Public()
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('register')
  @Throttle({
    default: {
      limit: RATE_LIMITS.register,
      ttl: RATE_LIMIT_WINDOW_MS,
      blockDuration: RATE_LIMIT_BLOCK_DURATION_MS,
    },
  })
  @ApiOperation({
    summary: 'Register a user',
    description:
      'Creates the account and its free subscription, returns a short-lived access token and sets the HttpOnly refresh cookie.',
  })
  @ApiBody({ type: RegisterDto })
  @ApiCreatedResponse({
    description: 'Account created and session started.',
    schema: { example: AUTH_SESSION_EXAMPLE },
  })
  @ApiErrorResponse(
    400,
    'INVALID_REQUEST',
    'validation failed',
    'Invalid registration payload.',
    { validation: ['email must be an email'] },
  )
  @ApiErrorResponse(
    409,
    'CONFLICT',
    'email already registered',
    'An account with this email already exists.',
  )
  @ApiErrorResponse(
    429,
    'RATE_LIMITED',
    'too many requests',
    'Registration rate limit exceeded.',
  )
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionResponse> {
    const session = await this.authService.register(dto);
    this.setRefreshCookie(response, session.refreshToken);

    return {
      user: session.user,
      accessToken: session.accessToken,
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: {
      limit: RATE_LIMITS.login,
      ttl: RATE_LIMIT_WINDOW_MS,
      blockDuration: RATE_LIMIT_BLOCK_DURATION_MS,
    },
  })
  @ApiOperation({
    summary: 'Log in',
    description:
      'Verifies credentials, returns a short-lived access token and rotates the HttpOnly refresh cookie.',
  })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({
    description: 'Credentials accepted and session started.',
    schema: { example: AUTH_SESSION_EXAMPLE },
  })
  @ApiErrorResponse(
    400,
    'INVALID_REQUEST',
    'validation failed',
    'Invalid login payload.',
    { validation: ['email must be an email'] },
  )
  @ApiErrorResponse(
    401,
    'UNAUTHORIZED',
    'invalid email or password',
    'Credentials were rejected.',
  )
  @ApiErrorResponse(
    429,
    'RATE_LIMITED',
    'too many requests',
    'Login rate limit exceeded.',
  )
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionResponse> {
    const session = await this.authService.login(dto);
    this.setRefreshCookie(response, session.refreshToken);

    return {
      user: session.user,
      accessToken: session.accessToken,
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('refresh-cookie')
  @ApiOperation({
    summary: 'Refresh the access token',
    description:
      'Uses the HttpOnly refresh cookie (path /api/auth), rotates the refresh token and returns a new access token. The cookie is never accepted as a bearer credential.',
  })
  @ApiOkResponse({
    description: 'Access token refreshed.',
    schema: { example: ACCESS_TOKEN_EXAMPLE },
  })
  @ApiErrorResponse(
    401,
    'UNAUTHORIZED',
    'invalid refresh token',
    'The refresh cookie is missing, expired or revoked.',
  )
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RefreshResponse> {
    const session = await this.authService.refresh(
      this.getRefreshToken(request),
    );
    this.setRefreshCookie(response, session.refreshToken);

    return { accessToken: session.accessToken };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('refresh-cookie')
  @ApiOperation({
    summary: 'Log out',
    description:
      'Revokes the refresh token from the HttpOnly cookie and clears the cookie. Always returns 204, even when no session is present.',
  })
  @ApiNoContentResponse({ description: 'Session revoked (no response body).' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(this.getRefreshToken(request));
    this.clearRefreshCookie(response);
  }

  private getRefreshToken(request: Request): string | undefined {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const value = cookies?.[REFRESH_TOKEN_COOKIE];

    return typeof value === 'string' ? value : undefined;
  }

  private setRefreshCookie(response: Response, token: string): void {
    response.cookie(REFRESH_TOKEN_COOKIE, token, {
      ...this.refreshCookieOptions(),
      maxAge:
        this.config.getOrThrow<number>('REFRESH_TOKEN_TTL_DAYS') * DAY_IN_MS,
    });
  }

  private clearRefreshCookie(response: Response): void {
    response.clearCookie(REFRESH_TOKEN_COOKIE, this.refreshCookieOptions());
  }

  private refreshCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'strict',
      path: REFRESH_TOKEN_COOKIE_PATH,
      secure: this.config.get<string>('NODE_ENV') === 'production',
    };
  }
}
