import type { Metadata } from "next";
import { DashboardContent } from "@/components/dashboard/dashboard-content";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.dashboard,
};

export default function DashboardPage() {
  return (
    <section aria-labelledby="dashboard-title" className="space-y-6">
      <h1 id="dashboard-title" className="text-2xl font-bold text-slate-900">
        {messages.dashboard}
      </h1>
      <DashboardContent />
    </section>
  );
}
