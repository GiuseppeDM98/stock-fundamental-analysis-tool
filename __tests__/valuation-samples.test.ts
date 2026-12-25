import { describe, it, expect } from "vitest";
import { MIN_VALID_SAMPLES, VALUATION_SAMPLES, intrinsicTriple, pickMedianSample, samplesSpread, valuationSampleCount, type ValuationSample } from "@/lib/report/valuation-samples";
import type { AnalystResult, Scenario } from "@/components/report/types";

const bridge = (intrinsicPerShare: number) => ({ driver: "EBITDA", driverValue: 200, driverYear: 2025, multiple: 8, netDebt: 0, minorities: 0, shares: 100, intrinsicPerShare });
const at = (intrinsic: number): Scenario => ({ fairValue: intrinsic * 0.75, bridge: bridge(intrinsic) });
/** A candidate with this base, a bear 2 under it and a bull 3 over it. */
const candidate = (base: number, index = 0, method = "EV/EBITDA") => ({
  index,
  result: { method, sector: "", currency: "EUR", bear: at(base - 2), base: at(base), bull: at(base + 3) } as AnalystResult,
});
const sample = (base: number): ValuationSample => ({ method: "P/B", bear: base - 1, base, bull: base + 1 });

describe("pickMedianSample", () => {
  it("keeps the candidate with the median base and lists them all by base, whatever the arrival order", () => {
    const candidates = [10, 14, 11, 20, 12].map((base, i) => candidate(base, i + 1));
    const picked = pickMedianSample(candidates, 0.25)!;
    expect(picked.chosen).toBe(candidates[4]);
    expect(picked.samples.map((s) => s.base)).toEqual([10, 11, 12, 14, 20]);
    expect(picked.samples[0]).toEqual({ method: "EV/EBITDA", bear: 8, base: 10, bull: 13 });
  });

  it("with an even count keeps the lower of the two central ones", () => {
    expect(pickMedianSample([20, 10, 14, 11].map((b) => candidate(b)), 0.25)!.chosen.result.base.bridge!.intrinsicPerShare).toBe(11);
  });

  it("gives nothing under the minimum, which the caller may lower to one", () => {
    expect(pickMedianSample([candidate(10), candidate(11)], 0.25)).toBeNull();
    expect(pickMedianSample([], 0.25, 0)).toBeNull();
    const alone = candidate(10);
    const picked = pickMedianSample([alone], 0.25, 1)!;
    expect(picked.chosen).toBe(alone);
    expect(picked.samples).toHaveLength(1);
  });

  it("trims a method, so that one written with a space more is not a second one", () => {
    const picked = pickMedianSample([candidate(10, 1, "DCF"), candidate(11, 2, "DCF "), candidate(12, 3, " ")], 0.25)!;
    expect(picked.samples.map((s) => s.method)).toEqual(["DCF", "DCF", ""]);
  });

  it("on equal bases keeps the order the candidates came in", () => {
    expect(pickMedianSample([candidate(12, 1), candidate(12, 2), candidate(15, 3)], 0.25)!.chosen.index).toBe(2);
  });
});

describe("samplesSpread", () => {
  it("is the range over the median", () => {
    expect(samplesSpread([52, 40, 46, 44, 48].map(sample))).toBeCloseTo(12 / 46, 10);
    // Four bases: over the mean of the two central ones, 45; the mean of all is 47.
    expect(samplesSpread([40, 44, 46, 58].map(sample))).toBeCloseTo(18 / 45, 10);
  });

  it("is null for one valuation and on a zero median", () => {
    expect(samplesSpread([sample(40)])).toBeNull();
    expect(samplesSpread([-1, 0, 1].map(sample))).toBeNull();
  });
});

describe("intrinsicTriple", () => {
  it("reads the bridge's own figure, and grosses the buy target up without one", () => {
    const result = { ...candidate(10).result, base: { fairValue: 9, bridge: bridge(13) }, bull: { fairValue: 15 } };
    expect(intrinsicTriple(result, 0.25)).toEqual({ bear: 8, base: 13, bull: 20 });
  });
});

describe("valuationSampleCount", () => {
  it("leaves no room for two groups of valid valuations: the minimum is more than half", () => {
    expect(MIN_VALID_SAMPLES * 2).toBeGreaterThan(VALUATION_SAMPLES);
  });

  it("is five on Claude and one on DeepSeek", () => {
    expect(valuationSampleCount("claude-opus-5-5")).toBe(5);
    expect(valuationSampleCount("claude-opus-4-8")).toBe(5);
    expect(valuationSampleCount("deepseek-v4-pro")).toBe(1);
    expect(valuationSampleCount("deepseek-flash")).toBe(1);
  });
});
