"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { messages } from "@/lib/messages";
import { useAuth } from "@/providers/auth-provider";

const navigation = [
  {
    href: "/",
    label: messages.dashboard,
    isActive: (pathname: string) => pathname === "/",
  },
  {
    href: "/forecast/new",
    label: messages.newForecast,
    isActive: (pathname: string) => pathname.startsWith("/forecast"),
  },
  {
    href: "/plans",
    label: messages.plans,
    isActive: (pathname: string) => pathname.startsWith("/plans"),
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setIsLoggingOut(true);

    try {
      await logout();
    } catch {
      // The provider clears the local session even when the request fails.
    } finally {
      router.replace("/login");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:right-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-900 focus:shadow"
      >
        {messages.skipToContent}
      </a>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-6">
            <Link
              href="/"
              className="text-lg font-bold text-slate-900 focus-visible:rounded"
            >
              {messages.appTitle}
            </Link>

            <nav
              aria-label={messages.mainNavigation}
              className="flex flex-wrap items-center gap-1"
            >
              {navigation.map((item) => {
                const isActive = item.isActive(pathname);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                      isActive
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span
              aria-label={messages.account}
              dir="ltr"
              title={user?.email}
              className="max-w-56 truncate text-sm text-slate-500"
            >
              {user?.email}
            </span>
            <button
              type="button"
              onClick={() => {
                void handleLogout();
              }}
              disabled={isLoggingOut}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoggingOut ? messages.loggingOut : messages.logout}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8">
        {children}
      </main>
    </div>
  );
}
