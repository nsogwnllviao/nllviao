"""CandlePattern NoML-Fast pipeline.

Only the last ANALYSIS_CANDLES (default 40) bars are fetched and analyzed.
Patterns that do not touch the last FOCUS_CANDLES (default 15) are dropped.
No NewPredictor / ML.
"""
from __future__ import annotations

import json
import subprocess
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

try:
    from data_pipeline import run_stamp, safe_slug, unique_path
except ImportError:
    import re

    def run_stamp(symbol):
        return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    def safe_slug(value):
        return re.sub(r"[^A-Za-z0-9_.-]+", "_", str(value))

    def unique_path(root, name, suffix=""):
        candidate = Path(root) / f"{name}{suffix}"
        i = 1
        while candidate.exists():
            candidate = Path(root) / f"{name}-{i}{suffix}"
            i += 1
        return candidate

from .data_adapter import validate_request, fetch_closed
from .candlestick_patterns import detect_candlesticks
from .reversal_patterns import detect_reversals
from .continuation_patterns import detect_continuations
from .breakout_patterns import detect_breakouts
from .chart_renderer import render_chart
from .serializers import save_json, save_patterns_csv
from .pattern_validator import select_patterns
from .signal_engine import analyze_signals
from .config import DEFAULT_CONFIG
from .pattern_registry import PATTERN_CATALOG

PROJECT_ROOT = Path(__file__).resolve().parents[1]

# Hard caps – callers cannot request more
ANALYSIS_MAX = int(DEFAULT_CONFIG.analysis_candles)  # 40
FOCUS_BARS = int(DEFAULT_CONFIG.focus_candles)       # 15
CHART_BARS = int(DEFAULT_CONFIG.chart_candles)       # 40


def _plain(value):
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_plain(v) for v in value]
    if hasattr(value, "item"):
        try:
            return value.item()
        except Exception:
            pass
    return value


def _focus_filter(patterns, last_index: int, focus: int = FOCUS_BARS):
    """Keep only patterns that overlap the last `focus` closed bars."""
    start_focus = max(0, last_index - focus + 1)
    out = []
    for p in patterns:
        end = int(p.get("end_index", -1))
        start = int(p.get("start_index", end))
        # must touch the focus window
        if end < start_focus:
            continue
        if start > last_index:
            continue
        out.append(p)
    return out


def run_candlepattern(
    symbol="BTCUSDT",
    timeframe="15m",
    analysis_candles=40,
    chart_candles=40,
    market="crypto",
    output_dir=None,
    render=True,
):
    """Fast path: fetch ≤40 bars, detect, keep only patterns touching last 15 bars."""
    started = datetime.now(timezone.utc)
    clock = time.perf_counter()

    # Cap request – never fetch 300/400/1000
    analysis_candles = min(int(analysis_candles), ANALYSIS_MAX)
    chart_candles = min(int(chart_candles), analysis_candles, CHART_BARS)
    if analysis_candles < DEFAULT_CONFIG.min_history:
        analysis_candles = DEFAULT_CONFIG.min_history

    symbol, timeframe = validate_request(symbol, timeframe, analysis_candles, chart_candles, market)
    df, source, warnings = fetch_closed(symbol, timeframe, int(analysis_candles), market)

    # Safety: if more rows somehow arrived, keep only the tail
    if len(df) > ANALYSIS_MAX:
        df = df.tail(ANALYSIS_MAX).reset_index(drop=True)
        warnings.append(f"trimmed_to_{ANALYSIS_MAX}_bars")

    if df is None or len(df) == 0:
        raise ValueError("No closed candles returned for the requested symbol/timeframe")
    if len(df) < DEFAULT_CONFIG.min_history:
        raise ValueError(
            f"Need at least {DEFAULT_CONFIG.min_history} closed candles, got {len(df)}. "
            "Try a liquid symbol (e.g. BTCUSDT) or a higher timeframe."
        )

    retrieved_at = df.attrs.get("retrieved_at_utc", datetime.now(timezone.utc).isoformat())
    last_i = len(df) - 1

    raw = (
        detect_candlesticks(df)
        + detect_reversals(df)
        + detect_continuations(df)
        + detect_breakouts(df)
    )
    raw_pattern_count = len(raw)

    patterns = select_patterns(raw, last_index=last_i)
    patterns = _focus_filter(patterns, last_i, FOCUS_BARS)

    signal_report = analyze_signals(patterns, df)
    patterns = signal_report["patterns_enriched"]

    ai = {
        "status": "disabled",
        "note": "NoML-fast – NewPredictor not used; arrows follow pattern expected direction only",
    }

    root = Path(output_dir) if output_dir else PROJECT_ROOT / "results" / "candlepattern_NoML_fast"
    if not root.is_absolute():
        root = PROJECT_ROOT / root
    stamp = run_stamp(symbol).replace("_", "", 1)
    folder_name = (
        f"{safe_slug(symbol)}-{safe_slug(timeframe)}-"
        f"{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}-{stamp[-4:]}"
    )
    run_dir = unique_path(root, folder_name, suffix="")
    run_dir.mkdir(parents=True, exist_ok=False)

    chart_path = run_dir / "chart.png"
    chart_state = "skipped"
    chart_error = None
    if render:
        try:
            render_chart(
                df, patterns, symbol, timeframe, int(chart_candles), source, ai, chart_path
            )
            chart_state = "ok"
        except Exception as exc:
            chart_state = "error"
            chart_error = f"{type(exc).__name__}: {exc}"
            warnings.append("chart_render_failed")

    counts = {
        "by_category": dict(Counter(p["pattern_category"] for p in patterns)),
        "by_status": dict(Counter(p["status"] for p in patterns)),
    }
    end = datetime.now(timezone.utc)
    try:
        commit = subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=PROJECT_ROOT,
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=2,
        ).strip()
    except Exception:
        commit = None

    metadata = {
        "edition": "NoML-fast",
        "symbol": symbol,
        "timeframe": timeframe,
        "market": market,
        "analysis_candles_requested": int(analysis_candles),
        "analysis_candles_received": len(df),
        "analysis_candles_used": len(df),
        "analysis_cap": ANALYSIS_MAX,
        "focus_candles": FOCUS_BARS,
        "chart_candles_requested": int(chart_candles),
        "chart_candles_used": min(int(chart_candles), len(df)),
        "data_source": source,
        "retrieved_at_utc": retrieved_at,
        "started_at_utc": started.isoformat(),
        "finished_at_utc": end.isoformat(),
        "duration_seconds": round(time.perf_counter() - clock, 4),
        "code_commit": commit,
        "detector_parameters": DEFAULT_CONFIG.__dict__,
        "raw_candidates_before_filter": raw_pattern_count,
        "selected_patterns": len(patterns),
        "data_status": "ok",
        "detection_status": "ok",
        "chart_status": chart_state,
        "chart_error": chart_error,
        "newpredictor_status": "disabled_NoML_fast",
        "pattern_counts": counts,
        "warnings": warnings,
        "errors": ([chart_error] if chart_error else []),
        "catalog_count": len(PATTERN_CATALOG),
        "catalog": PATTERN_CATALOG,
    }
    report = {
        "schema_version": "1.0-fast",
        "run_metadata": metadata,
        "symbol": symbol,
        "timeframe": timeframe,
        "analysis_candles": len(df),
        "chart_candles": metadata["chart_candles_used"],
        "data_source": source,
        "patterns": patterns,
        "signal_summary": {k: v for k, v in signal_report.items() if k != "patterns_enriched"},
        "newpredictor": ai,
        "warnings": warnings,
        "errors": metadata["errors"],
    }
    save_patterns_csv(run_dir / "patterns.csv", patterns, symbol, timeframe)
    save_json(run_dir / "patterns.json", _plain(report))
    save_json(run_dir / "run_metadata.json", _plain(metadata))
    return {
        "run_dir": str(run_dir),
        "chart_path": str(chart_path) if chart_state == "ok" else None,
        "patterns_json": str(run_dir / "patterns.json"),
        "patterns_csv": str(run_dir / "patterns.csv"),
        "metadata_path": str(run_dir / "run_metadata.json"),
        "pattern_count": len(patterns),
        "patterns": patterns,
        "signal_summary": {k: v for k, v in signal_report.items() if k != "patterns_enriched"},
        "newpredictor": ai,
        "metadata": metadata,
    }
