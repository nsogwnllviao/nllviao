import type { Metadata } from "next";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.newForecast,
};

export default function NewForecastPage() {
  return (
    <section aria-labelledby="new-forecast-title" className="space-y-3">
      <h1
        id="new-forecast-title"
        className="text-2xl font-bold text-slate-900"
      >
        {messages.newForecast}
      </h1>
      <p className="text-slate-600">{messages.newForecastPlaceholder}</p>
      <p className="text-sm text-slate-500">{messages.placeholderNotice}</p>
    </section>
  );
}
