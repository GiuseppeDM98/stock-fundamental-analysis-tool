import { describe, expect, it, vi } from "vitest";

// The adapter builds its client at module load: the class is replaced before the import.
const chartMock = vi.hoisted(() => vi.fn());
const quoteMock = vi.hoisted(() => vi.fn());
vi.mock("yahoo-finance2", () => ({
  default: class {
    chart = chartMock;
    quote = quoteMock;
  },
}));

import { buildIsolatedEnv } from "../e2e/support/env";
import { extractRawNumber, getPriceHistory, getQuote, mapFundamentalsFromTimeSeries, NO_PRICE_MESSAGE } from "../lib/yahoo-client";

describe("yahoo mapper", () => {
  it("extractRawNumber handles both numeric and {raw} shapes", () => {
    expect(extractRawNumber(12)).toBe(12);
    expect(extractRawNumber({ raw: 34, fmt: "34" })).toBe(34);
    expect(extractRawNumber({ fmt: "n/a" })).toBeNull();
  });

  it("maps fundamentalsTimeSeries entries with null-safe fallbacks", () => {
    const entries = [
      {
        date: new Date("2024-09-30T00:00:00Z"),
        totalRevenue: 391035000000,
        EBIT: 123216000000,
        netIncome: 93736000000,
        freeCashFlow: 108807000000,
        operatingCashFlow: 118254000000,
        capitalExpenditure: -9447000000,
      },
      {
        date: new Date("2023-09-30T00:00:00Z"),
        totalRevenue: 383285000000,
        operatingIncome: 114301000000,
        netIncome: 96995000000,
        // freeCashFlow missing — should fallback to operatingCashFlow + capitalExpenditure
        operatingCashFlow: 110543000000,
        capitalExpenditure: -10959000000,
      },
    ];

    const ratios = { pe: 19, pb: 7, ps: 4, evEbitda: 13 };
    const mapped = mapFundamentalsFromTimeSeries("AAPL", entries, ratios, "USD");

    expect(mapped.ticker).toBe("AAPL");
    expect(mapped.currency).toBe("USD");
    // Most recent year first (descending sort)
    expect(mapped.annual[0].year).toBe(2024);
    expect(mapped.annual[0].revenue).toBe(391035000000);
    expect(mapped.annual[0].ebit).toBe(123216000000);
    expect(mapped.annual[0].fcf).toBe(108807000000);
    expect(mapped.annual[0].operatingMargin).toBeCloseTo(0.315, 2);
    // Second entry uses operatingIncome fallback and FCF approximation
    expect(mapped.annual[1].ebit).toBe(114301000000);
    expect(mapped.annual[1].fcf).toBe(110543000000 + -10959000000);
    expect(mapped.ratios.pe).toBe(19);
  });

  it("builds annualBalanceSheet from fundamentalsTimeSeries balance sheet fields", () => {
    const entries = [
      {
        date: new Date("2024-09-30T00:00:00Z"),
        totalRevenue: 391035000000,
        EBIT: 123216000000,
        netIncome: 93736000000,
        freeCashFlow: 108807000000,
        operatingCashFlow: 118254000000,
        capitalExpenditure: -9447000000,
        totalAssets: 364980000000,
        currentAssets: 143566000000,
        currentLiabilities: 176392000000,
        longTermDebt: 85750000000,
        stockholdersEquity: -3774000000,   // Apple has negative equity due to buybacks
        retainedEarnings: -19154000000,
        cashAndCashEquivalents: 29943000000,
        grossProfit: 180683000000,
        ordinarySharesNumber: 15204137000,
      },
    ];

    const ratios = { pe: 30, pb: null, ps: 7, evEbitda: null };
    const mapped = mapFundamentalsFromTimeSeries("AAPL", entries, ratios, "USD");

    expect(mapped.annualBalanceSheet).toHaveLength(1);
    const bs = mapped.annualBalanceSheet[0];
    expect(bs.year).toBe(2024);
    expect(bs.totalAssets).toBe(364980000000);
    expect(bs.totalEquity).toBe(-3774000000);    // negative equity is valid
    expect(bs.longTermDebt).toBe(85750000000);
    expect(bs.retainedEarnings).toBe(-19154000000);
    expect(bs.cash).toBe(29943000000);

    // grossProfit and sharesOutstanding extracted into annual point
    expect(mapped.annual[0].grossProfit).toBe(180683000000);
    expect(mapped.annual[0].sharesOutstanding).toBe(15204137000);
  });

  it("skips entries without totalRevenue or date", () => {
    const entries = [
      { date: new Date("2024-09-30T00:00:00Z"), totalRevenue: 100000 },
      { date: new Date("2023-09-30T00:00:00Z") }, // no revenue
      { totalRevenue: 50000 }, // no date
    ];

    const ratios = { pe: null, pb: null, ps: null };
    const mapped = mapFundamentalsFromTimeSeries("XYZ", entries, ratios, "EUR");

    expect(mapped.annual.length).toBe(1);
    expect(mapped.annual[0].year).toBe(2024);
  });
});

describe("getPriceHistory", () => {
  it("maps the daily quotes, drops the days without a close and reads the currency from meta", async () => {
    chartMock.mockResolvedValue({
      meta: { currency: "EUR" },
      quotes: [
        { date: new Date("2026-01-02T08:00:00Z"), close: 10 },
        { date: new Date("2026-01-05T08:00:00Z"), close: null },
        { date: new Date("2026-01-06T08:00:00Z"), close: 12 },
      ],
    });

    const history = await getPriceHistory(" test.mi ", "1y");

    expect(history).toEqual({
      ticker: "TEST.MI",
      currency: "EUR",
      range: "1y",
      points: [
        { date: "2026-01-02", close: 10 },
        { date: "2026-01-06", close: 12 },
      ],
    });
    const [symbol, options] = chartMock.mock.calls[0];
    expect(symbol).toBe("TEST.MI");
    expect(options.interval).toBe("1d");
    // One year back, give or take the test's own milliseconds.
    expect(Date.now() - options.period1.getTime()).toBeGreaterThanOrEqual(365 * 86_400_000);
    expect(Date.now() - options.period1.getTime()).toBeLessThan(366 * 86_400_000);
  });

  it("turns a rate limit into the message the routes answer 503 on", async () => {
    chartMock.mockRejectedValue(new Error("HTTP 429 Too Many Requests"));

    await expect(getPriceHistory("TEST", "5y")).rejects.toThrow(/rate limit/);
  }, 10_000);
});

describe("getQuote", () => {
  it("returns the quote of a priced ticker with its fields normalized", async () => {
    quoteMock.mockResolvedValueOnce({ symbol: "eni.mi", shortName: "Eni", currency: "EUR", fullExchangeName: "Milan", regularMarketPrice: 14.2 });
    const quote = await getQuote("ENI.MI");
    expect(quote).toMatchObject({ ticker: "ENI.MI", shortName: "Eni", currency: "EUR", regularMarketPrice: 14.2 });
  });

  it.each([
    ["no price field", {}],
    ["a price of 0", { regularMarketPrice: 0 }],
    ["a negative price", { regularMarketPrice: -1 }],
    ["a price that is not a number", { regularMarketPrice: Number.NaN }],
  ])("throws on %s: a quote without a positive price is no quote", async (_label, fields) => {
    quoteMock.mockResolvedValueOnce({ symbol: "SUSP", shortName: "Suspended plc", currency: "GBp", ...fields });
    await expect(getQuote("SUSP")).rejects.toThrow(NO_PRICE_MESSAGE);
  });
});

describe("getQuote — what kind of instrument it is", () => {
  const quoted = (extra: object) => quoteMock.mockReset().mockResolvedValue({ symbol: "X", regularMarketPrice: 10, currency: "EUR", ...extra });

  it("passes Yahoo's type as it is, and null when it gives none", async () => {
    quoted({ quoteType: "ETF" });
    expect((await getQuote("X")).quoteType).toBe("ETF");
    quoted({});
    expect((await getQuote("X")).quoteType).toBeNull();
  });

  it("the browser suite's environment keeps the server off Yahoo", () => {
    expect(buildIsolatedEnv().E2E_NO_YAHOO).toBe("1");
  });

  it("in the browser suite fails at once, without asking Yahoo", async () => {
    quoted({ quoteType: "EQUITY" });
    vi.stubEnv("E2E_NO_YAHOO", "1");
    try {
      await expect(getQuote("X")).rejects.toThrow("Ticker not found or unavailable on Yahoo Finance.");
      expect(quoteMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
