import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.login,
};

export default function LoginPage() {
  return (
    <section aria-labelledby="login-title" className="space-y-5">
      <h1 id="login-title" className="text-2xl font-bold text-slate-900">
        {messages.login}
      </h1>

      <LoginForm />

      <p className="text-sm text-slate-600">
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
