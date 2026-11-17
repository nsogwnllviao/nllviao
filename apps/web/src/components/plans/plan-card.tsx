import { formatDateTime, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import type {
  ForecastAnalysis,
  ForecastMethod,
  PlanSummary,
} from "@/lib/contracts";

function getPlanLabel(plan: PlanSummary): string {
  if (plan.id === "free") {
    return messages.planFree;
  }

  if (plan.id === "pro") {
    return messages.planPro;
  }

  return plan.name.trim() || plan.id;
}

function getCurrencyLabel(currency: string): string {
  if (currency === "IRT") {
    return messages.plansCurrencyToman;
  }

  if (currency === "IRR") {
    return messages.plansCurrencyRial;
  }

  return currency;
}

function getAnalysisLabel(analysis: ForecastAnalysis): string {
  switch (analysis) {
    case "technical":
      return messages.forecastAnalysisTechnical;
    case "fundamental":
      return messages.forecastAnalysisFundamental;
    case "candle":
      return messages.forecastAnalysisCandle;
    case "indicator":
      return messages.forecastAnalysisIndicator;
    default:
      return analysis;
  }
}

function getMethodLabel(method: ForecastMethod): string {
  switch (method) {
    case "ml":
      return messages.forecastMethodMl;
    case "dl":
      return messages.forecastMethodDl;
    default:
      return method;
  }
}

function getPriceLabel(plan: PlanSummary): string {
  if (plan.priceToman === 0) {
    return messages.plansFreePrice;
  }

  return messages.plansPricePerMonth(
    formatNumber(plan.priceToman),
    getCurrencyLabel(plan.currency),
  );
}

export interface PlanCardProps {
  plan: PlanSummary;
  isCurrent: boolean;
  isActivating: boolean;
  isDisabled?: boolean;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  onActivate: (plan: PlanSummary) => void;
}

export function PlanCard({
  plan,
  isCurrent,
  isActivating,
  isDisabled = false,
  currentPeriodStart,
  currentPeriodEnd,
  onActivate,
}: PlanCardProps) {
  const isFree = plan.id === "free";
  const isBusy = !isCurrent && isActivating;
  const buttonLabel = isCurrent
    ? messages.plansCurrentButton
    : isBusy
      ? isFree
        ? messages.plansActivating
        : messages.plansRedirecting
      : isFree
        ? messages.plansActivateFree
        : messages.plansBuyPaid;
  const disabled = isCurrent || isDisabled || isActivating;
  const titleId = `plan-${plan.id}-title`;
  const paidNoteId = `plan-${plan.id}-paid-note`;

  return (
    <article
      aria-labelledby={titleId}
      aria-current={isCurrent ? "true" : undefined}
      className={`flex h-full flex-col rounded-2xl border bg-white p-5 shadow-sm ${
        isCurrent ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id={titleId} className="text-lg font-semibold text-slate-900">
            {getPlanLabel(plan)}
          </h3>
          <p className="mt-1 text-sm text-slate-600">{getPriceLabel(plan)}</p>
        </div>
        {isCurrent ? (
          <span className="inline-flex items-center rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
            {messages.plansCurrentBadge}
          </span>
        ) : null}
      </div>

      {isCurrent && currentPeriodStart && currentPeriodEnd ? (
        <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <p className="font-medium text-slate-700">
            {messages.plansCurrentPeriod}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-1">
            <time dir="ltr" dateTime={currentPeriodStart}>
              {formatDateTime(currentPeriodStart)}
            </time>
            <span aria-hidden="true">—</span>
            <time dir="ltr" dateTime={currentPeriodEnd}>
              {formatDateTime(currentPeriodEnd)}
            </time>
          </p>
        </div>
      ) : null}

      <ul className="mt-4 space-y-2 text-sm text-slate-700">
        <li>
          {messages.plansMonthlyQuota(
            formatNumber(plan.monthlyJobQuota),
          )}
        </li>
        <li>
          {messages.plansDailyQuota(formatNumber(plan.dailyJobQuota))}
        </li>
        <li>
          {messages.plansMaxCandlesQuota(formatNumber(plan.maxCandles))}
        </li>
        <li>
          {messages.plansConcurrentQuota(
            formatNumber(plan.maxConcurrentJobs),
          )}
        </li>
      </ul>

      <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {messages.plansAllowedAnalyses}
          </p>
          {plan.allowedAnalyses.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {plan.allowedAnalyses.map((analysis) => (
                <li
                  key={analysis}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                >
                  {getAnalysisLabel(analysis)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-600">
              {messages.notAvailable}
            </p>
          )}
        </div>

        <div>
          <p className="text-xs font-medium text-slate-500">
            {messages.plansAllowedMethods}
          </p>
          {plan.allowedMethods.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {plan.allowedMethods.map((method) => (
                <li
                  key={method}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                >
                  {getMethodLabel(method)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-600">
              {messages.notAvailable}
            </p>
          )}
        </div>
      </div>

      <div className="mt-auto pt-5">
        <button
          type="button"
          onClick={() => onActivate(plan)}
          disabled={disabled}
          aria-busy={isBusy}
          aria-describedby={!isFree ? paidNoteId : undefined}
          className="w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-700"
        >
          {buttonLabel}
        </button>
        {!isFree ? (
          <p id={paidNoteId} className="mt-2 text-xs text-slate-500">
            {messages.plansPaidDescription}
          </p>
        ) : null}
      </div>
    </article>
  );
}
