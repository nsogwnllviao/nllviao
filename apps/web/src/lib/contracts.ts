export interface PublicUser {
  id: string;
  email: string;
  createdAt: string;
}

export interface AuthSessionResponse {
  user: PublicUser;
  accessToken: string;
}

export interface MeResponse {
  user: PublicUser;
  subscription?: unknown;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";
