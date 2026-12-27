"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";

import { useLanguage } from "@/context/language-context";
import { fetchAnalyses } from "@/lib/analyses";
import { isDone } from "@/lib/report/run-status";
import { ReliabilityBadge } from "@/components/report/reliability-badge";
import { UnvaluableBadge } from "@/components/report/unvaluable-badge";
import { VERDICT_BADGE, type Verdict } from "@/lib/report/verdict";
import { buildTickerSummary } from "@/lib/stocks/ticker-summary";
import { fetchSnapshots } from "@/lib/portfolio";
import { formatCurrency } from "@/lib/format";
import type { Translations } from "@/lib/i18n/translations";
import type { SavedAnalysis } from "@/types/analysis";
import type { SnapshotPoint } from "@/types/portfolio";

// How many tickers the recent strip shows.
const RECENT_TICKERS = 3;

type TickerQuote = { price: number; currency: string | null };

/** The finished analyses of the most recently analysed tickers, grouped per ticker (each
 *  group newest first, like the input). A run in progress or cut is not an analysis to
 *  show, so the filter comes before the count (2026-10-27). */
function recentTickerGroups(analysesNewestFirst: SavedAnalysis[]): [string, SavedAnalysis[]][] {
  const groups = new Map<string, SavedAnalysis[]>();
  for (const a of analysesNewestFirst.filter(isDone)) groups.set(a.ticker, [...(groups.get(a.ticker) ?? []), a]);
  return [...groups].slice(0, RECENT_TICKERS);
}

const STEP_CARD_CLASS = "card group flex flex-col gap-1 transition hover:border-sky-500/40";

/**
 * Adaptive Hub home (`/`) — frames the value-investing pipeline and routes into it.
 *
 * Renders for everyone with NO login wall: logged-out visitors see the three-stage
 * pipeline, a primary "start with the advisor" CTA, and a quick ticker box. When
 * logged in, a recent-activity strip (last analysed tickers, portfolio P&L, watchlist count)
 * lets the user resume. The deep-dive lives at `/analyze`.
 *
 * @param isAuthed - whether a session exists (resolved server-side, passed as a primitive
 *                   so the session object never crosses into the client bundle)
 */
export default function HubClient({ isAuthed }: { isAuthed: boolean }) {
  const { t } = useLanguage();
  const [ticker, setTicker] = useState("");

  function goAnalyze(e: React.FormEvent) {
    e.preventDefault();
    const symbol = ticker.trim().toUpperCase();
    if (!symbol) return;
    // Full navigation (not router.push) so /analyze remounts and reads ?ticker= (Router-Cache gotcha).
    window.location.href = `/analyze?ticker=${encodeURIComponent(symbol)}`;
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <header className="mb-8">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("appTitle")}</h1>
        <p className="mt-2 text-base text-muted">{t("hubTagline")}</p>
      </header>

      {/* The three-stage pipeline — each card routes into its stage */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Link href="/advisor" className={STEP_CARD_CLASS}>
          <StepBody num="1" title={t("hubStepDiscoverTitle")} desc={t("hubStepDiscoverDesc")} />
        </Link>
        <Link href="/analyze" className={STEP_CARD_CLASS}>
          <StepBody num="2" title={t("hubStepDecideTitle")} desc={t("hubStepDecideDesc")} />
        </Link>
        <Link href="/watchlist" className={STEP_CARD_CLASS}>
          <StepBody num="3" title={t("hubStepMonitorTitle")} desc={t("hubStepMonitorDesc")} />
        </Link>
      </div>

      {/* Primary actions: start the pipeline, or jump straight to a ticker */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link
          href="/advisor"
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:brightness-110"
        >
          {t("hubPrimaryCta")}
        </Link>
        <form onSubmit={goAnalyze} className="flex flex-1 items-center gap-2">
          <input
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            placeholder={t("hubTickerPlaceholder")}
            maxLength={12}
            className="w-full rounded-lg border border-slate-700/60 bg-[var(--card)] px-3 py-2.5 text-sm text-slate-100 outline-hidden transition focus:border-sky-500/50 focus:ring-2 focus:ring-sky-400/30"
          />
          <button
            type="submit"
            className="shrink-0 rounded-lg border border-slate-700 px-3 py-2.5 text-sm font-medium text-slate-200 transition hover:border-sky-500/50 hover:text-sky-300"
          >
            {t("analyzeBtn")}
          </button>
        </form>
      </div>

      {isAuthed && <RecentActivity t={t} />}
    </main>
  );
}

function StepBody({ num, title, desc }: { num: string; title: string; desc: string }) {
  return (
    <>
      <span className="text-xs font-semibold text-accent">{num}</span>
      <span className="font-display text-base font-semibold text-slate-100">{title}</span>
      <span className="text-xs leading-relaxed text-muted">{desc}</span>
    </>
  );
}

/**
 * Logged-in recent-activity strip. Reuses existing client helpers (no new endpoints).
 * Each fetch degrades to an empty state on failure — calm, no error surface.
 */
function RecentActivity({ t }: { t: (key: keyof Translations) => string }) {
  const [analyses, setAnalyses] = useState<SavedAnalysis[] | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotPoint[] | null>(null);
  const [watchCount, setWatchCount] = useState<number | null>(null);
  const [quotes, setQuotes] = useState<Record<string, TickerQuote>>({});
  // Fetch once on mount (gated by isAuthed at the call site) — avoids the useSession re-render loop.
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;
    fetchAnalyses()
      .then((rows) => {
        setAnalyses(rows);
        // A live quote per recent ticker, for its verdict. Best-effort: a quote that fails
        // (Yahoo's rate limit) leaves the ticker without a badge, never an error.
        for (const [ticker] of recentTickerGroups(rows)) {
          fetch(`/api/quote/${encodeURIComponent(ticker)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (typeof d?.regularMarketPrice !== "number") return;
              const quote = { price: d.regularMarketPrice, currency: typeof d.currency === "string" ? d.currency : null };
              setQuotes((prev) => ({ ...prev, [ticker]: quote }));
            })
            .catch(() => {});
        }
      })
      .catch(() => setAnalyses([]));
    fetchSnapshots().then(setSnapshots).catch(() => setSnapshots([]));
    fetch("/api/watchlist")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => setWatchCount(Array.isArray(d.items) ? d.items.length : 0))
      .catch(() => setWatchCount(0));
  }, []);

  // One row per ticker, not per save (2026-11-28: three saves of one ticker used to fill the
  // strip with the same name), with the verdict every list shows for it.
  const recent = recentTickerGroups(analyses ?? []).map(([ticker, group]) => {
    const { verdict, reliability, unvaluable } = buildTickerSummary({
      ticker,
      analyses: group,
      price: quotes[ticker]?.price ?? null,
      currency: quotes[ticker]?.currency ?? null,
      positions: [],
      positionCurrency: null,
      onWatchlist: false,
      earnings: null,
      dividendsReceivedEur: null,
    });
    return { ticker, verdict, reliability, unvaluable };
  });
  const verdictLabel = (v: Verdict) => (v === "buy" ? t("verdictBuy") : v === "watch" ? t("verdictWatch") : t("verdictOver"));
  const last = snapshots && snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
  const pnl = last ? last.totalEur - last.costEur : null;
  const pnlPct = last && last.costEur > 0 && pnl != null ? (pnl / last.costEur) * 100 : null;

  return (
    <section className="mt-10">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">{t("hubRecentTitle")}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {/* Recent analyses */}
        <div className="card">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-100">{t("hubRecentAnalysesTitle")}</span>
            <Link href="/analyses" className="text-xs text-accent hover:text-sky-300">{t("hubViewAll")}</Link>
          </div>
          {recent.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {recent.map(({ ticker, verdict, reliability, unvaluable }) => (
                <li key={ticker}>
                  {/* The cast goes once the /stocks/[ticker] route exists (typedRoutes). */}
                  <Link
                    href={`/stocks/${encodeURIComponent(ticker)}` as Route}
                    className="flex items-center justify-between gap-2 text-xs text-slate-300 transition hover:text-slate-100"
                  >
                    <span className="font-mono">{ticker}</span>
                    {unvaluable && <UnvaluableBadge reasons={unvaluable.reasons} />}
                    {verdict && (
                      <span className="flex flex-wrap items-center justify-end gap-1.5">
                        <span className={`rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${VERDICT_BADGE[verdict]}`}>
                          {verdictLabel(verdict)}
                        </span>
                        <ReliabilityBadge reliability={reliability} />
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-muted">{t("hubRecentEmpty")}</p>
          )}
        </div>

        {/* Portfolio P&L (latest snapshot) */}
        <Link href="/portfolio" className="card transition hover:border-sky-500/40">
          <span className="text-sm font-semibold text-slate-100">{t("hubRecentPortfolioTitle")}</span>
          {pnl != null ? (
            <>
              <p className={`mt-2 font-display text-xl font-bold ${pnl >= 0 ? "text-success" : "text-danger"}`}>
                {pnl >= 0 ? "+" : ""}
                {formatCurrency(pnl, "EUR")}
                {pnlPct != null && (
                  <span className="ml-1 text-xs">({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(1)}%)</span>
                )}
              </p>
              {/* This figure is the last daily snapshot, not a live quote — label the date so it
                  doesn't read as "wrong" against the live P&L on the portfolio page. */}
              {last && (
                <p className="mt-0.5 text-[10px] text-slate-600">
                  {t("hubPortfolioAsOf")}{" "}
                  {new Date(last.takenAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs text-muted">{t("hubRecentEmpty")}</p>
          )}
        </Link>

        {/* Watchlist count */}
        <Link href="/watchlist" className="card transition hover:border-sky-500/40">
          <span className="text-sm font-semibold text-slate-100">{t("hubRecentWatchlistTitle")}</span>
          <p className="mt-2 font-display text-xl font-bold text-slate-100">
            {watchCount != null ? watchCount : "—"}
            <span className="ml-1 text-xs font-normal text-muted">{t("hubWatchlistTracked")}</span>
          </p>
        </Link>
      </div>
    </section>
  );
}
