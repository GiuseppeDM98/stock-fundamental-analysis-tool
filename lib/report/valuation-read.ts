// One reading point for every surface that weighs a price against a saved valuation: which
// base the verdict is measured on, the price to buy at, how far the price is from it, the
// verdict, the signal, how far to trust them. Pure: no I/O, no formatting. A page formats; it never recomputes.
// getVerdict and getSignalStrength are called in the app from here only.
import type { SavedAnalysis } from "@/types/analysis";
import { sameCurrency } from "@/lib/grounding/currency";
import { lensBases, lensRange, type LensRange } from "@/lib/report/consensus";
import { isDone } from "@/lib/report/run-status";
import type { MarginOfSafety } from "@/lib/report/margin-of-safety";
import { readSavedResult } from "@/lib/report/parse-deep-value-json";
import { computeReliability } from "@/lib/report/reliability";
import { getSignalStrength, type SignalStrength } from "@/lib/report/signal";
import type { UnvaluableReason } from "@/lib/report/valuability";
import { grossUpToIntrinsic, type Triple } from "@/lib/report/valuation";
import type { ValuationSample } from "@/lib/report/valuation-samples";
import { getVerdict, type Verdict } from "@/lib/report/verdict";

export type ReliabilityLevel = "high" | "medium" | "low";
export type ReliabilityReason =
  | "samples_spread"
  | "methods_differ"
  | "cross_check_far"
  | "lens_outside"
  | "gate_failed"
  | "weak_signal"
  | "data_weak";
export type Reliability = { level: ReliabilityLevel; reasons: ReliabilityReason[] };

/** The live quote in its own currency; null when it could not be fetched. */
export type QuoteInput = { price: number | null | undefined; currency: string | null | undefined } | null;

export type ValuationRead = {
  analysis: SavedAnalysis;
  /** Before the margin of safety: the analysis's own triple. The verdict is measured on its
   *  base; no lens moves it. */
  intrinsic: Triple;
  /** After the margin of safety: the price to buy at, per scenario. */
  buyTarget: Triple;
  /** The margin applied, in percent (0–80). */
  mosPercent: number;
  /** Who chose the margin: the analysis, or the user on one saved before 2026-12-25. */
  mosSource: "user" | "analysis";
  /** The computed margin with the points it is made of; null when the user chose it. */
  marginOfSafety: MarginOfSafety | null;
  /** Where the base comes from: always the analysis's own valuation. */
  source: "analysis";
  /** The lenses' intrinsic bases, lowest and highest: second opinions to show beside the
   *  number. Null when no lens ran. */
  lensRange: LensRange | null;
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

/** Lowest and highest base of a run's valuations; null under two, which make no range. */
function rangeOf(samples: ValuationSample[]): { low: number; high: number; count: number } | null {
  if (samples.length < 2) return null;
  const bases = samples.map((s) => s.base);
  return { low: Math.min(...bases), high: Math.max(...bases), count: bases.length };
}

function hasTriple(a: SavedAnalysis): boolean {
  return a.fairValueBear != null && a.fairValueBase != null && a.fairValueBull != null;
}

/**
 * Reads one saved analysis against a quote. Null for a run that did not finish (a retry
 * resets its numbers, and a failed run's figures were never reviewed as a report) and for
 * a row without the full bear/base/bull triple: one that says «I cannot value it» is among
 * them, so ask readUnvaluable first before concluding that a row holds no valuation.
 */
export function readValuation(a: SavedAnalysis, quote: QuoteInput): ValuationRead | null {
  if (!isDone(a) || !hasTriple(a)) return null;

  const ownMos = (a.mosPercent ?? 0) / 100;
  // The stored value IS the buy target: never rebuilt through the gross-up, so a list that
  // showed 82.50 yesterday shows 82.50 today.
  const storedBuyBase = a.fairValueBase!;
  const intrinsic: Triple = {
    bear: grossUpToIntrinsic(a.fairValueBear!, ownMos),
    base: grossUpToIntrinsic(storedBuyBase, ownMos),
    bull: grossUpToIntrinsic(a.fairValueBull!, ownMos),
  };

  const buyTarget: Triple = { bear: a.fairValueBear!, base: storedBuyBase, bull: a.fairValueBull! };
  const result = readSavedResult(a.resultJson);
  const marginOfSafety = result?.marginOfSafety ?? null;
  const run = result?.run ?? null;
  const samplesRange = rangeOf(run?.samples ?? []);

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
        // The base the margin's factor measured the cross-check from.
        baseIntrinsic: result?.base?.intrinsic ?? intrinsic.base,
        crossCheckIntrinsic: result?.crossCheck?.intrinsicPerShare ?? null,
        lensBases: lensBases(a),
        failedGates: run.failedGates,
        signal,
        dataWeak: run.dataWeak ?? [],
      })
    : null;

  return {
    analysis: a,
    intrinsic,
    buyTarget,
    mosPercent: a.mosPercent ?? 0,
    mosSource: marginOfSafety ? "analysis" : "user",
    marginOfSafety,
    source: "analysis",
    lensRange: lensRange(a),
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

export type UnvaluableRead = {
  analysis: SavedAnalysis;
  reasons: UnvaluableReason[];
  /** The run's own valuations, lowest and highest intrinsic base: what was tried. Null with one. */
  samplesRange: { low: number; high: number; count: number } | null;
};

/** A finished analysis whose run recorded that it is no price to buy at; null on any other. */
export function readUnvaluable(a: SavedAnalysis): UnvaluableRead | null {
  if (!isDone(a)) return null;
  const run = readSavedResult(a.resultJson)?.run;
  if (!run?.unvaluable?.length) return null;
  return { analysis: a, reasons: run.unvaluable, samplesRange: rangeOf(run.samples) };
}

export type LatestRead =
  | { kind: "valued"; read: ValuationRead }
  | { kind: "unvaluable"; read: UnvaluableRead }
  | { kind: "none" };

/** Which finished analysis speaks for a ticker: the newest that either values it or says it
 *  cannot. An older verdict never shows through a newer «I cannot value it». A finished row
 *  that does neither (its JSON was incomplete) is skipped, as before. */
export function readLatest(analysesNewestFirst: SavedAnalysis[], quote: QuoteInput): LatestRead {
  for (const a of analysesNewestFirst) {
    const unvaluable = readUnvaluable(a);
    if (unvaluable) return { kind: "unvaluable", read: unvaluable };
    const read = readValuation(a, quote);
    if (read) return { kind: "valued", read };
  }
  return { kind: "none" };
}

/** The valuation that speaks for the ticker, read against the quote; null when there is none,
 *  or when the newest analysis says it cannot value it (readLatest tells the two apart). */
export function readLatestValuation(
  analysesNewestFirst: SavedAnalysis[],
  quote: QuoteInput
): ValuationRead | null {
  const latest = readLatest(analysesNewestFirst, quote);
  return latest.kind === "valued" ? latest.read : null;
}
