"use client";

// The status line of an analysis whose run has not finished (2026-10-27): on /analyses it
// sits in the ticker's group above the card, on the detail page in place of the report.
// The server creates the row "running" when the valuation starts, so a run the platform
// cuts at 300 s (or a tab closed mid-stream) still leaves a row that says what happened.
//
// - running, younger than RUN_STALE_AFTER_MS: "in progress" and Delete only — it may be
//   alive in another tab, and the server refuses a second run on it anyway;
// - stale or failed: "interrupted", the run's error, and Retry — a link to /analyze, where
//   the retry starts from a click (never from the link's mount) — or, when the row's
//   dataset is gone, Run again (a new row on a new dataset); Delete always.
//
// A Deep Value run in four requests (2026-11-22) names its phase: the one running, the one
// it was cut in, and what Retry will do (resume from that phase within the hour, start over
// after it). Between two phases no request is in flight (runStartedAt null): the tab was
// closed there, nothing was cut, and the line shows only what Retry will do.
//
// A run the /deep-value command started (2026-12-26) is resumed there: its line offers no
// Retry, which would start paid calls on the user's own model, and says the command instead.
// Between two phases such a run has no request in flight for as long as its agents work, so
// the line cannot tell a live run from a stopped one and never calls it interrupted: within
// the hour it can be resumed in, it says both in the colours of a run in progress; past the
// hour it says how old the run is, in amber, with the command for a new analysis.
//
// Two instants from the parent (null until mount: never a clock in render). `readAt` is when
// the page was opened (its mount, next to the one reading of the row): whether the run is in
// progress or interrupted, and for how many minutes, is said as of then, since a row left on
// screen is not read again and may have finished elsewhere. `now` is read
// again when the hour a stopped run can be resumed in ends (use-run-clock.ts): only what that
// hour decides follows it (what Retry will do, how a run of the command reads).
import { Fragment } from "react";
import { useLanguage } from "@/context/language-context";
import { producedByCommand } from "@/lib/report/produced-by";
import { useCommandTargetFlag } from "@/context/command-target-context";
import { isRunStale, retryPlanOf, runStateOf } from "@/lib/report/run-status";
import { isDeepValuePhase, type DeepValuePhase } from "@/types/ai-run";
import type { Language, Translations } from "@/lib/i18n/translations";
import type { SavedAnalysis } from "@/types/analysis";

/** The label of each phase of a Deep Value run. */
export const DEEP_VALUE_PHASE_LABEL: Record<DeepValuePhase, keyof Translations> = {
  update: "runPhaseUpdate",
  valuation: "runPhaseValuation",
  report1: "runPhaseReport1",
  report2: "runPhaseReport2",
};

/** A phase's label inside a sentence ("Riprova da: valutazione"): Italian lowercases it,
 *  English keeps its capital ("Retry from: Valuation"). */
export function phaseInSentence(t: (key: keyof Translations) => string, language: Language, phase: DeepValuePhase): string {
  const label = t(DEEP_VALUE_PHASE_LABEL[phase]);
  return language === "it" ? label.charAt(0).toLowerCase() + label.slice(1) : label;
}

/** What Retry will do, in words: resume from the phase reached, or start over. */
export function retryPlanText(
  t: (key: keyof Translations) => string,
  language: Language,
  row: { runPhase?: string | null; createdAt: string },
  now: number
): string {
  const plan = retryPlanOf(row, now);
  return plan.restart ? t("runRetryRestart") : t("runRetryFrom").replace("{phase}", phaseInSentence(t, language, plan.phase));
}

/** Whether an unfinished run of the command can still be resumed there: the command writes no
 *  failure, and takes a run up again only within the hour of its start. */
export function commandRunResumable(row: { runStatus?: string | null; runPhase?: string | null; createdAt: string }, now: number): boolean {
  return row.runStatus === "running" && !retryPlanOf(row, now).restart;
}

/** The headline of an unfinished run of the command, or null when the row is not one (a row of
 *  the app, or one marked failed). The status line asks for it once no request is in flight, or
 *  one has been for over 20 minutes; the panel at once. The row cannot tell a working session
 *  from a stopped one, so neither headline calls it interrupted: within the hour it names the
 *  phase, past it only how long ago the run started. */
export function commandRunHeadline(
  t: (key: keyof Translations) => string,
  language: Language,
  row: { aiModel?: string | null; runStatus?: string | null; runPhase?: string | null; createdAt: string },
  now: number
): string | null {
  if (producedByCommand(row.aiModel) == null || row.runStatus !== "running") return null;
  if (commandRunResumable(row, now) && isDeepValuePhase(row.runPhase)) return t("runCommandAtPhase").replace("{phase}", phaseInSentence(t, language, row.runPhase));
  return t("runCommandPastHour");
}

/** What to do with an unfinished run of the /deep-value command: the sentence, with the command
 *  to type for this ticker and this app's database. Within the hour the run is resumed, from
 *  the folder that holds its working files; past it the command makes a new analysis. Either
 *  way the session may still be writing: the row cannot tell, and the sentence says so.
 *  The command wraps between its words only, never inside a flag.
 *  Shared by the status line and the /analyze panel. */
export function ResumeWithCommand({ ticker, resumable, className = "text-xs text-slate-400" }: { ticker: string; resumable: boolean; className?: string }) {
  const { t } = useLanguage();
  const flag = useCommandTargetFlag();
  const [before, after = ""] = t(resumable ? "runResumeWithCommand" : "runRestartWithCommand").split("{command}");
  const words = `/deep-value ${ticker}${resumable ? " --riprendi" : ""}${flag}`.split(" ");
  return (
    <p className={className} data-testid="run-resume-with-command">
      {before}
      <code className="font-mono text-slate-200">
        {words.map((word, i) => (
          <Fragment key={word}>
            {i > 0 ? " " : ""}
            <span className="whitespace-nowrap">{word}</span>
          </Fragment>
        ))}
      </code>
      {after}
    </p>
  );
}

type RunRow = Pick<SavedAnalysis, "id" | "ticker" | "runStatus" | "runStartedAt" | "runError" | "datasetId" | "runPhase" | "createdAt" | "aiModel">;

export default function AnalysisRunStatus({
  analysis,
  now,
  readAt = now,
  deleting = false,
  onDelete,
}: {
  analysis: RunRow;
  now: number | null;
  readAt?: number | null;
  deleting?: boolean;
  onDelete: (id: string) => void;
}) {
  const { t, language } = useLanguage();
  const phase = isDeepValuePhase(analysis.runPhase) ? analysis.runPhase : null;
  const state = readAt == null ? "running" : runStateOf(analysis, readAt);
  const fromCommand = producedByCommand(analysis.aiModel) != null;
  // A run of the command that may still be at work: never called interrupted.
  const maybeAlive = fromCommand && now != null && state !== "running" && commandRunResumable(analysis, now);
  const interrupted = (state === "stale" || state === "failed") && !maybeAlive;
  // A phased row: a request was in flight when it stopped (cut, or failed), or none was.
  const cutInPhase = phase != null && (analysis.runStatus === "failed" || (analysis.runStartedAt != null && readAt != null && isRunStale(analysis, readAt)));
  // The minutes since the run started: createdAt on a phased row (runStartedAt is only the
  // request in flight), runStartedAt on an older one.
  const since = phase != null ? analysis.createdAt : analysis.runStartedAt;
  const minutes = readAt != null && since ? Math.max(0, Math.floor((readAt - new Date(since).getTime()) / 60000)) : 0;
  const ticker = encodeURIComponent(analysis.ticker);
  const action = "tap rounded-lg border px-3 py-1.5 text-xs font-medium transition";

  // A run of the command the line would otherwise call interrupted: a headline of its own,
  // within the hour and past it.
  const commandHeadline = now != null && state !== "running" ? commandRunHeadline(t, language, analysis, now) : null;
  let headline: string;
  if (commandHeadline) headline = commandHeadline;
  else if (!interrupted) headline = phase ? t("runRunningPhase").replace("{phase}", phaseInSentence(t, language, phase)) : t("analysisRunning").replace("{m}", String(minutes));
  else if (cutInPhase && phase) headline = t("runCutAtPhase").replace("{phase}", phaseInSentence(t, language, phase));
  else headline = t("analysisCut");
  const retryLabel = phase != null && now != null ? retryPlanText(t, language, analysis, now) : t("analysisRetry");

  return (
    <div
      data-testid="analysis-run-status"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 print:hidden ${
        interrupted ? "border-amber-700/50 bg-amber-500/5" : "border-slate-700/60 bg-slate-800/30"
      }`}
    >
      <div className="min-w-0 space-y-0.5">
        <p className={`text-sm ${interrupted ? "text-amber-300" : "text-slate-300"}`}>
          <span className="mr-2 font-mono font-semibold text-sky-400">{analysis.ticker}</span>
          {headline}
        </p>
        {!interrupted && !maybeAlive && phase && <p className="text-xs text-muted">{t("analysisRunning").replace("{m}", String(minutes))}</p>}
        {interrupted && analysis.runError && <p className="text-xs text-amber-200/80">{analysis.runError}</p>}
        {fromCommand && (interrupted || maybeAlive) && <ResumeWithCommand ticker={analysis.ticker} resumable={maybeAlive} />}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {interrupted &&
          !fromCommand &&
          (analysis.datasetId != null ? (
            <a
              href={`/analyze?ticker=${ticker}&resume=${encodeURIComponent(analysis.id)}`}
              className={`${action} border-violet-600 text-violet-200 hover:bg-violet-900/30`}
            >
              {retryLabel}
            </a>
          ) : (
            <a href={`/analyze?ticker=${ticker}`} className={`${action} border-violet-600 text-violet-200 hover:bg-violet-900/30`}>
              {t("analysisRelaunch")}
            </a>
          ))}
        <button
          onClick={() => onDelete(analysis.id)}
          disabled={deleting}
          className={`${action} border-slate-700 text-slate-400 hover:border-red-500/50 hover:text-red-400 disabled:opacity-50`}
        >
          {t("deleteBtn")}
        </button>
      </div>
    </div>
  );
}
