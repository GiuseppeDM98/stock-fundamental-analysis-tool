// The classifier that gives a new dataset its valuation profile: one forced tool call on a
// fixed small model, before the research collects the statements and at a paste's first
// extraction. It names a kind of company; which methods follow is the code's
// (lib/grounding/method-rule.ts), and the user can always correct it in the preview.
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { anthropicClient } from "@/lib/ai/client";
import { PROFILE_REASON_MAX_CHARS } from "@/lib/grounding/schema";
import { VALUATION_PROFILES, type ProfileFields } from "@/types/grounding";

/** Not the user's model, nor in the catalog they pick from: it runs on Claude also when the
 *  valuation runs on DeepSeek, and Opus 5.5 and Sonnet 5.5 refuse a forced tool. */
export const PROFILE_DECIDER_MODEL = "claude-haiku-5-5";
const PROFILE_DECIDER_TIMEOUT_MS = 10_000;

const SYSTEM = `You classify a listed company into ONE valuation profile. You do not value it.
- "financial": a bank, an insurer, an asset manager or any company whose balance sheet IS the business (deposits, loans, insurance reserves). Its debt is raw material, not financing.
- "regulated": a network or infrastructure operator whose revenue or return is set by a regulator (grids, pipelines, water, airports and air navigation, toll roads under a regulated tariff).
- "holding": an investment holding, a listed fund or incubator, a real-estate vehicle or a conglomerate valued on the sum of its assets or stakes.
- "operating": every other company.
When two profiles fit, choose the one that describes where most of the value comes from.
Name only what you recall about THIS listing (the ticker and its exchange suffix), never what the name suggests. Set "known" to false when you cannot say with confidence what the company does: then answer "operating" and say that you do not know it. A wrong certainty is worse than an honest "I do not know".`;

const TOOL = {
  name: "set_profile",
  description: "Record the valuation profile of the company.",
  input_schema: {
    type: "object",
    properties: {
      known: { type: "boolean", description: "Whether you know what this listed company does." },
      profile: { type: "string", enum: [...VALUATION_PROFILES] },
      reason: { type: "string", description: "One sentence of at most 20 words, in English." },
    },
    required: ["known", "profile", "reason"],
  },
} satisfies Anthropic.Tool;

/** The sentence as the preview shows it: one longer than a dataset keeps ends at a whole word. */
function clipReason(reason: unknown): string | null {
  const text = typeof reason === "string" ? reason.trim() : "";
  if (text.length <= PROFILE_REASON_MAX_CHARS) return text || null;
  return `${text.slice(0, PROFILE_REASON_MAX_CHARS - 1).replace(/\s+\S*$/, "")}…`;
}

const UNDECIDED: ProfileFields = { profile: "operating", profileSource: "default", profileReason: null };

/** Capped at ten seconds and never retried. Any failure (no key, an API error, a timeout, an
 *  answer outside the list) is the undecided default: the preview then asks the user to
 *  confirm the profile. So is a company the model says it does not know: asked for a profile
 *  alone, it made up a business for a micro cap and argued from it (2026-12-25). Never throws. */
export async function decideProfile(input: { ticker: string; companyName: string }): Promise<ProfileFields> {
  try {
    // No `thinking` field: a forced call skips thinking on this model, so 200 tokens are the
    // answer's own.
    const message = await anthropicClient().messages.create(
      {
        model: PROFILE_DECIDER_MODEL,
        max_tokens: 200,
        system: SYSTEM,
        tools: [TOOL],
        tool_choice: { type: "tool", name: TOOL.name },
        messages: [{ role: "user", content: `${input.companyName} (${input.ticker})` }],
      },
      { timeout: PROFILE_DECIDER_TIMEOUT_MS, maxRetries: 0 }
    );
    const call = message.content.find((block) => block.type === "tool_use");
    const raw = call?.type === "tool_use" ? (call.input as { known?: unknown; profile?: unknown; reason?: unknown } | null) : null;
    const profile = VALUATION_PROFILES.find((p) => p === raw?.profile);
    if (!profile || raw?.known !== true) {
      console.warn("[profile-decider]", input.ticker, profile ? "company not known" : "no usable answer", message.stop_reason);
      return UNDECIDED;
    }
    return { profile, profileSource: "decider", profileReason: clipReason(raw.reason) };
  } catch (err) {
    console.warn("[profile-decider]", input.ticker, err);
    return UNDECIDED;
  }
}
