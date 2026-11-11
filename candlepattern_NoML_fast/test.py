"""Interactive / CLI runner for CandlePattern NoML-Fast.

- Max 40 analysis candles (requests above that are capped)
- Focus: patterns touching last 15 bars
- No NewPredictor / ML
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

# Allow running as: python candlepattern_NoML_fast/test.py
_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parent
for p in (str(_ROOT), str(_HERE)):
    if p not in sys.path:
        sys.path.insert(0, p)

try:
    from candlepattern_NoML_fast.pipeline import run_candlepattern, ANALYSIS_MAX, FOCUS_BARS
    from candlepattern_NoML_fast.config import DEFAULT_CONFIG
except ImportError:
    # running from inside the package directory
    from pipeline import run_candlepattern, ANALYSIS_MAX, FOCUS_BARS
    from config import DEFAULT_CONFIG


def _prompt(label: str, default) -> str:
    try:
        value = input(f"{label} [{default}]: ").strip()
    except EOFError:
        value = ""
    return value or str(default)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="CandlePattern NoML-Fast – last 40 bars, focus last 15, no ML"
    )
    parser.add_argument("--symbol")
    parser.add_argument("--timeframe")
    parser.add_argument("--analysis-candles", type=int, default=None,
                        help=f"capped at {ANALYSIS_MAX}")
    parser.add_argument("--chart-candles", type=int, default=None)
    parser.add_argument("--market", default="crypto")
    parser.add_argument("--output-dir")
    parser.add_argument("--no-chart", action="store_true",
                        help="skip PNG render (faster)")
    args = parser.parse_args()

    interactive = not any(
        (args.symbol, args.timeframe, args.analysis_candles is not None, args.chart_candles is not None)
    )

    if interactive:
        print("=== CandlePattern NoML-Fast ===")
        print(f"(analysis capped at {ANALYSIS_MAX} bars, focus last {FOCUS_BARS}, no NewPredictor)\n")
        symbol = _prompt("Asset symbol", "BTCUSDT")
        timeframe = _prompt("Timeframe", "15m")
        analysis = int(_prompt(f"Analysis candles (max {ANALYSIS_MAX})", ANALYSIS_MAX))
        chart = int(_prompt("Chart candles", min(40, ANALYSIS_MAX)))
        market = _prompt("Market (crypto/forex/stock)", args.market)
        output = _prompt("Output directory", "results/candlepattern_NoML_fast")
        render = _prompt("Render chart? (y/n)", "y").lower() not in {"n", "no", "0"}
    else:
        symbol = args.symbol or "BTCUSDT"
        timeframe = args.timeframe or "15m"
        analysis = args.analysis_candles if args.analysis_candles is not None else ANALYSIS_MAX
        chart = args.chart_candles if args.chart_candles is not None else min(40, ANALYSIS_MAX)
        market = args.market
        output = args.output_dir
        render = not args.no_chart

    # Hard cap before calling pipeline
    if analysis > ANALYSIS_MAX:
        print(f"Note: analysis_candles {analysis} > {ANALYSIS_MAX} → using {ANALYSIS_MAX}")
        analysis = ANALYSIS_MAX
    chart = min(chart, analysis)

    try:
        print("\nFetching market data (≤40 closed candles)...")
        print("Validating OHLC...")
        print(f"Detecting patterns on last {analysis} bars (focus last {FOCUS_BARS})...")
        result = run_candlepattern(
            symbol=symbol,
            timeframe=timeframe,
            analysis_candles=analysis,
            chart_candles=chart,
            market=market,
            output_dir=output,
            render=render,
        )
        meta = result.get("metadata") or {}
        print(f"\nDone in {meta.get('duration_seconds', '?')}s")
        print(f"Bars used: {meta.get('analysis_candles_used')}")
        print(f"Patterns (touching last {FOCUS_BARS}): {result['pattern_count']}")
        print(f"Results: {result['run_dir']}")
        for key in ("chart_path", "patterns_json", "patterns_csv", "metadata_path"):
            if result.get(key):
                print(f"  {key}: {result[key]}")
        # list top patterns briefly
        for p in (result.get("patterns") or [])[:8]:
            print(
                f"  - {p.get('pattern_id')} | {p.get('status')} | "
                f"{p.get('direction')} | bars {p.get('start_index')}-{p.get('end_index')}"
            )
        return 0
    except Exception as exc:
        import traceback
        print(f"CandlePattern failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        traceback.print_exc()
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
