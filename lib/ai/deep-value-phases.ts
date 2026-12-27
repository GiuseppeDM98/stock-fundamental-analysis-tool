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
import { getAiClient, buildThinkingParam, buildEffortConfig, buildWebSearchTools } from "@/lib/ai/client";
import { runStreamWithToolLoop, buildPromptCacheParam, type StreamParams } from "@/lib/ai/tool-loop";
import { createStreamGate } from "@/lib/ai/stream-gate";
import { fallbackNote } from "@/lib/ai/fallback";
import { classifyRunEnd, type FailedRunEnd } from "@/lib/ai/run-outcome";
import { runErrorMessage } from "@/lib/ai/error-status";
import { updatePhaseSettings } from "@/lib/ai/ai-preferences";
import type { createSseChannel } from "@/lib/ai/sse";
import { UPDATE_MAX_SEARCHES } from "@/lib/ai/deep-value-prompts";
import { reportRequest, updateRequest, valuationRequest, type RunTexts } from "@/lib/ai/deep-value-requests";
import { NOTES_START_MARKER, REPORT_START_MARKER, parseDeepValueJson, stripTrailingOpenJsonFence, withResultFence } from "@/lib/report/parse-deep-value-json";
import {
  failAnalysisRun,
  finishReportPart,
  finishUpdatePhase,
  finishValuationPhase,
  VALUATION_MEMO_MAX_CHARS,
  type ClaimedPhase,
} from "@/lib/analyses-store";
import { candidateFromText, closeValuation, type ValuationCandidate } from "@/lib/report/valuation-close";
import { MIN_VALID_SAMPLES, valuationSampleCount } from "@/lib/report/valuation-samples";
import { datasetProfile } from "@/lib/grounding/method-rule";
import { AnalysisRunGone } from "@/lib/analysis-run-errors";
import { callSiteDefaultEffort, capEffort, type AiEffort, type AiModelId, type AiSettings } from "@/types/ai-settings";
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

/** The row and its dataset as the shared request builders read them (lib/ai/deep-value-requests.ts). */
function runTextsOf(ctx: PhaseContext): RunTexts {
  const { claimed } = ctx;
  return {
    ticker: claimed.ticker,
    companyName: claimed.companyName,
    language: ctx.language,
    currentDate: ctx.currentDate,
    currentPrice: ctx.currentPrice,
    currency: ctx.currency,
    grounding: ctx.grounding,
    updateNotesMd: claimed.updateNotesMd,
    resultJson: claimed.resultJson,
    valuationMemo: claimed.valuationMemo,
    reportMd: claimed.reportMd,
    mosPercent: claimed.mosPercent,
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
  const request = updateRequest(runTextsOf(ctx));
  const out = gatedForwarder(NOTES_START_MARKER, ch);
  const turn = await runStreamWithToolLoop(
    getAiClient(settings.model),
    {
      ...modelBase(settings),
      // Notes under 600 words, the facts block and the reasoning between searches: a ceiling,
      // not a target.
      max_tokens: 16000,
      system: request.system,
      // On DeepSeek the search is the client's tool and has no cap of its own: the rounds bind.
      tools: buildWebSearchTools(settings.model, { maxUses: UPDATE_MAX_SEARCHES }),
      messages: request.messages,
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

type SampleOutcome =
  | { ok: true; candidate: ValuationCandidate }
  | { ok: false; reason: "refusal" | "max_tokens" | "no_valuation" | "deadline" }
  | { ok: false; reason: "error"; error: unknown };

/** The request every valuation of the run sends, byte for byte the same: the second to the
 *  fifth read the prompt cache the first one writes, and none can know which one it is. */
function valuationParams(ctx: PhaseContext, settings: AiSettings, profile: ValuationProfile): StreamParams {
  const request = valuationRequest(runTextsOf(ctx), profile);
  return {
    ...modelBase(settings),
    // A rationale under 400 words and a JSON of about 3.5k tokens, plus the reasoning.
    max_tokens: 32000,
    system: request.system,
    ...buildPromptCacheParam(settings.model),
    messages: request.messages,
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
    // The log line keeps the whole JSON also when the sample is discarded: the row keeps a summary.
    console.info("[valuation-sample]", ctx.claimed.id, index, elapsed(), turn.stopReason, turn.servedBy ?? "-", JSON.stringify(parseDeepValueJson(turn.text)));
    const candidate = candidateFromText(turn.text, turn.stopReason, index);
    return typeof candidate === "string" ? { ok: false, reason: candidate } : { ok: true, candidate };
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
  const params = valuationParams(ctx, settings, profile);
  const count = valuationSampleCount(settings.model);

  const outcomes = count === 1 ? [await runOneSample(ctx, params, 1)] : await runSamples(ctx, params, count, ch);
  const candidates = outcomes.flatMap((o) => (o.ok ? [o.candidate] : []));
  const closed = closeValuation(
    candidates,
    { extract: ctx.grounding.extract, currentPrice: ctx.currentPrice, currency: ctx.currency, updateNotesMd: claimed.updateNotesMd, profile },
    Math.min(count, MIN_VALID_SAMPLES)
  );
  if (!closed) {
    const failed = failedValuation(outcomes);
    await failPhase(ctx, ch, runErrorMessage(failed, ctx.language), failed.retryable);
    return failed.reason;
  }

  // Both report requests carry the rationale, so the store cuts a long one.
  if (closed.memo.length > VALUATION_MEMO_MAX_CHARS) console.warn("[deep-value] memo truncated", closed.memo.length);
  if ((await finishValuationPhase(claimed, { result: closed.result, memo: closed.memo, mosPercent: closed.mosPercent, unvaluable: closed.unvaluable })) === 0) return sendGone(ctx, ch);
  ch.send({ type: "done", analysisId: claimed.id });
  return candidates.find((c) => c.index === closed.chosenIndex)?.stopReason ?? "unknown";
}

/** A half of the report: sections 1-4, or 5-10 continuing the first half stored on the row. */
export async function runReportPart(ctx: PhaseContext, ch: Channel): Promise<string> {
  const { claimed } = ctx;
  const last = claimed.phase === "report2";
  if (!claimed.resultJson) return failMissingInput(ctx, ch, "valuation");
  if (last && !claimed.reportMd) return failMissingInput(ctx, ch, "first half of the report");
  const settings = phaseModelSettings(claimed.phase, ctx.aiSettings);

  // The first message is byte for byte the same in both halves (the second reads the first
  // one's prompt cache only on an identical prefix); the continuation carries the first half
  // the row holds as the assistant turn.
  const request = reportRequest(runTextsOf(ctx), last ? 2 : 1);

  const out = gatedForwarder(REPORT_START_MARKER, ch);
  const turn = await runStreamWithToolLoop(
    getAiClient(settings.model),
    {
      ...modelBase(settings),
      // Half a report, 5-8k tokens, plus the reasoning. A ceiling, not a target: at 16000 a
      // first half came to 96% of it (2026-12-25), and one cut there is a failed phase.
      max_tokens: 24000,
      system: request.system,
      // The two halves share system prompt and first message: the second reads the cache
      // the first wrote, seconds earlier (a read happens only at a breakpoint of the current
      // request, so both set it).
      ...buildPromptCacheParam(settings.model),
      messages: request.messages,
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
