import type { AnchorHTMLAttributes, ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ForecastResult } from "@/lib/contracts";
import { messages } from "@/lib/messages";
import { ForecastResultView } from "./forecast-result-view";
import resultFixture from "../../../../../contracts/v1/fixtures/forecast-result.valid.json";
import strategyFixture from "../../../../../contracts/v1/fixtures/forecast-result.strategy.json";

vi.mock("@/components/charts/price-chart", () => ({
  PriceChart: () => <div data-testid="price-chart" />,
}));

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

const doneResult = resultFixture as ForecastResult;

describe("ForecastResultView", () => {
  it("renders the v1 result cards, models table, warnings, and chart", async () => {
    render(<ForecastResultView result={doneResult} />);

    expect(
      screen.getByRole("heading", { name: messages.forecastPriceTitle }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(messages.forecastCurrentPrice),
    ).toBeInTheDocument();
    expect(screen.getByText(messages.forecastTargetPrice)).toBeInTheDocument();
    expect(screen.getByText(messages.forecastPriceChange)).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: messages.forecastSignalTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(messages.forecastOperationLong)).toBeInTheDocument();
    expect(screen.getByText(messages.forecastConfidence)).toBeInTheDocument();
    expect(screen.getByText(messages.forecastRiskReward)).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: messages.forecastRiskTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(messages.forecastRiskMedium)).toBeInTheDocument();
    expect(screen.getByText(messages.forecastRiskPerUnit)).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: messages.forecastLevelsTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(messages.forecastSupportLevels)).toBeInTheDocument();
    expect(
      screen.getByText(messages.forecastResistanceLevels),
    ).toBeInTheDocument();
    expect(screen.getByText(messages.forecastPivotLevel)).toBeInTheDocument();

    const table = screen.getByRole("table", {
      name: messages.forecastModelsCaption,
    });

    expect(table).toBeInTheDocument();

    for (const header of [
      messages.forecastModelName,
      messages.forecastModelKind,
      messages.forecastModelMethod,
      messages.forecastModelPrediction,
      messages.forecastModelDirection,
      messages.forecastModelPassed,
      messages.forecastModelIncluded,
    ]) {
      expect(
        screen.getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    expect(screen.getAllByText("ml_technical").length).toBeGreaterThan(0);
    expect(screen.getByText(messages.forecastModelKindTechnical)).toBeInTheDocument();
    expect(screen.getByText(messages.forecastDirectionUp)).toBeInTheDocument();
    expect(screen.getByText(messages.forecastQualityGateTitle)).toBeInTheDocument();
    expect(screen.getByText(messages.forecastQualityGatePolicy + ":")).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: messages.forecastWarningsTitle }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(messages.forecastWarningDataSourceUnknown),
    ).toBeInTheDocument();
    expect(screen.getByText("DATA_SOURCE_UNKNOWN")).toBeInTheDocument();

    expect(await screen.findByTestId("price-chart")).toBeInTheDocument();
  });

  it("shows the empty chart message and dashes when result data is empty", () => {
    const emptyResult: ForecastResult = {
      ...doneResult,
      series: {
        ...doneResult.series,
        candles: [],
        indicators: {
          ema12: [],
          ema26: [],
          bbUpper: [],
          bbLower: [],
        },
      },
      levels: {
        support: [],
        resistance: [],
        pivot: 0,
      },
      signal: {
        ...doneResult.signal,
        takeProfits: [],
      },
    };

    render(<ForecastResultView result={emptyResult} />);

    expect(screen.getByText(messages.forecastChartEmpty)).toBeInTheDocument();
    expect(screen.queryByTestId("price-chart")).not.toBeInTheDocument();
    expect(screen.getAllByText(messages.notAvailable).length).toBeGreaterThan(0);
  });

  it("renders the strategy summary and entry orders", async () => {
    const strategyResult = strategyFixture as ForecastResult;

    render(<ForecastResultView result={strategyResult} />);

    expect(
      screen.getByRole("heading", {
        name: strategyResult.strategy?.name ?? "",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(messages.forecastStrategyCardTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: messages.forecastStrategyEntryOrders }),
    ).toBeInTheDocument();
    expect(await screen.findByTestId("price-chart")).toBeInTheDocument();
  });

  it("renders a minimal valid result with empty chart and strategy arrays absent", async () => {
    const minimalResult: ForecastResult = {
      ...doneResult,
      chart: {},
      strategy: {
        id: "minimal_strategy",
        name: "Minimal Strategy",
        family: "test",
        status: "READY",
        actionability: "OBSERVATION",
        direction: "LONG",
        setupState: "VALIDATED",
      },
    };

    render(<ForecastResultView result={minimalResult} />);

    expect(
      screen.getByRole("heading", { name: "Minimal Strategy" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(messages.forecastStrategyNoOrders),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(messages.notAvailable).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(messages.forecastStrategyNoWarnings),
    ).toBeInTheDocument();
    expect(await screen.findByTestId("price-chart")).toBeInTheDocument();
  });

  it("renders a result with explicit null chart and strategy blocks", async () => {
    const nullBlocksResult: ForecastResult = {
      ...doneResult,
      chart: null,
      strategy: null,
    };

    render(<ForecastResultView result={nullBlocksResult} />);

    expect(
      screen.getByRole("heading", { name: messages.forecastPriceTitle }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(messages.forecastStrategyCardTitle),
    ).not.toBeInTheDocument();
    expect(await screen.findByTestId("price-chart")).toBeInTheDocument();
  });

  it("renders the chart image as the first section and keeps the interactive chart later", async () => {
    render(
      <ForecastResultView
        result={{
          ...doneResult,
          chartImage: {
            mimeType: "image/png",
            imageBase64: "QUJD",
            width: 800,
            height: 400,
          },
        }}
      />,
    );

    const image = screen.getByRole("img", {
      name: messages.forecastChartAriaLabel,
    });

    expect(image).toHaveAttribute("src", "data:image/png;base64,QUJD");
    expect(
      screen.getByRole("heading", { name: messages.forecastChartImageTitle }),
    ).toBeInTheDocument();

    const priceHeading = screen.getByRole("heading", {
      name: messages.forecastPriceTitle,
    });

    expect(
      image.compareDocumentPosition(priceHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(await screen.findByTestId("price-chart")).toBeInTheDocument();
  });

  it("renders signal finder items with per-symbol forecast links", () => {
    render(
      <ForecastResultView
        result={{
          ...doneResult,
          signalFinder: {
            model: "technicalview_no_ai",
            timeframe: "4h",
            items: [
              {
                symbol: "ETHUSDT",
                rank: 1,
                readiness: "ACTIONABLE",
                direction: "long",
                entryPrice: 100600,
                stopLoss: 99000,
                durationMs: 1200,
              },
              {
                symbol: "SOLUSDT",
                rank: 2,
                readiness: "ERROR",
                direction: null,
                entryPrice: null,
                stopLoss: null,
                durationMs: 50,
              },
            ],
          },
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { name: messages.signalFinderResultTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText("ETHUSDT")).toBeInTheDocument();
    expect(screen.getByText("SOLUSDT")).toBeInTheDocument();
    expect(
      screen.getByText(messages.signalFinderReadinessActionable),
    ).toBeInTheDocument();
    expect(
      screen.getByText(messages.signalFinderReadinessError),
    ).toBeInTheDocument();

    const links = screen.getAllByRole("link", {
      name: messages.signalFinderViewForecast,
    });

    expect(links[0]).toHaveAttribute(
      "href",
      "/forecast/new?symbol=ETHUSDT&strategy=technicalview_no_ai",
    );
    expect(links[1]).toHaveAttribute(
      "href",
      "/forecast/new?symbol=SOLUSDT&strategy=technicalview_no_ai",
    );
  });

  it("shows an unknown warning code as-is", () => {
    render(
      <ForecastResultView
        result={{
          ...doneResult,
          warnings: [{ code: "FUTURE_WARNING", message: "future warning" }],
        }}
      />,
    );

    expect(screen.getAllByText("FUTURE_WARNING").length).toBeGreaterThan(0);
    expect(screen.queryByText("future warning")).not.toBeInTheDocument();
  });
});
