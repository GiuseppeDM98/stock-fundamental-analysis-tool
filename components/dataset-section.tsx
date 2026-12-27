"use client";

// The financial dataset of a Deep Value run on /analyze, above <DeepValuePanel>. Every
// analysis starts from one (single path since 2026-11-09: the report is built on numbers
// with a source per row, never on figures the model gathers while it writes). On a ticker
// it looks for the user's dataset of the last DATASET_REUSE_MAX_AGE_DAYS days and opens on
// it ("Use this dataset", "Refresh data", "Edit the pasted data"); otherwise it offers the
// web research and the paste editor. Nothing is picked or researched for the user: a
// research run takes minutes and costs, so it starts from a click, and every dataset is
// previewed before it is used. A preview offers the same moves as the reuse view: "Refresh
// data", and "Add pasted data" on a web dataset or "Edit the pasted data" on a merged one
// (2026-11-09).
//
// A paste confirmed while a web dataset is on screen is merged with it on the server
// (POST /api/datasets, origin "merged"): the merged dataset is previewed in its turn.
//
// The web research is three requests (useResearchRun): during it the three parts show as
// rows; a failed part offers Retry, and an optional one also "Continue without" (2026-11-22).
import { useEffect, useRef, useState } from "react";

import { useLanguage } from "@/context/language-context";
import { GroundingInput } from "@/components/grounding-input";
import { DatasetProfile, withChosenProfile } from "@/components/report/dataset-profile";
import { DatasetTables } from "@/components/report/dataset-tables";
import { GroundingPreview, warningLabelKey } from "@/components/report/grounding-preview";
import { RESEARCH_PART_TYPICAL_SECONDS, useResearchRun, type ResearchRunState } from "@/components/use-research-run";
import { createMergedDataset, fetchLatestDataset, setDatasetProfile } from "@/lib/dataset-client";
import { profileRowsMissing } from "@/lib/grounding/method-rule";
import { checkCurrencyMismatch } from "@/lib/grounding/reconcile";
import { normalizeTicker } from "@/lib/ticker";
import {
  DATASET_REUSE_MAX_AGE_DAYS,
  RESEARCH_PARTS,
  type DatasetOrigin,
  type MergedDatasetResponse,
  type ResearchPart,
  type ResearchResponse,
  type StoredDataset,
} from "@/types/dataset";
import type { GroundedFinancials, GroundingBlock, ValuationProfile } from "@/types/grounding";
import type { Translations } from "@/lib/i18n/translations";

type DatasetValue = { id: string; extract: GroundedFinancials };

type Props = {
  ticker: string;
  quote: { price: number; currency: string } | null;
  value: DatasetValue | null;
  onChange: (value: DatasetValue | null) => void;
};

type Bundle = ResearchResponse | MergedDatasetResponse;

// A paste dataset by id, with the blocks "Edit the pasted data" opens on: a stored
// dataset's own blocks, or undefined for the paste just confirmed (the editor's local draft
// still holds it).
type PasteRef = { id: string; seed: GroundingBlock[] | undefined };

// `paste` on research: the paste the new web dataset is merged with once the research
// answers ("Refresh data" on a paste or merged dataset), null for a plain run; the research's
// own progress and failure are the hook's state. On a preview: the paste merged into it, or
// the one whose merge failed (`mergeError`), so "Refresh data" merges it again.
type Lookup =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "reuse"; stored: StoredDataset }
  // `failed`: the lookup itself failed — said once, then the same choices as when there is none.
  | { status: "empty"; failed: boolean }
  | { status: "research"; paste: PasteRef | null }
  | { status: "preview"; bundle: Bundle; origin: "web" | "merged"; mergeError: string | null; paste: PasteRef | null };

const PART_LABEL: Record<ResearchPart, keyof Translations> = {
  statements: "researchPartStatements",
  market: "researchPartMarket",
  estimates: "researchPartEstimates",
};

type PartRowState = "waiting" | "running" | "done" | "failed";
const PART_MARK: Record<PartRowState, string> = { waiting: "○", running: "●", done: "✓", failed: "✕" };
const PART_TEXT: Record<PartRowState, string> = {
  waiting: "text-slate-500",
  running: "text-violet-300",
  done: "text-emerald-400",
  failed: "text-amber-300",
};

function partRowState(state: ResearchRunState, part: ResearchPart): PartRowState {
  if (state.kind === "done") return "done";
  if (state.kind === "running") return state.done.includes(part) ? "done" : state.part === part ? "running" : "waiting";
  if (state.kind === "failed") {
    const index = RESEARCH_PARTS.indexOf(part);
    const failedIndex = RESEARCH_PARTS.indexOf(state.part);
    return index < failedIndex ? "done" : index === failedIndex ? "failed" : "waiting";
  }
  return "waiting";
}

const ORIGIN_LABEL: Record<DatasetOrigin, keyof Translations> = {
  paste: "datasetOriginPaste",
  web: "datasetOriginWeb",
  merged: "datasetOriginMerged",
};

/** The web dataset a new paste is merged with: the one on screen, or the web half of a
 *  merged one. Null when no web dataset is on screen — the paste is then used alone. */
function webDatasetIdOf(lookup: Lookup): string | null {
  if (lookup.status === "reuse") {
    const meta = lookup.stored.dataset.datasetMeta;
    return meta.origin === "web" ? lookup.stored.id : meta.origin === "merged" ? meta.webDatasetId : null;
  }
  if (lookup.status === "preview") {
    return lookup.origin === "web" ? lookup.bundle.datasetId : lookup.bundle.dataset.datasetMeta.webDatasetId;
  }
  return null;
}

/** The paste a refreshed research is merged with: the reused paste itself, or the paste
 *  half of a merged one (whose blocks are the paste's). */
function pasteOf(stored: StoredDataset): PasteRef | null {
  const meta = stored.dataset.datasetMeta;
  const id = meta.origin === "paste" ? stored.id : meta.origin === "merged" ? meta.pasteDatasetId : null;
  return id ? { id, seed: stored.blocks } : null;
}

/** The lookup with the profile the user chose on the dataset `id`; any other stays as it is. */
function withProfileOf(lookup: Lookup, id: string, profile: ValuationProfile): Lookup {
  if (lookup.status === "reuse" && lookup.stored.id === id) {
    return { ...lookup, stored: { ...lookup.stored, dataset: withChosenProfile(lookup.stored.dataset, profile) } };
  }
  if (lookup.status === "preview" && lookup.bundle.datasetId === id) {
    return { ...lookup, bundle: { ...lookup.bundle, dataset: withChosenProfile(lookup.bundle.dataset, profile) } };
  }
  return lookup;
}

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "");

/** The three parts of a research: done, running (with its seconds), waiting, failed; the
 *  ones still to run say how long they usually take. */
function ResearchParts({ state }: { state: ResearchRunState }) {
  const { t } = useLanguage();
  const startedAt = state.kind === "running" ? state.startedAt : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  const elapsed = startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000));
  const typical = (part: ResearchPart) =>
    t("runPhaseTypical").replace("{minutes}", String(Math.max(1, Math.round(RESEARCH_PART_TYPICAL_SECONDS[part] / 60))));
  return (
    <ol className="space-y-1.5" role="status" data-testid="research-parts">
      {RESEARCH_PARTS.map((part) => {
        const rowState = partRowState(state, part);
        return (
          <li key={part} data-part={part} data-state={rowState} className={`flex flex-wrap items-baseline gap-x-2 text-sm ${PART_TEXT[rowState]}`}>
            <span aria-hidden className="w-4 text-center">
              {PART_MARK[rowState]}
            </span>
            <span>{t(PART_LABEL[part])}</span>
            <span className="font-mono text-xs text-muted">
              {rowState === "running" ? `${elapsed} s · ${typical(part)}` : rowState === "waiting" ? typical(part) : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const SECONDARY_BTN =
  "tap rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-200 transition hover:border-slate-400 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40";
const PRIMARY_BTN =
  "tap rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40";

export function DatasetSection({ ticker, quote, value, onChange }: Props) {
  const { t, locale } = useLanguage();
  const [sectionOpen, setSectionOpen] = useState(false);
  const [lookup, setLookup] = useState<Lookup>({ status: "idle" });
  // The paste editor: closed (null), open empty ("Add pasted data", the editor's own draft)
  // or seeded with the reused dataset's blocks ("Edit the pasted data").
  const [editor, setEditor] = useState<{ seed: GroundingBlock[] | undefined } | null>(null);
  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState(false);
  // The ticker an answer arrives for is compared with this one: a research or a merge
  // started for the previous ticker never lands on the new one (its dataset is saved, and
  // offered for reuse when the user comes back to that ticker).
  const tickerRef = useRef(ticker);
  // Counts the profile corrections and the ticker changes: only the answer to the latest one
  // writes anything on screen.
  const profileTurnRef = useRef(0);
  const research = useResearchRun(ticker);

  // A different stock is a different dataset: drop the confirmed one and look again. The
  // abort and the ticker check both keep a slow answer for the previous ticker out.
  useEffect(() => {
    tickerRef.current = ticker;
    onChange(null);
    setEditor(null);
    setMergeError(null);
    setMerging(false);
    profileTurnRef.current++;
    setProfileSaving(false);
    setProfileError(false);
    setSectionOpen(false);
    setLookup({ status: "checking" });
    const controller = new AbortController();
    fetchLatestDataset(ticker, DATASET_REUSE_MAX_AGE_DAYS, controller.signal)
      .then((stored) => {
        if (controller.signal.aborted) return;
        if (stored && stored.dataset.datasetMeta.ticker === normalizeTicker(ticker)) {
          setLookup({ status: "reuse", stored });
        } else {
          setLookup({ status: "empty", failed: false });
        }
        // Open either way: there is no analysis without a dataset, so its choices are the
        // first thing to see.
        setSectionOpen(true);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setLookup({ status: "empty", failed: true });
        setSectionOpen(true);
      });
    return () => controller.abort();
    // onChange is a state setter passed fresh each render — depending only on `ticker`
    // avoids re-running this reset on every parent re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker]);

  // The profile sets the methods of the next run, which reads it from the stored row: until the
  // row has it, a dataset already confirmed is withdrawn and Generate waits.
  async function changeProfile(id: string, profile: ValuationProfile) {
    const confirmed = value?.id === id ? value : null;
    const turn = ++profileTurnRef.current;
    setProfileSaving(true);
    setProfileError(false);
    if (confirmed) onChange(null);
    let saved = true;
    try {
      await setDatasetProfile(id, profile);
    } catch {
      saved = false;
    }
    if (profileTurnRef.current !== turn) return;
    if (saved) setLookup((current) => withProfileOf(current, id, profile));
    setProfileError(!saved);
    setProfileSaving(false);
    if (confirmed) onChange(saved ? { id, extract: withChosenProfile(confirmed.extract, profile) } : confirmed);
  }

  async function runResearch(paste: PasteRef | null) {
    setProfileError(false);
    // The confirmed dataset is being replaced: no analysis runs on it in the meantime.
    onChange(null);
    setEditor(null);
    setMergeError(null);
    setLookup({ status: "research", paste });
    await finishResearch(research.start(), paste);
  }

  // Retry and "Continue without" go on with the same run, and the same paste to merge.
  async function continueResearch(action: () => Promise<ResearchResponse | null>) {
    if (lookup.status !== "research") return;
    await finishResearch(action(), lookup.paste);
  }

  // A research that closed is previewed, merged first with the paste it was refreshed from.
  // One that did not (a part failed, the ticker changed) stays on the hook's state.
  async function finishResearch(pending: Promise<ResearchResponse | null>, paste: PasteRef | null) {
    const forTicker = ticker;
    const web = await pending;
    if (!web || tickerRef.current !== forTicker) return;
    if (!paste) {
      setLookup({ status: "preview", bundle: web, origin: "web", mergeError: null, paste: null });
      return;
    }
    try {
      const merged = await createMergedDataset(forTicker, paste.id, web.datasetId);
      if (tickerRef.current === forTicker) setLookup({ status: "preview", bundle: merged, origin: "merged", mergeError: null, paste });
    } catch (err) {
      // The research succeeded and is saved: show it, and say the merge did not happen.
      if (tickerRef.current === forTicker) setLookup({ status: "preview", bundle: web, origin: "web", mergeError: errorMessage(err), paste });
    }
  }

  // The editor saved a paste dataset: with a web dataset on screen the two are merged on
  // the server and the merge is previewed; alone, the paste is the dataset (the editor's
  // own preview was the look at the numbers). The editor awaits this, so its confirm button
  // stays disabled until the merge answers.
  async function handlePasteConfirm(paste: DatasetValue) {
    const webDatasetId = webDatasetIdOf(lookup);
    if (!webDatasetId) {
      onChange(paste);
      return;
    }
    const forTicker = ticker;
    // The dataset confirmed before is being replaced by the merge, as on a research: until
    // 2026-11-09 it stayed confirmed, and Generate ran on it while the merge was previewed.
    onChange(null);
    setMerging(true);
    setMergeError(null);
    try {
      const merged = await createMergedDataset(forTicker, paste.id, webDatasetId);
      if (tickerRef.current !== forTicker) return;
      setLookup({ status: "preview", bundle: merged, origin: "merged", mergeError: null, paste: { id: paste.id, seed: undefined } });
      setEditor(null);
    } catch (err) {
      if (tickerRef.current === forTicker) setMergeError(errorMessage(err));
    } finally {
      if (tickerRef.current === forTicker) setMerging(false);
    }
  }

  const stored = lookup.status === "reuse" ? lookup.stored : null;
  const reuseWarnings = stored
    ? [...stored.warnings, ...(quote ? [checkCurrencyMismatch(stored.dataset, quote.currency)].filter((w) => w != null) : [])]
    : [];
  const researching = research.state.kind === "running";
  const failedPart = lookup.status === "research" && research.state.kind === "failed" ? research.state : null;

  const researchButton = (paste: PasteRef | null, label: keyof Translations = "datasetResearchBtn") => (
    <button onClick={() => runResearch(paste)} disabled={researching || merging} className={PRIMARY_BTN}>
      {t(label)}
    </button>
  );
  const profileErrorLine = profileError && (
    <p className="text-xs text-warning" role="alert">
      {t("datasetProfileError")}
    </p>
  );
  const addPasteButton = (
    <button onClick={() => setEditor({ seed: undefined })} disabled={researching || merging || profileSaving} className={SECONDARY_BTN}>
      {t("datasetAddPasteBtn")}
    </button>
  );

  return (
    <div className="card print:hidden" data-testid="dataset-section">
      {/* Header — the section's own collapse toggle. The "ready" badge sits inside it
          (plain span, not interactive) so gotcha #24 doesn't apply here. */}
      <div className="flex items-center justify-between gap-3">
        <button onClick={() => setSectionOpen((v) => !v)} aria-expanded={sectionOpen} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-100">{t("groundingSectionTitle")}</span>
            {value && (
              <span className="shrink-0 rounded-sm bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-success">
                ✓ {t("groundingReadyBadge")}
              </span>
            )}
          </div>
          {!sectionOpen && <p className="mt-0.5 truncate text-xs text-muted">{t("groundingSectionDesc")}</p>}
        </button>
        <button
          onClick={() => setSectionOpen((v) => !v)}
          aria-label={sectionOpen ? t("groundingCollapseSection") : t("groundingExpandSection")}
          className="tap shrink-0 rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-400 transition hover:border-slate-600 hover:text-slate-200"
        >
          <span className={`inline-block transition-transform duration-150 ${sectionOpen ? "rotate-180" : ""}`}>▾</span>
        </button>
      </div>

      {/* Hidden, not unmounted, when closed: the editor keeps its preview and results. */}
      {lookup.status !== "idle" && lookup.status !== "checking" && (
        <div className={sectionOpen ? "mt-3 space-y-3" : "hidden"}>
          <p className="text-xs text-muted">{t("groundingSectionDesc")}</p>

          {editor === null && lookup.status === "empty" && (
            <div className="space-y-3">
              {lookup.failed && <p className="text-xs text-warning">{t("datasetLookupError")}</p>}
              <div className="flex flex-wrap items-center gap-2">
                {researchButton(null)}
                {addPasteButton}
              </div>
            </div>
          )}

          {editor === null && lookup.status === "research" && research.state.kind !== "idle" && <ResearchParts state={research.state} />}

          {editor === null && failedPart && (
            <div className="space-y-3">
              <p className="text-sm text-red-400" role="alert">
                {t("researchPartFailed").replace("{part}", t(PART_LABEL[failedPart.part])).replace("{message}", failedPart.message === "not a share" ? t("notAShare") : failedPart.message || t("datasetResearchError"))}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => continueResearch(research.retry)} disabled={researching || merging} className={PRIMARY_BTN}>
                  {t("datasetRetryResearch")}
                </button>
                {failedPart.optional ? (
                  <button onClick={() => continueResearch(research.skip)} disabled={researching || merging} className={SECONDARY_BTN}>
                    {t("researchContinueWithout")}
                  </button>
                ) : (
                  addPasteButton
                )}
              </div>
            </div>
          )}

          {editor === null && stored && (
            <div className="space-y-3">
              <p className="text-sm text-slate-200">
                {t("datasetFoundPrefix")} {new Date(stored.createdAt).toLocaleDateString(locale)} ({t(ORIGIN_LABEL[stored.dataset.datasetMeta.origin])})
              </p>
              <DatasetProfile
                meta={stored.dataset.meta}
                onChange={(profile) => changeProfile(stored.id, profile)}
                rowsMissing={profileRowsMissing(stored.dataset, stored.research?.profile)}
                onRedoResearch={stored.dataset.datasetMeta.origin === "web" ? () => runResearch(null) : undefined}
                busy={profileSaving}
              />
              {profileErrorLine}
              <DatasetTables extract={stored.dataset} compact />
              {reuseWarnings.length > 0 && (
                <ul className="space-y-1">
                  {reuseWarnings.map((w, i) => (
                    <li key={i} className="text-xs text-warning">
                      ⚠ {t(warningLabelKey(w.code))}
                      {w.fiscalYear != null && ` (FY${w.fiscalYear})`}
                      {w.detail && ` — ${w.detail}`}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/60 pt-3">
                <button onClick={() => onChange({ id: stored.id, extract: stored.dataset })} disabled={value?.id === stored.id || profileSaving} className={PRIMARY_BTN}>
                  {t("datasetUseBtn")}
                </button>
                <button onClick={() => runResearch(pasteOf(stored))} disabled={profileSaving} className={SECONDARY_BTN}>
                  {t("datasetRefreshBtn")}
                </button>
                {stored.blocks.length > 0 ? (
                  <button onClick={() => setEditor({ seed: stored.blocks })} disabled={profileSaving} className={SECONDARY_BTN}>
                    {t("datasetEditPasteBtn")}
                  </button>
                ) : (
                  addPasteButton
                )}
                {value?.id === stored.id && <span className="text-xs font-medium text-success">✓ {t("groundingReadyBadge")}</span>}
              </div>
            </div>
          )}

          {editor === null && lookup.status === "preview" && (
            <div className="space-y-3">
              <p className="text-sm text-slate-200">
                {t("datasetFoundPrefix")} {new Date(lookup.bundle.dataset.datasetMeta.createdAt).toLocaleDateString(locale)} (
                {t(ORIGIN_LABEL[lookup.origin])})
              </p>
              {lookup.mergeError !== null && (
                <p className="text-xs text-warning">
                  {t("datasetSaveError")}
                  {lookup.mergeError && ` — ${lookup.mergeError}`}
                </p>
              )}
              {profileErrorLine}
              <GroundingPreview
                ticker={ticker}
                result={{ ...lookup.bundle, extract: lookup.bundle.dataset, blockResults: [], failedBlockIds: [] }}
                confirmed={value?.id === lookup.bundle.datasetId}
                onConfirm={() => onChange({ id: lookup.bundle.datasetId, extract: lookup.bundle.dataset })}
                onProfileChange={(profile) => changeProfile(lookup.bundle.datasetId, profile)}
                researchedFor={lookup.bundle.research?.profile}
                onRedoResearch={lookup.origin === "web" ? () => runResearch(lookup.paste) : undefined}
                busy={profileSaving}
              />
              {(lookup.bundle.research?.unverifiedSources.length ?? 0) > 0 && (
                <div data-testid="dataset-unverified-sources">
                  <p className="text-xs font-semibold uppercase tracking-wider text-warning">{t("datasetUnverifiedSources")}</p>
                  <ul className="mt-1 space-y-0.5">
                    {lookup.bundle.research!.unverifiedSources.map((url) => (
                      <li key={url} className="break-all text-xs text-muted">
                        {url}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => runResearch(lookup.paste)} disabled={researching || merging || profileSaving} className={SECONDARY_BTN}>
                  {t("datasetRefreshBtn")}
                </button>
                {lookup.origin === "merged" ? (
                  <button onClick={() => setEditor({ seed: lookup.paste?.seed })} disabled={researching || merging || profileSaving} className={SECONDARY_BTN}>
                    {t("datasetEditPasteBtn")}
                  </button>
                ) : (
                  addPasteButton
                )}
              </div>
            </div>
          )}

          {editor !== null && (
            <div className="space-y-2">
              <GroundingInput
                key={ticker}
                ticker={ticker}
                seedBlocks={editor.seed}
                valueId={value?.id ?? null}
                onConfirm={handlePasteConfirm}
                onInvalidate={() => onChange(null)}
              />
              {merging && <p className="text-xs text-muted">{t("savingState")}</p>}
              {mergeError !== null && (
                <p className="text-xs text-warning">
                  {t("datasetSaveError")}
                  {mergeError && ` — ${mergeError}`}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
