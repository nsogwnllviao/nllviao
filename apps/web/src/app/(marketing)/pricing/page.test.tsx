import type { AnchorHTMLAttributes, ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/lib/messages";
import PricingPage from "./page";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
  } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/plans-api", () => ({
  fetchPlansServer: vi.fn().mockResolvedValue([
    {
      id: "free",
      name: "Free",
      monthlyCreditQuota: 2000,
      monthlyJobQuota: 20,
      dailyJobQuota: 5,
      maxCandles: 1000,
      maxConcurrentJobs: 2,
      allowedAnalyses: ["technical"],
      allowedMethods: ["ml"],
      priceToman: 0,
      currency: "IRT",
    },
    {
      id: "trader",
      name: "Trader",
      monthlyCreditQuota: 40000,
      monthlyJobQuota: 10000,
      dailyJobQuota: 1000,
      maxCandles: 5000,
      maxConcurrentJobs: 10,
      allowedAnalyses: ["technical"],
      allowedMethods: ["ml"],
      priceToman: 1830000,
      currency: "IRT",
    },
  ]),
}));

describe("PricingPage", () => {
  it("exposes the plan comparison table as a named keyboard-scrollable region", async () => {
    render(await PricingPage());

    const region = screen.getByRole("region", {
      name: messages.pricingComparisonTableLabel,
    });

    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByText("تریدر").length).toBeGreaterThan(0);
  });
});
