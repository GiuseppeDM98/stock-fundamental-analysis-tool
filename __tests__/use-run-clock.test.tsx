// The clock of the status lines: a page left open reads it again when the hour a stopped run
// can be resumed in ends, so the line passes from «resume» to «start over» with no reload.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, renderHook, act } from "@testing-library/react";
import { resumeEndsOf, useRunClock, watchResumeEnds } from "@/components/use-run-clock";
import { DetailRunStatus } from "@/components/analysis-detail-chrome";
import { translations } from "@/lib/i18n/translations";

const en = translations.en;
const STARTED = "2026-11-20T10:00:00.000Z";
const at = (iso: string) => new Date(iso).getTime();
const COMMAND = "claude-code:claude-fable-5-2";

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "an1",
  ticker: "ORNT",
  runStatus: "failed",
  runStartedAt: null,
  runError: null,
  datasetId: "ds1",
  runPhase: "valuation",
  createdAt: STARTED,
  aiModel: "claude-opus-5-5",
  ...overrides,
});

afterEach(() => {
  vi.useRealTimers();
});

describe("resumeEndsOf", () => {
  it("gives the hour's end of each unfinished row, and nothing for a finished one or a broken date", () => {
    expect(resumeEndsOf([row(), row({ runStatus: "done" }), row({ runStatus: null }), row({ runStatus: "running", createdAt: "not a date" })])).toEqual([at("2026-11-20T11:00:00.000Z")]);
  });
});

describe("watchResumeEnds", () => {
  it("reads at the hour's end itself, before the next half minute", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T10:59:50.000Z"));
    const read = vi.fn();
    const stop = watchResumeEnds([at("2026-11-20T11:00:00.000Z")], read);

    vi.advanceTimersByTime(10_000);
    expect(read).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_500);
    expect(read).toHaveBeenCalledTimes(1);
    stop?.();
  });

  it("reads every half minute until the hour is over, then stops", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T10:58:00.000Z"));
    const read = vi.fn();
    watchResumeEnds([at("2026-11-20T11:00:00.000Z")], read);

    vi.advanceTimersByTime(10 * 60_000);
    // 10:58:30 … 11:00:30 (five ticks, the last one past the end) and the reading at the end.
    expect(read).toHaveBeenCalledTimes(6);
  });

  it("reads at once for an end just passed, and arms nothing when none is ahead", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T11:00:00.500Z"));
    const read = vi.fn();
    const added = vi.spyOn(document, "addEventListener");

    expect(watchResumeEnds([at("2026-11-20T11:00:00.000Z")], read)).toBeUndefined();

    expect(read).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(added).not.toHaveBeenCalled();
    added.mockRestore();
  });

  it("its cleanup leaves no timer and no listener", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T10:30:00.000Z"));
    const read = vi.fn();
    const added = vi.spyOn(document, "addEventListener");
    const removed = vi.spyOn(document, "removeEventListener");
    const stop = watchResumeEnds([at("2026-11-20T11:00:00.000Z")], read);
    expect(vi.getTimerCount()).toBe(2);

    stop?.();

    expect(vi.getTimerCount()).toBe(0);
    expect(removed).toHaveBeenCalledWith("visibilitychange", added.mock.calls.find(([type]) => type === "visibilitychange")?.[1]);
    vi.advanceTimersByTime(2 * 60 * 60_000);
    expect(read).not.toHaveBeenCalled();
    added.mockRestore();
    removed.mockRestore();
  });
});

describe("useRunClock", () => {
  it("is one instant once mounted, and arms nothing when every row is finished", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T10:30:00.000Z"));
    const { result } = renderHook(() => useRunClock([row({ runStatus: "done" })]));

    expect(result.current).toBe(at("2026-11-20T10:30:00.000Z"));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not restart its timers when the same rows come as a new array", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T10:30:00.000Z"));
    const cleared = vi.spyOn(globalThis, "clearInterval");
    const { rerender } = renderHook(({ rows }) => useRunClock(rows), { initialProps: { rows: [row()] } });

    rerender({ rows: [row()] });

    expect(cleared).not.toHaveBeenCalled();
    cleared.mockRestore();
  });
});

describe("the detail page of an unfinished run, left open past the hour", () => {
  it("a run of the app: Retry passes from the phase reached to the start", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T10:58:00.000Z"));
    render(<DetailRunStatus analysis={row() as never} />);
    expect(screen.getByRole("link", { name: en.runRetryFrom.replace("{phase}", en.runPhaseValuation) })).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3 * 60_000);
    });

    expect(screen.getByRole("link", { name: en.runRetryRestart })).toBeInTheDocument();
  });

  it("a run in progress when the page was read is not called interrupted by the clock alone", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T10:02:00.000Z"));
    render(<DetailRunStatus analysis={row({ runStatus: "running", runStartedAt: STARTED }) as never} />);
    const running = en.runRunningPhase.replace("{phase}", en.runPhaseValuation);
    expect(screen.getByText(running, { exact: false })).toBeInTheDocument();

    // Past the 20 minutes after which a row read now would be called interrupted.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(25 * 60_000);
    });

    expect(screen.getByText(running, { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("a run of the command: the line passes from the command that resumes it to the one for a new analysis", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(at("2026-11-20T10:58:00.000Z"));
    render(<DetailRunStatus analysis={row({ runStatus: "running", aiModel: COMMAND }) as never} />);
    expect(screen.getByTestId("run-resume-with-command").textContent).toContain("--riprendi");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3 * 60_000);
    });

    expect(screen.getByText(en.runCommandPastHour, { exact: false })).toBeInTheDocument();
    expect(screen.getByTestId("run-resume-with-command").textContent).not.toContain("--riprendi");
  });
});
