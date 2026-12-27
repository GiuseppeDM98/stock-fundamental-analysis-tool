"use client";

import { useLanguage } from "@/context/language-context";
import { PROFILE_LABEL_KEY } from "@/components/report/dataset-profile";
import type { ValuationProfile } from "@/types/grounding";

// Sector, valuation method and, on an analysis whose methods a profile set, that profile —
// shared between the live panel and the saved-analysis detail page (previously duplicated in
// both). `producedBy` is the model of the Claude Code session that wrote the analysis through
// the /deep-value command: the saved page passes it, and the chip says who wrote the text
// (the numbers are closed by the same code either way).
export default function MethodBadges({
  sector,
  method,
  profile,
  producedBy,
}: {
  sector: string;
  method: string;
  profile?: ValuationProfile;
  producedBy?: string | null;
}) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-full bg-slate-700 px-3 py-1 text-xs font-medium text-slate-300 print:border print:border-slate-300 print:bg-transparent print:text-slate-700">
        {sector}
      </span>
      <span className="rounded-full bg-violet-900/50 px-3 py-1 text-xs font-semibold text-violet-300 print:border print:border-violet-400 print:bg-transparent print:text-violet-700">
        {method}
      </span>
      {profile && (
        <span className="rounded-full bg-slate-700 px-3 py-1 text-xs font-medium text-slate-300 print:border print:border-slate-300 print:bg-transparent print:text-slate-700">
          {t(PROFILE_LABEL_KEY[profile])}
        </span>
      )}
      {producedBy && (
        <span
          title={t("producedByCommandTitle").replace("{model}", producedBy)}
          data-testid="produced-by-command"
          className="rounded-full bg-slate-700 px-3 py-1 text-xs font-medium text-slate-300 print:border print:border-slate-300 print:bg-transparent print:text-slate-700"
        >
          {t("producedByCommand")}
        </span>
      )}
    </div>
  );
}
