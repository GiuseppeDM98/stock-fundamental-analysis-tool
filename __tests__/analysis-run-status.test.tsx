// The status line of an unfinished run, on a row the /deep-value command started: the app
// offers no Retry there (it would start paid calls on the user's own model), only what to do
// with the command. Between two phases such a run has no request in flight while its agents
// work, so the line never calls it interrupted, within the hour or past it.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AnalysisRunStatus from "@/components/analysis-run-status";
import { CommandTargetProvider } from "@/context/command-target-context";
import { translations } from "@/lib/i18n/translations";
import type { SavedAnalysis } from "@/types/analysis";

const en = translations.en;
const NOW = new Date("2026-11-20T12:00:00.000Z").getTime();
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();
const COMMAND = "claude-code:claude-fable-5-2";

type Row = Pick<SavedAnalysis, "id" | "ticker" | "runStatus" | "runStartedAt" | "runError" | "datasetId" | "runPhase" | "createdAt" | "aiModel">;
/** A run stopped at the valuation 30 minutes after it started, as the app leaves a failed one. */
const cut = (overrides: Partial<Row> = {}): Row => ({
  id: "an-cut",
  ticker: "CCGN",
  runStatus: "failed",
  runStartedAt: null,
  runError: "The valuation stopped before the end.",
  datasetId: "ds1",
  runPhase: "valuation",
  createdAt: minutesAgo(30),
  aiModel: "claude-opus-5-5",
  ...overrides,
});
/** A run of the command between two phases: running, no request in flight. */
const betweenPhases = (overrides: Partial<Row> = {}) => cut({ aiModel: COMMAND, runStatus: "running", runError: null, ...overrides });

const retryLabel = en.runRetryFrom.replace("{phase}", en.runPhaseValuation);
const interruptedAt = en.runCutAtPhase.replace("{phase}", en.runPhaseValuation);
const line = (row: Row) => render(<AnalysisRunStatus analysis={row} now={NOW} onDelete={vi.fn()} />);
const sentence = () => screen.getByTestId("run-resume-with-command").textContent;

describe("AnalysisRunStatus — the instant the row was read and the clock", () => {
  // A request in flight for 2 minutes when the row was read; the page stayed open 30 more.
  const live = cut({ runStatus: "running", runError: null, runStartedAt: minutesAgo(32), createdAt: minutesAgo(32) });

  it("a row left on screen is not called interrupted by the clock alone: its state is said as of when it was read", () => {
    render(<AnalysisRunStatus analysis={live} now={NOW} readAt={NOW - 30 * 60_000} onDelete={vi.fn()} />);
    expect(screen.getByText(en.runRunningPhase.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();
    expect(screen.getByText(en.analysisRunning.replace("{m}", "2"))).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("the same row read now is interrupted, with Retry (the control)", () => {
    line(live);
    expect(screen.getByText(interruptedAt)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: retryLabel })).toBeInTheDocument();
  });

  it("what the hour decides follows the clock: a stopped row read within the hour says Retry from the start once it is over", () => {
    render(<AnalysisRunStatus analysis={cut({ createdAt: minutesAgo(61) })} now={NOW} readAt={NOW - 5 * 60_000} onDelete={vi.fn()} />);
    expect(screen.getByRole("link", { name: en.runRetryRestart })).toBeInTheDocument();
  });
});

describe("AnalysisRunStatus — a run of the /deep-value command", () => {
  it("an interrupted run of the app offers Retry, and says nothing of the command (the control)", () => {
    line(cut());
    expect(screen.getByRole("link", { name: retryLabel })).toHaveAttribute("href", "/analyze?ticker=CCGN&resume=an-cut");
    expect(screen.queryByTestId("run-resume-with-command")).not.toBeInTheDocument();
    expect(screen.getByText(interruptedAt)).toBeInTheDocument();
  });

  it("the same row of the app between two phases reads interrupted at once, as before", () => {
    line(cut({ runStatus: "running", runError: null }));
    // No request was in flight, so nothing was cut in a phase: the generic sentence.
    expect(screen.getByText(en.analysisCut)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: retryLabel })).toBeInTheDocument();
  });

  it("a run of the command between two phases, within the hour, is never called interrupted: it may be at work", () => {
    line(betweenPhases());
    expect(screen.queryByText(interruptedAt)).not.toBeInTheDocument();
    expect(screen.queryByText(en.analysisCut)).not.toBeInTheDocument();
    expect(screen.getByText(en.runCommandAtPhase.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();
    expect(sentence()).toBe("Started by /deep-value. If its session is still working, leave it; if it stopped, resume it in Claude Code, from the folder it was started in, with /deep-value CCGN --riprendi");
    // No Retry of the app, no «Run again»; Delete stays.
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.deleteBtn })).toBeEnabled();
    expect(screen.getByTestId("analysis-run-status").className).not.toContain("amber");
  });

  it("past the hour the command no longer resumes it: still not called interrupted, and the sentence says to start a new analysis", () => {
    line(betweenPhases({ createdAt: minutesAgo(61) }));
    // Its session may still be working: the headline says only how old the run is.
    expect(screen.getByText(en.runCommandPastHour)).toBeInTheDocument();
    expect(screen.queryByText(en.analysisCut)).not.toBeInTheDocument();
    expect(screen.queryByText(interruptedAt)).not.toBeInTheDocument();
    expect(screen.getByTestId("analysis-run-status").className).toContain("amber");
    expect(sentence()).toBe("Started by /deep-value over an hour ago. If its session is still working, leave it; if it stopped it can no longer be resumed: in Claude Code run /deep-value CCGN for a new analysis, then delete this row");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("on the hosted database the command carries --produzione, or it would look for the run where it is not", () => {
    render(
      <CommandTargetProvider hosted>
        <AnalysisRunStatus analysis={betweenPhases()} now={NOW} onDelete={vi.fn()} />
      </CommandTargetProvider>
    );
    expect(sentence()).toContain("/deep-value CCGN --riprendi --produzione");
    // On a narrow screen the command wraps between its words, never inside a flag.
    const words = [...screen.getByTestId("run-resume-with-command").querySelectorAll("code > span")];
    expect(words.map((word) => word.textContent)).toEqual(["/deep-value", "CCGN", "--riprendi", "--produzione"]);
    expect(words.every((word) => word.className === "whitespace-nowrap")).toBe(true);
    expect(screen.getByTestId("run-resume-with-command").querySelector("code")!.className).not.toContain("whitespace-nowrap");
  });

  it("no «Run again» either on a command's run whose dataset is gone", () => {
    line(betweenPhases({ datasetId: null, createdAt: minutesAgo(90) }));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByTestId("run-resume-with-command")).toBeInTheDocument();
  });

  it("while a request of the command is in flight the line only says it is running", () => {
    line(betweenPhases({ runStartedAt: minutesAgo(1), createdAt: minutesAgo(2) }));
    expect(screen.getByText(en.runRunningPhase.replace("{phase}", en.runPhaseValuation))).toBeInTheDocument();
    expect(screen.queryByTestId("run-resume-with-command")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
