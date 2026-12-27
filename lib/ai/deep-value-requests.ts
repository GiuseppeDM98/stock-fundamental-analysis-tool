// What each request of a Deep Value run sends to the model, without the client (2026-12-26):
// the system prompt and the messages of the web update, the valuation and the two report
// halves, built from the row and its dataset alone. The app's phase runners
// (lib/ai/deep-value-phases.ts) add what belongs to the API (model, max_tokens, tools, cache)
// and the /deep-value command writes the same texts to files for the agents of a Claude Code
// session: one place, so the two can never read different prompts. Pure, no server-only.
//
// Position-blind like the builders it calls: nothing here knows a position, a prior estimate
// or the run's settings.
import {
  buildReportContinuationPrompt,
  buildReportSystemPrompt,
  buildReportUserPrompt,
  buildUpdateSystemPrompt,
  buildUpdateUserPrompt,
  buildValuationSystemPrompt,
  buildValuationUserPrompt,
} from "@/lib/ai/deep-value-prompts";
import { datasetProfile, formatMethodRuleForPrompt, requiredMethods } from "@/lib/grounding/method-rule";
import type { GroundingPromptContext } from "@/lib/grounding/prompt-format";
import { REPORT_START_MARKER, hasFullTriple, readSavedResult, resultJsonForPrompt } from "@/lib/report/parse-deep-value-json";
import { parseUpdateFacts, stripUpdateFacts } from "@/lib/report/update-facts";
import { unvaluableLines } from "@/lib/report/valuability";
import type { ValuationProfile } from "@/types/grounding";

/** One request as text: what the app sends as `system` and `messages`. */
export type RequestText = { system: string; messages: { role: "user" | "assistant"; content: string }[] };

/** What the texts of a run are built from: the row's frozen inputs and what its earlier phases
 *  wrote. Every field comes from the row or its dataset, never from a request body. */
export type RunTexts = {
  ticker: string;
  companyName: string;
  language: string;
  /** The run's date (its createdAt, long en-US), never today's: one report, one date. */
  currentDate: string;
  currentPrice: number;
  currency: string;
  /** Built on the row's price and currency, so both report halves send the same prefix. */
  grounding: GroundingPromptContext;
  updateNotesMd: string | null;
  resultJson: string | null;
  valuationMemo: string | null;
  reportMd: string;
  /** The margin on the row: the computed one once the valuation is written. */
  mosPercent: number;
};

/** The methods `profile` sets on this run's dataset, as the prompts print them. The shares are the
 *  web update's where the dataset has none. */
export function methodRuleText(grounding: GroundingPromptContext, profile: ValuationProfile, updateNotes: string): string {
  const shares = parseUpdateFacts(updateNotes)?.sharesOutstanding?.value ?? null;
  return formatMethodRuleForPrompt(requiredMethods(grounding.extract, profile, shares));
}

/** The web update: notes on what the dataset cannot hold, a source per fact. */
export function updateRequest(run: RunTexts): RequestText {
  const { meta } = run.grounding.extract;
  return {
    system: buildUpdateSystemPrompt({ language: run.language, currentDate: run.currentDate, units: meta.units, reportingCurrency: meta.reportingCurrency }),
    messages: [
      {
        role: "user",
        content: buildUpdateUserPrompt({
          ticker: run.ticker,
          companyName: run.companyName,
          currency: run.currency,
          latestPeriodLabel: meta.latestPeriodLabel,
          fiscalYearEnd: meta.fiscalYearEnd,
          reportingCurrency: meta.reportingCurrency,
          researchNotes: run.grounding.researchNotes,
        }),
      },
    ],
  };
}

/** The request every valuation of the run sends, byte for byte the same: none can know which
 *  one it is. `profile` is the one of this request, for its prompt, its gates and the row. */
export function valuationRequest(run: RunTexts, profile: ValuationProfile): RequestText {
  const updateNotes = run.updateNotesMd ?? "";
  return {
    system: buildValuationSystemPrompt({ language: run.language, currentDate: run.currentDate, grounding: run.grounding, profile }),
    messages: [
      {
        role: "user",
        content: buildValuationUserPrompt({
          ticker: run.ticker,
          currentPrice: run.currentPrice,
          currency: run.currency,
          currentDate: run.currentDate,
          grounding: run.grounding,
          updateNotes,
          facts: parseUpdateFacts(updateNotes),
          methodRuleText: methodRuleText(run.grounding, profile, updateNotes),
        }),
      },
    ],
  };
}

/**
 * A half of the report. Byte for byte the same first message in both halves, every input read
 * from the row: the second half reads the first one's prompt cache only on an identical prefix.
 * @param part - 1: the first half; 2: the continuation, with the first half the row holds as
 *   the assistant turn.
 * @throws when the row has no valuation yet: there is nothing to explain.
 */
export function reportRequest(run: RunTexts, part: 1 | 2): RequestText {
  if (!run.resultJson) throw new Error("valuation missing");
  const updateNotes = run.updateNotesMd ?? "";
  const saved = readSavedResult(run.resultJson);
  // The measures behind the reasons, written here: the JSON of the prompt carries no `run`.
  const unvaluable = saved?.run?.unvaluable && hasFullTriple(saved) ? unvaluableLines(saved.run, saved, run.grounding.extract) : undefined;
  const firstMessage = buildReportUserPrompt({
    ticker: run.ticker,
    currentPrice: run.currentPrice,
    currency: run.currency,
    language: run.language,
    currentDate: run.currentDate,
    mosPercent: run.mosPercent,
    grounding: run.grounding,
    // Without the facts block: the rate and the beta are in the fixed valuation, and the prose
    // of the notes keeps every fact with its date and source.
    updateNotes: stripUpdateFacts(updateNotes),
    // The chosen valuation alone, without the others it was picked from.
    resultJson: resultJsonForPrompt(run.resultJson),
    memo: run.valuationMemo ?? "",
    // The rule the valuation was made under, also when the dataset's profile was corrected since.
    methodRuleText: methodRuleText(run.grounding, saved?.run?.profile ?? datasetProfile(run.grounding.extract), updateNotes),
    unvaluable,
  });
  return {
    system: buildReportSystemPrompt({ language: run.language, mosPercent: run.mosPercent, unvaluable: unvaluable != null }),
    messages:
      part === 2
        ? [
            { role: "user", content: firstMessage },
            // The first half as the server saved it: what the model continues.
            { role: "assistant", content: `${REPORT_START_MARKER}\n${run.reportMd}` },
            { role: "user", content: buildReportContinuationPrompt({ language: run.language }) },
          ]
        : [{ role: "user", content: firstMessage }],
  };
}
