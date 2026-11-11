from __future__ import annotations

from collections import Counter
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle, FancyBboxPatch
from matplotlib.lines import Line2D

from .geometry import atr

COLORS = {
    "bullish": "#34d399",
    "bearish": "#fb7185",
    "neutral": "#fbbf24",
    "unknown": "#94a3b8",
}


def _line_y(line, index):
    i1 = int(line.get("start_index", 0))
    i2 = int(line.get("end_index", i1))
    y1 = float(line.get("start_price", np.nan))
    y2 = float(line.get("end_price", y1))
    if i2 == i1:
        return y1
    return y1 + (y2 - y1) * (index - i1) / (i2 - i1)


def _pattern_domain(pattern, chart_start, chart_end):
    """Visible index range of a pattern clipped to the chart window."""
    left = max(int(pattern.get("start_index", 0)), int(chart_start))
    right = min(int(pattern.get("end_index", chart_end)), int(chart_end))
    return left, right


def _arrow(ax, df, p, chart_start, chart_end, color):
    """Draw expected-direction arrow at the pattern's end candle."""
    if p.get("direction") not in {"bullish", "bearish"}:
        return
    i = int(p.get("end_index", -1))
    if i < chart_start or i > chart_end:
        return
    price = float(df.close.iloc[i])
    local_atr = float(atr(df.iloc[: i + 1]).iloc[-1])
    sign = 1 if p["direction"] == "bullish" else -1
    x = i - chart_start
    ax.annotate(
        "",
        xy=(x, price + sign * 0.65 * local_atr),
        xytext=(x, price),
        arrowprops={
            "arrowstyle": "-|>",
            "color": color,
            "lw": 2.0,
            "mutation_scale": 12,
        },
        zorder=9,
    )


def render_chart(df, patterns, symbol, timeframe, shown_count, data_source, ai, path):
    shown = df.tail(int(shown_count)).reset_index(drop=True)
    chart_start = len(df) - len(shown)
    chart_end = len(df) - 1
    n = len(shown)

    fig, ax = plt.subplots(figsize=(15, 8))
    fig.patch.set_facecolor("#0b1020")
    ax.set_facecolor("#10141d")

    candle_width = 0.62
    for i, row in shown.iterrows():
        o, h, l, c = map(float, (row.open, row.high, row.low, row.close))
        color = "#26d07c" if c >= o else "#ff5c70"
        ax.vlines(i, l, h, color=color, lw=0.9, zorder=3)
        ax.add_patch(
            Rectangle(
                (i - candle_width / 2, min(o, c)),
                candle_width,
                max(abs(c - o), 1e-12),
                facecolor=color,
                edgecolor=color,
                lw=0.5,
                zorder=3,
            )
        )

    yvals = list(shown.high.astype(float)) + list(shown.low.astype(float))
    plotted = []

    # Only non-expired patterns that intersect the visible window
    visible_patterns = [
        p
        for p in patterns
        if p.get("status") != "expired"
        and int(p["end_index"]) >= chart_start
        and int(p["start_index"]) <= chart_end
    ]
    # Prefer structural formations; candle patterns stay in footer / JSON
    structural = [p for p in visible_patterns if p["pattern_category"] != "candlestick"]
    draw_patterns = structural or visible_patterns

    for p in draw_patterns:
        a = int(p["start_index"])
        b = int(p["end_index"])
        if b < chart_start or a > chart_end:
            continue

        color = COLORS.get(p.get("direction", "unknown"), COLORS["unknown"])
        is_struct = p["pattern_category"] != "candlestick"
        alpha = 0.18 if is_struct else 0.22

        left = max(a, chart_start)
        right = min(b, chart_end)
        x0 = left - chart_start
        x1 = right - chart_start
        segment = df.iloc[left : right + 1]
        lo = segment.low.to_numpy(float)
        hi = segment.high.to_numpy(float)
        cl = segment.close.to_numpy(float)

        if is_struct:
            # ---- UNIFIED formation highlight ----
            # One continuous envelope covering exactly the pattern's candles.
            xs = np.arange(left, right + 1, dtype=float) - chart_start
            pad = max(float(np.nanmax(hi) - np.nanmin(lo)) * 0.012, 1e-12)

            # Soft fill of the full price envelope
            ax.fill_between(
                xs, lo - pad, hi + pad, color=color, alpha=0.14, zorder=1, step="mid"
            )
            # Distinct upper / lower rails of the formation
            ax.plot(xs, hi + pad * 0.3, color=color, lw=1.6, alpha=0.85, zorder=2)
            ax.plot(xs, lo - pad * 0.3, color=color, lw=1.6, alpha=0.85, zorder=2)
            # Close path for visual continuity of the structure
            ax.plot(xs, cl, color=color, lw=1.8, alpha=0.95, zorder=4)

            # Vertical markers at true start & end of the formation
            ax.axvline(x0, color=color, lw=1.1, ls="--", alpha=0.55, zorder=2)
            ax.axvline(x1, color=color, lw=1.1, ls="--", alpha=0.55, zorder=2)

            yvals.extend((lo - pad).tolist() + (hi + pad).tolist())
        else:
            # Candle-pattern ribbon (single or multi-bar)
            xs = np.arange(left, right + 1, dtype=float)
            if len(xs) == 1:
                xs = np.array([xs[0] - 0.42, xs[0] + 0.42])
                lo = np.repeat(lo, 2)
                hi = np.repeat(hi, 2)
            else:
                xs = np.r_[xs[0] - 0.42, xs, xs[-1] + 0.42]
                lo = np.r_[lo[0], lo, lo[-1]]
                hi = np.r_[hi[0], hi, hi[-1]]
            ax.fill_between(
                xs - chart_start, lo, hi, color=color, alpha=alpha, zorder=1, linewidth=0
            )
            ax.plot(xs - chart_start, hi, color=color, lw=0.65, alpha=0.55, zorder=2)
            ax.plot(xs - chart_start, lo, color=color, lw=0.65, alpha=0.55, zorder=2)
            yvals.extend(lo.tolist() + hi.tolist())

        # Boundary / neckline rails
        for line in p.get("boundary_lines", []):
            i1 = int(line.get("start_index", a))
            i2 = int(line.get("end_index", b))
            lft = max(chart_start, i1)
            rgt = min(chart_end, i2)
            if rgt < lft:
                continue
            xs = np.array([lft, rgt])
            ys = np.array([_line_y(line, int(i)) for i in xs])
            if np.isfinite(ys).all():
                ax.plot(
                    xs - chart_start,
                    ys,
                    color=color,
                    lw=1.8,
                    ls="--",
                    alpha=0.95,
                    zorder=5,
                )
                yvals.extend(ys.tolist())

        # Key points
        pts = []
        for point in p.get("key_points", []):
            idx = int(point.get("index", -1))
            price = float(point.get("price", np.nan))
            if chart_start <= idx <= chart_end and np.isfinite(price):
                pts.append((idx - chart_start, price))
                ax.scatter(
                    idx - chart_start,
                    price,
                    s=42 if is_struct else 25,
                    color=color,
                    edgecolor="#0b1020",
                    linewidth=0.7,
                    zorder=7,
                )
                yvals.append(price)
        if is_struct and len(pts) >= 3:
            pts.sort(key=lambda q: q[0])
            ax.plot(
                [q[0] for q in pts],
                [q[1] for q in pts],
                color=color,
                lw=1.3,
                ls=":",
                alpha=0.9,
                zorder=5,
            )

        # Direction arrow at pattern end
        _arrow(ax, df, p, chart_start, chart_end, color)

        # Pattern name label attached to the formation (not a footer dump)
        if is_struct:
            label_idx = min(max(int(p.get("end_index", right)), chart_start), chart_end)
            label_row = df.iloc[label_idx]
            label_price = float(
                label_row.high if p.get("direction") != "bearish" else label_row.low
            )
            va = "bottom" if p.get("direction") != "bearish" else "top"
            name = p.get("pattern_name", p.get("pattern_id", "Pattern"))
            status = p.get("status", "")
            ax.annotate(
                f"{name} · {status}",
                xy=(label_idx - chart_start, label_price),
                xytext=(6, 8 if va == "bottom" else -8),
                textcoords="offset points",
                color=color,
                fontsize=8.5,
                weight="bold",
                va=va,
                bbox={
                    "boxstyle": "round,pad=.28",
                    "fc": "#10141d",
                    "ec": color,
                    "alpha": 0.92,
                },
                zorder=11,
                clip_on=True,
            )

        plotted.append(p)

    # Independent AI arrow from real NewPredictor output
    ai_price = ai.get("close") if ai.get("status") == "ok" else None
    try:
        ai_price = float(ai_price)
        assert np.isfinite(ai_price) and ai_price > 0
    except Exception:
        ai_price = None

    if ai_price is not None:
        current = float(shown.close.iloc[-1])
        ai_dir = str(ai.get("direction") or "NEUTRAL").upper()
        color = (
            "#22d3ee"
            if ai_dir == "UP"
            else "#f472b6"
            if ai_dir == "DOWN"
            else "#94a3b8"
        )
        ax.annotate(
            "",
            xy=(n, ai_price),
            xytext=(n - 1, current),
            arrowprops={
                "arrowstyle": "-|>",
                "color": color,
                "lw": 2.2,
                "mutation_scale": 13,
            },
            zorder=10,
        )
        offset = 12 if ai_dir != "DOWN" else -14
        ax.annotate(
            f"AI · {ai_dir}",
            xy=(n, ai_price),
            xytext=(-4, offset),
            textcoords="offset points",
            color=color,
            fontsize=8.5,
            weight="bold",
            bbox={
                "boxstyle": "round,pad=.25",
                "fc": "#111827",
                "ec": color,
                "alpha": 0.92,
            },
            ha="right",
            zorder=10,
        )
        yvals.append(ai_price)

    # Axes cosmetics
    ticks = np.unique(np.linspace(0, max(0, n - 1), min(9, n), dtype=int))
    ax.set_xticks(ticks)
    ax.set_xticklabels(
        [
            pd.to_datetime(shown.open_time.iloc[i], utc=True).strftime("%m-%d %H:%M")
            for i in ticks
        ],
        rotation=20,
        ha="right",
        fontsize=8,
        color="#cbd5e1",
    )
    ax.tick_params(axis="y", colors="#cbd5e1", labelsize=8)
    ax.grid(True, color="#334155", alpha=0.35, lw=0.6)
    ax.set_ylabel("Price", color="#cbd5e1")
    ax.set_title(
        f"{symbol} · {timeframe} | {n} candles shown / {len(df)} analyzed · {data_source}",
        color="#f8fafc",
        fontsize=13,
        weight="bold",
        loc="left",
    )

    low = float(np.nanmin(yvals))
    high = float(np.nanmax(yvals))
    pad = max((high - low) * 0.10, abs(high) * 1e-5)
    ax.set_ylim(low - pad, high + pad)
    future_space = 6
    ax.set_xlim(-1, n + future_space)
    ax.axvline(n - 0.5, color="#64748b", lw=0.8, ls=":", alpha=0.7, zorder=1)
    ax.text(
        n + future_space / 2 - 0.5,
        0.985,
        "FUTURE",
        transform=ax.get_xaxis_transform(),
        ha="center",
        va="top",
        color="#94a3b8",
        fontsize=8,
        alpha=0.9,
    )

    legend = [
        Line2D([0], [0], color=c, lw=3, label=f"Pattern · {k.title()}")
        for k, c in COLORS.items()
        if any(p.get("direction") == k for p in plotted)
    ]
    legend.append(
        Line2D(
            [0],
            [0],
            color="#22d3ee",
            lw=2,
            label="AI forecast" if ai_price is not None else "AI unavailable",
        )
    )
    ax.legend(
        handles=legend,
        loc="upper left",
        ncol=5,
        framealpha=0.9,
        facecolor="#111827",
        edgecolor="#475569",
        labelcolor="#e2e8f0",
        fontsize=8,
    )

    visible = [
        p
        for p in patterns
        if p.get("status") != "expired"
        and int(p["end_index"]) >= chart_start
        and int(p["start_index"]) <= chart_end
    ]
    structures = [p for p in visible if p["pattern_category"] != "candlestick"]
    candles = [p for p in visible if p["pattern_category"] == "candlestick"]
    structure_text = (
        " · ".join(f'{p["pattern_name"]} ({p["status"]})' for p in structures) or "none"
    )
    cc = Counter(p["pattern_name"] for p in candles)
    candle_text = " · ".join(f"{k} ×{v}" for k, v in cc.most_common(8)) or "none"
    if len(cc) > 8:
        candle_text += f" · +{len(cc) - 8} more (JSON)"

    fig.text(
        0.08,
        0.090,
        "CHART PATTERNS: " + structure_text,
        color="#ddd6fe",
        fontsize=8.2,
        ha="left",
        va="center",
    )
    fig.text(
        0.08,
        0.052,
        "CANDLE PATTERNS: " + candle_text,
        color="#a7f3d0",
        fontsize=8.2,
        ha="left",
        va="center",
    )
    fig.subplots_adjust(left=0.075, right=0.98, top=0.91, bottom=0.24)

    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=160, facecolor=fig.get_facecolor())
    plt.close(fig)

    try:
        from PIL import Image

        with Image.open(path) as im:
            im.convert("RGB").save(path, format="PNG", optimize=True)
    except Exception:
        pass
    return str(path)
