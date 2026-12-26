// The codes of the deterministic gates, as values: a leaf module, so the reader of a saved
// result (lib/report/parse-deep-value-json.ts) can tell a known code from an unknown one
// without importing lib/grounding/postcheck.ts, which imports that reader.

export const GATE_CODES = [
  "basis_same",
  "horizon_consistent",
  "bear_breaks_price",
  "multiple_vs_market",
  "trailing_forward",
  "netdebt_trajectory",
  "roic_vs_wacc",
  "probabilities",
  "cross_check",
  "cross_check_basis", // the cross-check's OWN same-basis check — see CrossCheckBridgeCheck
  "kill_price", // analyst lenses only
  // 2026-10: contract-only gates — they need no dataset, so every analysis gets them.
  "scenario_order",
  "method_distinct",
  "sensitivity_center",
  "dividend_coverage",
  "units_match",
  // 2026-12-24: the declared levers (lib/grounding/declared-levers.ts).
  "cost_of_capital",
  "fixed_inputs",
  "lever_basis",
  "dcf_recompute",
  // 2026-12-25: the methods the profile sets and the dividends (lib/grounding/method-rule.ts).
  "method_by_profile",
  "implied_return",
  "dividend_payable",
  "justified_ptbv", // banks and insurers only
  "sections_present", // from the Markdown, via checkReportStructure — never in checkValuationBridges' array
] as const;

export type GateCode = (typeof GATE_CODES)[number];

export function isGateCode(value: unknown): value is GateCode {
  return typeof value === "string" && (GATE_CODES as readonly string[]).includes(value);
}
