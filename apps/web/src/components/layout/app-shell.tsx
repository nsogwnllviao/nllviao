"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BrandLink } from "@/components/brand/brand-mark";
import { LogOutIcon } from "@/components/ui/icons";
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

  const avatarLabel = user?.email.trim().charAt(0).toUpperCase() || "S";

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:start-3 focus:z-50 focus:rounded-xl focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-paper focus:shadow-lg"
      >
        {messages.skipToContent}
      </a>

      <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <BrandLink />

            <nav
              aria-label={messages.mainNavigation}
              className="order-4 flex w-full items-center gap-1 overflow-x-auto pb-1 md:order-none md:w-auto md:overflow-visible md:pb-0"
            >
              {navigation.map((item) => {
                const isActive = item.isActive(pathname);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors duration-200 ${
                      isActive
                        ? "bg-ink text-paper shadow-[0_10px_24px_-14px_rgba(20,24,21,0.9)]"
                        : "text-muted hover:bg-ink/5 hover:text-ink"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        isActive ? "bg-mint-400" : "bg-transparent"
                      }`}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="ms-auto flex items-center gap-2">
              <span className="flex items-center gap-2 rounded-full border border-line bg-paper/80 p-1 sm:py-1 sm:pe-3 sm:ps-1">
                <span
                  aria-hidden="true"
                  className="grid h-7 w-7 place-items-center rounded-full bg-mint-100 text-[11px] font-black uppercase text-mint-900"
                >
                  {avatarLabel}
                </span>
                <span
                  aria-label={messages.account}
                  dir="ltr"
                  title={user?.email}
                  className="hidden max-w-44 truncate text-xs font-medium text-muted sm:inline"
                >
                  {user?.email}
                </span>
              </span>

              <button
                type="button"
                onClick={() => {
                  void handleLogout();
                }}
                disabled={isLoggingOut}
                className="btn-secondary gap-1.5 px-3 py-2 text-xs"
              >
                <LogOutIcon className="h-4 w-4 -scale-x-100" />
                {isLoggingOut ? messages.loggingOut : messages.logout}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="animate-rise relative mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12"
      >
        {children}
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
        <div className="flex flex-col gap-2 border-t border-line pt-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-mint-500"
            />
            {messages.appDescription}
          </p>
          <p
            dir="ltr"
            className="text-[10px] font-bold uppercase tracking-[0.32em] text-muted"
          >
            Signalo
          </p>
        </div>
      </footer>
    </div>
  );
}
