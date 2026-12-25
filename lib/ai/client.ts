import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL_CATALOG, type AiEffort, type AiModelId } from "@/types/ai-settings";
import { CUSTOM_WEB_FETCH_TOOL, CUSTOM_WEB_SEARCH_TOOL } from "@/lib/ai/web-search-tool";

const DEEPSEEK_BASE_URL = "https://api.deepseek.com/anthropic";

let _anthropicClient: Anthropic | null = null;
let _deepseekClient: Anthropic | null = null;

/** The client of Anthropic's own API, whatever model the user runs on. */
export function anthropicClient(): Anthropic {
  return (_anthropicClient ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }));
}

/** Returns the Anthropic-SDK client for the given model — DeepSeek is reached
 * via the same SDK pointed at its Anthropic-compatible endpoint (verified
 * 2026-07-10: accepts the literal model string, web search, and thinking). */
export function getAiClient(model: AiModelId): Anthropic {
  const provider = AI_MODEL_CATALOG[model].provider;
  if (provider === "deepseek") {
    return (_deepseekClient ??= new Anthropic({
      apiKey: process.env.DEEPSEEK_API_KEY,
      baseURL: DEEPSEEK_BASE_URL,
    }));
  }
  return anthropicClient();
}

/** Maps the user's "thinking" toggle to the API's thinking config.
 *
 * `between_tools` is accepted only at effort `high` or below, which since 2026-11-20 is
 * every request the app sends, so the effort no longer decides anything here. */
export function buildThinkingParam(thinking: boolean, model?: AiModelId): Anthropic.ThinkingConfigParam {
  if (thinking) return { type: "adaptive" };
  // Opus 5.5 has no off: `disabled` is a 400 at every effort and `between_tools` is Sonnet
  // 5.5's alone, so the toggle changes nothing there and the run records thinking as on.
  if (model === "claude-opus-5-5") return { type: "adaptive" };
  // Sonnet 5.5 rejects `disabled` with a 400; `between_tools` is its off.
  return model === "claude-sonnet-5-5" ? { type: "between_tools" } : { type: "disabled" };
}

/** The `output_config` for the chosen effort. The SDK (>= 0.133) types every level, so no
 * cast is needed. */
export function buildEffortConfig(effort: AiEffort): Anthropic.OutputConfig {
  return { effort };
}

/** Beta header for the server-side refusal fallback in its `"default"` form. */
export const SERVER_SIDE_FALLBACK_BETA = "server-side-fallback-2026-07-01";

/** Whether a call on `model` opts into the server-side refusal fallback
 * (`fallbacks: "default"`).
 *
 * Claude Sonnet 5.5 and Claude Opus 5.5 among the catalog's models: their safety classifiers
 * can decline with HTTP 200 and `stop_reason: "refusal"`. With the fallback the API re-runs
 * the decline inside the same call on the model Anthropic recommends for its category: on
 * Sonnet 5.5 a `cyber` or `frontier_llm` decline goes to Claude Sonnet 5 (`bio`,
 * `reasoning_extraction` and `general_harms` are not retried and still reach the routes as
 * a refusal); on Opus 5.5 (2026-11-28) `reasoning_extraction` is not retried, and the model
 * that answers runs without Opus 5.5's thinking blocks. A benign valuation flagged by a
 * classifier is then an answer from another model, named in the saved text, not a failed
 * run. Opus 4.8 and Sonnet 5 take no fallback, and DeepSeek is a different
 * provider behind the same SDK: its Anthropic-compat endpoint has no beta surface, so
 * the parameter is never sent there. A `between_tools` request that falls back runs on
 * Sonnet 5 with thinking disabled, server-side, so `buildThinkingParam()` needs no
 * special case. */
export function usesServerSideFallback(model: string): boolean {
  return model === "claude-sonnet-5-5" || model === "claude-opus-5-5";
}

/** Claude's models use the native server-side web_search tool (executed and parsed by
 * Anthropic's infrastructure). DeepSeek's server-side web_search tool call parsing is
 * unreliable through the Anthropic-compat proxy (reproduced in production — see
 * types/ai-settings.ts), so it gets a client-executed custom tool instead (standard
 * function-calling, resolved via lib/ai/tool-loop.ts + lib/ai/web-search-tool.ts).
 *
 * `maxUses` makes the cap real on Claude: `max_uses` counts a whole turn, pause_turn resumes
 * included, only for calls Claude makes directly. The `_20260209` tool calls from code
 * execution by default, and those calls are counted per request, so the cap re-armed at
 * every resume (Anthropic's "Web search tool" docs, § Max uses, read 2026-11-21). On DeepSeek
 * the option has no effect: the shared loop runs every search, and only its rounds bound them. */
export function buildWebSearchTools(model: AiModelId, options: { maxUses?: number } = {}): Anthropic.ToolUnion[] {
  const info = AI_MODEL_CATALOG[model];
  if (!info.supportsWebSearch) return [];
  if (info.provider === "deepseek") return [CUSTOM_WEB_SEARCH_TOOL as unknown as Anthropic.ToolUnion];
  if (options.maxUses === undefined) return [{ type: "web_search_20260209", name: "web_search" }];
  return [{ type: "web_search_20260209", name: "web_search", max_uses: options.maxUses, allowed_callers: ["direct"] }];
}

/** Web searches one lens request may run on Claude. */
export const LENS_MAX_SEARCHES = 5;

/** Text tokens of one page Claude's native web_fetch puts in context. It does not limit a
 *  PDF, which is read whole: the research prompt allows at most two, in the statements part
 *  only (RESEARCH_MAX_PDFS, lib/ai/research-parts.ts). */
export const RESEARCH_FETCH_MAX_CONTENT_TOKENS = 40000;

/** The research stage's tools for one part (app/api/ai/research): web search plus web fetch,
 *  so the model reads the primary documents and not only search snippets. Claude gets the
 *  native tools called directly, so `max_uses` counts the whole turn (called from code
 *  execution, their default, the count restarted at every pause_turn resume: 16 fetches
 *  under a cap of 8 on 2026-11-20); never declare code_execution next to them. DeepSeek gets
 *  the two client-executed tools, whose fetch cap the shared loop applies (`fetchBudget`). */
export function buildResearchTools(model: AiModelId, budget: { searches: number; fetches: number }): Anthropic.ToolUnion[] {
  if (AI_MODEL_CATALOG[model].provider === "deepseek") {
    return [CUSTOM_WEB_SEARCH_TOOL as unknown as Anthropic.ToolUnion, CUSTOM_WEB_FETCH_TOOL as unknown as Anthropic.ToolUnion];
  }
  return [
    { type: "web_search_20260209", name: "web_search", max_uses: budget.searches, allowed_callers: ["direct"] },
    { type: "web_fetch_20260209", name: "web_fetch", max_uses: budget.fetches, max_content_tokens: RESEARCH_FETCH_MAX_CONTENT_TOKENS, allowed_callers: ["direct"] },
  ];
}
