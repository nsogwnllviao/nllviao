"""AlirezaStrategy Shadow — same strategy rules, high/low (wick) anchors.

Identical to ``alirezastrategy`` except every price extreme, LEG origin/endpoint,
floor/ceiling confirmation, interaction touch, and Fibonacci anchor is taken from
candle **high/low** (wicks) instead of open/close (body).
"""
from .core import StrategyService, StrategyRequest, analyze
from .strategy_rules import (
    calculate_entry_risk,
    calculate_fibonacci,
    calculate_leg_directional_fibonacci,
    detect_ltf_leg,
    detect_htf_trend,
    is_spinning_top,
    validate_timeframe_relationship,
)

__all__ = [
    "StrategyService", "StrategyRequest", "analyze",
    "validate_timeframe_relationship", "detect_htf_trend", "detect_ltf_leg",
    "is_spinning_top", "calculate_fibonacci", "calculate_leg_directional_fibonacci", "calculate_entry_risk",
]
