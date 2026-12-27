// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { buildGroundingPromptContext } from "@/lib/grounding/prompt-format";
import { parseDeepValueJson, stripJsonBlock } from "@/lib/report/parse-deep-value-json";
import { parseUpdateFacts } from "@/lib/report/update-facts";
import type { AiRunEvent } from "@/types/ai-run";
import type { DeepValuePhase } from "@/types/ai-run";
import type { StoredDataset } from "@/types/dataset";
import { makeExtract, makeMeta, threeYears } from "./grounding-test-helpers";

const runStreamMock = vi.fn();
const store = {
  finishUpdatePhase: vi.fn(),
  finishValuationPhase: vi.fn(),
  finishReportPart: vi.fn(),
  failAnalysisRun: vi.fn(),
};

const postcheckControl = vi.hoisted(() => ({ returnsNull: false, margins: [] as number[] }));
vi.mock("@/lib/grounding/postcheck", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/grounding/postcheck")>();
  return { ...actual, checkValuationBridges: (...args: Parameters<typeof actual.checkValuationBridges>) => {
    postcheckControl.margins.push(args[1]);
    return postcheckControl.returnsNull ? null : actual.checkValuationBridges(...args);
  } };
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/ai/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/client")>()),
  // The real constructor throws without an API key.
  getAiClient: vi.fn(() => ({})),
}));
vi.mock("@/lib/ai/tool-loop", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/tool-loop")>()),
  runStreamWithToolLoop: (...args: unknown[]) => runStreamMock(...args),
}));
vi.mock("@/lib/analyses-store", () => ({
  VALUATION_MEMO_MAX_CHARS: 4000,
  finishUpdatePhase: (...args: unknown[]) => store.finishUpdatePhase(...args),
  finishValuationPhase: (...args: unknown[]) => store.finishValuationPhase(...args),
  finishReportPart: (...args: unknown[]) => store.finishReportPart(...args),
  failAnalysisRun: (...args: unknown[]) => store.failAnalysisRun(...args),
}));

import { FIRST_EVENT_WAIT_MS, VALUATION_DEADLINE_MS, runReportPart, runUpdatePhase, runValuationPhase, type PhaseContext } from "@/lib/ai/deep-value-phases";
import Anthropic from "@anthropic-ai/sdk";
import type { AnalystResult, RunFacts } from "@/components/report/types";
import type { JudgmentLevel } from "@/lib/report/margin-of-safety";

const FULL_JSON = {
  method: "DCF",
  sector: "Utilities",
  currency: "EUR",
  bull: { fairValue: 30 },
  base: { fairValue: 20 },
  bear: { fairValue: 10 },
};

// What the model answers: intrinsic values alone. The saved row (FULL_JSON) holds buy prices.
const MODEL_JSON = { ...FULL_JSON, bull: { intrinsicValue: 25 }, base: { intrinsicValue: 20 }, bear: { intrinsicValue: 16 } };

const extract = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
  financials: threeYears({ revenue: 1000, ebitda: 200, freeCashFlow: 100 }, { sharesOutstanding: 100 }),
});
const STORED = {
  id: "ds1",
  dataset: { ...extract, datasetMeta: { ticker: "AAA", createdAt: "2026-10-27T09:00:00.000Z", origin: "paste", pasteDatasetId: null, webDatasetId: null } },
  blocks: [],
  warnings: [],
  research: null,
  createdAt: "2026-10-27T09:00:00.000Z",
} as unknown as StoredDataset;

function ctx(phase: DeepValuePhase, overrides: Record<string, unknown> = {}): PhaseContext {
  return {
    claimed: {
      id: "an1",
      userId: "u1",
      runStartedAt: new Date("2026-11-20T10:00:00.000Z"),
      ticker: "AAA",
      companyName: "Aaa SpA",
      datasetId: "ds1",
      mosPercent: 25,
      reportLanguage: "English",
      aiModel: "claude-opus-4-8",
      aiEffort: "high",
      aiThinking: true,
      phase,
      restarted: false,
      createdAt: new Date("2026-11-20T09:50:00.000Z"),
      priceAtAnalysis: 10,
      priceCurrency: "EUR",
      updateNotesMd: "## Results\n- Revenue 1000.",
      resultJson: JSON.stringify(FULL_JSON),
      valuationMemo: "Memo.",
      reportMd: phase === "report2" ? "## 1. X\nFirst half." : "",
      ...overrides,
    },
    stored: STORED,
    grounding: buildGroundingPromptContext([], extract, 10, "EUR", [], null),
    language: "English",
    currentDate: "November 20, 2026",
    currentPrice: 10,
    currency: "EUR",
    aiSettings: { model: "claude-opus-4-8", effort: "high", thinking: true },
  };
}

/** The same run on a regulated company whose dataset states its dividends and no share count;
 *  the web update's notes do. */
function regulated(): PhaseContext {
  const dataset = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR", units: "millions", profile: "regulated" }),
    financials: threeYears({ revenue: 1000, ebitda: 200 }, { netIncome: 100, dividendsPerShare: 0.6 }),
  });
  const base = ctx("valuation", { updateNotesMd: "## Results\n\n```json\n" + JSON.stringify({ riskFree: null, beta: null, netDebt: null, sharesOutstanding: { value: 100, asOf: null, source: null } }) + "\n```" });
  return { ...base, grounding: buildGroundingPromptContext([], dataset, 10, "EUR", [], null) };
}

/** A channel that keeps what it was sent. */
function channel() {
  const sent: AiRunEvent[] = [];
  return { sent, ch: { send: (e: AiRunEvent) => sent.push(e), close: () => {} } as never };
}
const textOf = (sent: AiRunEvent[]) => sent.map((e) => (e.type === "text" ? e.text : "")).join("");

/** The model "streams" these chunks, then stops with `stopReason`. */
function streams(chunks: string[], stopReason = "end_turn", hitIterationCap = false) {
  runStreamMock.mockImplementation(async (_client: unknown, _params: unknown, onText: (t: string) => void) => {
    for (const chunk of chunks) onText(chunk);
    return { stopReason, hitIterationCap, servedBy: null, text: chunks.join(""), messages: [] };
  });
}

type SentParams = { messages: Array<{ role: string; content: string }> };

beforeEach(() => {
  runStreamMock.mockReset();
  store.finishUpdatePhase.mockReset().mockResolvedValue(1);
  store.finishValuationPhase.mockReset().mockResolvedValue(1);
  store.finishReportPart.mockReset().mockResolvedValue(1);
  store.failAnalysisRun.mockReset().mockResolvedValue(1);
});

describe("runUpdatePhase", () => {
  it("saves and streams only the notes after the marker", async () => {
    streams(["Searching the filings. ", "<!--notes-->## Results\n", "- Revenue 1000."]);
    const { sent, ch } = channel();
    await runUpdatePhase(ctx("update"), ch);
    expect(textOf(sent)).toBe("## Results\n- Revenue 1000.");
    expect(store.finishUpdatePhase).toHaveBeenCalledWith(expect.objectContaining({ id: "an1" }), "## Results\n- Revenue 1000.");
    expect(sent.at(-1)).toEqual({ type: "done", analysisId: "an1" });
  });

  it("at the round cap, appends the partial-update note and still succeeds", async () => {
    streams(["<!--notes-->## Results"], "tool_use", true);
    const { sent, ch } = channel();
    await runUpdatePhase(ctx("update"), ch);
    const notes = store.finishUpdatePhase.mock.calls[0][1] as string;
    expect(notes.startsWith("## Results")).toBe(true);
    expect(notes).toContain("Partial update");
    expect(store.failAnalysisRun).not.toHaveBeenCalled();
    expect(sent.at(-1)).toMatchObject({ type: "done" });
  });
});

describe("the facts block of the web update", () => {
  const BLOCK = '```json\n{ "riskFree": { "value": 3.45, "asOf": "2026-11-02", "source": "https://example.com/btp" }, "beta": null }\n```';

  it("is still read when the server appends its notes after it", async () => {
    runStreamMock.mockImplementation(async (_c: unknown, _p: unknown, onText: (t: string) => void) => {
      onText(`<!--notes-->## Results\n\n${BLOCK}`);
      return { stopReason: "tool_use", hitIterationCap: true, servedBy: "claude-sonnet-5", text: "", messages: [] };
    });
    await runUpdatePhase(ctx("update"), channel().ch);
    const notes = store.finishUpdatePhase.mock.calls[0][1] as string;
    expect(notes).toContain("Partial update");
    expect(notes.trimEnd().endsWith("```")).toBe(false);
    expect(parseUpdateFacts(notes)?.riskFree?.value).toBe(3.45);
  });

  it("closes a block the round cap cut before appending its own line", async () => {
    streams(['<!--notes-->## Results\n\n```json\n{ "riskFree": '], "tool_use", true);
    await runUpdatePhase(ctx("update"), channel().ch);
    const notes = store.finishUpdatePhase.mock.calls[0][1] as string;
    expect(stripJsonBlock(notes)).toContain("Partial update");
    expect(stripJsonBlock(notes)).not.toContain("riskFree");

    // The same on a turn that ended by itself, before the line that names another model.
    runStreamMock.mockImplementation(async (_c: unknown, _p: unknown, onText: (t: string) => void) => {
      onText("<!--notes-->## Results\n\n```json");
      return { stopReason: "end_turn", hitIterationCap: false, servedBy: "claude-sonnet-5", text: "", messages: [] };
    });
    await runUpdatePhase(ctx("update"), channel().ch);
    const served = stripJsonBlock(store.finishUpdatePhase.mock.calls[1][1] as string);
    expect(served).toContain("declined this request");
    expect(served).not.toContain("```");
  });

  it("asks the update for figures on the dataset's own scale and currency", async () => {
    streams(["<!--notes-->x"]);
    await runUpdatePhase(ctx("update"), channel().ch);
    expect((runStreamMock.mock.calls[0][1] as { system: string }).system).toContain("in millions of EUR>");
  });

  it("does not reach either half of the report as a block", async () => {
    streams(["<!--report-->## 1. X"]);
    await runReportPart(ctx("report1", { updateNotesMd: `## Results\n- Revenue 1000.\n\n${BLOCK}` }), channel().ch);
    const content = (runStreamMock.mock.calls[0][1] as SentParams).messages[0].content;
    expect(content).toContain("- Revenue 1000.");
    expect(content).not.toContain('"riskFree"');
  });
});

describe("runValuationPhase", () => {
  it("stamps the contract on the result, whatever the model wrote", async () => {
    streams(["```json\n" + JSON.stringify({ ...MODEL_JSON, contract: 9 }) + "\n```"]);
    await runValuationPhase(ctx("valuation"), channel().ch);
    expect(store.finishValuationPhase.mock.calls[0][1].result.contract).toBe(4);
  });

  it("streams nothing and saves the memo without its fence", async () => {
    streams(["Rationale of the method.\n\n```json\n" + JSON.stringify(MODEL_JSON) + "\n```"]);
    const { sent, ch } = channel();
    await runValuationPhase(ctx("valuation"), ch);
    expect(sent.filter((e) => e.type === "text")).toEqual([]);
    const saved = store.finishValuationPhase.mock.calls[0][1] as Written;
    expect(saved.memo).toBe("Rationale of the method.");
    expect(saved.result.base.intrinsic).toBe(20);
    expect(sent.at(-1)).toMatchObject({ type: "done" });
  });

  it("hands a 5000-character memo to the store, which keeps 4000, and logs the cut", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    streams(["m".repeat(5000) + "\n\n```json\n" + JSON.stringify(MODEL_JSON) + "\n```"]);
    await runValuationPhase(ctx("valuation"), channel().ch);
    expect(warn).toHaveBeenCalledWith("[deep-value] memo truncated", 5000);
    expect(store.finishValuationPhase).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("succeeds with an empty memo: the numbers are the contract", async () => {
    streams(["```json\n" + JSON.stringify(MODEL_JSON) + "\n```"]);
    const { sent, ch } = channel();
    await runValuationPhase(ctx("valuation"), ch);
    expect(store.finishValuationPhase.mock.calls[0][1].memo).toBe("");
    expect(sent.at(-1)).toMatchObject({ type: "done" });
  });

  it("fails, not retryable and without a model call, on a row with no web notes", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sent, ch } = channel();
    await runValuationPhase(ctx("valuation", { updateNotesMd: null }), ch);
    expect(runStreamMock).not.toHaveBeenCalled();
    expect(store.failAnalysisRun).toHaveBeenCalledTimes(1);
    expect(sent.at(-1)).toMatchObject({ type: "error", retryable: false });
    warn.mockRestore();
  });
});

// ─── Several valuations of one prompt ─────────────────────────────────────────

type SampleCall = {
  params: { model: string; system: string; messages: unknown; cache_control?: unknown };
  options: { signal?: AbortSignal; onFirstEvent?: () => void; logLabel?: string };
  answer: (text: string, stopReason?: string) => void;
  fail: (error: unknown) => void;
};

/** A valuation whose base intrinsic value is `base` (no bridge, no cross-check). */
const valuation = (base: number, overrides: Record<string, unknown> = {}) =>
  `Rationale ${base}.\n\n\`\`\`json\n` +
  JSON.stringify({ ...FULL_JSON, bull: { intrinsicValue: base + 3 }, base: { intrinsicValue: base }, bear: { intrinsicValue: base - 2 }, ...overrides }) +
  "\n```";

/** Every call stays open until the test answers it; an abort rejects it, as the SDK does. */
function openCalls(): SampleCall[] {
  const calls: SampleCall[] = [];
  runStreamMock.mockImplementation(
    (_client: unknown, params: SampleCall["params"], _onText: unknown, _rounds: number, options: SampleCall["options"]) =>
      new Promise((resolve, reject) => {
        options.signal?.addEventListener("abort", () => reject(new Anthropic.APIUserAbortError()));
        calls.push({
          params,
          options,
          answer: (text, stopReason = "end_turn") => resolve({ stopReason, hitIterationCap: false, servedBy: null, text, messages: [] }),
          fail: reject,
        });
      })
  );
  return calls;
}

/** Lets every settled promise run its continuations. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A phase whose five valuations end as `endings` say, in that order. */
async function runFive(endings: Array<(call: SampleCall) => void>, overrides: Record<string, unknown> = {}) {
  const calls = openCalls();
  const { sent, ch } = channel();
  const phase = runValuationPhase(ctx("valuation", overrides), ch);
  await settle();
  calls[0].options.onFirstEvent?.();
  await settle();
  for (const [i, end] of endings.entries()) {
    end(calls[i]);
    await settle();
  }
  return { outcome: await phase, sent, calls };
}
const answers = (base: number, overrides?: Record<string, unknown>) => (call: SampleCall) => call.answer(valuation(base, overrides));
const noNumbers = (call: SampleCall) => call.answer("No numbers today.");
const refuses = (call: SampleCall) => call.answer("", "refusal");
const savedRun = () => (store.finishValuationPhase.mock.calls[0][1] as { result: { run: RunFacts } }).result.run;
type Written = { result: AnalystResult; memo: string; mosPercent: number };
const written = () => store.finishValuationPhase.mock.calls[0][1] as Written;
const savedBase = () => written().result.base.intrinsic!;

describe("runValuationPhase — five valuations, the median one kept", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sends the first alone and the other four at its first event, all with one prompt and the cache", async () => {
    const calls = openCalls();
    const phase = runValuationPhase(ctx("valuation"), channel().ch);
    await settle();
    expect(calls).toHaveLength(1);
    calls[0].options.onFirstEvent?.();
    await settle();
    expect(calls).toHaveLength(5);
    for (const call of calls) {
      expect(call.params.system).toBe(calls[0].params.system);
      expect(call.params.messages).toEqual(calls[0].params.messages);
      expect(call.params.cache_control).toEqual({ type: "ephemeral" });
    }
    expect(calls.map((c) => c.options.logLabel)).toEqual([1, 2, 3, 4, 5].map((n) => `sample ${n}`));
    calls.forEach((c) => c.answer(valuation(20)));
    await phase;
  });

  it("sends the other four when the first fails before any event", async () => {
    const calls = openCalls();
    const phase = runValuationPhase(ctx("valuation"), channel().ch);
    await settle();
    calls[0].fail(new Error("429"));
    await settle();
    expect(calls).toHaveLength(5);
    [20, 22, 24, 26].forEach((base, i) => calls[i + 1].answer(valuation(base)));
    await phase;
    // Four left: the lower of the two central ones.
    expect(savedBase()).toBeCloseTo(22);
  });

  it("sends the other four after a short wait when the first is slow to start", async () => {
    vi.useFakeTimers();
    const calls = openCalls();
    const phase = runValuationPhase(ctx("valuation"), channel().ch);
    await vi.advanceTimersByTimeAsync(FIRST_EVENT_WAIT_MS - 1);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(5);
    expect(FIRST_EVENT_WAIT_MS).toBe(15_000);
    expect(console.warn).toHaveBeenCalledWith("[valuation-sample]", "an1", expect.stringContaining("first event late"));
    calls.forEach((c) => c.answer(valuation(20)));
    await phase;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("saves the median one whole, with its own rationale and the summary of all five", async () => {
    await runFive([20, 28, 22, 40, 24].map((base) => answers(base)));
    const { memo } = store.finishValuationPhase.mock.calls[0][1] as { memo: string };
    expect(savedBase()).toBeCloseTo(24);
    expect(memo).toBe("Rationale 24.");
    expect(savedRun().samples.map((s) => Math.round(s.base))).toEqual([20, 22, 24, 28, 40]);
    expect(savedRun().samples[0].method).toBe("DCF");
    expect(store.finishValuationPhase).toHaveBeenCalledTimes(1);
  });

  // The parser already drops a model's `run` (parse-deep-value-json.test.ts): this holds the
  // whole path, and goes red when the phase stops writing its own.
  it("saves its own facts when a model wrote some", async () => {
    const fake = { run: { samples: [{ method: "X", bear: 1, base: 1, bull: 1 }], failedGates: [] } };
    await runFive([20, 21, 22, 23, 24].map((base) => answers(base, fake)));
    expect(savedRun().samples).toHaveLength(5);
    expect(savedRun().samples.map((s) => s.method)).toEqual(Array(5).fill("DCF"));
  });

  it("decides with three valid ones, and fails retryable with two", async () => {
    await runFive([noNumbers, answers(20), answers(30), noNumbers, answers(26)]);
    expect(savedBase()).toBeCloseTo(26);

    store.finishValuationPhase.mockClear();
    const { sent, outcome } = await runFive([noNumbers, answers(20), answers(30), noNumbers, noNumbers]);
    expect(store.finishValuationPhase).not.toHaveBeenCalled();
    expect(store.failAnalysisRun).toHaveBeenCalledTimes(1);
    expect(sent.at(-1)).toMatchObject({ type: "error", retryable: true });
    expect(outcome).toBe("no_valuation");
  });

  it("names the reason only when all five were lost to it", async () => {
    const refused = await runFive(Array(5).fill(refuses));
    expect(refused.outcome).toBe("refusal");
    expect(refused.sent.at(-1)).toMatchObject({ type: "error", retryable: false });

    const cut = await runFive(Array(5).fill((call: SampleCall) => call.answer(valuation(20), "max_tokens")));
    expect(cut.outcome).toBe("max_tokens");
    expect(cut.sent.at(-1)).toMatchObject({ type: "error", retryable: true });

    const mixed = await runFive([refuses, refuses, (call) => call.fail(new Error("529")), refuses, refuses]);
    expect(mixed.outcome).toBe("no_valuation");
    expect(mixed.sent.at(-1)).toMatchObject({ type: "error", retryable: true });
  });

  it("hands the provider's own error to the route when it stopped all five", async () => {
    const calls = openCalls();
    const phase = runValuationPhase(ctx("valuation"), channel().ch);
    const rejected = expect(phase).rejects.toThrow("first");
    await settle();
    calls[0].fail(new Error("first"));
    await settle();
    calls.slice(1).forEach((c) => c.fail(new Error("another")));
    await rejected;
  });

  it("drops what is still open at the deadline and decides with the three that arrived", async () => {
    vi.useFakeTimers();
    const calls = openCalls();
    const { sent, ch } = channel();
    const phase = runValuationPhase(ctx("valuation"), ch);
    await vi.advanceTimersByTimeAsync(0);
    calls[0].options.onFirstEvent?.();
    await vi.advanceTimersByTimeAsync(0);
    [20, 30, 25].forEach((base, i) => calls[i].answer(valuation(base)));
    await vi.advanceTimersByTimeAsync(VALUATION_DEADLINE_MS - 1);
    expect(calls[4].options.signal?.aborted).toBe(false);
    expect(store.finishValuationPhase).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await phase;
    expect(calls[3].options.signal?.aborted).toBe(true);
    expect(savedBase()).toBeCloseTo(25);
    expect(savedRun().samples).toHaveLength(3);
    expect(sent.at(-1)).toMatchObject({ type: "done" });
    expect(VALUATION_DEADLINE_MS).toBe(200_000);
    const lost = vi.mocked(console.warn).mock.calls.filter((c) => c[0] === "[valuation-sample]");
    expect(lost).toEqual([4, 5].map((n) => ["[valuation-sample]", "an1", n, "lost", "200000ms", "deadline"]));
  });

  it("stops waiting once the first has begun: no late warning on a run that went well", async () => {
    vi.useFakeTimers();
    const calls = openCalls();
    const phase = runValuationPhase(ctx("valuation"), channel().ch);
    await vi.advanceTimersByTimeAsync(0);
    calls[0].options.onFirstEvent?.();
    await vi.advanceTimersByTimeAsync(FIRST_EVENT_WAIT_MS * 2);
    expect(console.warn).not.toHaveBeenCalled();
    calls.forEach((c) => c.answer(valuation(20)));
    await phase;
  });

  it("leaves no timer behind once the five have ended", async () => {
    vi.useFakeTimers();
    streams([valuation(20)]);
    await runValuationPhase(ctx("valuation"), channel().ch);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("records the gates the chosen one fails, not another's", async () => {
    // Ke = 3 + 1 × 5.5 = 8.5, declared 12: the sum does not hold.
    const wrong = { costOfCapital: { riskFree: 3, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 12, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 12 }, assumptions: { wacc: 12, roic: null, terminalGrowth: null } };
    const right = { costOfCapital: { ...wrong.costOfCapital, costOfEquity: 8.5, wacc: 8.5 }, assumptions: { wacc: 8.5, roic: null, terminalGrowth: null } };
    await runFive([answers(20, right), answers(21, right), answers(22, wrong), answers(23, right), answers(24, right)]);
    expect(savedRun().failedGates).toContain("cost_of_capital");

    store.finishValuationPhase.mockClear();
    await runFive([answers(20, wrong), answers(21, wrong), answers(22, right), answers(23, wrong), answers(24, wrong)]);
    expect(savedRun().failedGates).not.toContain("cost_of_capital");
  });

  it("judges a lever that was not declared as failed, not as saved before the check", async () => {
    await runFive([20, 21, 22, 23, 24].map((base) => answers(base)));
    expect(savedRun().failedGates).toContain("cost_of_capital");
  });

  it("weighs the declared inputs against the facts of the run's own notes", async () => {
    const costOfCapital = { riskFree: 3, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 8.5, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 8.5 };
    const notes = (riskFree: number) =>
      "## Results\n\n```json\n" + JSON.stringify({ riskFree: { value: riskFree, asOf: null, source: null }, beta: { value: 1, kind: "company", asOf: null, source: null } }) + "\n```";
    const five = [20, 21, 22, 23, 24].map((base) => answers(base, { costOfCapital }));
    await runFive(five, { updateNotesMd: notes(3) });
    expect(savedRun().failedGates).not.toContain("fixed_inputs");

    store.finishValuationPhase.mockClear();
    await runFive(five, { updateNotesMd: notes(6) });
    expect(savedRun().failedGates).toContain("fixed_inputs");
  });

  it("tells every valuation the methods the dataset's profile sets, and saves that profile", async () => {
    const context = regulated();
    runStreamMock.mockImplementation(async () => ({ stopReason: "end_turn", hitIterationCap: false, servedBy: null, text: "```json\n" + JSON.stringify(MODEL_JSON) + "\n```", messages: [] }));
    await runValuationPhase(context, channel().ch);
    const prompts = runStreamMock.mock.calls.map((call) => (call[1] as SentParams).messages[0].content);
    expect(prompts).toHaveLength(5);
    for (const prompt of prompts) {
      // The dataset has no share count: the notes' own makes the payout 60%.
      expect(prompt).toContain("- Profile: regulated\n- Primary method: EV/EBITDA — the dataset has no regulated asset base\n- Cross-check: DDM — the company paid out 60%");
    }
    expect(savedRun().profile).toBe("regulated");
    // A DCF where the rule asks for EV/EBITDA.
    expect(savedRun().failedGates).toContain("method_by_profile");
  });

  it("values a bank under its own section, and never counts as failed a check that has no meaning on it", async () => {
    const dataset = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions", profile: "financial" }), financials: threeYears({ netIncome: 100, totalEquity: 1100 }, { tangibleBookValue: 1000, rote: 13, sharesOutstanding: 100 }) });
    runStreamMock.mockImplementation(async () => ({ stopReason: "end_turn", hitIterationCap: false, servedBy: null, text: "```json\n" + JSON.stringify(MODEL_JSON) + "\n```", messages: [] }));
    await runValuationPhase({ ...ctx("valuation"), grounding: buildGroundingPromptContext([], dataset, 10, "EUR", [], null, "financial") }, channel().ch);
    expect(runStreamMock.mock.calls).toHaveLength(5);
    for (const call of runStreamMock.mock.calls) expect((call[1] as SentParams & { system: string }).system).toContain("## Financial profile — a bank or an insurer");
    // A DCF that declares no flows: a failure anywhere else.
    expect(savedRun().failedGates).toEqual(expect.arrayContaining(["method_by_profile", "justified_ptbv"]));
    expect(savedRun().failedGates).not.toContain("dcf_recompute");
    // Another company's prompt has no such section.
    runStreamMock.mockClear();
    await runValuationPhase(regulated(), channel().ch);
    expect((runStreamMock.mock.calls[0][1] as SentParams & { system: string }).system).not.toContain("## Financial profile");
  });

  it("records no failed gate when there is nothing to check", async () => {
    postcheckControl.returnsNull = true;
    await runFive([20, 21, 22, 23, 24].map((base) => answers(base)));
    postcheckControl.returnsNull = false;
    expect(savedRun().failedGates).toEqual([]);
  });

  it.each([
    ["4 EUR and 1 USD", ["EUR", "USD", "EUR", "EUR", "EUR"], 22],
    ["3 EUR and 2 USD", ["EUR", "USD", "EUR", "USD", "EUR"], 22],
    // Pence are not pounds: the same letters in another case are another currency.
    ["3 GBP and 2 GBp", ["GBP", "GBp", "GBP", "GBp", "GBP"], 22],
    // Dropped before the ranking; the rule itself is held by the test on a single valuation, below.
    ["one without a currency", ["", "EUR", "EUR", "EUR", "EUR"], 22],
  ])("ranks only the largest currency group: %s", async (_what, currencies, median) => {
    await runFive([20, 21, 22, 23, 24].map((base, i) => answers(base, { currency: currencies[i] })));
    expect(savedBase()).toBeCloseTo(median);
    expect(savedRun().samples).toHaveLength(currencies.filter((c) => c && c === currencies[2]).length);
  });

  it.each([
    ["2 USD, 2 GBP and 1 EUR", ["USD", "USD", "GBP", "GBP", "EUR"]],
    ["2 EUR and 2 USD, one lost", ["EUR", "EUR", "USD", "USD", null]],
  ])("fails retryable without one largest group: %s", async (_what, currencies) => {
    const { sent } = await runFive(currencies.map((currency, i) => (currency ? answers(20 + i, { currency }) : noNumbers)));
    expect(store.finishValuationPhase).not.toHaveBeenCalled();
    expect(sent.at(-1)).toMatchObject({ type: "error", retryable: true });
  });

  it("counts every valuation that ends, valid or not, then ends the phase", async () => {
    const { sent } = await runFive([answers(20), noNumbers, answers(22), answers(23), answers(24)]);
    expect(sent.slice(0, 5)).toEqual([1, 2, 3, 4, 5].map((done) => ({ type: "sample", done, total: 5 })));
    expect(sent.slice(5)).toEqual([{ type: "done", analysisId: "an1" }]);
  });

  it("on two fiscal years still needs three valuations: with two the run fails and can be retried, with three it says it cannot", async () => {
    const thin = { ...extract, financials: extract.financials.slice(-2) };
    const five = async (endings: Array<(call: SampleCall) => void>) => {
      const calls = openCalls();
      const { sent, ch } = channel();
      const phase = runValuationPhase({ ...ctx("valuation"), grounding: buildGroundingPromptContext([], thin, 10, "EUR", [], null) }, ch);
      await settle();
      calls[0].options.onFirstEvent?.();
      await settle();
      for (const [i, end] of endings.entries()) {
        end(calls[i]);
        await settle();
      }
      return { outcome: await phase, sent };
    };
    const failed = await five([answers(20), noNumbers, answers(22), noNumbers, noNumbers]);
    expect(failed.outcome).toBe("no_valuation");
    expect(failed.sent.at(-1)).toMatchObject({ type: "error", retryable: true });
    expect(store.finishValuationPhase).not.toHaveBeenCalled();

    const closed = await five([answers(20), noNumbers, answers(22), noNumbers, answers(24)]);
    expect(closed.sent.at(-1)).toEqual({ type: "done", analysisId: "an1" });
    expect(store.finishValuationPhase).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ unvaluable: ["data_insufficient"], mosPercent: 0 }));
  });

  it("logs one line per valuation: the JSON of one that arrived, the reason of one that was lost", async () => {
    const lost = new Error("socket");
    await runFive([answers(20), (call) => call.fail(lost), answers(22), noNumbers, answers(24)]);
    const arrived = vi.mocked(console.info).mock.calls.filter((c) => c[0] === "[valuation-sample]");
    expect(arrived.map((c) => c[2])).toEqual([1, 3, 4, 5]);
    expect(arrived[0].slice(1, 6)).toEqual(["an1", 1, expect.stringMatching(/^\d+ms$/), "end_turn", "-"]);
    expect(JSON.parse(arrived[0][6] as string).base.intrinsic).toBe(20);
    expect(vi.mocked(console.warn).mock.calls.filter((c) => c[0] === "[valuation-sample]")).toEqual([["[valuation-sample]", "an1", 2, "lost", expect.stringMatching(/^\d+ms$/), "error", lost]]);
  });

  it("asks DeepSeek for one, with no cache, deadline or count", async () => {
    streams([valuation(20)]);
    const { sent, ch } = channel();
    await runValuationPhase({ ...ctx("valuation"), aiSettings: { model: "deepseek-v4-pro", effort: "high", thinking: true } }, ch);
    expect(runStreamMock).toHaveBeenCalledTimes(1);
    expect((runStreamMock.mock.calls[0][1] as SampleCall["params"]).cache_control).toBeUndefined();
    expect((runStreamMock.mock.calls[0][4] as SampleCall["options"]).signal).toBeUndefined();
    expect(savedRun().samples).toHaveLength(1);
    expect(sent).toEqual([{ type: "done", analysisId: "an1" }]);
  });

  it("accepts no valuation without a currency, even alone", async () => {
    streams([valuation(20, { currency: " " })]);
    const { sent, ch } = channel();
    await runValuationPhase({ ...ctx("valuation"), aiSettings: { model: "deepseek-v4-pro", effort: "high", thinking: true } }, ch);
    expect(store.finishValuationPhase).not.toHaveBeenCalled();
    expect(sent.at(-1)).toMatchObject({ type: "error", retryable: true });
  });
});

// The margin and the buy prices are the server's (2026-12-25): the model declares intrinsic
// values and two judgments.
describe("runValuationPhase — the computed margin of safety", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    postcheckControl.margins.length = 0;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const judged = (cyclicality: JudgmentLevel, predictability: JudgmentLevel, note = `${cyclicality} ${predictability}`) => ({ judgments: { cyclicality, predictability, note } });
  const pointsOf = (code: string) => written().result.marginOfSafety!.factors.find((f) => f.code === code)!;
  /** Price 10 (the run's) × shares, in millions. */
  const sized = (shares: number | undefined, intrinsicPerShare: number) => ({
    units: "millions",
    base: { intrinsicValue: intrinsicPerShare, bridge: { driver: "FCF", driverValue: 100, driverYear: 2025, netDebt: 0, minorities: 0, shares, intrinsicPerShare } },
  });

  it("writes the judgments by majority, the margin, the buy prices and the margin's column", async () => {
    // Chosen: base 22, bear 20, bull 25. Cyclicality high in three of five, predictability low in three.
    await runFive([
      answers(20, judged("high", "low")),
      answers(21, judged("high", "low")),
      answers(22, judged("high", "low", "the chosen one's sentence")),
      answers(23, judged("medium", "medium")),
      answers(24, judged("low", "high")),
    ]);
    const { result, mosPercent } = written();
    expect(result.judgments).toEqual({ cyclicality: "high", predictability: "low", note: "the chosen one's sentence" });
    // 15, plus 5 for the spread (4 / 22 = 18%), 5 and 5 for the judgments; the width is 23%.
    expect(result.marginOfSafety!.percent).toBe(30);
    expect(mosPercent).toBe(30);
    expect(result.base.intrinsic).toBe(22);
    expect(result.base.fairValue).toBeCloseTo(15.4, 10);
    expect(result.bull.fairValue).toBeCloseTo(17.5, 10);
    expect(result.bear.fairValue).toBeCloseTo(14, 10);
  });

  it("measures the margin on the valuation it keeps, not on the first that arrived", async () => {
    const far = { crossCheck: { method: "P/E", intrinsicPerShare: 60, reconciliation: "" } };
    const near = { crossCheck: { method: "P/E", intrinsicPerShare: 22, reconciliation: "" } };
    await runFive([answers(20, far), answers(21, far), answers(22, near), answers(23, far), answers(24, far)]);
    expect(pointsOf("cross_check_far")).toEqual({ code: "cross_check_far", points: 0, value: 0 });
  });

  it("never keeps a sentence that argues for other levels than the majority's", async () => {
    // The chosen one is in the minority: the first that said both levels speaks.
    await runFive([
      answers(20, judged("low", "high")),
      answers(21, judged("high", "low", "the first that agrees")),
      answers(22, judged("low", "high", "low cyclicality")),
      answers(23, judged("high", "low")),
      answers(24, judged("high", "low")),
    ]);
    expect(written().result.judgments).toEqual({ cyclicality: "high", predictability: "low", note: "the first that agrees" });

    // Each level has its majority and no valuation said both: no sentence.
    store.finishValuationPhase.mockClear();
    await runFive([
      answers(20, judged("high", "medium")),
      answers(21, judged("high", "medium")),
      answers(22, judged("high", "high")),
      answers(23, judged("medium", "low")),
      answers(24, judged("low", "low")),
    ]);
    expect(written().result.judgments).toEqual({ cyclicality: "high", predictability: "low", note: "" });
  });

  it("takes the note of the first valuation that judged when the chosen one did not, and no judgment when none did", async () => {
    await runFive([answers(20), answers(21, judged("high", "high", "from the second")), answers(22), answers(23), answers(24)]);
    expect(written().result.judgments).toEqual({ cyclicality: "high", predictability: "high", note: "from the second" });

    store.finishValuationPhase.mockClear();
    await runFive([20, 21, 22, 23, 24].map((base) => answers(base)));
    expect(written().result).not.toHaveProperty("judgments");
    expect(pointsOf("cyclical")).toEqual({ code: "cyclical", points: 0, value: null });
  });

  it("counts the judgments of the currency group alone", async () => {
    // Low two to one in the group; high three to two over all five.
    const dollars = { ...judged("high", "low"), currency: "USD" };
    await runFive([answers(20, judged("low", "high")), answers(21, dollars), answers(22, judged("low", "high")), answers(23, dollars), answers(24, judged("high", "low"))]);
    expect(written().result.judgments).toMatchObject({ cyclicality: "low", predictability: "high" });
  });

  it("loses a valuation that writes a lone fairValue, the contract before", async () => {
    const old = { bull: { fairValue: 40 }, base: { fairValue: 30 }, bear: { fairValue: 20 } };
    await runFive([answers(20), answers(99, old), answers(22), answers(99, old), answers(24)]);
    expect(savedBase()).toBe(22);
    expect(savedRun().samples).toHaveLength(3);

    store.finishValuationPhase.mockClear();
    const { outcome } = await runFive([answers(20), answers(99, old), answers(22), answers(99, old), answers(99, old)]);
    expect(outcome).toBe("no_valuation");
    expect(store.finishValuationPhase).not.toHaveBeenCalled();
  });

  it("checks the gates with the margin just computed, whatever a retry left on the row", async () => {
    const five = [20, 21, 22, 23, 24].map((base) => answers(base, sized(100, base)));
    await runFive(five, { mosPercent: 0 });
    const gates = savedRun().failedGates;
    store.finishValuationPhase.mockClear();
    await runFive(five, { mosPercent: 30 });
    expect(savedRun().failedGates).toEqual(gates);
    expect(postcheckControl.margins).toEqual([20, 20]);
  });

  it("reads the size from the run's price, the base bridge's shares and the dataset's scale", async () => {
    const run = (extra: Record<string, unknown>) => runFive([20, 21, 22, 23, 24].map((base) => answers(base, { ...sized(20, base), ...extra })));
    // 10 × 20 million = 200 million, under the 300 million threshold.
    await run({});
    expect(pointsOf("small_cap")).toEqual({ code: "small_cap", points: 5, value: 200_000_000 });

    // The scale is the dataset's (millions): a wrong label, or none, changes nothing.
    for (const units of ["thousands", "billions", undefined]) {
      store.finishValuationPhase.mockClear();
      await run({ units });
      expect(pointsOf("small_cap")).toEqual({ code: "small_cap", points: 5, value: 200_000_000 });
    }

    for (const lacking of [sized(undefined, 22), { base: { intrinsicValue: 22 } }, { currency: "USD" }]) {
      store.finishValuationPhase.mockClear();
      await run(lacking);
      expect(pointsOf("small_cap")).toEqual({ code: "small_cap", points: 0, value: null });
    }
  });

  it("takes the model's scale on a dataset that states none, and no size without either", async () => {
    const noScale = { ...extract, meta: { ...extract.meta, units: null } };
    const grounding = buildGroundingPromptContext([], noScale, 10, "EUR", [], null);
    const one = async (units: string | undefined) => {
      store.finishValuationPhase.mockClear();
      streams([valuation(20, { ...sized(20, 20), units })]);
      await runValuationPhase({ ...ctx("valuation"), grounding, aiSettings: { model: "deepseek-v4-pro", effort: "high", thinking: true } }, channel().ch);
      return pointsOf("small_cap");
    };
    expect(await one("millions")).toEqual({ code: "small_cap", points: 5, value: 200_000_000 });
    expect(await one(undefined)).toEqual({ code: "small_cap", points: 0, value: null });
  });

  it("on DeepSeek takes the margin of its one valuation, with no points for the spread", async () => {
    streams([valuation(20, judged("high", "low"))]);
    await runValuationPhase({ ...ctx("valuation"), aiSettings: { model: "deepseek-v4-pro", effort: "high", thinking: true } }, channel().ch);
    expect(pointsOf("samples_spread")).toEqual({ code: "samples_spread", points: 0, value: null });
    expect(written().mosPercent).toBe(25);
    expect(written().result.judgments).toMatchObject({ cyclicality: "high", predictability: "low" });
  });
});

describe("runReportPart", () => {
  it("never shows the report the valuations it was not picked from, and keeps them in the saved fence", async () => {
    const run = { samples: [{ method: "DCF", bear: 1, base: 2, bull: 3 }], failedGates: [] };
    const resultJson = JSON.stringify({ ...FULL_JSON, run });
    streams(["<!--report-->## 1. X"]);
    await runReportPart(ctx("report1", { resultJson }), channel().ch);
    await runReportPart(ctx("report2", { resultJson }), channel().ch);
    for (const call of [0, 1]) {
      const content = (runStreamMock.mock.calls[call][1] as SentParams).messages[0].content;
      expect(content).toContain('"fairValue": 20');
      expect(content).not.toContain('"samples"');
    }
    expect((store.finishReportPart.mock.calls[1][1] as { reportMd: string }).reportMd).toContain('"samples"');
  });

  it("gives the report the rule the valuation was made under, also when the profile was corrected since", async () => {
    const run = { samples: [{ method: "P/B", bear: 1, base: 2, bull: 3 }], failedGates: [], profile: "financial" };
    streams(["<!--report-->## 1. X"]);
    const sent = async (resultJson: string) => {
      runStreamMock.mockClear();
      await runReportPart({ ...regulated(), claimed: { ...regulated().claimed, phase: "report1", resultJson } }, channel().ch);
      return (runStreamMock.mock.calls[0][1] as SentParams).messages[0].content;
    };
    expect(await sent(JSON.stringify({ ...FULL_JSON, run }))).toContain("- Profile: financial\n- Primary method: P/B\n- Cross-check: DDM");
    // A valuation saved without one: the dataset's.
    expect(await sent(JSON.stringify(FULL_JSON))).toContain("- Profile: regulated");
  });

  it("fails, not retryable and without a model call, on report1 with no result", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sent, ch } = channel();
    await runReportPart(ctx("report1", { resultJson: null }), ch);
    expect(runStreamMock).not.toHaveBeenCalled();
    expect(sent.at(-1)).toMatchObject({ type: "error", retryable: false });
    warn.mockRestore();
  });

  it("report2 sends three messages: report1's first message byte for byte, then the first half after the marker", async () => {
    streams(["<!--report-->## 1. X"]);
    await runReportPart(ctx("report1"), channel().ch);
    streams(["<!--report-->## 6. Y"]);
    await runReportPart(ctx("report2"), channel().ch);
    const first = (runStreamMock.mock.calls[0][1] as SentParams).messages;
    const second = (runStreamMock.mock.calls[1][1] as SentParams).messages;
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(3);
    expect(second.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(second[0].content).toBe(first[0].content);
    expect(second[1].content.startsWith("<!--report-->")).toBe(true);
    expect(second[1].content).toContain("First half.");
  });

  it("report1 saves its half and does not end the run", async () => {
    streams(["<!--report-->## 1. X"]);
    await runReportPart(ctx("report1"), channel().ch);
    expect(store.finishReportPart).toHaveBeenCalledWith(expect.anything(), { reportMd: "## 1. X", last: false });
  });

  it("report2's last fence is the row's valuation, even when the stream carries a JSON of its own", async () => {
    const stray = { ...FULL_JSON, bull: { fairValue: 99 } };
    streams(["<!--report-->## 6. Y\n\n```json\n" + JSON.stringify(stray) + "\n```"]);
    await runReportPart(ctx("report2"), channel().ch);
    const { reportMd, last } = store.finishReportPart.mock.calls[0][1] as { reportMd: string; last: boolean };
    expect(last).toBe(true);
    expect(reportMd.startsWith("## 1. X\nFirst half.\n\n## 6. Y")).toBe(true);
    expect(parseDeepValueJson(reportMd)?.bull?.fairValue).toBe(30);
  });
});
