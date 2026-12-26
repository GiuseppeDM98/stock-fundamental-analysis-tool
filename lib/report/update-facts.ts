// The structured facts of the web update (2026-12-24). The notes are prose; the last thing the
// model writes after them is a json block with the risk-free rate, the beta, the net debt and
// the share count it found, each with its date and source. The code reads them there: the
// valuation and the lenses receive them as fixed inputs, and the gates compare what each used
// with them.
// Pure: the prompt, the gates and the page's card all read the notes through this module.

import { isPlausibleBeta, PLAUSIBLE_BETA } from "@/lib/ai/valuation-constants";

export type UpdateFact = { value: number; asOf: string | null; source: string | null };
export type UpdateFacts = {
  riskFree: UpdateFact | null;                                        // percentage points
  beta: (UpdateFact & { kind: "company" | "sector" }) | null;
  netDebt: (UpdateFact & { perimeter: string | null }) | null;         // the dataset's unit
  sharesOutstanding: UpdateFact | null;                                // the dataset's share unit
};

const OPEN = "```json\n";
const FACT_KEYS = ["riskFree", "beta", "netDebt", "sharesOutstanding"] as const;

/** Where the LAST closed json fence of the notes sits, when it is a facts block (it names at
 *  least one of the four facts). The server may append a line after it (a partial-update
 *  note, a fallback note): the block is the last fence, not the last character. */
function locateFacts(notesMd: string): { start: number; end: number; raw: Record<string, unknown> } | null {
  const start = notesMd.lastIndexOf(OPEN);
  if (start === -1) return null;
  const close = notesMd.indexOf("\n```", start + OPEN.length);
  if (close === -1) return null;
  let raw: unknown;
  try { raw = JSON.parse(notesMd.slice(start + OPEN.length, close)); } catch { return null; }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!FACT_KEYS.some((k) => k in r)) return null;
  return { start, end: close + "\n```".length, raw: r };
}

// A longer address is dropped, not cut: a cut one is a link to nowhere.
const SOURCE_MAX_CHARS = 2000;

function fact(raw: unknown): UpdateFact | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.value !== "number" || !Number.isFinite(r.value)) return null;
  return {
    value: r.value,
    // The ISO date asked for (a time or a note after it dropped), or its month or year with
    // nothing after: «2026/09/30» or «2026 Q3» is no date, never its year.
    asOf: typeof r.asOf === "string" ? (/^(?:\d{4}-\d{2}-\d{2}(?![\d/-])|\d{4}(?:-\d{2})?$)/.exec(r.asOf.trim())?.[0] ?? null) : null,
    source: typeof r.source === "string" && r.source.length <= SOURCE_MAX_CHARS ? r.source : null,
  };
}

/** The facts block of the web update's notes; null when the notes have none. A member that
 *  is missing or malformed is null: nothing is repaired. */
export function parseUpdateFacts(notesMd: string | null | undefined): UpdateFacts | null {
  const found = notesMd ? locateFacts(notesMd) : null;
  if (!found) return null;
  const r = found.raw as Record<string, Record<string, unknown> | undefined>;
  const beta = fact(r.beta);
  const netDebt = fact(r.netDebt);
  const rf = fact(r.riskFree);
  const shares = fact(r.sharesOutstanding);
  return {
    // Under 0.1 in absolute value it is a fraction written for percentage points (0.0345
    // for 3.45): dropped, never multiplied. A real yield under 0.10% is lost with it, and
    // the valuation then states its own, as for any fact not found.
    riskFree: rf && Math.abs(rf.value) >= 0.1 && rf.value >= -2 && rf.value <= 30 ? rf : null,
    // Kept even when no rate can stand on it: the prompt, the card and the gate say so.
    beta: beta
      ? { ...beta, kind: r.beta?.kind === "sector" ? "sector" : "company" } : null,
    netDebt: netDebt
      ? { ...netDebt, perimeter: typeof r.netDebt?.perimeter === "string" ? r.netDebt.perimeter.slice(0, 160) : null } : null,
    // A zero is a count nobody found: printed as a fixed input, it would divide the bridge.
    sharesOutstanding: shares && shares.value > 0 ? shares : null,
  };
}

/** The notes without the facts block: what the prompts quote. Anything the server appended
 *  after the block stays. A notes text without a facts block comes back unchanged. */
export function stripUpdateFacts(notesMd: string): string {
  const found = locateFacts(notesMd);
  if (!found) return notesMd;
  return (notesMd.slice(0, found.start).trimEnd() + notesMd.slice(found.end)).trimEnd();
}

const line = (label: string, f: UpdateFact | null, unit: string, extra = "") =>
  f ? `- ${label}: ${f.value}${unit}${extra} (as of ${f.asOf ?? "undated"}, ${f.source ?? "no source"})`
    : `- ${label}: not found by the research step`;

/** The beta as a fixed input; one outside the plausible range is printed as what it is, and
 *  the choice handed back with its reason asked for. */
function betaLine(beta: UpdateFacts["beta"]): string {
  const found = line("Beta", beta, "", beta ? ` — ${beta.kind}` : "");
  if (!beta) return `${found}: state your own, between ${PLAUSIBLE_BETA.min} and ${PLAUSIBLE_BETA.max}, and say in your rationale where it comes from`;
  if (isPlausibleBeta(beta.value)) return found;
  return `${found} — NOT a fixed input: outside the plausible range ${PLAUSIBLE_BETA.min}–${PLAUSIBLE_BETA.max}, so do not use it. Choose a beta inside the range yourself (the sector's, or that of comparable companies), declare it in costOfCapital, and say in your rationale where it comes from.`;
}

/** The FIXED INPUTS block of the user message, for the valuation and for every lens. */
export function formatUpdateFactsForPrompt(facts: UpdateFacts | null, erpPp: number): string {
  return [
    "FIXED INPUTS (found by the research step; you do not choose them)",
    line("Risk-free rate", facts?.riskFree ?? null, "%", " — 10-year government bond yield"),
    betaLine(facts?.beta ?? null),
    `- Equity risk premium: ${erpPp} percentage points — a constant of this tool`,
    line("Most recent net debt", facts?.netDebt ?? null, "", facts?.netDebt?.perimeter ? ` — ${facts.netDebt.perimeter}` : ""),
    line("Shares outstanding", facts?.sharesOutstanding ?? null, ""),
  ].join("\n");
}
