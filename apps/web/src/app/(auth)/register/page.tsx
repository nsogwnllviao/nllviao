import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/components/auth/register-form";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.register,
};

export default function RegisterPage() {
  return (
    <section aria-labelledby="register-title" className="space-y-5">
      <h1 id="register-title" className="text-2xl font-bold text-slate-900">
        {messages.register}
      </h1>

      <RegisterForm />

      <p className="text-sm text-slate-600">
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
