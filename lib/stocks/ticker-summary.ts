// The deterministic summary of one ticker: which saved analysis speaks for it, what the
// price says against it, how the estimate moved, what the user holds and whether they watch it. One
// computation for every surface that sums a ticker up (the Advisor's prompt, the hub's
// recent strip), so they cannot disagree on the verdict the lists already show: the verdict,
// its base, the distance, the signal and the reliability are readLatest's (lib/report/valuation-read.ts),
// only gathered with the rest. Pure — no I/O, shared by client and server.
//
// Scales: `intrinsic`, `lensRange` and `analysts` are fair values (grossed up with the
// analysis's own MoS); `basis.buyTargetBase` is a buy target.
// `distanceToBuyTargetPct` and `holding.pnlPct` are PERCENTAGES (10.2 = +10.2%), like the
// figures the lists print, not fractions.
import type { SavedAnalysis, AnalystAngle } from "@/types/analysis";
import type { EarningsConfidence } from "@/types/earnings";
import { aggregateOpenLots, type OpenLot } from "@/lib/portfolio-math";
import { sameCurrency } from "@/lib/grounding/currency";
import { isAnalysisStalePreEarnings, isFutureEarnings } from "@/lib/earnings";
import { presentAnalysts, type LensRange } from "@/lib/report/consensus";
import { computeEvolutionChain, type Evolution } from "@/lib/report/evolution";
import type { VerdictBasis } from "@/lib/report/latest-analysis";
import { isDone } from "@/lib/report/run-status";
import type { SignalStrength } from "@/lib/report/signal";
import { formatBarePrice } from "@/lib/format";
import { formatEstimate, formatLensRange } from "@/lib/format-estimate";
import { grossUpTriple, type Triple } from "@/lib/report/valuation";
import { readLatest, type Reliability, type ReliabilityReason } from "@/lib/report/valuation-read";
import type { UnvaluableReason } from "@/lib/report/valuability";
import type { Verdict } from "@/lib/report/verdict";

export type TickerSummaryInput = {
  ticker: string;
  /** Newest first. Rows without the text blobs are fine: no report or critique is read. */
  analyses: SavedAnalysis[];
  /** The live quote, in its own currency; null when it could not be fetched. */
  price: number | null;
  currency: string | null;
  /** The open lots of the ticker. */
  positions: OpenLot[];
  /** The lots' currency, null when they mix currencies (then no P&L). */
  positionCurrency: string | null;
  /** The user has the ticker on the watchlist. */
  onWatchlist: boolean;
  earnings: { nextEarningsDate: string | null; confidence: EarningsConfidence; fetchedAt: string } | null;
  dividendsReceivedEur: number | null;
};

export type TickerSummary = {
  ticker: string;
  /** The analysis every figure below reads: the newest finished one that values the ticker.
   *  Null when the newest says it cannot (`unvaluable`): an older verdict never shows. */
  latest: SavedAnalysis | null;
  /** The newest analysis ran and could not value the ticker, and why. */
  unvaluable: { reasons: UnvaluableReason[]; savedAt: string } | null;
  /** Finished analyses only: a run in progress or cut is not an analysis. */
  analysisCount: number;
  basis: VerdictBasis | null;
  /** The analysis's own triple, before the margin of safety. */
  intrinsic: Triple | null;
  /** The lenses' base values, lowest and highest: beside the number, never in it. */
  lensRange: LensRange | null;
  analysts: { angle: AnalystAngle; triple: Triple }[];
  /** The quote as given, shown even when it cannot be compared. */
  price: number | null;
  currency: string | null;
  /** A price is there but in another currency than the analysis: no verdict, distance,
   *  signal or reliability, and the reader is told why. */
  currencyMismatch: boolean;
  verdict: Verdict | null;
  distanceToBuyTargetPct: number | null;
  signal: SignalStrength | null;
  /** How far the verdict can be trusted, with its reasons; null without a verdict, and on an
   *  analysis saved before the measure existed. */
  reliability: Reliability | null;
  /** One step per adjacent pair of finished saves, newest step first. */
  evolution: Evolution[];
  holding: { totalShares: number; weightedAvgCost: number; pnlPct: number | null } | null;
  onWatchlist: boolean;
  earnings: TickerSummaryInput["earnings"];
  dividendsReceivedEur: number | null;
  /** The latest analysis likely predates the last earnings release. */
  staleForEarnings: boolean;
};

export function buildTickerSummary(input: TickerSummaryInput): TickerSummary {
  // Unfinished runs leave before any count: a caller that forgot the filter must not see a
  // cut run in analysisCount or as a step of the evolution.
  const analyses = input.analyses.filter(isDone);
  // One read against the quote: which analysis speaks, and what the price says against it.
  // A quote in another currency leaves verdict, distance, signal and reliability null.
  const speaks = readLatest(analyses, { price: input.price, currency: input.currency });
  const read = speaks.kind === "valued" ? speaks.read : null;
  const latest = read?.analysis ?? null;
  const mos = (latest?.mosPercent ?? 0) / 100;

  const intrinsic = latest
    ? grossUpTriple({ bear: latest.fairValueBear!, base: latest.fairValueBase!, bull: latest.fairValueBull! }, mos)
    : null;
  const analysts = latest
    ? presentAnalysts(latest).map(({ angle, triple }) => ({ angle, triple: grossUpTriple(triple, mos) }))
    : [];

  const lots = aggregateOpenLots(input.positions);
  const holding = lots
    ? {
        ...lots,
        // A P&L only on a price in the lots' own currency, never converted.
        pnlPct:
          input.price != null && lots.weightedAvgCost > 0 && sameCurrency(input.currency, input.positionCurrency)
            ? ((input.price - lots.weightedAvgCost) / lots.weightedAvgCost) * 100
            : null,
      }
    : null;

  return {
    ticker: input.ticker,
    latest,
    unvaluable: speaks.kind === "unvaluable" ? { reasons: speaks.read.reasons, savedAt: speaks.read.analysis.createdAt } : null,
    analysisCount: analyses.length,
    basis: read ? { buyTargetBase: read.buyTarget.base, intrinsicBase: read.intrinsic.base, source: read.source } : null,
    intrinsic,
    lensRange: read?.lensRange ?? null,
    analysts,
    price: input.price,
    currency: input.currency,
    currencyMismatch: read?.currencyMismatch ?? false,
    verdict: read?.verdict ?? null,
    distanceToBuyTargetPct: read?.distanceToBuyPct ?? null,
    signal: read?.signal ?? null,
    reliability: read?.verdict != null ? read.reliability : null,
    evolution: computeEvolutionChain(analyses),
    holding,
    onWatchlist: input.onWatchlist,
    earnings: input.earnings,
    dividendsReceivedEur: input.dividendsReceivedEur,
    staleForEarnings: latest != null && isAnalysisStalePreEarnings(latest.createdAt, input.earnings?.nextEarningsDate ?? null),
  };
}

// The prompt is in English: so are its estimates, to three significant figures; prices keep their own format.
const estimate = (v: number) => formatEstimate(v, "en");
const triple = (t: Triple) => `${estimate(t.bear)}/${estimate(t.base)}/${estimate(t.bull)}`;
const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function holdingPart(holding: TickerSummary["holding"]): string | null {
  if (!holding) return null;
  const pnl = holding.pnlPct == null ? "" : ` (${holding.pnlPct >= 0 ? "+" : ""}${holding.pnlPct.toFixed(1)}%)`;
  return `held ${holding.totalShares} sh @ ${formatBarePrice(holding.weightedAvgCost)}${pnl}`;
}

// The words the Advisor's prompt explains one by one (lib/ai/advisor-prompts.ts).
const REASON_WORDS: Record<ReliabilityReason, string> = {
  samples_spread: "samples spread",
  methods_differ: "methods differ",
  cross_check_far: "cross-check far",
  lens_outside: "lens outside",
  gate_failed: "gate failed",
  weak_signal: "weak signal",
  data_weak: "weak data",
};
const UNVALUABLE_WORDS: Record<UnvaluableReason, string> = {
  data_insufficient: "not enough data",
  value_not_positive: "base value zero or negative",
  samples_disagree: "its valuations are over 50% apart",
  methods_far: "its two methods are over 60% apart",
};

// UTC, so the same row reads the same date on the server and in a test.
const savedDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
/** The live price as a part of the line, with a note when there is one; nothing without a price. */
const pricePart = (s: TickerSummary, note = ""): string[] => (s.price == null ? [] : [`price ${formatBarePrice(s.price)} ${s.currency ?? ""}`.trimEnd() + note]);

function reliabilityPart({ level, reasons }: Reliability): string {
  return `reliability ${level}${reasons.length ? ` (${reasons.map((r) => REASON_WORDS[r]).join(", ")})` : ""}`;
}

/**
 * One line per ticker for the Advisor's system prompt. Every figure is computed in code
 * from saved analyses and the live quote: the model reads a verdict, it does not derive
 * one. Parts with nothing to say are left out (no price: no verdict, reliability or P&L; a past
 * or missing earnings date; a ticker not on the watchlist), and a ticker with no valued analysis reads
 * "no valuation" — it still has a line when the user holds it. One whose newest analysis could
 * not value it reads "not valuable" with the reasons, and never an older verdict.
 */
export function formatTickerSummaryForPrompt(s: TickerSummary): string {
  const count = counted(s.analysisCount, "analysis", "analyses");
  if (s.unvaluable) {
    const reasons = s.unvaluable.reasons.map((r) => UNVALUABLE_WORDS[r]).join(", ");
    const head = `- ${s.ticker} [${count}, saved ${savedDate(s.unvaluable.savedAt)}] not valuable (${reasons})`;
    return [head, ...pricePart(s), s.onWatchlist ? "on watchlist" : null, holdingPart(s.holding)].filter(Boolean).join(" · ");
  }
  if (!s.latest || !s.intrinsic || !s.basis) {
    return [`- ${s.ticker} [no valuation, ${count}]`, holdingPart(s.holding)].filter(Boolean).join(" · ");
  }

  const tag = [s.latest.valuationMethod, count, `saved ${savedDate(s.latest.createdAt)}`].filter(Boolean).join(", ");

  const mos = s.latest.mosPercent ?? 0;
  const parts: string[] = [];
  if (mos > 0) {
    // Stored values are buy targets: both scales are named, so a fair value is never read
    // as an entry price.
    const buyTargets = { bear: s.latest.fairValueBear!, base: s.latest.fairValueBase!, bull: s.latest.fairValueBull! };
    parts.push(`intrinsic bear/base/bull ${triple(s.intrinsic)}`, `buy target (−${mos}%) ${triple(buyTargets)}`);
  } else {
    parts.push(`fair value bear/base/bull ${triple(s.intrinsic)}`);
  }
  if (s.lensRange) parts.push(formatLensRange(s.lensRange, { range: "lenses {low}–{high} ({count})", single: "lens {value} (1)" }, "en"));
  if (s.verdict) parts.push(`verdict ${s.verdict.toUpperCase()}`);
  if (s.verdict && s.reliability) parts.push(reliabilityPart(s.reliability));
  parts.push(...pricePart(s, s.currencyMismatch ? ` (analysis in ${s.latest.currency ?? "an unknown currency"}: no verdict)` : ""));
  if (s.earnings?.nextEarningsDate && isFutureEarnings(s.earnings.nextEarningsDate)) {
    parts.push(`next earnings ${s.earnings.nextEarningsDate.slice(0, 10)} (${s.earnings.confidence})`);
  }
  if (s.onWatchlist) parts.push("on watchlist");
  const held = holdingPart(s.holding);
  if (held) parts.push(held);

  return `- ${s.ticker} [${tag}] ${parts.join(" · ")}`;
}
