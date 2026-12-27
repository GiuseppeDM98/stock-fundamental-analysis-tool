// Formats the financial dataset into the sections injected into the Deep Value and lens
// user prompts: the basis reconciliation, the raw paste, the structured extract, the
// deterministic anchors (same-basis stats/grid/market-implied/implied-expectations), and
// any reconciliation warnings. Pure, no server-only — same category as the rest of
// lib/grounding/*.
import { formatBarePrice } from "@/lib/format";
import type { GroundingBlock, GroundingBlockKind, GroundedFinancials, ValuationProfile } from "@/types/grounding";
import { PROFILE_FIELDS, sourceHost, type DataSource } from "@/types/dataset";
import { computeMultipleStats, computeValuationGrid, computeMarketImplied, computeImpliedExpectations } from "@/lib/grounding/anchors";
import type { MultipleStats, MultipleKey, ValuationGrid, MarketImplied, ImpliedExpectations } from "@/lib/grounding/anchors";
import { computeBasisReconciliation, type BasisReconciliation } from "@/lib/grounding/basis";
import { checkReconciliation, checkCurrencyMismatch } from "@/lib/grounding/reconcile";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import { warningsForProfile } from "@/lib/grounding/gates-by-profile";
import { LENS_REPAIRABLE_GATES, type Gate, type GateCode } from "@/lib/grounding/postcheck";
import { PLAUSIBLE_BETA } from "@/lib/ai/valuation-constants";
import { parseBlockFailureDetail } from "@/lib/grounding-warnings";

/** Everything formatGroundingForPrompt needs — the raw blocks (section 1) plus the
 * extract, the basis reconciliation and the anchors computed FROM it (sections 2-4) plus
 * any warnings (section 5). The route recomputes basis/stats/grid/marketImplied/
 * impliedExpectations/warnings itself from `extract` and `currentPrice` rather than
 * trusting client-sent copies — this type is the shape of that recomputed
 * bundle, not a pass-through of the client payload. */
export type GroundingPromptContext = {
  blocks: GroundingBlock[];
  extract: GroundedFinancials;
  basis: BasisReconciliation;
  stats: MultipleStats[];
  grid: ValuationGrid | null;
  marketImplied: MarketImplied;
  impliedExpectations: ImpliedExpectations | null;
  warnings: ReconciliationWarning[];
  // The web research's own notes (the EBITDA definition it used, the gaps it found), read
  // from the dataset row, for the report and its lenses alike; null for a paste and for an
  // older analysis's legacy groundingJson.
  researchNotes: string | null;
  // The company's, when the caller knows it: what is said of the EBITDA basis follows it.
  profile?: ValuationProfile;
};

const KIND_LABEL: Record<GroundingBlockKind, string> = {
  income_statement: "Income statement",
  balance_sheet: "Balance sheet",
  cash_flow: "Cash flow",
  valuation_multiples: "Historical valuation multiples",
  estimates: "Forward estimates",
  peer_valuation: "Peer valuation",
  other: "Other financial data",
};

const MULTIPLE_LABEL: Record<MultipleKey, string> = {
  evEbitda: "EV/EBITDA",
  evSales: "EV/Sales",
  pe: "P/E",
  pb: "P/B",
};

const HORIZON_LABEL: Record<ValuationGrid["rows"][number]["horizon"], string> = {
  trailing: "[trailing]",
  midcycle: "[mid-cycle]",
  forward: "[FORWARD — a multiple applied here is NOT comparable to the trailing historical distribution]",
};

function formatRawBlocks(blocks: GroundingBlock[]): string | null {
  // Empty when the caller deliberately withheld the raw paste — the analyst lenses get
  // extract + anchors + warnings only, never the raw blocks (cost: three Opus lenses
  // would each pay for the full paste, not just the derived numbers).
  if (blocks.length === 0) return null;
  const sections = blocks.map((b) => {
    const label = KIND_LABEL[b.kind] + (b.kind === "peer_valuation" && b.peerTicker ? ` — ${b.peerTicker}` : "");
    return `[${label}]\n${b.text}`;
  });
  return `--- AUTHORITATIVE FINANCIAL DATA (user-provided) ---\n${sections.join("\n\n")}\n--- END AUTHORITATIVE FINANCIAL DATA ---`;
}

// The JSON carries the numbers; where each row came from is printed once, as plain lines,
// in the ROW SOURCES section (formatRowSources) — a URL per field would bloat the extract.
const PROVENANCE_KEYS = ["sources", "source", "datasetMeta"];
// The company's profile reaches the valuation and the report as METHOD RULE, the one the run
// uses. Left in the extract it would reach the lenses too, which outside a bank or an insurer
// choose their own method, and after a correction it would contradict the rule beside it.
const PROFILE_KEYS = ["profile", "profileSource", "profileReason"];
const UNPRINTED_KEYS = new Set([...PROVENANCE_KEYS, ...PROFILE_KEYS]);
// Printed only with a value: an industrial company would pay for fifty keys that say nothing.
const PRINTED_WHEN_SET = new Set<string>(PROFILE_FIELDS);

function formatExtract(extract: GroundedFinancials, researchNotes: string | null): string {
  const json = JSON.stringify(extract, (key, value) => (UNPRINTED_KEYS.has(key) || (value === null && PRINTED_WHEN_SET.has(key)) ? undefined : value), 2);
  const notes = researchNotes ? `Research notes: ${researchNotes}\n` : "";
  return `--- STRUCTURED EXTRACT (transcribed or researched, previewed by the user) ---\n${notes}\`\`\`json\n${json}\n\`\`\`\n--- END STRUCTURED EXTRACT ---`;
}

/** One source as the prompt names it: `paste` (no block number: the editor's order means
 *  nothing to the model), a web source by its host, `, UNVERIFIED` when the research never
 *  opened that URL. */
function sourceLabel(source: DataSource, mixed = false): string {
  const name = source.kind === "paste" ? "paste" : (sourceHost(source.url) ?? source.title ?? "web");
  return `${name}${mixed ? " + another source" : ""}${source.verified ? "" : ", UNVERIFIED"}`;
}

/**
 * Where each row of the extract came from, one line per row: financials per statement,
 * historical multiples, estimates and peer multiples. A row without a source (an older
 * analysis read from groundingJson has none at all) gets no line; with no line at all the
 * section is omitted. The rules block (rule 11) tells the model what UNVERIFIED means.
 */
export function formatRowSources(extract: GroundedFinancials): string | null {
  const lines: string[] = [];
  for (const row of extract.financials) {
    // `sources` is missing on an extract saved before rows carried one.
    const sources = row.sources as typeof row.sources | undefined;
    if (!sources) continue;
    const parts = [
      sources.income ? `income: ${sourceLabel(sources.income, sources.mixed.income)}` : null,
      sources.balance ? `balance: ${sourceLabel(sources.balance, sources.mixed.balance)}` : null,
      sources.cashFlow ? `cash flow: ${sourceLabel(sources.cashFlow, sources.mixed.cashFlow)}` : null,
    ].filter((p): p is string => p != null);
    if (parts.length > 0) lines.push(`FY${row.fiscalYear} — ${parts.join("; ")}`);
  }
  for (const row of extract.multiples) {
    if (row.source) lines.push(`FY${row.fiscalYear} multiples: ${sourceLabel(row.source)}`);
  }
  for (const row of extract.estimates) {
    if (row.source) lines.push(`FY${row.fiscalYear} estimates: ${sourceLabel(row.source)}`);
  }
  for (const peer of extract.peers) {
    for (const row of peer.multiples) {
      if (row.source) lines.push(`Peer ${peer.ticker} FY${row.fiscalYear} multiples: ${sourceLabel(row.source)}`);
    }
  }
  if (lines.length === 0) return null;
  return `--- ROW SOURCES (where each row of the extract came from) ---\n${lines.join("\n")}\n--- END ROW SOURCES ---`;
}

/** The historical-multiples rows the statistics are built on (any of the keys
 *  computeMultipleStats reads) whose web source the research never opened. */
function unverifiedAnchorYears(extract: GroundedFinancials): number[] {
  return extract.multiples
    .filter((m) => m.source != null && !m.source.verified && (m.evEbitda != null || m.evSales != null || m.pe != null || m.pb != null))
    .map((m) => m.fiscalYear);
}

/**
 * The basis-reconciliation preamble — rendered FIRST in the anchors section because it
 * conditions how everything after it must be read. Two parts: the EBITDA basis (kE) in
 * three variants — outside tolerance (the Iren case — the haircut is MANDATORY), within
 * tolerance (one confirming line, plus a "provisional" caveat when confidence is low),
 * unverifiable (an explicit "don't assume" warning, never silence) — followed by one line
 * on the EV-bridge basis (kB). On a bank or an insurer with no EBITDA, one line says there is no
 * such bridge.
 */
function formatBasisReconciliation(basis: BasisReconciliation, profile: ValuationProfile | undefined): string {
  // On a bank there is no EBITDA to be on a basis of: told it is unverifiable, the report would
  // open a data conflict about a bridge the valuation is forbidden to use.
  if (profile === "financial" && basis.kE == null) return "Basis reconciliation: not applicable — a bank or an insurer has no EV/EBITDA bridge.";
  const evBridge = formatEvBridgeBasis(basis);
  return `${formatEbitdaBasis(basis)}\n${evBridge}`;
}

/**
 * The kB half of the reconciliation, always stated: the provider's EV may carry bridge
 * items (leases, pensions, associates) our net debt + minorities don't, and when the dataset
 * can't show it either way the model must be told the bridge is ASSUMED equal, not
 * verified — silence would read as "checked and fine".
 */
function formatEvBridgeBasis(basis: BasisReconciliation): string {
  if (basis.evBridgeConfidence === "assumed" || basis.kB == null) {
    return `EV bridge basis: ASSUMED, not verified (kB treated as 1) — the dataset lacks the Market Cap / Enterprise Value (or P/E, P/B) data needed to check that the provider's EV bridges to equity through the same items as the statement's net debt + minorities (leases, pensions and associates can differ). Any provider-basis multiple below inherits this assumption; say so if your valuation leans on it.`;
  }
  const source = basis.evBridgeConfidence === "observed" ? "observed from reported Market Cap / Enterprise Value" : "inferred from P/E or P/B";
  if (basis.evBridgeSameBasis) {
    return `EV bridge basis: kB = ${basis.kB.toFixed(2)} (${source}) — the provider's EV bridge matches the statement's net debt + minorities.`;
  }
  return `EV bridge basis: kB = ${basis.kB.toFixed(2)} (${source}) — the provider's EV bridge differs from the statement's net debt + minorities (leases, pensions, associates). The valuation grid and every provider-basis read below already scale the statement bridge by kB; do the same if you compare your own bridge to a provider multiple.`;
}

/** The kE half: the EBITDA-definition match between the multiples table and the income
 *  statement. */
function formatEbitdaBasis(basis: BasisReconciliation): string {
  if (basis.kE == null) {
    return `--- BASIS RECONCILIATION (computed in code) ---
UNVERIFIABLE: the dataset's multiples table lacks EV/Revenue (and Enterprise Value), so the EBITDA
basis underlying those multiples cannot be recovered. The historical distribution below is
therefore on an UNKNOWN basis relative to the income statement.
You MUST treat any multiple-vs-EBITDA comparison as unverified, say so explicitly in the
"Data conflicts" note, and reason about whether a basis gap could exist (adjusted vs reported
EBITDA, IFRS-16 leases) rather than assuming it does not.
--- END BASIS RECONCILIATION ---`;
  }

  if (basis.sameBasis) {
    const sameBasisLine = `Basis reconciliation: kE = ${basis.kE.toFixed(2)} (n=${basis.kEn}) — the multiples table and the income statement are on the same EBITDA basis. No adjustment applied.`;
    if (basis.confidence !== "low") return sameBasisLine;
    // A median inside tolerance can still hide a ratio that swings year to year (or rest
    // on one or two years) — "same basis" is then a provisional read, not a verified one.
    return `${sameBasisLine}
Confidence: low (n=${basis.kEn}, spread ${(basis.kESpread ?? 0).toFixed(2)}) — the per-year EBITDA basis ratio is too sparse or too dispersed to confirm the match. Treat "same basis" as provisional: state it in the "Data conflicts" note and do not present any multiple-vs-history comparison as verified.`;
  }

  // adjustedEvEbitda is guaranteed non-null here (basis.ts: null iff kE is null).
  const adjMedian = basis.adjustedEvEbitda!.median;
  const rawMedian = adjMedian / basis.kE;
  const pctMagnitude = Math.abs(1 - basis.kE) * 100;
  const direction = basis.kE < 1 ? "LOWER" : "HIGHER";

  return `--- BASIS RECONCILIATION (computed in code — NOT your judgment) ---
The historical multiples table and the income statement are NOT on the same EBITDA basis.
Basis ratio kE = ${basis.kE.toFixed(2)} (median over ${basis.kEn} fiscal years, spread ${(basis.kESpread ?? 0).toFixed(2)}, confidence: ${basis.confidence}).
This means: the EBITDA underlying the dataset's multiples table is ${pctMagnitude.toFixed(0)}% ${direction} than the EBITDA in
the dataset's income statement.

CONSEQUENCE — this is not optional:
- The historical EV/EBITDA distribution below has ALREADY been rescaled by kE. The p25/median/p75
  figures given are the multiples to apply to the INCOME-STATEMENT EBITDA. Use them as given.
- It is FORBIDDEN to apply the raw table multiple (median ${rawMedian.toFixed(1)}x) to the income-statement EBITDA.
  The same-basis equivalent is ${adjMedian.toFixed(1)}x. Doing otherwise inflates enterprise value by ~${pctMagnitude.toFixed(0)}% through a
  pure definitional inconsistency.
- If you quote the raw table multiple anywhere, label it explicitly as "provider basis" and never
  multiply it by an income-statement figure.
--- END BASIS RECONCILIATION ---`;
}

/**
 * evEbitda gets TWO lines when the basis is verifiable: the same-basis (kE-adjusted)
 * stats — the ONLY ones the model may apply to income-statement EBITDA — alongside the
 * raw provider-basis series, explicitly labeled not to be cross-applied. Every other
 * multiple key (evSales/pe/pb — not basis-reconciled) keeps the original single line.
 */
function formatStats(stats: MultipleStats[], basis: BasisReconciliation): string | null {
  if (stats.length === 0) return null;
  return stats
    .map((s) => {
      const trend =
        s.earlyMean != null && s.lateMean != null
          ? ` (early mean ${s.earlyMean.toFixed(1)}x → late mean ${s.lateMean.toFixed(1)}x, ${
              s.lateMean > s.earlyMean ? "re-rating" : s.lateMean < s.earlyMean ? "de-rating" : "flat"
            })`
          : "";
      const rawLine = `${MULTIPLE_LABEL[s.key]} (n=${s.n}): min ${s.min.toFixed(1)}x · p25 ${s.p25.toFixed(1)}x · median ${s.median.toFixed(1)}x · p75 ${s.p75.toFixed(1)}x · max ${s.max.toFixed(1)}x${trend}`;

      if (s.key !== "evEbitda" || basis.adjustedEvEbitda == null) return rawLine;

      const adj = basis.adjustedEvEbitda;
      const adjLine = `${MULTIPLE_LABEL[s.key]} (same-basis, applicable to the income-statement EBITDA; n=${adj.n}): min ${adj.min.toFixed(1)}x · p25 ${adj.p25.toFixed(1)}x · median ${adj.median.toFixed(1)}x · p75 ${adj.p75.toFixed(1)}x · max ${adj.max.toFixed(1)}x`;
      const providerLine = `${MULTIPLE_LABEL[s.key]} (provider basis — do NOT multiply by the income-statement EBITDA): min ${s.min.toFixed(1)}x · p25 ${s.p25.toFixed(1)}x · median ${s.median.toFixed(1)}x · p75 ${s.p75.toFixed(1)}x · max ${s.max.toFixed(1)}x${trend}`;
      return `${adjLine}\n${providerLine}`;
    })
    .join("\n");
}

function formatCurrentPeerMultiples(extract: GroundedFinancials): string | null {
  const lines = extract.peers
    .map((p) => {
      const latest = p.multiples[p.multiples.length - 1];
      return latest?.evEbitda != null ? `${p.ticker} ${latest.evEbitda.toFixed(1)}x (FY${latest.fiscalYear})` : null;
    })
    .filter((s): s is string => s != null);
  if (lines.length === 0) return null;
  return `Peer current EV/EBITDA: ${lines.join(" · ")}. Peer multiples are on the peer provider's own basis; no cross-company basis reconciliation is possible from the data provided. Treat any peer discount/premium as unverified unless you can establish the basis.`;
}

function formatGrid(grid: ValuationGrid | null): string | null {
  if (!grid) return null;
  const basisNote = grid.basisApplied ? "" : " [UNVERIFIED BASIS — kE could not be established; columns use the raw table multiples as-is]";
  const header = `Valuation grid (EV/EBITDA × EBITDA driver, resulting per-share value)${basisNote}: ${grid.columns
    .map((c) => `${c.label} ${c.multiple.toFixed(1)}x`)
    .join(" | ")}`;
  const rows = grid.rows.map((row, ri) => {
    const cells = grid.cells[ri].map((c) => (c ? formatBarePrice(c.perShare) : "—")).join(" | ");
    return `  ${row.label} ${HORIZON_LABEL[row.horizon]}: ${cells}`;
  });
  return [header, ...rows].join("\n");
}

function formatMarketImplied(marketImplied: MarketImplied, exp: ImpliedExpectations | null): string | null {
  if (!marketImplied) return null;
  const providerPart =
    marketImplied.impliedOnProvider != null
      ? ` / ${marketImplied.impliedOnProvider.toFixed(2)}x on the provider (historical-distribution) basis${
          marketImplied.percentile != null ? ` → historical percentile ${marketImplied.percentile.toFixed(0)}` : ""
        }`
      : " / basis unverified — no provider-basis read available";
  // The concrete callback to rigor item 10 — the
  // static DATASET_RULES_BLOCK states the RULE, this sentence carries the actual number
  // so the model can't treat the anchoring instruction as abstract.
  // When the reverse-engineered read exists, point at it: the gap alone ("market 5.5x,
  // me 7.1x") invites rhetoric; asking what the price REQUIRES turns it into a claim about
  // fundamentals the model has to defend or concede.
  const reverseEngineering =
    exp?.requiredEbitdaAtMedian != null
      ? ` Then reverse-engineer it: use the "What must be true" read below to state what the current price requires of the business, and judge whether that is plausible before arguing the market is wrong.`
      : "";
  return `Market-implied: the current price implies ${marketImplied.impliedOnStatement.toFixed(2)}x EV/${marketImplied.driverLabel} on the income-statement basis${providerPart}. REMINDER: this is a CONTROL, not an input — report the GAP versus your independently-anchored base multiple; do not set your base multiple to match it (rigor item 10).${reverseEngineering}`;
}

/**
 * Says WHY the market-implied read is absent when the cause is a currency mismatch —
 * otherwise the section would just vanish and the model could fill the hole by dividing a
 * price in one currency by figures in another. Other absence causes (no price, missing
 * bridge inputs, no history) need no instruction: there is nothing to misuse.
 */
function formatMarketImpliedAbsence(ctx: GroundingPromptContext): string | null {
  if (ctx.marketImplied) return null;
  const mismatch = ctx.warnings.find((w) => w.code === "currency_mismatch");
  if (!mismatch) return null;
  return `Market-implied: NOT computed — currency mismatch between the dataset's statements and the quote (${mismatch.detail}). Do not divide the current price by the dataset's per-share or EBITDA figures without first converting them to the quote currency at a stated FX rate; if you cannot, say the price-implied control is unavailable.`;
}

/**
 * "What must be true for the current price to be right" — the reverse-engineering read.
 * Omitted (not an empty section) when the underlying basis/bridge
 * inputs aren't verifiable — a null read here says nothing, so there's nothing to inject.
 */
function formatImpliedExpectations(exp: ImpliedExpectations | null): string | null {
  if (!exp || exp.requiredEbitdaAtMedian == null) return null;
  const vsLatest = exp.vsLatestFyPct != null ? `${(exp.vsLatestFyPct * 100).toFixed(0)}%` : "n/a";
  const parts = [
    `What must be true for the current price to be right: at the same-basis historical median multiple, the implied EBITDA is ${exp.requiredEbitdaAtMedian.toFixed(0)} (${vsLatest} vs. the latest reported EBITDA). Your task is to judge whether that implied level is plausible, not to assume the market is wrong.`,
  ];
  if (exp.nextEstimateYear != null && exp.vsNextEstimatePct != null) {
    parts.push(`Vs. the ${exp.nextEstimateYear}e estimate: ${(exp.vsNextEstimatePct * 100).toFixed(0)}%.`);
  }
  if (exp.multipleAtNextEstimate != null && exp.nextEstimateYear != null) {
    parts.push(
      `Symmetric read: at the ${exp.nextEstimateYear}e EBITDA level, the market is paying ${exp.multipleAtNextEstimate.toFixed(2)}x (provider basis${
        exp.multipleAtNextEstimatePercentile != null ? `, percentile ${exp.multipleAtNextEstimatePercentile.toFixed(0)}` : ""
      }) — like-for-like on the multiple, but cross-horizon (forward vs. trailing) on the driver.`
    );
  }
  return parts.join(" ");
}

function formatAnchors(ctx: GroundingPromptContext): string {
  const unverifiedYears = unverifiedAnchorYears(ctx.extract);
  const parts = [
    unverifiedYears.length > 0 ? `Anchor inputs include UNVERIFIED multiples (years: ${unverifiedYears.join(", ")})` : null,
    formatBasisReconciliation(ctx.basis, ctx.profile),
    formatStats(ctx.stats, ctx.basis),
    formatCurrentPeerMultiples(ctx.extract),
    formatGrid(ctx.grid),
    formatMarketImplied(ctx.marketImplied, ctx.impliedExpectations) ?? formatMarketImpliedAbsence(ctx),
    formatImpliedExpectations(ctx.impliedExpectations),
  ].filter((s): s is string => s != null);
  return `--- DETERMINISTIC ANCHORS (computed in code — NOT chosen by you) ---\n${parts.join("\n\n")}\n--- END DETERMINISTIC ANCHORS ---`;
}

/** A failed block is named by its kind, not its place in an editor the model never saw. */
function warningDetail(w: ReconciliationWarning): string {
  if (w.code !== "block_extract_failed") return w.detail;
  const failed = parseBlockFailureDetail(w.detail);
  return failed ? `${KIND_LABEL[failed.kind]} block could not be transcribed` : "a pasted block could not be transcribed";
}

function formatWarnings(warnings: ReconciliationWarning[]): string | null {
  if (warnings.length === 0) return null;
  const lines = warnings.map((w) => {
    const detail = warningDetail(w);
    return `⚠ ${w.code}${w.fiscalYear != null ? ` (FY${w.fiscalYear})` : ""}${detail ? ` — ${detail}` : ""}`;
  });
  return `--- RECONCILIATION WARNINGS ---\n${lines.join("\n")}\n--- END RECONCILIATION WARNINGS ---`;
}

/**
 * Composes the dataset block injected into the Deep Value user prompt: the raw paste
 * (truth — may hold line items the extract couldn't capture, e.g. segment detail or
 * working capital for a DCF; absent for a web dataset and for the lenses), the structured
 * extract (the derived artifact the anchors are built from), the source of each row, the
 * deterministic anchors (basis reconciliation leads, then stats/peers/grid/market-implied/
 * implied-expectations), and any reconciliation warnings. On conflict between the raw
 * text and the extract, the raw text wins: a conflict there means the extractor erred (but for a
 * special dividend it took out of the DPS on purpose: the report's own rules ask for the ordinary one),
 * which is exactly why the human preview (grounding-preview.tsx) exists before this text
 * ever reaches the model. (The RULE texts — "raw text wins", what UNVERIFIED means — live
 * in the static DATASET_RULES_BLOCK, lib/ai/deep-value-prompts.ts, not here: this module
 * only carries the per-request DATA.)
 *
 * The ANCHORS section is ALWAYS present (never omitted) — even with zero historical
 * multiples, formatBasisReconciliation still writes its line: an unverifiable basis, or one that
 * does not apply, is information the model must be told, never left to silence.
 */
export function formatGroundingForPrompt(ctx: GroundingPromptContext): string {
  const sections = [
    formatRawBlocks(ctx.blocks),
    formatExtract(ctx.extract, ctx.researchNotes),
    formatRowSources(ctx.extract),
    formatAnchors(ctx),
    formatWarnings(ctx.warnings),
  ].filter((s): s is string => s != null);
  return sections.join("\n\n");
}

/**
 * Renders the deterministic gates already run against the BASE report's own declared
 * bridge, for injection into every analyst-lens call that sees the report (the
 * reconcile turn, or the review prompt that replaces it when Phase 1 degraded; since
 * 2026-10-29, and on a dataset only since 2026-11-09), so the lens must address every failed gate. Lives
 * here, not in GroundingPromptContext, because it needs the base report's own JSON — which
 * doesn't exist yet when buildGroundingPromptContext runs (pre-generation preview / the
 * base run itself).
 */
export function formatGatesForPrompt(gates: Gate[]): string {
  const lines = gates.map((g) => `${g.status === "pass" ? "✓" : g.status === "fail" ? "✗" : "—"} ${g.code}: ${g.detail}`);
  return `--- DETERMINISTIC GATES ON THE BASE REPORT (computed in code — NOT the model's judgment) ---\n${lines.join("\n")}\n--- END DETERMINISTIC GATES ---`;
}

/** The repairable checks whose correction moves no value: the unit's name, the weights, the kill price. */
const STANDALONE_GATES: GateCode[] = ["units_match", "probabilities", "kill_price"];

/** The failed checks on a lens's own Phase-1 numbers, for its last request. Only the
 *  repairable ones, and only the failures: a pass asks nothing of the lens. */
export function formatLensGatesForPrompt(gates: Gate[]): string {
  const own = gates.filter((g) => LENS_REPAIRABLE_GATES.includes(g.code));
  const failed = own.filter((g) => g.status === "fail");
  const passed = own.filter((g) => g.status === "pass").length;
  const unavailable = own.filter((g) => g.status === "unavailable").length;
  const body = failed.length
    ? failed.map((g) => `FAIL ${g.code} — ${g.detail}`).join("\n")
    : "No check failed on your Phase-1 numbers.";
  // The one check of the list the system prompt allows a lens to fail on purpose. Told only to
  // repair it, two real lenses wrote the found beta back and kept their rate by filling
  // extraPremium with the difference (2026-12-25): a green check on a reason lost.
  const fixedInputsNote = failed.some((g) => g.code === "fixed_inputs")
    ? `\nfixed_inputs: a beta between ${PLAUSIBLE_BETA.min} and ${PLAUSIBLE_BETA.max} that your Phase-1 rationale argued for may stay as it is; repair it if you gave no reason or it is outside that range, and never by moving the difference into extraPremium. The premium, a risk-free rate FIXED INPUTS gives and the shares (today's count, as the check prints it) are never yours to choose.`
    : "";
  // Told only to repair, two real lenses put the scenarios on one year and kept the value to
  // the cent: one relabelled the year, the other fitted the multiple to it (2026-12-25).
  // Not for a check of a label or of a figure nothing is built on: there the value must stay.
  const redoNote = failed.some((g) => !STANDALONE_GATES.includes(g.code))
    ? "\nA repair redoes the sum: correct the piece the check names, then recompute every value built on it and let the value move. Never change a year, a label or a multiple so that the old value comes back."
    : "";
  const horizonNote = failed.some((g) => g.code === "horizon_consistent")
    ? "\nhorizon_consistent: bring the scenarios to one year. A scenario that changes year takes THAT year's own driver (the figure you expect for it, not the one you had for the other year) and the multiple you would apply to it, and its value is recomputed from the two."
    : "";
  return `--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS (computed in code — NOT a judgment) ---\n${body}${redoNote}${horizonNote}${fixedInputsNote}\n${passed} checks passed, ${unavailable} could not be computed.\n--- END GATES ---`;
}

/**
 * Recomputes the basis reconciliation + deterministic anchors + reconciliation warnings
 * from a confirmed extract, for injection into a Deep Value or analyst-lens prompt.
 * Shared by /api/ai/deep-value (raw blocks + extract, read from the dataset row),
 * /api/ai/deep-value/verify (extract only, through readAnalysisGrounding — the lenses get
 * extract + anchors + warnings, never the raw paste, so callers pass `blocks: []` there) and
 * the /deep-value command, which builds both the same way (scripts/deep-value/commands.ts).
 * Never trusts client-computed anchors — always recomputes server-side from `extract` and
 * the route's own authoritative price/currency.
 *
 * The warnings include `currency_mismatch` whenever a price is known but the currencies
 * don't match: the extraction route raises that warning only for its own preview, and
 * without it here both the model and the analyst lenses would simply lose the
 * market-implied section with no explanation.
 *
 * @param storedWarnings The dataset's own warnings, from its extraction run (a failed
 *   block, two blocks in conflict): no recomputation can find them again, so they join the
 *   recomputed ones, once each.
 * @param researchNotes The web research's notes (StoredDataset.research?.notes), printed
 *   at the head of the extract: they say, for one, whether the EBITDA is adjusted.
 * @param profile The one the valuation runs under: the warnings that say nothing of such a
 *   company are left out.
 */
export function buildGroundingPromptContext(
  blocks: GroundingBlock[],
  extract: GroundedFinancials,
  currentPrice: number | null,
  currency: string,
  storedWarnings: ReconciliationWarning[] = [],
  researchNotes: string | null = null,
  profile: ValuationProfile = "operating"
): GroundingPromptContext {
  const basis = computeBasisReconciliation(extract);
  const currencyWarning = currentPrice != null ? checkCurrencyMismatch(extract, currency) : null;
  const recomputed = [...checkReconciliation(extract, basis), ...(currencyWarning ? [currencyWarning] : [])];
  return {
    blocks,
    extract,
    basis,
    stats: computeMultipleStats(extract.multiples),
    grid: computeValuationGrid(extract, basis),
    marketImplied: currentPrice != null ? computeMarketImplied(currentPrice, currency, extract, basis) : null,
    impliedExpectations: currentPrice != null ? computeImpliedExpectations(currentPrice, currency, extract, basis) : null,
    warnings: warningsForProfile(dedupeWarnings([...storedWarnings, ...recomputed]), profile),
    researchNotes,
    profile,
  };
}

function dedupeWarnings(warnings: ReconciliationWarning[]): ReconciliationWarning[] {
  const seen = new Set<string>();
  return warnings.filter((w) => {
    const key = `${w.code}|${w.fiscalYear}|${w.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
