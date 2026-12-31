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
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ArrowLeftIcon, LayersIcon } from "@/components/ui/icons";
import { useFocusFirstError } from "@/hooks/use-focus-first-error";
import { ApiError, apiFetch } from "@/lib/api-client";
import { revalidateField, setFieldError } from "@/lib/form-errors";
import type {
  CreateForecastRequest,
  CreateForecastResponse,
  ForecastTimeframe,
  StrategiesResponse,
  StrategySummary,
} from "@/lib/contracts";
import { messages } from "@/lib/messages";

const SYMBOL_PATTERN = /^[A-Za-z0-9._=/-]+$/;
const SYMBOL_MAX_LENGTH = 32;
const MAX_SYMBOLS = 12;
const DEFAULT_CANDLES = 500;

const FINDER_TIMEFRAMES: ForecastTimeframe[] = ["1h", "4h", "1d", "5m", "15m"];

const ERROR_SLOT_CLASSES =
  "min-h-[2.5rem] text-sm font-medium text-danger-700 @min-[32rem]:min-h-[1.25rem]";

function getSelectClasses(hasError: boolean): string {
  const borderClasses = hasError
    ? "border-danger-400 hover:border-danger-400 focus-visible:border-danger-500 focus-visible:ring-danger-500/15"
    : "border-line-strong hover:border-ink/25 focus-visible:border-mint-500 focus-visible:ring-mint-500/15";

  return `w-full cursor-pointer rounded-xl border bg-white/80 px-3.5 py-2.5 text-sm text-ink shadow-sm outline-none transition-colors duration-200 focus-visible:ring-4 ${borderClasses}`;
}

export function parseSignalFinderSymbols(raw: string): string[] {
  const seen = new Set<string>();
  const symbols: string[] = [];

  for (const part of raw.split(/[\s,]+/)) {
    const trimmed = part.trim();

    if (!trimmed || seen.has(trimmed)) {
      continue;
    }

    seen.add(trimmed);
    symbols.push(trimmed);
  }

  return symbols;
}

function validateSymbolsValue(raw: string): string | undefined {
  const symbols = parseSignalFinderSymbols(raw);

  if (symbols.length === 0) {
    return messages.signalFinderSymbolsRequired;
  }

  if (symbols.length > MAX_SYMBOLS) {
    return messages.signalFinderSymbolsTooMany;
  }

  if (
    symbols.some(
      (symbol) =>
        symbol.length > SYMBOL_MAX_LENGTH || !SYMBOL_PATTERN.test(symbol),
    )
  ) {
    return messages.signalFinderSymbolInvalid;
  }

  return undefined;
}

function validateMaxSignalsValue(raw: string): string | undefined {
  const trimmed = raw.trim();

  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return messages.signalFinderMaxSignalsInvalid;
  }

  return undefined;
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

interface FieldErrors {
  strategy?: string;
  timeframe?: string;
  symbols?: string;
  maxSignals?: string;
}

export function SignalFinderForm() {
  const router = useRouter();
  const [strategies, setStrategies] = useState<StrategySummary[]>([]);
  const [strategiesLoading, setStrategiesLoading] = useState(true);
  const [strategiesError, setStrategiesError] = useState<string | null>(null);
  const [strategyId, setStrategyId] = useState("");
  const [timeframe, setTimeframe] = useState<ForecastTimeframe>("1h");
  const [symbolsText, setSymbolsText] = useState("BTCUSDT, ETHUSDT");
  const [maxSignalsText, setMaxSignalsText] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const strategiesController = useRef<AbortController | null>(null);
  const strategyIdValue = useId();
  const timeframeId = useId();
  const symbolsId = useId();
  const maxSignalsId = useId();
  const strategyErrorId = useId();
  const timeframeErrorId = useId();
  const symbolsErrorId = useId();
  const maxSignalsErrorId = useId();

  const fetchStrategies = useCallback(async () => {
    strategiesController.current?.abort();

    const controller = new AbortController();
    strategiesController.current = controller;

    try {
      const response = await apiFetch<StrategiesResponse>("/strategies", {
        signal: controller.signal,
      });
      const list = Array.isArray(response?.strategies)
        ? response.strategies.filter(
            (item) => typeof item?.id === "string" && item.id.length > 0,
          )
        : [];

      if (controller.signal.aborted) {
        return;
      }

      setStrategies(list);
      setStrategiesError(null);
      setStrategyId((current) =>
        current && list.some((item) => item.id === current)
          ? current
          : list[0]?.id || "",
      );

      const first = list[0];

      if (first) {
        const allowed = FINDER_TIMEFRAMES.filter((value) =>
          first.timeframes.includes(value),
        );

        setTimeframe(
          allowed.includes(first.defaultTimeframe)
            ? first.defaultTimeframe
            : (allowed[0] ?? first.defaultTimeframe),
        );
      }
    } catch {
      if (controller.signal.aborted) {
        return;
      }

      setStrategies([]);
      setStrategiesError(messages.forecastStrategyLoadError);
    } finally {
      if (!controller.signal.aborted) {
        setStrategiesLoading(false);
      }

      if (strategiesController.current === controller) {
        strategiesController.current = null;
      }
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await fetchStrategies();
    })();

    return () => {
      strategiesController.current?.abort();
    };
  }, [fetchStrategies]);

  const selectedStrategy = strategies.find((item) => item.id === strategyId);
  const hasStrategySelect =
    !strategiesLoading && !strategiesError && strategies.length > 0;
  const finderTimeframes = selectedStrategy
    ? FINDER_TIMEFRAMES.filter((value) =>
        selectedStrategy.timeframes.includes(value),
      )
    : FINDER_TIMEFRAMES;
  const availableTimeframes =
    finderTimeframes.length > 0
      ? finderTimeframes
      : (selectedStrategy?.timeframes ?? FINDER_TIMEFRAMES);

  function revalidateWith(
    field: keyof FieldErrors,
    validateValue: () => string | undefined,
  ) {
    setErrors((current) => revalidateField(current, field, validateValue));
    setFormError(null);
  }

  function validateWith(field: keyof FieldErrors, error: string | undefined) {
    setErrors((current) => setFieldError(current, field, error));
  }

  function handleStrategyChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextId = event.target.value;
    const next = strategies.find((item) => item.id === nextId);

    setStrategyId(nextId);
    revalidateWith("strategy", () =>
      next ? undefined : messages.forecastStrategyRequired,
    );

    if (next) {
      const allowed = FINDER_TIMEFRAMES.filter((value) =>
        next.timeframes.includes(value),
      );

      setTimeframe(
        allowed.includes(next.defaultTimeframe)
          ? next.defaultTimeframe
          : (allowed[0] ?? next.defaultTimeframe),
      );
    }
  }

  function handleStrategyBlur() {
    validateWith(
      "strategy",
      selectedStrategy ? undefined : messages.forecastStrategyRequired,
    );
  }

  function handleTimeframeChange(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value as ForecastTimeframe;

    setTimeframe(value);
    revalidateWith("timeframe", () =>
      availableTimeframes.includes(value)
        ? undefined
        : messages.forecastOptionInvalid,
    );
  }

  function handleTimeframeBlur() {
    validateWith(
      "timeframe",
      availableTimeframes.includes(timeframe)
        ? undefined
        : messages.forecastOptionInvalid,
    );
  }

  function handleSymbolsChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const value = event.target.value;

    setSymbolsText(value);
    revalidateWith("symbols", () => validateSymbolsValue(value));
  }

  function handleSymbolsBlur() {
    validateWith("symbols", validateSymbolsValue(symbolsText));
  }

  function handleMaxSignalsChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;

    setMaxSignalsText(value);
    revalidateWith("maxSignals", () => validateMaxSignalsValue(value));
  }

  function handleMaxSignalsBlur() {
    validateWith("maxSignals", validateMaxSignalsValue(maxSignalsText));
  }

  function validate(): FieldErrors {
    const nextErrors: FieldErrors = {};
    const strategyError = selectedStrategy
      ? undefined
      : messages.forecastStrategyRequired;
    const timeframeError = availableTimeframes.includes(timeframe)
      ? undefined
      : messages.forecastOptionInvalid;
    const symbolsError = validateSymbolsValue(symbolsText);
    const maxSignalsError = validateMaxSignalsValue(maxSignalsText);

    if (strategyError) {
      nextErrors.strategy = strategyError;
    }

    if (timeframeError) {
      nextErrors.timeframe = timeframeError;
    }

    if (symbolsError) {
      nextErrors.symbols = symbolsError;
    }

    if (maxSignalsError) {
      nextErrors.maxSignals = maxSignalsError;
    }

    return nextErrors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current || strategiesLoading) {
      return;
    }

    setFormError(null);

    const nextErrors = validate();

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      focusFirstError();
      return;
    }

    const symbols = parseSignalFinderSymbols(symbolsText);
    const maxSignals = maxSignalsText.trim()
      ? Number(maxSignalsText.trim())
      : undefined;

    submitting.current = true;
    setIsSubmitting(true);
    setErrors({});

    const payload: CreateForecastRequest = {
      market: "crypto",
      symbol: symbols[0],
      timeframe,
      session: "utc",
      analysis: ["technical", "indicator"],
      method: ["ml"],
      candles: DEFAULT_CANDLES,
      signalFinder: {
        model: selectedStrategy?.id ?? strategyId,
        symbols,
        ...(maxSignals ? { maxSignals } : {}),
      },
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

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      className="space-y-8 rounded-panel border border-line bg-paper p-6 shadow-card sm:p-8"
    >
      {formError ? <Alert>{formError}</Alert> : null}

      <div
        aria-busy={strategiesLoading}
        className="@container space-y-2 rounded-2xl border border-line bg-canvas/40 p-4"
      >
        <label
          htmlFor={hasStrategySelect ? strategyIdValue : undefined}
          className="field-label"
        >
          {messages.signalFinderModel}
        </label>
        {strategiesLoading ? (
          <p className="text-sm text-muted">
            {messages.forecastStrategyLoading}
          </p>
        ) : strategiesError ? (
          <Alert
            action={
              <Button
                variant="danger"
                onClick={() => {
                  setStrategiesLoading(true);
                  setStrategiesError(null);
                  setErrors((current) => ({ ...current, strategy: undefined }));
                  void fetchStrategies();
                }}
              >
                {messages.forecastStrategyRetry}
              </Button>
            }
          >
            <p className="font-medium">{strategiesError}</p>
          </Alert>
        ) : strategies.length === 0 ? (
          <p className="text-sm text-muted">
            {messages.forecastStrategyEmpty}
          </p>
        ) : (
          <select
            id={strategyIdValue}
            name="strategy"
            value={strategyId}
            onChange={handleStrategyChange}
            onBlur={handleStrategyBlur}
            aria-invalid={errors.strategy ? true : undefined}
            aria-describedby={
              hasStrategySelect && errors.strategy ? strategyErrorId : undefined
            }
            className={getSelectClasses(Boolean(errors.strategy))}
          >
            {strategies.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        )}
        {selectedStrategy ? (
          <div className="space-y-1 text-xs leading-6 text-muted">
            <p>{selectedStrategy.description}</p>
            <p>
              {messages.forecastStrategyTimeframeHint(
                availableTimeframes.join(" · "),
              )}
            </p>
          </div>
        ) : null}
        <p id={strategyErrorId} role="alert" className={ERROR_SLOT_CLASSES}>
          {errors.strategy ?? ""}
        </p>
      </div>

      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-100 text-mint-800">
            <LayersIcon className="h-4 w-4" />
          </span>
          <p className="text-sm font-bold text-ink">
            {messages.signalFinderTitle}
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="@container space-y-2">
            <label htmlFor={timeframeId} className="field-label">
              {messages.forecastTimeframe}
            </label>
            <select
              id={timeframeId}
              name="timeframe"
              value={timeframe}
              onChange={handleTimeframeChange}
              onBlur={handleTimeframeBlur}
              aria-invalid={errors.timeframe ? true : undefined}
              aria-describedby={
                errors.timeframe ? timeframeErrorId : undefined
              }
              className={getSelectClasses(Boolean(errors.timeframe))}
            >
              {availableTimeframes.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <p id={timeframeErrorId} role="alert" className={ERROR_SLOT_CLASSES}>
              {errors.timeframe ?? ""}
            </p>
          </div>

          <div className="@container space-y-2">
            <label htmlFor={maxSignalsId} className="field-label">
              {messages.signalFinderMaxSignals}
            </label>
            <input
              id={maxSignalsId}
              name="maxSignals"
              type="number"
              dir="ltr"
              inputMode="numeric"
              min={1}
              step={1}
              value={maxSignalsText}
              onChange={handleMaxSignalsChange}
              onBlur={handleMaxSignalsBlur}
              aria-invalid={errors.maxSignals ? true : undefined}
              aria-describedby={
                errors.maxSignals ? maxSignalsErrorId : undefined
              }
              className={`input-surface ${errors.maxSignals ? "border-danger-400" : ""}`}
            />
            <p className="text-xs leading-6 text-muted">
              {messages.signalFinderMaxSignalsHint}
            </p>
            <p
              id={maxSignalsErrorId}
              role="alert"
              className={ERROR_SLOT_CLASSES}
            >
              {errors.maxSignals ?? ""}
            </p>
          </div>
        </div>

        <div className="@container space-y-2">
          <label htmlFor={symbolsId} className="field-label">
            {messages.signalFinderSymbols}
          </label>
          <textarea
            id={symbolsId}
            name="symbols"
            dir="ltr"
            rows={4}
            value={symbolsText}
            onChange={handleSymbolsChange}
            onBlur={handleSymbolsBlur}
            aria-invalid={errors.symbols ? true : undefined}
            aria-describedby={errors.symbols ? symbolsErrorId : undefined}
            className={`w-full rounded-xl border bg-white/80 px-3.5 py-2.5 text-sm text-ink shadow-sm outline-none transition-colors duration-200 focus-visible:ring-4 ${errors.symbols ? "border-danger-400 focus-visible:border-danger-500 focus-visible:ring-danger-500/15" : "border-line-strong hover:border-ink/25 focus-visible:border-mint-500 focus-visible:ring-mint-500/15"}`}
          />
          <p className="text-xs leading-6 text-muted">
            {messages.signalFinderSymbolsHint}
          </p>
          <p id={symbolsErrorId} role="alert" className={ERROR_SLOT_CLASSES}>
            {errors.symbols ?? ""}
          </p>
        </div>
      </div>

      <div className="flex items-end border-t border-line pt-7">
        <button
          type="submit"
          disabled={isSubmitting || strategiesLoading}
          aria-busy={isSubmitting || strategiesLoading}
          className="btn-primary w-full py-3 sm:w-auto sm:px-8"
        >
          {isSubmitting
            ? messages.signalFinderSubmitting
            : messages.signalFinderSubmit}
          <ArrowLeftIcon className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}
