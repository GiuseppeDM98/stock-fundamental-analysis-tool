// Shared parser for the JSON block that both the Deep Value analysis and the analyst
// lenses emit (` ```json … ``` `). Extracted here because the same regex and JSON.parse
// were duplicated across the live panel, the saved-review component and the saved-analysis
// detail page; every surface now goes through this one parser.
//
// Where the block sits (2026-10): the model researches first, then writes the report (or
// critique) and emits the JSON block as the very LAST thing, so the numbers restate what
// the prose already argued and the report can stream from its first heading. Reports saved
// before then carry ONE block at the top. Reading the LAST fence serves both: an older
// report's only block is also its last.
//
// It never throws: an absent or unparseable block yields null, and a parseable one is
// shape-sanitized field by field (see sanitizeDeepValueResult) rather than cast.
import { DATA_WEAKNESSES } from "@/components/report/types";
import type {
  AnalystResult,
  CostOfCapital,
  CrossCheck,
  DcfDeclaration,
  DcfScenario,
  DividendPath,
  DividendPathYear,
  LeverBasis,
  RunFacts,
  Scenario,
  Sensitivity,
  SensitivityLever,
  ValuationAssumptions,
  ValuationBridge,
  ValuationUnits,
} from "@/components/report/types";
import { VALUATION_PROFILES } from "@/types/grounding";
import { isGateCode } from "@/lib/grounding/gate-codes";
import {
  JUDGMENT_LEVELS,
  MOS_CAP,
  MOS_FACTOR_CODES,
  type JudgmentLevel,
  type MarginOfSafety,
  type MosFactor,
  type MosFactorCode,
  type ValuationJudgments,
} from "@/lib/report/margin-of-safety";
import { DATA_GAPS, UNVALUABLE_REASONS } from "@/lib/report/valuability";
import { VALUATION_SAMPLES, type ValuationSample } from "@/lib/report/valuation-samples";

/** What the parser can prove about a JSON block: every scenario may be missing, because
 *  sanitizeDeepValueResult legitimately drops a malformed one (reproduced on a missing
 *  `bear`, 2026-10-11). Consumers that dereference `.bull/.base/.bear` must narrow through
 *  hasFullTriple first — the compiler refuses a bare dereference on this type. */
export type ParsedAnalystResult = Omit<AnalystResult, "bull" | "base" | "bear"> &
  Partial<Pick<AnalystResult, "bull" | "base" | "bear">> & {
    // A lens's blind commitment carries the short rationale the model wrote after its JSON
    // (persisted with it since 2026-10-27, so Phase 2 can be sent the commitment it
    // reasons from). Never present on a report.
    rationale?: string;
    // The quote Phase 1 worked on (null: the quote failed), written by the verify route next to
    // the commitment and read back by parseBlindJson only — never kept from a model block.
    phase1Quote?: Phase1Quote;
  };

/** The live quote a lens's Phase 1 was built on. Phase 2 reuses it (2026-11-20): the price
 *  sits in the system prompt's market-implied anchors, so a quote that moved between the two
 *  requests changed the prefix and the prompt cache never served Phase 2 (a few cents
 *  during market hours were enough). */
export type Phase1Quote = { price: number; currency: string } | null;

/** The longest rationale kept: a margin over the 200 words the prompt asks for, in any of
 *  the product's languages. */
export const RATIONALE_MAX_CHARS = 2500;

/** The ONLY door to any consumer that needs the full triple (ReportShell, the save request,
 *  the analyst PATCH, the gates). */
export function hasFullTriple(result: ParsedAnalystResult | null): result is AnalystResult {
  return !!result && !!result.bull && !!result.base && !!result.bear;
}

/** Whether every scenario declares its intrinsic value: what a fresh valuation or a lens must
 *  do to count (the buy price is the server's to write). False on a result saved before
 *  2026-12-25, which holds buy prices alone. */
export function hasDeclaredIntrinsic(result: AnalystResult): boolean {
  return [result.bull, result.base, result.bear].every((s) => s.intrinsic != null && Number.isFinite(s.intrinsic));
}

// Every fenced JSON block in the text. Kept in sync with stripJsonBlock below — same fence
// convention.
const JSON_BLOCK_RE_GLOBAL = /```json\n([\s\S]*?)\n```/g;

// Sentinel lines the prompts ask the model to write right before the report / the critique
// (lib/ai/deep-value-prompts.ts). Everything before them is research chatter the routes
// discard (lib/ai/stream-gate.ts). A line rather than the `## 1.` heading because it does
// not depend on the report language or on the section numbering. The routes drop the
// marker itself, but stripJsonBlock removes any repeat too: react-markdown renders an HTML
// comment as visible text (no skipHtml), so a stray marker would show on screen.
export const REPORT_START_MARKER = "<!--report-->";
export const CRITIQUE_START_MARKER = "<!--critique-->";
// The web update's notes start after this line (2026-11-22): its searches come first, and
// whatever the model writes between them is dropped by the route's gate.
export const NOTES_START_MARKER = "<!--notes-->";

/** The saved report: its two parts, then the valuation's JSON as the last fence — where every
 *  reader of an older report already looks for it. The numbers are the valuation's, fixed
 *  before the report was written: a fence the model wrote in the report is never the last. */
export function withResultFence(reportMd: string, resultJson: string): string {
  return `${reportMd.trimEnd()}\n\n\`\`\`json\n${JSON.stringify(JSON.parse(resultJson), null, 2)}\n\`\`\`\n`;
}

// ─── Shape sanitization ────────────────────────────────────────────────────────────
// The JSON block is untrusted model output: a field can be null, a string, an array or
// simply missing, and a bare `as DeepValueResult` cast would carry that garbage into the
// deterministic gates and the UI (where a `.toFixed` on a string throws mid-render). The
// rule below is "drop, never repair": a malformed optional sub-object becomes undefined,
// so every consumer degrades to its "not declared" path instead of computing on a wrong
// type. Nothing is coerced (no "12.5" → 12.5): a number that arrives as a string is a
// sign the block was mangled, and silently accepting it would hide that.

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** The fields every bridge shares (scenario and cross-check alike). Any required numeric
 *  field that isn't a finite number invalidates the whole bridge — a bridge with one
 *  missing term can't be recomputed, and a partial one would read as verified. */
function sanitizeBridgeCore(raw: unknown): CrossCheck["bridge"] {
  if (!isObject(raw)) return undefined;
  const driverValue = finiteNumber(raw.driverValue);
  const driverYear = finiteNumber(raw.driverYear);
  const netDebt = finiteNumber(raw.netDebt);
  const minorities = finiteNumber(raw.minorities);
  const shares = finiteNumber(raw.shares);
  if (driverValue === undefined || driverYear === undefined || netDebt === undefined || minorities === undefined || shares === undefined) {
    return undefined;
  }
  const bridge: NonNullable<CrossCheck["bridge"]> = {
    driver: typeof raw.driver === "string" ? raw.driver : "",
    driverValue,
    driverYear,
    netDebt,
    minorities,
    shares,
  };
  // `multiple` is legitimately absent for DCF/DDM — an invalid one is treated the same.
  const multiple = finiteNumber(raw.multiple);
  if (multiple !== undefined) bridge.multiple = multiple;
  return bridge;
}

function sanitizeScenarioBridge(raw: unknown): ValuationBridge | undefined {
  const core = sanitizeBridgeCore(raw);
  const intrinsicPerShare = isObject(raw) ? finiteNumber(raw.intrinsicPerShare) : undefined;
  if (!core || intrinsicPerShare === undefined) return undefined;
  // Dropped alone when it is not an amount: the bridge then stands without it, and its own sum
  // says whether the value was built on it.
  const excessCapital = isObject(raw) ? finiteNumber(raw.excessCapital) : undefined;
  return { ...core, ...(excessCapital !== undefined && excessCapital >= 0 && { excessCapital }), intrinsicPerShare };
}

/**
 * Validates one bull/base/bear entry, in either of the two shapes it is read in:
 * - from the model, `intrinsicValue`: kept as `intrinsic`, and as a provisional `fairValue`
 *   until the server writes the buy price; a `fairValue` written beside it is ignored;
 * - from a saved row (or a report older than 2026-12-25), `fairValue`, with `intrinsic` when
 *   the row carries it.
 * An entry with neither figure finite is not a scenario and is dropped (undefined); its
 * optional `probability`/`bridge` are dropped individually when malformed.
 */
export function sanitizeScenario(raw: unknown): Scenario | undefined {
  if (!isObject(raw)) return undefined;
  const declared = finiteNumber(raw.intrinsicValue);
  const fairValue = declared ?? finiteNumber(raw.fairValue);
  if (fairValue === undefined) return undefined;
  const scenario: Scenario = { fairValue };
  const intrinsic = declared ?? finiteNumber(raw.intrinsic);
  if (intrinsic !== undefined) scenario.intrinsic = intrinsic;
  const probability = finiteNumber(raw.probability);
  if (probability !== undefined) scenario.probability = probability;
  const bridge = sanitizeScenarioBridge(raw.bridge);
  if (bridge) scenario.bridge = bridge;
  return scenario;
}

/** A lever in percentage points: the prompt asks for 8.5, not 0.085. Anything outside
 *  [-50, 100] is a unit error (a WACC of 850 is basis points), not a judgment to keep. */
function percentagePoints(value: unknown): number | null {
  const n = finiteNumber(value);
  return n !== undefined && n >= -50 && n <= 100 ? n : null;
}

/** Each lever is independently nullable; a non-object `assumptions` is dropped whole. */
export function sanitizeAssumptions(raw: unknown): ValuationAssumptions | undefined {
  if (!isObject(raw)) return undefined;
  return {
    wacc: percentagePoints(raw.wacc),
    roic: percentagePoints(raw.roic),
    terminalGrowth: percentagePoints(raw.terminalGrowth),
  };
}

/** Each piece is independently nullable, so the cost_of_capital gate can say one is missing; a
 *  non-object is dropped whole. A fraction (0.085) stays what it is, for the gate to fail. */
export function sanitizeCostOfCapital(raw: unknown): CostOfCapital | undefined {
  if (!isObject(raw)) return undefined;
  const beta = finiteNumber(raw.beta);
  return {
    riskFree: percentagePoints(raw.riskFree),
    equityRiskPremium: percentagePoints(raw.equityRiskPremium),
    beta: beta !== undefined && beta > 0 && beta < 5 ? beta : null,
    extraPremium: percentagePoints(raw.extraPremium),
    costOfEquity: percentagePoints(raw.costOfEquity),
    costOfDebt: percentagePoints(raw.costOfDebt),
    taxRate: percentagePoints(raw.taxRate),
    debtWeight: percentagePoints(raw.debtWeight),
    wacc: percentagePoints(raw.wacc),
  };
}

const LEVER_KINDS = new Set<LeverBasis["kind"]>(["history", "peers", "formula", "judgment"]);
// Declared prose, read by the report's writer in the JSON and shown on no page: bounded,
// never a reason to drop.
const DECLARED_TEXT_MAX_CHARS = 300;

/** An unknown `kind` drops the declaration whole: without it no figure in it has a meaning. */
export function sanitizeLeverBasis(raw: unknown): LeverBasis | undefined {
  if (!isObject(raw) || typeof raw.kind !== "string" || !LEVER_KINDS.has(raw.kind as LeverBasis["kind"])) return undefined;
  return {
    kind: raw.kind as LeverBasis["kind"],
    anchorValue: finiteNumber(raw.anchorValue) ?? null,
    roe: percentagePoints(raw.roe),
    growth: percentagePoints(raw.growth),
    ...("normalizedNetIncome" in raw && { normalizedNetIncome: finiteNumber(raw.normalizedNetIncome) ?? null }),
    note: typeof raw.note === "string" ? raw.note.slice(0, DECLARED_TEXT_MAX_CHARS) : "",
  };
}

const JUDGMENT_NOTE_MAX_CHARS = 400;

function isJudgmentLevel(value: unknown): value is JudgmentLevel {
  return (JUDGMENT_LEVELS as readonly unknown[]).includes(value);
}

/** Both levels from the closed list, or nothing: one judgment alone would be counted with the
 *  other missing. Case and spaces are forgiven: "High" is the same word, and losing it would
 *  take points off the margin, the imprudent side. */
export function sanitizeJudgments(raw: unknown): ValuationJudgments | undefined {
  if (!isObject(raw)) return undefined;
  const [cyclicality, predictability] = [raw.cyclicality, raw.predictability].map((v) => (typeof v === "string" ? v.trim().toLowerCase() : v));
  if (!isJudgmentLevel(cyclicality) || !isJudgmentLevel(predictability)) return undefined;
  return {
    cyclicality,
    predictability,
    note: typeof raw.note === "string" ? raw.note.slice(0, JUDGMENT_NOTE_MAX_CHARS) : "",
  };
}

const DCF_MIN_FLOWS = 5;
const DCF_MAX_FLOWS = 10;

function sanitizeDcfScenario(raw: unknown): DcfScenario | undefined {
  if (!isObject(raw) || !Array.isArray(raw.flows)) return undefined;
  const flows = raw.flows.map(finiteNumber);
  if (flows.length < DCF_MIN_FLOWS || flows.length > DCF_MAX_FLOWS || !flows.every((f) => f !== undefined)) return undefined;
  const discountRate = percentagePoints(raw.discountRate);
  const terminalGrowth = percentagePoints(raw.terminalGrowth);
  const enterpriseValue = finiteNumber(raw.enterpriseValue);
  if (discountRate === null || terminalGrowth === null || enterpriseValue === undefined) return undefined;
  return { flows: flows as number[], discountRate, terminalGrowth, enterpriseValue };
}

/** The declared flows, or undefined on any defect: a sum with one missing term cannot be
 *  redone, and a partial one would read as verified. */
export function sanitizeDcf(raw: unknown): DcfDeclaration | undefined {
  if (!isObject(raw) || (raw.flowKind !== "FCFF" && raw.flowKind !== "FCFE") || typeof raw.perimeter !== "string") return undefined;
  const firstYear = finiteNumber(raw.firstYear);
  const bull = sanitizeDcfScenario(raw.bull);
  const base = sanitizeDcfScenario(raw.base);
  const bear = sanitizeDcfScenario(raw.bear);
  if (firstYear === undefined || !Number.isInteger(firstYear) || !bull || !base || !bear) return undefined;
  return { flowKind: raw.flowKind, perimeter: raw.perimeter.slice(0, DECLARED_TEXT_MAX_CHARS), firstYear, bull, base, bear };
}

const VALUATION_UNITS = new Set<ValuationUnits>(["billions", "millions", "thousands", "units"]);

/** The declared scale of the bridge figures, or undefined for anything off the list. */
export function sanitizeUnits(raw: unknown): ValuationUnits | undefined {
  return typeof raw === "string" && VALUATION_UNITS.has(raw as ValuationUnits) ? (raw as ValuationUnits) : undefined;
}

/** Exactly three finite numbers, or undefined. */
function finiteTriple(raw: unknown): [number, number, number] | undefined {
  if (!Array.isArray(raw) || raw.length !== 3) return undefined;
  const values = raw.map(finiteNumber);
  return values.every((v) => v !== undefined) ? (values as [number, number, number]) : undefined;
}

function sanitizeLever(raw: unknown): SensitivityLever | undefined {
  if (!isObject(raw) || typeof raw.name !== "string" || !raw.name.trim()) return undefined;
  const values = finiteTriple(raw.values);
  return values ? { name: raw.name.trim(), values } : undefined;
}

/** Two named levers with three finite values each and a 3×3 grid of finite numbers; any
 *  defect drops the whole grid — a partial grid can't be checked against the base case. */
export function sanitizeSensitivity(raw: unknown): Sensitivity | undefined {
  if (!isObject(raw)) return undefined;
  const leverA = sanitizeLever(raw.leverA);
  const leverB = sanitizeLever(raw.leverB);
  const grid = raw.intrinsicPerShare;
  if (!leverA || !leverB || !Array.isArray(grid) || grid.length !== 3) return undefined;
  const rows = grid.map(finiteTriple);
  if (!rows.every((row) => row !== undefined)) return undefined;
  return { leverA, leverB, intrinsicPerShare: rows as Sensitivity["intrinsicPerShare"] };
}

function sanitizeDividendYear(raw: unknown): DividendPathYear | undefined {
  if (!isObject(raw)) return undefined;
  const year = finiteNumber(raw.year);
  const bull = finiteNumber(raw.bull);
  const base = finiteNumber(raw.base);
  const bear = finiteNumber(raw.bear);
  if (year === undefined || !Number.isInteger(year)) return undefined;
  if (bull === undefined || base === undefined || bear === undefined || bull < 0 || base < 0 || bear < 0) return undefined;
  const cover = sanitizeCover(raw.cover);
  return { year, bull, base, bear, ...(cover && { cover }) };
}

/** Three finite numbers, below zero too (a bear in loss is a legitimate one), or nothing: the
 *  year keeps its dividends, and the gate says the cover is missing. */
function sanitizeCover(raw: unknown): DividendPathYear["cover"] {
  if (!isObject(raw)) return undefined;
  const [bull, base, bear] = [finiteNumber(raw.bull), finiteNumber(raw.base), finiteNumber(raw.bear)];
  return bull === undefined || base === undefined || bear === undefined ? undefined : { bull, base, bear };
}

/**
 * The declared dividend outlook. `null` stays null — it is the model's statement that the
 * company pays nothing, which a gate reads differently from "not declared" (undefined).
 * An object needs a policy sentence, a finite non-negative lastDps and exactly three valid
 * years; anything else is undefined. The growth, the kind of cover and each year's cover are
 * dropped one by one when malformed, never repaired.
 */
export function sanitizeDividends(raw: unknown): DividendPath | null | undefined {
  if (raw === null) return null;
  if (!isObject(raw) || typeof raw.policy !== "string") return undefined;
  const lastDps = finiteNumber(raw.lastDps);
  if (lastDps === undefined || lastDps < 0) return undefined;
  if (!Array.isArray(raw.path) || raw.path.length !== 3) return undefined;
  const path = raw.path.map(sanitizeDividendYear);
  if (!path.every((year) => year !== undefined)) return undefined;
  const longTermGrowth = finiteNumber(raw.longTermGrowth);
  const coverKind = raw.coverKind === "eps" || raw.coverKind === "fcf" ? raw.coverKind : undefined;
  return {
    policy: raw.policy,
    lastDps,
    path: path as DividendPath["path"],
    ...(longTermGrowth !== undefined && { longTermGrowth }),
    ...(coverKind && { coverKind }),
  };
}

/** A cross-check needs a method name and a finite intrinsic to mean anything; its own
 *  bridge is optional and dropped independently when malformed. */
export function sanitizeCrossCheck(raw: unknown): CrossCheck | undefined {
  if (!isObject(raw)) return undefined;
  const intrinsicPerShare = finiteNumber(raw.intrinsicPerShare);
  if (typeof raw.method !== "string" || intrinsicPerShare === undefined) return undefined;
  const crossCheck: CrossCheck = {
    method: raw.method,
    intrinsicPerShare,
    reconciliation: typeof raw.reconciliation === "string" ? raw.reconciliation : "",
  };
  const bridge = sanitizeBridgeCore(raw.bridge);
  if (bridge) crossCheck.bridge = bridge;
  return crossCheck;
}

const REVISION_SCENARIOS = new Set(["bull", "base", "bear"]);

function sanitizeRevisions(raw: unknown): AnalystResult["revisions"] {
  if (!Array.isArray(raw)) return undefined;
  const revisions: NonNullable<AnalystResult["revisions"]> = [];
  for (const entry of raw) {
    if (!isObject(entry)) continue;
    const from = finiteNumber(entry.from);
    const to = finiteNumber(entry.to);
    if (typeof entry.scenario !== "string" || !REVISION_SCENARIOS.has(entry.scenario) || from === undefined || to === undefined) continue;
    revisions.push({
      scenario: entry.scenario as "bull" | "base" | "bear",
      from,
      to,
      reason: typeof entry.reason === "string" ? entry.reason : "",
    });
  }
  return revisions;
}

/**
 * Rebuilds a parsed JSON block into a well-typed result, keeping only fields whose shape
 * is valid (see the section comment above). Never throws.
 *
 * Presence rules that matter to downstream code and are preserved deliberately:
 * - A bull/base/bear key is set only when that scenario is valid, so the return type
 *   declares all three optional: callers that need the full triple narrow through
 *   hasFullTriple.
 * - `killPrice` is set only when the key was present in the block: its PRESENCE is what
 *   makes lib/grounding/postcheck.ts add the kill_price gate (analyst lenses only). A
 *   present but non-numeric value becomes null — a declared-but-unusable kill price must
 *   still be judged by the gate, not vanish from it.
 * - `dividends` keeps a declared null (a non-payer) apart from an absent or malformed
 *   outlook (no key).
 * - `contract`, `run` and `marginOfSafety` are never kept: the server writes them, and only
 *   the readers of a stored column take them back (readSavedResult all three, parseBlindJson
 *   the contract alone). A model block that names one does not
 *   get past here.
 *
 * @returns the sanitized result, or null when `raw` isn't a JSON object at all.
 */
export function sanitizeDeepValueResult(raw: unknown): ParsedAnalystResult | null {
  if (!isObject(raw)) return null;
  const result: ParsedAnalystResult = {
    method: typeof raw.method === "string" ? raw.method : "",
    sector: typeof raw.sector === "string" ? raw.sector : "",
    currency: typeof raw.currency === "string" ? raw.currency : "",
  };
  const units = sanitizeUnits(raw.units);
  if (units) result.units = units;

  for (const key of ["bull", "base", "bear"] as const) {
    const scenario = sanitizeScenario(raw[key]);
    if (scenario) result[key] = scenario;
  }

  const assumptions = sanitizeAssumptions(raw.assumptions);
  if (assumptions) result.assumptions = assumptions;
  const crossCheck = sanitizeCrossCheck(raw.crossCheck);
  if (crossCheck) result.crossCheck = crossCheck;
  const sensitivity = sanitizeSensitivity(raw.sensitivity);
  if (sensitivity) result.sensitivity = sensitivity;
  const dividends = sanitizeDividends(raw.dividends);
  if (dividends !== undefined) result.dividends = dividends;
  const costOfCapital = sanitizeCostOfCapital(raw.costOfCapital);
  if (costOfCapital) result.costOfCapital = costOfCapital;
  const leverBasis = sanitizeLeverBasis(raw.leverBasis);
  if (leverBasis) result.leverBasis = leverBasis;
  const dcf = sanitizeDcf(raw.dcf);
  if (dcf) result.dcf = dcf;
  const judgments = sanitizeJudgments(raw.judgments);
  if (judgments) result.judgments = judgments;

  if ("killPrice" in raw) result.killPrice = finiteNumber(raw.killPrice) ?? null;
  if (typeof raw.killPriceNote === "string" && raw.killPriceNote.trim()) result.killPriceNote = raw.killPriceNote.trim();
  const revisions = sanitizeRevisions(raw.revisions);
  if (revisions) result.revisions = revisions;
  if (typeof raw.rationale === "string" && raw.rationale.trim()) result.rationale = raw.rationale.trim().slice(0, RATIONALE_MAX_CHARS);

  return result;
}

/**
 * Parse the fair-value JSON block out of a streamed or saved report/review: the LAST
 * fenced ```json block (the final one of a current report, the only one of an older one).
 * @returns the sanitized result (analyst-only fields included when the block carries
 *   them), or null if no block is present or the last one is not a JSON object.
 */
export function parseDeepValueJson(text: string): ParsedAnalystResult | null {
  const last = lastJsonFence(text);
  if (last == null) return null;
  try {
    return sanitizeDeepValueResult(JSON.parse(last));
  } catch {
    return null;
  }
}

/** The contract number of a stored or in-memory result: an integer from 1 up, else undefined. */
export function contractOf(raw: unknown): number | undefined {
  const contract = isObject(raw) ? finiteNumber(raw.contract) : undefined;
  return contract !== undefined && Number.isInteger(contract) && contract >= 1 ? contract : undefined;
}

/**
 * The `resultJson` column of a saved analysis: the model's fields through the shared sanitizer,
 * plus what the server itself wrote there (`contract`, `run`, `marginOfSafety`), read from the
 * raw column because the sanitizer drops it from any model text. The one reader that turns that column into a
 * result, and a lens's *ResultJson too (it carries the `contract` alone).
 * @returns null when the column is empty, not JSON or not an object.
 */
export function readSavedResult(resultJson: string | null | undefined): ParsedAnalystResult | null {
  if (!resultJson) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(resultJson);
  } catch {
    return null;
  }
  const result = sanitizeDeepValueResult(raw);
  if (!result) return null;
  const contract = contractOf(raw);
  if (contract !== undefined) result.contract = contract;
  const run = runFactsOf(raw);
  if (run) result.run = run;
  const marginOfSafety = marginOfSafetyOf(raw);
  if (marginOfSafety) result.marginOfSafety = marginOfSafety;
  return result;
}

/** The computed margin of a stored result, whole or not at all: a percent without its points,
 *  or points that belong to no known factor, would explain a margin nobody computed. */
function marginOfSafetyOf(raw: unknown): MarginOfSafety | undefined {
  const margin = isObject(raw) ? raw.marginOfSafety : undefined;
  if (!isObject(margin) || !Array.isArray(margin.factors)) return undefined;
  const percent = finiteNumber(margin.percent);
  if (percent === undefined || percent < 0 || percent > MOS_CAP) return undefined;
  const factors: MosFactor[] = [];
  for (const entry of margin.factors as unknown[]) {
    if (!isObject(entry) || !(MOS_FACTOR_CODES as readonly unknown[]).includes(entry.code)) return undefined;
    const points = finiteNumber(entry.points);
    const value = entry.value === null || isJudgmentLevel(entry.value) ? entry.value : finiteNumber(entry.value);
    if (points === undefined || value === undefined) return undefined;
    factors.push({ code: entry.code as MosFactorCode, points, value });
  }
  return { percent, factors };
}

/** A closed list of a stored `run`, or undefined when it is absent, empty or names a value this
 *  code does not know: read in part, it would say less than the server wrote. */
function knownList<T extends string>(raw: unknown, known: readonly T[]): T[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw.every((value): value is T => (known as readonly unknown[]).includes(value)) ? raw : undefined;
}

/** The `run` of a stored result, whole or not at all: a half-read one would show a range or a
 *  spread that no run produced. Its profile (missing on a run before 2026-12-25) and its three
 *  lists of reasons may be missing or unknown on their own: they are then left out. */
function runFactsOf(raw: unknown): RunFacts | undefined {
  const run = isObject(raw) ? raw.run : undefined;
  if (!isObject(run) || !Array.isArray(run.samples) || !Array.isArray(run.failedGates)) return undefined;
  if (run.samples.length < 1 || run.samples.length > VALUATION_SAMPLES || !run.failedGates.every(isGateCode)) return undefined;
  const samples: ValuationSample[] = [];
  for (const entry of run.samples as unknown[]) {
    if (!isObject(entry) || typeof entry.method !== "string") return undefined;
    const [bear, base, bull] = [finiteNumber(entry.bear), finiteNumber(entry.base), finiteNumber(entry.bull)];
    if (bear === undefined || base === undefined || bull === undefined) return undefined;
    samples.push({ method: entry.method, bear, base, bull });
  }
  const profile = VALUATION_PROFILES.find((p) => p === run.profile);
  const unvaluable = knownList(run.unvaluable, UNVALUABLE_REASONS);
  const dataGaps = knownList(run.dataGaps, DATA_GAPS);
  const dataWeak = knownList(run.dataWeak, DATA_WEAKNESSES);
  return { samples, failedGates: run.failedGates, ...(profile && { profile }), ...(unvaluable && { unvaluable }), ...(dataGaps && { dataGaps }), ...(dataWeak && { dataWeak }) };
}

/** A path year as the report reads it: its cover named for what it is, an amount per share, with
 *  the part of it the dividend takes worked out (null when there is nothing to pay from). Read
 *  bare, "cover" 0.41 was told as 41% of the cash flow paid out, when the dividend took 76% of
 *  it, and the bear case came out as the safest (2026-12-25). */
function describeCover(year: unknown): unknown {
  if (!isObject(year) || !isObject(year.cover)) return year;
  const { cover, ...rest } = year;
  const paidOut = (scenario: "bull" | "base" | "bear") => {
    const dps = year[scenario];
    const amount = cover[scenario];
    return typeof dps === "number" && typeof amount === "number" && amount > 0 ? Math.round((dps / amount) * 10_000) / 100 : null;
  };
  return { ...rest, coverPerShare: cover, paidOutPercentOfCover: { bull: paidOut("bull"), base: paidOut("base"), bear: paidOut("bear") } };
}

/**
 * The stored valuation as the report's prompt carries it: without `run`, and with what pays
 * each dividend spelled out. The report explains the valuation that was chosen; shown the
 * others, it would argue with numbers it is told are final. Of a valuation the code did not
 * accept, the scenarios lose their `fairValue` too: it repeats the intrinsic value, and there is
 * no buy price to name. A text that is not a JSON object comes back as it is.
 */
export function resultJsonForPrompt(resultJson: string): string {
  let raw: unknown;
  try {
    raw = JSON.parse(resultJson);
  } catch {
    return resultJson;
  }
  if (!isObject(raw)) return resultJson;
  const { run, ...rest } = raw;
  if (isObject(run) && knownList(run.unvaluable, UNVALUABLE_REASONS)) {
    for (const key of ["bull", "base", "bear"]) {
      const scenario = rest[key];
      if (!isObject(scenario)) continue;
      const { fairValue: _attempt, ...declared } = scenario;
      rest[key] = declared;
    }
  }
  const { dividends } = rest;
  if (isObject(dividends) && Array.isArray(dividends.path)) rest.dividends = { ...dividends, path: dividends.path.map(describeCover) };
  return JSON.stringify(rest);
}

/**
 * The body of the LAST fenced ```json block in `text`, unparsed, or null when there is none.
 * The fence rule of a model answer that ends with a JSON block (the web update's notes, which
 * the server may append lines to, have their own: lib/report/update-facts.ts): the valuation
 * contract above, and the research stage's dataset (app/api/ai/research), whose shape is not
 * a valuation and is validated by its own schema.
 */
export function lastJsonFence(text: string): string | null {
  const matches = [...text.matchAll(JSON_BLOCK_RE_GLOBAL)];
  return matches.length > 0 ? matches[matches.length - 1][1] : null;
}

/**
 * Remove EVERY fenced ```json block and every occurrence of the start markers, so only the
 * human-readable Markdown is rendered. No-op on plain prose.
 */
export function stripJsonBlock(text: string): string {
  return text
    .replace(/```json\n[\s\S]*?\n```\n?/g, "")
    .replaceAll(REPORT_START_MARKER, "")
    .replaceAll(CRITIQUE_START_MARKER, "")
    .replaceAll(NOTES_START_MARKER, "");
}

/**
 * While streaming, a current answer ends with a json fence that stays OPEN until its last
 * chunk: hide everything from the last unclosed "```json" so raw JSON never flashes on
 * screen. A text whose last fence is closed (or that has none) comes back unchanged — which
 * is also how a route tells whether a cut-off stream left a fence open.
 */
export function stripTrailingOpenJsonFence(text: string): string {
  const open = text.lastIndexOf("```json");
  if (open === -1) return text;
  const close = text.indexOf("\n```", open + 7);
  return close === -1 ? text.slice(0, open) : text;
}

/**
 * A lens's persisted blind commitment (the *BlindJson column: a bare JSON object, its
 * rationale included) read back through the same sanitizer as every model block.
 * @returns the sanitized result, or null when the column is empty, not JSON or not an object.
 */
export function parseBlindJson(json: string): ParsedAnalystResult | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  const result = sanitizeDeepValueResult(raw);
  if (!result) return null;
  // Read here, from the column the route wrote, and not in the shared sanitizer: a model
  // block must never set the contract its gates are judged under, nor the price a phase
  // works on.
  const contract = contractOf(raw);
  if (contract !== undefined) result.contract = contract;
  const quote = (raw as { phase1Quote?: unknown }).phase1Quote;
  if (quote === null) {
    result.phase1Quote = null;
  } else if (quote != null && typeof quote === "object") {
    const { price, currency } = quote as { price?: unknown; currency?: unknown };
    if (typeof price === "number" && Number.isFinite(price) && price > 0 && typeof currency === "string" && currency.length <= 10) {
      result.phase1Quote = { price, currency };
    }
  }
  return result;
}
