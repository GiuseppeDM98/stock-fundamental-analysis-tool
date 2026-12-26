import { describe, it, expect } from "vitest";
import type { GateCode } from "@/lib/grounding/gate-codes";
import { ARITHMETIC_GATES, computeReliability, type ReliabilityInput } from "@/lib/report/reliability";

// Invented, round figures: a base of 100 and valuations around it.
const samplesAt = (...bases: number[]) => bases.map((base) => ({ method: "DCF", bear: base - 20, base, bull: base + 20 }));
const input = (overrides: Partial<ReliabilityInput> = {}): ReliabilityInput => ({
  samples: samplesAt(96, 98, 100, 102, 104),
  baseIntrinsic: 100,
  crossCheckIntrinsic: 110,
  lensBases: [],
  failedGates: [],
  signal: "clear",
  ...overrides,
});
const SPREAD = samplesAt(90, 95, 100, 105, 110); // 20% apart

describe("computeReliability", () => {
  it("is high with no signal on", () => {
    expect(computeReliability(input())).toEqual({ level: "high", reasons: [] });
  });

  it("is medium with one, low from two on, the reasons in a fixed order", () => {
    expect(computeReliability(input({ samples: SPREAD }))).toEqual({ level: "medium", reasons: ["samples_spread"] });
    expect(computeReliability(input({ samples: SPREAD, crossCheckIntrinsic: 130 }))).toEqual({ level: "low", reasons: ["samples_spread", "cross_check_far"] });
  });

  it("lists all six in that order", () => {
    const samples = SPREAD.map((s, i) => ({ ...s, method: i ? "DCF" : "P/E" }));
    expect(computeReliability(input({ samples, crossCheckIntrinsic: 40, lensBases: [130], failedGates: ["probabilities"], signal: "low" })).reasons).toEqual([
      "samples_spread",
      "methods_differ",
      "cross_check_far",
      "lens_outside",
      "gate_failed",
      "weak_signal",
    ]);
  });

  it("puts a lens outside the valuations' range, not away from the base", () => {
    expect(computeReliability(input({ samples: SPREAD, lensBases: [130] })).reasons).toContain("lens_outside");
    expect(computeReliability(input({ samples: SPREAD, lensBases: [70] })).reasons).toContain("lens_outside");
    expect(computeReliability(input({ samples: SPREAD, lensBases: [105, 90, 110] })).reasons).not.toContain("lens_outside");
  });

  it("counts the gates that redo a sum, and no other", () => {
    const failing = (code: GateCode) => computeReliability(input({ failedGates: [code] })).reasons;
    for (const code of ARITHMETIC_GATES) expect(failing(code)).toEqual(["gate_failed"]);
    for (const code of ["cross_check", "fixed_inputs", "multiple_vs_market", "sections_present", "method_by_profile", "implied_return"] as GateCode[]) expect(failing(code)).toEqual([]);
    expect([...ARITHMETIC_GATES].sort()).toEqual(
      ["basis_same", "cost_of_capital", "cross_check_basis", "dcf_recompute", "dividend_payable", "justified_ptbv", "lever_basis", "probabilities", "scenario_order", "sensitivity_center", "units_match"]
    );
  });

  it("counts a price too close to the base for the cone, and no weaker reading of it", () => {
    expect(computeReliability(input({ signal: "low" })).reasons).toEqual(["weak_signal"]);
    expect(computeReliability(input({ signal: "moderate" })).reasons).toEqual([]);
    expect(computeReliability(input({ signal: null })).reasons).toEqual([]);
  });

  it("with a single valuation compares nothing with it", () => {
    expect(computeReliability(input({ samples: samplesAt(100), lensBases: [300] }))).toEqual({ level: "high", reasons: [] });
    expect(computeReliability(input({ samples: [], lensBases: [300] }))).toEqual({ level: "high", reasons: [] });
  });

  it("gives no reason to a measure exactly on its threshold, whatever the binary noise", () => {
    // 1.5 against 1.2 is 25%, and 0.25000000000000006 in binary.
    expect(computeReliability(input({ baseIntrinsic: 1.2, crossCheckIntrinsic: 1.5 })).reasons).toEqual([]);
    // (2.2 − 1.9) / 2 is 15%, and 0.15000000000000013 in binary.
    expect(computeReliability(input({ samples: samplesAt(1.9, 2, 2.2) })).reasons).toEqual([]);
  });

  it("does not measure the cross-check without one", () => {
    expect(computeReliability(input({ crossCheckIntrinsic: null })).reasons).toEqual([]);
  });

  it("never calls high a stock valued at zero or less whose second method says otherwise", () => {
    expect(computeReliability(input({ samples: samplesAt(-2.1, -2, -1.9), baseIntrinsic: -2, crossCheckIntrinsic: 30 })).reasons).toEqual(["cross_check_far"]);
    expect(computeReliability(input({ samples: samplesAt(0), baseIntrinsic: 0, crossCheckIntrinsic: 50 })).reasons).toEqual(["cross_check_far"]);
    // Agreeing on it is no reason.
    expect(computeReliability(input({ samples: samplesAt(-2), baseIntrinsic: -2, crossCheckIntrinsic: -2.2 })).reasons).toEqual([]);
    expect(computeReliability(input({ samples: samplesAt(0), baseIntrinsic: 0, crossCheckIntrinsic: 0 })).reasons).toEqual([]);
  });

  it("tells methods apart by family, not by wording", () => {
    const named = (...methods: string[]) => computeReliability(input({ samples: samplesAt(99, 100, 101).map((s, i) => ({ ...s, method: methods[i] })) })).reasons;
    expect(named("EV/EBITDA", "EV/EBITDA (peers)", "ev/ebitda")).toEqual([]);
    // The rule of a holding offers either name for the sum of what it owns.
    expect(named("NAV", "SOTP", "NAV")).toEqual([]);
    expect(named("NAV", "P/B")).toEqual(["methods_differ"]);
    expect(named("P/E", "P/B", "P/E")).toEqual(["methods_differ"]);
    // Outside the known families the name itself decides.
    expect(named("Liquidation", "liquidation ", "Liquidation")).toEqual([]);
    expect(named("Liquidation", "Embedded value", "Liquidation")).toEqual(["methods_differ"]);
  });

  it("ignores a valuation that named no method when it counts the methods", () => {
    const samples = samplesAt(99, 100, 101).map((s, i) => ({ ...s, method: i ? "DCF" : "" }));
    expect(computeReliability(input({ samples })).reasons).toEqual([]);
  });
});
