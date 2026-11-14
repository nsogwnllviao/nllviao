import type { Metadata } from "next";
import { ForecastForm } from "@/components/forecast/forecast-form";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.newForecast,
};

export default function NewForecastPage() {
  return (
    <section aria-labelledby="new-forecast-title" className="space-y-6">
      <div className="space-y-2">
        <h1
          id="new-forecast-title"
          className="text-2xl font-bold text-slate-900"
        >
          {messages.newForecast}
        </h1>
        <p className="text-slate-600">{messages.forecastPageDescription}</p>
      </div>
      <ForecastForm />
    </section>
  );
}
