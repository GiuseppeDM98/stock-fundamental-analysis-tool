// How a run's valuation is closed (moved out of lib/ai/deep-value-phases.ts on 2026-12-26):
// what one model answer is worth, and what the run keeps of the answers it got. Pure, with no
// client and no database, so that the app's valuation phase and the /deep-value command, whose
// answers are written by agents of a Claude Code session, close a valuation with the same code:
// the largest group in one currency, the median one, whether it is a price to buy at, the
// margin the code computes, the gates it fails. Nothing here reads a number the model wrote for the server's own fields.
import { VALUATION_CONTRACT } from "@/lib/ai/valuation-constants";
import { classifyValuationEnd } from "@/lib/ai/run-outcome";
import { sameCurrency } from "@/lib/grounding/currency";
import { checkValuationBridges, type Gate } from "@/lib/grounding/postcheck";
import { applyMarginOfSafety, computeMarginOfSafety, majorityJudgments, type ValuationJudgments } from "@/lib/report/margin-of-safety";
import { hasDeclaredIntrinsic, hasFullTriple, parseDeepValueJson, stripJsonBlock } from "@/lib/report/parse-deep-value-json";
import { dataWeaknessOf } from "@/lib/report/reliability";
import { UNIT_SCALE } from "@/lib/report/units";
import { parseUpdateFacts } from "@/lib/report/update-facts";
import { dataGaps, unvaluableReasons, type UnvaluableReason } from "@/lib/report/valuability";
import { intrinsicTriple, pickMedianSample, type ValuationSample } from "@/lib/report/valuation-samples";
import type { AnalystResult, RunFacts } from "@/components/report/types";
import type { GroundedFinancials, ValuationProfile } from "@/types/grounding";

/** A valuation of the run that counts: intrinsic values, currency and a normal end. */
export type ValuationCandidate = { index: number; result: AnalystResult; memo: string; stopReason: string | null };

export type CandidateFailure = "refusal" | "max_tokens" | "no_valuation";

/** What one valuation answer is worth: the checks made after the model's turn. */
export function candidateFromText(text: string, stopReason: string | null, index: number): ValuationCandidate | CandidateFailure {
  const result = parseDeepValueJson(text);
  const full = hasFullTriple(result);
  const end = classifyValuationEnd({ stopReason, hasTriple: full });
  if (end.kind === "failed") return end.reason === "refusal" || end.reason === "max_tokens" ? end.reason : "no_valuation";
  // Without a currency its figures cannot be ranked with the others'. Nor without its
  // intrinsic values: a lone `fairValue` is a figure nobody can place, before or after a
  // margin the prompt no longer names.
  if (!full || !result.currency.trim() || !hasDeclaredIntrinsic(result)) return "no_valuation";
  // The rationale is the text before the JSON; an empty one is accepted (the numbers are
  // the contract).
  return { index, result, memo: stripJsonBlock(text).trim(), stopReason };
}

/** What a valuation is closed against: the run's dataset, its price, its notes, its profile. */
export type CloseContext = {
  extract: GroundedFinancials;
  currentPrice: number;
  currency: string;
  /** The web update's notes of the row: the facts the gates read. */
  updateNotesMd: string | null;
  profile: ValuationProfile;
};

/** `unvaluable`: why the valuation is no price to buy at; empty on one that is. */
export type ClosedValuation = { result: AnalystResult; memo: string; mosPercent: number; chosenIndex: number; unvaluable: UnvaluableReason[] };

/** The largest group of candidates that share a currency: figures in different currencies are
 *  never ranked together, and never converted. Two groups that tie are both under
 *  MIN_VALID_SAMPLES (it is more than half of VALUATION_SAMPLES), so which one comes back does
 *  not matter: the run fails either way. */
function largestCurrencyGroup(candidates: ValuationCandidate[]): ValuationCandidate[] {
  const groups: ValuationCandidate[][] = [];
  for (const candidate of candidates) {
    const group = groups.find((g) => sameCurrency(g[0].result.currency, candidate.result.currency));
    if (group) group.push(candidate);
    else groups.push([candidate]);
  }
  return groups.sort((a, b) => b.length - a.length)[0] ?? [];
}

/** The two judgments of the run: the majority of the valuations that were ranked together. The
 *  sentence is the chosen one's, or the first by index, among those that said both levels: a
 *  note arguing "low cyclicality" beside a "high" would make the report contradict its own
 *  margin. None said both: no sentence. The chosen one's memo is kept whole, and may still argue
 *  for its own level. */
function judgmentsOf(group: ValuationCandidate[], chosen: ValuationCandidate): ValuationJudgments | null {
  const judgments = majorityJudgments(group.map((c) => c.result.judgments), "");
  if (!judgments) return null;
  const agrees = ({ result }: ValuationCandidate) =>
    result.judgments?.cyclicality === judgments.cyclicality && result.judgments.predictability === judgments.predictability;
  return { ...judgments, note: (agrees(chosen) ? chosen : group.find(agrees))?.result.judgments?.note ?? "" };
}

/** Price × shares in the analysis's currency, or null when the pieces do not allow it: a price
 *  in another currency (never converted), no scale, no share count. The scale is the dataset's,
 *  the one the prompt asks the figures in: a wrong label from the model fails the units gate,
 *  and must not move the margin too (figures really converted would be misread, against the
 *  prompt's own rule). The model's own serves a dataset that states none. */
function marketCapOf(ctx: CloseContext, result: AnalystResult): number | null {
  const shares = result.base.bridge?.shares;
  const units = ctx.extract.meta.units ?? result.units;
  if (shares == null || !units || !sameCurrency(ctx.currency, result.currency)) return null;
  const marketCap = ctx.currentPrice * shares * UNIT_SCALE[units];
  return Number.isFinite(marketCap) && marketCap > 0 ? marketCap : null;
}

/** The chosen valuation as the server completes it: the judgments, the computed margin, the
 *  buy prices written with it, and the contract. */
function pricedValuation(ctx: CloseContext, chosen: ValuationCandidate, group: ValuationCandidate[], samples: ValuationSample[]): { result: AnalystResult; percent: number } {
  const judgments = judgmentsOf(group, chosen);
  const marginOfSafety = computeMarginOfSafety({
    intrinsic: intrinsicTriple(chosen.result),
    crossCheckIntrinsic: chosen.result.crossCheck?.intrinsicPerShare ?? null,
    samples,
    marketCap: marketCapOf(ctx, chosen.result),
    judgments,
  });
  const { judgments: _own, ...declared } = chosen.result;
  const completed: AnalystResult = { ...declared, ...(judgments && { judgments }), marginOfSafety, contract: VALUATION_CONTRACT };
  return { result: applyMarginOfSafety(completed, marginOfSafety.percent), percent: marginOfSafety.percent };
}

/** The gates of the valuation at the price of the run, with the facts of its own notes.
 *  `mosPercent` is the margin the buy prices were just written with, never the row's: on a
 *  retry the row still holds the one of the attempt before. */
function gatesOf(ctx: CloseContext, result: AnalystResult, mosPercent: number): Gate[] {
  return checkValuationBridges(result, mosPercent, ctx.currentPrice, ctx.currency, ctx.extract, parseUpdateFacts(ctx.updateNotesMd), { profile: ctx.profile })?.gates ?? [];
}

/**
 * The run's valuation from its samples: the largest group in one currency, the median one kept
 * whole, the margin the code computes, the gates it fails. The one place the margin, the
 * contract and the run's facts are written: from here on a missing declaration is a failed
 * check, not an analysis saved before the checks existed.
 *
 * A valuation that is no price to buy at (unvaluableReasons) is closed too, as an attempt: its
 * scenarios as declared, no margin, no judgments, no gates, and the reasons in `run`.
 * @param minValid - The samples the run needs in one currency (three of five on Claude, one
 *   where a single valuation is asked).
 * @returns null with fewer than `minValid` usable samples, thin data included: the run has no
 *   valuation, and «I cannot value it» always has an attempt to show (owner, 2026-12-26).
 */
export function closeValuation(candidates: ValuationCandidate[], ctx: CloseContext, minValid: number): ClosedValuation | null {
  const group = largestCurrencyGroup(candidates);
  const picked = pickMedianSample(group, minValid);
  if (!picked) return null;
  const { chosen, samples } = picked;
  // The web update's count comes first in the valuation, so it counts as known here too.
  const gaps = dataGaps(ctx.extract, (parseUpdateFacts(ctx.updateNotesMd)?.sharesOutstanding?.value ?? 0) > 0);
  const unvaluable = unvaluableReasons({
    baseIntrinsic: intrinsicTriple(chosen.result).base,
    crossCheckIntrinsic: chosen.result.crossCheck?.intrinsicPerShare ?? null,
    samples,
    gaps,
  });
  if (unvaluable.length > 0) {
    const { judgments: _own, ...declared } = chosen.result;
    const run: RunFacts = { samples, failedGates: [], profile: ctx.profile, unvaluable, ...(gaps.length > 0 && { dataGaps: gaps }) };
    return { result: { ...declared, contract: VALUATION_CONTRACT, run }, memo: chosen.memo, mosPercent: 0, chosenIndex: chosen.index, unvaluable };
  }

  const priced = pricedValuation(ctx, chosen, group, samples);
  const gates = gatesOf(ctx, priced.result, priced.percent);
  const failedGates = gates.filter((gate) => gate.status === "fail").map((gate) => gate.code);
  const dataWeak = dataWeaknessOf(ctx.extract, priced.result.method, gates);
  return {
    result: { ...priced.result, run: { samples, failedGates, profile: ctx.profile, ...(dataWeak.length > 0 && { dataWeak }) } },
    memo: chosen.memo,
    mosPercent: priced.percent,
    chosenIndex: chosen.index,
    unvaluable,
  };
}
