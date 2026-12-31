import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { computeChargedCredits, resolveFeatureId } from './credits.formula';
import type {
  CreditCharge,
  FeatureEntry,
  MeteringPayload,
} from './credits.types';

/**
 * Fallback mirror of config/feature_registry.json, used only when the file
 * cannot be located (e.g. a packaged runtime without the repo config mount).
 * The credits spec asserts this mirror and the JSON file stay in sync.
 */
export const DEFAULT_FEATURES: Record<string, FeatureEntry> = {
  forecast: { complexity: 6, timeScore: 4 },
  technicalview_ai: { complexity: 8, timeScore: 6 },
  technicalview_no_ai: { complexity: 5, timeScore: 3 },
  technicalviewsimple_ai: { complexity: 6, timeScore: 4 },
  technicalviewsimple_no_ai: { complexity: 4, timeScore: 2 },
  candlepattern: { complexity: 7, timeScore: 5 },
  candlepattern_no_ml: { complexity: 3, timeScore: 1.5 },
  scalp_vwap_pullback: { complexity: 4, timeScore: 2 },
  scalp_breakout_retest: { complexity: 4, timeScore: 2 },
  scalp_support_resistance_rejection: { complexity: 4, timeScore: 2 },
  scalprelaxed_vwap_pullback: { complexity: 4, timeScore: 2 },
  scalprelaxed_breakout_retest: { complexity: 4, timeScore: 2 },
  scalprelaxed_support_resistance_rejection: { complexity: 4, timeScore: 2 },
  spot: { complexity: 7, timeScore: 5 },
  spot_shadow: { complexity: 7, timeScore: 5 },
  spot_relaxed: { complexity: 8, timeScore: 6 },
  signal_finder: { complexity: 9, timeScore: 9 },
};

export const DEFAULT_FEATURE_ID = 'forecast';

interface RegistryFile {
  defaultFeatureId?: unknown;
  features?: Record<string, { complexity?: unknown; timeScore?: unknown }>;
}

@Injectable()
export class CreditsService {
  private readonly features: Map<string, FeatureEntry>;
  private readonly defaultFeatureId: string;

  constructor(config: ConfigService) {
    const loaded = this.loadRegistry(config);
    this.features = loaded.features;
    this.defaultFeatureId = loaded.defaultFeatureId;
  }

  getFeature(
    featureId: string | undefined | null,
  ): FeatureEntry & { featureId: string } {
    const resolved = resolveFeatureId(featureId);
    const entry =
      this.features.get(resolved) ?? this.features.get(this.defaultFeatureId);
    return {
      featureId:
        entry === this.features.get(resolved) && resolved
          ? resolved
          : this.defaultFeatureId,
      complexity: entry?.complexity ?? 6,
      timeScore: entry?.timeScore ?? 4,
    };
  }

  featureIds(): string[] {
    return [...this.features.keys()];
  }

  /** Estimate charged at the registry reference time (timeScore seconds). */
  estimateCharge(featureId: string | undefined | null): CreditCharge {
    const feature = this.getFeature(featureId);
    return {
      ...computeChargedCredits(
        feature.complexity,
        feature.timeScore,
        feature.timeScore * 1000,
      ),
      featureId: feature.featureId,
    };
  }

  chargeFor(
    featureId: string | undefined | null,
    elapsedMs: number,
  ): CreditCharge {
    const feature = this.getFeature(featureId);
    return {
      ...computeChargedCredits(
        feature.complexity,
        feature.timeScore,
        elapsedMs,
      ),
      featureId: feature.featureId,
    };
  }

  /**
   * Charge from worker metering. Returns null when metering is absent or
   * malformed so callers fall back to the reservation estimate.
   */
  chargeFromMetering(
    metering: MeteringPayload | undefined | null,
  ): CreditCharge | null {
    if (!metering || typeof metering !== 'object') {
      return null;
    }
    const { featureId, elapsedMs, complexity, timeScore } = metering;
    const values = [elapsedMs, complexity, timeScore];
    if (
      typeof featureId !== 'string' ||
      featureId.length === 0 ||
      values.some(
        (value) =>
          typeof value !== 'number' || !Number.isFinite(value) || value < 0,
      )
    ) {
      return null;
    }
    return {
      ...computeChargedCredits(complexity, timeScore, elapsedMs),
      featureId: resolveFeatureId(featureId) || featureId,
    };
  }

  private loadRegistry(config: ConfigService): {
    features: Map<string, FeatureEntry>;
    defaultFeatureId: string;
  } {
    const configured = config.get<string>('FEATURE_REGISTRY_PATH');
    const candidates = [
      ...(configured !== undefined && configured.trim().length > 0
        ? [configured]
        : []),
      resolve(process.cwd(), '../../config/feature_registry.json'),
      resolve(process.cwd(), 'config/feature_registry.json'),
    ];
    const found = candidates.find((candidate) => existsSync(candidate));

    if (found !== undefined) {
      try {
        const raw = JSON.parse(readFileSync(found, 'utf8')) as RegistryFile;
        const features = new Map<string, FeatureEntry>();
        for (const [id, entry] of Object.entries(raw.features ?? {})) {
          if (
            typeof entry?.complexity === 'number' &&
            typeof entry?.timeScore === 'number'
          ) {
            features.set(id, {
              complexity: entry.complexity,
              timeScore: entry.timeScore,
            });
          }
        }
        if (features.size > 0) {
          return {
            features,
            defaultFeatureId:
              typeof raw.defaultFeatureId === 'string' &&
              raw.defaultFeatureId.length > 0
                ? raw.defaultFeatureId
                : DEFAULT_FEATURE_ID,
          };
        }
      } catch {
        // Fall through to the embedded mirror.
      }
    }

    return {
      features: new Map(Object.entries(DEFAULT_FEATURES)),
      defaultFeatureId: DEFAULT_FEATURE_ID,
    };
  }
}
