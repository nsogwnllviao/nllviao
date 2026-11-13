import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { MeteringService } from './metering.service';
import { UsageSummary } from './metering.types';

@Controller('me/usage')
export class UsageController {
  constructor(private readonly meteringService: MeteringService) {}

  @Get()
  async getUsage(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
  ): Promise<UsageSummary> {
    if (!currentUser) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    return this.meteringService.getUsage(currentUser.id);
  }
}
