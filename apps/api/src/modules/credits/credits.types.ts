export interface FeatureEntry {
  complexity: number;
  timeScore: number;
}

export interface CreditCharge {
  featureId: string;
  baseCredits: number;
  complexity: number;
  timeScore: number;
  elapsedMs: number;
  timeMultiplier: number;
  chargedCredits: number;
}

export interface MeteringPayload {
  featureId: string;
  elapsedMs: number;
  complexity: number;
  timeScore: number;
}

export type DurationMonths = 1 | 6 | 12;
