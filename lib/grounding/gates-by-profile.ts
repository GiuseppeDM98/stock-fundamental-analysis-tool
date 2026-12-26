// Which checks and warnings say something about a kind of company, and which cannot. Pure.
import type { GateCode } from "@/lib/grounding/gate-codes";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import type { ValuationProfile } from "@/types/grounding";

const EBITDA_BRIDGE_GATES: GateCode[] = ["basis_same", "multiple_vs_market", "trailing_forward", "roic_vs_wacc"];

/** The gates that have no meaning for a profile: not shown, not counted by any reader. Measured
 *  on five tickers on 2026-11-28: on a bank and an insurer these were unavailable in five runs of
 *  five, and a grey row that can never turn green tells the reader nothing. */
export const GATES_BY_PROFILE: Record<ValuationProfile, GateCode[]> = {
  operating: [],
  regulated: [], // the EBITDA-bridge ones when it is valued at EV/RAB
  holding: [...EBITDA_BRIDGE_GATES, "dcf_recompute"],
  financial: [...EBITDA_BRIDGE_GATES, "netdebt_trajectory", "dividend_coverage", "dcf_recompute"],
};

/** The gates to show and the codes left out of them, both in the order given.
 *  @param isOnRab the result's own method is EV/RAB: a network valued on its EBITDA keeps them. */
export function gatesForProfile<T extends { code: GateCode }>(gates: T[], profile: ValuationProfile, isOnRab: boolean): { shown: T[]; hidden: GateCode[] } {
  const skipped = new Set<GateCode>(profile === "regulated" && isOnRab ? EBITDA_BRIDGE_GATES : GATES_BY_PROFILE[profile]);
  return { shown: gates.filter((g) => !skipped.has(g.code)), hidden: gates.filter((g) => skipped.has(g.code)).map((g) => g.code) };
}

/** The dataset warnings about an EV/EBITDA bridge, silent where the company has no such bridge. */
export const WARNINGS_HIDDEN_BY_PROFILE: Record<ValuationProfile, ReconciliationWarning["code"][]> = {
  operating: [],
  regulated: [],
  holding: [],
  financial: ["missing_bridge_inputs", "no_multiples", "basis_unverifiable"],
};

/** Every place that shows a dataset's warnings, or writes them in a prompt, passes them through here. */
export function warningsForProfile(warnings: ReconciliationWarning[], profile: ValuationProfile): ReconciliationWarning[] {
  return warnings.filter((w) => !WARNINGS_HIDDEN_BY_PROFILE[profile].includes(w.code));
}
