import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/lib/messages";
import { SignalFinderForm } from "./signal-finder-form";

const mocks = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-client")>();

  return {
    ...actual,
    apiFetch: mocks.apiFetch,
  };
});

const strategiesResponse = {
  strategies: [
    {
      id: "technicalview_no_ai",
      name: "Technical View (No AI)",
      family: "technicalview",
      description: "Rule-based technical view.",
      timeframes: ["1h", "4h", "1d"],
      defaultTimeframe: "4h",
      chartProfile: "full",
      useMl: false,
    },
    {
      id: "scalp_vwap_pullback",
      name: "Scalp — VWAP Pullback",
      family: "scalp",
      description: "Strict session-VWAP pullback.",
      timeframes: ["5m", "15m"],
      defaultTimeframe: "5m",
      chartProfile: "full",
      useMl: false,
    },
  ],
};

function forecastCalls() {
  return mocks.apiFetch.mock.calls.filter(([path]) => path === "/forecast");
}

beforeEach(() => {
  mocks.apiFetch.mockReset();
  mocks.push.mockReset();
  mocks.apiFetch.mockImplementation((path: string) => {
    if (path === "/strategies") {
      return Promise.resolve(strategiesResponse);
    }

    if (path === "/forecast") {
      return Promise.resolve({
        jobId: "job-42",
        status: "QUEUED",
        pollAfterMs: 1500,
      });
    }

    return Promise.reject(new Error(`unexpected path: ${path}`));
  });
});

describe("SignalFinderForm", () => {
  it("loads strategies and applies the strategy default timeframe", async () => {
    render(<SignalFinderForm />);

    expect(
      await screen.findByLabelText(messages.signalFinderModel),
    ).toHaveValue("technicalview_no_ai");
    expect(screen.getByLabelText(messages.forecastTimeframe)).toHaveValue(
      "4h",
    );
    expect(screen.getByLabelText(messages.signalFinderSymbols)).toHaveValue(
      "BTCUSDT, ETHUSDT",
    );
  });

  it("requires at least one symbol", async () => {
    const user = userEvent.setup();

    render(<SignalFinderForm />);

    await screen.findByLabelText(messages.signalFinderModel);

    const symbolsInput = screen.getByLabelText(messages.signalFinderSymbols);
    await user.clear(symbolsInput);
    await user.click(
      screen.getByRole("button", { name: messages.signalFinderSubmit }),
    );

    expect(
      screen.getByText(messages.signalFinderSymbolsRequired),
    ).toBeInTheDocument();
    expect(forecastCalls()).toHaveLength(0);
  });

  it("rejects more than 12 symbols", async () => {
    const user = userEvent.setup();

    render(<SignalFinderForm />);

    await screen.findByLabelText(messages.signalFinderModel);

    const symbolsInput = screen.getByLabelText(messages.signalFinderSymbols);
    await user.clear(symbolsInput);
    await user.type(
      symbolsInput,
      Array.from({ length: 13 }, (_, i) => `S${i}`).join(","),
    );
    await user.click(
      screen.getByRole("button", { name: messages.signalFinderSubmit }),
    );

    expect(
      screen.getByText(messages.signalFinderSymbolsTooMany),
    ).toBeInTheDocument();
    expect(forecastCalls()).toHaveLength(0);
  });

  it("dedupes symbols, submits the finder payload, and redirects", async () => {
    const user = userEvent.setup();

    render(<SignalFinderForm />);

    await screen.findByLabelText(messages.signalFinderModel);

    const symbolsInput = screen.getByLabelText(messages.signalFinderSymbols);
    await user.clear(symbolsInput);
    await user.type(symbolsInput, "ETHUSDT, BTCUSDT\nETHUSDT SOLUSDT");

    const maxSignalsInput = screen.getByLabelText(
      messages.signalFinderMaxSignals,
    );
    await user.type(maxSignalsInput, "2");

    await user.click(
      screen.getByRole("button", { name: messages.signalFinderSubmit }),
    );

    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/forecast/job-42");
    });

    const calls = forecastCalls();

    expect(calls).toHaveLength(1);

    const payload = JSON.parse(String(calls[0][1].body)) as Record<
      string,
      unknown
    >;

    expect(payload).toMatchObject({
      market: "crypto",
      symbol: "ETHUSDT",
      timeframe: "4h",
      signalFinder: {
        model: "technicalview_no_ai",
        symbols: ["ETHUSDT", "BTCUSDT", "SOLUSDT"],
        maxSignals: 2,
      },
    });
  });

  it("omits maxSignals when left empty", async () => {
    const user = userEvent.setup();

    render(<SignalFinderForm />);

    await screen.findByLabelText(messages.signalFinderModel);
    await user.click(
      screen.getByRole("button", { name: messages.signalFinderSubmit }),
    );

    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/forecast/job-42");
    });

    const payload = JSON.parse(
      String(forecastCalls()[0][1].body),
    ) as Record<string, unknown>;
    const signalFinder = payload.signalFinder as Record<string, unknown>;

    expect(signalFinder).toEqual({
      model: "technicalview_no_ai",
      symbols: ["BTCUSDT", "ETHUSDT"],
    });
    expect(signalFinder).not.toHaveProperty("maxSignals");
  });
});
