"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RecentJobs } from "@/components/dashboard/recent-jobs";
import { UsageMeter } from "@/components/dashboard/usage-meter";
import { Loading } from "@/components/ui/loading";
import { useJobPolling } from "@/hooks/use-job-polling";
import { apiFetch } from "@/lib/api-client";
import type {
  JobListItem,
  JobListResponse,
  UsageSummary,
} from "@/lib/contracts";
import { messages } from "@/lib/messages";

export function DashboardContent() {
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const retrying = useRef(false);
  const retryController = useRef<AbortController | null>(null);

  const refresh = useCallback(async (signal: AbortSignal) => {
    try {
      const [nextUsage, nextJobs] = await Promise.all([
        apiFetch<UsageSummary>("/me/usage", { signal }),
        apiFetch<JobListResponse>("/forecast?limit=20", { signal }),
      ]);

      if (signal.aborted) {
        return;
      }

      setUsage(nextUsage);
      setJobs(nextJobs.jobs);
      setError(null);
    } catch (caught) {
      if (signal.aborted) {
        return;
      }

      setError(messages.dashboardLoadError);
      throw caught;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    void (async () => {
      try {
        await refresh(controller.signal);
      } catch {
        // `refresh` already records the error for the user.
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [refresh]);

  useEffect(
    () => () => {
      retryController.current?.abort();
    },
    [],
  );

  useJobPolling({ jobs, refresh });

  async function handleRetry() {
    if (retrying.current) {
      return;
    }

    retrying.current = true;
    setIsRetrying(true);
    retryController.current?.abort();

    const controller = new AbortController();
    retryController.current = controller;

    try {
      await refresh(controller.signal);
    } catch {
      // `refresh` already records the error for the user.
    } finally {
      retrying.current = false;

      if (retryController.current === controller) {
        retryController.current = null;
      }

      if (!controller.signal.aborted) {
        setIsRetrying(false);
      }
    }
  }

  if (isLoading) {
    return <Loading />;
  }

  return (
    <div className="space-y-8">
      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => {
              void handleRetry();
            }}
            disabled={isRetrying}
            aria-busy={isRetrying}
            className="self-start rounded-md bg-red-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
          >
            {messages.retry}
          </button>
        </div>
      ) : null}

      {usage ? (
        <section aria-labelledby="usage-title" className="space-y-3">
          <h2
            id="usage-title"
            className="text-lg font-semibold text-slate-900"
          >
            {messages.usageTitle}
          </h2>
          <UsageMeter usage={usage} />
        </section>
      ) : null}

      {usage ? (
        <section aria-labelledby="recent-jobs-title" className="space-y-3">
          <h2
            id="recent-jobs-title"
            className="text-lg font-semibold text-slate-900"
          >
            {messages.recentJobsTitle}
          </h2>
          <RecentJobs jobs={jobs} />
        </section>
      ) : null}
    </div>
  );
}
