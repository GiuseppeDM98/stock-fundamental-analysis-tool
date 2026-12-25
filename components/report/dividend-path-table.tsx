"use client";

// The projected dividend of each scenario with, under it, what pays it: the earnings (or the
// free cash flow) per share the same scenario declares for that year. Drawn only on an analysis
// that declares them; the chart above it stays the picture of the path. Three figures, as every
// estimate per share.
import { useLanguage } from "@/context/language-context";
import { formatEstimate } from "@/lib/format-estimate";
import type { DividendPath, DividendPathYear } from "@/components/report/types";

const SCENARIOS = ["bear", "base", "bull"] as const;

export function DividendPathTable({ path, coverKind, currency }: { path: DividendPathYear[]; coverKind: DividendPath["coverKind"]; currency: string }) {
  const { t, locale } = useLanguage();
  const labels = { bear: t("bearLabel"), base: t("baseLabel"), bull: t("bullLabel") };
  const coverText = (value: number) => {
    const figure = formatEstimate(value, locale);
    // Declared without saying which of the two it is: the figure alone.
    if (!coverKind) return figure;
    return t(coverKind === "eps" ? "dividendCoverEps" : "dividendCoverFcf").replace("{value}", figure);
  };
  return (
    <table className="w-full text-xs tabular-nums print:break-inside-avoid" data-testid="dividend-path-table">
      <caption className="pb-1 text-left text-xs text-muted print:text-slate-600">
        {t("dividendPathTableTitle")} ({currency})
      </caption>
      <thead>
        <tr className="text-muted print:text-slate-600">
          <th scope="col" className="py-0.5 pr-2 text-left font-normal">
            {t("dividendChartYear")}
          </th>
          {SCENARIOS.map((s) => (
            <th key={s} scope="col" className="py-0.5 pl-2 text-right font-normal">
              {labels[s]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {path.map((y) => (
          <tr key={y.year} className="border-t border-slate-800/60 align-top print:border-slate-300">
            <th scope="row" className="py-1 pr-2 text-left font-normal text-slate-300 print:text-slate-700">
              {y.year}
            </th>
            {SCENARIOS.map((s) => (
              <td key={s} className="py-1 pl-2 text-right text-slate-200 print:text-slate-800">
                {formatEstimate(y[s], locale)}
                {y.cover && <span className="block text-muted print:text-slate-600">{coverText(y.cover[s])}</span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
