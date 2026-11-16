import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtOnly } from '../auth/decorators/jwt-only.decorator';
import { ApiKeysService } from './api-keys.service';
import type { ApiKeyRecord } from './api-keys.types';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

@Controller('api-keys')
@JwtOnly()
export class ApiKeysController {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  @Post()
  async create(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Body() dto: CreateApiKeyDto,
  ): Promise<{
    apiKey: {
      id: string;
      name: string;
      prefix: string;
      key: string;
      createdAt: Date;
    };
  }> {
    const user = this.requireUser(currentUser);
    const { record, key } = await this.apiKeysService.create(user.id, dto.name);

    return {
      apiKey: {
        id: record.id,
        name: record.name,
        prefix: record.prefix,
        key,
        createdAt: record.createdAt,
      },
    };
  }

  @Get()
  async list(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
  ): Promise<{ apiKeys: ApiKeyRecord[] }> {
    const user = this.requireUser(currentUser);

    return {
      apiKeys: await this.apiKeysService.list(user.id),
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(
    @CurrentUser() currentUser: AuthenticatedUser | undefined,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    const user = this.requireUser(currentUser);
    await this.apiKeysService.revoke(user.id, id);
  }

  private requireUser(
    currentUser: AuthenticatedUser | undefined,
  ): AuthenticatedUser {
    if (!currentUser) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    return currentUser;
  }
}
