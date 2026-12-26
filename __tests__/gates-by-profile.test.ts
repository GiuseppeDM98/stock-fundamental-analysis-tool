// The checks and warnings a profile leaves out, and the ones a bank or a network gains. Invented,
// round figures: Banca Airone, the bank of the e2e seed.
import { describe, it, expect } from "vitest";
import { gatesForProfile, warningsForProfile } from "@/lib/grounding/gates-by-profile";
import { checkFixedInputs, checkJustifiedPtbv } from "@/lib/grounding/declared-levers";
import { checkValuationBridges, lensUndeclaredGates, type BridgeCheckInput, type GateCode } from "@/lib/grounding/postcheck";
import { GATE_CODES } from "@/lib/grounding/gate-codes";
import { buildGroundingPromptContext, formatGroundingForPrompt } from "@/lib/grounding/prompt-format";
import { computeDatasetAnchors } from "@/lib/datasets/anchors-bundle";
import type { CostOfCapital, LeverBasis } from "@/components/report/types";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import type { GroundedFinancials, ValuationProfile } from "@/types/grounding";
import type { UpdateFacts } from "@/lib/report/update-facts";
import { DATASET_AIRONE } from "./fixtures/dataset-airone";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";

const EBITDA_FOUR: GateCode[] = ["basis_same", "multiple_vs_market", "trailing_forward", "roic_vs_wacc"];
const sorted = (codes: GateCode[]) => [...codes].sort();
const ALL = GATE_CODES.map((code) => ({ code }));
const hiddenOf = (profile: ValuationProfile, rab = false) => sorted(gatesForProfile(ALL, profile, rab).hidden);

describe("gatesForProfile", () => {
  it("leaves out seven gates of a bank, five of a holding, four of a network on EV/RAB and none of the others", () => {
    expect(hiddenOf("financial")).toEqual(sorted([...EBITDA_FOUR, "netdebt_trajectory", "dividend_coverage", "dcf_recompute"]));
    expect(hiddenOf("holding")).toEqual(sorted([...EBITDA_FOUR, "dcf_recompute"]));
    expect(hiddenOf("regulated", true)).toEqual(sorted(EBITDA_FOUR));
    expect(hiddenOf("regulated")).toEqual([]);
    expect(hiddenOf("operating")).toEqual([]);
    // The flag is the regulated rule's: it means nothing elsewhere.
    expect(hiddenOf("operating", true)).toEqual([]);
  });

  it("counts only the gates it was given", () => {
    expect(gatesForProfile([{ code: "basis_same" }, { code: "probabilities" }], "financial", false)).toEqual({ shown: [{ code: "probabilities" }], hidden: ["basis_same"] });
  });
});

const COST: CostOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9 };
const FORMULA: LeverBasis = { kind: "formula", anchorValue: null, roe: 12, growth: 3, normalizedNetIncome: 120, note: "" };
const scenario = (multiple: number, value: number, excessCapital?: number) => ({
  fairValue: value,
  intrinsic: value,
  probability: 0.33,
  bridge: { driver: "Tangible book value", driverValue: 1000, driverYear: 2025, multiple, netDebt: 0, minorities: 0, shares: 100, ...(excessCapital !== undefined && { excessCapital }), intrinsicPerShare: value },
});
const bank = (overrides: object = {}): BridgeCheckInput => ({
  method: "P/B", sector: "Banks", currency: "EUR", units: "millions", contract: 4,
  bull: scenario(1.667, 17.27, 60), base: scenario(1.5, 15.6, 60), bear: scenario(1.167, 12.27, 60),
  assumptions: { wacc: 9, roic: null, terminalGrowth: 3 },
  crossCheck: { method: "P/E", intrinsicPerShare: 14, reconciliation: "" },
  costOfCapital: COST, leverBasis: FORMULA,
  ...overrides,
});
type Options = { extract?: GroundedFinancials | null; profile?: ValuationProfile | null; isLens?: boolean; facts?: UpdateFacts | null };
const check = (input: BridgeCheckInput, { extract = DATASET_AIRONE, profile = "financial", isLens, facts = null }: Options = {}) =>
  checkValuationBridges(input, 0, 14, "EUR", extract, facts, { profile, isLens })!;
const gate = (code: GateCode, input: BridgeCheckInput, options?: Options) => check(input, options).gates.find((g) => g.code === code);

describe("checkValuationBridges by profile", () => {
  it("adds the bank's own gate, leaves out its seven, and shows sixteen", () => {
    const { gates, hiddenByProfile } = check(bank());
    expect(gates).toHaveLength(16);
    expect(hiddenByProfile).toHaveLength(7);
    expect(gates.map((g) => g.code)).toContain("justified_ptbv");
    for (const code of hiddenByProfile) expect(gates.map((g) => g.code)).not.toContain(code);
  });

  it("hides nothing, and has no gate on a tangible book, on an operating company", () => {
    const { gates, hiddenByProfile } = check(bank(), { profile: "operating" });
    expect(gates).toHaveLength(22);
    expect(gates.map((g) => g.code)).not.toContain("justified_ptbv");
    expect(hiddenByProfile).toEqual([]);
  });

  it("hides nothing without a profile, or without a dataset to judge it on", () => {
    expect(check(bank(), { profile: null }).hiddenByProfile).toEqual([]);
    expect(check(bank(), { extract: null }).hiddenByProfile).toEqual([]);
    expect(check(bank(), { extract: null }).gates).toHaveLength(22);
  });

  it("keeps kill_price last on a lens of a bank", () => {
    expect(check(bank({ killPrice: 9 }), { isLens: true }).gates.at(-1)!.code).toBe("kill_price");
  });

  it("leaves out the EBITDA gates of a network valued on its asset base, and keeps them on one valued on its EBITDA", () => {
    const extract = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: [makeFinancialsRow({ fiscalYear: 2025, regulatedAssetBase: 2000 })] });
    for (const isLens of [false, true]) {
      expect(sorted(check(bank({ method: "EV/RAB" }), { profile: "regulated", extract, isLens }).hiddenByProfile)).toEqual(sorted(EBITDA_FOUR));
      expect(check(bank({ method: "EV/EBITDA" }), { profile: "regulated", extract, isLens }).hiddenByProfile).toEqual([]);
    }
  });

  it("leaves nothing out of a lens on a holding, which chooses its own method, and the bank's seven out of a bank's", () => {
    expect(sorted(check(bank(), { profile: "holding" }).hiddenByProfile)).toEqual(sorted([...EBITDA_FOUR, "dcf_recompute"]));
    expect(check(bank(), { profile: "holding", isLens: true }).hiddenByProfile).toEqual([]);
    expect(check(bank(), { isLens: true }).hiddenByProfile).toHaveLength(7);
  });
});

describe("the bridge with excess capital", () => {
  const baseOf = (value: number, excess?: number) => check(bank({ base: scenario(1.5, value, excess) })).scenarios.find((s) => s.scenario === "base")!;
  it("adds it before dividing by the shares", () => {
    expect(baseOf(15.6, 60).arithmeticOk).toBe(true);
    expect(baseOf(15.6, 60).recomputedIntrinsic).toBeCloseTo(15.6, 10);
    expect(baseOf(15, 60).arithmeticOk).toBe(false);
    expect(baseOf(15).arithmeticOk).toBe(true);
  });
});

describe("checkJustifiedPtbv", () => {
  const rows = [9, 11, 13].map((rote, i) => ({ fiscalYear: 2023 + i, rote, tangibleBookValue: i === 2 ? 1000 : null, netIncome: null as number | null, totalEquity: null as number | null, sharesDiluted: null as number | null }));
  const BASE = { driverValue: 1000, driverYear: 2025, shares: 100 };
  // The declared income follows the return, but where a test says otherwise.
  const ptbv = (roe: number, driverValue = 1000, contract = 4) =>
    checkJustifiedPtbv({ ...FORMULA, roe, normalizedNetIncome: (roe * driverValue) / 100 }, { ...BASE, driverValue }, rows, contract, true);

  it("passes a return the company has earned, up to its best year, and fails one above", () => {
    expect(ptbv(12)).toEqual({ code: "justified_ptbv", status: "pass", detail: "RoTE assumed 12.0% · reported 9.0–13.0% over 3y · 12.0% × 1000 = 120 vs normalized net income 120 · driver 1000 vs tangible book 1000 (2025)" });
    expect(ptbv(13).status).toBe("pass");
    expect(ptbv(14).status).toBe("fail");
    // Told apart to the reader too: 13.0% against 13.0% would be a red nobody can explain.
    expect(ptbv(13.04)).toMatchObject({ status: "fail", detail: expect.stringContaining("assumed 13.04% · reported 9.0–13.0%") });
  });

  it("leaves the driver out between two currencies, and still judges the return", () => {
    const twoCurrencies = (roe: number) => gate("justified_ptbv", bank({ currency: "USD", leverBasis: { ...FORMULA, roe, normalizedNetIncome: roe * 11 }, crossCheck: undefined, base: { ...scenario(1.5, 15.6, 60), bridge: { ...scenario(1.5, 15.6, 60).bridge, driverValue: 1100 } } }))!;
    expect(twoCurrencies(12)).toMatchObject({ status: "unavailable", detail: expect.stringContaining("driver not compared: two currencies, or an unknown one") });
    expect(twoCurrencies(14).status).toBe("fail");
    // A pasted dataset that does not say its currency: left out as well, and said so.
    const unknown = { ...DATASET_AIRONE, meta: { ...DATASET_AIRONE.meta, reportingCurrency: null } };
    const wrong = bank({ base: { ...scenario(1.5, 15.6, 60), bridge: { ...scenario(1.5, 15.6, 60).bridge, driverValue: 1700 } }, leverBasis: { ...FORMULA, normalizedNetIncome: 204 } });
    expect(gate("justified_ptbv", wrong, { extract: unknown })).toMatchObject({ status: "unavailable", detail: expect.stringContaining("driver not compared: two currencies, or an unknown one") });
  });

  it("shows the return on the income as declared, its rounding apart", () => {
    // 125 of a P/E over the 1060 of whole book.
    const shown = bank({ base: scenario(1.5, 15.6, 60), crossCheck: { method: "P/E", intrinsicPerShare: 14, reconciliation: "", bridge: { driver: "", driverValue: 125, driverYear: 2025, multiple: 11.2, netDebt: 0, minorities: 0, shares: 100 } } });
    expect(gate("justified_ptbv", shown)!.detail).toContain("RoTE assumed 12.0% (11.79% on the basis of the reported ones)");
  });

  it("holds the driver to the reported tangible book, within 3%", () => {
    expect(ptbv(12, 1020).status).toBe("pass");
    expect(ptbv(12, 1030).status).toBe("pass");
    expect(ptbv(12, 1050).status).toBe("fail");
  });

  it("holds an estimated driver under the whole book, where the dataset has no tangible one or a zero", () => {
    for (const tangibleBookValue of [null, 0]) {
      const on = (driverValue: number, totalEquity: number | null) =>
        checkJustifiedPtbv({ ...FORMULA, normalizedNetIncome: driverValue * 0.12 }, { ...BASE, driverValue }, [{ fiscalYear: 2025, rote: 13, tangibleBookValue, netIncome: null, totalEquity, sharesDiluted: null }], 4, true);
      expect(on(1020, null)).toMatchObject({ status: "unavailable", detail: expect.stringContaining("no tangible book value for 2025 in the dataset: the driver is not checked") });
      expect(on(1020, 1120)).toMatchObject({ status: "unavailable", detail: expect.stringContaining("no tangible book value for 2025 in the dataset: driver 1020, at most the whole book 1120") });
      expect(on(1120, 1120).status).toBe("unavailable");
      expect(on(1200, 1120).status).toBe("fail");
    }
  });

  it("wants the book of the last reported year: not a projected one, nor an older one", () => {
    const dated = (driverYear: number) => checkJustifiedPtbv(FORMULA, { ...BASE, driverYear }, rows, 4, true);
    expect(dated(2025).status).toBe("pass");
    expect(dated(2026)).toMatchObject({ status: "fail", detail: expect.stringContaining("driver 1000 of 2026: the last reported year is 2025") });
    expect(dated(2024).status).toBe("fail");
  });

  it("reads the assumed return on the basis of the reported ones: the lower of year end and average", () => {
    // The book of 2024 is 1100: with 900 at the end of 2025, 1000 on average.
    const year = (tangibleBookValue: number) => rows.map((r) => (r.fiscalYear === 2025 ? { ...r, netIncome: 130, tangibleBookValue } : { ...r, tangibleBookValue: r.fiscalYear === 2024 ? 1100 : null }));
    const on = (income: number, book: number, isComparable = true) =>
      checkJustifiedPtbv({ ...FORMULA, roe: (income / book) * 100, normalizedNetIncome: income }, { ...BASE, driverValue: book }, year(book), 4, isComparable);
    // The book shrank to 900: the income it has already earned is 14.4% of the year end, 13% of the average.
    expect(on(130, 900)).toMatchObject({ status: "pass", detail: expect.stringContaining("(13.0% on the basis of the reported ones)") });
    expect(on(135, 900).status).toBe("fail");
    // It grew to 1200 (a merger, a capital increase): the same 13% on it is no better than the best year.
    expect(on(156, 1200).status).toBe("pass");
    expect(on(162, 1200).status).toBe("fail");
    // Between two currencies the dataset's income says nothing of the valuation's.
    expect(on(130, 900, false).status).toBe("fail");
    // 130 on 905 is 14.36%, written 14.4%: its rounding is no higher income.
    expect(checkJustifiedPtbv({ ...FORMULA, roe: 14.4, normalizedNetIncome: 130 }, { ...BASE, driverValue: 905 }, year(905).map((r) => (r.fiscalYear === 2024 ? { ...r, tangibleBookValue: 1095 } : r)), 4, true).status).toBe("pass");
    // A "roe" rounded up over the declared income is what the multiple stands on.
    expect(checkJustifiedPtbv({ ...FORMULA, roe: 13.3, normalizedNetIncome: 130 }, BASE, rows, 4, true).status).toBe("fail");
  });

  it("is unclear, neither green nor red, on an income already published at a return within the best", () => {
    const two = (last: object, before: object) => [{ ...rows[0], rote: 8 }, { ...rows[1], ...before }, { ...rows[2], ...last }];
    const on = (income: number, book: number, history: typeof rows) => checkJustifiedPtbv({ ...FORMULA, roe: (income / book) * 100, normalizedNetIncome: income }, { ...BASE, driverValue: book }, history, 4, true);
    // 100 at 10% in 2024, then a loss that took the book from 1000 to 800.
    const loss = two({ netIncome: -200, rote: -22, tangibleBookValue: 800 }, { netIncome: 100, rote: 10, tangibleBookValue: 1000 });
    expect(on(100, 800, loss)).toMatchObject({ status: "unavailable", detail: expect.stringContaining("reported -22.0–10.0% over 3y: above them on this book, not on the income of those years") });
    expect(on(105, 800, loss).status).toBe("fail");
    // The best return is 13% of 2023: 130 would be it on the book of 2024, and no year earned it.
    expect(on(130, 800, [{ ...loss[0], rote: 13 }, loss[1], loss[2]]).status).toBe("fail");
    // 200 with 80 of one-offs in it, beside an adjusted 12%, on a book of 1000 and then 1200: never a pass.
    expect(on(200, 1200, two({ netIncome: 200, rote: 12, tangibleBookValue: 1200 }, { rote: 13, tangibleBookValue: 1000 })).status).toBe("unavailable");
    // After the coupons of the AT1 bonds: 12% on the 7667 of the two year ends, 900 is 11.7% of it.
    expect(on(900, 7333, two({ netIncome: 1000, rote: 12, tangibleBookValue: 7333 }, { rote: 11, tangibleBookValue: 8000 })).status).toBe("pass");
    // A negative tangible book makes no average, and the row before may not be the year before.
    expect(on(200, 1000, two({ tangibleBookValue: 1000 }, { tangibleBookValue: -1200 })).status).toBe("fail");
    const gap = two({ tangibleBookValue: 1000 }, { fiscalYear: 2023, tangibleBookValue: 1400, netIncome: 160 }).slice(1);
    expect(on(150, 1000, gap).status).toBe("fail");
    // Without the book of the year before, the year end alone.
    expect(on(130, 900, two({ netIncome: 130, rote: 13, tangibleBookValue: 900 }, { tangibleBookValue: null })).status).toBe("unavailable");
    expect(on(130, 900, two({ tangibleBookValue: 900 }, { tangibleBookValue: null })).status).toBe("fail");
  });

  it("does not judge a book moved with the shares since that year", () => {
    const on = (driverValue: number, shares: number, average = 100, roe = 12, declared = shares) =>
      checkJustifiedPtbv({ ...FORMULA, roe, normalizedNetIncome: (roe * driverValue) / 100 }, { ...BASE, driverValue, shares: declared }, rows.map((r) => ({ ...r, sharesDiluted: average })), 4, true, { today: shares });
    expect(on(1000, 100, 98).status).toBe("pass");
    expect(on(1000, 125)).toMatchObject({ status: "unavailable", detail: expect.stringContaining("driver 1000 not checked: today's shares are 25.0% from the average of 2025") });
    // The book adjusted for the operation is no fail either; a return never earned still is.
    expect(on(1250, 125).status).toBe("unavailable");
    expect(on(1000, 125, 100, 14).status).toBe("fail");
    // A small buyback at twice the book: 2.5% of the shares, 5% of the book. What it cannot explain fails.
    expect(on(950, 97.5).status).toBe("unavailable");
    expect(on(850, 97.5).status).toBe("fail");
    expect(on(950, 100).status).toBe("fail");
    // A real move has its limit too: 4% of the shares does not explain a book half as large again.
    expect(on(1100, 104).status).toBe("unavailable");
    expect(on(1500, 104).status).toBe("fail");
    // Without a tangible book the limit is on the whole one, 1120: moved by 4 times 4% and no more.
    const onEquity = (driverValue: number, today: number) =>
      checkJustifiedPtbv({ ...FORMULA, normalizedNetIncome: driverValue * 0.12 }, { ...BASE, driverValue }, rows.map((r) => ({ ...r, sharesDiluted: 100, tangibleBookValue: null, totalEquity: 1120 })), 4, true, { today }).status;
    expect(onEquity(1200, 104)).toBe("unavailable");
    expect(onEquity(1200, 100)).toBe("fail");
    expect(onEquity(5000, 104)).toBe("fail");
    expect(onEquity(1250, 97.5)).toBe("fail");
    // Twice the shares or more: a merger that moved the book, or a split that did not. Never a pass.
    for (const driver of [1000, 2400]) expect(on(driver, 240, 100, 12, 240).status).toBe("unavailable");
    expect(on(1000, 45, 100, 12, 45).status).toBe("unavailable");
    // A count on another scale moves no book: the driver is judged as it is.
    for (const today of [1000, 100_000_000, 0.0001]) {
      expect(on(1000, today, 100, 12, 100).status).toBe("pass");
      expect(on(1500, today, 100, 12, 100).status).toBe("fail");
    }
    // The count is today's, not the bridge's: a valuation wrong on both is not excused by the first.
    expect(on(1100, 100, 100, 12, 104).status).toBe("fail");
    const wrongTwice = bank({ base: { ...scenario(1.5, 21.63), bridge: { ...scenario(1.5, 21.63).bridge, driverValue: 1150, shares: 104 } }, leverBasis: { ...FORMULA, normalizedNetIncome: 138 }, crossCheck: undefined });
    expect(gate("justified_ptbv", wrongTwice)!.status).toBe("fail");
  });

  it("is unavailable without a history, declared or not, and before its contract", () => {
    const none = [{ fiscalYear: 2025, rote: null, tangibleBookValue: 1000, netIncome: null, totalEquity: null, sharesDiluted: null }];
    for (const basis of [FORMULA, undefined]) expect(checkJustifiedPtbv(basis, BASE, none, 4, true)).toMatchObject({ status: "unavailable", detail: expect.stringContaining("no RoTE history in the dataset") });
    // The company's own sum is still redone: it needs no history.
    expect(checkJustifiedPtbv({ ...FORMULA, normalizedNetIncome: 100 }, BASE, none, 4, true)).toMatchObject({ status: "fail", detail: "no RoTE history in the dataset · 12.0% × 1000 = 120 vs normalized net income 100 · driver 1000 vs tangible book 1000 (2025)" });
    // And so is the driver: the whole book, with the excess added on top of it.
    expect(checkJustifiedPtbv(FORMULA, { ...BASE, excessCapital: 60 }, none, 4, true)).toMatchObject({ status: "fail", detail: expect.stringContaining("driver 1000 + excess 60.00 vs tangible book 1000 (2025)") });
    expect(ptbv(14, 1000, 3)).toMatchObject({ status: "unavailable", detail: "saved before this check" });
  });

  it("fails a valuation that declares no justified multiple", () => {
    expect(checkJustifiedPtbv(undefined, BASE, rows, 4, true).status).toBe("fail");
    expect(checkJustifiedPtbv({ ...FORMULA, kind: "peers" }, BASE, rows, 4, true).status).toBe("fail");
    expect(checkJustifiedPtbv(FORMULA, undefined, rows, 4, true).status).toBe("fail");
  });

  it("holds the return to the net income declared under it, within 3%", () => {
    const on = (normalizedNetIncome: number | null | undefined) => checkJustifiedPtbv({ ...FORMULA, normalizedNetIncome }, BASE, rows, 4, true);
    expect(on(117).status).toBe("pass");
    expect(on(116)).toMatchObject({ status: "fail", detail: expect.stringContaining("12.0% × 1000 = 120 vs normalized net income 116") });
    expect(on(124).status).toBe("fail");
    for (const absent of [null, undefined, 0]) expect(on(absent)).toMatchObject({ status: "fail", detail: expect.stringContaining("the net income the return stands on is not declared") });
  });

  it("holds a P/E cross-check to the same income, per share, and lets it add what the excess earns", () => {
    const cross = (driverValue: number, shares = 100, excessCapital = 0, method = "P/E") =>
      gate("justified_ptbv", bank({
        base: { ...scenario(1.5, 15.6, excessCapital), bridge: { ...scenario(1.5, 15.6, excessCapital).bridge, driverValue: 1060 - excessCapital } },
        leverBasis: { ...FORMULA, normalizedNetIncome: 0.12 * (1060 - excessCapital) },
        crossCheck: { method, intrinsicPerShare: 14, reconciliation: "", bridge: { driver: "", driverValue, driverYear: 2025, multiple: 11, netDebt: 0, minorities: 0, shares } },
      }))!.status;
    expect(cross(127.2)).toBe("pass");
    expect(cross(1.272, 1)).toBe("pass"); // an EPS over one share
    expect(cross(110)).toBe("fail");
    expect(cross(135)).toBe("fail");
    // With 200 of excess the income under the return is 103.2, and the excess may add 9% of 200.
    expect(cross(121, 100, 200)).toBe("pass");
    expect(cross(127, 100, 200)).toBe("fail");
    expect(cross(127, 100, 200, "DDM")).toBe("pass");
  });

  it("reads the driver and the return on the whole book: the excess capital is taken out of it once", () => {
    const withExcess = (driverValue: number, roe: number) =>
      checkJustifiedPtbv({ ...FORMULA, roe, normalizedNetIncome: (roe * driverValue) / 100 }, { ...BASE, driverValue, excessCapital: 200 }, rows, 4, true);
    expect(withExcess(800, 15)).toMatchObject({ status: "pass", detail: expect.stringContaining("RoTE assumed 15.0% (12.0% on the basis of the reported ones)") });
    expect(withExcess(800, 15).detail).toContain("driver 800 + excess 200 vs tangible book 1000 (2025)");
    // What the excess earns is in the reported returns: a P/E on the whole income brings it back.
    const withPe = (peIncome: number) => checkJustifiedPtbv({ ...FORMULA, roe: 16, normalizedNetIncome: 128 }, { ...BASE, driverValue: 800, excessCapital: 200 }, rows, 4, true, { peBridge: { driverValue: peIncome, shares: 100 }, costOfEquity: 9 });
    expect(withPe(130).status).toBe("pass");
    expect(withPe(135).status).toBe("fail");
    // 130 over 97.3 shares is an EPS of 1.336: written 1.34, it is no higher income.
    const eps = (value: number) => checkJustifiedPtbv({ ...FORMULA, roe: 13, normalizedNetIncome: 130 }, { ...BASE, shares: 97.3 }, rows, 4, true, { peBridge: { driverValue: value, shares: 1 }, costOfEquity: 9 }).status;
    expect(eps(1.34)).toBe("pass");
    expect(eps(1.37)).toBe("fail");
    // 0.70 arrives as 0.7: half a cent of slack all the same, not five. 140 is 14% of the whole book.
    const short = checkJustifiedPtbv({ ...FORMULA, roe: 16, normalizedNetIncome: 128 }, { ...BASE, driverValue: 800, excessCapital: 200, shares: 200 }, rows, 4, true, { peBridge: { driverValue: 0.7, shares: 1 }, costOfEquity: 9 });
    expect(short.status).toBe("fail");
    // Nothing to see the driver against: no pass, whether the excess is out of it (15% on 800, 12%
    // on the whole book) or not. A return over the best year even on the whole book still fails.
    const unseen = (roe: number, driverValue: number) => checkJustifiedPtbv({ ...FORMULA, roe, normalizedNetIncome: (roe * driverValue) / 100 }, { ...BASE, driverValue, excessCapital: 200 }, rows.map((r) => ({ ...r, tangibleBookValue: null })), 4, true);
    expect(unseen(12, 1000).status).toBe("unavailable");
    expect(unseen(15, 800)).toMatchObject({ status: "unavailable", detail: expect.stringContaining("no tangible book value for 2025") });
    expect(unseen(17, 800).status).toBe("fail");
    // Under the whole book is not out of it: 800 or 1000 would both pass that check.
    const underEquity = rows.map((r) => ({ ...r, tangibleBookValue: null, totalEquity: 1200 }));
    expect(checkJustifiedPtbv(FORMULA, { ...BASE, excessCapital: 200 }, underEquity, 4, true).status).toBe("unavailable");
    // The whole book as the driver, with the excess added on top: counted twice.
    expect(withExcess(1000, 12).status).toBe("fail");
    // 17% on 800 is 13.6% on the whole book, above the best year.
    expect(withExcess(800, 17).status).toBe("fail");
  });
});

describe("the bridge's shares against today's", () => {
  const facts = (shares: number | null): UpdateFacts => ({
    riskFree: { value: 3.5, asOf: null, source: null },
    beta: { value: 1, kind: "company", asOf: null, source: null },
    netDebt: null,
    sharesOutstanding: shares === null ? null : { value: shares, asOf: null, source: null },
  });
  const inputs = (used: number, found: number | null, row: number | null, contract = 4) => checkFixedInputs(COST, facts(found), { netDebt: null, shares: used }, contract, row);

  it("passes within 2% and fails past it", () => {
    expect(inputs(500, 500, null)).toMatchObject({ status: "pass", detail: expect.stringContaining("shares 500 vs today's 500, 0.00% apart (threshold 2%)") });
    expect(inputs(510, 500, null).status).toBe("pass");
    expect(inputs(511, 500, null)).toMatchObject({ status: "fail", detail: expect.stringContaining("shares 511 vs today's 500, 2.20% apart") });
  });

  it("reads the dataset's row where the web update found no count, or a zero", () => {
    for (const found of [null, 0]) expect(inputs(500, found, 480)).toMatchObject({ status: "fail", detail: expect.stringContaining("shares 500 vs today's 480, 4.17% apart") });
    // The fact is newer than the row: it goes first.
    expect(inputs(500, 500, 480).status).toBe("pass");
    expect(inputs(500, null, null)).toMatchObject({ status: "pass", detail: expect.stringContaining("shares not found by the web update") });
  });

  it("only shows the distance before the contract that defines the count", () => {
    expect(inputs(511, 500, null, 3)).toMatchObject({ status: "pass", detail: expect.stringContaining("not judged, distance from the latest published: shares 2.2%") });
  });

  it("says it also when the notes lost their facts, and holds a lens to it", () => {
    expect(checkFixedInputs(COST, null, { netDebt: null, shares: 500 }, 4, 480)).toMatchObject({ status: "fail", detail: expect.stringContaining("no facts block in the web update · shares 500 vs today's 480, 4.17% apart") });
    const lens = (shares: number) => bank({ base: { ...scenario(1.5, 15.6, 60), bridge: { ...scenario(1.5, 15.6, 60).bridge, shares } } });
    expect(gate("fixed_inputs", lens(100), { isLens: true })!.status).toBe("unavailable");
    expect(gate("fixed_inputs", lens(110), { isLens: true })!.status).toBe("fail");
  });
});

describe("the premium on a regulated asset base", () => {
  const network = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: [makeFinancialsRow({ fiscalYear: 2025, regulatedAssetBase: 2000, sharesOutstanding: 100 })] });
  const rab = (overrides: object) =>
    bank({ method: "EV/RAB", leverBasis: { kind: "judgment", anchorValue: null, roe: null, growth: null, note: "" }, base: { ...scenario(1.1, 16), bridge: { ...scenario(1.1, 16).bridge, driverValue: 2000, netDebt: 600 } }, ...overrides });
  const lever = (overrides: object = {}) => gate("lever_basis", rab(overrides), { profile: "regulated", extract: network })!;

  it("is a multiple like the others: declared, or a failure from the contract that asks for it", () => {
    expect(lever()).toMatchObject({ status: "unavailable", detail: "judgment: not recomputable · applied 1.10x" });
    const { multiple: _multiple, ...without } = rab({}).base.bridge!;
    const base = { ...rab({}).base, bridge: without };
    expect(lever({ base })).toMatchObject({ status: "fail", detail: "no base bridge, or no multiple on it" });
    // The prompt of contracts 2 and 3 told it to leave the multiple out.
    expect(lever({ base, contract: 3 })).toMatchObject({ status: "unavailable", detail: "the method applies no multiple" });
    // One written there all the same was never asked where it comes from.
    expect(lever({ contract: 3, leverBasis: undefined })).toMatchObject({ status: "unavailable", detail: "the method applies no multiple" });
    expect(lever({ leverBasis: undefined }).status).toBe("fail");
  });

  it("redoes the bridge from the asset base", () => {
    // (1.1 × 2000 − 600) / 100 = 16.
    expect(check(rab({}), { profile: "regulated", extract: network }).scenarios.find((s) => s.scenario === "base")!.arithmeticOk).toBe(true);
  });
});

describe("a lens on a bank", () => {
  it("is held to the rule, its formula and the reported return", () => {
    const lens = { isLens: true } as const;
    expect(gate("method_by_profile", bank(), lens)!.status).toBe("pass");
    expect(gate("method_by_profile", bank({ method: "P/E" }), lens)!.status).toBe("fail");
    expect(gate("lever_basis", bank(), lens)!.status).toBe("pass");
    expect(gate("lever_basis", bank({ base: scenario(1.8, 18.6, 60) }), lens)!.status).toBe("fail");
    expect(gate("justified_ptbv", bank({ leverBasis: { ...FORMULA, roe: 14, normalizedNetIncome: 140 } }), lens)!.status).toBe("fail");
  });

  it("is judged on none of them when it was saved before, nor on another profile", () => {
    for (const code of ["method_by_profile", "lever_basis", "justified_ptbv"] as const) {
      expect(gate(code, bank({ contract: 3 }), { isLens: true })).toMatchObject({ status: "unavailable", detail: "saved before this check" });
    }
    expect(gate("method_by_profile", bank(), { isLens: true, profile: "operating" })!.detail).toBe("a lens chooses its own method");
    expect(gate("lever_basis", bank(), { isLens: true, profile: "operating" })!.detail).toBe("a lens declares no basis for its multiple");
  });

  it("lists as undeclared only what its JSON never holds", () => {
    expect(lensUndeclaredGates("financial")).not.toContain("lever_basis");
    for (const profile of ["operating", "regulated", "holding", null] as const) {
      expect(lensUndeclaredGates(profile)).toEqual(expect.arrayContaining(["lever_basis", "method_by_profile", "dcf_recompute"]));
    }
  });
});

describe("the dataset's warnings on a bank", () => {
  const SILENT = ["missing_bridge_inputs", "no_multiples", "basis_unverifiable"] as const;
  const warnings: ReconciliationWarning[] = [...SILENT, "eps_mismatch" as const].map((code) => ({ code, severity: "warn", fiscalYear: null, detail: "" }));

  it("drops the ones about an EV/EBITDA bridge, and no other", () => {
    expect(warningsForProfile(warnings, "financial").map((w) => w.code)).toEqual(["eps_mismatch"]);
    for (const profile of ["operating", "regulated", "holding"] as const) expect(warningsForProfile(warnings, profile)).toHaveLength(4);
  });

  const silentIn = (list: ReconciliationWarning[]) => list.filter((w) => (SILENT as readonly string[]).includes(w.code)).map((w) => w.code);
  const asOperating = { ...DATASET_AIRONE, meta: { ...DATASET_AIRONE.meta, profile: "operating" as const } };

  it("hands the preview all of them, whatever the profile: it can be corrected there, and they must come back", () => {
    const quote = { price: 14, currency: "EUR" };
    for (const dataset of [DATASET_AIRONE, asOperating]) expect(silentIn(computeDatasetAnchors(dataset, quote).warnings)).toEqual(["basis_unverifiable", "missing_bridge_inputs"]);
  });

  it("says none of them to the model, nor that an EBITDA it must not use is unverifiable", () => {
    const context = (profile?: ValuationProfile) => buildGroundingPromptContext([], DATASET_AIRONE, 14, "EUR", [], null, profile);
    expect(silentIn(context("financial").warnings)).toEqual([]);
    expect(formatGroundingForPrompt(context("financial"))).not.toContain("UNVERIFIABLE");
    expect(silentIn(context().warnings)).toEqual(["basis_unverifiable"]);
    expect(formatGroundingForPrompt(context())).toContain("UNVERIFIABLE");
  });
});
