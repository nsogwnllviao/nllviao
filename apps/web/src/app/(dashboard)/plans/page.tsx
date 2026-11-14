import type { Metadata } from "next";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.plans,
};

export default function PlansPage() {
  return (
    <section aria-labelledby="plans-title" className="space-y-3">
      <h1 id="plans-title" className="text-2xl font-bold text-slate-900">
        {messages.plans}
      </h1>
      <p className="text-slate-600">{messages.plansPlaceholder}</p>
      <p className="text-sm text-slate-500">{messages.placeholderNotice}</p>
    </section>
  );
}
