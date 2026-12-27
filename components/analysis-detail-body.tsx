"use client";

// The saved-analysis page body: the report shell, the open-position banner, the
// margin and reliability card, the deterministic checks card and the analyst panel, all reading ONE price resolved here
// once — the live quote when it answers, otherwise the price saved with the analysis,
// labelled as such on every surface ("Price at analysis"). Before, the recap read a live
// fetch, the banner a second one and the lenses' gates priceAtAnalysis, so two cards on
// one page could disagree about what the price was.
//
// A row without a complete valuation block (legacy, or a JSON that failed to parse) gets
// the plain Markdown fallback: no quote fetch, no margin card, no checks card, no analyst panel.
//
// One that says it cannot value the stock shows why and what was tried, its report, the checks
// and the dataset: no margin or reliability of a verdict it does not give, no dividend yields
// on a refused valuation, no lenses (they would second numbers nobody stands behind).
import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/context/language-context";
import ReportShell, { type VerdictLabels } from "@/components/report/report-shell";
import { producedByCommand } from "@/lib/report/produced-by";
import ReportBody from "@/components/report/report-body";
import { MarginReliabilityCard } from "@/components/report/margin-reliability-card";
import { ValuationChecksCard } from "@/components/report/valuation-checks-card";
import { DatasetTables } from "@/components/report/dataset-tables";
import { WebUpdateCard } from "@/components/report/web-update-card";
import { DividendOutlook } from "@/components/report/dividend-outlook";
import AnalystPanel from "@/components/analyst-panel";
import OpenPositionBanner from "@/components/open-position-banner";
import { formatLensRange, lensSide } from "@/lib/format-estimate";
import { lensSideWords } from "@/lib/i18n/lens-side";
import { sameCurrency } from "@/lib/grounding/currency";
import { requiredMethods } from "@/lib/grounding/method-rule";
import { parseUpdateFacts } from "@/lib/report/update-facts";
import { readUnvaluable, readValuation } from "@/lib/report/valuation-read";
import type { DeepValueResult } from "@/components/report/types";
import type { GroundedFinancials } from "@/types/grounding";
import type { AnalystAngle, SavedAnalysis } from "@/types/analysis";
import type { Triple } from "@/lib/report/valuation";

type PagePrice =
  | { status: "loading" }
  | { status: "ready"; value: number; currency: string; source: "live" | "analysis" }
  | { status: "none" };

// currency null: open lots in different currencies, whose average cost is in none of them, so
// neither the banner's P&L nor the dividend card's yield on cost is computed on it.
type OpenPosition = { totalShares: number; weightedAvgCost: number; currency: string | null };

type Props = {
  // The saved row, without its text blobs: what the verdict beside the method badges is
  // read from (the columns), with the reliability, the margin and the valuations' range (its
  // resultJson).
  analysis: SavedAnalysis;
  analysisId: string;
  ticker: string;
  companyName: string;
  reportDate: string;
  // The report Markdown, JSON blocks and start markers already stripped.
  markdown: string;
  // null = no complete valuation block (hasFullTriple failed on the server).
  result: DeepValueResult | null;
  mosPercent: number;
  priceAtAnalysis: number | null;
  // The currency of the quote priceAtAnalysis came from (since 2026-10-29); null on a row
  // saved before, whose price is then compared with nothing.
  priceCurrency: string | null;
  groundingExtract: GroundedFinancials | null;
  // The web update's notes of a run in four requests (since 2026-11-22); null before.
  updateNotesMd?: string | null;
  position: OpenPosition | null;
  initialCritiques: Partial<Record<AnalystAngle, string | null>>;
  initialBlind: Partial<Record<AnalystAngle, string | null>>;
  initialResult: Partial<Record<AnalystAngle, string | null>>;
  initialFinal: Partial<Record<AnalystAngle, Triple | null>>;
};

/**
 * The live quote, else the price saved with the analysis — in the currency of the quote it
 * came from, never the report's (a GBp price under a GBP report would read a hundredfold;
 * an unknown one stays "", which every gate reads as a mismatch) — else none. Never throws: a failed or price-less quote is just the fallback.
 */
async function resolvePagePrice(ticker: string, priceAtAnalysis: number | null, priceCurrency: string | null): Promise<PagePrice> {
  const fallback: PagePrice =
    priceAtAnalysis != null ? { status: "ready", value: priceAtAnalysis, currency: priceCurrency ?? "", source: "analysis" } : { status: "none" };
  try {
    const res = await fetch(`/api/quote/${encodeURIComponent(ticker)}`);
    if (!res.ok) return fallback;
    const quote = await res.json();
    // The route answers 400 for a ticker with no price; a 0 in any answer is no price either.
    if (typeof quote?.regularMarketPrice !== "number" || !Number.isFinite(quote.regularMarketPrice) || quote.regularMarketPrice <= 0) return fallback;
    const currency = typeof quote.currency === "string" ? quote.currency : "";
    return { status: "ready", value: quote.regularMarketPrice, currency, source: "live" };
  } catch {
    return fallback;
  }
}

export default function AnalysisDetailBody(props: Props) {
  const { ticker, companyName, reportDate, markdown, result, position, updateNotesMd } = props;

  if (!result) {
    return (
      <>
        {position && <PositionBanner position={position} price={{ status: "none" }} />}
        {updateNotesMd && (
          <div className="mb-4">
            <WebUpdateCard notesMd={updateNotesMd} datasetMeta={props.groundingExtract?.meta} />
          </div>
        )}
        <div className="print-report">
          <div className="card">
            <h1 className="mb-1 text-2xl font-bold text-slate-100">{companyName}</h1>
            <p className="mb-4 text-sm text-slate-500">
              <span className="font-mono text-sky-400 print:text-sky-700">{ticker}</span> · {reportDate}
            </p>
            <ReportBody markdown={markdown} />
          </div>
        </div>
      </>
    );
  }
  return <ValuationBody {...props} result={result} />;
}

function ValuationBody({
  analysis: loadedAnalysis,
  analysisId,
  ticker,
  companyName,
  reportDate,
  markdown,
  result,
  mosPercent,
  priceAtAnalysis,
  priceCurrency,
  groundingExtract,
  updateNotesMd,
  position,
  initialCritiques,
  initialBlind,
  initialResult,
  initialFinal,
}: Props & { result: DeepValueResult }) {
  const { t, locale } = useLanguage();
  const [price, setPrice] = useState<PagePrice>({ status: "loading" });
  // The row the page loaded, then the one the panel re-reads when a lens ends.
  const [analysis, setAnalysis] = useState(loadedAnalysis);

  useEffect(() => {
    let active = true;
    resolvePagePrice(ticker, priceAtAnalysis, priceCurrency).then((resolved) => {
      if (active) setPrice(resolved);
    });
    return () => {
      active = false;
    };
  }, [ticker, priceAtAnalysis, priceCurrency]);

  const ready = price.status === "ready" ? price : null;
  const updateFacts = useMemo(() => parseUpdateFacts(updateNotesMd), [updateNotesMd]);

  // The methods the profile of THIS analysis set, never the dataset's current one: it can have
  // been corrected since.
  const profile = result.run?.profile;
  const required = groundingExtract && profile ? requiredMethods(groundingExtract, profile, updateFacts?.sharesOutstanding?.value ?? null) : null;

  // The verdict of THIS analysis (not of the ticker's newest one) against the page's one
  // price; on the price saved with the analysis it still shows, and says which price it is.
  // A lens finishing here never moves the verdict: its value enters the lenses' range and the
  // reliability, on the row the panel re-reads.
  // Without a price the read still carries the margin, the valuations' range and a reliability
  // (one signal fewer), and no verdict.
  const unvaluable = readUnvaluable(analysis);
  const read = readValuation(analysis, ready ? { price: ready.value, currency: ready.currency } : null);
  // Only to keep the verdict's place in the header while the quote loads: never shown.
  const placeholderRead =
    price.status === "loading" && priceAtAnalysis != null ? readValuation(analysis, { price: priceAtAnalysis, currency: priceCurrency ?? "" }) : null;
  const verdictLabels: VerdictLabels = {
    verdict: { buy: t("verdictBuy"), watch: t("verdictWatch"), over: t("verdictOver") },
    below: t("belowBuyTargetPhrase"),
    above: t("aboveBuyTargetPhrase"),
    priceNote: ready?.source === "analysis" ? t("recapPriceAtAnalysis") : null,
    lensRange: read?.lensRange ? formatLensRange(read.lensRange, { range: t("lensRangeLabel"), single: t("lensRangeSingle") }, locale, lensSide(read.lensRange, read.intrinsic.base, lensSideWords(t), locale)) : null,
  };

  return (
    <>
      {position && <PositionBanner position={position} price={price} />}

      {updateNotesMd && (
        <div className="mb-4">
          <WebUpdateCard notesMd={updateNotesMd} datasetMeta={groundingExtract?.meta} />
        </div>
      )}

      <ReportShell
        ticker={ticker}
        companyName={companyName}
        reportDate={reportDate}
        reportTypeLabel={t("deepValueTitle")}
        markdown={markdown}
        result={result}
        currentPrice={ready?.value ?? null}
        priceCurrency={ready?.currency}
        mosPercent={mosPercent}
        read={read}
        verdictLabels={verdictLabels}
        placeholderRead={placeholderRead}
        unvaluable={unvaluable}
        producedBy={producedByCommand(loadedAnalysis.aiModel)}
        labels={{
          recapTableTitle: t("recapTableTitle"),
          recapCurrentPrice: ready?.source === "analysis" ? t("recapPriceAtAnalysis") : t("recapCurrentPrice"),
          bearLabel: t("bearLabel"),
          baseLabel: t("baseLabel"),
          bullLabel: t("bullLabel"),
          disclaimer: t("reportDisclaimer"),
          scenarioHeader: t("recapScenario"),
          vsPriceHeader: t("recapVsPrice"),
          buyTargetHeader: t("recapBuyTarget"),
          fairValueHeader: t("recapFairValue"),
          fvShort: t("fvShort"),
          recapCurrencyMismatch: t("recapCurrencyMismatch"),
        }}
      />

      {/* Once the price has settled, or the reliability would change under the reader's eyes. */}
      {read && price.status !== "loading" && (
        <div className="mt-4">
          <MarginReliabilityCard read={read} result={result} />
        </div>
      )}

      {ready && (
        <div className="mt-4">
          <ValuationChecksCard
            result={result}
            extract={groundingExtract}
            mosPercent={mosPercent}
            currentPrice={ready.value}
            currency={ready.currency}
            priceSource={ready.source}
            reportMd={markdown}
            updateNotesMd={updateNotesMd}
          />
        </div>
      )}
      {price.status === "none" && <p className="mt-4 text-sm text-muted print:break-inside-avoid">{t("valuationChecksNoPrice")}</p>}

      {/* The dividend outlook, between the valuation's readings and the raw data below: a
          dataset with a DPS above 0, or a path (or a non-payer) the model declared. A run
          that reported only zeros and declared nothing has no card. */}
      {!unvaluable && hasDividendOutlook(result, groundingExtract) && (
        <div className="mt-4">
          <DividendOutlook
            result={result}
            extract={groundingExtract}
            price={ready ? { value: ready.value, currency: ready.currency } : null}
            position={position ? { weightedAvgCost: position.weightedAvgCost, currency: position.currency } : null}
            required={required}
          />
        </div>
      )}

      {/* The numbers the analysis was grounded on, each with its source. A sibling of
          the report: `.print-report` gives it the report's light print theme (gotcha #27). */}
      {groundingExtract && (
        <div className="print-report mt-4">
          <DatasetTables extract={groundingExtract} />
        </div>
      )}

      {!unvaluable && <AnalystPanel
        analysisId={analysisId}
        ticker={ticker}
        mosPercent={mosPercent}
        initialCritiques={initialCritiques}
        initialBlind={initialBlind}
        initialResult={initialResult}
        initialFinal={initialFinal}
        groundingExtract={groundingExtract}
        updateFacts={updateFacts}
        profile={profile ?? null}
        // The column holds an ISO code alone; the result knows an analysis in pence.
        analysisCurrency={analysis.currency ?? result.currency}
        onRow={setAnalysis}
        // A lens runs blind-first on the extract this page read, the one the verify route
        // re-reads: with none (no dataset, or one that no longer validates) Run is disabled
        // instead of failing with the route's 400. Until 2026-11-09 it read the columns,
        // so an unreadable dataset left Run enabled.
        hasDataset={groundingExtract != null}
        currentPrice={ready?.value ?? null}
        currency={ready?.currency ?? result.currency}
        priceSource={ready?.source ?? "live"}
      />}
    </>
  );
}

/** Whether the saved page draws the dividend card: a DPS above 0 in the dataset, or a
 *  dividends field the model declared (null = a non-payer counts; undefined, a report saved
 *  before the field, does not). A DPS of 0 is a real year, but zeros alone say nothing. */
export function hasDividendOutlook(result: DeepValueResult, extract: GroundedFinancials | null): boolean {
  return (extract?.financials ?? []).some((f) => (f.dividendsPerShare ?? 0) > 0) || result.dividends !== undefined;
}

/** The banner with the page's price: live P&L only on a live quote in the lots' own
 *  currency — a price at analysis (or another currency) would make a P&L up. */
function PositionBanner({ position, price }: { position: OpenPosition; price: PagePrice }) {
  const livePrice =
    price.status === "ready" && price.source === "live" && sameCurrency(price.currency, position.currency) ? price.value : null;
  return (
    <div className="print:hidden">
      <OpenPositionBanner
        totalShares={position.totalShares}
        wac={position.weightedAvgCost}
        currency={position.currency}
        livePrice={livePrice}
        isPriceLoading={price.status === "loading"}
      />
    </div>
  );
}
