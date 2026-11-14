import { formatNumber, formatPercent } from "@/lib/format";
import { messages } from "@/lib/messages";
import type {
  ForecastModelMetrics,
  ForecastResult,
  ModelDirection,
  ModelKind,
} from "@/lib/contracts";

const headerCellClasses =
  "whitespace-nowrap px-3 py-3 text-right text-xs font-semibold text-slate-600";
const bodyCellClasses = "px-3 py-3 align-top text-sm text-slate-700";

function getKindLabel(kind: ModelKind): string {
  switch (kind) {
    case "technical":
      return messages.forecastModelKindTechnical;
    case "fundamental":
      return messages.forecastModelKindFundamental;
    case "candle_pattern":
      return messages.forecastModelKindCandlePattern;
    case "indicator":
      return messages.forecastModelKindIndicator;
    default:
      return kind;
  }
}

function getDirectionLabel(direction: ModelDirection): string {
  switch (direction) {
    case "up":
      return messages.forecastDirectionUp;
    case "down":
      return messages.forecastDirectionDown;
    case "flat":
      return messages.forecastDirectionFlat;
    default:
      return messages.notAvailable;
  }
}

function getBooleanLabel(value: boolean): string {
  return value ? messages.forecastYes : messages.forecastNo;
}

function MetricsSummary({ metrics }: { metrics: ForecastModelMetrics }) {
  return (
    <div className="mt-1 text-xs text-slate-500">
      <span>
        {messages.forecastMetricR2}: {formatNumber(metrics.r2)}
      </span>
      <span aria-hidden="true"> · </span>
      <span>
        {messages.forecastMetricMae}: {formatNumber(metrics.mae)}
      </span>
      <span aria-hidden="true"> · </span>
      <span>
        {messages.forecastMetricRmse}: {formatNumber(metrics.rmse)}
      </span>
      <span aria-hidden="true"> · </span>
      <span>
        {messages.forecastMetricDirectionAccuracy}:{" "}
        {formatPercent(metrics.directionAccuracy * 100)}
      </span>
    </div>
  );
}

function formatNames(names: string[]): string {
  return names.length > 0 ? names.join(", ") : messages.notAvailable;
}

export function ModelsTable({ result }: { result: ForecastResult }) {
  return (
    <section
      aria-labelledby="models-table-title"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2
        id="models-table-title"
        className="text-lg font-semibold text-slate-900"
      >
        {messages.forecastModelsTitle}
      </h2>

      <div className="mt-3 space-y-1 text-sm text-slate-600">
        <p>
          <span className="font-medium text-slate-700">
            {messages.forecastModelsAccepted}:
          </span>{" "}
          <span dir="ltr" className="inline-block">
            {formatNames(result.models.accepted)}
          </span>
        </p>
        <p>
          <span className="font-medium text-slate-700">
            {messages.forecastModelsRejected}:
          </span>{" "}
          <span dir="ltr" className="inline-block">
            {formatNames(result.models.rejected)}
          </span>
        </p>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-[760px] divide-y divide-slate-200">
          <caption className="sr-only">{messages.forecastModelsCaption}</caption>
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className={headerCellClasses}>
                {messages.forecastModelName}
              </th>
              <th scope="col" className={headerCellClasses}>
                {messages.forecastModelKind}
              </th>
              <th scope="col" className={headerCellClasses}>
                {messages.forecastModelMethod}
              </th>
              <th scope="col" className={headerCellClasses}>
                {messages.forecastModelPrediction}
              </th>
              <th scope="col" className={headerCellClasses}>
                {messages.forecastModelDirection}
              </th>
              <th scope="col" className={headerCellClasses}>
                {messages.forecastModelPassed}
              </th>
              <th scope="col" className={headerCellClasses}>
                {messages.forecastModelIncluded}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {result.models.items.map((model, index) => (
              <tr key={`${model.name}-${index}`}>
                <td className={bodyCellClasses}>
                  <span dir="ltr" className="block font-medium text-slate-800">
                    {model.name}
                  </span>
                  {model.error ? (
                    <span
                      dir="auto"
                      className="mt-1 block max-w-56 text-xs text-slate-500"
                    >
                      {model.error}
                    </span>
                  ) : null}
                </td>
                <td className={bodyCellClasses}>{getKindLabel(model.kind)}</td>
                <td className={bodyCellClasses}>
                  {model.method === "ml"
                    ? messages.forecastMethodMl
                    : messages.forecastMethodDl}
                </td>
                <td className={bodyCellClasses}>
                  {model.prediction === null ? (
                    messages.notAvailable
                  ) : (
                    <span dir="ltr">{formatNumber(model.prediction)}</span>
                  )}
                  {model.metrics ? (
                    <MetricsSummary metrics={model.metrics} />
                  ) : null}
                </td>
                <td className={bodyCellClasses}>
                  {getDirectionLabel(model.direction)}
                </td>
                <td className={bodyCellClasses}>
                  {getBooleanLabel(model.passed)}
                </td>
                <td className={bodyCellClasses}>
                  {getBooleanLabel(model.included)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <h3 className="text-sm font-semibold text-slate-900">
          {messages.forecastQualityGateTitle}
        </h3>
        <div className="mt-2 space-y-1 text-sm text-slate-700">
          <p>
            {messages.forecastQualityGateSummary(
              formatNumber(result.qualityGate.usedModels),
              formatNumber(result.qualityGate.totalModels),
            )}
          </p>
          <p>
            {result.qualityGate.allPassed
              ? messages.forecastQualityGatePassed
              : messages.forecastQualityGatePartial}
          </p>
          <p>
            <span className="font-medium text-slate-700">
              {messages.forecastQualityGatePolicy}:
            </span>{" "}
            <span dir="auto">{result.qualityGate.policy}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
