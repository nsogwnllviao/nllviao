"use client";

import { messages } from "@/lib/messages";
import type { ForecastResult } from "@/lib/contracts";

const DIRECTION_LABEL: Record<string, string> = {
  long: messages.forecastLlmDirectionLong,
  short: messages.forecastLlmDirectionShort,
  stayout: messages.forecastLlmDirectionStayout,
  unknown: messages.forecastLlmDirectionUnknown,
};

export function LlmCard({ result }: { result: ForecastResult }) {
  const llm = result.llm;

  if (!llm) {
    return null;
  }

  if (llm.status !== "ok") {
    return (
      <section
        aria-label={messages.forecastLlmTitle}
        className="rounded-3xl border border-line bg-paper p-5 shadow-card sm:p-6"
      >
        <h2 className="text-lg font-bold tracking-tight text-ink">
          {messages.forecastLlmTitle}
        </h2>
        <p className="mt-2 text-sm text-muted">{messages.forecastLlmUnavailable}</p>
        <p className="mt-1 text-xs text-muted">
          {messages.forecastLlmAdvisoryNote}
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label={messages.forecastLlmTitle}
      className="rounded-3xl border border-line bg-paper p-5 shadow-card sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight text-ink">
          {messages.forecastLlmTitle}
        </h2>
        <span className="rounded-full border border-mint-200 bg-mint-50 px-3 py-1 text-[11px] font-bold text-mint-800">
          {DIRECTION_LABEL[llm.direction] ?? llm.direction} ·{" "}
          {Number(llm.confidencePct).toLocaleString("fa-IR")}%
        </span>
      </div>
      <p className="mt-3 text-sm leading-7 text-ink-soft">{llm.summaryFa}</p>
      {llm.reasons.length > 0 ? (
        <div className="mt-3">
          <h3 className="text-sm font-bold text-ink">
            {messages.forecastLlmReasons}
          </h3>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-sm text-ink-soft">
            {llm.reasons.map((reason, index) => (
              <li key={index}>{reason}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {llm.risks.length > 0 ? (
        <div className="mt-3">
          <h3 className="text-sm font-bold text-ink">
            {messages.forecastLlmRisks}
          </h3>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-sm text-ink-soft">
            {llm.risks.map((risk, index) => (
              <li key={index}>{risk}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-3 text-[11px] text-muted">
        {messages.forecastLlmAdvisoryNote} ({messages.forecastLlmModel}:{" "}
        {llm.model})
      </p>
    </section>
  );
}
