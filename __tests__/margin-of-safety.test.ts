import { describe, it, expect, expectTypeOf } from "vitest";
import {
  applyMarginOfSafety,
  computeMarginOfSafety,
  majorityJudgments,
  type JudgmentLevel,
  type MosFactorCode,
  type MosInput,
  type ValuationJudgments,
} from "@/lib/report/margin-of-safety";
import type { ValuationSample } from "@/lib/report/valuation-samples";
import type { AnalystResult } from "@/components/report/types";

// Round, invented figures.
const samplesAt = (...bases: number[]): ValuationSample[] => bases.map((base) => ({ method: "DCF", bear: base - 10, base, bull: base + 10 }));
const judged = (cyclicality: JudgmentLevel, predictability: JudgmentLevel): ValuationJudgments => ({ cyclicality, predictability, note: "" });

/** Nothing adds a point: width 0.50, cross-check 10% away, spread 0.10, 2 billion, medium judgments. */
const QUIET: MosInput = {
  intrinsic: { bear: 80, base: 100, bull: 130 },
  crossCheckIntrinsic: 110,
  samples: samplesAt(95, 100, 105),
  marketCap: 2_000_000_000,
  judgments: judged("medium", "medium"),
};
const percentOf = (overrides: Partial<MosInput>) => computeMarginOfSafety({ ...QUIET, ...overrides }).percent;
const factorOf = (overrides: Partial<MosInput>, code: MosFactorCode) => computeMarginOfSafety({ ...QUIET, ...overrides }).factors.find((f) => f.code === code);

describe("computeMarginOfSafety", () => {
  it("starts from 15, and a measure exactly on its threshold adds nothing", () => {
    const margin = computeMarginOfSafety(QUIET);
    expect(margin.percent).toBe(15);
    expect(margin.factors.map((f) => [f.code, f.points])).toEqual([
      ["base", 15],
      ["scenario_width", 0],
      ["cross_check_far", 0],
      ["samples_spread", 0],
      ["small_cap", 0],
      ["cyclical", 0],
      ["unpredictable", 0],
    ]);
    // 125 is 25% away; 85-100-100 spreads 15%; exactly 300 million is not under it.
    expect(percentOf({ crossCheckIntrinsic: 125 })).toBe(15);
    expect(percentOf({ samples: samplesAt(85, 100, 100) })).toBe(15);
    expect(percentOf({ marketCap: 300_000_000 })).toBe(15);
    // 1.5 against 1.2 is 25% too, though (1.5 − 1.2) / 1.2 is 0.25000000000000006.
    expect(percentOf({ intrinsic: { bear: 1, base: 1.2, bull: 1.4 }, crossCheckIntrinsic: 1.5 })).toBe(15);
  });

  it("adds each factor's points just past its threshold", () => {
    expect(percentOf({ intrinsic: { bear: 80, base: 100, bull: 131 } })).toBe(20);
    expect(percentOf({ intrinsic: { bear: 60, base: 100, bull: 140 } })).toBe(20); // 0.80, not over it
    expect(percentOf({ intrinsic: { bear: 60, base: 100, bull: 141 } })).toBe(25);
    expect(percentOf({ crossCheckIntrinsic: 126 })).toBe(20);
    expect(percentOf({ crossCheckIntrinsic: 74 })).toBe(20); // far below counts as far above
    expect(percentOf({ samples: samplesAt(84, 100, 100) })).toBe(20);
    expect(percentOf({ marketCap: 299_000_000 })).toBe(20);
    expect(percentOf({ judgments: judged("high", "medium") })).toBe(20);
    expect(percentOf({ judgments: judged("medium", "low") })).toBe(20);
  });

  it("measures the width of scenarios written out of order as of the same three in order", () => {
    expect(factorOf({ intrinsic: { bear: 130, base: 100, bull: 60 } }, "scenario_width")).toEqual({ code: "scenario_width", points: 5, value: 0.7 });
    expect(factorOf({ intrinsic: { bear: 60, base: 100, bull: 130 } }, "scenario_width")).toEqual({ code: "scenario_width", points: 5, value: 0.7 });
  });

  it("gives no points for the reassuring levels", () => {
    expect(percentOf({ judgments: judged("low", "high") })).toBe(15);
  });

  it("stops at 40, with every factor still listed", () => {
    const margin = computeMarginOfSafety({
      intrinsic: { bear: 60, base: 100, bull: 145 },
      crossCheckIntrinsic: 130,
      samples: samplesAt(90, 100, 110),
      marketCap: 120_000_000,
      judgments: judged("high", "low"),
    });
    expect(margin.factors.reduce((sum, f) => sum + f.points, 0)).toBe(50);
    expect(margin.percent).toBe(40);
  });

  it("says null, with no points, for a measure that could not be taken", () => {
    expect(factorOf({ marketCap: null }, "small_cap")).toEqual({ code: "small_cap", points: 0, value: null });
    expect(factorOf({ samples: samplesAt(100) }, "samples_spread")).toEqual({ code: "samples_spread", points: 0, value: null });
    expect(factorOf({ crossCheckIntrinsic: null }, "cross_check_far")).toEqual({ code: "cross_check_far", points: 0, value: null });
    expect(factorOf({ judgments: null }, "cyclical")).toEqual({ code: "cyclical", points: 0, value: null });
    // A base worth nothing or less has no width to divide by.
    expect(factorOf({ intrinsic: { bear: -5, base: 0, bull: 5 } }, "scenario_width")).toEqual({ code: "scenario_width", points: 0, value: null });
  });

  it("reads the valuation and the company, never the investor", () => {
    // Checked by `npm run typecheck`: a position, a cost basis or a preferred margin in the
    // input would tie the buy price to who is asking.
    expectTypeOf<keyof MosInput>().toEqualTypeOf<"intrinsic" | "crossCheckIntrinsic" | "samples" | "marketCap" | "judgments">();
  });
});

describe("majorityJudgments", () => {
  const all = (cyclicality: JudgmentLevel[], predictability: JudgmentLevel[]) => cyclicality.map((c, i) => judged(c, predictability[i]));

  it("takes the most frequent level of each, the more prudent one on a tie", () => {
    const tie = all(["high", "high", "medium", "medium", "low"], ["low", "low", "high", "high", "medium"]);
    expect(majorityJudgments(tie, "note")).toEqual({ cyclicality: "high", predictability: "low", note: "note" });
    const clear = all(["low", "low", "low", "high", "high"], ["high", "high", "high", "low", "low"]);
    expect(majorityJudgments(clear, "")).toMatchObject({ cyclicality: "low", predictability: "high" });
  });

  it("counts the samples that judged, and is null when none did", () => {
    expect(majorityJudgments([undefined, judged("low", "high"), undefined], "")).toMatchObject({ cyclicality: "low", predictability: "high" });
    expect(majorityJudgments([undefined, undefined], "")).toBeNull();
    expect(majorityJudgments([], "")).toBeNull();
  });
});

describe("applyMarginOfSafety", () => {
  const result = (base: Partial<AnalystResult["base"]>): AnalystResult => ({
    method: "DCF",
    sector: "",
    currency: "EUR",
    bull: { fairValue: 0.3, intrinsic: 0.3 },
    base: { fairValue: 0.2, intrinsic: 0.2, probability: 0.5, ...base },
    bear: { fairValue: 0.1, intrinsic: 0.1 },
  });

  it("writes each buy price from the intrinsic value, unrounded, and keeps the rest", () => {
    const priced = applyMarginOfSafety(result({}), 33);
    expect(priced.base.fairValue).toBeCloseTo(0.134, 10); // 0.13 to the cent
    expect(priced.bull.fairValue).toBeCloseTo(0.201, 10);
    expect(priced.bear.fairValue).toBeCloseTo(0.067, 10);
    expect(priced.base).toMatchObject({ intrinsic: 0.2, probability: 0.5 });
  });

  it("leaves no binary noise in a buy price: a price equal to it to the cent is a buy", () => {
    // 22 × (1 − 30 / 100) is 15.399999999999999.
    const priced = applyMarginOfSafety(result({ intrinsic: 22 }), 30);
    expect(priced.base.fairValue).toBe(15.4);
  });

  it("does not discount twice: it starts from the intrinsic value, not from the buy price", () => {
    const once = applyMarginOfSafety(result({}), 25);
    expect(applyMarginOfSafety(once, 25)).toEqual(once);
  });

  it("throws on a scenario without an intrinsic value", () => {
    expect(() => applyMarginOfSafety(result({ intrinsic: undefined }), 25)).toThrow("without an intrinsic value");
  });
});
