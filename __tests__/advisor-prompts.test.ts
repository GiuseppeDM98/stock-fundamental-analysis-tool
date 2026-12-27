import { describe, it, expect } from "vitest";
import { buildAdvisorSystemPrompt } from "@/lib/ai/advisor-prompts";
import { buildTickerSummary } from "@/lib/stocks/ticker-summary";
import type { SavedAnalysis } from "@/types/analysis";

// Round, invented figures: buy targets 60/80/100 at MoS 20%, a Skeptic at 44/64/84.
function analysis(ticker: string, overrides: Partial<SavedAnalysis> = {}): SavedAnalysis {
  return {
    id: `id-${ticker}`,
    ticker,
    companyName: `${ticker} Co`,
    reportMd: "",
    mosPercent: 20,
    currency: "USD",
    valuationMethod: "DCF",
    fairValueBear: 60,
    fairValueBase: 80,
    fairValueBull: 100,
    createdAt: "2026-03-01T00:00:00.000Z",
    ...overrides,
  };
}

const summary = (ticker: string, analyses: SavedAnalysis[]) =>
  buildTickerSummary({
    ticker,
    analyses,
    price: 85,
    currency: "USD",
    positions: [],
    positionCurrency: null,
    onWatchlist: true,
    earnings: null,
    dividendsReceivedEur: null,
  });

const context = (summaries: ReturnType<typeof summary>[]) => ({
  positions: [],
  summaries,
  livePrices: [],
  currentDate: "March 2, 2026",
  language: "English",
});

/** The lines of the summaries block: what sits between its heading and the reading note. */
function summaryLines(prompt: string): string[] {
  const block = prompt.split("TICKER SUMMARIES (deterministic, from saved analyses):\n")[1].split("\nHow to read a line:")[0];
  return block.split("\n");
}

describe("buildAdvisorSystemPrompt — ticker summaries", () => {
  it("should write a price under 1 the same in the live prices, the positions and the summaries", () => {
    const prompt = buildAdvisorSystemPrompt({
      ...context([]),
      livePrices: [{ ticker: "PENY", price: 0.102, currency: "EUR" }],
      positions: [{ ticker: "PENY", companyName: "Penny Test Co", shares: 10, purchasePrice: 0.0985, currency: "EUR" }],
    });
    expect(prompt).toContain("- PENY: 0.102 EUR");
    expect(prompt).toContain("10 shares @ 0.0985 EUR");
  });

  it("should tell the model what a reliability is worth, and never to lean on a low one in silence", () => {
    const prompt = buildAdvisorSystemPrompt(context([]));
    expect(prompt).toContain("Never recommend buying or adding on a verdict whose reliability is low without saying so and naming the reasons");
    expect(prompt).not.toContain("signal low");
    // Every word a line can carry is explained.
    for (const word of ["samples spread", "methods differ", "cross-check far", "lens outside", "gate failed", "weak signal"]) expect(prompt).toContain(`${word}`);
  });

  it("should render one line per ticker, with the lens, the verdict and the watchlist mark", () => {
    const withLens = analysis("AAA", { reviewFairValueBear: 44, reviewFairValueBase: 64, reviewFairValueBull: 84 });
    const older = analysis("AAA", { id: "older", createdAt: "2026-01-01T00:00:00.000Z" });

    const prompt = buildAdvisorSystemPrompt(context([summary("AAA", [withLens, older]), summary("BBB", [analysis("BBB")])]));

    const lines = summaryLines(prompt);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^- AAA \[DCF, 2 analyses, /);
    expect(lines[0]).toContain(" · lens 80.0 (1) · verdict WATCH · ");
    expect(lines[0]).not.toContain("signal");
    expect(lines[0]).toContain("on watchlist");
    expect(prompt).not.toContain("watchlist target");
    // No lens ran on BBB: none is named.
    expect(lines[1]).toMatch(/^- BBB \[DCF, 1 analysis, /);
    // 85 between its own buy target (80) and fair value (100).
    expect(lines[1]).toContain("verdict WATCH · ");
    expect(lines[1]).not.toMatch(/lens/);
    // The model is told what the range is worth.
    expect(prompt).toContain("never part of the verdict");
    expect(prompt).toContain("one figure when they agree, or when a single lens ran");
    expect(prompt).not.toContain("consensus");
  });

  it("should say there is no saved analysis when there is no summary", () => {
    const prompt = buildAdvisorSystemPrompt(context([]));

    expect(summaryLines(prompt)).toEqual(["  (no saved analyses yet)"]);
  });

  it("should carry no report text and no raw per-analysis history", () => {
    const prompt = buildAdvisorSystemPrompt(context([summary("AAA", [analysis("AAA", { reportMd: "decoy-report-body" })])]));

    expect(prompt).not.toContain("decoy-report-body");
    expect(prompt).not.toContain("PREVIOUSLY SAVED DEEP VALUE ANALYSES");
    expect(prompt).not.toContain("price at analysis");
  });
});

describe("buildAdvisorSystemPrompt — what it may not conclude from", () => {
  const prompt = buildAdvisorSystemPrompt(context([]));

  it("explains the reason of thin data", () => {
    expect(prompt).toContain("weak data (a statement with no opened source, a multiple with under three years of history, or a check that could not be made for a missing figure)");
  });

  it("forbids an opinion on an analysis that could not value the stock", () => {
    expect(prompt).toContain('A line that reads "not valuable" is an analysis that ran and could not reach a value: never give a buy or a sell opinion on it; say it has to be redone when its reasons change.');
    expect(prompt).toContain("A line without a verdict has no comparable live price, or is not valuable.");
  });
});
