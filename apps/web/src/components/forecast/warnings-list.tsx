import { messages } from "@/lib/messages";
import type { ForecastWarning } from "@/lib/contracts";

const WARNING_MESSAGES: Record<string, string> = {
  NEWS_OFFLINE: messages.forecastWarningNewsOffline,
  SERIES_TRUNCATED: messages.forecastWarningSeriesTruncated,
  DATA_SOURCE_UNKNOWN: messages.forecastWarningDataSourceUnknown,
  MODEL_ERROR: messages.forecastWarningModelError,
  LEVERAGE_DATASET_MISSING: messages.forecastWarningLeverageDatasetMissing,
};

function getWarningMessage(code: string): string {
  return WARNING_MESSAGES[code] ?? code;
}

export function WarningsList({ warnings }: { warnings: ForecastWarning[] }) {
  return (
    <section
      aria-labelledby="warnings-list-title"
      className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
    >
      <h2
        id="warnings-list-title"
        className="text-lg font-semibold text-amber-900"
      >
        {messages.forecastWarningsTitle}
      </h2>

      {warnings.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {warnings.map((warning, index) => (
            <li
              key={`${warning.code}-${index}`}
              className="rounded-lg border border-amber-200 bg-white/70 px-3 py-2 text-sm text-amber-900"
            >
              <p>{getWarningMessage(warning.code)}</p>
              <code
                dir="ltr"
                className="mt-1 block text-right text-xs text-amber-700"
              >
                {warning.code}
              </code>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-amber-900">
          {messages.forecastWarningsEmpty}
        </p>
      )}
    </section>
  );
}
