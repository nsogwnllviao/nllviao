export interface PublicUser {
  id: string;
  email: string;
  createdAt: Date;
}

export interface AuthUserRecord extends PublicUser {
  passwordHash: string;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
}
