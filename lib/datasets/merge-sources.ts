// Merges two financial datasets of one ticker — the user's paste (primary) and the web
// research (secondary) — into one, deterministically and on the server only
// (POST /api/datasets with origin "merged"). Pure, no server-only.
//
// Why on the server (2026-10-30): the merged dataset's anchors, warnings and `verified` flags
// are computed in one place, from two rows the server read itself, so the browser never
// sends an extract it assembled.
//
// The rule is per STATEMENT × fiscal year, never per field: when the paste has any figure of
// a statement in a year (the rows of PROFILE_FIELDS apart), that whole statement comes from the paste, with the paste's source,
// and the web's figures for it are dropped (each named in a `value_ignored_secondary` info
// warning, a divergence above 1% in a `value_conflict`). A statement the paste lacks comes
// whole from the web, with the web's source. One statement therefore never mixes the two
// origins, but for the rows of PROFILE_FIELDS (2026-12-25): a pasted balance sheet of a bank has
// no CET1, and dropping the web's would take away what the bank is valued on. Each of
// those comes from the paste when it has it, else from the web, whoever the statement belongs to
// (a pasted table of a bank's ratios keeps the web's income statement), and the chip then says "+1".
//
// Units and currency: different known units are rescaled to the primary's (monetary values
// and shares; per-share values, ratios and percentages do not scale); a different currency,
// or an unknown unit on either side, is no merge at all — the primary comes back alone, with
// a warning, because a figure in the wrong currency or scale corrupts every ratio silently.
//
// Warnings: the merge's own (above), plus the secondary's that still describe the merged rows
// (secondaryWarningsKept): the route stores both with the merged dataset.
import type {
  FiscalYearFinancials,
  FiscalYearMultiples,
  ForwardEstimate,
  GroundingMeta,
  PeerMultiples,
  ProfileSource,
} from "@/types/grounding";
import { PROFILE_FIELDS, STATEMENT_FIELD_KIND, type DataSource, type DatasetMeta, type FinancialDataset, type FinancialField, type StatementKind } from "@/types/dataset";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import { DATASET_WARNING_DETAIL_MAX } from "@/lib/datasets/parse";
import { sameCurrency } from "@/lib/grounding/currency";
import { periodEndKey } from "@/lib/grounding/merge";
import { UNIT_SCALE } from "@/lib/report/units";
import { normalizeTicker } from "@/lib/ticker";

const VALUE_CONFLICT_TOLERANCE = 0.01;

type Units = NonNullable<GroundingMeta["units"]>;

// The fields on the units scale. Everything else is per share (eps, dividendsPerShare), a
// multiple or a percentage, and keeps its value across scales.
const MONETARY_FINANCIAL_FIELDS: readonly FinancialField[] = [
  "revenue",
  "ebitda",
  "ebit",
  "netIncome",
  "totalEquity",
  "minorityInterest",
  "totalDebt",
  "cashAndEquivalents",
  "netDebt",
  "sharesDiluted", // shares sit on the same scale as money (types/grounding.ts, UNIT NOTE)
  "cfo",
  "capex",
  "depreciationAmortization",
  "freeCashFlow",
  "sharesOutstanding",
  "tangibleBookValue",
  "netInterestIncome",
  "regulatedAssetBase",
];
const FILLED_FIELDS: readonly FinancialField[] = PROFILE_FIELDS;
const MONETARY_MULTIPLE_FIELDS = ["marketCap", "enterpriseValue"] as const;
const MONETARY_ESTIMATE_FIELDS = ["revenue", "ebitda", "ebit", "netIncome"] as const;

const FINANCIAL_FIELDS = Object.keys(STATEMENT_FIELD_KIND) as FinancialField[];
const STATEMENTS: StatementKind[] = ["income", "balance", "cashFlow"];

/** Whether the row has any figure of that statement but the profile's own rows. */
function hasStatement(row: FiscalYearFinancials, statement: StatementKind): boolean {
  return FINANCIAL_FIELDS.some((field) => STATEMENT_FIELD_KIND[field] === statement && !FILLED_FIELDS.includes(field) && row[field] != null);
}

export type MergeDatasetIds = { pasteDatasetId: string | null; webDatasetId: string | null };

/** Rounded to 15 significant digits: a factor such as 0.001 leaves float noise in the stored
 *  figure and in the conflict details (7342 × 0.001 = 7.3420000000000005), and no reported
 *  figure has that many digits, so the rounding changes nothing else. */
function scaled(value: number | null, factor: number): number | null {
  return value == null || factor === 1 ? value : Number((value * factor).toPrecision(15));
}

/** Deep copies, so the merged dataset never shares a row or a source with its inputs. */
function copyFinancials(row: FiscalYearFinancials): FiscalYearFinancials {
  return {
    ...row,
    sources: {
      income: row.sources.income && { ...row.sources.income },
      balance: row.sources.balance && { ...row.sources.balance },
      cashFlow: row.sources.cashFlow && { ...row.sources.cashFlow },
      mixed: { ...row.sources.mixed },
    },
  };
}

function copySourced<Row extends { source: FiscalYearMultiples["source"] }>(row: Row): Row {
  return { ...row, source: row.source && { ...row.source } };
}

/** The secondary dataset on the primary's unit scale. */
function rescale(dataset: FinancialDataset, factor: number): FinancialDataset {
  const multiplesRow = (row: FiscalYearMultiples): FiscalYearMultiples => {
    const out = copySourced(row);
    for (const field of MONETARY_MULTIPLE_FIELDS) out[field] = scaled(row[field], factor);
    return out;
  };
  return {
    ...dataset,
    financials: dataset.financials.map((row) => {
      const out = copyFinancials(row);
      for (const field of MONETARY_FINANCIAL_FIELDS) out[field] = scaled(row[field], factor);
      return out;
    }),
    multiples: dataset.multiples.map(multiplesRow),
    estimates: dataset.estimates.map((row) => {
      const out = copySourced(row);
      for (const field of MONETARY_ESTIMATE_FIELDS) out[field] = scaled(row[field], factor);
      return out;
    }),
    peers: dataset.peers.map((peer) => ({ ...peer, multiples: peer.multiples.map(multiplesRow) })),
  };
}

/** One fiscal year's financials: per statement, from the primary when it has any figure every
 *  company reports, else from the secondary. The profile's rows never decide whose statement it
 *  is (a pasted table of a bank's ratios would throw away the whole income statement of the
 *  web): each comes from the primary when it has it, else from the secondary. */
function mergeFinancialsYear(
  primary: FiscalYearFinancials,
  secondary: FiscalYearFinancials,
  labels: { primary: string; secondary: string },
  warnings: ReconciliationWarning[]
): FiscalYearFinancials {
  const out = copyFinancials(primary);
  const year = primary.fiscalYear;
  for (const statement of STATEMENTS) {
    const fields = FINANCIAL_FIELDS.filter((field) => STATEMENT_FIELD_KIND[field] === statement);
    const isFromSecondary = !hasStatement(primary, statement) && (hasStatement(secondary, statement) || fields.every((field) => primary[field] == null));
    if (isFromSecondary) {
      out.sources[statement] = secondary.sources[statement] && { ...secondary.sources[statement]! };
      out.sources.mixed[statement] = secondary.sources.mixed[statement] || fields.some((field) => primary[field] != null);
      for (const field of fields) out[field] = primary[field] ?? secondary[field];
    }
    for (const field of fields) {
      const kept = primary[field];
      const other = secondary[field];
      if (other == null || (kept == null && isFromSecondary)) continue;
      if (kept == null && FILLED_FIELDS.includes(field)) {
        out[field] = other;
        out.sources.mixed[statement] = true;
      } else if (kept == null) {
        warnings.push({ code: "value_ignored_secondary", severity: "info", fiscalYear: year, detail: `${field} FY${year}` });
      } else if (Math.abs(kept - other) / (Math.abs(kept) || 1) > VALUE_CONFLICT_TOLERANCE) {
        warnings.push({ code: "value_conflict", severity: "warn", fiscalYear: year, detail: `${field}: ${kept} (${labels.primary}) vs ${other} (${labels.secondary})` });
      }
    }
  }
  return out;
}

/** Rows keyed by fiscal year: the primary's row when it has the year, else the secondary's. */
function unionByYear<Row extends { fiscalYear: number }>(primary: Row[], secondary: Row[], copy: (row: Row) => Row): Row[] {
  const byYear = new Map<number, Row>();
  for (const row of secondary) byYear.set(row.fiscalYear, copy(row));
  for (const row of primary) byYear.set(row.fiscalYear, copy(row));
  return [...byYear.values()].sort((a, b) => a.fiscalYear - b.fiscalYear);
}

function mergePeers(primary: PeerMultiples[], secondary: PeerMultiples[]): PeerMultiples[] {
  const byTicker = new Map<string, { primary?: PeerMultiples; secondary?: PeerMultiples }>();
  for (const peer of primary) byTicker.set(normalizeTicker(peer.ticker), { ...byTicker.get(normalizeTicker(peer.ticker)), primary: peer });
  for (const peer of secondary) {
    const key = normalizeTicker(peer.ticker);
    byTicker.set(key, { ...byTicker.get(key), secondary: peer });
  }
  return [...byTicker.entries()].map(([ticker, { primary: p, secondary: s }]) => ({
    ticker,
    companyName: p?.companyName ?? s?.companyName ?? null,
    multiples: unionByYear(p?.multiples ?? [], s?.multiples ?? [], copySourced),
  }));
}

/** The later of two coverage labels ("FY2025" vs "H1 2026"); the primary's on a tie or when
 *  either cannot be ordered. */
function laterPeriodLabel(primary: string | null, secondary: string | null): string | null {
  if (primary == null || secondary == null) return primary ?? secondary;
  const p = periodEndKey(primary);
  const s = periodEndKey(secondary);
  return p != null && s != null && s > p ? secondary : primary;
}

/** Every source a dataset's rows cite. */
function citedSources(dataset: FinancialDataset): DataSource[] {
  return [
    ...dataset.financials.flatMap((row) => [row.sources.income, row.sources.balance, row.sources.cashFlow]),
    ...dataset.multiples.map((row) => row.source),
    ...dataset.estimates.map((row) => row.source),
    ...dataset.peers.flatMap((peer) => peer.multiples.map((row) => row.source)),
  ].filter((source): source is DataSource => source != null);
}

/** The unverified web URLs behind a profile's row the merge took from the secondary into a
 *  statement of the primary: the merged row cites the primary's source alone. */
function filledFromUnverified(primary: FinancialDataset, merged: FinancialDataset, secondary: FinancialDataset, quoteYears: ReadonlySet<number | null>): string[] {
  const rowOf = (dataset: FinancialDataset, year: number) => dataset.financials.find((row) => row.fiscalYear === year);
  return merged.financials.flatMap((row) => {
    const own = rowOf(primary, row.fiscalYear);
    const other = rowOf(secondary, row.fiscalYear);
    if (!own || !other) return [];
    return FILLED_FIELDS.flatMap((field) => {
      // That count is the quote's, not the page's the statement cites.
      if (field === "sharesOutstanding" && quoteYears.has(row.fiscalYear)) return [];
      const source = other.sources[STATEMENT_FIELD_KIND[field]];
      return own[field] == null && row[field] != null && source?.kind === "web" && !source.verified && source.url ? [source.url] : [];
    });
  });
}

/** The years a derived-figure warning names (researchToDataset writes a comma-separated list)
 *  that the merged row still owes to the secondary: the primary does not have that
 *  statement that year (hasStatement), and the merged row still carries the figure. */
function derivedYearsKept(
  code: "ebitda_derived" | "fcf_derived",
  primary: FinancialDataset,
  merged: FinancialDataset,
  secondaryWarnings: readonly ReconciliationWarning[]
): number[] {
  const statement = code === "ebitda_derived" ? "income" : "cashFlow";
  const primaryYears = new Set(primary.financials.filter((row) => hasStatement(row, statement)).map((row) => row.fiscalYear));
  const derivedYears = new Set(secondaryWarnings.filter((w) => w.code === code).flatMap((w) => w.detail.split(",").map((year) => Number(year.trim()))));
  return merged.financials
    .filter((row) => derivedYears.has(row.fiscalYear) && !primaryYears.has(row.fiscalYear) && (code === "ebitda_derived" ? row.ebitda : row.freeCashFlow) != null)
    .map((row) => row.fiscalYear);
}

/**
 * The secondary's warnings that still describe the merged dataset (2026-10-30: a merged
 * dataset without them handed stage 2 an EBITDA computed in code, or a figure from a page the
 * research never opened, with nothing saying so):
 * - `ebitda_derived`, for the years it names whose income statement came from the secondary
 *   (the primary has none that year, hasStatement) and still carries an EBITDA;
 * - `fcf_derived`, the same for the years whose cash-flow statement came from the secondary
 *   and still carries a free cash flow;
 * - `shares_from_quote`, when the year it names still has the secondary's count;
 * - `source_unverified`, one per unverified web URL a merged row still cites or was filled
 *   from, recomputed from the merged rows: a URL whose rows the primary replaced is gone.
 * The secondary's `source_unknown_id` and `value_conflict` are not carried: neither says
 * which statement it belongs to, so neither can be matched to what the merge kept. Also
 * returns the unverified URLs, the merged row's ResearchMeta.unverifiedSources.
 */
export function secondaryWarningsKept(
  primary: FinancialDataset,
  merged: FinancialDataset,
  secondary: FinancialDataset,
  secondaryWarnings: readonly ReconciliationWarning[]
): { warnings: ReconciliationWarning[]; unverifiedUrls: string[] } {
  const quoteYears = new Set(secondaryWarnings.filter((w) => w.code === "shares_from_quote").map((w) => w.fiscalYear));
  const cited = citedSources(merged).flatMap((source) => (source.kind === "web" && !source.verified && source.url ? [source.url] : []));
  const unverifiedUrls = [...new Set([...cited, ...filledFromUnverified(primary, merged, secondary, quoteYears)])];
  const warnings: ReconciliationWarning[] = unverifiedUrls.map((url) => ({
    code: "source_unverified",
    severity: "warn",
    fiscalYear: null,
    detail: url.slice(0, DATASET_WARNING_DETAIL_MAX),
  }));
  for (const code of ["ebitda_derived", "fcf_derived"] as const) {
    const keptYears = derivedYearsKept(code, primary, merged, secondaryWarnings);
    if (keptYears.length > 0) warnings.push({ code, severity: "info", fiscalYear: null, detail: keptYears.join(", ") });
  }
  const countOf = (dataset: FinancialDataset, year: number | null) => dataset.financials.find((row) => row.fiscalYear === year)?.sharesOutstanding ?? null;
  const isCountKept = (w: ReconciliationWarning) => countOf(primary, w.fiscalYear) == null && countOf(merged, w.fiscalYear) != null;
  warnings.push(...secondaryWarnings.filter((w) => w.code === "shares_from_quote" && isCountKept(w)));
  return { warnings, unverifiedUrls };
}

const PROFILE_RANK: Record<ProfileSource, number> = { default: 0, decider: 1, user: 2 };

/** Whose profile the merged dataset keeps: the user's own choice over the classifier's answer,
 *  that over none; between two choices of the user the later dataset's, otherwise the primary's.
 *  The primary's alone would drop a choice made on the other one, or a decided profile for an
 *  undecided one. */
function mergedProfile(primary: FinancialDataset, secondary: FinancialDataset): Pick<GroundingMeta, "profile" | "profileSource" | "profileReason"> {
  const rank = (d: FinancialDataset) => PROFILE_RANK[d.meta.profileSource ?? "default"];
  const isTie = rank(primary) === rank(secondary);
  const secondaryWins = isTie ? rank(primary) === PROFILE_RANK.user && secondary.datasetMeta.createdAt > primary.datasetMeta.createdAt : rank(secondary) > rank(primary);
  const { profile, profileSource, profileReason } = (secondaryWins ? secondary : primary).meta;
  return { profile, profileSource, profileReason };
}

/**
 * Merges `secondary` into `primary` (the paste first, the web second). Returns the
 * merged dataset, its `datasetMeta` marked "merged" with the two ids, and the merge's own
 * warnings (`value_ignored_secondary`, `value_conflict`, `meta_currency_conflict`,
 * `meta_units_conflict`). The store writes `datasetMeta` again from the same ids on save.
 */
export function mergeDatasets(
  primary: FinancialDataset,
  secondary: FinancialDataset,
  ids: MergeDatasetIds = { pasteDatasetId: null, webDatasetId: null }
): { dataset: FinancialDataset; warnings: ReconciliationWarning[] } {
  const datasetMeta: DatasetMeta = {
    ticker: primary.datasetMeta.ticker,
    createdAt: new Date().toISOString(),
    origin: "merged",
    pasteDatasetId: ids.pasteDatasetId,
    webDatasetId: ids.webDatasetId,
  };
  const primaryAlone = (): FinancialDataset => ({
    meta: { ...primary.meta, ...mergedProfile(primary, secondary) },
    financials: primary.financials.map(copyFinancials),
    multiples: primary.multiples.map(copySourced),
    estimates: primary.estimates.map(copySourced),
    peers: primary.peers.map((peer) => ({ ...peer, multiples: peer.multiples.map(copySourced) })),
    datasetMeta,
  });

  const pMeta = primary.meta;
  const sMeta = secondary.meta;
  if (!sameCurrency(pMeta.reportingCurrency, sMeta.reportingCurrency)) {
    return {
      dataset: primaryAlone(),
      warnings: [{ code: "meta_currency_conflict", severity: "warn", fiscalYear: null, detail: `${pMeta.reportingCurrency ?? "unknown"} vs ${sMeta.reportingCurrency ?? "unknown"}` }],
    };
  }
  if (pMeta.units == null || sMeta.units == null) {
    return {
      dataset: primaryAlone(),
      warnings: [{ code: "meta_units_conflict", severity: "warn", fiscalYear: null, detail: `${pMeta.units ?? "unknown"} vs ${sMeta.units ?? "unknown"}` }],
    };
  }

  const web = rescale(secondary, UNIT_SCALE[sMeta.units] / UNIT_SCALE[pMeta.units]);
  const labels = { primary: primary.datasetMeta.origin, secondary: secondary.datasetMeta.origin };
  const warnings: ReconciliationWarning[] = [];

  const secondaryByYear = new Map(web.financials.map((row) => [row.fiscalYear, row]));
  const primaryYears = new Set(primary.financials.map((row) => row.fiscalYear));
  const financials = [
    ...primary.financials.map((row) => {
      const other = secondaryByYear.get(row.fiscalYear);
      return other ? mergeFinancialsYear(row, other, labels, warnings) : copyFinancials(row);
    }),
    ...web.financials.filter((row) => !primaryYears.has(row.fiscalYear)),
  ].sort((a, b) => a.fiscalYear - b.fiscalYear);

  return {
    dataset: {
      meta: {
        reportingCurrency: pMeta.reportingCurrency,
        units: pMeta.units,
        latestPeriodLabel: laterPeriodLabel(pMeta.latestPeriodLabel, sMeta.latestPeriodLabel),
        fiscalYearEnd: pMeta.fiscalYearEnd ?? sMeta.fiscalYearEnd,
        ...mergedProfile(primary, secondary),
      },
      financials,
      multiples: unionByYear(primary.multiples, web.multiples, copySourced),
      estimates: unionByYear<ForwardEstimate>(primary.estimates, web.estimates, copySourced),
      peers: mergePeers(primary.peers, web.peers),
      datasetMeta,
    },
    warnings,
  };
}
