import { formatNumber, formatPercent } from "@/lib/format";
import { messages } from "@/lib/messages";
import type {
  ForecastOperation,
  ForecastResult,
} from "@/lib/contracts";

function getOperationLabel(operation: ForecastOperation): string {
  switch (operation) {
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

export function SignalCard({ result }: { result: ForecastResult }) {
  const { signal } = result;
  const takeProfits =
    signal.takeProfits.length > 0
      ? signal.takeProfits.map((price) => formatNumber(price)).join("، ")
      : messages.notAvailable;

  return (
    <section
      aria-labelledby="signal-card-title"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2
        id="signal-card-title"
        className="text-lg font-semibold text-slate-900"
      >
        {messages.forecastSignalTitle}
      </h2>

      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-slate-500">{messages.forecastOperation}</dt>
          <dd className="mt-1 font-semibold text-slate-900">
            {getOperationLabel(signal.operation)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{messages.forecastConfidence}</dt>
          <dd className="mt-1 font-semibold text-slate-900">
            {formatPercent(signal.confidencePct)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastRiskReward}
          </dt>
          <dd className="mt-1 font-medium text-slate-800">
            {formatNumber(signal.riskReward)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{messages.forecastEntry}</dt>
          <dd dir="ltr" className="mt-1 text-left font-medium text-slate-800">
            {formatNumber(signal.entry)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">{messages.forecastStopLoss}</dt>
          <dd dir="ltr" className="mt-1 text-left font-medium text-slate-800">
            {formatNumber(signal.stopLoss)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastTakeProfits}
          </dt>
          <dd className="mt-1 font-medium text-slate-800">{takeProfits}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastSuggestedLeverage}
          </dt>
          <dd className="mt-1 font-medium text-slate-800">
            {formatNumber(signal.suggestedLeverage)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">
            {messages.forecastAppliedLeverage}
          </dt>
          <dd className="mt-1 font-medium text-slate-800">
            {formatNumber(signal.appliedLeverage)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
