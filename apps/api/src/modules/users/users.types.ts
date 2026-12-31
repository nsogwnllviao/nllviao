import type { UserRole } from '@prisma/client';

export interface PublicUser {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  emailVerifiedAt: Date | null;
  createdAt: Date;
}

export interface AuthUserRecord extends PublicUser {
  // Null for phone-only (OTP) accounts, which have no password credential.
  passwordHash: string | null;
  disabledAt: Date | null;
  deletionRequestedAt: Date | null;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string | null;
}
