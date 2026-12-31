import { useState } from "react";
import { formatDateTime, formatNumber, getPlanLabel as getPlanLabelById } from "@/lib/format";
import { messages } from "@/lib/messages";
import { CheckIcon } from "@/components/ui/icons";
import type {
  ForecastAnalysis,
  ForecastMethod,
  PaymentDurationMonths,
  PlanSummary,
} from "@/lib/contracts";

const DURATION_OPTIONS: Array<{
  value: PaymentDurationMonths;
  label: string;
  factor: number;
}> = [
  { value: 1, label: messages.plansDuration1Month, factor: 1 },
  { value: 6, label: messages.plansDuration6Months, factor: 0.95 },
  { value: 12, label: messages.plansDuration12Months, factor: 0.75 },
];

export function getDurationTotalToman(
  monthlyPriceToman: number,
  durationMonths: PaymentDurationMonths,
): number {
  const factor =
    DURATION_OPTIONS.find((option) => option.value === durationMonths)
      ?.factor ?? 1;

  return Math.round(monthlyPriceToman * durationMonths * factor);
}

function getPlanLabel(plan: PlanSummary): string {
  const label = getPlanLabelById(plan.id);

  return label === plan.id ? plan.name.trim() || plan.id : label;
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
  onActivate: (plan: PlanSummary, durationMonths?: PaymentDurationMonths) => void;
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
  const [durationMonths, setDurationMonths] =
    useState<PaymentDurationMonths>(1);
  const isFree = plan.id === "free";
  const isPaid = plan.priceToman > 0;
  const isFeatured = plan.id === "trader_base" && !isCurrent;
  const isDark = isFeatured;
  const isRenewal = isCurrent && !isFree && plan.priceToman > 0;
  const isBusy = isActivating;
  const buttonLabel = isRenewal
    ? messages.plansRenewPaid
    : isCurrent
      ? messages.plansCurrentButton
      : isBusy
        ? isFree
          ? messages.plansActivating
          : messages.plansRedirecting
        : isFree
          ? messages.plansActivateFree
          : messages.plansBuyPaid;
  const disabled = (isCurrent && !isRenewal) || isDisabled || isActivating;
  const titleId = `plan-${plan.id}-title`;
  const paidNoteId = `plan-${plan.id}-paid-note`;

  const priceClasses = isDark ? "text-mint-200" : "text-muted";
  const borderClasses = isCurrent
    ? "border-mint-500 ring-2 ring-mint-500/15"
    : isFeatured
      ? "border-ink bg-ink shadow-float-lg"
      : "border-line bg-paper hover:shadow-float";
  const quotaTextClasses = isDark ? "text-paper/85" : "text-ink-soft";
  const subtleTextClasses = isDark ? "text-paper/60" : "text-muted";
  const dividerClasses = isDark ? "border-white/10" : "border-line";
  const chipClasses = isDark
    ? "border border-white/10 bg-white/5 text-paper/80"
    : "border border-line bg-canvas/70 text-ink-soft";
  const buttonClasses = isRenewal
    ? "btn-primary w-full py-3"
    : isCurrent
      ? "w-full cursor-not-allowed rounded-xl bg-canvas px-4 py-3 text-sm font-bold text-muted"
      : isFeatured
        ? "w-full rounded-xl bg-mint-400 px-4 py-3 text-sm font-bold text-ink transition-colors hover:bg-mint-300 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        : "btn-primary w-full py-3";

  return (
    <article
      aria-labelledby={titleId}
      aria-current={isCurrent ? "true" : undefined}
      className={`relative flex h-full flex-col overflow-hidden rounded-3xl border p-5 shadow-card transition-shadow duration-300 sm:p-6 ${borderClasses}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        {isCurrent ? (
          <div className="absolute -end-14 -top-20 h-44 w-44 rounded-full bg-mint-100/70" />
        ) : null}
        {isFeatured ? (
          <>
            <div className="absolute -end-20 -top-24 h-56 w-56 rounded-full bg-mint-400/15 blur-2xl" />
            <div className="absolute -bottom-24 -start-16 h-56 w-56 rounded-full border border-mint-300/10" />
          </>
        ) : null}
      </div>

      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id={titleId}
            className={`text-xl font-black tracking-tight ${isDark ? "text-paper" : "text-ink"}`}
          >
            {getPlanLabel(plan)}
          </h3>
          <p className={`mt-1.5 text-sm font-medium ${priceClasses}`}>
            {getPriceLabel(plan)}
          </p>
        </div>
        {isCurrent ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-caption font-bold text-mint-300">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-mint-400"
            />
            {messages.plansCurrentBadge}
          </span>
        ) : isFeatured ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-mint-400 px-3 py-1 text-caption font-bold text-ink">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-ink"
            />
            {messages.plansPopularBadge}
          </span>
        ) : null}
      </div>

      {isCurrent && currentPeriodStart && currentPeriodEnd ? (
        <div
          className={`relative mt-4 rounded-2xl border px-3.5 py-2.5 text-xs ${dividerClasses} ${isDark ? "bg-white/5 text-paper/70" : "border-line bg-canvas/70 text-muted"}`}
        >
          <p className="font-semibold">{messages.plansCurrentPeriod}</p>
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

      <ul className={`relative mt-5 grid gap-2.5 text-sm ${quotaTextClasses}`}>
        <li className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className={`mt-1.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${isDark ? "bg-mint-400/15 text-mint-300" : "bg-mint-100 text-mint-800"}`}
          >
            <CheckIcon className="h-2.5 w-2.5" />
          </span>
          <span>{messages.plansMonthlyQuota(formatNumber(plan.monthlyJobQuota))}</span>
        </li>
        {plan.monthlyCredits !== undefined ? (
          <li className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className={`mt-1.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${isDark ? "bg-mint-400/15 text-mint-300" : "bg-mint-100 text-mint-800"}`}
            >
              <CheckIcon className="h-2.5 w-2.5" />
            </span>
            <span>
              {messages.plansMonthlyCredits(formatNumber(plan.monthlyCredits))}
            </span>
          </li>
        ) : null}
        <li className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className={`mt-1.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${isDark ? "bg-mint-400/15 text-mint-300" : "bg-mint-100 text-mint-800"}`}
          >
            <CheckIcon className="h-2.5 w-2.5" />
          </span>
          <span>{messages.plansDailyQuota(formatNumber(plan.dailyJobQuota))}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className={`mt-1.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${isDark ? "bg-mint-400/15 text-mint-300" : "bg-mint-100 text-mint-800"}`}
          >
            <CheckIcon className="h-2.5 w-2.5" />
          </span>
          <span>{messages.plansMaxCandlesQuota(formatNumber(plan.maxCandles))}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className={`mt-1.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${isDark ? "bg-mint-400/15 text-mint-300" : "bg-mint-100 text-mint-800"}`}
          >
            <CheckIcon className="h-2.5 w-2.5" />
          </span>
          <span>
            {messages.plansConcurrentQuota(
              formatNumber(plan.maxConcurrentJobs),
            )}
          </span>
        </li>
      </ul>

      <div
        className={`relative mt-5 grid gap-4 border-t pt-5 sm:grid-cols-2 ${dividerClasses}`}
      >
        <div>
          <p className={`text-xs font-semibold ${subtleTextClasses}`}>
            {messages.plansAllowedAnalyses}
          </p>
          {plan.allowedAnalyses.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {plan.allowedAnalyses.map((analysis) => (
                <li
                  key={analysis}
                  className={`rounded-full px-2.5 py-1 text-caption font-medium ${chipClasses}`}
                >
                  {getAnalysisLabel(analysis)}
                </li>
              ))}
            </ul>
          ) : (
            <p className={`mt-1.5 text-sm ${subtleTextClasses}`}>
              {messages.notAvailable}
            </p>
          )}
        </div>

        <div>
          <p className={`text-xs font-semibold ${subtleTextClasses}`}>
            {messages.plansAllowedMethods}
          </p>
          {plan.allowedMethods.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {plan.allowedMethods.map((method) => (
                <li
                  key={method}
                  className={`rounded-full px-2.5 py-1 text-caption font-medium ${chipClasses}`}
                >
                  {getMethodLabel(method)}
                </li>
              ))}
            </ul>
          ) : (
            <p className={`mt-1.5 text-sm ${subtleTextClasses}`}>
              {messages.notAvailable}
            </p>
          )}
        </div>
      </div>

      {isPaid ? (
        <div className="relative mt-5">
          <p
            id={`plan-${plan.id}-duration-label`}
            className={`text-xs font-semibold ${subtleTextClasses}`}
          >
            {messages.plansDurationLabel}
          </p>
          <div
            role="group"
            aria-labelledby={`plan-${plan.id}-duration-label`}
            className="mt-2 grid grid-cols-3 gap-1.5"
          >
            {DURATION_OPTIONS.map((option) => {
              const selected = durationMonths === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  disabled={isDisabled || isActivating}
                  onClick={() => {
                    setDurationMonths(option.value);
                  }}
                  className={`rounded-xl border px-2 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                    selected
                      ? isDark
                        ? "border-mint-400 bg-mint-400/15 text-mint-200"
                        : "border-ink bg-ink text-mint-200"
                      : isDark
                        ? "border-white/15 text-paper/80 hover:border-white/30"
                        : "border-line bg-white/60 text-ink-soft hover:border-line-strong"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <p className={`mt-2 text-center text-caption ${subtleTextClasses}`}>
            {messages.plansDurationTotal(
              formatNumber(getDurationTotalToman(plan.priceToman, durationMonths)),
              getCurrencyLabel(plan.currency),
            )}
          </p>
        </div>
      ) : null}

      <div className="relative mt-auto pt-6">
        <button
          type="button"
          onClick={() => {
            if (isPaid) {
              onActivate(plan, durationMonths);
            } else {
              onActivate(plan);
            }
          }}
          disabled={disabled}
          aria-busy={isBusy}
          aria-describedby={!isFree ? paidNoteId : undefined}
          className={buttonClasses}
        >
          {buttonLabel}
        </button>
        {!isFree ? (
          <p
            id={paidNoteId}
            className={`mt-2.5 text-center text-caption ${subtleTextClasses}`}
          >
            {messages.plansPaidDescription}
          </p>
        ) : null}
      </div>
    </article>
  );
}
