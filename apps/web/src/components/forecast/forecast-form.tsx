"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { FormField } from "@/components/auth/form-field";
import { Loading } from "@/components/ui/loading";
import {
  ArrowLeftIcon,
  CheckIcon,
  LayersIcon,
} from "@/components/ui/icons";
import { ApiError, apiFetch } from "@/lib/api-client";
import type {
  CreateForecastRequest,
  CreateForecastResponse,
  ForecastAnalysis,
  ForecastMarket,
  ForecastMethod,
  ForecastTimeframe,
  UsageSummary,
} from "@/lib/contracts";
import { messages } from "@/lib/messages";

const SYMBOL_PATTERN = /^[A-Za-z0-9._=/-]+$/;
const SYMBOL_MAX_LENGTH = 32;
const MIN_CANDLES = 100;
const DEFAULT_CANDLES = 500;

const MARKETS: ForecastMarket[] = ["crypto", "forex", "stock"];
const TIMEFRAMES: ForecastTimeframe[] = [
  "1m",
  "5m",
  "15m",
  "30m",
  "1h",
  "4h",
  "1d",
];

const MARKET_LABELS: Record<ForecastMarket, string> = {
  crypto: messages.forecastMarketCrypto,
  forex: messages.forecastMarketForex,
  stock: messages.forecastMarketStock,
};

const ANALYSIS_OPTIONS: Array<{
  value: ForecastAnalysis;
  label: string;
}> = [
  { value: "technical", label: messages.forecastAnalysisTechnical },
  { value: "fundamental", label: messages.forecastAnalysisFundamental },
  { value: "candle", label: messages.forecastAnalysisCandle },
  { value: "indicator", label: messages.forecastAnalysisIndicator },
];

const METHOD_OPTIONS: Array<{
  value: ForecastMethod;
  label: string;
}> = [
  { value: "ml", label: messages.forecastMethodMl },
  { value: "dl", label: messages.forecastMethodDl },
];

interface FieldErrors {
  market?: string;
  timeframe?: string;
  symbol?: string;
  analysis?: string;
  method?: string;
  candles?: string;
}

function getPlanLabel(planId: string): string {
  if (planId === "free") {
    return messages.planFree;
  }

  if (planId === "pro") {
    return messages.planPro;
  }

  return planId;
}

function getDefaultCandles(maxCandles: number): number {
  return Math.min(DEFAULT_CANDLES, Math.max(MIN_CANDLES, maxCandles));
}

function getSelectClasses(hasError: boolean): string {
  const borderClasses = hasError
    ? "border-red-400 hover:border-red-400 focus-visible:border-red-500 focus-visible:ring-red-500/15"
    : "border-line-strong hover:border-ink/25 focus-visible:border-mint-500 focus-visible:ring-mint-500/15";

  return `w-full cursor-pointer rounded-xl border bg-white/80 px-3.5 py-2.5 text-sm text-ink shadow-sm outline-none transition-colors duration-200 focus-visible:ring-4 ${borderClasses}`;
}

function getCreateForecastErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (
      error.status === 0 ||
      error.code === "NETWORK_ERROR" ||
      error.code === "REQUEST_TIMEOUT"
    ) {
      return messages.forecastNetworkError;
    }

    if (error.status === 401 || error.code === "UNAUTHORIZED") {
      return messages.forecastUnauthorized;
    }

    if (error.status === 429 && error.code === "QUOTA_EXCEEDED") {
      return messages.forecastQuotaExceeded;
    }

    if (error.status === 429 && error.code === "CONCURRENCY_LIMIT") {
      return messages.forecastConcurrencyLimit;
    }

    if (error.status === 422 && error.code === "PLAN_LIMIT") {
      return messages.forecastPlanLimit;
    }

    if (error.status === 400 && error.code === "INVALID_REQUEST") {
      return messages.forecastCreateError;
    }
  }

  return messages.forecastUnexpectedError;
}

export function ForecastForm() {
  const router = useRouter();
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [usageLoading, setUsageLoading] = useState(true);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [market, setMarket] = useState<ForecastMarket>("crypto");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [timeframe, setTimeframe] = useState<ForecastTimeframe>("4h");
  const [analysis, setAnalysis] = useState<ForecastAnalysis[]>([
    "technical",
    "indicator",
  ]);
  const [method, setMethod] = useState<ForecastMethod[]>(["ml"]);
  const [candles, setCandles] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const usageController = useRef<AbortController | null>(null);
  const marketId = useId();
  const timeframeId = useId();
  const marketErrorId = useId();
  const timeframeErrorId = useId();
  const analysisErrorId = useId();
  const methodErrorId = useId();

  const fetchUsage = useCallback(async () => {
    usageController.current?.abort();

    const controller = new AbortController();
    usageController.current = controller;

    try {
      const nextUsage = await apiFetch<UsageSummary>("/me/usage", {
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        return;
      }

      setUsage(nextUsage);
      setCandles(String(getDefaultCandles(nextUsage.maxCandles)));
    } catch {
      if (controller.signal.aborted) {
        return;
      }

      setUsageError(messages.forecastUsageLoadError);
    } finally {
      if (!controller.signal.aborted) {
        setUsageLoading(false);
      }

      if (usageController.current === controller) {
        usageController.current = null;
      }
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await fetchUsage();
    })();

    return () => {
      usageController.current?.abort();
    };
  }, [fetchUsage]);

  const maxCandles = usage?.maxCandles ?? 0;
  const planLabel = usage ? getPlanLabel(usage.planId) : "";

  function clearError(field: keyof FieldErrors) {
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }

      return { ...current, [field]: undefined };
    });
    setFormError(null);
  }

  function handleMarketChange(event: ChangeEvent<HTMLSelectElement>) {
    setMarket(event.target.value as ForecastMarket);
    clearError("market");
  }

  function handleTimeframeChange(event: ChangeEvent<HTMLSelectElement>) {
    setTimeframe(event.target.value as ForecastTimeframe);
    clearError("timeframe");
  }

  function handleSymbolChange(event: ChangeEvent<HTMLInputElement>) {
    setSymbol(event.target.value);
    clearError("symbol");
  }

  function toggleAnalysis(value: ForecastAnalysis) {
    setAnalysis((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
    clearError("analysis");
  }

  function toggleMethod(value: ForecastMethod) {
    setMethod((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
    clearError("method");
  }

  function handleCandlesChange(event: ChangeEvent<HTMLInputElement>) {
    setCandles(event.target.value);
    clearError("candles");
  }

  function validate(): FieldErrors {
    const nextErrors: FieldErrors = {};
    const trimmedSymbol = symbol.trim();

    if (!trimmedSymbol) {
      nextErrors.symbol = messages.forecastSymbolRequired;
    } else if (trimmedSymbol.length > SYMBOL_MAX_LENGTH) {
      nextErrors.symbol = messages.forecastSymbolTooLong;
    } else if (!SYMBOL_PATTERN.test(trimmedSymbol)) {
      nextErrors.symbol = messages.forecastSymbolInvalid;
    }

    if (!MARKETS.includes(market)) {
      nextErrors.market = messages.forecastOptionInvalid;
    }

    if (!TIMEFRAMES.includes(timeframe)) {
      nextErrors.timeframe = messages.forecastOptionInvalid;
    }

    if (analysis.length === 0) {
      nextErrors.analysis = messages.forecastAnalysisRequired;
    }

    if (method.length === 0) {
      nextErrors.method = messages.forecastMethodRequired;
    }

    const rawCandles = candles.trim();

    if (!rawCandles) {
      nextErrors.candles = messages.forecastCandlesRequired;
    } else {
      const parsedCandles = Number(rawCandles);

      if (!Number.isInteger(parsedCandles)) {
        nextErrors.candles = messages.forecastCandlesInteger;
      } else if (parsedCandles < MIN_CANDLES) {
        nextErrors.candles = messages.forecastCandlesMin;
      } else if (parsedCandles > maxCandles) {
        nextErrors.candles = messages.forecastCandlesMax(maxCandles);
      }
    }

    return nextErrors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current || !usage) {
      return;
    }

    setFormError(null);

    const nextErrors = validate();

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    setErrors({});

    const payload: CreateForecastRequest = {
      market,
      symbol: symbol.trim(),
      timeframe,
      analysis,
      method,
      candles: Number(candles),
    };

    try {
      const response = await apiFetch<CreateForecastResponse>("/forecast", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const jobId =
        typeof response?.jobId === "string" ? response.jobId.trim() : "";

      if (!jobId) {
        setFormError(messages.forecastUnexpectedError);
        return;
      }

      router.push(`/forecast/${encodeURIComponent(jobId)}`);
    } catch (error) {
      setFormError(getCreateForecastErrorMessage(error));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  if (usageLoading) {
    return <Loading />;
  }

  if (usageError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50/80 px-4 py-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
      >
        <p className="flex items-start gap-2.5 font-medium">
          <span
            aria-hidden="true"
            className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500"
          />
          {usageError}
        </p>
        <button
          type="button"
          onClick={() => {
            setUsageLoading(true);
            setUsageError(null);
            void fetchUsage();
          }}
          className="self-start rounded-xl bg-red-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 sm:self-auto"
        >
          {messages.forecastUsageRetry}
        </button>
      </div>
    );
  }

  if (!usage) {
    return null;
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-8 rounded-[2rem] border border-line bg-paper p-6 shadow-card sm:p-8"
    >
      {formError ? (
        <p
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-medium text-red-800"
        >
          <span
            aria-hidden="true"
            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500"
          />
          {formError}
        </p>
      ) : null}

      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-100 text-mint-800">
            <LayersIcon className="h-4 w-4" />
          </span>
          <p className="text-sm font-bold text-ink">
            {messages.forecastConfigTitle}
          </p>
          <span className="ms-auto inline-flex items-center gap-1.5 rounded-full border border-mint-200 bg-mint-50 px-3 py-1 text-[10px] font-bold text-mint-800">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-mint-500"
            />
            {messages.plan}: {planLabel}
          </span>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor={marketId} className="field-label">
              {messages.forecastMarket}
            </label>
            <select
              id={marketId}
              name="market"
              value={market}
              onChange={handleMarketChange}
              aria-invalid={errors.market ? true : undefined}
              aria-describedby={errors.market ? marketErrorId : undefined}
              className={getSelectClasses(Boolean(errors.market))}
            >
              {MARKETS.map((value) => (
                <option key={value} value={value}>
                  {MARKET_LABELS[value]}
                </option>
              ))}
            </select>
            {errors.market ? (
              <p
                id={marketErrorId}
                className="text-sm font-medium text-red-700"
              >
                {errors.market}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <label htmlFor={timeframeId} className="field-label">
              {messages.forecastTimeframe}
            </label>
            <select
              id={timeframeId}
              name="timeframe"
              value={timeframe}
              onChange={handleTimeframeChange}
              aria-invalid={errors.timeframe ? true : undefined}
              aria-describedby={errors.timeframe ? timeframeErrorId : undefined}
              className={getSelectClasses(Boolean(errors.timeframe))}
            >
              {TIMEFRAMES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            {errors.timeframe ? (
              <p
                id={timeframeErrorId}
                className="text-sm font-medium text-red-700"
              >
                {errors.timeframe}
              </p>
            ) : null}
          </div>
        </div>

        <FormField
          label={messages.forecastSymbol}
          name="symbol"
          type="text"
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          required
          value={symbol}
          onChange={handleSymbolChange}
          error={errors.symbol}
        />
      </div>

      <div className="grid gap-8 border-t border-line pt-7 sm:grid-cols-2">
        <fieldset
          aria-describedby={errors.analysis ? analysisErrorId : undefined}
          aria-invalid={errors.analysis ? true : undefined}
          className="space-y-3"
        >
          <legend className="field-label">{messages.forecastAnalysis}</legend>
          <div className="grid gap-2.5">
            {ANALYSIS_OPTIONS.map((option) => {
              const isSelected = analysis.includes(option.value);

              return (
                <label
                  key={option.value}
                  className={`relative flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors duration-200 focus-within:ring-4 focus-within:ring-mint-500/15 ${
                    isSelected
                      ? "border-ink bg-mint-50/80 font-semibold text-ink"
                      : "border-line bg-white/60 text-ink-soft hover:border-line-strong hover:bg-canvas/60"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="analysis"
                    value={option.value}
                    checked={isSelected}
                    onChange={() => {
                      toggleAnalysis(option.value);
                    }}
                    className="absolute start-3.5 top-1/2 z-10 h-5 w-5 -translate-y-1/2 cursor-pointer opacity-0"
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors ${
                      isSelected
                        ? "border-ink bg-ink text-mint-300"
                        : "border-line-strong bg-paper text-transparent"
                    }`}
                  >
                    <CheckIcon className="h-3.5 w-3.5" />
                  </span>
                  <span>{option.label}</span>
                </label>
              );
            })}
          </div>
          {errors.analysis ? (
            <p id={analysisErrorId} className="text-sm font-medium text-red-700">
              {errors.analysis}
            </p>
          ) : null}
        </fieldset>

        <fieldset
          aria-describedby={errors.method ? methodErrorId : undefined}
          aria-invalid={errors.method ? true : undefined}
          className="space-y-3"
        >
          <legend className="field-label">{messages.forecastMethod}</legend>
          <div className="grid gap-2.5">
            {METHOD_OPTIONS.map((option) => {
              const isSelected = method.includes(option.value);

              return (
                <label
                  key={option.value}
                  className={`relative flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors duration-200 focus-within:ring-4 focus-within:ring-mint-500/15 ${
                    isSelected
                      ? "border-ink bg-mint-50/80 font-semibold text-ink"
                      : "border-line bg-white/60 text-ink-soft hover:border-line-strong hover:bg-canvas/60"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="method"
                    value={option.value}
                    checked={isSelected}
                    onChange={() => {
                      toggleMethod(option.value);
                    }}
                    className="absolute start-3.5 top-1/2 z-10 h-5 w-5 -translate-y-1/2 cursor-pointer opacity-0"
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors ${
                      isSelected
                        ? "border-ink bg-ink text-mint-300"
                        : "border-line-strong bg-paper text-transparent"
                    }`}
                  >
                    <CheckIcon className="h-3.5 w-3.5" />
                  </span>
                  <span>{option.label}</span>
                </label>
              );
            })}
          </div>
          {errors.method ? (
            <p id={methodErrorId} className="text-sm font-medium text-red-700">
              {errors.method}
            </p>
          ) : null}
        </fieldset>
      </div>

      <div className="grid items-end gap-5 border-t border-line pt-7 sm:grid-cols-[minmax(0,1fr)_auto]">
        <FormField
          label={messages.forecastCandles}
          name="candles"
          type="number"
          dir="ltr"
          inputMode="numeric"
          min={MIN_CANDLES}
          max={usage.maxCandles}
          step={1}
          required
          value={candles}
          onChange={handleCandlesChange}
          hint={messages.forecastPlanHint(usage.maxCandles, planLabel)}
          error={errors.candles}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className="btn-primary w-full py-3 sm:w-auto sm:px-8"
        >
          {isSubmitting ? messages.forecastSubmitting : messages.forecastSubmit}
          <ArrowLeftIcon className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}
