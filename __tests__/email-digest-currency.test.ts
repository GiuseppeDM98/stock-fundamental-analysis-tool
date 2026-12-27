import { describe, it, expect, vi, beforeEach } from "vitest";

const sendMock = vi.hoisted(() => vi.fn(async (_email: { html: string }) => ({})));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

import { sendWatchlistDigest, type ValuedItem } from "@/lib/email";

// Round, invented figures: buy target 80 on intrinsic 100, a lot of 10 shares at 50.
function item(overrides: Partial<ValuedItem>): ValuedItem {
  return {
    kind: "valued",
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
    lensRange: null,
    currentPrice: 60,
    mosPercent: 0.2,
    adjustedBase: 80,
    upside: (60 - 80) / 80,
    verdict: "buy",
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

async function renderDigest(overrides: Partial<ValuedItem>): Promise<string> {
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
      verdict: null,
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
    expect(html).toContain("25.0% sotto il buy target<");
  });

  it("a price above the buy target reads its distance on it, as 'sopra', whatever the lenses say", async () => {
    // Buy target 82.50, price 95: (95 − 82.50) / 82.50 = 15.2%.
    const html = await renderDigest({
      currency: "EUR",
      priceCurrency: "EUR",
      analysts: [{ angle: "skeptic", bear: 60, base: 80, bull: 100 }],
      lensRange: { low: 80, high: 80, count: 1 },
      currentPrice: 95,
      mosPercent: 0.25,
      adjustedBase: 82.5,
      upside: (95 - 82.5) / 82.5,
      verdict: "over",
      holdingShares: null,
      holdingWeightedAvgCost: null,
      holdingCurrency: null,
    });

    expect(html).toContain("15.2% sopra il buy target<");
    expect(html).not.toContain("sotto il buy target");
  });

  it("the price is written in its own currency, the values in the analysis's", async () => {
    const html = await renderDigest({ currentPrice: 60, priceCurrency: "USD", currencyMismatch: true, upside: null, verdict: null });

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
    expect(html).toContain("Buy target (base −30%)");
    expect(html).toContain("fair value base dell'analisi scontato del suo margine di sicurezza");
    expect(html).not.toContain("tuo margine");
  });
});

describe("watchlist digest — the lenses beside the number", () => {
  const three: Partial<ValuedItem> = {
    analysts: [
      { angle: "skeptic", bear: 60, base: 80, bull: 100 },
      { angle: "optimist", bear: 110, base: 140, bull: 170 },
      { angle: "quality", bear: 90, base: 110, bull: 130 },
    ],
    lensRange: { low: 80, high: 140, count: 3 },
  };

  it("writes their range under the table, and says it is outside the buy price", async () => {
    const html = await renderDigest(three);
    expect(html).toContain("Lenti 80,0–140 (3): seconde opinioni, fuori dal prezzo d'acquisto");
    // One row each, and no row that averages them.
    for (const name of ["Scettico", "Rialzista", "Qualità"]) expect(html).toContain(`>${name}</td>`);
    expect(html.toLowerCase()).not.toContain("consenso");
  });

  it("writes one lens in the singular, and nothing without lenses", async () => {
    const one = await renderDigest({ analysts: three.analysts!.slice(0, 1), lensRange: { low: 80, high: 80, count: 1 } });
    expect(one).toContain("Lente 80,0 (1), sotto la valutazione: seconda opinione, fuori dal prezzo d'acquisto");
    expect(await renderDigest({})).not.toMatch(/Lent[ei] /);
  });

  it("says when every lens is on one side of the value", async () => {
    expect(await renderDigest({ ...three, fairValueBase: 150 })).toContain("Lenti 80,0–140 (3), tutte sotto la valutazione: seconde opinioni");
    expect(await renderDigest({ ...three, fairValueBase: 70 })).toContain("Lenti 80,0–140 (3), tutte sopra la valutazione: seconde opinioni");
  });
});

describe("watchlist digest — the verdict", () => {
  it.each([["buy", "BUY", "#6ee7b7"], ["watch", "WATCH", "#fcd34d"], ["over", "SOPRA FV", "#cbd5e1"]] as const)("%s carries the app's word and colour, %s", async (verdict, word, color) => {
    const html = await renderDigest({ verdict });
    // Emerald, amber and slate 300, as VERDICT_BADGE's classes.
    expect(html).toMatch(new RegExp(`;color:${color};[^>]*>${word}</span>`));
    // The note on an opportunity goes with BUY alone.
    expect(html.includes("Il prezzo è sotto il buy target")).toBe(verdict === "buy");
  });
});
