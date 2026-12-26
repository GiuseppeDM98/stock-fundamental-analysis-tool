// The gates on the declared levers: each case is worked out by hand on invented figures.
import { describe, it, expect } from "vitest";
import { checkCostOfCapital, checkDcfRecompute, checkFixedInputs, checkLeverBasis, recomputeDcf } from "@/lib/grounding/declared-levers";
import type { CostOfCapital, DcfDeclaration, DcfScenario, LeverBasis, ValuationBridge } from "@/components/report/types";
import type { UpdateFacts } from "@/lib/report/update-facts";

const NEW = 2; // a result the server stamped
const OLD = 1; // a result saved before the declarations

// Ke 3.50 + 0.90 × 5.5 = 8.45; no debt, so the WACC is the Ke.
const EQUITY: CostOfCapital = {
  riskFree: 3.5, equityRiskPremium: 5.5, beta: 0.9, extraPremium: 0, costOfEquity: 8.45,
  costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 8.45,
};
const FACTS: UpdateFacts = {
  riskFree: { value: 3.5, asOf: "2026-11-02", source: null },
  beta: { value: 0.9, kind: "company", asOf: null, source: null },
  netDebt: { value: 400, perimeter: null, asOf: null, source: null },
  sharesOutstanding: { value: 100, asOf: null, source: null },
};

// 100/1.1 + 110/1.21 + 121/1.331 = 272.73; 121 × 1.02 / 0.08 / 1.331 = 1159.09.
const FLOWS: DcfScenario = { flows: [100, 110, 121], discountRate: 10, terminalGrowth: 2, enterpriseValue: 1431.82 };
const DCF: DcfDeclaration = { flowKind: "FCFF", perimeter: "after tax and capex", firstYear: 2026, bull: FLOWS, base: FLOWS, bear: FLOWS };
// (1431.82 − 400 − 31.82) / 100 = 10.00 a share.
const BRIDGE: ValuationBridge = { driver: "EV", driverValue: 1431.82, driverYear: 2026, netDebt: 400, minorities: 31.82, shares: 100, intrinsicPerShare: 10 };
const BRIDGES = { bull: BRIDGE, base: BRIDGE, bear: BRIDGE };

describe("the printed sum", () => {
  it("shows the decimals the sum used, so the reader's own sum agrees", () => {
    // 4.33 + 0.6643 × 5.5 = 7.98; a beta printed as 0.66 would give 7.96.
    const gate = checkCostOfCapital({ ...EQUITY, riskFree: 4.33, beta: 0.6643, costOfEquity: 7.98, wacc: 7.98 }, 7.98, NEW);
    expect(gate.detail).toContain("Ke 4.33 + 0.6643 × 5.50 + 0.00 = 7.98");
    const facts = { ...FACTS, beta: { ...FACTS.beta!, value: 0.6643 } };
    expect(checkFixedInputs({ ...EQUITY, beta: 0.6643 }, facts, undefined, NEW).detail).toContain("beta 0.6643 vs 0.6643");
    // (13.54 − 2.25) / (9.83 − 2.25) = 1.489.
    const formula: LeverBasis = { kind: "formula", anchorValue: null, roe: 13.54, growth: 2.25, note: "" };
    expect(checkLeverBasis(formula, 1.49, null, true, 9.83, NEW).detail).toContain("(13.54 − 2.25) / (9.83 − 2.25) = 1.49x");
    const history: LeverBasis = { kind: "history", anchorValue: 7.84, roe: null, growth: null, note: "" };
    expect(checkLeverBasis(history, 8.1, [{ name: "median", value: 7.8 }], false, 9, NEW).detail).toContain("anchor 7.84x = median of own history · applied 8.10x, 3.3%");
  });

  it("names a net debt and a share count the web update did not find, without judging them", () => {
    const gate = checkFixedInputs(EQUITY, { ...FACTS, netDebt: null, sharesOutstanding: null }, BRIDGE, NEW);
    expect(gate).toMatchObject({ status: "pass", detail: expect.stringContaining("net debt not found by the web update · shares not found by the web update") });
  });
});

describe("recomputeDcf", () => {
  it("discounts each flow at the end of its year and adds the Gordon value", () => {
    const re = recomputeDcf(FLOWS);
    if (!re.ok) throw new Error(re.reason);
    expect(re.enterpriseValue).toBeCloseTo(1431.82, 1);
    expect(re.terminalShare).toBeCloseTo(0.8095, 3);
  });

  it("refuses a rate equal to the growth, and a sum that is not positive", () => {
    expect(recomputeDcf({ ...FLOWS, discountRate: 2 })).toEqual({ ok: false, reason: "rate_le_growth" });
    expect(recomputeDcf({ ...FLOWS, flows: [-100, -110, -121] })).toEqual({ ok: false, reason: "non_positive" });
  });
});

describe("checkCostOfCapital", () => {
  it("passes a sum that adds up, on equity alone and with debt in the structure", () => {
    expect(checkCostOfCapital(EQUITY, 8.45, NEW).status).toBe("pass");
    // 9.0 × 0.8 + 5 × 0.8 × 0.2 = 8.0
    const withDebt = { ...EQUITY, beta: 1, costOfEquity: 9, costOfDebt: 5, taxRate: 20, debtWeight: 20, wacc: 8 };
    const gate = checkCostOfCapital(withDebt, 8, NEW);
    expect(gate.status).toBe("pass");
    expect(gate.detail).toBe("Ke 3.50 + 1.00 × 5.50 + 0.00 = 9.00 (declared 9.00) · WACC 9.00 × 80% + 5.00 × (1 − 20%) × 20% = 8.00 (declared 8.00, used 8.00)");
  });

  it("fails a cost of equity or a WACC that does not follow from its pieces", () => {
    expect(checkCostOfCapital({ ...EQUITY, costOfEquity: 8 }, 8.45, NEW).status).toBe("fail");
    expect(checkCostOfCapital({ ...EQUITY, wacc: 8 }, 8, NEW).status).toBe("fail");
  });

  it("fails a negative extra premium, and a rate used that is not the declared WACC", () => {
    expect(checkCostOfCapital({ ...EQUITY, extraPremium: -0.5, costOfEquity: 7.95, wacc: 7.95 }, 7.95, NEW).status).toBe("fail");
    expect(checkCostOfCapital(EQUITY, 7.5, NEW).status).toBe("fail");
  });

  it("accepts a sum rounded to one decimal at each step, and a difference that is exactly the tolerance", () => {
    // Ke 3.61 + 0.9 × 5.5 = 8.56 → 8.6; from it 8.6 × 0.85 + 4 × 0.75 × 0.15 = 7.76 → 7.8.
    const rounded = { ...EQUITY, riskFree: 3.61, costOfEquity: 8.6, costOfDebt: 4, taxRate: 25, debtWeight: 15, wacc: 7.8 };
    expect(checkCostOfCapital(rounded, 7.8, NEW).status).toBe("pass");
    // 8.25 declared 8.30: 0.05000000000000071 in floating point.
    expect(checkCostOfCapital({ ...EQUITY, riskFree: 3.3, costOfEquity: 8.3, wacc: 8.3 }, 8.3, NEW).status).toBe("pass");
  });

  it("fails a WACC written as a fraction, and a whole set of them, whose differences are all tiny", () => {
    expect(checkCostOfCapital({ ...EQUITY, wacc: 0.085 }, 0.085, NEW).status).toBe("fail");
    const all = { ...EQUITY, riskFree: 0.035, equityRiskPremium: 0.055, costOfEquity: 0.0845, wacc: 0.0845 };
    expect(checkCostOfCapital(all, 0.0845, NEW)).toMatchObject({ status: "fail", detail: "rates written as fractions, not percentage points" });
  });

  it("never reads a missing tax rate or cost of debt as zero", () => {
    const gate = checkCostOfCapital({ ...EQUITY, debtWeight: 20, costOfDebt: 5, taxRate: null, wacc: 7.76 }, 7.76, NEW);
    expect(gate).toMatchObject({ status: "fail", detail: "cost of debt or tax rate missing" });
  });

  it("a missing declaration fails on the contract that asks for it, and is unavailable before", () => {
    expect(checkCostOfCapital(undefined, 8, NEW)).toMatchObject({ status: "fail", detail: "not declared, or malformed" });
    expect(checkCostOfCapital(undefined, 8, OLD)).toMatchObject({ status: "unavailable", detail: "saved before this check" });
    const missing = (name: string) => ({ status: "fail", detail: `missing: ${name}` });
    expect(checkCostOfCapital({ ...EQUITY, beta: null }, 8.45, NEW)).toMatchObject(missing("beta"));
    // The weight of debt is not zero because it was left out, nor the rate used the WACC.
    expect(checkCostOfCapital({ ...EQUITY, debtWeight: null }, 8.45, NEW)).toMatchObject(missing("debt weight"));
    expect(checkCostOfCapital(EQUITY, null, NEW)).toMatchObject(missing("assumptions.wacc"));
    expect(checkCostOfCapital({ ...EQUITY, extraPremium: null }, 8.45, NEW)).toMatchObject(missing("extra premium"));
    // Ke 8.45 × 1.2 = 10.14: the sum holds, the weight does not.
    expect(checkCostOfCapital({ ...EQUITY, debtWeight: -20, wacc: 10.14 }, 10.14, NEW).status).toBe("fail");
  });
});

describe("checkFixedInputs", () => {
  const bridge = { netDebt: 440, shares: 100 };

  it("passes the facts' own inputs and shows the distance of net debt and shares without judging it", () => {
    const gate = checkFixedInputs(EQUITY, FACTS, { netDebt: 4000, shares: 100 }, NEW);
    expect(gate.status).toBe("pass");
    expect(gate.detail).toContain("not judged, distance from the latest published: net debt 900.0%, shares 0.0%");
  });

  it("fails another premium, another risk-free rate, and a beta more than 0.10 away", () => {
    expect(checkFixedInputs({ ...EQUITY, equityRiskPremium: 4.5 }, FACTS, bridge, NEW).status).toBe("fail");
    expect(checkFixedInputs({ ...EQUITY, riskFree: 3.2 }, FACTS, bridge, NEW).status).toBe("fail");
    expect(checkFixedInputs({ ...EQUITY, beta: 1.05 }, FACTS, bridge, NEW).status).toBe("fail");
    expect(checkFixedInputs({ ...EQUITY, beta: 0.98 }, FACTS, bridge, NEW).status).toBe("pass");
    // Exactly 0.10 away is not above 0.10, whatever floating point says (1.1 − 1.0 > 0.1).
    const atOne = { ...FACTS, beta: { ...FACTS.beta!, value: 1 } };
    expect(checkFixedInputs({ ...EQUITY, beta: 1.1 }, atOne, bridge, NEW).status).toBe("pass");
  });

  it("never matches a beta outside 0.3–2.5, and does not hold the valuation to one found there", () => {
    const found = (value: number) => ({ ...FACTS, beta: { ...FACTS.beta!, value } });
    // Its own, on a found beta no rate can stand on: not compared, and the premium still judged.
    expect(checkFixedInputs({ ...EQUITY, beta: 0.8 }, found(0.149), bridge, NEW)).toMatchObject({
      status: "unavailable",
      detail: expect.stringContaining("beta 0.80 its own: the 0.149 found is outside the plausible range 0.3–2.5"),
    });
    expect(checkFixedInputs({ ...EQUITY, beta: 0.8, equityRiskPremium: 4.5 }, found(0.149), bridge, NEW).status).toBe("fail");
    // The found one written back, one near a plausible one, or one where none was found.
    expect(checkFixedInputs({ ...EQUITY, beta: 0.149 }, found(0.149), bridge, NEW)).toMatchObject({ status: "fail", detail: expect.stringContaining("beta 0.149 outside the plausible range") });
    expect(checkFixedInputs({ ...EQUITY, beta: 0.28 }, found(0.35), bridge, NEW).status).toBe("fail");
    expect(checkFixedInputs({ ...EQUITY, beta: 3 }, { ...FACTS, beta: null }, bridge, NEW).status).toBe("fail");
    // The ends of the range are inside it.
    expect(checkFixedInputs({ ...EQUITY, beta: 0.3 }, found(0.3), bridge, NEW).status).toBe("pass");
    expect(checkFixedInputs({ ...EQUITY, beta: 2.5 }, found(2.5), bridge, NEW).status).toBe("pass");
    expect(checkFixedInputs({ ...EQUITY, beta: null }, found(0.149), bridge, NEW).status).toBe("fail");
  });

  it("never passes on the premium alone: an input with no fact is unavailable, a fact with no input a fail", () => {
    const noBeta = checkFixedInputs(EQUITY, { ...FACTS, beta: null }, bridge, NEW);
    expect(noBeta).toMatchObject({ status: "unavailable", detail: expect.stringContaining("risk-free 3.50 vs 3.50 · beta not found by the web update") });
    expect(checkFixedInputs({ ...EQUITY, riskFree: 7 }, { ...FACTS, beta: null }, bridge, NEW).status).toBe("fail");
    expect(checkFixedInputs({ ...EQUITY, riskFree: null }, FACTS, bridge, NEW)).toMatchObject({ status: "fail", detail: expect.stringContaining("risk-free n/a vs 3.50") });
  });

  it("is unavailable on an older result, and fails a new one whose notes lost the block", () => {
    expect(checkFixedInputs(EQUITY, FACTS, bridge, OLD)).toMatchObject({ status: "unavailable", detail: "saved before this check" });
    const lost = checkFixedInputs(EQUITY, null, bridge, NEW);
    expect(lost.status).toBe("fail");
    expect(lost.detail).toContain("no facts block in the web update");
  });

  it("shows no distance without a bridge on the dataset's scale, nor a net debt on an equity bridge or against a zero", () => {
    expect(checkFixedInputs(EQUITY, FACTS, undefined, NEW).detail).not.toContain("net debt");
    const equity = checkFixedInputs(EQUITY, FACTS, { netDebt: null, shares: 100 }, NEW).detail;
    expect(equity).not.toContain("net debt");
    expect(equity).toContain("shares 0.0%");
    const zero = { ...FACTS, netDebt: { ...FACTS.netDebt!, value: 0 }, sharesOutstanding: { ...FACTS.sharesOutstanding!, value: 0 } };
    expect(checkFixedInputs(EQUITY, zero, bridge, NEW).detail).not.toContain("net debt");
    // A published count of zero is one nobody found.
    expect(checkFixedInputs(EQUITY, zero, bridge, NEW).detail).toContain("shares not found by the web update");
  });
});

describe("checkLeverBasis", () => {
  const basis = (over: Partial<LeverBasis>): LeverBasis => ({ kind: "history", anchorValue: null, roe: null, growth: null, note: "", ...over });

  it("redoes the justified P/B, and only that formula", () => {
    // (12 − 3) / (9 − 3) = 1.50
    const formula = basis({ kind: "formula", roe: 12, growth: 3 });
    expect(checkLeverBasis(formula, 1.5, null, true, 9, NEW).status).toBe("pass");
    expect(checkLeverBasis(formula, 1.8, null, true, 9, NEW).status).toBe("fail");
    // (8.5 − 2) / (9.5 − 2) = 0.867, written 0.9x: 3.8% away, and only its rounding.
    expect(checkLeverBasis(basis({ kind: "formula", roe: 8.5, growth: 2 }), 0.9, null, true, 9.5, NEW).status).toBe("pass");
    // (6 − 2) / (12 − 2) = 0.40 against 0.45: a second decimal is no rounding to one.
    expect(checkLeverBasis(basis({ kind: "formula", roe: 6, growth: 2 }), 0.45, null, true, 12, NEW).status).toBe("fail");
    expect(checkLeverBasis(formula, 1.5, null, true, 3, NEW).status).toBe("fail");
    expect(checkLeverBasis(formula, 1.5, null, false, 9, NEW)).toMatchObject({ status: "unavailable", detail: "formula: only P/B is recomputable" });
  });

  it("finds a history anchor among the printed statistics, to the printed decimal", () => {
    // toFixed prints 0.85 as 0.8; a reader rounds it to 0.9. Both quote the same median.
    for (const anchorValue of [0.8, 0.85, 0.9]) {
      expect(checkLeverBasis(basis({ anchorValue }), 0.9, [{ name: "median", value: 0.85 }], true, 9, NEW).status).toBe("pass");
    }
    const named = checkLeverBasis(basis({ anchorValue: 9.4 }), 10, [{ name: "same-basis median", value: 9.44 }], false, null, NEW);
    expect(named.status).toBe("pass");
    expect(named.detail).toBe("anchor 9.4x = same-basis median of own history · applied 10.00x, 6.4% from the anchor");
  });

  it("fails an anchor that is no statistic of the history, or is not positive or not given", () => {
    const stats = [0.7, 0.85, 1.2].map((value, i) => ({ name: `s${i}`, value }));
    expect(checkLeverBasis(basis({ anchorValue: 1 }), 1, stats, true, 9, NEW).status).toBe("fail");
    expect(checkLeverBasis(basis({ anchorValue: 0 }), 1, stats, true, 9, NEW)).toMatchObject({ status: "fail", detail: "history: anchor not positive" });
    expect(checkLeverBasis(basis({}), 1, stats, true, 9, NEW)).toMatchObject({ status: "fail", detail: "history: no anchor value" });
  });

  it("says it cannot redo a peer or a judgment, a method with no multiple or a history the dataset lacks", () => {
    expect(checkLeverBasis(basis({ kind: "peers", anchorValue: 8 }), 8, null, false, null, NEW)).toMatchObject({ status: "unavailable", detail: "peers: not recomputable · applied 8.00x" });
    expect(checkLeverBasis(undefined, undefined, null, false, null, NEW)).toMatchObject({ status: "unavailable", detail: "the method applies no multiple" });
    expect(checkLeverBasis(basis({ anchorValue: 8 }), 8, null, false, null, NEW).status).toBe("unavailable");
    expect(checkLeverBasis(undefined, 8, null, false, null, NEW)).toMatchObject({ status: "fail", detail: "not declared, or malformed" });
  });
});

describe("checkDcfRecompute", () => {
  it("does not fail a value per share in another currency than the bridge, nor pass it", () => {
    // 10.00 a share in the statements' currency, 9.00 in the share's at a rate of 0.90.
    const converted = { ...BRIDGE, intrinsicPerShare: 9 };
    const abroad = { bull: converted, base: converted, bear: converted };
    expect(checkDcfRecompute(DCF, true, abroad, 10, NEW, false)).toMatchObject({ status: "unavailable", detail: expect.stringContaining("per share not checked: two currencies, or an unknown one") });
    expect(checkDcfRecompute(DCF, true, abroad, 10, NEW).status).toBe("fail");
    // A bridge already in the share's currency closes and passes; a wrong driver still fails.
    expect(checkDcfRecompute(DCF, true, BRIDGES, 10, NEW, false).status).toBe("pass");
    expect(checkDcfRecompute(DCF, true, { ...abroad, base: { ...converted, driverValue: 900 } }, 10, NEW, false).status).toBe("fail");
  });

  it("passes three sums that match their flows and their bridges, with the terminal share", () => {
    const gate = checkDcfRecompute(DCF, true, BRIDGES, 10, NEW);
    expect(gate.status).toBe("pass");
    expect(gate.detail).toContain("base 1432 vs 1432 recomputed · terminal 81%");
  });

  it("fails a declared value that is not the sum, a bridge on another driver, and a scenario with no bridge", () => {
    expect(checkDcfRecompute({ ...DCF, base: { ...FLOWS, enterpriseValue: 1600 } }, true, { ...BRIDGES, base: { ...BRIDGE, driverValue: 1600, intrinsicPerShare: 11.68 } }, 10, NEW).status).toBe("fail");
    const wrongDriver = checkDcfRecompute(DCF, true, { ...BRIDGES, base: { ...BRIDGE, driverValue: 0.4 * 1431.82 } }, 10, NEW);
    expect(wrongDriver.status).toBe("fail");
    expect(wrongDriver.detail).toContain("≠ bridge");
    const noBridge = checkDcfRecompute(DCF, true, { bull: BRIDGE, base: BRIDGE }, 10, NEW);
    expect(noBridge.status).toBe("fail");
    expect(noBridge.detail).toContain("no bridge");
  });

  it("fails a per-share value that does not follow from its bridge: nothing else redoes that step for a DCF", () => {
    const gate = checkDcfRecompute(DCF, true, { ...BRIDGES, base: { ...BRIDGE, intrinsicPerShare: 12 } }, 10, NEW);
    expect(gate.status).toBe("fail");
    expect(gate.detail).toContain("per share 12.00 vs 10.00 from the bridge");
    const cents = { ...BRIDGE, shares: BRIDGE.shares * 80, intrinsicPerShare: 0.1562 };
    expect(checkDcfRecompute(DCF, true, { ...BRIDGES, base: cents }, 10, NEW).detail).toContain("per share 0.1562 vs 0.125 from the bridge");
    expect(checkDcfRecompute(DCF, true, { ...BRIDGES, base: { ...BRIDGE, shares: 0 } }, 10, NEW).status).toBe("fail");
  });

  it("accepts a penny share rounded to the cent, and a wiped-out scenario declared at zero", () => {
    // (1431.82 − 400 − 31.82) / 6536 = 0.153, written 0.15: 2% away, half a cent.
    const penny = { ...BRIDGE, shares: 6536, intrinsicPerShare: 0.15 };
    expect(checkDcfRecompute(DCF, true, { ...BRIDGES, bear: penny }, 10, NEW).status).toBe("pass");
    const wiped = { ...BRIDGE, netDebt: 1600, minorities: 0, intrinsicPerShare: 0 };
    expect(checkDcfRecompute(DCF, true, { ...BRIDGES, bear: wiped }, 10, NEW).status).toBe("pass");
    expect(checkDcfRecompute(DCF, true, { ...BRIDGES, bear: { ...wiped, intrinsicPerShare: 2 } }, 10, NEW).status).toBe("fail");
  });

  // What the bridge gives is 1000 / shares; the tolerance is what rounding can explain.
  it.each([
    ["0.1125 on 0.1080 is not a rounding, 4% away", 0.1125, 1000 / 0.108, "fail"],
    ["0.153 on 0.1575, 3% away", 0.153, 1000 / 0.1575, "fail"],
    ["0.15 on 0.1546 may be one", 0.15, 1000 / 0.1546, "pass"],
    ["0.10, which JSON writes 0.1, allows half a cent and no more", 0.1, 1000 / 0.104, "pass"],
    ["0.10 on 0.106", 0.1, 1000 / 0.106, "fail"],
    ["a whole 1 allows half a cent too, not half a unit", 1, 1000 / 1.02, "fail"],
    ["0.004 on 0.0043", 0.004, 1000 / 0.0043, "pass"],
    ["0.004 on 0.0047: half of the last decimal, not a whole one", 0.004, 1000 / 0.0047, "fail"],
    ["within 1% always passes, however many decimals", 0.1125, 1000 / 0.1134, "pass"],
  ])("a value per share may differ from its bridge by its own rounding: %s", (_name, intrinsicPerShare, shares, status) => {
    expect(checkDcfRecompute(DCF, true, { ...BRIDGES, bear: { ...BRIDGE, shares, intrinsicPerShare } }, 10, NEW).status).toBe(status);
  });

  it("a bridge written in whole millions does not fail the exact value it was rounded from", () => {
    // EV 24.6 − 7.2 over 160 shares = 0.10875; the rounded bridge gives (25 − 7) / 160 = 0.1125.
    const coarse = { ...BRIDGE, driverValue: 25, netDebt: 7, minorities: 0, shares: 160, intrinsicPerShare: 0.1088 };
    const dcf: DcfDeclaration = { ...DCF, bear: { ...FLOWS, flows: FLOWS.flows.map((f) => (f * 25) / FLOWS.enterpriseValue), enterpriseValue: 25 } };
    const gate = checkDcfRecompute(dcf, true, { ...BRIDGES, bear: coarse }, 10, NEW);
    expect(gate.status).toBe("pass");
    // Not in silence: only rounding explains it.
    expect(gate.detail).toContain("per share 0.1088 vs 0.1125 from the bridge, within rounding");
    // The minorities are a figure of the bridge as much as the debt.
    const minorities = { ...coarse, netDebt: 0, minorities: 7 };
    expect(checkDcfRecompute(dcf, true, { ...BRIDGES, bear: minorities }, 10, NEW).status).toBe("pass");
    // The same gap with the bridge to two decimals is an error.
    const fine = { ...coarse, driverValue: 25.01, netDebt: 7.01 };
    expect(checkDcfRecompute(dcf, true, { ...BRIDGES, bear: fine }, 10, NEW).status).toBe("fail");
    // Shares in billions are coarse too: 21.4 written 21 moves 4.01 / 21.4 = 0.1874 by 1.9%.
    const billions = { ...coarse, driverValue: 4.01, netDebt: 0, shares: 21, intrinsicPerShare: 0.1874 };
    const small: DcfDeclaration = { ...DCF, bear: { ...FLOWS, flows: FLOWS.flows.map((f) => (f * 4.01) / FLOWS.enterpriseValue), enterpriseValue: 4.01 } };
    expect(checkDcfRecompute(small, true, { ...BRIDGES, bear: billions }, 10, NEW).status).toBe("pass");
    // No debt is an exact zero, not a rounded one: 0.104 on 4.01 / 40 = 0.1003 is an error.
    const noDebt = { ...billions, shares: 40.05, intrinsicPerShare: 0.104 };
    expect(checkDcfRecompute(small, true, { ...BRIDGES, bear: noDebt }, 10, NEW).status).toBe("fail");
    // An exact match says nothing of rounding.
    expect(checkDcfRecompute(DCF, true, BRIDGES, 10, NEW).detail).not.toContain("within rounding");
  });

  it("a value declared at zero stands on a bridge under half a cent, not under a whole one", () => {
    const zero = (perShare: number) => checkDcfRecompute(DCF, true, { ...BRIDGES, bear: { ...BRIDGE, shares: 1000 / perShare, intrinsicPerShare: 0 } }, 10, NEW).status;
    expect([zero(0.004), zero(0.008)]).toEqual(["pass", "fail"]);
  });

  it("fails an equity value (FCFE) with debt taken off it again", () => {
    const fcfe: DcfDeclaration = { ...DCF, flowKind: "FCFE" };
    const twice = checkDcfRecompute(fcfe, true, BRIDGES, 10, NEW);
    expect(twice.status).toBe("fail");
    expect(twice.detail).toContain("debt taken off an equity value");
    const equity = { ...BRIDGE, netDebt: 0, minorities: 0, intrinsicPerShare: 14.32 };
    expect(checkDcfRecompute(fcfe, true, { bull: equity, base: equity, bear: equity }, 10, NEW).status).toBe("pass");
  });

  it("writes the small values of a dataset in billions with their decimals", () => {
    const s = { ...FLOWS, flows: [0.1, 0.11, 0.121], enterpriseValue: 1.43 };
    const b = { ...BRIDGE, driverValue: 1.43, netDebt: 0.4, minorities: 0.03, shares: 0.1 };
    expect(checkDcfRecompute({ ...DCF, bull: s, base: s, bear: s }, true, { bull: b, base: b, bear: b }, 10, NEW)).toMatchObject({ status: "pass", detail: expect.stringContaining("base 1.43 vs 1.43 recomputed") });
  });

  it("fails a rate not above the growth, a sum not positive, and a base rate that is not the WACC", () => {
    const atGrowth = checkDcfRecompute({ ...DCF, bear: { ...FLOWS, discountRate: 2 } }, true, BRIDGES, 10, NEW);
    expect(atGrowth.status).toBe("fail");
    expect(atGrowth.detail).toContain("rate ≤ growth");
    expect(checkDcfRecompute({ ...DCF, bear: { ...FLOWS, flows: [-1, -1, -1] } }, true, BRIDGES, 10, NEW).detail).toContain("value not positive");
    expect(checkDcfRecompute(DCF, true, BRIDGES, 9, NEW).status).toBe("fail");
  });

  it("asks a DCF for its flows from the new contract on, and refuses flows on another method", () => {
    expect(checkDcfRecompute(undefined, true, BRIDGES, 10, NEW)).toMatchObject({ status: "fail", detail: "not declared, or malformed" });
    expect(checkDcfRecompute(undefined, true, BRIDGES, 10, OLD)).toMatchObject({ status: "unavailable", detail: "saved before this check" });
    expect(checkDcfRecompute(undefined, false, BRIDGES, 10, NEW)).toMatchObject({ status: "unavailable", detail: "not a DCF" });
    expect(checkDcfRecompute(DCF, false, BRIDGES, 10, NEW)).toMatchObject({ status: "fail", detail: "dcf declared on a non-DCF method" });
  });
});
