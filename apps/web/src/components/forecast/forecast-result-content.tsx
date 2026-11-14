"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ForecastResultView } from "@/components/forecast/forecast-result-view";
import { JobProgress } from "@/components/forecast/job-progress";
import { Loading } from "@/components/ui/loading";
import { useJobResult } from "@/hooks/use-job-result";
import { formatDateTime } from "@/lib/format";
import { messages } from "@/lib/messages";

interface RetryAlertProps {
  message: string;
  description?: string;
  isRetrying: boolean;
  onRetry: () => void;
  showDashboardLink?: boolean;
}

function RetryAlert({
  message,
  description,
  isRetrying,
  onRetry,
  showDashboardLink = true,
}: RetryAlertProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="space-y-1">
        <p className="font-semibold">{message}</p>
        {description ? <p>{description}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {showDashboardLink ? (
          <Link
            href="/"
            className="font-semibold text-red-900 underline underline-offset-4 hover:text-red-950"
          >
            {messages.forecastResultBackToDashboard}
          </Link>
        ) : null}
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          aria-busy={isRetrying}
          className="rounded-md bg-red-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRetrying ? messages.forecastResultRetrying : messages.retry}
        </button>
      </div>
    </div>
  );
}

export function ForecastResultContent({ jobId }: { jobId: string }) {
  const {
    job,
    result,
    isLoading,
    error,
    isTimedOut,
    notFound,
    isRetrying,
    retry,
  } = useJobResult(jobId);

  const symbol = result?.meta.symbol ?? job?.request.symbol ?? null;
  const timeframe = result?.meta.timeframe ?? job?.request.timeframe ?? null;
  const isActive = job?.status === "QUEUED" || job?.status === "RUNNING";
  const showProgress = isActive && !error && !isTimedOut;

  return (
    <section aria-labelledby="forecast-result-title" className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-3">
          <h1
            id="forecast-result-title"
            className="text-2xl font-bold text-slate-900"
          >
            {messages.forecastResult}
          </h1>

          {job ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-600">
              {symbol ? (
                <span dir="ltr" className="font-semibold text-slate-900">
                  {symbol}
                </span>
              ) : null}
              {timeframe ? (
                <span dir="ltr" className="font-medium">
                  {timeframe}
                </span>
              ) : null}
              <StatusBadge status={job.status} />
              <span>
                <span className="text-slate-500">
                  {messages.forecastResultCreatedAt}:{" "}
                </span>
                <time dateTime={job.createdAt}>
                  {formatDateTime(job.createdAt)}
                </time>
              </span>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link
            href="/"
            className="rounded-md border border-slate-300 px-3 py-2 font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {messages.forecastResultBackToDashboard}
          </Link>
          <Link
            href="/forecast/new"
            className="rounded-md bg-slate-900 px-3 py-2 font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {messages.newForecast}
          </Link>
        </div>
      </div>

      {isLoading && !job ? <Loading /> : null}

      {!isLoading && notFound ? (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-800"
        >
          <p className="font-semibold">{messages.forecastResultNotFound}</p>
          <p>{messages.forecastResultNotFoundDescription}</p>
          <Link
            href="/"
            className="inline-block rounded-md bg-red-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {messages.forecastResultBackToDashboard}
          </Link>
        </div>
      ) : null}

      {!isLoading && !notFound && error ? (
        <RetryAlert
          message={isTimedOut ? messages.forecastResultTimeout : error}
          isRetrying={isRetrying}
          onRetry={retry}
        />
      ) : null}

      {!isLoading && !notFound && !error && job ? (
        <div className="space-y-6">
          {showProgress ? (
            <JobProgress status={job.status} error={job.error} />
          ) : null}

          {job.status === "DONE" ? (
            result ? (
              <>
                <ForecastResultView result={result} />
                <details className="rounded-2xl border border-slate-200 bg-white p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                    {messages.forecastResultRawJson}
                  </summary>
                  <pre
                    dir="ltr"
                    className="mt-3 max-h-96 overflow-auto rounded-xl bg-slate-950 p-4 text-left text-xs text-slate-100"
                  >
                    {JSON.stringify(result, null, 2)}
                  </pre>
                </details>
              </>
            ) : (
              <RetryAlert
                message={messages.forecastResultMissingResult}
                description={messages.forecastResultMissingResultDescription}
                isRetrying={isRetrying}
                onRetry={retry}
              />
            )
          ) : null}

          {job.status === "FAILED" || job.status === "EXPIRED" ? (
            <JobProgress status={job.status} error={job.error} />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
