// Shared valuation result shape — parsed from the AI's final ```json block (older saved
// reports carry it at the top instead), either live (deep-value-panel), from the sanitized
// Analysis.resultJson column, or reconstructed from a saved Analysis.reportMd.

import type { ValuationProfile } from "@/types/grounding";
import type { GateCode } from "@/lib/grounding/gate-codes";
import type { MarginOfSafety, ValuationJudgments } from "@/lib/report/margin-of-safety";
import type { DataGap, UnvaluableReason } from "@/lib/report/valuability";
import type { ValuationSample } from "@/lib/report/valuation-samples";

/**
 * A scenario's declared value bridge. The prompt asks for it in every mode and for every
 * method (2026-10: equity-value methods declare netDebt = minorities = 0, SOTP and NAV
 * omit the multiple); it stays optional here because reports saved before then have none.
 * `fairValue` on `Scenario` is a MoS-adjusted buy target; `intrinsicPerShare` here is the
 * PRE-MoS value the bridge arithmetic produces — never the same number as `fairValue`
 * unless MoS is 0 (comparing them directly would fail every check:
 * lib/grounding/postcheck.ts grosses `fairValue` up via `grossUpToIntrinsic` before
 * comparing it against this field, precisely because they are NOT interchangeable).
 * `multiple` is absent for DCF/DDM/NAV/SOTP/Residual Income, where no single
 * multiple applies to the driver; on EV/RAB it is the premium on the asset base, declared since
 * 2026-12-25 and omitted before.
 */
export type ValuationBridge = {
  driver: string;
  driverValue: number;
  /** The fiscal year driverValue refers to — feeds the horizon_consistent gate (bull/base/
   *  bear must be underwritten to the same year) and the trailing_forward gate (a forward
   *  driverYear isn't directly comparable to a trailing historical distribution). */
  driverYear: number;
  multiple?: number;
  netDebt: number;
  minorities: number;
  shares: number;
  /** Banks and insurers: capital above the company's own target that management has said it will
   *  return or deploy, added to the equity value before dividing by the shares. Declared by the
   *  model and shown; the code cannot verify its amount. On a scenario's bridge only. */
  excessCapital?: number;
  intrinsicPerShare: number;
};

export type Scenario = {
  /** The buy price: the intrinsic value after the analysis's margin of safety. Written by the
   *  server since 2026-12-25 (the model declares the intrinsic value alone), by the model
   *  before. On a run that could not value the stock it is the intrinsic value itself: there is
   *  no margin and no buy price there. */
  fairValue: number;
  /** The intrinsic value the model declared, before any margin. Absent on a result saved
   *  before 2026-12-25: grossUpToIntrinsic(fairValue) then. */
  intrinsic?: number;
  /** 0..1 — bull+base+bear should sum to ≈1. Feeds the probabilities gate and
   *  PostCheck.expectedValue. Optional: absent on older saved reports and on any report
   *  where the model didn't declare one. */
  probability?: number;
  bridge?: ValuationBridge;
};

/** The model's own valuation-lever inputs — feeds the roic_vs_wacc gate. Optional/nullable
 *  throughout: unvalidated LLM output, absent on reports that predate this field. Every lever is in PERCENTAGE POINTS (8.5 = 8.5%), as the prompt states: the
 *  sanitizer nulls a value outside [-50, 100], which is how a fraction (0.085) or a
 *  basis-point figure (850) shows up. */
export type ValuationAssumptions = {
  wacc: number | null; // percentage points
  roic: number | null; // percentage points, on invested capital — not ROE
  terminalGrowth: number | null; // percentage points
};

/** A second, structurally different valuation method the model is required to produce and
 *  reconcile against the primary one (rigor check 17, "second method mandatory") — feeds
 *  the cross_check gate. */
export type CrossCheck = {
  method: string; // e.g. "DDM" | "EV/RAB" | "SOTP" — different from the primary `method`
  intrinsicPerShare: number; // BASE scenario, pre-MoS
  reconciliation: string; // 1-2 sentences: why the two methods diverge
  /** The cross-check's OWN value bridge — requested of every report since 2026-10 (only
   *  of the ones with a dataset before), with `multiple` omitted when the cross-check method has none (e.g.
   *  DDM). Lets lib/grounding/postcheck.ts verify
   *  the cross-check's own arithmetic and same-basis-ness, the same way it does for
   *  bull/base/bear. `intrinsicPerShare` is deliberately NOT
   *  repeated here — it's the field above, shared with the recomputed value. Added after a
   *  live run (Webuild) showed the primary method can have no `multiple` to basis-check at
   *  all (DCF/DDM) while the cross-check is exactly where an unverified basis mismatch
   *  surfaces (the basis_same gate is "unavailable" in that case — this bridge is what
   *  the cross_check_basis gate checks instead). */
  bridge?: Omit<ValuationBridge, "intrinsicPerShare" | "excessCapital">;
};

export type SensitivityLever = { name: string; values: [number, number, number] };

/** 3×3 grid declared by the model: rows follow leverA.values, columns leverB.values; the
 *  centre cell [1][1] must equal the BASE intrinsic value — the prompt demands it and the
 *  sensitivity_center gate (lib/grounding/postcheck.ts) checks it, plus a monotonic centre
 *  row and column.
 *  The model's own grid, with levers of its choosing — distinct from the dataset anchors'
 *  grid, which the code computes on historical multiples as a control. */
export type Sensitivity = {
  leverA: SensitivityLever;
  leverB: SensitivityLever;
  intrinsicPerShare: [[number, number, number], [number, number, number], [number, number, number]];
};

export type DividendPathYear = {
  year: number;
  bull: number;
  base: number;
  bear: number;
  /** What pays each scenario's dividend: its earnings (or free cash flow, `coverKind`) per
   *  share, below zero for a scenario in loss. Absent on a report saved before 2026-12-25. */
  cover?: { bull: number; base: number; bear: number };
};

/** The model's dividend outlook. null when the company pays no dividend. */
export type DividendPath = {
  policy: string; // one sentence: stated payout policy, or "none stated"
  lastDps: number; // total ORDINARY DPS of the latest COMPLETE fiscal year (interim + final, specials excluded)
  path: [DividendPathYear, DividendPathYear, DividendPathYear]; // next 3 fiscal years, annual totals on the same basis; year = the fiscal year's END year
  longTermGrowth?: number; // percentage points: the dividend's growth after the third year
  coverKind?: "eps" | "fcf"; // what every `cover` of the path is
};

/** The scale of every monetary figure inside the bridges (shares on the same scale). */
export type ValuationUnits = "billions" | "millions" | "thousands" | "units";

/** The cost of capital, piece by piece, as the model used it. Every rate, `taxRate` and
 *  `debtWeight` are in PERCENTAGE POINTS; `beta` is a pure number. For an equity method
 *  debtWeight is 0, costOfDebt and taxRate are null and wacc equals costOfEquity. The
 *  cost_of_capital gate redoes the sum; fixed_inputs compares the inputs with the facts of
 *  the web update. */
export type CostOfCapital = {
  riskFree: number | null;
  equityRiskPremium: number | null;
  beta: number | null;
  extraPremium: number | null;
  costOfEquity: number | null;
  costOfDebt: number | null;
  taxRate: number | null;
  debtWeight: number | null;
  wacc: number | null;
};

/** Where the multiple of the base case comes from. "history": `anchorValue` is a statistic of
 *  the company's own history as the prompt prints it; "formula": the justified P/B, from
 *  `roe` and `growth` in percentage points. The lever_basis gate can redo those two only. */
export type LeverBasis = {
  kind: "history" | "peers" | "formula" | "judgment";
  anchorValue: number | null;
  roe: number | null;
  growth: number | null;
  // A bank or an insurer alone: the net income `roe` stands on, in the unit of `units`.
  normalizedNetIncome?: number | null;
  note: string;
};

export type DcfScenario = { flows: number[]; discountRate: number; terminalGrowth: number; enterpriseValue: number };

/** The flows of a DCF that is the PRIMARY method, in the unit of `units`: discounted at the end
 *  of each year, with a Gordon terminal value on the last one (the prompt's convention, which
 *  recomputeDcf follows). On FCFE `enterpriseValue` is the equity value. */
export type DcfDeclaration = {
  flowKind: "FCFF" | "FCFE";
  perimeter: string;
  firstYear: number;
  bull: DcfScenario;
  base: DcfScenario;
  bear: DcfScenario;
};

/** What the server recorded of the run that fixed the numbers (2026-12-25): every valid
 *  valuation it weighed, sorted by base intrinsic value (the result is the median one), and
 *  the gates the chosen one failed at the price of the run. `profile` is the one the methods were
 *  set by: the dataset's can be corrected later, and this analysis is still judged by its own.
 *  With `unvaluable` the gates were not run on it: `failedGates` is empty, and says nothing. */
export type RunFacts = {
  samples: ValuationSample[];
  failedGates: GateCode[];
  profile?: ValuationProfile;
  /** Why the valuation is no price to buy at (lib/report/valuability.ts); absent when it is one. */
  unvaluable?: UnvaluableReason[];
  /** With `data_insufficient`: what the dataset lacked. */
  dataGaps?: DataGap[];
  /** What is thin in the data the valuation stood on; absent when nothing is, and on a run
   *  saved before 2026-12-27. */
  dataWeak?: DataWeakness[];
};

export const DATA_WEAKNESSES = ["unverified_sources", "history_short", "check_unavailable"] as const;
export type DataWeakness = (typeof DATA_WEAKNESSES)[number];

export type DeepValueResult = {
  method: string;
  sector: string;
  currency: string;
  units?: ValuationUnits;
  bull: Scenario;
  base: Scenario;
  bear: Scenario;
  assumptions?: ValuationAssumptions; // percentage points (8.5 = 8.5%)
  crossCheck?: CrossCheck;
  sensitivity?: Sensitivity;
  /** null = the model declared a non-payer; undefined = not declared (older reports, the
   *  analyst lenses, or a malformed block). */
  dividends?: DividendPath | null;
  /** The declared levers (2026-12-24). A lens declares its cost of capital (2026-12-25), the
   *  basis of its multiple on a bank or an insurer alone, and never a DCF's flows. */
  costOfCapital?: CostOfCapital;
  leverBasis?: LeverBasis;
  dcf?: DcfDeclaration;
  /** How cyclical and how predictable the business is, on closed levels: asked of the
   *  valuation only. On a saved analysis, the majority of its samples. */
  judgments?: ValuationJudgments;
  /** The margin the buy prices were written with, and the points it is made of. Written and
   *  read back like `contract`, never kept from a model's text. Absent on a result whose
   *  margin the user chose, and on a lens (it takes the analysis's). */
  marginOfSafety?: MarginOfSafety;
  /** The contract the numbers were written under (VALUATION_CONTRACT). Written by the server
   *  when the valuation ends, and when a lens's first and last phase end (2026-12-25); read
   *  back by readSavedResult and parseBlindJson: the sanitizer never keeps it from a model's
   *  text. Absent on a result saved before it. */
  contract?: number;
  /** Written by the server and read back only by readSavedResult, never kept from a model's
   *  text. Absent on a result saved before it, and on a lens. */
  run?: RunFacts;
};

/** Analyst-lens-only fields, layered on top of DeepValueResult — the shape one lens's JSON
 *  block actually carries. Everything else in a lens's block is identical to
 *  DeepValueResult. */
export type AnalystResult = DeepValueResult & {
  /** Skeptic lens only. The market price at which the BASE thesis is disproved, never the
   *  bear value written again. null ONLY when the lens
   *  explicitly declares it cannot construct one — never a silent omission. Feeds the
   *  kill_price gate. */
  killPrice?: number | null;
  /** Skeptic lens only. Why no kill price could be constructed — set together with a null
   *  `killPrice` when the lens explicitly declines (e.g. a thesis that has no single price
   *  trigger). A null killPrice WITH a non-empty note is an honest "unavailable" for the
   *  kill_price gate; a null WITHOUT one is a silent omission and fails it. */
  killPriceNote?: string;
  /** Blind-first mode only — the machine-readable drift between the lens's blind
   *  (pre-report) commitment and its final (post-report) one. Empty array = no revisions,
   *  not "not applicable". */
  revisions?: { scenario: "bull" | "base" | "bear"; from: number; to: number; reason: string }[];
};
