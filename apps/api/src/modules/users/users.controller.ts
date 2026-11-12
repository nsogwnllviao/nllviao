import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/auth.types';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { SubscriptionSummary } from '../subscriptions/subscriptions.types';
import { UsersService } from './users.service';
import { PublicUser } from './users.types';

@Controller('me')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  @Get()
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
