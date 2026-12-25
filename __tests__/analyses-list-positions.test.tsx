import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import type { SavedAnalysis } from "@/types/analysis";
import type { Position } from "@/types/portfolio";

const fetchAnalysesMock = vi.fn();
const fetchPositionsMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/analyses", () => ({
  fetchAnalyses: () => fetchAnalysesMock(),
  deleteAnalysis: vi.fn(),
}));
vi.mock("@/lib/portfolio", () => ({
  fetchPositions: () => fetchPositionsMock(),
}));
vi.mock("@/lib/earnings-client", () => ({
  fetchEarnings: vi.fn(async () => []),
  refreshEarnings: vi.fn(),
}));
// The ruler's zone edges are what the verdict is measured against: expose them.
vi.mock("@/components/report/valuation-ruler", () => ({
  ValuationRuler: ({ buyTargetEdge, fvEdge, price }: { buyTargetEdge: number; fvEdge: number; price?: number }) => (
    <div data-testid="ruler" data-buy-target={buyTargetEdge} data-fv={fvEdge} data-price={price ?? ""} />
  ),
  ComparisonTable: () => null,
  LensRangeLine: ({ range }: { range: { low: number; high: number; count: number } }) => <p data-testid="lens-range">{JSON.stringify(range)}</p>,
}));

import AnalysesList from "@/components/analyses-list";

// Same numbers as the e2e seed's ORNT fixture: MoS 25%, base 135 and three lenses at
// 90/120/105 (worth 120/160/140). The analysis is worth 180; the stub quote price is 150.
const ORNT: SavedAnalysis = {
  id: "an1",
  ticker: "ORNT",
  companyName: "Orient Co",
  reportMd: "",
  mosPercent: 25,
  priceAtAnalysis: 140,
  fairValueBull: 165,
  fairValueBase: 135,
  fairValueBear: 97.5,
  valuationMethod: "DCF",
  reviewMd: "skeptic",
  reviewFairValueBull: 112.5,
  reviewFairValueBase: 90,
  reviewFairValueBear: 60,
  reviewValuationMethod: "DCF",
  optimistCritiqueMd: "optimist",
  optimistFairValueBull: 150,
  optimistFairValueBase: 120,
  optimistFairValueBear: 90,
  optimistValuationMethod: "DCF",
  qualityCritiqueMd: "quality",
  qualityFairValueBull: 135,
  qualityFairValueBase: 105,
  qualityFairValueBear: 75,
  qualityValuationMethod: "DCF",
  createdAt: "2026-10-01T00:00:00.000Z",
};

const lot = (overrides: Partial<Position>): Position => ({
  id: "p",
  ticker: "ORNT",
  companyName: "Orient Co",
  purchasePrice: 140,
  shares: 20,
  currency: "USD",
  purchasedAt: "2025-06-15T00:00:00.000Z",
  createdAt: "2025-06-15T10:00:00.000Z",
  ...overrides,
});

describe("AnalysesList — open lots and verdict basis", () => {
  beforeEach(() => {
    fetchAnalysesMock.mockResolvedValue([ORNT]);
    fetchPositionsMock.mockResolvedValue([
      lot({ id: "open", shares: 20 }),
      lot({ id: "sold", shares: 5, purchasePrice: 150, closedAt: "2026-07-01T00:00:00.000Z", sellPrice: 130 }),
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: 150 }) }))
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("counts only the open lot in the position badge", async () => {
    render(<AnalysesList />);
    // The badge lives in the card's expanded body: open it from the header's toggle.
    fireEvent.click(await screen.findByRole("button", { name: "Expand" }));
    expect(await screen.findByText(/Position: 20 shares @/)).toBeInTheDocument();
    expect(screen.queryByText(/Position: 25 shares/)).not.toBeInTheDocument();
  });

  it("links the ticker to the stock's page from outside the toggle", async () => {
    render(<AnalysesList />);
    const link = await screen.findByRole("link", { name: "ORNT" });

    expect(link).toHaveAttribute("href", "/stocks/ORNT");
    // Inside the toggle button it would be a nested interactive element, and a click on
    // the ticker would expand the card instead of only following the link (the browser
    // suite clicks it for real).
    expect(link.closest("button")).toBeNull();
  });

  it("measures the ruler on the analysis alone, and shows the lenses' range when open", async () => {
    render(<AnalysesList />);
    const ruler = await screen.findByTestId("ruler");
    await waitFor(() => expect(Number(ruler.dataset.buyTarget)).toBeCloseTo(135, 10));
    expect(Number(ruler.dataset.fv)).toBeCloseTo(180, 10);
    expect(screen.queryByTestId("lens-range")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Expand" }));
    expect(JSON.parse((await screen.findByTestId("lens-range")).textContent!)).toEqual({ low: 120, high: 160, count: 3 });
    expect(screen.queryByText(/consensus/i)).not.toBeInTheDocument();
  });
});

describe("AnalysesList — the verdict weighs only a quote in the analysis's currency", () => {
  const quote = (body: Record<string, unknown>) =>
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => body })));
  beforeEach(() => {
    fetchPositionsMock.mockResolvedValue([lot({ id: "open", shares: 20, currency: "GBP" })]);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("a quote in GBp against an analysis in GBP: no verdict, no price dot, no P&L, a note for each", async () => {
    fetchAnalysesMock.mockResolvedValue([{ ...ORNT, currency: "GBP" }]);
    quote({ regularMarketPrice: 15000, currency: "GBp" });
    render(<AnalysesList />);

    expect(await screen.findByText("No verdict: quote and analysis in different currencies")).toBeInTheDocument();
    expect(screen.queryByText(/OVER FV|BUY|WATCH/)).not.toBeInTheDocument();
    expect((await screen.findByTestId("ruler")).dataset.price).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "Expand" }));
    expect(await screen.findByText("No verdict: quote and analysis in different currencies (GBp · GBP)")).toBeInTheDocument();
    expect(screen.getByText("P&L not shown: no live price in the position's currency")).toBeInTheDocument();
  });

  it("the same quote in the analysis's currency gets its verdict and its dot (positive control)", async () => {
    fetchAnalysesMock.mockResolvedValue([{ ...ORNT, currency: "GBP" }]);
    quote({ regularMarketPrice: 150, currency: "GBP" });
    render(<AnalysesList />);

    // 150 against the analysis (buy target 135, intrinsic 180): a verdict is drawn.
    expect(await screen.findByText(/^(OVER FV|WATCH|BUY) [+-]?\d+%$/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("ruler").dataset.price).toBe("150"));
    expect(screen.queryByText(/No verdict/)).not.toBeInTheDocument();
  });
});
