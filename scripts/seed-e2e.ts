/**
 * Seed for the isolated end-to-end database (`.e2e/e2e.db`).
 *
 * Run: `npm run seed:e2e` (tsx). The Playwright run seeds automatically through
 * e2e/prepare-db.ts; this entry point exists to re-seed a database by hand during a
 * collaudo without restarting anything.
 *
 * Plants two throwaway users and their data:
 *   - A (e2e-a@example.test) owns everything the page specs look at: a Grounded analysis in
 *     the current format (a financial dataset dated two days back, with its sources, + a
 *     report that ends with its ```json block, bridges included, plus a resultJson column
 *     that deliberately differs from that block and carries the computed margin of safety, and
 *     a blind-first Skeptic run with its final JSON), an older Grounded save of the same ticker that still carries its extract in
 *     groundingJson, an analysis with all three analyst lenses filled
 *     in the older format (JSON block at the top, no resultJson) plus an older save of
 *     the same ticker (grouping, evolution diff), a bank valued on its tangible book, on a web
 *     dataset with a bank's rows, an analysis that could not value its stock (NVAL) and one
 *     whose only doubt is thin data (DWEK), an old-format analysis with no JSON block
 *     and no grounding (must still open), a sacrificial analysis and position for the
 *     authorization spec, open and closed positions (some with a capital-gains tax rate),
 *     watchlist items, six portfolio snapshots, one earnings estimate, one advisor session.
 *   - B (e2e-b@example.test) owns one analysis, one position and one dataset — just enough
 *     for the own-vs-someone-else's pair.
 * Password for both: E2E_PASSWORD in e2e/support/fixtures.ts.
 *
 * Idempotent: it first deletes every row owned by the two fixture users (and by any user
 * auth.spec.ts registered), then recreates them with fixed ids.
 *
 * It never reads TURSO_DATABASE_URL: the URL comes from e2e/support/env.ts and must be a
 * `file:` URL, or the script throws before connecting.
 */
import bcrypt from "bcryptjs";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../generated/prisma/client";
import { E2E_DB_URL, assertIsolatedDatabaseUrl } from "../e2e/support/env";
import {
  DECOY,
  E2E_PASSWORD,
  EARNINGS_OFFSET_DAYS,
  IDS,
  REGISTERED_EMAIL_PREFIX,
  SNAPSHOT_OFFSETS,
  TICKERS,
  USER_A,
  USER_B,
  daysFrom,
  referenceDay,
} from "../e2e/support/fixtures";
import type { AnalystResult, DeepValueResult, RunFacts } from "../components/report/types";
import { REPORT_START_MARKER, sanitizeDeepValueResult } from "../lib/report/parse-deep-value-json";
import { applyMarginOfSafety, computeMarginOfSafety, type ValuationJudgments } from "../lib/report/margin-of-safety";
import { UNIT_SCALE } from "../lib/report/units";
import { VALUATION_CONTRACT } from "../lib/ai/valuation-constants";
import { pasteSource } from "../lib/grounding/merge";
import { emptyRowSources, PROFILE_FIELDS, type DataSource, type FinancialDataset, type ResearchMeta } from "../types/dataset";
import type { GroundingBlock, ValuationProfile } from "../types/grounding";
import type { SnapshotData, SnapshotEntry } from "../types/portfolio";

export * from "../e2e/support/fixtures";

// ─── Report builders ───────────────────────────────────────────────────────────

/** A Deep Value report saved before 2026-10: the leading ```json block, then the body. */
function deepValueReport(result: DeepValueResult, body: string): string {
  return "```json\n" + JSON.stringify(result, null, 2) + "\n```\n\n" + body;
}

/** A current Deep Value report: the start marker, the body, then the closing ```json block. */
function deepValueReportJsonLast(result: DeepValueResult, body: string): string {
  return REPORT_START_MARKER + "\n" + body + "\n\n```json\n" + JSON.stringify(result, null, 2) + "\n```";
}

// Grounded analysis (FNCT.MI, EUR millions, MoS 20%). Bridge arithmetic is exact:
// intrinsic = (EBITDA 200 × multiple − net debt 300 − minorities 10) / 100 shares, and the
// stored fair values are the MoS-adjusted buy targets (intrinsic × 0.8). The sensitivity
// grid is the same formula with the multiple (rows) and the EBITDA (columns) moved, so its
// centre is the base intrinsic 12.9.
const GROUNDED_RESULT: DeepValueResult = {
  method: "EV/EBITDA",
  sector: "Utilities",
  currency: "EUR",
  units: "millions",
  bull: {
    fairValue: 12.72,
    probability: 0.25,
    bridge: { driver: "EBITDA", driverValue: 200, driverYear: 2025, multiple: 9.5, netDebt: 300, minorities: 10, shares: 100, intrinsicPerShare: 15.9 },
  },
  base: {
    fairValue: 10.32,
    probability: 0.5,
    bridge: { driver: "EBITDA", driverValue: 200, driverYear: 2025, multiple: 8, netDebt: 300, minorities: 10, shares: 100, intrinsicPerShare: 12.9 },
  },
  bear: {
    fairValue: 7.12,
    probability: 0.25,
    bridge: { driver: "EBITDA", driverValue: 200, driverYear: 2025, multiple: 6, netDebt: 300, minorities: 10, shares: 100, intrinsicPerShare: 8.9 },
  },
  assumptions: { wacc: 8, roic: 11.5, terminalGrowth: 1.5 },
  crossCheck: { method: "DCF", intrinsicPerShare: 12.2, reconciliation: "The DCF sits slightly below the multiple because it assumes no re-rating." },
  sensitivity: {
    leverA: { name: "EV/EBITDA multiple", values: [7, 8, 9] },
    leverB: { name: "EBITDA 2025", values: [190, 200, 210] },
    intrinsicPerShare: [
      [10.2, 10.9, 11.6],
      [12.1, 12.9, 13.7],
      [14, 14.9, 15.8],
    ],
  },
  // The dividend outlook on the detail page: forward yield 0.42 / 11.40 (the stubbed quote)
  // = 3.7%, on the two EUR lots' average cost 10.7333 = 3.9%; coverage 0.42 × 100 shares over
  // the mean FCF of 2023–2025 (90, 100, 110) = 0.42, the dividend_coverage gate's ratio. Paid out
  // of 2023–2025's earnings, 0.40 over 0.80, 0.85 and 0.90 is 47%: under the threshold that would
  // ask for a DDM, so the regulated profile's own cross-check, the DCF above, is the right one
  // and no implied return is shown. Every scenario's dividend is within its own EPS.
  dividends: {
    policy: "Pays out about 60% of net income.",
    lastDps: 0.4,
    longTermGrowth: 1.5,
    coverKind: "eps",
    path: [
      { year: 2026, bull: 0.44, base: 0.42, bear: 0.38, cover: { bull: 1.0, base: 0.95, bear: 0.8 } },
      { year: 2027, bull: 0.47, base: 0.44, bear: 0.36, cover: { bull: 1.08, base: 1.0, bear: 0.76 } },
      { year: 2028, bull: 0.5, base: 0.46, bear: 0.34, cover: { bull: 1.16, base: 1.05, bear: 0.72 } },
    ],
  },
};

// What the resultJson column carries: the same block, re-sanitized — but with a
// sector the fence does not carry, so the detail spec can tell which one the page read.
const GROUNDED_RESULT_COLUMN = { ...GROUNDED_RESULT, sector: "Regulated Utilities" };

// The declared levers of the same analysis, on the column alone as the server stores them
// (the contract is the server's stamp, which the sanitizer drops from any model block).
// Ke = 3.5 + 1.0 × 5.5 = 9.0; WACC = 9.0 × 0.8 + 5 × (1 − 0.20) × 0.20 = 8.0; the multiple
// starts from the 7.8x median of the history. No dcf: the method is not one.
const GROUNDED_LEVERS: Pick<DeepValueResult, "costOfCapital" | "leverBasis"> = {
  costOfCapital: { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: 5, taxRate: 20, debtWeight: 20, wacc: 8 },
  leverBasis: { kind: "history", anchorValue: 7.8, roe: null, growth: null, note: "A touch above the 7.8x median: the new tariff period lifts the allowed return." },
};

// The five valuations the run weighed, the median one being the analysis itself (base 12.9);
// written by the server like the contract. The other analyses have none: saved before.
const GROUNDED_RUN: RunFacts = {
  samples: [
    { method: "EV/EBITDA", bear: 8.1, base: 12.1, bull: 15.1 },
    { method: "EV/EBITDA", bear: 8.5, base: 12.5, bull: 15.5 },
    { method: "EV/EBITDA", bear: 8.9, base: 12.9, bull: 15.9 },
    { method: "EV/EBITDA", bear: 9.3, base: 13.3, bull: 16.3 },
    { method: "EV/EBITDA", bear: 9.7, base: 13.7, bull: 16.7 },
  ],
  failedGates: [],
  profile: "regulated",
};

// The judgments and the margin the server computed (2026-12-25): 15 of base and 5 for scenarios
// 7 wide on a base of 12.9 (54%). The cross-check (5%), the spread of the samples (12%), the
// size (1.09 billion) and two medium judgments add nothing: 20, which is also what the
// fixture's buy prices were discounted by. The other analyses keep a margin the user chose.
const GROUNDED_JUDGMENTS: ValuationJudgments = {
  cyclicality: "medium",
  predictability: "medium",
  note: "Networks are regulated, but a tenth of the revenue follows volumes. The tariff reset of 2027 is not known yet.",
};
const GROUNDED_PRICE = 10.9;
const GROUNDED_MARGIN = computeMarginOfSafety({
  intrinsic: { bear: 8.9, base: 12.9, bull: 15.9 },
  crossCheckIntrinsic: GROUNDED_RESULT.crossCheck!.intrinsicPerShare,
  samples: GROUNDED_RUN.samples,
  marketCap: GROUNDED_PRICE * 100 * UNIT_SCALE.millions,
  judgments: GROUNDED_JUDGMENTS,
});

/** A result as the server saves it since then: each scenario with the intrinsic value its
 *  bridge declares, and the buy price written from it. */
function withComputedMargin(result: AnalystResult): AnalystResult {
  const declared = (s: AnalystResult["base"]) => ({ ...s, intrinsic: s.bridge!.intrinsicPerShare });
  return applyMarginOfSafety({ ...result, bull: declared(result.bull), base: declared(result.base), bear: declared(result.bear) }, GROUNDED_MARGIN.percent);
}

// The facts block the web update closes its notes with: the inputs above, and the bridge's
// own net debt and shares.
const GROUNDED_UPDATE_FACTS = {
  riskFree: { value: 3.5, asOf: "2026-09-14", source: "https://example.com/yield" },
  beta: { value: 1, kind: "company", asOf: "2026-09-14", source: "https://example.com/beta" },
  netDebt: { value: 300, perimeter: "financial debt net of cash, leases included", asOf: "2026-06-30", source: "https://example.com/half-year" },
  sharesOutstanding: { value: 100, asOf: "2026-06-30", source: "https://example.com/half-year" },
};

// The Skeptic on the grounded analysis, blind-first. A lens declares neither a sensitivity
// grid nor a dividend path. Phase 1 commits a higher base (buy target 10.5 = intrinsic
// 13.125 at MoS 20%: (200 × 8.1125 − 310) / 100) and a kill price of 8.10; the FINAL JSON
// revises the base to the report's own 12.90, bought at 10.32 (revisions are on the intrinsic
// scale), and lowers the kill price to 7.90. Its final
// values equal the base analysis's, so its lens range is one value, the analysis's own; no
// verdict reads it.
const GROUNDED_LENS_SHAPE: AnalystResult = {
  method: GROUNDED_RESULT.method,
  sector: GROUNDED_RESULT.sector,
  currency: GROUNDED_RESULT.currency,
  units: GROUNDED_RESULT.units,
  bull: GROUNDED_RESULT.bull,
  base: GROUNDED_RESULT.base,
  bear: GROUNDED_RESULT.bear,
  assumptions: GROUNDED_RESULT.assumptions,
  crossCheck: GROUNDED_RESULT.crossCheck,
};
const GROUNDED_REVIEW_BLIND: AnalystResult = {
  ...GROUNDED_LENS_SHAPE,
  base: {
    ...GROUNDED_RESULT.base,
    fairValue: 10.5,
    bridge: { ...GROUNDED_RESULT.base.bridge!, multiple: 8.1125, intrinsicPerShare: 13.125 },
  },
  killPrice: 8.1,
};
const GROUNDED_REVIEW_FINAL: AnalystResult = {
  ...GROUNDED_LENS_SHAPE,
  killPrice: 7.9,
  revisions: [{ scenario: "base", from: 13.125, to: 12.9, reason: `${DECOY.groundedRevisionReason}: the 2027 tariff reset lowers the allowed return` }],
};

// The rows only a bank, an insurer or a network has, on the companies that are none of them.
const NO_PROFILE_ROWS = Object.fromEntries(PROFILE_FIELDS.map((field) => [field, null])) as Record<(typeof PROFILE_FIELDS)[number], null>;

const GROUNDED_YEARS = [2021, 2022, 2023, 2024, 2025];
const GROUNDED_EV_EBITDA = [7.5, 8.0, 7.0, 7.8, 8.2];
// A growing then flat dividend: 3-year CAGR from 0.38, four steps without a cut.
const GROUNDED_DPS = [0.36, 0.38, 0.4, 0.4, 0.4];

const GROUNDED_BLOCKS: GroundingBlock[] = [
  { id: "e2e-block-is", kind: "income_statement", text: `Fenicottero income statement (${DECOY.groundedReport})\nFY2021 FY2022 FY2023 FY2024 FY2025` },
  { id: "e2e-block-mult", kind: "valuation_multiples", text: "EV/EBITDA 7.5 8.0 7.0 7.8 8.2" },
];

/** The grounded extract as it was saved before its rows carried their sources. */
function groundedExtractV1() {
  const financials = GROUNDED_YEARS.map((fiscalYear, i) => {
    const revenue = 800 + 50 * i;
    const ebitda = 160 + 10 * i;
    const netIncome = 70 + 5 * i;
    return {
      fiscalYear,
      revenue,
      ebitda,
      ebit: ebitda - 40,
      netIncome,
      eps: netIncome / 100,
      totalEquity: 600 + 20 * i,
      minorityInterest: 10,
      totalDebt: 400,
      cashAndEquivalents: 100,
      netDebt: 300,
      sharesDiluted: 100,
      cfo: ebitda - 30,
      capex: -60,
      freeCashFlow: ebitda - 90,
      dividendsPerShare: GROUNDED_DPS[i],
    };
  });
  const multiples = GROUNDED_YEARS.map((fiscalYear, i) => {
    const ebitda = financials[i].ebitda;
    const enterpriseValue = GROUNDED_EV_EBITDA[i] * ebitda;
    const marketCap = enterpriseValue - 300 - 10;
    return {
      fiscalYear,
      evEbitda: GROUNDED_EV_EBITDA[i],
      evSales: enterpriseValue / financials[i].revenue,
      pe: marketCap / financials[i].netIncome,
      pb: marketCap / financials[i].totalEquity,
      fcfYield: (financials[i].freeCashFlow / marketCap) * 100,
      dividendYield: 4,
      marketCap,
      enterpriseValue,
    };
  });
  return {
    meta: { reportingCurrency: "EUR", units: "millions" as const, latestPeriodLabel: "FY2025", fiscalYearEnd: "December" },
    financials,
    multiples,
    estimates: [{ fiscalYear: 2026, revenue: 1050, ebitda: 210, ebit: 165, netIncome: 95, eps: 0.95 }],
    peers: [],
  };
}

/** The same extract as a dataset row stores it: the income statement and the multiples
 *  from their paste blocks, the balance sheet and cash flow with no source recorded. */
function groundedDataset(createdAt: Date): FinancialDataset {
  const v1 = groundedExtractV1();
  return {
    ...v1,
    meta: { ...v1.meta, profile: "regulated", profileSource: "decider", profileReason: "A gas and electricity network whose allowed return is set by the regulator." },
    // A paste never carries D&A; the legacy groundingJson blob above lacks the key (read as null).
    financials: v1.financials.map((row) => ({ ...row, ...NO_PROFILE_ROWS, depreciationAmortization: null, sources: { ...emptyRowSources(), income: pasteSource("e2e-block-is") } })),
    multiples: v1.multiples.map((row) => ({ ...row, source: pasteSource("e2e-block-mult") })),
    estimates: v1.estimates.map((row) => ({ ...row, source: null })),
    datasetMeta: { ticker: TICKERS.grounded, createdAt: createdAt.toISOString(), origin: "paste", pasteDatasetId: null, webDatasetId: null },
  };
}

/** User B's dataset: one row, just enough for the own-vs-someone-else's pair. */
function userBDataset(createdAt: Date): FinancialDataset {
  return {
    meta: { reportingCurrency: "USD", units: "millions", latestPeriodLabel: "FY2025", fiscalYearEnd: "December" },
    financials: [
      {
        fiscalYear: 2025,
        revenue: 500,
        ebitda: 100,
        ebit: 80,
        netIncome: 50,
        eps: 1,
        totalEquity: 300,
        minorityInterest: null,
        totalDebt: 100,
        cashAndEquivalents: 50,
        netDebt: 50,
        sharesDiluted: 50,
        cfo: 90,
        capex: -30,
        depreciationAmortization: null,
        freeCashFlow: 60,
        dividendsPerShare: null,
        ...NO_PROFILE_ROWS,
        sources: { ...emptyRowSources(), income: pasteSource("e2e-block-b") },
      },
    ],
    multiples: [],
    estimates: [],
    peers: [],
    datasetMeta: { ticker: TICKERS.userB, createdAt: createdAt.toISOString(), origin: "paste", pasteDatasetId: null, webDatasetId: null },
  };
}

// A's web dataset for ORNT, three days old, as the research stage saves it: the statements
// from the (invented) annual report the run opened, the multiples from a data page it only
// cited (unverified). Linked to the OLDER ORNT save: e2e_an_panel stays the dataset-less
// fixture other pages read.
const ORNT_ANNUAL_REPORT: DataSource = {
  kind: "web",
  url: "https://ir.ornitorinco.example/annual-report-2025.pdf",
  title: "Annual report 2025",
  asOf: "2026-03",
  blockId: null,
  verified: true,
};
const ORNT_MULTIPLES_PAGE: DataSource = {
  kind: "web",
  url: "https://data.example/ORNT/multiples",
  title: "ORNT multiples",
  asOf: "2026-09",
  blockId: null,
  verified: false,
};
const ORNT_RESEARCH: ResearchMeta = {
  model: "claude-sonnet-5-5",
  servedBy: null,
  effort: "high",
  searches: 7,
  fetches: 3,
  durationMs: 95000,
  unverifiedSources: [ORNT_MULTIPLES_PAGE.url!],
  notes: null,
  parts: [
    { part: "statements", status: "done", searches: 3, fetches: 2, durationMs: 50000 },
    { part: "market", status: "done", searches: 3, fetches: 1, durationMs: 30000 },
    { part: "estimates", status: "done", searches: 1, fetches: 0, durationMs: 15000 },
  ],
};

/** CAPR's research: the estimates part was skipped ("Continue without"), so it ran nothing. */
const CAPR_RESEARCH: ResearchMeta = {
  ...ORNT_RESEARCH,
  searches: 6,
  fetches: 3,
  durationMs: 80000,
  unverifiedSources: [],
  notes: `${DECOY.skippedCompany}: statements from the annual report.`,
  parts: [
    { part: "statements", status: "done", searches: 3, fetches: 2, durationMs: 50000 },
    { part: "market", status: "done", searches: 3, fetches: 1, durationMs: 30000 },
    { part: "estimates", status: "skipped", searches: 0, fetches: 0, durationMs: 0 },
  ],
};

function orntWebDataset(createdAt: Date): FinancialDataset {
  const years = [2022, 2023, 2024, 2025];
  return {
    meta: { reportingCurrency: "USD", units: "millions", latestPeriodLabel: "FY2025", fiscalYearEnd: "December" },
    financials: years.map((fiscalYear, i) => ({
      fiscalYear,
      revenue: [900, 950, 1000, 1080][i],
      ebitda: [180, 200, 220, 240][i],
      ebit: [120, 135, 150, 165][i],
      netIncome: [80, 90, 100, 110][i],
      eps: [1.6, 1.8, 2.0, 2.2][i],
      totalEquity: [500, 560, 630, 710][i],
      minorityInterest: null,
      totalDebt: null,
      cashAndEquivalents: null,
      netDebt: [300, 280, 260, 240][i],
      sharesDiluted: 50,
      cfo: null,
      capex: -40,
      depreciationAmortization: null,
      freeCashFlow: [70, 80, 90, 100][i],
      dividendsPerShare: null,
      ...NO_PROFILE_ROWS,
      sources: { income: { ...ORNT_ANNUAL_REPORT }, balance: { ...ORNT_ANNUAL_REPORT }, cashFlow: { ...ORNT_ANNUAL_REPORT }, mixed: { income: false, balance: false, cashFlow: false } },
    })),
    multiples: years.map((fiscalYear, i) => ({
      fiscalYear,
      evEbitda: [9, 9.5, 10, 10.5][i],
      evSales: null,
      pe: [18, 19, 20, 21][i],
      pb: [2, 2.1, 2.2, 2.3][i],
      fcfYield: null,
      dividendYield: null,
      marketCap: null,
      enterpriseValue: null,
      source: { ...ORNT_MULTIPLES_PAGE },
    })),
    estimates: [
      { fiscalYear: 2026, revenue: 1150, ebitda: 255, ebit: null, netIncome: null, eps: null, source: { ...ORNT_ANNUAL_REPORT } },
      { fiscalYear: 2027, revenue: 1230, ebitda: 270, ebit: null, netIncome: null, eps: null, source: { ...ORNT_ANNUAL_REPORT } },
    ],
    peers: [],
    datasetMeta: { ticker: TICKERS.panel, createdAt: createdAt.toISOString(), origin: "web", pasteDatasetId: null, webDatasetId: null },
  };
}

/** The CAPR web dataset: the ORNT one with its own ticker and no estimates (the part was skipped). */
function caprWebDataset(createdAt: Date): FinancialDataset {
  const ornt = orntWebDataset(createdAt);
  return { ...ornt, estimates: [], datasetMeta: { ...ornt.datasetMeta, ticker: TICKERS.skipped } };
}

/** The NSCA web dataset: a minimal copy of the ORNT one with its own numbers and ticker. */
function nscaWebDataset(createdAt: Date): FinancialDataset {
  const ornt = orntWebDataset(createdAt);
  return {
    ...ornt,
    financials: ornt.financials.map((row) => ({ ...row, revenue: row.revenue == null ? null : row.revenue / 2, sharesDiluted: 40 })),
    datasetMeta: { ...ornt.datasetMeta, ticker: TICKERS.cut },
  };
}

// Banca Airone (AIRN.MI, EUR millions), a bank on its tangible book: justified multiple =
// (RoTE − g) / (Ke − g) with g 3 and Ke 9, on the 1000 of tangible book left once 60 of excess
// capital are out of it, plus those 60, over 100 shares. Base RoTE (120 of net income)
// 12 → 1.5 × 1000 + 60 = 15.60; bull 13 → 1.667x = 17.27; bear 10 → 1.167x = 12.27.
const BANK_REPORT_PAGE: DataSource = {
  kind: "web",
  url: "https://ir.bancaairone.example/risultati-2025",
  title: "FY2025 results",
  asOf: "2026-02",
  blockId: null,
  verified: true,
};

const BANK_RESEARCH: ResearchMeta = { ...ORNT_RESEARCH, unverifiedSources: [], notes: "Revenue is the bank's total income." };

function bankWebDataset(createdAt: Date): FinancialDataset {
  const years = [2023, 2024, 2025];
  return {
    meta: {
      reportingCurrency: "EUR",
      units: "millions",
      latestPeriodLabel: "FY2025",
      fiscalYearEnd: "December",
      profile: "financial",
      profileSource: "decider",
      profileReason: "A commercial bank that lends its customers' deposits.",
    },
    financials: years.map((fiscalYear, i) => ({
      fiscalYear,
      revenue: [560, 600, 640][i],
      ebitda: null,
      ebit: null,
      netIncome: [100, 110, 125][i],
      eps: [1, 1.1, 1.25][i],
      totalEquity: [1000, 1060, 1120][i],
      minorityInterest: null,
      totalDebt: null,
      cashAndEquivalents: null,
      netDebt: null,
      sharesDiluted: 100,
      cfo: null,
      capex: null,
      depreciationAmortization: null,
      freeCashFlow: null,
      dividendsPerShare: [0.4, 0.45, 0.5][i],
      ...NO_PROFILE_ROWS,
      sharesOutstanding: 100,
      tangibleBookValue: [900, 950, 1060][i],
      rote: [9, 11, 13][i],
      cet1Ratio: [14.5, 15, 15.2][i],
      costIncome: [52, 50, 48.5][i],
      costOfRisk: [0.6, 0.5, 0.45][i],
      netInterestIncome: [300, 330, 350][i],
      sources: { ...emptyRowSources(), income: { ...BANK_REPORT_PAGE }, balance: { ...BANK_REPORT_PAGE } },
    })),
    multiples: years.map((fiscalYear, i) => ({
      fiscalYear,
      evEbitda: null,
      evSales: null,
      pe: [9.5, 10.5, 11.2][i],
      pb: [0.95, 1.1, 1.25][i],
      fcfYield: null,
      dividendYield: null,
      marketCap: null,
      enterpriseValue: null,
      source: { ...BANK_REPORT_PAGE },
    })),
    estimates: [],
    peers: [],
    datasetMeta: { ticker: TICKERS.bank, createdAt: createdAt.toISOString(), origin: "web", pasteDatasetId: null, webDatasetId: null },
  };
}

const bankScenario = (multiple: number, intrinsic: number, probability: number) => ({
  fairValue: intrinsic,
  intrinsic,
  probability,
  bridge: { driver: "Tangible book value 2025, less the excess capital", driverValue: 1000, driverYear: 2025, multiple, netDebt: 0, minorities: 0, shares: 100, excessCapital: 60, intrinsicPerShare: intrinsic },
});
const BANK_RESULT: DeepValueResult = {
  method: "P/B",
  sector: "Banks",
  currency: "EUR",
  units: "millions",
  bull: bankScenario(1.667, 17.27, 0.25),
  base: bankScenario(1.5, 15.6, 0.5),
  bear: bankScenario(1.167, 12.27, 0.25),
  assumptions: { wacc: 9, roic: null, terminalGrowth: 3 },
  // Net income 125 × 11.2, the last year's own P/E: 10% under the base.
  crossCheck: {
    method: "P/E",
    intrinsicPerShare: 14,
    reconciliation: "The earnings multiple of its own history still prices the years of low rates.",
    bridge: { driver: "Net income 2025", driverValue: 125, driverYear: 2025, multiple: 11.2, netDebt: 0, minorities: 0, shares: 100 },
  },
  costOfCapital: { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9 },
  leverBasis: { kind: "formula", anchorValue: null, roe: 12, growth: 3, normalizedNetIncome: 120, note: "A return through the cycle, under the 13% of 2025." },
  // RoTE × 10 − 30 over (Ke − 3), plus the 0.60 a share of excess capital.
  sensitivity: {
    leverA: { name: "RoTE through the cycle", values: [11, 12, 13] },
    leverB: { name: "Cost of equity", values: [8.5, 9, 9.5] },
    intrinsicPerShare: [
      [15.15, 13.93, 12.91],
      [16.96, 15.6, 14.45],
      [18.78, 17.27, 15.98],
    ],
  },
  dividends: {
    policy: "Pays out about 40% of net income.",
    lastDps: 0.5,
    longTermGrowth: 3,
    coverKind: "eps",
    path: [
      { year: 2026, bull: 0.56, base: 0.53, bear: 0.45, cover: { bull: 1.4, base: 1.32, bear: 1.12 } },
      { year: 2027, bull: 0.6, base: 0.55, bear: 0.46, cover: { bull: 1.5, base: 1.38, bear: 1.15 } },
      { year: 2028, bull: 0.64, base: 0.58, bear: 0.48, cover: { bull: 1.6, base: 1.45, bear: 1.2 } },
    ],
  },
};
const BANK_RUN: RunFacts = {
  samples: [15, 15.3, 15.6, 15.9, 16.2].map((base) => ({ method: "P/B", bear: Number((base - 3.33).toFixed(2)), base, bull: Number((base + 1.67).toFixed(2)) })),
  failedGates: [],
  profile: "financial",
};
const BANK_PRICE = 14;
const BANK_JUDGMENTS: ValuationJudgments = { cyclicality: "low", predictability: "high", note: "Retail lending moves little from year to year. The bank has met its own guidance." };
// Scenarios 5 wide on a base of 15.6 (32%), a cross-check 10% away, samples 8% apart, 1.4 billion
// of market value: no factor adds a point to the 15 of base.
const BANK_MARGIN = computeMarginOfSafety({
  intrinsic: { bear: 12.27, base: 15.6, bull: 17.27 },
  crossCheckIntrinsic: 14,
  samples: BANK_RUN.samples,
  marketCap: BANK_PRICE * 100 * UNIT_SCALE.millions,
  judgments: BANK_JUDGMENTS,
});
const BANK_PRICED = applyMarginOfSafety(BANK_RESULT, BANK_MARGIN.percent);
const BANK_UPDATE_FACTS = {
  riskFree: { value: 3.5, asOf: "2026-09-08", source: "https://example.com/yield" },
  beta: { value: 1, kind: "company", asOf: "2026-09-08", source: "https://example.com/beta" },
  netDebt: null,
  sharesOutstanding: { value: 100, asOf: "2026-06-30", source: "https://example.com/bank-half-year" },
};

// The two below stand on one invented annual report, opened by the research.
const PLAIN_REPORT_PAGE: DataSource = {
  kind: "web",
  url: "https://ir.titoli-inventati.example/bilancio-2025",
  title: "Annual report 2025",
  asOf: "2026-03",
  blockId: null,
  verified: true,
};

type PlainCompany = {
  ticker: string;
  profile: ValuationProfile;
  profileReason: string;
  revenue: number;
  ebitda: number;
  freeCashFlow: number;
  netDebt: number;
  /** The provider's EV/EBITDA of the last years, oldest first; the years before have none. */
  evEbitda: number[];
};

/** Three identical fiscal years (EUR millions, 100 shares, no dividend): what sets the two
 *  analyses apart is their valuation, never a trend in the figures. */
function plainWebDataset(company: PlainCompany, createdAt: Date): FinancialDataset {
  const years = [2023, 2024, 2025];
  return {
    meta: {
      reportingCurrency: "EUR",
      units: "millions",
      latestPeriodLabel: "FY2025",
      fiscalYearEnd: "December",
      profile: company.profile,
      profileSource: "decider",
      profileReason: company.profileReason,
    },
    financials: years.map((fiscalYear) => ({
      fiscalYear,
      revenue: company.revenue,
      ebitda: company.ebitda,
      ebit: null,
      netIncome: null,
      eps: null,
      totalEquity: null,
      minorityInterest: null,
      totalDebt: null,
      cashAndEquivalents: null,
      netDebt: company.netDebt,
      sharesDiluted: 100,
      cfo: null,
      capex: null,
      depreciationAmortization: null,
      freeCashFlow: company.freeCashFlow,
      dividendsPerShare: null,
      ...NO_PROFILE_ROWS,
      sources: { ...emptyRowSources(), income: { ...PLAIN_REPORT_PAGE }, balance: { ...PLAIN_REPORT_PAGE }, cashFlow: { ...PLAIN_REPORT_PAGE } },
    })),
    multiples: years.slice(-company.evEbitda.length).map((fiscalYear, i) => ({
      fiscalYear,
      evEbitda: company.evEbitda[i],
      evSales: null,
      pe: null,
      pb: null,
      fcfYield: null,
      dividendYield: null,
      marketCap: null,
      enterpriseValue: company.evEbitda[i] * company.ebitda,
      source: { ...PLAIN_REPORT_PAGE },
    })),
    estimates: [],
    peers: [],
    datasetMeta: { ticker: company.ticker, createdAt: createdAt.toISOString(), origin: "web", pasteDatasetId: null, webDatasetId: null },
  };
}

// NVAL (Cormorano Nebbia): a DCF whose flows never grow, so each scenario is flow / 8% less 200
// of debt, over 100 shares: 48 → 4, 64 → 6, 80 → 8. The five valuations run from 4 to 9 on a
// median of 6 (83% apart): the code kept the numbers as an attempt, with no margin, and the buy
// price columns are empty.
const UNVALUABLE_COMPANY: PlainCompany = {
  ticker: TICKERS.unvaluable,
  profile: "operating",
  profileReason: "A maker of industrial components.",
  revenue: 500,
  ebitda: 100,
  freeCashFlow: 64,
  netDebt: 200,
  evEbitda: [9, 9, 9],
};
const attemptScenario = (intrinsic: number, enterpriseValue: number, probability: number) => ({
  fairValue: intrinsic,
  intrinsic,
  probability,
  bridge: { driver: "Enterprise value from the DCF", driverValue: enterpriseValue, driverYear: 2025, netDebt: 200, minorities: 0, shares: 100, intrinsicPerShare: intrinsic },
});
const flatDcf = (flow: number, enterpriseValue: number) => ({ flows: [flow, flow, flow, flow, flow], discountRate: 8, terminalGrowth: 0, enterpriseValue });
const UNVALUABLE_RESULT: DeepValueResult = {
  method: "DCF",
  sector: "Industrials",
  currency: "EUR",
  units: "millions",
  bull: attemptScenario(8, 1000, 0.25),
  base: attemptScenario(6, 800, 0.5),
  bear: attemptScenario(4, 600, 0.25),
  assumptions: { wacc: 8, roic: 9, terminalGrowth: 0 },
  crossCheck: {
    method: "EV/EBITDA",
    intrinsicPerShare: 7,
    reconciliation: "The multiple of its own history prices a recovery the flat cash flow does not show.",
    bridge: { driver: "EBITDA", driverValue: 100, driverYear: 2025, multiple: 9, netDebt: 200, minorities: 0, shares: 100 },
  },
  costOfCapital: GROUNDED_LEVERS.costOfCapital,
  dcf: { flowKind: "FCFF", perimeter: "group", firstYear: 2026, bull: flatDcf(80, 1000), base: flatDcf(64, 800), bear: flatDcf(48, 600) },
  // The flow over the rate, less the debt.
  sensitivity: {
    leverA: { name: "Free cash flow", values: [56, 64, 72] },
    leverB: { name: "WACC", values: [7, 8, 9] },
    intrinsicPerShare: [
      [6, 5, 4.22],
      [7.14, 6, 5.11],
      [8.29, 7, 6],
    ],
  },
  dividends: null,
};
const UNVALUABLE_RUN: RunFacts = {
  samples: [4, 5, 6, 7.5, 9].map((base) => ({ method: "DCF", bear: base - 2, base, bull: base + 2 })),
  failedGates: [],
  profile: "operating",
  unvaluable: ["samples_disagree"],
};

// DWEK (Ghiandaia Reti): a network with no regulated asset base in the dataset, on EV/EBITDA:
// (200 × 7 / 8 / 9 − 400) / 100 = 10 / 12 / 14. Its one doubt is that the multiple has two
// years of history: the samples are 7% apart, the DCF 4% away, no lens ran, and at 10 the
// price stands well out of the scenarios' noise.
const THIN_DATA_COMPANY: PlainCompany = {
  ticker: TICKERS.thinData,
  profile: "regulated",
  profileReason: "A water network whose tariff is set by the regulator.",
  revenue: 1000,
  ebitda: 200,
  freeCashFlow: 80,
  netDebt: 400,
  evEbitda: [7.8, 8],
};
const thinDataScenario = (multiple: number, intrinsic: number, probability: number) => ({
  fairValue: intrinsic,
  intrinsic,
  probability,
  bridge: { driver: "EBITDA", driverValue: 200, driverYear: 2025, multiple, netDebt: 400, minorities: 0, shares: 100, intrinsicPerShare: intrinsic },
});
const THIN_DATA_RESULT: DeepValueResult = {
  method: "EV/EBITDA",
  sector: "Utilities",
  currency: "EUR",
  units: "millions",
  bull: thinDataScenario(9, 14, 0.25),
  base: thinDataScenario(8, 12, 0.5),
  bear: thinDataScenario(7, 10, 0.25),
  assumptions: { wacc: 8, roic: 10, terminalGrowth: 1.5 },
  crossCheck: { method: "DCF", intrinsicPerShare: 12.5, reconciliation: "The DCF sits slightly above the multiple: the allowed return outlasts the plan." },
  costOfCapital: GROUNDED_LEVERS.costOfCapital,
  leverBasis: { kind: "judgment", anchorValue: null, roe: null, growth: null, note: "Two years of history are too few to anchor on." },
  sensitivity: {
    leverA: { name: "EV/EBITDA multiple", values: [7, 8, 9] },
    leverB: { name: "EBITDA 2025", values: [190, 200, 210] },
    intrinsicPerShare: [
      [9.3, 10, 10.7],
      [11.2, 12, 12.8],
      [13.1, 14, 14.9],
    ],
  },
  dividends: null,
};
const THIN_DATA_RUN: RunFacts = {
  samples: [11.6, 11.8, 12, 12.2, 12.4].map((base) => ({ method: "EV/EBITDA", bear: Number((base - 2).toFixed(1)), base, bull: Number((base + 2).toFixed(1)) })),
  failedGates: [],
  profile: "regulated",
  dataWeak: ["history_short"],
};
const THIN_DATA_PRICE = 10;
const THIN_DATA_JUDGMENTS: ValuationJudgments = { cyclicality: "medium", predictability: "medium", note: "The tariff is regulated, the volumes are not. The next review is not known yet." };
// Scenarios 4 wide on a base of 12 (33%) and 1 billion of market value: the 15 of base alone.
const THIN_DATA_MARGIN = computeMarginOfSafety({
  intrinsic: { bear: 10, base: 12, bull: 14 },
  crossCheckIntrinsic: 12.5,
  samples: THIN_DATA_RUN.samples,
  marketCap: THIN_DATA_PRICE * 100 * UNIT_SCALE.millions,
  judgments: THIN_DATA_JUDGMENTS,
});
const THIN_DATA_PRICED = applyMarginOfSafety(THIN_DATA_RESULT, THIN_DATA_MARGIN.percent);
const THIN_DATA_UPDATE_FACTS = { ...GROUNDED_UPDATE_FACTS, netDebt: { ...GROUNDED_UPDATE_FACTS.netDebt, value: 400 } };

// Analyst-panel analysis (ORNT, USD, DCF, MoS 25%): intrinsic 220/180/130 → buy targets.
const PANEL_RESULT: DeepValueResult = {
  method: "DCF",
  sector: "Industrials",
  currency: "USD",
  bull: { fairValue: 165 },
  base: { fairValue: 135 },
  bear: { fairValue: 97.5 },
};

// Older save of the same ticker — gives /analyses a history row and an evolution step.
// Wider than a phone: a seven-column table and an address with nowhere to break.
const WIDE_MARKDOWN = `| EV/EBITDA | FY2021 | FY2022 | FY2023 | FY2024 | FY2025 | Today (150.00) |
|---|---|---|---|---|---|---|
| Provider | 11.40x | 12.10x | 10.80x | 13.20x | 12.70x | 14.10x |

Source: https://example.com/${"investor_relations_".repeat(5)}report.pdf`;

const PANEL_OLDER_RESULT: DeepValueResult = {
  method: "DCF",
  sector: "Industrials",
  currency: "USD",
  bull: { fairValue: 150 },
  base: { fairValue: 120 },
  bear: { fairValue: 90 },
};

const AUTHZ_RESULT: DeepValueResult = {
  method: "P/B",
  sector: "Financials",
  currency: "EUR",
  bull: { fairValue: 2.4 },
  base: { fairValue: 2 },
  bear: { fairValue: 1.6 },
};

const USER_B_RESULT: DeepValueResult = {
  method: "EV/EBITDA",
  sector: "Consumer",
  currency: "USD",
  bull: { fairValue: 30 },
  base: { fairValue: 25 },
  bear: { fairValue: 18 },
};

// ─── Seed ──────────────────────────────────────────────────────────────────────

/**
 * Wipes and recreates every fixture row in the database at `url` (must be `file:`).
 * Returns the reference day the relative dates (snapshots, earnings) were computed from.
 */
export async function seedE2eDatabase(url: string = E2E_DB_URL): Promise<Date> {
  assertIsolatedDatabaseUrl(url, "seedE2eDatabase");
  const db = new PrismaClient({ adapter: new PrismaLibSql({ url }) });
  try {
    await wipeFixtureUsers(db);
    // Cost 4, not the app's 12: the hash is only ever compared by bcrypt.compare, which reads
    // the cost from the hash itself, and the suite seeds on every run.
    const passwordHash = await bcrypt.hash(E2E_PASSWORD, 4);
    const today = referenceDay();

    await db.user.create({ data: { id: USER_A.id, email: USER_A.email, passwordHash } });
    await db.user.create({ data: { id: USER_B.id, email: USER_B.email, passwordHash } });

    await seedDatasets(db, today);
    await seedAnalyses(db, today);
    await seedPositions(db);
    await seedWatchlist(db);
    await seedSnapshots(db, today);
    await db.earningsEstimate.create({
      data: {
        userId: USER_A.id,
        ticker: TICKERS.grounded,
        nextEarningsDate: daysFrom(today, EARNINGS_OFFSET_DAYS, 0),
        confidence: "confirmed",
        sourceUrl: "https://example.test/fenicottero-investor-relations",
        fetchedAt: daysFrom(today, -2),
      },
    });
    await db.advisorSession.create({
      data: {
        id: IDS.advisorSession,
        userId: USER_A.id,
        title: DECOY.advisorTitle,
        messages: {
          create: [
            { role: "user", content: `What do you think of [[${TICKERS.panel}]]? (ornitorinco)` },
            { role: "assistant", content: `The ${DECOY.advisorReply}: the analysis is still valid, watch the buy target.` },
          ],
        },
      },
    });
    return today;
  } finally {
    await db.$disconnect();
  }
}

/**
 * Deletes every row owned by the fixture users and by users auth.spec.ts registered, child
 * tables first — explicit deletes rather than relying on ON DELETE CASCADE, which SQLite only
 * enforces when the foreign_keys pragma is on for the connection.
 */
async function wipeFixtureUsers(db: PrismaClient): Promise<void> {
  const users = await db.user.findMany({
    where: { OR: [{ email: { in: [USER_A.email, USER_B.email] } }, { email: { startsWith: REGISTERED_EMAIL_PREFIX } }, { id: { in: [USER_A.id, USER_B.id] } }] },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);
  if (userIds.length === 0) return;
  const byUser = { where: { userId: { in: userIds } } };
  await db.advisorMessage.deleteMany({ where: { session: { userId: { in: userIds } } } });
  await db.advisorSession.deleteMany(byUser);
  await db.analysis.deleteMany(byUser);
  await db.financialDataset.deleteMany(byUser);
  await db.researchRun.deleteMany(byUser);
  await db.position.deleteMany(byUser);
  await db.portfolioSnapshot.deleteMany(byUser);
  await db.watchlistItem.deleteMany(byUser);
  await db.earningsEstimate.deleteMany(byUser);
  await db.user.deleteMany({ where: { id: { in: userIds } } });
}

async function seedDatasets(db: PrismaClient, today: Date): Promise<void> {
  // Two days back: inside the reuse window of /analyze, outside a one-day one.
  const groundedAt = daysFrom(today, -2);
  await db.financialDataset.create({
    data: {
      id: IDS.datasetGrounded,
      userId: USER_A.id,
      ticker: TICKERS.grounded,
      origin: "paste",
      currency: "EUR",
      units: "millions",
      coverageLabel: "FY2025",
      dataJson: JSON.stringify(groundedDataset(groundedAt)),
      blocksJson: JSON.stringify(GROUNDED_BLOCKS),
      warningsJson: "[]",
      createdAt: groundedAt,
    },
  });
  const orntAt = daysFrom(today, -3);
  await db.financialDataset.create({
    data: {
      id: IDS.datasetOrnt,
      userId: USER_A.id,
      ticker: TICKERS.panel,
      origin: "web",
      currency: "USD",
      units: "millions",
      coverageLabel: "FY2025",
      dataJson: JSON.stringify(orntWebDataset(orntAt)),
      blocksJson: null,
      warningsJson: JSON.stringify([{ code: "source_unverified", severity: "warn", fiscalYear: null, detail: ORNT_MULTIPLES_PAGE.url }]),
      researchJson: JSON.stringify(ORNT_RESEARCH),
      createdAt: orntAt,
    },
  });
  const nscaAt = daysFrom(today, -1);
  await db.financialDataset.create({
    data: {
      id: IDS.datasetCut,
      userId: USER_A.id,
      ticker: TICKERS.cut,
      origin: "web",
      currency: "USD",
      units: "millions",
      coverageLabel: "FY2025",
      dataJson: JSON.stringify(nscaWebDataset(nscaAt)),
      blocksJson: null,
      warningsJson: "[]",
      researchJson: JSON.stringify(ORNT_RESEARCH),
      createdAt: nscaAt,
    },
  });
  const caprAt = daysFrom(today, -2);
  await db.financialDataset.create({
    data: {
      id: IDS.datasetSkipped,
      userId: USER_A.id,
      ticker: TICKERS.skipped,
      origin: "web",
      currency: "USD",
      units: "millions",
      coverageLabel: "FY2025",
      dataJson: JSON.stringify(caprWebDataset(caprAt)),
      blocksJson: null,
      warningsJson: JSON.stringify([{ code: "research_part_skipped", severity: "info", fiscalYear: null, detail: "estimates" }]),
      researchJson: JSON.stringify(CAPR_RESEARCH),
      createdAt: caprAt,
    },
  });
  const bankAt = daysFrom(today, -2);
  await db.financialDataset.create({
    data: {
      id: IDS.datasetBank,
      userId: USER_A.id,
      ticker: TICKERS.bank,
      origin: "web",
      currency: "EUR",
      units: "millions",
      coverageLabel: "FY2025",
      dataJson: JSON.stringify(bankWebDataset(bankAt)),
      blocksJson: null,
      warningsJson: "[]",
      researchJson: JSON.stringify(BANK_RESEARCH),
      createdAt: bankAt,
    },
  });
  for (const [id, company] of [[IDS.datasetUnvaluable, UNVALUABLE_COMPANY], [IDS.datasetThinData, THIN_DATA_COMPANY]] as const) {
    const createdAt = daysFrom(today, -2);
    await db.financialDataset.create({
      data: {
        id,
        userId: USER_A.id,
        ticker: company.ticker,
        origin: "web",
        currency: "EUR",
        units: "millions",
        coverageLabel: "FY2025",
        dataJson: JSON.stringify(plainWebDataset(company, createdAt)),
        blocksJson: null,
        warningsJson: "[]",
        researchJson: JSON.stringify({ ...ORNT_RESEARCH, unverifiedSources: [] }),
        createdAt,
      },
    });
  }
  const userBAt = daysFrom(today, -1);
  await db.financialDataset.create({
    data: {
      id: IDS.datasetUserB,
      userId: USER_B.id,
      ticker: TICKERS.userB,
      origin: "paste",
      currency: "USD",
      units: "millions",
      coverageLabel: "FY2025",
      dataJson: JSON.stringify(userBDataset(userBAt)),
      blocksJson: "[]",
      warningsJson: "[]",
      createdAt: userBAt,
    },
  });
}

async function seedAnalyses(db: PrismaClient, today: Date): Promise<void> {
  // Every finished row says so explicitly (the column's default is "done" too): a row
  // written without it would pass for finished by accident.
  await db.analysis.create({
    data: {
      id: IDS.analysisGrounded,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.grounded,
      companyName: DECOY.groundedCompany,
      mosPercent: GROUNDED_MARGIN.percent,
      priceAtAnalysis: GROUNDED_PRICE,
      priceCurrency: "EUR",
      fairValueBull: GROUNDED_RESULT.bull.fairValue,
      fairValueBase: GROUNDED_RESULT.base.fairValue,
      fairValueBear: GROUNDED_RESULT.bear.fairValue,
      valuationMethod: GROUNDED_RESULT.method,
      datasetId: IDS.datasetGrounded,
      updateNotesMd: [
        "## Results after the dataset",
        "",
        `- Half-year revenue up 10% (${DECOY.groundedWebUpdate}) — [source](https://example.com/half-year)`,
        "",
        "## Cost of capital",
        "",
        `- Ten-year yield at 3.5% (${DECOY.groundedWebUpdate}) — [source](https://example.com/yield)`,
        "",
        "```json",
        JSON.stringify(GROUNDED_UPDATE_FACTS, null, 2),
        "```",
      ].join("\n"),
      reportMd: deepValueReportJsonLast(
        GROUNDED_RESULT,
        `## 1. Overview\n\nGrounded report ${DECOY.groundedReport}: regulated networks with a stable EBITDA path.\n\n## 2. Moat\n\nConcession-based moat.\n\n## 8. Summary\n\nBase case EV/EBITDA 8.0x on FY2025 EBITDA.`
      ),
      resultJson: JSON.stringify({
        ...sanitizeDeepValueResult(withComputedMargin({ ...GROUNDED_RESULT_COLUMN, ...GROUNDED_LEVERS, judgments: GROUNDED_JUDGMENTS })),
        marginOfSafety: GROUNDED_MARGIN,
        contract: VALUATION_CONTRACT,
        run: GROUNDED_RUN,
      }),
      reviewMd: `## Skeptic\n\n${DECOY.groundedSkepticCritique}: the tariff reset is not in the base case.`,
      reviewFairValueBull: GROUNDED_REVIEW_FINAL.bull.fairValue,
      reviewFairValueBase: GROUNDED_REVIEW_FINAL.base.fairValue,
      reviewFairValueBear: GROUNDED_REVIEW_FINAL.bear.fairValue,
      reviewValuationMethod: GROUNDED_REVIEW_FINAL.method,
      reviewBlindJson: JSON.stringify(withComputedMargin(GROUNDED_REVIEW_BLIND)),
      reviewResultJson: JSON.stringify(sanitizeDeepValueResult(withComputedMargin(GROUNDED_REVIEW_FINAL))),
      // A lens stopped at its critique: no numbers, no result, so the page offers
      // "Retry phase 3" and /analyses marks the card "Phase 3 pending".
      optimistCritiqueMd: `## Bull\n\n${DECOY.groundedOptimistCritique}: backlog supports growth.`,
      currency: "EUR",
      sector: GROUNDED_RESULT_COLUMN.sector,
      reportLanguage: "English",
      aiModel: "claude-opus-4-8",
      aiEffort: "high",
      aiThinking: true,
      createdAt: new Date("2026-09-15T09:30:00Z"),
    },
  });

  // The bank, without lenses: its page draws the profile's own checks and rows.
  await db.analysis.create({
    data: {
      id: IDS.analysisBank,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.bank,
      companyName: DECOY.bankCompany,
      mosPercent: BANK_MARGIN.percent,
      priceAtAnalysis: BANK_PRICE,
      priceCurrency: "EUR",
      fairValueBull: BANK_PRICED.bull.fairValue,
      fairValueBase: BANK_PRICED.base.fairValue,
      fairValueBear: BANK_PRICED.bear.fairValue,
      valuationMethod: BANK_RESULT.method,
      datasetId: IDS.datasetBank,
      updateNotesMd: ["## Cost of capital", "", "- Ten-year yield at 3.5% — [source](https://example.com/yield)", "", "```json", JSON.stringify(BANK_UPDATE_FACTS, null, 2), "```"].join("\n"),
      reportMd: deepValueReportJsonLast(BANK_PRICED, `## 1. Overview\n\n${DECOY.bankReport}: a commercial bank.\n\n## 10. Summary\n\nJustified P/B of 1.5x on the tangible book.`),
      resultJson: JSON.stringify({ ...sanitizeDeepValueResult({ ...BANK_PRICED, judgments: BANK_JUDGMENTS }), marginOfSafety: BANK_MARGIN, contract: VALUATION_CONTRACT, run: BANK_RUN }),
      currency: "EUR",
      sector: BANK_RESULT.sector,
      reportLanguage: "English",
      aiModel: "claude-opus-5-5",
      aiEffort: "high",
      aiThinking: true,
      createdAt: new Date("2026-09-10T10:00:00Z"),
    },
  });

  // As closeValuation leaves it: the numbers kept as an attempt, no margin, no buy price.
  await db.analysis.create({
    data: {
      id: IDS.analysisUnvaluable,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.unvaluable,
      companyName: DECOY.unvaluableCompany,
      mosPercent: 0,
      priceAtAnalysis: 8,
      priceCurrency: "EUR",
      valuationMethod: UNVALUABLE_RESULT.method,
      datasetId: IDS.datasetUnvaluable,
      reportMd: `${REPORT_START_MARKER}\n## 1. Overview\n\n${DECOY.unvaluableReport}: this analysis does not reach a value, because its valuations are too far apart.\n\n## 10. Summary\n\nA second year of orders would settle the cash flow the valuations disagree on.`,
      resultJson: JSON.stringify({ ...sanitizeDeepValueResult(UNVALUABLE_RESULT), contract: VALUATION_CONTRACT, run: UNVALUABLE_RUN }),
      currency: "EUR",
      sector: UNVALUABLE_RESULT.sector,
      reportLanguage: "English",
      aiModel: "claude-opus-5-5",
      aiEffort: "high",
      aiThinking: true,
      createdAt: new Date("2026-07-01T10:00:00Z"),
    },
  });

  await db.analysis.create({
    data: {
      id: IDS.analysisThinData,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.thinData,
      companyName: DECOY.thinDataCompany,
      mosPercent: THIN_DATA_MARGIN.percent,
      priceAtAnalysis: THIN_DATA_PRICE,
      priceCurrency: "EUR",
      fairValueBull: THIN_DATA_PRICED.bull.fairValue,
      fairValueBase: THIN_DATA_PRICED.base.fairValue,
      fairValueBear: THIN_DATA_PRICED.bear.fairValue,
      valuationMethod: THIN_DATA_RESULT.method,
      datasetId: IDS.datasetThinData,
      updateNotesMd: ["## Cost of capital", "", "- Ten-year yield at 3.5% — [source](https://example.com/yield)", "", "```json", JSON.stringify(THIN_DATA_UPDATE_FACTS, null, 2), "```"].join("\n"),
      reportMd: deepValueReportJsonLast(THIN_DATA_PRICED, `## 1. Overview\n\n${DECOY.thinDataReport}: a water network with a stable EBITDA.\n\n## 10. Summary\n\nBase case EV/EBITDA 8.0x on FY2025 EBITDA.`),
      resultJson: JSON.stringify({ ...sanitizeDeepValueResult({ ...THIN_DATA_PRICED, judgments: THIN_DATA_JUDGMENTS }), marginOfSafety: THIN_DATA_MARGIN, contract: VALUATION_CONTRACT, run: THIN_DATA_RUN }),
      currency: "EUR",
      sector: THIN_DATA_RESULT.sector,
      reportLanguage: "English",
      aiModel: "claude-opus-5-5",
      aiEffort: "high",
      aiThinking: true,
      createdAt: new Date("2026-07-02T10:00:00Z"),
    },
  });

  // Saved before datasets existed: its extract lives in groundingJson, rows without sources.
  await db.analysis.create({
    data: {
      id: IDS.analysisGroundingLegacy,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.grounded,
      companyName: DECOY.groundedCompany,
      mosPercent: 20,
      priceAtAnalysis: 10.4,
      priceCurrency: "EUR",
      fairValueBull: GROUNDED_RESULT.bull.fairValue,
      fairValueBase: GROUNDED_RESULT.base.fairValue,
      fairValueBear: GROUNDED_RESULT.bear.fairValue,
      valuationMethod: GROUNDED_RESULT.method,
      groundingJson: JSON.stringify({ blocks: GROUNDED_BLOCKS, extract: groundedExtractV1() }),
      // Saved before the JSON carried a dividend path: its dividend card falls back to a
      // trailing yield on the dataset's last DPS.
      reportMd: deepValueReportJsonLast(
        { ...GROUNDED_RESULT, dividends: undefined },
        `## 1. Overview\n\nGrounded report ${DECOY.groundingLegacyReport}, saved before datasets.`
      ),
      currency: "EUR",
      sector: GROUNDED_RESULT_COLUMN.sector,
      reportLanguage: "English",
      createdAt: new Date("2026-08-01T09:00:00Z"),
    },
  });

  await db.analysis.create({
    data: {
      id: IDS.analysisPanelOlder,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.panel,
      companyName: DECOY.panelCompany,
      mosPercent: 25,
      priceAtAnalysis: 128,
      priceCurrency: "USD",
      fairValueBull: PANEL_OLDER_RESULT.bull.fairValue,
      fairValueBase: PANEL_OLDER_RESULT.base.fairValue,
      fairValueBear: PANEL_OLDER_RESULT.bear.fairValue,
      valuationMethod: PANEL_OLDER_RESULT.method,
      // The column every list verdict reads its currency from: a row without it gets no
      // verdict, no exit signal and no digest verdict (a quote is weighed only against values
      // in its own currency, lib/report/latest-analysis.ts).
      currency: PANEL_OLDER_RESULT.currency,
      // Grounded on A's web dataset: its detail page shows the dataset's tables with web chips.
      datasetId: IDS.datasetOrnt,
      reportMd: deepValueReport(PANEL_OLDER_RESULT, `## 1. Overview\n\nOlder ${DECOY.panelReport} save.`),
      createdAt: new Date("2026-06-10T08:00:00Z"),
    },
  });

  await db.analysis.create({
    data: {
      id: IDS.analysisPanel,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.panel,
      companyName: DECOY.panelCompany,
      mosPercent: 25,
      priceAtAnalysis: 142,
      priceCurrency: "USD",
      fairValueBull: PANEL_RESULT.bull.fairValue,
      fairValueBase: PANEL_RESULT.base.fairValue,
      fairValueBear: PANEL_RESULT.bear.fairValue,
      valuationMethod: PANEL_RESULT.method,
      // Old format in the report (JSON on top, no resultJson), the column as any new save.
      currency: PANEL_RESULT.currency,
      reportMd: deepValueReport(PANEL_RESULT, `## 1. Overview\n\nQuick-mode report ${DECOY.panelReport}.\n\n${WIDE_MARKDOWN}\n\n## 8. Summary\n\nDCF with a 9% WACC.`),
      // All three analyst lenses filled — the same MoS-adjusted unit as fairValue*.
      reviewMd: `## Skeptic\n\n${DECOY.skepticCritique}: margins are peak-cycle.`,
      reviewFairValueBull: 112.5,
      reviewFairValueBase: 90,
      reviewFairValueBear: 60,
      reviewValuationMethod: "DCF",
      optimistCritiqueMd: `## Bull\n\n${DECOY.optimistCritique}: backlog supports growth.`,
      optimistFairValueBull: 142.5,
      optimistFairValueBase: 120,
      optimistFairValueBear: 90,
      optimistValuationMethod: "DCF",
      qualityCritiqueMd: `## Quality\n\n${DECOY.qualityCritique}: ROIC above WACC for a decade.`,
      qualityFairValueBull: 127.5,
      qualityFairValueBase: 105,
      qualityFairValueBear: 75,
      qualityValuationMethod: "DCF",
      createdAt: new Date("2026-09-20T14:00:00Z"),
    },
  });

  // Old format: no JSON block, no fair values, no grounding — the detail page must fall back
  // to the plain report body instead of crashing.
  await db.analysis.create({
    data: {
      id: IDS.analysisLegacy,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.legacy,
      companyName: DECOY.legacyCompany,
      mosPercent: 0,
      reportMd: `# Legacy analysis\n\nThis is the ${DECOY.legacyReport} body, saved before the Deep Value JSON block existed.\n\n- Revenue grew 4%\n- Debt is stable`,
      createdAt: new Date("2025-11-02T10:00:00Z"),
    },
  });

  await db.analysis.create({
    data: {
      id: IDS.analysisAuthz,
      userId: USER_A.id,
      runStatus: "done",
      ticker: TICKERS.authz,
      companyName: DECOY.authzCompany,
      mosPercent: 20,
      fairValueBull: AUTHZ_RESULT.bull.fairValue,
      fairValueBase: AUTHZ_RESULT.base.fairValue,
      fairValueBear: AUTHZ_RESULT.bear.fairValue,
      valuationMethod: AUTHZ_RESULT.method,
      currency: AUTHZ_RESULT.currency,
      reportMd: deepValueReport(AUTHZ_RESULT, "## 1. Overview\n\nSacrificial record for the authorization spec."),
      createdAt: new Date("2026-08-01T10:00:00Z"),
    },
  });

  await db.analysis.create({
    data: {
      id: IDS.analysisUserB,
      userId: USER_B.id,
      runStatus: "done",
      ticker: TICKERS.userB,
      companyName: DECOY.userBCompany,
      mosPercent: 20,
      fairValueBull: USER_B_RESULT.bull.fairValue,
      fairValueBase: USER_B_RESULT.base.fairValue,
      fairValueBear: USER_B_RESULT.bear.fairValue,
      valuationMethod: USER_B_RESULT.method,
      currency: USER_B_RESULT.currency,
      reportMd: deepValueReport(USER_B_RESULT, "## 1. Overview\n\nUser B's only analysis (quokka)."),
      createdAt: new Date("2026-09-01T10:00:00Z"),
    },
  });
  // Two NSCA runs that have not finished, dated against the visual's fixed clock
  // (referenceDay() + 12h): one cut 30 minutes before it in its valuation (failed, within
  // the hour: Retry resumes from the valuation), one started 2 minutes before it, still in
  // its web update (in progress, no Retry).
  const reference = new Date(today.getTime() + 12 * 60 * 60 * 1000);
  const cutAt = new Date(reference.getTime() - 30 * 60 * 1000);
  const liveAt = new Date(reference.getTime() - 2 * 60 * 1000);
  await db.analysis.create({
    data: {
      id: IDS.analysisCut,
      userId: USER_A.id,
      ticker: TICKERS.cut,
      companyName: DECOY.cutCompany,
      mosPercent: 25,
      datasetId: IDS.datasetCut,
      reportMd: "",
      updateNotesMd: `## Results after the dataset\n\n- Quarter revenue flat (${DECOY.cutWebUpdate}) — [source](https://example.com/quarter)`,
      runStatus: "failed",
      runPhase: "valuation",
      runError: "The valuation stopped before the end (e2e)",
      runStartedAt: null,
      createdAt: cutAt,
    },
  });
  await db.analysis.create({
    data: {
      id: IDS.analysisLive,
      userId: USER_A.id,
      ticker: TICKERS.cut,
      companyName: DECOY.cutCompany,
      mosPercent: 25,
      datasetId: IDS.datasetCut,
      reportMd: "",
      runStatus: "running",
      runPhase: "update",
      runStartedAt: liveAt,
      createdAt: liveAt,
    },
  });
}

async function seedPositions(db: PrismaClient): Promise<void> {
  await db.position.createMany({
    data: [
      // Two open lots of the grounded ticker (aggregated row, WAC), taxed at 26%.
      { id: IDS.positionGroundedLot1, userId: USER_A.id, ticker: TICKERS.grounded, companyName: DECOY.groundedCompany, purchasePrice: 10.5, shares: 100, currency: "EUR", purchasedAt: new Date("2025-03-10T00:00:00Z"), notes: DECOY.positionNote, capitalGainsTaxRate: 26, createdAt: new Date("2025-03-10T10:00:00Z") },
      { id: IDS.positionGroundedLot2, userId: USER_A.id, ticker: TICKERS.grounded, companyName: DECOY.groundedCompany, purchasePrice: 11.2, shares: 50, currency: "EUR", purchasedAt: new Date("2025-09-01T00:00:00Z"), capitalGainsTaxRate: 26, createdAt: new Date("2025-09-01T10:00:00Z") },
      // Open USD lot without a tax rate (exercises the stubbed FX conversion).
      { id: IDS.positionPanelOpen, userId: USER_A.id, ticker: TICKERS.panel, companyName: DECOY.panelCompany, purchasePrice: 140, shares: 20, currency: "USD", purchasedAt: new Date("2025-06-15T00:00:00Z"), createdAt: new Date("2025-06-15T10:00:00Z") },
      // Closed lots: one realized loss (USD), one realized gain (EUR, taxed).
      { id: IDS.positionPanelClosed, userId: USER_A.id, ticker: TICKERS.panel, companyName: DECOY.panelCompany, purchasePrice: 150, shares: 5, currency: "USD", purchasedAt: new Date("2025-01-20T00:00:00Z"), closedAt: new Date("2026-07-01T00:00:00Z"), sellPrice: 130, realizedRecorded: true, createdAt: new Date("2025-01-20T10:00:00Z") },
      { id: IDS.positionLegacyClosed, userId: USER_A.id, ticker: TICKERS.legacy, companyName: DECOY.closedPositionCompany, purchasePrice: 4, shares: 200, currency: "EUR", purchasedAt: new Date("2024-05-02T00:00:00Z"), closedAt: new Date("2026-08-20T00:00:00Z"), sellPrice: 4.8, capitalGainsTaxRate: 26, realizedRecorded: true, createdAt: new Date("2024-05-02T10:00:00Z") },
      // Sacrificial lot for the authorization spec.
      { id: IDS.positionAuthz, userId: USER_A.id, ticker: TICKERS.authz, companyName: DECOY.authzCompany, purchasePrice: 1, shares: 10, currency: "EUR", purchasedAt: new Date("2026-01-05T00:00:00Z"), createdAt: new Date("2026-01-05T10:00:00Z") },
      { id: IDS.positionUserB, userId: USER_B.id, ticker: TICKERS.userB, companyName: DECOY.userBCompany, purchasePrice: 18, shares: 10, currency: "USD", purchasedAt: new Date("2026-02-01T00:00:00Z"), createdAt: new Date("2026-02-01T10:00:00Z") },
    ],
  });
}

async function seedWatchlist(db: PrismaClient): Promise<void> {
  // mosPercent is a column no code reads any more (2026-12-25). The analysed tickers with
  // 10% have another margin in their analysis: a reader left on it would show 10 for 20 and 25.
  await db.watchlistItem.createMany({
    data: [
      { userId: USER_A.id, ticker: TICKERS.grounded, companyName: DECOY.groundedCompany, mosPercent: 0.1, notes: DECOY.watchlistNote, addedAt: new Date("2026-09-16T08:00:00Z") },
      { userId: USER_A.id, ticker: TICKERS.panel, companyName: DECOY.panelCompany, mosPercent: 0.1, addedAt: new Date("2026-09-21T08:00:00Z") },
      { userId: USER_A.id, ticker: TICKERS.watchOnly, companyName: DECOY.watchlistOnlyCompany, mosPercent: 0.3, addedAt: new Date("2026-09-25T08:00:00Z") },
      // Only unfinished runs on this ticker: the watchlist shows it with no verdict.
      { userId: USER_A.id, ticker: TICKERS.cut, companyName: DECOY.cutCompany, mosPercent: 0.25, addedAt: new Date("2026-09-27T08:00:00Z") },
      // Its latest analysis could not value it.
      { userId: USER_A.id, ticker: TICKERS.unvaluable, companyName: DECOY.unvaluableCompany, mosPercent: 0.25, addedAt: new Date("2026-09-28T08:00:00Z") },
    ],
  });
}

/** Six snapshots: five inside the snapshot route's 90-day window and one 120 days back; two
 *  dividend days (the old one only the dividends route counts), one sale day. */
async function seedSnapshots(db: PrismaClient, today: Date): Promise<void> {
  // The dividends route sums entries[].dividendPaidEur (attributable to a ticker), never the
  // day aggregate, so each dividend day carries the entry that paid it. The first point sits
  // outside the snapshot route's 90-day window: the total (47.50) proves it is still counted.
  const orntDividendEntry: SnapshotEntry = {
    positionId: IDS.positionPanelOpen,
    ticker: TICKERS.panel,
    currency: "USD",
    shares: 20,
    purchasePrice: 140,
    currentPrice: 150,
    fxRate: 1.08,
    valueEur: 2777.78,
    costEur: 2592.59,
    dividendPaidEur: 7.5,
  };
  const groundedDividendEntry: SnapshotEntry = {
    positionId: IDS.positionGroundedLot1,
    ticker: TICKERS.grounded,
    currency: "EUR",
    shares: 100,
    purchasePrice: 10.5,
    currentPrice: 11.4,
    fxRate: 1,
    valueEur: 1140,
    costEur: 1050,
    dividendPaidEur: 40,
  };
  const points: { totalEur: number; costEur: number; dividendsEur: number; realizedEur: number; entries: SnapshotEntry[] }[] = [
    { totalEur: 3500, costEur: 3530, dividendsEur: 7.5, realizedEur: 0, entries: [orntDividendEntry] },
    { totalEur: 3610, costEur: 3530, dividendsEur: 0, realizedEur: 0, entries: [] },
    { totalEur: 3655, costEur: 3530, dividendsEur: 40, realizedEur: 0, entries: [groundedDividendEntry] },
    { totalEur: 3590, costEur: 3530, dividendsEur: 0, realizedEur: 0, entries: [] },
    { totalEur: 3720, costEur: 3530, dividendsEur: 0, realizedEur: 160, entries: [] },
    { totalEur: 3770, costEur: 3530, dividendsEur: 0, realizedEur: 0, entries: [] },
  ];
  await db.portfolioSnapshot.createMany({
    data: SNAPSHOT_OFFSETS.map((offset, i) => {
      const p = points[i];
      const data: SnapshotData = { dividendsEur: p.dividendsEur, entries: p.entries, realizedEur: p.realizedEur, realizedEntries: [] };
      return { userId: USER_A.id, takenAt: daysFrom(today, offset, 20), totalEur: p.totalEur, costEur: p.costEur, data: JSON.stringify(data) };
    }),
  });
}

// CLI entry point (`npm run seed:e2e`). tsx runs this file as CommonJS (no "type": "module"
// in package.json), so `require.main === module` tells a direct run from an import.
if (require.main === module) {
  seedE2eDatabase()
    .then((today) => {
      console.log(`[seed-e2e] seeded ${E2E_DB_URL} (reference day ${today.toISOString().slice(0, 10)})`);
    })
    .catch((err) => {
      console.error("[seed-e2e] failed:", err);
      process.exit(1);
    });
}
