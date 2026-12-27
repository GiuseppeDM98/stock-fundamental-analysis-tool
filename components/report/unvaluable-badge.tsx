"use client";

// «NOT VALUABLE»: the analysis ran and its numbers are no price to buy at. It stands where the
// verdict would, outlined and grey like the reliability badge: «I cannot tell» is neither good
// news nor bad. The words of the reasons live here for every surface that names them.
import { useLanguage } from "@/context/language-context";
import type { Translations } from "@/lib/i18n/translations";
import type { BlockReason, DataGap, UnvaluableReason } from "@/lib/report/valuability";

export const UNVALUABLE_REASON_KEY: Record<UnvaluableReason, keyof Translations> = {
  data_insufficient: "unvaluableReasonDataInsufficient",
  value_not_positive: "unvaluableReasonValueNotPositive",
  samples_disagree: "unvaluableReasonSamplesDisagree",
  methods_far: "unvaluableReasonMethodsFar",
};

export const DATA_GAP_KEY: Record<DataGap, keyof Translations> = { few_years: "dataGapFewYears", rows_missing: "dataGapRowsMissing" };

export const BLOCK_REASON_KEY: Record<BlockReason, keyof Translations> = { not_a_share: "blockNotAShare", profile_unconfirmed: "blockProfileUnconfirmed" };

export function UnvaluableBadge({ reasons }: { reasons: UnvaluableReason[] }) {
  const { t } = useLanguage();
  return (
    <span
      className="whitespace-nowrap rounded-sm border border-slate-600/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 print:border-slate-300 print:text-slate-700"
      title={reasons.map((reason) => t(UNVALUABLE_REASON_KEY[reason])).join(" · ")}
    >
      {t("verdictUnvaluable")}
    </span>
  );
}

/** The badge with its reasons written out, for an open card: a phone has no hover. */
export function UnvaluableLine({ reasons }: { reasons: UnvaluableReason[] }) {
  const { t } = useLanguage();
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
      <UnvaluableBadge reasons={reasons} />
      <span>{reasons.map((reason) => t(UNVALUABLE_REASON_KEY[reason])).join(" · ")}</span>
    </p>
  );
}
