"""Fast-mode config: detection only on a short recent window (no heavy history)."""
from dataclasses import dataclass


@dataclass(frozen=True)
class PatternConfig:
    swing_left: int = 2
    swing_right: int = 2
    min_history: int = 15
    price_tolerance_pct: float = 0.008
    atr_tolerance: float = 0.35
    breakout_atr: float = 0.15
    doji_body_ratio: float = 0.05
    small_body_ratio: float = 0.25
    strong_body_ratio: float = 0.70
    wick_body_multiple: float = 2.5
    trend_lookback: int = 6
    structure_window: int = 40
    min_pattern_bars: int = 4
    max_pattern_bars: int = 40
    max_retest_bars: int = 8
    gap_min_pct: float = 0.002

    # Fast window controls
    analysis_candles: int = 40   # hard cap: only last 40 bars are analyzed
    focus_candles: int = 15      # patterns must touch the last 15 bars to stay active
    chart_candles: int = 40      # chart shows the same 40-bar window
    max_raw_candles: int = 40    # ignore any larger fetch


DEFAULT_CONFIG = PatternConfig()
