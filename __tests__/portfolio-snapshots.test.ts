import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Position, SnapshotData } from "@/types/portfolio";

const created: { totalEur: number; costEur: number; data: string }[] = [];
const previous = vi.hoisted(() => ({ row: null as { data: string } | null }));
const getQuoteMock = vi.fn();
const closedLots = vi.hoisted(() => ({ rows: [] as unknown[] }));
const dividendMock = vi.hoisted(() => ({ fn: null as null | (() => unknown) }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: {
    portfolioSnapshot: {
      // Two readers: "is there a snapshot today?" (a takenAt filter) and "the latest one".
      // The latest one is the user's own, newest first.
      findFirst: vi.fn(async (args: { where: { userId?: string; takenAt?: unknown }; orderBy?: { takenAt?: string } }) =>
        args.where.takenAt ? null : args.where.userId === "u1" && args.orderBy?.takenAt === "desc" ? previous.row : null),
      create: vi.fn((args: { data: { totalEur: number; costEur: number; data: string } }) => {
        created.push(args.data);
        return args;
      }),
    },
    position: { findMany: vi.fn(async () => closedLots.rows), updateMany: vi.fn((args: unknown) => args) },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  },
}));
vi.mock("@/lib/yahoo-client", () => ({ getQuote: (...args: unknown[]) => getQuoteMock(...args) }));
vi.mock("@/lib/dividends", () => ({ fetchDividendPaidToday: vi.fn(async () => (dividendMock.fn ? dividendMock.fn() : null)) }));

import { createSnapshotForUser } from "@/lib/portfolio-snapshots";
import { db } from "@/lib/db";

// Invented lots, both in EUR (no FX request): 10 × 100 and 5 × 40.
const lot = (id: string, ticker: string, purchasePrice: number, shares: number): Position => ({
  id,
  ticker,
  companyName: `${ticker} Test Co`,
  purchasePrice,
  shares,
  currency: "EUR",
  purchasedAt: "2026-01-10T00:00:00.000Z",
  createdAt: "2026-01-10T00:00:00.000Z",
});

describe("the daily portfolio snapshot", () => {
  beforeEach(() => {
    created.length = 0;
    previous.row = null;
    closedLots.rows = [];
    dividendMock.fn = null;
    getQuoteMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("values every open lot at its quote", async () => {
    getQuoteMock.mockImplementation(async (ticker: string) => ({ regularMarketPrice: ticker === "ORNT" ? 120 : 50 }));
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10), lot("p2", "FNCT", 40, 5)]);

    expect(created[0].totalEur).toBeCloseTo(1450, 10);
    expect(created[0].costEur).toBeCloseTo(1200, 10);
  });

  it("a ticker with no quote that was never valued is left out of value and cost, and recorded without a price: never a holding worth 0", async () => {
    getQuoteMock.mockImplementation(async (ticker: string) => {
      if (ticker === "FNCT") throw new Error("No price available on Yahoo Finance for this ticker.");
      return { regularMarketPrice: 120 };
    });
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10), lot("p2", "FNCT", 40, 5)]);

    expect(created[0].totalEur).toBeCloseTo(1200, 10);
    expect(created[0].costEur).toBeCloseTo(1000, 10);
    const data = JSON.parse(created[0].data) as SnapshotData;
    const unpriced = data.entries.find((e) => e.ticker === "FNCT");
    expect(unpriced?.currentPrice).toBeNull();
    expect(unpriced?.valueEur).toBeNull();
    expect(unpriced?.priceCarried).toBeUndefined();
  });

  const noQuoteFor = (missing: string) => async (ticker: string) => {
    if (ticker === missing) throw new Error("No price available on Yahoo Finance for this ticker.");
    return { regularMarketPrice: 120 };
  };
  const entry = (ticker: string, currency: string, currentPrice: number | null, fxRate: number | null) =>
    ({ positionId: "x", ticker, currency, shares: 1, purchasePrice: 1, currentPrice, fxRate, valueEur: null, costEur: null });

  it("a ticker with no quote keeps the last snapshot's price, flagged: value and cost stay in the totals", async () => {
    previous.row = { data: JSON.stringify({ dividendsEur: 0, entries: [entry("FNCT", "EUR", 44, 1)] }) };
    getQuoteMock.mockImplementation(noQuoteFor("FNCT"));
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10), lot("p2", "FNCT", 40, 5)]);

    // 10 × 120 + 5 × 44, against a cost of 10 × 100 + 5 × 40: no step in the cost line.
    expect(created[0].totalEur).toBeCloseTo(1420, 10);
    expect(created[0].costEur).toBeCloseTo(1200, 10);
    const data = JSON.parse(created[0].data) as SnapshotData;
    expect(data.entries.find((e) => e.ticker === "FNCT")).toMatchObject({ currentPrice: 44, priceCarried: true });
    expect(data.entries.find((e) => e.ticker === "ORNT")?.priceCarried).toBeUndefined();
  });

  it("carries a price only for the same ticker in the same currency", async () => {
    previous.row = { data: JSON.stringify({ dividendsEur: 0, entries: [entry("FNCT", "GBP", 44, 0.85)] }) };
    getQuoteMock.mockImplementation(noQuoteFor("FNCT"));
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10), lot("p2", "FNCT", 40, 5)]);

    expect(created[0].costEur).toBeCloseTo(1000, 10);
    expect((JSON.parse(created[0].data) as SnapshotData).entries.find((e) => e.ticker === "FNCT")?.currentPrice).toBeNull();
  });

  it("a currency with no rate today keeps the last snapshot's rate, flagged", async () => {
    previous.row = { data: JSON.stringify({ dividendsEur: 0, entries: [entry("ORNT", "USD", 100, 1.25)] }) };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), currency: "USD" }]);

    // 10 × 120 / 1.25 and 10 × 100 / 1.25.
    expect(created[0].totalEur).toBeCloseTo(960, 10);
    expect(created[0].costEur).toBeCloseTo(800, 10);
    expect((JSON.parse(created[0].data) as SnapshotData).entries[0]).toMatchObject({ fxRate: 1.25, fxCarried: true });
  });

  it("writes no snapshot when no holding can be valued and no sale is to record: never a 0 / 0 row", async () => {
    getQuoteMock.mockRejectedValue(new Error("Yahoo Finance rate limit reached. Retry in 30-60 seconds."));
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10)]);

    expect(created).toHaveLength(0);
  });

  it("over four days (quoted, no quote, no quote, quoted again) the cost never steps", async () => {
    const lots = [lot("p1", "ORNT", 100, 10), lot("p2", "FNCT", 40, 5)];
    const days = [async () => ({ regularMarketPrice: 120 }), noQuoteFor("FNCT"), noQuoteFor("FNCT"), async () => ({ regularMarketPrice: 120 })];
    for (const quote of days) {
      getQuoteMock.mockImplementation(quote);
      await createSnapshotForUser("u1", lots);
      previous.row = { data: created[created.length - 1].data };
    }

    expect(created.map((row) => row.costEur)).toEqual([1200, 1200, 1200, 1200]);
    // The third day carries a price that was itself carried.
    expect((JSON.parse(created[2].data) as SnapshotData).entries.find((e) => e.ticker === "FNCT")).toMatchObject({ currentPrice: 120, priceCarried: true });
    expect((JSON.parse(created[3].data) as SnapshotData).entries.find((e) => e.ticker === "FNCT")?.priceCarried).toBeUndefined();
  });

  it("does not carry a price of 0 from an older snapshot", async () => {
    previous.row = { data: JSON.stringify({ dividendsEur: 0, entries: [entry("FNCT", "EUR", 0, 1)] }) };
    getQuoteMock.mockImplementation(noQuoteFor("FNCT"));
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10), lot("p2", "FNCT", 40, 5)]);

    expect(created[0].costEur).toBeCloseTo(1000, 10);
  });

  const noQuote = new Error("Yahoo Finance rate limit reached. Retry in 30-60 seconds.");
  const sold = (currency: string) => ({ id: "c1", ticker: "LMRA", currency, purchasePrice: 100, sellPrice: 120, shares: 5 });

  it("records a sale even on a day no holding can be valued", async () => {
    closedLots.rows = [sold("EUR")];
    getQuoteMock.mockRejectedValue(noQuote);
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10)]);

    expect(created).toHaveLength(1);
    expect((JSON.parse(created[0].data) as SnapshotData).realizedEur).toBeCloseTo(100, 10);
    // Flagged, and in the snapshot's own transaction, or the sale would be counted again every evening.
    const flag = { where: { id: { in: ["c1"] } }, data: { realizedRecorded: true } };
    expect(db.position.updateMany).toHaveBeenCalledWith(flag);
    expect(vi.mocked(db.$transaction).mock.calls.at(-1)?.[0]).toEqual([expect.anything(), flag]);
  });

  it("converts a sale in another currency at the day's rate: realized result and proceeds", async () => {
    closedLots.rows = [sold("USD")];
    // Yesterday's rate is another one: a sale is recorded once, at the day's rate only.
    previous.row = { data: JSON.stringify({ dividendsEur: 0, entries: [entry("ORNT", "USD", 100, 2)] }) };
    vi.stubGlobal("fetch", ratesFor({ USD: 1.25 }));
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10)]);

    // 5 × (120 − 100) USD / 1.25, and 5 × 120 USD / 1.25.
    const data = JSON.parse(created[0].data) as SnapshotData;
    expect(data.realizedEur).toBeCloseTo(80, 10);
    expect(data.realizedEntries?.[0]).toMatchObject({ ticker: "LMRA", realizedEur: 80, proceedsEur: 480 });
  });

  it("leaves a sale unrecorded on a day without its rate, even when the latest snapshot has one", async () => {
    closedLots.rows = [sold("USD")];
    previous.row = { data: JSON.stringify({ dividendsEur: 0, entries: [entry("ORNT", "USD", 100, 2)] }) };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [lot("p1", "ORNT", 100, 10)]);

    const data = JSON.parse(created[0].data) as SnapshotData;
    expect(data.realizedEur ?? 0).toBe(0);
    expect(data.realizedEntries ?? []).toEqual([]);
  });

  it("a rate the dividend's request brought records the day's sale too, when the lots' request failed", async () => {
    closedLots.rows = [sold("USD")];
    dividendMock.fn = () => ({ amount: 1, currency: "USD" });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ rates: { USD: 1.25 } }) });
    vi.stubGlobal("fetch", fetchMock);
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), isin: "IT0000000001" }]);

    expect((JSON.parse(created[0].data) as SnapshotData).realizedEur).toBeCloseTo(80, 10);
  });

  it("writes no row for a sale that cannot be recorded yet when nothing is held: no 0 / 0 day after day", async () => {
    closedLots.rows = [sold("USD")];
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    await createSnapshotForUser("u1", [{ ...lot("c1", "LMRA", 100, 5), currency: "USD", closedAt: "2026-12-01T00:00:00.000Z", sellPrice: 120 }]);

    expect(created).toHaveLength(0);
  });

  it("records a dividend paid today even on a day no holding can be valued", async () => {
    dividendMock.fn = () => ({ amount: 2, currency: "EUR" });
    getQuoteMock.mockRejectedValue(noQuote);
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), isin: "IT0000000001" }]);

    expect(created).toHaveLength(1);
    expect((JSON.parse(created[0].data) as SnapshotData).dividendsEur).toBeCloseTo(20, 10);
  });

  it("converts a dividend at the last snapshot's rate when today has none", async () => {
    previous.row = { data: JSON.stringify({ dividendsEur: 0, entries: [entry("ORNT", "USD", 100, 1.25)] }) };
    dividendMock.fn = () => ({ amount: 1, currency: "USD" });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), currency: "USD", isin: "US0000000001" }]);

    // 10 × 1 USD / 1.25.
    expect((JSON.parse(created[0].data) as SnapshotData).dividendsEur).toBeCloseTo(8, 10);
  });

  it("asks for the rate of a dividend paid in a currency no lot is held in", async () => {
    dividendMock.fn = () => ({ amount: 1, currency: "USD" });
    const fetchMock = vi.fn(async (_url: string) => ({ ok: true, json: async () => ({ rates: { USD: 1.25 } }) }));
    vi.stubGlobal("fetch", fetchMock);
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), isin: "IT0000000001" }]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("symbols=USD");
    expect((JSON.parse(created[0].data) as SnapshotData).dividendsEur).toBeCloseTo(8, 10);
  });

  const ratesFor = (table: Record<string, number>) =>
    vi.fn(async (url: string) => {
      const symbols = new URL(url).searchParams.get("symbols")!.split(",");
      return { ok: true, json: async () => ({ rates: Object.fromEntries(symbols.filter((s) => s in table).map((s) => [s, table[s]])) }) };
    });

  it("asks for a dividend's currency apart from the lots' ones", async () => {
    dividendMock.fn = () => ({ amount: 1, currency: "GBP" });
    const fetchMock = ratesFor({ USD: 1.25, GBP: 0.8 });
    vi.stubGlobal("fetch", fetchMock);
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), currency: "USD", isin: "US0000000001" }]);

    expect(fetchMock.mock.calls.map((call) => new URL(call[0]).searchParams.get("symbols"))).toEqual(["USD", "GBP"]);
    // 10 × 1 GBP / 0.8.
    expect((JSON.parse(created[0].data) as SnapshotData).dividendsEur).toBeCloseTo(12.5, 10);
  });

  it("makes no second request for a currency the lots' request already brought", async () => {
    dividendMock.fn = () => ({ amount: 1, currency: "USD" });
    const fetchMock = ratesFor({ USD: 1.25 });
    vi.stubGlobal("fetch", fetchMock);
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), currency: "USD", isin: "US0000000001" }]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((JSON.parse(created[0].data) as SnapshotData).dividendsEur).toBeCloseTo(8, 10);
  });

  it("a rate the dividend's request brought values the lot too, when the lots' request failed", async () => {
    dividendMock.fn = () => ({ amount: 1, currency: "USD" });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ rates: { USD: 1.25 } }) });
    vi.stubGlobal("fetch", fetchMock);
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), currency: "USD", isin: "US0000000001" }]);

    expect(created[0].totalEur).toBeCloseTo(960, 10);
    expect((JSON.parse(created[0].data) as SnapshotData).entries[0].fxCarried).toBeUndefined();
  });

  it("skips a dividend whose currency is no code, with a warning and no request", async () => {
    dividendMock.fn = () => ({ amount: 1, currency: "FRANCO SVIZZERO" });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getQuoteMock.mockResolvedValue({ regularMarketPrice: 120 });
    await createSnapshotForUser("u1", [{ ...lot("p1", "ORNT", 100, 10), isin: "IT0000000001" }]);

    expect(fetchMock).not.toHaveBeenCalled();
    expect((JSON.parse(created[0].data) as SnapshotData).dividendsEur).toBe(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("FRANCO SVIZZERO"));
    warn.mockRestore();
  });
});
