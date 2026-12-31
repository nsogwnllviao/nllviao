import { apiFetch } from "./api-client";
import type { AuthSessionResponse } from "./contracts";

/**
 * Normalizes an Iranian mobile number to the canonical `09xxxxxxxxx` form.
 * Accepts `+98…`, `98…`, `0098…` and `09…` inputs (spaces/dashes tolerated,
 * Persian/Arabic digits folded to ASCII). Mirrors the API normalization so
 * the form can validate before sending. Returns null for anything else.
 */
export function normalizeIranianPhone(input: string): string | null {
  const ascii = input
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\s\-()]/g, "");

  const international =
    /^\+98(9\d{9})$/.exec(ascii) ??
    /^0098(9\d{9})$/.exec(ascii) ??
    /^98(9\d{9})$/.exec(ascii);

  if (international) {
    return `0${international[1]}`;
  }

  return /^09\d{9}$/.test(ascii) ? ascii : null;
}

export async function requestOtp(phone: string): Promise<void> {
  await apiFetch("/auth/otp/request", {
    method: "POST",
    body: JSON.stringify({ phone }),
    skipAuthRefresh: true,
  });
}

export async function verifyOtp(
  phone: string,
  code: string,
): Promise<AuthSessionResponse> {
  return apiFetch<AuthSessionResponse>("/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify({ phone, code }),
    skipAuthRefresh: true,
  });
}
