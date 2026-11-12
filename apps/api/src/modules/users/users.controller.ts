import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/auth.types';
import { UsersService } from './users.service';
import { PublicUser } from './users.types';

@Controller('me')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async getCurrentUser(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
  ): Promise<{ user: PublicUser }> {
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

    return { user };
  }
}
