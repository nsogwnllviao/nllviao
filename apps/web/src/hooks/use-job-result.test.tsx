import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import type {
  ForecastJob,
  ForecastJobResponse,
  ForecastResult,
  JobStatus,
} from "@/lib/contracts";
import { messages } from "@/lib/messages";
import {
  JOB_RESULT_INITIAL_DELAY_MS,
  JOB_RESULT_MAX_DELAY_MS,
  JOB_RESULT_TIMEOUT_MS,
  useJobResult,
} from "./use-job-result";
import resultFixture from "../../../../contracts/v1/fixtures/forecast-result.valid.json";

const mocks = vi.hoisted(() => ({
  apiFetch: vi.fn(),
}));

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();

  return {
    ...actual,
    apiFetch: mocks.apiFetch,
  };
});

const doneResult = resultFixture as ForecastResult;

function makeJob(status: JobStatus, id = "job-1"): ForecastJob {
  return {
    id,
    status,
    request: {
      market: "crypto",
      symbol: "BTCUSDT",
      timeframe: "4h",
      analysis: ["technical"],
      method: ["ml"],
      candles: 500,
      session: "utc",
    },
    createdAt: "2026-11-15T10:00:00.000Z",
    startedAt: null,
    finishedAt: null,
    error: null,
  };
}

function makeResponse(
  status: JobStatus,
  result: ForecastResult | null = null,
): ForecastJobResponse {
  return {
    job: makeJob(status),
    result: status === "DONE" ? result : null,
  };
}

async function flushPromises(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.apiFetch.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useJobResult", () => {
  it("fetches the job immediately with an abort signal", async () => {
    mocks.apiFetch.mockResolvedValue(makeResponse("RUNNING"));

    const { result } = renderHook(() => useJobResult("job-1"));

    expect(mocks.apiFetch).toHaveBeenCalledWith("/forecast/job-1", {
      signal: expect.any(AbortSignal),
    });

    await flushPromises();

    expect(result.current.job?.status).toBe("RUNNING");
    expect(result.current.result).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("polls an active job after the initial 1500ms delay", async () => {
    mocks.apiFetch.mockResolvedValue(makeResponse("QUEUED"));

    renderHook(() => useJobResult("job-1"));
    await flushPromises();

    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);

    await advance(JOB_RESULT_INITIAL_DELAY_MS - 1);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);

    await advance(1);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(2);
  });

  it("applies backoff 1500, 2250, 3375, then caps at 5000", async () => {
    mocks.apiFetch.mockResolvedValue(makeResponse("RUNNING"));

    renderHook(() => useJobResult("job-1"));
    await flushPromises();

    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);

    await advance(1500);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(2);

    await advance(2249);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(2);

    await advance(1);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(3);

    await advance(3374);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(3);

    await advance(1);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(4);

    await advance(4999);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(4);

    await advance(1);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(5);

    await advance(JOB_RESULT_MAX_DELAY_MS);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(6);

    await advance(JOB_RESULT_MAX_DELAY_MS);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(7);
  });

  it("does not start another request while the previous one is pending", async () => {
    let resolveSecond: ((value: ForecastJobResponse) => void) | undefined;
    const secondRequest = new Promise<ForecastJobResponse>((resolve) => {
      resolveSecond = resolve;
    });

    mocks.apiFetch
      .mockResolvedValueOnce(makeResponse("QUEUED"))
      .mockImplementationOnce(() => secondRequest)
      .mockResolvedValue(makeResponse("DONE", doneResult));

    renderHook(() => useJobResult("job-1"));
    await flushPromises();

    await advance(1500);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(2);

    await advance(10_000);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveSecond?.(makeResponse("QUEUED"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mocks.apiFetch).toHaveBeenCalledTimes(2);

    await advance(2250);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(3);
  });

  it.each(["DONE", "FAILED", "EXPIRED"] as const)(
    "stops polling for a %s job",
    async (status) => {
      mocks.apiFetch.mockResolvedValue(
        makeResponse(status, status === "DONE" ? doneResult : null),
      );

      const { result } = renderHook(() => useJobResult("job-1"));
      await flushPromises();

      expect(mocks.apiFetch).toHaveBeenCalledTimes(1);
      expect(result.current.job?.status).toBe(status);

      if (status === "DONE") {
        expect(result.current.result).toEqual(doneResult);
      }

      await advance(20_000);

      expect(mocks.apiFetch).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("stops polling after the overall 120s timeout and exposes isTimedOut", async () => {
    mocks.apiFetch.mockResolvedValue(makeResponse("RUNNING"));

    const { result } = renderHook(() => useJobResult("job-1"));
    await flushPromises();

    await advance(JOB_RESULT_TIMEOUT_MS);

    expect(result.current.isTimedOut).toBe(true);
    expect(result.current.error).toBe(messages.forecastResultTimeout);
    expect(result.current.isLoading).toBe(false);

    const callsAtTimeout = mocks.apiFetch.mock.calls.length;

    await advance(20_000);

    expect(mocks.apiFetch.mock.calls.length).toBe(callsAtTimeout);
  });

  it("clears the timer and aborts the request on unmount", async () => {
    let signal: AbortSignal | undefined;

    mocks.apiFetch.mockImplementation(
      (_path: string, options: { signal: AbortSignal }) => {
        signal = options.signal;
        return new Promise<ForecastJobResponse>(() => {});
      },
    );

    const { unmount } = renderHook(() => useJobResult("job-1"));

    expect(signal?.aborted).toBe(false);

    unmount();

    expect(signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops on a network error and can retry from the beginning", async () => {
    mocks.apiFetch
      .mockRejectedValueOnce(
        new ApiError(0, "NETWORK_ERROR", "raw network message"),
      )
      .mockResolvedValueOnce(makeResponse("DONE", doneResult));

    const { result } = renderHook(() => useJobResult("job-1"));
    await flushPromises();

    expect(result.current.error).toBe(messages.forecastResultLoadError);
    expect(result.current.error).not.toContain("raw network message");
    expect(result.current.notFound).toBe(false);
    expect(result.current.isLoading).toBe(false);

    await advance(20_000);
    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);

    await act(async () => {
      result.current.retry();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.apiFetch).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBeNull();
    expect(result.current.job?.status).toBe("DONE");
    expect(result.current.result).toEqual(doneResult);
    expect(result.current.isRetrying).toBe(false);
  });

  it("maps a 404 to notFound and never polls", async () => {
    mocks.apiFetch.mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "job not found"),
    );

    const { result } = renderHook(() => useJobResult("missing-job"));
    await flushPromises();

    expect(result.current.notFound).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);

    await advance(20_000);

    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);
  });
});
