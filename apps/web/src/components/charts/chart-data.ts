import type { UTCTimestamp } from "lightweight-charts";
import type {
  ForecastCandle,
  ForecastIndicatorPoint,
  ForecastSeries,
} from "@/lib/contracts";

export interface ChartCandlePoint {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface ChartLinePoint {
  time: UTCTimestamp;
  value: number;
}

export interface PriceChartData {
  candles: ChartCandlePoint[];
  ema12: ChartLinePoint[];
  ema26: ChartLinePoint[];
  bbUpper: ChartLinePoint[];
  bbLower: ChartLinePoint[];
}

function isValidTime(value: number): boolean {
  return Number.isInteger(value) && Number.isFinite(value) && value > 0;
}

function isValidNumber(value: number): boolean {
  return Number.isFinite(value);
}

function isValidCandle(candle: ForecastCandle): boolean {
  return (
    isValidTime(candle.time) &&
    isValidNumber(candle.open) &&
    isValidNumber(candle.high) &&
    isValidNumber(candle.low) &&
    isValidNumber(candle.close) &&
    isValidNumber(candle.volume) &&
    candle.volume >= 0 &&
    candle.high >= candle.low
  );
}

export function mapCandles(candles: ForecastCandle[]): ChartCandlePoint[] {
  const byTime = new Map<number, ChartCandlePoint>();

  for (const candle of candles) {
    if (!isValidCandle(candle)) {
      continue;
    }

    byTime.set(candle.time, {
      time: candle.time as UTCTimestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    });
  }

  return [...byTime.values()].sort((left, right) => left.time - right.time);
}

export function mapIndicator(
  points: ForecastIndicatorPoint[],
): ChartLinePoint[] {
  const byTime = new Map<number, ChartLinePoint>();

  for (const point of points) {
    if (!isValidTime(point.time) || !isValidNumber(point.value)) {
      continue;
    }

    byTime.set(point.time, {
      time: point.time as UTCTimestamp,
      value: point.value,
    });
  }

  return [...byTime.values()].sort((left, right) => left.time - right.time);
}

export function mapPriceChartData(series: ForecastSeries): PriceChartData {
  return {
    candles: mapCandles(series.candles),
    ema12: mapIndicator(series.indicators.ema12),
    ema26: mapIndicator(series.indicators.ema26),
    bbUpper: mapIndicator(series.indicators.bbUpper),
    bbLower: mapIndicator(series.indicators.bbLower),
  };
}
