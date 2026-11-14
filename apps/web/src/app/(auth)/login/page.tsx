import type { Metadata } from "next";
import Link from "next/link";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.login,
};

export default function LoginPage() {
  return (
    <section aria-labelledby="login-title" className="space-y-3">
      <h1 id="login-title" className="text-2xl font-bold text-slate-900">
        {messages.login}
      </h1>
      <p className="text-slate-600">{messages.loginPlaceholder}</p>
      <p className="text-sm text-slate-500">{messages.placeholderNotice}</p>
      <p className="pt-2 text-sm text-slate-600">
        {messages.noAccount}{" "}
        <Link
          href="/register"
          className="font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-800"
        >
          {messages.register}
        </Link>
      </p>
    </section>
  );
}
