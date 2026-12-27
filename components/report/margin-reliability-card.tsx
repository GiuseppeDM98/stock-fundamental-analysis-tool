"use client";

// What the analysis's margin of safety is made of, how far its verdict can be trusted and
// the valuations it was chosen from: the three things the code computes around the model's
// numbers. It sits right above the checks card, on the saved page and on the live panel of a
// finished run. A block whose data the analysis lacks is not drawn: one saved before
// 2026-12-25 says only that the user chose its margin.
import { useLanguage } from "@/context/language-context";
import { LEVEL_KEY, RELIABILITY_REASON_KEY } from "@/components/report/reliability-badge";
import type { DataWeakness, RunFacts } from "@/components/report/types";
import { formatEstimate } from "@/lib/format-estimate";
import { methodKey } from "@/lib/grounding/method-family";
import type { Translations } from "@/lib/i18n/translations";
import type { MarginOfSafety, MosFactor, MosFactorCode } from "@/lib/report/margin-of-safety";
import type { ParsedAnalystResult } from "@/lib/report/parse-deep-value-json";
import type { ValuationRead } from "@/lib/report/valuation-read";
import { samplesSpread } from "@/lib/report/valuation-samples";

type T = (key: keyof Translations) => string;

const FACTOR_KEY: Record<MosFactorCode, keyof Translations> = {
  base: "mosFactorBase",
  scenario_width: "mosFactorScenarioWidth",
  cross_check_far: "mosFactorCrossCheckFar",
  samples_spread: "mosFactorSamplesSpread",
  small_cap: "mosFactorSmallCap",
  cyclical: "mosFactorCyclical",
  unpredictable: "mosFactorUnpredictable",
};

const DATA_WEAKNESS_KEY: Record<DataWeakness, keyof Translations> = {
  unverified_sources: "dataWeakUnverifiedSources",
  history_short: "dataWeakHistoryShort",
  check_unavailable: "dataWeakCheckUnavailable",
};

/** A fraction in percent, written as the card's title writes its own: "54%", in Italian "54 %". */
function percentText(fraction: number, digits: number, locale: string): string {
  const figure = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(fraction * 100);
  return locale.startsWith("it") ? `${figure}\u00a0%` : `${figure}%`;
}

function factorText({ code, points, value }: MosFactor, t: T, locale: string): string {
  const label = t(FACTOR_KEY[code]).replace("{value}", () => (typeof value === "number" ? percentText(value, 0, locale) : "—"));
  return `${label} ${code === "base" ? "" : "+"}${points}`;
}

/** The factors that gave points, and the ceiling when their sum passes it: without it the
 *  points listed would not add up to the margin above them. */
function factorsLine({ percent, factors }: MarginOfSafety, t: T, locale: string): string {
  const parts = factors.filter((f) => f.points > 0).map((f) => factorText(f, t, locale));
  if (factors.reduce((sum, f) => sum + f.points, 0) > percent) parts.push(t("mosStopsAt").replace("{percent}", String(percent)));
  return parts.join(" · ");
}

/** The valuations the run weighed, in one line: how many and by which method (never "P/B ×3",
 *  which reads as a multiple of 3; two spellings of one method count as one, as for the
 *  reliability above, under the first met), their lowest and highest base intrinsic value, how far
 *  apart they are, and that the one on the page is the median. Exported for its test. */
export function runSamplesLine(run: RunFacts, currency: string, t: T, locale: string): string {
  const bases = run.samples.map((s) => s.base);
  const spread = samplesSpread(run.samples);
  const uses = new Map<string, { method: string; n: number }>();
  for (const { method } of run.samples) {
    const use = uses.get(methodKey(method));
    if (use) use.n += 1;
    else uses.set(methodKey(method), { method, n: 1 });
  }
  const template = uses.size === 1 ? t("runSamplesOneMethod") : t("runSamplesMethodCount");
  // Replacers as functions: a method is model text, and a "$&" in it would be a pattern.
  const methods = [...uses.values()]
    .sort((a, b) => b.n - a.n)
    .map(({ method, n }) => template.replace("{n}", String(n)).replace("{method}", () => method || "—"));
  return t("runSamplesLine")
    .replace("{count}", String(run.samples.length))
    .replace("{low}", formatEstimate(Math.min(...bases), locale))
    .replace("{high}", formatEstimate(Math.max(...bases), locale))
    .replace("{pct}", spread == null ? "—" : percentText(spread, 1, locale))
    .replace("{currency}", () => currency)
    .replace("{methods}", () => methods.join(", "));
}

export function MarginReliabilityCard({ read, result }: { read: ValuationRead; result: ParsedAnalystResult }) {
  const { t, locale } = useLanguage();
  const { marginOfSafety, reliability } = read;
  const title = t("mosCardTitle").replace("{percent}", String(read.mosPercent));
  const judgments = marginOfSafety ? result.judgments : undefined;

  return (
    <div className="print-report" data-testid="margin-reliability">
      <div className="space-y-3 rounded-xl border border-slate-700/60 bg-slate-900/40 p-4 text-sm text-slate-300 print:break-inside-avoid">
        <div className="space-y-0.5">
          <h3 className="font-semibold text-slate-100">{marginOfSafety ? title : `${title} — ${t("mosCardUserChosen")}`}</h3>
          {marginOfSafety && <p>{factorsLine(marginOfSafety, t, locale)}</p>}
          {judgments && (
            <p className="text-xs text-muted">
              {t("judgmentsLine")
                .replace("{cyclicality}", t(LEVEL_KEY[judgments.cyclicality]))
                .replace("{predictability}", t(LEVEL_KEY[judgments.predictability]))}
            </p>
          )}
          {/* Empty when no valuation argued for both levels the majority chose. */}
          {judgments?.note && <p className="text-xs text-muted">{judgments.note}</p>}
        </div>

        {reliability && (
          <div className="space-y-0.5">
            <h3 className="font-semibold text-slate-100">{t("reliabilityLabel").replace("{level}", t(LEVEL_KEY[reliability.level]))}</h3>
            {reliability.reasons.length === 0 ? (
              <p>{t("reliabilityNoReasons")}</p>
            ) : (
              <ul className="space-y-0.5">
                {reliability.reasons.map((reason) => (
                  <li key={reason}>
                    {t(RELIABILITY_REASON_KEY[reason])}
                    {/* Thin in three ways: the reader is told which. */}
                    {reason === "data_weak" && (
                      <ul className="mt-0.5 space-y-0.5 pl-3 text-xs text-muted">
                        {result.run?.dataWeak?.map((weakness) => <li key={weakness}>{t(DATA_WEAKNESS_KEY[weakness])}</li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {result.run && result.run.samples.length >= 2 && (
          <p className="text-xs text-muted">{runSamplesLine(result.run, result.currency, t, locale)}</p>
        )}
      </div>
    </div>
  );
}
