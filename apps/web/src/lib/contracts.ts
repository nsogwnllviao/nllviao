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

export type JobStatus =
  | "QUEUED"
  | "RUNNING"
  | "DONE"
  | "FAILED"
  | "EXPIRED";

export interface UsageWindow {
  used: number;
  limit: number;
}

export interface UsageSummary {
  planId: string;
  periodStart: string;
  periodEnd: string;
  daily: UsageWindow & { resetsAt: string };
  monthly: UsageWindow;
  concurrent: UsageWindow;
  maxCandles: number;
}

export interface JobListItem {
  id: string;
  status: JobStatus;
  symbol: string | null;
  timeframe: string | null;
  createdAt: string;
  finishedAt: string | null;
  errorCode: string | null;
}

export interface JobListResponse {
  jobs: JobListItem[];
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
