import { describe, it, expect } from "vitest";
import type { LeverBasis } from "@/components/report/types";
import { checkJustifiedPtbv } from "@/lib/grounding/declared-levers";
import type { GateCode } from "@/lib/grounding/gate-codes";
import { checkValuationBridges, type Gate } from "@/lib/grounding/postcheck";
import { ARITHMETIC_GATES, computeReliability, dataWeaknessOf, type ReliabilityInput } from "@/lib/report/reliability";
import { emptyRowSources, type DataSource, type RowSources } from "@/types/dataset";
import { makeExtract, makeMeta, makeMultiplesRow, threeYears } from "./grounding-test-helpers";

// Invented, round figures: a base of 100 and valuations around it.
const samplesAt = (...bases: number[]) => bases.map((base) => ({ method: "DCF", bear: base - 20, base, bull: base + 20 }));
const input = (overrides: Partial<ReliabilityInput> = {}): ReliabilityInput => ({
  samples: samplesAt(96, 98, 100, 102, 104),
  baseIntrinsic: 100,
  crossCheckIntrinsic: 110,
  lensBases: [],
  failedGates: [],
  signal: "clear",
  dataWeak: [],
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

  it("lists all seven in that order", () => {
    const samples = SPREAD.map((s, i) => ({ ...s, method: i ? "DCF" : "P/E" }));
    expect(computeReliability(input({ samples, crossCheckIntrinsic: 40, lensBases: [130], failedGates: ["probabilities"], signal: "low", dataWeak: ["check_unavailable"] })).reasons).toEqual([
      "samples_spread",
      "methods_differ",
      "cross_check_far",
      "lens_outside",
      "gate_failed",
      "weak_signal",
      "data_weak",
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

describe("dataWeaknessOf — what is thin in the data", () => {
  const source = (verified: boolean): DataSource => ({ kind: "web", url: "https://example.com/bilancio", title: null, asOf: null, blockId: null, verified });
  const rows = (sources: Partial<RowSources>, figures: object = {}) => threeYears({ revenue: 1000 }, { sources: { ...emptyRowSources(), ...sources }, ...figures });
  const years = (field: "evEbitda" | "pe" | "pb", n: number) => Array.from({ length: n }, (_, i) => makeMultiplesRow({ fiscalYear: 2025 - i, [field]: 8 }));
  const gate = (overrides: Partial<Gate>): Gate => ({ code: "lever_basis", status: "unavailable", detail: "", missingData: true, ...overrides });

  it("counts a statement of the last year whose only source nobody opened; the cash flow on a DCF alone", () => {
    const FIGURES = { revenue: 1000, totalEquity: 500, cfo: 90 };
    const opened = { income: source(true), balance: source(true), cashFlow: source(true) };
    const of = (sources: Partial<RowSources>, method: string, figures: object = FIGURES) => dataWeaknessOf(makeExtract({ financials: rows({ ...opened, ...sources }, figures), multiples: years("pb", 3) }), method, []);
    expect(of({ balance: source(false) }, "P/B")).toEqual(["unverified_sources"]);
    expect(of({ income: source(false), balance: source(true) }, "DCF")).toEqual(["unverified_sources"]);
    expect(of({ cashFlow: source(false) }, "Discounted Cash Flow")).toEqual(["unverified_sources"]);
    expect(of({ cashFlow: source(false) }, "P/B")).toEqual([]);
    // A statement with no figure in it weighs nothing, whatever page it names.
    expect(of({ balance: source(false) }, "P/B", { ...FIGURES, totalEquity: null })).toEqual([]);
    // An older year is not what the valuation stands on.
    const older = threeYears({ sources: { ...emptyRowSources(), income: source(false) } }, { sources: { ...emptyRowSources(), income: source(true) } });
    expect(dataWeaknessOf(makeExtract({ financials: older }), "DCF", [])).toEqual([]);
  });

  it("counts figures a research left without any source", () => {
    const of = (sources: Partial<RowSources>, figures: object, method = "P/B") => dataWeaknessOf(makeExtract({ financials: rows(sources, figures), multiples: years("pb", 3) }), method, []);
    const income = source(true);
    expect(of({ income }, { revenue: 1000, totalEquity: 500 })).toEqual(["unverified_sources"]);
    expect(of({ income, balance: source(true) }, { revenue: 1000, totalEquity: 500 })).toEqual([]);
    expect(of({ income }, { revenue: 1000, cfo: 90 })).toEqual([]);
    expect(of({ income }, { revenue: 1000, cfo: 90 }, "DCF")).toEqual(["unverified_sources"]);
  });

  it("counts a multiple with under three years of its own history", () => {
    const of = (method: string, multiples: ReturnType<typeof years>) => dataWeaknessOf(makeExtract({ financials: rows({ income: source(true) }), multiples }), method, []);
    expect(of("EV/EBITDA (peers)", years("evEbitda", 2))).toEqual(["history_short"]);
    expect(of("EV/EBITDA", years("evEbitda", 3))).toEqual([]);
    // The history of another multiple is not its own.
    expect(of("P/B", years("pe", 5))).toEqual(["history_short"]);
    // A DCF reads no multiple.
    expect(of("DCF", [])).toEqual([]);
  });

  it("counts a check that redoes a sum and lacked a figure of the dataset, and no other unavailable one", () => {
    const of = (gates: Gate[]) => dataWeaknessOf(makeExtract({ financials: rows({ income: source(true) }) }), "DCF", gates);
    expect(of([gate({})])).toEqual(["check_unavailable"]);
    expect(of([gate({ missingData: undefined })])).toEqual([]);
    expect(of([gate({ code: "cross_check" })])).toEqual([]);
    expect(of([gate({ status: "pass" })])).toEqual([]);
  });

  it("on its own gives «medium», last of the reasons", () => {
    expect(computeReliability(input({ dataWeak: ["history_short", "check_unavailable"] }))).toEqual({ level: "medium", reasons: ["data_weak"] });
    expect(computeReliability(input({ signal: "low", dataWeak: ["history_short"] }))).toEqual({ level: "low", reasons: ["weak_signal", "data_weak"] });
  });
});

describe("Gate.missingData — a figure the dataset lacks, never a declaration the model left out", () => {
  type Result = Parameters<typeof checkValuationBridges>[0];
  const bridge = { driver: "EBITDA", driverValue: 200, driverYear: 2025, multiple: 8, netDebt: 300, minorities: 0, shares: 100, intrinsicPerShare: 13 };
  const company: Result = { method: "EV/EBITDA", sector: "S", currency: "EUR", units: "millions", contract: 4, bull: { fairValue: 15 }, base: { fairValue: 13, bridge }, bear: { fairValue: 11 }, leverBasis: { kind: "history", anchorValue: 8, roe: null, growth: null, note: "" } };
  const financials = threeYears({ revenue: 1000, ebitda: 200, netDebt: 300 }, { sharesOutstanding: 100 });
  const gatesOf = (result: Result, extract = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials })) => {
    const gates = checkValuationBridges(result, 0, 10, "EUR", extract, null, {})!.gates;
    return (code: GateCode) => gates.find((g) => g.code === code);
  };

  it("marks a multiple with no history behind it, only where the bridge was declared", () => {
    const gate = gatesOf(company);
    expect(gate("lever_basis")).toMatchObject({ status: "unavailable", missingData: true });
    expect(gate("basis_same")).toMatchObject({ status: "unavailable", missingData: true });
    const undeclared = gatesOf({ ...company, base: { fairValue: 13 } });
    expect(undeclared("basis_same")).toMatchObject({ status: "unavailable" });
    expect(undeclared("basis_same")).not.toHaveProperty("missingData");
  });

  it("marks the second method the same way: a P/E with no bridge lacks a declaration, not a figure", () => {
    const cross = (extra: object) => gatesOf({ ...company, method: "DCF", crossCheck: { method: "EV/EBITDA", intrinsicPerShare: 13, reconciliation: "", ...extra } })("cross_check_basis");
    const { intrinsicPerShare: _own, ...crossBridge } = bridge;
    expect(cross({ bridge: crossBridge })).toMatchObject({ status: "unavailable", missingData: true });
    expect(cross({ method: "P/E" })).toMatchObject({ status: "unavailable" });
    expect(cross({ method: "P/E" })).not.toHaveProperty("missingData");
  });

  it("marks the scale the dataset does not state, not the one the model left out", () => {
    const noScale = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR" }), financials });
    expect(gatesOf(company, noScale)("units_match")).toMatchObject({ status: "unavailable", missingData: true });
    expect(gatesOf({ ...company, units: undefined })("units_match")).not.toHaveProperty("missingData");
  });

  const formula: LeverBasis = { kind: "formula", anchorValue: null, roe: 12, growth: 3, normalizedNetIncome: 120, note: "" };
  const bankBase = { driverValue: 1000, driverYear: 2025, shares: 100 };
  const bankYear = (fiscalYear: number, extra: object = {}) => ({ fiscalYear, rote: 13, tangibleBookValue: 1000, netIncome: 125, totalEquity: 1100, sharesDiluted: 100, ...extra });
  const bank = (rows: ReturnType<typeof bankYear>[], comparable = true, today = 100) => checkJustifiedPtbv(formula, bankBase, rows, 4, comparable, { costOfEquity: 9, today });

  it("marks a bank with no return history or no tangible book in its last year", () => {
    expect(bank([bankYear(2024), bankYear(2025)])).toMatchObject({ status: "pass" });
    expect(bank([bankYear(2024, { rote: null }), bankYear(2025, { rote: null })])).toMatchObject({ status: "unavailable", missingData: true });
    expect(bank([bankYear(2024), bankYear(2025, { tangibleBookValue: null })])).toMatchObject({ status: "unavailable", missingData: true });
    // The same without the total equity beside it, and with no formula declared.
    expect(bank([bankYear(2024), bankYear(2025, { tangibleBookValue: null, totalEquity: null })])).toMatchObject({ status: "unavailable", missingData: true });
    const noHistory = [bankYear(2024, { rote: null }), bankYear(2025, { rote: null })];
    expect(checkJustifiedPtbv(undefined, bankBase, noHistory, 4, true, { costOfEquity: 9, today: 100 })).toMatchObject({ status: "unavailable", missingData: true });
  });

  it("does not mark a driver that is unclear for another reason: two currencies, shares moved since the year end", () => {
    for (const gate of [bank([bankYear(2024), bankYear(2025)], false), bank([bankYear(2024), bankYear(2025)], true, 110)]) {
      expect(gate.status).toBe("unavailable");
      expect(gate).not.toHaveProperty("missingData");
    }
  });
});
