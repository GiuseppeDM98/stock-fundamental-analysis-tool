// When an analysis says «I cannot value it» (2026-12-27). Until then a run ended with three
// numbers or with a technical failure: five valuations over 50% apart, or a base value under zero,
// still became a price to buy at. The code decides it, on the facts of the run: the model can
// declare itself neither able nor unable.
//
// Two moments. `runBlockers` stops a run before it starts, on the two things that are no
// judgment on the stock (it is not a share, nobody confirmed what kind of company it is). All
// the rest is an outcome, saved with its reasons and its report (`unvaluableReasons`).
//
// Pure, and blind to the investor: the dataset, the quote and the run's own valuations, never
// a position nor an earlier estimate.
import type { AnalystResult, RunFacts } from "@/components/report/types";
import { formatBarePrice } from "@/lib/format";
import { datasetProfile, requiredMethods } from "@/lib/grounding/method-rule";
import { sharesToday } from "@/lib/grounding/shares";
import { withoutFloatNoise } from "@/lib/report/valuation";
import { samplesSpread, type ValuationSample } from "@/lib/report/valuation-samples";
import type { GroundedFinancials, ValuationProfile } from "@/types/grounding";

export const MIN_FISCAL_YEARS = 3;
export const SAMPLES_DISAGREE = 0.5; // (max − min) / |median| of the samples' bases
export const METHODS_FAR = 0.6; // |cross-check − base| / base

export const BLOCK_REASONS = ["not_a_share", "profile_unconfirmed"] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

export const UNVALUABLE_REASONS = ["data_insufficient", "value_not_positive", "samples_disagree", "methods_far"] as const;
export type UnvaluableReason = (typeof UNVALUABLE_REASONS)[number];

export const DATA_GAPS = ["few_years", "rows_missing"] as const;
export type DataGap = (typeof DATA_GAPS)[number];

/** Whether Yahoo's type is a company's share, or unknown: only a type it states blocks. */
export function isShare(quoteType: string | null | undefined): boolean {
  return quoteType == null || quoteType === "EQUITY";
}

// The rows the profile's primary method cannot do without, on the last fiscal year: a DCF needs a
// cash flow to start from (owner, 2026-12-26). A regulated company valued on its asset base has
// its row already, and is not asked for these (dataGaps).
const REQUIRED_ROWS: Record<ValuationProfile, (row: GroundedFinancials["financials"][number]) => boolean> = {
  operating: (r) => r.revenue != null && (r.ebitda ?? r.ebit) != null && (r.freeCashFlow ?? r.cfo) != null,
  regulated: (r) => r.revenue != null && (r.ebitda ?? r.ebit) != null,
  financial: (r) => r.netIncome != null && r.totalEquity != null,
  holding: (r) => r.totalEquity != null,
};

/** Why a valuation must not start; empty when it may. */
export function runBlockers(extract: GroundedFinancials, quoteType: string | null | undefined): BlockReason[] {
  const reasons: BlockReason[] = [];
  if (!isShare(quoteType)) reasons.push("not_a_share");
  if ((extract.meta.profileSource ?? "default") === "default") reasons.push("profile_unconfirmed");
  return reasons;
}

/** Whether the last fiscal year has the rows the profile's primary method starts from. */
function hasMethodRows(extract: GroundedFinancials, profile: ValuationProfile): boolean {
  const last = extract.financials.at(-1); // the rows are sorted by ascending year
  return last != null && (requiredMethods(extract, profile).primary[0] === "EV/RAB" || REQUIRED_ROWS[profile](last));
}

/** What the dataset lacks for the profile's method: the run goes on, and its outcome says so
 *  when enough of its valuations are valid.
 *  @param sharesElsewhere the share count is known, or can still be found, outside the dataset
 *    (the web update's facts, which the valuation reads before the dataset's own count). */
export function dataGaps(extract: GroundedFinancials, sharesElsewhere = false): DataGap[] {
  const gaps: DataGap[] = [];
  if (extract.financials.length < MIN_FISCAL_YEARS) gaps.push("few_years");
  const last = extract.financials.at(-1);
  // Zero shares is a count nobody found, as in sharesToday's own note.
  const hasShares = sharesElsewhere || (last != null && (sharesToday(last) ?? 0) > 0);
  if (!hasMethodRows(extract, datasetProfile(extract)) || !hasShares) gaps.push("rows_missing");
  return gaps;
}

/** How far the second method is from the base, over the base; null without one, and on a base
 *  that is not positive (the distance would be measured on nothing). */
export function methodsDistance(baseIntrinsic: number, crossCheckIntrinsic: number | null): number | null {
  if (crossCheckIntrinsic == null || !(baseIntrinsic > 0)) return null;
  return withoutFloatNoise(Math.abs(crossCheckIntrinsic - baseIntrinsic) / baseIntrinsic);
}

export type UnvaluableInput = { baseIntrinsic: number; crossCheckIntrinsic: number | null; samples: ValuationSample[]; gaps: DataGap[] };

/** Why the run's valuation is no price to buy at; empty when it is one. The thresholds are
 *  strict: a measure exactly on one is no reason, as for the margin. */
export function unvaluableReasons({ baseIntrinsic, crossCheckIntrinsic, samples, gaps }: UnvaluableInput): UnvaluableReason[] {
  const reasons: UnvaluableReason[] = [];
  if (gaps.length > 0) reasons.push("data_insufficient");
  if (!(baseIntrinsic > 0)) reasons.push("value_not_positive");
  const spread = samplesSpread(samples);
  if (spread != null && withoutFloatNoise(spread) > SAMPLES_DISAGREE) reasons.push("samples_disagree");
  const distance = methodsDistance(baseIntrinsic, crossCheckIntrinsic);
  if (distance != null && distance > METHODS_FAR) reasons.push("methods_far");
  return reasons;
}

/** The reasons in English, each with its measure, for the prompt of the report: `run` never
 *  enters the JSON the model reads, so the figures can only come from here. */
export function unvaluableLines(run: RunFacts, result: AnalystResult, extract: GroundedFinancials): string[] {
  const bases = run.samples.map((s) => s.base);
  const base = result.base.intrinsic ?? result.base.fairValue;
  // The run's own profile: the dataset's can have been corrected since.
  const profile = run.profile ?? datasetProfile(extract);
  const gapLines: Record<DataGap, () => string> = {
    few_years: () => `the dataset has ${extract.financials.length} fiscal year${extract.financials.length === 1 ? "" : "s"}, fewer than ${MIN_FISCAL_YEARS}`,
    rows_missing: () => {
      // The same gap covers the share count: with the method's rows in place, that is what lacked.
      if (hasMethodRows(extract, profile)) return "neither the dataset nor the web update has the number of shares";
      const year = extract.financials.at(-1)?.fiscalYear;
      return `the dataset lacks the rows the ${profile} method needs${year == null ? "" : ` for ${year}`}`;
    },
  };
  const lines: Record<UnvaluableReason, () => string[]> = {
    // Never empty: a reason with no line would read as a run that has a value.
    data_insufficient: () => (run.dataGaps?.length ? run.dataGaps.map((gap) => gapLines[gap]()) : ["the dataset is not enough to value the stock"]),
    value_not_positive: () => ["the base value is zero or negative"],
    samples_disagree: () => [`the run's valuations are more than 50% apart (lowest ${formatBarePrice(Math.min(...bases))}, highest ${formatBarePrice(Math.max(...bases))})`],
    methods_far: () => {
      const cross = result.crossCheck;
      return cross ? [`the two methods are more than 60% apart (${result.method} ${formatBarePrice(base)}, ${cross.method} ${formatBarePrice(cross.intrinsicPerShare)})`] : [];
    },
  };
  return (run.unvaluable ?? []).flatMap((reason) => lines[reason]());
}
