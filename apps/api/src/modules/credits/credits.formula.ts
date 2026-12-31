import type { CreditCharge, DurationMonths } from './credits.types';

/**
 * Credit pricing formula (pricing PDF s4):
 *   S = 0.6*C + 0.4*D
 *   B = 5 (S<=4) | 10 (S<=6) | 15 (S<=8) | 20 (S>8, capped)
 *   charged = ceil(B * C * max(1, elapsedMs/2000)), minimum 1
 * The Python worker mirrors this in signalo/saas/feature_registry.py and
 * reports raw metering (featureId/elapsedMs/complexity/timeScore); this
 * module is the single charging implementation on the API side.
 */
export function creditScore(complexity: number, timeScore: number): number {
  return 0.6 * complexity + 0.4 * timeScore;
}

export function baseCreditsForScore(score: number): number {
  if (score <= 4) return 5;
  if (score <= 6) return 10;
  if (score <= 8) return 15;
  return 20;
}

export function timeMultiplierFor(elapsedMs: number): number {
  return Math.max(1, elapsedMs / 2000);
}

export function computeChargedCredits(
  complexity: number,
  timeScore: number,
  elapsedMs: number,
): CreditCharge & { featureId: string } {
  const baseCredits = baseCreditsForScore(creditScore(complexity, timeScore));
  const timeMultiplier = timeMultiplierFor(elapsedMs);
  return {
    featureId: '',
    baseCredits,
    complexity,
    timeScore,
    elapsedMs,
    timeMultiplier,
    chargedCredits: Math.max(
      1,
      Math.ceil(baseCredits * complexity * timeMultiplier),
    ),
  };
}

/** Duration discounts (PDF 6.2): 6 months -5%/month, 12 months -25%/month. */
export const DURATION_DISCOUNTS: Record<DurationMonths, number> = {
  1: 0,
  6: 0.05,
  12: 0.25,
};

export function isDurationMonths(value: unknown): value is DurationMonths {
  return value === 1 || value === 6 || value === 12;
}

/** Server-side price for a plan over a duration. Prices are final payable. */
export function priceForMonths(
  monthlyPriceToman: number,
  months: DurationMonths,
): number {
  const discount = DURATION_DISCOUNTS[months];
  return Math.round(monthlyPriceToman * months * (1 - discount));
}

/** Renewal carry (PDF 7.2/7.3): purchase within 3 days of period end and
 * remaining balance strictly above 500 credits carries into the new period. */
export const CARRY_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
export const CARRY_MIN_BALANCE_EXCLUSIVE = 500;

export function carriedCreditAmount(
  previousBalance: number,
  currentPeriodEnd: Date,
  now: Date,
): number {
  const remainingMs = currentPeriodEnd.getTime() - now.getTime();
  if (remainingMs < 0 || remainingMs > CARRY_WINDOW_MS) {
    return 0;
  }
  return previousBalance > CARRY_MIN_BALANCE_EXCLUSIVE ? previousBalance : 0;
}

/** Legacy public ids (pre-rename) map to the same feature as canonical ids. */
export const LEGACY_FEATURE_ALIASES: Record<string, string> = {
  alirezastrategy: 'spot',
  alirezastrategy_shadow: 'spot_shadow',
  alirezastrategy_relaxed: 'spot_relaxed',
};

export function resolveFeatureId(featureId: string | undefined | null): string {
  if (!featureId) return '';
  return LEGACY_FEATURE_ALIASES[featureId] ?? featureId;
}
