"use client";

// The valuation profile of a dataset, before a run is spent on it: what kind of company this
// is decides which two methods the valuation uses, so whoever previews the numbers can read
// why it was chosen and correct it. Where nobody chose it yet, it says so in amber, and so when the
// user chose one whose own rows (a bank's tangible book) the dataset was never asked for. Shown by
// every view that offers a dataset: the preview and the reuse view.
import { useEffect, useRef } from "react";

import { useLanguage } from "@/context/language-context";
import type { Translations } from "@/lib/i18n/translations";
import { VALUATION_PROFILES, type GroundingMeta, type ValuationProfile } from "@/types/grounding";

/** The reader's name of each profile, shared with the badge of a saved analysis. */
export const PROFILE_LABEL_KEY: Record<ValuationProfile, keyof Translations> = {
  operating: "profileOperating",
  financial: "profileFinancial",
  regulated: "profileRegulated",
  holding: "profileHolding",
};

type Props = {
  meta: GroundingMeta;
  // Without it the profile is text.
  onChange?: (profile: ValuationProfile) => void;
  // Why the profile's own rows are not in the dataset (profileRowsMissing).
  rowsMissing?: "unasked" | "notFound" | null;
  // Runs the web research again, which starts from the profile just chosen; without it (a paste)
  // the note stands alone.
  onRedoResearch?: () => void;
  busy?: boolean;
};

export function DatasetProfile({ meta, onChange, rowsMissing = null, onRedoResearch, busy = false }: Props) {
  const { t } = useLanguage();
  const selectRef = useRef<HTMLSelectElement>(null);
  // Disabled while the choice is saved, the select loses the focus, and Confirm goes away with
  // the note it stands in: given back to the select, or a keyboard user would start again from
  // the top of the page. A choice that saves nothing is over at the next render: left armed, it
  // took the focus from the next button pressed.
  const refocusRef = useRef(false);
  useEffect(() => {
    if (busy || !refocusRef.current) return;
    refocusRef.current = false;
    // Whoever moved on while it saved keeps the field they are in.
    if (document.activeElement === document.body) selectRef.current?.focus({ preventScroll: true });
  });

  function choose(chosen: ValuationProfile, control: HTMLElement) {
    refocusRef.current = document.activeElement === control;
    onChange?.(chosen);
  }

  const profile = meta.profile ?? "operating";
  const source = meta.profileSource ?? "default";
  return (
    <div className="flex flex-col gap-1.5 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3" data-testid="dataset-profile">
      <label className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
        <span className="text-xs text-muted">{t("datasetProfileLabel")}</span>
        {onChange ? (
          <select
            ref={selectRef}
            value={profile}
            disabled={busy}
            onChange={(e) => choose(e.target.value as ValuationProfile, e.target)}
            className="tap w-full rounded-lg border border-slate-700 bg-slate-800/60 px-2 py-2 text-sm text-slate-200 focus:border-violet-500 focus:outline-hidden disabled:opacity-50 sm:w-auto"
          >
            {VALUATION_PROFILES.map((p) => (
              <option key={p} value={p}>
                {t(PROFILE_LABEL_KEY[p])}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-slate-200">{t(PROFILE_LABEL_KEY[profile])}</span>
        )}
      </label>
      {source === "default" ? (
        <span className="flex flex-wrap items-center gap-2 text-xs text-warning">
          {t("datasetProfileConfirm")}
          {/* Picking again the profile already shown is no change for a select. */}
          {onChange && (
            <button
              onClick={(e) => choose(profile, e.currentTarget)}
              disabled={busy}
              className="tap rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-200 transition hover:border-slate-400 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("datasetProfileConfirmBtn")}
            </button>
          )}
        </span>
      ) : (
        <span className="text-xs text-muted">{source === "user" ? t("datasetProfileUserChosen") : meta.profileReason}</span>
      )}
      {rowsMissing === "notFound" && <span className="text-xs text-muted sm:basis-full">{t("datasetProfileRowsNotFound")}</span>}
      {rowsMissing === "unasked" && (
        <span className="flex flex-wrap items-center gap-2 text-xs text-warning sm:basis-full">
          {t("datasetProfileRowsMissing")}
          {onRedoResearch && (
            <button
              onClick={onRedoResearch}
              disabled={busy}
              className="tap rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-200 transition hover:border-slate-400 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("datasetRedoResearch")}
            </button>
          )}
        </span>
      )}
    </div>
  );
}

/** The meta once the user chose: the classifier's sentence no longer describes it. */
export function withChosenProfile<T extends { meta: GroundingMeta }>(extract: T, profile: ValuationProfile): T {
  return { ...extract, meta: { ...extract.meta, profile, profileSource: "user", profileReason: null } };
}
