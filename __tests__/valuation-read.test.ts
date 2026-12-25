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
  exitTriggered: boolean;
};

type Case = {
  name: string;
  analysis: SavedAnalysis;
  quote: { price: number; currency: string };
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
  exitTriggered: false,
};

// The characterization table: what the surfaces showed before the single reading point.
const CASES: Case[] = [
  // No lens, margin 25: buy at 75, worth 100, cone 70–125.
  { name: "no lens, margin 25, price under the buy target", analysis: makeAnalysis(), quote: eur(60),
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: -20, signal: "clear", exitTriggered: false } },
  { name: "no lens, margin 25, price equal to the buy target", analysis: makeAnalysis(), quote: eur(75),
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: 0, signal: "clear", exitTriggered: false } },
  { name: "no lens, margin 25, price between the two", analysis: makeAnalysis(), quote: eur(90),
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "watch", distanceToBuyPct: 20, signal: "moderate", exitTriggered: false } },
  { name: "no lens, margin 25, price equal to the intrinsic value", analysis: makeAnalysis(), quote: eur(100),
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "watch", distanceToBuyPct: 33.333333333, signal: "low", exitTriggered: true } },
  { name: "no lens, margin 25, price above the intrinsic value", analysis: makeAnalysis(), quote: eur(120),
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: "over", distanceToBuyPct: 60, signal: "moderate", exitTriggered: true } },

  // One lens, margin 25: consensus buy at 67.5, worth 90.
  { name: "one lens, margin 25, price between the two", analysis: makeAnalysis(ONE_LENS_25), quote: eur(80),
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "watch", distanceToBuyPct: 18.518518519, signal: "moderate", exitTriggered: false } },
  { name: "one lens, margin 25, price equal to the intrinsic value", analysis: makeAnalysis(ONE_LENS_25), quote: eur(90),
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "watch", distanceToBuyPct: 33.333333333, signal: "low", exitTriggered: true } },

  { name: "one lens, margin 25, price under the buy target", analysis: makeAnalysis(ONE_LENS_25), quote: eur(60),
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "buy", distanceToBuyPct: -11.111111111, signal: "clear", exitTriggered: false } },
  { name: "one lens, margin 25, price equal to the buy target", analysis: makeAnalysis(ONE_LENS_25), quote: eur(67.5),
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "buy", distanceToBuyPct: 0, signal: "clear", exitTriggered: false } },
  { name: "one lens, margin 25, price above the intrinsic value", analysis: makeAnalysis(ONE_LENS_25), quote: eur(100),
    expected: { buyTargetBase: 67.5, intrinsicBase: 90, source: "consensus", verdict: "over", distanceToBuyPct: 48.148148148, signal: "moderate", exitTriggered: true } },

  // Three lenses, margin 25: consensus buy at 82.5, worth 110.
  { name: "three lenses, margin 25, price equal to the intrinsic value", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(110),
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "watch", distanceToBuyPct: 33.333333333, signal: "low", exitTriggered: true } },
  { name: "three lenses, margin 25, price under the buy target", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(70),
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: -15.151515152, signal: "clear", exitTriggered: false } },
  { name: "three lenses, margin 25, price equal to the buy target", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(82.5),
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: 0, signal: "clear", exitTriggered: false } },
  { name: "three lenses, margin 25, price between the two", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(95),
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "watch", distanceToBuyPct: 15.151515152, signal: "moderate", exitTriggered: false } },
  { name: "three lenses, margin 25, price above the intrinsic value", analysis: makeAnalysis(THREE_LENSES_25), quote: eur(130),
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: "over", distanceToBuyPct: 57.575757576, signal: "moderate", exitTriggered: true } },

  // No margin: the buy target IS the intrinsic value.
  { name: "no lens, no margin, price under the value", analysis: makeAnalysis(NO_MARGIN), quote: eur(90),
    expected: { buyTargetBase: 100, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: -10, signal: "moderate", exitTriggered: false } },
  { name: "no lens, no margin, price equal to the value", analysis: makeAnalysis(NO_MARGIN), quote: eur(100),
    expected: { buyTargetBase: 100, intrinsicBase: 100, source: "analysis", verdict: "buy", distanceToBuyPct: 0, signal: "low", exitTriggered: true } },
  { name: "no lens, no margin, price above the value", analysis: makeAnalysis(NO_MARGIN), quote: eur(110),
    expected: { buyTargetBase: 100, intrinsicBase: 100, source: "analysis", verdict: "over", distanceToBuyPct: 10, signal: "moderate", exitTriggered: true } },
  { name: "one lens, no margin, price above the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...ONE_LENS_0 }), quote: eur(95),
    expected: { buyTargetBase: 90, intrinsicBase: 90, source: "consensus", verdict: "over", distanceToBuyPct: 5.555555556, signal: "low", exitTriggered: true } },
  { name: "three lenses, no margin, price under the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...THREE_LENSES_0 }), quote: eur(100),
    expected: { buyTargetBase: 110, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: -9.090909091, signal: "moderate", exitTriggered: false } },
  { name: "one lens, no margin, price under the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...ONE_LENS_0 }), quote: eur(80),
    expected: { buyTargetBase: 90, intrinsicBase: 90, source: "consensus", verdict: "buy", distanceToBuyPct: -11.111111111, signal: "moderate", exitTriggered: false } },
  { name: "one lens, no margin, price equal to the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...ONE_LENS_0 }), quote: eur(90),
    expected: { buyTargetBase: 90, intrinsicBase: 90, source: "consensus", verdict: "buy", distanceToBuyPct: 0, signal: "low", exitTriggered: true } },
  { name: "three lenses, no margin, price equal to the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...THREE_LENSES_0 }), quote: eur(110),
    expected: { buyTargetBase: 110, intrinsicBase: 110, source: "consensus", verdict: "buy", distanceToBuyPct: 0, signal: "low", exitTriggered: true } },
  { name: "three lenses, no margin, price above the consensus", analysis: makeAnalysis({ ...NO_MARGIN, ...THREE_LENSES_0 }), quote: eur(120),
    expected: { buyTargetBase: 110, intrinsicBase: 110, source: "consensus", verdict: "over", distanceToBuyPct: 9.090909091, signal: "moderate", exitTriggered: true } },

  // Another currency: the bases are there, nothing is weighed.
  { name: "no lens, margin 25, quote in another currency", analysis: makeAnalysis(), quote: { price: 60, currency: "USD" },
    expected: { buyTargetBase: 75, intrinsicBase: 100, source: "analysis", verdict: null, distanceToBuyPct: null, signal: null, exitTriggered: false } },
  { name: "three lenses, margin 25, pence against pounds", analysis: makeAnalysis({ ...THREE_LENSES_25, currency: "GBP" }), quote: { price: 9500, currency: "GBp" },
    expected: { buyTargetBase: 82.5, intrinsicBase: 110, source: "consensus", verdict: null, distanceToBuyPct: null, signal: null, exitTriggered: false } },

  // A run that did not finish is not a valuation, even with numbers.
  { name: "run in progress, with numbers", analysis: makeAnalysis({ runStatus: "running" }), quote: eur(60), expected: NOTHING },
  { name: "failed run, with numbers and lenses", analysis: makeAnalysis({ ...THREE_LENSES_25, runStatus: "failed" }), quote: eur(60), expected: NOTHING },

];

function expectClose(actual: number | null | undefined, expected: number | null) {
  if (expected == null) expect(actual ?? null).toBeNull();
  else expect(actual).toBeCloseTo(expected, 8);
}

describe("characterization: the single reading point shows what the surfaces showed before it", () => {
  it.each(CASES)("$name", ({ analysis, quote, expected }) => {
    const read = readValuation(analysis, quote);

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
    expectClose(basis?.buyTargetBase, expected.buyTargetBase);
    // One buy target per stock: the watchlist shows the one every other page does.
    expectClose(watchlistBuyTarget(analysis), expected.buyTargetBase);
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

  it("returns the stored buy target itself", () => {
    // 6 grossed up at a 30% margin and discounted again is 5.999999999999999: the stored
    // value is never rebuilt through the gross-up.
    const a = makeAnalysis({ mosPercent: 30, fairValueBear: 3, fairValueBase: 6, fairValueBull: 12 });
    const read = readValuation(a, null)!;
    expect(read.buyTarget.base).toBe(6);
    expect(read.buyTarget.bear).toBe(3);
    expect(read.buyTarget.bull).toBe(12);
  });

  it("leaves no binary noise in the intrinsic value: the exit signal fires at a price equal to it", () => {
    // 15.4 / 0.7 is 22.000000000000004.
    const a = makeAnalysis({ mosPercent: 30, fairValueBear: 10, fairValueBase: 15.4, fairValueBull: 20 });
    expect(readValuation(a, eur(22))!.intrinsic.base).toBe(22);
    expect(getExitSignal(22, "EUR", [a]).triggered).toBe(true);
  });

  it("returns the saved margin percent as it is", () => {
    expect(readValuation(makeAnalysis({ mosPercent: 7 }), null)!.mosPercent).toBe(7);
  });

  it("says who chose the margin: the analysis when its result carries the computed one, else the user", () => {
    const marginOfSafety = { percent: 25, factors: [{ code: "base", points: 15, value: null }, { code: "scenario_width", points: 10, value: 0.9 }] };
    const resultJson = JSON.stringify({ method: "DCF", currency: "EUR", bull: { fairValue: 93.75 }, base: { fairValue: 75 }, bear: { fairValue: 52.5 }, marginOfSafety });
    const computed = readValuation(makeAnalysis({ resultJson }), null)!;
    expect(computed.mosSource).toBe("analysis");
    expect(computed.marginOfSafety).toEqual(marginOfSafety);
    expect(computed.mosPercent).toBe(25);

    for (const older of [{}, { resultJson: null }, { resultJson: resultJson.replace('"percent":25', '"percent":55') }]) {
      const read = readValuation(makeAnalysis(older), null)!;
      expect(read.mosSource).toBe("user");
      expect(read.marginOfSafety).toBeNull();
      expect(read.mosPercent).toBe(25);
    }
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
    expect(digestPriceRead(0, "USD", makeAnalysis())).toEqual({ upside: null, status: "unknown", currencyMismatch: false, reliability: null });
    expect(digestPriceRead(0, "EUR", makeAnalysis())).toEqual({ upside: null, status: "unknown", currencyMismatch: false, reliability: null });
    expect(getExitSignal(0, "EUR", [makeAnalysis()])).toEqual({ triggered: false, fairValueBase: null, currencyMismatch: false });
  });

  it("gives the digest a status and no distance on a buy target that is not positive", () => {
    const worthless = makeAnalysis({ fairValueBear: 0, fairValueBase: 0, fairValueBull: 0 });
    expect(digestPriceRead(10, "EUR", worthless)).toEqual({ upside: null, status: "over", currencyMismatch: false, reliability: null });
  });

});

describe("readValuation — the reliability and the samples' range", () => {
  // The analysis itself is 70 / 100 / 125; its valuations sit around that base.
  const runJson = ({ bases = [96, 98, 100, 102, 104], crossCheck = 110, failedGates = [] as string[], margin = true } = {}) => {
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.75, intrinsic });
    return JSON.stringify({
      method: "DCF",
      sector: "Test",
      currency: "EUR",
      bear: scenario(70),
      base: scenario(100),
      bull: scenario(125),
      crossCheck: { method: "DDM", intrinsicPerShare: crossCheck, reconciliation: "x" },
      run: { samples: bases.map((base) => ({ method: "DCF", bear: base - 30, base, bull: base + 25 })), failedGates },
      ...(margin ? { marginOfSafety: { percent: 25, factors: [{ code: "base", points: 15, value: null }, { code: "scenario_width", points: 10, value: 0.9 }] } } : {}),
    });
  };

  it("reads both from the run", () => {
    const read = readValuation(makeAnalysis({ resultJson: runJson() }), eur(60))!;
    expect(read.reliability).toEqual({ level: "high", reasons: [] });
    expect(read.samplesRange).toEqual({ low: 96, high: 104, count: 5 });
  });

  it("has neither on an analysis saved without its run", () => {
    const read = readValuation(makeAnalysis(THREE_LENSES_25), eur(95))!;
    expect(read.reliability).toBeNull();
    expect(read.samplesRange).toBeNull();
  });

  it("does not depend on who chose the margin", () => {
    const read = readValuation(makeAnalysis({ resultJson: runJson({ margin: false }) }), eur(60))!;
    expect(read.mosSource).toBe("user");
    expect(read.reliability).toEqual({ level: "high", reasons: [] });
  });

  it("has no range from a single valuation, and still a reliability", () => {
    const read = readValuation(makeAnalysis({ resultJson: runJson({ bases: [100] }) }), eur(60))!;
    expect(read.samplesRange).toBeNull();
    expect(read.reliability).toEqual({ level: "high", reasons: [] });
  });

  it("never moves the verdict or its distance", () => {
    for (const price of [60, 75, 90, 100, 130]) {
      const shaky = readValuation(makeAnalysis({ resultJson: runJson({ bases: [60, 100, 140], crossCheck: 200, failedGates: ["dcf_recompute"] }) }), eur(price))!;
      const bare = readValuation(makeAnalysis(), eur(price))!;
      expect(shaky.reliability!.level).toBe("low");
      expect([shaky.verdict, shaky.distanceToBuyPct, shaky.buyTarget]).toEqual([bare.verdict, bare.distanceToBuyPct, bare.buyTarget]);
    }
  });

  it("measures the cross-check from the analysis's own base, not from the consensus", () => {
    // Consensus 90: 120 is 20% from the analysis's 100 and 33% from the consensus. The lens's
    // own base (80) is outside 96–104, the one reason.
    const read = readValuation(makeAnalysis({ ...ONE_LENS_25, resultJson: runJson({ crossCheck: 120 }) }), eur(60))!;
    expect(read.source).toBe("consensus");
    expect(read.reliability).toEqual({ level: "medium", reasons: ["lens_outside"] });
  });

  it("counts the price lost in the cone only when it can be compared", () => {
    const a = makeAnalysis({ resultJson: runJson() });
    expect(readValuation(a, eur(99))!.reliability).toEqual({ level: "medium", reasons: ["weak_signal"] });
    expect(readValuation(a, { price: 99, currency: "USD" })!.reliability).toEqual({ level: "high", reasons: [] });
    expect(readValuation(a, null)!.reliability).toEqual({ level: "high", reasons: [] });
    // The digest shows it beside a verdict only.
    expect(digestPriceRead(99, "EUR", a).reliability).toEqual({ level: "medium", reasons: ["weak_signal"] });
    expect(digestPriceRead(99, "USD", a).reliability).toBeNull();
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
});

describe("getExitSignal", () => {
  it("fires at a price equal to the intrinsic base, where the verdict still reads watch", () => {
    const signal = getExitSignal(100, "EUR", [makeAnalysis()]);
    expect(signal.triggered).toBe(true);
    expect(signal.fairValueBase).toBeCloseTo(100, 10);
    expect(getExitSignal(99.99, "EUR", [makeAnalysis()]).triggered).toBe(false);
  });
});
