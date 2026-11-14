import Link from "next/link";
import { messages } from "@/lib/messages";
import type { ForecastJobError, JobStatus } from "@/lib/contracts";

interface JobProgressProps {
  status: JobStatus;
  error: ForecastJobError | null;
}

export function JobProgress({ status, error }: JobProgressProps) {
  if (status === "QUEUED" || status === "RUNNING") {
    const label =
      status === "QUEUED"
        ? messages.forecastResultQueued
        : messages.forecastResultRunning;

    return (
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-4 text-sm text-blue-900"
      >
        <span
          aria-hidden="true"
          className="h-5 w-5 animate-spin rounded-full border-2 border-blue-300 border-t-blue-700"
        />
        <span>{label}</span>
      </div>
    );
  }

  if (status === "FAILED") {
    return (
      <div
        role="alert"
        className="space-y-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-800"
      >
        <p className="font-semibold">{messages.forecastResultFailed}</p>
        {error ? (
          <p className="flex flex-wrap items-center gap-2">
            <span>{messages.forecastResultErrorCode}:</span>
            <code dir="ltr" className="rounded bg-white/70 px-2 py-0.5 text-xs">
              {error.code}
            </code>
          </p>
        ) : null}
      </div>
    );
  }

  if (status === "EXPIRED") {
    return (
      <div
        role="alert"
        className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900"
      >
        <p className="font-semibold">{messages.forecastResultExpired}</p>
        <p>{messages.forecastResultExpiredDescription}</p>
        <Link
          href="/forecast/new"
          className="inline-block rounded-md bg-amber-900 px-4 py-2 font-semibold text-white transition-colors hover:bg-amber-950 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {messages.newForecast}
        </Link>
      </div>
    );
  }

  return null;
}
