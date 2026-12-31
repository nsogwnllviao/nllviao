"""Render a forecast result as a PNG chart image (additive v1 ``chartImage``).

The renderer only draws prices that already exist in the supplied
``ForecastResult`` (candles, chart overlay price lines/levels, S/R levels,
signal entry/stop/targets and strategy entry orders).  It never invents a
price.  Every failure -- garbage input, no candles, a missing matplotlib, a
rendering error -- returns ``None`` so a chart can never fail a job.
"""

from __future__ import annotations

import base64
import io
import math
import struct
from typing import Any, Mapping

from signalo.saas.contracts import ChartImage

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"

_TONE_COLORS = {
    "bullish": "#16a34a",
    "bearish": "#dc2626",
    "neutral": "#64748b",
    "entry": "#2563eb",
    "stop": "#ea580c",
    "target": "#16a34a",
    "support": "#0d9488",
    "resistance": "#dc2626",
    "level": "#64748b",
    "warning": "#f59e0b",
    "prediction": "#7c3aed",
}

_STYLE_MAP = {"solid": "-", "dashed": "--", "dotted": ":"}


def _finite(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _get(value: Any, name: str, default: Any = None) -> Any:
    if value is None:
        return default
    if isinstance(value, Mapping):
        return value.get(name, default)
    return getattr(value, name, default)


def _candles_from(result: Any) -> list[tuple[float, float, float, float]]:
    """Extract finite OHLC rows from a result/dict/candle list, if present."""
    candles: Any = None
    if isinstance(result, (list, tuple)):
        candles = result
    elif isinstance(result, Mapping):
        series = result.get("series")
        if isinstance(series, Mapping):
            candles = series.get("candles")
        if candles is None:
            # Duck-typed mapping without the full contract shape.
            candles = result.get("candles")
    else:
        series = getattr(result, "series", None)
        candles = getattr(series, "candles", None) if series is not None else None
    if not isinstance(candles, (list, tuple)):
        return []
    rows: list[tuple[float, float, float, float]] = []
    for candle in candles:
        open_ = _finite(_get(candle, "open"))
        high = _finite(_get(candle, "high"))
        low = _finite(_get(candle, "low"))
        close = _finite(_get(candle, "close"))
        if None in (open_, high, low, close):
            continue
        rows.append((float(open_), float(high), float(low), float(close)))
    return rows


def _horizontal_lines(result: Any) -> list[tuple[float, str, str]]:
    """Collect deduplicated (price, tone, style) lines from real result data."""
    lines: list[tuple[float, str, str]] = []

    def add(price: Any, tone: str = "level", style: str = "solid") -> None:
        value = _finite(price)
        # Skip missing/non-positive prices (e.g. 0.0 pivot/entry/stop/targets):
        # they are placeholders, not real lines at price 0. Candles still use
        # _finite unchanged.
        if value is None or value <= 0:
            return
        if any(abs(value - existing) <= max(abs(value), 1.0) * 1e-9 for existing, _, _ in lines):
            return
        lines.append((value, str(tone or "level"), str(style or "solid")))

    chart = _get(result, "chart")
    for item in _get(chart, "priceLines", []) or []:
        add(_get(item, "price"), str(_get(item, "tone", "level")), str(_get(item, "style", "solid")))
    for item in _get(chart, "levels", []) or []:
        kind = str(_get(item, "kind", "level"))
        add(_get(item, "price"), "support" if kind == "support" else "resistance" if kind == "resistance" else "level")
    fibonacci = _get(chart, "fibonacci")
    for item in _get(fibonacci, "levels", []) or []:
        add(_get(item, "price"), "level", "dotted")
    prediction = _get(chart, "prediction")
    if prediction is not None:
        add(_get(prediction, "price"), "prediction", "dotted")

    levels = _get(result, "levels")
    for price in _get(levels, "support", []) or []:
        add(price, "support", "dashed")
    for price in _get(levels, "resistance", []) or []:
        add(price, "resistance", "dashed")
    add(_get(levels, "pivot"), "neutral", "dotted")

    signal = _get(result, "signal")
    add(_get(signal, "entry"), "entry", "dashed")
    add(_get(signal, "stopLoss"), "stop", "dashed")
    for price in _get(signal, "takeProfits", []) or []:
        add(price, "target", "dashed")

    strategy = _get(result, "strategy")
    for order in _get(strategy, "entryOrders", []) or []:
        price = _get(order, "price") if isinstance(order, (Mapping, object)) else order
        add(price, "entry", "dashed")
    return lines


def render_chart_image(result: Any = None, *args: Any, **kwargs: Any) -> ChartImage | None:
    """Render ``result`` to a PNG ``ChartImage``; return ``None`` on any failure.

    ``result`` is normally a ``ForecastResult`` (or its wire dict).  A bare
    candle list is also accepted for convenience, optionally with an overlay
    dict as the second positional/keyword argument.  Garbage, empty or
    candle-less input yields ``None`` without importing matplotlib.
    """
    figure = None
    try:
        source: Any = result
        if args and isinstance(result, (list, tuple)):
            overlay = args[0]
            source = {
                "series": {"candles": list(result)},
                "chart": overlay if isinstance(overlay, Mapping) else {},
            }
        elif isinstance(kwargs.get("candles"), (list, tuple)) and result is None:
            source = {"series": {"candles": list(kwargs["candles"])}}
            if isinstance(kwargs.get("chart"), Mapping):
                source["chart"] = kwargs["chart"]

        rows = _candles_from(source)
        if not rows:
            return None
        lines = _horizontal_lines(source)

        import matplotlib

        try:
            matplotlib.use("Agg")
        except Exception:
            pass
        import matplotlib.pyplot as plt

        meta = _get(source, "meta")
        symbol = str(_get(meta, "symbol", "") or "")
        timeframe = _get(meta, "timeframe", "")
        timeframe_text = str(getattr(timeframe, "value", timeframe) or "")

        figure, axes = plt.subplots(figsize=(10, 4), dpi=100)
        for index, (open_, high, low, close) in enumerate(rows):
            color = "#16a34a" if close >= open_ else "#dc2626"
            axes.plot([index, index], [low, high], color=color, linewidth=1.0)
            height = abs(close - open_)
            if height <= 0:
                height = max((high - low) * 0.01, 1e-9)
            axes.bar(index, height, bottom=min(open_, close), width=0.6, color=color)
        for price, tone, style in lines:
            axes.axhline(
                price,
                color=_TONE_COLORS.get(str(tone).lower(), "#64748b"),
                linestyle=_STYLE_MAP.get(str(style).lower(), "-"),
                linewidth=1.0,
                alpha=0.85,
            )
        title = " ".join(part for part in (symbol, timeframe_text) if part).strip()
        if title:
            axes.set_title(title)
        axes.set_xlabel("Bar")
        axes.set_ylabel("Price")
        axes.grid(True, alpha=0.2)
        figure.tight_layout()

        buffer = io.BytesIO()
        figure.savefig(buffer, format="png", dpi=100)
        png = buffer.getvalue()
        if not png.startswith(PNG_MAGIC) or len(png) < 24:
            return None
        width, height = struct.unpack(">II", png[16:24])
        return ChartImage(
            mimeType="image/png",
            imageBase64=base64.b64encode(png).decode("ascii"),
            width=int(width),
            height=int(height),
        )
    except Exception:
        return None
    finally:
        if figure is not None:
            try:
                import matplotlib.pyplot as plt

                plt.close(figure)
            except Exception:
                pass


# Alternative names for the same renderer.
build_chart_image = render_chart_image
render_result_chart_image = render_chart_image
chart_image_from_result = render_chart_image
create_chart_image = render_chart_image


def attach_chart_image(result: Any, *, max_bytes: int | None = None) -> Any:
    """Attach ``chartImage`` to a result in place; never raises.

    Drops the image again when the serialized result would exceed
    ``max_bytes``.  Returns the (possibly unchanged) result.
    """
    try:
        image = render_chart_image(result)
        try:
            if isinstance(result, Mapping):
                result = dict(result)
                if image is not None:
                    result["chartImage"] = image.model_dump(mode="json")
            else:
                result.chartImage = image
        except Exception:
            return result
        if image is not None and max_bytes:
            try:
                from signalo.saas.contracts import to_payload

                if len(to_payload(result).encode("utf-8")) > int(max_bytes):
                    if isinstance(result, Mapping):
                        result.pop("chartImage", None)
                    else:
                        result.chartImage = None
            except Exception:
                try:
                    if isinstance(result, Mapping):
                        result.pop("chartImage", None)
                    else:
                        result.chartImage = None
                except Exception:
                    pass
    except Exception:
        pass
    return result
