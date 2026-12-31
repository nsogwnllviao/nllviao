// Official credit formula (pricing doc section 2):
//   S = 0.6*C + 0.4*D            (C = complexity, D = difficulty, both 0..10+)
//   B = 5 | 10 | 15 | 20         (from the S band)
//   charged = ceil(B * C * max(1, elapsed_ms / 2000))
// with elapsed_ms capped at 120s and a minimum charge of 1 credit.

export const CREDIT_WINDOW_DAYS = 30;
export const CREDIT_WINDOW_MS = CREDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
export const MAX_ELAPSED_MS_FOR_CREDIT = 120_000;
export const MS_PER_TIME_UNIT = 2_000;

export function timeScore(
  complexityLevel: number,
  difficultyLevel: number,
): number {
  return 0.6 * complexityLevel + 0.4 * difficultyLevel;
}

export function baseCreditsFromScore(score: number): number {
  if (score <= 4) {
    return 5;
  }
  if (score <= 6) {
    return 10;
  }
  if (score <= 8) {
    return 15;
  }
  return 20;
}

export function baseCreditsFor(
  complexityLevel: number,
  difficultyLevel: number,
): number {
  return baseCreditsFromScore(timeScore(complexityLevel, difficultyLevel));
}

export function timeMultiplier(elapsedMs: number): number {
  const capped = Math.min(elapsedMs, MAX_ELAPSED_MS_FOR_CREDIT);
  return Math.max(1, capped / MS_PER_TIME_UNIT);
}

export function calculateCredits(params: {
  baseCredits: number;
  complexityLevel: number;
  elapsedMs: number;
}): number {
  const charged = Math.ceil(
    params.baseCredits *
      params.complexityLevel *
      timeMultiplier(params.elapsedMs),
  );
  return Math.max(1, charged);
}

/**
 * Start of the 30-day credit window containing `now`, where windows are
 * anchored at `periodStart` (the subscription's currentPeriodStart). A `now`
 * before the anchor resolves to the anchor itself (the first window).
 */
export function creditWindowStart(periodStart: Date, now: Date): Date {
  const elapsed = now.getTime() - periodStart.getTime();

  if (elapsed <= 0) {
    return new Date(periodStart.getTime());
  }

  const windowIndex = Math.floor(elapsed / CREDIT_WINDOW_MS);
  return new Date(periodStart.getTime() + windowIndex * CREDIT_WINDOW_MS);
}

export function creditWindowEnd(windowStart: Date): Date {
  return new Date(windowStart.getTime() + CREDIT_WINDOW_MS);
}
