// The classifier that gives a new dataset its valuation profile: one forced tool call on a
// fixed small model, before the research collects the statements and at a paste's first
// extraction. It names a kind of company; which methods follow is the code's
// (lib/grounding/method-rule.ts), and the user can always correct it in the preview. Its
// prompt and the reading of its answer live in lib/ai/profile-prompt.ts, which has no client.
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { anthropicClient } from "@/lib/ai/client";
import { profileDeciderPrompt, profileFromAnswer } from "@/lib/ai/profile-prompt";
import { VALUATION_PROFILES, type ProfileFields } from "@/types/grounding";

/** Not the user's model, nor in the catalog they pick from: it runs on Claude also when the
 *  valuation runs on DeepSeek, and Opus 5.5 and Sonnet 5.5 refuse a forced tool. */
export const PROFILE_DECIDER_MODEL = "claude-haiku-5-5";
const PROFILE_DECIDER_TIMEOUT_MS = 10_000;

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

/** Capped at ten seconds and never retried. Any failure (no key, an API error, a timeout, an
 *  answer outside the list) is the undecided default: the preview then asks the user to
 *  confirm the profile. So is a company the model says it does not know. Never throws. */
export async function decideProfile(input: { ticker: string; companyName: string }): Promise<ProfileFields> {
  try {
    const prompt = profileDeciderPrompt(input);
    // No `thinking` field: a forced call skips thinking on this model, so 200 tokens are the
    // answer's own.
    const message = await anthropicClient().messages.create(
      {
        model: PROFILE_DECIDER_MODEL,
        max_tokens: 200,
        system: prompt.system,
        tools: [TOOL],
        tool_choice: { type: "tool", name: TOOL.name },
        messages: [{ role: "user", content: prompt.user }],
      },
      { timeout: PROFILE_DECIDER_TIMEOUT_MS, maxRetries: 0 }
    );
    const call = message.content.find((block) => block.type === "tool_use");
    const raw = call?.type === "tool_use" ? (call.input as { profile?: unknown } | null) : null;
    const decided = profileFromAnswer(raw);
    if (decided.profileSource === "default") {
      const named = VALUATION_PROFILES.some((p) => p === raw?.profile);
      console.warn("[profile-decider]", input.ticker, named ? "company not known" : "no usable answer", message.stop_reason);
    }
    return decided;
  } catch (err) {
    console.warn("[profile-decider]", input.ticker, err);
    return profileFromAnswer(null);
  }
}
