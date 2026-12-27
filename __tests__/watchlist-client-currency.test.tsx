import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { SavedAnalysis } from "@/types/analysis";
import { notValuable } from "./unvaluable-test-helpers";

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
  LensRangeLine: ({ range, level }: { range: { low: number; high: number; count: number }; level: string }) => <p data-testid="lens-range">{`${range.low}–${range.high} · ${range.count} · ${level}`}</p>,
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

  it("shows the reliability beside the verdict, closed and open, and none on an analysis saved before", async () => {
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.8, intrinsic });
    const resultJson = JSON.stringify({
      method: "DCF", sector: "Test", currency: "GBP", bear: scenario(70), base: scenario(100), bull: scenario(130),
      run: { samples: [80, 100, 120].map((base) => ({ method: "DCF", bear: base - 10, base, bull: base + 10 })), failedGates: [] },
    });
    stubFetch({ regularMarketPrice: 98, currency: "GBP" });
    const { unmount } = render(<WatchlistClient />);
    await screen.findByText(/^WATCH/);
    expect(screen.queryByText(/reliability|weak signal/)).not.toBeInTheDocument();
    unmount();

    fetchAnalysesMock.mockResolvedValue([{ ...ANALYSIS, resultJson }]);
    render(<WatchlistClient />);
    expect((await screen.findByText("low reliability")).parentElement).toHaveTextContent(/^£98\.00WATCH/);
    fireEvent.click(screen.getByRole("button", { name: "Expand" }));
    expect(screen.getByText("low reliability").parentElement).toHaveTextContent(/^WATCH · \d+% above buy target/);
  });

  it("writes a price under 1 with up to four decimals", async () => {
    stubFetch({ regularMarketPrice: 0.102, currency: "GBP" });
    render(<WatchlistClient />);
    expect(await screen.findByText("£0.102")).toBeInTheDocument();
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

describe("WatchlistClient — the lenses beside the number", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows their range under the table, on the level the table is on", async () => {
    // A lens bought at 64 at the analysis's 20% is worth 80.
    fetchAnalysesMock.mockResolvedValue([{ ...ANALYSIS, reviewFairValueBull: 96, reviewFairValueBase: 64, reviewFairValueBear: 48 }]);
    stubFetch({ regularMarketPrice: 90, currency: "GBP" });
    render(<WatchlistClient />);
    fireEvent.click(await screen.findByRole("button", { name: "Expand" }));

    expect(await screen.findByTestId("lens-range")).toHaveTextContent("80–80 · 1 · intrinsic");
    fireEvent.click(screen.getByRole("button", { name: "Buy Target" }));
    expect(screen.getByTestId("lens-range")).toHaveTextContent("80–80 · 1 · buyTarget");
  });
});

describe("WatchlistClient — a ticker that could not be valued", () => {
  const older = { ...ANALYSIS, id: "old", currency: "EUR", createdAt: "2026-09-01T00:00:00.000Z" };
  afterEach(() => vi.unstubAllGlobals());

  it("shows the badge and no ruler, and never says the ticker was not analysed", async () => {
    fetchAnalysesMock.mockResolvedValue([notValuable({ ticker: "ORNT" }), older]);
    stubFetch({ regularMarketPrice: 70, currency: "EUR" });
    render(<WatchlistClient />);
    expect(await screen.findByText("NOT VALUABLE")).toBeInTheDocument();
    expect(screen.queryByTestId("ruler")).not.toBeInTheDocument();
    expect(screen.queryByText(/^(OVER FV|WATCH|BUY)/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^MoS/)).not.toBeInTheDocument();
    expect(screen.queryByText("Not yet analyzed")).not.toBeInTheDocument();

    await screen.findByText(/70[.,]00/);
    fireEvent.click(screen.getByRole("button", { name: "Expand" }));
    expect(screen.getByText(/the valuations are more than 50% apart/)).toBeInTheDocument();
    // With no ruler the open card still says today's price.
    expect(screen.getByText(/Current price: .*70[.,]00/)).toBeInTheDocument();
    expect(screen.queryByText("Not yet analyzed")).not.toBeInTheDocument();
  });

  it("the form says in words that a fund cannot be watched", async () => {
    fetchAnalysesMock.mockResolvedValue([]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === "POST"
          ? { ok: false, status: 400, json: async () => ({ error: "not a share" }) }
          : { ok: true, json: async () => ({ items: [], settings: { watchlistEmail: null, watchlistEnabled: true } }) }
      )
    );
    render(<WatchlistClient />);
    fireEvent.change(await screen.findByPlaceholderText("AAPL"), { target: { value: "ETFX" } });
    fireEvent.change(screen.getByPlaceholderText("Apple Inc."), { target: { value: "Fondo Inventato" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Add ticker" }));
    expect(await screen.findByText("This instrument is not a company's share: the app does not value it, so it was not added.")).toBeInTheDocument();
    expect(screen.queryByText("not a share")).not.toBeInTheDocument();
  });
});
