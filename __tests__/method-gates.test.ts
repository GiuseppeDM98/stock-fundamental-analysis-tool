// The gates of 2026-12-25: the methods the company's profile sets, a DDM cross-check redone, the
// return the price implies, and dividends each scenario can pay. Invented, round figures.
import { describe, it, expect } from "vitest";
import { checkValuationBridges, type BridgeCheckInput, type GateCode } from "@/lib/grounding/postcheck";
import type { CostOfCapital, DividendPath } from "@/components/report/types";
import type { UpdateFacts } from "@/lib/report/update-facts";
import type { ValuationProfile } from "@/types/grounding";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";

const extractPaying = (payout: number) =>
  makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
    financials: [2023, 2024, 2025].map((fiscalYear) => makeFinancialsRow({ fiscalYear, eps: 1, dividendsPerShare: payout })),
  });
const HIGH = extractPaying(0.6);
const LOW = extractPaying(0.4);

const COST: CostOfCapital = { riskFree: 2.9, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 8.4, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 8.4 };
const cover = (bull: number, base: number, bear: number) => ({ bull, base, bear });
const DIVIDENDS: DividendPath = {
  policy: "None stated.",
  lastDps: 0.5,
  longTermGrowth: 2,
  coverKind: "eps",
  path: [
    { year: 2026, bull: 0.6, base: 0.54, bear: 0.4, cover: cover(1, 0.9, 0.5) },
    { year: 2027, bull: 0.7, base: 0.6, bear: 0.4, cover: cover(1.1, 1, 0.5) },
    { year: 2028, bull: 0.8, base: 0.7, bear: 0.4, cover: cover(1.2, 1.1, 0.5) },
  ],
};
const input = (overrides: object = {}): BridgeCheckInput => ({
  method: "EV/EBITDA",
  sector: "Utilities",
  currency: "EUR",
  contract: 3,
  bull: { fairValue: 15, intrinsic: 15 },
  base: { fairValue: 12, intrinsic: 12 },
  bear: { fairValue: 8, intrinsic: 8 },
  assumptions: { wacc: 8.4, roic: null, terminalGrowth: 2 },
  crossCheck: { method: "DDM", intrinsicPerShare: 11, reconciliation: "" },
  costOfCapital: COST,
  dividends: DIVIDENDS,
  ...overrides,
});
type Options = { extract?: typeof HIGH | null; profile?: ValuationProfile | null; isLens?: boolean; price?: number; quote?: string; mos?: number; facts?: UpdateFacts | null };
function gate(code: GateCode, value: BridgeCheckInput, { extract = HIGH, profile = "regulated", isLens, price = 10, quote = "EUR", mos = 0, facts = null }: Options = {}) {
  return checkValuationBridges(value, mos, price, quote, extract, facts, { isLens, profile })!.gates.find((g) => g.code === code)!;
}

describe("method_by_profile", () => {
  const methods = (method: string, crossCheck: string | null, options: Options = {}) =>
    gate("method_by_profile", input({ method, crossCheck: crossCheck ? { method: crossCheck, intrinsicPerShare: 11, reconciliation: "" } : undefined }), { extract: LOW, ...options });

  it("passes the pair the profile sets, and names the rule beside what was used", () => {
    expect(methods("P/B", "P/E", { profile: "financial" })).toEqual({
      code: "method_by_profile",
      status: "pass",
      detail: "financial · payout 40% over the last 3 years · primary P/B (rule: P/B) · cross-check P/E (rule: P/E)",
    });
    expect(methods("SOTP", "P/B", { profile: "holding" }).status).toBe("pass");
    expect(methods("EV/EBITDA", "DDM", { extract: HIGH }).status).toBe("pass");
  });

  it("fails another primary, another cross-check, a DDM under the threshold or no cross-check", () => {
    expect(methods("DCF", "P/E", { profile: "financial" }).status).toBe("fail");
    expect(methods("P/B", "DDM", { profile: "financial" }).status).toBe("fail");
    expect(methods("EV/EBITDA", "DCF", { extract: HIGH }).status).toBe("fail");
    expect(methods("EV/EBITDA", null).detail).toContain("cross-check none (rule: DCF)");
    expect(methods("EV/EBITDA", null).status).toBe("fail");
  });

  it("compares families, not spellings", () => {
    expect(methods("EV / EBITDA", "DCF (FCFF)").status).toBe("pass");
    expect(methods("Justified P/B", "P/E", { profile: "financial" }).status).toBe("pass");
    expect(methods("P/B", "Peer P/E", { profile: "financial" }).status).toBe("fail");
    expect(methods("EV/RAB", "DCF").status).toBe("fail");
  });

  it("takes the web update's shares where the dataset has none", () => {
    const bare = makeExtract({ meta: makeMeta({ units: "millions" }), financials: [makeFinancialsRow({ fiscalYear: 2025, dividendsPerShare: 0.3, netIncome: 100 })] });
    const facts: UpdateFacts = { riskFree: null, beta: null, netDebt: null, sharesOutstanding: { value: 500, asOf: null, source: null } };
    expect(methods("EV/EBITDA", "DDM", { extract: bare }).detail).toContain("payout not computable");
    expect(methods("EV/EBITDA", "DDM", { extract: bare, facts })).toMatchObject({ status: "pass", detail: expect.stringContaining("payout 150% on 1 of the last 3 years") });
  });

  it("judges neither a lens, nor an older analysis, nor one without a dataset or a known profile", () => {
    expect(methods("DCF", "P/E", { isLens: true })).toMatchObject({ status: "unavailable", detail: "a lens chooses its own method" });
    expect(gate("method_by_profile", input({ contract: 2 }))).toMatchObject({ status: "unavailable", detail: "saved before this check" });
    expect(methods("DCF", "P/E", { extract: null })).toMatchObject({ status: "unavailable", detail: "no dataset" });
    expect(methods("DCF", "P/E", { profile: null })).toMatchObject({ status: "unavailable", detail: "no dataset" });
  });
});

describe("dividend_payable", () => {
  const withPath = (change: (y: DividendPath["path"][number], i: number) => object, extra: object = {}) =>
    input({ dividends: { ...DIVIDENDS, path: DIVIDENDS.path.map((y, i) => ({ ...y, ...change(y, i) })) }, ...extra });
  const payable = (value: BridgeCheckInput, options?: Options) => gate("dividend_payable", value, options);

  it("passes when every scenario pays within its own cover, and a non-payer", () => {
    expect(payable(input())).toMatchObject({ status: "pass", detail: "every scenario's dividend is within its EPS" });
    expect(payable(input({ dividends: null }))).toMatchObject({ status: "pass", detail: "no dividend" });
  });

  it("names the scenario and the year that cannot pay, not the base alone", () => {
    expect(payable(withPath((_y, i) => (i === 1 ? { bear: 0.5, cover: cover(1, 1, 0.4) } : {})))).toMatchObject({ status: "fail", detail: "bear 2027: DPS 0.50 > EPS 0.40" });
    expect(payable(withPath(() => ({ cover: cover(0.1, 0.1, 0.1) }))).detail).toMatch(/ · \+6$/);
  });

  it("lets a scenario in loss pay nothing, and nothing else", () => {
    expect(payable(withPath(() => ({ bear: 0, cover: cover(1.2, 1.1, -0.2) }))).status).toBe("pass");
    expect(payable(withPath(() => ({ bear: 0.1, cover: cover(1.2, 1.1, -0.2) }))).status).toBe("fail");
  });

  it("forgives the rounding of two decimals, 1%", () => {
    expect(payable(withPath(() => ({ bear: 0.505, cover: cover(1.2, 1.1, 0.5) }))).status).toBe("pass");
    expect(payable(withPath(() => ({ bear: 0.51, cover: cover(1.2, 1.1, 0.5) }))).status).toBe("fail");
  });

  it("fails a missing cover from the contract that asks for it, and is silent before", () => {
    const bare = (contract: number) => withPath((_y, i) => (i === 2 ? { cover: undefined } : {}), { contract });
    expect(payable(bare(3))).toMatchObject({ status: "fail", detail: "no cover declared for the path" });
    expect(payable(bare(2))).toMatchObject({ status: "unavailable", detail: "saved before this check" });
    // Nothing to pay needs nothing to pay it from.
    expect(payable(withPath(() => ({ bull: 0, base: 0, bear: 0, cover: undefined }))).status).toBe("pass");
    expect(payable(input({ dividends: undefined })).status).toBe("unavailable");
    expect(payable(input(), { isLens: true }).status).toBe("unavailable");
  });
});

describe("implied_return", () => {
  const implied = (value: BridgeCheckInput, options?: Options) => gate("implied_return", value, options);

  it("fails a stock called cheap at a price that pays less than the cost of equity", () => {
    expect(implied(input())).toMatchObject({
      status: "fail",
      detail: "implied 7.4% (yield 5.4% + growth 2.0%) vs cost of equity 8.4% · base 12.00 vs price 10.00",
    });
    expect(implied(input({ base: { fairValue: 9, intrinsic: 9 } })).status).toBe("pass");
  });

  it("reads the base before the margin of safety", () => {
    // A buy price of 9.6 at 20% is a value of 12, over the price of 10.
    expect(implied(input({ base: { fairValue: 9.6 } }), { mos: 20 }).status).toBe("fail");
  });

  it("lets half a point pass, and calls a stock at its price with a wider gap a contradiction", () => {
    const ke = (costOfEquity: number) => ({ costOfCapital: { ...COST, costOfEquity } });
    expect(implied(input(ke(7.9))).status).toBe("pass");
    expect(implied(input(ke(7.91))).status).toBe("fail");
    // 5.4 + 2.4 against 8.3 is half a point, 0.5000000000000009 in binary arithmetic.
    const noisy = { ...ke(8.3), dividends: { ...DIVIDENDS, longTermGrowth: 2.4 }, assumptions: { wacc: 8.3, roic: null, terminalGrowth: 2.4 } };
    expect(implied(input(noisy)).status).toBe("pass");
    expect(implied(input({ base: { fairValue: 10, intrinsic: 10 } })).status).toBe("fail");
  });

  it("fails a dividend growing faster than the company, or a growth not declared", () => {
    const growing = input({ dividends: { ...DIVIDENDS, longTermGrowth: 2.5 }, assumptions: { wacc: 8.4, roic: null, terminalGrowth: 1.5 } });
    expect(implied(growing)).toMatchObject({ status: "fail", detail: "dividend growth 2.5% above terminal growth 1.5%" });
    const barely = input({ dividends: { ...DIVIDENDS, longTermGrowth: 1.54 }, assumptions: { wacc: 8.4, roic: null, terminalGrowth: 1.5 } });
    expect(implied(barely).detail).toBe("dividend growth 1.54% above terminal growth 1.5%");
    expect(implied(input({ dividends: { ...DIVIDENDS, longTermGrowth: undefined } })).status).toBe("fail");
  });

  it("is not computed under the threshold, between two currencies, on a lens or an older analysis", () => {
    expect(implied(input(), { extract: LOW })).toMatchObject({ status: "unavailable", detail: "payout 40% over the last 3 years, under the 50% threshold" });
    expect(implied(input(), { extract: makeExtract({ financials: [makeFinancialsRow({ fiscalYear: 2025 })] }) }).detail).toBe("payout not computable");
    // Paid until now and suspended: declaring no dividend is an answer, not an omission.
    expect(implied(input({ dividends: null }))).toMatchObject({ status: "unavailable", detail: "no dividend next year" });
    const suspended = { ...DIVIDENDS, path: DIVIDENDS.path.map((y, i) => (i === 0 ? { ...y, bull: 0, base: 0, bear: 0 } : y)) as DividendPath["path"] };
    expect(implied(input({ dividends: suspended }))).toMatchObject({ status: "unavailable", detail: "no dividend next year" });
    expect(implied(input(), { quote: "USD" })).toMatchObject({ status: "unavailable", detail: "currency mismatch" });
    expect(implied(input(), { isLens: true }).status).toBe("unavailable");
    expect(implied(input({ contract: 2 }))).toMatchObject({ status: "unavailable", detail: "saved before this check" });
  });
});

describe("dividend_coverage — what the dataset lacks", () => {
  const detail = (row: Parameters<typeof makeFinancialsRow>[0]) => gate("dividend_coverage", input(), { extract: makeExtract({ meta: HIGH.meta, financials: [makeFinancialsRow(row)] }) }).detail;

  it("names the piece that is missing, not every piece it needs", () => {
    expect(detail({ fiscalYear: 2025, freeCashFlow: 90 })).toBe("dataset without share count");
    expect(detail({ fiscalYear: 2025, sharesDiluted: 100 })).toBe("dataset without free cash flow");
    expect(detail({ fiscalYear: 2025 })).toBe("dataset without share count or free cash flow");
  });
});

describe("cross_check_basis on a DDM", () => {
  // 1.00, 1.05 and 1.10 growing at 2 and discounted at 8 are worth 17.54.
  const path = [1, 1.05, 1.1].map((base, i) => ({ year: 2026 + i, bull: base, base, bear: base }));
  const ddm = (intrinsicPerShare: number, overrides: object = {}) =>
    input({ crossCheck: { method: "DDM", intrinsicPerShare, reconciliation: "" }, costOfCapital: { ...COST, costOfEquity: 8 }, dividends: { ...DIVIDENDS, path }, ...overrides });
  const basis = (value: BridgeCheckInput, options?: Options) => gate("cross_check_basis", value, options);

  it("redoes the sum, with or without a dataset", () => {
    expect(basis(ddm(17.5))).toMatchObject({ status: "pass", detail: "declared 17.50 vs recomputed 17.54" });
    expect(basis(ddm(17.5), { extract: null }).status).toBe("pass");
    expect(basis(ddm(19)).status).toBe("fail");
    const spelled = ddm(19, { crossCheck: { method: "Dividend Discount Model", intrinsicPerShare: 19, reconciliation: "" } });
    expect(basis(spelled)).toMatchObject({ status: "fail", detail: "declared 19.00 vs recomputed 17.54" });
  });

  it("fails one it cannot redo, naming what is missing", () => {
    expect(basis(ddm(17.5, { dividends: { ...DIVIDENDS, path, longTermGrowth: undefined } }))).toMatchObject({ status: "fail", detail: "DDM not recomputable: no long-term growth" });
    expect(basis(ddm(17.5, { dividends: undefined, costOfCapital: undefined })).detail).toBe("DDM not recomputable: no dividend path, no long-term growth, no cost of equity");
    expect(basis(ddm(17.5, { dividends: { ...DIVIDENDS, path, longTermGrowth: 8 } }))).toMatchObject({ status: "fail", detail: "cost of equity 8.0% ≤ growth 8.0%" });
  });

  it("asks nothing of a lens, and leaves an older analysis as it was", () => {
    expect(basis(ddm(19), { isLens: true })).toMatchObject({ status: "unavailable", detail: "a lens declares no dividend path" });
    expect(basis(ddm(19, { contract: 2 }), { extract: null })).toMatchObject({ status: "unavailable", detail: "no dataset" });
  });
});
