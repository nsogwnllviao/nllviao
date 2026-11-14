import type { Metadata } from "next";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.dashboard,
};

export default function DashboardPage() {
  return (
    <section aria-labelledby="dashboard-title" className="space-y-3">
      <h1 id="dashboard-title" className="text-2xl font-bold text-slate-900">
        {messages.dashboard}
      </h1>
      <p className="text-slate-600">{messages.dashboardPlaceholder}</p>
      <p className="text-sm text-slate-500">{messages.placeholderNotice}</p>
    </section>
  );
}
