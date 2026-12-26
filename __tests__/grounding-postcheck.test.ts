import { describe, it, expect } from "vitest";
import {
  checkValuationBridges,
  checkKillPrice,
  checkReportStructure,
  dividendCoverageRatio,
  EMPTY_BASIS,
  type BridgeCheckInput,
  type BridgeScenario,
  type GateCode,
  type PostCheck,
  LENS_REPAIRABLE_GATES,
} from "@/lib/grounding/postcheck";
import type { CostOfCapital, DividendPath, Sensitivity } from "@/components/report/types";
import type { UpdateFacts } from "@/lib/report/update-facts";
import { makeFinancialsRow, makeMultiplesRow, makeExtract, makeMeta } from "./grounding-test-helpers";

// Shared bridge inputs — Eni-shaped: EBITDA 14200, net debt 11500, minorities 3200,
// shares 3150 (all €m except shares in millions — see the UNIT NOTE in types/grounding.ts).
const NET_DEBT = 11500;
const MINORITIES = 3200;
const SHARES = 3150;
const DRIVER_VALUE = 14200;
const LATEST_FY = 2025;

// A 10y EV/EBITDA history. Only the latest year (2025, which overlaps the single
// financials row) carries a reported `enterpriseValue` — enough to make kE verifiable
// (kE=1 exactly, same basis) so the multiple_vs_market/basis_same gates can actually fire
// in these Check A/B-focused tests, without the basis-mismatch complication (that's
// exercised separately in its own describe block below, with the Iren-shaped fixture).
const EV_EBITDA_HISTORY = [2.4, 2.6, 2.9, 3.0, 3.2, 3.5, 3.8, 4.1, 4.6, 5.4];

const EXTRACT = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR" }),
  financials: [
    makeFinancialsRow({
      fiscalYear: LATEST_FY,
      ebitda: DRIVER_VALUE,
      netDebt: NET_DEBT,
      minorityInterest: MINORITIES,
      sharesDiluted: SHARES,
    }),
  ],
  multiples: EV_EBITDA_HISTORY.map((evEbitda, i) =>
    makeMultiplesRow({
      fiscalYear: 2016 + i,
      evEbitda,
      ...(2016 + i === LATEST_FY ? { enterpriseValue: evEbitda * DRIVER_VALUE } : {}),
    })
  ),
});

// Same shape as EXTRACT but with no basis-verifying data at all — kE stays null. Used by
// tests that specifically exercise the "unavailable" (unverifiable basis) path.
const UNVERIFIED_EXTRACT = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR" }),
  financials: EXTRACT.financials,
  multiples: EV_EBITDA_HISTORY.map((evEbitda, i) => makeMultiplesRow({ fiscalYear: 2016 + i, evEbitda })),
});

function scenarioAt(multiple: number, mosPercent = 0, driverYear = LATEST_FY): BridgeScenario {
  // intrinsicPerShare = (multiple × driverValue − netDebt − minorities) / shares — the
  // model's own bridge arithmetic, self-consistent by construction in these fixtures.
  const intrinsicPerShare = (multiple * DRIVER_VALUE - NET_DEBT - MINORITIES) / SHARES;
  const fairValue = intrinsicPerShare * (1 - mosPercent / 100);
  return {
    fairValue,
    bridge: {
      driver: "Normalized EBITDA",
      driverValue: DRIVER_VALUE,
      driverYear,
      multiple,
      netDebt: NET_DEBT,
      minorities: MINORITIES,
      shares: SHARES,
      intrinsicPerShare,
    },
  };
}

function makeInput(overrides: Partial<BridgeCheckInput> = {}): BridgeCheckInput {
  return {
    method: "EV/EBITDA",
    sector: "Energy",
    currency: "EUR",
    bear: scenarioAt(3.0),
    base: scenarioAt(4.2),
    bull: scenarioAt(5.5),
    ...overrides,
  };
}

describe("checkValuationBridges — Check A/B", () => {
  it("THE ENI CASE: flags priceAnchoringFlag (and the multiple_vs_market gate) when the base multiple coincides with the price-implied one", () => {
    // base multiple 4.2x vs. market-implied 4.18x at price €14.18 — Δ ≈ 0.46%, well under
    // the 3% threshold. This is the exact pathology ANALYTICAL_RIGOR_BLOCK item 10 exists
    // to prevent: a base case that reverse-engineers the price instead of anchoring to
    // history.
    const result = makeInput();
    const postCheck = checkValuationBridges(result, 0, 14.18, "EUR", EXTRACT);
    expect(postCheck).not.toBeNull();

    // marketImplied.impliedOnStatement = (14.18×3150 + 11500 + 3200) / 14200 ≈ 4.1808
    expect(postCheck!.marketImplied!.impliedOnStatement).toBeCloseTo(4.180774648, 6);
    expect(postCheck!.priceAnchoringFlag).toBe(true);
    expect(postCheck!.gates.find((g) => g.code === "multiple_vs_market")!.status).toBe("fail");

    const base = postCheck!.scenarios.find((s) => s.scenario === "base")!;
    expect(base.arithmeticOk).toBe(true);
    expect(base.mosOk).toBe(true);
    expect(base.impliedMultiple).toBeCloseTo(4.2, 6);
  });

  it("THE ENI CASE without an Enterprise Value column: still flags anchoring — the comparison runs on the statement basis and needs no kE", () => {
    // UNVERIFIED_EXTRACT has neither enterpriseValue nor evSales ⇒ kE null ⇒ no
    // provider-basis read at all. Statement basis: base (4.2 × 14200) / 14200 = 4.2x vs
    // market (14.18 × 3150 + 14700) / 14200 ≈ 4.1808x ⇒ Δ = 0.0192 / 4.1808 ≈ 0.46% < 3%.
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", UNVERIFIED_EXTRACT);
    expect(postCheck!.basis.kE).toBeNull();
    expect(postCheck!.priceAnchoringFlag).toBe(true);
    const gate = postCheck!.gates.find((g) => g.code === "multiple_vs_market")!;
    expect(gate.status).toBe("fail");
    expect(gate.detail).toBe("base 4.20x · market 4.18x · Δ 0.5% (statement basis)");
  });

  it("does NOT flag anchoring when the base multiple sits far from the price-implied one", () => {
    const result = makeInput({ bear: scenarioAt(2.0), base: scenarioAt(3.0), bull: scenarioAt(4.0) });
    const postCheck = checkValuationBridges(result, 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.priceAnchoringFlag).toBe(false);
    expect(postCheck!.gates.find((g) => g.code === "multiple_vs_market")!.status).toBe("pass");
  });

  it("Check A (arithmeticOk) fails when the declared intrinsicPerShare contradicts the bridge's own inputs", () => {
    const base = scenarioAt(4.2);
    base.bridge!.intrinsicPerShare = 25.0; // model declares a value its own bridge doesn't support
    base.fairValue = 25.0;
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 14.18, "EUR", EXTRACT);
    const baseCheck = postCheck!.scenarios.find((s) => s.scenario === "base")!;
    expect(baseCheck.recomputedIntrinsic).toBeCloseTo(14.266666667, 6);
    expect(baseCheck.arithmeticOk).toBe(false);
  });

  it("THE MoS TRAP: applies grossUpToIntrinsic before comparing fairValue against intrinsicPerShare", () => {
    const result = makeInput({ bear: scenarioAt(3.0, 25), base: scenarioAt(4.2, 25), bull: scenarioAt(5.5, 25) });
    const postCheck = checkValuationBridges(result, 25, 14.18, "EUR", EXTRACT);
    const base = postCheck!.scenarios.find((s) => s.scenario === "base")!;
    expect(result.base.fairValue).toBeCloseTo(10.7, 6);
    expect(base.statedIntrinsic).toBeCloseTo(14.266666667, 6);
    expect(base.mosOk).toBe(true);
    expect(base.arithmeticOk).toBe(true);
  });

  it("mosOk fails when the reported fairValue doesn't match the declared intrinsic under the given MoS", () => {
    const base = scenarioAt(4.2, 25);
    base.fairValue = 12.0; // should be ≈10.7 at mos=25% for this intrinsicPerShare
    const postCheck = checkValuationBridges(makeInput({ base, bear: scenarioAt(3.0, 25), bull: scenarioAt(5.5, 25) }), 25, 14.18, "EUR", EXTRACT);
    expect(postCheck!.scenarios.find((s) => s.scenario === "base")!.mosOk).toBe(false);
  });

  it("degrades gracefully for a DCF/DDM scenario with no declared multiple (method-agnostic)", () => {
    const base = scenarioAt(4.2);
    delete base.bridge!.multiple; // DCF/DDM never declares a multiple
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 14.18, "EUR", EXTRACT);
    const baseCheck = postCheck!.scenarios.find((s) => s.scenario === "base")!;
    expect(baseCheck.recomputedIntrinsic).toBeNull();
    expect(baseCheck.arithmeticOk).toBeNull();
    expect(baseCheck.impliedMultiple).toBeCloseTo(4.2, 6);
    expect(postCheck!.priceAnchoringFlag).toBe(true);
  });

  it("returns marketImplied: null (and priceAnchoringFlag: false) on a currency mismatch, never a silently wrong number", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 15, "USD", EXTRACT); // extract is EUR
    expect(postCheck!.marketImplied).toBeNull();
    expect(postCheck!.priceAnchoringFlag).toBe(false);
    expect(postCheck!.scenarios).toHaveLength(3);
  });

  it("with empty financials returns a PostCheck with basis === EMPTY_BASIS (an empty paste reads like no dataset)", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", makeExtract());
    expect(postCheck).not.toBeNull();
    expect(postCheck!.basis).toBe(EMPTY_BASIS);
    expect(postCheck!.marketImplied).toBeNull();
    expect(postCheck!.gates.find((g) => g.code === "basis_same")).toEqual({ code: "basis_same", status: "unavailable", detail: "no dataset" });
  });

  it("degrades a scenario with NO bridge at all to all-null checks, never throws (Scenario.bridge is optional)", () => {
    const base = scenarioAt(4.2);
    delete (base as { bridge?: unknown }).bridge;
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 14.18, "EUR", EXTRACT);
    const baseCheck = postCheck!.scenarios.find((s) => s.scenario === "base")!;
    expect(baseCheck.recomputedIntrinsic).toBeNull();
    expect(baseCheck.arithmeticOk).toBeNull();
    expect(baseCheck.mosOk).toBeNull();
    expect(baseCheck.impliedMultiple).toBeNull();
    expect(baseCheck.impliedPercentile).toBeNull();
    expect(baseCheck.statedIntrinsic).toBeCloseTo(14.266666667, 6);
  });
});

describe("gate: basis_same", () => {
  it("unavailable when kE is unverifiable", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", UNVERIFIED_EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "basis_same")!.status).toBe("unavailable");
  });

  it("THE IREN CASE, end-to-end: fails when the model applies the raw provider-basis multiple to statement EBITDA", () => {
    const statementEbitda = 1353;
    const years = [
      { fiscalYear: 2020, kE: 0.81, evEbitda: 6.6 },
      { fiscalYear: 2021, kE: 0.82, evEbitda: 6.9 },
      { fiscalYear: 2022, kE: 0.83, evEbitda: 7.1 },
      { fiscalYear: 2023, kE: 0.83, evEbitda: 7.1 },
      { fiscalYear: 2024, kE: 0.84, evEbitda: 7.3 },
      { fiscalYear: 2025, kE: 0.85, evEbitda: 7.6 },
    ];
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "EUR" }),
      financials: years.map((y) => makeFinancialsRow({ fiscalYear: y.fiscalYear, ebitda: statementEbitda, netDebt: 0, minorityInterest: 0, sharesDiluted: 908.8 })),
      multiples: years.map((y) => {
        const ebitdaProvider = y.kE * statementEbitda;
        return makeMultiplesRow({ fiscalYear: y.fiscalYear, evEbitda: y.evEbitda, enterpriseValue: y.evEbitda * ebitdaProvider });
      }),
    });
    // Base scenario applies the RAW median (7.1x) straight to statement EBITDA — the exact
    // Iren mistake — instead of the same-basis equivalent (≈5.9x).
    const intrinsicPerShare = (7.1 * statementEbitda) / 908.8;
    const base: BridgeScenario = {
      fairValue: intrinsicPerShare,
      bridge: { driver: "EBITDA", driverValue: statementEbitda, driverYear: 2025, multiple: 7.1, netDebt: 0, minorities: 0, shares: 908.8, intrinsicPerShare },
    };
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 2.95, "EUR", extract);
    const gate = postCheck!.gates.find((g) => g.code === "basis_same")!;
    expect(gate.status).toBe("fail");
    expect(gate.detail).toContain("kE 0.83");
  });

  it("passes when the model applies the same-basis (adjusted) multiple instead", () => {
    const statementEbitda = 1353;
    const years = [
      { fiscalYear: 2020, kE: 0.81, evEbitda: 6.6 },
      { fiscalYear: 2021, kE: 0.82, evEbitda: 6.9 },
      { fiscalYear: 2022, kE: 0.83, evEbitda: 7.1 },
      { fiscalYear: 2023, kE: 0.83, evEbitda: 7.1 },
      { fiscalYear: 2024, kE: 0.84, evEbitda: 7.3 },
      { fiscalYear: 2025, kE: 0.85, evEbitda: 7.6 },
    ];
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "EUR" }),
      financials: years.map((y) => makeFinancialsRow({ fiscalYear: y.fiscalYear, ebitda: statementEbitda, netDebt: 0, minorityInterest: 0, sharesDiluted: 908.8 })),
      multiples: years.map((y) => {
        const ebitdaProvider = y.kE * statementEbitda;
        return makeMultiplesRow({ fiscalYear: y.fiscalYear, evEbitda: y.evEbitda, enterpriseValue: y.evEbitda * ebitdaProvider });
      }),
    });
    // adjustedEvEbitda.median ≈ 5.893 (see grounding-basis.test.ts)
    const appliedMultiple = 5.893;
    const intrinsicPerShare = (appliedMultiple * statementEbitda) / 908.8;
    const base: BridgeScenario = {
      fairValue: intrinsicPerShare,
      bridge: { driver: "EBITDA", driverValue: statementEbitda, driverYear: 2025, multiple: appliedMultiple, netDebt: 0, minorities: 0, shares: 908.8, intrinsicPerShare },
    };
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 2.95, "EUR", extract);
    expect(postCheck!.gates.find((g) => g.code === "basis_same")!.status).toBe("pass");
  });

  it("unavailable (never pass) when the base multiple matches NEITHER the raw nor the same-basis median", () => {
    const statementEbitda = 1353;
    const years = [
      { fiscalYear: 2020, kE: 0.81, evEbitda: 6.6 },
      { fiscalYear: 2021, kE: 0.82, evEbitda: 6.9 },
      { fiscalYear: 2022, kE: 0.83, evEbitda: 7.1 },
      { fiscalYear: 2023, kE: 0.83, evEbitda: 7.1 },
      { fiscalYear: 2024, kE: 0.84, evEbitda: 7.3 },
      { fiscalYear: 2025, kE: 0.85, evEbitda: 7.6 },
    ];
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "EUR" }),
      financials: years.map((y) => makeFinancialsRow({ fiscalYear: y.fiscalYear, ebitda: statementEbitda, netDebt: 0, minorityInterest: 0, sharesDiluted: 908.8 })),
      multiples: years.map((y) => makeMultiplesRow({ fiscalYear: y.fiscalYear, evEbitda: y.evEbitda, enterpriseValue: y.evEbitda * y.kE * statementEbitda })),
    });
    // 6.5x vs same-basis median 5.893x: |6.5 − 5.893| / 5.893 ≈ 10.3% > 5%;
    // 6.5x vs raw median 7.1x: |6.5 − 7.1| / 7.1 ≈ 8.5% > 5% ⇒ basis can't be inferred.
    const intrinsicPerShare = (6.5 * statementEbitda) / 908.8;
    const base: BridgeScenario = {
      fairValue: intrinsicPerShare,
      bridge: { driver: "EBITDA", driverValue: statementEbitda, driverYear: 2025, multiple: 6.5, netDebt: 0, minorities: 0, shares: 908.8, intrinsicPerShare },
    };
    const gate = checkValuationBridges(makeInput({ base }), 0, 2.95, "EUR", extract)!.gates.find((g) => g.code === "basis_same")!;
    expect(gate.status).toBe("unavailable");
    expect(gate.detail).toContain("matches neither median");
  });
});

describe("gates: basis_same and cross_check_basis on a same-basis statistic", () => {
  // Invented: the provider's EBITDA is 0.8 of the statements'. Raw multiples 8 … 12.5 (median 10)
  // are 6.4 … 10 on the same basis (median 8): the raw median is also the same-basis maximum.
  const EBITDA = 1000;
  const extract = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR" }),
    financials: [2021, 2022, 2023, 2024, 2025].map((fiscalYear) => makeFinancialsRow({ fiscalYear, ebitda: EBITDA, netDebt: 0, minorityInterest: 0, sharesDiluted: 100 })),
    multiples: [8, 9.5, 10, 11, 12.5].map((evEbitda, i) => makeMultiplesRow({ fiscalYear: 2021 + i, evEbitda, enterpriseValue: evEbitda * 0.8 * EBITDA })),
  });
  const bridge = (multiple: number) => ({ driver: "EBITDA", driverValue: EBITDA, driverYear: 2025, multiple, netDebt: 0, minorities: 0, shares: 100, intrinsicPerShare: multiple * 10 });
  const gates = (multiple: number) => {
    const input = makeInput({ base: { fairValue: multiple * 10, bridge: bridge(multiple) }, crossCheck: { method: "EV/EBITDA", intrinsicPerShare: multiple * 10, reconciliation: "x", bridge: bridge(multiple) } } as never);
    const all = checkValuationBridges(input, 0, 50, "EUR", extract)!.gates;
    return (["basis_same", "cross_check_basis"] as const).map((code) => all.find((g) => g.code === code)!);
  };

  it("cannot verify a multiple that is both the raw median and a same-basis statistic: never a failure to repair", () => {
    for (const gate of gates(10)) {
      expect(gate.status).toBe("unavailable");
      expect(gate.detail).toContain("also a same-basis statistic");
    }
  });

  it("still fails the raw median where no same-basis statistic explains it, and passes the same-basis median", () => {
    expect(gates(10.3).map((g) => g.status)).toEqual(["fail", "fail"]);
    expect(gates(8).map((g) => g.status)).toEqual(["pass", "pass"]);
  });
});

describe("gate: horizon_consistent", () => {
  it("passes when all three scenarios share the same driverYear", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "horizon_consistent")!.status).toBe("pass");
  });

  it("fails when the bull is underwritten to a different year than base/bear (the seven-years-to-work case)", () => {
    const result = makeInput({ bull: scenarioAt(5.5, 0, 2033), base: scenarioAt(4.2, 0, 2026), bear: scenarioAt(3.0, 0, 2026) });
    const postCheck = checkValuationBridges(result, 0, 14.18, "EUR", EXTRACT);
    const gate = postCheck!.gates.find((g) => g.code === "horizon_consistent")!;
    expect(gate.status).toBe("fail");
    expect(gate.detail).toBe("bull 2033 · base 2026 · bear 2026");
  });

  it("unavailable when a scenario has no bridge at all", () => {
    const base = scenarioAt(4.2);
    delete (base as { bridge?: unknown }).bridge;
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "horizon_consistent")!.status).toBe("unavailable");
  });
});

describe("gate: bear_breaks_price", () => {
  it("fails when the bear-case intrinsic stays above the current price (a timid Base, not a Bear)", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 1.0, "EUR", EXTRACT); // price way below any scenario
    expect(postCheck!.gates.find((g) => g.code === "bear_breaks_price")!.status).toBe("fail");
  });

  it("passes when the bear-case intrinsic breaks the current price", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 999, "EUR", EXTRACT); // price way above any scenario
    expect(postCheck!.gates.find((g) => g.code === "bear_breaks_price")!.status).toBe("pass");
  });
});

describe("gate: trailing_forward", () => {
  it("passes (trailing) when the base driverYear is at or before the latest reported fiscal year", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", EXTRACT); // driverYear = LATEST_FY
    const gate = postCheck!.gates.find((g) => g.code === "trailing_forward")!;
    expect(gate.status).toBe("pass");
    expect(gate.detail).toContain("driver 2025");
  });

  it("passes (forward, LTM-normalized) and reports the growth wedge when kE is verifiable", () => {
    const statementEbitda = 1000;
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "EUR" }),
      financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: statementEbitda, revenue: 2000, netDebt: 500, minorityInterest: 200, sharesDiluted: 100 })],
      multiples: [makeMultiplesRow({ fiscalYear: 2025, evEbitda: 5, evSales: 2.0 })], // kE ≈ 0.8
    });
    const driverValue = 1200; // forward driver, 20% above latest FY EBITDA
    const intrinsicPerShare = (5.9 * driverValue - 500 - 200) / 100;
    const base: BridgeScenario = {
      fairValue: intrinsicPerShare,
      bridge: { driver: "2026e EBITDA", driverValue, driverYear: 2026, multiple: 5.9, netDebt: 500, minorities: 200, shares: 100, intrinsicPerShare },
    };
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 10, "EUR", extract);
    const gate = postCheck!.gates.find((g) => g.code === "trailing_forward")!;
    expect(gate.status).toBe("pass");
    expect(gate.detail).toContain("driver 2026e");
    expect(gate.detail).toContain("wedge +20%");
    const baseCheck = postCheck!.scenarios.find((s) => s.scenario === "base")!;
    expect(baseCheck.impliedMultipleLtm).not.toBeNull();
    expect(baseCheck.growthWedgePct).toBeCloseTo(0.2, 6);
  });

  it("unavailable (forward driver, basis unverifiable) — never fails, just can't normalize", () => {
    const base = scenarioAt(4.2, 0, 2030); // forward year, but UNVERIFIED_EXTRACT has no evSales/enterpriseValue
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 14.18, "EUR", UNVERIFIED_EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "trailing_forward")!.status).toBe("unavailable");
  });
});

describe("gate: netdebt_trajectory", () => {
  const extract = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR" }),
    financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: DRIVER_VALUE, netDebt: 4411.6, freeCashFlow: 152.5, dividendsPerShare: 0.196, sharesDiluted: 908.8 })],
    multiples: EV_EBITDA_HISTORY.map((evEbitda, i) => makeMultiplesRow({ fiscalYear: 2016 + i, evEbitda })),
  });
  // expectedNetDebt = 4411.6 − (152.5 − 0.196×908.8) = 4411.6 − (152.5 − 178.12) ≈ 4437.2.
  // NETDEBT_TRAJECTORY_TOLERANCE (5%) allows bridge.netDebt down to ≈4215.4 before the
  // gate fails — Iren's own real net-debt figure (4330, a ≈2.4% shortfall) sits INSIDE
  // that band, so this fixture uses a clearly-failing 4000 to exercise the fail path
  // unambiguously rather than reproducing Iren's exact number (a different gate,
  // basis_same, is what actually caught the Iren report — see its own describe block).

  it("fails when a scenario targeting FY+1 assumes net debt clearly below the FCF-implied trajectory (an unfunded deleveraging assumption)", () => {
    const intrinsicPerShare = (4.2 * DRIVER_VALUE - 4000 - MINORITIES) / SHARES;
    const base: BridgeScenario = {
      fairValue: intrinsicPerShare,
      bridge: { driver: "2026e EBITDA", driverValue: DRIVER_VALUE, driverYear: 2026, multiple: 4.2, netDebt: 4000, minorities: MINORITIES, shares: SHARES, intrinsicPerShare },
    };
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 2.95, "EUR", extract);
    const gate = postCheck!.gates.find((g) => g.code === "netdebt_trajectory")!;
    expect(gate.status).toBe("fail");
    expect(gate.detail).toContain("bridge 4000");
  });

  it("passes when the scenario's net debt is at/above the FCF-implied trajectory", () => {
    const intrinsicPerShare = (4.2 * DRIVER_VALUE - 4500 - MINORITIES) / SHARES;
    const base: BridgeScenario = {
      fairValue: intrinsicPerShare,
      bridge: { driver: "2026e EBITDA", driverValue: DRIVER_VALUE, driverYear: 2026, multiple: 4.2, netDebt: 4500, minorities: MINORITIES, shares: SHARES, intrinsicPerShare },
    };
    const postCheck = checkValuationBridges(makeInput({ base }), 0, 2.95, "EUR", extract);
    expect(postCheck!.gates.find((g) => g.code === "netdebt_trajectory")!.status).toBe("pass");
  });

  it("unavailable (never a vacuous pass) when no scenario targets latestFy+1", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", extract); // all scenarios at driverYear=2025
    const gate = postCheck!.gates.find((g) => g.code === "netdebt_trajectory")!;
    expect(gate.status).toBe("unavailable");
    expect(gate.detail).toBe("no scenario targets FY2026");
  });

  it("unavailable and names the long-horizon driver when a bridge points beyond FY+1 (a long DCF)", () => {
    const longHorizon = scenarioAt(4.2, 0, 2030);
    const postCheck = checkValuationBridges(makeInput({ base: longHorizon }), 0, 14.18, "EUR", extract);
    const gate = postCheck!.gates.find((g) => g.code === "netdebt_trajectory")!;
    expect(gate.status).toBe("unavailable");
    expect(gate.detail).toBe("no scenario targets FY2026 · long-horizon driver");
  });

  it("unavailable (not a vacuous pass) when NO scenario declared a bridge at all", () => {
    // Same FY data as above, so the only thing missing is the model's own bridges.
    const noBridge = (multiple: number): BridgeScenario => ({ fairValue: scenarioAt(multiple).fairValue });
    const postCheck = checkValuationBridges(makeInput({ bear: noBridge(3.0), base: noBridge(4.2), bull: noBridge(5.5) }), 0, 14.18, "EUR", extract);
    const gate = postCheck!.gates.find((g) => g.code === "netdebt_trajectory")!;
    expect(gate.status).toBe("unavailable");
    expect(gate.detail).toBe("no scenario declared a bridge");
  });

  it("unavailable when freeCashFlow or dividendsPerShare are missing", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", EXTRACT); // no fcf/dividends on EXTRACT
    expect(postCheck!.gates.find((g) => g.code === "netdebt_trajectory")!.status).toBe("unavailable");
  });
});

describe("gate: roic_vs_wacc", () => {
  const statementEbitda = 1000;
  const extract = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR" }),
    financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: statementEbitda, revenue: 2000 })],
    multiples: [makeMultiplesRow({ fiscalYear: 2025, evEbitda: 5, evSales: 2.0 })], // kE ≈ 0.8, adjustedEvEbitda.median = 4.0
  });

  it("fails when ROIC < WACC and the base multiple is at/above the same-basis median", () => {
    const base = scenarioAt(4.2); // ≥ 4.0 same-basis median
    const postCheck = checkValuationBridges(
      makeInput({ base, assumptions: { roic: 4.5, wacc: 6.5, terminalGrowth: null } }),
      0,
      14.18,
      "EUR",
      extract
    );
    const gate = postCheck!.gates.find((g) => g.code === "roic_vs_wacc")!;
    expect(gate.status).toBe("fail");
    expect(gate.detail).toBe("roic 4.5% · wacc 6.5% · base 4.20x vs median 4.00x");
  });

  it("passes when ROIC < WACC but the base multiple sits below the same-basis median (a coherent de-rating)", () => {
    const base = scenarioAt(3.5); // < 4.0 same-basis median
    const postCheck = checkValuationBridges(makeInput({ base, assumptions: { roic: 4.5, wacc: 6.5, terminalGrowth: null } }), 0, 14.18, "EUR", extract);
    expect(postCheck!.gates.find((g) => g.code === "roic_vs_wacc")!.status).toBe("pass");
  });

  it("passes when ROIC >= WACC regardless of the multiple", () => {
    const postCheck = checkValuationBridges(makeInput({ assumptions: { roic: 8, wacc: 6.5, terminalGrowth: null } }), 0, 14.18, "EUR", extract);
    expect(postCheck!.gates.find((g) => g.code === "roic_vs_wacc")!.status).toBe("pass");
  });

  it("unavailable when roic/wacc are missing", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", extract);
    expect(postCheck!.gates.find((g) => g.code === "roic_vs_wacc")!.status).toBe("unavailable");
  });
});

describe("gate: probabilities + expectedValue", () => {
  it("passes and computes expectedValue when probabilities sum to ≈1", () => {
    const bear = scenarioAt(3.0);
    const base = scenarioAt(4.2);
    const bull = scenarioAt(5.5);
    bear.probability = 0.25;
    base.probability = 0.5;
    bull.probability = 0.25;
    const postCheck = checkValuationBridges(makeInput({ bear, base, bull }), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "probabilities")!.status).toBe("pass");
    expect(postCheck!.expectedValue).not.toBeNull();
    const expectedIntrinsic = 0.25 * bear.bridge!.intrinsicPerShare + 0.5 * base.bridge!.intrinsicPerShare + 0.25 * bull.bridge!.intrinsicPerShare;
    expect(postCheck!.expectedValue!.intrinsic).toBeCloseTo(expectedIntrinsic, 6);
    expect(postCheck!.expectedValue!.upsidePct).toBeCloseTo((expectedIntrinsic - 14.18) / 14.18, 6);
  });

  it("fails and nulls expectedValue when probabilities don't sum to ≈1", () => {
    const bear = scenarioAt(3.0);
    const base = scenarioAt(4.2);
    const bull = scenarioAt(5.5);
    bear.probability = 0.5;
    base.probability = 0.5;
    bull.probability = 0.5; // sums to 1.5
    const postCheck = checkValuationBridges(makeInput({ bear, base, bull }), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "probabilities")!.status).toBe("fail");
    expect(postCheck!.expectedValue).toBeNull();
  });

  it("unavailable and nulls expectedValue when probabilities are absent", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "probabilities")!.status).toBe("unavailable");
    expect(postCheck!.expectedValue).toBeNull();
  });
});

describe("gate: cross_check", () => {
  it("passes at exactly 25%, as the margin's own factor gives no points there", () => {
    // (1.5 - 1.2) / 1.2 is 0.2500000000000001.
    const base = { ...scenarioAt(4.2), intrinsic: 1.2, fairValue: 1.2 };
    base.bridge = { ...base.bridge!, intrinsicPerShare: 1.2 };
    const postCheck = checkValuationBridges(makeInput({ base, crossCheck: { method: "DDM", intrinsicPerShare: 1.5, reconciliation: "" } }), 0, 1.2, "EUR", EXTRACT);
    const gate = postCheck!.gates.find((g) => g.code === "cross_check")!;
    expect(gate.detail).toContain("1.20");
    expect(gate.status).toBe("pass");
  });

  it("passes when the cross-check intrinsic is within 25% of the primary base intrinsic", () => {
    const base = scenarioAt(4.2); // intrinsicPerShare ≈ 14.267
    const postCheck = checkValuationBridges(
      makeInput({ base, crossCheck: { method: "DDM", intrinsicPerShare: 13.0, reconciliation: "close enough" } }),
      0,
      14.18,
      "EUR",
      EXTRACT
    );
    expect(postCheck!.gates.find((g) => g.code === "cross_check")!.status).toBe("pass");
  });

  it("fails when the delta exceeds 25% (the RAB/DDM-liquidated-in-a-line case)", () => {
    const base = scenarioAt(4.2); // intrinsicPerShare ≈ 14.267
    const postCheck = checkValuationBridges(
      makeInput({ base, crossCheck: { method: "DDM", intrinsicPerShare: 3.4, reconciliation: "large divergence" } }),
      0,
      14.18,
      "EUR",
      EXTRACT
    );
    const gate = postCheck!.gates.find((g) => g.code === "cross_check")!;
    expect(gate.status).toBe("fail");
    expect(gate.detail).toContain("delta");
  });

  it("unavailable when no cross-check is declared", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "cross_check")!.status).toBe("unavailable");
  });
});

describe("gate: cross_check_basis", () => {
  // Same Iren-shaped fixture as the basis_same describe block above, but the raw/adjusted
  // multiple is now applied inside the CROSS-CHECK's own bridge instead of the base
  // scenario's — the primary method (a DCF, per the Webuild live test) may have no
  // `bridge.multiple` at all for basis_same to check; this gate is the same signature
  // check, run on the cross-check's bridge instead.
  const statementEbitda = 1353;
  const years = [
    { fiscalYear: 2020, kE: 0.81, evEbitda: 6.6 },
    { fiscalYear: 2021, kE: 0.82, evEbitda: 6.9 },
    { fiscalYear: 2022, kE: 0.83, evEbitda: 7.1 },
    { fiscalYear: 2023, kE: 0.83, evEbitda: 7.1 },
    { fiscalYear: 2024, kE: 0.84, evEbitda: 7.3 },
    { fiscalYear: 2025, kE: 0.85, evEbitda: 7.6 },
  ];
  const irenExtract = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR" }),
    financials: years.map((y) => makeFinancialsRow({ fiscalYear: y.fiscalYear, ebitda: statementEbitda, netDebt: 0, minorityInterest: 0, sharesDiluted: 908.8 })),
    multiples: years.map((y) => {
      const ebitdaProvider = y.kE * statementEbitda;
      return makeMultiplesRow({ fiscalYear: y.fiscalYear, evEbitda: y.evEbitda, enterpriseValue: y.evEbitda * ebitdaProvider });
    }),
  });

  it("fails when the cross-check applies the raw provider-basis multiple to statement EBITDA", () => {
    const postCheck = checkValuationBridges(
      makeInput({
        crossCheck: {
          method: "EV/EBITDA",
          intrinsicPerShare: (7.1 * statementEbitda) / 908.8,
          reconciliation: "n/a",
          bridge: { driver: "EBITDA", driverValue: statementEbitda, driverYear: 2025, multiple: 7.1, netDebt: 0, minorities: 0, shares: 908.8 },
        },
      }),
      0,
      2.95,
      "EUR",
      irenExtract
    );
    const gate = postCheck!.gates.find((g) => g.code === "cross_check_basis")!;
    expect(gate.status).toBe("fail");
    expect(gate.detail).toContain("kE 0.83");
  });

  it("passes when the cross-check applies the same-basis (adjusted) multiple instead", () => {
    const appliedMultiple = 5.893;
    const postCheck = checkValuationBridges(
      makeInput({
        crossCheck: {
          method: "EV/EBITDA",
          intrinsicPerShare: (appliedMultiple * statementEbitda) / 908.8,
          reconciliation: "n/a",
          bridge: { driver: "EBITDA", driverValue: statementEbitda, driverYear: 2025, multiple: appliedMultiple, netDebt: 0, minorities: 0, shares: 908.8 },
        },
      }),
      0,
      2.95,
      "EUR",
      irenExtract
    );
    expect(postCheck!.gates.find((g) => g.code === "cross_check_basis")!.status).toBe("pass");
  });

  it("unavailable (never a pass) when the cross-check's multiple comes from peers, matching neither the raw nor adjusted median — the actual Webuild case", () => {
    // Webuild's real cross-check used a 6.2x peer average against neither the 11.84x raw
    // nor the 10.40x same-basis median of Webuild's OWN history: nothing proves which basis
    // it was taken on, so the gate can't verify it — the same rule as basis_same. The
    // divergence itself is the delta-tolerance `cross_check` gate's job, and "EV/EBITDA
    // (peers)" against an "EV/EBITDA" primary is one method family: method_distinct fails.
    const postCheck = checkValuationBridges(
      makeInput({
        crossCheck: {
          method: "EV/EBITDA (peers)",
          intrinsicPerShare: (6.2 * statementEbitda) / 908.8,
          reconciliation: "n/a",
          bridge: { driver: "Peer EV/EBITDA", driverValue: statementEbitda, driverYear: 2025, multiple: 6.2, netDebt: 0, minorities: 0, shares: 908.8 },
        },
      }),
      0,
      2.95,
      "EUR",
      irenExtract
    );
    const gate = postCheck!.gates.find((g) => g.code === "cross_check_basis")!;
    expect(gate.status).toBe("unavailable");
    expect(gate.detail).toContain("matches neither median");
    expect(postCheck!.gates.find((g) => g.code === "method_distinct")).toEqual({
      code: "method_distinct",
      status: "fail",
      detail: "EV/EBITDA vs EV/EBITDA (peers)",
    });
  });

  it("unavailable when no cross-check is declared", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "cross_check_basis")!.status).toBe("unavailable");
  });

  it("unavailable when a cross-check is declared but with no bridge (e.g. DDM, no multiple) — using a basis that ISN'T already same, so the missing-multiple path is actually reached", () => {
    // On EXTRACT (kE≈1, sameBasis true) this gate would trivially "pass" regardless of the
    // multiple (mirrors basis_same's own early-return) — irenExtract (kE 0.83) is needed to
    // exercise the "no multiple to check" degradation instead.
    const postCheck = checkValuationBridges(
      makeInput({ crossCheck: { method: "DDM", intrinsicPerShare: 13.0, reconciliation: "n/a" } }),
      0,
      2.95,
      "EUR",
      irenExtract
    );
    expect(postCheck!.gates.find((g) => g.code === "cross_check_basis")!.status).toBe("unavailable");
  });

  it("unavailable when kE is unverifiable", () => {
    const postCheck = checkValuationBridges(
      makeInput({
        crossCheck: {
          method: "EV/EBITDA",
          intrinsicPerShare: 10,
          reconciliation: "n/a",
          bridge: { driver: "EBITDA", driverValue: DRIVER_VALUE, driverYear: LATEST_FY, multiple: 5, netDebt: NET_DEBT, minorities: MINORITIES, shares: SHARES },
        },
      }),
      0,
      14.18,
      "EUR",
      UNVERIFIED_EXTRACT
    );
    expect(postCheck!.gates.find((g) => g.code === "cross_check_basis")!.status).toBe("unavailable");
  });
});

describe("PostCheck.crossCheckBridge — Check A on the cross-check's own bridge", () => {
  it("is null when there's no crossCheck at all", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.crossCheckBridge).toBeNull();
  });

  it("is null when the model declared a crossCheck with no bridge", () => {
    const postCheck = checkValuationBridges(
      makeInput({ crossCheck: { method: "DDM", intrinsicPerShare: 13.0, reconciliation: "n/a" } }),
      0,
      14.18,
      "EUR",
      EXTRACT
    );
    expect(postCheck!.crossCheckBridge).toBeNull();
  });

  it("arithmeticOk passes when the declared intrinsicPerShare matches the bridge's own math (the Webuild cross-check, verified by hand)", () => {
    const multiple = 6.2;
    const driverValue = 1195.4;
    const netDebt = -444; // net cash
    const minorities = 130;
    const shares = 984.15;
    const intrinsicPerShare = (multiple * driverValue - netDebt - minorities) / shares;
    const postCheck = checkValuationBridges(
      makeInput({
        crossCheck: {
          method: "EV/EBITDA (peers)",
          intrinsicPerShare,
          reconciliation: "n/a",
          bridge: { driver: "Peer EV/EBITDA 2026e", driverValue, driverYear: 2026, multiple, netDebt, minorities, shares },
        },
      }),
      0,
      2.15,
      "EUR",
      EXTRACT
    );
    expect(postCheck!.crossCheckBridge!.arithmeticOk).toBe(true);
  });

  it("arithmeticOk fails when the declared intrinsicPerShare does NOT match the bridge's own math — a check that runs on NOTHING today", () => {
    const postCheck = checkValuationBridges(
      makeInput({
        crossCheck: {
          method: "EV/EBITDA (peers)",
          intrinsicPerShare: 7.85,
          reconciliation: "n/a",
          bridge: { driver: "Peer EV/EBITDA 2026e", driverValue: 1195.4, driverYear: 2026, multiple: 2.0, netDebt: 500, minorities: 130, shares: 984.15 },
        },
      }),
      0,
      2.15,
      "EUR",
      EXTRACT
    );
    expect(postCheck!.crossCheckBridge!.arithmeticOk).toBe(false);
  });

  it("a DDM cross-check gets neither Check A (no multiple) nor an implied EV/EBITDA (a dividend stream is no EBITDA)", () => {
    const postCheck = checkValuationBridges(
      makeInput({
        crossCheck: {
          method: "DDM",
          intrinsicPerShare: 4.4,
          reconciliation: "n/a",
          bridge: { driver: "Dividend stream", driverValue: DRIVER_VALUE, driverYear: LATEST_FY, netDebt: NET_DEBT, minorities: MINORITIES, shares: SHARES },
        },
      }),
      0,
      2.15,
      "EUR",
      EXTRACT
    );
    expect(postCheck!.crossCheckBridge!.arithmeticOk).toBeNull();
    expect(postCheck!.crossCheckBridge!.impliedMultiple).toBeNull();
    expect(postCheck!.crossCheckBridge!.impliedPercentile).toBeNull();
  });
});

describe("the EV/EBITDA gates read only an EV bridge on EBITDA", () => {
  // Every gate below would compute on this dataset: kE = 1 (an Enterprise Value on the
  // latest year), FCF and dividends for the net-debt trajectory, a 10y EV/EBITDA history.
  const extract = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR" }),
    financials: [
      makeFinancialsRow({
        fiscalYear: LATEST_FY,
        ebitda: DRIVER_VALUE,
        netDebt: NET_DEBT,
        minorityInterest: MINORITIES,
        sharesDiluted: SHARES,
        freeCashFlow: 2000,
        dividendsPerShare: 0.5,
      }),
    ],
    multiples: EXTRACT.multiples,
  });
  const NET_INCOME = 5000;
  // A P/E bridge as the bridge rule wants it: an equity driver, net debt and minorities 0,
  // underwritten to FY+1 so the net-debt trajectory has a scenario to test.
  const peScenario = (multiple: number): BridgeScenario => {
    const intrinsicPerShare = (multiple * NET_INCOME) / SHARES;
    return {
      fairValue: intrinsicPerShare,
      bridge: { driver: "Net income 2026e", driverValue: NET_INCOME, driverYear: LATEST_FY + 1, multiple, netDebt: 0, minorities: 0, shares: SHARES, intrinsicPerShare },
    };
  };
  const peInput = makeInput({
    method: "P/E",
    bear: peScenario(8),
    base: peScenario(10),
    bull: peScenario(12),
    assumptions: { roic: 4.5, wacc: 6.5, terminalGrowth: null },
  });

  it("a P/E primary: the five gates read 'not an EV/EBITDA bridge' or 'equity bridge', never a spurious fail", () => {
    const postCheck = checkValuationBridges(peInput, 0, 14.18, "EUR", extract)!;
    for (const code of ["basis_same", "multiple_vs_market", "trailing_forward", "roic_vs_wacc"] as const) {
      expect(gateOf(postCheck, code), code).toEqual({ code, status: "unavailable", detail: "not an EV/EBITDA bridge" });
    }
    expect(gateOf(postCheck, "netdebt_trajectory")).toEqual({ code: "netdebt_trajectory", status: "unavailable", detail: "equity bridge · net debt 0" });
    expect(postCheck.priceAnchoringFlag).toBe(false);
    // The arithmetic is still checked; only the EV/EBITDA reads are gone.
    const base = postCheck.scenarios.find((s) => s.scenario === "base")!;
    expect(base.arithmeticOk).toBe(true);
    expect(base.impliedMultiple).toBeNull();
    expect(base.growthWedgePct).toBeNull();
  });

  it("a DCF whose driver is EBITDA keeps its implied EV/EBITDA; one on unlevered FCF does not, but keeps the net-debt trajectory", () => {
    const withoutMultiple = (driver: string): BridgeScenario => {
      const { multiple: _multiple, ...bridge } = scenarioAt(4.2).bridge!;
      return { fairValue: scenarioAt(4.2).fairValue, bridge: { ...bridge, driver } };
    };
    const onEbitda = checkValuationBridges(makeInput({ method: "DCF (FCFF)", base: withoutMultiple("Normalized EBITDA") }), 0, 14.18, "EUR", extract)!;
    expect(onEbitda.scenarios.find((s) => s.scenario === "base")!.impliedMultiple).toBeCloseTo(4.2, 6);
    expect(gateOf(onEbitda, "multiple_vs_market").detail).not.toBe("not an EV/EBITDA bridge");

    const onFcf = checkValuationBridges(makeInput({ method: "DCF (FCFF)", base: withoutMultiple("Unlevered FCF") }), 0, 14.18, "EUR", extract)!;
    expect(onFcf.scenarios.find((s) => s.scenario === "base")!.impliedMultiple).toBeNull();
    expect(gateOf(onFcf, "basis_same").detail).toBe("not an EV/EBITDA bridge");
    expect(gateOf(onFcf, "netdebt_trajectory").detail).toBe("no scenario targets FY2026");
  });

  it("a DCF that declares the EV itself as its driver is no bridge on EBITDA, whatever its label mentions", () => {
    // ENAV.MI and RACE.MI, 2026-11-28: the label named EBITDA in a parenthesis, the gates read
    // EV / EV as a 1.00x multiple with a +985% wedge, and trailing_forward passed on them.
    const { multiple: _multiple, ...bridge } = scenarioAt(4.2).bridge!;
    const ev = bridge.intrinsicPerShare * bridge.shares + bridge.netDebt + bridge.minorities;
    const base: BridgeScenario = { fairValue: scenarioAt(4.2).fairValue, bridge: { ...bridge, driver: "EV from DCF FCFF 2027-2036 (EBITDA 2026 275)", driverValue: ev } };
    const postCheck = checkValuationBridges(makeInput({ method: "DCF (FCFF)", base }), 0, 14.18, "EUR", extract)!;
    const read = postCheck.scenarios.find((s) => s.scenario === "base")!;
    expect(read.impliedMultiple).toBeNull();
    expect(read.growthWedgePct).toBeNull();
    expect(gateOf(postCheck, "basis_same").detail).toBe("not an EV/EBITDA bridge");
    expect(gateOf(postCheck, "trailing_forward").detail).toBe("not an EV/EBITDA bridge");

    // The same driver on the cross-check, whose intrinsic sits outside its bridge.
    const crossed = checkValuationBridges(
      makeInput({ crossCheck: { method: "DCF (FCFF)", intrinsicPerShare: bridge.intrinsicPerShare, reconciliation: "", bridge: { ...bridge, driver: "EV from DCF (EBITDA 2026 275)", driverValue: ev } } }),
      0,
      14.18,
      "EUR",
      extract
    )!;
    expect(crossed.crossCheckBridge!.impliedMultiple).toBeNull();
    expect(gateOf(crossed, "cross_check_basis").detail).toBe("not an EV/EBITDA bridge");

    // A real multiple near the band edge is still read: 1.2x is not "the EV itself".
    const low = checkValuationBridges(makeInput({ method: "DCF (FCFF)", base: { fairValue: base.fairValue, bridge: { ...bridge, driver: "Normalized EBITDA", driverValue: ev / 1.2 } } }), 0, 14.18, "EUR", extract)!;
    expect(low.scenarios.find((s) => s.scenario === "base")!.impliedMultiple).toBeCloseTo(1.2, 6);
  });

  it("a DCF on FCFE is an equity bridge; a method of no known family cannot be read as either", () => {
    const fcfe = checkValuationBridges(makeInput({ method: "DCF on FCFE" }), 0, 14.18, "EUR", extract)!;
    expect(gateOf(fcfe, "netdebt_trajectory").detail).toBe("equity bridge · net debt 0");
    const unknown = checkValuationBridges(makeInput({ method: "Monte Carlo" }), 0, 14.18, "EUR", extract)!;
    expect(gateOf(unknown, "netdebt_trajectory").detail).toBe("unknown method family");
    expect(gateOf(unknown, "basis_same").detail).toBe("not an EV/EBITDA bridge");
  });

  it("cross_check_basis and the cross-check's implied multiple skip a P/E cross-check", () => {
    const postCheck = checkValuationBridges(
      makeInput({
        crossCheck: {
          method: "P/E",
          intrinsicPerShare: (10 * NET_INCOME) / SHARES,
          reconciliation: "n/a",
          bridge: { driver: "Net income 2025", driverValue: NET_INCOME, driverYear: LATEST_FY, multiple: 10, netDebt: 0, minorities: 0, shares: SHARES },
        },
      }),
      0,
      14.18,
      "EUR",
      extract
    )!;
    expect(gateOf(postCheck, "cross_check_basis")).toEqual({ code: "cross_check_basis", status: "unavailable", detail: "not an EV/EBITDA bridge" });
    expect(postCheck.crossCheckBridge!.arithmeticOk).toBe(true);
    expect(postCheck.crossCheckBridge!.impliedMultiple).toBeNull();
  });
});

describe("gate: kill_price (analyst lenses only)", () => {
  it("is absent from PostCheck.gates for a base-report call (no killPrice key at all)", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.some((g) => g.code === "kill_price")).toBe(false);
  });

  it("passes when a numeric kill price is present (even when the caller includes the key)", () => {
    const postCheck = checkValuationBridges(makeInput({ killPrice: 9.5 }), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "kill_price")!.status).toBe("pass");
  });

  it("fails when killPrice is explicitly null", () => {
    const postCheck = checkValuationBridges(makeInput({ killPrice: null }), 0, 14.18, "EUR", EXTRACT);
    expect(postCheck!.gates.find((g) => g.code === "kill_price")!.status).toBe("fail");
  });

  it("checkKillPrice is directly testable standalone", () => {
    expect(checkKillPrice(9.5).status).toBe("pass");
    expect(checkKillPrice(null).status).toBe("fail");
    expect(checkKillPrice(undefined).status).toBe("fail");
  });

  it("fails when the kill price is the bear value written again, within 1%", () => {
    // 64.64 is exactly 1% above 64: the last price that is still the bear value.
    expect(checkKillPrice(64.64, null, 64)).toEqual({ code: "kill_price", status: "fail", detail: "64.64 is the bear value restated" });
    expect(checkKillPrice(63.36, null, 64).status).toBe("fail");
    expect(checkKillPrice(64.7, null, 64).status).toBe("pass");
    expect(checkKillPrice(50, null, 64)).toEqual({ code: "kill_price", status: "pass", detail: "50.00" });
  });

  it("only asks for a declaration when there is no positive bear value to compare with", () => {
    for (const bear of [undefined, null, 0, -5]) expect(checkKillPrice(64, null, bear).status).toBe("pass");
    expect(checkKillPrice(0, null, 0).status).toBe("pass");
  });

  it("compares with the bear INTRINSIC value, never with its buy price", () => {
    // Worth 64, bought at 44.80 with a 30% margin.
    const lens = (killPrice: number, bear: object) => checkValuationBridges(makeInput({ killPrice, bear } as never), 30, 14.18, "EUR", EXTRACT)!.gates.filter((g) => g.code === "kill_price");
    for (const bear of [{ fairValue: 44.8, intrinsic: 64 }, { fairValue: 44.8 }]) {
      expect(lens(64, bear).map((g) => g.status)).toEqual(["fail"]);
      expect(lens(44.8, bear).map((g) => g.status)).toEqual(["pass"]);
    }
  });

  it("unavailable (not fail) when killPrice is null but the lens explained why in killPriceNote", () => {
    const note = "Regulated asset base: no single price level invalidates the thesis";
    const postCheck = checkValuationBridges(makeInput({ killPrice: null, killPriceNote: note }), 0, 14.18, "EUR", EXTRACT);
    const gate = postCheck!.gates.find((g) => g.code === "kill_price")!;
    expect(gate.status).toBe("unavailable");
    expect(gate.detail).toBe(note);
  });

  it("still fails when the note is empty/whitespace — an empty reason is no reason", () => {
    expect(checkKillPrice(null, "   ").status).toBe("fail");
    expect(checkKillPrice(null, "").status).toBe("fail");
  });

  it("a numeric kill price passes regardless of any note, and an over-long note is clipped in the detail", () => {
    expect(checkKillPrice(9.5, "ignored").detail).toBe("9.50");
    const detail = checkKillPrice(null, "x".repeat(500)).detail;
    expect(detail).toHaveLength(200);
    expect(detail.endsWith("…")).toBe(true);
  });
});

describe("a lens's own gates (opts.isLens)", () => {
  const FACTS: UpdateFacts = { riskFree: { value: 3.5, asOf: null, source: null }, beta: { value: 1, kind: "company", asOf: null, source: null }, netDebt: null, sharesOutstanding: null };
  const costOfCapital: CostOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9 };
  const lens = (overrides: object = {}) => makeInput({ method: "DCF", contract: 2, assumptions: { wacc: 9, roic: null, terminalGrowth: null }, costOfCapital, ...overrides } as never);
  const gate = (code: GateCode, input: BridgeCheckInput, facts: UpdateFacts | null, opts?: { isLens?: boolean }) =>
    checkValuationBridges(input, 0, 14.18, "EUR", EXTRACT, facts, opts)!.gates.find((g) => g.code === code)!;

  it("never asks a lens for the levers it does not declare", () => {
    expect(gate("lever_basis", lens(), FACTS, { isLens: true })).toEqual({ code: "lever_basis", status: "unavailable", detail: "a lens declares no basis for its multiple" });
    expect(gate("dcf_recompute", lens(), FACTS, { isLens: true })).toEqual({ code: "dcf_recompute", status: "unavailable", detail: "a lens declares no DCF flows" });
    // The same JSON on the report: a DCF with no flows is a failure.
    expect(gate("dcf_recompute", lens(), FACTS).status).toBe("fail");
  });

  it("judges its cost of capital and its fixed inputs like the report's", () => {
    expect(gate("cost_of_capital", lens(), FACTS, { isLens: true }).status).toBe("pass");
    expect(gate("fixed_inputs", lens(), FACTS, { isLens: true }).status).toBe("pass");
    expect(gate("cost_of_capital", lens({ costOfCapital: undefined }), FACTS, { isLens: true }).status).toBe("fail");
    expect(gate("fixed_inputs", lens({ costOfCapital: { ...costOfCapital, beta: 1.4, costOfEquity: 11.2 } }), FACTS, { isLens: true }).status).toBe("fail");
  });

  it("leaves its inputs unchecked, not failed, when the notes have no facts: they are not the lens's to repair", () => {
    expect(gate("fixed_inputs", lens(), null, { isLens: true }).status).toBe("unavailable");
    expect(gate("fixed_inputs", lens(), null).status).toBe("fail");
    // The premium is a constant, facts or not.
    expect(gate("fixed_inputs", lens({ costOfCapital: { ...costOfCapital, equityRiskPremium: 5 } }), null, { isLens: true }).status).toBe("fail");
  });

  it("asks a lens to repair no gate that reads the price, the market or a judgment", () => {
    for (const code of ["bear_breaks_price", "multiple_vs_market", "trailing_forward", "roic_vs_wacc", "netdebt_trajectory", "cross_check", "method_distinct", "method_by_profile", "justified_ptbv", "dcf_recompute", "sensitivity_center", "dividend_coverage"] as const) {
      expect(LENS_REPAIRABLE_GATES).not.toContain(code);
    }
    expect(LENS_REPAIRABLE_GATES).toHaveLength(10);
  });
});

describe("PostCheck.basis is always the recomputed BasisReconciliation for the given extract", () => {
  it("threads through kE/kEn/confidence from computeBasisReconciliation", () => {
    const postCheck = checkValuationBridges(makeInput(), 0, 14.18, "EUR", UNVERIFIED_EXTRACT);
    expect(postCheck!.basis.kE).toBeNull();
    expect(postCheck!.basis.confidence).toBe("unavailable");
  });
});

describe("provider-basis reads scale the declared EV bridge by kB", () => {
  // kE = 0.9 (EV_P 4500 / evEbitda 5 = 900 vs EBITDA_S 1000); kB = (4500 − 3700) / (500 + 200)
  // = 800 / 700 ≈ 1.142857 — see grounding-anchors.test.ts for the same fixture.
  const kbExtract = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR" }),
    financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: 1000, netDebt: 500, minorityInterest: 200, sharesDiluted: 100 })],
    multiples: [makeMultiplesRow({ fiscalYear: 2025, evEbitda: 5, enterpriseValue: 4500, marketCap: 3700 })],
  });
  const bridgeAt = (driverValue: number, driverYear: number, intrinsicPerShare: number) => ({
    driver: "EBITDA",
    driverValue,
    driverYear,
    netDebt: 500,
    minorities: 200,
    shares: 100,
    intrinsicPerShare,
  });

  it("impliedMultipleProvider = (intrinsic × shares + kB × bridge) / (kE × driver)", () => {
    const base: BridgeScenario = { fairValue: 37, bridge: bridgeAt(1000, 2025, 37) };
    const baseCheck = checkValuationBridges(makeInput({ base }), 0, 30, "EUR", kbExtract)!.scenarios.find((s) => s.scenario === "base")!;
    // statement: (3700 + 700) / 1000 = 4.4 — our own bridge, unscaled
    expect(baseCheck.impliedMultiple).toBeCloseTo(4.4, 9);
    // provider: (3700 + 8/7 × 700) / (0.9 × 1000) = 4500 / 900 = 5.0 (kE-only: 4.4 / 0.9 ≈ 4.8889)
    expect(baseCheck.impliedMultipleProvider).toBeCloseTo(5.0, 9);
  });

  it("the LTM-equivalent read of a forward driver is scaled the same way", () => {
    const base: BridgeScenario = { fairValue: 37, bridge: bridgeAt(1200, 2026, 37) };
    const baseCheck = checkValuationBridges(makeInput({ base }), 0, 30, "EUR", kbExtract)!.scenarios.find((s) => s.scenario === "base")!;
    // forward: (3700 + 800) / (0.9 × 1200) = 4500 / 1080 ≈ 4.166667
    expect(baseCheck.impliedMultipleProvider).toBeCloseTo(4.166667, 5);
    // LTM-equivalent on EBITDA_S 2025 = 1000: 4500 / 900 = 5.0
    expect(baseCheck.impliedMultipleLtm).toBeCloseTo(5.0, 9);
  });

  it("the cross-check's own bridge is scaled the same way", () => {
    const { intrinsicPerShare: _omit, ...ccBridge } = bridgeAt(1000, 2025, 37);
    const postCheck = checkValuationBridges(
      makeInput({ crossCheck: { method: "EV/EBITDA", intrinsicPerShare: 37, reconciliation: "n/a", bridge: ccBridge } }),
      0,
      30,
      "EUR",
      kbExtract
    );
    // (3700 + 800) / 900 = 5.0
    expect(postCheck!.crossCheckBridge!.impliedMultipleProvider).toBeCloseTo(5.0, 9);
  });
});

describe("robustness: malformed model JSON degrades to unavailable, never throws, never passes", () => {
  it("a missing bear/base/bull key does not crash; the dependent gates read unavailable", () => {
    const garbage = { method: "EV/EBITDA", sector: "Energy", currency: "EUR", base: scenarioAt(4.2), bull: scenarioAt(5.5) } as unknown as BridgeCheckInput;
    const postCheck = checkValuationBridges(garbage, 0, 14.18, "EUR", EXTRACT)!;
    expect(postCheck).not.toBeNull();
    const bear = postCheck.scenarios.find((s) => s.scenario === "bear")!;
    expect(bear.statedIntrinsic).toBeNull();
    expect(bear.mosOk).toBeNull();
    const status = (code: string) => postCheck.gates.find((g) => g.code === code)!.status;
    expect(status("bear_breaks_price")).toBe("unavailable");
    expect(status("horizon_consistent")).toBe("unavailable");
    expect(postCheck.expectedValue).toBeNull();
  });

  it("a missing BASE scenario makes the base-dependent gates unavailable, not pass", () => {
    const garbage = { method: "EV/EBITDA", sector: "Energy", currency: "EUR", bear: scenarioAt(3.0), bull: scenarioAt(5.5), crossCheck: { method: "DDM", intrinsicPerShare: 13, reconciliation: "" } } as unknown as BridgeCheckInput;
    const postCheck = checkValuationBridges(garbage, 0, 14.18, "EUR", EXTRACT)!;
    const status = (code: string) => postCheck.gates.find((g) => g.code === code)!.status;
    expect(status("multiple_vs_market")).toBe("unavailable");
    expect(status("cross_check")).toBe("unavailable");
    expect(status("trailing_forward")).toBe("unavailable");
    expect(postCheck.priceAnchoringFlag).toBe(false);
  });

  it("null/string fields in bridges, probabilities, assumptions and crossCheck are dropped, not computed on", () => {
    const base = scenarioAt(4.2) as unknown as Record<string, unknown>;
    (base.bridge as Record<string, unknown>).netDebt = null; // a bridge missing a term can't be recomputed
    const bull = { ...scenarioAt(5.5), probability: "0.25" } as unknown as BridgeScenario;
    const bear = { ...scenarioAt(3.0), probability: null } as unknown as BridgeScenario;
    const garbage = {
      method: "EV/EBITDA",
      sector: "Energy",
      currency: "EUR",
      bull,
      base,
      bear,
      assumptions: { roic: "4.5", wacc: 6.5, terminalGrowth: null },
      crossCheck: { method: "DDM", intrinsicPerShare: "13", reconciliation: "x" },
    } as unknown as BridgeCheckInput;
    const postCheck = checkValuationBridges(garbage, 0, 14.18, "EUR", EXTRACT)!;
    const baseCheck = postCheck.scenarios.find((s) => s.scenario === "base")!;
    expect(baseCheck.arithmeticOk).toBeNull();
    expect(baseCheck.impliedMultiple).toBeNull();
    const status = (code: string) => postCheck.gates.find((g) => g.code === code)!.status;
    expect(status("probabilities")).toBe("unavailable");
    expect(status("roic_vs_wacc")).toBe("unavailable");
    expect(status("cross_check")).toBe("unavailable");
    expect(status("cross_check_basis")).toBe("unavailable");
    expect(status("multiple_vs_market")).toBe("unavailable");
  });

  it("a garbage killPrice (declared but not numeric) still produces the gate, and it fails", () => {
    const postCheck = checkValuationBridges({ ...makeInput(), killPrice: "n/a" } as unknown as BridgeCheckInput, 0, 14.18, "EUR", EXTRACT)!;
    expect(postCheck.gates.find((g) => g.code === "kill_price")!.status).toBe("fail");
  });

  it("returns null (not a throw) when the result isn't an object at all", () => {
    expect(checkValuationBridges(null as unknown as BridgeCheckInput, 0, 14.18, "EUR", EXTRACT)).toBeNull();
    expect(checkValuationBridges("garbage" as unknown as BridgeCheckInput, 0, 14.18, "EUR", EXTRACT)).toBeNull();
  });
});

// ─── 2026-10: every analysis gets the gates, with or without a dataset ─────────────

/** The gate with `code`, or a thrown assertion when the array lacks it. */
function gateOf(postCheck: PostCheck | null, code: GateCode) {
  const gate = postCheck?.gates.find((g) => g.code === code);
  expect(gate, `gate ${code}`).toBeDefined();
  return gate!;
}

describe("without a dataset", () => {
  // A Quick result under the current output contract: bridges, probabilities, a cross-check with its own bridge
  // and a sensitivity grid centred on the base intrinsic value — everything the
  // contract-only gates read, nothing that needs a paste.
  const baseIntrinsic = scenarioAt(4.2).bridge!.intrinsicPerShare;
  const crossCheckIntrinsic = (4.0 * DRIVER_VALUE - NET_DEBT - MINORITIES) / SHARES;
  const quickResult = makeInput({
    bear: { ...scenarioAt(3.0), probability: 0.25 },
    base: { ...scenarioAt(4.2), probability: 0.5 },
    bull: { ...scenarioAt(5.5), probability: 0.25 },
    crossCheck: {
      method: "EV/RAB",
      intrinsicPerShare: crossCheckIntrinsic,
      reconciliation: "n/a",
      bridge: { driver: "RAB", driverValue: DRIVER_VALUE, driverYear: LATEST_FY, multiple: 4.0, netDebt: NET_DEBT, minorities: MINORITIES, shares: SHARES },
    },
    sensitivity: {
      leverA: { name: "Multiple", values: [3.8, 4.2, 4.6] },
      leverB: { name: "EBITDA", values: [13500, 14200, 14900] },
      intrinsicPerShare: [
        [baseIntrinsic - 2, baseIntrinsic - 1, baseIntrinsic],
        [baseIntrinsic - 1, baseIntrinsic, baseIntrinsic + 1],
        [baseIntrinsic, baseIntrinsic + 1, baseIntrinsic + 2],
      ],
    },
  });
  const DATASET_GATES: GateCode[] = [
    "basis_same",
    "multiple_vs_market",
    "trailing_forward",
    "netdebt_trajectory",
    "roic_vs_wacc",
    "cross_check_basis",
    "dividend_coverage",
    "units_match",
  ];

  it("returns a PostCheck: the contract-only gates compute, the dataset gates read 'no dataset', basis is EMPTY_BASIS", () => {
    const postCheck = checkValuationBridges(quickResult, 0, 14.18, "EUR", null);
    expect(postCheck).not.toBeNull();
    expect(postCheck!.basis).toBe(EMPTY_BASIS);
    expect(postCheck!.marketImplied).toBeNull();
    expect(postCheck!.priceAnchoringFlag).toBe(false);

    for (const code of DATASET_GATES) {
      expect(gateOf(postCheck, code)).toEqual({ code, status: "unavailable", detail: "no dataset" });
    }
    for (const code of ["horizon_consistent", "bear_breaks_price", "probabilities", "cross_check", "scenario_order", "method_distinct", "sensitivity_center"] as const) {
      expect(gateOf(postCheck, code).status, code).toBe("pass");
    }
    expect(postCheck!.expectedValue).not.toBeNull();

    // Check A/B run on the model's own bridges, the cross-check's included; the
    // statement-basis implied multiple only on the EV/EBITDA base (the EV/RAB cross-check's
    // driver is the RAB, no EBITDA). Only the reads that need a history stay null.
    const base = postCheck!.scenarios.find((s) => s.scenario === "base")!;
    expect(base.arithmeticOk).toBe(true);
    expect(base.mosOk).toBe(true);
    expect(base.impliedMultiple).toBeCloseTo(4.2, 6);
    expect(base.impliedMultipleProvider).toBeNull();
    expect(base.impliedPercentile).toBeNull();
    expect(postCheck!.crossCheckBridge).toEqual({
      recomputedIntrinsic: expect.closeTo(crossCheckIntrinsic, 6),
      arithmeticOk: true,
      impliedMultiple: null,
      impliedMultipleProvider: null,
      impliedPercentile: null,
    });
  });

  it("keeps the fixed gate order: the original ones, the contract-only ones, the declared levers, the profile's (sections_present lives in checkReportStructure)", () => {
    const postCheck = checkValuationBridges(quickResult, 0, 14.18, "EUR", null);
    expect(postCheck!.gates.map((g) => g.code)).toEqual([
      "basis_same",
      "horizon_consistent",
      "bear_breaks_price",
      "multiple_vs_market",
      "trailing_forward",
      "netdebt_trajectory",
      "roic_vs_wacc",
      "probabilities",
      "cross_check",
      "cross_check_basis",
      "scenario_order",
      "method_distinct",
      "sensitivity_center",
      "dividend_coverage",
      "units_match",
      "cost_of_capital",
      "fixed_inputs",
      "lever_basis",
      "dcf_recompute",
      "method_by_profile",
      "implied_return",
      "dividend_payable",
    ]);
  });

  it("puts kill_price last on a lens", () => {
    const codes = checkValuationBridges({ ...quickResult, killPrice: 3 }, 0, 14.18, "EUR", null)!.gates.map((g) => g.code);
    expect(codes).toHaveLength(23);
    expect(codes.at(-1)).toBe("kill_price");
  });

  it("treats an extract with no financial rows exactly like no extract", () => {
    expect(checkValuationBridges(quickResult, 0, 14.18, "EUR", makeExtract())).toEqual(
      checkValuationBridges(quickResult, 0, 14.18, "EUR", null)
    );
  });
});

describe("the declared levers, read from a result and its contract", () => {
  // Two results as they were saved before the declarations: no contract, no new field.
  const OLD_MULTIPLE = makeInput({ assumptions: { wacc: 8, roic: 10, terminalGrowth: 1 } });
  const dcfScenario = (multiple: number): BridgeScenario => {
    const s = scenarioAt(multiple);
    return { ...s, bridge: { ...s.bridge!, driver: "EV from the flows", driverValue: multiple * DRIVER_VALUE, multiple: undefined } };
  };
  const OLD_DCF = makeInput({ method: "DCF", bear: dcfScenario(3), base: dcfScenario(4.2), bull: dcfScenario(5.5) });
  const levers = (input: BridgeCheckInput, facts?: UpdateFacts | null) => {
    const gates = checkValuationBridges(input, 0, 14.18, "EUR", EXTRACT, facts)!.gates;
    return Object.fromEntries(
      (["cost_of_capital", "fixed_inputs", "lever_basis", "dcf_recompute"] as const).map((code) => [code, gates.find((g) => g.code === code)!])
    );
  };
  const COST: CostOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 0.9, extraPremium: 0, costOfEquity: 8.45, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 8.45 };
  const FACTS: UpdateFacts = {
    riskFree: { value: 3.5, asOf: null, source: null },
    beta: { value: 0.9, kind: "company", asOf: null, source: null },
    netDebt: { value: NET_DEBT, perimeter: null, asOf: null, source: null },
    sharesOutstanding: { value: SHARES, asOf: null, source: null },
  };

  it("reads an analysis saved before them as unavailable, never failed", () => {
    const old = { status: "unavailable", detail: "saved before this check" };
    expect(levers(OLD_MULTIPLE)).toMatchObject({ cost_of_capital: old, fixed_inputs: old, lever_basis: old, dcf_recompute: { status: "unavailable", detail: "not a DCF" } });
    expect(levers(OLD_DCF)).toMatchObject({ dcf_recompute: old, lever_basis: { status: "unavailable", detail: "the method applies no multiple" } });
  });

  it("fails the same missing declarations on a result of the new contract", () => {
    const missing = { status: "fail", detail: "not declared, or malformed" };
    expect(levers({ ...OLD_MULTIPLE, contract: 2 })).toMatchObject({ cost_of_capital: missing, fixed_inputs: missing, lever_basis: missing });
    expect(levers({ ...OLD_DCF, contract: 2 })).toMatchObject({ dcf_recompute: missing });
  });

  it("anchors an EV/EBITDA on its own history, the means of the provider's line included when the basis is the same", () => {
    // Median of the history: (3.2 + 3.5) / 2 = 3.35, on the same basis (kE 1).
    const basis = { kind: "history" as const, anchorValue: 3.4, roe: null, growth: null, note: "" };
    const gate = levers({ ...OLD_MULTIPLE, contract: 2, leverBasis: basis }).lever_basis;
    expect(gate.status).toBe("pass");
    expect(gate.detail).toContain("same-basis median of own history");
    // Mean of the last five years, printed on the provider's line alone: 4.28.
    expect(levers({ ...OLD_MULTIPLE, contract: 2, leverBasis: { ...basis, anchorValue: 4.3 } }).lever_basis).toMatchObject({ status: "pass", detail: expect.stringContaining("late mean") });
    // 7 is no statistic of either line.
    expect(levers({ ...OLD_MULTIPLE, contract: 2, leverBasis: { ...basis, anchorValue: 7 } }).lever_basis.status).toBe("fail");
  });

  it("refuses a statistic of the provider's line when the two bases differ: the prompt forbids applying it", () => {
    // The provider's EV over its own multiple gives an EBITDA of 0.8 of the statement's: kE 0.8,
    // so its 5.4x maximum is 4.32x on the statement's EBITDA.
    const extract = makeExtract({
      ...EXTRACT,
      multiples: EXTRACT.multiples.map((m) => ({ ...m, enterpriseValue: m.enterpriseValue == null ? m.enterpriseValue : m.enterpriseValue * 0.8 })),
    });
    const gate = (anchorValue: number) =>
      checkValuationBridges(
        { ...OLD_MULTIPLE, contract: 2, leverBasis: { kind: "history", anchorValue, roe: null, growth: null, note: "" } },
        0, 14.18, "EUR", extract
      )!.gates.find((g) => g.code === "lever_basis")!;
    expect(gate(4.3).status).toBe("pass");
    expect(gate(5.4).status).toBe("fail");
  });

  it("fails a method that applies a multiple when its base bridge has none, from the contract on", () => {
    const { multiple: _multiple, ...bridge } = OLD_MULTIPLE.base!.bridge!;
    const bare = { ...OLD_MULTIPLE, base: { ...OLD_MULTIPLE.base!, bridge } };
    expect(levers({ ...bare, contract: 2 }).lever_basis).toMatchObject({ status: "fail", detail: "no base bridge, or no multiple on it" });
    expect(levers(bare).lever_basis).toMatchObject({ status: "unavailable", detail: "saved before this check" });
  });

  it("leaves a DCF's per-share step unchecked when the statements are in another currency", () => {
    const s = { flows: [1000, 1000, 1000, 1000, 1000], discountRate: 10, terminalGrowth: 0, enterpriseValue: 10000 };
    const dcf = { flowKind: "FCFF" as const, perimeter: "", firstYear: 2026, bull: s, base: s, bear: s };
    const at = { fairValue: 9, deltaPercent: 0, bridge: { driver: "EV", driverValue: 10000, driverYear: 2026, netDebt: 0, minorities: 0, shares: 1000, intrinsicPerShare: 9 } };
    const input = makeInput({ method: "DCF", contract: 2, dcf, assumptions: { wacc: 10, roic: null, terminalGrowth: 0 }, bear: at, base: at, bull: at });
    const gate = (reportingCurrency: string) =>
      checkValuationBridges({ ...input, currency: "EUR" }, 0, 14.18, "EUR", makeExtract({ ...EXTRACT, meta: makeMeta({ reportingCurrency }) }))!.gates.find((g) => g.code === "dcf_recompute")!.status;
    expect(gate("USD")).toBe("unavailable");
    expect(gate("EUR")).toBe("fail");
  });

  it("asks no lever of a method that applies none, even with a stray multiple on its bridge", () => {
    const base = OLD_DCF.base;
    const stray = { ...OLD_DCF, contract: 2, base: { ...base, bridge: { ...base.bridge!, multiple: 1 } } };
    expect(levers(stray).lever_basis).toMatchObject({ status: "unavailable", detail: "the method applies no multiple" });
  });

  it("anchors a P/B on the history of the P/B, not on the EV/EBITDA one", () => {
    const pbExtract = { ...EXTRACT, multiples: EXTRACT.multiples.map((m, i) => ({ ...m, pb: 1 + i / 10 })) };
    const input: BridgeCheckInput = {
      ...OLD_MULTIPLE,
      method: "P/B",
      contract: 2,
      leverBasis: { kind: "history", anchorValue: 1.9, roe: null, growth: null, note: "" },
    };
    const gate = (anchorValue: number) =>
      checkValuationBridges({ ...input, leverBasis: { ...input.leverBasis!, anchorValue } }, 0, 14.18, "EUR", pbExtract)!.gates.find((g) => g.code === "lever_basis")!;
    expect(gate(1.9).status).toBe("pass"); // the maximum of the P/B
    expect(gate(5.4).status).toBe("fail"); // the maximum of the EV/EBITDA
  });

  it("compares net debt and shares with the facts only on the dataset's scale, and no net debt on an equity bridge", () => {
    const scaled = makeExtract({ ...EXTRACT, meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }) });
    const detail = (over: Partial<BridgeCheckInput>) =>
      checkValuationBridges({ ...OLD_MULTIPLE, contract: 2, costOfCapital: COST, units: "millions", ...over }, 0, 14.18, "EUR", scaled, FACTS)!.gates.find((g) => g.code === "fixed_inputs")!.detail;
    expect(detail({})).toContain("not judged, distance from the latest published: net debt 0.0%, shares 0.0%");
    expect(detail({ units: "billions" })).not.toContain("net debt");
    expect(detail({ method: "P/B" })).not.toContain("net debt");
    expect(detail({ method: "P/B" })).toContain("shares 0.0%");
    // The fact is in the reporting currency (EUR), the bridge in the result's.
    expect(detail({ currency: "USD" })).not.toContain("net debt");
  });

  it("reads a DCF on FCFE as an equity bridge: no net debt to compare, nor to follow", () => {
    const s = { flows: [1000, 1000, 1000, 1000, 1000], discountRate: 10, terminalGrowth: 0, enterpriseValue: 10000 };
    const equity: BridgeScenario = { fairValue: 100, bridge: { driver: "Equity value", driverValue: 10000, driverYear: LATEST_FY + 1, netDebt: 0, minorities: 0, shares: 100, intrinsicPerShare: 100 } };
    const input = (flowKind: "FCFE" | "FCFF") =>
      makeInput({ method: "DCF", contract: 2, units: "millions", costOfCapital: COST, dcf: { flowKind, perimeter: "", firstYear: 2026, bull: s, base: s, bear: s }, bear: equity, base: equity, bull: equity });
    const indebted = makeExtract({
      meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
      financials: [makeFinancialsRow({ fiscalYear: LATEST_FY, netDebt: NET_DEBT, freeCashFlow: 100, dividendsPerShare: 0, sharesDiluted: 100 })],
    });
    const gate = (flowKind: "FCFE" | "FCFF", code: string) => checkValuationBridges(input(flowKind), 0, 90, "EUR", indebted, FACTS)!.gates.find((g) => g.code === code)!;
    expect(gate("FCFE", "netdebt_trajectory")).toMatchObject({ status: "unavailable", detail: "equity bridge · net debt 0" });
    expect(gate("FCFE", "fixed_inputs").detail).not.toContain("net debt");
    // Whatever its label says, it is no EV over an EBITDA.
    const labelled = { ...equity, bridge: { ...equity.bridge!, driver: "Equity value (EBITDA 14200)", driverValue: 2000 } };
    const scenarios = checkValuationBridges({ ...input("FCFE"), bear: labelled, base: labelled, bull: labelled }, 0, 90, "EUR", indebted, FACTS)!.scenarios;
    expect(scenarios.every((sc) => sc.impliedMultiple === null)).toBe(true);
    // The same numbers on an FCFF do leave a debt out.
    expect(gate("FCFF", "netdebt_trajectory").status).toBe("fail");
  });

  it("redoes a DCF against the driver of each bridge, whatever the driver is", () => {
    const flows = [1000, 1000, 1000, 1000, 1000];
    // Five flat flows at 10% and no growth are a perpetuity: 1000 / 0.10 = 10000.
    const s = { flows, discountRate: 10, terminalGrowth: 0, enterpriseValue: 10000 };
    const dcf = { flowKind: "FCFF" as const, perimeter: "after tax", firstYear: 2026, bull: s, base: s, bear: s };
    const at = (driverValue: number): BridgeScenario => ({ fairValue: 1, bridge: { driver: "EBITDA", driverValue, driverYear: 2026, netDebt: 0, minorities: 0, shares: 100, intrinsicPerShare: 100 } });
    const input = (driverValue: number) => makeInput({ method: "DCF", contract: 2, dcf, assumptions: { wacc: 10, roic: null, terminalGrowth: 0 }, bear: at(10000), base: at(driverValue), bull: at(10000) });
    expect(levers(input(10000)).dcf_recompute.status).toBe("pass");
    // An EBITDA as the driver of a DCF: the check fails, it does not vanish.
    expect(levers(input(1400)).dcf_recompute).toMatchObject({ status: "fail", detail: expect.stringContaining("≠ bridge") });
  });
});

describe("gate: scenario_order", () => {
  const at = (bear: number, base: number, bull: number) =>
    makeInput({ bear: { fairValue: bear }, base: { fairValue: base }, bull: { fairValue: bull } });

  it("passes when bear < base < bull strictly", () => {
    expect(gateOf(checkValuationBridges(at(8, 12, 15), 0, 10, "EUR", null), "scenario_order")).toEqual({
      code: "scenario_order",
      status: "pass",
      detail: "bear 8.00 · base 12.00 · bull 15.00",
    });
  });

  it("fails when two scenarios tie (12/12/15)", () => {
    expect(gateOf(checkValuationBridges(at(12, 12, 15), 0, 10, "EUR", null), "scenario_order").status).toBe("fail");
  });

  it("compares INTRINSIC values: the MoS-adjusted fair values are grossed up first", () => {
    // 6.4 / 9.6 / 12 at MoS 20% are the buy targets of 8 / 12 / 15.
    expect(gateOf(checkValuationBridges(at(6.4, 9.6, 12), 20, 10, "EUR", null), "scenario_order").detail).toBe("bear 8.00 · base 12.00 · bull 15.00");
  });

  it("unavailable when a scenario is missing", () => {
    const noBear = { method: "EV/EBITDA", sector: "S", currency: "EUR", base: { fairValue: 12 }, bull: { fairValue: 15 } } as unknown as BridgeCheckInput;
    expect(gateOf(checkValuationBridges(noBear, 0, 10, "EUR", null), "scenario_order")).toEqual({
      code: "scenario_order",
      status: "unavailable",
      detail: "scenario missing",
    });
  });
});

describe("gate: method_distinct", () => {
  const withCrossCheck = (primary: string, second: string) =>
    makeInput({ method: primary, crossCheck: { method: second, intrinsicPerShare: 14, reconciliation: "n/a" } });

  it("fails when the cross-check is the same method family ('EV/EBITDA (peers)' is still EV/EBITDA)", () => {
    expect(gateOf(checkValuationBridges(withCrossCheck("EV/EBITDA", "EV/EBITDA (peers)"), 0, 14.18, "EUR", null), "method_distinct").status).toBe("fail");
  });

  it("passes when the families differ", () => {
    expect(gateOf(checkValuationBridges(withCrossCheck("EV/EBITDA", "DDM"), 0, 14.18, "EUR", null), "method_distinct")).toEqual({
      code: "method_distinct",
      status: "pass",
      detail: "EV/EBITDA vs DDM",
    });
  });

  it("a method that only starts with a family's letters belongs to none: 'Peer EV/EBITDA' is not P/E", () => {
    const gate = gateOf(checkValuationBridges(withCrossCheck("EV/EBITDA", "Peer EV/EBITDA"), 0, 14.18, "EUR", null), "method_distinct");
    expect(gate).toEqual({ code: "method_distinct", status: "unavailable", detail: "EV/EBITDA vs Peer EV/EBITDA · unknown method family" });
  });

  it("a family followed by a qualifier still belongs to it: 'P/E (forward)' is P/E, 'DCF on FCFE' is DCF", () => {
    expect(gateOf(checkValuationBridges(withCrossCheck("P/E (forward)", "P/E"), 0, 14.18, "EUR", null), "method_distinct").status).toBe("fail");
    expect(gateOf(checkValuationBridges(withCrossCheck("DCF on FCFE", "DCF (FCFF)"), 0, 14.18, "EUR", null), "method_distinct").status).toBe("fail");
  });

  it("unavailable when a method belongs to no known family", () => {
    const gate = gateOf(checkValuationBridges(withCrossCheck("EV/EBITDA", "Monte Carlo"), 0, 14.18, "EUR", null), "method_distinct");
    expect(gate.status).toBe("unavailable");
    expect(gate.detail).toBe("EV/EBITDA vs Monte Carlo · unknown method family");
  });

  it("unavailable when no cross-check is declared", () => {
    expect(gateOf(checkValuationBridges(makeInput(), 0, 14.18, "EUR", null), "method_distinct").status).toBe("unavailable");
  });
});

describe("gate: sensitivity_center", () => {
  const baseIntrinsic = scenarioAt(4.2).bridge!.intrinsicPerShare; // ≈ 14.2667
  function gridCentredOn(centre: number, middleRow?: [number, number, number]): Sensitivity {
    return {
      leverA: { name: "Multiple", values: [3.8, 4.2, 4.6] },
      leverB: { name: "EBITDA", values: [13500, 14200, 14900] },
      intrinsicPerShare: [
        [centre - 2, centre - 1, centre],
        middleRow ?? [centre - 1, centre, centre + 1],
        [centre, centre + 1, centre + 2],
      ],
    };
  }
  const check = (sensitivity?: Sensitivity) =>
    gateOf(checkValuationBridges(makeInput(sensitivity ? { sensitivity } : {}), 0, 14.18, "EUR", null), "sensitivity_center");

  it("passes when the centre is the base intrinsic value within ±1% (here +0.5%)", () => {
    expect(check(gridCentredOn(baseIntrinsic * 1.005)).status).toBe("pass");
  });

  it("fails when the centre sits 3% away from the base intrinsic value", () => {
    const gate = check(gridCentredOn(baseIntrinsic * 1.03));
    expect(gate.status).toBe("fail");
    expect(gate.detail).toBe(`centre ${(baseIntrinsic * 1.03).toFixed(2)} · base ${baseIntrinsic.toFixed(2)}`);
  });

  it("fails when the central row is not monotonic (a grid that was interpolated, not recomputed)", () => {
    const gate = check(gridCentredOn(baseIntrinsic, [baseIntrinsic - 1, baseIntrinsic, baseIntrinsic - 0.5]));
    expect(gate.status).toBe("fail");
    expect(gate.detail).toContain("non-monotonic");
  });

  it("fails when the central column is not monotonic, even with a monotonic central row", () => {
    const grid = gridCentredOn(baseIntrinsic);
    grid.intrinsicPerShare[2][1] = baseIntrinsic - 0.5; // column: c−1, c, c−0.5
    const gate = check(grid);
    expect(gate.status).toBe("fail");
    expect(gate.detail).toContain("non-monotonic");
  });

  it("unavailable when no sensitivity is declared", () => {
    expect(check()).toEqual({ code: "sensitivity_center", status: "unavailable", detail: "sensitivity or base bridge missing" });
  });

  it("unavailable when the grid is declared but the base scenario has no bridge to centre it on", () => {
    const gate = gateOf(
      checkValuationBridges(makeInput({ sensitivity: gridCentredOn(baseIntrinsic), base: { fairValue: scenarioAt(4.2).fairValue } }), 0, 14.18, "EUR", null),
      "sensitivity_center"
    );
    expect(gate).toEqual({ code: "sensitivity_center", status: "unavailable", detail: "sensitivity or base bridge missing" });
  });
});

describe("gate: dividend_coverage", () => {
  // FCF 500 / 100 / 120 / — / 110: the year without FCF is skipped BEFORE the 3-year window
  // is taken, so the mean is (100 + 120 + 110) / 3 = 110, never (120 + 110) / 2.
  const fcfByYear: Array<[number, number | null]> = [[2021, 500], [2022, 100], [2023, 120], [2024, null], [2025, 110]];
  const dividendExtract = (overrides: { sharesDiluted?: number | null; fcf?: Array<number | null>; currency?: string } = {}) =>
    makeExtract({
      meta: makeMeta({ reportingCurrency: overrides.currency ?? "EUR", units: "millions" }),
      financials: fcfByYear.map(([fiscalYear, fcf], i) =>
        makeFinancialsRow({ fiscalYear, freeCashFlow: overrides.fcf ? overrides.fcf[i] : fcf, sharesDiluted: overrides.sharesDiluted === undefined ? 100 : overrides.sharesDiluted })
      ),
    });
  // Base DPS 0.88 × 100 shares = 88 vs mean FCF 110 → 0.80. The bull DPS 1.20 would give
  // 1.09: reading the wrong column turns this pass into a fail.
  const dividends = (base: number, bull = 1.2): DividendPath => ({
    policy: "n/a",
    lastDps: 0.8,
    path: [
      { year: 2026, bull, base, bear: base * 0.9 },
      { year: 2027, bull, base, bear: base * 0.9 },
      { year: 2028, bull, base, bear: base * 0.9 },
    ],
  });
  const check = (input: BridgeCheckInput, extract: Parameters<typeof checkValuationBridges>[4]) =>
    gateOf(checkValuationBridges(input, 0, 14.18, "EUR", extract), "dividend_coverage");

  it("passes 'no dividend' for a declared non-payer, even without a dataset", () => {
    expect(check(makeInput({ dividends: null }), null)).toEqual({ code: "dividend_coverage", status: "pass", detail: "no dividend" });
  });

  it("passes when the first-year BASE dividend is covered by the mean of the last three reported FCFs (ratio 0.80)", () => {
    expect(check(makeInput({ dividends: dividends(0.88) }), dividendExtract())).toEqual({
      code: "dividend_coverage",
      status: "pass",
      detail: "DPS 0.88 × shares 100 = 88 · mean FCF(3y) 110 · ratio 0.80",
    });
  });

  it("fails when the dividend exceeds the FCF it is paid from (ratio 1.40)", () => {
    const gate = check(makeInput({ dividends: dividends(1.54) }), dividendExtract());
    expect(gate.status).toBe("fail");
    expect(gate.detail).toContain("ratio 1.40");
  });

  it("fails when the mean FCF is negative", () => {
    const gate = check(makeInput({ dividends: dividends(0.5) }), dividendExtract({ fcf: [null, null, -10, -20, -30] }));
    expect(gate).toEqual({ code: "dividend_coverage", status: "fail", detail: "mean FCF -20 ≤ 0" });
  });

  it("unavailable without a share count", () => {
    expect(check(makeInput({ dividends: dividends(0.88) }), dividendExtract({ sharesDiluted: null })).status).toBe("unavailable");
  });

  it("unavailable without a dataset", () => {
    expect(check(makeInput({ dividends: dividends(0.88) }), null)).toEqual({ code: "dividend_coverage", status: "unavailable", detail: "no dataset" });
  });

  it("unavailable, never computed, when the dataset reports in another currency", () => {
    expect(check(makeInput({ dividends: dividends(0.88) }), dividendExtract({ currency: "USD" }))).toEqual({
      code: "dividend_coverage",
      status: "unavailable",
      detail: "currency mismatch",
    });
  });
});

describe("dividendCoverageRatio — the ratio the gate and the dividend outlook share", () => {
  const rows = (fcf: Array<number | null>, shares: number | null = 100) =>
    fcf.map((freeCashFlow, i) => makeFinancialsRow({ fiscalYear: 2021 + i, freeCashFlow, sharesDiluted: shares }));

  it("weighs DPS × the latest shares against the mean of the last three reported FCFs, not of every year", () => {
    // Mean of 100, 120, 110 = 110 (the 500 of 2021 is outside the window): 0.88 × 100 / 110.
    const coverage = dividendCoverageRatio(0.88, rows([500, 100, 120, null, 110]));
    expect(coverage).toMatchObject({ meanFcf: 110, shares: 100, years: 3 });
    expect(coverage!.ratio).toBeCloseTo(0.8, 10);
  });

  it("takes fewer years when fewer FCFs are reported", () => {
    expect(dividendCoverageRatio(0.5, rows([null, null, null, 40, 60]))).toEqual({ ratio: 1, meanFcf: 50, shares: 100, years: 2 });
  });

  it("is Infinity on a mean FCF ≤ 0: nothing to pay the dividend from", () => {
    expect(dividendCoverageRatio(0.5, rows([-10, -20, -30]))?.ratio).toBe(Infinity);
  });

  it("is null without shares on the latest row or without any FCF", () => {
    expect(dividendCoverageRatio(0.5, rows([10, 20, 30], null))).toBeNull();
    expect(dividendCoverageRatio(0.5, rows([null, null]))).toBeNull();
    expect(dividendCoverageRatio(0.5, [])).toBeNull();
  });
});

describe("gate: units_match", () => {
  const unitsExtract = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: EXTRACT.financials, multiples: EXTRACT.multiples });
  const check = (input: BridgeCheckInput) => gateOf(checkValuationBridges(input, 0, 14.18, "EUR", unitsExtract), "units_match");

  it("passes when the declared units are the dataset's", () => {
    expect(check(makeInput({ units: "millions" }))).toEqual({ code: "units_match", status: "pass", detail: "millions vs millions" });
  });

  it("fails when they differ", () => {
    expect(check(makeInput({ units: "thousands" })).status).toBe("fail");
  });

  it("unavailable when the result declares no units", () => {
    expect(check(makeInput())).toEqual({ code: "units_match", status: "unavailable", detail: "units undeclared" });
  });
});

describe("price gates compare only like currencies", () => {
  // An LSE ticker: the quote in pence (GBp), the report in pounds (GBP) — 3.50 is not 350.
  const pounds = makeInput({
    currency: "GBP",
    bear: { ...scenarioAt(3.0), probability: 0.25 },
    base: { ...scenarioAt(4.2), probability: 0.5 },
    bull: { ...scenarioAt(5.5), probability: 0.25 },
  });

  it("bear_breaks_price is unavailable and expectedValue null when the quote is in another currency", () => {
    const postCheck = checkValuationBridges(pounds, 0, 1418, "GBp", null);
    expect(gateOf(postCheck, "bear_breaks_price")).toEqual({ code: "bear_breaks_price", status: "unavailable", detail: "currency mismatch" });
    expect(postCheck!.expectedValue).toBeNull();
  });

  it("the same result against a quote in its own currency is compared (positive control)", () => {
    const postCheck = checkValuationBridges(pounds, 0, 14.18, "GBP", null);
    expect(gateOf(postCheck, "bear_breaks_price").status).toBe("pass");
    expect(postCheck!.expectedValue).not.toBeNull();
  });
});

describe("checkReportStructure (sections_present)", () => {
  const report = (numbers: number[], heading = (n: number) => `## ${n}. Section ${n}`) =>
    numbers.map((n) => `${heading(n)}\n\nBody of section ${n}.`).join("\n\n");
  const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it("passes with all ten numbered sections", () => {
    expect(checkReportStructure(report(ALL))).toEqual({ code: "sections_present", status: "pass", detail: "10/10" });
  });

  it("fails and names the missing number", () => {
    expect(checkReportStructure(report(ALL.filter((n) => n !== 7)))).toEqual({ code: "sections_present", status: "fail", detail: "missing 7" });
  });

  it("reads only the number, so an Italian report counts", () => {
    const italian = report(ALL, (n) => (n === 3 ? "## 3. Metodo" : `## ${n}. Sezione`));
    expect(checkReportStructure(italian).status).toBe("pass");
  });

  it("accepts a fullwidth '．' and a ')' after the number, and is not fooled by '## 10.' or a JSON fence", () => {
    const mixed = report(ALL, (n) => (n === 1 ? "## 1．概要" : n === 2 ? "## 2) Moat" : `## ${n}. Section`)) + '\n\n```json\n{"method":"DCF"}\n```';
    expect(checkReportStructure(mixed).status).toBe("pass");
    expect(checkReportStructure("## 10. Only the last").detail).toBe("missing 1,2,3,4,5,6,7,8,9");
  });
});
