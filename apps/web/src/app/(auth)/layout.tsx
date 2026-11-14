import Link from "next/link";
import type { ReactNode } from "react";
import { messages } from "@/lib/messages";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link
          href="/"
          className="mb-6 inline-block text-lg font-bold text-slate-900 focus-visible:rounded"
        >
          {messages.appTitle}
        </Link>
        {children}
      </div>
    </main>
  );
}
