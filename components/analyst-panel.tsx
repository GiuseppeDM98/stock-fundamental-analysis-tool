"use client";

// Analyst panel for the saved-analysis detail page.
//
// After an analysis is saved, the user can run up to three independent second-opinion
// passes over it — a skeptic (red-team), an optimist (bull case) and a quality lens —
// each from /api/ai/deep-value/verify with its `angle`, in three requests (the blind
// commitment, the critique, then the final numbers) that the server writes to the row as each
// ends (components/use-lens-run.ts; two requests since 2026-10-27, three since 2026-11-20). Each
// pass writes a critique and answers it with its own bull/base/bear valuation.
// Their values are shown beside the analysis's own on every list, as a range; none enters the
// verdict.
//
// Each analyst is on-demand (its own button) — never auto-run: each is three Opus requests with
// web search that cost real tokens and take minutes (510 s for the Skeptic on 2026-10-29).
import { useEffect, useMemo, useState, useRef } from "react";
import { lensPhaseNumber, useLensRun, type LensRunState } from "@/components/use-lens-run";
import { useLanguage } from "@/context/language-context";
import { APP_TO_AI_LANGUAGE } from "@/lib/i18n/translations";
import {
  stripJsonBlock,
  stripTrailingOpenJsonFence,
  hasDeclaredIntrinsic,
  hasFullTriple,
  readSavedResult,
} from "@/lib/report/parse-deep-value-json";
import ReportBody from "@/components/report/report-body";
import AnalystBlindCard from "@/components/report/analyst-blind-card";
import AnalystFinalCard from "@/components/report/analyst-final-card";
import { AiSettingsControl } from "@/components/ai-settings-control";
import { fetchAiSettings } from "@/lib/ai-settings-client";
import { DEFAULT_AI_SETTINGS, type AiSettings } from "@/types/ai-settings";
import type { AnalystAngle, SavedAnalysis } from "@/types/analysis";
import type { LensPhase } from "@/types/ai-run";
import { ANALYST_COLUMNS } from "@/lib/report/consensus";
import { lensPhaseOf } from "@/lib/report/lens-progress";
import { ANALYST_ANGLES } from "@/types/analysis";
import type { AnalystResult } from "@/components/report/types";
import { savedIntrinsicTriple, type Triple } from "@/lib/report/valuation";
import type { GroundedFinancials, ValuationProfile } from "@/types/grounding";
import type { UpdateFacts } from "@/lib/report/update-facts";
import { checkValuationBridges, LENS_REPAIRABLE_GATES, lensUndeclaredGates, withDeclaredKillPrice, type GateCode } from "@/lib/grounding/postcheck";
import { sameCurrency } from "@/lib/grounding/currency";

// The final-JSON gates AnalystFinalCard shows, where the lens declares what they read
// (lensUndeclaredGates): its own consistency, and the profile's method on a bank or an insurer.
const FINAL_CARD_GATES: GateCode[] = [
  "kill_price",
  "scenario_order",
  "probabilities",
  "cross_check",
  "method_distinct",
  "horizon_consistent",
  "bear_breaks_price",
  "cost_of_capital",
  "fixed_inputs",
  "lever_basis",
  "method_by_profile",
  "justified_ptbv",
];

/** The three values of a lens's JSON on the scale its card compares: intrinsic since 2026-12-25,
 *  the buy prices on a lens whose numbers were saved before. */
function cardTriple(result: AnalystResult, onIntrinsicScale: boolean, mosPercent: number): Triple {
  if (onIntrinsicScale) return savedIntrinsicTriple(result, mosPercent / 100);
  return { bear: result.bear.fairValue, base: result.base.fairValue, bull: result.bull.fairValue };
}

/** A persisted *BlindJson or *ResultJson back into a full result, or null — a malformed or
 *  partial blob is treated as absent, never as numbers to show. The blind one was cast
 *  unchecked until 2026-10-29, and a stored commitment missing a scenario crashed the
 *  blind card on reload. */
function parseStoredResult(raw: string | null): AnalystResult | null {
  const parsed = readSavedResult(raw);
  return hasFullTriple(parsed) ? parsed : null;
}

type PanelProps = {
  analysisId: string;
  ticker: string;
  // Margin of safety of the saved analysis. The route writes every lens's buy prices with it,
  // so they compare; here it feeds the gates and the scale of the blind card.
  mosPercent: number;
  // Existing critique per lens, if this analysis already has one (keyed by angle).
  initialCritiques: Partial<Record<AnalystAngle, string | null>>;
  // Blind-first commitment persisted per lens — JSON.stringify'd DeepValueResult, null
  // until a run completes Phase 1. Undefined entries (lenses saved before blind-first, or
  // without a dataset before 2026-11-09) render no blind card for that lens.
  initialBlind: Partial<Record<AnalystAngle, string | null>>;
  // Each lens's FINAL (post-reconciliation) buy-target triple from its *FairValue*
  // columns: the drift column's fallback for a row saved before *ResultJson existed (a
  // fresh run, or a row with *ResultJson, reads the final JSON instead).
  initialFinal: Partial<Record<AnalystAngle, Triple | null>>;
  // Each lens's FINAL JSON as persisted (*ResultJson, JSON.stringify'd) — kill price,
  // revisions[] and the gates after a reload. null on rows saved before the column existed.
  initialResult: Partial<Record<AnalystAngle, string | null>>;
  // The analysis's dataset for the dataset gates; null (an analysis saved without one, or a
  // stored extract that no longer validates) → those gates read "no dataset".
  groundingExtract: GroundedFinancials | null;
  // The facts of the web update's notes, the fixed inputs of every lens's cost of capital.
  updateFacts: UpdateFacts | null;
  // The profile the analysis was made under (run.profile), null on one saved before profiles: it
  // says which gates mean something, and whether the rule bound the lens.
  profile: ValuationProfile | null;
  // The analysis's own currency: a lens that answered in another is not compared with it.
  analysisCurrency: string | null;
  // The row as the panel re-read it after a lens: the page's range of the lenses follows it.
  onRow?: (row: SavedAnalysis) => void;
  // Whether the page read the analysis's dataset (groundingExtract != null, set by
  // AnalysisDetailBody). Since 2026-11-09 a lens runs only blind-first on one: without it Run
  // is disabled, the model selector is hidden, and the saved lenses stay readable.
  hasDataset: boolean;
  // The page's one price (AnalysisDetailBody): null while it loads or when none exists.
  currentPrice: number | null;
  currency: string;
  priceSource: "live" | "analysis";
};

export default function AnalystPanel({
  analysisId,
  ticker,
  mosPercent,
  initialCritiques,
  initialBlind,
  initialFinal,
  initialResult,
  groundingExtract,
  updateFacts,
  profile,
  analysisCurrency,
  onRow,
  hasDataset,
  currentPrice,
  currency,
  priceSource,
}: PanelProps) {
  const { t } = useLanguage();
  // The app's default until fetchAiSettings answers (and if it fails); no floor of its own
  // since 2026-11-20: a lens runs at the user's default, which the catalog caps at `high`.
  const [aiSettings, setAiSettings] = useState<AiSettings>(DEFAULT_AI_SETTINGS);

  // Shared across all three lenses (not per-lens) — loaded once from the user's global
  // default, overridable here before running whichever lens the user clicks next.
  useEffect(() => {
    fetchAiSettings()
      .then(setAiSettings)
      .catch(() => {
        // Keep the initial settings — non-fatal, review still works.
      });
  }, []);

  // Two lenses that end together: the page keeps the read that started last, or the older
  // answer, arriving second, would drop a lens from the range until a reload.
  const lastRowOrder = useRef(0);
  const passRow = (row: SavedAnalysis, order: number) => {
    if (order < lastRowOrder.current) return;
    lastRowOrder.current = order;
    onRow?.(row);
  };

  const angleLabel = (angle: AnalystAngle) =>
    angle === "skeptic" ? t("analystSkeptic") : angle === "optimist" ? t("analystOptimist") : t("analystQuality");
  const angleDesc = (angle: AnalystAngle) =>
    angle === "skeptic" ? t("analystSkepticDesc") : angle === "optimist" ? t("analystOptimistDesc") : t("analystQualityDesc");

  return (
    // print-report: the critiques print dark on white like the report, not on a dark panel.
    <div className="print-report mt-6 rounded-xl border border-violet-500/20 bg-violet-500/5 p-5 print:break-inside-avoid">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h3 className="text-sm font-semibold text-violet-300">{t("analystPanelTitle")}</h3>
          <p className="mt-1 text-xs text-slate-400">{t("analystPanelDesc")}</p>
          {!hasDataset && <p className="mt-1 text-xs text-warning">{t("analystNeedsDataset")}</p>}
        </div>
        {/* Without a dataset nothing can run, so there is no model to pick (2026-11-09). */}
        {hasDataset && <AiSettingsControl value={aiSettings} onChange={setAiSettings} />}
      </div>

      <div className="mt-4 space-y-4">
        {ANALYST_ANGLES.map((angle) => (
          <AnalystSlot
            key={angle}
            angle={angle}
            label={angleLabel(angle)}
            description={angleDesc(angle)}
            analysisId={analysisId}
            ticker={ticker}
            mosPercent={mosPercent}
            initialCritiqueMd={initialCritiques[angle] ?? null}
            initialBlindJson={initialBlind[angle] ?? null}
            initialFinalTriple={initialFinal[angle] ?? null}
            initialResultJson={initialResult[angle] ?? null}
            groundingExtract={groundingExtract}
            updateFacts={updateFacts}
            profile={profile}
            analysisCurrency={analysisCurrency}
            onRow={passRow}
            hasDataset={hasDataset}
            currentPrice={currentPrice}
            currency={currency}
            priceSource={priceSource}
            aiSettings={aiSettings}
          />
        ))}
      </div>
    </div>
  );
}

type SlotProps = {
  angle: AnalystAngle;
  label: string;
  description: string;
  analysisId: string;
  ticker: string;
  mosPercent: number;
  initialCritiqueMd: string | null;
  initialBlindJson: string | null;
  initialFinalTriple: Triple | null;
  initialResultJson: string | null;
  groundingExtract: GroundedFinancials | null;
  updateFacts: UpdateFacts | null;
  profile: ValuationProfile | null;
  analysisCurrency: string | null;
  onRow?: (row: SavedAnalysis, order: number) => void;
  hasDataset: boolean;
  currentPrice: number | null;
  currency: string;
  priceSource: "live" | "analysis";
  aiSettings: AiSettings;
};

/** What the row holds for one lens — the server's last write, and the source after a run. */
type StoredLens = {
  critique: string | null;
  blindJson: string | null;
  resultJson: string | null;
  finalTriple: Triple | null;
};

function storedLensOf(row: SavedAnalysis, angle: AnalystAngle): StoredLens {
  const c = ANALYST_COLUMNS[angle];
  const cell = (key: string) => (row as unknown as Record<string, unknown>)[key];
  const str = (key: string) => (typeof cell(key) === "string" && cell(key) ? (cell(key) as string) : null);
  const num = (key: string) => (typeof cell(key) === "number" ? (cell(key) as number) : null);
  const bull = num(c.bull);
  const base = num(c.base);
  const bear = num(c.bear);
  return {
    critique: str(c.critique),
    blindJson: str(c.blind),
    resultJson: str(c.result),
    finalTriple: bull != null && base != null && bear != null ? { bull, base, bear } : null,
  };
}

function AnalystSlot({
  angle,
  label,
  description,
  analysisId,
  ticker,
  mosPercent,
  initialCritiqueMd,
  initialBlindJson,
  initialFinalTriple,
  initialResultJson,
  groundingExtract,
  updateFacts,
  profile,
  analysisCurrency,
  onRow,
  hasDataset,
  currentPrice,
  currency,
  priceSource,
  aiSettings,
}: SlotProps) {
  const { language: globalLanguage, t } = useLanguage();

  // The lens as the row holds it: the props at mount, the row re-read after each run.
  const [stored, setStored] = useState<StoredLens>({
    critique: initialCritiqueMd,
    blindJson: initialBlindJson,
    resultJson: initialResultJson,
    finalTriple: initialFinalTriple,
  });
  // The run started in this session: its commitment (from Phase 1's done) and its critique
  // as it streams. Once a run starts the stored values are superseded, even before the new
  // run has produced anything: otherwise a re-run would keep showing the previous run's
  // blind card until the new Phase 1 ended.
  const [hasLiveRun, setHasLiveRun] = useState(false);
  const [liveBlind, setLiveBlind] = useState<AnalystResult | null>(null);
  const [liveCritique, setLiveCritique] = useState("");
  // Whether the row has moved past `stored`: a phase ended and the row has not been read since. Only a read settles it, never a click:
  // a retry after a failed read would bring the previous run's numbers back.
  const isStoredBehind = useRef(false);
  // Where the row left the lens: complete → done; a commitment without a critique, or a
  // critique without its numbers → that request is left to run (a phase already paid is not
  // paid again); nothing → idle.
  const initialPhase = lensPhaseOf({
    critique: initialCritiqueMd,
    blindJson: initialBlindJson,
    resultJson: initialResultJson,
    hasNumbers: initialFinalTriple != null,
  });
  const initialState: LensRunState =
    initialPhase === null ? { kind: "done" } : initialPhase === "blind" ? { kind: "idle" } : { kind: "resumable", from: initialPhase };
  const lens = useLensRun(
    analysisId,
    angle,
    aiSettings,
    APP_TO_AI_LANGUAGE[globalLanguage] ?? "English",
    {
      ticker,
      onBlind: (blind) => {
        setLiveBlind(blind);
      },
      knownBlindJson: stored.blindJson,
      onPhaseDone: () => {
        isStoredBehind.current = true;
      },
      onText: (chunk) => setLiveCritique((prev) => prev + chunk),
      onRow: (row, order) => {
        isStoredBehind.current = false;
        const read = storedLensOf(row, angle);
        setStored(read);
        // A Phase 1 whose stream was lost sent no commitment: the run goes on with the row's.
        setLiveBlind(parseStoredResult(read.blindJson));
        // Nor does a Phase 2 cut on the wire: the whole critique is the row's.
        if (read.critique != null) setLiveCritique(read.critique);
        onRow?.(row, order);
      },
    },
    initialState
  );
  const { state } = lens;

  const storedBlind = useMemo(() => parseStoredResult(stored.blindJson), [stored.blindJson]);
  const blindResult: AnalystResult | null = hasLiveRun ? liveBlind : storedBlind;

  // The lens's FINAL JSON, from the row: the server writes it when Phase 3 ends, and the
  // panel re-reads the row then. Only a full triple counts.
  const finalResult: AnalystResult | null = useMemo(
    () => (hasLiveRun ? null : parseStoredResult(stored.resultJson)),
    [hasLiveRun, stored.resultJson]
  );

  // A row saved before *ResultJson existed still has its *FairValue* columns: the drift
  // column falls back to those.
  // The final numbers decide the scale: a commitment saved before intrinsic values were
  // declared may have been answered after, and compared as saved the margin would read as drift.
  const scaleSource = finalResult ?? blindResult;
  const onIntrinsicScale = scaleSource != null && hasDeclaredIntrinsic(scaleSource);
  const finalTriple: Triple | null = finalResult
    ? cardTriple(finalResult, onIntrinsicScale, mosPercent)
    : hasLiveRun
      ? null
      : stored.finalTriple;
  // A critique without its numbers is not an end state any more (2026-11-20): it is the
  // resumable "Retry phase 3", and the final column stays empty until Phase 3 writes.
  // A Phase 2 that was cut leaves what it had streamed: the row has no critique to show instead.
  // Not when it is refused: another run may own the row, and its commitment is not this critique's.
  const isCritiqueCut = state.kind === "failed" && state.retryable && state.resumeFrom === "reconcile";
  const critique = hasLiveRun ? liveCritique : (stored.critique ?? (isCritiqueCut ? liveCritique : ""));

  const revisions = finalResult?.revisions;

  // The lens's own blind bridge is exactly the artifact checkValuationBridges was built
  // to verify — recomputed client-side whenever a price is available, live or from a
  // reload; without the paste the dataset gates read "no dataset".
  const blindGates = useMemo(() => {
    if (!blindResult || currentPrice == null) return undefined;
    const postCheck = checkValuationBridges(withDeclaredKillPrice(blindResult, angle), mosPercent, currentPrice, currency, groundingExtract, updateFacts, { isLens: true, profile });
    const undeclared = lensUndeclaredGates(profile);
    return postCheck?.gates.filter((g) => !undeclared.includes(g.code));
  }, [blindResult, angle, groundingExtract, updateFacts, profile, currentPrice, currency, mosPercent]);

  // The gates of the FINAL (post-reconciliation) JSON — the blind gates above only ever see
  // the Phase-1 commitment, so a lens that dropped or changed its kill price after reading
  // the report would otherwise go unchecked. Display-only. kill_price is the
  // Skeptic's alone: one that omits the key is checked as a declared null, with its note if
  // it wrote one, instead of the gate silently disappearing.
  const finalGates = useMemo(() => {
    if (!finalResult || currentPrice == null) return undefined;
    const postCheck = checkValuationBridges(withDeclaredKillPrice(finalResult, angle), mosPercent, currentPrice, currency, groundingExtract, updateFacts, { isLens: true, profile });
    const undeclared = lensUndeclaredGates(profile);
    return postCheck?.gates.filter((g) => !undeclared.includes(g.code));
  }, [finalResult, angle, groundingExtract, updateFacts, profile, currentPrice, currency, mosPercent]);
  // Beside the Phase-1 gates: the kill price, always, and every check the lens was told to
  // repair, or broke since. Without the final line a repaired check would stay red here.
  const finalGatesToShow = finalGates?.filter(
    (g) =>
      g.code === "kill_price" ||
      (LENS_REPAIRABLE_GATES.includes(g.code) && (g.status === "fail" || blindGates?.find((b) => b.code === g.code)?.status === "fail"))
  );
  const isOtherCurrency = finalResult != null && !sameCurrency(finalResult.currency, analysisCurrency);

  /** Starts the lens from `from` — only ever from a click. */
  async function run(from: LensPhase) {
    // The route answers 400 without a dataset: the buttons are disabled, this is the backstop.
    if (!hasDataset) return;
    // A resumed run reasons from what the row already holds: keep the blind card, and for
    // the final numbers the critique too, on screen while the request runs (also after a
    // reload). When `stored` is behind the row, what this page last streamed is the newer copy.
    if (from === "blind") setLiveBlind(null);
    else if (!isStoredBehind.current) setLiveBlind(storedBlind);
    if (from !== "final") setLiveCritique("");
    else if (!isStoredBehind.current) setLiveCritique(stored.critique ?? "");
    setHasLiveRun(true);
    const end = await lens.start(from);
    if (end == null) return;
    // Done: the row (re-read by the hook) is the source of every number from here.
    if (end.kind === "done") {
      setHasLiveRun(false);
      return;
    }
    // Failed, and `stored` is the row as last known: what it holds comes back, instead of an
    // empty slot until the next reload. When it is behind, it is the previous run's: never.
    if (!isStoredBehind.current) setHasLiveRun(false);
  }

  const isRunning = state.kind === "running";
  const runButton = "tap shrink-0 rounded-lg border border-violet-500/40 px-3 py-1.5 text-xs font-medium text-violet-300 transition hover:border-violet-400 hover:bg-violet-500/10 disabled:cursor-not-allowed disabled:opacity-40 print:hidden";

  return (
    <div className={`rounded-lg border border-slate-700/60 bg-slate-900/40 p-4 ${critique ? "print:break-inside-avoid" : "print:hidden"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-slate-100">{label}</h4>
          {state.kind === "idle" && <p className="mt-0.5 text-xs text-slate-400 print:hidden">{description}</p>}
        </div>

        {(state.kind === "idle" || state.kind === "resumable") && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {state.kind === "resumable" && (
              <button onClick={() => run(state.from)} disabled={!hasDataset} title={hasDataset ? undefined : t("analystNeedsDataset")} className={runButton}>
                {t("lensRetryPhase").replace("{phase}", String(lensPhaseNumber(state.from)))}
              </button>
            )}
            <button onClick={() => run("blind")} disabled={!hasDataset} title={hasDataset ? undefined : t("analystNeedsDataset")} className={runButton}>
              {t("analystRunButton")}
            </button>
          </div>
        )}

        {isRunning && (
          <span className="flex shrink-0 items-center gap-2 text-xs text-violet-300 print:hidden">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
            {state.phase === "blind" ? t("analystPhaseBlind") : state.phase === "reconcile" ? t("analystPhaseReconcile") : t("analystPhaseFinal")}
          </span>
        )}

        {/* Also with no critique: another tab may have started the lens over meanwhile. */}
        {state.kind === "done" && (
          <button
            onClick={() => run("blind")}
            disabled={!hasDataset}
            title={hasDataset ? undefined : t("analystNeedsDataset")}
            className="tap shrink-0 rounded-lg border border-violet-500/40 px-2.5 py-1 text-xs font-medium text-violet-300 transition hover:border-violet-400 hover:bg-violet-500/10 disabled:cursor-not-allowed disabled:opacity-40 print:hidden"
          >
            {t(critique ? "analystReviewRerun" : "analystRunButton")}
          </button>
        )}
      </div>

      {state.kind === "failed" && (
        <div className="mt-3 flex flex-wrap items-center gap-3 print:hidden">
          <p className="text-sm text-red-400">{state.error}</p>
          {state.retryable && (
            <button onClick={() => run(state.resumeFrom)} disabled={!hasDataset} className={runButton}>
              {state.resumeFrom === "blind" ? t("deepValueRetry") : t("lensRetryPhase").replace("{phase}", String(lensPhaseNumber(state.resumeFrom)))}
            </button>
          )}
          <button onClick={() => run("blind")} disabled={!hasDataset} className={runButton}>
            {t("analystRunButton")}
          </button>
        </div>
      )}

      {/* The blind card appears as soon as Phase 1 ends, offsetting the wait for the rest —
          the final column fills in once Phase 3 is written, or immediately on mount from a
          persisted commitment. */}
      {blindResult && (
        <AnalystBlindCard
          blind={blindResult}
          blindTriple={cardTriple(blindResult, onIntrinsicScale, mosPercent)}
          scale={onIntrinsicScale ? "intrinsic" : "buyTarget"}
          final={finalTriple}
          finalKillPrice={finalResult ?? undefined}
          revisions={revisions}
          gates={blindGates}
          finalGates={finalGatesToShow}
          priceSource={priceSource}
        />
      )}

      {/* No blind commitment (a lens saved before every lens ran blind-first, or a degraded
          Phase 1): the final JSON is checked on its own. */}
      {!blindResult && finalResult && (
        <AnalystFinalCard
          final={finalResult}
          gates={finalGates?.filter((g) => FINAL_CARD_GATES.includes(g.code)) ?? []}
          revisions={revisions}
          priceSource={priceSource}
        />
      )}

      {isOtherCurrency && (
        <p className="mt-2 text-xs text-warning">
          {t("lensCurrencyMismatch").replace("{lens}", finalResult.currency || "?").replace("{analysis}", analysisCurrency || "?")}
        </p>
      )}

      {critique && (
        <div className="mt-3">
          {isRunning && <span className="mb-2 inline-block h-3 w-1.5 animate-pulse bg-violet-400 print:hidden" />}
          {/* A model that writes a JSON block anyway: while streaming its fence is still open. */}
          <ReportBody markdown={stripJsonBlock(isRunning ? stripTrailingOpenJsonFence(critique) : critique)} />
        </div>
      )}
    </div>
  );
}
