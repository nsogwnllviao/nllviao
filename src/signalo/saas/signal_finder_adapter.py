"""Adapter from the legacy fast signal finder scan to the SaaS worker.

The real scanner (``signalo.strategies.fast_signal_finder.core``) ranks Binance
USDT spot symbols by 24h volatility/quote-volume, interleaves both rankings
(top 10 each, <=20 symbols), runs the underlying model (Spot shadow) over each
symbol's timeframes and stops once 3 actionable signals are found. This
adapter keeps those bounds conservative for a worker job: analysis candles
are capped at 500 and at most 10 mapped signals are returned. The scanner is
injectable so tests never touch the network.
"""
from __future__ import annotations

import math
import tempfile
from typing import Any, Callable

UNDERLYING_MODEL = "spot_shadow"
MIN_ANALYSIS_CANDLES = 80
MAX_ANALYSIS_CANDLES = 500
CHART_CANDLES = 70
MAX_SIGNALS = 10

# A scanner takes (model, analysis_candles, chart_candles) and returns the
# raw scan mapping produced by FastSignalFinderService.scan().
Scanner = Callable[..., dict[str, Any]]


def _num(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return number if math.isfinite(number) else None


def _int(value: Any) -> int | None:
    number = _num(value)
    return int(number) if number is not None and number >= 1 else None


def map_scan_signals(raw_signals: Any) -> list[dict[str, Any]]:
    """Map raw scanner signal rows to contract SignalFinderSignal dicts."""
    mapped: list[dict[str, Any]] = []
    for index, row in enumerate(raw_signals or [], 1):
        if not isinstance(row, dict):
            continue
        symbol = str(row.get("symbol") or "").strip().upper()
        direction = str(row.get("direction") or row.get("signal") or "").strip().upper()
        if not symbol or not direction:
            continue
        market = row.get("market_rank") if isinstance(row.get("market_rank"), dict) else {}
        item: dict[str, Any] = {
            "rank": _int(row.get("signal_rank")) or len(mapped) + 1,
            "symbol": symbol[:32],
            "timeframe": str(row.get("timeframe") or "")[:8],
            "direction": direction[:32],
            "status": str(row.get("status") or "")[:64],
        }
        for key, source in (
            ("entry", row.get("entry")),
            ("takeProfit", row.get("tp")),
            ("stopLoss", row.get("sl")),
            ("volatility24hPct", market.get("volatility_24h_pct")),
            ("quoteVolume24h", market.get("quote_volume_24h")),
        ):
            value = _num(source)
            if value is not None:
                item[key] = value
        for key, source in (
            ("volatilityRank", market.get("volatility_rank")),
            ("volumeRank", market.get("volume_rank")),
            ("scanRank", market.get("scan_rank")),
        ):
            value = _int(source)
            if value is not None:
                item[key] = value
        mapped.append(item)
        if len(mapped) >= MAX_SIGNALS:
            break
    return mapped


def _default_scanner(model: str, analysis_candles: int, chart_candles: int) -> dict[str, Any]:
    from signalo.strategies.fast_signal_finder.core import (
        FastScanRequest,
        FastSignalFinderService,
    )

    service = FastSignalFinderService()
    try:
        with tempfile.TemporaryDirectory(prefix="signalo-signal-finder-") as output_dir:
            return service.scan(
                FastScanRequest(
                    model=model,
                    analysis_candles=analysis_candles,
                    chart_candles=chart_candles,
                    output_dir=output_dir,
                )
            )
    finally:
        service.shutdown(wait=False)


def run_signal_finder(
    *,
    timeframe: str,
    candles: int,
    scanner: Scanner | None = None,
    model: str = UNDERLYING_MODEL,
) -> list[dict[str, Any]]:
    """Run the bounded fast scan and return contract-ready ranked signals."""
    analysis_candles = max(MIN_ANALYSIS_CANDLES, min(MAX_ANALYSIS_CANDLES, int(candles)))
    scan = (scanner or _default_scanner)(
        model=model, analysis_candles=analysis_candles, chart_candles=CHART_CANDLES
    )
    signals = map_scan_signals((scan or {}).get("signals"))
    # The scanner runs the model's own timeframes; the requested timeframe is
    # authoritative for the base result. Keep every returned signal (ranked),
    # but default a missing timeframe label to the requested one.
    for signal in signals:
        if not signal.get("timeframe"):
            signal["timeframe"] = timeframe[:8]
    return signals
