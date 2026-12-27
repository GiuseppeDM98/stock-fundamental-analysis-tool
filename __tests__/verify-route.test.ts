// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { parseDeepValueJson } from "@/lib/report/parse-deep-value-json";
import { parseSseEvent } from "@/lib/sse-reader";
import type { AiRunEvent } from "@/types/ai-run";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";
import { NOT_VALUABLE_RESULT } from "./unvaluable-test-helpers";

const runStreamMock = vi.fn();
const userFindUnique = vi.fn();
const analysisFindFirst = vi.fn();
const datasetFindFirst = vi.fn();
const saveLensBlind = vi.fn();
const saveLensCritique = vi.fn();
const saveLensResult = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => ({ user: { id: "u1" } })) }));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: (...args: unknown[]) => userFindUnique(...args) },
    analysis: { findFirst: (...args: unknown[]) => analysisFindFirst(...args) },
    financialDataset: { findFirst: (...args: unknown[]) => datasetFindFirst(...args) },
  },
}));
vi.mock("@/lib/yahoo-client", () => ({ getQuote: vi.fn(async () => ({ regularMarketPrice: 10, currency: "EUR" })) }));
vi.mock("@/lib/ai/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/client")>()),
  // The real constructor throws without an API key.
  getAiClient: vi.fn(() => ({})),
}));
vi.mock("@/lib/ai/tool-loop", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/tool-loop")>()),
  runStreamWithToolLoop: (...args: unknown[]) => runStreamMock(...args),
}));
// The row is read for real (through db.analysis.findFirst); only the writes are spied.
vi.mock("@/lib/analyses-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/analyses-store")>()),
  saveLensBlind: (...args: unknown[]) => saveLensBlind(...args),
  saveLensCritique: (...args: unknown[]) => saveLensCritique(...args),
  saveLensResult: (...args: unknown[]) => saveLensResult(...args),
}));

import { POST } from "@/app/api/ai/deep-value/verify/route";
import { getQuote } from "@/lib/yahoo-client";

function post(body: unknown): Request {
  return new Request("http://localhost/api/ai/deep-value/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** One phase of a lens on the saved analysis an1 of ticker AAA. */
const blindPhase = (body: Record<string, unknown> = {}) => post({ ticker: "AAA", analysisId: "an1", phase: "blind", ...body });
const reconcilePhase = (body: Record<string, unknown> = {}) => post({ ticker: "AAA", analysisId: "an1", phase: "reconcile", ...body });
const finalPhase = (body: Record<string, unknown> = {}) => post({ ticker: "AAA", analysisId: "an1", phase: "final", ...body });

/** Every event of an SSE response, in order. */
async function events(res: Response): Promise<AiRunEvent[]> {
  return (await res.text())
    .split("\n\n")
    .map((chunk) => parseSseEvent<AiRunEvent>(chunk))
    .filter((e): e is AiRunEvent => e != null);
}
const textOf = (evs: AiRunEvent[]) => evs.map((e) => (e.type === "text" ? e.text : "")).join("");

const FINAL = '```json\n{"method":"DCF","sector":"S","currency":"EUR","bull":{"intrinsicValue":140},"base":{"intrinsicValue":120},"bear":{"intrinsicValue":90}}\n```';
// The contract before: buy prices alone.
const OLD_FINAL = '```json\n{"method":"DCF","sector":"S","currency":"EUR","bull":{"fairValue":12},"base":{"fairValue":10},"bear":{"fairValue":8}}\n```';

// The saved base result the gates run on (the result column, read before the fence).
const BASE_RESULT_JSON = JSON.stringify({ method: "EV/EBITDA", sector: "S", currency: "EUR", bull: { fairValue: 12 }, base: { fairValue: 10 }, bear: { fairValue: 8 } });

type ModelParams = {
  system: string;
  messages: Array<{ role: string; content: string }>;
  output_config: { effort: string };
  tools?: unknown[];
  cache_control?: unknown;
  max_tokens: number;
};
const paramsOf = (call: number) => runStreamMock.mock.calls[call][1] as ModelParams;
/** The last user message of the n-th model call. */
const userPromptOf = (call: number) => paramsOf(call).messages.at(-1)!.content;

// Invented, round figures.
const EXTRACT = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
  financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: 1000, netDebt: 500, sharesDiluted: 100 })],
});
const BLIND_OBJECT = { method: "DCF", sector: "S", currency: "EUR", bull: { intrinsicValue: 130 }, base: { intrinsicValue: 110 }, bear: { intrinsicValue: 80 } };
const BLIND = "```json\n" + JSON.stringify(BLIND_OBJECT) + "\n```";
// The commitment as the blind phase persists it, at the analysis's 20% margin.
const BLIND_COLUMN = JSON.stringify({
  ...BLIND_OBJECT,
  bull: { fairValue: 104, intrinsic: 130 },
  base: { fairValue: 88, intrinsic: 110 },
  bear: { fairValue: 64, intrinsic: 80 },
  rationale: "Net debt dominates.",
});
const WARNING = { code: "value_conflict", severity: "warn", fiscalYear: 2025, detail: "ebitda: 1000 (income_statement #1) vs 1100 (other #2)" };

const DATASET_ROW = {
  id: "ds1",
  dataJson: JSON.stringify({
    ...EXTRACT,
    datasetMeta: { ticker: "AAA", createdAt: "2026-10-27T09:00:00.000Z", origin: "paste", pasteDatasetId: null, webDatasetId: null },
  }),
  blocksJson: JSON.stringify([{ id: "blk-1", kind: "income_statement", text: "RAW PASTE never shown to a lens" }]),
  warningsJson: JSON.stringify([WARNING]),
  createdAt: new Date("2026-10-27T09:00:00Z"),
};

/** A finished analysis on dataset ds1, with its base result and the price it was saved at. */
const analysisRow = (overrides: Record<string, unknown> = {}) => ({
  runStatus: "done",
  ticker: "AAA",
  reportLanguage: "English",
  datasetId: "ds1",
  groundingJson: null,
  mosPercent: 20,
  currency: "EUR",
  updateNotesMd: null,
  reportMd: "## 1. Saved report",
  priceAtAnalysis: 9,
  priceCurrency: "EUR",
  resultJson: BASE_RESULT_JSON,
  createdAt: new Date("2026-10-01T09:00:00Z"),
  reviewBlindJson: BLIND_COLUMN,
  ...overrides,
});

/** The model returns `text` without streaming it (Phase 1). */
function blindTurn(text: string, stopReason = "end_turn") {
  runStreamMock.mockImplementationOnce(async () => ({ stopReason, hitIterationCap: false, servedBy: null, text, messages: [] }));
}
/** The model streams `chunks` (Phase 2). */
function reconcileTurn(chunks: string[], stopReason = "end_turn") {
  runStreamMock.mockImplementationOnce(async (_client: unknown, _params: unknown, onText: (t: string) => void) => {
    for (const chunk of chunks) onText(chunk);
    return { stopReason, hitIterationCap: false, servedBy: null, text: chunks.join(""), messages: [] };
  });
}
/** The model answers Phase 3 with `text`, streaming nothing the route forwards. */
function finalTurn(text: string, stopReason = "end_turn", hitIterationCap = false) {
  runStreamMock.mockImplementationOnce(async () => ({ stopReason, hitIterationCap, servedBy: null, text, messages: [] }));
}

const CRITIQUE_COLUMN = "Critique stored by Phase 2.";
const LENS_TOOLS = [{ type: "web_search_20260209", name: "web_search", max_uses: 5, allowed_callers: ["direct"] }];

beforeEach(() => {
  runStreamMock.mockReset();
  userFindUnique.mockReset().mockResolvedValue({ aiModel: "claude-opus-4-8", aiEffort: "high", aiThinkingEnabled: true });
  analysisFindFirst.mockReset().mockResolvedValue(analysisRow());
  datasetFindFirst.mockReset().mockResolvedValue(DATASET_ROW);
  saveLensBlind.mockReset().mockResolvedValue(1);
  saveLensCritique.mockReset().mockResolvedValue(1);
  saveLensResult.mockReset().mockResolvedValue(1);
  // A queued quote a phase never asked for must not leak into the next test.
  vi.mocked(getQuote).mockReset().mockResolvedValue({ regularMarketPrice: 10, currency: "EUR" } as Awaited<ReturnType<typeof getQuote>>);
});

describe("POST /api/ai/deep-value/verify — a lens needs a finished analysis with a dataset", () => {
  it("answers 400 without an analysisId, or without a phase", async () => {
    const noId = await POST(post({ ticker: "AAA", phase: "blind" }));
    expect(noId.status).toBe(400);
    expect((await noId.json()).error).toBe("analysisId is required");
    const noPhase = await POST(post({ ticker: "AAA", analysisId: "an1" }));
    expect(noPhase.status).toBe(400);
    expect(runStreamMock).not.toHaveBeenCalled();
  });

  it("answers 404 for an analysis that is not the user's", async () => {
    analysisFindFirst.mockResolvedValue(null);
    const res = await POST(blindPhase());
    expect(res.status).toBe(404);
    expect(runStreamMock).not.toHaveBeenCalled();
  });

  it("answers 409 on an analysis that could not value the stock: it has no numbers to second", async () => {
    analysisFindFirst.mockResolvedValue(analysisRow({ resultJson: JSON.stringify(NOT_VALUABLE_RESULT) }));
    const res = await POST(blindPhase());
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "analysis not valuable" });
    expect(runStreamMock).not.toHaveBeenCalled();
  });

  it("answers 409 on a row still running or failed: there is no report to review", async () => {
    for (const runStatus of ["running", "failed"]) {
      analysisFindFirst.mockResolvedValue(analysisRow({ runStatus }));
      const res = await POST(blindPhase());
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "analysis run not finished" });
    }
    expect(runStreamMock).not.toHaveBeenCalled();
  });

  it("answers 400 for an analysis with neither a dataset nor a legacy extract, and calls no model", async () => {
    analysisFindFirst.mockResolvedValue(analysisRow({ datasetId: null, groundingJson: null }));
    const res = await POST(blindPhase());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("analysis has no dataset: re-run it with one");
    expect(runStreamMock).not.toHaveBeenCalled();
  });

  it("answers 400 when the analysis's dataset cannot be read", async () => {
    datasetFindFirst.mockResolvedValue(null);
    const res = await POST(blindPhase());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/dataset could not be read/);
    expect(runStreamMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/ai/deep-value/verify — phase blind", () => {
  it("reads the extract from the dataset, without the raw blocks, with its stored warnings", async () => {
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    expect(datasetFindFirst).toHaveBeenCalledWith({ where: { id: "ds1", userId: "u1" } });
    const prompt = userPromptOf(0);
    expect(prompt).toContain("STRUCTURED EXTRACT");
    expect(prompt).toContain(WARNING.detail);
    expect(prompt).not.toContain("RAW PASTE");
    expect(prompt).not.toContain("--- REPORT UNDER REVIEW ---");
    expect(paramsOf(0).system).toContain("**PHASE 1 — this message has NO report.**");
  });

  it("gives the lens the research notes of a web dataset, as the report had them", async () => {
    const research = { model: "claude-sonnet-5-5", servedBy: null, effort: "high", searches: 4, fetches: 2, durationMs: 1000, unverifiedSources: [], notes: "EBITDA is the company's adjusted figure" };
    datasetFindFirst.mockResolvedValue({ ...DATASET_ROW, researchJson: JSON.stringify(research) });
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    expect(userPromptOf(0)).toContain("Research notes: EBITDA is the company's adjusted figure");
  });

  it("streams nothing but the stage, persists the commitment with its rationale, and sends it in done", async () => {
    blindTurn(`Searching first.\n${BLIND}\n\nNet debt dominates.`);
    const evs = await events(await POST(blindPhase()));
    expect(runStreamMock).toHaveBeenCalledTimes(1);
    expect(evs[0]).toEqual({ type: "stage", stage: "blind" });
    expect(textOf(evs)).toBe("");
    expect(saveLensBlind).toHaveBeenCalledWith("an1", "u1", "skeptic", expect.objectContaining({ rationale: "Net debt dominates.", base: { fairValue: 88, intrinsic: 110 } }));
    const done = evs.at(-1);
    expect(done).toMatchObject({ type: "done", degraded: false });
    expect(done?.type === "done" && done.blind?.base).toEqual({ fairValue: 88, intrinsic: 110 });
  });

  it("a new Phase 1 on a lens that already has a critique writes through saveLensBlind, with the block sanitized", async () => {
    // The store clears the old critique in the same update; the route must never skip it.
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewMd: "An older critique" }));
    blindTurn("```json\n" + JSON.stringify({ ...BLIND_OBJECT, killPrice: "1.5" }) + "\n```\nNet debt dominates.");
    await events(await POST(blindPhase()));
    expect(saveLensBlind).toHaveBeenCalledTimes(1);
    const written = saveLensBlind.mock.calls[0][3];
    expect(written.base).toEqual({ fairValue: 88, intrinsic: 110 });
    // A kill price the model wrote as a string is not a number the panel may plot.
    expect(written.killPrice).toBeNull();
  });

  it("a Phase 1 without a usable commitment, or a refused one, clears the blind column and says degraded", async () => {
    blindTurn("prose, no fence");
    expect((await events(await POST(blindPhase()))).at(-1)).toEqual({ type: "done", blind: null, degraded: true });
    blindTurn(`${BLIND}\nrationale`, "refusal");
    await events(await POST(blindPhase()));
    expect(saveLensBlind.mock.calls.map((c) => c[3])).toEqual([null, null]);
  });

  it("ends with an error, not done, when the row was deleted during the phase", async () => {
    blindTurn(`${BLIND}\nrationale`);
    saveLensBlind.mockResolvedValue(0);
    expect((await events(await POST(blindPhase()))).at(-1)).toEqual({ type: "error", error: "This analysis was deleted.", retryable: false });
  });

  it("answers an error event with a product sentence when the model call throws", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    runStreamMock.mockRejectedValueOnce(new Error("socket hang up req_abc123"));
    const last = (await events(await POST(blindPhase()))).at(-1);
    expect(last).toMatchObject({ type: "error", retryable: true });
    expect(JSON.stringify(last)).not.toContain("req_abc123");
    expect(saveLensBlind).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("POST /api/ai/deep-value/verify — phase reconcile", () => {
  it("sends three messages: the same blind message, the commitment as an assistant turn, the reconcile prompt", async () => {
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    reconcileTurn(["<!--critique-->Critique\n", FINAL]);
    await events(await POST(reconcilePhase()));

    const { messages, system } = paramsOf(1);
    expect(system).toBe(paramsOf(0).system);
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(messages[0].content).toBe(paramsOf(0).messages[0].content);
    // Back in the model's own shape: its intrinsic value, not the buy price the route wrote.
    expect(messages[1].content).toContain('"intrinsicValue": 110');
    expect(messages[1].content).not.toContain("fairValue");
    expect(messages[2].content).toContain("intrinsic values were bull 130.00 / base 110.00 / bear 80.00");
    expect(messages[1].content).toContain("Net debt dominates.");
    expect(messages[1].content).not.toContain('"rationale"');
    expect(messages[2].content).toContain("--- REPORT UNDER REVIEW ---");
    // The report is the row's own, never one the client sent.
    expect(messages[2].content).toContain("## 1. Saved report");
  });

  it("works on the quote Phase 1 stored, not a new one: a price that moved keeps the prefix identical", async () => {
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    const saved = saveLensBlind.mock.calls[0][3];
    expect(saved.phase1Quote).toEqual({ price: 10, currency: "EUR" });

    // The market moved between the two requests; the row now holds what Phase 1 wrote.
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewBlindJson: JSON.stringify(saved) }));
    vi.mocked(getQuote).mockClear().mockResolvedValueOnce({ regularMarketPrice: 11, currency: "EUR" } as Awaited<ReturnType<typeof getQuote>>);
    reconcileTurn(["<!--critique-->Critique\n", FINAL]);
    await events(await POST(reconcilePhase()));

    expect(getQuote).not.toHaveBeenCalled();
    expect(paramsOf(1).system).toBe(paramsOf(0).system);
    expect(paramsOf(1).messages[0].content).toBe(paramsOf(0).messages[0].content);
    expect(paramsOf(1).messages[1].content).not.toContain("phase1Quote");
  });

  it("a Phase 1 with no quote stores null, and Phase 2 then runs without a price too", async () => {
    vi.mocked(getQuote).mockRejectedValueOnce(new Error("429 Too Many Requests"));
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    const saved = saveLensBlind.mock.calls[0][3];
    expect(saved.phase1Quote).toBeNull();

    analysisFindFirst.mockResolvedValue(analysisRow({ reviewBlindJson: JSON.stringify(saved) }));
    vi.mocked(getQuote).mockClear();
    reconcileTurn(["<!--critique-->Critique\n", FINAL]);
    await events(await POST(reconcilePhase()));
    expect(getQuote).not.toHaveBeenCalled();
    expect(paramsOf(1).system).toBe(paramsOf(0).system);
  });

  it("a quote of 0 is no quote: Phase 1 stores null, as when the quote failed", async () => {
    // getQuote throws on a ticker with no price; a 0 that got through is never «the true current price».
    vi.mocked(getQuote).mockResolvedValueOnce({ regularMarketPrice: 0, currency: "EUR" } as Awaited<ReturnType<typeof getQuote>>);
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    expect(saveLensBlind.mock.calls[0][3].phase1Quote).toBeNull();
  });

  it("a commitment stored without a quote (an older row) reads the live one", async () => {
    vi.mocked(getQuote).mockClear();
    reconcileTurn(["<!--critique-->Critique\n", FINAL]);
    await events(await POST(reconcilePhase()));
    expect(getQuote).toHaveBeenCalledTimes(1);
  });

  it("ignores a reportMd in the body", async () => {
    reconcileTurn(["<!--critique-->Critique\n", FINAL]);
    await events(await POST(reconcilePhase({ reportMd: "## CLIENT COPY" })));
    expect(JSON.stringify(paramsOf(0).messages)).not.toContain("CLIENT COPY");
  });

  it("reads the blind column of the lens it runs (through ANALYST_COLUMNS)", async () => {
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewBlindJson: null, optimistBlindJson: BLIND_COLUMN }));
    reconcileTurn(["<!--critique-->Critique\n", FINAL]);
    await events(await POST(reconcilePhase({ angle: "optimist" })));
    expect(analysisFindFirst.mock.calls[0][0].select).toMatchObject({ optimistBlindJson: true });
    expect(paramsOf(0).messages).toHaveLength(3);
  });

  it("drops the chatter before the critique marker, and writes the critique alone, without a JSON the model wrote anyway", async () => {
    reconcileTurn(["Let me re-read the filings. chatter", "<!--critique-->Critique\n", FINAL]);
    const evs = await events(await POST(reconcilePhase()));
    expect(textOf(evs).startsWith("Critique\n")).toBe(true);
    expect(textOf(evs)).not.toContain("chatter");
    expect(saveLensCritique).toHaveBeenCalledWith("an1", "u1", "skeptic", "Critique\n", BLIND_COLUMN);
    // The numbers are the next request's: a JSON in the critique is never written as a result.
    expect(saveLensResult).not.toHaveBeenCalled();
    expect(evs.at(-1)).toEqual({ type: "done" });
  });

  it("sends exactly the capped search tool, the same as Phase 1 (one prefix for the cache)", async () => {
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    reconcileTurn(["<!--critique-->Critique\n"]);
    await events(await POST(reconcilePhase()));
    expect(paramsOf(0).tools).toEqual(LENS_TOOLS);
    expect(paramsOf(1).tools).toEqual(LENS_TOOLS);
    expect(paramsOf(1).cache_control).toEqual({ type: "ephemeral" });
  });

  it("a critique with no text is an error to retry, and writes nothing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    reconcileTurn([]);
    const last = (await events(await POST(reconcilePhase()))).at(-1);
    expect(last).toEqual({ type: "error", error: "The critique did not arrive: retry.", retryable: true });
    expect(saveLensCritique).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("a refused critique with no text is an error not to retry, and writes nothing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    reconcileTurn([], "refusal");
    const last = (await events(await POST(reconcilePhase()))).at(-1);
    expect(last).toMatchObject({ type: "error", retryable: false });
    expect(saveLensCritique).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("closes a JSON fence cut by max_tokens, notes it, and writes the critique without the broken block", async () => {
    reconcileTurn(['<!--critique-->Critique\n```json\n{"method":"DC'], "max_tokens");
    const text = textOf(await events(await POST(reconcilePhase())));
    expect(text).toContain('{"method":"DC\n```\n');
    expect(text).toContain("Review truncated");
    const written = saveLensCritique.mock.calls[0][3] as string;
    expect(written).toContain("Review truncated");
    expect(written).not.toContain('"method"');
  });

  it("without a commitment on the row it is one single-phase review, with the gates and the note", async () => {
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewBlindJson: null }));
    reconcileTurn(['<!--critique-->Critique\n```json\n{"method":"DC'], "max_tokens");
    const evs = await events(await POST(reconcilePhase()));
    const { messages } = paramsOf(0);
    expect(messages).toHaveLength(1);
    expect(messages[0].content).toContain("--- REPORT UNDER REVIEW ---");
    expect(messages[0].content).toContain("STRUCTURED EXTRACT");
    expect(messages[0].content).toContain("--- DETERMINISTIC GATES ON THE BASE REPORT");
    const critique = saveLensCritique.mock.calls[0][3] as string;
    expect(critique).toContain("Phase 1 (the blind valuation");
    expect(critique).toContain("Review truncated");
    expect(evs.at(-1)).toEqual({ type: "done" });
  });

  it("ends with an error not to retry when the row holds another commitment, or is gone", async () => {
    reconcileTurn(["<!--critique-->Critique\n"]);
    saveLensCritique.mockResolvedValue(0);
    expect((await events(await POST(reconcilePhase()))).at(-1)).toEqual({ type: "error", error: "This lens was run again elsewhere: reload the page.", retryable: false });
  });
});

describe("POST /api/ai/deep-value/verify — phase final", () => {
  beforeEach(() => {
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewMd: CRITIQUE_COLUMN }));
  });

  it("sends five messages, the fourth the critique as an assistant turn, with no tools, no cache and one round", async () => {
    finalTurn(FINAL);
    const evs = await events(await POST(finalPhase()));
    const params = paramsOf(0);
    expect(params.messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant", "user"]);
    expect(params.messages[3].content).toBe(`<!--critique-->\n${CRITIQUE_COLUMN}`);
    expect(params.messages[4].content).toContain("PHASE 3 — emit the FINAL JSON now");
    expect(JSON.stringify(params.messages)).not.toContain("margin of safety");
    expect(params).not.toHaveProperty("tools");
    expect(params).not.toHaveProperty("cache_control");
    expect(runStreamMock.mock.calls[0][3]).toBe(1);
    // Nothing streamed: the panel reloads the row.
    expect(textOf(evs)).toBe("");
    expect(evs[0]).toEqual({ type: "stage", stage: "final" });
    expect(evs.at(-1)).toEqual({ type: "done" });
  });

  it("writes the numbers with the critique read from the row, which the store puts in its where", async () => {
    finalTurn(FINAL);
    await events(await POST(finalPhase()));
    const [id, userId, angle, critique, result, currency] = saveLensResult.mock.calls[0];
    // The analysis's currency, for the store to compare the lens's with.
    expect(currency).toBe("EUR");
    expect([id, userId, angle, critique]).toEqual(["an1", "u1", "skeptic", CRITIQUE_COLUMN]);
    expect(result.base.intrinsic).toBe(120);
    expect(saveLensCritique).not.toHaveBeenCalled();
  });

  it("writes the buy prices with the margin of the analysis under review", async () => {
    // An analysis at 30%: a lens worth 120 buys at 84, in Phase 3 as in Phase 1.
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewMd: CRITIQUE_COLUMN, mosPercent: 30 }));
    finalTurn(FINAL);
    await events(await POST(finalPhase()));
    const final = saveLensResult.mock.calls[0][4];
    expect(final.base.intrinsic).toBe(120);
    expect(final.base.fairValue).toBeCloseTo(84, 10);

    blindTurn(FINAL);
    await events(await POST(blindPhase()));
    const blind = saveLensBlind.mock.calls[0][3];
    expect(blind.base.intrinsic).toBe(120);
    expect(blind.base.fairValue).toBeCloseTo(84, 10);
  });

  it("a block with buy prices alone is an error to retry, and no commitment in Phase 1", async () => {
    finalTurn(OLD_FINAL);
    expect((await events(await POST(finalPhase()))).at(-1)).toEqual({ type: "error", error: "The final numbers did not arrive: retry.", retryable: true });
    expect(saveLensResult).not.toHaveBeenCalled();

    blindTurn(OLD_FINAL);
    expect((await events(await POST(blindPhase()))).at(-1)).toEqual({ type: "done", blind: null, degraded: true });
  });

  it("answers a commitment saved before intrinsic values were declared, grossed up", async () => {
    const old = JSON.stringify({ method: "DCF", sector: "S", currency: "EUR", bull: { fairValue: 104 }, base: { fairValue: 88 }, bear: { fairValue: 64 }, rationale: "R." });
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewMd: CRITIQUE_COLUMN, reviewBlindJson: old }));
    finalTurn(FINAL);
    await events(await POST(finalPhase()));
    expect(paramsOf(0).messages[1].content).toContain('"intrinsicValue": 110');
    expect(paramsOf(0).messages[2].content).toContain("base 110.00");
  });

  it("after a degraded Phase 1 sends three messages: the single-phase review, the critique, the final prompt", async () => {
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewBlindJson: null, reviewMd: CRITIQUE_COLUMN }));
    finalTurn(FINAL);
    await events(await POST(finalPhase()));
    expect(paramsOf(0).messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(paramsOf(0).messages[0].content).toContain("--- REPORT UNDER REVIEW ---");
  });

  it("answers 409 on a row with no critique, or an empty one, and calls no model", async () => {
    for (const reviewMd of [null, ""]) {
      analysisFindFirst.mockResolvedValue(analysisRow({ reviewMd }));
      const res = await POST(finalPhase());
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "run the critique first" });
    }
    expect(runStreamMock).not.toHaveBeenCalled();
  });

  it("a JSON without bear is an error to retry, and writes nothing", async () => {
    finalTurn('```json\n{"method":"DCF","sector":"S","currency":"EUR","bull":{"intrinsicValue":12},"base":{"intrinsicValue":10}}\n```');
    expect((await events(await POST(finalPhase()))).at(-1)).toEqual({ type: "error", error: "The final numbers did not arrive: retry.", retryable: true });
    expect(saveLensResult).not.toHaveBeenCalled();
  });

  it("a round cap or a max_tokens cut is an error to retry, even with a parseable block", async () => {
    finalTurn(FINAL, "pause_turn", true);
    expect((await events(await POST(finalPhase()))).at(-1)).toMatchObject({ type: "error", retryable: true });
    finalTurn(FINAL, "max_tokens");
    expect((await events(await POST(finalPhase()))).at(-1)).toMatchObject({ type: "error", retryable: true });
    expect(saveLensResult).not.toHaveBeenCalled();
  });

  it("a refusal is an error not to retry", async () => {
    finalTurn(FINAL, "refusal");
    expect((await events(await POST(finalPhase()))).at(-1)).toMatchObject({ type: "error", retryable: false });
    expect(saveLensResult).not.toHaveBeenCalled();
  });

  it("a write that matches no row (the critique changed meanwhile) is an error not to retry", async () => {
    finalTurn(FINAL);
    saveLensResult.mockResolvedValue(0);
    expect((await events(await POST(finalPhase()))).at(-1)).toEqual({
      type: "error",
      error: "This lens was run again elsewhere: reload the page.",
      retryable: false,
    });
  });
});

describe("POST /api/ai/deep-value/verify — effort, row and gates", () => {
  it("starts at the user's stored effort with none named, with no floor, without the retired X-AI-Settings header", async () => {
    userFindUnique.mockResolvedValue({ aiModel: "claude-opus-4-8", aiEffort: "medium", aiThinkingEnabled: true });
    blindTurn(`${BLIND}\nrationale`);
    const res = await POST(blindPhase());
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");
    expect(res.headers.get("X-AI-Settings")).toBeNull();
    await res.text();
    expect(paramsOf(0).output_config.effort).toBe("medium");
  });

  it("steps an effort above high down to high, in every phase", async () => {
    userFindUnique.mockResolvedValue({ aiModel: "claude-opus-4-8", aiEffort: "xhigh", aiThinkingEnabled: true });
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    analysisFindFirst.mockResolvedValue(analysisRow({ reviewMd: CRITIQUE_COLUMN }));
    finalTurn(FINAL);
    await events(await POST(finalPhase()));
    expect(paramsOf(0).output_config.effort).toBe("high");
    expect(paramsOf(1).output_config.effort).toBe("high");
  });

  it("applies an effort named without a model to the stored model", async () => {
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase({ effort: "low" })));
    expect(paramsOf(0).output_config.effort).toBe("low");
  });

  it("logs one [ai-run] line per phase", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    expect(info).toHaveBeenCalledWith("[ai-run]", "verify", "skeptic", "blind", expect.stringMatching(/^\d+ms$/), "claude-opus-4-8", "high", "end_turn");
    info.mockRestore();
  });

  it("selects the status, the price at analysis with its currency, the result column and the save date", async () => {
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    expect(analysisFindFirst.mock.calls[0][0].select).toMatchObject({ runStatus: true, priceAtAnalysis: true, priceCurrency: true, resultJson: true, createdAt: true, reviewBlindJson: true });
  });

  it("puts the deterministic gates on the base report into the reconcile prompt", async () => {
    reconcileTurn(["<!--critique-->Critique"]);
    await events(await POST(reconcilePhase()));
    const prompt = userPromptOf(0);
    expect(prompt).toContain("--- DETERMINISTIC GATES ON THE BASE REPORT");
    expect(prompt).not.toContain("NOT the current price");
  });

  it("judges the base report's declared levers with the facts of the row's own notes", async () => {
    const costOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9 };
    analysisFindFirst.mockResolvedValue(
      analysisRow({
        resultJson: JSON.stringify({ ...JSON.parse(BASE_RESULT_JSON), assumptions: { wacc: 9 }, costOfCapital, contract: 2 }),
        updateNotesMd: 'Notes.\n\n```json\n{ "riskFree": { "value": 3.5 }, "beta": { "value": 1.4, "kind": "company" } }\n```',
      })
    );
    reconcileTurn(["<!--critique-->Critique"]);
    await events(await POST(reconcilePhase()));
    const prompt = userPromptOf(0);
    expect(analysisFindFirst.mock.calls[0][0].select).toMatchObject({ updateNotesMd: true });
    expect(prompt).toContain("✓ cost_of_capital: Ke 3.50 + 1.00 × 5.50 + 0.00 = 9.00 (declared 9.00)");
    expect(prompt).toContain("✗ fixed_inputs: premium 5.50 vs 5.50 (fixed) · risk-free 3.50 vs 3.50 · beta 1.00 vs 1.40");
  });

  it("when the quote fails, checks the gates against the price at analysis in its own currency and says it is NOT the current price", async () => {
    vi.mocked(getQuote).mockRejectedValueOnce(new Error("429 Too Many Requests"));
    reconcileTurn(["<!--critique-->Critique"]);
    await events(await POST(reconcilePhase()));
    expect(userPromptOf(0)).toContain(
      "Gates computed against the price at analysis (9.00 EUR, saved 2026-10-01) — the live quote was unavailable; this is NOT the current price."
    );
  });

  it("writes a price at analysis under 1 with up to four decimals", async () => {
    vi.mocked(getQuote).mockRejectedValueOnce(new Error("429 Too Many Requests"));
    analysisFindFirst.mockResolvedValue(analysisRow({ priceAtAnalysis: 0.102 }));
    reconcileTurn(["<!--critique-->Critique"]);
    await events(await POST(reconcilePhase()));
    expect(userPromptOf(0)).toContain("the price at analysis (0.102 EUR, saved");
  });

  it("a price at analysis without its currency is compared with nothing: the price gates read currency mismatch", async () => {
    vi.mocked(getQuote).mockRejectedValueOnce(new Error("429 Too Many Requests"));
    analysisFindFirst.mockResolvedValue(analysisRow({ priceCurrency: null }));
    reconcileTurn(["<!--critique-->Critique"]);
    await events(await POST(reconcilePhase()));
    expect(userPromptOf(0)).toContain("— bear_breaks_price: currency mismatch");
  });

  it("a live quote without a currency is compared with nothing: the price gates read currency mismatch", async () => {
    vi.mocked(getQuote).mockResolvedValueOnce({ regularMarketPrice: 10 } as Awaited<ReturnType<typeof getQuote>>);
    reconcileTurn(["<!--critique-->Critique"]);
    await events(await POST(reconcilePhase()));
    const prompt = userPromptOf(0);
    expect(prompt).toContain("— bear_breaks_price: currency mismatch");
    expect(prompt).not.toContain("NOT the current price");
  });

  it("also runs on an older analysis whose extract lives in groundingJson", async () => {
    analysisFindFirst.mockResolvedValue(analysisRow({ datasetId: null, groundingJson: JSON.stringify({ blocks: [], extract: EXTRACT }) }));
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    expect(runStreamMock).toHaveBeenCalledTimes(1);
    expect(datasetFindFirst).not.toHaveBeenCalled();
  });
});

// Invented. Notes with a rate and a beta; a lens whose bull year is not the others', whose cost
// of equity does not add up, and whose kill price is its bear value.
const NOTES = 'Notes.\n\n```json\n{ "riskFree": { "value": 3.5 }, "beta": { "value": 1, "kind": "company" } }\n```';
const DECLARED = (() => {
  const scenario = (intrinsicValue: number, driverYear: number, probability: number) => ({
    intrinsicValue,
    probability,
    bridge: { driver: "Net income", driverValue: intrinsicValue * 10, driverYear, multiple: 10, netDebt: 0, minorities: 0, shares: 100, intrinsicPerShare: intrinsicValue },
  });
  return {
    method: "P/E", sector: "S", currency: "EUR", units: "millions",
    bull: scenario(130, 2027, 0.25), base: scenario(110, 2026, 0.5), bear: scenario(80, 2026, 0.25),
    assumptions: { wacc: 9.5, roic: null, terminalGrowth: null },
    costOfCapital: { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9.5, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9.5 },
    killPrice: 80,
  };
})();
const fence = (value: unknown) => "```json\n" + JSON.stringify(value) + "\n```";

describe("POST /api/ai/deep-value/verify — the lens's own numbers, checked before its last request", () => {
  /** Phase 1 run for real, then the row as it stands before Phase 3. */
  async function rowAfterBlind(overrides: Record<string, unknown> = {}) {
    analysisFindFirst.mockResolvedValue(analysisRow({ updateNotesMd: NOTES }));
    blindTurn(`${fence(DECLARED)}\nrationale`);
    await events(await POST(blindPhase()));
    const saved = saveLensBlind.mock.calls.at(-1)![3];
    return { saved, row: analysisRow({ updateNotesMd: NOTES, reviewMd: CRITIQUE_COLUMN, reviewBlindJson: JSON.stringify(saved), ...overrides }) };
  }
  const OWN_GATES = "--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS";

  it("gives Phase 1 the fixed inputs and nothing of the valuation's own conclusion", async () => {
    const run = { samples: [{ method: "P/E", bear: 71.17, base: 97.31, bull: 141.9 }], failedGates: [] };
    analysisFindFirst.mockResolvedValue(
      analysisRow({ updateNotesMd: NOTES, resultJson: JSON.stringify({ ...JSON.parse(BASE_RESULT_JSON), base: { fairValue: 77.77, intrinsic: 97.21 }, run }) })
    );
    blindTurn(`${fence(DECLARED)}\nrationale`);
    await events(await POST(blindPhase()));
    const prompt = userPromptOf(0);
    expect(prompt).toContain("FIXED INPUTS (found by the research step; you do not choose them)\n- Risk-free rate: 3.5%");
    for (const figure of ["97.21", "97.31", "77.77", "71.17"]) expect(prompt).not.toContain(figure);
  });

  it("carries the fixed inputs block even when the notes have no facts", async () => {
    blindTurn(`${BLIND}\nrationale`);
    await events(await POST(blindPhase()));
    expect(userPromptOf(0)).toContain("- Beta: not found by the research step");
  });

  it("stamps the contract on both saved JSONs, and never sends it back to the model", async () => {
    const { saved, row } = await rowAfterBlind();
    expect(saved.contract).toBe(4);
    expect(saved.costOfCapital.beta).toBe(1);
    analysisFindFirst.mockResolvedValue(row);
    finalTurn(fence({ ...DECLARED, revisions: [{ scenario: "base", from: 110, to: 108, reason: "gate: horizon_consistent" }] }));
    await events(await POST(finalPhase()));
    expect(paramsOf(1).messages[1].content).not.toContain('"contract"');
    expect(paramsOf(1).messages[1].content).toContain('"costOfCapital"');
    const final = saveLensResult.mock.calls[0][4];
    expect(final.contract).toBe(4);
    // A repair's reason is text like any other: kept as written.
    expect(final.revisions).toEqual([{ scenario: "base", from: 110, to: 108, reason: "gate: horizon_consistent" }]);
  });

  it("names in Phase 3 the arithmetic checks its commitment failed, and none that reads the price", async () => {
    const { row } = await rowAfterBlind();
    analysisFindFirst.mockResolvedValue(row);
    finalTurn(fence(DECLARED));
    await events(await POST(finalPhase()));
    const prompt = userPromptOf(1);
    const block = prompt.slice(prompt.indexOf(OWN_GATES));
    expect(block).toContain("FAIL horizon_consistent — bull 2027 · base 2026 · bear 2026");
    expect(block).toContain("FAIL cost_of_capital — Ke 3.50 + 1.00 × 5.50 + 0.00 = 9.00 (declared 9.50)");
    expect(block).toContain("FAIL kill_price — 80.00 is the bear value restated");
    expect(block.match(/kill_price/g)).toHaveLength(1);
    // The bear value (80) is far above the price (10): a gate of the market, never named here.
    expect(block).not.toContain("bear_breaks_price");
    // Those of the base report stay in the critique's message.
    expect(paramsOf(1).messages[2].content).toContain("--- DETERMINISTIC GATES ON THE BASE REPORT");
  });

  it("judges the lens's inputs with the facts of the notes, and lets a beta it argued for stand", async () => {
    analysisFindFirst.mockResolvedValue(
      analysisRow({ updateNotesMd: NOTES.replace('"beta": { "value": 1,', '"beta": { "value": 1.4,'), reviewMd: CRITIQUE_COLUMN, reviewBlindJson: (await rowAfterBlind()).row.reviewBlindJson })
    );
    finalTurn(fence(DECLARED));
    await events(await POST(finalPhase()));
    const prompt = userPromptOf(1);
    expect(prompt).toContain("FAIL fixed_inputs — premium 5.50 vs 5.50 (fixed) · risk-free 3.50 vs 3.50 · beta 1.00 vs 1.40");
    expect(prompt).toContain("fixed_inputs: a beta between 0.3 and 2.5 that your Phase-1 rationale argued for may stay");
  });

  it("reads the base report's methods against the profile it was valued under", async () => {
    const valued = { ...JSON.parse(BASE_RESULT_JSON), contract: 3, run: { samples: [{ method: "DCF", bear: 1, base: 2, bull: 3 }], failedGates: [], profile: "financial" } };
    const { row } = await rowAfterBlind({ resultJson: JSON.stringify(valued) });
    analysisFindFirst.mockResolvedValue(row);
    finalTurn(fence(DECLARED));
    await events(await POST(finalPhase()));
    expect(paramsOf(runStreamMock.mock.calls.length - 1).messages[2].content).toContain("method_by_profile: financial · payout not computable · primary EV/EBITDA (rule: P/B)");
  });

  it("binds a lens to the methods of a bank, and leaves any other lens free", async () => {
    const valuedAs = (profile: string) => JSON.stringify({ ...JSON.parse(BASE_RESULT_JSON), contract: 4, run: { samples: [{ method: "P/B", bear: 1, base: 2, bull: 3 }], failedGates: [], profile } });
    for (const [profile, isBound] of [["financial", true], ["operating", false], ["regulated", false]] as const) {
      runStreamMock.mockClear();
      analysisFindFirst.mockResolvedValue(analysisRow({ updateNotesMd: NOTES, resultJson: valuedAs(profile) }));
      blindTurn(`${fence(DECLARED)}\nrationale`);
      await events(await POST(blindPhase()));
      const { system } = paramsOf(0);
      expect(system.includes("## Financial profile — a bank or an insurer")).toBe(isBound);
      expect(system.includes("binds you too")).toBe(isBound);
      expect(system.includes('"leverBasis"')).toBe(isBound);
      expect(userPromptOf(0).includes("Basis reconciliation: not applicable")).toBe(isBound);
      expect(userPromptOf(0).includes("METHOD RULE (computed by the tool from the dataset)\n- Profile: financial\n- Primary method: P/B")).toBe(isBound);
    }
  });

  it("asks a lens on a bank to redo a justified multiple that does not add up, and counts no check it cannot have", async () => {
    const run = { samples: [{ method: "P/B", bear: 1, base: 2, bull: 3 }], failedGates: [], profile: "financial" };
    const resultJson = JSON.stringify({ ...JSON.parse(BASE_RESULT_JSON), contract: 4, run });
    const { saved } = await rowAfterBlind();
    const scenario = (value: number) => ({ ...saved.base, fairValue: value, intrinsic: value, bridge: { ...saved.base.bridge, multiple: value / 10, driverValue: 1000, intrinsicPerShare: value } });
    const lens = { ...saved, method: "P/B", bull: scenario(20), base: scenario(18), bear: scenario(12), leverBasis: { kind: "formula", anchorValue: null, roe: 12, growth: 3, note: "" } };
    const blockOf = async (result: string | undefined) => {
      runStreamMock.mockClear();
      analysisFindFirst.mockResolvedValue(analysisRow({ updateNotesMd: NOTES, reviewMd: CRITIQUE_COLUMN, reviewBlindJson: JSON.stringify(lens), ...(result && { resultJson: result }) }));
      finalTurn(fence(DECLARED));
      await events(await POST(finalPhase()));
      const prompt = userPromptOf(0);
      return prompt.slice(prompt.indexOf(OWN_GATES));
    };
    // (12 − 3) / (9.5 − 3) = 1.38, not 1.80.
    const bank = await blockOf(resultJson);
    expect(bank).toContain("FAIL lever_basis — (12.0 − 3.0) / (9.50 − 3.0) = 1.38x · applied 1.80x");
    // The same lens on another company: the check is neither failed nor counted as lost.
    const operating = await blockOf(undefined);
    expect(operating).not.toContain("lever_basis");
    const unavailable = (block: string) => Number(/(\d+) could not be computed/.exec(block)![1]);
    // units_match and the two on the EBITDA basis: what a lens on that company always had.
    expect(unavailable(operating)).toBe(2);
  });

  it("tells a Skeptic that left its kill price out, and asks none of another lens", async () => {
    const { saved } = await rowAfterBlind();
    const { killPrice: _killPrice, ...without } = saved;
    for (const [angle, column, critique, expected] of [["skeptic", "reviewBlindJson", "reviewMd", true], ["quality", "qualityBlindJson", "qualityCritiqueMd", false]] as const) {
      runStreamMock.mockClear();
      analysisFindFirst.mockResolvedValue(analysisRow({ updateNotesMd: NOTES, [critique]: CRITIQUE_COLUMN, [column]: JSON.stringify(without) }));
      finalTurn(fence(DECLARED));
      await events(await POST(finalPhase({ angle })));
      expect(userPromptOf(0).includes("FAIL kill_price — not declared")).toBe(expected);
    }
  });

  it("reads the currency of an analysis in pence from its result: the column holds ISO codes alone", async () => {
    const { row } = await rowAfterBlind({ currency: null, resultJson: JSON.stringify({ ...JSON.parse(BASE_RESULT_JSON), currency: "GBp" }) });
    analysisFindFirst.mockResolvedValue(row);
    finalTurn(fence(DECLARED));
    await events(await POST(finalPhase()));
    expect(saveLensResult.mock.calls[0][5]).toBe("GBp");
  });

  it("asks nothing of a lens without a commitment", async () => {
    analysisFindFirst.mockResolvedValue(analysisRow({ updateNotesMd: NOTES, reviewMd: CRITIQUE_COLUMN, reviewBlindJson: null }));
    finalTurn(fence(DECLARED));
    await events(await POST(finalPhase()));
    expect(userPromptOf(0)).not.toContain(OWN_GATES);
    // The review that replaces the blind message carries the fixed inputs too.
    expect(paramsOf(0).messages[0].content).toContain("- Risk-free rate: 3.5%");
  });

  it("computes them on the price saved with the analysis when Phase 1 had none, and not at all without any", async () => {
    const { saved } = await rowAfterBlind();
    const noQuote = JSON.stringify({ ...saved, phase1Quote: null });
    for (const [priceAtAnalysis, expected] of [[9, true], [null, false]] as const) {
      runStreamMock.mockClear();
      analysisFindFirst.mockResolvedValue(analysisRow({ updateNotesMd: NOTES, reviewMd: CRITIQUE_COLUMN, reviewBlindJson: noQuote, priceAtAnalysis }));
      finalTurn(fence(DECLARED));
      await events(await POST(finalPhase()));
      expect(userPromptOf(0).includes(OWN_GATES)).toBe(expected);
    }
  });
});
