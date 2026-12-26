// Which share count is "today's". The diluted count of an income statement is a weighted average
// over the year: right for that year's EPS, wrong for what the company is worth now (a capital
// increase late in 2025 left one ticker's average a fifth under the shares it closed the year
// with, 2026-11-28). Pure.
import { emptyRowSources, STATEMENT_FIELD_KIND, type DataSource, type FinancialField } from "@/types/dataset";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import type { FiscalYearFinancials, GroundedFinancials } from "@/types/grounding";
import { UNIT_SCALE } from "@/lib/report/units";

/** The shares outstanding at the row's year end (or the quote's, fillSharesFromQuote), or the
 *  diluted average where the dataset has no such count (a zero is a count nobody found). Per-share
 *  history (the recomputed EPS, the year-on-year jump) keeps reading `sharesDiluted`. */
export function sharesToday(row: Pick<FiscalYearFinancials, "sharesOutstanding" | "sharesDiluted">): number | null {
  return row.sharesOutstanding || row.sharesDiluted;
}

export type ShareQuote = { ticker: string; price: number; marketCap: number | null; sharesOutstanding: number | null; fetchedAt: string };

const CLASS_TOLERANCE = 0.02;
// A price in pence beside a market value in pounds.
const MINOR_UNIT = 0.01;
// Against the year's diluted average: a capital increase adds up to half, a buyback takes off
// a tenth at most. Further away it counts something else (one class of shares, a split since).
const AVERAGE_BAND = { min: 0.9, minImplied: 0.7, max: 1.5 };

/** The quote's count when it is the whole company's. Yahoo gives a company with two classes the
 *  shares of one and the market value of both, which would double the value per share. */
function companyShares({ price, marketCap, sharesOutstanding }: ShareQuote): number | null {
  if (!sharesOutstanding || !marketCap || price <= 0) return null;
  const ratio = marketCap / price / sharesOutstanding;
  const isWhole = [1, MINOR_UNIT].some((whole) => Math.abs(ratio / whole - 1) <= CLASS_TOLERANCE);
  return isWhole ? sharesOutstanding : null;
}

/** The year's average count: the reported one, else the one its net income and its EPS imply, a
 *  few hundredths too high on a bank whose EPS is after the coupons of its AT1 bonds. */
function averageShares({ sharesDiluted, netIncome, eps }: FiscalYearFinancials): { count: number; min: number } | null {
  if (sharesDiluted) return { count: sharesDiluted, min: AVERAGE_BAND.min };
  return netIncome && eps && netIncome / eps > 0 ? { count: netIncome / eps, min: AVERAGE_BAND.minImplied } : null;
}

const BALANCE_FIELDS = (Object.keys(STATEMENT_FIELD_KIND) as FinancialField[]).filter((field) => STATEMENT_FIELD_KIND[field] === "balance");

/**
 * Yahoo's share count on the last fiscal year of a web dataset whose research found none (four
 * researches of four on 2026-12-25: the count is on data providers alone, which the research may
 * not cite for a statement). It is today's count, not the year end's: a warning says so.
 * @param quote null when the quote failed: nothing is filled.
 * @returns the dataset as it came, and no warning, when it has a count, has no unit to write one
 *   in, or the quote's is not the whole company's.
 */
export function fillSharesFromQuote<T extends GroundedFinancials>(dataset: T, quote: ShareQuote | null): { dataset: T; warnings: ReconciliationWarning[] } {
  const unchanged = { dataset, warnings: [] };
  const latest = dataset.financials.at(-1);
  const count = quote && companyShares(quote);
  if (!quote || !count || !latest || latest.sharesOutstanding || !dataset.meta.units) return unchanged;

  const sharesOutstanding = Number((count / UNIT_SCALE[dataset.meta.units]).toPrecision(15));
  const average = averageShares(latest);
  if (average && (sharesOutstanding < average.count * average.min || sharesOutstanding > average.count * AVERAGE_BAND.max)) return unchanged;

  const asOf = quote.fetchedAt.slice(0, 10);
  const yahoo: DataSource = { kind: "web", url: `https://finance.yahoo.com/quote/${encodeURIComponent(quote.ticker)}`, title: "Yahoo Finance", asOf, blockId: null, verified: true };
  const sources = latest.sources ?? emptyRowSources();
  // Yahoo is the balance sheet's source only where the count is its one figure: named beside an
  // equity or a debt the research left without a source, it would vouch for them.
  const isAlone = BALANCE_FIELDS.every((field) => latest[field] == null || field === "sharesOutstanding");
  const row: FiscalYearFinancials = {
    ...latest,
    sharesOutstanding,
    sources: { ...sources, balance: sources.balance ?? (isAlone ? yahoo : null), mixed: { ...sources.mixed, balance: sources.balance != null } },
  };
  return {
    dataset: { ...dataset, financials: [...dataset.financials.slice(0, -1), row] },
    warnings: [{ code: "shares_from_quote", severity: "info", fiscalYear: latest.fiscalYear, detail: `Yahoo Finance, ${asOf}` }],
  };
}
