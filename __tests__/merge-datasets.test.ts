import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { mergeDatasets, secondaryWarningsKept } from "@/lib/datasets/merge-sources";
import { pasteSource } from "@/lib/grounding/merge";
import { emptyRowSources, type DataSource, type DatasetMeta, type FinancialDataset } from "@/types/dataset";
import { makeEstimateRow, makeExtract, makeFinancialsRow, makeMeta, makeMultiplesRow } from "./grounding-test-helpers";

// Invented, round figures.
const WEB: DataSource = { kind: "web", url: "https://ir.ornitorinco.example/ar-2025.pdf", title: "Annual report 2025", asOf: "2026-03", blockId: null, verified: true };
const NOW = new Date("2026-10-30T10:00:00Z");

function meta(origin: DatasetMeta["origin"]): DatasetMeta {
  return { ticker: "ORNT", createdAt: "2026-10-29T09:00:00.000Z", origin, pasteDatasetId: null, webDatasetId: null };
}

/** A paste with the FY2025 income statement only (revenue + EBITDA), in millions. */
function paste(overrides: Partial<FinancialDataset> = {}): FinancialDataset {
  return {
    ...makeExtract({
      meta: makeMeta({ reportingCurrency: "USD", units: "millions", latestPeriodLabel: "FY2025" }),
      financials: [makeFinancialsRow({ fiscalYear: 2025, revenue: 1000, ebitda: 200, sources: { ...emptyRowSources(), income: pasteSource("blk-1") } })],
      multiples: [makeMultiplesRow({ fiscalYear: 2025, pe: 20, source: pasteSource("blk-2") })],
      peers: [{ ticker: "PEER", companyName: "Peer (paste)", multiples: [makeMultiplesRow({ fiscalYear: 2025, pe: 15, source: pasteSource("blk-3") })] }],
    }),
    datasetMeta: meta("paste"),
    ...overrides,
  };
}

/** The web research: income, balance and cash flow for FY2024-2025, in millions. */
function web(overrides: Partial<FinancialDataset> = {}): FinancialDataset {
  const row = (fiscalYear: number, revenue: number) =>
    makeFinancialsRow({
      fiscalYear,
      revenue,
      ebitda: 200,
      eps: 2,
      netDebt: 300,
      sharesDiluted: 50,
      freeCashFlow: 90,
      sources: { ...emptyRowSources(), income: { ...WEB }, balance: { ...WEB }, cashFlow: { ...WEB } },
    });
  return {
    ...makeExtract({
      meta: makeMeta({ reportingCurrency: "USD", units: "millions", latestPeriodLabel: "FY2025" }),
      financials: [row(2024, 950), row(2025, 1080)],
      multiples: [makeMultiplesRow({ fiscalYear: 2024, pe: 19, source: { ...WEB } }), makeMultiplesRow({ fiscalYear: 2025, pe: 21, source: { ...WEB } })],
      estimates: [makeEstimateRow({ fiscalYear: 2026, revenue: 1150, source: { ...WEB } })],
      peers: [
        { ticker: "peer", companyName: "Peer (web)", multiples: [makeMultiplesRow({ fiscalYear: 2024, pe: 14, source: { ...WEB } }), makeMultiplesRow({ fiscalYear: 2025, pe: 16, source: { ...WEB } })] },
        { ticker: "OTHR", companyName: "Other", multiples: [makeMultiplesRow({ fiscalYear: 2025, pe: 12, source: { ...WEB } })] },
      ],
    }),
    datasetMeta: meta("web"),
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("mergeDatasets — the rows by profile", () => {
  const row = (overrides: object, source: DataSource) => makeFinancialsRow({ fiscalYear: 2025, sources: { ...emptyRowSources(), balance: { ...source }, income: { ...source } }, ...overrides });
  const bankPaste = (overrides: object) => paste({ ...makeExtract({ meta: makeMeta({ reportingCurrency: "USD", units: "thousands" }), financials: [row(overrides, pasteSource("blk-1"))] }), datasetMeta: meta("paste") });
  const bankWeb = (overrides: object) => web({ ...makeExtract({ meta: makeMeta({ reportingCurrency: "USD", units: "millions" }), financials: [row(overrides, WEB)] }), datasetMeta: meta("web") });

  it("rescales the amounts and the period-end shares, never the ratios", () => {
    const amounts = { tangibleBookValue: 1000, netInterestIncome: 350, regulatedAssetBase: 2000, sharesOutstanding: 100 };
    const ratios = { rote: 13, cet1Ratio: 15.2, costIncome: 48.5, costOfRisk: 0.45, combinedRatio: 94.1, solvencyRatio: 212 };
    const merged = mergeDatasets(bankPaste({}), bankWeb({ ...amounts, ...ratios })).dataset.financials[0];
    expect(merged).toMatchObject({ tangibleBookValue: 1_000_000, netInterestIncome: 350_000, regulatedAssetBase: 2_000_000, sharesOutstanding: 100_000, ...ratios });
  });

  it("fills from the web the ones a pasted statement lacks, and marks the statement as mixed", () => {
    const { dataset, warnings } = mergeDatasets(bankPaste({ totalEquity: 1_100_000 }), bankWeb({ totalEquity: 1100, cet1Ratio: 15.2, netDebt: 5 }));
    const merged = dataset.financials[0];
    expect(merged).toMatchObject({ totalEquity: 1_100_000, cet1Ratio: 15.2 });
    expect(merged.sources.balance).toMatchObject({ kind: "paste" });
    expect(merged.sources.mixed.balance).toBe(true);
    // The rows every company has keep the rule of the whole statement.
    expect(merged.netDebt).toBeNull();
    expect(warnings).toEqual([{ code: "value_ignored_secondary", severity: "info", fiscalYear: 2025, detail: "netDebt FY2025" }]);
  });

  it("keeps the web's statement beside a paste that has only the profile's rows of it", () => {
    const { dataset, warnings } = mergeDatasets(bankPaste({ rote: 12, sharesOutstanding: 99_000 }), bankWeb({ rote: 13, revenue: 700, netIncome: 200, eps: 2, totalEquity: 1100, cet1Ratio: 15 }));
    const merged = dataset.financials[0];
    expect(merged).toMatchObject({ rote: 12, sharesOutstanding: 99_000, revenue: 700_000, netIncome: 200_000, eps: 2, totalEquity: 1_100_000, cet1Ratio: 15 });
    expect(merged.sources).toMatchObject({ income: { kind: "web" }, balance: { kind: "web" }, mixed: { income: true, balance: true } });
    expect(warnings.map((w) => w.detail)).toEqual(["rote: 12 (paste) vs 13 (web)"]);
    // The web's EBITDA is still the one the server derived.
    const derived = [{ code: "ebitda_derived" as const, severity: "info" as const, fiscalYear: null, detail: "2025" }];
    const p = bankPaste({ rote: 12 });
    const w = bankWeb({ revenue: 700, ebitda: 300 });
    expect(secondaryWarningsKept(p, mergeDatasets(p, w).dataset, w, derived).warnings).toEqual([{ ...derived[0] }]);
  });

  it("joins two sides that have only the profile's rows, under the paste's source", () => {
    const merged = mergeDatasets(bankPaste({ cet1Ratio: 14 }), bankWeb({ tangibleBookValue: 1000 })).dataset.financials[0];
    expect(merged).toMatchObject({ cet1Ratio: 14, tangibleBookValue: 1_000_000, sources: { balance: { kind: "paste" }, mixed: { balance: true } } });
  });

  it("still names the page the research never opened, behind a row it filled", () => {
    const unopened = bankWeb({ tangibleBookValue: 1000 });
    unopened.financials[0].sources.balance = { ...WEB, verified: false };
    const p = bankPaste({ totalEquity: 1_100_000 });
    const kept = (from: FinancialDataset) => secondaryWarningsKept(p, mergeDatasets(p, from).dataset, from, []);
    expect(kept(unopened)).toEqual({ warnings: [{ code: "source_unverified", severity: "warn", fiscalYear: null, detail: WEB.url }], unverifiedUrls: [WEB.url] });
    expect(kept(bankWeb({ tangibleBookValue: 1000 })).unverifiedUrls).toEqual([]);
  });

  it("keeps the paste's own, and names a divergence", () => {
    const { dataset, warnings } = mergeDatasets(bankPaste({ cet1Ratio: 14 }), bankWeb({ cet1Ratio: 15.2 }));
    expect(dataset.financials[0].cet1Ratio).toBe(14);
    expect(warnings.map((w) => w.code)).toEqual(["value_conflict"]);
  });
});

describe("mergeDatasets", () => {
  it("takes a whole statement from the paste when it has any figure of it", () => {
    const { dataset } = mergeDatasets(paste(), web());
    const fy2025 = dataset.financials.find((r) => r.fiscalYear === 2025)!;
    expect(fy2025.revenue).toBe(1000);
    // The paste had no EPS or shares: the income statement is still the paste's, whole.
    expect(fy2025.eps).toBeNull();
    expect(fy2025.sharesDiluted).toBeNull();
    expect(fy2025.sources.income).toEqual(pasteSource("blk-1"));
    expect(fy2025.sources.mixed).toEqual({ income: false, balance: false, cashFlow: false });
  });

  it("fills a statement or a year the paste lacks from the web, with the web's source", () => {
    const { dataset } = mergeDatasets(paste(), web());
    const fy2025 = dataset.financials.find((r) => r.fiscalYear === 2025)!;
    expect(fy2025.netDebt).toBe(300);
    expect(fy2025.sources.balance).toEqual(WEB);
    expect(fy2025.freeCashFlow).toBe(90);
    expect(fy2025.sources.cashFlow).toEqual(WEB);
    expect(dataset.financials.map((r) => r.fiscalYear)).toEqual([2024, 2025]);
    expect(dataset.financials[0].revenue).toBe(950);
  });

  it("names each web figure dropped from a pasted statement, and a divergence above 1% as a conflict", () => {
    const { warnings } = mergeDatasets(paste(), web());
    expect(warnings).toContainEqual({ code: "value_ignored_secondary", severity: "info", fiscalYear: 2025, detail: "eps FY2025" });
    expect(warnings).toContainEqual({ code: "value_ignored_secondary", severity: "info", fiscalYear: 2025, detail: "sharesDiluted FY2025" });
    expect(warnings).toContainEqual({ code: "value_conflict", severity: "warn", fiscalYear: 2025, detail: "revenue: 1000 (paste) vs 1080 (web)" });
    // EBITDA agrees within 1%: no conflict.
    expect(warnings.some((w) => w.detail.startsWith("ebitda:"))).toBe(false);
  });

  it("takes whole multiples and estimate rows from the paste when it has the year, else from the web", () => {
    const { dataset } = mergeDatasets(paste(), web());
    expect(dataset.multiples.map((r) => [r.fiscalYear, r.pe, r.source?.kind])).toEqual([
      [2024, 19, "web"],
      [2025, 20, "paste"],
    ]);
    expect(dataset.estimates.map((r) => r.fiscalYear)).toEqual([2026]);
  });

  it("unions the peers by normalized ticker, the paste winning row by row", () => {
    const { dataset } = mergeDatasets(paste(), web());
    expect(dataset.peers.map((p) => p.ticker).sort()).toEqual(["OTHR", "PEER"]);
    const peer = dataset.peers.find((p) => p.ticker === "PEER")!;
    expect(peer.companyName).toBe("Peer (paste)");
    expect(peer.multiples.map((r) => [r.fiscalYear, r.pe])).toEqual([
      [2024, 14],
      [2025, 15],
    ]);
  });

  it("rescales the web's money and shares to the paste's units, not its per-share values or ratios", () => {
    const thousands = web();
    thousands.meta.units = "thousands";
    thousands.financials = thousands.financials.map((r) => ({ ...r, netDebt: 300000, sharesDiluted: 50000, eps: 2, depreciationAmortization: 70000 }));
    thousands.multiples = [makeMultiplesRow({ fiscalYear: 2024, pe: 19, marketCap: 1200000, source: { ...WEB } })];
    const { dataset } = mergeDatasets(paste(), thousands);
    const fy2025 = dataset.financials.find((r) => r.fiscalYear === 2025)!;
    expect(fy2025.netDebt).toBe(300);
    const fy2024 = dataset.financials.find((r) => r.fiscalYear === 2024)!;
    expect(fy2024.sharesDiluted).toBe(50);
    expect(fy2024.eps).toBe(2);
    expect(fy2024.depreciationAmortization).toBe(70);
    expect(dataset.multiples[0]).toMatchObject({ pe: 19, marketCap: 1200 });
  });

  it("rescales without float noise, in the stored figures and in the conflict details", () => {
    const thousands = web();
    thousands.meta.units = "thousands";
    thousands.financials = thousands.financials.map((r) => ({ ...r, revenue: 7342 }));
    const { dataset, warnings } = mergeDatasets(paste(), thousands);
    expect(dataset.financials.find((r) => r.fiscalYear === 2024)!.revenue).toBe(7.342);
    expect(warnings).toContainEqual({ code: "value_conflict", severity: "warn", fiscalYear: 2025, detail: "revenue: 1000 (paste) vs 7.342 (web)" });
  });

  it("does not merge across currencies: the paste alone, with a warning", () => {
    const eur = web();
    eur.meta.reportingCurrency = "EUR";
    const { dataset, warnings } = mergeDatasets(paste(), eur);
    expect(dataset.financials.map((r) => r.fiscalYear)).toEqual([2025]);
    expect(dataset.financials[0].netDebt).toBeNull();
    expect(warnings).toEqual([{ code: "meta_currency_conflict", severity: "warn", fiscalYear: null, detail: "USD vs EUR" }]);
  });

  it("does not merge when either side's units are unknown", () => {
    const unknown = web();
    unknown.meta.units = null;
    const { dataset, warnings } = mergeDatasets(paste(), unknown);
    expect(dataset.financials).toHaveLength(1);
    expect(warnings).toEqual([{ code: "meta_units_conflict", severity: "warn", fiscalYear: null, detail: "millions vs unknown" }]);
  });

  it("keeps fcf_derived for the years whose cash flow came from the web, ebitda_derived for those whose income did", () => {
    // The paste has FY2025's income statement only: FY2025's cash flow and all of FY2024 are the web's.
    const { dataset } = mergeDatasets(paste(), web());
    const webWarnings = [
      { code: "ebitda_derived" as const, severity: "info" as const, fiscalYear: null, detail: "2024, 2025" },
      { code: "fcf_derived" as const, severity: "info" as const, fiscalYear: null, detail: "2024, 2025" },
    ];
    expect(secondaryWarningsKept(paste(), dataset, web(), webWarnings).warnings).toEqual([
      { code: "ebitda_derived", severity: "info", fiscalYear: null, detail: "2024" },
      { code: "fcf_derived", severity: "info", fiscalYear: null, detail: "2024, 2025" },
    ]);
  });

  it("keeps shares_from_quote while the row still carries the web's count, and drops it for the paste's own", () => {
    const fromQuote = [{ code: "shares_from_quote" as const, severity: "info" as const, fiscalYear: 2025, detail: "Yahoo Finance, 2026-12-26" }];
    const w = web();
    w.financials = w.financials.map((row) => (row.fiscalYear === 2025 ? { ...row, sharesOutstanding: 52 } : row));
    const kept = (sharesOutstanding: number | null) => {
      const p = paste();
      p.financials = p.financials.map((row) => (row.fiscalYear === 2025 ? { ...row, sharesOutstanding } : row));
      return secondaryWarningsKept(p, mergeDatasets(p, w).dataset, w, fromQuote).warnings;
    };
    expect(kept(null)).toEqual(fromQuote);
    expect(kept(50)).toEqual([]);

    // The balance sheet is the paste's and the count the quote's: a web page nobody opened gave neither.
    const p = paste();
    p.financials = p.financials.map((row) => (row.fiscalYear === 2025 ? { ...row, totalEquity: 900, sharesOutstanding: null } : row));
    w.financials = w.financials.map((row) => (row.fiscalYear === 2025 ? { ...row, sources: { ...row.sources, balance: { ...WEB, url: "https://never.example/opened", verified: false } } } : row));
    const urls = (warnings: Parameters<typeof secondaryWarningsKept>[3]) => secondaryWarningsKept(p, mergeDatasets(p, w).dataset, w, warnings).unverifiedUrls;
    expect(urls(fromQuote)).toEqual([]);
    expect(urls([])).toEqual(["https://never.example/opened"]);
  });

  it("carries none of the web's warnings when the merge kept the paste alone", () => {
    // The paste's FY2024 has a balance sheet only: no income statement, so no EBITDA to flag.
    const p = paste();
    p.financials = [makeFinancialsRow({ fiscalYear: 2024, netDebt: 280, sources: { ...emptyRowSources(), balance: pasteSource("blk-4") } }), ...p.financials];
    const eur = web();
    eur.meta.reportingCurrency = "EUR";
    eur.financials[0].sources.income = { ...WEB, verified: false };
    const { dataset } = mergeDatasets(p, eur);
    const webWarnings = [{ code: "ebitda_derived" as const, severity: "info" as const, fiscalYear: null, detail: "2024, 2025" }];
    expect(secondaryWarningsKept(p, dataset, eur, webWarnings)).toEqual({ warnings: [], unverifiedUrls: [] });
  });

  it("keeps the user's own profile over a decided one and that over none, on a merge and when the paste stays alone", () => {
    const chosen = { profile: "holding" as const, profileSource: "user" as const, profileReason: null };
    const decided = { profile: "regulated" as const, profileSource: "decider" as const, profileReason: "Its tariff is set." };
    const undecided = { profile: "operating" as const, profileSource: "default" as const, profileReason: null };
    const otherDecided = { ...decided, profile: "financial" as const };
    // USD merges the two; EUR leaves the paste alone.
    for (const reportingCurrency of ["USD", "EUR"]) {
      const merged = (onPaste: object, onWeb: object, webDate?: string) => {
        const w = web({ meta: { ...web().meta, reportingCurrency, ...onWeb } });
        if (webDate) w.datasetMeta = { ...w.datasetMeta, createdAt: webDate };
        return mergeDatasets(paste({ meta: { ...paste().meta, ...onPaste } }), w).dataset.meta;
      };
      expect(merged(chosen, decided)).toMatchObject(chosen);
      expect(merged(decided, chosen)).toMatchObject(chosen);
      expect(merged(undecided, decided)).toMatchObject(decided);
      expect(merged(decided, otherDecided, "2099-01-01T00:00:00.000Z")).toMatchObject(decided);
      // Two choices of the user: the later dataset's.
      expect(merged(chosen, { ...chosen, profile: "financial" }, "2099-01-01T00:00:00.000Z").profile).toBe("financial");
      expect(merged(chosen, { ...chosen, profile: "financial" }, "2001-01-01T00:00:00.000Z").profile).toBe("holding");
    }
  });

  it("marks the result merged with both ids, and never writes into its inputs", () => {
    const p = paste();
    const before = JSON.stringify(p);
    const { dataset } = mergeDatasets(p, web(), { pasteDatasetId: "ds-paste", webDatasetId: "ds-web" });
    expect(dataset.datasetMeta).toEqual({ ticker: "ORNT", createdAt: NOW.toISOString(), origin: "merged", pasteDatasetId: "ds-paste", webDatasetId: "ds-web" });
    dataset.financials[1].sources.income!.verified = false;
    expect(JSON.stringify(p)).toBe(before);
  });
});
