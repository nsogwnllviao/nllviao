"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesPrimitive,
  type SeriesType,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import type {
  ChartLine,
  ChartOverlay,
  ChartTone,
  ChartZone,
  ForecastResult,
} from "@/lib/contracts";
import { mapPriceChartData } from "./chart-data";

const TONE_COLORS: Record<ChartTone, string> = {
  bullish: "#109c5f",
  bearish: "#e05252",
  neutral: "#69726a",
  entry: "#0d7c4c",
  stop: "#dc2626",
  target: "#0e7490",
  support: "#0e7490",
  resistance: "#a16207",
  level: "#4b5563",
  warning: "#be123c",
  prediction: "#7c3aed",
};

function lineStyle(style: string): LineStyle {
  if (style === "dashed") {
    return LineStyle.Dashed;
  }

  if (style === "dotted") {
    return LineStyle.Dotted;
  }

  return LineStyle.Solid;
}

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

interface ZonePrimitiveOptions {
  chart: IChartApi;
  series: ISeriesApi<SeriesType>;
  zones: ChartZone[];
}

class ZonePrimitive implements ISeriesPrimitive<Time> {
  private options: ZonePrimitiveOptions | null = null;

  constructor(private readonly zones: ChartZone[]) {}

  attached(param: { chart: IChartApi; series: ISeriesApi<SeriesType> }): void {
    this.options = { ...param, zones: this.zones };
  }

  detached(): void {
    this.options = null;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [
      {
        renderer: (): IPrimitivePaneRenderer | null => ({
          draw: (target) => {
            const options = this.options;

            if (!options || options.zones.length === 0) {
              return;
            }

            target.useMediaCoordinateSpace(({ context }) => {
              for (const zone of options.zones) {
                const x1 = options.chart
                  .timeScale()
                  .timeToCoordinate(zone.startTime as Time);
                const x2 = options.chart
                  .timeScale()
                  .timeToCoordinate(zone.endTime as Time);
                const yHigh = options.series.priceToCoordinate(zone.high);
                const yLow = options.series.priceToCoordinate(zone.low);

                if (
                  x1 === null ||
                  x2 === null ||
                  yHigh === null ||
                  yLow === null
                ) {
                  continue;
                }

                const left = Math.min(x1, x2);
                const width = Math.max(1, Math.abs(x2 - x1));
                const top = Math.min(yHigh, yLow);
                const height = Math.max(1, Math.abs(yLow - yHigh));
                const color = TONE_COLORS[zone.tone] ?? TONE_COLORS.neutral;
                const alpha = Math.round(
                  Math.max(0, Math.min(1, zone.opacity)) * 255,
                )
                  .toString(16)
                  .padStart(2, "0");

                context.fillStyle = `${color}${alpha}`;
                context.fillRect(left, top, width, height);
                context.strokeStyle = `${color}99`;
                context.lineWidth = 1;
                context.strokeRect(left, top, width, height);

                if (zone.label) {
                  context.fillStyle = color;
                  context.font = "11px Vazirmatn, Tahoma, sans-serif";
                  context.fillText(zone.label, left + 4, Math.max(12, top - 4));
                }
              }
            });
          },
        }),
      },
    ];
  }
}

function overlayLineColor(line: ChartLine): string {
  return TONE_COLORS[line.tone] ?? TONE_COLORS.level;
}

function mapMarkers(overlay: ChartOverlay | undefined): SeriesMarker<Time>[] {
  if (!overlay) {
    return [];
  }

  return overlay.markers.slice(0, 60).map((marker) => ({
    time: marker.time as Time,
    position: marker.position,
    shape: marker.shape,
    color: TONE_COLORS[marker.tone] ?? TONE_COLORS.neutral,
    text: marker.text || undefined,
    size: 1,
  }));
}

export function PriceChart({ result }: { result: ForecastResult }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const data = useMemo(
    () => mapPriceChartData(result.series),
    [result.series],
  );
  const overlay = result.chart;
  const hasCandles = data.candles.length > 0;

  const priceLines = useMemo(() => {
    const lines: Array<{
      price: number;
      color: string;
      title: string;
      style: LineStyle;
    }> = [];
    const add = (
      price: number,
      title: string,
      color: string,
      style: LineStyle,
    ) => {
      if (!isFiniteNumber(price) || price <= 0) {
        return;
      }

      if (lines.some((line) => Math.abs(line.price - price) < 1e-9)) {
        return;
      }

      lines.push({ price, title, color, style });
    };

    if (overlay) {
      for (const line of overlay.priceLines.slice(0, 20)) {
        add(
          line.price,
          line.title,
          TONE_COLORS[line.tone] ?? TONE_COLORS.level,
          lineStyle(line.style),
        );
      }
    } else {
      if (result.signal.operation !== "stayout") {
        add(
          result.signal.entry,
          messages.forecastChartEntry,
          TONE_COLORS.entry,
          LineStyle.Dashed,
        );
        add(
          result.signal.stopLoss,
          messages.forecastChartStopLoss,
          TONE_COLORS.stop,
          LineStyle.Dashed,
        );
        result.signal.takeProfits.forEach((price, index) => {
          add(
            price,
            messages.forecastTakeProfitLine(formatNumber(index + 1)),
            TONE_COLORS.target,
            LineStyle.Dashed,
          );
        });
      }

      result.levels.support.forEach((price) => {
        add(price, messages.forecastSupportLevels, TONE_COLORS.support, LineStyle.Dashed);
      });
      result.levels.resistance.forEach((price) => {
        add(
          price,
          messages.forecastResistanceLevels,
          TONE_COLORS.resistance,
          LineStyle.Dashed,
        );
      });
    }

    return lines;
  }, [overlay, result.levels, result.signal]);

  const legend = useMemo(() => {
    const items: Array<{ label: string; color: string }> = [];
    const add = (label: string, color: string) => {
      if (!items.some((item) => item.label === label)) {
        items.push({ label, color });
      }
    };

    if (data.ema12.length > 0) {
      add(messages.forecastChartEma12, "#0d7c4c");
    }
    if (data.ema26.length > 0) {
      add(messages.forecastChartEma26, "#d9a441");
    }
    if (data.bbUpper.length > 0) {
      add(messages.forecastChartBbUpper, "#4b5563");
    }
    if (data.bbLower.length > 0) {
      add(messages.forecastChartBbLower, "#94a3b8");
    }
    if (data.vwap.length > 0) {
      add(messages.forecastChartVwap, "#7c3aed");
    }
    for (const line of overlay?.lines ?? []) {
      add(line.label, overlayLineColor(line));
    }
    for (const line of priceLines) {
      add(line.title, line.color);
    }
    for (const zone of overlay?.zones ?? []) {
      add(zone.label, TONE_COLORS[zone.tone] ?? TONE_COLORS.neutral);
    }
    for (const pattern of overlay?.patterns ?? []) {
      add(pattern.name, TONE_COLORS.bearish);
    }

    return items;
  }, [data, overlay, priceLines]);

  useEffect(() => {
    const container = containerRef.current;

    if (!hasCandles || !container) {
      return;
    }

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { color: "#fcfbf7" },
        textColor: "#69726a",
        fontFamily:
          '"Vazirmatn Variable", Vazirmatn, Tahoma, system-ui, sans-serif',
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "#e8e7dd" },
        horzLines: { color: "#e8e7dd" },
      },
      rightPriceScale: { borderColor: "#d7d6cb" },
      timeScale: {
        borderColor: "#d7d6cb",
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#109c5f",
      downColor: "#e05252",
      borderVisible: false,
      wickUpColor: "#109c5f",
      wickDownColor: "#e05252",
    });

    candleSeries.setData(data.candles);

    const volumeSeries = chart.addSeries(
      HistogramSeries,
      {
        priceFormat: { type: "volume" },
        priceLineVisible: false,
        lastValueVisible: false,
      },
      1,
    );
    volumeSeries.setData(
      data.candles.map((candle) => ({
        time: candle.time,
        value: candle.volume,
        color:
          candle.close >= candle.open ? "#109c5f66" : "#e0525266",
      })),
    );

    if (data.rsi14.length > 0) {
      const rsi = chart.addSeries(
        LineSeries,
        {
          color: "#7c3aed",
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        },
        2,
      );
      rsi.setData(data.rsi14);
      rsi.createPriceLine({
        price: 70,
        color: "#e0525288",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: "",
      });
      rsi.createPriceLine({
        price: 30,
        color: "#109c5f88",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: false,
        title: "",
      });
    }

    if (data.macdHistogram.length > 0 || data.macd.length > 0) {
      const histogram = chart.addSeries(
        HistogramSeries,
        { priceLineVisible: false, lastValueVisible: false },
        3,
      );
      histogram.setData(
        data.macdHistogram.map((point) => ({
          time: point.time,
          value: point.value,
          color: point.value >= 0 ? "#109c5f66" : "#e0525266",
        })),
      );

      if (data.macd.length > 0) {
        const macd = chart.addSeries(
          LineSeries,
          {
            color: "#0e7490",
            lineWidth: 2,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          3,
        );
        macd.setData(data.macd);
      }

      if (data.macdSignal.length > 0) {
        const signal = chart.addSeries(
          LineSeries,
          {
            color: "#d9a441",
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
          },
          3,
        );
        signal.setData(data.macdSignal);
      }
    }

    if (data.vwap.length > 0) {
      const vwap = chart.addSeries(LineSeries, {
        color: "#7c3aed",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      vwap.setData(data.vwap);
    }

    function addLine(
      points: Array<{ time: UTCTimestamp; value: number }>,
      color: string,
      title: string,
      width: 1 | 2 | 3 | 4 = 2,
      style: LineStyle = LineStyle.Solid,
    ): void {
      if (points.length < 2) {
        return;
      }

      const lineSeries = chart.addSeries(LineSeries, {
        color,
        lineWidth: width,
        lineStyle: style,
        title,
        priceLineVisible: false,
        lastValueVisible: false,
      });

      lineSeries.setData(points);
    }

    addLine(data.ema12, "#0d7c4c", messages.forecastChartEma12);
    addLine(data.ema26, "#d9a441", messages.forecastChartEma26);
    addLine(data.bbUpper, "#4b5563", messages.forecastChartBbUpper);
    addLine(data.bbLower, "#94a3b8", messages.forecastChartBbLower);

    for (const line of overlay?.lines ?? []) {
      addLine(
        line.points.map((point) => ({
          time: point.time as UTCTimestamp,
          value: point.value,
        })),
        overlayLineColor(line),
        line.label,
        2,
        lineStyle(line.style),
      );
    }

    for (const line of priceLines) {
      candleSeries.createPriceLine({
        price: line.price,
        color: line.color,
        lineWidth: 1,
        lineStyle: line.style,
        axisLabelVisible: true,
        title: line.title,
      });
    }

    const candleTimes = new Set(data.candles.map((candle) => candle.time));
    const markers = mapMarkers(overlay).filter((marker) =>
      candleTimes.has(marker.time as UTCTimestamp),
    );
    if (markers.length > 0) {
      createSeriesMarkers(candleSeries, markers);
    }

    const zones = overlay?.zones ?? [];
    if (zones.length > 0) {
      candleSeries.attachPrimitive(
        new ZonePrimitive(zones) as unknown as ISeriesPrimitive<Time>,
      );
    }

    if (overlay?.orderBlock) {
      candleSeries.attachPrimitive(
        new ZonePrimitive([
          {
            startTime: overlay.orderBlock.startTime,
            endTime: overlay.orderBlock.endTime,
            low: overlay.orderBlock.low,
            high: overlay.orderBlock.high,
            label: overlay.orderBlock.label,
            tone: overlay.orderBlock.tone,
            opacity: 0.16,
          },
        ]) as unknown as ISeriesPrimitive<Time>,
      );
    }

    if (overlay?.fibonacci) {
      for (const level of overlay.fibonacci.levels) {
        candleSeries.createPriceLine({
          price: level.price,
          color: "#0e7490",
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: `Fib ${(level.ratio * 100).toFixed(1)}%`,
        });
      }

      if (overlay.fibonacci.goldenZone) {
        candleSeries.attachPrimitive(
          new ZonePrimitive([
            {
              startTime: overlay.fibonacci.anchor.startTime,
              endTime: overlay.fibonacci.anchor.endTime,
              low: overlay.fibonacci.goldenZone.low,
              high: overlay.fibonacci.goldenZone.high,
              label: "Golden Fib",
              tone: "target",
              opacity: 0.2,
            },
          ]) as unknown as ISeriesPrimitive<Time>,
        );
      }
    }

    for (const segment of overlay?.segments ?? []) {
      addLine(
        [
          { time: segment.startTime as UTCTimestamp, value: segment.startPrice },
          { time: segment.endTime as UTCTimestamp, value: segment.endPrice },
        ],
        TONE_COLORS[segment.tone] ?? TONE_COLORS.level,
        segment.label || "segment",
        2,
        lineStyle(segment.style),
      );
    }

    for (const pattern of overlay?.patterns ?? []) {
      for (const boundary of pattern.boundaryLines) {
        addLine(
          [
            {
              time: boundary.startTime as UTCTimestamp,
              value: boundary.startPrice,
            },
            { time: boundary.endTime as UTCTimestamp, value: boundary.endPrice },
          ],
          "#be123c",
          pattern.name,
          1,
          LineStyle.Dashed,
        );
      }
    }

    if (overlay?.prediction) {
      const prediction = overlay.prediction;
      const lastCandle = data.candles[data.candles.length - 1];
      if (lastCandle) {
        addLine(
          [
            { time: lastCandle.time, value: lastCandle.close },
            { time: prediction.time as UTCTimestamp, value: prediction.price },
          ],
          TONE_COLORS.prediction,
          prediction.label,
          2,
          LineStyle.Dashed,
        );
      }
    }

    const paneCount = chart.panes().length;
    if (paneCount > 1) {
      chart.panes()[0]?.setHeight(300);
      if (paneCount > 1) {
        chart.panes()[1]?.setHeight(60);
      }
      if (paneCount > 2) {
        chart.panes()[2]?.setHeight(60);
      }
      if (paneCount > 3) {
        chart.panes()[3]?.setHeight(60);
      }
    }

    chart.timeScale().fitContent();

    return () => {
      chart.remove();
    };
  }, [data, hasCandles, overlay, priceLines]);

  if (!hasCandles) {
    return <p className="text-sm text-muted">{messages.forecastChartEmpty}</p>;
  }

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-2 text-[11px] text-muted">
        {legend.map((item) => (
          <li
            key={`${item.label}-${item.color}`}
            className="flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
      <div className="overflow-hidden rounded-2xl border border-line bg-paper p-1.5">
        <div
          ref={containerRef}
          dir="ltr"
          role="img"
          aria-label={messages.forecastChartAriaLabel}
          className="h-[34rem] w-full"
        />
      </div>
    </div>
  );
}
