// Today's share count and every reader of it: a company with 500 shares at year end and a
// weighted average of 520. Invented, round figures.
import { describe, it, expect } from "vitest";
import { fillSharesFromQuote, sharesToday, type ShareQuote } from "@/lib/grounding/shares";
import { payoutRatio } from "@/lib/grounding/method-rule";
import { computeImpliedExpectations, computeMarketImplied, computeValuationGrid } from "@/lib/grounding/anchors";
import { computeBasisReconciliation } from "@/lib/grounding/basis";
import { checkReconciliation } from "@/lib/grounding/reconcile";
import { buildMarketImpliedWarnings } from "@/lib/grounding-warnings";
import { checkValuationBridges, dividendCoverageRatio, type BridgeCheckInput } from "@/lib/grounding/postcheck";
import { buildDividendProjection } from "@/lib/dividends/projection";
import { makeBasis, makeExtract, makeFinancialsRow, makeMeta, makeMultiplesRow } from "./grounding-test-helpers";

const ROW = makeFinancialsRow({
  fiscalYear: 2025, ebitda: 1000, netDebt: 400, minorityInterest: 100, netIncome: 520, dividendsPerShare: 1,
  freeCashFlow: 510, sharesOutstanding: 500, sharesDiluted: 520,
});
const EXTRACT = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: [ROW], multiples: [makeMultiplesRow({ fiscalYear: 2025, evEbitda: 6, enterpriseValue: 6000 })] });
const BASIS = computeBasisReconciliation(EXTRACT);

describe("sharesToday", () => {
  it("is the period-end count, else the diluted average, else nothing", () => {
    expect(sharesToday({ sharesOutstanding: 500, sharesDiluted: 520 })).toBe(500);
    expect(sharesToday({ sharesOutstanding: null, sharesDiluted: 520 })).toBe(520);
    expect(sharesToday({ sharesOutstanding: null, sharesDiluted: null })).toBeNull();
  });
});

describe("fillSharesFromQuote", () => {
  // 510 million shares at 10 a share.
  const QUOTE: ShareQuote = { ticker: "FNCT.MI", price: 10, marketCap: 5_100_000_000, sharesOutstanding: 510_000_000, fetchedAt: "2026-12-26T09:00:00.000Z" };
  const without = (row: object = {}, units: "millions" | null = "millions") => ({
    ...EXTRACT,
    meta: { ...EXTRACT.meta, units },
    financials: [{ ...ROW, fiscalYear: 2024, sharesOutstanding: null }, { ...ROW, sharesOutstanding: null, ...row }],
  });
  const countOf = (dataset: ReturnType<typeof without>, quote: ShareQuote | null = QUOTE) => fillSharesFromQuote(dataset, quote).dataset.financials.map((f) => f.sharesOutstanding);

  it("writes the quote's count on the last year alone, in the dataset's unit, and says so", () => {
    const input = without();
    const { dataset, warnings } = fillSharesFromQuote(input, QUOTE);
    expect(dataset.financials.map((f) => f.sharesOutstanding)).toEqual([null, 510]);
    expect(warnings).toEqual([{ code: "shares_from_quote", severity: "info", fiscalYear: 2025, detail: "Yahoo Finance, 2026-12-26" }]);
    // Its 400 of net debt has no source, and Yahoo does not become one.
    expect(dataset.financials[1].sources).toMatchObject({ balance: null, mixed: { balance: false } });
    expect(input.financials[1].sharesOutstanding).toBeNull();
  });

  it("names Yahoo as the source of a balance sheet that has nothing but the count", () => {
    const { dataset } = fillSharesFromQuote(without({ netDebt: null, minorityInterest: null }), QUOTE);
    expect(dataset.financials[1].sources).toMatchObject({ balance: { url: "https://finance.yahoo.com/quote/FNCT.MI", asOf: "2026-12-26", verified: true }, mixed: { balance: false } });
  });

  it("keeps the statement's own source, with a second one beside it", () => {
    const balance = { kind: "web" as const, url: "https://ir.example/2025", title: null, asOf: null, blockId: null, verified: true };
    const { dataset } = fillSharesFromQuote(without({ sources: { income: null, balance, cashFlow: null, mixed: { income: true, balance: false, cashFlow: false } } }), QUOTE);
    expect(dataset.financials[1].sources).toMatchObject({ balance, mixed: { income: true, balance: true } });
  });

  it("never replaces a count the research found, and reads a zero as none", () => {
    expect(countOf(without({ sharesOutstanding: 500 }))).toEqual([null, 500]);
    expect(countOf(without({ sharesOutstanding: 0 }))).toEqual([null, 510]);
  });

  it("refuses a count that is one class of the company's shares, or that nothing confirms", () => {
    expect(countOf(without(), { ...QUOTE, marketCap: 10_200_000_000 })).toEqual([null, null]);
    expect(countOf(without(), { ...QUOTE, marketCap: null })).toEqual([null, null]);
    expect(countOf(without(), { ...QUOTE, sharesOutstanding: null })).toEqual([null, null]);
    expect(countOf(without(), null)).toEqual([null, null]);
    // A price in pence beside a market value in pounds is the same count.
    expect(countOf(without(), { ...QUOTE, price: 1000 })).toEqual([null, 510]);
  });

  it("refuses a count far from the year's average, and one it has no unit to write in", () => {
    // Quote 510: from 10% under the average to 50% over it.
    expect(countOf(without({ sharesDiluted: 566 }))).toEqual([null, 510]);
    expect(countOf(without({ sharesDiluted: 570 }))).toEqual([null, null]);
    expect(countOf(without({ sharesDiluted: 341 }))).toEqual([null, 510]);
    expect(countOf(without({ sharesDiluted: 330 }))).toEqual([null, null]);
    // Without an average, the one the net income (520) and the EPS imply; with neither, the quote's.
    expect(countOf(without({ sharesDiluted: null, eps: 1 }))).toEqual([null, 510]);
    expect(countOf(without({ sharesDiluted: null, eps: 0.2 }))).toEqual([null, null]);
    // An EPS after the AT1 coupons gives too many shares (650): the quote is not refused for it.
    expect(countOf(without({ sharesDiluted: null, eps: 0.8 }))).toEqual([null, 510]);
    expect(countOf(without({ sharesDiluted: null, eps: null }))).toEqual([null, 510]);
    expect(countOf(without({}, null))).toEqual([null, null]);
  });
});

describe("the readers of today's shares", () => {
  it("payout: net income over 500 shares, and a count of zero read as missing", () => {
    expect(payoutRatio(EXTRACT)).toEqual({ ratio: Number((1 / 1.04).toPrecision(12)), years: 1 });
    expect(payoutRatio({ ...EXTRACT, financials: [{ ...ROW, sharesOutstanding: 0 }] })).toEqual({ ratio: 1, years: 1 });
    // A zero is a count nobody found, for every reader.
    expect(sharesToday({ sharesOutstanding: 0, sharesDiluted: 520 })).toBe(520);
  });

  it("dividend coverage, on the gate and on the card: 500 of dividends within 510, 520 would not be", () => {
    expect(dividendCoverageRatio(1, [ROW])).toMatchObject({ shares: 500 });
    const path = [2026, 2027, 2028].map((year) => ({ year, bull: 1, base: 1, bear: 1 }));
    const projection = buildDividendProjection({ dividends: { policy: "", lastDps: 1, path: path as never } }, [ROW], 10);
    expect(projection!.coverage).toEqual({ ratio: 500 / 510, status: "pass" });
    expect(projection!.stats!.years[0].coverageByFcf).toBeCloseTo(500 / 510, 10);
  });

  it("anchors: the grid, the multiple the price implies and what it requires", () => {
    expect(computeValuationGrid(EXTRACT, BASIS)!.bridge.shares).toBe(500);
    // (10 × 500 + 400 + 100) / 1000.
    expect(computeMarketImplied(10, "EUR", EXTRACT, BASIS)!.impliedOnStatement).toBeCloseTo(5.5, 10);
    expect(computeImpliedExpectations(10, "EUR", EXTRACT, BASIS)!.requiredEbitdaAtMedian).toBeCloseTo(5500 / 6, 6);
  });

  it("net debt trajectory: 400 − (510 − 500) is what the bridge is held to", () => {
    const bridge = { driver: "EBITDA", driverValue: 1000, driverYear: 2026, multiple: 6, netDebt: 390, minorities: 100, shares: 500, intrinsicPerShare: 11.02 };
    const input = { method: "EV/EBITDA", sector: "", currency: "EUR", bull: { fairValue: 12 }, base: { fairValue: 11.02, bridge }, bear: { fairValue: 9 } } as BridgeCheckInput;
    const gate = checkValuationBridges(input, 0, 10, "EUR", EXTRACT)!.gates.find((g) => g.code === "netdebt_trajectory")!;
    // 95% of 390 is 370.5; on 520 shares it would be 95% of 410.
    expect(gate.detail).toContain("expected ≥ 371 ");
  });

  it("the dataset's warnings: dividends on today's count, a bridge that has a count", () => {
    const codes = (row: object) => checkReconciliation({ ...EXTRACT, financials: [{ ...ROW, ...row }] }, makeBasis()).map((w) => w.code);
    expect(codes({})).not.toContain("dividend_not_covered");
    expect(codes({ sharesOutstanding: null })).toContain("dividend_not_covered");
    const bare = { ...EXTRACT, multiples: [], financials: [{ ...ROW, sharesDiluted: null }] };
    expect(buildMarketImpliedWarnings(bare, "EUR", null).map((w) => w.code)).toEqual(["no_multiples"]);
  });

  it("keeps the per-share history on the diluted average", () => {
    // 520 of net income over 520 diluted shares is the EPS of 1.00 the company states.
    const warnings = checkReconciliation({ ...EXTRACT, financials: [{ ...ROW, eps: 1, sharesOutstanding: 300 }] }, makeBasis());
    expect(warnings.map((w) => w.code)).not.toContain("eps_mismatch");
  });
});
