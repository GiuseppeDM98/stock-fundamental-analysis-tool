// @vitest-environment node
// The texts the /deep-value command writes to its prompt files are, byte for byte, what the
// app sends to the model: for each phase the request function called on the row and its dataset
// gives the `system` and the `messages` the route hands to the tool loop. The command has no
// other source for its prompts, so a phase that built one of its own would show here.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";

const runStreamMock = vi.fn();
const analysisFindFirst = vi.fn();
const datasetFindFirst = vi.fn();
const store = { startAnalysisRun: vi.fn(), claimRunPhase: vi.fn(), readRunModel: vi.fn() };

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => ({ user: { id: "u1" } })) }));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: vi.fn(async () => ({ aiModel: "claude-opus-4-8", aiEffort: "high", aiThinkingEnabled: true })) },
    analysis: { findFirst: (...args: unknown[]) => analysisFindFirst(...args) },
    financialDataset: { findFirst: (...args: unknown[]) => datasetFindFirst(...args) },
  },
}));
vi.mock("@/lib/yahoo-client", () => ({ getQuote: vi.fn(async () => ({ regularMarketPrice: 10, currency: "EUR", shortName: "Aaa SpA" })) }));
vi.mock("@/lib/ai/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/client")>()),
  getAiClient: vi.fn(() => ({})),
}));
vi.mock("@/lib/ai/tool-loop", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/tool-loop")>()),
  runStreamWithToolLoop: (...args: unknown[]) => runStreamMock(...args),
}));
// The lens row is read for real (through db.analysis.findFirst); every write is a no-op.
vi.mock("@/lib/analyses-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/analyses-store")>()),
  startAnalysisRun: (...args: unknown[]) => store.startAnalysisRun(...args),
  claimRunPhase: (...args: unknown[]) => store.claimRunPhase(...args),
  readRunModel: (...args: unknown[]) => store.readRunModel(...args),
  finishUpdatePhase: vi.fn(async () => 1),
  finishValuationPhase: vi.fn(async () => 1),
  finishReportPart: vi.fn(async () => 1),
  failAnalysisRun: vi.fn(async () => 1),
  setRunPrice: vi.fn(async () => 1),
  saveLensBlind: vi.fn(async () => 1),
  saveLensCritique: vi.fn(async () => 1),
  saveLensResult: vi.fn(async () => 1),
}));

import { POST as deepValue } from "@/app/api/ai/deep-value/route";
import { POST as verify } from "@/app/api/ai/deep-value/verify/route";
import { reportRequest, updateRequest, valuationRequest, type RunTexts } from "@/lib/ai/deep-value-requests";
import { buildLensContext, lensBlindRequest, lensFinalRequest, lensReconcileRequest, storedBlind } from "@/lib/ai/lens-requests";
import { readLensRow } from "@/lib/analyses-store";
import { parseStoredDataset } from "@/lib/datasets/parse";
import { datasetProfile } from "@/lib/grounding/method-rule";
import { buildGroundingPromptContext } from "@/lib/grounding/prompt-format";
import type { DeepValuePhase } from "@/types/ai-run";

const NOW = new Date("2026-11-20T10:00:00.000Z");
const longDate = (date: Date) => date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
beforeAll(() => {
  // A lens is dated the day it runs: the clock holds still so that the expected text has it too.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterAll(() => vi.useRealTimers());

// Invented, round figures.
const EXTRACT = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR", units: "millions", latestPeriodLabel: "FY2025", fiscalYearEnd: "December", profile: "operating", profileSource: "decider" }),
  financials: [
    makeFinancialsRow({ fiscalYear: 2024, revenue: 900, ebitda: 180, netIncome: 80, eps: 0.8, netDebt: 320, sharesDiluted: 100, freeCashFlow: 70 }),
    makeFinancialsRow({ fiscalYear: 2025, revenue: 1000, ebitda: 200, netIncome: 90, eps: 0.9, netDebt: 300, sharesDiluted: 100, freeCashFlow: 80 }),
  ],
});
const DATASET_ROW = {
  id: "ds1",
  dataJson: JSON.stringify({ ...EXTRACT, datasetMeta: { ticker: "AAA", createdAt: "2026-10-27T09:00:00.000Z", origin: "web", pasteDatasetId: null, webDatasetId: null } }),
  blocksJson: null,
  warningsJson: JSON.stringify([{ code: "ebitda_derived", severity: "info", fiscalYear: null, detail: "2024, 2025" }]),
  researchJson: JSON.stringify({ model: "claude-sonnet-5-5", servedBy: null, effort: "high", searches: 3, fetches: 2, durationMs: 1000, unverifiedSources: [], notes: "EBITDA is the reported one." }),
  createdAt: new Date("2026-10-27T09:00:00Z"),
};
const STORED = parseStoredDataset(DATASET_ROW as never)!;

const FACTS_BLOCK = '```json\n{"riskFree":{"value":3.5,"asOf":"2026-11-02","source":"https://example.com/btp"},"beta":{"value":0.9,"asOf":"2026-11-02","source":"https://example.com/beta"},"netDebt":null,"sharesOutstanding":{"value":100,"asOf":"2026-06-30","source":"https://example.com/h1"}}\n```';
const UPDATE_NOTES = `## 1. After the dataset\nNothing published after FY2025.\n\n${FACTS_BLOCK}`;
const SAVED_RESULT = JSON.stringify({
  method: "DCF",
  sector: "Industrials",
  currency: "EUR",
  bull: { intrinsic: 15, fairValue: 12 },
  base: { intrinsic: 12, fairValue: 9.6 },
  bear: { intrinsic: 9, fairValue: 7.2 },
  run: { samples: [{ method: "DCF", bear: 9, base: 12, bull: 15 }], failedGates: [], profile: "operating" },
});
const VALUATION_TEXT = 'Memo.\n\n```json\n{"method":"DCF","sector":"Industrials","currency":"EUR","bull":{"intrinsicValue":15},"base":{"intrinsicValue":12},"bear":{"intrinsicValue":9}}\n```';

const CREATED = new Date("2026-11-20T09:50:00.000Z");
/** The row the claim hands back at `phase`, with what the earlier phases wrote. */
function claimed(phase: DeepValuePhase) {
  const after = (first: DeepValuePhase) => ["update", "valuation", "report1", "report2"].indexOf(phase) >= ["update", "valuation", "report1", "report2"].indexOf(first);
  return {
    id: "an1",
    userId: "u1",
    runStartedAt: NOW,
    ticker: "AAA",
    companyName: "Aaa SpA",
    datasetId: "ds1",
    mosPercent: after("report1") ? 20 : 0,
    reportLanguage: "Italiano",
    aiModel: "claude-opus-4-8",
    aiEffort: "high",
    aiThinking: true,
    phase,
    restarted: false,
    createdAt: CREATED,
    priceAtAnalysis: 10,
    priceCurrency: "EUR",
    updateNotesMd: after("valuation") ? UPDATE_NOTES : null,
    resultJson: after("report1") ? SAVED_RESULT : null,
    valuationMemo: after("report1") ? "Memo of the valuation." : null,
    reportMd: phase === "report2" ? "## 1. Sintesi\nPrima metà." : "",
  };
}

/** The same inputs, as the command builds them from the row and its dataset. */
function runTexts(row: ReturnType<typeof claimed>, profile = datasetProfile(STORED.dataset)): RunTexts {
  return {
    ticker: row.ticker,
    companyName: row.companyName,
    language: row.reportLanguage,
    currentDate: longDate(row.createdAt),
    currentPrice: 10,
    currency: "EUR",
    grounding: buildGroundingPromptContext(STORED.blocks, STORED.dataset, 10, "EUR", STORED.warnings, STORED.research?.notes ?? null, profile),
    updateNotesMd: row.updateNotesMd,
    resultJson: row.resultJson,
    valuationMemo: row.valuationMemo,
    reportMd: row.reportMd,
    mosPercent: row.mosPercent,
  };
}

const post = (url: string, body: unknown) => new Request(`http://localhost${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
type Sent = { system: string; messages: { role: string; content: string }[] };
const sent = (call = 0): Sent => {
  const { system, messages } = runStreamMock.mock.calls[call][1] as Sent;
  return { system, messages };
};

beforeEach(() => {
  runStreamMock.mockReset().mockImplementation(async (_client: unknown, _params: unknown, onText: (t: string) => void) => {
    onText("<!--report--><!--notes--><!--critique-->text");
    return { stopReason: "end_turn", hitIterationCap: false, servedBy: null, text: VALUATION_TEXT, messages: [] };
  });
  datasetFindFirst.mockReset().mockResolvedValue(DATASET_ROW);
  analysisFindFirst.mockReset();
  store.startAnalysisRun.mockReset().mockResolvedValue({ id: "an1", userId: "u1", runStartedAt: NOW });
  store.claimRunPhase.mockReset();
  store.readRunModel.mockReset().mockResolvedValue("claude-opus-4-8");
});

describe("the Deep Value's requests are the app's own", () => {
  it("update: a new run sends what updateRequest gives for its row", async () => {
    await (await deepValue(post("/api/ai/deep-value", { ticker: "AAA", datasetId: "ds1", language: "Italiano" }))).text();
    // A new run is dated at its start: the row is created then.
    const row = { ...claimed("update"), createdAt: NOW };
    expect(sent()).toEqual(updateRequest(runTexts(row)));
    expect(sent().system).toContain("financial research assistant");
  });

  it("valuation: every sample sends what valuationRequest gives, with the dataset's profile", async () => {
    store.claimRunPhase.mockResolvedValue(claimed("valuation"));
    await (await deepValue(post("/api/ai/deep-value", { analysisId: "an1", phase: "valuation" }))).text();
    const expected = valuationRequest(runTexts(claimed("valuation")), "operating");
    expect(runStreamMock.mock.calls.length).toBeGreaterThanOrEqual(1);
    for (let call = 0; call < runStreamMock.mock.calls.length; call++) expect(sent(call)).toEqual(expected);
    expect(expected.messages[0].content).toContain("METHOD RULE");
  });

  it("report1 and report2: the two halves send what reportRequest gives, the second with the first as the assistant turn", async () => {
    store.claimRunPhase.mockResolvedValue(claimed("report1"));
    await (await deepValue(post("/api/ai/deep-value", { analysisId: "an1", phase: "report1" }))).text();
    expect(sent(0)).toEqual(reportRequest(runTexts(claimed("report1")), 1));

    store.claimRunPhase.mockResolvedValue(claimed("report2"));
    await (await deepValue(post("/api/ai/deep-value", { analysisId: "an1", phase: "report2" }))).text();
    const second = reportRequest(runTexts(claimed("report2")), 2);
    expect(sent(1)).toEqual(second);
    expect(second.messages).toHaveLength(3);
    expect(second.messages[1]).toEqual({ role: "assistant", content: "<!--report-->\n## 1. Sintesi\nPrima metà." });
    // Both halves open with the same message: the prefix the cache serves.
    expect(second.messages[0]).toEqual(sent(0).messages[0]);
  });

  it("reportRequest refuses a row with no valuation", () => {
    expect(() => reportRequest(runTexts(claimed("valuation")), 1)).toThrow(/valuation missing/);
  });
});

const BLIND_OBJECT = { method: "DCF", sector: "S", currency: "EUR", bull: { intrinsicValue: 130 }, base: { intrinsicValue: 110 }, bear: { intrinsicValue: 80 } };
const BLIND_COLUMN = JSON.stringify({ ...BLIND_OBJECT, bull: { fairValue: 104, intrinsic: 130 }, base: { fairValue: 88, intrinsic: 110 }, bear: { fairValue: 64, intrinsic: 80 }, rationale: "Net debt dominates." });
const FINAL_TEXT = '```json\n{"method":"DCF","sector":"S","currency":"EUR","bull":{"intrinsicValue":140},"base":{"intrinsicValue":120},"bear":{"intrinsicValue":90}}\n```';

const analysisRow = (overrides: Record<string, unknown> = {}) => ({
  runStatus: "done",
  ticker: "AAA",
  reportLanguage: "Italiano",
  datasetId: "ds1",
  groundingJson: null,
  mosPercent: 20,
  currency: "EUR",
  updateNotesMd: UPDATE_NOTES,
  reportMd: "## 1. Saved report",
  priceAtAnalysis: 9,
  priceCurrency: "EUR",
  resultJson: SAVED_RESULT,
  createdAt: new Date("2026-10-01T09:00:00Z"),
  reviewBlindJson: BLIND_COLUMN,
  reviewMd: null,
  ...overrides,
});

/** The lens as the command builds it: the row read by the store, the dataset, the quote. */
async function lensFor(overrides: Record<string, unknown>) {
  analysisFindFirst.mockResolvedValue(analysisRow(overrides));
  const row = (await readLensRow("an1", "u1", "skeptic"))!;
  const lens = buildLensContext({
    row,
    angle: "skeptic",
    language: "Italiano",
    grounding: { extract: STORED.dataset, warnings: STORED.warnings, researchNotes: STORED.research?.notes ?? null },
    quote: { price: 10, currency: "EUR" },
    currentDate: longDate(NOW),
  })!;
  return { lens, blind: storedBlind(lens) };
}

const lensPhase = (phase: string) => post("/api/ai/deep-value/verify", { ticker: "AAA", analysisId: "an1", angle: "skeptic", language: "Italiano", phase });

describe("a lens's requests are the app's own", () => {
  it("blind: the commitment is asked with what lensBlindRequest gives", async () => {
    const { lens } = await lensFor({ reviewBlindJson: null });
    await (await verify(lensPhase("blind"))).text();
    expect(sent()).toEqual(lensBlindRequest(lens));
    expect(sent().messages).toHaveLength(1);
  });

  it.each([
    ["after a commitment: three messages", { reviewBlindJson: BLIND_COLUMN }, 3],
    ["after a degraded Phase 1: one single-phase review", { reviewBlindJson: null }, 1],
  ])("reconcile, %s", async (_name, overrides, messages) => {
    const { lens, blind } = await lensFor(overrides);
    await (await verify(lensPhase("reconcile"))).text();
    expect(sent()).toEqual(lensReconcileRequest(lens, blind));
    expect(sent().messages).toHaveLength(messages);
  });

  it.each([
    ["after a commitment: five messages, its own failed checks included", { reviewBlindJson: BLIND_COLUMN }, 5],
    ["after a degraded Phase 1: three messages", { reviewBlindJson: null }, 3],
  ])("final, %s", async (_name, overrides, messages) => {
    const withCritique = { ...overrides, reviewMd: "The tariff reset is not in the base case." };
    const { lens, blind } = await lensFor(withCritique);
    runStreamMock.mockImplementation(async () => ({ stopReason: "end_turn", hitIterationCap: false, servedBy: null, text: FINAL_TEXT, messages: [] }));
    await (await verify(lensPhase("final"))).text();
    expect(sent()).toEqual(lensFinalRequest(lens, blind, "The tariff reset is not in the base case."));
    expect(sent().messages).toHaveLength(messages);
    expect(sent().messages.at(-2)).toEqual({ role: "assistant", content: expect.stringContaining("The tariff reset is not in the base case.") });
  });
});
