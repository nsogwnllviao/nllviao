"use client";

import { useState } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { OtpLoginForm } from "@/components/auth/otp-login-form";
import { messages } from "@/lib/messages";

type LoginTab = "password" | "otp";

export function LoginTabs() {
  const [tab, setTab] = useState<LoginTab>("password");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2.5" role="group" aria-label={messages.login}>
        {(
          [
            { value: "password", label: messages.loginTabPassword },
            { value: "otp", label: messages.loginTabOtp },
          ] as const
        ).map((option) => {
          const selected = tab === option.value;

          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setTab(option.value);
              }}
              className={`rounded-xl border px-4 py-3 text-sm font-bold transition-colors ${
                selected
                  ? "border-ink bg-ink text-mint-200"
                  : "border-line bg-white/60 text-ink-soft hover:border-line-strong"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {tab === "password" ? <LoginForm /> : <OtpLoginForm />}
    </div>
  );
}
