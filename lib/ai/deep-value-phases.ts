// The three runners of a Deep Value run's four requests (2026-11-22): the web update, the
// valuation, and a half of the report. Each runs the phase the route claimed with one model
// call (the valuation with several at once, one of which it keeps), writes its result on the row (lib/analyses-store.ts) before it answers `done`,
// and leaves the row at the next phase with no request in flight — so a stream lost after
// the write is not a cut, and the panel chains on (components/use-deep-value-run.ts).
//
// Each phase has its own role, model and tools: the update collects facts with web search
// on Sonnet 5.5 (collecting needs no larger model); the valuation and the report run on the
// run's model with no tools, so neither can wander back into research, and both stay well
// under the 300 s a function lives on Vercel Hobby. The report explains numbers already
// fixed: the server, not the model, appends the valuation's JSON as its last fence.
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { getAiClient, buildThinkingParam, buildEffortConfig, buildWebSearchTools } from "@/lib/ai/client";
import { runStreamWithToolLoop, buildPromptCacheParam, type StreamParams } from "@/lib/ai/tool-loop";
import { createStreamGate } from "@/lib/ai/stream-gate";
import { fallbackNote } from "@/lib/ai/fallback";
import { VALUATION_CONTRACT } from "@/lib/ai/valuation-constants";
import { classifyRunEnd, classifyValuationEnd, type FailedRunEnd } from "@/lib/ai/run-outcome";
import { runErrorMessage } from "@/lib/ai/error-status";
import { updatePhaseSettings } from "@/lib/ai/ai-preferences";
import type { createSseChannel } from "@/lib/ai/sse";
import {
  UPDATE_MAX_SEARCHES,
  buildUpdateSystemPrompt,
  buildUpdateUserPrompt,
  buildValuationSystemPrompt,
  buildValuationUserPrompt,
  buildReportSystemPrompt,
  buildReportUserPrompt,
  buildReportContinuationPrompt,
} from "@/lib/ai/deep-value-prompts";
import {
  readSavedResult,
  NOTES_START_MARKER,
  REPORT_START_MARKER,
  hasDeclaredIntrinsic,
  hasFullTriple,
  parseDeepValueJson,
  resultJsonForPrompt,
  stripJsonBlock,
  stripTrailingOpenJsonFence,
  withResultFence,
} from "@/lib/report/parse-deep-value-json";
import {
  failAnalysisRun,
  finishReportPart,
  finishUpdatePhase,
  finishValuationPhase,
  VALUATION_MEMO_MAX_CHARS,
  type ClaimedPhase,
} from "@/lib/analyses-store";
import { parseUpdateFacts, stripUpdateFacts } from "@/lib/report/update-facts";
import { applyMarginOfSafety, computeMarginOfSafety, majorityJudgments, type ValuationJudgments } from "@/lib/report/margin-of-safety";
import { UNIT_SCALE } from "@/lib/report/units";
import { MIN_VALID_SAMPLES, intrinsicTriple, pickMedianSample, valuationSampleCount, type ValuationSample } from "@/lib/report/valuation-samples";
import { checkValuationBridges, type GateCode } from "@/lib/grounding/postcheck";
import { sameCurrency } from "@/lib/grounding/currency";
import { datasetProfile, formatMethodRuleForPrompt, requiredMethods } from "@/lib/grounding/method-rule";
import { AnalysisRunGone } from "@/lib/analysis-run-errors";
import { callSiteDefaultEffort, capEffort, type AiEffort, type AiModelId, type AiSettings } from "@/types/ai-settings";
import type { AnalystResult } from "@/components/report/types";
import type { DeepValuePhase } from "@/types/ai-run";
import type { GroundingPromptContext } from "@/lib/grounding/prompt-format";
import type { StoredDataset } from "@/types/dataset";
import type { ValuationProfile } from "@/types/grounding";

/** When the valuations still in flight are dropped and the run decides with those that
 *  arrived: the one lever that keeps the phase under 240 s (the slowest single valuation
 *  measured took 186 s, 2026-12-25). */
export const VALUATION_DEADLINE_MS = 200_000;

/** How long the other valuations wait for the first one's first event. Past it they leave
 *  anyway: a first request that is slow to start (a 429 the SDK waits out, a connection that
 *  says nothing) must cost the cache's discount, not the time of the other four. */
export const FIRST_EVENT_WAIT_MS = 15_000;

// Nothing the app sends runs above `high`: a ceiling, not a lever for the duration.
const VALUATION_EFFORT_CEILING: AiEffort = "high";

// The web update's rounds: Claude's searches resume a paused turn at most a few times under
// their own cap; on DeepSeek, whose search is the client's tool, the rounds are the only cap.
const UPDATE_MAX_TOOL_ITERATIONS = 10;

type Channel = ReturnType<typeof createSseChannel>;

/** What one phase runs with: the claimed row, its dataset and the run's frozen inputs. */
export type PhaseContext = {
  claimed: ClaimedPhase;
  stored: StoredDataset;
  // Built on the row's price and currency, so both report halves send the same prefix.
  grounding: GroundingPromptContext;
  language: string;
  // The run's date (its createdAt), never today's: one report, one date.
  currentDate: string;
  currentPrice: number;
  currency: string;
  // The run's own settings, as the row records them.
  aiSettings: AiSettings;
};

/** The model, effort and thinking each phase runs on: the update on Sonnet 5.5 (on DeepSeek
 *  the run's model), the valuation under its ceiling, the report at the run's own effort
 *  (it has no lever: the user's selector holds for it in full). */
export function phaseModelSettings(phase: DeepValuePhase, run: AiSettings): AiSettings {
  if (phase === "update") return updatePhaseSettings(run.model);
  if (phase === "valuation") return { ...run, effort: callSiteDefaultEffort(run.model, capEffort(run.effort, VALUATION_EFFORT_CEILING)) };
  return { ...run, effort: callSiteDefaultEffort(run.model, run.effort) };
}

function isItalian(language: string): boolean {
  return language === "Italiano" || language === "Italian";
}

function modelBase(settings: AiSettings) {
  return {
    model: settings.model,
    thinking: buildThinkingParam(settings.thinking, settings.model),
    output_config: buildEffortConfig(settings.effort),
  };
}

/** Ends the phase failed: the row says why, the client gets the same sentence. */
async function failPhase(ctx: PhaseContext, ch: Channel, message: string, retryable: boolean): Promise<void> {
  await failAnalysisRun(ctx.claimed, message);
  ch.send({ type: "error", error: message, retryable });
}

/** A phase whose inputs are not on the row (a write that never landed): no model call. */
async function failMissingInput(ctx: PhaseContext, ch: Channel, what: string): Promise<string> {
  console.warn(`[deep-value] ${ctx.claimed.phase}: ${what} missing on the row`);
  await failPhase(ctx, ch, runErrorMessage(new Error(`${what} missing`), ctx.language), false);
  return "missing_input";
}

/** A write that touched no row: the row was deleted, or a newer request owns it. */
function sendGone(ctx: PhaseContext, ch: Channel): string {
  ch.send({ type: "error", error: runErrorMessage(new AnalysisRunGone(), ctx.language), retryable: false });
  return "deleted";
}

/** Streams the text after `marker` to the client and returns what was forwarded. The text
 *  before it is the model's commentary between searches: dropped. */
function gatedForwarder(marker: string, ch: Channel) {
  const gate = createStreamGate(marker);
  let forwarded = "";
  const forward = (text: string) => {
    if (!text) return;
    forwarded += text;
    ch.send({ type: "text", text });
  };
  return {
    push: (text: string) => forward(gate.push(text)),
    // Failsafe (gotcha 26): a marker that never came still leaves the text, not nothing.
    flush: (label: string) => {
      const rest = gate.flush();
      forward(rest);
      if (!gate.opened()) console.warn(`[deep-value] ${label} marker never arrived; flushed`, rest.length);
    },
    append: forward,
    text: () => forwarded,
  };
}

/** The web update: notes on what the dataset cannot hold, a source per fact. */
export async function runUpdatePhase(ctx: PhaseContext, ch: Channel): Promise<string> {
  const settings = phaseModelSettings("update", ctx.aiSettings);
  const meta = ctx.stored.dataset.meta;
  const out = gatedForwarder(NOTES_START_MARKER, ch);
  const turn = await runStreamWithToolLoop(
    getAiClient(settings.model),
    {
      ...modelBase(settings),
      // Notes under 600 words, the facts block and the reasoning between searches: a ceiling,
      // not a target.
      max_tokens: 16000,
      system: buildUpdateSystemPrompt({ language: ctx.language, currentDate: ctx.currentDate, units: meta.units, reportingCurrency: meta.reportingCurrency }),
      // On DeepSeek the search is the client's tool and has no cap of its own: the rounds bind.
      tools: buildWebSearchTools(settings.model, { maxUses: UPDATE_MAX_SEARCHES }),
      messages: [
        {
          role: "user",
          content: buildUpdateUserPrompt({
            ticker: ctx.claimed.ticker,
            companyName: ctx.claimed.companyName,
            currency: ctx.currency,
            latestPeriodLabel: meta.latestPeriodLabel,
            fiscalYearEnd: meta.fiscalYearEnd,
            reportingCurrency: meta.reportingCurrency,
            researchNotes: ctx.stored.research?.notes ?? null,
          }),
        },
      ],
    },
    out.push,
    UPDATE_MAX_TOOL_ITERATIONS
  );
  out.flush("notes");

  const end = classifyRunEnd({ text: out.text(), stopReason: turn.stopReason, hitIterationCap: turn.hitIterationCap });
  if (end.kind === "failed") {
    await failPhase(ctx, ch, runErrorMessage(end, ctx.language), end.retryable);
    return turn.stopReason ?? "failed";
  }
  // Notes cut by the round cap are still notes: the valuation reads what they hold, and the
  // line tells it (and the reader) that they may be incomplete.
  const italian = isItalian(ctx.language);
  // A facts block left open is closed first, or the lines below would sit inside it.
  if (stripTrailingOpenJsonFence(out.text()) !== out.text()) out.append("\n\n```");
  if (turn.hitIterationCap) {
    out.append(
      italian
        ? "\n\n_[Aggiornamento parziale: raggiunto il limite dei cicli di ricerca.]_"
        : "\n\n_[Partial update: the search-round limit was reached.]_"
    );
  }
  if (turn.servedBy) out.append(`\n\n${fallbackNote(settings.model, turn.servedBy, italian)}`);

  if ((await finishUpdatePhase(ctx.claimed, out.text())) === 0) return sendGone(ctx, ch);
  ch.send({ type: "done", analysisId: ctx.claimed.id });
  return turn.stopReason ?? "unknown";
}

/** A valuation of the run that counts: intrinsic values, currency and a normal end. */
type Candidate = { index: number; result: AnalystResult; memo: string; stopReason: string | null };

type SampleOutcome =
  | { ok: true; candidate: Candidate }
  | { ok: false; reason: "refusal" | "max_tokens" | "no_valuation" | "deadline" }
  | { ok: false; reason: "error"; error: unknown };

/** The methods `profile` sets on this run's dataset, as the prompts print them. The shares are the
 *  web update's where the dataset has none. */
function methodRuleText(ctx: PhaseContext, profile: ValuationProfile, updateNotes: string): string {
  const shares = parseUpdateFacts(updateNotes)?.sharesOutstanding?.value ?? null;
  return formatMethodRuleForPrompt(requiredMethods(ctx.grounding.extract, profile, shares));
}

/** The request every valuation of the run sends, byte for byte the same: the second to the
 *  fifth read the prompt cache the first one writes, and none can know which one it is. */
function valuationParams(ctx: PhaseContext, settings: AiSettings, updateNotes: string, profile: ValuationProfile): StreamParams {
  const { claimed } = ctx;
  return {
    ...modelBase(settings),
    // A rationale under 400 words and a JSON of about 3.5k tokens, plus the reasoning.
    max_tokens: 32000,
    system: buildValuationSystemPrompt({ language: ctx.language, currentDate: ctx.currentDate, grounding: ctx.grounding, profile }),
    ...buildPromptCacheParam(settings.model),
    messages: [
      {
        role: "user",
        content: buildValuationUserPrompt({
          ticker: claimed.ticker,
          currentPrice: ctx.currentPrice,
          currency: ctx.currency,
          currentDate: ctx.currentDate,
          grounding: ctx.grounding,
          updateNotes,
          facts: parseUpdateFacts(updateNotes),
          methodRuleText: methodRuleText(ctx, profile, updateNotes),
        }),
      },
    ],
  };
}

/** One valuation, from the request to its outcome. Never rejects: a lost one is an outcome,
 *  and the others may still be enough. Each leaves one log line, with the whole JSON when it
 *  arrived (the row keeps only a summary) and the reason when it did not. */
async function runOneSample(ctx: PhaseContext, params: StreamParams, index: number, options: { signal?: AbortSignal; onFirstEvent?: () => void } = {}): Promise<SampleOutcome> {
  const startedMs = Date.now();
  const elapsed = () => `${Date.now() - startedMs}ms`;
  try {
    // Nothing is streamed: the rationale is the report's input, not something to read
    // while it is written.
    const turn = await runStreamWithToolLoop(getAiClient(params.model as AiModelId), params, () => {}, 1, { ...options, logLabel: `sample ${index}` });
    const result = parseDeepValueJson(turn.text);
    const full = hasFullTriple(result);
    console.info("[valuation-sample]", ctx.claimed.id, index, elapsed(), turn.stopReason, turn.servedBy ?? "-", JSON.stringify(result));
    const end = classifyValuationEnd({ stopReason: turn.stopReason, hasTriple: full });
    if (end.kind === "failed") return { ok: false, reason: end.reason === "refusal" || end.reason === "max_tokens" ? end.reason : "no_valuation" };
    // Without a currency its figures cannot be ranked with the others'.
    if (!full || !result.currency.trim()) return { ok: false, reason: "no_valuation" };
    // Nor without its intrinsic values: a lone `fairValue` is a figure nobody can place, before
    // or after a margin the prompt no longer names.
    if (!hasDeclaredIntrinsic(result)) return { ok: false, reason: "no_valuation" };
    // The rationale is the text before the JSON; an empty one is accepted (the numbers are
    // the contract).
    return { ok: true, candidate: { index, result, memo: stripJsonBlock(turn.text).trim(), stopReason: turn.stopReason } };
  } catch (error) {
    if (options.signal?.aborted) {
      console.warn("[valuation-sample]", ctx.claimed.id, index, "lost", elapsed(), "deadline");
      return { ok: false, reason: "deadline" };
    }
    console.warn("[valuation-sample]", ctx.claimed.id, index, "lost", elapsed(), "error", error);
    return { ok: false, reason: "error", error };
  }
}

/** `count` valuations in parallel under one deadline, each counted to the client as it ends.
 *  The first leaves alone and the others follow at its first event: a prompt cache can be
 *  read only once the answer that writes it has begun, and five requests sent together would
 *  each pay to write it. If the first ends before any event, or is slow to start, the others
 *  go anyway. */
async function runSamples(ctx: PhaseContext, params: StreamParams, count: number, ch: Channel): Promise<SampleOutcome[]> {
  // Not AbortSignal.timeout: the tests' fake timers do not drive it.
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), VALUATION_DEADLINE_MS);
  let waitTimer: ReturnType<typeof setTimeout> | undefined;
  let done = 0;
  const run = async (index: number, onFirstEvent?: () => void): Promise<SampleOutcome> => {
    const outcome = await runOneSample(ctx, params, index, { signal: deadline.signal, onFirstEvent });
    ch.send({ type: "sample", done: ++done, total: count });
    return outcome;
  };
  try {
    let first!: Promise<SampleOutcome>;
    const firstStarted = new Promise<void>((resolve) => {
      first = run(1, resolve);
    });
    const waitedEnough = new Promise<void>((resolve) => {
      waitTimer = setTimeout(() => {
        // Said, or a missing cache_read on the other four would look like prompts that differ.
        console.warn("[valuation-sample]", ctx.claimed.id, "first event late; the others leave without the cache");
        resolve();
      }, FIRST_EVENT_WAIT_MS);
    });
    await Promise.race([firstStarted, first, waitedEnough]);
    clearTimeout(waitTimer);
    const others = Array.from({ length: count - 1 }, (_, i) => run(i + 2));
    return await Promise.all([first, ...others]);
  } finally {
    clearTimeout(timer);
  }
}

/** The largest group of candidates that share a currency: figures in different currencies are
 *  never ranked together, and never converted. Two groups that tie are both under
 *  MIN_VALID_SAMPLES (it is more than half of VALUATION_SAMPLES), so which one comes back does
 *  not matter: the run fails either way. */
function largestCurrencyGroup(candidates: Candidate[]): Candidate[] {
  const groups: Candidate[][] = [];
  for (const candidate of candidates) {
    const group = groups.find((g) => sameCurrency(g[0].result.currency, candidate.result.currency));
    if (group) group.push(candidate);
    else groups.push([candidate]);
  }
  return groups.sort((a, b) => b.length - a.length)[0] ?? [];
}

/** Why a run with too few valuations failed. When every one was refused, or cut by max_tokens,
 *  that is the reason (a refusal is then final); otherwise there is simply no valuation, and a
 *  retry asks for all of them again.
 *  @throws the first valuation's error when every one ended in an error, whatever each says:
 *    the route words it (a busy provider, a lost connection). */
function failedValuation(outcomes: SampleOutcome[]): FailedRunEnd {
  const [first] = outcomes;
  if (!first.ok && outcomes.every((o) => !o.ok && o.reason === first.reason)) {
    if (first.reason === "error") throw first.error;
    if (first.reason === "refusal") return { kind: "failed", reason: "refusal", retryable: false };
    if (first.reason === "max_tokens") return { kind: "failed", reason: "max_tokens", retryable: true };
  }
  return { kind: "failed", reason: "no_valuation", retryable: true };
}

/** The two judgments of the run: the majority of the valuations that were ranked together. The
 *  sentence is the chosen one's, or the first by index, among those that said both levels: a
 *  note arguing "low cyclicality" beside a "high" would make the report contradict its own
 *  margin. None said both: no sentence. The chosen one's memo is kept whole, and may still argue
 *  for its own level. */
function judgmentsOf(group: Candidate[], chosen: Candidate): ValuationJudgments | null {
  const judgments = majorityJudgments(group.map((c) => c.result.judgments), "");
  if (!judgments) return null;
  const agrees = ({ result }: Candidate) =>
    result.judgments?.cyclicality === judgments.cyclicality && result.judgments.predictability === judgments.predictability;
  return { ...judgments, note: (agrees(chosen) ? chosen : group.find(agrees))?.result.judgments?.note ?? "" };
}

/** Price × shares in the analysis's currency, or null when the pieces do not allow it: a price
 *  in another currency (never converted), no scale, no share count. The scale is the dataset's,
 *  the one the prompt asks the figures in: a wrong label from the model fails the units gate,
 *  and must not move the margin too (figures really converted would be misread, against the
 *  prompt's own rule). The model's own serves a dataset that states none. */
function marketCapOf(ctx: PhaseContext, result: AnalystResult): number | null {
  const shares = result.base.bridge?.shares;
  const units = ctx.grounding.extract?.meta.units ?? result.units;
  if (shares == null || !units || !sameCurrency(ctx.currency, result.currency)) return null;
  const marketCap = ctx.currentPrice * shares * UNIT_SCALE[units];
  return Number.isFinite(marketCap) && marketCap > 0 ? marketCap : null;
}

/** The chosen valuation as the server completes it: the judgments, the computed margin, the
 *  buy prices written with it, and the contract. */
function pricedValuation(ctx: PhaseContext, chosen: Candidate, group: Candidate[], samples: ValuationSample[]): { result: AnalystResult; percent: number } {
  const judgments = judgmentsOf(group, chosen);
  const marginOfSafety = computeMarginOfSafety({
    intrinsic: intrinsicTriple(chosen.result),
    crossCheckIntrinsic: chosen.result.crossCheck?.intrinsicPerShare ?? null,
    samples,
    marketCap: marketCapOf(ctx, chosen.result),
    judgments,
  });
  const { judgments: _own, ...declared } = chosen.result;
  const completed: AnalystResult = { ...declared, ...(judgments && { judgments }), marginOfSafety, contract: VALUATION_CONTRACT };
  return { result: applyMarginOfSafety(completed, marginOfSafety.percent), percent: marginOfSafety.percent };
}

/** The gates the valuation fails at the price of the run, with the facts of its own notes.
 *  `mosPercent` is the margin the buy prices were just written with, never the row's: on a
 *  retry the row still holds the one of the attempt before. */
function failedGatesOf(ctx: PhaseContext, result: AnalystResult, mosPercent: number, profile: ValuationProfile): GateCode[] {
  const check = checkValuationBridges(result, mosPercent, ctx.currentPrice, ctx.currency, ctx.grounding.extract, parseUpdateFacts(ctx.claimed.updateNotesMd), { profile });
  return check?.gates.filter((gate) => gate.status === "fail").map((gate) => gate.code) ?? [];
}

/** The valuation: a rationale, then the JSON that fixes the numbers. On Claude five are asked
 *  of the same prompt and the median one is kept whole; elsewhere there is one, with no
 *  deadline, as before 2026-12-25 (but it too must now name its currency). Nothing is streamed but the count. */
export async function runValuationPhase(ctx: PhaseContext, ch: Channel): Promise<string> {
  const { claimed } = ctx;
  if (!claimed.updateNotesMd) return failMissingInput(ctx, ch, "web update");
  const settings = phaseModelSettings("valuation", ctx.aiSettings);
  // The profile of this request, for its prompt, its gates and the row: a correction made while
  // it runs is for the next one.
  const profile = datasetProfile(ctx.grounding.extract);
  const params = valuationParams(ctx, settings, claimed.updateNotesMd, profile);
  const count = valuationSampleCount(settings.model);

  const outcomes = count === 1 ? [await runOneSample(ctx, params, 1)] : await runSamples(ctx, params, count, ch);
  const candidates = outcomes.flatMap((o) => (o.ok ? [o.candidate] : []));
  const group = largestCurrencyGroup(candidates);
  const picked = pickMedianSample(group, Math.min(count, MIN_VALID_SAMPLES));
  if (!picked) {
    const failed = failedValuation(outcomes);
    await failPhase(ctx, ch, runErrorMessage(failed, ctx.language), failed.retryable);
    return failed.reason;
  }

  const { chosen, samples } = picked;
  // Both report requests carry the rationale, so the store cuts a long one.
  if (chosen.memo.length > VALUATION_MEMO_MAX_CHARS) console.warn("[deep-value] memo truncated", chosen.memo.length);
  // The one place the margin, the contract and the run's facts are written: from here on a
  // missing declaration is a failed check, not an analysis saved before the checks existed.
  const priced = pricedValuation(ctx, chosen, group, samples);
  const result: AnalystResult = { ...priced.result, run: { samples, failedGates: failedGatesOf(ctx, priced.result, priced.percent, profile), profile } };
  if ((await finishValuationPhase(claimed, { result, memo: chosen.memo, mosPercent: priced.percent })) === 0) return sendGone(ctx, ch);
  ch.send({ type: "done", analysisId: claimed.id });
  return chosen.stopReason ?? "unknown";
}

/** A half of the report: sections 1-4, or 5-10 continuing the first half stored on the row. */
export async function runReportPart(ctx: PhaseContext, ch: Channel): Promise<string> {
  const { claimed } = ctx;
  const last = claimed.phase === "report2";
  if (!claimed.resultJson) return failMissingInput(ctx, ch, "valuation");
  if (last && !claimed.reportMd) return failMissingInput(ctx, ch, "first half of the report");
  const settings = phaseModelSettings(claimed.phase, ctx.aiSettings);

  // Byte for byte the same in both halves, every input read from the row: the second half
  // reads the first one's prompt cache only on an identical prefix.
  const firstMessage = buildReportUserPrompt({
    ticker: claimed.ticker,
    currentPrice: ctx.currentPrice,
    currency: ctx.currency,
    language: ctx.language,
    currentDate: ctx.currentDate,
    mosPercent: claimed.mosPercent,
    grounding: ctx.grounding,
    // Without the facts block: the rate and the beta are in the fixed valuation, and the prose
    // of the notes keeps every fact with its date and source.
    updateNotes: stripUpdateFacts(claimed.updateNotesMd ?? ""),
    // The chosen valuation alone, without the others it was picked from.
    resultJson: resultJsonForPrompt(claimed.resultJson),
    memo: claimed.valuationMemo ?? "",
    // The rule the valuation was made under, also when the dataset's profile was corrected since.
    methodRuleText: methodRuleText(ctx, readSavedResult(claimed.resultJson)?.run?.profile ?? datasetProfile(ctx.grounding.extract), claimed.updateNotesMd ?? ""),
  });
  const messages: Anthropic.MessageParam[] = last
    ? [
        { role: "user", content: firstMessage },
        // The first half as the server saved it: what the model continues.
        { role: "assistant", content: `${REPORT_START_MARKER}\n${claimed.reportMd}` },
        { role: "user", content: buildReportContinuationPrompt({ language: ctx.language }) },
      ]
    : [{ role: "user", content: firstMessage }];

  const out = gatedForwarder(REPORT_START_MARKER, ch);
  const turn = await runStreamWithToolLoop(
    getAiClient(settings.model),
    {
      ...modelBase(settings),
      // Half a report, 5-8k tokens, plus the reasoning. A ceiling, not a target: at 16000 a
      // first half came to 96% of it (2026-12-25), and one cut there is a failed phase.
      max_tokens: 24000,
      system: buildReportSystemPrompt({ language: ctx.language, mosPercent: claimed.mosPercent }),
      // The two halves share system prompt and first message: the second reads the cache
      // the first wrote, seconds earlier (a read happens only at a breakpoint of the current
      // request, so both set it).
      ...buildPromptCacheParam(settings.model),
      messages,
    },
    out.push,
    1
  );
  out.flush("report");

  const end = classifyRunEnd({ text: out.text(), stopReason: turn.stopReason, hitIterationCap: turn.hitIterationCap });
  if (end.kind === "failed") {
    await failPhase(ctx, ch, runErrorMessage(end, ctx.language), end.retryable);
    return turn.stopReason ?? "failed";
  }
  if (turn.servedBy) out.append(`\n\n${fallbackNote(settings.model, turn.servedBy, isItalian(ctx.language))}`);

  const reportMd = last ? withResultFence(`${claimed.reportMd}\n\n${out.text()}`, claimed.resultJson) : out.text();
  if ((await finishReportPart(claimed, { reportMd, last })) === 0) return sendGone(ctx, ch);
  ch.send({ type: "done", analysisId: claimed.id });
  return turn.stopReason ?? "unknown";
}
