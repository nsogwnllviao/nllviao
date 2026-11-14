import type { Metadata } from "next";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.forecastResult,
};

export default function ForecastResultPage() {
  return (
    <section aria-labelledby="forecast-result-title" className="space-y-3">
      <h1
        id="forecast-result-title"
        className="text-2xl font-bold text-slate-900"
      >
        {messages.forecastResult}
      </h1>
      <p className="text-slate-600">{messages.forecastResultPlaceholder}</p>
      <p className="text-sm text-slate-500">{messages.placeholderNotice}</p>
    </section>
  );
}
