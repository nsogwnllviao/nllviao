import { formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import type { ForecastResult, RiskLevel } from "@/lib/contracts";

function getRiskLabel(level: RiskLevel): string {
  switch (level) {
    case "low":
      return messages.forecastRiskLow;
    case "medium":
      return messages.forecastRiskMedium;
    case "high":
      return messages.forecastRiskHigh;
    default:
      return messages.notAvailable;
  }
}

export function RiskCard({ result }: { result: ForecastResult }) {
  return (
    <section
      aria-labelledby="risk-card-title"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2 id="risk-card-title" className="text-lg font-semibold text-slate-900">
        {messages.forecastRiskTitle}
      </h2>

      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-slate-500">{messages.forecastRiskLevel}</dt>
          <dd className="mt-1 font-semibold text-slate-900">
            {getRiskLabel(result.risk.level)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastRiskPerUnit}
          </dt>
          <dd dir="ltr" className="mt-1 text-left font-medium text-slate-800">
            {formatNumber(result.risk.riskPerUnit)}
          </dd>
        </div>
      </dl>

      <div className="mt-4 border-t border-slate-100 pt-4">
        <h3 className="text-xs font-medium text-slate-500">
          {messages.forecastRiskNotes}
        </h3>
        {result.risk.notes.length > 0 ? (
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-700">
            {result.risk.notes.map((note, index) => (
              <li key={`${index}-${note}`} dir="auto">
                {note}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-600">
            {messages.forecastNoRiskNotes}
          </p>
        )}
      </div>
    </section>
  );
}
