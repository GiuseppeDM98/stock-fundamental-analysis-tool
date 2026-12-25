import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { executeWebFetch, executeWebSearch } from "@/lib/ai/web-search-tool";
import { FETCH_FAILED_PREFIX } from "@/lib/ai/transcript-urls";
import { SERVER_SIDE_FALLBACK_BETA, usesServerSideFallback } from "@/lib/ai/client";
import { fallbackServedBy, prepareTurnForReplay } from "@/lib/ai/fallback";
import { AI_MODEL_CATALOG, type AiModelId } from "@/types/ai-settings";

// Default cap for the agentic loop, a runaway-search guard that counts every round: on
// DeepSeek one round of client-executed web_search/web_fetch calls, on Claude (whose
// web_search runs server-side, with no client tool_use) one resume after a `pause_turn`
// (the pause_turn branch below spends an iteration). Matches Claude's own server-side
// web_search loop's default cap (10 rounds before pause_turn) — verified
// empirically (2026-07-10) that a broad multi-stock research prompt at high effort
// needed 7+ rounds to converge; 6 was too tight and silently cut the loop off mid-
// research with no final answer. Callers with heavier research prompts (Deep Value's
// ~5y financials + quality metrics + historical multiples + comparables) pass a higher
// `maxIterations` — reproduced in production (2026-07-10): the default 10 was too low
// for Deep Value and silently returned an empty report with no error.
const DEFAULT_MAX_TOOL_ITERATIONS = 10;

// Cap for the earnings lookup — "give DeepSeek plenty of room": 35 rounds only cost anything
// if the model actually needs them. The route hit the cutoff at the old 10-round default
// (reproduced in production, 2026-08-24). It was the research stage's cap while the research
// was one request; since 2026-11-22 each of its three parts runs at its own searches + fetches
// + 1 (app/api/ai/research). It was also Deep Value's cap while a report could gather its own
// figures, raised 25→35 after real DeepSeek runs hit the "too many search rounds" cutoff;
// since 2026-11-09 every report and lens has a dataset and runs at
// GROUNDED_MAX_TOOL_ITERATIONS below. On Claude it counts the resumes after `pause_turn`.
export const DEEP_RESEARCH_MAX_TOOL_ITERATIONS = 35;

// Cap for every Deep Value report and analyst lens (all on a dataset since 2026-11-09) —
// lower than the research cap above because the web search is RESCOPED, not eliminated:
// the model no longer needs to research 5y of financials/multiples/comparables (they're
// provided), it only needs the post-coverage-date update + qualitative material. Counts
// rounds as DEEP_RESEARCH_MAX_TOOL_ITERATIONS does (on Claude, the resumes after
// `pause_turn`).
export const GROUNDED_MAX_TOOL_ITERATIONS = 12;

// Cap for the blind-first analyst lenses' RECONCILE request — it writes the critique of a
// commitment already made against the finished report, it does not research from scratch,
// so it needs far fewer rounds than either research cap above. Left at the shared default
// (10) would double the cost of the loop for no benefit. On Claude the searches have their
// own cap (`max_uses`, lib/ai/client.ts); on DeepSeek this is the only bound on them.
export const RECONCILE_MAX_TOOL_ITERATIONS = 4;

/** The body of a streaming call as the loop takes it. */
export type StreamParams = Omit<Anthropic.MessageStreamParams, "messages"> & {
  messages: Anthropic.MessageParam[];
};

/**
 * Top-level automatic prompt-caching param for one request, or an empty object when the
 * provider can't take it. Spread into the request params.
 *
 * A cache READ only happens at a breakpoint present in the CURRENT request, so a caller
 * that wants turn N+1 to reuse turn N's prefix must send this on BOTH requests — setting
 * it only on the first one pays the write premium and never reads it back. Anthropic
 * only: DeepSeek's Anthropic-compat proxy rejects `cache_control`.
 */
export function buildPromptCacheParam(model: AiModelId): { cache_control?: { type: "ephemeral" } } {
  return AI_MODEL_CATALOG[model].provider === "anthropic" ? { cache_control: { type: "ephemeral" } } : {};
}

/** The client-executed `web_search` / `web_fetch` calls of one round (DeepSeek), the same
 *  blocks `answerClientToolCalls` answers. Claude's own searches are not here: they run on the
 *  server and come back counted in `usage.server_tool_use`. */
function clientToolCalls(message: Anthropic.Message): { searches: number; fetches: number } {
  let searches = 0;
  let fetches = 0;
  for (const block of message.content) {
    if (block.type !== "tool_use") continue;
    if (block.name === "web_search") searches++;
    else if (block.name === "web_fetch") fetches++;
  }
  return { searches, fetches };
}

// Logged per round so the token cost of a lens's requests and whether the prompt cache is
// actually read are measured, not guessed, and since 2026-11-20 how many searches and
// fetches the round ran: the measure of every search cap in a real run. Shared by both loop
// variants so the non-streaming earnings lookup is just as observable as the streaming routes.
function logRoundUsage(
  round: string,
  usage: Pick<Anthropic.Usage, "input_tokens" | "output_tokens" | "cache_read_input_tokens" | "cache_creation_input_tokens" | "server_tool_use">,
  clientCalls: { searches: number; fetches: number }
): void {
  console.log(
    `[tool-loop] ${round} usage: input=${usage.input_tokens} output=${usage.output_tokens}` +
      (usage.cache_read_input_tokens != null ? ` cache_read=${usage.cache_read_input_tokens}` : "") +
      (usage.cache_creation_input_tokens != null ? ` cache_creation=${usage.cache_creation_input_tokens}` : "") +
      ` searches=${usage.server_tool_use?.web_search_requests ?? clientCalls.searches}` +
      ` fetches=${usage.server_tool_use?.web_fetch_requests ?? clientCalls.fetches}`
  );
}

/** The assistant turn as it goes back into `messages`: unchanged unless a fallback
 * happened mid-output, in which case the declined model's internal blocks are dropped
 * (see `prepareTurnForReplay`). */
function assistantTurn(message: Anthropic.Message): Anthropic.MessageParam {
  return { role: "assistant", content: prepareTurnForReplay(message.content) };
}

/** Logs the switch when a fallback model served the round — the cost and the latency
 * belong to that model, and nothing else in the server logs would show it. */
function logFallback(round: string, requested: string, message: Anthropic.Message): string | null {
  const servedBy = fallbackServedBy(message as unknown as Parameters<typeof fallbackServedBy>[0]);
  if (servedBy) console.log(`[tool-loop] ${round}: ${requested} declined, served by ${servedBy}`);
  return servedBy;
}

/** Options of one loop run. `fetchBudget`: how many client-executed `web_fetch` calls the
 *  run may execute (DeepSeek; Claude's native web_fetch has its own `max_uses`). Without it
 *  the budget is 0: a route that does not declare web_fetch never fetches, and an unexpected
 *  call gets the budget message as its tool_result instead of a throw. */
export interface ToolLoopOptions {
  fetchBudget?: number;
  /** Aborts the request in flight: the loop then rejects. Streaming loop only. */
  signal?: AbortSignal;
  /** Called once, at the first event of the first round: from then on another request can read
   *  the prompt cache this one writes. Streaming loop only. */
  onFirstEvent?: () => void;
  /** Names the run in its log lines ("sample 3"), for a caller that has several in flight.
   *  Streaming loop only. */
  logLabel?: string;
}

/** The fetch budget of one run, shared by all its rounds. */
interface FetchBudget {
  readonly total: number;
  fetchesLeft: number;
}

function fetchBudgetText(total: number): string {
  // Starts with FETCH_FAILED_PREFIX like every fetch that read nothing, so the transcript
  // check (lib/ai/transcript-urls.ts) never counts a refused fetch's URL as seen.
  return `${FETCH_FAILED_PREFIX}: fetch budget exhausted (${total} in this step): use the pages already read and the search summaries.`;
}

/** Runs every client-executed `web_search` and `web_fetch` call in `message` and returns the
 * tool_result user turn to send back, results in the order of the calls — or null when the
 * turn is final (no such call to answer). */
async function answerClientToolCalls(message: Anthropic.Message, budget: FetchBudget): Promise<Anthropic.MessageParam | null> {
  const calls = message.content.filter(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && (b.name === "web_search" || b.name === "web_fetch")
  );
  if (message.stop_reason !== "tool_use" || calls.length === 0) return null;

  // Searches in parallel: DeepSeek's Search API allows 5 requests per second per account (429
  // above). A turn carries 1-3 calls (counted 2026-10-11). A 429 comes back as a tool_result
  // the model reads, never a throw, and no log prints it: none was reported for the two
  // DeepSeek real runs of 2026-10-30, and seeing one is the signal to serialize this map.
  const searchResults = new Map<string, Promise<string>>();
  for (const call of calls) {
    if (call.name === "web_search") searchResults.set(call.id, executeWebSearch((call.input as { query: string }).query));
  }

  // Fetches one at a time: the Fetch API also limits requests per domain, and a research turn
  // usually fetches several pages of the same investor-relations site. Only an executed fetch
  // (read or failed) spends the budget; one beyond it gets the budget message, no call.
  const fetchResults = new Map<string, string>();
  for (const call of calls) {
    if (call.name !== "web_fetch") continue;
    if (budget.fetchesLeft <= 0) {
      fetchResults.set(call.id, fetchBudgetText(budget.total));
      continue;
    }
    budget.fetchesLeft--;
    fetchResults.set(call.id, await executeWebFetch((call.input as { url: string }).url));
  }

  const toolResults = await Promise.all(
    calls.map(async (call) => ({
      type: "tool_result" as const,
      tool_use_id: call.id,
      content: call.name === "web_search" ? await searchResults.get(call.id)! : fetchResults.get(call.id)!,
    }))
  );
  return { role: "user", content: toolResults };
}

interface StreamLoopResult {
  stopReason: string | null;
  // True when the loop exhausted MAX_TOOL_ITERATIONS while the model was still calling
  // tools (or still paused) — distinct from a normal stop, so callers can surface a
  // "still researching" note instead of silently returning an empty/partial answer.
  hitIterationCap: boolean;
  // The full message array (params.messages + every assistant turn + every tool_result
  // user turn), fit to be replayed verbatim as the next call's `messages` — the blind-first
  // analyst lenses' turn 2 needs this to reconcile against turn 1 without re-sending a
  // stripped-down history that could trigger a 400 on an orphaned server_tool_use/tool_use
  // block.
  messages: Anthropic.MessageParam[];
  // Concatenation of every text delta across every round of the loop.
  text: string;
  // The model that actually answered when the server-side refusal fallback served the
  // final round instead of the requested model (Sonnet 5.5 only), else null. Routes that
  // show text append a note naming it, so the reader knows which model wrote it.
  servedBy: string | null;
}

/** Runs a streaming Messages call, forwarding text deltas via `onTextDelta`. If the
 * model emits a `web_search` or `web_fetch` tool_use (the client-executed custom tools — see
 * lib/ai/web-search-tool.ts), executes it and continues the conversation until the model
 * stops calling tools or the iteration cap is hit. */
export async function runStreamWithToolLoop(
  client: Anthropic,
  params: StreamParams,
  onTextDelta: (text: string) => void,
  maxIterations: number = DEFAULT_MAX_TOOL_ITERATIONS,
  options: ToolLoopOptions = {}
): Promise<StreamLoopResult> {
  const messages = [...params.messages];
  const budget: FetchBudget = { total: options.fetchBudget ?? 0, fetchesLeft: options.fetchBudget ?? 0 };
  let stopReason: string | null = null;
  let text = "";
  let servedBy: string | null = null;
  let started = false;

  for (let i = 0; i < maxIterations; i++) {
    const round = `${options.logLabel ? `${options.logLabel} ` : ""}round ${i + 1}`;
    const stream = openStream(client, { ...params, messages }, options.signal);

    for await (const event of stream) {
      if (!started) {
        started = true;
        options.onFirstEvent?.();
      }
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        text += event.delta.text;
        onTextDelta(event.delta.text);
      } else if (event.type === "message_delta" && event.delta.stop_reason) {
        stopReason = event.delta.stop_reason;
      }
    }

    const finalMessage = await stream.finalMessage();
    messages.push(assistantTurn(finalMessage));
    logRoundUsage(round, finalMessage.usage, clientToolCalls(finalMessage));
    servedBy = logFallback(round, params.model, finalMessage);

    // Claude's server-side web_search interrupts the turn with stop_reason "pause_turn"
    // after ~10 internal search rounds — a real, ongoing turn, not a terminal state.
    // Treating it as terminal returns a partial/often-empty answer silently. Resume by
    // re-sending the SAME messages array (the assistant turn is already appended above)
    // — never append a new user message after a pause, only after resuming it.
    if (finalMessage.stop_reason === "pause_turn") continue;

    const toolResultTurn = await answerClientToolCalls(finalMessage, budget);
    if (!toolResultTurn) return { stopReason, hitIterationCap: false, messages, text, servedBy };
    messages.push(toolResultTurn);
  }

  return { stopReason, hitIterationCap: true, messages, text, servedBy };
}

/** The raw streaming events and final message the loop reads — the part the regular and
 * the beta stream have in common. */
interface LoopStream extends AsyncIterable<Anthropic.RawMessageStreamEvent> {
  finalMessage(): Promise<Anthropic.Message>;
}

/** Opens one streaming round: on the beta endpoint with the server-side refusal fallback
 * for the models that opt in (`usesServerSideFallback`), on the regular one otherwise.
 * The casts are the seam between the beta and regular types: the loop reads only text
 * deltas, `stop_reason`, content, model and usage, which both shapes share. (The SDK's
 * beta namespace exports no stream-params alias; `.stream()` takes the same body as the
 * non-streaming create, so that type stands in for it.) */
function openStream(client: Anthropic, params: Anthropic.MessageStreamParams, signal?: AbortSignal): LoopStream {
  // On both endpoints: the default model goes through the beta one.
  const requestOptions = signal ? { signal } : undefined;
  if (!usesServerSideFallback(params.model)) return client.messages.stream(params, requestOptions);
  return client.beta.messages.stream(
    {
      ...(params as unknown as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming),
      betas: [SERVER_SIDE_FALLBACK_BETA],
      fallbacks: "default",
    },
    requestOptions
  ) as unknown as LoopStream;
}

/** Non-streaming twin of `openStream`. */
function createMessage(client: Anthropic, params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> {
  if (!usesServerSideFallback(params.model)) return client.messages.create(params);
  return client.beta.messages.create({
    ...(params as unknown as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming),
    betas: [SERVER_SIDE_FALLBACK_BETA],
    fallbacks: "default",
  }) as unknown as Promise<Anthropic.Message>;
}

type CreateParams = Omit<Anthropic.MessageCreateParamsNonStreaming, "messages"> & {
  messages: Anthropic.MessageParam[];
};

export interface CreateLoopResult {
  // The last assistant message received — the final answer unless hitIterationCap.
  message: Anthropic.Message;
  stopReason: string | null;
  // Same meaning as StreamLoopResult.hitIterationCap: the cap ran out while the model was
  // still calling tools or still paused, so `message` is NOT a final answer (typically
  // another tool_use or a paused partial turn). Callers must not parse it as one.
  hitIterationCap: boolean;
  messages: Anthropic.MessageParam[];
  // Same meaning as StreamLoopResult.servedBy.
  servedBy: string | null;
}

/** Non-streaming equivalent of `runStreamWithToolLoop`, for one-shot structured-JSON
 * lookups (e.g. the earnings route). Same loop semantics: resumes on `pause_turn`,
 * answers client-executed `web_search` and `web_fetch` calls, logs usage per round, and
 * reports `hitIterationCap` when it gave up before a final answer. */
export async function runCreateWithToolLoop(
  client: Anthropic,
  params: CreateParams,
  maxIterations: number = DEFAULT_MAX_TOOL_ITERATIONS,
  options: ToolLoopOptions = {}
): Promise<CreateLoopResult> {
  const messages = [...params.messages];
  const budget: FetchBudget = { total: options.fetchBudget ?? 0, fetchesLeft: options.fetchBudget ?? 0 };
  let lastMessage: Anthropic.Message | null = null;
  let servedBy: string | null = null;

  for (let i = 0; i < maxIterations; i++) {
    lastMessage = await createMessage(client, { ...params, messages });
    messages.push(assistantTurn(lastMessage));
    logRoundUsage(`round ${i + 1}`, lastMessage.usage, clientToolCalls(lastMessage));
    servedBy = logFallback(`round ${i + 1}`, params.model, lastMessage);

    // Same resume-on-pause rule as the streaming loop above.
    if (lastMessage.stop_reason === "pause_turn") continue;

    const toolResultTurn = await answerClientToolCalls(lastMessage, budget);
    if (!toolResultTurn) {
      return { message: lastMessage, stopReason: lastMessage.stop_reason, hitIterationCap: false, messages, servedBy };
    }
    messages.push(toolResultTurn);
  }

  if (!lastMessage) throw new Error("runCreateWithToolLoop: maxIterations must be at least 1");
  return { message: lastMessage, stopReason: lastMessage.stop_reason, hitIterationCap: true, messages, servedBy };
}
