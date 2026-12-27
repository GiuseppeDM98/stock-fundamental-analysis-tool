// How far a verdict can be trusted, counted by the code from what the run left behind
// (2026-12-25): its valuations, its cross-check, the lenses, the gates it failed, the place of
// the price among the scenarios and, since 2026-12-27, what is thin in its data. Until then one of these signals alone, the last,
// was shown, as a «weak signal» pill, on two lists.
//
// Pure, and blind to the investor: no field of ReliabilityInput comes from a position or a
// cost basis, and none may ever.
import type { DataWeakness } from "@/components/report/types";
import type { GateCode } from "@/lib/grounding/gate-codes";
import { methodFamily, methodKey, type MethodFamily } from "@/lib/grounding/method-family";
import type { Gate } from "@/lib/grounding/postcheck";
import type { SignalStrength } from "@/lib/report/signal";
import { withoutFloatNoise } from "@/lib/report/valuation";
import type { Reliability, ReliabilityReason } from "@/lib/report/valuation-read";
import { samplesSpread, type ValuationSample } from "@/lib/report/valuation-samples";
import { STATEMENT_FIELD_KIND, type FinancialField, type StatementKind } from "@/types/dataset";
import type { GroundedFinancials } from "@/types/grounding";

/** The gates that redo a sum, and the one that holds a bank's multiple to its own history: a
 *  failure means the numbers contradict themselves. A gate that compares with the market, or with
 *  a fact found on the web, is not here; nor is cross_check,
 *  whose distance is a signal of its own. */
export const ARITHMETIC_GATES: GateCode[] = [
  "units_match",
  "scenario_order",
  "sensitivity_center",
  "probabilities",
  "basis_same",
  "cross_check_basis",
  "cost_of_capital",
  "lever_basis",
  "dcf_recompute",
  "dividend_payable",
  "justified_ptbv",
];

// One method under two names, the sum of what a company owns: a holding's rule offers either,
// so five valuations split between them have not disagreed.
const ASSET_SUMS = ["nav", "sotp"];

const SPREAD_HIGH = 0.15; // the margin's own threshold
const CROSS_CHECK_FAR = 0.25; // the cross_check gate's own tolerance

export type ReliabilityInput = {
  samples: ValuationSample[];
  /** The analysis's own intrinsic base. */
  baseIntrinsic: number;
  crossCheckIntrinsic: number | null;
  /** The lenses' intrinsic bases; empty when none ran. */
  lensBases: number[];
  failedGates: GateCode[];
  /** How far the verdict stands out of the scenario cone; null without a comparable price. */
  signal: SignalStrength | null;
  /** What the run recorded as thin in its data (dataWeaknessOf); empty on a run saved before. */
  dataWeak: DataWeakness[];
};

// The history a multiple of the primary method is read against; a method without one has none.
const HISTORY_FIELD: Partial<Record<MethodFamily, "evEbitda" | "pe" | "pb">> = { evebitda: "evEbitda", pe: "pe", pb: "pb" };
const MIN_HISTORY_YEARS = 3;
const FINANCIAL_FIELDS = Object.keys(STATEMENT_FIELD_KIND) as FinancialField[];

/** What is thin in the data under a valuation: the server records it with the run, so an
 *  analysis saved before keeps the reasons it had.
 *  - a statement of the last year the method stands on has figures whose source nobody opened,
 *    or that name none: a research can leave a row without one (a DCF alone reads the cash flow);
 *  - the multiple's own history is under three years;
 *  - a check that redoes a sum could not, for a figure the dataset lacks (Gate.missingData). */
export function dataWeaknessOf(extract: GroundedFinancials, method: string, gates: Gate[]): DataWeakness[] {
  const weak: DataWeakness[] = [];
  const family = methodFamily(method);
  const last = extract.financials.at(-1);
  const statements: StatementKind[] = ["income", "balance", ...(family === "dcf" ? (["cashFlow"] as const) : [])];
  const hasFigures = (statement: StatementKind) => FINANCIAL_FIELDS.some((field) => STATEMENT_FIELD_KIND[field] === statement && last?.[field] != null);
  if (statements.some((statement) => hasFigures(statement) && !last?.sources[statement]?.verified)) weak.push("unverified_sources");
  const field = family ? HISTORY_FIELD[family] : undefined;
  if (field && extract.multiples.filter((m) => m[field] != null).length < MIN_HISTORY_YEARS) weak.push("history_short");
  if (gates.some((gate) => gate.status === "unavailable" && gate.missingData && ARITHMETIC_GATES.includes(gate.code))) weak.push("check_unavailable");
  return weak;
}

/** One reason per signal that is on, in a fixed order: none → high, one → medium, two or more
 *  → low. It never changes the verdict: the uncertainty is already in the price, through the
 *  margin (owner, 2026-11-29). With one sample (a provider that makes one valuation) the
 *  signals that compare samples are not counted. Every threshold is strict: a measure exactly
 *  on it is no reason, as for the margin. */
export function computeReliability(input: ReliabilityInput): Reliability {
  const { samples, baseIntrinsic, crossCheckIntrinsic, lensBases, failedGates, signal, dataWeak } = input;
  const reasons: ReliabilityReason[] = [];
  const comparesSamples = samples.length >= 2;

  if (comparesSamples) {
    const spread = samplesSpread(samples);
    if (spread != null && withoutFloatNoise(spread) > SPREAD_HIGH) reasons.push("samples_spread");
    // By family: "EV/EBITDA (peers)" beside "EV/EBITDA" is a wording, not another method.
    const methods = samples.filter((s) => s.method).map((s) => (ASSET_SUMS.includes(methodKey(s.method)) ? ASSET_SUMS[0] : methodKey(s.method)));
    if (new Set(methods).size > 1) reasons.push("methods_differ");
  }
  // On |base|, as the cross_check gate: a stock valued at zero or less, with a second method
  // that says 30, is where the two methods agree least (over a base of 0 any gap is infinite).
  if (crossCheckIntrinsic != null && crossCheckIntrinsic !== baseIntrinsic) {
    const distance = Math.abs(crossCheckIntrinsic - baseIntrinsic) / Math.abs(baseIntrinsic);
    if (withoutFloatNoise(distance) > CROSS_CHECK_FAR) reasons.push("cross_check_far");
  }
  if (comparesSamples) {
    const bases = samples.map((s) => s.base);
    const [low, high] = [Math.min(...bases), Math.max(...bases)];
    if (lensBases.some((b) => b < low || b > high)) reasons.push("lens_outside");
  }
  if (failedGates.some((g) => ARITHMETIC_GATES.includes(g))) reasons.push("gate_failed");
  if (signal === "low") reasons.push("weak_signal");
  if (dataWeak.length > 0) reasons.push("data_weak");

  return { level: reasons.length === 0 ? "high" : reasons.length === 1 ? "medium" : "low", reasons };
}
