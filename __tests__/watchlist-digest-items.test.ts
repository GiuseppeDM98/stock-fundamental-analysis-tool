import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { DigestItem, ValuedItem } from "@/lib/email";

const sent: { items: DigestItem[] }[] = [];
const rows = vi.hoisted(() => ({ analyses: [] as unknown[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/email", () => ({
  sendWatchlistDigest: vi.fn(async (mail: { items: DigestItem[] }) => {
    sent.push({ items: mail.items });
  }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: vi.fn(async () => ({ id: "u1", email: "u1@example.test", watchlistEmail: null, watchlistEnabled: true })) },
    watchlistItem: {
      findMany: vi.fn(async () => [{ ticker: "PNGL", companyName: "Pangolino Test Co", mosPercent: 0.1, addedAt: new Date("2026-10-01") }]),
    },
    position: { findMany: vi.fn(async () => []) },
    earningsEstimate: { findMany: vi.fn(async () => []) },
    analysis: { findMany: vi.fn(async () => rows.analyses) },
  },
}));

import { runWatchlistAnalysisForUser } from "@/lib/watchlist-analysis";
import { notValuable } from "./unvaluable-test-helpers";

// Invented figures, margin 25: the report buys at 52.5 / 75 / 93.75 (worth 70 / 100 / 125);
// three lenses at 60 / 90 / 105 (worth 80 / 120 / 140) stand beside it.
const ANALYSIS = {
  id: "an1",
  ticker: "PNGL",
  runStatus: "done",
  mosPercent: 25,
  currency: "EUR",
  valuationMethod: "DCF",
  fairValueBear: 52.5,
  fairValueBase: 75,
  fairValueBull: 93.75,
  reviewFairValueBear: 45,
  reviewFairValueBase: 60,
  reviewFairValueBull: 75,
  optimistFairValueBear: 67.5,
  optimistFairValueBase: 90,
  optimistFairValueBull: 112.5,
  qualityFairValueBear: 78.75,
  qualityFairValueBase: 105,
  qualityFairValueBull: 131.25,
  createdAt: new Date("2026-10-02T00:00:00.000Z"),
};

/** The one card sent, of a ticker its analysis values. */
function valuedItem(): ValuedItem {
  const [item] = sent.at(-1)!.items;
  if (item.kind !== "valued") throw new Error("the card is not a valued one");
  return item;
}

function stubQuote(price: number, currency = "EUR") {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: price, currency }) })));
}

describe("the watchlist digest's rows", () => {
  beforeEach(() => {
    sent.length = 0;
    rows.analyses = [ANALYSIS];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("the Analysis row, the buy target and the distance are the report's own; the lenses give a range", async () => {
    stubQuote(95);
    await runWatchlistAnalysisForUser("u1");

    const item = valuedItem();
    expect(item.fairValueBear).toBeCloseTo(70, 10);
    expect(item.fairValueBase).toBeCloseTo(100, 10);
    expect(item.fairValueBull).toBeCloseTo(125, 10);
    expect(item.lensRange).toEqual({ low: 80, high: 140, count: 3 });
    // The analysis's 25%, not the 10% an old watchlist row still holds (that would be 90).
    expect(item.adjustedBase).toBe(75);
    expect(item.mosPercent).toBe(0.25);
    // (95 − 75) / 75, positive above the buy target.
    expect(item.upside).toBeCloseTo(0.266667, 6);
    expect(item.verdict).toBe("watch");
    expect(item.currencyMismatch).toBe(false);
  });

  it("a quote of 0 is no price: no verdict and no distance, and no currency note", async () => {
    // In another currency than the analysis: before, that alone raised the currency note.
    stubQuote(0, "USD");
    await runWatchlistAnalysisForUser("u1");

    const item = valuedItem();
    expect(item.verdict).toBeNull();
    expect(item.upside).toBeNull();
    expect(item.currencyMismatch).toBe(false);
  });

  it("a quote route that answers 400 (no price for the ticker) leaves the row without a price", async () => {
    // A price in the body too: a failed answer is never read for one.
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: "No price available on Yahoo Finance for this ticker.", regularMarketPrice: 95, currency: "EUR" }) })));
    await runWatchlistAnalysisForUser("u1");

    const item = valuedItem();
    expect(item.currentPrice).toBeNull();
    expect(item.verdict).toBeNull();
    expect(item.upside).toBeNull();
    expect(item.currencyMismatch).toBe(false);
  });

  it("a ticker whose latest analysis could not value it has its reasons, and nothing of the older one", async () => {
    stubQuote(60);
    rows.analyses = [{ ...notValuable({ id: "nv", ticker: "PNGL" }), createdAt: new Date("2026-10-20T00:00:00.000Z") }, ANALYSIS];
    await runWatchlistAnalysisForUser("u1");
    const [item] = sent[0].items;
    expect(item).toEqual({
      kind: "unvaluable",
      reasons: ["samples_disagree"],
      ticker: "PNGL",
      companyName: "Pangolino Test Co",
      currency: "EUR",
      priceCurrency: "EUR",
      currentPrice: 60,
      analysisDate: "2026-10-20T00:00:00.000Z",
      holdingShares: null,
      holdingWeightedAvgCost: null,
      holdingCurrency: null,
      nextEarningsDate: null,
      earningsConfidence: null,
    });
  });

  it("carries the reliability of the verdict, and none without a price to give one", async () => {
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.75, intrinsic });
    // The lenses' bases (80, 120, 140) leave the valuations' range, and those are 40% apart.
    const resultJson = JSON.stringify({
      method: "DCF", sector: "Test", currency: "EUR", bear: scenario(70), base: scenario(100), bull: scenario(125),
      run: { samples: [80, 100, 120].map((base) => ({ method: "DCF", bear: base - 10, base, bull: base + 10 })), failedGates: [] },
    });
    rows.analyses = [{ ...ANALYSIS, resultJson }];
    for (const [currency, reliability] of [["EUR", "low"], ["USD", null]] as const) {
      stubQuote(60, currency);
      await runWatchlistAnalysisForUser("u1");
      expect(valuedItem().reliability).toBe(reliability);
    }
    rows.analyses = [ANALYSIS];
    stubQuote(60);
    await runWatchlistAnalysisForUser("u1");
    expect(valuedItem().reliability).toBeNull();
  });
});
