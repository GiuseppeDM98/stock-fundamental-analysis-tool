// Fixture builders shared by the grounding-*.test.ts files — not itself a test file
// (no .test. in the name, vitest won't collect it as a suite).
import type {
  FiscalYearFinancials,
  FiscalYearMultiples,
  ForwardEstimate,
  GroundedFinancials,
  GroundingMeta,
} from "@/types/grounding";
import { emptyRowSources } from "@/types/dataset";
import type { BasisReconciliation } from "@/lib/grounding/basis";

export function makeFinancialsRow(overrides: Partial<FiscalYearFinancials> & { fiscalYear: number }): FiscalYearFinancials {
  return {
    revenue: null,
    ebitda: null,
    ebit: null,
    netIncome: null,
    eps: null,
    totalEquity: null,
    minorityInterest: null,
    totalDebt: null,
    cashAndEquivalents: null,
    netDebt: null,
    sharesDiluted: null,
    cfo: null,
    capex: null,
    depreciationAmortization: null,
    freeCashFlow: null,
    dividendsPerShare: null,
    sharesOutstanding: null,
    tangibleBookValue: null,
    rote: null,
    cet1Ratio: null,
    costIncome: null,
    costOfRisk: null,
    netInterestIncome: null,
    combinedRatio: null,
    solvencyRatio: null,
    regulatedAssetBase: null,
    sources: emptyRowSources(),
    ...overrides,
  };
}

/** Fiscal years 2023–2025, the last with `last` on top of `each`: what a valuation needs not to
 *  end «not valuable» for want of data. The two before carry `each` alone. */
export function threeYears(each: Partial<FiscalYearFinancials>, last: Partial<FiscalYearFinancials> = {}): FiscalYearFinancials[] {
  return [2023, 2024, 2025].map((fiscalYear) => makeFinancialsRow({ ...each, ...(fiscalYear === 2025 ? last : {}), fiscalYear }));
}

export function makeMultiplesRow(overrides: Partial<FiscalYearMultiples> & { fiscalYear: number }): FiscalYearMultiples {
  return {
    evEbitda: null,
    evSales: null,
    pe: null,
    pb: null,
    fcfYield: null,
    dividendYield: null,
    marketCap: null,
    enterpriseValue: null,
    source: null,
    ...overrides,
  };
}

export function makeEstimateRow(overrides: Partial<ForwardEstimate> & { fiscalYear: number }): ForwardEstimate {
  return {
    revenue: null,
    ebitda: null,
    ebit: null,
    netIncome: null,
    eps: null,
    source: null,
    ...overrides,
  };
}

export function makeMeta(overrides: Partial<GroundingMeta> = {}): GroundingMeta {
  return {
    reportingCurrency: null,
    units: null,
    latestPeriodLabel: null,
    fiscalYearEnd: null,
    ...overrides,
  };
}

export function makeExtract(overrides: Partial<GroundedFinancials> = {}): GroundedFinancials {
  return {
    meta: makeMeta(),
    financials: [],
    multiples: [],
    estimates: [],
    peers: [],
    ...overrides,
  };
}

/** A "quiet" BasisReconciliation — kE=1 (sameBasis, no basis_mismatch/basis_unverifiable)
 *  and kB=null (assumed, no ev_bridge_mismatch) — for tests that exercise ONE reconcile.ts
 *  check in isolation without also having to fabricate a full basis fixture. Tests that
 *  specifically target basis-derived warnings should build a real one via
 *  computeBasisReconciliation() instead, or override the relevant field here. */
export function makeBasis(overrides: Partial<BasisReconciliation> = {}): BasisReconciliation {
  return {
    years: [],
    kE: 1,
    kEn: 5,
    kESpread: 0,
    confidence: "high",
    sameBasis: true,
    kB: null,
    evBridgeConfidence: "assumed",
    evBridgeSameBasis: null,
    adjustedEvEbitda: null,
    ...overrides,
  };
}
