import { redirect, notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import AnalysisDetailBody from "@/components/analysis-detail-body";
import { DetailBreadcrumb, DetailFooterActions, DetailRunStatus } from "@/components/analysis-detail-chrome";
import { isDone } from "@/lib/report/run-status";
import { isDeepValuePhase } from "@/types/ai-run";
import { readAnalysisExtract } from "@/lib/datasets/store";
import { aggregateOpenLots } from "@/lib/portfolio-math";
import type { Triple } from "@/lib/report/valuation";
import type { SavedAnalysis } from "@/types/analysis";
import {
  hasFullTriple,
  parseDeepValueJson,
  readSavedResult,
  stripJsonBlock,
  type ParsedAnalystResult,
} from "@/lib/report/parse-deep-value-json";

/** null unless all three legs are present — a partial triple isn't a usable FINAL
 *  triple for the blind-vs-final drift card (components/report/analyst-blind-card.tsx). */
function tripleOrNull(bull: number | null, base: number | null, bear: number | null): Triple | null {
  return bull != null && base != null && bear != null ? { bull, base, bear } : null;
}

type PageProps = { params: Promise<{ id: string }> };

/**
 * Single saved analysis view.
 * Fetches the analysis server-side using auth() for security.
 * Returns 404 for analyses not found or belonging to another user.
 */
export default async function AnalysisDetailPage({ params }: PageProps) {
  const session = await auth();
  if (!session) redirect("/login");

  const { id } = await params;
  const analysis = await db.analysis.findUnique({ where: { id } });

  // 404 for missing or foreign rows — don't leak existence.
  if (!analysis || analysis.userId !== session.user.id) notFound();

  // A row whose run has not finished (running, or cut) has no report yet: its status line in
  // place of the report — no analyst panel, no PDF, no Re-run (2026-10-27).
  if (!isDone(analysis)) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <DetailBreadcrumb ticker={analysis.ticker} />
        <DetailRunStatus
          analysis={{
            id: analysis.id,
            ticker: analysis.ticker,
            runStatus: analysis.runStatus as "running" | "failed",
            runStartedAt: analysis.runStartedAt?.toISOString() ?? null,
            runError: analysis.runError,
            datasetId: analysis.datasetId,
            runPhase: isDeepValuePhase(analysis.runPhase) ? analysis.runPhase : null,
            aiModel: analysis.aiModel,
            createdAt: analysis.createdAt.toISOString(),
          }}
        />
        <DetailFooterActions ticker={analysis.ticker} finished={false} />
      </main>
    );
  }

  // Check for an open portfolio position on this ticker (server-side, no extra round-trip).
  const positions = await db.position.findMany({
    // Only open lots: a closed (sold) lot is realized P&L, not a holding, so summing it would
    // overstate the shares and skew the weighted-average cost the banner shows.
    where: { ticker: analysis.ticker, userId: session.user.id, closedAt: null },
  });
  // Lots in different currencies have no average cost in any of them: currency null, so the
  // banner shows no P&L and the dividend card no yield on cost (until 2026-11-23 the first
  // lot's currency was taken for all of them).
  const lots = aggregateOpenLots(positions);
  const position = lots
    ? { ...lots, currency: positions.every((p) => p.currency === positions[0].currency) ? positions[0].currency : null }
    : null;

  const formattedDate = new Date(analysis.createdAt).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // The valuation summary (badges + cards + recap): the sanitized result column when the
  // save stored one, else the report's own JSON block (its last fence, which is also the
  // only one of a report saved before the column existed) — one parser for every surface.
  const result: ParsedAnalystResult | null = analysis.resultJson ? readSavedResult(analysis.resultJson) : parseDeepValueJson(analysis.reportMd);
  const valuationMeta = hasFullTriple(result) ? result : null;
  // The analysis's dataset (or, saved before the dataset table, its groundingJson); null for
  // an analysis saved without one and for a stored extract that no longer validates. The
  // lenses run only on the extract read here (AnalysisDetailBody).
  const groundingExtract = await readAnalysisExtract(session.user.id, analysis);

  // Strip every JSON block (at the end of a current report, at the top of an older one)
  // and the start markers before rendering.
  const markdown = stripJsonBlock(analysis.reportMd);

  // The row as the valuation read wants it: the numeric columns, the currency, the margin,
  // the run's state, and the result column, which carries the margin with its factors and the
  // facts of the run (its valuations, the gates it failed). No other text blob
  // crosses to the client a second time (the report goes as `markdown`, the lenses' texts as
  // the panel's own props).
  const savedRow: SavedAnalysis = {
    id: analysis.id,
    ticker: analysis.ticker,
    companyName: analysis.companyName,
    reportMd: "",
    resultJson: analysis.resultJson,
    mosPercent: analysis.mosPercent,
    priceAtAnalysis: analysis.priceAtAnalysis,
    priceCurrency: analysis.priceCurrency,
    currency: analysis.currency,
    valuationMethod: analysis.valuationMethod,
    fairValueBull: analysis.fairValueBull,
    fairValueBase: analysis.fairValueBase,
    fairValueBear: analysis.fairValueBear,
    reviewFairValueBull: analysis.reviewFairValueBull,
    reviewFairValueBase: analysis.reviewFairValueBase,
    reviewFairValueBear: analysis.reviewFairValueBear,
    optimistFairValueBull: analysis.optimistFairValueBull,
    optimistFairValueBase: analysis.optimistFairValueBase,
    optimistFairValueBear: analysis.optimistFairValueBear,
    qualityFairValueBull: analysis.qualityFairValueBull,
    qualityFairValueBase: analysis.qualityFairValueBase,
    qualityFairValueBear: analysis.qualityFairValueBear,
    runStatus: "done",
    // Who wrote the analysis: the page names a Claude Code session beside the method.
    aiModel: analysis.aiModel,
    createdAt: analysis.createdAt.toISOString(),
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <DetailBreadcrumb ticker={analysis.ticker} />

      {/* Banner, report shell, deterministic checks and analyst panel — one client body, so
          every card reads the same price (live, else the price saved with the analysis). A
          row without a complete valuation block gets the Markdown fallback only. */}
      <AnalysisDetailBody
        analysis={savedRow}
        analysisId={analysis.id}
        ticker={analysis.ticker}
        companyName={analysis.companyName}
        reportDate={formattedDate}
        markdown={markdown}
        result={valuationMeta}
        mosPercent={analysis.mosPercent}
        priceAtAnalysis={analysis.priceAtAnalysis ?? null}
        priceCurrency={analysis.priceCurrency ?? null}
        groundingExtract={groundingExtract}
        updateNotesMd={analysis.updateNotesMd ?? null}
        position={position}
        initialCritiques={{
          skeptic: analysis.reviewMd,
          optimist: analysis.optimistCritiqueMd,
          quality: analysis.qualityCritiqueMd,
        }}
        initialBlind={{
          skeptic: analysis.reviewBlindJson,
          optimist: analysis.optimistBlindJson,
          quality: analysis.qualityBlindJson,
        }}
        initialResult={{
          skeptic: analysis.reviewResultJson,
          optimist: analysis.optimistResultJson,
          quality: analysis.qualityResultJson,
        }}
        initialFinal={{
          skeptic: tripleOrNull(analysis.reviewFairValueBull, analysis.reviewFairValueBase, analysis.reviewFairValueBear),
          optimist: tripleOrNull(analysis.optimistFairValueBull, analysis.optimistFairValueBase, analysis.optimistFairValueBear),
          quality: tripleOrNull(analysis.qualityFairValueBull, analysis.qualityFairValueBase, analysis.qualityFairValueBear),
        }}
      />

      <DetailFooterActions ticker={analysis.ticker} />
    </main>
  );
}
