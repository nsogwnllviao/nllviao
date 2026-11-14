"use client";

import dynamic from "next/dynamic";
import { LevelsCard } from "@/components/forecast/levels-card";
import { ModelsTable } from "@/components/forecast/models-table";
import { PriceCard } from "@/components/forecast/price-card";
import { RiskCard } from "@/components/forecast/risk-card";
import { SignalCard } from "@/components/forecast/signal-card";
import { WarningsList } from "@/components/forecast/warnings-list";
import { messages } from "@/lib/messages";
import type { ForecastResult } from "@/lib/contracts";

const PriceChart = dynamic(
  () =>
    import("@/components/charts/price-chart").then(
      (module) => module.PriceChart,
    ),
  {
    ssr: false,
    loading: () => (
      <p role="status" className="text-sm text-slate-600">
        {messages.forecastChartLoading}
      </p>
    ),
  },
);

export function ForecastResultView({ result }: { result: ForecastResult }) {
  const hasCandles = result.series.candles.length > 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <PriceCard result={result} />
        <SignalCard result={result} />
        <RiskCard result={result} />
        <LevelsCard result={result} />
      </div>

      <section
        aria-labelledby="price-chart-title"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2
          id="price-chart-title"
          className="text-lg font-semibold text-slate-900"
        >
          {messages.forecastChartTitle}
        </h2>
        <div className="mt-4">
          {hasCandles ? (
            <PriceChart result={result} />
          ) : (
            <p className="text-sm text-slate-600">
              {messages.forecastChartEmpty}
            </p>
          )}
        </div>
      </section>

      <ModelsTable result={result} />
      <WarningsList warnings={result.warnings} />
    </div>
  );
}
