"""VWAP Pullback + Momentum detector (RELAXED but improved version)."""
from __future__ import annotations
import numpy as np
import pandas as pd
from scalp.common.indicators import atr, vwap_session, roc
from scalp.common.models import SignalType, DetectionStatus, TradeSignal
from scalp.common.risk import validate_levels, estimate_roundtrip_cost_pct, ensure_min_risk_stop

DEFAULT_PARAMS = {
    "vwap_reset_hour_utc": 0,
    "roc_period": 6,
    "pullback_atr_mult": 0.60,          # looser than strict (0.42)
    "min_trend_bars": 4,
    "momentum_threshold": 0.045,        # lower than strict (0.09)
    "min_rr": 1.25,
    "sl_atr_mult": 0.95,
    "tp_rr": 1.65,
    "min_risk_pct": 0.30,
    "trend_align_ratio": 0.62,          # lower than strict (0.75)
    "min_body_atr_ratio": 0.28,         # lower than strict
    "volume_ma_period": 20,
    "volume_mult": 1.05,                # mild volume filter
    "max_signal_age_bars": 10,
}

def detect_vwap_pullback(df: pd.DataFrame, params: dict | None = None) -> TradeSignal:
    p = {**DEFAULT_PARAMS, **(params or {})}
    signal = TradeSignal(strategy_params=p)
    if len(df) < 45:
        signal.status = DetectionStatus.NO_SIGNAL
        signal.reason = "insufficient_history"
        return signal

    vwap = vwap_session(df, reset_utc_hour=p["vwap_reset_hour_utc"])
    atr_s = atr(df, 14)
    roc_s = roc(df["close"].astype(float), p["roc_period"])
    last = len(df) - 1
    close = float(df["close"].iloc[last])
    open_ = float(df["open"].iloc[last])
    high = float(df["high"].iloc[last])
    low = float(df["low"].iloc[last])
    v_last = float(vwap.iloc[last]) if not np.isnan(vwap.iloc[last]) else None
    atr_last = float(atr_s.iloc[last]) if not np.isnan(atr_s.iloc[last]) else close * 0.005
    roc_last = float(roc_s.iloc[last]) if not np.isnan(roc_s.iloc[last]) else 0.0

    if v_last is None or v_last <= 0:
        signal.status = DetectionStatus.NO_SIGNAL
        signal.reason = "invalid_vwap"
        return signal

    signal.indicators = {
        "vwap": v_last, "close": close, "atr": atr_last, "roc": roc_last,
        "dist_to_vwap_pct": (close - v_last) / v_last * 100.0,
    }

    look = min(int(p["min_trend_bars"]), last)
    recent_close = df["close"].astype(float).iloc[last - look : last + 1]
    recent_vwap = vwap.iloc[last - look : last + 1]
    above = int((recent_close > recent_vwap).sum())
    below = int((recent_close < recent_vwap).sum())
    vwap_slope = float(recent_vwap.iloc[-1] - recent_vwap.iloc[0]) / max(look, 1)
    align = float(p["trend_align_ratio"])
    mom_th = float(p["momentum_threshold"])

    trend = "neutral"
    if above >= look * align and vwap_slope >= 0 and roc_last > mom_th:
        trend = "up"
    elif below >= look * align and vwap_slope <= 0 and roc_last < -mom_th:
        trend = "down"
    else:
        # mild soft bias allowed in RELAXED
        if close > v_last and roc_last > mom_th * 0.5:
            trend = "up"
            signal.warnings.append("mild_soft_trend_up")
        elif close < v_last and roc_last < -mom_th * 0.5:
            trend = "down"
            signal.warnings.append("mild_soft_trend_down")
        else:
            signal.status = DetectionStatus.NO_SIGNAL
            signal.reason = "no_clear_trend_and_momentum"
            return signal

    dist = abs(close - v_last)
    if dist > atr_last * float(p["pullback_atr_mult"]):
        signal.signal = SignalType.WAIT
        signal.status = DetectionStatus.WAITING
        signal.direction = "long" if trend == "up" else "short"
        signal.reason = "waiting_for_pullback_to_vwap"
        return signal

    body = abs(close - open_)
    body_atr_ratio = body / atr_last if atr_last > 0 else 0.0
    min_body = float(p["min_body_atr_ratio"])
    confirming = []

    if trend == "up":
        if low > v_last + atr_last * 0.18:
            signal.signal = SignalType.WAIT
            signal.status = DetectionStatus.WAITING
            signal.direction = "long"
            signal.reason = "pullback_not_touched_vwap"
            return signal
        if close < v_last or body_atr_ratio < min_body or (close <= open_ and roc_last <= 0):
            signal.status = DetectionStatus.NO_SIGNAL
            signal.reason = "weak_bullish_confirmation"
            return signal
        confirming = ["uptrend", "pullback_to_vwap", "bullish_close"]
        direction = "long"
        entry = close
        stop = min(low, v_last) - atr_last * float(p["sl_atr_mult"]) * 0.50
    else:
        if high < v_last - atr_last * 0.18:
            signal.signal = SignalType.WAIT
            signal.status = DetectionStatus.WAITING
            signal.direction = "short"
            signal.reason = "pullback_not_touched_vwap"
            return signal
        if close > v_last or body_atr_ratio < min_body or (close >= open_ and roc_last >= 0):
            signal.status = DetectionStatus.NO_SIGNAL
            signal.reason = "weak_bearish_confirmation"
            return signal
        confirming = ["downtrend", "pullback_to_vwap", "bearish_close"]
        direction = "short"
        entry = close
        stop = max(high, v_last) + atr_last * float(p["sl_atr_mult"]) * 0.50

    # mild volume filter
    if float(p.get("volume_mult", 0)) > 0 and "volume" in df.columns:
        vol_ma = df["volume"].astype(float).rolling(int(p["volume_ma_period"])).mean().iloc[last]
        cur_vol = float(df["volume"].iloc[last])
        if not np.isnan(vol_ma) and vol_ma > 0 and cur_vol < vol_ma * float(p["volume_mult"]):
            signal.status = DetectionStatus.NO_SIGNAL
            signal.reason = "volume_not_confirmed"
            return signal
        confirming.append("volume_ok")

    ts = str(df["open_time"].iloc[last]) if "open_time" in df.columns else None
    entry_index = last + 1 if last + 1 < len(df) else None
    entry_ts = str(df["open_time"].iloc[entry_index]) if entry_index is not None and "open_time" in df.columns else None
    next_open = float(df["open"].iloc[entry_index]) if entry_index is not None else entry
    ref = next_open
    stop = ensure_min_risk_stop(ref, stop, direction, float(p["min_risk_pct"]))

    if direction == "long":
        risk = ref - stop
        if risk <= 0:
            signal.status = DetectionStatus.NO_SIGNAL
            signal.reason = "non_positive_risk_at_entry"
            return signal
        target = ref + risk * float(p["tp_rr"])
    else:
        risk = stop - ref
        if risk <= 0:
            signal.status = DetectionStatus.NO_SIGNAL
            signal.reason = "non_positive_risk_at_entry"
            return signal
        target = ref - risk * float(p["tp_rr"])

    ok, reason, rr = validate_levels(ref, stop, target, direction, min_rr=float(p["min_rr"]))
    if not ok:
        signal.status = DetectionStatus.NO_SIGNAL
        signal.reason = reason
        return signal

    return TradeSignal(
        signal=SignalType.LONG if direction == "long" else SignalType.SHORT,
        status=DetectionStatus.VALID,
        direction=direction,
        signal_price=round(entry, 8),
        # Do not present the confirmation close as executable before the
        # strategy's next-bar entry is actually available.
        entry_price=round(next_open, 8) if entry_index is not None else None,
        stop_loss=round(stop, 8),
        take_profit=round(target, 8),
        risk_reward_ratio=round(rr, 3) if rr else None,
        confidence_score=0.68,
        reason="vwap_pullback_relaxed_v2",
        confirming_factors=confirming,
        rejecting_factors=[],
        signal_index=last,
        signal_timestamp=ts,
        entry_index=entry_index,
        entry_timestamp=entry_ts,
        indicators=signal.indicators,
        strategy_params=p,
        estimated_cost_pct=estimate_roundtrip_cost_pct(),
    )
