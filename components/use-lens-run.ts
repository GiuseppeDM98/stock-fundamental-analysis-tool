"use client";

// One analyst lens's staged run (2026-10-27, after useConsulenteRun in net-worth-tracker):
// the blind commitment, the critique and the final numbers are three requests to
// /api/ai/deep-value/verify (three since 2026-11-20, when the critique and the numbers in one
// request ran past 300 s), each under the 300 s a function lives on Vercel Hobby, each
// written to the row by the server as it ends. This hook chains them and, when one fails or
// is cut, says which phase to resume from — so a phase the platform kills is retried alone,
// without paying the ones before it again.
//
// Not an effect: a run spends real money and belongs to the click. Under StrictMode an
// effect runs twice on mount, and a run started from one would start twice.
import { useRef, useState } from "react";
import { useLanguage } from "@/context/language-context";
import { fetchAnalysis } from "@/lib/analyses";
import { forEachSseEvent } from "@/lib/sse-reader";
import { lensNextPhase, lensPhaseWritten } from "@/lib/report/lens-progress";
import { ANALYST_COLUMNS } from "@/lib/report/consensus";
import { LENS_PHASES, type AiRunEvent, type LensPhase } from "@/types/ai-run";
import type { AiSettings } from "@/types/ai-settings";
import type { AnalystAngle, SavedAnalysis } from "@/types/analysis";
import type { AnalystResult } from "@/components/report/types";

export type LensRunState =
  | { kind: "idle" }
  // A lens the server left halfway (a commitment without a critique, or a critique without
  // its numbers): "Retry phase N" resumes from `from`.
  | { kind: "resumable"; from: "reconcile" | "final" }
  | { kind: "running"; phase: LensPhase }
  | { kind: "failed"; error: string; retryable: boolean; resumeFrom: LensPhase }
  | { kind: "done" };

type PhaseResult = { ok: true } | { ok: false; error: string; retryable: boolean };

export type LensRunOptions = {
  ticker: string;
  // The commitment the page knew when the run started: a Phase 1 that lost its stream was
  // written only if the row holds another one, or «Run» would go on with the previous run's.
  knownBlindJson?: string | null;
  // Each phase the server confirmed: the row has moved past the last read of it.
  onPhaseDone?: (phase: LensPhase) => void;
  // Phase 1's commitment, as the server persisted it (null: a degraded Phase 1).
  onBlind?: (blind: AnalystResult | null) => void;
  // Each chunk of the critique Phase 2 streams.
  onText?: (text: string) => void;
  // The row as the server last wrote it — re-read after the run ends or fails, so the
  // panel shows the numbers the server stored, not what it parsed from the stream. `order`
  // grows with the moment the read STARTED: two lenses that end together answer in any
  // order, and only the later read is sure to hold both.
  onRow?: (row: SavedAnalysis, order: number) => void;
};

let rowReads = 0;
const ROW_RETRY_MS = 1000;

/** The human number of a phase, as the buttons and the messages name it. */
export const lensPhaseNumber = (phase: LensPhase): number => LENS_PHASES.indexOf(phase) + 1;

export function useLensRun(
  analysisId: string,
  angle: AnalystAngle,
  aiSettings: AiSettings,
  language: string,
  options: LensRunOptions,
  initial: LensRunState = { kind: "idle" }
) {
  const { t } = useLanguage();
  const [state, setState] = useState<LensRunState>(initial);
  // A second start while one is in flight is refused: it would pay for the same phase twice.
  const inFlight = useRef(false);
  // The latest callbacks, read when an event arrives (a run outlives many renders).
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const cutMessage = (phase: LensPhase) => t("lensCut").replace("{phase}", String(lensPhaseNumber(phase)));
  const cut = (phase: LensPhase): PhaseResult => ({ ok: false, error: cutMessage(phase), retryable: true });

  /** One phase, start to end. Never throws: every failure is an outcome of THIS phase. */
  async function requestPhase(phase: LensPhase): Promise<PhaseResult> {
    let terminal: PhaseResult | null = null;
    try {
      const res = await fetch("/api/ai/deep-value/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: optionsRef.current.ticker,
          angle,
          language,
          model: aiSettings.model,
          effort: aiSettings.effort,
          thinking: aiSettings.thinking,
          // The route re-reads the report, the dataset, the commitment and the critique from the row.
          analysisId,
          phase,
        }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        return { ok: false, error: payload.error ?? cutMessage(phase), retryable: res.status >= 500 || res.status === 429 };
      }
      if (!res.body) return cut(phase);
      await forEachSseEvent<AiRunEvent>(res.body, (event) => {
        if (event.type === "stage") {
          if ((LENS_PHASES as readonly string[]).includes(event.stage)) setState({ kind: "running", phase: event.stage as LensPhase });
        } else if (event.type === "text") {
          optionsRef.current.onText?.(event.text);
        } else if (event.type === "done") {
          terminal = { ok: true };
          if (phase === "blind") optionsRef.current.onBlind?.(event.blind ?? null);
        } else if (event.type === "error") {
          terminal = { ok: false, error: event.error, retryable: event.retryable };
        }
      });
    } catch {
      // A rejected read (a function killed mid-stream, a dropped connection), a payload that
      // is not JSON: a cut of this phase.
      return cut(phase);
    }
    return terminal ?? cut(phase);
  }

  /** The row, handed to `onRow`. @param tries at the end of a run a failed read is tried once
   *  more: nothing after it would bring the page up to date. */
  async function readRow(tries = 1): Promise<SavedAnalysis | null> {
    const order = ++rowReads;
    try {
      const row = await fetchAnalysis(analysisId);
      optionsRef.current.onRow?.(row, order);
      return row;
    } catch {
      if (tries <= 1) return null;
      await new Promise((resolve) => setTimeout(resolve, ROW_RETRY_MS));
      return readRow(tries - 1);
    }
  }

  /**
   * Runs the phases from `from` in order.
   * @returns the state the run ended in (null when another run was already in flight).
   */
  async function start(from: LensPhase = "blind"): Promise<LensRunState | null> {
    if (inFlight.current) return null;
    inFlight.current = true;
    // The row as this run left it is already on the page (read after a lost stream).
    let isPageCurrent = false;
    const knownBlindJson = optionsRef.current.knownBlindJson;
    try {
      for (const phase of LENS_PHASES.slice(LENS_PHASES.indexOf(from))) {
        setState({ kind: "running", phase });
        const result = await requestPhase(phase);
        if (result.ok) {
          optionsRef.current.onPhaseDone?.(phase);
          continue;
        }

        // A phase the provider refused as such would fail again: no retry. The row is read all
        // the same, since an earlier phase of this run, or another tab, may have changed it.
        if (!result.retryable) {
          await readRow(2);
          const failed: LensRunState = { kind: "failed", error: result.error, retryable: false, resumeFrom: phase };
          setState(failed);
          return failed;
        }
        // The stream was lost, not necessarily the phase: the server may have written it
        // before the connection dropped, and then the chain goes on by itself (2026-11-21).
        // The row is read right away: a server still finishing reads as not written.
        // A read that fails is tried once more: the connection that dropped takes it down too.
        const row = await readRow(2);
        const cells = row as unknown as Record<string, unknown> | null;
        const isPreviousBlind = phase === "blind" && knownBlindJson != null && cells?.[ANALYST_COLUMNS[angle].blind] === knownBlindJson;
        if (cells && !isPreviousBlind && lensPhaseWritten(phase, lensNextPhase(cells, angle))) {
          isPageCurrent = phase === LENS_PHASES[LENS_PHASES.length - 1];
          continue;
        }
        // The phase in progress, never `from`: a phase that fails resumes at that phase.
        const failed: LensRunState = { kind: "failed", error: result.error, retryable: true, resumeFrom: phase };
        setState(failed);
        return failed;
      }
      // Written, and not read back: «done» would bring the previous run's numbers back as this one's.
      if (!isPageCurrent && !(await readRow(2))) {
        const unread: LensRunState = { kind: "failed", error: t("lensSavedUnread"), retryable: false, resumeFrom: "final" };
        setState(unread);
        return unread;
      }
      setState({ kind: "done" });
      return { kind: "done" };
    } finally {
      inFlight.current = false;
    }
  }

  /** Resumes a failed run from the phase it failed in. */
  function retry(): Promise<LensRunState | null> {
    return start(state.kind === "failed" ? state.resumeFrom : "blind");
  }

  function reset() {
    setState({ kind: "idle" });
  }

  return { state, start, retry, reset };
}
