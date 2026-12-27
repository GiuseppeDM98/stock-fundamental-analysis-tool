"use client";

// How far the verdict beside it can be trusted, as an outlined grey badge: never the
// verdict's colours, and outlined because «over fair value» is a filled grey one. The
// reasons are in the title; a phone has no hover, and reads them on the analysis page
// (MarginReliabilityCard). Translates by itself, like ValuationChecksCard.
import { useLanguage } from "@/context/language-context";
import type { Translations } from "@/lib/i18n/translations";
import type { Reliability, ReliabilityLevel, ReliabilityReason } from "@/lib/report/valuation-read";

export const LEVEL_KEY: Record<ReliabilityLevel, keyof Translations> = { low: "levelLow", medium: "levelMedium", high: "levelHigh" };

export const RELIABILITY_REASON_KEY: Record<ReliabilityReason, keyof Translations> = {
  samples_spread: "reliabilityReasonSamplesSpread",
  methods_differ: "reliabilityReasonMethodsDiffer",
  cross_check_far: "reliabilityReasonCrossCheckFar",
  lens_outside: "reliabilityReasonLensOutside",
  gate_failed: "reliabilityReasonGateFailed",
  weak_signal: "reliabilityReasonWeakSignal",
  data_weak: "reliabilityReasonDataWeak",
};

export function ReliabilityBadge({ reliability }: { reliability: Reliability | null }) {
  const { t } = useLanguage();
  if (!reliability) return null;
  const reasons = reliability.reasons.map((reason) => t(RELIABILITY_REASON_KEY[reason]));
  return (
    <span
      className="whitespace-nowrap rounded-sm border border-slate-600/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 print:border-slate-300 print:text-slate-700"
      title={reasons.length ? reasons.join(" · ") : t("reliabilityNoReasons")}
    >
      {t("reliabilityBadge").replace("{level}", t(LEVEL_KEY[reliability.level]))}
    </span>
  );
}
