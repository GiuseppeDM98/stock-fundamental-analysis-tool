"use client";

// Blind-vs-final drift card for a blind-first analyst lens. The lens commits to
// bull/base/bear BEFORE it sees the report (Phase 1); this renders that commitment next to
// the FINAL (post-reconciliation) triple so the drift is verifiable in the UI, not just
// claimed in the critique text. Drift is the metric that tells whether blind-first works:
// if a lens keeps converging on the report even after committing blind, the anchoring was
// never in the prompt.
import { useLanguage } from "@/context/language-context";
import { formatEstimate } from "@/lib/format-estimate";
import type { DeepValueResult } from "@/components/report/types";
import type { Triple } from "@/lib/report/valuation";
import type { Gate } from "@/lib/grounding/postcheck";
import { GATE_CODES, isGateCode } from "@/lib/grounding/gate-codes";
import { GATE_LABEL_KEY } from "@/components/report/valuation-checks-card";

export type Revision = { scenario: "bull" | "base" | "bear"; from: number; to: number; reason: string };

// The Skeptic's kill-price fields as either JSON block carries them. `killPriceNote` is the
// lens's own explanation of why it could not give a kill price (only meaningful when
// killPrice is null).
export type KillPriceFields = { killPrice?: number | null; killPriceNote?: string };

type Props = {
  // The lens's Phase-1 (blind) commitment — the full JSON so killPrice is available too.
  blind: DeepValueResult & KillPriceFields;
  // The three values of that commitment, on the same scale as `final` and `revisions`: the
  // caller picks it, or a change of scale would read as drift.
  blindTriple: Triple;
  // Which scale that is, written on the card: a lens saved before 2026-12-25 shows buy prices,
  // one run after shows intrinsic values, and the two can sit in one panel.
  scale: "intrinsic" | "buyTarget";
  // The lens's FINAL triple: from the live run or, after a reload, from *ResultJson (the
  // *FairValue* columns on a row saved before it) — same unit as `blindTriple`.
  // null until Phase 3, the final request, has written the numbers (the card renders as
  // soon as the blind commitment parses; since 2026-11-20 the critique and the numbers are
  // two requests, so a lens can rest between them with this column empty).
  final: Triple | null;
  // The FINAL JSON's kill-price fields — from the live run or, after a reload, from
  // *ResultJson; undefined until Phase 3 has written them (or on a row saved before it).
  finalKillPrice?: KillPriceFields;
  // The FINAL JSON's revisions[] — from the live run or, after a reload, from *ResultJson.
  revisions?: Revision[];
  // Optional: the blind bridge's own deterministic gates, recomputed client-side via
  // checkValuationBridges whenever a price is available (the dataset gates need the paste).
  gates?: Gate[];
  // The gates of the FINAL JSON worth a line of their own beside the blind ones: the kill
  // price, and the checks the lens was told to repair, so a repair (or a new defect) is
  // visible. Display-only.
  finalGates?: Gate[];
  // Which price the gates were checked against: "analysis" adds a line saying so.
  priceSource: "live" | "analysis";
};

const SCENARIOS = ["bull", "base", "bear"] as const;

// "1.50", the lens's own note when it declared none, or null when the key is absent.
export function formatKillPrice(fields: KillPriceFields | undefined, locale: string): string | null {
  if (!fields) return null;
  if (fields.killPrice != null) return formatEstimate(fields.killPrice, locale);
  if (fields.killPriceNote) return `— ${fields.killPriceNote}`;
  return "killPrice" in fields ? "—" : null;
}

export default function AnalystBlindCard({
  blind,
  blindTriple,
  scale,
  final,
  finalKillPrice,
  revisions,
  gates,
  finalGates,
  priceSource,
}: Props) {
  const { t, locale } = useLanguage();

  const scenarioLabel = (s: (typeof SCENARIOS)[number]) =>
    s === "bear" ? t("bearLabel") : s === "base" ? t("baseLabel") : t("bullLabel");
  const blindKill = formatKillPrice(blind, locale);
  const finalKill = formatKillPrice(finalKillPrice, locale);

  return (
    <div className="mt-3 rounded-lg border border-slate-700/60 bg-slate-950/40 p-3">
      <h5 className="text-xs font-semibold text-violet-300 print:text-violet-700">
        {t("analystBlindCardTitle")}
        <span className="font-normal text-slate-400"> · {t(scale === "intrinsic" ? "intrinsicBarLabel" : "buyTargetBarLabel")}</span>
      </h5>
      <p className="mt-1 text-[11px] text-slate-500">{t("analystBlindCardHint")}</p>

      <table className="rtable mt-2 w-full text-xs">
        <thead>
          <tr className="text-slate-400">
            <th className="pb-1 text-left font-normal">{t("analystBlindScenario")}</th>
            <th className="pb-1 text-right font-normal">{t("analystBlindPhase1")}</th>
            <th className="pb-1 text-right font-normal">{t("analystBlindFinal")}</th>
            <th className="pb-1 text-right font-normal">{t("analystBlindDrift")}</th>
          </tr>
        </thead>
        <tbody>
          {SCENARIOS.map((s) => {
            const blindValue = blindTriple[s];
            const finalValue = final?.[s] ?? null;
            const drift = finalValue != null && blindValue !== 0 ? (finalValue - blindValue) / blindValue : null;
            const driftIsWide = drift != null && Math.abs(drift) > 0.02;
            return (
              <tr key={s} className="border-t border-slate-800/80">
                <td data-label={t("analystBlindScenario")} className="rcell-block py-1 font-medium text-slate-200">
                  {scenarioLabel(s)}
                </td>
                <td data-label={t("analystBlindPhase1")} className="py-1 text-right tabular-nums text-slate-300">
                  {formatEstimate(blindValue, locale)}
                </td>
                {/* Empty ("…") until the final numbers are written: a lens left at its
                    critique offers "Retry phase 3" above the card (2026-11-20). */}
                <td data-label={t("analystBlindFinal")} className="py-1 text-right tabular-nums text-slate-300">
                  {finalValue != null ? formatEstimate(finalValue, locale) : "…"}
                </td>
                <td
                  data-label={t("analystBlindDrift")}
                  className={`py-1 text-right tabular-nums ${driftIsWide ? "text-amber-300 print:text-amber-700" : "text-slate-500"}`}
                >
                  {drift != null ? `${drift >= 0 ? "+" : ""}${(drift * 100).toFixed(1)}%` : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {(blindKill != null || finalKill != null) && (
        <p className="mt-2 text-[11px] text-slate-400">
          {t("analystBlindKillPrice")}:{" "}
          {blindKill != null && (
            <>
              {t("analystBlindPhase1")} <span className="tabular-nums text-slate-300">{blindKill}</span>
            </>
          )}
          {blindKill != null && finalKill != null && " · "}
          {finalKill != null && (
            <>
              {t("analystBlindFinal")} <span className="tabular-nums text-slate-300">{finalKill}</span>
            </>
          )}
          <span className="block text-muted">{t("analystBlindKillPriceHint")}</span>
        </p>
      )}

      {revisions != null && <RevisionList revisions={revisions} />}

      {((gates != null && gates.length > 0) || (finalGates != null && finalGates.length > 0)) && (
        <div className="mt-2 space-y-0.5 border-t border-slate-800/80 pt-2">
          {gates?.map((g) => <GateLine key={g.code} gate={g} />)}
          {finalGates?.map((g) => <GateLine key={`final-${g.code}`} gate={g} prefix={t("analystBlindFinal")} />)}
          {priceSource === "analysis" && <p className="text-[11px] text-muted">{t("valuationChecksPriceAtAnalysis")}</p>}
        </div>
      )}
    </div>
  );
}

// «gate:» and the codes after it, one or more, bare or as the template shows them (<code>,
// `code`). Only our own codes, and a separator only before another of them: the words a lens
// writes around them stay as written.
const ONE_GATE = `[<\`]?(?:${GATE_CODES.join("|")})\\b[>\`]?`;
const GATE_REASON = new RegExp(`\\bgates?:\\s*(${ONE_GATE}(?:(?:\\s*[,;/&+]\\s*(?:(?:and|e)\\s+)?|\\s+(?:and|e)\\s+)${ONE_GATE})*)`, "gi");

/** The FINAL JSON's revisions, one line each — shared with AnalystFinalCard. A lens that
 *  moved a number to repair a check writes "gate: <code>": the reader gets the check's name. */
export function RevisionList({ revisions }: { revisions: Revision[] }) {
  const { t, locale } = useLanguage();
  const readable = (reason: string) =>
    reason.replace(GATE_REASON, (_, list: string) => {
      const codes = list.toLowerCase().split(/[^a-z_]+/).filter(isGateCode);
      return `${t("lensRevisionGate")}: ${codes.map((code) => t(GATE_LABEL_KEY[code])).join(", ")}`;
    });
  const scenarioLabel = (s: Revision["scenario"]) => (s === "bear" ? t("bearLabel") : s === "base" ? t("baseLabel") : t("bullLabel"));
  return (
    <div className="mt-2 space-y-1">
      <p className="text-[11px] font-medium text-slate-400">{t("analystBlindRevisions")}</p>
      {revisions.length === 0 ? (
        <p className="text-[11px] text-emerald-400/80 print:text-emerald-700">{t("analystBlindNoRevisions")}</p>
      ) : (
        revisions.map((r, i) => (
          <p key={i} className="text-[11px] text-slate-400">
            <span className="text-slate-300">{scenarioLabel(r.scenario)}</span>: {formatEstimate(r.from, locale)} → {formatEstimate(r.to, locale)} — {readable(r.reason)}
          </p>
        ))
      )}
    </div>
  );
}

export function GateLine({ gate, prefix }: { gate: Gate; prefix?: string }) {
  const { t } = useLanguage();
  const tone = gate.status === "fail" ? "text-red-300 print:text-red-700" : gate.status === "pass" ? "text-slate-400" : "text-slate-600";
  const mark = gate.status === "pass" ? "✓" : gate.status === "fail" ? "✗" : "—";
  return (
    <p className={`text-[11px] ${tone}`}>
      {mark} {prefix ? `${prefix} · ` : ""}
      {t(GATE_LABEL_KEY[gate.code])}
      {gate.detail && ` — ${gate.detail}`}
    </p>
  );
}
