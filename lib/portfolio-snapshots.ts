// Server-only: creates and manages daily portfolio snapshots for P&L history.
// Never import this file from client components — use lib/portfolio.ts for fetchSnapshots().
import "server-only";
import { db } from "@/lib/db";
import { getQuote } from "@/lib/yahoo-client";
import { fetchDividendPaidToday } from "@/lib/dividends";
import { realizedPnlNative } from "@/lib/portfolio-math";
import type { Position, SnapshotData, RealizedEntry } from "@/types/portfolio";

// ─── FX helpers ───────────────────────────────────────────────────────────────

type FxRates = Record<string, number>; // EUR-base: { USD: 1.12 } means 1 EUR = 1.12 USD

// Returns {} on network failure — callers exclude those positions from totals.
async function fetchFxRates(currencies: string[]): Promise<FxRates> {
  if (currencies.length === 0) return {};
  try {
    const url = `https://api.frankfurter.app/latest?base=EUR&symbols=${currencies.join(",")}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return {};
    const json = (await res.json()) as { rates: FxRates };
    return json.rates ?? {};
  } catch {
    return {};
  }
}

// ─── Idempotency guard ────────────────────────────────────────────────────────

// True if a snapshot already exists for this user on today's UTC date.
// Prevents double-writes when Vercel retries a failed cron invocation.
async function snapshotExistsToday(userId: string): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const startOfDay = new Date(`${today}T00:00:00.000Z`);
  const existing = await db.portfolioSnapshot.findFirst({
    where: { userId, takenAt: { gte: startOfDay } },
  });
  return existing !== null;
}

/** A price is carried only for the same ticker in the same currency. */
const priceKey = (ticker: string, currency: string) => `${ticker}|${currency}`;

/** The prices and FX rates of the user's latest snapshot, for the holdings today has no
 *  quote or rate for. A carried value is itself stored, so it carries on day after day,
 *  with no expiry: a delisted ticker stays at its last price until the lot is closed. */
async function lastKnown(userId: string): Promise<{ prices: Record<string, number>; rates: FxRates }> {
  const known = { prices: {} as Record<string, number>, rates: {} as FxRates };
  const previous = await db.portfolioSnapshot.findFirst({ where: { userId }, orderBy: { takenAt: "desc" } });
  if (!previous) return known;
  try {
    const data = JSON.parse(previous.data) as SnapshotData;
    for (const e of data.entries ?? []) {
      if (typeof e.currentPrice === "number" && e.currentPrice > 0) known.prices[priceKey(e.ticker, e.currency)] = e.currentPrice;
      if (e.currency !== "EUR" && typeof e.fxRate === "number" && e.fxRate > 0) known.rates[e.currency] = e.fxRate;
    }
  } catch {
    // An unreadable row carries nothing.
  }
  return known;
}

// ─── Snapshot creation ────────────────────────────────────────────────────────

/**
 * Creates a portfolio value snapshot for one user.
 *
 * Idempotent: silently returns if today's snapshot already exists (UTC).
 * Only OPEN lots are valued as current holdings; sold lots are excluded from
 * totalEur/costEur (so the value line steps down when a position is closed).
 * Sales not yet recorded on any snapshot are captured as realizedEntries and
 * flagged (realizedRecorded) so each sale is counted exactly once — this powers
 * the chart's "Sold" marker that explains the value drop.
 * A holding with no quote today (a failed quote, a ticker Yahoo has no price for) or no
 * FX rate keeps the price or the rate of the user's last snapshot, flagged priceCarried /
 * fxCarried: left out, its value AND its cost would drop from the totals, and the day it
 * came back the chart would read a purchase. Only one with no price or no rate, today's or
 * the latest snapshot's, is excluded (null fields in the data JSON). A day with no holding
 * valued, no sale recorded and no dividend recorded writes nothing: the chart keeps its
 * last point.
 * Open positions with an ISIN are checked on Borsa Italiana for dividends today.
 */
export async function createSnapshotForUser(
  userId: string,
  positions: Position[]
): Promise<void> {
  if (positions.length === 0) return;
  if (await snapshotExistsToday(userId)) return;

  // Only open lots are current holdings; sold lots are no longer valued.
  const openPositions = positions.filter((p) => !p.closedAt);

  // Sales not yet reflected on any snapshot. Recorded exactly once via realizedRecorded,
  // which is robust even when the user back-dates sellDate (a time window would miss those).
  const unrecordedClosed = await db.position.findMany({
    where: { userId, closedAt: { not: null }, realizedRecorded: false },
  });

  // Nothing to value and no new sale to record → skip (no empty snapshot for idle users).
  if (openPositions.length === 0 && unrecordedClosed.length === 0) return;

  const today = new Date().toISOString().slice(0, 10);
  const foreignCurrencies = [
    ...new Set(
      [...openPositions, ...unrecordedClosed]
        .map((p) => p.currency)
        .filter((c) => c !== "EUR")
    ),
  ];

  // Collect unique ISINs for dividend lookups (open holdings only — sold shares earn no dividend)
  const uniqueIsins = [
    ...new Set(openPositions.map((p) => p.isin).filter((isin): isin is string => !!isin)),
  ];

  // Fetch FX rates, ticker prices, and today's dividends in parallel
  const uniqueTickers = [...new Set(openPositions.map((p) => p.ticker))];
  const [fxRates, priceResults, dividendResults] = await Promise.all([
    fetchFxRates(foreignCurrencies),
    Promise.allSettled(
      uniqueTickers.map(async (ticker) => {
        const quote = await getQuote(ticker);
        return { ticker, price: quote.regularMarketPrice };
      })
    ),
    Promise.allSettled(
      uniqueIsins.map(async (isin) => {
        const payment = await fetchDividendPaidToday(isin, today);
        return { isin, payment };
      })
    ),
  ]);

  const prices: Record<string, number> = {};
  for (const result of priceResults) {
    if (result.status === "fulfilled") {
      prices[result.value.ticker] = result.value.price;
    }
  }

  const last = await lastKnown(userId);

  // Map ISIN → gross dividend payment for today (if any)
  const dividendByIsin: Record<string, { amount: number; currency: string }> = {};
  for (const result of dividendResults) {
    if (result.status === "fulfilled" && result.value.payment) {
      dividendByIsin[result.value.isin] = result.value.payment;
    }
  }

  // A dividend can be paid in a currency the lots' request brought no rate for (no lot is
  // held in it, or that request failed): its rate is asked for on its own, and serves the
  // lots and the sales of the day as well.
  const dividendCurrencies = [...new Set(Object.values(dividendByIsin).map((d) => d.currency))].filter(
    (c) => c !== "EUR" && fxRates[c] == null && /^[A-Z]{3}$/.test(c)
  );
  const rates: FxRates = { ...(await fetchFxRates(dividendCurrencies)), ...fxRates };

  let totalEur = 0;
  let costEur = 0;
  let dividendsEur = 0;

  const entries = openPositions.map((p) => {
    const livePrice = prices[p.ticker] ?? null;
    const currentPrice = livePrice ?? last.prices[priceKey(p.ticker, p.currency)] ?? null;
    // EUR positions use rate 1; foreign positions need the Frankfurter rate
    const liveRate = p.currency === "EUR" ? 1 : (rates[p.currency] ?? null);
    const fxRate = liveRate ?? last.rates[p.currency] ?? null;

    let valueEur: number | null = null;
    let posCostEur: number | null = null;

    if (currentPrice !== null && fxRate !== null) {
      // fxRate is EUR-base (1 EUR = N currency), so divide to convert to EUR
      valueEur = (currentPrice * p.shares) / fxRate;
      posCostEur = (p.purchasePrice * p.shares) / fxRate;
      totalEur += valueEur;
      costEur += posCostEur;
    }

    // Compute dividend paid on this position today, if applicable
    let dividendPaidEur: number | undefined;
    if (p.isin && dividendByIsin[p.isin]) {
      const { amount: divPerShare, currency: divCurrency } = dividendByIsin[p.isin];
      // Today's rate, else the last snapshot's. The payment is read on its day only: one
      // with no rate at all (or a currency name that is no code) is lost, and says so.
      const divFxRate =
        divCurrency === "EUR" ? 1 : (rates[divCurrency] ?? last.rates[divCurrency] ?? null);
      if (divFxRate !== null) {
        dividendPaidEur = (divPerShare * p.shares) / divFxRate;
        dividendsEur += dividendPaidEur;
      } else {
        console.warn(`[portfolio-snapshot] Dividend on ${p.ticker} not recorded: no FX rate for "${divCurrency}"`);
      }
    }

    return {
      positionId: p.id,
      ticker: p.ticker,
      isin: p.isin ?? undefined,
      currency: p.currency,
      shares: p.shares,
      purchasePrice: p.purchasePrice,
      currentPrice,
      fxRate,
      valueEur,
      costEur: posCostEur,
      ...(livePrice === null && currentPrice !== null ? { priceCarried: true } : {}),
      ...(liveRate === null && fxRate !== null ? { fxCarried: true } : {}),
      dividendPaidEur,
    };
  });

  // Record realized P&L for sales not yet on a snapshot. FX-convert at today's rate; a sale
  // whose currency has no rate is left unrecorded (realizedRecorded stays false) for a later run.
  let realizedEur = 0;
  const realizedEntries: RealizedEntry[] = [];
  const recordedIds: string[] = [];
  for (const p of unrecordedClosed) {
    const fxRate = p.currency === "EUR" ? 1 : (rates[p.currency] ?? null);
    if (fxRate === null || p.sellPrice === null) continue;
    const realizedInEur = realizedPnlNative(p.sellPrice, p.purchasePrice, p.shares) / fxRate;
    const proceedsInEur = (p.sellPrice * p.shares) / fxRate;
    realizedEur += realizedInEur;
    realizedEntries.push({
      ticker: p.ticker,
      sharesSold: p.shares,
      sellPrice: p.sellPrice,
      currency: p.currency,
      realizedEur: realizedInEur,
      proceedsEur: proceedsInEur,
    });
    recordedIds.push(p.id);
  }

  // Nothing could be valued today (no quote, no earlier snapshot to carry), no sale is
  // recorded and no dividend is recorded: no row, so the chart keeps its last point instead of
  // falling to 0 / 0. A sale or a dividend is written even then: it is recorded once.
  if (entries.every((e) => e.valueEur === null) && recordedIds.length === 0 && dividendsEur === 0) return;

  const data: SnapshotData = { dividendsEur, entries, realizedEur, realizedEntries };

  // Write the snapshot and flag the recorded sales atomically, so a sale is never
  // double-counted (flagged) without its realized P&L landing on a snapshot.
  await db.$transaction([
    db.portfolioSnapshot.create({
      data: {
        userId,
        takenAt: new Date(),
        totalEur,
        costEur,
        data: JSON.stringify(data),
      },
    }),
    ...(recordedIds.length > 0
      ? [
          db.position.updateMany({
            where: { id: { in: recordedIds } },
            data: { realizedRecorded: true },
          }),
        ]
      : []),
  ]);
}

/**
 * Creates snapshots for all users who have at least one position.
 * Processes users sequentially to respect Yahoo Finance rate limits.
 * Per-user errors are logged but do not abort the batch.
 */
export async function createSnapshotsForAllUsers(): Promise<{
  processed: number;
  skipped: number;
  errors: number;
}> {
  const usersWithPositions = await db.position.findMany({
    distinct: ["userId"],
    select: { userId: true },
  });

  let processed = 0;
  let skipped = 0;
  let errors = 0;

  for (const { userId } of usersWithPositions) {
    try {
      if (await snapshotExistsToday(userId)) {
        skipped++;
        continue;
      }

      const rows = await db.position.findMany({ where: { userId } });
      if (rows.length === 0) {
        skipped++;
        continue;
      }

      const positions: Position[] = rows.map((p) => ({
        id: p.id,
        ticker: p.ticker,
        isin: p.isin,
        companyName: p.companyName,
        purchasePrice: p.purchasePrice,
        shares: p.shares,
        currency: p.currency,
        purchasedAt: p.purchasedAt.toISOString(),
        notes: p.notes,
        // closedAt drives the open/closed split in createSnapshotForUser — must not be dropped.
        closedAt: p.closedAt ? p.closedAt.toISOString() : null,
        sellPrice: p.sellPrice,
        createdAt: p.createdAt.toISOString(),
      }));

      await createSnapshotForUser(userId, positions);
      processed++;
    } catch (err) {
      console.error(`[portfolio-snapshot] Failed for user ${userId}:`, err);
      errors++;
    }
  }

  return { processed, skipped, errors };
}
