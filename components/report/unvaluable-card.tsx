"use client";

// «I cannot value it»: what a report shows in place of the value cards, the recap table and the
// verdict when the code did not accept the run's valuation as a price to buy at. The reasons,
// each with its measure, then what was tried, said to be attempts: no buy price, no upside.
import { DATA_GAP_KEY, UNVALUABLE_REASON_KEY } from "@/components/report/unvaluable-badge";
import type { DeepValueResult } from "@/components/report/types";
import { useLanguage } from "@/context/language-context";
import { formatEstimate, formatEstimateRange } from "@/lib/format-estimate";
import { methodsDistance, METHODS_FAR, SAMPLES_DISAGREE, type UnvaluableReason } from "@/lib/report/valuability";
import type { UnvaluableRead } from "@/lib/report/valuation-read";
import { samplesSpread } from "@/lib/report/valuation-samples";

/** A whole percent, but never the threshold itself for a measure that passed it: «more than
 *  50% apart · 50%» would contradict itself. */
function percentOver(fraction: number, threshold: number, locale: string): string {
  const figure = Math.max(Math.round(fraction * 100), Math.round(threshold * 100) + 1);
  return locale.startsWith("it") ? `${figure}\u00a0%` : `${figure}%`;
}

export function UnvaluableCard({ read, result }: { read: UnvaluableRead; result: DeepValueResult }) {
  const { t, locale } = useLanguage();
  const base = result.base.intrinsic ?? result.base.fairValue;
  const cross = result.crossCheck;
  const amount = (value: number) => `${result.currency}\u00a0${formatEstimate(value, locale)}`;

  const measureOf = (reason: UnvaluableReason): string | null => {
    if (reason === "data_insufficient") {
      // The saved gap covers the share count too, and the row does not say which of the two it was.
      return result.run?.dataGaps?.map((gap) => t(gap === "rows_missing" ? "dataGapRowsOrSharesMissing" : DATA_GAP_KEY[gap])).join(", ") || null;
    }
    if (reason === "value_not_positive") return amount(base);
    if (reason === "samples_disagree") {
      const spread = samplesSpread(result.run?.samples ?? []);
      return spread == null ? null : percentOver(spread, SAMPLES_DISAGREE, locale);
    }
    const distance = methodsDistance(base, cross?.intrinsicPerShare ?? null);
    return distance == null ? null : percentOver(distance, METHODS_FAR, locale);
  };

  // Replacers as functions: a method is model text, and a "$&" in it would be a pattern.
  const tried = [
    t("unvaluablePrimary").replace("{method}", () => result.method).replace("{value}", () => amount(base)),
    cross ? t("unvaluableCross").replace("{method}", () => cross.method).replace("{value}", () => amount(cross.intrinsicPerShare)) : null,
    read.samplesRange
      ? t("unvaluableSamples")
          .replace("{count}", String(read.samplesRange.count))
          .replace("{range}", () => `${result.currency}\u00a0${formatEstimateRange(read.samplesRange!.low, read.samplesRange!.high, locale)}`)
      : null,
  ].filter((line) => line != null);

  return (
    <div
      data-testid="unvaluable-card"
      className="space-y-3 rounded-xl border border-slate-700/60 bg-slate-800/50 p-4 text-sm text-slate-300 print:break-inside-avoid print:border-slate-300 print:bg-transparent print:text-slate-700"
    >
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-100 print:text-slate-900">{t("unvaluableTitle")}</h2>
        <ul className="mt-1 space-y-0.5">
          {read.reasons.map((reason) => {
            const measure = measureOf(reason);
            return (
              <li key={reason}>
                {t(UNVALUABLE_REASON_KEY[reason])}
                {measure && <span className="tabular-nums"> · {measure}</span>}
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted print:text-slate-600">{t("unvaluableTried")}</h3>
        <ul className="mt-1 space-y-0.5 tabular-nums">
          {tried.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-1.5 text-xs text-muted print:text-slate-600">{t("unvaluableNotAPrice")}</p>
      </div>
    </div>
  );
}
