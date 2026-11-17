import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiAuth } from '../../common/swagger/api-auth.decorator';
import { ApiStandardErrors } from '../../common/swagger/api-errors.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/auth.types';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { SubscriptionSummary } from '../subscriptions/subscriptions.types';
import { UsersService } from './users.service';
import { PublicUser } from './users.types';

const CURRENT_USER_EXAMPLE = {
  user: {
    id: '3f1c2a9e-8b7d-4c1e-9a2f-0d5e6b7c8a91',
    email: 'user@example.com',
    createdAt: '2026-11-17T10:00:00.000Z',
  },
  subscription: {
    id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    status: 'ACTIVE',
    currentPeriodStart: '2026-11-01T00:00:00.000Z',
    currentPeriodEnd: '2026-12-01T00:00:00.000Z',
    plan: {
      id: 'free',
      name: 'Free',
      monthlyJobQuota: 20,
      dailyJobQuota: 5,
      maxCandles: 1000,
      maxConcurrentJobs: 2,
      allowedAnalyses: ['technical', 'fundamental', 'candle', 'indicator'],
      allowedMethods: ['ml', 'dl'],
      priceCents: 0,
      currency: 'USD',
    },
  },
};

@ApiTags('me')
@ApiAuth()
@Controller('me')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Get the current user',
    description:
      'Returns the authenticated user and their active subscription. Creates a free subscription when none is active.',
  })
  @ApiOkResponse({
    description: 'Current user and subscription.',
    schema: { example: CURRENT_USER_EXAMPLE },
  })
  @ApiStandardErrors()
  async getCurrentUser(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
  ): Promise<{ user: PublicUser; subscription: SubscriptionSummary }> {
    if (!currentUser) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    const user = await this.usersService.findPublicById(currentUser.id);

    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    const subscription =
      await this.subscriptionsService.ensureActiveSubscription(user.id);

    return {
      user,
      subscription: this.subscriptionsService.toSummary(subscription),
    };
  }
}
