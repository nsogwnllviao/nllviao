"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api-client";
import type {
  ForecastJob,
  ForecastJobResponse,
  ForecastResult,
  JobStatus,
} from "@/lib/contracts";
import { messages } from "@/lib/messages";

export const JOB_RESULT_INITIAL_DELAY_MS = 1500;
export const JOB_RESULT_BACKOFF_FACTOR = 1.5;
export const JOB_RESULT_MAX_DELAY_MS = 5000;
export const JOB_RESULT_TIMEOUT_MS = 120_000;

function isActiveStatus(status: JobStatus): boolean {
  return status === "QUEUED" || status === "RUNNING";
}

function getNextDelay(currentDelay: number): number {
  return Math.min(
    Math.round(currentDelay * JOB_RESULT_BACKOFF_FACTOR),
    JOB_RESULT_MAX_DELAY_MS,
  );
}

export interface UseJobResultResult {
  job: ForecastJob | null;
  result: ForecastResult | null;
  isLoading: boolean;
  error: string | null;
  isTimedOut: boolean;
  notFound: boolean;
  isRetrying: boolean;
  retry: () => void;
}

export function useJobResult(jobId: string): UseJobResultResult {
  const [job, setJob] = useState<ForecastJob | null>(null);
  const [result, setResult] = useState<ForecastResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isTimedOut, setIsTimedOut] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retrying = useRef(false);

  const retry = useCallback(() => {
    if (retrying.current) {
      return;
    }

    retrying.current = true;
    setIsRetrying(true);
    setAttempt((current) => current + 1);
  }, []);

  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;
    let nextDelay = JOB_RESULT_INITIAL_DELAY_MS;

    function finishSession() {
      if (timeoutTimer !== undefined) {
        clearTimeout(timeoutTimer);
        timeoutTimer = undefined;
      }

      retrying.current = false;
      setIsRetrying(false);
    }

    timeoutTimer = setTimeout(() => {
      if (disposed) {
        return;
      }

      disposed = true;

      if (pollTimer !== undefined) {
        clearTimeout(pollTimer);
        pollTimer = undefined;
      }

      controller?.abort();
      setError(messages.forecastResultTimeout);
      setIsTimedOut(true);
      setIsLoading(false);
      retrying.current = false;
      setIsRetrying(false);
    }, JOB_RESULT_TIMEOUT_MS);

    async function poll() {
      if (disposed || inFlight) {
        return;
      }

      inFlight = true;
      const currentController = new AbortController();
      controller = currentController;

      try {
        const response = await apiFetch<ForecastJobResponse>(
          `/forecast/${encodeURIComponent(jobId)}`,
          { signal: currentController.signal },
        );

        if (disposed || currentController.signal.aborted) {
          return;
        }

        setJob(response.job);
        setResult(response.result);
        setError(null);
        setIsTimedOut(false);
        setNotFound(false);
        setIsLoading(false);

        if (isActiveStatus(response.job.status)) {
          pollTimer = setTimeout(() => {
            void poll();
          }, nextDelay);
          nextDelay = getNextDelay(nextDelay);
        } else {
          finishSession();
        }
      } catch (caught) {
        if (disposed || currentController.signal.aborted) {
          return;
        }

        setIsLoading(false);

        if (
          caught instanceof ApiError &&
          (caught.status === 404 || caught.code === "NOT_FOUND")
        ) {
          setNotFound(true);
          setError(null);
        } else {
          setError(messages.forecastResultLoadError);
        }

        finishSession();
      } finally {
        inFlight = false;

        if (controller === currentController) {
          controller = null;
        }
      }
    }

    void poll();

    return () => {
      disposed = true;

      if (pollTimer !== undefined) {
        clearTimeout(pollTimer);
      }

      if (timeoutTimer !== undefined) {
        clearTimeout(timeoutTimer);
      }

      controller?.abort();
    };
  }, [attempt, jobId]);

  return {
    job,
    result,
    isLoading,
    error,
    isTimedOut,
    notFound,
    isRetrying,
    retry,
  };
}
