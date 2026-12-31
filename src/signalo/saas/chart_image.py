"""Fail-soft PNG chart rendering for the forecast result (outside metering).

matplotlib is imported lazily inside the render function so the worker happy
path stays light. Any failure (missing candles, oversized image, matplotlib
problems) returns None; the worker then adds a CHART_IMAGE_UNAVAILABLE
warning instead of failing the job.
"""
from __future__ import annotations

import base64
import io
import logging
from typing import Any

LOGGER = logging.getLogger("signalo.saas.chart_image")

MAX_PNG_BYTES = 512 * 1024
FIGURE_SIZE = (8.0, 4.0)
DPI = 100


def render_chart_image(result: Any) -> str | None:
    """Render result series + signal levels to a PNG data URI, or None."""
    try:
        candles = list(getattr(result.series, "candles", []) or [])
        if not candles:
            return None
        closes = [float(candle.close) for candle in candles]
        if not closes:
            return None

        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        fig, ax = plt.subplots(figsize=FIGURE_SIZE, dpi=DPI)
        try:
            ax.plot(closes, linewidth=1.2, color="#141815")
            meta = result.meta
            sym = f"{meta.symbol} {meta.timeframe}"
            signal = result.signal
            levels = [
                (signal.entry, "entry", "--"),
                (signal.stopLoss, "stop", "--"),
                (result.levels.pivot, "pivot", ":"),
            ]
            for target in signal.takeProfits or []:
                levels.append((target, "target", "--"))
            for price, label, style in levels:
                try:
                    ax.axhline(float(price), linestyle=style, linewidth=0.8, label=label)
                except (TypeError, ValueError):
                    continue
            for price in (result.levels.support or [])[:5]:
                ax.axhline(float(price), color="#1ebe77", linewidth=0.6, linestyle=":")
            for price in (result.levels.resistance or [])[:5]:
                ax.axhline(float(price), color="#d64545", linewidth=0.6, linestyle=":")
            ax.set_title(sym)
            ax.set_ylabel("price")
            ax.grid(alpha=0.25)
            fig.tight_layout()
            buffer = io.BytesIO()
            fig.savefig(buffer, format="png")
        finally:
            plt.close(fig)

        png = buffer.getvalue()
        if not png or len(png) > MAX_PNG_BYTES:
            return None
        return "data:image/png;base64," + base64.b64encode(png).decode("ascii")
    except Exception:
        LOGGER.warning("chart_image_render_failed", extra={"errorCode": "CHART_IMAGE_FAILED"})
        return None
