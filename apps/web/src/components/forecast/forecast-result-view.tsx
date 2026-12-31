"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { AdvisorCard } from "@/components/forecast/advisor-card";
import { LevelsCard } from "@/components/forecast/levels-card";
import { ModelsTable } from "@/components/forecast/models-table";
import { PriceCard } from "@/components/forecast/price-card";
import { RiskCard } from "@/components/forecast/risk-card";
import { SignalCard } from "@/components/forecast/signal-card";
import { StrategyCard } from "@/components/forecast/strategy-card";
import { WarningsList } from "@/components/forecast/warnings-list";
import { ChartIcon } from "@/components/ui/icons";
import { formatDurationMs, formatNumber, formatPrice } from "@/lib/format";
import { messages } from "@/lib/messages";
import type {
  ForecastResult,
  SignalFinderDirection,
  SignalFinderItem,
  SignalFinderReadiness,
  SignalFinderResult,
} from "@/lib/contracts";

const PriceChart = dynamic(
  () =>
    import("@/components/charts/price-chart").then(
      (module) => module.PriceChart,
    ),
  {
    ssr: false,
    loading: () => (
      <p role="status" className="text-sm text-muted">
        {messages.forecastChartLoading}
      </p>
    ),
  },
);

const headerCellClasses =
  "whitespace-nowrap px-3 py-3.5 text-start text-caption font-bold text-muted";
const bodyCellClasses = "px-3 py-3.5 align-top text-sm text-ink-soft";

function getReadinessLabel(readiness: SignalFinderReadiness): string {
  switch (readiness) {
    case "ACTIONABLE":
      return messages.signalFinderReadinessActionable;
    case "OBSERVATION":
      return messages.signalFinderReadinessObservation;
    case "ERROR":
      return messages.signalFinderReadinessError;
    default:
      return readiness;
  }
}

function getFinderDirectionLabel(
  direction: SignalFinderDirection | null,
): string {
  switch (direction) {
    case "long":
      return messages.forecastOperationLong;
    case "short":
      return messages.forecastOperationShort;
    case "stayout":
      return messages.forecastOperationStayout;
    default:
      return messages.notAvailable;
  }
}

function formatNullablePrice(value: number | null): string {
  return value === null ? messages.notAvailable : formatPrice(value);
}

function SignalFinderSection({ signalFinder }: { signalFinder: SignalFinderResult }) {
  return (
    <section
      aria-labelledby="signal-finder-title"
      className="relative overflow-hidden rounded-3xl border border-line bg-paper p-5 shadow-card sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="signal-finder-title"
          className="text-lg font-bold tracking-tight text-ink"
        >
          {messages.signalFinderResultTitle}
        </h2>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-50 text-mint-700">
          <ChartIcon className="h-4 w-4" />
        </span>
      </div>

      {signalFinder.items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          {messages.signalFinderEmpty}
        </p>
      ) : (
        <div
          className="mt-4 overflow-x-auto rounded-2xl border border-line focus-visible:outline-2 focus-visible:outline-offset-2"
          role="region"
          aria-label={messages.signalFinderResultTitle}
          tabIndex={0}
        >
          <table className="min-w-[760px]">
            <thead>
              <tr className="border-b border-line bg-canvas/70">
                <th scope="col" className={headerCellClasses}>
                  {messages.signalFinderRank}
                </th>
                <th scope="col" className={headerCellClasses}>
                  {messages.forecastSymbol}
                </th>
                <th scope="col" className={headerCellClasses}>
                  {messages.signalFinderReadiness}
                </th>
                <th scope="col" className={headerCellClasses}>
                  {messages.signalFinderDirection}
                </th>
                <th scope="col" className={headerCellClasses}>
                  {messages.forecastEntry}
                </th>
                <th scope="col" className={headerCellClasses}>
                  {messages.forecastStopLoss}
                </th>
                <th scope="col" className={headerCellClasses}>
                  {messages.forecastDuration}
                </th>
                <th scope="col" className={headerCellClasses}>
                  <span className="sr-only">{messages.signalFinderViewForecast}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/80">
              {signalFinder.items.map((item: SignalFinderItem) => (
                <tr
                  key={`${item.symbol}-${item.rank}`}
                  className="transition-colors hover:bg-mint-50/40"
                >
                  <td className={bodyCellClasses}>
                    {formatNumber(item.rank)}
                  </td>
                  <td className={bodyCellClasses}>
                    <span dir="ltr" className="font-semibold text-ink">
                      {item.symbol}
                    </span>
                  </td>
                  <td className={bodyCellClasses}>
                    {getReadinessLabel(item.readiness)}
                  </td>
                  <td className={bodyCellClasses}>
                    {getFinderDirectionLabel(item.direction)}
                  </td>
                  <td className={bodyCellClasses}>
                    <span dir="ltr" className="tabular-nums">
                      {formatNullablePrice(item.entryPrice)}
                    </span>
                  </td>
                  <td className={bodyCellClasses}>
                    <span dir="ltr" className="tabular-nums">
                      {formatNullablePrice(item.stopLoss)}
                    </span>
                  </td>
                  <td className={bodyCellClasses}>
                    {formatDurationMs(item.durationMs)}
                  </td>
                  <td className={bodyCellClasses}>
                    <Link
                      href={`/forecast/new?symbol=${encodeURIComponent(item.symbol)}&strategy=${encodeURIComponent(signalFinder.model)}`}
                      className="link-quiet whitespace-nowrap"
                    >
                      {messages.signalFinderViewForecast}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function PriceChartSection({
  result,
  titleId,
}: {
  result: ForecastResult;
  titleId: string;
}) {
  const hasCandles = (result.series.candles ?? []).length > 0;

  return (
    <section
      aria-labelledby={titleId}
      className="relative overflow-hidden rounded-3xl border border-line bg-paper p-5 shadow-card sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id={titleId}
          className="text-lg font-bold tracking-tight text-ink"
        >
          {messages.forecastChartTitle}
        </h2>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-50 text-mint-700">
          <ChartIcon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-4">
        {hasCandles ? (
          <PriceChart result={result} />
        ) : (
          <p className="text-sm text-muted">{messages.forecastChartEmpty}</p>
        )}
      </div>
    </section>
  );
}

export function ForecastResultView({ result }: { result: ForecastResult }) {
  const chartImage = result.chartImage?.imageBase64
    ? result.chartImage
    : null;
  const chartMimeType =
    chartImage?.mimeType && chartImage.mimeType.startsWith("image/")
      ? chartImage.mimeType
      : "image/png";

  return (
    <div className="space-y-6">
      {chartImage ? (
        <section
          aria-labelledby="chart-image-title"
          className="relative overflow-hidden rounded-3xl border border-line bg-paper p-5 shadow-card sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id="chart-image-title"
              className="text-lg font-bold tracking-tight text-ink"
            >
              {messages.forecastChartImageTitle}
            </h2>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-50 text-mint-700">
              <ChartIcon className="h-4 w-4" />
            </span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- worker-rendered data-URI chart; next/image optimization does not apply */}
          <img
            src={`data:${chartMimeType};base64,${chartImage.imageBase64}`}
            alt={messages.forecastChartAriaLabel}
            width={chartImage.width}
            height={chartImage.height}
            className="mt-4 h-auto w-full rounded-2xl border border-line"
          />
        </section>
      ) : (
        <PriceChartSection result={result} titleId="price-chart-title" />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {result.strategy ? <StrategyCard result={result} /> : null}
        <PriceCard result={result} />
        <SignalCard result={result} />
        <RiskCard result={result} />
        <LevelsCard result={result} />
      </div>

      {result.signalFinder ? (
        <SignalFinderSection signalFinder={result.signalFinder} />
      ) : null}

      {chartImage ? (
        <PriceChartSection result={result} titleId="price-chart-detail-title" />
      ) : null}

      <ModelsTable result={result} />
      <AdvisorCard result={result} />
      <WarningsList warnings={result.warnings} />
    </div>
  );
}
