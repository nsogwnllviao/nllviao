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
from .aiprediction_adapter import predict_from_candles
from .chart_renderer import render_chart
from .serializers import save_json, save_patterns_csv
from .pattern_validator import select_patterns, within_action_window
from .config import DEFAULT_CONFIG
from .pattern_registry import PATTERN_CATALOG

PROJECT_ROOT = Path(__file__).resolve().parents[1]


def _plain(value):
    import numpy as np
    if isinstance(value, dict): return {str(k): _plain(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)): return [_plain(v) for v in value]
    if isinstance(value, np.integer): return int(value)
    if isinstance(value, np.floating): return float(value) if np.isfinite(value) else None
    if isinstance(value, np.bool_): return bool(value)
    if isinstance(value, float): return value if __import__('math').isfinite(value) else None
    return value


def run_candlepattern(symbol="BTCUSDT", timeframe="15m", analysis_candles=1000, chart_candles=40, market="crypto", output_dir=None):
    started = datetime.now(timezone.utc)
    clock = time.perf_counter()
    symbol, timeframe = validate_request(symbol, timeframe, analysis_candles, chart_candles, market)
    df, source, warnings = fetch_closed(symbol, timeframe, int(analysis_candles), market)
    retrieved_at = df.attrs.get("retrieved_at_utc", datetime.now(timezone.utc).isoformat())
    patterns = detect_candlesticks(df) + detect_reversals(df) + detect_continuations(df) + detect_breakouts(df)
    latest_index = len(df) - 1
    for pattern in patterns:
        if not within_action_window(pattern, latest_index, max_closed_after=2):
            pattern["status"] = "expired"
            pattern["expired_reason"] = "three_or_more_closed_candles_after_pattern_end"
    dedup = {}
    for p in patterns:
        key = (p["pattern_id"], p["start_index"], p["end_index"])
        if key not in dedup or p["confidence_score"] > dedup[key]["confidence_score"]:
            dedup[key] = p
    raw_pattern_count = len(dedup)
    patterns = select_patterns(sorted(dedup.values(), key=lambda p: (p["end_index"], p["pattern_category"], p["pattern_id"])))
    ai = predict_from_candles(df, symbol, timeframe, market)
    if ai.get("status") != "ok":
        warnings.append("newpredictor_unavailable; pattern analysis continues without AI arrow")
    root = Path(output_dir) if output_dir else PROJECT_ROOT / "results" / "candlepattern"
    if not root.is_absolute(): root = PROJECT_ROOT / root
    stamp = run_stamp(symbol).replace("_", "", 1)
    folder_name = f"{safe_slug(symbol)}-{safe_slug(timeframe)}-{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}-{stamp[-4:]}"
    run_dir = unique_path(root, folder_name, suffix="")
    run_dir.mkdir(parents=True, exist_ok=False)
    chart_path = run_dir / "chart.png"
    chart_state = "pending"
    chart_error = None
    try:
        render_chart(df, patterns, symbol, timeframe, int(chart_candles), source, ai, chart_path)
        chart_state = "ok"
    except Exception as exc:
        chart_state = "error"
        chart_error = f"{type(exc).__name__}: {exc}"
        warnings.append("chart_render_failed")
    counts = {"by_category": dict(Counter(p["pattern_category"] for p in patterns)), "by_status": dict(Counter(p["status"] for p in patterns))}
    end = datetime.now(timezone.utc)
    try:
        commit = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=PROJECT_ROOT, stderr=subprocess.DEVNULL, text=True, timeout=2).strip()
    except Exception:
        commit = None
    metadata = {
        "symbol": symbol, "timeframe": timeframe, "market": market,
        "analysis_candles_requested": int(analysis_candles), "analysis_candles_received": len(df), "analysis_candles_used": len(df),
        "chart_candles_requested": int(chart_candles), "chart_candles_used": min(int(chart_candles), len(df)),
        "data_source": source, "retrieved_at_utc": retrieved_at, "started_at_utc": started.isoformat(), "finished_at_utc": end.isoformat(),
        "duration_seconds": round(time.perf_counter() - clock, 4), "code_commit": commit,
        "detector_parameters": DEFAULT_CONFIG.__dict__, "raw_candidates_before_filter": raw_pattern_count, "selected_patterns": len(patterns),
        "data_status": "ok", "detection_status": "ok", "chart_status": chart_state, "chart_error": chart_error,
        "newpredictor_status": ai.get("status"), "pattern_counts": counts, "warnings": warnings,
        "errors": ([chart_error] if chart_error else []), "catalog_count": len(PATTERN_CATALOG), "catalog": PATTERN_CATALOG,
    }
    report = {"schema_version": "1.0", "run_metadata": metadata, "symbol": symbol, "timeframe": timeframe, "analysis_candles": len(df), "chart_candles": metadata["chart_candles_used"], "data_source": source, "patterns": patterns, "newpredictor": ai, "warnings": warnings, "errors": metadata["errors"]}
    save_patterns_csv(run_dir / "patterns.csv", patterns, symbol, timeframe)
    save_json(run_dir / "patterns.json", _plain(report))
    save_json(run_dir / "run_metadata.json", _plain(metadata))
    return {"run_dir": str(run_dir), "chart_path": str(chart_path) if chart_state == "ok" else None, "patterns_json": str(run_dir / "patterns.json"), "patterns_csv": str(run_dir / "patterns.csv"), "metadata_path": str(run_dir / "run_metadata.json"), "pattern_count": len(patterns), "patterns": patterns, "newpredictor": ai, "metadata": metadata}
