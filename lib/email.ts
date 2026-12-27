import { Resend } from "resend";
import type { AnalystAngle } from "@/types/analysis";
import type { EarningsConfidence } from "@/types/earnings";
import { priceDigits } from "@/lib/format";
import { formatEstimate, formatLensRange, lensSide, type LensSideWords } from "@/lib/format-estimate";
import { sameCurrency } from "@/lib/grounding/currency";
import type { LensRange } from "@/lib/report/consensus";
import type { Verdict } from "@/lib/report/verdict";
import type { UnvaluableReason } from "@/lib/report/valuability";
import type { ReliabilityLevel } from "@/lib/report/valuation-read";

// Lazily initialized — avoids throwing during build when the env var is absent.
let _resend: Resend | null = null;
function getResend(): Resend {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

// Italian display names for the analyst lenses (the digest is Italian-only).
const ANALYST_LABEL_IT: Record<AnalystAngle, string> = {
  skeptic: "Scettico",
  optimist: "Rialzista",
  quality: "Qualità",
};

// The app's words and colours for a verdict (translations.ts, VERDICT_BADGE), its translucent
// fills flattened on the card: a mail client may drop an rgba background.
const VERDICT_IT: Record<Verdict, { label: string; background: string; color: string }> = {
  buy: { label: "BUY", background: "#123238", color: "#6ee7b7" },
  watch: { label: "WATCH", background: "#342f26", color: "#fcd34d" },
  over: { label: "SOPRA FV", background: "#263145", color: "#cbd5e1" },
};

const LENS_SIDE_IT: LensSideWords = { allAbove: "tutte sopra la valutazione", allBelow: "tutte sotto la valutazione", above: "sopra la valutazione", below: "sotto la valutazione" };

const RELIABILITY_LABEL_IT: Record<ReliabilityLevel, string> = { high: "alta", medium: "media", low: "bassa" };

// The app's Italian words for why an analysis could not value its stock (translations.ts).
const UNVALUABLE_IT: Record<UnvaluableReason, string> = {
  data_insufficient: "i dati non bastano per valutarla",
  value_not_positive: "il valore base è zero o negativo",
  samples_disagree: "le valutazioni distano più del 50%",
  methods_far: "i due metodi distano più del 60%",
};

// One watched ticker, priced against the user's latest saved Deep Value analysis. All
// fair-value fields are on the intrinsic scale; `adjustedBase` is the buy target (intrinsic
// base discounted by the analysis's margin). The analyst opinions stand beside it and never
// move it: empty, and their range null, when no analyst-panel pass has run on the analysis.
export interface ValuedItem {
  kind: "valued";
  ticker: string;
  companyName: string;
  method: string;
  // The analysis's currency: written after every value. The price has its own (priceCurrency),
  // and is weighed against the values only when the two match (currencyMismatch false).
  currency: string;
  priceCurrency: string | null;
  currencyMismatch: boolean;
  // Analysis intrinsic fair values
  fairValueBear: number;
  fairValueBase: number;
  fairValueBull: number;
  // Independent analyst-panel opinions on the intrinsic scale — one entry per lens that
  // has run (empty when none).
  analysts: { angle: AnalystAngle; bear: number; base: number; bull: number }[];
  // Their base values, lowest and highest — null when none ran
  lensRange: LensRange | null;
  currentPrice: number | null;
  // The analysis's margin, a fraction, and the base buy target it gives
  mosPercent: number;
  adjustedBase: number;
  // (currentPrice − adjustedBase) / adjustedBase, a fraction: negative under the buy target.
  // Null when the price is unknown, on a buy target that is not positive, or in another currency than the analysis
  upside: number | null;
  // The verdict the app shows for the same price; null without a comparable one.
  verdict: Verdict | null;
  // How far that verdict can be trusted, beside it. Null without a comparable price, and on
  // an analysis saved before the measure existed.
  reliability: ReliabilityLevel | null;
  // ISO timestamp of the analysis the values come from
  analysisDate: string;
  // User's open-position holding for this ticker, aggregated across all open lots —
  // null when the user holds no open position. The WAC is in holdingCurrency (the lots'
  // own, null when they mix currencies); the P&L needs the price in that same currency.
  holdingShares: number | null;
  holdingWeightedAvgCost: number | null;
  holdingCurrency: string | null;
  // Next-earnings date from the user's stored EarningsEstimate (AI-sourced, on-demand —
  // the cron never runs the lookup itself). Null when the user never fetched it for this
  // ticker. The AI only ever persists a *future* date or null, so a stored date that has
  // since passed means the user hasn't refreshed it since the report — that's what lets
  // the digest show "days ago" without a separate "last earnings" field.
  nextEarningsDate: string | null;
  earningsConfidence: EarningsConfidence | null;
}

/** What every card shows, whether or not the analysis values the ticker. */
export type DigestCommon = Pick<
  ValuedItem,
  | "ticker"
  | "companyName"
  | "currency"
  | "priceCurrency"
  | "currentPrice"
  | "holdingShares"
  | "holdingWeightedAvgCost"
  | "holdingCurrency"
  | "nextEarningsDate"
  | "earningsConfidence"
  | "analysisDate"
>;

/** A watched ticker whose latest analysis could not value it: no values, no buy target. */
export type UnvaluableItem = DigestCommon & { kind: "unvaluable"; reasons: UnvaluableReason[] };

export type DigestItem = ValuedItem | UnvaluableItem;

// ─── Ledger palette (inline for email clients) ────────────────────────────────
const C = {
  bg: "#0a101f",
  card: "#121a2b",
  border: "#1e293b",
  text: "#e2e8f0",
  muted: "#7b8ba9",
  faint: "#475569",
  accent: "#38bdf8",
  emerald: "#10b981",
  rose: "#f43f5e",
};

// The digest is HTML built by hand, and a ticker, a company name or a method is text the
// user typed (a ticker is only trimmed and upper-cased, a name only length-checked): every
// such value passes here before it enters the markup, or a "<" or an "&" breaks the card.
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPrice(value: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    ...priceDigits(value),
  }).format(value);
}

// An estimate, to three significant figures: "12,3 EUR". Prices keep formatPrice.
function estimateIt(value: number, currency: string): string {
  return `${formatEstimate(value, "it")} ${escapeHtml(currency)}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" });
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Whole calendar days between `now` and `dateIso` — positive = future, negative = past.
// Compares at day granularity (both sides zeroed to midnight, in the process's time zone)
// so "today" reads as 0 regardless of the time-of-day the cron happens to run at.
function daysUntil(dateIso: string, now: Date): number {
  const target = new Date(dateIso);
  target.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / MS_PER_DAY);
}

// Next/last-earnings line, shown only when the user has fetched an estimate for this
// ticker. Three cases: today, N days from now (future, still the "next" report), or N
// days ago (the stored date has already passed — a nudge to refresh, since the AI never
// persists a past date, only a future one that later became stale).
function earningsNote(item: DigestCommon, now: Date): string {
  if (!item.nextEarningsDate) return "";
  const days = daysUntil(item.nextEarningsDate, now);
  const approx = item.earningsConfidence !== "confirmed" ? "~" : "";
  let text: string;
  if (days === 0) {
    text = "📅 Risultati finanziari oggi";
  } else if (days > 0) {
    text = `📅 Mancano ${approx}${days} ${days === 1 ? "giorno" : "giorni"} ai prossimi risultati`;
  } else {
    const ago = Math.abs(days);
    text = `📅 Sono passati ${ago} ${ago === 1 ? "giorno" : "giorni"} dai risultati attesi — aggiorna la data`;
  }
  return `<div style="margin-top:6px;font-size:12px;color:${C.muted};">${text}</div>`;
}

function verdictBadge(verdict: ValuedItem["verdict"]): string {
  if (!verdict) return `<span style="color:${C.muted};">—</span>`;
  const { label, background, color } = VERDICT_IT[verdict];
  return `<span style="background:${background};color:${color};padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600;">${label}</span>`;
}

// The price's distance from the buy target — the actionable number. Negative = below target
// (an opportunity), positive = still above target. It is measured on the analysis's own value,
// the first row of the valuation table below.
function priceVsTargetCell(item: ValuedItem): string {
  if (item.currencyMismatch) {
    return `<span style="color:${C.muted};">quotazione in ${escapeHtml(item.priceCurrency ?? "?")}, analisi in ${escapeHtml(item.currency)}: nessun confronto</span>`;
  }
  const reliability = item.reliability ? `<span style="color:${C.muted};"> · affidabilità ${RELIABILITY_LABEL_IT[item.reliability]}</span>` : "";
  if (item.currentPrice === null || item.upside === null) return `<span style="color:${C.muted};">—</span>${reliability}`;
  const dist = item.upside * 100;
  const below = dist <= 0;
  const word = below ? "sotto" : "sopra";
  return `<span style="color:#94a3b8;font-weight:600;">${Math.abs(dist).toFixed(1)}% ${word} il buy target</span>${reliability}`;
}

/** The lenses' range, in grey under the table: outside the buy price, and it says so. */
function lensRangeLine(range: LensRange | null, base: number): string {
  if (!range) return "";
  const text = formatLensRange(
    range,
    { range: "Lenti {low}–{high} ({count}){side}: seconde opinioni, fuori dal prezzo d'acquisto", single: "Lente {value} (1){side}: seconda opinione, fuori dal prezzo d'acquisto" },
    "it-IT",
    lensSide(range, base, LENS_SIDE_IT, "it-IT")
  );
  return `<div style="margin-top:8px;font-size:11px;color:${C.muted};">${text}</div>`;
}

// One row of the per-ticker valuation table (Bear / Base / Bull), used for the analysis and
// each analyst.
function fvRow(label: string, bear: number, base: number, bull: number, currency: string): string {
  return `
    <tr>
      <td style="padding:4px 0;color:${C.muted};font-size:11px;font-weight:600;">${label}</td>
      <td style="padding:4px 8px;text-align:right;color:#94a3b8;white-space:nowrap;">${estimateIt(bear, currency)}</td>
      <td style="padding:4px 8px;text-align:right;color:#94a3b8;white-space:nowrap;">${estimateIt(base, currency)}</td>
      <td style="padding:4px 0 4px 8px;text-align:right;color:#94a3b8;white-space:nowrap;">${estimateIt(bull, currency)}</td>
    </tr>`;
}

/** The app's page for a ticker, on the same base URL the cron reads quotes from. */
function stockPageUrl(ticker: string): string {
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  return `${baseUrl}/stocks/${encodeURIComponent(ticker)}`;
}

const priceText = (item: DigestCommon) => (item.currentPrice !== null ? formatPrice(item.currentPrice, item.priceCurrency ?? item.currency) : "—");
const isHeld = (item: DigestCommon) => item.holdingShares !== null && item.holdingWeightedAvgCost !== null;

/** The open position, shown whenever the user holds the ticker: live P&L context is useful
 *  whatever the price says against the buy target, or with no buy target at all. */
function positionLine(item: DigestCommon): string {
  if (!isHeld(item)) return "";
  // A P&L only on a price in the lots' own currency.
  const pnlPercent =
    item.currentPrice !== null && sameCurrency(item.priceCurrency, item.holdingCurrency)
      ? ((item.currentPrice - item.holdingWeightedAvgCost!) / item.holdingWeightedAvgCost!) * 100
      : null;

  return `<div style="margin-top:6px;font-size:12px;color:${C.muted};">
         In portafoglio: <span style="color:${C.text};">${item.holdingShares}</span> az. · PMC ${formatPrice(item.holdingWeightedAvgCost!, item.holdingCurrency ?? item.currency)}
         ${pnlPercent !== null ? `· <span style="color:${pnlPercent >= 0 ? C.emerald : C.rose};font-weight:600;">${pnlPercent >= 0 ? "+" : ""}${pnlPercent.toFixed(1)}%</span>` : ""}
       </div>`;
}

/** The card's first line: ticker and company on the left, a badge on the right. Tables, not
 *  flexbox, for every justified row: Outlook and several webmail clients have no flex. */
function cardHeader(item: DigestCommon, badge: string): string {
  return `<table role="presentation" width="100%" style="border-collapse:collapse;">
        <tr>
          <td style="text-align:left;vertical-align:middle;">
            <span style="color:${C.accent};font-weight:700;font-size:15px;">${escapeHtml(item.ticker)}</span>
            <span style="color:${C.muted};font-size:12px;">&nbsp; ${escapeHtml(item.companyName)}</span>
          </td>
          <td style="text-align:right;vertical-align:middle;white-space:nowrap;">${badge}</td>
        </tr>
      </table>`;
}

function stockPageLink(item: DigestCommon): string {
  return `<div style="margin-top:10px;font-size:12px;">
        <a href="${stockPageUrl(item.ticker)}" style="color:${C.accent};text-decoration:none;font-weight:600;">Apri la pagina del titolo →</a>
      </div>`;
}

const CARD_STYLE = `background:${C.card};border:1px solid ${C.border};border-radius:16px;padding:18px 20px;margin:0 0 14px;`;

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The card of a ticker whose latest analysis could not value it: the reasons where the verdict
 *  and the values would be, on a neutral badge (outlined: it is no verdict). */
function buildUnvaluableCard(item: UnvaluableItem, now: Date): string {
  const badge = `<span style="border:1px solid ${C.faint};color:#cbd5e1;padding:1px 7px;border-radius:4px;font-size:11px;font-weight:600;">NON SO VALUTARLA</span>`;
  return `
    <div style="${CARD_STYLE}">
      ${cardHeader(item, badge)}

      <div style="margin-top:8px;font-size:13px;color:${C.text};">
        <span style="font-weight:600;">${priceText(item)}</span>
      </div>

      ${positionLine(item)}

      ${earningsNote(item, now)}

      <p style="margin:10px 0 0;color:#94a3b8;font-size:12px;">${capitalized(item.reasons.map((reason) => UNVALUABLE_IT[reason]).join(" · "))}: nessun prezzo d'acquisto.</p>

      <div style="margin-top:12px;border-top:1px solid ${C.border};padding-top:10px;text-align:right;font-size:11px;color:${C.faint};">${formatDate(item.analysisDate)}</div>

      ${stockPageLink(item)}
    </div>`;
}

// The card of a valued ticker: header + price/target line + optional under-target note + a
// valuation table (analysis and each lens), the lenses' range + the buy target + footer
// + the link to the ticker's page in the app.
function buildValuedCard(item: ValuedItem, now: Date): string {
  // Framing differs when the user already holds the ticker: an under-target price on an
  // existing position is a "top up" decision, not a fresh "buying opportunity".
  const underNote =
    item.verdict === "buy"
      ? `<p style="margin:10px 0 0;padding:8px 10px;background:rgba(16,185,129,0.12);border-radius:8px;color:${C.emerald};font-size:12px;">
           ⚠ Il prezzo è sotto il buy target — ${isHeld(item) ? "valuta se incrementare la posizione." : "potenziale opportunità di acquisto."}
         </p>`
      : "";

  const analystRows = item.analysts
    .map((a) => fvRow(ANALYST_LABEL_IT[a.angle], a.bear, a.base, a.bull, item.currency))
    .join("");

  return `
    <div style="${CARD_STYLE}">
      ${cardHeader(item, verdictBadge(item.verdict))}

      <div style="margin-top:8px;font-size:13px;color:${C.text};">
        <span style="font-weight:600;">${priceText(item)}</span>
        &nbsp;·&nbsp; ${priceVsTargetCell(item)}
      </div>

      ${positionLine(item)}

      ${earningsNote(item, now)}

      ${underNote}

      <table style="width:100%;border-collapse:collapse;margin-top:14px;">
        <thead>
          <tr>
            <th style="text-align:left;color:${C.faint};font-size:10px;text-transform:uppercase;letter-spacing:0.075em;font-weight:500;padding-bottom:4px;"></th>
            <th style="text-align:right;color:${C.faint};font-size:10px;text-transform:uppercase;letter-spacing:0.075em;font-weight:500;padding:0 8px 4px;">Bear</th>
            <th style="text-align:right;color:${C.faint};font-size:10px;text-transform:uppercase;letter-spacing:0.075em;font-weight:500;padding:0 8px 4px;">Base</th>
            <th style="text-align:right;color:${C.faint};font-size:10px;text-transform:uppercase;letter-spacing:0.075em;font-weight:500;padding:0 0 4px 8px;">Bull</th>
          </tr>
        </thead>
        <tbody>
          ${fvRow("Analisi", item.fairValueBear, item.fairValueBase, item.fairValueBull, item.currency)}
          ${analystRows}
        </tbody>
      </table>

      ${lensRangeLine(item.lensRange, item.fairValueBase)}

      <table role="presentation" width="100%" style="border-collapse:collapse;margin-top:12px;border-top:1px solid ${C.border};">
        <tr>
          <td style="text-align:left;vertical-align:middle;padding-top:10px;font-size:11px;color:${C.muted};">
            Buy target (base −${(item.mosPercent * 100).toFixed(0)}%):
            <span style="color:${C.accent};font-weight:700;">${estimateIt(item.adjustedBase, item.currency)}</span>
          </td>
          <td style="text-align:right;vertical-align:middle;padding-top:10px;font-size:11px;color:${C.faint};white-space:nowrap;">${escapeHtml(item.method)} · ${formatDate(item.analysisDate)}</td>
        </tr>
      </table>

      ${stockPageLink(item)}
    </div>`;
}

/**
 * The digest's HTML, without sending it, so a test or a preview renders the email with no
 * mail provider behind it. It reads the items, NEXTAUTH_URL (the links) and `now` (the
 * earnings countdown): pass `now` for a render that does not depend on the day it runs.
 * Dates are formatted in the process's time zone.
 */
export function renderWatchlistDigestHtml(params: { runDate: string; items: DigestItem[]; now?: Date }): string {
  const { runDate, items, now = new Date() } = params;
  const cards = items.map((item) => (item.kind === "valued" ? buildValuedCard(item, now) : buildUnvaluableCard(item, now))).join("");

  return `
    <div style="background:${C.bg};color:${C.text};font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;padding:32px 24px;">
      <h1 style="color:${C.accent};font-size:20px;margin:0 0 4px;letter-spacing:-0.01em;">Watchlist — aggiornamento giornaliero</h1>
      <p style="color:${C.muted};font-size:13px;margin:0 0 24px;">${escapeHtml(runDate)}</p>

      ${cards}

      <p style="color:${C.muted};font-size:11px;margin-top:24px;line-height:1.6;">
        Valori dalla tua ultima analisi Deep Value salvata per ciascun titolo, riprezzati sul prezzo attuale.<br>
        Il buy target è il fair value base dell'analisi scontato del suo margine di sicurezza.<br>
        Non costituisce consulenza finanziaria.
      </p>
    </div>`;
}

/**
 * Sends the watchlist digest email for one user via Resend (weekdays only, see
 * app/api/cron/watchlist-analysis).
 * Each ticker is a card: live price + distance to the base buy target and the reliability of
 * that verdict (with an under-target note when applicable), an open-position line when held, a next/last-earnings note when the
 * user has fetched one, a bear/base/bull table for the analysis, each analyst-panel lens (with
 * the lenses' range under it), the MoS-adjusted buy target, the source analysis date, and
 * a link to the ticker's page in the app. A ticker whose latest analysis could not value it
 * has a card with the reasons, and none of the values.
 * Native currency is used per ticker — no forced EUR conversion.
 */
export async function sendWatchlistDigest(params: {
  to: string;
  runDate: string;
  items: DigestItem[];
}): Promise<void> {
  const { to, runDate, items } = params;

  await getResend().emails.send({
    from: process.env.RESEND_FROM_EMAIL ?? "watchlist@resend.dev",
    to,
    subject: `Watchlist — ${items.length} ${items.length === 1 ? "titolo" : "titoli"} (${runDate})`,
    html: renderWatchlistDigestHtml({ runDate, items }),
  });
}
