// The margin of safety of an analysis, computed from the valuation and the company
// (2026-12-25). Until then the user picked it with a slider, 25% by habit: too wide on a
// regulated network whose bear case sat 20% under its base, too thin on a micro cap whose
// bear sat 49% under. The model now declares intrinsic values and two judgments on closed
// levels; the points below, and the buy price, are the code's.
//
// Pure, and blind to the investor: nothing here comes from a position, a cost basis or a
// preferred margin, and no field of MosInput may ever.
import type { AnalystResult } from "@/components/report/types";
import { withoutFloatNoise, type Triple } from "@/lib/report/valuation";
import { samplesSpread, type ValuationSample } from "@/lib/report/valuation-samples";

export const JUDGMENT_LEVELS = ["low", "medium", "high"] as const;
export type JudgmentLevel = (typeof JUDGMENT_LEVELS)[number];
/** What the model says of the business, never of the price: `note` holds a sentence each. */
export type ValuationJudgments = { cyclicality: JudgmentLevel; predictability: JudgmentLevel; note: string };

export const MOS_FACTOR_CODES = [
  "base",
  "scenario_width",
  "cross_check_far",
  "samples_spread",
  "small_cap",
  "cyclical",
  "unpredictable",
] as const;
export type MosFactorCode = (typeof MOS_FACTOR_CODES)[number];
/** `value` is the measure behind the points: a ratio, a market cap, a level; null when the
 *  measure could not be taken (the factor then gives no points). */
export type MosFactor = { code: MosFactorCode; points: number; value: number | JudgmentLevel | null };
export type MarginOfSafety = { percent: number; factors: MosFactor[] };

export const MOS_BASE = 15;
export const MOS_CAP = 40;
const WIDE = 0.5; // (highest − lowest scenario) / base
const VERY_WIDE = 0.8;
const CROSS_CHECK_FAR = 0.25; // the cross_check gate's own tolerance
const SPREAD_HIGH = 0.15;
// In the analysis's own currency, never converted: 300 million pounds and 300 million
// euros pass the same threshold (owner, 2026-11-29).
const SMALL_CAP = 300_000_000;

export type MosInput = {
  intrinsic: Triple;
  crossCheckIntrinsic: number | null;
  samples: ValuationSample[];
  /** Price × shares, in the analysis's currency; null when it cannot be computed. */
  marketCap: number | null;
  judgments: ValuationJudgments | null;
};

/** The margin of safety of an analysis: 15, plus points for what makes the estimate less
 *  sure, capped at 40 (owner, 2026-11-29). Every threshold is strict: a measure exactly on
 *  it gives no points. */
export function computeMarginOfSafety(input: MosInput): MarginOfSafety {
  const { intrinsic, crossCheckIntrinsic, samples, marketCap, judgments } = input;
  // Without the noise, or 1.5 against 1.2 (exactly 25%) would read as over 25%.
  // Highest minus lowest: three scenarios written out of order are no less wide.
  const values = [intrinsic.bear, intrinsic.base, intrinsic.bull];
  const width = intrinsic.base > 0 ? withoutFloatNoise((Math.max(...values) - Math.min(...values)) / intrinsic.base) : null;
  const cross = crossCheckIntrinsic != null && intrinsic.base > 0 ? withoutFloatNoise(Math.abs(crossCheckIntrinsic - intrinsic.base) / intrinsic.base) : null;
  const rawSpread = samplesSpread(samples);
  const spread = rawSpread == null ? null : withoutFloatNoise(rawSpread);
  const factors: MosFactor[] = [
    { code: "base", points: MOS_BASE, value: null },
    { code: "scenario_width", points: width == null ? 0 : width > VERY_WIDE ? 10 : width > WIDE ? 5 : 0, value: width },
    { code: "cross_check_far", points: cross != null && cross > CROSS_CHECK_FAR ? 5 : 0, value: cross },
    { code: "samples_spread", points: spread != null && spread > SPREAD_HIGH ? 5 : 0, value: spread },
    { code: "small_cap", points: marketCap != null && marketCap < SMALL_CAP ? 5 : 0, value: marketCap },
    { code: "cyclical", points: judgments?.cyclicality === "high" ? 5 : 0, value: judgments?.cyclicality ?? null },
    { code: "unpredictable", points: judgments?.predictability === "low" ? 5 : 0, value: judgments?.predictability ?? null },
  ];
  const percent = Math.min(MOS_CAP, factors.reduce((sum, f) => sum + f.points, 0));
  return { percent, factors };
}

const PRUDENT_CYCLICALITY: JudgmentLevel[] = ["high", "medium", "low"];
const PRUDENT_PREDICTABILITY: JudgmentLevel[] = ["low", "medium", "high"];

function majority(levels: JudgmentLevel[], prudentFirst: JudgmentLevel[]): JudgmentLevel | null {
  if (levels.length === 0) return null;
  const count = (l: JudgmentLevel) => levels.filter((x) => x === l).length;
  // Listed most prudent first, and the sort is stable: on a tie the more prudent level wins.
  return [...prudentFirst].sort((a, b) => count(b) - count(a))[0];
}

/** The two judgments by majority across the samples that declared them; null when none did.
 *  @param note the sentence kept with them. */
export function majorityJudgments(all: (ValuationJudgments | undefined)[], note: string): ValuationJudgments | null {
  const declared = all.filter((j): j is ValuationJudgments => j != null);
  const cyclicality = majority(declared.map((j) => j.cyclicality), PRUDENT_CYCLICALITY);
  const predictability = majority(declared.map((j) => j.predictability), PRUDENT_PREDICTABILITY);
  return cyclicality && predictability ? { cyclicality, predictability, note } : null;
}

/** Writes each scenario's buy price from its declared intrinsic value, never rounded to the
 *  cents (a share worth 0.12 would lose a tenth of its price to them).
 *  @throws on a scenario without a finite `intrinsic`: a caller's error. */
export function applyMarginOfSafety<T extends AnalystResult>(result: T, percent: number): T {
  const priced = (s: T["base"]): T["base"] => {
    if (s.intrinsic == null || !Number.isFinite(s.intrinsic)) throw new Error("applyMarginOfSafety: scenario without an intrinsic value");
    return { ...s, fairValue: withoutFloatNoise(s.intrinsic * (1 - percent / 100)) };
  };
  return { ...result, bull: priced(result.bull), base: priced(result.base), bear: priced(result.bear) };
}
