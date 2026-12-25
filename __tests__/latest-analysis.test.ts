import { describe, it, expect } from "vitest";
import {
  latestAnalysisWithValues,
  verdictBasis,
  watchlistBuyTarget,
  comparablePrice,
  currencyMismatch,
  getExitSignal,
  digestPriceRead,
} from "@/lib/report/latest-analysis";
import type { SavedAnalysis } from "@/types/analysis";

function makeAnalysis(overrides: Partial<SavedAnalysis>): SavedAnalysis {
  return {
    id: "id",
    ticker: "TEST",
    companyName: "Test Co",
    reportMd: "",
    mosPercent: 0,
    priceAtAnalysis: null,
    fairValueBull: null,
    fairValueBase: null,
    fairValueBear: null,
    valuationMethod: null,
    reviewMd: null,
    reviewFairValueBull: null,
    reviewFairValueBase: null,
    reviewFairValueBear: null,
    reviewValuationMethod: null,
    optimistCritiqueMd: null,
    optimistFairValueBull: null,
    optimistFairValueBase: null,
    optimistFairValueBear: null,
    optimistValuationMethod: null,
    qualityCritiqueMd: null,
    qualityFairValueBull: null,
    qualityFairValueBase: null,
    qualityFairValueBear: null,
    qualityValuationMethod: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const VALUED = { fairValueBear: 60, fairValueBase: 80, fairValueBull: 100 };

describe("latestAnalysisWithValues", () => {
  it("should skip a newest save without fair values and return the older one with values", () => {
    const newest = makeAnalysis({ id: "new", createdAt: "2026-03-01T00:00:00.000Z" });
    const older = makeAnalysis({ id: "old", ...VALUED });
    expect(latestAnalysisWithValues([newest, older])?.id).toBe("old");
  });

  it("should return null when no save carries a full triple", () => {
    expect(latestAnalysisWithValues([makeAnalysis({ fairValueBase: 80 })])).toBeNull();
  });

  it("should skip a newest failed run even when it carries a full triple", () => {
    const failed = makeAnalysis({ id: "failed", runStatus: "failed", ...VALUED, fairValueBase: 90 });
    const older = makeAnalysis({ id: "old", runStatus: "done", ...VALUED });
    expect(latestAnalysisWithValues([failed, older])?.id).toBe("old");
    expect(verdictBasis(failed)).toBeNull();
  });

  it("should skip a newest running row with a triple, and return null when no row is done", () => {
    const running = makeAnalysis({ id: "running", runStatus: "running", ...VALUED });
    const older = makeAnalysis({ id: "old", ...VALUED });
    expect(latestAnalysisWithValues([running, older])?.id).toBe("old");
    expect(latestAnalysisWithValues([running, makeAnalysis({ id: "f", runStatus: "failed", ...VALUED })])).toBeNull();
    expect(verdictBasis(running)).toBeNull();
  });

  it("should pick a row without a runStatus as before (the column's default is done)", () => {
    const legacy = makeAnalysis({ id: "legacy", ...VALUED });
    expect(legacy.runStatus).toBeUndefined();
    expect(latestAnalysisWithValues([legacy])?.id).toBe("legacy");
    expect(verdictBasis(legacy)?.source).toBe("analysis");
  });
});

describe("verdictBasis", () => {
  it("ignores the lenses: the analysis's own base, whatever they say", () => {
    // 80 at a 30% margin is worth 114.29; a mean with the skeptic's 60 would buy at 70.
    const a = makeAnalysis({
      ...VALUED,
      mosPercent: 30,
      reviewFairValueBear: 40,
      reviewFairValueBase: 60,
      reviewFairValueBull: 80,
    });
    const basis = verdictBasis(a)!;
    expect(basis.source).toBe("analysis");
    expect(basis.buyTargetBase).toBe(80);
    expect(basis.intrinsicBase).toBeCloseTo(114.285714286, 8);
  });

  it("should fall back to the analysis's own base without lenses", () => {
    const basis = verdictBasis(makeAnalysis({ ...VALUED, mosPercent: 20 }))!;
    expect(basis.source).toBe("analysis");
    expect(basis.buyTargetBase).toBe(80);
    expect(basis.intrinsicBase).toBeCloseTo(100, 10);
  });

  it("should be null without a base fair value", () => {
    expect(verdictBasis(makeAnalysis({}))).toBeNull();
  });
});

describe("watchlistBuyTarget", () => {
  it("should be the verdict basis's own buy target, with a lens as without", () => {
    const a = makeAnalysis({
      ...VALUED,
      mosPercent: 30,
      reviewFairValueBear: 40,
      reviewFairValueBase: 60,
      reviewFairValueBull: 80,
    });
    expect(watchlistBuyTarget(a)).toBe(80);
    expect(watchlistBuyTarget(a)).toBe(verdictBasis(a)!.buyTargetBase);
  });

  it("should be null without a base fair value", () => {
    expect(watchlistBuyTarget(makeAnalysis({}))).toBeNull();
  });
});

// An LSE quote in pence against values in pounds is the case every one of these guards:
// 350 (GBp) is 3.50 (GBP), and a comparison without the currency is off by 100.
describe("comparablePrice / currencyMismatch", () => {
  it("passes a price only in the analysis's own currency", () => {
    const a = makeAnalysis({ ...VALUED, currency: "GBP" });
    expect(comparablePrice(350, "GBp", a)).toBeNull();
    expect(currencyMismatch(350, "GBp", a)).toBe(true);
    expect(comparablePrice(3.5, "GBP", a)).toBe(3.5);
    expect(currencyMismatch(3.5, "GBP", a)).toBe(false);
  });

  it("an unknown currency on either side is no comparison; no price is no mismatch", () => {
    expect(comparablePrice(10, "EUR", makeAnalysis({ ...VALUED }))).toBeNull();
    expect(comparablePrice(10, null, makeAnalysis({ ...VALUED, currency: "EUR" }))).toBeNull();
    expect(currencyMismatch(null, "EUR", makeAnalysis({ ...VALUED, currency: "USD" }))).toBe(false);
  });
});

describe("getExitSignal", () => {
  // MoS 0: the intrinsic base is the stored base, 80.
  it("fires at the intrinsic base on a quote in the analysis's currency", () => {
    const analyses = [makeAnalysis({ ...VALUED, currency: "EUR" })];
    expect(getExitSignal(80, "EUR", analyses)).toEqual({ triggered: true, fairValueBase: 80, currencyMismatch: false });
    expect(getExitSignal(79, "EUR", analyses).triggered).toBe(false);
  });

  it("never fires on a quote in another currency, and says why", () => {
    expect(getExitSignal(8000, "GBp", [makeAnalysis({ ...VALUED, currency: "GBP" })])).toEqual({
      triggered: false,
      fairValueBase: null,
      currencyMismatch: true,
    });
  });
});

describe("digestPriceRead", () => {
  it("reads the verdict of every page on a comparable quote", () => {
    const a = makeAnalysis({ ...VALUED, fairValueBase: 60, fairValueBear: 40, mosPercent: 25, currency: "EUR" });
    const under = digestPriceRead(50, "EUR", a);
    expect(under).toMatchObject({ verdict: "buy", currencyMismatch: false });
    // (50 − 60) / 60: negative under the buy target.
    expect(under.upside).toBeCloseTo(-0.1667, 4);
    expect(digestPriceRead(75, "EUR", a)).toMatchObject({ verdict: "watch", currencyMismatch: false });
    // Worth 80: above it the email says what the app says, not only «above the buy target».
    expect(digestPriceRead(85, "EUR", a)).toMatchObject({ verdict: "over" });
    expect(digestPriceRead(60, "EUR", a)).toMatchObject({ upside: 0, verdict: "buy" });
  });

  it("measures the distance on the buy target, positive above it", () => {
    // Report base 75 with lenses at 60 / 90 / 105, margin 25: the buy target stays 75.
    const a = makeAnalysis({
      currency: "EUR",
      mosPercent: 25,
      fairValueBear: 52.5,
      fairValueBase: 75,
      fairValueBull: 93.75,
      reviewFairValueBear: 45,
      reviewFairValueBase: 60,
      reviewFairValueBull: 75,
      optimistFairValueBear: 67.5,
      optimistFairValueBase: 90,
      optimistFairValueBull: 112.5,
      qualityFairValueBear: 78.75,
      qualityFairValueBase: 105,
      qualityFairValueBull: 131.25,
    });
    const read = digestPriceRead(95, "EUR", a);
    expect(read.verdict).toBe("watch");
    // (95 − 75) / 75, whatever the three lenses say; on the price it would be 0.2105.
    expect(read.upside).toBeCloseTo(0.2667, 4);
  });

  it("has no verdict on a quote in another currency, and flags it", () => {
    expect(digestPriceRead(5000, "GBp", makeAnalysis({ ...VALUED, currency: "GBP" }))).toEqual({
      upside: null,
      verdict: null,
      currencyMismatch: true,
      reliability: null,
    });
  });
});

describe("a row with a base and no bear", () => {
  // Every reader wants the full triple: a lone base is not a valuation to weigh a price on.
  const lone = makeAnalysis({ fairValueBase: 80, fairValueBull: 100, currency: "EUR" });

  it("has no verdict basis, no watchlist buy target and an unknown digest read", () => {
    expect(verdictBasis(lone)).toBeNull();
    expect(watchlistBuyTarget(lone)).toBeNull();
    expect(digestPriceRead(50, "EUR", lone)).toEqual({ upside: null, verdict: null, currencyMismatch: false, reliability: null });
    expect(getExitSignal(500, "EUR", [lone])).toEqual({ triggered: false, fairValueBase: null, currencyMismatch: false });
  });
});
