// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const createMock = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/client", () => ({ anthropicClient: () => ({ messages: { create: (...args: unknown[]) => createMock(...args) } }) }));

import { decideProfile } from "@/lib/ai/profile-decider";

const answers = (input: object | null) => createMock.mockResolvedValue({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "set_profile", input: input && { known: true, ...input } }] });
const ask = () => decideProfile({ ticker: "FNCT.MI", companyName: "Fenicottero Reti" });
const UNDECIDED = { profile: "operating", profileSource: "default", profileReason: null };

beforeEach(() => {
  createMock.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("decideProfile", () => {
  it("returns the model's profile with its sentence, cut at what a dataset keeps", async () => {
    answers({ profile: "regulated", reason: "A regulator sets its tariff." });
    expect(await ask()).toEqual({ profile: "regulated", profileSource: "decider", profileReason: "A regulator sets its tariff." });
    // 60 words of four letters: the last whole word under 200 characters, never half of one.
    answers({ profile: "holding", reason: "word ".repeat(60) });
    expect((await ask()).profileReason).toMatch(/^(word ){38}word…$/);
    answers({ profile: "holding" });
    expect(await ask()).toEqual({ profile: "holding", profileSource: "decider", profileReason: null });
  });

  it("forces one tool on the small model, without a thinking field, for ten seconds and once", async () => {
    answers({ profile: "operating", reason: "It sells goods." });
    await ask();
    const [params, options] = createMock.mock.calls[0];
    expect(params).toMatchObject({ model: "claude-haiku-5-5", tool_choice: { type: "tool", name: "set_profile" } });
    expect(params.tools.map((t: { name: string }) => t.name)).toEqual(["set_profile"]);
    expect(params.messages).toEqual([{ role: "user", content: "Fenicottero Reti (FNCT.MI)" }]);
    expect(params).not.toHaveProperty("thinking");
    expect(options).toEqual({ timeout: 10_000, maxRetries: 0 });
  });

  it.each([
    ["a profile off the list", () => answers({ profile: "bank", reason: "A bank." })],
    ["a company the model does not know", () => answers({ known: false, profile: "operating", reason: "I do not know it." })],
    ["an answer that does not say whether it knows it", () => answers({ known: undefined, profile: "holding", reason: "It owns stakes." })],
    ["an input that is not an object", () => answers(null)],
    ["an answer with no tool call", () => createMock.mockResolvedValue({ stop_reason: "refusal", content: [] })],
    ["an API error or a timeout", () => createMock.mockRejectedValue(new Error("Request timed out."))],
  ])("is undecided on %s, and never throws", async (_what, arrange) => {
    arrange();
    expect(await ask()).toEqual(UNDECIDED);
    expect(console.warn).toHaveBeenCalled();
  });
});
