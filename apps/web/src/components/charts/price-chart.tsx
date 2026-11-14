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
  up: "#16a34a",
  down: "#dc2626",
  ema12: "#2563eb",
  ema26: "#d97706",
  bbUpper: "#7c3aed",
  bbLower: "#db2777",
  entry: "#0f766e",
  stopLoss: "#dc2626",
  takeProfits: ["#0891b2", "#9333ea", "#db2777"],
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
        background: { color: "#ffffff" },
        textColor: "#475569",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "#e2e8f0" },
        horzLines: { color: "#e2e8f0" },
      },
      rightPriceScale: { borderColor: "#cbd5e1" },
      timeScale: {
        borderColor: "#cbd5e1",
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

    return () => {
      chart.remove();
    };
  }, [data, hasCandles, priceLines]);

  if (!hasCandles) {
    return <p className="text-sm text-slate-600">{messages.forecastChartEmpty}</p>;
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
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
        {legend
          .filter((item) => item.visible)
          .map((item) => (
            <li key={`${item.label}-${item.color}`} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </li>
          ))}
      </ul>
      <div
        ref={containerRef}
        dir="ltr"
        role="img"
        aria-label={messages.forecastChartAriaLabel}
        className="h-72 w-full sm:h-96"
      />
    </div>
  );
}
