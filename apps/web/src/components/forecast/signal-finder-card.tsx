"use client";

import { messages } from "@/lib/messages";
import type { ForecastResult } from "@/lib/contracts";
import { formatNumber } from "@/lib/format";

function formatValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return messages.notAvailable;
  }

  return formatNumber(value);
}

export function SignalFinderCard({ result }: { result: ForecastResult }) {
  const signals = result.strategy?.signals ?? [];

  return (
    <section
      aria-labelledby="signal-finder-title"
      className="overflow-hidden rounded-3xl border border-line bg-paper p-5 shadow-card sm:p-6"
    >
      <h2
        id="signal-finder-title"
        className="text-lg font-bold tracking-tight text-ink"
      >
        {messages.signalFinderTitle}
      </h2>
      {signals.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{messages.signalFinderEmpty}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[36rem] border-collapse text-start text-body">
            <caption className="sr-only">
              {messages.signalFinderCaption}
            </caption>
            <thead>
              <tr className="border-b border-line text-caption text-muted">
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderRank}
                </th>
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderSymbol}
                </th>
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderTimeframe}
                </th>
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderDirection}
                </th>
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderStatus}
                </th>
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderEntry}
                </th>
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderTakeProfit}
                </th>
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderStopLoss}
                </th>
                <th scope="col" className="px-2 py-2 font-bold">
                  {messages.signalFinderVolatilityRank}
                </th>
              </tr>
            </thead>
            <tbody>
              {signals.map((signal) => (
                <tr
                  key={`${signal.rank}-${signal.symbol}-${signal.timeframe}`}
                  className="border-b border-line/60 last:border-0"
                >
                  <td className="px-2 py-2 tabular-nums">
                    {formatNumber(signal.rank)}
                  </td>
                  <td className="px-2 py-2 font-bold text-ink" dir="ltr">
                    {signal.symbol}
                  </td>
                  <td className="px-2 py-2" dir="ltr">
                    {signal.timeframe}
                  </td>
                  <td className="px-2 py-2">{signal.direction}</td>
                  <td className="px-2 py-2">{signal.status}</td>
                  <td className="px-2 py-2 tabular-nums" dir="ltr">
                    {formatValue(signal.entry)}
                  </td>
                  <td className="px-2 py-2 tabular-nums" dir="ltr">
                    {formatValue(signal.takeProfit)}
                  </td>
                  <td className="px-2 py-2 tabular-nums" dir="ltr">
                    {formatValue(signal.stopLoss)}
                  </td>
                  <td className="px-2 py-2 tabular-nums" dir="ltr">
                    {formatValue(signal.volatilityRank)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
