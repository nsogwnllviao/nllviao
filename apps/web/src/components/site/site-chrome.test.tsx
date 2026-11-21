import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

const mocks = vi.hoisted(() => ({
  pathname: "/home",
  replace: vi.fn(),
  logout: vi.fn(),
  user: null as
    | null
    | {
        id: string;
        email: string;
        displayName: string | null;
        role: string;
        emailVerifiedAt: string | null;
        createdAt: string;
      },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ replace: mocks.replace }),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({ user: mocks.user, logout: mocks.logout }),
}));

beforeEach(() => {
  mocks.pathname = "/home";
  mocks.user = null;
  mocks.replace.mockReset();
  mocks.logout.mockReset();
  mocks.logout.mockResolvedValue(undefined);
});

describe("SiteHeader", () => {
  it("renders brand and navigation links", () => {
    render(<SiteHeader />);
    expect(screen.getByText("سیگنالو")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "بلاگ" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ثبت‌نام" })).toBeInTheDocument();
  });

  it("marks active nav link", () => {
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: "خانه" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("SiteFooter", () => {
  it("renders footer sections", () => {
    render(<SiteFooter />);
    expect(screen.getByText("شرایط استفاده")).toBeInTheDocument();
    expect(screen.getByText("حریم خصوصی")).toBeInTheDocument();
  });
});
