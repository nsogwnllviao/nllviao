import { formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import type { ForecastResult } from "@/lib/contracts";

function formatLevels(levels: number[]): string {
  if (levels.length === 0) {
    return messages.notAvailable;
  }

  return levels.map((level) => formatNumber(level)).join("، ");
}

export function LevelsCard({ result }: { result: ForecastResult }) {
  return (
    <section
      aria-labelledby="levels-card-title"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2
        id="levels-card-title"
        className="text-lg font-semibold text-slate-900"
      >
        {messages.forecastLevelsTitle}
      </h2>

      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastSupportLevels}
          </dt>
          <dd className="mt-1 font-medium text-slate-800">
            {formatLevels(result.levels.support)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastResistanceLevels}
          </dt>
          <dd className="mt-1 font-medium text-slate-800">
            {formatLevels(result.levels.resistance)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{messages.forecastPivotLevel}</dt>
          <dd dir="ltr" className="mt-1 text-left font-medium text-slate-800">
            {formatNumber(result.levels.pivot)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
