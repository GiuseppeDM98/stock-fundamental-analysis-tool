import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import { translations } from "@/lib/i18n/translations";

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/ai-settings-client", () => ({
  fetchAiSettings: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/components/ai-settings-control", () => ({
  AiSettingsControl: () => null,
}));
vi.mock("@/components/report/report-body", () => ({
  default: ({ markdown }: { markdown: string }) => <div data-testid="report">{markdown}</div>,
}));

import DeepValuePanel from "@/components/deep-value-panel";
import { fetchAiSettings } from "@/lib/ai-settings-client";
import type { FiscalYearFinancials } from "@/types/grounding";
import { makeExtract, makeMeta, threeYears } from "./grounding-test-helpers";
import { notValuable } from "./unvaluable-test-helpers";
import { sseOk, sseRejecting, jsonResponse } from "./sse-test-helpers";
import type { AiRunEvent, DeepValuePhase } from "@/types/ai-run";

const en = translations.en;
const DATASET = { id: "ds1", extract: makeExtract({ meta: makeMeta({ reportingCurrency: "USD", units: "millions" }) }) };
const STARTED = "2026-11-20T10:00:00.000Z";

const stage = (phase: DeepValuePhase): AiRunEvent => ({ type: "stage", stage: phase, analysisId: "an1", runStartedAt: STARTED });
const done: AiRunEvent = { type: "done", analysisId: "an1" };
const phaseOk = (phase: DeepValuePhase, text = "") => sseOk(text ? [stage(phase), { type: "text", text }, done] : [stage(phase), done]);
/** A request that never answers: the phase stays in flight for the whole test. */
const pending = () => new Promise(() => {});

/** The row as GET /api/analyses/an1 returns it. */
const row = (overrides: Record<string, unknown> = {}) => ({
  id: "an1",
  ticker: "ORNT",
  companyName: "Orient Co",
  reportMd: "",
  updateNotesMd: null,
  mosPercent: 25,
  reportLanguage: "English",
  datasetId: "ds1",
  runStatus: "running",
  runStartedAt: STARTED,
  runPhase: "update",
  runError: null,
  createdAt: STARTED,
  ...overrides,
});

/** The four phases answered in order, then the finished row. */
function mockWholeRun(fetchMock: ReturnType<typeof vi.fn>, finished = row({ runStatus: "done", runPhase: null, runStartedAt: null, reportMd: "# Report" })) {
  fetchMock
    .mockResolvedValueOnce(phaseOk("update", "notes"))
    .mockResolvedValueOnce(phaseOk("valuation"))
    .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
    .mockResolvedValueOnce(phaseOk("report2", "# Part two"))
    .mockResolvedValueOnce(jsonResponse(200, finished));
}

const panel = (props: Record<string, unknown> = {}) => (
  <DeepValuePanel ticker="ORNT" companyName="Orient Co" currentPrice={150} currency="USD" dataset={DATASET} {...props} />
);

/** Every piece of the report on screen, joined (the body is rendered in more than one place). */
const reportText = () => screen.queryAllByTestId("report").map((node) => node.textContent).join("\n");
const phaseItem = (phase: DeepValuePhase) => screen.getByTestId("deep-value-phases").querySelector(`[data-phase="${phase}"]`) as HTMLElement;

describe("DeepValuePanel — a run in four requests written by the server", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("lists the four phases while running: the one in flight, the others with their usual minutes", async () => {
    fetchMock.mockReturnValueOnce(pending());
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    await screen.findByTestId("deep-value-phases");
    expect(phaseItem("update")).toHaveAttribute("data-state", "running");
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "waiting");
    expect(within(phaseItem("valuation")).getByText(en.runPhaseTypical.replace("{minutes}", "2"))).toBeInTheDocument();
    expect(within(phaseItem("report1")).getByText(en.runPhaseTypical.replace("{minutes}", "2"))).toBeInTheDocument();
    expect(within(phaseItem("valuation")).getByText(en.runPhaseValuation)).toBeInTheDocument();
  });

  it("shows the web notes in their box once the update ends", async () => {
    fetchMock.mockResolvedValueOnce(phaseOk("update", "Q3 results, from example.com")).mockReturnValueOnce(pending());
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    const card = await screen.findByTestId("web-update-card");
    expect(card.textContent).toContain("Q3 results, from example.com");
    expect(card.textContent).toContain(en.webUpdateTitle);
    expect(phaseItem("update")).toHaveAttribute("data-state", "done");
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "running");
  });

  it.each([
    ["counts the valuations beside the seconds", [1, 2, 3].map((n): AiRunEvent => ({ type: "sample", done: n, total: 5 })), "0 s · valuation 3 of 5"],
    ["shows no count for a single valuation", [{ type: "sample", done: 1, total: 1 } as AiRunEvent], "0 s"],
  ])("%s", async (_what, events, text) => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (const event of [stage("valuation"), ...events]) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`));
      },
    });
    fetchMock.mockResolvedValueOnce(phaseOk("update", "notes")).mockResolvedValueOnce({ ok: true, status: 200, body, headers: new Headers(), json: async () => ({}) });
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));
    await waitFor(() => expect(within(phaseItem("valuation")).getByText(text)).toBeInTheDocument());
  });

  it("never shows the facts block while it is still being written", async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        const text = 'Q3 results.\n\n```json\n{\n  "riskFree": { "value": 3.4';
        for (const event of [stage("update"), { type: "text", text }]) c.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      },
    });
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, body, headers: new Headers(), json: async () => ({}) });
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    const notes = await screen.findByTestId("report");
    expect(notes.textContent).toContain("Q3 results.");
    expect(notes.textContent).not.toContain("riskFree");
  });

  it("chains the four phases and shows the saved row's report and a link to it, and no Save", async () => {
    mockWholeRun(fetchMock);
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    const link = await screen.findByText(en.deepValueOpenSaved);
    expect(link.closest("a")).toHaveAttribute("href", "/analyses/an1");
    // The report shown is the row's, not the stream's.
    expect(screen.getAllByTestId("report").some((n) => n.textContent === "# Report")).toBe(true);
    expect(screen.queryByText(/^Save/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[4][0]).toBe("/api/analyses/an1");
  });

  it("checks the finished run against the facts of its own notes", async () => {
    const scenario = (fairValue: number) => ({ fairValue });
    const costOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9 };
    const notes = 'Notes.\n\n```json\n{ "riskFree": { "value": 3.5 }, "beta": { "value": 1.4, "kind": "company" } }\n```';
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", notes))
      .mockResolvedValueOnce(phaseOk("valuation"))
      .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
      .mockResolvedValueOnce(phaseOk("report2", "# Part two"))
      .mockResolvedValueOnce(
        jsonResponse(
          200,
          row({
            runStatus: "done", runPhase: null, runStartedAt: null, reportMd: "# Report", updateNotesMd: notes, priceAtAnalysis: 10, priceCurrency: "USD",
            resultJson: JSON.stringify({ method: "P/B", sector: "S", currency: "USD", bull: scenario(12), base: scenario(10), bear: scenario(8), assumptions: { wacc: 9 }, costOfCapital, contract: 2 }),
          })
        )
      );
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    const inputs = await screen.findByText(new RegExp(en.groundingGateFixedInputs));
    // Without the notes it would read «no facts block in the web update» on every live run.
    expect(inputs.closest("p")!.textContent).toContain("beta 1.00 vs 1.40");
  });

  it("shows the finished run with the margin of the row the server wrote", async () => {
    // Intrinsic 16 / 20 / 25, bought at 25% less.
    const scenario = (intrinsic: number) => ({
      intrinsic, fairValue: intrinsic * 0.75,
      bridge: { driver: "FCF", driverValue: intrinsic * 100, driverYear: 2026, netDebt: 0, minorities: 0, shares: 100, intrinsicPerShare: intrinsic },
    });
    mockWholeRun(fetchMock, row({
      runStatus: "done", runPhase: null, runStartedAt: null, reportMd: "# Report", priceAtAnalysis: 10, priceCurrency: "USD",
      resultJson: JSON.stringify({ method: "NAV", sector: "S", currency: "USD", bull: scenario(25), base: scenario(20), bear: scenario(16), assumptions: {}, contract: 2 }),
    }));
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    expect(await screen.findByText(`USD ${en.recapBuyTarget} (-25%)`)).toBeInTheDocument();
    // The checks gross the buy prices up with the same margin, or no scenario would match.
    expect(screen.getAllByText(new RegExp(`✓ ${en.groundingCardMosLabel}`))).toHaveLength(3);
  });

  it("ends on the verdict of the saved row at the price of the run, with its reliability and its margin", async () => {
    // Worth 20, bought at 15: at 10 it is a buy. Three valuations 40% apart: one reason.
    const scenario = (intrinsic: number) => ({ intrinsic, fairValue: intrinsic * 0.75 });
    const finished = (columns: Record<string, unknown>) => row({
      runStatus: "done", runPhase: null, runStartedAt: null, reportMd: "# Report", priceAtAnalysis: 10, priceCurrency: "USD", currency: "USD",
      resultJson: JSON.stringify({
        method: "NAV", sector: "S", currency: "USD", bull: scenario(25), base: scenario(20), bear: scenario(16), contract: 2,
        run: { samples: [16, 20, 24].map((base) => ({ method: "NAV", bear: base - 4, base, bull: base + 5 })), failedGates: [] },
        marginOfSafety: { percent: 25, factors: [{ code: "base", points: 15, value: null }, { code: "samples_spread", points: 5, value: 0.4 }, { code: "cyclical", points: 5, value: "high" }] },
      }),
      ...columns,
    });
    mockWholeRun(fetchMock, finished({ fairValueBull: 18.75, fairValueBase: 15, fairValueBear: 12 }));
    // The page's own quote has moved since: the run is judged at its own price.
    const first = render(panel({ currentPrice: 150 }));
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    const verdict = await screen.findByText(en.verdictBuy);
    expect(verdict.parentElement).toContainElement(screen.getByText("medium reliability"));
    expect(verdict.parentElement).toHaveTextContent(`${en.recapPriceAtAnalysis}33.3% ${en.belowBuyTargetPhrase}: USD 15.0`);
    expect(screen.getByTestId("margin-reliability")).toHaveTextContent("starting point 15 · valuations 40% apart +5 · cyclical business +5");
    first.unmount();

    // A row without its columns has no verdict to read: none of the three.
    mockWholeRun(fetchMock, finished({}));
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));
    expect(await screen.findByText(`USD ${en.recapBuyTarget} (-25%)`)).toBeInTheDocument();
    expect(screen.queryByText(en.verdictBuy)).not.toBeInTheDocument();
    expect(screen.queryByText(/reliability/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("margin-reliability")).not.toBeInTheDocument();
  });

  it("sends the user's default effort once it arrives, with no floor lifting it", async () => {
    vi.mocked(fetchAiSettings).mockResolvedValueOnce({ model: "claude-opus-4-8", effort: "medium", thinking: true });
    fetchMock.mockReturnValueOnce(pending());
    render(panel());
    await waitFor(() => expect(fetchAiSettings).toHaveBeenCalled());
    await act(async () => {});
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)).toMatchObject({ model: "claude-opus-4-8", effort: "medium", datasetId: "ds1" });
  });

  it("a request cut in flight: Retry waits for 330 s from its start, says where it resumes, then sends only the row", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:01:00.000Z"));
    fetchMock.mockResolvedValueOnce(sseOk([stage("update"), { type: "text", text: "partial notes" }])).mockResolvedValueOnce(jsonResponse(200, row()));
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    expect(await screen.findByText(en.deepValueCut)).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/analyses/an1");
    const waiting = screen.getByText(en.deepValueRetryIn.replace("{s}", "270"));
    expect(waiting.closest("button")).toBeDisabled();
    expect(phaseItem("update")).toHaveAttribute("data-state", "failed");

    await act(async () => {});
    await act(async () => {
      await vi.advanceTimersByTimeAsync(271_000);
    });
    const retry = (await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseUpdate))).closest("button")!;
    expect(retry).toBeEnabled();

    mockWholeRun(fetchMock);
    fireEvent.click(retry);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const [url, init] = fetchMock.mock.calls[2];
    expect(url).toBe("/api/ai/deep-value");
    expect(JSON.parse(init.body)).toEqual({ analysisId: "an1" });
    expect(await screen.findByText(en.deepValueOpenSaved)).toBeInTheDocument();
  });

  it("a read that rejects on a row that failed: retryable at once, its error shown", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:01:00.000Z"));
    fetchMock
      .mockResolvedValueOnce(sseRejecting([stage("update")]))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runStartedAt: null, runError: "Retry." })));
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    expect(await screen.findByText(en.deepValueCut)).toBeInTheDocument();
    expect(screen.getByText("Retry.")).toBeInTheDocument();
    expect(screen.getByText(en.runRetryFrom.replace("{phase}", en.runPhaseUpdate)).closest("button")).toBeEnabled();
  });

  it("with ?resume= on a row cut at the valuation: its notes, the cut text, Retry from the valuation, nothing started", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, updateNotesMd: "saved notes", runError: "Stopped." }))
    );
    render(panel({ resumeId: "an1" }));

    expect(await screen.findByText(en.deepValueCut)).toBeInTheDocument();
    expect(screen.getByTestId("web-update-card").textContent).toContain("saved notes");
    expect(screen.getByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation)).closest("button")).toBeEnabled();
    expect(phaseItem("update")).toHaveAttribute("data-state", "done");
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "failed");
    expect(screen.getByTestId("deep-value-cut")).toHaveAttribute("data-tone", "warning");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/ai/deep-value")).toBe(false);
  });

  it("with ?resume= on a run the /deep-value command started: no Retry, the command to resume it with instead", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, row({ runStatus: "running", runPhase: "valuation", runStartedAt: null, updateNotesMd: "saved notes", aiModel: "claude-code:claude-fable-5-2" }))
    );
    render(panel({ resumeId: "an1" }));

    // Its session may be at work between two phases: the row is not called interrupted.
    expect(await screen.findByText(en.runCommandAtPhase.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();
    expect(screen.queryByText(en.deepValueCut)).not.toBeInTheDocument();
    // The row is inside the hour: only who started it takes the button away.
    expect(screen.queryByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).not.toBeInTheDocument();
    expect(within(screen.getByTestId("deep-value-cut")).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByTestId("run-resume-with-command").textContent).toContain("in Claude Code, from the folder it was started in, with /deep-value ORNT --riprendi");
    // Drawn as a run in progress, not as a failure: the phase reached, with no seconds of its own.
    expect(phaseItem("update")).toHaveAttribute("data-state", "done");
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "running");
    expect(phaseItem("valuation").textContent).toBe("●" + en.runPhaseValuation);
    // No usual minutes on the phases to come: those are the durations of the app's own calls.
    expect(phaseItem("report1").textContent).toBe("○" + en.runPhaseReport1);
    const box = screen.getByTestId("deep-value-cut");
    expect(box).toHaveAttribute("data-tone", "progress");
    expect(box.outerHTML).not.toContain("amber");
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/ai/deep-value")).toBe(false);
  });

  it("with ?resume= on a run of the app left between two phases: amber, the phase failed, Retry — never the colours of a command run", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "running", runPhase: "valuation", runStartedAt: null, updateNotesMd: "saved notes" })));
    render(panel({ resumeId: "an1" }));

    expect(await screen.findByText(en.deepValueCut)).toBeInTheDocument();
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "failed");
    expect(within(phaseItem("report1")).getByText(en.runPhaseTypical.replace("{minutes}", "2"))).toBeInTheDocument();
    const box = screen.getByTestId("deep-value-cut");
    expect(box).toHaveAttribute("data-tone", "warning");
    expect(box.className).toContain("amber");
    expect(screen.getByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation)).closest("button")).toBeEnabled();
  });

  it("with ?resume= on a run of the command started over an hour ago: not called interrupted, as on the status line, and the command for a new analysis", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T11:01:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, row({ runStatus: "running", runPhase: "valuation", runStartedAt: null, updateNotesMd: "saved notes", aiModel: "claude-code:claude-fable-5-2" }))
    );
    render(panel({ resumeId: "an1" }));

    expect(await screen.findByText(en.runCommandPastHour)).toBeInTheDocument();
    expect(screen.queryByText(en.deepValueCut)).not.toBeInTheDocument();
    expect(screen.queryByText(en.runCommandAtPhase.replace("{phase}", en.runPhaseValuation))).not.toBeInTheDocument();
    expect(screen.getByTestId("run-resume-with-command").textContent).toContain("in Claude Code run /deep-value ORNT for a new analysis");
    // Past the hour it is no longer drawn as in progress; its phases still carry no usual minutes.
    expect(phaseItem("report1").textContent).toBe("○" + en.runPhaseReport1);
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "failed");
    expect(screen.getByTestId("deep-value-cut")).toHaveAttribute("data-tone", "warning");
    expect(within(screen.getByTestId("deep-value-cut")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("a ?resume= panel left open past the hour reads the clock again: the command run is no longer in progress, with no reload", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:58:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, row({ runStatus: "running", runPhase: "valuation", runStartedAt: null, aiModel: "claude-code:claude-fable-5-2" }))
    );
    render(panel({ resumeId: "an1" }));

    expect(await screen.findByText(en.runCommandAtPhase.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();
    expect(screen.getByTestId("deep-value-cut")).toHaveAttribute("data-tone", "progress");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3 * 60 * 1000);
    });

    expect(screen.getByText(en.runCommandPastHour)).toBeInTheDocument();
    expect(screen.getByTestId("deep-value-cut")).toHaveAttribute("data-tone", "warning");
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "failed");
    expect(screen.getByTestId("run-resume-with-command").textContent).toContain("in Claude Code run /deep-value ORNT for a new analysis");
    expect(screen.getByTestId("run-resume-with-command").textContent).not.toContain("--riprendi");
    // One read of the row, at the opening: the hour is told by the clock alone.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a ?resume= panel of the app left open past the hour: Retry says it will start over", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:58:00.000Z"));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null })));
    render(panel({ resumeId: "an1" }));

    expect(await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3 * 60 * 1000);
    });

    expect(screen.getByText(en.runRetryRestart)).toBeInTheDocument();
    expect(screen.queryByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).not.toBeInTheDocument();
  });

  it("a ?resume= panel reads the clock at the hour's end itself, not at the next half minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:59:50.000Z"));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null })));
    render(panel({ resumeId: "an1" }));
    expect(await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15 * 1000);
    });

    expect(screen.getByText(en.runRetryRestart)).toBeInTheDocument();
  });

  it("a ?resume= panel reads the clock every half minute until the hour is over: a timer that slept past it is not the only reader", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:58:00.000Z"));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null })));
    render(panel({ resumeId: "an1" }));
    expect(await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();

    // The clock jumps past the hour while the end-of-hour timer still has two minutes to run.
    vi.setSystemTime(new Date("2026-11-20T11:05:00.000Z"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31 * 1000);
    });

    expect(screen.getByText(en.runRetryRestart)).toBeInTheDocument();
  });

  it("a ?resume= panel that goes away leaves no listener behind", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    const added = vi.spyOn(document, "addEventListener");
    const removed = vi.spyOn(document, "removeEventListener");
    fetchMock.mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null })));
    const { unmount } = render(panel({ resumeId: "an1" }));
    await screen.findByText(en.deepValueCut);
    const listeners = added.mock.calls.filter(([type]) => type === "visibilitychange").map(([, listener]) => listener);
    expect(listeners).toHaveLength(1);

    unmount();

    expect(removed.mock.calls.some(([type, listener]) => type === "visibilitychange" && listener === listeners[0])).toBe(true);
    added.mockRestore();
    removed.mockRestore();
  });

  it("a ?resume= panel reads the clock when the tab comes back, even if no timer fired", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:58:00.000Z"));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, row({ runStatus: "running", runPhase: "valuation", runStartedAt: null, aiModel: "claude-code:claude-fable-5-2" }))
    );
    render(panel({ resumeId: "an1" }));
    expect(await screen.findByText(en.runCommandAtPhase.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();

    // The clock jumps (the computer slept) and no timer runs: only the tab coming back tells.
    vi.setSystemTime(new Date("2026-11-20T11:05:00.000Z"));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(screen.getByText(en.runCommandPastHour)).toBeInTheDocument();
  });

  it("an error box left open past the hour: its Retry says it will start over", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:58:00.000Z"));
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(sseOk([stage("valuation"), { type: "error", error: "busy", retryable: true }]))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, runError: "busy" })));
    render(panel());
    fireEvent.click(screen.getByRole("button", { name: en.deepAnalysisBtn }));

    expect(await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3 * 60 * 1000);
    });

    expect(screen.getByText(en.runRetryRestart)).toBeInTheDocument();
    expect(screen.queryByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).not.toBeInTheDocument();
  });

  it("from a ?resume= panel, a new run the server refuses at once goes back to the row: the refusal above it, its Retry still there", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, updateNotesMd: "saved notes" })))
      .mockResolvedValueOnce(jsonResponse(500, { error: "boom" }));
    render(panel({ resumeId: "an1" }));
    await screen.findByText(en.deepValueCut);

    fireEvent.click(screen.getByRole("button", { name: en.deepAnalysisBtn }));

    expect(await screen.findByTestId("deep-value-refused")).toHaveTextContent("boom");
    // The row of before, untouched: its phases, its notes, and the way back into it.
    expect(phaseItem("update")).toHaveAttribute("data-state", "done");
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "failed");
    expect(screen.getByTestId("web-update-card").textContent).toContain("saved notes");
    expect(screen.getByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation)).closest("button")).toBeEnabled();
    expect(screen.queryByText(en.deepValueRelaunch)).not.toBeInTheDocument();
  });

  it("a new run refused after a Retry that finished goes back to the finished analysis, never to the row as ?resume= first read it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    const finished = row({ runStatus: "done", runPhase: null, runStartedAt: null, updateNotesMd: "saved notes", reportMd: "# Finished report" });
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "report2", runStartedAt: null, updateNotesMd: "saved notes", reportMd: "# Part one" })))
      .mockResolvedValueOnce(phaseOk("report2", "# Part two"))
      .mockResolvedValueOnce(jsonResponse(200, finished))
      .mockResolvedValueOnce(jsonResponse(503, { error: "provider busy" }));
    render(panel({ resumeId: "an1" }));
    fireEvent.click((await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseReport2))).closest("button") as HTMLElement);
    await waitFor(() => expect(reportText()).toContain("# Finished report"));

    fireEvent.click(screen.getByRole("button", { name: en.deepAnalysisBtn }));

    expect(await screen.findByTestId("deep-value-refused")).toHaveTextContent("provider busy");
    expect(reportText()).toContain("# Finished report");
    expect(screen.queryByTestId("deep-value-cut")).not.toBeInTheDocument();
    expect(screen.queryByText(en.runRetryFrom.replace("{phase}", en.runPhaseReport2))).not.toBeInTheDocument();
  });

  it("a new run refused over a finished ?resume= row of another dataset never checks that row against the page's dataset", async () => {
    const scenario = (fairValue: number) => ({ fairValue });
    const costOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9 };
    const notes = 'Notes.\n\n```json\n{ "riskFree": { "value": 3.5 }, "beta": { "value": 1.4, "kind": "company" } }\n```';
    const finished = (datasetId: string) =>
      row({
        datasetId, runStatus: "done", runPhase: null, runStartedAt: null, reportMd: "# Report", updateNotesMd: notes, priceAtAnalysis: 10, priceCurrency: "USD",
        resultJson: JSON.stringify({ method: "P/B", sector: "S", currency: "USD", bull: scenario(12), base: scenario(10), bear: scenario(8), assumptions: { wacc: 9 }, costOfCapital, contract: 2 }),
      });
    // The control: on the row's own dataset the card is there once the page's dataset is known.
    fetchMock.mockResolvedValueOnce(jsonResponse(200, finished("ds1"))).mockResolvedValueOnce(jsonResponse(503, { error: "provider busy" }));
    const own = render(panel({ resumeId: "an1" }));
    await screen.findAllByTestId("report");
    fireEvent.click(screen.getByRole("button", { name: en.deepAnalysisBtn }));
    await screen.findByTestId("deep-value-refused");
    expect(screen.getByText(new RegExp(en.groundingGateFixedInputs))).toBeInTheDocument();
    own.unmount();

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, finished("another-dataset"))).mockResolvedValueOnce(jsonResponse(503, { error: "provider busy" }));
    render(panel({ resumeId: "an1" }));
    await screen.findAllByTestId("report");
    fireEvent.click(screen.getByRole("button", { name: en.deepAnalysisBtn }));
    await screen.findByTestId("deep-value-refused");
    expect(screen.queryByText(new RegExp(en.groundingGateFixedInputs))).not.toBeInTheDocument();
  });

  it("a run cut with its row unreadable, then retried, is still checked against its own dataset", async () => {
    const scenario = (fairValue: number) => ({ fairValue });
    const costOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9 };
    const notes = 'Notes.\n\n```json\n{ "riskFree": { "value": 3.5 }, "beta": { "value": 1.4, "kind": "company" } }\n```';
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", notes))
      // The valuation request and the read of the row both lost: a cut with no row on screen.
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(phaseOk("valuation"))
      .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
      .mockResolvedValueOnce(phaseOk("report2", "# Part two"))
      .mockResolvedValueOnce(
        jsonResponse(
          200,
          row({
            runStatus: "done", runPhase: null, runStartedAt: null, reportMd: "# Report", updateNotesMd: notes, priceAtAnalysis: 10, priceCurrency: "USD",
            resultJson: JSON.stringify({ method: "P/B", sector: "S", currency: "USD", bull: scenario(12), base: scenario(10), bear: scenario(8), assumptions: { wacc: 9 }, costOfCapital, contract: 2 }),
          })
        )
      );
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));
    const retry = await screen.findByText(en.deepValueRetry);

    fireEvent.click(retry.closest("button") as HTMLElement);

    expect(await screen.findByText(new RegExp(en.groundingGateFixedInputs))).toBeInTheDocument();
  });

  it("a run cut with its row unread reads the row again five seconds later: Retry then says where it will resume", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:02:00.000Z"));
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, updateNotesMd: "notes" })));
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));
    // No row: the button cannot say where it will resume.
    expect(await screen.findByText(en.deepValueRetry)).toBeInTheDocument();

    const reads = fetchMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    // Not before the five seconds.
    expect(fetchMock.mock.calls.length).toBe(reads);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(screen.getByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();
    expect(screen.queryByText(en.deepValueRetry)).not.toBeInTheDocument();
  });

  it("a run cut with its row unread reads the row again when the tab comes back, not when it hides, and listens no more once it is read", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, updateNotesMd: "notes", createdAt: new Date().toISOString() })));
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));
    await screen.findByText(en.deepValueRetry);
    const reads = fetchMock.mock.calls.length;
    const visibility = vi.spyOn(document, "visibilityState", "get");

    visibility.mockReturnValue("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fetchMock.mock.calls.length).toBe(reads);

    visibility.mockReturnValue("visible");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();
    expect(fetchMock.mock.calls.length).toBe(reads + 1);

    // Read: the effect is gone, a later «online» reads nothing.
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(fetchMock.mock.calls.length).toBe(reads + 1);
    visibility.mockRestore();
  });

  it("a new run the server answers is already running says so, on that run's row", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(409, { error: "this analysis is already running", analysisId: "an-first" }))
      .mockResolvedValueOnce(jsonResponse(200, row({ id: "an-first", runStatus: "running", runPhase: "update", runStartedAt: new Date().toISOString(), createdAt: new Date().toISOString() })));
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));

    expect(await screen.findByText(en.deepValueAlreadyRunning)).toBeInTheDocument();
    expect(screen.queryByText(en.deepValueCut)).not.toBeInTheDocument();
    // That run's row: its request may still be alive, so Retry waits.
    const wait = screen.getByText(new RegExp(en.deepValueRetryIn.replace("{s}", "\\d+")));
    expect(wait.closest("button")).toBeDisabled();
  });

  it("a run cut with its row unread reads the row again when the connection is back", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, updateNotesMd: "notes", createdAt: new Date().toISOString() })));
    render(panel());
    fireEvent.click(screen.getByText(en.deepAnalysisBtn));
    await screen.findByText(en.deepValueRetry);

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();
  });

  it("a Retry refused on a row the server would not take yet shows the wait, not a live button", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    const cut = row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null });
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, cut))
      .mockResolvedValueOnce(jsonResponse(400, { error: "boom" }))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "running", runPhase: "valuation", runStartedAt: "2026-11-20T10:29:30.000Z" })));
    render(panel({ resumeId: "an1" }));
    fireEvent.click((await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).closest("button") as HTMLElement);

    const wait = await screen.findByText(new RegExp(en.deepValueRetryIn.replace("{s}", "\\d+")));
    expect(wait.closest("button")).toBeDisabled();
    expect(screen.queryByText("boom")).not.toBeInTheDocument();
  });

  it("a sign-in lost halfway through a new run leaves the row of before on screen, and its Retry sends that row's id", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, row({ id: "an-old", runStatus: "failed", runPhase: "valuation", runStartedAt: null })))
      // The new run makes its own row (an1), then the session expires on the next request.
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(jsonResponse(401, { error: "Unauthorized" }))
      .mockReturnValueOnce(pending());
    render(panel({ resumeId: "an-old" }));
    await screen.findByText(en.deepValueCut);
    fireEvent.click(screen.getByRole("button", { name: en.deepAnalysisBtn }));
    const retry = await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation));

    fireEvent.click(retry.closest("button") as HTMLElement);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(JSON.parse((fetchMock.mock.calls[3][1] as RequestInit).body as string)).toEqual({ analysisId: "an-old" });
  });

  it("an error the server answers with 400 after it took the row still offers Retry on that row", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    const cut = row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, updateNotesMd: "saved notes" });
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, cut))
      .mockResolvedValueOnce(jsonResponse(400, { error: "database unreachable", analysisId: "an1" }))
      .mockResolvedValueOnce(jsonResponse(200, cut));
    render(panel({ resumeId: "an1" }));
    fireEvent.click((await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).closest("button") as HTMLElement);

    expect(await screen.findByText("database unreachable")).toBeInTheDocument();
    expect(screen.getByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation)).closest("button")).toBeEnabled();
    expect(screen.queryByText(en.deepValueRelaunch)).not.toBeInTheDocument();
  });

  it("Retry from a ?resume= row keeps its saved notes and its phases on screen while the request is in flight", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, updateNotesMd: "saved notes" })))
      .mockReturnValueOnce(pending());
    render(panel({ resumeId: "an1" }));
    const retry = (await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).closest("button") as HTMLElement;

    fireEvent.click(retry);

    await waitFor(() => expect(phaseItem("valuation")).toHaveAttribute("data-state", "running"));
    expect(phaseItem("update")).toHaveAttribute("data-state", "done");
    expect(screen.getByTestId("web-update-card").textContent).toContain("saved notes");
    expect(JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string)).toEqual({ analysisId: "an1" });
  });

  it("a Retry the server refuses shows the row as the server has it, not four phases waiting", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T10:30:00.000Z"));
    const cut = row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null, updateNotesMd: "saved notes" });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, cut)).mockResolvedValueOnce(jsonResponse(503, { error: "provider busy" })).mockResolvedValueOnce(jsonResponse(200, cut));
    render(panel({ resumeId: "an1" }));
    fireEvent.click((await screen.findByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).closest("button") as HTMLElement);

    expect(await screen.findByText("provider busy")).toBeInTheDocument();
    expect(phaseItem("update")).toHaveAttribute("data-state", "done");
    expect(phaseItem("valuation")).toHaveAttribute("data-state", "failed");
    expect(screen.getByTestId("web-update-card").textContent).toContain("saved notes");
    expect(screen.getByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation)).closest("button")).toBeEnabled();
  });

  it("with ?resume= on a row started over an hour ago: Retry starts over, with a new quote", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-11-20T11:01:00.000Z"));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "failed", runPhase: "valuation", runStartedAt: null })));
    render(panel({ resumeId: "an1" }));

    expect(await screen.findByText(en.runRetryRestart)).toBeInTheDocument();
    expect(screen.queryByText(en.runRetryFrom.replace("{phase}", en.runPhaseValuation))).not.toBeInTheDocument();
  });
});

describe("DeepValuePanel — a run that must not start, and one on thin data", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const OPERATING = { revenue: 1000, ebitda: 200, freeCashFlow: 100 };
  const datasetOf = (financials: FiscalYearFinancials[]) => ({ id: "ds1", extract: makeExtract({ meta: makeMeta({ reportingCurrency: "USD", units: "millions", profile: "operating", profileSource: "decider" }), financials }) });
  const FULL = datasetOf(threeYears(OPERATING, { sharesOutstanding: 100 }));
  const button = () => screen.getByRole("button", { name: en.deepAnalysisBtn });
  const warning = (gap: string) => en.dataGapsWarning.replace("{gaps}", gap);

  it("turns the button off and says why, one line per reason", () => {
    render(panel({ dataset: FULL, blockers: ["not_a_share", "profile_unconfirmed"] }));
    expect(button()).toBeDisabled();
    expect(screen.getByText(en.blockNotAShare)).toBeInTheDocument();
    expect(screen.getByText(en.blockProfileUnconfirmed)).toBeInTheDocument();
    fireEvent.click(button());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("leaves it on with thin data, and says what the run may end with", () => {
    render(panel({ dataset: datasetOf(threeYears(OPERATING, { sharesOutstanding: 100 }).slice(-2)) }));
    expect(button()).toBeEnabled();
    expect(screen.getByText(warning(en.dataGapFewYears))).toBeInTheDocument();
  });

  it("still says it after a run has ended: the button starts another one", async () => {
    const { id: _id, ticker: _ticker, ...saved } = notValuable();
    mockWholeRun(fetchMock, row({ ...saved, runPhase: null, runStartedAt: null, reportMd: "# Report", priceAtAnalysis: 8, priceCurrency: "EUR" }));
    render(panel({ dataset: datasetOf(threeYears(OPERATING, { sharesOutstanding: 100 }).slice(-2)) }));
    fireEvent.click(button());
    await screen.findByTestId("unvaluable-card");
    expect(button()).toBeEnabled();
    expect(screen.getByText(warning(en.dataGapFewYears))).toBeInTheDocument();
  });

  it("does not announce a run that will not start: the reasons alone", () => {
    render(panel({ dataset: datasetOf([]), blockers: ["profile_unconfirmed"] }));
    expect(screen.queryByText(/There is not enough data/)).not.toBeInTheDocument();
  });

  it("warns of nothing on whole data, nor when only the shares are missing: the web update may find them", () => {
    const { rerender } = render(panel({ dataset: FULL }));
    expect(button()).toBeEnabled();
    expect(screen.queryByText(/There is not enough data/)).not.toBeInTheDocument();
    rerender(panel({ dataset: datasetOf(threeYears(OPERATING)) }));
    expect(screen.queryByText(/There is not enough data/)).not.toBeInTheDocument();
  });

  it("a refusal of the route on the same reasons reads in words, not in its code", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: "run blocked", blockers: ["profile_unconfirmed"] }));
    render(panel({ dataset: FULL }));
    fireEvent.click(button());
    expect(await screen.findByText(en.blockProfileUnconfirmed)).toBeInTheDocument();
    expect(screen.queryByText("run blocked")).not.toBeInTheDocument();
  });

  it("a run that could not value the stock ends on its reasons, with no value, verdict or margin", async () => {
    const { id: _id, ticker: _ticker, ...saved } = notValuable();
    mockWholeRun(fetchMock, row({ ...saved, runPhase: null, runStartedAt: null, reportMd: "# Report", priceAtAnalysis: 8, priceCurrency: "EUR" }));
    render(panel({ dataset: FULL }));
    fireEvent.click(button());
    const card = await screen.findByTestId("unvaluable-card");
    expect(card).toHaveTextContent(en.unvaluableReasonSamplesDisagree);
    expect(screen.queryByText(en.recapTableTitle)).not.toBeInTheDocument();
    expect(screen.queryByTestId("margin-reliability")).not.toBeInTheDocument();
    expect(screen.queryByText(/There is not enough data/)).not.toBeInTheDocument();
  });
});
