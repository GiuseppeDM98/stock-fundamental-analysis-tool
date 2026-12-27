"use client";

import type { DeepValueResult } from "./types";
import { useLanguage } from "@/context/language-context";
import { formatEstimate } from "@/lib/format-estimate";
import { comparablePrice, currencyMismatch } from "@/lib/report/latest-analysis";
import type { UnvaluableRead, ValuationRead } from "@/lib/report/valuation-read";
import { VERDICT_BADGE, type Verdict } from "@/lib/report/verdict";
import MethodBadges from "./method-badges";
import { ReliabilityBadge } from "./reliability-badge";
import FairValueCards from "./fair-value-cards";
import RecapTable from "./recap-table";
import { UnvaluableCard } from "./unvaluable-card";
import ReportBody from "./report-body";

type Labels = {
  recapTableTitle: string;
  recapCurrentPrice: string;
  bearLabel: string;
  baseLabel: string;
  bullLabel: string;
  disclaimer: string;
  scenarioHeader: string;
  vsPriceHeader: string;
  buyTargetHeader: string;
  fairValueHeader: string;
  fvShort: string;
  recapCurrencyMismatch: string;
};

type Props = {
  ticker: string;
  companyName?: string;
  reportDate: string;
  reportTypeLabel: string;
  markdown: string;
  result: DeepValueResult;
  currentPrice?: number | null;
  // The price's currency. The cards and the recap weigh the price against the report's
  // values only when the two match (comparablePrice); otherwise they omit the distance and
  // say so. Required, so no caller can forget it.
  priceCurrency: string | null | undefined;
  mosPercent?: number;
  labels: Labels;
  // The saved analysis read against the page's price, and the words for it: with both, the
  // verdict, its reliability and the distance from the buy target sit beside the method
  // badges. The read alone puts the range of the run's valuations beside the base's intrinsic
  // value. Only a page
  // with a saved row has a read; the strings arrive translated, the figures are written here
  // in the page's language.
  read?: ValuationRead | null;
  verdictLabels?: VerdictLabels;
  // While the page's price loads: the same analysis read on the price saved with it. Its
  // verdict line is laid out unseen, so the range beside it stays put when the quote comes, or
  // moves by the difference when the verdict or the distance reads otherwise.
  placeholderRead?: ValuationRead | null;
  // The analysis says it cannot value the stock: its reasons and what it tried take the place
  // of the value cards, the recap and the verdict.
  unvaluable?: UnvaluableRead | null;
  // The model of the Claude Code session that wrote the analysis (the /deep-value command);
  // only the saved page knows it, the live panel runs the app's own calls.
  producedBy?: string | null;
};

export type VerdictLabels = {
  verdict: Record<Verdict, string>;
  // After the distance: "below buy target (analysis)", "above buy target (analysis)".
  below: string;
  above: string;
  // Said between the verdict and the distance when the price is not a live quote; null on a live one.
  priceNote: string | null;
  // The lenses' range, already written ("lenses 120–160 · 3"); null when none ran.
  lensRange: string | null;
};

// Full "equity research PDF" report layout — masthead, method/sector badges,
// fair-value cards, the AI's Markdown body, the recap table, and a disclaimer
// footer; one card with the reasons instead of the values on an analysis that could not value
// the stock. Used identically by the live streaming panel (once analysis
// completes) and the saved-analysis detail page, so both surfaces render the
// same report, each with the verdict of its saved row. The `.print-report` wrapper is the scoping class the
// print stylesheet (app/print.css) targets — everything inside it is what
// ends up in the "Download PDF" output; app chrome around it stays hidden.
export default function ReportShell({
  ticker,
  companyName,
  reportDate,
  reportTypeLabel,
  markdown,
  result,
  currentPrice,
  priceCurrency,
  mosPercent = 0,
  labels,
  read,
  verdictLabels,
  placeholderRead,
  unvaluable,
  producedBy,
}: Props) {
  const { locale } = useLanguage();
  // The cards and the recap weigh the price against the REPORT's values (the result block).
  const weighablePrice = comparablePrice(currentPrice, priceCurrency, result);
  const isCurrencyMismatch = currencyMismatch(currentPrice, priceCurrency, result);
  const isPlaceholder = !read?.verdict && placeholderRead?.verdict != null;
  const lineRead = isPlaceholder ? placeholderRead : read;
  const verdict = verdictLabels ? (lineRead?.verdict ?? null) : null;
  const distance = verdict ? (lineRead?.distanceToBuyPct ?? null) : null;
  // `contents` keeps the three pieces items of the line, whichever way it wraps.
  const verdictPieces = isPlaceholder ? "invisible contents" : "contents";
  // The lenses need no price: their range stays when there is no verdict to stand beside.
  const lensRange = verdictLabels?.lensRange ?? null;
  return (
    <div className="print-report space-y-4">
      {/* Masthead — letterhead-style report header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/60 pb-4 print:border-slate-300">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-100 sm:text-2xl print:text-slate-900">
            {companyName ?? ticker}
          </h1>
          <p className="font-mono text-sm text-slate-500 print:text-slate-600">{ticker}</p>
        </div>
        <div className="text-right text-xs text-slate-500 print:text-slate-600">
          <p className="font-medium uppercase tracking-wide text-slate-400 print:text-slate-500">{reportTypeLabel}</p>
          <p>{reportDate}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <MethodBadges sector={result.sector} method={result.method} profile={result.run?.profile} producedBy={producedBy} />
        {verdictLabels && (verdict || lensRange) && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className={verdictPieces} aria-hidden={isPlaceholder || undefined}>
            {/* In print the verdict keeps its word and loses its colour. */}
            {verdict && (
              <span
                className={`rounded-sm px-1.5 py-0.5 text-[10px] font-semibold print:border print:border-slate-300 print:bg-transparent print:text-slate-700 ${VERDICT_BADGE[verdict]}`}
              >
                {verdictLabels.verdict[verdict]}
              </span>
            )}
            {verdict && <ReliabilityBadge reliability={lineRead?.reliability ?? null} />}
            {/* Before the distance: after it, it would read as the name of the buy target. */}
            {verdict && verdictLabels.priceNote && <span className="text-[10px] text-slate-500">{verdictLabels.priceNote}</span>}
            {distance != null && (
              <span className="text-slate-400">
                {Math.abs(distance).toFixed(1)}% {distance <= 0 ? verdictLabels.below : verdictLabels.above}
                {/* The price the distance is measured on. */}
                {lineRead && `: ${lineRead.analysis.currency}\u00a0${formatEstimate(lineRead.buyTarget.base, locale)}`}
              </span>
            )}
            </span>
            {/* The lenses' range is before the margin of safety, the buy price above after it: the
                analysis's own value on the same scale goes first, or lenses that sit under
                the analysis would read as agreeing with it. */}
            {lensRange && read && (
              <span className="tabular-nums text-muted">
                {labels.fvShort} {read.analysis.currency ?? result.currency}{"\u00a0"}{formatEstimate(read.intrinsic.base, locale)}
              </span>
            )}
            {lensRange && <span className="tabular-nums text-muted">{lensRange}</span>}
          </p>
        )}
      </div>

      {unvaluable ? (
        <UnvaluableCard read={unvaluable} result={result} />
      ) : (
        <FairValueCards
          result={result}
          currentPrice={weighablePrice}
          mosPercent={mosPercent}
          scenarioLabels={{ bull: labels.bullLabel, base: labels.baseLabel, bear: labels.bearLabel }}
          fvShort={labels.fvShort}
          samplesRange={read?.samplesRange}
        />
      )}

      <div className="card break-inside-avoid print:border print:border-slate-300 print:bg-white print:shadow-none">
        <ReportBody markdown={markdown} />
      </div>

      {!unvaluable && (
        <RecapTable
          result={result}
          currentPrice={weighablePrice}
          mosPercent={mosPercent}
          title={labels.recapTableTitle}
          currentPriceLabel={labels.recapCurrentPrice}
          bearLabel={labels.bearLabel}
          baseLabel={labels.baseLabel}
          bullLabel={labels.bullLabel}
          scenarioHeader={labels.scenarioHeader}
          vsPriceHeader={labels.vsPriceHeader}
          buyTargetHeader={labels.buyTargetHeader}
          fairValueHeader={labels.fairValueHeader}
          fvShort={labels.fvShort}
          samplesRange={read?.samplesRange}
        />
      )}
      {!unvaluable && isCurrencyMismatch && (
        <p className="text-xs text-muted">
          {labels.recapCurrencyMismatch} ({priceCurrency || "?"} · {result.currency || "?"})
        </p>
      )}

      <p className="border-t border-slate-800/60 pt-3 text-xs text-slate-500 print:border-slate-300 print:text-slate-600">
        {labels.disclaimer}
      </p>
    </div>
  );
}
