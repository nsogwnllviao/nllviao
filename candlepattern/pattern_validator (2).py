"""Conservative post-detection selection: reject weak candidates and overlapping candle labels."""
from __future__ import annotations

CANDLE_MIN_SCORE = {
    "doji": 0.72, "spinning_top": 0.70, "bullish_marubozu": 0.84, "bearish_marubozu": 0.84,
    "hammer": 0.72, "hanging_man": 0.72, "inverted_hammer": 0.72, "shooting_star": 0.72,
    "bullish_engulfing": 0.80, "bearish_engulfing": 0.80, "bullish_harami": 0.74, "bearish_harami": 0.74,
    "dark_cloud_cover": 0.78, "piercing_line": 0.78, "morning_star": 0.78, "evening_star": 0.78,
    "three_white_soldiers": 0.80, "three_black_crows": 0.80, "dragonfly_doji": 0.82, "gravestone_doji": 0.82,
    "tweezer_top": 0.72, "tweezer_bottom": 0.72,
}
CANDLE_PRIORITY = {
    "three_white_soldiers": 10, "three_black_crows": 10, "morning_star": 9, "evening_star": 9,
    "bullish_engulfing": 8, "bearish_engulfing": 8, "dark_cloud_cover": 8, "piercing_line": 8,
    "tweezer_top": 7, "tweezer_bottom": 7, "bullish_harami": 6, "bearish_harami": 6,
    "hammer": 5, "hanging_man": 5, "inverted_hammer": 5, "shooting_star": 5,
    "bullish_marubozu": 5, "bearish_marubozu": 5, "dragonfly_doji": 4, "gravestone_doji": 4,
    "spinning_top": 2, "doji": 1,
}


def within_action_window(pattern, latest_index, max_closed_after=2):
    """A pattern is actionable only before three later candles have closed.

    age = 0  → pattern just completed on the latest candle
    age = 1–2 → still inside the usable window (matches the 3-candle expiry rule)
    age >= 3 → expired, no longer usable for prediction/trade
    """
    try:
        age = int(latest_index) - int(pattern.get("end_index", -10**9))
    except (TypeError, ValueError):
        return False
    return 0 <= age <= int(max_closed_after)


def select_patterns(patterns):
    """Return a conservative reportable subset; candle-pattern intervals cannot overlap."""
    expired = [p for p in patterns if p.get("status") == "expired"]
    # Both confirmed and still-forming patterns that remain inside the action
    # window are usable for prediction/trade. Expired ones stay only for audit.
    active = [p for p in patterns if p.get("status") in {"confirmed", "forming"}]
    pennants = {
        (p.get("start_index"), p.get("end_index"), p.get("direction"))
        for p in active
        if p.get("pattern_id") in {"bullish_pennant", "bearish_pennant"}
    }
    accepted = []
    for p in active:
        pid = p.get("pattern_id")
        score = float(p.get("confidence_score", 0) or 0)
        evidence = p.get("evidence") or {}
        if p.get("pattern_category") == "candlestick":
            if score < CANDLE_MIN_SCORE.get(pid, 0.78):
                continue
            accepted.append(p)
            continue
        if pid == "bump_and_run_reversal" and score < 0.82:
            continue
        if pid in {"bull_flag", "bear_flag"} and (
            p.get("start_index"), p.get("end_index"), p.get("direction")
        ) in pennants:
            continue
        if pid in {"bull_flag", "bear_flag", "bullish_pennant", "bearish_pennant"}:
            if float(evidence.get("pole_atr", 0)) < 1.5 or float(evidence.get("correction_to_pole", 1)) > 0.8:
                continue
            if pid in {"bullish_pennant", "bearish_pennant"} and not evidence.get("convergent_correction"):
                continue
        if pid in {"cup_and_handle", "inverse_cup_and_handle"}:
            if not evidence.get("all_components_complete") or not evidence.get("breakout_close_confirmed"):
                continue
            if float(evidence.get("fit_quality", 0)) < 0.60 or not 0.03 <= float(evidence.get("handle_depth_ratio", 0)) <= 0.50:
                continue
        minimum = 0.64 if pid in {"bull_flag", "bear_flag", "bullish_pennant", "bearish_pennant"} else 0.68
        if score < minimum:
            continue
        accepted.append(p)

    # On each candle, show the highest-specificity detected configuration only.
    chosen = []
    occupied = set()
    candles = sorted(
        (p for p in accepted if p.get("pattern_category") == "candlestick"),
        key=lambda p: (CANDLE_PRIORITY.get(p["pattern_id"], 0), float(p.get("confidence_score", 0))),
        reverse=True,
    )
    for p in candles:
        span = set(range(int(p["start_index"]), int(p["end_index"]) + 1))
        if span & occupied:
            continue
        chosen.append(p)
        occupied |= span
    structures = [p for p in accepted if p.get("pattern_category") != "candlestick"]
    return sorted(
        structures + chosen + expired,
        key=lambda p: (int(p.get("end_index", 0)), p.get("pattern_category", ""), p.get("pattern_id", "")),
    )
