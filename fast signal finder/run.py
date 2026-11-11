#!/usr/bin/env python3
"""CLI launcher for the fast signal finder service."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fast_signal_finder.core import FastScanRequest, FastSignalFinderService  # noqa: E402


def _choose_model(models: dict[str, tuple[str, ...]]) -> str:
    names = list(models)
    print("\nFast Signal Finder — choose one of the existing Personal Full Run strategies")
    for index, name in enumerate(names, 1):
        print(f"  {index:2d}. {name} ({', '.join(models[name])})")
    answer = input("Strategy number/name [technicalview_no_ai]: ").strip()
    if not answer:
        return "technicalview_no_ai"
    if answer.isdigit() and 1 <= int(answer) <= len(names):
        return names[int(answer) - 1]
    if answer in models:
        return answer
    raise ValueError(f"Unknown model: {answer}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Scan Binance's top volatile/traded USDT pairs for up to 3 actionable signals.")
    parser.add_argument("--model", help="One of the 13 existing Personal Full Run model names")
    parser.add_argument("--analysis-candles", type=int, default=500)
    parser.add_argument("--chart-candles", type=int, default=70)
    parser.add_argument("--output-dir", default=None)
    parser.add_argument("--list-models", action="store_true")
    args = parser.parse_args()

    service = FastSignalFinderService()
    try:
        if args.list_models:
            for name, timeframes in service.available_models.items():
                print(f"{name}: {', '.join(timeframes)}")
            return 0
        model = args.model
        if not model:
            if not sys.stdin.isatty():
                parser.error("--model is required in non-interactive mode (or use --list-models)")
            model = _choose_model(service.available_models)
        request = FastScanRequest(model=model, analysis_candles=args.analysis_candles,
                                  chart_candles=args.chart_candles, output_dir=args.output_dir)
        result = service.scan(request)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        print(f"\nFound {result['signals_found']} actionable signal(s); output: {result['output_dir']}")
        return 0
    except (ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    finally:
        service.shutdown(wait=True)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
