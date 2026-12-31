"""Single feature registry for credit metering (config/feature_registry.json).

Formula (pricing PDF): S = 0.6*C + 0.4*D; B from S bands
(<=4:5, <=6:10, <=8:15, otherwise 20 capped);
charged = ceil(B * C * max(1, elapsed_ms/2000)), minimum 1.
The Nest API implements the same formula; both read this one registry file.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from signalo.core.strategy_catalog import resolve_strategy_id
from signalo.paths import FEATURE_REGISTRY_JSON


@dataclass(frozen=True)
class FeatureEntry:
    feature_id: str
    complexity: float
    time_score: float


@lru_cache(maxsize=1)
def _load(path: str) -> tuple[dict[str, FeatureEntry], str]:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    features: dict[str, FeatureEntry] = {}
    for feature_id, entry in (raw.get("features") or {}).items():
        features[str(feature_id)] = FeatureEntry(
            feature_id=str(feature_id),
            complexity=float(entry["complexity"]),
            time_score=float(entry["timeScore"]),
        )
    default_id = str(raw.get("defaultFeatureId") or "forecast")
    return features, default_id


def load_feature_registry(path: str | Path | None = None) -> dict[str, FeatureEntry]:
    return dict(_load(str(path or FEATURE_REGISTRY_JSON))[0])


def get_feature(feature_id: str | None) -> FeatureEntry:
    features, default_id = _load(str(FEATURE_REGISTRY_JSON))
    key = resolve_strategy_id(feature_id) if feature_id else default_id
    entry = features.get(key) or features[default_id]
    return entry


def score(complexity: float, time_score: float) -> float:
    return 0.6 * complexity + 0.4 * time_score


def base_credits(complexity: float, time_score: float) -> int:
    s = score(complexity, time_score)
    if s <= 4:
        return 5
    if s <= 6:
        return 10
    if s <= 8:
        return 15
    return 20


def time_multiplier(elapsed_ms: float) -> float:
    return max(1.0, float(elapsed_ms) / 2000.0)


def charged_credits(complexity: float, time_score: float, elapsed_ms: float) -> int:
    return max(
        1,
        math.ceil(base_credits(complexity, time_score) * complexity * time_multiplier(elapsed_ms)),
    )
