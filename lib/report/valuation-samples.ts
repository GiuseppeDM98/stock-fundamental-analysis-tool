// Several valuations of the same prompt, one kept (2026-12-25). In the measure of 2026-11-28
// the base value of one valuation moved by 10-29% from run to run, and the median of three by
// 5-9%: the run now asks for five and keeps, whole, the one whose base is the median. Never
// an average of figures: the saved JSON is one real valuation, whose own bridges add up.
// Pure: read by the server's valuation phase and by every surface that says how far apart they are.
import type { AnalystResult } from "@/components/report/types";
import type { Triple } from "@/lib/report/valuation";
import { AI_MODEL_CATALOG, type AiModelId } from "@/types/ai-settings";

export const VALUATION_SAMPLES = 5;
export const MIN_VALID_SAMPLES = 3;

/** How many valuations a run makes: five on Claude, one on any other provider, whose
 *  valuation has never been timed and has no prompt cache to share. */
export function valuationSampleCount(model: AiModelId): number {
  return AI_MODEL_CATALOG[model].provider === "anthropic" ? VALUATION_SAMPLES : 1;
}

/** One valuation of the run, as the row keeps it: the method and the INTRINSIC triple. */
export type ValuationSample = { method: string; bear: number; base: number; bull: number };

/** Each scenario's intrinsic value as the model declared it. For a valuation fresh from the
 *  model, whose `fairValue` is still that same figure: on a saved result without `intrinsic`
 *  the fallback is a buy price. */
export function intrinsicTriple(result: AnalystResult): Triple {
  const intrinsicOf = (s: AnalystResult["base"]) => s.intrinsic ?? s.fairValue;
  return { bear: intrinsicOf(result.bear), base: intrinsicOf(result.base), bull: intrinsicOf(result.bull) };
}

/**
 * The candidate whose base is the median, with every candidate's summary sorted by base.
 * With an even count the LOWER of the two central ones: the prudent side. On equal bases the
 * earlier candidate comes first (the sort is stable), so the caller passes them by index.
 * @returns null under `minValid` candidates.
 */
export function pickMedianSample<T extends { result: AnalystResult }>(
  candidates: T[],
  minValid: number = MIN_VALID_SAMPLES
): { chosen: T; samples: ValuationSample[] } | null {
  if (candidates.length < minValid || candidates.length === 0) return null;
  const sorted = candidates
    .map((candidate) => ({ candidate, triple: intrinsicTriple(candidate.result) }))
    .sort((a, b) => a.triple.base - b.triple.base);
  return {
    chosen: sorted[Math.floor((sorted.length - 1) / 2)].candidate,
    samples: sorted.map(({ candidate, triple }) => ({ method: candidate.result.method.trim(), ...triple })),
  };
}

/** (max − min) / |median| of the samples' bases, a fraction: the definition of the 2026-11-28
 *  measure, so the two compare. null under two samples or on a zero median. */
export function samplesSpread(samples: ValuationSample[]): number | null {
  if (samples.length < 2) return null;
  const bases = samples.map((s) => s.base).sort((a, b) => a - b);
  const mid = bases.length / 2;
  const median = bases.length % 2 ? bases[Math.floor(mid)] : (bases[mid - 1] + bases[mid]) / 2;
  return median === 0 ? null : (bases[bases.length - 1] - bases[0]) / Math.abs(median);
}
