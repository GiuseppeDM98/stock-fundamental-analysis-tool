// What each request of an analyst lens sends to the model, without the client (2026-12-26):
// the lens's context built from the saved row and its dataset, the gates it is told of, and the
// system prompt and messages of its three phases. They lived in the verify route until then;
// here the route (app/api/ai/deep-value/verify/route.ts) and the /deep-value command, whose
// answers are written by agents of a Claude Code session, read the same texts. Pure: the row
// and the quote are read by the caller. Position-blind like the builders it calls.
import { buildBlindAssistantTurn, buildCritiqueAssistantTurn } from "@/lib/ai/blind-commitment";
import {
  buildAnalystBlindUserPrompt,
  buildAnalystFinalUserPrompt,
  buildAnalystReconcileUserPrompt,
  buildAnalystSystemPrompt,
  buildAnalystUserPrompt,
} from "@/lib/ai/deep-value-prompts";
import type { RequestText } from "@/lib/ai/deep-value-requests";
import { VALUATION_CONTRACT } from "@/lib/ai/valuation-constants";
import { formatBarePrice } from "@/lib/format";
import { formatMethodRuleForPrompt, requiredMethods } from "@/lib/grounding/method-rule";
import { checkValuationBridges, lensUndeclaredGates, withDeclaredKillPrice } from "@/lib/grounding/postcheck";
import { buildGroundingPromptContext, formatGatesForPrompt, formatLensGatesForPrompt, type GroundingPromptContext } from "@/lib/grounding/prompt-format";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import { applyMarginOfSafety } from "@/lib/report/margin-of-safety";
import {
  hasFullTriple,
  parseBlindJson,
  parseDeepValueJson,
  readSavedResult,
  stripJsonBlock,
  type ParsedAnalystResult,
  type Phase1Quote,
} from "@/lib/report/parse-deep-value-json";
import { parseUpdateFacts, type UpdateFacts } from "@/lib/report/update-facts";
import { savedIntrinsicTriple } from "@/lib/report/valuation";
import type { LensRow } from "@/lib/analyses-store";
import type { AnalystResult } from "@/components/report/types";
import type { AnalystAngle } from "@/types/analysis";
import type { GroundedFinancials, ValuationProfile } from "@/types/grounding";

/** What the phases of one lens read: the row, its dataset's context and the prompts every phase
 *  shares. Who runs it (the user, the phase, the model settings) stays with the caller. */
export type LensContext = {
  angle: AnalystAngle;
  row: LensRow;
  language: string;
  isItalian: boolean;
  systemPrompt: string;
  // Phase 1's user message, rebuilt identically in Phase 2 (the cache prefix).
  blindUserPrompt: string;
  // The report under review, its JSON block and markers stripped.
  reportMd: string;
  currentDate: string;
  currentPrice: number | undefined;
  currency: string;
  groundingContext: GroundingPromptContext;
  // The web update's facts: the fixed inputs of the lens's cost of capital.
  facts: UpdateFacts | null;
  // The one the analysis was made under; "operating" on an analysis saved before profiles.
  profile: ValuationProfile;
  // The methods it sets, given to a lens on a bank or an insurer alone.
  methodRuleText: string | undefined;
  baseGatesText: string | undefined;
};

/** The commitment a lens stored in Phase 1, with its rationale and the quote it worked on. */
export type StoredBlind = AnalystResult & Pick<ParsedAnalystResult, "rationale" | "phase1Quote">;

/**
 * The deterministic gates on the BASE report, formatted for the lens's user message
 * (ANALYST_STRUCTURAL_CHECKS #6 in lib/ai/deep-value-prompts.ts — "the lens must address
 * every FAIL explicitly"), on the analysis's dataset. Checked against the live price when the quote
 * resolved, else against the price saved with the analysis — and then the text says so,
 * so the lens never takes it for the current price.
 * @returns undefined when there is no price at all or the base JSON has no full triple.
 */
export function buildBaseGatesText(
  analysis: LensRow,
  extract: GroundedFinancials | null,
  livePrice: number | undefined,
  liveCurrency: string
): string | undefined {
  // The result column first, the report's last fence for rows saved before it existed.
  const baseResult: ParsedAnalystResult | null = analysis.resultJson ? readSavedResult(analysis.resultJson) : parseDeepValueJson(analysis.reportMd);
  const gatePrice = livePrice ?? analysis.priceAtAnalysis ?? null;
  // A price keeps its own currency, even an empty one (then the price gates read
  // "currency mismatch"): borrowing the report's would compare pence with pounds. The
  // price at analysis is in the currency of the quote it came from (priceCurrency, since
  // 2026-10-29); a row saved before that has none, so it is compared with nothing.
  const gateCurrency = livePrice != null ? liveCurrency : analysis.priceCurrency ?? "";
  if (gatePrice == null || !hasFullTriple(baseResult)) return undefined;
  const postCheck = checkValuationBridges(baseResult, analysis.mosPercent, gatePrice, gateCurrency, extract, parseUpdateFacts(analysis.updateNotesMd), { profile: baseResult.run?.profile ?? null });
  if (!postCheck) return undefined;
  const gatesText = formatGatesForPrompt(postCheck.gates);
  if (livePrice != null) return gatesText;
  const saved = analysis.createdAt.toISOString().slice(0, 10);
  return `Gates computed against the price at analysis (${formatBarePrice(gatePrice)} ${gateCurrency}, saved ${saved}) — the live quote was unavailable; this is NOT the current price.\n${gatesText}`;
}

/**
 * The arithmetic checks on the lens's OWN Phase-1 numbers, for its last request: until
 * 2026-12-25 a lens was told only of the report's, and a wrong sum of its own reached its
 * final numbers. The checks listed read no price: it is asked by the function, and is the
 * one Phase 1 worked on, else the one saved with the analysis.
 * @returns undefined without a commitment (a degraded Phase 1) or without any price.
 */
export function buildOwnGatesText(lens: LensContext, blind: StoredBlind | null): string | undefined {
  if (!blind) return undefined;
  const { priceAtAnalysis, priceCurrency, mosPercent } = lens.row;
  const quote = blind.phase1Quote ?? (priceAtAnalysis != null ? { price: priceAtAnalysis, currency: priceCurrency ?? "" } : null);
  if (!quote) return undefined;
  const postCheck = checkValuationBridges(withDeclaredKillPrice(blind, lens.angle), mosPercent, quote.price, quote.currency, lens.groundingContext.extract, lens.facts, { isLens: true, profile: lens.profile });
  // Without the gates on what this lens never declares: counted, they would read as checks lost.
  const undeclared = lensUndeclaredGates(lens.profile);
  return postCheck ? formatLensGatesForPrompt(postCheck.gates.filter((g) => !undeclared.includes(g.code))) : undefined;
}

/** A lens's numbers as the row keeps them: stamped with the contract they were asked under
 *  (so a missing cost of capital is a failed check, not an older lens), and with the buy
 *  prices the analysis's own margin gives. */
export function asSaved(result: AnalystResult, lens: LensContext): AnalystResult {
  return applyMarginOfSafety({ ...result, contract: VALUATION_CONTRACT }, lens.row.mosPercent);
}

/** The commitment stored on the row, or null when Phase 1 degraded. */
export function storedBlind(lens: LensContext): StoredBlind | null {
  const stored = parseBlindJson(lens.row.blindJson ?? "");
  return hasFullTriple(stored) ? stored : null;
}

/** The line a critique ends with when Phase 1 gave no commitment: the reader then knows there
 *  is no blind-vs-final comparison to look for. */
export function degradedBlindNote(isItalian: boolean): string {
  return isItalian
    ? "_[La Fase 1 (valutazione cieca, prima di leggere il report) non si è completata: nessun impegno cieco valido è stato prodotto, quindi questa è una revisione a turno singolo senza confronto cieco-finale.]_"
    : "_[Phase 1 (the blind valuation, before reading the report) did not complete: no valid blind commitment was produced, so this is a single-phase review with no blind-vs-final comparison.]_";
}

/**
 * The messages of the critique, rebuilt from the row — and the head of the final request's.
 * Three messages (2026-10-27), never Phase 1's transcript: the blind message rebuilt with the
 * same arguments (so dataset and price stay in view and the cached prefix matches), the
 * commitment as an assistant turn of text only — what the model itself produced — and the
 * reconcile prompt, which echoes the blind numbers and states the anti-anchoring rule.
 * Without a commitment (a degraded Phase 1) it is one single-phase review instead.
 */
export function reconcileMessages(lens: LensContext, blind: StoredBlind | null): RequestText["messages"] {
  if (!blind) {
    return [
      {
        role: "user",
        content: buildAnalystUserPrompt({
          angle: lens.angle,
          ticker: lens.row.ticker,
          reportMd: lens.reportMd,
          language: lens.language,
          currentDate: lens.currentDate,
          currentPrice: lens.currentPrice,
          currency: lens.currency,
          facts: lens.facts,
          methodRuleText: lens.methodRuleText,
          grounding: lens.groundingContext,
          gatesText: lens.baseGatesText,
        }),
      },
    ];
  }
  const mosFraction = lens.row.mosPercent / 100;
  return [
    { role: "user", content: lens.blindUserPrompt },
    { role: "assistant", content: buildBlindAssistantTurn(blind, blind.rationale ?? "", mosFraction) },
    {
      role: "user",
      content: buildAnalystReconcileUserPrompt({
        ticker: lens.row.ticker,
        reportMd: lens.reportMd,
        language: lens.language,
        currentDate: lens.currentDate,
        blind: savedIntrinsicTriple(blind, mosFraction),
        gatesText: lens.baseGatesText,
      }),
    },
  ];
}

/**
 * The context of one lens, from a row and a dataset already read: the profile the analysis was
 * made under, the facts of its web notes, the prompts every phase shares and the report's gates.
 * @param input.quote - The price the phase works on: the live quote in Phase 1, the one Phase 1
 *   stored afterwards. Null: no price in the prompts, and the gates fall back on the price
 *   saved with the analysis.
 * @param input.currentDate - The day of the request, long en-US: a lens is dated when it runs.
 * @returns null when the anchors cannot be built on this extract: the lens has nothing to
 *   commit to blind.
 */
export function buildLensContext(input: {
  row: LensRow;
  angle: AnalystAngle;
  language: string;
  grounding: { extract: GroundedFinancials; warnings: ReconciliationWarning[]; researchNotes: string | null };
  quote: Phase1Quote;
  currentDate: string;
}): LensContext | null {
  const { row, angle, language, grounding, quote, currentDate } = input;
  const currentPrice = quote?.price;
  const currency = quote?.currency ?? "";
  const profile = readSavedResult(row.resultJson)?.run?.profile ?? "operating";
  let groundingContext: GroundingPromptContext;
  try {
    // Lenses get extract + anchors + warnings + the research notes, never the raw paste
    // — see the doc comment on buildAnalystUserPrompt's `grounding` param for why.
    groundingContext = buildGroundingPromptContext([], grounding.extract, currentPrice ?? null, currency, grounding.warnings, grounding.researchNotes, profile);
  } catch {
    return null;
  }
  const facts = parseUpdateFacts(row.updateNotesMd);
  const methodRuleText =
    profile === "financial" ? formatMethodRuleForPrompt(requiredMethods(groundingContext.extract, profile, facts?.sharesOutstanding?.value ?? null)) : undefined;
  return {
    angle,
    row,
    language,
    isItalian: language === "Italiano" || language === "Italian",
    // Always blind-first: the system prompt describes every phase, the same in each request.
    systemPrompt: buildAnalystSystemPrompt({ angle, language, currentDate, grounding: groundingContext, profile }),
    blindUserPrompt: buildAnalystBlindUserPrompt({
      ticker: row.ticker,
      language,
      currentDate,
      currentPrice,
      currency,
      facts,
      methodRuleText,
      grounding: groundingContext,
    }),
    reportMd: stripJsonBlock(row.reportMd),
    currentDate,
    currentPrice,
    currency,
    groundingContext,
    facts,
    profile,
    methodRuleText,
    // Deterministic gates on the BASE report's own declared bridge, for Phase 2's user
    // message. Undefined without a full triple or any price — the prompts then omit them.
    baseGatesText: buildBaseGatesText(row, groundingContext.extract, currentPrice, currency),
  };
}

/** Phase 1: the commitment, from the data alone. */
export function lensBlindRequest(lens: LensContext): RequestText {
  return { system: lens.systemPrompt, messages: [{ role: "user", content: lens.blindUserPrompt }] };
}

/** Phase 2: the critique, from the commitment the row holds (or the review that replaces it). */
export function lensReconcileRequest(lens: LensContext, blind: StoredBlind | null): RequestText {
  return { system: lens.systemPrompt, messages: reconcileMessages(lens, blind) };
}

/** Phase 3: the final numbers, after the critique the row holds. Five messages after a
 *  commitment, three after a degraded Phase 1. */
export function lensFinalRequest(lens: LensContext, blind: StoredBlind | null, critiqueMd: string): RequestText {
  return {
    system: lens.systemPrompt,
    messages: [
      ...reconcileMessages(lens, blind),
      { role: "assistant", content: buildCritiqueAssistantTurn(critiqueMd) },
      { role: "user", content: buildAnalystFinalUserPrompt({ language: lens.language, ownGatesText: buildOwnGatesText(lens, blind) }) },
    ],
  };
}
