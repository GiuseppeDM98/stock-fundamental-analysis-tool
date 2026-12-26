"use client";

import type { DeepValueResult } from "./types";
import { useLanguage } from "@/context/language-context";
import { formatBarePrice } from "@/lib/format";
import { formatEstimate, formatEstimateRange } from "@/lib/format-estimate";
import { grossUpToIntrinsic } from "@/lib/report/valuation";
import { UNIT_KEY } from "@/components/report/grounding-preview";

type Props = {
  result: DeepValueResult;
  currentPrice?: number | null;
  mosPercent?: number;
  title: string;
  currentPriceLabel: string;
  bearLabel: string;
  baseLabel: string;
  bullLabel: string;
  scenarioHeader: string;
  vsPriceHeader: string;
  buyTargetHeader: string;
  fairValueHeader: string;
  fvShort: string;
  // The run's valuations, lowest and highest intrinsic base: beside the base row's FV only.
  samplesRange?: { low: number; high: number } | null;
};

/** The capital a bank's or an insurer's scenario adds to its multiple, and how much of the value
 *  per share it is: declared by the valuation and verified by nothing, so the reader gets its
 *  weight. Null when no scenario adds any. */
function ExcessCapitalLine({ result, labels }: { result: DeepValueResult; labels: Record<"bear" | "base" | "bull", string> }) {
  const { t, locale } = useLanguage();
  const parts = (["bear", "base", "bull"] as const).flatMap((scenario) => {
    const bridge = result[scenario].bridge;
    if (!bridge?.excessCapital) return [];
    // In billions a buffer is a few hundredths: one decimal would print it as 0.
    const amount = bridge.excessCapital.toLocaleString(locale, { maximumFractionDigits: bridge.excessCapital < 10 ? 2 : 1 });
    const value = bridge.intrinsicPerShare * bridge.shares;
    const share = value > 0 ? (bridge.excessCapital / value).toLocaleString(locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "—";
    return [t("bridgeExcessCapitalPart").replace("{scenario}", labels[scenario]).replace("{amount}", amount).replace("{share}", share)];
  });
  if (parts.length === 0) return null;
  const unit = [result.currency, result.units && t(UNIT_KEY[result.units])].filter(Boolean).join(" ");
  return (
    <p className="mt-3 text-xs text-muted print:text-slate-600" data-testid="excess-capital">
      <span className="font-medium text-slate-300 print:text-slate-800">{t("bridgeExcessCapital")}</span> ({unit}): {parts.join(" · ")}. {t("bridgeExcessCapitalNote")}
    </p>
  );
}

// Recap table — quick at-a-glance summary of all three scenarios vs. the live
// price. Shared between the live panel and the saved-analysis detail page
// (previously duplicated in both). Uses the `.rtable` responsive utility
// (defined in globals.css) to collapse into label/value cards below 640px.
export default function RecapTable({
  result,
  currentPrice,
  mosPercent = 0,
  title,
  currentPriceLabel,
  bearLabel,
  baseLabel,
  bullLabel,
  scenarioHeader,
  vsPriceHeader,
  buyTargetHeader,
  fairValueHeader,
  fvShort,
  samplesRange,
}: Props) {
  const { locale } = useLanguage();
  // Upside vs. the live price, computed deterministically from the displayed value.
  // The AI's JSON `upside` field is unreliable (it sometimes returns the ratio unscaled,
  // e.g. 1.4 instead of 143), so we recompute. null when there's no price to compare to.
  const computeUpside = (value: number): number | null =>
    currentPrice != null && currentPrice > 0 ? ((value - currentPrice) / currentPrice) * 100 : null;

  // Intrinsic fair value = the buy target grossed back up by the MoS (stored values are buy targets).
  // null when MoS = 0 (then the displayed value already IS the fair value).
  const intrinsicOf = (buyTarget: number): number | null =>
    mosPercent > 0 ? grossUpToIntrinsic(buyTarget, mosPercent / 100) : null;

  const valueColumnLabel = `${result.currency} ${mosPercent > 0 ? `${buyTargetHeader} (-${mosPercent}%)` : fairValueHeader}`;

  const rows: { label: string; value: number | null; intrinsic?: number | null; upside: number | null; highlight?: "base"; isPrice?: true }[] = [
    ...(currentPrice != null ? [{ label: currentPriceLabel, value: currentPrice, upside: null as null, isPrice: true as const }] : []),
    { label: bearLabel, value: result.bear.fairValue, intrinsic: intrinsicOf(result.bear.fairValue), upside: computeUpside(result.bear.fairValue) },
    { label: baseLabel, value: result.base.fairValue, intrinsic: intrinsicOf(result.base.fairValue), upside: computeUpside(result.base.fairValue), highlight: "base" as const },
    { label: bullLabel, value: result.bull.fairValue, intrinsic: intrinsicOf(result.bull.fairValue), upside: computeUpside(result.bull.fairValue) },
  ];

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/50 p-5 print:border-slate-300 print:bg-transparent break-inside-avoid">
      <h3 className="mb-3 text-sm font-semibold text-slate-200 print:text-slate-900">{title}</h3>
      <table className="rtable w-full text-xs sm:text-sm">
        <thead>
          <tr className="border-b border-slate-700/60 print:border-slate-300">
            <th className="pb-2 pr-2 text-left font-medium text-slate-400 sm:pr-4 print:text-slate-600">{scenarioHeader}</th>
            <th className="pb-2 text-right font-medium text-slate-400 print:text-slate-600">{valueColumnLabel}</th>
            <th className="pb-2 pl-2 text-right font-medium text-slate-400 sm:pl-4 print:text-slate-600">{vsPriceHeader}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isBase = row.highlight === "base";
            const isCurrentPrice = row.upside === null;
            const range = isBase && samplesRange ? formatEstimateRange(samplesRange.low, samplesRange.high, locale) : null;
            return (
              <tr
                key={row.label}
                className={`border-b border-slate-700/30 last:border-0 print:border-slate-200 ${
                  isBase ? "ring-1 ring-inset ring-violet-500/30 rounded-sm" : ""
                }`}
              >
                <td
                  className={`rcell-block py-2.5 pr-2 font-medium sm:pr-4 ${
                    isCurrentPrice
                      ? "text-slate-400 print:text-slate-600"
                      : isBase
                        ? "text-violet-300 print:text-violet-700"
                        : "text-slate-300 print:text-slate-800"
                  }`}
                >
                  {row.label}
                </td>
                <td className="py-2.5 text-right text-slate-200 print:text-slate-900" data-label={valueColumnLabel}>
                  {/* The price is a fact, in its own format; the scenarios are estimates. */}
                  {row.value == null ? "—" : row.isPrice ? formatBarePrice(row.value) : formatEstimate(row.value, locale)}
                  {(row.intrinsic != null || range) && (
                    <span className="block text-xs font-normal text-slate-500 print:text-slate-600">
                      {[row.intrinsic != null && `${fvShort} ${formatEstimate(row.intrinsic, locale)}`, range && `(${range})`].filter(Boolean).join(" ")}
                    </span>
                  )}
                </td>
                <td className="py-2.5 pl-2 text-right sm:pl-4" data-label={vsPriceHeader}>
                  {row.upside != null ? (
                    <span
                      className={`font-semibold ${
                        row.upside >= 0 ? "text-emerald-400 print:text-emerald-700" : "text-red-400 print:text-red-700"
                      }`}
                    >
                      {row.upside >= 0 ? "+" : ""}
                      {row.upside.toFixed(1)}%
                    </span>
                  ) : (
                    <span className="text-slate-500 print:text-slate-500">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ExcessCapitalLine result={result} labels={{ bear: bearLabel, base: baseLabel, bull: bullLabel }} />
    </div>
  );
}
