import { describe, it, expect } from "vitest";
import { digestPriceRead, getExitSignal, verdictBasis, watchlistBuyTarget } from "@/lib/report/latest-analysis";
import type { SignalStrength } from "@/lib/report/signal";
import { readLatestValuation, readValuation } from "@/lib/report/valuation-read";
import type { Verdict } from "@/lib/report/verdict";
import type { SavedAnalysis } from "@/types/analysis";

// Invented figures. Stored values are buy targets: at a 25% margin 52.5 / 75 / 93.75 gross
// up to 70 / 100 / 125; at no margin the stored triple is 70 / 100 / 125 itself.
function makeAnalysis(overrides: Partial<SavedAnalysis> = {}): SavedAnalysis {
  return {
    id: "a1",
    ticker: "QKKA",
    companyName: "Quokka Test Co",
    reportMd: "",
    mosPercent: 25,
    currency: "EUR",
    fairValueBear: 52.5,
    fairValueBase: 75,
    fairValueBull: 93.75,
    createdAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  };
}

const NO_MARGIN = { mosPercent: 0, fairValueBear: 70, fairValueBase: 100, fairValueBull: 125 };
// One lens: with the report, a consensus base of 67.5 at a 25% margin (intrinsic 90).
const ONE_LENS_25 = { reviewFairValueBear: 45, reviewFairValueBase: 60, reviewFairValueBull: 75 };
// Three lenses: 60 / 90 / 105 with the report's 75 give a consensus base of 82.5 (intrinsic 110).
const THREE_LENSES_25 = {
  ...ONE_LENS_25,
  optimistFairValueBear: 67.5,
  optimistFairValueBase: 90,
  optimistFairValueBull: 112.5,
  qualityFairValueBear: 78.75,
  qualityFairValueBase: 105,
  qualityFairValueBull: 131.25,
};
// The same panels at no margin: 80 alone gives 90, 80 / 120 / 140 give 110.
const ONE_LENS_0 = { reviewFairValueBear: 60, reviewFairValueBase: 80, reviewFairValueBull: 100 };
const THREE_LENSES_0 = {
  ...ONE_LENS_0,
  optimistFairValueBear: 90,
  optimistFairValueBase: 120,
  optimistFairValueBull: 150,
  qualityFairValueBear: 105,
  qualityFairValueBase: 140,
  qualityFairValueBull: 175,
};

type Expected = {
  buyTargetBase: number | null;
  intrinsicBase: number | null;
  source: "analysis" | "consensus" | null;
  verdict: Verdict | null;
  distanceToBuyPct: number | null;
  signal: SignalStrength | null;
  /** With the row's `itemMos` (the watchlist item's margin, a fraction). */
  watchlistBuyTarget: number | null;
  exitTriggered: boolean;
};

type Case = {
  name: string;
  analysis: SavedAnalysis;
  quote: { price: number; currency: string };
  /** The watchlist item's margin, a fraction. */
  itemMos: number;
  /** Whether the verdict is read against the item's margin (the watchlist) or the analysis's own. */
  override?: boolean;
  expected: Expected;
};

const eur = (price: number) => ({ price, currency: "EUR" });
const NOTHING: Expected = {
  buyTargetBase: null,
  intrinsicBase: null,
  source: null,
  verdict: null,
  distanceToBuyPct: null,
  signal: null,
  watchlistBuyTarget: null,
  exitTriggered: false,
};

// The characterization table: what the surfaces showed before the single reading point.
const CASES: Case[] = [
  // No lens, margin 25: buy at 75, worth 100, cone 70–125.
  { name: "no lens, margin 25, price under the buy target", analysis: makeAnalysis(), quote: eur(60), itemMos: 0.1,
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: -20, signal: "clear", watchlistBuyTarget: 90, exitTriggered: false } },
  { name: "no lens, margin 25, price equal to the buy target", analysis: makeAnalysis(), quote: eur(75), itemMos: 0.1,
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: 0, signal: "clear", watchlistBuyTarget: 90, exitTriggered: false } },
  { name: "no lens, margin 25, price between the two", analysis: makeAnalysis(), quote: eur(90), itemMos: 0.1,
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "watch", distanceToBuyPct: 20, signal: "moderate", watchlistBuyTarget: 90, exitTriggered: false } },
  { name: "no lens, margin 25, price equal to the intrinsic value", analysis: makeAnalysis(), quote: eur(100), itemMos: 0.1,
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "watch", distanceToBuyPct: 33.333333333, signal: "low", watchlistBuyTarget: 90, exitTriggered: true } },
  { name: "no lens, margin 25, price above the intrinsic value", analysis: makeAnalysis(), quote: eur(120), itemMos: 0.1,
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "over", distanceToBuyPct: 60, signal: "moderate", watchlistBuyTarget: 90, exitTriggered: true } },

  // One lens, margin 25: consensus buy at 67.5, worth 90.
  { name: "one lens, margin 25, price between the two", analysis: makeAnalysis(ONE_LENS_25), quote: eur(80), itemMos: 0.1,
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "watch", distanceToBuyPct: 18.518518519, signal: "moderate", watchlistBuyTarget: 81, exitTriggered: false } },
  { name: "one lens, margin 25, price equal to the intrinsic value", analysis: makeAnalysis(ONE_LENS_25), quote: eur(90), itemMos: 0.1,
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "watch", distanceToBuyPct: 33.333333333, signal: "low", watchlistBuyTarget: 81, exitTriggered: true } },

  { name: "one lens, margin 25, price under the buy target", analysis: makeAnalysis(ONE_LENS_25), quote: eur(60), itemMos: 0.1,
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "buy", distanceToBuyPct: -11.111111111, signal: "clear", watchlistBuyTarget: 81, exitTriggered: false } },
  { name: "one lens, margin 25, price equal to the buy target", analysis: makeAnalysis(ONE_LENS_25), quote: eur(67.5), itemMos: 0.1,
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "buy", distanceToBuyPct: 0, signal: "clear", watchlistBuyTarget: 81, exitTriggered: false } },
  { name: "one lens, margin 25, price above the intrinsic value", analysis: makeAnalysis(ONE_LENS_25), quote: eur(100), itemMos: 0.1,
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "over", distanceToBuyPct: 48.148148148, signal: "moderate", watchlistBuyTarget: 81, exitTriggered: true } },

  // Three lenses, margin 25: consensus buy at 82.5, worth 110.
  { name: "three lenses, margin 25, price equal to the intrinsic value", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(110), itemMos: 0.25,
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "watch", distanceToBuyPct: 33.333333333, signal: "low", watchlistBuyTarget: 82.5, exitTriggered: true } },
  { name: "three lenses, margin 25, price under the buy target", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(70), itemMos: 0.25,
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: -15.151515152, signal: "clear", watchlistBuyTarget: 82.5, exitTriggered: false } },
  { name: "three lenses, margin 25, price equal to the buy target", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(82.5), itemMos: 0.25,
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: 0, signal: "clear", watchlistBuyTarget: 82.5, exitTriggered: false } },
  { name: "three lenses, margin 25, price between the two", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(95), itemMos: 0.25,
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "watch", distanceToBuyPct: 15.151515152, signal: "moderate", watchlistBuyTarget: 82.5, exitTriggered: false } },
  { name: "three lenses, margin 25, price above the intrinsic value", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(130), itemMos: 0.25,
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "over", distanceToBuyPct: 57.575757576, signal: "moderate", watchlistBuyTarget: 82.5, exitTriggered: true } },

  // No margin: the buy target IS the intrinsic value.
  { name: "no lens, no margin, price under the value", analysis: makeAnalysis(NO_MARGIN), quote: eur(90), itemMos: 0.2,
    expected: { buyTargetBase: 100, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: -10, signal: "moderate", watchlistBuyTarget: 80, exitTriggered: false } },
  { name: "no lens, no margin, price equal to the value", analysis: makeAnalysis(NO_MARGIN), quote: eur(100), itemMos: 0.2,
    expected: { buyTargetBase: 100, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: 0, signal: "low", watchlistBuyTarget: 80, exitTriggered: true } },
  { name: "no lens, no margin, price above the value", analysis: makeAnalysis(NO_MARGIN), quote: eur(110), itemMos: 0.2,
    expected: { buyTargetBase: 100, intrinsicBase: 100, source: "analysis", verdict: "over", distanceToBuyPct: 10, signal: "moderate", watchlistBuyTarget: 80, exitTriggered: true } },
  { name: "one lens, no margin, price above the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...ONE_LENS_0 }), quote: eur(95), itemMos: 0.2,
    expected: { buyTargetBase: 90, intrinsicBase: 90, source: "consensus", verdict: "over", distanceToBuyPct: 5.555555556, signal: "low", watchlistBuyTarget: 72, exitTriggered: true } },
  { name: "three lenses, no margin, price under the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...THREE_LENSES_0 }), quote: eur(100), itemMos: 0.2,
    expected: { buyTargetBase: 110, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: -9.090909091, signal: "moderate", watchlistBuyTarget: 88, exitTriggered: false } },
  { name: "one lens, no margin, price under the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...ONE_LENS_0 }), quote: eur(80), itemMos: 0.2,
    expected: { buyTargetBase: 90, intrinsicBase: 90, source: "consensus", verdict: "buy", distanceToBuyPct: -11.111111111, signal: "moderate", watchlistBuyTarget: 72, exitTriggered: false } },
  { name: "one lens, no margin, price equal to the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...ONE_LENS_0 }), quote: eur(90), itemMos: 0.2,
    expected: { buyTargetBase: 90, intrinsicBase: 90, source: "consensus", verdict: "buy", distanceToBuyPct: 0, signal: "low", watchlistBuyTarget: 72, exitTriggered: true } },
  { name: "three lenses, no margin, price equal to the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...THREE_LENSES_0 }), quote: eur(110), itemMos: 0.2,
    expected: { buyTargetBase: 110, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: 0, signal: "low", watchlistBuyTarget: 88, exitTriggered: true } },
  { name: "three lenses, no margin, price above the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...THREE_LENSES_0 }), quote: eur(120), itemMos: 0.2,
    expected: { buyTargetBase: 110, intrinsicBase: 110, source: "consensus", verdict: "over", distanceToBuyPct: 9.090909091, signal: "moderate", watchlistBuyTarget: 88, exitTriggered: true } },

  // Another currency: the bases are there, nothing is weighed.
  { name: "no lens, margin 25, quote in another currency", analysis: makeAnalysis(), quote: { price: 60, currency: "USD" }, itemMos: 0.1,
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: null, distanceToBuyPct: null, signal: null, watchlistBuyTarget: 90, exitTriggered: false } },
  { name: "three lenses, margin 25, pence against pounds", analysis: makeAnalysis({ ...THREE_LENSES_25, currency: "GBP" }), quote: { price: 9500, currency: "GBp" }, itemMos: 0.25,
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: null, distanceToBuyPct: null, signal: null, watchlistBuyTarget: 82.5, exitTriggered: false } },

  // A run that did not finish is not a valuation, even with numbers.
  { name: "run in progress, with numbers", analysis: makeAnalysis({ runStatus: "running" }), quote: eur(60), itemMos: 0.1, expected: NOTHING },
  { name: "failed run, with numbers and lenses", analysis: makeAnalysis({ ...THREE_LENSES_25, runStatus: "failed" }), quote: eur(60), itemMos: 0.1, expected: NOTHING },

  // The watchlist's own margin in place of the analysis's.
  { name: "no lens, margin 25, item margin 10, price under the item's buy target", analysis: makeAnalysis(), quote: eur(85), itemMos: 0.1, override: true,
    expected: { buyTargetBase: 90, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: -5.555555556, signal: "moderate", watchlistBuyTarget: 90, exitTriggered: false } },
  { name: "no lens, margin 25, item margin 10, price equal to the item's buy target", analysis: makeAnalysis(), quote: eur(90), itemMos: 0.1, override: true,
    expected: { buyTargetBase: 90, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: 0, signal: "moderate", watchlistBuyTarget: 90, exitTriggered: false } },
  { name: "three lenses, margin 25, item margin 25", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(95), itemMos: 0.25, override: true,
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "watch", distanceToBuyPct: 15.151515152, signal: "moderate", watchlistBuyTarget: 82.5, exitTriggered: false } },
  { name: "three lenses, margin 25, item margin 40", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(60), itemMos: 0.4, override: true,
    expected: { buyTargetBase: 66, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: -9.090909091, signal: "clear", watchlistBuyTarget: 66, exitTriggered: false } },
  { name: "no lens, no margin, item margin 20, price between the two", analysis: makeAnalysis(NO_MARGIN), quote: eur(90), itemMos: 0.2, override: true,
    expected: { buyTargetBase: 80, intrinsicBase: 100, source: "analysis", verdict: "watch", distanceToBuyPct: 12.5, signal: "moderate", watchlistBuyTarget: 80, exitTriggered: false } },
  { name: "no lens, margin 25, item margin 10, quote in another currency", analysis: makeAnalysis(), quote: { price: 85, currency: "USD" }, itemMos: 0.1, override: true,
    expected: { buyTargetBase: 90, intrinsicBase: 100, source: "analysis", verdict: null, distanceToBuyPct: null, signal: null, watchlistBuyTarget: 90, exitTriggered: false } },
];

function expectClose(actual: number | null | undefined, expected: number | null) {
  if (expected == null) expect(actual ?? null).toBeNull();
  else expect(actual).toBeCloseTo(expected, 8);
}

describe("characterization: the single reading point shows what the surfaces showed before it", () => {
  it.each(CASES)("$name", ({ analysis, quote, itemMos, override, expected }) => {
    const read = readValuation(analysis, quote, override ? { mosFractionOverride: itemMos } : {});

    expectClose(read?.buyTarget.base, expected.buyTargetBase);
    expectClose(read?.intrinsic.base, expected.intrinsicBase);
    expect(read?.source ?? null).toBe(expected.source);
    expect(read?.verdict ?? null).toBe(expected.verdict);
    expectClose(read?.distanceToBuyPct, expected.distanceToBuyPct);
    expect(read?.signal ?? null).toBe(expected.signal);

    // The functions that kept their signature read the same figures.
    const basis = verdictBasis(analysis);
    expectClose(basis?.intrinsicBase, expected.intrinsicBase);
    expect(basis?.source ?? null).toBe(expected.source);
    if (!override) expectClose(basis?.buyTargetBase, expected.buyTargetBase);
    expectClose(watchlistBuyTarget(analysis, itemMos), expected.watchlistBuyTarget);
    expect(getExitSignal(quote.price, quote.currency, [analysis]).triggered).toBe(expected.exitTriggered);
  });
});

describe("readValuation", () => {
  it("takes the base from the consensus once a lens ran, and says so", () => {
    const read = readValuation(makeAnalysis(THREE_LENSES_25), null)!;
    expect(read.source).toBe("consensus");
    expect(read.buyTarget.base).toBe(82.5);
    expect(read.intrinsic.base).toBeCloseTo(110, 10);
    expect(readValuation(makeAnalysis(), null)!.source).toBe("analysis");
  });

  it("keeps the analysis's own bear and bull beside a consensus base", () => {
    const read = readValuation(makeAnalysis(THREE_LENSES_25), null)!;
    // The consensus bear and bull would be 60.9375 and 103.125 (81.25 and 137.5 grossed up).
    expect(read.buyTarget.bear).toBe(52.5);
    expect(read.buyTarget.bull).toBe(93.75);
    expect(read.intrinsic.bear).toBeCloseTo(70, 10);
    expect(read.intrinsic.bull).toBeCloseTo(125, 10);
  });

  it("reads buy at a price equal to the buy target and watch at one equal to the intrinsic value", () => {
    expect(readValuation(makeAnalysis(), eur(75))!.verdict).toBe("buy");
    expect(readValuation(makeAnalysis(), eur(100))!.verdict).toBe("watch");
    expect(readValuation(makeAnalysis(), eur(100.01))!.verdict).toBe("over");
  });

  it("shows a price in another currency and weighs nothing against it", () => {
    const read = readValuation(makeAnalysis({ currency: "GBP" }), { price: 7500, currency: "GBp" })!;
    expect(read.price).toBe(7500);
    expect(read.currencyMismatch).toBe(true);
    expect(read.verdict).toBeNull();
    expect(read.distanceToBuyPct).toBeNull();
    expect(read.distanceToIntrinsicPct).toBeNull();
    expect(read.signal).toBeNull();
  });

  it("has no mismatch and no verdict without a price", () => {
    for (const quote of [null, { price: null, currency: "EUR" }]) {
      const read = readValuation(makeAnalysis(), quote)!;
      expect(read.price).toBeNull();
      expect(read.currencyMismatch).toBe(false);
      expect(read.verdict).toBeNull();
    }
  });

  it("re-discounts the intrinsic triple with an overriding margin", () => {
    const read = readValuation(makeAnalysis(), null, { mosFractionOverride: 0.1 })!;
    expect(read.buyTarget.base).toBeCloseTo(90, 10);
    expect(read.buyTarget.bear).toBeCloseTo(63, 10);
    expect(read.buyTarget.bull).toBeCloseTo(112.5, 10);
    expect(read.intrinsic.base).toBeCloseTo(100, 10);
    expect(read.mosPercent).toBe(10);
  });

  it("returns the stored buy target itself when no margin overrides it", () => {
    // 6 grossed up at a 30% margin and discounted again is 5.999999999999999: the stored
    // value is never rebuilt through the gross-up.
    const a = makeAnalysis({ mosPercent: 30, fairValueBear: 3, fairValueBase: 6, fairValueBull: 12 });
    const read = readValuation(a, null)!;
    expect(read.buyTarget.base).toBe(6);
    expect(read.buyTarget.bear).toBe(3);
    expect(read.buyTarget.bull).toBe(12);
  });

  it("returns the saved margin percent as it is", () => {
    // 7 / 100 * 100 is 7.000000000000001.
    expect(readValuation(makeAnalysis({ mosPercent: 7 }), null)!.mosPercent).toBe(7);
    expect(readValuation(makeAnalysis(), null)!.mosSource).toBe("user");
  });

  it("gives the lenses' range on the intrinsic scale, and none without lenses", () => {
    // Lens bases 60 / 90 / 105 at a 25% margin are worth 80 / 120 / 140.
    const range = readValuation(makeAnalysis(THREE_LENSES_25), null)!.lensRange!;
    expect(range.low).toBeCloseTo(80, 10);
    expect(range.high).toBeCloseTo(140, 10);
    expect(range.count).toBe(3);
    expect(readValuation(makeAnalysis(ONE_LENS_25), null)!.lensRange).toMatchObject({ count: 1 });
    expect(readValuation(makeAnalysis(), null)!.lensRange).toBeNull();
  });

  it("measures the distance from the intrinsic base beside the one from the buy target", () => {
    const read = readValuation(makeAnalysis(THREE_LENSES_25), eur(95))!;
    expect(read.distanceToBuyPct).toBeCloseTo(15.1515, 4);
    expect(read.distanceToIntrinsicPct).toBeCloseTo(-13.6364, 4);
  });

  it("is null for a run in progress or failed, even with numbers", () => {
    expect(readValuation(makeAnalysis({ runStatus: "running" }), eur(60))).toBeNull();
    expect(readValuation(makeAnalysis({ runStatus: "failed" }), eur(60))).toBeNull();
    expect(readValuation(makeAnalysis({ runStatus: "done" }), eur(60))).not.toBeNull();
  });

  it("keeps the verdict and drops both distances when the bases are zero", () => {
    const read = readValuation(makeAnalysis({ fairValueBear: 0, fairValueBase: 0, fairValueBull: 0 }), eur(10))!;
    expect(read.verdict).toBe("over");
    expect(read.distanceToBuyPct).toBeNull();
    expect(read.distanceToIntrinsicPct).toBeNull();
  });

  it("reads a price that is not positive as no price: no verdict, no distance, no currency note", () => {
    // No quote carries a 0 (getQuote throws); one from anywhere else is never a BUY at a 100% discount.
    for (const price of [0, -1, Number.NaN]) {
      const read = readValuation(makeAnalysis(), eur(price))!;
      expect(read.price).toBeNull();
      expect(read.verdict).toBeNull();
      expect(read.distanceToBuyPct).toBeNull();
      expect(read.signal).toBeNull();
      expect(read.currencyMismatch).toBe(false);
      // In another currency too: with no price there is nothing to say about currencies.
      expect(readValuation(makeAnalysis(), { price, currency: "USD" })!.currencyMismatch).toBe(false);
    }
    expect(digestPriceRead(0, "USD", makeAnalysis(), 0.25)).toEqual({ upside: null, status: "unknown", currencyMismatch: false });
    expect(digestPriceRead(0, "EUR", makeAnalysis(), 0.25)).toEqual({ upside: null, status: "unknown", currencyMismatch: false });
    expect(getExitSignal(0, "EUR", [makeAnalysis()])).toEqual({ triggered: false, fairValueBase: null, currencyMismatch: false });
  });

  it("gives the digest a status and no distance on a buy target that is not positive", () => {
    const worthless = makeAnalysis({ fairValueBear: 0, fairValueBase: 0, fairValueBull: 0 });
    expect(digestPriceRead(10, "EUR", worthless, 0.25)).toEqual({ upside: null, status: "over", currencyMismatch: false });
  });

  it("has no reliability yet", () => {
    expect(readValuation(makeAnalysis(THREE_LENSES_25), eur(95))!.reliability).toBeNull();
  });
});

describe("readLatestValuation", () => {
  it("skips an unfinished run and a row without the triple, down to the newest valued one", () => {
    const running = makeAnalysis({ id: "running", runStatus: "running" });
    const bare = makeAnalysis({ id: "bare", fairValueBear: null });
    const valued = makeAnalysis({ id: "valued" });
    const oldest = makeAnalysis({ id: "oldest" });
    expect(readLatestValuation([running, bare, valued, oldest], eur(60))?.analysis.id).toBe("valued");
    expect(readLatestValuation([running, bare], eur(60))).toBeNull();
    expect(readLatestValuation([], null)).toBeNull();
  });

  it("passes the overriding margin through", () => {
    expect(readLatestValuation([makeAnalysis()], null, { mosFractionOverride: 0.1 })!.buyTarget.base).toBeCloseTo(90, 10);
  });
});

describe("getExitSignal", () => {
  it("fires at a price equal to the intrinsic base, where the verdict still reads watch", () => {
    const signal = getExitSignal(100, "EUR", [makeAnalysis()]);
    expect(signal.triggered).toBe(true);
    expect(signal.fairValueBase).toBeCloseTo(100, 10);
    expect(getExitSignal(99.99, "EUR", [makeAnalysis()]).triggered).toBe(false);
  });
});
