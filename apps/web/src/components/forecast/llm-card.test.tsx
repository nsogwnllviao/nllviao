import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ForecastResult } from "@/lib/contracts";
import { messages } from "@/lib/messages";
import { LlmCard } from "./llm-card";
import resultFixture from "../../../../../contracts/v1/fixtures/forecast-result.valid.json";

const baseResult = resultFixture as ForecastResult;

const okLlm = {
  status: "ok",
  direction: "long",
  confidencePct: 62.5,
  summaryFa: "شرایط تکنیکال متمایل به صعود است.",
  reasons: ["EMA12 بالای EMA26 است"],
  risks: ["واگرایی احتمالی مومنتوم"],
  model: "gpt-4o-mini",
  promptVersion: "llm-prompt-v1",
  inputHash: "abc123",
  latencyMs: 800,
} as const;

describe("LlmCard", () => {
  it("renders nothing when the result has no llm block", () => {
    const { container } = render(<LlmCard result={baseResult} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows the unavailable notice for non-ok statuses", () => {
    render(
      <LlmCard
        result={
          {
            ...baseResult,
            llm: { ...okLlm, status: "offline", direction: "unknown" },
          } as ForecastResult
        }
      />,
    );

    expect(
      screen.getByRole("heading", { name: messages.forecastLlmTitle }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(messages.forecastLlmUnavailable),
    ).toBeInTheDocument();
    expect(
      screen.getByText(messages.forecastLlmAdvisoryNote),
    ).toBeInTheDocument();
  });

  it("renders the advisory summary, reasons, risks and model", () => {
    render(
      <LlmCard
        result={{ ...baseResult, llm: { ...okLlm } } as ForecastResult}
      />,
    );

    expect(
      screen.getByRole("heading", { name: messages.forecastLlmTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(okLlm.summaryFa)).toBeInTheDocument();
    expect(screen.getByText(okLlm.reasons[0])).toBeInTheDocument();
    expect(screen.getByText(okLlm.risks[0])).toBeInTheDocument();
    expect(
      screen.getByText(messages.forecastLlmDirectionLong, { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(messages.forecastLlmAdvisoryNote, { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText(okLlm.model, { exact: false })).toBeInTheDocument();
  });
});
