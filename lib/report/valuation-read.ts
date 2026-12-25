// One reading point for every surface that weighs a price against a saved valuation: which
// base the verdict is measured on, the price to buy at, how far the price is from it, the
// verdict, the signal, how far to trust them. Pure: no I/O, no formatting. A page formats; it never recomputes.
// getVerdict and getSignalStrength are called in the app from here only.
import type { SavedAnalysis } from "@/types/analysis";
import { sameCurrency } from "@/lib/grounding/currency";
import { consensusTriple, presentAnalysts } from "@/lib/report/consensus";
import { isDone } from "@/lib/report/run-status";
import type { MarginOfSafety } from "@/lib/report/margin-of-safety";
import { readSavedResult } from "@/lib/report/parse-deep-value-json";
import { computeReliability } from "@/lib/report/reliability";
import { getSignalStrength, type SignalStrength } from "@/lib/report/signal";
import { grossUpToIntrinsic, type Triple } from "@/lib/report/valuation";
import { getVerdict, type Verdict } from "@/lib/report/verdict";

export type ReliabilityLevel = "high" | "medium" | "low";
export type ReliabilityReason =
  | "samples_spread"
  | "methods_differ"
  | "cross_check_far"
  | "lens_outside"
  | "gate_failed"
  | "weak_signal";
export type Reliability = { level: ReliabilityLevel; reasons: ReliabilityReason[] };

/** The live quote in its own currency; null when it could not be fetched. */
export type QuoteInput = { price: number | null | undefined; currency: string | null | undefined } | null;

export type ValuationRead = {
  analysis: SavedAnalysis;
  /** Before the margin of safety. Bear and bull are the analysis's own; base is the base
   *  the verdict is measured on: the consensus once a lens ran. It is NOT the report's own
   *  base: a surface that shows the report's triple reads the columns. */
  intrinsic: Triple;
  /** After the margin of safety: the price to buy at, per scenario. */
  buyTarget: Triple;
  /** The margin applied, in percent (0–80). */
  mosPercent: number;
  /** Who chose the margin: the analysis, or the user on one saved before 2026-12-25. */
  mosSource: "user" | "analysis";
  /** The computed margin with the points it is made of; null when the user chose it. */
  marginOfSafety: MarginOfSafety | null;
  /** Where the base comes from: the consensus once a lens ran. */
  source: "analysis" | "consensus";
  /** The lenses' intrinsic bases, lowest and highest; null when no lens ran. */
  lensRange: { low: number; high: number; count: number } | null;
  /** The run's own valuations, lowest and highest INTRINSIC base: shown only beside the
   *  analysis's intrinsic base. Null with fewer than two, and on a row saved before 2026-12-25. */
  samplesRange: { low: number; high: number; count: number } | null;
  /** The quote's price, shown even when it cannot be compared; null when there is none or it is not positive. */
  price: number | null;
  /** A price is there but in another currency: no verdict, distance or signal. */
  currencyMismatch: boolean;
  verdict: Verdict | null;
  /** (price − buy target) / buy target × 100: negative under the buy price.
   *  Null without a comparable price, and when the buy target is not positive. */
  distanceToBuyPct: number | null;
  /** Null without a comparable price, and when the intrinsic base is not positive. */
  distanceToIntrinsicPct: number | null;
  signal: SignalStrength | null;
  /** How far the verdict can be trusted (lib/report/reliability.ts). It never moves the
   *  verdict. Null on a row saved without the facts of its run (before 2026-12-25): a level
   *  from one signal alone would be made up. */
  reliability: Reliability | null;
};

function hasTriple(a: SavedAnalysis): boolean {
  return a.fairValueBear != null && a.fairValueBase != null && a.fairValueBull != null;
}

/**
 * Reads one saved analysis against a quote. Null for a run that did not finish (a retry
 * resets its numbers, and a failed run's figures were never reviewed as a report) and for
 * a row without the full bear/base/bull triple.
 */
export function readValuation(a: SavedAnalysis, quote: QuoteInput): ValuationRead | null {
  if (!isDone(a) || !hasTriple(a)) return null;

  const ownMos = (a.mosPercent ?? 0) / 100;
  const consensus = consensusTriple(a); // buy targets; null when no lens ran
  // The stored value (or the consensus mean) IS the buy target: never rebuilt through the
  // gross-up, so a list that showed 82.50 yesterday shows 82.50 today.
  const storedBuyBase = consensus ? consensus.base : a.fairValueBase!;
  const intrinsic: Triple = {
    bear: grossUpToIntrinsic(a.fairValueBear!, ownMos),
    base: grossUpToIntrinsic(storedBuyBase, ownMos),
    bull: grossUpToIntrinsic(a.fairValueBull!, ownMos),
  };

  const buyTarget: Triple = { bear: a.fairValueBear!, base: storedBuyBase, bull: a.fairValueBull! };
  const result = readSavedResult(a.resultJson);
  const marginOfSafety = result?.marginOfSafety ?? null;
  const run = result?.run ?? null;
  const sampleBases = run?.samples.map((s) => s.base) ?? [];
  const samplesRange =
    sampleBases.length >= 2 ? { low: Math.min(...sampleBases), high: Math.max(...sampleBases), count: sampleBases.length } : null;

  const lensBases = presentAnalysts(a).map(({ triple }) => grossUpToIntrinsic(triple.base, ownMos));
  const lensRange = lensBases.length
    ? { low: Math.min(...lensBases), high: Math.max(...lensBases), count: lensBases.length }
    : null;

  // A GBp quote against GBP values is off by a factor of 100: only a quote in the
  // analysis's own currency is weighed, never converted.
  // getQuote refuses a quote with no price; a 0 from anywhere else is read the same: a price
  // that is not positive is no price, never a 100% discount.
  const quoted = quote?.price ?? null;
  const given = quoted != null && quoted > 0 ? quoted : null;
  const comparable = given != null && sameCurrency(quote?.currency, a.currency) ? given : null;

  // The model's own cone around the base the verdict is measured on.
  const signal = comparable == null ? null : getSignalStrength(comparable, intrinsic);
  const reliability = run
    ? computeReliability({
        samples: run.samples,
        // The analysis's own base, the one the margin's factor measured the cross-check
        // from: the consensus would move the distance when a lens ran.
        baseIntrinsic: result?.base?.intrinsic ?? grossUpToIntrinsic(a.fairValueBase!, ownMos),
        crossCheckIntrinsic: result?.crossCheck?.intrinsicPerShare ?? null,
        lensBases,
        failedGates: run.failedGates,
        signal,
      })
    : null;

  return {
    analysis: a,
    intrinsic,
    buyTarget,
    mosPercent: a.mosPercent ?? 0,
    mosSource: marginOfSafety ? "analysis" : "user",
    marginOfSafety,
    source: consensus ? "consensus" : "analysis",
    lensRange,
    samplesRange,
    price: given,
    currencyMismatch: given != null && comparable == null,
    verdict: comparable == null ? null : getVerdict(comparable, buyTarget.base, intrinsic.base),
    distanceToBuyPct:
      comparable == null || buyTarget.base <= 0 ? null : ((comparable - buyTarget.base) / buyTarget.base) * 100,
    distanceToIntrinsicPct:
      comparable == null || intrinsic.base <= 0 ? null : ((comparable - intrinsic.base) / intrinsic.base) * 100,
    signal,
    reliability,
  };
}

/** The newest finished analysis with a full triple, read against the quote. */
export function readLatestValuation(
  analysesNewestFirst: SavedAnalysis[],
  quote: QuoteInput
): ValuationRead | null {
  for (const a of analysesNewestFirst) {
    const read = readValuation(a, quote);
    if (read) return read;
  }
  return null;
}
