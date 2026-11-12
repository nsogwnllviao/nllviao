export const API_ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]*$/;
export const MAX_ERROR_CODE_LENGTH = 64;
export const MAX_ERROR_MESSAGE_LENGTH = 500;
export const MAX_REQUEST_ID_LENGTH = 128;

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  requestId: string;
}

export interface ApiErrorResponse {
  error: ApiErrorBody;
}

export function isValidApiErrorCode(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_ERROR_CODE_LENGTH &&
    API_ERROR_CODE_PATTERN.test(value)
  );
}
