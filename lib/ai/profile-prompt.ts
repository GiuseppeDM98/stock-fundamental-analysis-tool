// The text the profile classifier is asked with, and what its answer is worth (moved out of
// lib/ai/profile-decider.ts on 2026-12-26). Pure, with no client: the app's classifier
// (decideProfile, one forced tool call) and the /deep-value command, where an agent of a Claude
// Code session answers the same question, read the same prompt and judge the answer the same way.
import { PROFILE_REASON_MAX_CHARS } from "@/lib/grounding/schema";
import { VALUATION_PROFILES, type ProfileFields } from "@/types/grounding";

const SYSTEM = `You classify a listed company into ONE valuation profile. You do not value it.
- "financial": a bank, an insurer, an asset manager or any company whose balance sheet IS the business (deposits, loans, insurance reserves). Its debt is raw material, not financing.
- "regulated": a network or infrastructure operator whose revenue or return is set by a regulator (grids, pipelines, water, airports and air navigation, toll roads under a regulated tariff).
- "holding": an investment holding, a listed fund or incubator, a real-estate vehicle or a conglomerate valued on the sum of its assets or stakes.
- "operating": every other company.
When two profiles fit, choose the one that describes where most of the value comes from.
Name only what you recall about THIS listing (the ticker and its exchange suffix), never what the name suggests. Set "known" to false when you cannot say with confidence what the company does: then answer "operating" and say that you do not know it. A wrong certainty is worse than an honest "I do not know".`;

/** The classifier's system prompt and its one user message: the listing, nothing else. */
export function profileDeciderPrompt(input: { ticker: string; companyName: string }): { system: string; user: string } {
  return { system: SYSTEM, user: `${input.companyName} (${input.ticker})` };
}

/** The sentence as the preview shows it: one longer than a dataset keeps ends at a whole word. */
function clipReason(reason: unknown): string | null {
  const text = typeof reason === "string" ? reason.trim() : "";
  if (text.length <= PROFILE_REASON_MAX_CHARS) return text || null;
  return `${text.slice(0, PROFILE_REASON_MAX_CHARS - 1).replace(/\s+\S*$/, "")}…`;
}

const UNDECIDED: ProfileFields = { profile: "operating", profileSource: "default", profileReason: null };

/**
 * What the classifier's answer (`{ known, profile, reason }`) decides. An answer of another
 * shape, a profile outside the list, or a company the model says it does not know is the
 * undecided default (`profileSource: "default"`): asked for a profile alone, it made up a
 * business for a micro cap and argued from it (2026-12-25).
 */
export function profileFromAnswer(raw: unknown): ProfileFields {
  const answer = raw != null && typeof raw === "object" ? (raw as { known?: unknown; profile?: unknown; reason?: unknown }) : null;
  const profile = VALUATION_PROFILES.find((p) => p === answer?.profile);
  if (!profile || answer?.known !== true) return UNDECIDED;
  return { profile, profileSource: "decider", profileReason: clipReason(answer.reason) };
}
