import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { SavedAnalysis } from "@/types/analysis";
import { notValuable } from "./unvaluable-test-helpers";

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
  ValuationRuler: () => <div data-testid="ruler" />,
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

  it("shows the reliability beside the verdict, closed and open, and never a weak-signal pill", async () => {
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.8, intrinsic });
    const resultJson = (currency: string) =>
      JSON.stringify({
        method: "DCF", sector: "Test", currency, bear: scenario(75), base: scenario(100), bull: scenario(120),
        run: { samples: [80, 100, 120].map((base) => ({ method: "DCF", bear: base - 10, base, bull: base + 10 })), failedGates: [] },
      });
    // NEWR has its run, OLDR was saved before, PNCE is quoted in another currency. At 98 the
    // price is lost in the cone: until 2026-12-25 every one of them read «weak signal».
    fetchAnalysesMock.mockResolvedValue([analysis("NEWR", { resultJson: resultJson("EUR") }), analysis("OLDR"), analysis("PNCE", { resultJson: resultJson("EUR") })]);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, json: async () => ({ regularMarketPrice: 98, currency: String(url).endsWith("PNCE") ? "USD" : "EUR" }) })));
    render(<AnalysesList />);

    await waitFor(() => expect(screen.getAllByText(/^WATCH/)).toHaveLength(2));
    // The spread and the price lost in the cone: two reasons.
    const badge = screen.getByText("low reliability");
    expect(badge.parentElement).toHaveTextContent(/WATCH \+\d+%low reliability/);
    expect(screen.queryByText(/weak signal/i)).not.toBeInTheDocument();

    for (const button of screen.getAllByRole("button", { name: "Expand" })) fireEvent.click(button);
    expect(screen.getByText("low reliability").parentElement).toHaveTextContent(/^WATCH · \d+% above buy target/);
  });

  it("writes the evolution and the older saves to three figures", async () => {
    // Worth 160.4 then 100.
    fetchAnalysesMock.mockResolvedValue([analysis("EVOL"), analysis("EVOL", { id: "older", fairValueBear: 100.3, fairValueBase: 128.32, fairValueBull: 150.7, createdAt: "2026-09-01T00:00:00.000Z" })]);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    render(<AnalysesList />);
    fireEvent.click(await screen.findByRole("button", { name: "Expand" }));
    expect(screen.getByText((_, el) => el?.tagName === "SPAN" && /^160 → 100/.test(el.textContent ?? ""))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /1 older analysis/ }));
    for (const text of ["Bear 100", "Base 128", "Bull 151"]) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("writes a price under 1 with up to four decimals", async () => {
    fetchAnalysesMock.mockResolvedValue([analysis("PENY")]);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: 0.102, currency: "EUR" }) })));
    render(<AnalysesList />);
    expect(await screen.findByText(/0[.,]102/)).toBeInTheDocument();
  });
});

describe("AnalysesList — a ticker that could not be valued", () => {
  const nv = (overrides: Partial<SavedAnalysis> = {}) => notValuable({ ticker: "UNDR", companyName: "UNDR Test Co", ...overrides });
  const older = analysis("UNDR", { id: "old", createdAt: "2026-09-01T00:00:00.000Z" });
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: 70, currency: "EUR" }) })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the badge with its reasons, and nothing of an older verdict; the filter leaves it out", async () => {
    fetchAnalysesMock.mockResolvedValue([nv(), older]);
    render(<AnalysesList />);
    const badge = await screen.findByText("NOT VALUABLE");
    expect(badge).toHaveAttribute("title", "the valuations are more than 50% apart");
    await screen.findByText(/70[.,]00/);
    expect(screen.queryByText(/^(BUY|WATCH|OVER FV)/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("ruler")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Expand" }));
    expect(screen.getByText(/the valuations are more than 50% apart/)).toBeInTheDocument();
    // With no ruler the open card still says today's price.
    expect(screen.getByText(/Current price: .*70[.,]00/)).toBeInTheDocument();
    expect(screen.queryByText("No valuation data for this analysis.")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Under FV" }));
    await waitFor(() => expect(screen.queryByText("NOT VALUABLE")).not.toBeInTheDocument());
  });

  it("an older one in the history has the badge in place of three dashes", async () => {
    fetchAnalysesMock.mockResolvedValue([analysis("UNDR", { createdAt: "2026-11-01T00:00:00.000Z" }), nv()]);
    render(<AnalysesList />);
    fireEvent.click(await screen.findByRole("button", { name: "Expand" }));
    expect(screen.queryByText("NOT VALUABLE")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /1 older/ }));
    expect(screen.getByText("NOT VALUABLE")).toBeInTheDocument();
    expect(screen.queryByText(/—$/)).not.toBeInTheDocument();
  });
});
