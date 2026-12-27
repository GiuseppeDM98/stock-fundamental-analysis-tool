// "Which saved analysis speaks for a ticker" and "what the verdict is measured against",
// for the callers that ask one question at a time. Every function here is a thin reading of
// readValuation (lib/report/valuation-read.ts), where the rule is written once: the newest
// FINISHED analysis with a full triple (unless a newer one could not value the ticker), its own valuation and no lens's, a price only in the
// analysis's own currency. Pure — shared by client and server.
import type { SavedAnalysis } from "@/types/analysis";
import { sameCurrency } from "@/lib/grounding/currency";
import type { Verdict } from "@/lib/report/verdict";
import { readLatestValuation, readValuation, type Reliability } from "@/lib/report/valuation-read";

/** The analysis whose values speak for the ticker: the newest FINISHED one with a full
 *  bull/base/bear triple, or null, also when a newer one says it cannot value the ticker
 *  (readLatest tells the two apart). */
export function latestAnalysisWithValues(analysesNewestFirst: SavedAnalysis[]): SavedAnalysis | null {
  return readLatestValuation(analysesNewestFirst, null)?.analysis ?? null;
}

export type VerdictBasis = {
  buyTargetBase: number; // MoS-adjusted with the ANALYSIS's own MoS, same unit as the stored columns
  intrinsicBase: number; // grossed up with the analysis's own MoS
  source: "analysis"; // the lenses are shown beside the number, never in it
};

/** The base value the verdict/zones/exit signal compare the price against: the analysis's
 *  own. Null without the full bear/base/bull triple, and for a row whose run did not finish. */
export function verdictBasis(a: SavedAnalysis): VerdictBasis | null {
  const read = readValuation(a, null);
  return read && { buyTargetBase: read.buyTarget.base, intrinsicBase: read.intrinsic.base, source: read.source };
}

/** The live price the report's own cards and recap may weigh against this analysis's
 *  values, or null when the quote is in another currency than the analysis, or either is
 *  unknown (sameCurrency). Verdicts, rulers and the exit signal read readValuation, which
 *  applies the same currency rule and also drops a price that is not positive; this one
 *  does not (its callers pass a price already resolved; getQuote never answers a 0). An LSE quote in GBp against values in GBP is off by a
 *  factor of 100: until 2026-10-29 every list compared them anyway. The price itself is
 *  still shown; the caller says why no comparison is (currencyMismatch). */
export function comparablePrice(
  price: number | null | undefined,
  quoteCurrency: string | null | undefined,
  a: Pick<SavedAnalysis, "currency">
): number | null {
  return price != null && sameCurrency(quoteCurrency, a.currency) ? price : null;
}

/** A price is there but in another currency than the analysis: the comparison is dropped
 *  and the reader is told why, never left with a silent blank. */
export function currencyMismatch(
  price: number | null | undefined,
  quoteCurrency: string | null | undefined,
  a: Pick<SavedAnalysis, "currency">
): boolean {
  return price != null && comparablePrice(price, quoteCurrency, a) == null;
}

export type ExitSignal = {
  triggered: boolean;
  fairValueBase: number | null;
  // A price is there but in another currency than the analysis: no signal, and a note.
  currencyMismatch: boolean;
};

/** The portfolio's exit signal: a value investor's margin of safety is exhausted once the
 *  price reaches the INTRINSIC base (before the MoS discount, not the stored buy target,
 *  or the alert would fire at the entry price) of the same basis the /analyses verdict
 *  uses, on the analysis that speaks for the ticker (none, when the newest could not value
 *  it), and only on a quote in that analysis's currency. */
export function getExitSignal(
  currentPrice: number | null | undefined,
  quoteCurrency: string | null | undefined,
  analysesNewestFirst: SavedAnalysis[]
): ExitSignal {
  const read = readLatestValuation(analysesNewestFirst, { price: currentPrice, currency: quoteCurrency });
  if (!read) return { triggered: false, fairValueBase: null, currencyMismatch: false };
  // No verdict: no price, or one in another currency.
  if (read.verdict == null || read.price == null) return { triggered: false, fairValueBase: null, currencyMismatch: read.currencyMismatch };
  // >= on the intrinsic base, not the "over" verdict: at a price equal to the intrinsic
  // value the verdict still reads watch, and the margin of safety is already gone.
  return { triggered: read.price >= read.intrinsic.base, fairValueBase: read.intrinsic.base, currencyMismatch: false };
}

export type DigestPriceRead = {
  // (price − buy target) / buy target, a fraction: negative under the buy target, the same
  // distance every list and the email print. Null without a comparable price, and on a
  // buy target that is not positive.
  upside: number | null;
  // The verdict every page shows; null without a comparable price.
  verdict: Verdict | null;
  currencyMismatch: boolean;
  // How far the verdict can be trusted; null without a verdict to stand beside.
  reliability: Reliability | null;
};

/** The digest's read of a watched ticker against its buy target (watchlistBuyTarget),
 *  on a quote in the analysis's own currency only: another currency has no verdict, and
 *  the email says why. */
export function digestPriceRead(
  price: number | null | undefined,
  quoteCurrency: string | null | undefined,
  a: SavedAnalysis
): DigestPriceRead {
  const read = readValuation(a, { price, currency: quoteCurrency });
  if (!read || read.verdict == null || read.price == null) {
    return { upside: null, verdict: null, currencyMismatch: read ? read.currencyMismatch : currencyMismatch(price, quoteCurrency, a), reliability: null };
  }
  // No distance on a buy target that is not positive (a base case worth nothing): the
  // verdict stands, the email prints a dash instead of "Infinity%".
  const upside = read.distanceToBuyPct == null ? null : (read.price - read.buyTarget.base) / read.buyTarget.base;
  return { upside, verdict: read.verdict, currencyMismatch: false, reliability: read.reliability };
}

/** The watchlist's buy target: the analysis's base discounted by
 *  its margin, the one every verdict is measured on (until
 *  2026-12-25 each watchlist row had a margin of its own, and the same stock two buy prices). */
export function watchlistBuyTarget(a: SavedAnalysis): number | null {
  return readValuation(a, null)?.buyTarget.base ?? null;
}
