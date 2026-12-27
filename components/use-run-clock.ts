"use client";

// The clock of the places that show a run that has not finished: the status line on
// /analyses and on the detail page, and the /analyze panel. What they say depends on the hour
// a stopped run can be resumed in (RUN_RESUME_WINDOW_MS from the row's createdAt: what Retry
// will do, how a run of the /deep-value command reads and which command it names), so a page
// left open reads the clock again when that hour ends, with no reload.
//
// Three readings, because one timer is not enough: at the hour's end; every 30 s until then
// (a timer can fire late after the computer slept); and when the tab comes back.
import { useEffect, useMemo, useState } from "react";
import { isDone, RUN_RESUME_WINDOW_MS } from "@/lib/report/run-status";

const EVERY_MS = 30_000;

/** When the hour of each unfinished row ends, as epoch ms; rows with no valid date give none. */
export function resumeEndsOf(rows: readonly { runStatus?: string | null; createdAt: string | Date }[]): number[] {
  return rows
    .filter((row) => !isDone(row))
    .map((row) => new Date(row.createdAt).getTime() + RUN_RESUME_WINDOW_MS)
    .filter(Number.isFinite);
}

/** Calls `read` when each of `ends` has passed, every 30 s until the last one has, and when
 *  the tab comes back; at once when one has just passed (perhaps between the caller's last
 *  reading and now). Returns the cleanup, or nothing when no end is ahead. */
export function watchResumeEnds(ends: readonly number[], read: () => void): (() => void) | undefined {
  const started = Date.now();
  const ahead = ends.filter((end) => end >= started);
  if (ends.some((end) => end < started)) read();
  if (ahead.length === 0) return undefined;
  const last = Math.max(...ahead);
  const atEnds = ahead.map((end) => setTimeout(read, end - started + 1000));
  const untilThen = setInterval(() => {
    read();
    if (Date.now() > last) clearInterval(untilThen);
  }, EVERY_MS);
  document.addEventListener("visibilitychange", read);
  return () => {
    atEnds.forEach(clearTimeout);
    clearInterval(untilThen);
    document.removeEventListener("visibilitychange", read);
  };
}

/** `now` for a list of rows: null until mount (a render never reads a clock), then one instant,
 *  read again as `watchResumeEnds` says for the rows that have not finished. */
export function useRunClock(rows: readonly { runStatus?: string | null; createdAt: string | Date }[]): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  // The ends as one string: the effect restarts when a row is added, removed or finishes, not
  // on every render of a list that builds its rows anew.
  const key = useMemo(() => resumeEndsOf(rows).sort().join(","), [rows]);
  useEffect(() => {
    if (key === "") return;
    return watchResumeEnds(key.split(",").map(Number), () => setNow(Date.now()));
  }, [key]);
  return now;
}
