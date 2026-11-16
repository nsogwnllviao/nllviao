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
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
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
