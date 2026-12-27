"use client";

// A Deep Value run's four requests, chained (2026-11-22, on the model of use-lens-run.ts):
// the web update, the valuation, and the two halves of the report are each one request to
// /api/ai/deep-value, under the 300 s a function lives on Vercel Hobby, each written to the
// row by the server before it answers `done`. This hook sends the first, then
// `{ analysisId, phase }` for each next one, and reads the finished row at the end: the
// numbers the page shows are the ones the server stored, never parsed from the stream.
//
// A phase whose stream is lost is not necessarily lost: the server finishes it and writes
// the row. The hook re-reads the row, and when the server had written the phase the chain
// goes on by itself (deepValuePhaseWritten); otherwise the run is cut, and Retry sends
// `{ analysisId }` alone so the server picks the phase to resume from.
//
// Not an effect: a run spends real money and belongs to the click. Under StrictMode an
// effect runs twice on mount, and a run started from one would start twice.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/language-context";
import { BLOCK_REASON_KEY } from "@/components/report/unvaluable-badge";
import { fetchAnalysis } from "@/lib/analyses";
import { forEachSseEvent } from "@/lib/sse-reader";
import { canRetry, deepValuePhaseWritten, isDone, retryPlanOf } from "@/lib/report/run-status";
import { BLOCK_REASONS } from "@/lib/report/valuability";
import { DEEP_VALUE_PHASES, isDeepValuePhase, nextDeepValuePhase, type AiRunEvent, type DeepValuePhase } from "@/types/ai-run";
import type { AiEffort, AiModelId } from "@/types/ai-settings";
import type { SavedAnalysis } from "@/types/analysis";

export type DeepValueRunState = "idle" | "running" | "done" | "cut" | "error";
/** How many of the valuations the phase asked for have ended. */
export type SampleProgress = { done: number; total: number };
export type DeepValuePhaseState = "waiting" | "running" | "done" | "failed";

/** How long each phase usually takes at `high` on Claude, for the panel's "usually ~N min". */
export const DEEP_VALUE_PHASE_TYPICAL_SECONDS: Record<DeepValuePhase, number> = { update: 120, valuation: 115, report1: 110, report2: 110 };

/** The body of a new run: the run's frozen inputs and the per-run AI settings. */
export type NewDeepValueBody = {
  ticker: string;
  language: string;
  datasetId: string;
  model: AiModelId;
  effort: AiEffort;
  thinking: boolean;
};

type RunError = { message: string; retryable: boolean };

// The end of one request.
type PhaseOutcome =
  | { kind: "done"; phase: DeepValuePhase }
  | { kind: "error"; phase: DeepValuePhase | null; message: string; retryable: boolean }
  | { kind: "cut"; phase: DeepValuePhase | null }
  | { kind: "refused"; status: number; message: string };

const ALL_WAITING: Record<DeepValuePhase, DeepValuePhaseState> = { update: "waiting", valuation: "waiting", report1: "waiting", report2: "waiting" };

/** Every phase before `phase` done, `phase` in `state`, the ones after waiting. */
function phasesAt(phase: DeepValuePhase, state: DeepValuePhaseState): Record<DeepValuePhase, DeepValuePhaseState> {
  const at = DEEP_VALUE_PHASES.indexOf(phase);
  return Object.fromEntries(DEEP_VALUE_PHASES.map((p, i) => [p, i < at ? "done" : i === at ? state : "waiting"])) as Record<DeepValuePhase, DeepValuePhaseState>;
}

/** The phases as a row that stopped records them: the phase it stands at failed. */
function phasesOfRow(row: SavedAnalysis): Record<DeepValuePhase, DeepValuePhaseState> {
  if (row.runStatus == null || row.runStatus === "done") return phasesAt("report2", "done");
  return isDeepValuePhase(row.runPhase) ? phasesAt(row.runPhase, "failed") : { ...ALL_WAITING };
}

export function useDeepValueRun() {
  const router = useRouter();
  const { t } = useLanguage();
  const [state, setState] = useState<DeepValueRunState>("idle");
  const [phases, setPhases] = useState<Record<DeepValuePhase, DeepValuePhaseState>>(ALL_WAITING);
  const [notes, setNotes] = useState("");
  const [report, setReport] = useState("");
  const [row, setRow] = useState<SavedAnalysis | null>(null);
  const [analysisId, setAnalysisId] = useState<string | null>(null);
  // The valuations of the phase in flight; null in every other phase.
  const [samples, setSamples] = useState<SampleProgress | null>(null);
  const [error, setError] = useState<RunError | null>(null);
  // The run stopped and its row could not be read: what the screen says of it (which phase,
  // whether Retry is taken) is a guess until `reread` gets the row.
  const [rowUnread, setRowUnread] = useState(false);
  // A new run the server did not start because the same one was already running: the row on
  // screen is that run's, and the panel says so instead of «cut».
  const [tookUp, setTookUp] = useState(false);
  // A second start while one is in flight is refused: it would pay for the same phase twice.
  const inFlight = useRef(false);
  // The texts as streamed, read inside the async chain (a state value would be stale there).
  const notesRef = useRef("");
  const reportRef = useRef("");
  const idRef = useRef<string | null>(null);
  // Whether the run in flight has opened a phase: from then on the row the screen holds (the
  // one a Retry started from) is older than the server's.
  const stagedRef = useRef(false);
  // The row a Retry started from, kept for the texts it showed.
  const seedRef = useRef<SavedAnalysis | null>(null);

  function setTexts(nextNotes: string, nextReport: string) {
    notesRef.current = nextNotes;
    reportRef.current = nextReport;
    setNotes(nextNotes);
    setReport(nextReport);
  }

  /** A stage opens a phase: what the server clears for it, the screen clears too. */
  function openPhase(phase: DeepValuePhase) {
    setPhases(phasesAt(phase, "running"));
    if (phase === "update") setTexts("", "");
    else if (phase === "valuation" || phase === "report1") setTexts(notesRef.current, "");
  }

  function appendText(phase: DeepValuePhase, text: string) {
    if (phase === "update") setTexts(notesRef.current + text, reportRef.current);
    else setTexts(notesRef.current, reportRef.current + text);
  }

  /** One request, start to end. Never throws: every failure is an outcome of this request. */
  async function requestPhase(body: object): Promise<PhaseOutcome> {
    let phase: DeepValuePhase | null = null;
    let terminal: PhaseOutcome | null = null;
    let secondHalfOpened = false;
    // Before the request, not at its stage: the count of the phase before would show on this one.
    setSamples(null);
    try {
      const res = await fetch("/api/ai/deep-value", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string; analysisId?: string; blockers?: unknown };
        // A refusal after the row was made names it: the run can be retried from the row.
        if (typeof payload.analysisId === "string" && payload.analysisId) {
          idRef.current = payload.analysisId;
          setAnalysisId(payload.analysisId);
        }
        // The panel's button is off on these; the dataset or the quote changed since it was drawn.
        const named = Array.isArray(payload.blockers) ? payload.blockers : [];
        const blockers = BLOCK_REASONS.filter((reason) => named.includes(reason));
        if (blockers.length > 0) return { kind: "refused", status: res.status, message: blockers.map((reason) => t(BLOCK_REASON_KEY[reason])).join(" · ") };
        return { kind: "refused", status: res.status, message: payload.error ?? t("requestFailed").replace("{status}", String(res.status)) };
      }
      if (!res.body) return { kind: "cut", phase };
      await forEachSseEvent<AiRunEvent>(res.body, (event) => {
        if (event.type === "stage") {
          if (!isDeepValuePhase(event.stage)) return;
          phase = event.stage;
          stagedRef.current = true;
          // The row's id arrives first, so a run cut a second later is already retryable.
          if (event.analysisId) {
            idRef.current = event.analysisId;
            setAnalysisId(event.analysisId);
          }
          openPhase(event.stage);
        } else if (event.type === "text") {
          if (!phase) return;
          // The second half starts after a blank line, as the saved report joins them.
          if (phase === "report2" && !secondHalfOpened) {
            secondHalfOpened = true;
            if (reportRef.current) setTexts(notesRef.current, `${reportRef.current.trimEnd()}\n\n`);
          }
          appendText(phase, event.text);
        } else if (event.type === "sample") {
          setSamples({ done: event.done, total: event.total });
        } else if (event.type === "done") {
          if (phase) terminal = { kind: "done", phase };
        } else {
          terminal = { kind: "error", phase, message: event.error, retryable: event.retryable };
        }
      });
    } catch {
      // A rejected read (a function killed mid-stream, a dropped connection): a cut.
      return { kind: "cut", phase };
    }
    return terminal ?? { kind: "cut", phase };
  }

  async function readRow(): Promise<SavedAnalysis | null> {
    if (!idRef.current) return null;
    try {
      return await fetchAnalysis(idRef.current);
    } catch {
      return null;
    }
  }

  /** Shows a row the run stopped on: its texts, its phases, and the state it ended in. A row
   *  that finished meanwhile ends the run done; one the server would not take yet (still
   *  «running», its request under 330 s old) is a cut, whose Retry waits, whatever the caller
   *  asked: an error box would offer a button the server refuses. With no row read, see
   *  stopUnread. */
  function showStopped(read: SavedAnalysis | null, ended: "cut" | "error", runError: RunError | null) {
    // Finished meanwhile (in another tab, or just before the connection dropped): the run is done.
    if (read && isDone(read)) return finish(read);
    if (read) {
      setRowUnread(false);
      setRow(read);
      setTexts(read.updateNotesMd ?? "", read.reportMd ?? "");
      setPhases(phasesOfRow(read));
      if (!canRetry(read, Date.now())) {
        setError(null);
        setState("cut");
        return;
      }
    } else {
      stopUnread();
    }
    setError(runError);
    setState(ended);
  }

  /** The run stops with no row read: the phase in flight is closed and a row the run has moved
   *  past is dropped, so a Retry (where one is offered) says only «Retry», not what an older
   *  row would promise. When no
   *  phase had opened, the screen goes back to what the row it started from showed, its texts
   *  and its phases (a Retry past the hour hides them; if the server did take the row before
   *  it failed, it has cleared them, and the next read says so). */
  function stopUnread() {
    setRowUnread(true);
    closeOpenPhase();
    dropStaleRow();
    if (stagedRef.current || !seedRef.current) return;
    setTexts(seedRef.current.updateNotesMd ?? "", seedRef.current.reportMd ?? "");
    setPhases(phasesOfRow(seedRef.current));
  }

  /** The run is over: the row as the server wrote it, or (when it cannot be read) the
   *  report as streamed and no row — the panel then offers a reload for the numbers. */
  function finish(read: SavedAnalysis | null) {
    setRowUnread(false);
    setPhases(phasesAt("report2", "done"));
    if (read) {
      setRow(read);
      setTexts(read.updateNotesMd ?? "", read.reportMd ?? "");
    } else {
      setRow(null);
    }
    setError(null);
    setState("done");
  }

  /** The run stops with no row to read its phases from (a request refused, or one that never
   *  reached the server): a phase still marked in flight stops being so, failed when the
   *  row's id is known, waiting when none is. Without it the mark, and its seconds, would stay
   *  beside the error and carry over to the next run. */
  function closeOpenPhase() {
    const closed: DeepValuePhaseState = idRef.current ? "failed" : "waiting";
    setPhases((prev) => Object.fromEntries(DEEP_VALUE_PHASES.map((p) => [p, prev[p] === "running" ? closed : prev[p]])) as Record<DeepValuePhase, DeepValuePhaseState>);
  }

  /** The row on screen is the one a Retry started from: once the run has opened a phase the
   *  server's row has moved on, and what the old one says (its phase, its error, when it may
   *  be retried) is no longer true. */
  function dropStaleRow() {
    if (stagedRef.current) setRow(null);
  }

  /** Sends `first`, then each next phase, until the run ends or stops. */
  async function runChain(first: object) {
    let body: object = first;
    for (;;) {
      const out = await requestPhase(body);

      if (out.kind === "refused") {
        if (out.status === 401) {
          router.push("/login");
          closeOpenPhase();
          setState("idle");
          return;
        }
        // The dataset is gone: no retry can succeed, only a new run on a new dataset.
        if (out.status === 409 && out.message === "dataset no longer available") {
          stopUnread();
          // The server's text is a code here: the sentence is the one the row holds, in the
          // app's language.
          setError({ message: t("runDatasetGone"), retryable: false });
          setState("error");
          return;
        }
        // Done meanwhile, still in progress, or not at this phase: the row says which.
        if (out.status === 409 && idRef.current) {
          const read = await readRow();
          if (read && (read.runStatus == null || read.runStatus === "done")) return finish(read);
          setTookUp(out.message === "this analysis is already running");
          return showStopped(read, "cut", null);
        }
        const message = out.status === 404 ? t("analysisGone") : out.message;
        // The row, when its id is known, says where the run stands now: its phases, its texts
        // and what Retry will do come from it, not from what the screen held before. Such a
        // row can be retried whatever status the refusal had (the server answers 400 for a
        // database or network failure too), as its line on /analyses offers.
        if (idRef.current && out.status !== 404) return showStopped(await readRow(), "error", { message, retryable: true });
        closeOpenPhase();
        if (out.status === 404) setRow(null);
        setError({ message, retryable: false });
        setState("error");
        return;
      }

      if (out.kind === "done") {
        const next = nextDeepValuePhase(out.phase);
        if (next && idRef.current) {
          // The next phase is in flight from now, before its stage arrives.
          setPhases(phasesAt(next, "running"));
          body = { analysisId: idRef.current, phase: next };
          continue;
        }
        return finish(await readRow());
      }

      // An error the provider gave as final (a refusal, a deleted row) would repeat: no re-read.
      if (out.kind === "error" && !out.retryable) {
        if (out.phase) setPhases(phasesAt(out.phase, "failed"));
        else closeOpenPhase();
        dropStaleRow();
        setError({ message: out.message, retryable: false });
        setState("error");
        return;
      }
      if (!idRef.current) {
        closeOpenPhase();
        setError({ message: out.kind === "error" ? out.message : t("deepValueCut"), retryable: false });
        setState("error");
        return;
      }

      // The stream was lost, not necessarily the phase: the server may have written it
      // before the connection dropped, and then the chain goes on by itself (2026-11-21).
      // The row is read once, right away: a server still finishing reads as not written.
      const read = await readRow();
      if (read && out.phase && deepValuePhaseWritten(out.phase, read)) {
        const next = nextDeepValuePhase(out.phase);
        if (next === null) return finish(read);
        setPhases(phasesAt(next, "running"));
        body = { analysisId: idRef.current, phase: next };
        continue;
      }
      if (!read) {
        // The row cannot be read: what the stream brought stays on screen.
        if (out.phase) {
          setRowUnread(true);
          setPhases(phasesAt(out.phase, "failed"));
          dropStaleRow();
        } else {
          stopUnread();
        }
        setError(out.kind === "error" ? { message: out.message, retryable: true } : null);
        setState(out.kind === "error" ? "error" : "cut");
        return;
      }
      return showStopped(read, out.kind === "error" ? "error" : "cut", out.kind === "error" ? { message: out.message, retryable: true } : null);
    }
  }

  async function guarded(first: object, id: string | null) {
    if (inFlight.current) return;
    inFlight.current = true;
    idRef.current = id;
    stagedRef.current = false;
    setTookUp(false);
    setRowUnread(false);
    setAnalysisId(id);
    setError(null);
    setState("running");
    try {
      await runChain(first);
    } finally {
      inFlight.current = false;
    }
  }

  /** A new run: its first request creates the row and runs the web update. */
  function start(body: NewDeepValueBody): void {
    if (inFlight.current) return;
    seedRef.current = null;
    setRow(null);
    setTexts("", "");
    setPhases(phasesAt("update", "running"));
    void guarded(body, null);
  }

  /** Retry of a cut or failed row: the server chooses the phase, the stage names it. `from`
   *  is the row the screen shows (the panel's ?resume= row, or the one the last run stopped
   *  on): its notes, its report and its phases stay on screen while the request is in
   *  flight, with the phase the server is expected to take marked in flight (`now` is the
   *  click's instant). The stage then says what the server really chose. */
  function retry(id: string, from?: SavedAnalysis | null, now: number = Date.now()): void {
    if (inFlight.current) return;
    seedRef.current = from ?? null;
    if (from) {
      const plan = retryPlanOf(from, now);
      setRow(from);
      // A restart clears the row's notes and report on the server: they are not shown as if
      // they were arriving.
      if (plan.restart) setTexts("", "");
      else setTexts(from.updateNotesMd ?? "", from.reportMd ?? "");
      setPhases(phasesAt(plan.phase, "running"));
    }
    void guarded({ analysisId: id }, id);
  }

  /** Reads again the row of a run that stopped unread (the connection is back, some seconds
   *  have passed): the screen then says what the server holds, done included, and a Retry the
   *  server would refuse waits. Does nothing while a run is in flight, or when the row still
   *  cannot be read. */
  async function reread(): Promise<void> {
    const id = idRef.current;
    if (inFlight.current || !id) return;
    const read = await readRow();
    // A run started or the panel was reset while the read was away: its answer is of a row
    // the screen no longer shows.
    if (!read || inFlight.current || idRef.current !== id) return;
    if (isDone(read)) return finish(read);
    setRowUnread(false);
    setRow(read);
    setTexts(read.updateNotesMd ?? "", read.reportMd ?? "");
    setPhases(phasesOfRow(read));
    if (!canRetry(read, Date.now())) {
      setError(null);
      setState("cut");
    }
  }

  /** Back to a fresh panel (a new run on another dataset). */
  function reset(): void {
    if (inFlight.current) return;
    setTookUp(false);
    setRowUnread(false);
    idRef.current = null;
    setAnalysisId(null);
    setRow(null);
    setTexts("", "");
    setPhases(ALL_WAITING);
    setError(null);
    setState("idle");
  }

  return { state, phases, samples, notes, report, row, analysisId, error, rowUnread, tookUp, start, retry, reread, reset };
}
