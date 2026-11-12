import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuthUserRecord, CreateUserInput, PublicUser } from './users.types';

const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Auth-only lookup. The returned record includes passwordHash and must never
   * be returned from a controller.
   */
  findAuthByEmail(email: string): Promise<AuthUserRecord | null> {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  findPublicById(id: string): Promise<PublicUser | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });
  }

  create(
    input: CreateUserInput,
    tx?: Prisma.TransactionClient,
  ): Promise<PublicUser> {
    const client = tx ?? this.prisma;

    return client.user.create({
      data: {
        email: input.email,
        passwordHash: input.passwordHash,
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  toPublicUser(user: PublicUser): PublicUser {
    return {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
    };
  }
}
