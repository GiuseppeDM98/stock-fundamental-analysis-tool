import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { translations } from "@/lib/i18n/translations";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

import { useDeepValueRun, type NewDeepValueBody } from "@/components/use-deep-value-run";
import { sseOk, sseRejecting, jsonResponse } from "./sse-test-helpers";
import type { AiRunEvent, DeepValuePhase } from "@/types/ai-run";

const en = translations.en;
const STARTED = "2026-11-20T10:00:00.000Z";
const BODY: NewDeepValueBody = {
  ticker: "ORNT",
  language: "English",
  datasetId: "ds1",
  model: "claude-opus-4-8",
  effort: "high",
  thinking: true,
};

const stage = (phase: DeepValuePhase): AiRunEvent => ({ type: "stage", stage: phase, analysisId: "an1", runStartedAt: STARTED });
const done: AiRunEvent = { type: "done", analysisId: "an1" };
/** A phase that streams `text` and ends. */
const phaseOk = (phase: DeepValuePhase, text = "") => sseOk(text ? [stage(phase), { type: "text", text }, done] : [stage(phase), done]);
/** A phase whose stream closes with no terminal event. */
const phaseCut = (phase: DeepValuePhase, text = "") => sseOk(text ? [stage(phase), { type: "text", text }] : [stage(phase)]);

/** The row as GET /api/analyses/an1 returns it. */
const row = (overrides: Record<string, unknown> = {}) => ({
  id: "an1",
  ticker: "ORNT",
  companyName: "Orient Co",
  reportMd: "",
  updateNotesMd: null,
  mosPercent: 25,
  datasetId: "ds1",
  runStatus: "running",
  runStartedAt: null,
  runPhase: "valuation",
  runError: null,
  createdAt: STARTED,
  ...overrides,
});

const bodies = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.filter(([url]) => url === "/api/ai/deep-value").map(([, init]) => JSON.parse((init as RequestInit).body as string));

describe("useDeepValueRun — four requests chained", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    push.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the four phases in order, then reads the row and hands it over", async () => {
    const finished = row({ runStatus: "done", runPhase: null, updateNotesMd: "notes", reportMd: "# Part one\n\n# Part two" });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(phaseOk("valuation"))
      .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
      .mockResolvedValueOnce(phaseOk("report2", "# Part two"))
      .mockResolvedValueOnce(jsonResponse(200, finished));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("done"));

    expect(bodies(fetchMock)).toEqual([
      BODY,
      { analysisId: "an1", phase: "valuation" },
      { analysisId: "an1", phase: "report1" },
      { analysisId: "an1", phase: "report2" },
    ]);
    expect(fetchMock.mock.calls[4][0]).toBe("/api/analyses/an1");
    expect(result.current.row).toEqual(finished);
    expect(result.current.notes).toBe("notes");
    expect(result.current.report).toBe("# Part one\n\n# Part two");
    expect(result.current.phases).toEqual({ update: "done", valuation: "done", report1: "done", report2: "done" });
    expect(result.current.error).toBeNull();
  });

  it("keeps the notes apart from the report, with a blank line between the two halves while streaming", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(phaseOk("valuation"))
      .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
      .mockResolvedValueOnce(phaseCut("report2", "# Part two"))
      // The re-read fails: what the stream brought stays on screen.
      .mockResolvedValueOnce(jsonResponse(500, {}));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));
    expect(result.current.notes).toBe("notes");
    expect(result.current.report).toBe("# Part one\n\n# Part two");
    expect(result.current.phases.report2).toBe("failed");
  });

  it("a report1 stream with no terminal event, on a row still at report1, is a cut with the row read", async () => {
    const cutRow = row({ runPhase: "report1", runStartedAt: STARTED, updateNotesMd: "saved notes" });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(phaseOk("valuation"))
      .mockResolvedValueOnce(phaseCut("report1", "# Part"))
      .mockResolvedValueOnce(jsonResponse(200, cutRow));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result.current.row).toEqual(cutRow);
    expect(result.current.notes).toBe("saved notes");
    expect(result.current.phases).toEqual({ update: "done", valuation: "done", report1: "failed", report2: "waiting" });
    expect(result.current.error).toBeNull();
  });

  it("a valuation stream lost after the server wrote it goes on to report1 by itself, with no error", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(sseRejecting([stage("valuation")]))
      // The server had written the valuation: the row stands at report1, no request in flight.
      .mockResolvedValueOnce(jsonResponse(200, row({ runPhase: "report1", runStartedAt: null })))
      .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
      .mockResolvedValueOnce(phaseOk("report2", "# Part two"))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "done", runPhase: null, reportMd: "# Whole" })));
    const { result } = renderHook(() => useDeepValueRun());
    const states: string[] = [];

    act(() => result.current.start(BODY));
    await waitFor(() => {
      states.push(result.current.state);
      expect(result.current.state).toBe("done");
    });
    expect(states).not.toContain("cut");
    expect(states).not.toContain("error");
    expect(bodies(fetchMock).slice(2)).toEqual([
      { analysisId: "an1", phase: "report1" },
      { analysisId: "an1", phase: "report2" },
    ]);
    expect(result.current.report).toBe("# Whole");
  });

  it("a report2 stream lost on a row the server finished ends done on that row", async () => {
    const finished = row({ runStatus: "done", runPhase: null, reportMd: "# Whole" });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update"))
      .mockResolvedValueOnce(phaseOk("valuation"))
      .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
      .mockResolvedValueOnce(phaseCut("report2", "# Part"))
      .mockResolvedValueOnce(jsonResponse(200, finished));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("done"));
    expect(result.current.row).toEqual(finished);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("a 409 on a chained request reads the row and sends nothing more", async () => {
    const cutRow = row({ runPhase: "valuation", runStartedAt: STARTED });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(jsonResponse(409, { error: "phase out of order" }))
      .mockResolvedValueOnce(jsonResponse(200, cutRow));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toBe("/api/analyses/an1");
    expect(result.current.row).toEqual(cutRow);
  });

  it("a 409 for a dataset gone is a final error", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(409, { error: "dataset no longer available" }));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1"));
    await waitFor(() => expect(result.current.state).toBe("error"));
    expect(result.current.error).toEqual({ message: en.runDatasetGone, retryable: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a new run refused at once leaves no phase in flight: nothing started, every phase waits", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: "boom" }));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.phases).toEqual({ update: "waiting", valuation: "waiting", report1: "waiting", report2: "waiting" });
    expect(result.current.error).toEqual({ message: "boom", retryable: false });
  });

  it("a chained request refused with a 500 marks the phase it asked for failed, not in flight", async () => {
    fetchMock.mockResolvedValueOnce(phaseOk("update", "notes")).mockResolvedValueOnce(jsonResponse(500, { error: "boom" }));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
    expect(result.current.error).toEqual({ message: "boom", retryable: true });
  });

  it("a first request that never reaches the server leaves no phase in flight", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.phases).toEqual({ update: "waiting", valuation: "waiting", report1: "waiting", report2: "waiting" });
  });

  it("a chained request lost with the row unreadable: a cut, the phase it asked for failed", async () => {
    fetchMock.mockResolvedValueOnce(phaseOk("update", "notes")).mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
  });

  it("a 409 on a chained request with the row unreadable: a cut, the phase it asked for failed", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(jsonResponse(409, { error: "run still in progress" }))
      .mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
  });

  it("a dataset gone on a chained request: a final error, the phase it asked for failed", async () => {
    fetchMock.mockResolvedValueOnce(phaseOk("update", "notes")).mockResolvedValueOnce(jsonResponse(409, { error: "dataset no longer available" }));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
    expect(result.current.error).toEqual({ message: en.runDatasetGone, retryable: false });
  });

  it("a 401 on a new run goes to the login and leaves no phase in flight", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: "unauthorized" }));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    await waitFor(() => expect(result.current.state).toBe("idle"));

    expect(result.current.phases).toEqual({ update: "waiting", valuation: "waiting", report1: "waiting", report2: "waiting" });
  });

  it("a 404 says the analysis is gone; a 401 goes to the login", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404, { error: "not found" }));
    const { result } = renderHook(() => useDeepValueRun());
    act(() => result.current.retry("an1"));
    await waitFor(() => expect(result.current.state).toBe("error"));
    expect(result.current.error?.message).toBe(en.analysisGone);

    fetchMock.mockResolvedValueOnce(jsonResponse(401, {}));
    act(() => result.current.retry("an1"));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
  });

  it("a re-read that fails after the last done ends done with no row", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("update"))
      .mockResolvedValueOnce(phaseOk("valuation"))
      .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
      .mockResolvedValueOnce(phaseOk("report2", "# Part two"))
      .mockRejectedValueOnce(new TypeError("network error"));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("done"));
    expect(result.current.row).toBeNull();
    expect(result.current.report).toBe("# Part one\n\n# Part two");
  });

  it("a non-retryable error reads nothing back", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("update"))
      .mockResolvedValueOnce(sseOk([stage("valuation"), { type: "error", error: "Refused.", retryable: false }]));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));
    expect(result.current.error).toEqual({ message: "Refused.", retryable: false });
    expect(result.current.phases.valuation).toBe("failed");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retry from a row keeps its notes and its report on screen and marks the phase the server will take", async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    const { result } = renderHook(() => useDeepValueRun());
    const from = row({ runStatus: "failed", runPhase: "report2", updateNotesMd: "notes", reportMd: "# Part one" });

    act(() => result.current.retry("an1", from as never, new Date("2026-11-20T10:30:00.000Z").getTime()));

    expect(result.current.state).toBe("running");
    expect(result.current.notes).toBe("notes");
    expect(result.current.report).toBe("# Part one");
    expect(result.current.phases).toEqual({ update: "done", valuation: "done", report1: "done", report2: "running" });
    expect(bodies(fetchMock)).toEqual([{ analysisId: "an1" }]);
  });

  it("retry from a row started over an hour ago marks the web update: the server will start over", async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", row({ runStatus: "failed", runPhase: "report2", updateNotesMd: "old notes", reportMd: "# Old half" }) as never, new Date("2026-11-20T11:01:00.000Z").getTime()));

    expect(result.current.phases).toEqual({ update: "running", valuation: "waiting", report1: "waiting", report2: "waiting" });
    // The server clears them on a restart: they are not shown as if they were arriving.
    expect(result.current.notes).toBe("");
    expect(result.current.report).toBe("");
  });

  it("a refusal with any status on a row that can be read is retryable: the server answers 400 for a database failure too", async () => {
    const onServer = row({ runStatus: "failed", runPhase: "report1", updateNotesMd: "notes", runError: "The run stopped because of an error. Retry." });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(phaseOk("valuation"))
      .mockResolvedValueOnce(jsonResponse(400, { error: "database unreachable", analysisId: "an1" }))
      .mockResolvedValueOnce(jsonResponse(200, onServer));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.error).toEqual({ message: "database unreachable", retryable: true });
    expect(result.current.row).toEqual(onServer);
    expect(result.current.phases).toEqual({ update: "done", valuation: "done", report1: "failed", report2: "waiting" });
  });

  it("a refusal on a row that is known but cannot be read is retryable all the same", async () => {
    fetchMock.mockResolvedValueOnce(phaseOk("update", "notes")).mockResolvedValueOnce(jsonResponse(400, { error: "database unreachable" })).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.error).toEqual({ message: "database unreachable", retryable: true });
    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
  });

  it("a new run refused with no row made is not retryable: there is nothing to retry", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(503, { error: "provider busy" }));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.error).toEqual({ message: "provider busy", retryable: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a refusal on a row that finished meanwhile ends done on that row, with no error", async () => {
    const finished = row({ runStatus: "done", runPhase: null, updateNotesMd: "notes", reportMd: "# Whole" });
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: "boom" })).mockResolvedValueOnce(jsonResponse(200, finished));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", row({ runStatus: "failed", runPhase: "report2" }) as never, new Date("2026-11-20T10:30:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("done"));

    expect(result.current.row).toEqual(finished);
    expect(result.current.error).toBeNull();
    expect(result.current.phases).toEqual({ update: "done", valuation: "done", report1: "done", report2: "done" });
  });

  it("a Retry lost in flight on a row that finished meanwhile ends done, not a cut that can never be retried", async () => {
    const finished = row({ runStatus: "done", runPhase: null, reportMd: "# Whole" });
    fetchMock.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(jsonResponse(200, finished));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", row({ runStatus: "failed", runPhase: "report2" }) as never, new Date("2026-11-20T10:30:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("done"));

    expect(result.current.row).toEqual(finished);
  });

  it("a refusal on a row the server would not take yet is a cut whose Retry waits, not an error with a live button", async () => {
    const inFlight = row({ runStatus: "running", runPhase: "valuation", runStartedAt: new Date().toISOString() });
    fetchMock.mockResolvedValueOnce(jsonResponse(400, { error: "boom" })).mockResolvedValueOnce(jsonResponse(200, inFlight));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", row({ runStatus: "failed", runPhase: "valuation" }) as never, new Date("2026-11-20T10:30:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    expect(result.current.error).toBeNull();
    expect(result.current.row).toEqual(inFlight);
  });

  it("a Retry that never reaches the server puts back what the row showed, its texts and its phases", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useDeepValueRun());
    const from = row({ runStatus: "failed", runPhase: "report2", updateNotesMd: "old notes", reportMd: "# Old half" });

    // Past the hour: the texts are hidden and the web update is marked, for the restart.
    act(() => result.current.retry("an1", from as never, new Date("2026-11-20T11:01:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    expect(result.current.notes).toBe("old notes");
    expect(result.current.report).toBe("# Old half");
    expect(result.current.phases).toEqual({ update: "done", valuation: "done", report1: "done", report2: "failed" });
    expect(result.current.row).toEqual(from);
  });

  it("an error the stream gives as final drops the row the Retry started from: the run has moved past it", async () => {
    fetchMock.mockResolvedValueOnce(phaseOk("update", "notes")).mockResolvedValueOnce(sseOk([stage("valuation"), { type: "error", error: "refused", retryable: false }]));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", row({ runStatus: "failed", runPhase: "update" }) as never, new Date("2026-11-20T10:30:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.row).toBeNull();
    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
  });

  it("a retryable error on a row the server would not take yet is a cut whose Retry waits", async () => {
    const inFlight = row({ runStatus: "running", runPhase: "valuation", runStartedAt: new Date().toISOString() });
    fetchMock
      .mockResolvedValueOnce(sseOk([stage("valuation"), { type: "error", error: "busy", retryable: true }]))
      .mockResolvedValueOnce(jsonResponse(200, inFlight));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1"));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    expect(result.current.error).toBeNull();
    expect(result.current.row).toEqual(inFlight);
  });

  it("a Retry refused before any phase opened, with the row unreadable, puts the row's texts back", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: "boom" })).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useDeepValueRun());

    // Past the hour the texts are hidden for the restart; nothing restarted, so they come back.
    act(() => result.current.retry("an1", row({ runStatus: "failed", runPhase: "report2", updateNotesMd: "old notes", reportMd: "# Old half" }) as never, new Date("2026-11-20T11:01:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.notes).toBe("old notes");
    expect(result.current.report).toBe("# Old half");
  });

  it("a Retry the server refuses reads the row again: its phases, its error and what Retry will do are the server's", async () => {
    const onServer = row({ runStatus: "failed", runPhase: "valuation", updateNotesMd: "fresh notes", runError: "busy" });
    fetchMock.mockResolvedValueOnce(jsonResponse(503, { error: "provider busy" })).mockResolvedValueOnce(jsonResponse(200, onServer));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", row({ runStatus: "failed", runPhase: "report1", updateNotesMd: "old notes" }) as never, new Date("2026-11-20T10:30:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.row).toEqual(onServer);
    expect(result.current.notes).toBe("fresh notes");
    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
    expect(result.current.error).toEqual({ message: "provider busy", retryable: true });
  });

  it("a refusal that names the row the server made: the run is known by its id from then on", async () => {
    const made = row({ id: "an9", runStatus: "failed", runPhase: "update", runError: "x" });
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: "boom", analysisId: "an9" })).mockResolvedValueOnce(jsonResponse(200, made));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.analysisId).toBe("an9");
    expect(result.current.row).toEqual(made);
    expect(result.current.phases).toEqual({ update: "failed", valuation: "waiting", report1: "waiting", report2: "waiting" });
    expect(result.current.error).toEqual({ message: "boom", retryable: true });
  });

  it("a run that moved past the row it was retried from, then stops unread, drops that row", async () => {
    fetchMock.mockResolvedValueOnce(phaseOk("update", "notes")).mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", row({ runStatus: "failed", runPhase: "update", runError: "old error" }) as never, new Date("2026-11-20T10:30:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    expect(result.current.row).toBeNull();
    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
  });

  it("a Retry refused before any phase opened, with the row unreadable, keeps the row it started from", async () => {
    const from = row({ runStatus: "failed", runPhase: "valuation" });
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: "boom" })).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", from as never, new Date("2026-11-20T10:30:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.row).toEqual(from);
    expect(result.current.phases).toEqual({ update: "done", valuation: "failed", report1: "waiting", report2: "waiting" });
  });

  it("a new run the server answers is already running takes that run up: its id, a cut whose Retry waits, no second row", async () => {
    const first = row({ id: "an-first", runStatus: "running", runPhase: "update", runStartedAt: new Date().toISOString() });
    fetchMock.mockResolvedValueOnce(jsonResponse(409, { error: "this analysis is already running", analysisId: "an-first" })).mockResolvedValueOnce(jsonResponse(200, first));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    expect(result.current.analysisId).toBe("an-first");
    expect(result.current.row).toEqual(first);
    expect(result.current.error).toBeNull();
    expect(result.current.tookUp).toBe(true);
    expect(fetchMock.mock.calls[1][0]).toContain("an-first");
    // One refused start and one read: no second run was asked for.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("a cut for any other conflict is not said to be a run taken up", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(jsonResponse(409, { error: "run still in progress" }))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "running", runPhase: "valuation", runStartedAt: new Date().toISOString() })));
    const { result } = renderHook(() => useDeepValueRun());
    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));
    expect(result.current.tookUp).toBe(false);
  });

  it("a refusal with no JSON body (the platform's own 504) shows the app's sentence with the status, not an English fallback", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 504, headers: new Headers(), json: async () => Promise.reject(new Error("not json")) });
    const { result } = renderHook(() => useDeepValueRun());
    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));
    expect(result.current.error?.message).toBe(en.requestFailed.replace("{status}", "504"));
  });

  it("a row read again whose answer comes after the panel was reset changes nothing", async () => {
    let answer: (r: unknown) => void = () => {};
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(() => useDeepValueRun());
    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    let reading: Promise<void> = Promise.resolve();
    act(() => {
      reading = result.current.reread();
    });
    act(() => result.current.reset());
    await act(async () => {
      answer(jsonResponse(200, row({ runStatus: "failed", runPhase: "report1", updateNotesMd: "old notes", reportMd: "# Old" })));
      await reading;
    });

    expect(result.current.state).toBe("idle");
    expect(result.current.row).toBeNull();
    expect(result.current.notes).toBe("");
    expect(result.current.report).toBe("");
  });

  it("says when a run stopped with its row unread, and reads it again on request: the phases and what Retry will do become the server's", async () => {
    const onServer = row({ runStatus: "failed", runPhase: "report1", updateNotesMd: "notes" });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(jsonResponse(200, onServer));
    const { result } = renderHook(() => useDeepValueRun());
    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));
    expect(result.current.rowUnread).toBe(true);
    expect(result.current.row).toBeNull();

    await act(() => result.current.reread());

    expect(result.current.rowUnread).toBe(false);
    expect(result.current.row).toEqual(onServer);
    expect(result.current.phases).toEqual({ update: "done", valuation: "done", report1: "failed", report2: "waiting" });
    expect(result.current.state).toBe("cut");
  });

  it("a row read again that finished meanwhile ends the run done; one still unreadable changes nothing", async () => {
    const finished = row({ runStatus: "done", runPhase: null, reportMd: "# Whole" });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(jsonResponse(200, finished));
    const { result } = renderHook(() => useDeepValueRun());
    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("cut"));

    await act(() => result.current.reread());
    expect(result.current.state).toBe("cut");
    expect(result.current.rowUnread).toBe(true);

    await act(() => result.current.reread());
    expect(result.current.state).toBe("done");
    expect(result.current.row).toEqual(finished);
    expect(result.current.rowUnread).toBe(false);
  });

  it("a row read again that the server would not take yet turns an error into a cut whose Retry waits", async () => {
    const inFlight = row({ runStatus: "running", runPhase: "valuation", runStartedAt: new Date().toISOString() });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update", "notes"))
      .mockResolvedValueOnce(jsonResponse(500, { error: "boom" }))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(jsonResponse(200, inFlight));
    const { result } = renderHook(() => useDeepValueRun());
    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.state).toBe("error"));
    expect(result.current.rowUnread).toBe(true);

    await act(() => result.current.reread());

    expect(result.current.state).toBe("cut");
    expect(result.current.error).toBeNull();
  });

  it("a dataset gone on a Retry past the hour puts back what the row showed and drops nothing it did not move past", async () => {
    const from = row({ runStatus: "failed", runPhase: "report2", updateNotesMd: "old notes", reportMd: "# Old half" });
    fetchMock.mockResolvedValueOnce(jsonResponse(409, { error: "dataset no longer available" }));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1", from as never, new Date("2026-11-20T11:01:00.000Z").getTime()));
    await waitFor(() => expect(result.current.state).toBe("error"));

    expect(result.current.notes).toBe("old notes");
    expect(result.current.report).toBe("# Old half");
    expect(result.current.phases).toEqual({ update: "done", valuation: "done", report1: "done", report2: "failed" });
    expect(result.current.row).toEqual(from);
  });

  it("retry sends only the row, and goes on from the phase the server announces", async () => {
    fetchMock
      .mockResolvedValueOnce(phaseOk("report1", "# Part one"))
      .mockResolvedValueOnce(phaseOk("report2", "# Part two"))
      .mockResolvedValueOnce(jsonResponse(200, row({ runStatus: "done", runPhase: null, reportMd: "# Whole" })));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.retry("an1"));
    await waitFor(() => expect(result.current.state).toBe("done"));
    expect(bodies(fetchMock)).toEqual([{ analysisId: "an1" }, { analysisId: "an1", phase: "report2" }]);
  });

  it("counts the valuations of the phase in flight, and forgets them when the next one opens", async () => {
    let next: (v: unknown) => void = () => {};
    let push: (event: AiRunEvent) => void = () => {};
    let close = () => {};
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        push = (event) => c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`));
        close = () => c.close();
      },
    });
    fetchMock
      .mockResolvedValueOnce(phaseOk("update"))
      .mockResolvedValueOnce({ ok: true, status: 200, body, headers: new Headers(), json: async () => ({}) })
      .mockReturnValueOnce(new Promise((r) => (next = r)));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    await waitFor(() => expect(result.current.phases.valuation).toBe("running"));
    expect(result.current.samples).toBeNull();
    await act(async () => {
      push(stage("valuation"));
      for (const n of [1, 2, 3]) push({ type: "sample", done: n, total: 5 });
    });
    await waitFor(() => expect(result.current.samples).toEqual({ done: 3, total: 5 }));

    await act(async () => {
      push(done);
      close();
    });
    await waitFor(() => expect(result.current.phases.report1).toBe("running"));
    // Before the third request has even answered.
    expect(result.current.samples).toBeNull();
    next(jsonResponse(500, {}));
    await waitFor(() => expect(result.current.state).toBe("error"));
  });

  it("refuses a second start while one is in flight", async () => {
    let release: (v: unknown) => void = () => {};
    fetchMock.mockReturnValueOnce(new Promise((r) => (release = r)));
    const { result } = renderHook(() => useDeepValueRun());

    act(() => result.current.start(BODY));
    act(() => result.current.start(BODY));
    act(() => result.current.retry("an1"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release(jsonResponse(500, {}));
    await waitFor(() => expect(result.current.state).toBe("error"));
  });
});
