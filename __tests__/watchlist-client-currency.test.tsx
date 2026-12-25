import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { SavedAnalysis } from "@/types/analysis";

const fetchAnalysesMock = vi.fn();

vi.mock("@/lib/analyses", () => ({
  fetchAnalyses: () => fetchAnalysesMock(),
}));
vi.mock("@/lib/earnings-client", () => ({
  fetchEarnings: vi.fn(async () => []),
  refreshEarnings: vi.fn(),
}));
// The price dot is what the verdict weighs: expose it.
vi.mock("@/components/report/valuation-ruler", () => ({
  ValuationRuler: ({ price }: { price?: number }) => <div data-testid="ruler" data-price={price ?? ""} />,
  ComparisonTable: () => null,
}));

import WatchlistClient from "@/components/watchlist-client";

// Round, invented figures: base 100 bought at 80, after the analysis's 20%.
const ANALYSIS = {
  id: "an1",
  ticker: "ORNT",
  companyName: "Orient Co",
  reportMd: "",
  mosPercent: 20,
  priceAtAnalysis: 90,
  fairValueBull: 104,
  fairValueBase: 80,
  fairValueBear: 56,
  valuationMethod: "DCF",
  currency: "GBP",
  createdAt: "2026-10-01T00:00:00.000Z",
} as SavedAnalysis;

function stubFetch(quote: { regularMarketPrice: number; currency: string }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url === "/api/watchlist"
          ? {
              items: [{ id: "w1", ticker: "ORNT", companyName: "Orient Co", mosPercent: 0.1, notes: null, addedAt: "2026-10-01T00:00:00.000Z" }],
              settings: { watchlistEmail: null, watchlistEnabled: true },
            }
          : quote,
    }))
  );
}

describe("WatchlistClient — the verdict weighs only a quote in the analysis's currency", () => {
  beforeEach(() => {
    fetchAnalysesMock.mockResolvedValue([ANALYSIS]);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("a quote in GBp against an analysis in GBP: no verdict, no price dot, and a note", async () => {
    // 7000 pence is 70 pounds — under the buy target, but only once converted, which the
    // app never does.
    stubFetch({ regularMarketPrice: 7000, currency: "GBp" });
    render(<WatchlistClient />);

    expect(await screen.findByText("No verdict: quote and analysis in different currencies")).toBeInTheDocument();
    expect(screen.queryByText(/^(OVER FV|WATCH|BUY) [+-]?\d+%$/)).not.toBeInTheDocument();
    expect(screen.getByTestId("ruler").dataset.price).toBe("");
  });

  it("the same price in the analysis's currency gets its verdict and its dot (positive control)", async () => {
    stubFetch({ regularMarketPrice: 70, currency: "GBP" });
    render(<WatchlistClient />);

    expect(await screen.findByText(/^BUY -\d+%$/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("ruler").dataset.price).toBe("70"));
    expect(screen.queryByText(/No verdict/)).not.toBeInTheDocument();
  });

  it("the verdict and the badge read the analysis's margin, never one left on the watchlist row", async () => {
    // Bought at 80, so 88 is a watch, 10% above. On the 10% an old row may still carry the
    // buy target would be 90, and 88 a buy.
    stubFetch({ regularMarketPrice: 88, currency: "GBP" });
    render(<WatchlistClient />);

    expect(await screen.findByText("WATCH +10%")).toBeInTheDocument();
    expect(screen.getByText("MoS −20%")).toBeInTheDocument();
    expect(screen.queryByText("MoS −10%")).not.toBeInTheDocument();
  });

  it("a ticker never analysed shows no margin", async () => {
    fetchAnalysesMock.mockResolvedValue([]);
    stubFetch({ regularMarketPrice: 88, currency: "GBP" });
    render(<WatchlistClient />);

    expect(await screen.findByText("Not yet analyzed")).toBeInTheDocument();
    expect(screen.queryByText(/MoS/)).not.toBeInTheDocument();
  });

  it("adds and edits a row without a margin: no field for it, and none in the request", async () => {
    stubFetch({ regularMarketPrice: 88, currency: "GBP" });
    const { container } = render(<WatchlistClient />);
    await screen.findByText("WATCH +10%");
    const bodyOf = (method: string) => {
      const call = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === method);
      return call && JSON.parse(call[1]!.body as string);
    };

    fireEvent.change(screen.getByPlaceholderText("AAPL"), { target: { value: "QKKA" } });
    fireEvent.change(screen.getByPlaceholderText("Apple Inc."), { target: { value: "Quokka Co" } });
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(bodyOf("POST")).toEqual({ ticker: "QKKA", companyName: "Quokka Co" }));

    fireEvent.click(screen.getByLabelText("Expand"));
    fireEvent.click(screen.getByText("Edit"));
    expect(container.querySelector('input[type="range"]')).toBeNull();
    fireEvent.change(screen.getAllByPlaceholderText("Notes").at(-1)!, { target: { value: "nota" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() => expect(bodyOf("PATCH")).toEqual({ notes: "nota" }));
  });

  it("a base case worth nothing keeps its verdict, without a distance", async () => {
    fetchAnalysesMock.mockResolvedValue([{ ...ANALYSIS, fairValueBull: 0, fairValueBase: 0, fairValueBear: 0 }]);
    stubFetch({ regularMarketPrice: 88, currency: "GBP" });
    render(<WatchlistClient />);

    expect(await screen.findByText("OVER FV")).toBeInTheDocument();
  });
});
