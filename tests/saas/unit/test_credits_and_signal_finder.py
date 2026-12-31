"""Credit formula, feature registry coverage, spot alias, signal finder adapter."""
from __future__ import annotations

import pytest

from signalo.core.strategy_catalog import (
    get_strategy,
    load_strategy_catalog,
    resolve_strategy_id,
)
from signalo.saas.feature_registry import (
    base_credits,
    charged_credits,
    get_feature,
    load_feature_registry,
    score,
)
from signalo.saas.signal_finder_adapter import map_scan_signals, run_signal_finder


def test_registry_covers_every_catalog_strategy():
    registry = load_feature_registry()
    for entry in load_strategy_catalog():
        if entry["enabled"]:
            assert entry["id"] in registry, entry["id"]
    assert "forecast" in registry


def test_spot_aliases_resolve_to_canonical_ids():
    assert resolve_strategy_id("alirezastrategy") == "spot"
    assert resolve_strategy_id("alirezastrategy_shadow") == "spot_shadow"
    assert resolve_strategy_id("alirezastrategy_relaxed") == "spot_relaxed"
    assert get_strategy("alirezastrategy")["id"] == "spot"
    assert get_strategy("alirezastrategy_shadow")["name"] == "Spot Strategy Shadow"


def test_formula_bands_and_charge():
    assert score(7, 5) == pytest.approx(6.2)
    assert base_credits(4, 2) == 5  # S=3.2
    assert base_credits(6, 4) == 10  # S=5.2
    assert base_credits(7, 5) == 15  # S=6.2
    assert base_credits(9, 9) == 20  # S=9.0
    # estimated spot charge: B=15, C=7, elapsed=5000ms -> x2.5
    assert charged_credits(7, 5, 5000) == 263
    # fast jobs never go below the base charge and never below 1
    assert charged_credits(3, 1.5, 100) == 15
    assert charged_credits(9, 9, 9000) == 810


def test_unknown_feature_falls_back_to_default():
    assert get_feature("nope").feature_id == "forecast"
    assert get_feature(None).feature_id == "forecast"
    assert get_feature("alirezastrategy").feature_id == "spot"


def test_adapter_maps_and_caps_signals():
    raw = [
        {
            "signal_rank": 1, "symbol": "btcusdt", "timeframe": "4h",
            "direction": "LONG", "status": "READY", "entry": 100.0,
            "tp": 110.0, "sl": 90.0,
            "market_rank": {
                "volatility_rank": 1, "volume_rank": 2,
                "volatility_24h_pct": 4.5, "quote_volume_24h": 99.0,
                "scan_rank": 1,
            },
        },
        {"symbol": "", "direction": "LONG"},
        {"signal_rank": 2, "symbol": "ETHUSDT", "direction": "short", "status": "READY"},
    ]
    mapped = map_scan_signals(raw)
    assert len(mapped) == 2
    assert mapped[0]["symbol"] == "BTCUSDT"
    assert mapped[0]["takeProfit"] == 110.0
    assert mapped[0]["volatilityRank"] == 1
    assert mapped[1]["rank"] == 2


def test_chart_image_renders_data_uri_and_fails_soft_without_candles():
    from types import SimpleNamespace

    from signalo.saas.chart_image import render_chart_image

    empty = SimpleNamespace(
        series=SimpleNamespace(candles=[]),
        meta=SimpleNamespace(symbol="BTCUSDT", timeframe="4h"),
        signal=SimpleNamespace(entry=100.0, stopLoss=90.0, takeProfits=[110.0]),
        levels=SimpleNamespace(pivot=100.0, support=[95.0], resistance=[105.0]),
    )
    assert render_chart_image(empty) is None

    candles = [
        SimpleNamespace(close=100.0 + i)
        for i in range(30)
    ]
    result = SimpleNamespace(
        series=SimpleNamespace(candles=candles),
        meta=empty.meta,
        signal=empty.signal,
        levels=empty.levels,
    )
    image = render_chart_image(result)
    assert image is not None
    assert image.startswith("data:image/png;base64,")
    assert len(image) < 700_000


def test_run_signal_finder_uses_injected_scanner_and_caps_candles():
    seen = {}

    def fake_scanner(model, analysis_candles, chart_candles):
        seen.update(model=model, candles=analysis_candles)
        return {"signals": []}

    assert run_signal_finder(timeframe="4h", candles=5000, scanner=fake_scanner) == []
    assert seen == {"model": "spot_shadow", "candles": 500}
