import type { Metadata } from "next";
import Link from "next/link";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.register,
};

export default function RegisterPage() {
  return (
    <section aria-labelledby="register-title" className="space-y-3">
      <h1 id="register-title" className="text-2xl font-bold text-slate-900">
        {messages.register}
      </h1>
      <p className="text-slate-600">{messages.registerPlaceholder}</p>
      <p className="text-sm text-slate-500">{messages.placeholderNotice}</p>
      <p className="pt-2 text-sm text-slate-600">
        {messages.haveAccount}{" "}
        <Link
          href="/login"
          className="font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-800"
        >
          {messages.login}
        </Link>
      </p>
    </section>
  );
}
