"use client";

// The web update's notes (2026-11-22): what the valuation read beyond the dataset — results
// after its period, restatements, the cost of capital, the qualitative context — each fact
// with its source; under them the four facts the valuation and the lenses took as fixed inputs, read from the
// notes' closing json block. Shown above the report on the live panel and on the saved page, open on
// arrival and collapsible. Inside `.print-report` (gotcha 27).
//
// A closed <details> prints only its summary: Chrome hides the body through
// `::details-content`, which a rule on the children does not reach (seen in the owner's
// print preview, 2026-11-22). So the card opens itself before printing and closes again
// after, if the reader had closed it; app/print.css covers the browsers that print without
// firing `beforeprint`.
import { useEffect, useRef } from "react";
import { useLanguage } from "@/context/language-context";
import ReportBody from "@/components/report/report-body";
import { stripJsonBlock, stripTrailingOpenJsonFence } from "@/lib/report/parse-deep-value-json";
import { parseUpdateFacts, type UpdateFact, type UpdateFacts } from "@/lib/report/update-facts";
import { isPlausibleBeta, PLAUSIBLE_BETA } from "@/lib/ai/valuation-constants";
import { UNIT_KEY } from "@/components/report/grounding-preview";
import { sourceHost } from "@/types/dataset";
import type { GroundingMeta } from "@/types/grounding";

type DatasetMeta = Pick<GroundingMeta, "reportingCurrency" | "units">;

/** The host of a fact's page as a link, or as plain text when the model wrote no http(s) URL.
 *  No «verified» mark: a cited address is not a page the run opened. */
function FactSource({ source }: { source: string | null }) {
  const host = sourceHost(source);
  if (!host || !/^https?:/i.test(source!)) return source ? <span className="break-words">{source}</span> : null;
  return (
    <a href={source!} target="_blank" rel="noopener noreferrer" className="break-all underline hover:text-slate-200">
      {host}
    </a>
  );
}

/** The four facts the valuation and the lenses were given as fixed inputs, as the notes' last block states
 *  them. The net debt and the shares are on the dataset's scale, named beside the figure when
 *  the caller knows the dataset. */
function FactsList({ facts, datasetMeta }: { facts: UpdateFacts; datasetMeta?: DatasetMeta }) {
  const { t, locale } = useLanguage();
  // Below 1 a figure of a dataset in billions keeps its digits: 0.0453, not 0.05.
  const number = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: Math.abs(value) < 1 ? 4 : 2 });
  const scale = datasetMeta?.units ? ` (${t(UNIT_KEY[datasetMeta.units])})` : "";
  const money = `${datasetMeta?.reportingCurrency ? ` ${datasetMeta.reportingCurrency}` : ""}${scale}`;
  const isBetaRefused = facts.beta != null && !isPlausibleBeta(facts.beta.value);
  const items: { label: string; fact: UpdateFact | null; unit: string; note?: string | null }[] = [
    { label: t("webUpdateFactRiskFree"), fact: facts.riskFree, unit: "%" },
    { label: facts.beta?.kind === "sector" ? t("webUpdateFactBetaSector") : t("webUpdateFactBeta"), fact: facts.beta, unit: "", note: isBetaRefused ? t("webUpdateFactBetaImplausible").replace("{min}", number(PLAUSIBLE_BETA.min)).replace("{max}", number(PLAUSIBLE_BETA.max)) : null },
    { label: t("webUpdateFactNetDebt"), fact: facts.netDebt, unit: money, note: facts.netDebt?.perimeter },
    { label: t("webUpdateFactShares"), fact: facts.sharesOutstanding, unit: scale },
  ];
  return (
    <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-700/60 pt-3 sm:grid-cols-2" data-testid="web-update-facts">
      {items.map(({ label, fact, unit, note }) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-slate-400">{label}</dt>
          {fact ? (
            <dd>
              <span className="text-sm font-medium text-slate-100">
                {number(fact.value)}
                {unit}
              </span>
              {note && <span className="block text-xs text-slate-400">{note}</span>}
              <span className="block text-xs text-slate-400">
                {fact.asOf}
                {fact.asOf && fact.source && " · "}
                <FactSource source={fact.source} />
              </span>
            </dd>
          ) : (
            <dd className="text-sm text-slate-400">{t("webUpdateFactNotFound")}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}

export function WebUpdateCard({ notesMd, datasetMeta }: { notesMd: string; datasetMeta?: DatasetMeta }) {
  const { t } = useLanguage();
  const facts = parseUpdateFacts(notesMd);
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let reopened = false;
    const before = () => {
      const el = ref.current;
      if (el && !el.open) {
        el.open = true;
        reopened = true;
      }
    };
    const after = () => {
      if (reopened && ref.current) ref.current.open = false;
      reopened = false;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  return (
    <div className="print-report">
      <details ref={ref} open className="web-update card" data-testid="web-update-card">
        <summary className="cursor-pointer select-none text-xs font-semibold uppercase tracking-wider text-slate-400">{t("webUpdateTitle")}</summary>
        <div className="mt-3">
          {/* A run cut while it wrote the facts leaves their block open: never raw JSON here. */}
          <ReportBody markdown={stripTrailingOpenJsonFence(stripJsonBlock(notesMd))} />
          {facts && <FactsList facts={facts} datasetMeta={datasetMeta} />}
        </div>
      </details>
    </div>
  );
}
