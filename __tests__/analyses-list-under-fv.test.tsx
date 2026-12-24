import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { SavedAnalysis } from "@/types/analysis";

const fetchAnalysesMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/analyses", () => ({
  fetchAnalyses: () => fetchAnalysesMock(),
  deleteAnalysis: vi.fn(),
}));
vi.mock("@/lib/portfolio", () => ({
  fetchPositions: vi.fn(async () => []),
}));
vi.mock("@/lib/earnings-client", () => ({
  fetchEarnings: vi.fn(async () => []),
  refreshEarnings: vi.fn(),
}));
vi.mock("@/components/report/valuation-ruler", () => ({
  ValuationRuler: () => null,
  ComparisonTable: () => null,
}));

import AnalysesList from "@/components/analyses-list";

// Invented figures, margin 20: every ticker buys at 80 and is worth 100.
const analysis = (ticker: string, overrides: Partial<SavedAnalysis> = {}): SavedAnalysis => ({
  id: `an-${ticker}`,
  ticker,
  companyName: `${ticker} Test Co`,
  reportMd: "",
  mosPercent: 20,
  currency: "EUR",
  fairValueBear: 60,
  fairValueBase: 80,
  fairValueBull: 96,
  createdAt: "2026-10-01T00:00:00.000Z",
  ...overrides,
});

const QUOTES: Record<string, { regularMarketPrice: number; currency: string }> = {
  UNDR: { regularMarketPrice: 70, currency: "EUR" }, // under the buy target
  EQAL: { regularMarketPrice: 80, currency: "EUR" }, // exactly on it
  ABOV: { regularMarketPrice: 80.01, currency: "EUR" }, // a cent above
  PNCE: { regularMarketPrice: 70, currency: "USD" }, // under, but in another currency
};

describe("AnalysesList — the Under FV filter keeps what the card calls a buy", () => {
  beforeEach(() => {
    fetchAnalysesMock.mockResolvedValue(Object.keys(QUOTES).map((ticker) => analysis(ticker)));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const ticker = decodeURIComponent(String(url).split("/").pop() ?? "");
        return { ok: true, json: async () => QUOTES[ticker] };
      })
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps a ticker whose price equals its buy target, and drops the ones above or in another currency", async () => {
    render(<AnalysesList />);
    // The card of the ticker on its buy target reads BUY at a distance of 0%.
    expect(await screen.findByText("BUY 0%")).toBeInTheDocument();
    expect(screen.getByText("BUY -13%")).toBeInTheDocument();
    expect(screen.getByText("WATCH +0%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Under FV" }));

    await waitFor(() => expect(screen.queryByRole("link", { name: "ABOV" })).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: "EQAL" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "UNDR" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "PNCE" })).not.toBeInTheDocument();
  });

  it("a base case worth nothing keeps its verdict, without a distance; a quote of 0 gets none", async () => {
    fetchAnalysesMock.mockResolvedValue([
      analysis("ZERO", { fairValueBear: 0, fairValueBase: 0, fairValueBull: 0 }),
      analysis("SUSP"),
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: true,
        // The route answers 400 for a ticker with no price; a 0 that got through is read the same.
        json: async () => ({ regularMarketPrice: String(url).endsWith("ZERO") ? 10 : 0, currency: "EUR" }),
      }))
    );
    render(<AnalysesList />);

    // Exact text: the badge is the verdict alone, with no "+Infinity%" after it.
    expect(await screen.findByText("OVER FV")).toBeInTheDocument();
    expect(screen.queryByText(/^BUY/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Under FV" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "ZERO" })).not.toBeInTheDocument());
    expect(screen.queryByRole("link", { name: "SUSP" })).not.toBeInTheDocument();
  });
});
