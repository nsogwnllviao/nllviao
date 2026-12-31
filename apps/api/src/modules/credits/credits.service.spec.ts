import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  baseCreditsForScore,
  carriedCreditAmount,
  creditScore,
  priceForMonths,
  resolveFeatureId,
} from './credits.formula';
import { CreditsService, DEFAULT_FEATURES } from './credits.service';

function createService(): CreditsService {
  return new CreditsService({ get: () => undefined } as never);
}

describe('credit formula (PDF s4)', () => {
  it('computes S = 0.6*C + 0.4*D and the B bands', () => {
    expect(creditScore(7, 5)).toBeCloseTo(6.2);
    expect(baseCreditsForScore(4)).toBe(5);
    expect(baseCreditsForScore(4.2)).toBe(10);
    expect(baseCreditsForScore(6)).toBe(10);
    expect(baseCreditsForScore(6.2)).toBe(15);
    expect(baseCreditsForScore(8)).toBe(15);
    expect(baseCreditsForScore(9)).toBe(20);
    expect(baseCreditsForScore(12)).toBe(20);
  });

  it('estimates the spot charge at the registry reference time', () => {
    const service = createService();
    // spot: C=7 D=5 -> S=6.2 -> B=15; elapsed 5000ms -> x2.5 -> ceil(262.5)
    expect(service.estimateCharge('spot')).toMatchObject({
      featureId: 'spot',
      baseCredits: 15,
      complexity: 7,
      timeScore: 5,
      elapsedMs: 5000,
      timeMultiplier: 2.5,
      chargedCredits: 263,
    });
  });

  it('charges from worker metering and never below 1', () => {
    const service = createService();
    const charge = service.chargeFromMetering({
      featureId: 'candlepattern_no_ml',
      elapsedMs: 100,
      complexity: 3,
      timeScore: 1.5,
    });
    expect(charge?.chargedCredits).toBe(15);
    expect(service.chargeFromMetering(undefined)).toBeNull();
    expect(
      service.chargeFromMetering({
        featureId: 'spot',
        elapsedMs: -1,
        complexity: 7,
        timeScore: 5,
      }),
    ).toBeNull();
  });

  it('falls back to the default feature for unknown ids and resolves aliases', () => {
    const service = createService();
    expect(service.estimateCharge('nope').featureId).toBe('forecast');
    expect(service.estimateCharge(undefined).featureId).toBe('forecast');
    expect(resolveFeatureId('alirezastrategy_shadow')).toBe('spot_shadow');
    expect(service.estimateCharge('alirezastrategy').featureId).toBe('spot');
  });

  it('keeps the embedded mirror and the JSON registry in sync', () => {
    const path = resolve(process.cwd(), '../../config/feature_registry.json');
    if (!existsSync(path)) {
      return;
    }
    const raw = JSON.parse(readFileSync(path, 'utf8')) as {
      features: Record<string, { complexity: number; timeScore: number }>;
    };
    expect(raw.features).toEqual(DEFAULT_FEATURES);

    const catalog = JSON.parse(
      readFileSync(
        resolve(process.cwd(), '../../config/strategy_catalog.json'),
        'utf8',
      ),
    ) as Array<{ id: string; enabled: boolean }>;
    const service = createService();
    for (const entry of catalog.filter((item) => item.enabled)) {
      expect(service.featureIds()).toContain(entry.id);
    }
  });
});

describe('duration pricing (PDF 6.2)', () => {
  it('applies 5% (6mo) and 25% (12mo) per-month discounts', () => {
    expect(priceForMonths(1_470_000, 1)).toBe(1_470_000);
    expect(priceForMonths(1_470_000, 6)).toBe(8_379_000);
    expect(priceForMonths(1_470_000, 12)).toBe(13_230_000);
  });
});

describe('renewal carry (PDF 7.2/7.3)', () => {
  const now = new Date('2026-12-01T00:00:00Z');

  it('carries the balance only within 3 days of period end and above 500', () => {
    const endSoon = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const endLater = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    const endPast = new Date(now.getTime() - 1000);

    expect(carriedCreditAmount(501, endSoon, now)).toBe(501);
    expect(carriedCreditAmount(500, endSoon, now)).toBe(0);
    expect(carriedCreditAmount(5000, endLater, now)).toBe(0);
    expect(carriedCreditAmount(5000, endPast, now)).toBe(0);
  });
});
