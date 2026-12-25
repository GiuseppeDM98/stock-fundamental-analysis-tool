"use client";

import type { DeepValueResult } from "./types";
import { useLanguage } from "@/context/language-context";
import { formatEstimate } from "@/lib/format-estimate";
import { comparablePrice, currencyMismatch } from "@/lib/report/latest-analysis";
import type { ValuationRead } from "@/lib/report/valuation-read";
import { VERDICT_BADGE, type Verdict } from "@/lib/report/verdict";
import MethodBadges from "./method-badges";
import { ReliabilityBadge } from "./reliability-badge";
import FairValueCards from "./fair-value-cards";
import RecapTable from "./recap-table";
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
};

export type VerdictLabels = {
  verdict: Record<Verdict, string>;
  // After the distance: "below buy target (analysis)", "above buy target (consensus)"…
  below: string;
  above: string;
  // Said between the verdict and the distance when the price is not a live quote; null on a live one.
  priceNote: string | null;
};

// Full "equity research PDF" report layout — masthead, method/sector badges,
// fair-value cards, the AI's Markdown body, the recap table, and a disclaimer
// footer. Used identically by the live streaming panel (once analysis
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
}: Props) {
  const { locale } = useLanguage();
  // The cards and the recap weigh the price against the REPORT's values (the result block),
  // never the consensus the read may be measured on.
  const weighablePrice = comparablePrice(currentPrice, priceCurrency, result);
  const isCurrencyMismatch = currencyMismatch(currentPrice, priceCurrency, result);
  const verdict = verdictLabels ? (read?.verdict ?? null) : null;
  const distance = read?.distanceToBuyPct ?? null;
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
        <MethodBadges sector={result.sector} method={result.method} />
        {verdict && verdictLabels && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {/* In print the verdict keeps its word and loses its colour. */}
            <span
              className={`rounded-sm px-1.5 py-0.5 text-[10px] font-semibold print:border print:border-slate-300 print:bg-transparent print:text-slate-700 ${VERDICT_BADGE[verdict]}`}
            >
              {verdictLabels.verdict[verdict]}
            </span>
            <ReliabilityBadge reliability={read?.reliability ?? null} />
            {/* Before the distance: after it, it would read as the name of the buy target. */}
            {verdictLabels.priceNote && <span className="text-[10px] text-slate-500">{verdictLabels.priceNote}</span>}
            {distance != null && (
              <span className="text-slate-400">
                {Math.abs(distance).toFixed(1)}% {distance <= 0 ? verdictLabels.below : verdictLabels.above}
                {/* The price the distance is measured on: with a lens it is the consensus's,
                    which no card of the report shows. */}
                {read && `: ${read.analysis.currency}\u00a0${formatEstimate(read.buyTarget.base, locale)}`}
              </span>
            )}
          </p>
        )}
      </div>

      <FairValueCards
        result={result}
        currentPrice={weighablePrice}
        mosPercent={mosPercent}
        scenarioLabels={{ bull: labels.bullLabel, base: labels.baseLabel, bear: labels.bearLabel }}
        fvShort={labels.fvShort}
        samplesRange={read?.samplesRange}
      />

      <div className="card break-inside-avoid print:border print:border-slate-300 print:bg-white print:shadow-none">
        <ReportBody markdown={markdown} />
      </div>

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
      {isCurrencyMismatch && (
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
