"""CandlePattern NoML-Fast – last 40 bars only, focus last 15, no NewPredictor."""
from .pipeline import run_candlepattern
from .config import DEFAULT_CONFIG, PatternConfig

__all__ = ["run_candlepattern", "DEFAULT_CONFIG", "PatternConfig"]
