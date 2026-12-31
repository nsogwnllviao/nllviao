import {
  baseCreditsFromScore,
  calculateCredits,
  creditWindowEnd,
  creditWindowStart,
  timeMultiplier,
  timeScore,
} from './credit-formula';
import {
  FEATURE_REGISTRY,
  estimateCredits,
  resolveFeature,
} from './feature-registry';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

describe('credit formula', () => {
  it('maps the time score to the official base credits bands', () => {
    expect(baseCreditsFromScore(0)).toBe(5);
    expect(baseCreditsFromScore(4)).toBe(5);
    expect(baseCreditsFromScore(4.1)).toBe(10);
    expect(baseCreditsFromScore(6)).toBe(10);
    expect(baseCreditsFromScore(6.1)).toBe(15);
    expect(baseCreditsFromScore(8)).toBe(15);
    expect(baseCreditsFromScore(8.1)).toBe(20);
    expect(baseCreditsFromScore(10)).toBe(20);
  });

  it('computes S = 0.6*C + 0.4*D', () => {
    expect(timeScore(9, 9)).toBeCloseTo(9);
    expect(timeScore(9, 8)).toBeCloseTo(8.6);
    expect(timeScore(6, 5)).toBeCloseTo(5.6);
  });

  it('matches the pricing example: B20 C9 at 3600ms charges 324', () => {
    expect(
      calculateCredits({
        baseCredits: 20,
        complexityLevel: 9,
        elapsedMs: 3600,
      }),
    ).toBe(324);
  });

  it('applies the 1x time floor for fast runs and the 120s cap', () => {
    expect(timeMultiplier(0)).toBe(1);
    expect(timeMultiplier(1999)).toBe(1);
    expect(timeMultiplier(2000)).toBe(1);
    expect(timeMultiplier(4000)).toBe(2);
    expect(timeMultiplier(120_000)).toBe(60);
    expect(timeMultiplier(600_000)).toBe(60);
  });

  it('never charges less than 1 credit', () => {
    expect(
      calculateCredits({ baseCredits: 5, complexityLevel: 0, elapsedMs: 10 }),
    ).toBe(1);
  });

  it('rolls 30-day windows from the period anchor', () => {
    const anchor = new Date('2026-11-01T00:00:00Z');

    expect(creditWindowStart(anchor, anchor)).toEqual(anchor);
    expect(
      creditWindowStart(anchor, new Date(anchor.getTime() + 29 * DAY_IN_MS)),
    ).toEqual(anchor);
    expect(
      creditWindowStart(anchor, new Date(anchor.getTime() + 30 * DAY_IN_MS)),
    ).toEqual(new Date(anchor.getTime() + 30 * DAY_IN_MS));
    expect(
      creditWindowStart(anchor, new Date(anchor.getTime() + 75 * DAY_IN_MS)),
    ).toEqual(new Date(anchor.getTime() + 60 * DAY_IN_MS));
    expect(creditWindowEnd(anchor).getTime() - anchor.getTime()).toBe(
      30 * DAY_IN_MS,
    );
  });
});

describe('feature registry', () => {
  it('covers every catalog strategy id plus the legacy features', () => {
    const catalogIds = [
      'technicalview_ai',
      'technicalview_no_ai',
      'technicalviewsimple_ai',
      'technicalviewsimple_no_ai',
      'candlepattern',
      'candlepattern_no_ml',
      'scalp_vwap_pullback',
      'scalp_breakout_retest',
      'scalp_support_resistance_rejection',
      'scalprelaxed_vwap_pullback',
      'scalprelaxed_breakout_retest',
      'scalprelaxed_support_resistance_rejection',
      'alirezastrategy',
      'alirezastrategy_shadow',
      'alirezastrategy_relaxed',
      'forecast_ml',
      'forecast_dl',
      'forecast_no_ml',
    ];

    for (const id of catalogIds) {
      expect(FEATURE_REGISTRY[id]).toBeDefined();
    }
  });

  it('pins the spot strategies to C9 D9 ref3600 and legacy forecast rows', () => {
    expect(FEATURE_REGISTRY['alirezastrategy']).toMatchObject({
      complexityLevel: 9,
      difficultyLevel: 9,
      referenceMs: 3600,
    });
    expect(FEATURE_REGISTRY['forecast_ml']).toMatchObject({
      complexityLevel: 9,
      difficultyLevel: 8,
      referenceMs: 3600,
    });
    expect(FEATURE_REGISTRY['forecast_dl']).toMatchObject({
      complexityLevel: 9,
      difficultyLevel: 9,
      referenceMs: 4800,
    });
    expect(FEATURE_REGISTRY['forecast_no_ml']).toMatchObject({
      complexityLevel: 7,
      difficultyLevel: 6,
      referenceMs: 1100,
    });
  });

  it('resolves a strategy id first, then the finder model, then the method', () => {
    expect(resolveFeature({ strategy: 'candlepattern' }).featureId).toBe(
      'candlepattern',
    );
    expect(
      resolveFeature({ signalFinderModel: 'alirezastrategy_shadow' }).featureId,
    ).toBe('alirezastrategy_shadow');
    expect(resolveFeature({ method: ['dl'] }).featureId).toBe('forecast_dl');
    expect(resolveFeature({ method: ['ml', 'dl'] }).featureId).toBe(
      'forecast_dl',
    );
    expect(resolveFeature({ method: ['ml'] }).featureId).toBe('forecast_ml');
    expect(resolveFeature({ method: [] }).featureId).toBe('forecast_no_ml');
    expect(resolveFeature({ strategy: 'unknown_strategy' }).featureId).toBe(
      'forecast_no_ml',
    );
  });

  it('estimates credits at the reference runtime', () => {
    // forecast_ml: S=8.6 -> B20, C9, 3600ms -> 20*9*1.8 = 324.
    expect(estimateCredits(FEATURE_REGISTRY['forecast_ml'] as never)).toBe(324);
    // candlepattern_no_ml: S=5.6 -> B10, C6, 330ms -> 10*6*1 = 60.
    expect(
      estimateCredits(FEATURE_REGISTRY['candlepattern_no_ml'] as never),
    ).toBe(60);
  });
});
