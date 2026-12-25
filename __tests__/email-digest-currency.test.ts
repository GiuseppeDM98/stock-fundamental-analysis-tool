import { describe, it, expect, vi, beforeEach } from "vitest";

const sendMock = vi.hoisted(() => vi.fn(async (_email: { html: string }) => ({})));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

import { sendWatchlistDigest, type DigestItem } from "@/lib/email";

// Round, invented figures: buy target 80 on intrinsic 100, a lot of 10 shares at 50.
function item(overrides: Partial<DigestItem>): DigestItem {
  return {
    ticker: "ORNT",
    companyName: "Orient Co",
    method: "DCF",
    currency: "GBP",
    priceCurrency: "GBP",
    currencyMismatch: false,
    fairValueBear: 70,
    fairValueBase: 100,
    fairValueBull: 130,
    analysts: [],
    consensusBear: null,
    consensusBase: null,
    consensusBull: null,
    currentPrice: 60,
    mosPercent: 0.2,
    adjustedBase: 80,
    upside: (60 - 80) / 80,
    status: "under",
    reliability: null,
    analysisDate: "2026-10-01T00:00:00.000Z",
    holdingShares: 10,
    holdingWeightedAvgCost: 50,
    holdingCurrency: "GBP",
    nextEarningsDate: null,
    earningsConfidence: null,
    ...overrides,
  };
}

async function renderDigest(overrides: Partial<DigestItem>): Promise<string> {
  await sendWatchlistDigest({ to: "owner@example.com", runDate: "2026-10-29", items: [item(overrides)] });
  return sendMock.mock.calls[sendMock.mock.calls.length - 1][0].html;
}

describe("watchlist digest — a price is weighed only in its own currency", () => {
  beforeEach(() => {
    sendMock.mockClear();
  });

  it("a quote in GBp against an analysis in GBP: no distance and no P&L, a note naming both", async () => {
    // 6000 pence is 60 pounds, but the digest never converts.
    const html = await renderDigest({
      currentPrice: 6000,
      priceCurrency: "GBp",
      currencyMismatch: true,
      upside: null,
      status: "unknown",
    });

    expect(html).toContain("quotazione in GBp, analisi in GBP: nessun confronto");
    expect(html).not.toMatch(/[+-]\d+\.\d%/);
  });

  it("the same price in the analysis's and the lots' currency gets its distance and its P&L (positive control)", async () => {
    const html = await renderDigest({});

    expect(html).not.toContain("nessun confronto");
    // (60 − 50) / 50 = +20.0% on the lot.
    expect(html).toContain("+20.0%");
    // (60 − 80) / 80: the price is a quarter under the buy target.
    expect(html).toContain("25.0% sotto il buy target (analisi)");
  });

  it("a price above the consensus buy target reads its distance on the buy target, as 'sopra'", async () => {
    // Buy target 82.50 (consensus), price 95: (95 − 82.50) / 82.50 = 15.2%.
    const html = await renderDigest({
      currency: "EUR",
      priceCurrency: "EUR",
      consensusBear: 82.5,
      consensusBase: 110,
      consensusBull: 137.5,
      currentPrice: 95,
      mosPercent: 0.25,
      adjustedBase: 82.5,
      upside: (95 - 82.5) / 82.5,
      status: "over",
      holdingShares: null,
      holdingWeightedAvgCost: null,
      holdingCurrency: null,
    });

    expect(html).toContain("15.2% sopra il buy target (consenso)");
    expect(html).not.toContain("sotto il buy target");
  });

  it("the price is written in its own currency, the values in the analysis's", async () => {
    const html = await renderDigest({ currentPrice: 60, priceCurrency: "USD", currencyMismatch: true, upside: null, status: "unknown" });

    expect(html).toContain("$60.00");
    expect(html).not.toContain("£60.00");
    // The buy target stays in the analysis's currency.
    expect(html).toContain("80,0 GBP");
  });

  it("lots in another currency than the quote: the holding line stays, its P&L does not", async () => {
    const html = await renderDigest({ holdingCurrency: "EUR" });

    expect(html).toContain("In portafoglio:");
    expect(html).not.toContain("+20.0%");
  });
});

describe("watchlist digest — whose margin the buy target line names", () => {
  it("prints the analysis's margin and says it is the analysis's", async () => {
    const html = await renderDigest({ mosPercent: 0.3, adjustedBase: 70 });
    expect(html).toContain("analisi base −30%");
    expect(html).toContain("scontato del margine di sicurezza dell'analisi");
    expect(html).not.toContain("tuo margine");
  });
});
