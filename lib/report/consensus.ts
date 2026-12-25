// The analyst lenses on a saved analysis: which columns hold each one's opinion, and the
// range of their values.
//
// The lenses are second opinions shown beside the number, and never enter it: until
// 2026-12-25 the verdict was measured on the mean of the analysis and every lens, but two
// lenses out of three valued the company with another method, and a mean of different methods
// is not a valuation. This module is the single source of the angle→column mapping, so reads
// (here) and writes (lib/analyses-store.ts) agree.
//
// Pure: no I/O, no server-only imports — safe on client and server alike.

import type { SavedAnalysis, AnalystAngle } from "@/types/analysis";
import { ANALYST_ANGLES } from "@/types/analysis";
import { grossUpToIntrinsic, type Triple } from "@/lib/report/valuation";

/** The SavedAnalysis / DB column names holding one analyst's opinion. */
export type AnalystColumns = {
  bull: keyof SavedAnalysis;
  base: keyof SavedAnalysis;
  bear: keyof SavedAnalysis;
  method: keyof SavedAnalysis;
  critique: keyof SavedAnalysis;
  // Blind-first (Phase-1) commitment — JSON blob, not a
  // scalar like the four fields above.
  blind: keyof SavedAnalysis;
  // The lens's FINAL sanitized JSON block — also a blob.
  result: keyof SavedAnalysis;
};

// skeptic keeps the legacy `review*` prefix (it shipped as the sole reviewer, before the
// panel existed); optimist/quality use their own prefixes.
export const ANALYST_COLUMNS: Record<AnalystAngle, AnalystColumns> = {
  skeptic: {
    bull: "reviewFairValueBull",
    base: "reviewFairValueBase",
    bear: "reviewFairValueBear",
    method: "reviewValuationMethod",
    critique: "reviewMd",
    blind: "reviewBlindJson",
    result: "reviewResultJson",
  },
  optimist: {
    bull: "optimistFairValueBull",
    base: "optimistFairValueBase",
    bear: "optimistFairValueBear",
    method: "optimistValuationMethod",
    critique: "optimistCritiqueMd",
    blind: "optimistBlindJson",
    result: "optimistResultJson",
  },
  quality: {
    bull: "qualityFairValueBull",
    base: "qualityFairValueBase",
    bear: "qualityFairValueBear",
    method: "qualityValuationMethod",
    critique: "qualityCritiqueMd",
    blind: "qualityBlindJson",
    result: "qualityResultJson",
  },
};

/** One analyst's buy-target triple, or null when that lens has no numbers to compare: it has
 *  not reached its final request, or it answered in another currency (saveLensResult). */
export function analystTriple(a: SavedAnalysis, angle: AnalystAngle): Triple | null {
  const c = ANALYST_COLUMNS[angle];
  const bear = a[c.bear] as number | null | undefined;
  const base = a[c.base] as number | null | undefined;
  const bull = a[c.bull] as number | null | undefined;
  if (bear == null || base == null || bull == null) return null;
  return { bear, base, bull };
}

/** Every analyst lens that has produced a full valuation, in display order. */
export function presentAnalysts(a: SavedAnalysis): { angle: AnalystAngle; triple: Triple }[] {
  const out: { angle: AnalystAngle; triple: Triple }[] = [];
  for (const angle of ANALYST_ANGLES) {
    const triple = analystTriple(a, angle);
    if (triple) out.push({ angle, triple });
  }
  return out;
}

/** The lenses' intrinsic bases, in ANALYST_ANGLES order; empty when no lens ran. */
export function lensBases(a: SavedAnalysis): number[] {
  const mos = (a.mosPercent ?? 0) / 100;
  return presentAnalysts(a).map(({ triple }) => grossUpToIntrinsic(triple.base, mos));
}

export type LensRange = { low: number; high: number; count: number };

/** The lenses' intrinsic bases as a range, in the analysis's currency; null when no lens ran. */
export function lensRange(a: SavedAnalysis): LensRange | null {
  const bases = lensBases(a);
  return bases.length ? { low: Math.min(...bases), high: Math.max(...bases), count: bases.length } : null;
}
