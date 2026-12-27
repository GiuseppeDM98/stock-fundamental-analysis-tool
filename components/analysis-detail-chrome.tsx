"use client";

// Breadcrumb and footer actions of the saved-analysis detail page. The page is a server
// component and cannot call t(); these two pieces used to hardcode English (2026-10-11),
// so they live here and read the app language like every other surface.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useLanguage } from "@/context/language-context";
import DownloadPdfButton from "@/components/download-pdf-button";
import AnalysisRunStatus from "@/components/analysis-run-status";
import { useRunClock } from "@/components/use-run-clock";
import { deleteAnalysis } from "@/lib/analyses";
import type { SavedAnalysis } from "@/types/analysis";

export function DetailBreadcrumb({ ticker }: { ticker: string }) {
  const { t } = useLanguage();
  return (
    <div className="mb-6 flex items-center gap-2 text-sm text-slate-400 print:hidden">
      <Link href="/analyses" className="hover:text-slate-200">
        {t("navSavedAnalyses")}
      </Link>
      <span>/</span>
      {/* The cast goes once the /stocks/[ticker] route exists (typedRoutes). */}
      <Link href={`/stocks/${encodeURIComponent(ticker)}` as Route} className="font-mono text-sky-400 hover:text-sky-300">
        {ticker}
      </Link>
      <span>/</span>
      <span>{t("breadcrumbReport")}</span>
    </div>
  );
}

/** A row whose run has not finished has no report: no PDF and no Re-run, only the way back. */
export function DetailFooterActions({ ticker, finished = true }: { ticker: string; finished?: boolean }) {
  const { t } = useLanguage();
  return (
    <div className="mt-6 flex items-center justify-between print:hidden">
      <Link href="/analyses" className="text-sm text-slate-400 hover:text-slate-200">
        {t("backToSavedAnalyses")}
      </Link>
      {finished && (
        <div className="flex items-center gap-3">
          <DownloadPdfButton label={t("downloadPdf")} />
          {/* Re-run opens the analyze page with this ticker pre-loaded */}
          <a
            href={`/analyze?ticker=${encodeURIComponent(ticker)}`}
            className="tap rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-sky-400 transition hover:border-sky-500/50 hover:text-sky-300"
          >
            {t("rerunAnalysis")}
          </a>
        </div>
      )}
    </div>
  );
}

/**
 * The detail page of a row whose run has not finished (2026-10-27): the status line in place
 * of the report, with no analyst panel. Delete goes back to the list.
 */
export function DetailRunStatus({
  analysis,
}: {
  analysis: Pick<SavedAnalysis, "id" | "ticker" | "runStatus" | "runStartedAt" | "runError" | "datasetId" | "runPhase" | "createdAt" | "aiModel">;
}) {
  const { t } = useLanguage();
  // The row is read once, with the page: its state is said as of mount. What the hour to
  // resume it decides follows a clock read again when that hour ends (use-run-clock.ts).
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  useEffect(() => setOpenedAt(Date.now()), []);
  const rows = useMemo(() => [analysis], [analysis]);
  const now = useRunClock(rows);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(false);

  async function handleDelete(id: string) {
    setDeleting(true);
    try {
      await deleteAnalysis(id);
      window.location.href = "/analyses";
    } catch {
      setError(true);
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-2">
      <AnalysisRunStatus analysis={analysis} now={now} readAt={openedAt} deleting={deleting} onDelete={handleDelete} />
      {error && <p className="text-sm text-red-400">{t("errorFailedDelete")}</p>}
    </div>
  );
}
