import { baseCreditsFor, calculateCredits, timeScore } from './credit-formula';

/**
 * Feature registry (pricing doc section 4 tables): maps every catalog
 * strategy id plus the legacy ML/DL/no-ML forecast features to their
 * complexity (C), difficulty (D) and reference runtime (ms). The registry
 * keys are wire-stable (catalog ids never change, see the plan section 1).
 */
export interface FeatureDefinition {
  featureId: string;
  complexityLevel: number;
  difficultyLevel: number;
  referenceMs: number;
}

function define(
  featureId: string,
  complexityLevel: number,
  difficultyLevel: number,
  referenceMs: number,
): FeatureDefinition {
  return { featureId, complexityLevel, difficultyLevel, referenceMs };
}

export const FEATURE_REGISTRY: Readonly<Record<string, FeatureDefinition>> = {
  // technicalviewsimple_* : C6 D5 ref850
  technicalviewsimple_ai: define('technicalviewsimple_ai', 6, 5, 850),
  technicalviewsimple_no_ai: define('technicalviewsimple_no_ai', 6, 5, 850),
  // technicalview_* : C8 D7 ref1900
  technicalview_ai: define('technicalview_ai', 8, 7, 1900),
  technicalview_no_ai: define('technicalview_no_ai', 8, 7, 1900),
  // candlepattern : C7 D6 ref650 / fast variant : C6 D5 ref330
  candlepattern: define('candlepattern', 7, 6, 650),
  candlepattern_no_ml: define('candlepattern_no_ml', 6, 5, 330),
  // scalp_* strict : C8 D7 ref1250
  scalp_vwap_pullback: define('scalp_vwap_pullback', 8, 7, 1250),
  scalp_breakout_retest: define('scalp_breakout_retest', 8, 7, 1250),
  scalp_support_resistance_rejection: define(
    'scalp_support_resistance_rejection',
    8,
    7,
    1250,
  ),
  // scalprelaxed_* : C7 D6 ref950
  scalprelaxed_vwap_pullback: define('scalprelaxed_vwap_pullback', 7, 6, 950),
  scalprelaxed_breakout_retest: define(
    'scalprelaxed_breakout_retest',
    7,
    6,
    950,
  ),
  scalprelaxed_support_resistance_rejection: define(
    'scalprelaxed_support_resistance_rejection',
    7,
    6,
    950,
  ),
  // alirezastrategy* (Spot Strategy) : C9 D9 ref3600
  alirezastrategy: define('alirezastrategy', 9, 9, 3600),
  alirezastrategy_shadow: define('alirezastrategy_shadow', 9, 9, 3600),
  alirezastrategy_relaxed: define('alirezastrategy_relaxed', 9, 9, 3600),
  // Legacy ML forecast ensemble.
  forecast_ml: define('forecast_ml', 9, 8, 3600),
  forecast_dl: define('forecast_dl', 9, 9, 4800),
  forecast_no_ml: define('forecast_no_ml', 7, 6, 1100),
};

export interface FeatureCreditInfo extends FeatureDefinition {
  timeScore: number;
  baseCredits: number;
}

export function featureCreditInfo(
  feature: FeatureDefinition,
): FeatureCreditInfo {
  return {
    ...feature,
    timeScore: timeScore(feature.complexityLevel, feature.difficultyLevel),
    baseCredits: baseCreditsFor(
      feature.complexityLevel,
      feature.difficultyLevel,
    ),
  };
}

export function getFeature(featureId: string): FeatureDefinition | undefined {
  return FEATURE_REGISTRY[featureId];
}

/**
 * Resolves the billed feature for a request: an explicit catalog strategy id
 * (or a signal-finder model) wins; otherwise the legacy forecast feature is
 * chosen from the requested methods (dl beats ml, neither means no-ml).
 */
export function resolveFeature(request: {
  strategy?: string | null;
  signalFinderModel?: string | null;
  method?: readonly string[] | string | null;
}): FeatureDefinition {
  const explicit = request.strategy ?? request.signalFinderModel;

  if (explicit) {
    const known = FEATURE_REGISTRY[explicit];

    if (known) {
      return known;
    }
  }

  const methods = Array.isArray(request.method)
    ? request.method
    : request.method
      ? [request.method]
      : [];

  if (methods.includes('dl')) {
    return FEATURE_REGISTRY['forecast_dl'];
  }

  if (methods.includes('ml')) {
    return FEATURE_REGISTRY['forecast_ml'];
  }

  return FEATURE_REGISTRY['forecast_no_ml'];
}

export function resolveFeatureById(featureId: string): FeatureDefinition {
  return resolveFeature({ strategy: featureId });
}

/** Credit estimate at the feature's reference runtime (quota gate). */
export function estimateCredits(feature: FeatureDefinition): number {
  return calculateCredits({
    baseCredits: baseCreditsFor(
      feature.complexityLevel,
      feature.difficultyLevel,
    ),
    complexityLevel: feature.complexityLevel,
    elapsedMs: feature.referenceMs,
  });
}

export function creditsForElapsed(
  feature: FeatureDefinition,
  elapsedMs: number,
): number {
  return calculateCredits({
    baseCredits: baseCreditsFor(
      feature.complexityLevel,
      feature.difficultyLevel,
    ),
    complexityLevel: feature.complexityLevel,
    elapsedMs,
  });
}
