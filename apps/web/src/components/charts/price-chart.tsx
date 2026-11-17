"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  CandlestickSeries,
  LineSeries,
  LineStyle,
  createChart,
} from "lightweight-charts";
import { formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import type { ForecastResult } from "@/lib/contracts";
import { mapPriceChartData } from "./chart-data";

const COLORS = {
  up: "#109c5f",
  down: "#e05252",
  ema12: "#0d7c4c",
  ema26: "#d9a441",
  bbUpper: "#4b5563",
  bbLower: "#94a3b8",
  entry: "#0d7c4c",
  stopLoss: "#dc2626",
  takeProfits: ["#0e7490", "#a16207", "#be123c"],
} as const;

function isFinitePrice(value: number): boolean {
  return Number.isFinite(value);
}

export function PriceChart({ result }: { result: ForecastResult }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const data = useMemo(
    () => mapPriceChartData(result.series),
    [result.series],
  );
  const hasCandles = data.candles.length > 0;

  const priceLines = useMemo(() => {
    const lines: Array<{ price: number; color: string; title: string }> = [
      {
        price: result.signal.entry,
        color: COLORS.entry,
        title: messages.forecastChartEntry,
      },
      {
        price: result.signal.stopLoss,
        color: COLORS.stopLoss,
        title: messages.forecastChartStopLoss,
      },
    ];

    result.signal.takeProfits.forEach((price, index) => {
      lines.push({
        price,
        color: COLORS.takeProfits[index % COLORS.takeProfits.length],
        title: messages.forecastTakeProfitLine(formatNumber(index + 1)),
      });
    });

    return lines.filter((line) => isFinitePrice(line.price));
  }, [result.signal]);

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
      upColor: COLORS.up,
      downColor: COLORS.down,
      borderVisible: false,
      wickUpColor: COLORS.up,
      wickDownColor: COLORS.down,
    });

    candleSeries.setData(data.candles);

    function addLine(
      points: typeof data.ema12,
      color: string,
      title: string,
    ): void {
      if (points.length === 0) {
        return;
      }

      const lineSeries = chart.addSeries(LineSeries, {
        color,
        lineWidth: 2,
        title,
        priceLineVisible: false,
        lastValueVisible: false,
      });

      lineSeries.setData(points);
    }

    addLine(data.ema12, COLORS.ema12, messages.forecastChartEma12);
    addLine(data.ema26, COLORS.ema26, messages.forecastChartEma26);
    addLine(data.bbUpper, COLORS.bbUpper, messages.forecastChartBbUpper);
    addLine(data.bbLower, COLORS.bbLower, messages.forecastChartBbLower);

    for (const line of priceLines) {
      candleSeries.createPriceLine({
        price: line.price,
        color: line.color,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: line.title,
      });
    }

    chart.timeScale().fitContent();

    return () => {
      chart.remove();
    };
  }, [data, hasCandles, priceLines]);

  if (!hasCandles) {
    return <p className="text-sm text-muted">{messages.forecastChartEmpty}</p>;
  }

  const legend = [
    { label: messages.forecastChartEma12, color: COLORS.ema12, visible: data.ema12.length > 0 },
    { label: messages.forecastChartEma26, color: COLORS.ema26, visible: data.ema26.length > 0 },
    {
      label: messages.forecastChartBbUpper,
      color: COLORS.bbUpper,
      visible: data.bbUpper.length > 0,
    },
    {
      label: messages.forecastChartBbLower,
      color: COLORS.bbLower,
      visible: data.bbLower.length > 0,
    },
    ...priceLines.map((line) => ({
      label: line.title,
      color: line.color,
      visible: true,
    })),
  ];

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-2 text-[11px] text-muted">
        {legend
          .filter((item) => item.visible)
          .map((item) => (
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
          className="h-72 w-full sm:h-96"
        />
      </div>
    </div>
  );
}
