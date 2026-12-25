import { describe, it, expect } from "vitest";
import { renderWatchlistDigestHtml, type DigestItem } from "@/lib/email";

// Invented: a stock worth 12.34 bought at 9.87, quoted at 11.
const item = (overrides: Partial<DigestItem> = {}): DigestItem => ({
  ticker: "QKKA",
  companyName: "Quokka Test Co",
  method: "DCF",
  currency: "EUR",
  priceCurrency: "EUR",
  currencyMismatch: false,
  fairValueBear: 8,
  fairValueBase: 12.34,
  fairValueBull: 1234.5,
  analysts: [{ angle: "skeptic", bear: 0.4321, base: 10, bull: 14 }],
  consensusBear: null,
  consensusBase: null,
  consensusBull: null,
  currentPrice: 11,
  mosPercent: 0.2,
  adjustedBase: 9.87,
  upside: (11 - 9.87) / 9.87,
  status: "over",
  reliability: "low",
  analysisDate: "2026-10-01T00:00:00.000Z",
  holdingShares: 10,
  holdingWeightedAvgCost: 9.5,
  holdingCurrency: "EUR",
  nextEarningsDate: null,
  earningsConfidence: null,
  ...overrides,
});
const textOf = (overrides?: Partial<DigestItem>) =>
  renderWatchlistDigestHtml({ runDate: "2026-12-25", items: [item(overrides)] }).replace(/<[^>]+>/g, "").replace(/\s+/g, " ");

describe("watchlist digest — reliability and estimates", () => {
  it.each([["low", "bassa"], ["medium", "media"], ["high", "alta"]] as const)("%s reads «affidabilità %s» right after the distance", (reliability, word) => {
    expect(textOf({ reliability })).toContain(`11.4% sopra il buy target (analisi) · affidabilità ${word}`);
  });

  it("says nothing without one", () => {
    expect(textOf({ reliability: null })).not.toContain("affidabilità");
  });

  it("keeps it beside the verdict when there is no distance to print", () => {
    expect(textOf({ upside: null, adjustedBase: 0 })).toContain("— · affidabilità bassa");
  });

  it("writes estimates to three figures with the currency after, and prices as before", () => {
    const text = textOf();
    for (const estimate of ["8,00 EUR", "12,3 EUR", "1230 EUR", "0,432 EUR", "10,0 EUR"]) expect(text).toContain(estimate);
    expect(text).toContain("(analisi base −20%): 9,87 EUR");
    expect(text).toContain("€11.00");
    expect(text).toContain("PMC €9.50");
  });

  it("writes a price under 1 with up to four decimals", () => {
    const text = textOf({ currentPrice: 0.102, holdingWeightedAvgCost: 0.0985 });
    expect(text).toContain("€0.102 ");
    expect(text).toContain("PMC €0.0985");
  });
});
