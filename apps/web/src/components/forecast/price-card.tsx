import {
  formatNumber,
  formatSignedPercent,
} from "@/lib/format";
import { messages } from "@/lib/messages";
import type { ForecastResult } from "@/lib/contracts";

export function PriceCard({ result }: { result: ForecastResult }) {
  return (
    <section
      aria-labelledby="price-card-title"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2
        id="price-card-title"
        className="text-lg font-semibold text-slate-900"
      >
        {messages.forecastPriceTitle}
      </h2>

      <dl className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastCurrentPrice}
          </dt>
          <dd dir="ltr" className="mt-1 text-left text-xl font-bold text-slate-900">
            {formatNumber(result.price.current)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastTargetPrice}
          </dt>
          <dd dir="ltr" className="mt-1 text-left text-xl font-bold text-slate-900">
            {formatNumber(result.price.target)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastPriceChange}
          </dt>
          <dd
            dir="ltr"
            className={`mt-1 text-left text-xl font-bold ${
              result.price.changePct > 0
                ? "text-emerald-700"
                : result.price.changePct < 0
                  ? "text-red-700"
                  : "text-slate-700"
            }`}
          >
            {formatSignedPercent(result.price.changePct)}
          </dd>
        </div>
      </dl>

      <dl className="mt-5 grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-slate-500">{messages.forecastSymbol}</dt>
          <dd dir="ltr" className="font-medium text-slate-800">
            {result.meta.symbol}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-slate-500">{messages.forecastTimeframe}</dt>
          <dd dir="ltr" className="font-medium text-slate-800">
            {result.meta.timeframe}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-slate-500">{messages.forecastEngineVersion}</dt>
          <dd dir="ltr" className="font-medium text-slate-800">
            {result.meta.engineVersion}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-slate-500">{messages.forecastDuration}</dt>
          <dd className="font-medium text-slate-800">
            {formatNumber(result.meta.durationMs)}{" "}
            {messages.forecastMilliseconds}
          </dd>
        </div>
      </dl>
    </section>
  );
}
