import { describe, it, expect } from "vitest";
import { buildTickerSummary, formatTickerSummaryForPrompt, type TickerSummaryInput } from "@/lib/stocks/ticker-summary";
import { verdictBasis } from "@/lib/report/latest-analysis";
import type { SavedAnalysis } from "@/types/analysis";
import { notValuable } from "./unvaluable-test-helpers";

function makeAnalysis(overrides: Partial<SavedAnalysis>): SavedAnalysis {
  return {
    id: "id",
    ticker: "TEST",
    companyName: "Test Co",
    reportMd: "",
    mosPercent: 20,
    currency: "USD",
    valuationMethod: "DCF",
    createdAt: "2026-03-01T00:00:00.000Z",
    ...overrides,
  };
}

// Round, invented figures. Buy targets 60/80/100 at MoS 20% are fair values 75/100/125; the
// Skeptic's 44/64/84 are 55/80/105.
const VALUED = { fairValueBear: 60, fairValueBase: 80, fairValueBull: 100 };
const SKEPTIC = { reviewFairValueBear: 44, reviewFairValueBase: 64, reviewFairValueBull: 84 };

const newest = makeAnalysis({ id: "new", ...VALUED, ...SKEPTIC });
const older = makeAnalysis({ id: "old", fairValueBear: 48, fairValueBase: 64, fairValueBull: 80, createdAt: "2026-01-01T00:00:00.000Z" });

function input(overrides: Partial<TickerSummaryInput>): TickerSummaryInput {
  return {
    ticker: "TEST",
    analyses: [newest, older],
    price: 85,
    currency: "USD",
    positions: [],
    positionCurrency: null,
    onWatchlist: false,
    earnings: null,
    dividendsReceivedEur: null,
    ...overrides,
  };
}

describe("buildTickerSummary", () => {
  it("should read the verdict on the analysis alone, the lens beside it and one evolution step from two analyses", () => {
    const s = buildTickerSummary(input({}));

    expect(s.latest?.id).toBe("new");
    expect(s.analysisCount).toBe(2);
    expect(s.intrinsic).toEqual({ bear: 75, base: 100, bull: 125 });
    expect(s.lensRange).toEqual({ low: 80, high: 80, count: 1 });
    expect(s.analysts.map((a) => a.angle)).toEqual(["skeptic"]);
    expect(s.basis).toEqual({ buyTargetBase: 80, intrinsicBase: 100, source: "analysis" });
    // 85 sits between the analysis's buy target (80) and its fair value (100).
    expect(s.verdict).toBe("watch");
    expect(s.distanceToBuyTargetPct).toBeCloseTo(6.25, 10);
    // Edge |100 − 85| / 85 against the cone (125 − 75) / 100: about a third.
    expect(s.signal).toBe("moderate");
    expect(s.evolution).toHaveLength(1);
    expect(s.evolution[0].base).toMatchObject({ prev: 80, curr: 100 });
  });

  it("should give the range of three lenses, and one line that keeps them out of the verdict", () => {
    const lenses = {
      reviewFairValueBear: 44, reviewFairValueBase: 64, reviewFairValueBull: 84,
      optimistFairValueBear: 80, optimistFairValueBase: 112, optimistFairValueBull: 140,
      qualityFairValueBear: 60, qualityFairValueBase: 88, qualityFairValueBull: 100,
    };
    // Buy targets 64 / 112 / 88 are worth 80 / 140 / 110. A mean would call 85 a buy.
    const s = buildTickerSummary(input({ analyses: [makeAnalysis({ ...VALUED, ...lenses })] }));

    expect(s.lensRange).toEqual({ low: 80, high: 140, count: 3 });
    const line = formatTickerSummaryForPrompt(s);
    expect(line).toContain(" · lenses 80.0–140 (3) · verdict WATCH · ");
    expect(line).not.toContain("consensus");
  });

  it("should call the valuation stale when a report came out after the analysis it reads, not after the newest save", () => {
    const blank = makeAnalysis({ id: "blank", createdAt: "2026-07-01T00:00:00.000Z" });
    const reported = (date: string) => ({ nextEarningsDate: date, confidence: "confirmed" as const, fetchedAt: "2026-01-01T00:00:00.000Z" });

    // The valued analysis is of March 1: a report of June 1 came after it, though before the blank save of July.
    expect(buildTickerSummary(input({ analyses: [blank, newest, older], earnings: reported("2026-06-01T00:00:00.000Z") })).staleForEarnings).toBe(true);
    expect(buildTickerSummary(input({ earnings: reported("2026-02-01T00:00:00.000Z") })).staleForEarnings).toBe(false);
    expect(buildTickerSummary(input({ earnings: null })).staleForEarnings).toBe(false);
    expect(buildTickerSummary(input({ analyses: [], earnings: reported("2026-06-01T00:00:00.000Z") })).staleForEarnings).toBe(false);
  });

  it("should take the newest analysis WITH fair values when the newest save has none", () => {
    const noValues = makeAnalysis({ id: "blank", createdAt: "2026-04-01T00:00:00.000Z" });

    const s = buildTickerSummary(input({ analyses: [noValues, newest, older] }));

    expect(s.latest?.id).toBe("new");
    expect(s.analysisCount).toBe(3);
    expect(s.evolution).toHaveLength(1);
  });

  it("should drop an unfinished run before any count, even when it is the newest and carries values", () => {
    const noValues = makeAnalysis({ id: "blank", createdAt: "2026-04-01T00:00:00.000Z" });
    const failed = makeAnalysis({ id: "failed", runStatus: "failed", fairValueBear: 90, fairValueBase: 120, fairValueBull: 150, createdAt: "2026-05-01T00:00:00.000Z" });

    const s = buildTickerSummary(input({ analyses: [failed, noValues, newest, older] }));

    expect(s.latest?.id).toBe("new");
    expect(s.analysisCount).toBe(3);
    expect(s.evolution).toHaveLength(1);
  });

  it("should give no verdict, distance or signal without a price", () => {
    const s = buildTickerSummary(input({ price: null, currency: null }));

    expect(s.verdict).toBeNull();
    expect(s.distanceToBuyTargetPct).toBeNull();
    expect(s.signal).toBeNull();
    expect(s.currencyMismatch).toBe(false);
  });

  it("should give no verdict, distance or signal on a price of 0, which no quote carries any more", () => {
    const s = buildTickerSummary(input({ price: 0 }));

    expect(s.verdict).toBeNull();
    expect(s.distanceToBuyTargetPct).toBeNull();
    expect(s.signal).toBeNull();
    expect(s.currencyMismatch).toBe(false);
  });

  it("should give no verdict on a quote in another currency than the analysis, and say so", () => {
    const s = buildTickerSummary(input({ currency: "GBp" }));

    expect(s.verdict).toBeNull();
    expect(s.signal).toBeNull();
    expect(s.currencyMismatch).toBe(true);
    expect(formatTickerSummaryForPrompt(s)).toContain("price 85.00 GBp (analysis in USD: no verdict)");
  });

  it("should say the ticker is on the watchlist, with no buy target of its own", () => {
    const line = formatTickerSummaryForPrompt(buildTickerSummary(input({ onWatchlist: true })));

    expect(line).toContain(" · on watchlist");
    expect(line).not.toContain("watchlist target");
    expect(formatTickerSummaryForPrompt(buildTickerSummary(input({})))).not.toContain("watchlist");
  });

  it("should report the holding's P&L as a percentage", () => {
    const s = buildTickerSummary(input({ positions: [{ shares: 10, purchasePrice: 50 }], positionCurrency: "USD" }));

    expect(s.holding).toEqual({ totalShares: 10, weightedAvgCost: 50, pnlPct: 70 });
  });

  it("should give no P&L when the lots are in another currency than the quote", () => {
    const s = buildTickerSummary(input({ positions: [{ shares: 10, purchasePrice: 50 }], positionCurrency: "EUR" }));

    expect(s.holding).toEqual({ totalShares: 10, weightedAvgCost: 50, pnlPct: null });
  });
});

describe("formatTickerSummaryForPrompt", () => {
  it("should write one line with every part when everything is known", () => {
    const s = buildTickerSummary(
      input({
        positions: [{ shares: 10, purchasePrice: 50 }],
        positionCurrency: "USD",
        onWatchlist: true,
        earnings: { nextEarningsDate: "2099-01-15T00:00:00.000Z", confidence: "confirmed", fetchedAt: "2026-03-02T00:00:00.000Z" },
      })
    );

    const line = formatTickerSummaryForPrompt(s);

    expect(line).not.toContain("\n");
    expect(line).toBe(
      `- TEST [DCF, 2 analyses, saved Mar 1, 2026] intrinsic bear/base/bull 75.0/100/125 · buy target (−20%) 60.0/80.0/100 · lens 80.0 (1) · verdict WATCH · price 85.00 USD · next earnings 2099-01-15 (confirmed) · on watchlist · held 10 sh @ 50.00 (+70.0%)`
    );
  });

  it("should name the reliability and its reasons after the verdict, and only beside one", () => {
    // Samples 70 to 130 around 100 (60% apart), a cross-check 30% away, by one method; at
    // 60 the price is far from the base for this cone.
    const sample = (base: number) => ({ method: "DCF", bear: base - 10, base, bull: base + 10 });
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.8, intrinsic });
    const withRun = (bases: number[], crossCheck: number) =>
      makeAnalysis({
        ...VALUED,
        resultJson: JSON.stringify({
          method: "DCF", sector: "Test", currency: "USD",
          bear: scenario(75), base: scenario(100), bull: scenario(125),
          crossCheck: { method: "DDM", intrinsicPerShare: crossCheck, reconciliation: "x" },
          run: { samples: bases.map(sample), failedGates: [] },
        }),
      });
    const lineOf = (a: SavedAnalysis, price: number | null) => formatTickerSummaryForPrompt(buildTickerSummary(input({ analyses: [a], price, currency: price == null ? null : "USD" })));

    expect(lineOf(withRun([70, 100, 130], 130), 60)).toContain("verdict BUY · reliability low (samples spread, cross-check far) · price 60.00 USD");
    expect(lineOf(withRun([98, 100, 102], 110), 60)).toContain("verdict BUY · reliability high · price");
    // The price lost in the cone is a reason; no other word says «signal».
    expect(lineOf(withRun([98, 100, 102], 110), 98)).toContain("reliability medium (weak signal)");
    expect(lineOf(withRun([70, 100, 130], 130), null)).not.toContain("reliability");
    expect(buildTickerSummary(input({ analyses: [withRun([70, 100, 130], 130)], price: null, currency: null })).reliability).toBeNull();
    // Saved before the measure existed.
    expect(lineOf(newest, 60)).not.toContain("reliability");
  });

  it("should write a price and a cost under 1 with up to four decimals", () => {
    const line = formatTickerSummaryForPrompt(buildTickerSummary(input({ price: 0.102, positions: [{ shares: 10, purchasePrice: 0.0985 }], positionCurrency: "USD" })));
    expect(line).toContain("price 0.102 USD");
    expect(line).toContain("held 10 sh @ 0.0985");
  });

  it("should leave out verdict, reliability and P&L without a price, and a past earnings date", () => {
    const s = buildTickerSummary(
      input({
        price: null,
        currency: null,
        positions: [{ shares: 10, purchasePrice: 50 }],
        positionCurrency: "USD",
        earnings: { nextEarningsDate: "2020-01-15T00:00:00.000Z", confidence: "confirmed", fetchedAt: "2020-01-01T00:00:00.000Z" },
      })
    );

    const line = formatTickerSummaryForPrompt(s);

    expect(line).not.toContain("verdict");
    expect(line).not.toContain("reliability");
    expect(line).not.toContain("price");
    expect(line).not.toContain("next earnings");
    expect(line).not.toContain("watchlist target");
    expect(line).toMatch(/held 10 sh @ 50\.00$/);
  });

  it("should say «fair value» once, not two scales, when the analysis has no margin of safety", () => {
    const flat = makeAnalysis({ id: "flat", mosPercent: 0, ...VALUED });

    const line = formatTickerSummaryForPrompt(buildTickerSummary(input({ analyses: [flat] })));

    expect(line).toContain("[DCF, 1 analysis, saved Mar 1, 2026] fair value bear/base/bull 60.0/80.0/100");
    expect(line).not.toContain("buy target");
    expect(line).not.toContain("intrinsic");
    expect(line).not.toContain("next earnings");
    expect(line).not.toContain("watchlist target");
  });

  it("should leave the earnings out when the estimate carries no date", () => {
    const s = buildTickerSummary(input({ earnings: { nextEarningsDate: null, confidence: "unknown", fetchedAt: "2026-03-02T00:00:00.000Z" } }));

    expect(formatTickerSummaryForPrompt(s)).not.toContain("next earnings");
  });

  it("should date the save in UTC, whatever the time zone of the process", () => {
    // Half past eleven at night in UTC is already March 2 east of Greenwich; half past
    // midnight is still February 28 west of it.
    const late = makeAnalysis({ id: "late", ...VALUED, createdAt: "2026-03-01T23:30:00.000Z" });
    const early = makeAnalysis({ id: "early", ...VALUED, createdAt: "2026-03-01T00:30:00.000Z" });

    expect(formatTickerSummaryForPrompt(buildTickerSummary(input({ analyses: [late] })))).toContain("saved Mar 1, 2026]");
    expect(formatTickerSummaryForPrompt(buildTickerSummary(input({ analyses: [early] })))).toContain("saved Mar 1, 2026]");
  });

  it("should say «no valuation» for a held ticker with no valued analysis", () => {
    const s = buildTickerSummary(input({ analyses: [], positions: [{ shares: 10, purchasePrice: 50 }], positionCurrency: "USD" }));

    expect(s.latest).toBeNull();
    expect(formatTickerSummaryForPrompt(s)).toBe("- TEST [no valuation, 0 analyses] · held 10 sh @ 50.00 (+70.0%)");
  });
});

describe("a ticker whose newest analysis could not value it", () => {
  const s = buildTickerSummary(input({ analyses: [notValuable({ ticker: "TEST", currency: "USD" }), newest, older], onWatchlist: true, positions: [{ shares: 10, purchasePrice: 50 }], positionCurrency: "USD" }));

  it("has the reasons, and no verdict or value of the older ones", () => {
    expect(s.unvaluable).toEqual({ reasons: ["samples_disagree"], savedAt: "2026-10-10T00:00:00.000Z" });
    expect(s).toMatchObject({ latest: null, verdict: null, reliability: null, intrinsic: null, basis: null, analysisCount: 3 });
  });

  it("reads «not valuable» in the Advisor's line, with the price and the holding", () => {
    expect(formatTickerSummaryForPrompt(s)).toBe("- TEST [3 analyses, saved Oct 10, 2026] not valuable (its valuations are over 50% apart) · price 85.00 USD · on watchlist · held 10 sh @ 50.00 (+70.0%)");
  });

  it("is null where an analysis values the ticker, or there is none", () => {
    expect(buildTickerSummary(input({})).unvaluable).toBeNull();
    expect(buildTickerSummary(input({ analyses: [] })).unvaluable).toBeNull();
  });
});
