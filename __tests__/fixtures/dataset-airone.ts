// The bank of the prompt golden: an invented company, round figures, nothing real, the same as the
// e2e seed's Banca Airone (scripts/seed-e2e.ts). A web dataset with a bank's own rows and none of
// an industrial company's: no EBITDA, debt, capex or free cash flow.
import type { DataSource, FinancialDataset } from "@/types/dataset";
import { makeFinancialsRow, makeMultiplesRow } from "../grounding-test-helpers";

const RESULTS_PAGE: DataSource = {
  kind: "web",
  url: "https://ir.bancaairone.example/risultati-2025",
  title: "FY2025 results",
  asOf: "2026-02",
  blockId: null,
  verified: true,
};
const YEARS = [2023, 2024, 2025];

export const DATASET_AIRONE: FinancialDataset = {
  meta: {
    reportingCurrency: "EUR",
    units: "millions",
    latestPeriodLabel: "FY2025",
    fiscalYearEnd: "December",
    profile: "financial",
    profileSource: "decider",
    profileReason: "A commercial bank that lends its customers' deposits.",
  },
  financials: YEARS.map((fiscalYear, i) =>
    makeFinancialsRow({
      fiscalYear,
      revenue: [560, 600, 640][i],
      netIncome: [100, 110, 125][i],
      eps: [1, 1.1, 1.25][i],
      totalEquity: [1000, 1060, 1120][i],
      sharesDiluted: 100,
      dividendsPerShare: [0.4, 0.45, 0.5][i],
      sharesOutstanding: 100,
      tangibleBookValue: [900, 950, 1060][i],
      rote: [9, 11, 13][i],
      cet1Ratio: [14.5, 15, 15.2][i],
      costIncome: [52, 50, 48.5][i],
      costOfRisk: [0.6, 0.5, 0.45][i],
      netInterestIncome: [300, 330, 350][i],
      sources: { income: RESULTS_PAGE, balance: RESULTS_PAGE, cashFlow: null, mixed: { income: false, balance: false, cashFlow: false } },
    })
  ),
  multiples: YEARS.map((fiscalYear, i) => makeMultiplesRow({ fiscalYear, pe: [9.5, 10.5, 11.2][i], pb: [0.95, 1.1, 1.25][i], source: RESULTS_PAGE })),
  estimates: [],
  peers: [],
  datasetMeta: { ticker: "AIRN.MI", createdAt: "2026-11-02T09:00:00.000Z", origin: "web", pasteDatasetId: null, webDatasetId: null },
};
