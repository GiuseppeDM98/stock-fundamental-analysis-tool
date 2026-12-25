import { describe, it, expect, vi, beforeEach } from "vitest";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";

import { GATE_LABEL_KEY, ValuationChecksCard, runSamplesLine } from "@/components/report/valuation-checks-card";
import { translations } from "@/lib/i18n/translations";
import type { DeepValueResult, RunFacts, Scenario } from "@/components/report/types";
import type { GroundedFinancials } from "@/types/grounding";
import { makeExtract, makeFinancialsRow, makeMeta, makeMultiplesRow } from "./grounding-test-helpers";

// Lets one test force the post-check to throw, standing in for any unforeseen shape of
// unvalidated model output, without depending on which inputs the real gates guard.
const postcheckControl = vi.hoisted(() => ({ shouldThrow: false }));
// The setup file mocks the language as English; one test reads the card in Italian.
const languageControl = vi.hoisted(() => ({ language: "en" as "en" | "it" }));
vi.mock("@/context/language-context", async () => {
  const { translations: all } = await import("@/lib/i18n/translations");
  return { useLanguage: () => ({ language: languageControl.language, t: (key: keyof typeof all.en) => all[languageControl.language][key], locale: "en-US" }) };
});
vi.mock("@/lib/grounding/postcheck", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/grounding/postcheck")>();
  return {
    ...actual,
    checkValuationBridges: (...args: Parameters<typeof actual.checkValuationBridges>) => {
      if (postcheckControl.shouldThrow) throw new TypeError("Cannot read properties of undefined");
      return actual.checkValuationBridges(...args);
    },
  };
});

// Eni-shaped: EBITDA 14200, net debt 11500, minorities 3200, shares 3150; the latest year
// carries a reported EV so kE = 1 exactly (same basis).
const DRIVER = 14200;
const NET_DEBT = 11500;
const MINORITIES = 3200;
const SHARES = 3150;
const HISTORY = [2.4, 2.6, 2.9, 3.0, 3.2, 3.5, 3.8, 4.1, 4.6, 5.4];

const EXTRACT = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR" }),
  financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: DRIVER, netDebt: NET_DEBT, minorityInterest: MINORITIES, sharesDiluted: SHARES })],
  multiples: HISTORY.map((evEbitda, i) =>
    makeMultiplesRow({ fiscalYear: 2016 + i, evEbitda, ...(2016 + i === 2025 ? { enterpriseValue: evEbitda * DRIVER } : {}) })
  ),
});

function scenarioAt(multiple: number): Scenario {
  const intrinsicPerShare = (multiple * DRIVER - NET_DEBT - MINORITIES) / SHARES;
  return {
    fairValue: intrinsicPerShare,
    bridge: { driver: "EBITDA", driverValue: DRIVER, driverYear: 2025, multiple, netDebt: NET_DEBT, minorities: MINORITIES, shares: SHARES, intrinsicPerShare },
  };
}

const RESULT: DeepValueResult = {
  method: "EV/EBITDA",
  sector: "Energy",
  currency: "EUR",
  bear: scenarioAt(3.0),
  base: scenarioAt(4.2),
  bull: scenarioAt(5.5),
};

// No JSX in this file: with vi.mock present, vitest's mock-hoisting pass parses the raw
// source before the JSX transform runs and fails on JSX ("Unexpected JSX expression"), so
// the card is rendered via createElement.
function renderCard(
  overrides: {
    result?: DeepValueResult;
    currency?: string;
    extract?: GroundedFinancials | null;
    priceSource?: "live" | "analysis";
    reportMd?: string;
    updateNotesMd?: string;
  } = {}
) {
  return render(
    createElement(ValuationChecksCard, {
      result: overrides.result ?? RESULT,
      extract: overrides.extract === undefined ? EXTRACT : overrides.extract,
      mosPercent: 0,
      currentPrice: PRICE_AT_3_5X,
      currency: overrides.currency ?? "EUR",
      priceSource: overrides.priceSource ?? "live",
      reportMd: overrides.reportMd,
      updateNotesMd: overrides.updateNotesMd,
    })
  );
}

// Price at which the market-implied multiple is exactly 3.5x: (3.5×14200 − 14700) / 3150.
const PRICE_AT_3_5X = (3.5 * DRIVER - NET_DEBT - MINORITIES) / SHARES;

describe("ValuationChecksCard", () => {
  beforeEach(() => {
    postcheckControl.shouldThrow = false;
    languageControl.language = "en";
  });

  it("shows the market-implied percentile and the explicit base-vs-market gap", () => {
    renderCard();

    expect(screen.getByText(/Price implies 3\.50x \(Provider basis 3\.50x\) → percentile/)).toBeInTheDocument();
    // (4.2 − 3.5) / 3.5 = +20.0%
    expect(screen.getByText("+20.0%")).toBeInTheDocument();
    expect(screen.getByText(/Multiple vs\. market-implied: 4\.20x vs 3\.50x/)).toBeInTheDocument();
  });

  it("renders the basis reconciliation row with kE, confidence and an assumed kB", () => {
    renderCard();

    expect(screen.getByText("Basis reconciliation")).toBeInTheDocument();
    expect(screen.getByText(/kE 1\.00 \(n=1\)/)).toBeInTheDocument();
    expect(screen.getByText(/confidence: low/)).toBeInTheDocument();
    expect(screen.getByText(/kB assumed = 1/)).toBeInTheDocument();
  });

  it("explains a missing market-implied read with the currency-mismatch warning", () => {
    renderCard({ currency: "USD" });

    expect(screen.getByText(/Price-implied read unavailable/)).toBeInTheDocument();
    expect(screen.getByText(/Reporting currency differs from the quote currency/)).toBeInTheDocument();
    expect(screen.getByText(/EUR vs USD/)).toBeInTheDocument();
    expect(screen.queryByText(/Multiple vs\. market-implied: /)).not.toBeInTheDocument();
  });

  it("degrades to a 'checks unavailable' line instead of throwing when the post-check fails", () => {
    postcheckControl.shouldThrow = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    renderCard();

    expect(screen.getByRole("heading", { name: "Deterministic checks" })).toBeInTheDocument();
    // The line under the title does not repeat it.
    expect(screen.getByText(translations.en.groundingCardGatesUnavailable)).toBeInTheDocument();
    expect(translations.en.groundingCardGatesUnavailable).not.toContain(translations.en.valuationChecksTitle);
    expect(translations.it.groundingCardGatesUnavailable).not.toMatch(/controlli deterministici|verifiche deterministiche/i);
    warn.mockRestore();
  });

  it("does not throw on a result missing a whole scenario", () => {
    const malformed = { ...RESULT, bear: undefined } as unknown as DeepValueResult;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(() =>
      renderCard({ result: malformed })
    ).not.toThrow();
    expect(screen.getByRole("heading", { name: "Deterministic checks" })).toBeInTheDocument();
    warn.mockRestore();
  });

  it("has exactly one title: the gate list is subtitled 'Gates', never a second 'Deterministic checks'", () => {
    renderCard();

    expect(screen.getAllByText("Deterministic checks")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Deterministic checks" }).tagName).toBe("H3");
    expect(screen.getByText("Gates")).toBeInTheDocument();
  });

  it("without a dataset: says so, draws no basis line, market-implied section nor implied multiple, keeps the cross-check's arithmetic", () => {
    const withCrossCheck: DeepValueResult = {
      ...RESULT,
      crossCheck: {
        method: "DDM",
        intrinsicPerShare: (4.0 * DRIVER - NET_DEBT - MINORITIES) / SHARES,
        reconciliation: "n/a",
        bridge: { driver: "EBITDA", driverValue: DRIVER, driverYear: 2025, multiple: 4.0, netDebt: NET_DEBT, minorities: MINORITIES, shares: SHARES },
      },
    };
    renderCard({ result: withCrossCheck, extract: null });

    expect(screen.getByText("No dataset: basis, market-implied and net-debt gates unavailable")).toBeInTheDocument();
    expect(screen.queryByText("Basis reconciliation")).not.toBeInTheDocument();
    expect(screen.queryByText(/Price implies/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Price-implied read unavailable/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Your base multiple/)).not.toBeInTheDocument();
    const crossCheckRow = screen.getByText("Cross-check bridge").closest("p")!;
    expect(crossCheckRow.textContent).toContain("✓ Bridge arithmetic");
    expect(crossCheckRow.textContent).not.toMatch(/\d\.\d{2}x/);
    expect(screen.getAllByText(/— no dataset$/).length).toBeGreaterThanOrEqual(6);
  });

  it("a cross-check bridge with no multiple (a DDM on a per-share DPS) draws no row, with or without a dataset", () => {
    // driverValue is a DPS per share while shares are a total: (equity + net debt) / driver
    // mixes the two scales, as on the first real Quick run.
    const ddm: DeepValueResult = {
      ...RESULT,
      crossCheck: {
        method: "DDM",
        intrinsicPerShare: 3.0,
        reconciliation: "n/a",
        bridge: { driver: "DPS", driverValue: 0.2, driverYear: 2025, netDebt: 0, minorities: 0, shares: SHARES },
      },
    };
    const { unmount } = renderCard({ result: ddm, extract: null });
    expect(screen.queryByText("Cross-check bridge")).not.toBeInTheDocument();
    unmount();

    // With a dataset the base multiple is drawn; the DDM has no implied EV/EBITDA and no
    // arithmetic check, so its row would be a bare label.
    renderCard({ result: ddm });
    expect(screen.getByText(/Your base multiple/)).toBeInTheDocument();
    expect(screen.queryByText("Cross-check bridge")).not.toBeInTheDocument();
  });

  it("an extract with no financial rows reads exactly like no dataset", () => {
    renderCard({ extract: makeExtract() });

    expect(screen.getByText("No dataset: basis, market-implied and net-debt gates unavailable")).toBeInTheDocument();
    expect(screen.queryByText("Basis reconciliation")).not.toBeInTheDocument();
  });

  it("draws a failed cost of capital in red and a failed fixed input in amber, from the notes' facts", () => {
    const costOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 8, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 8 };
    renderCard({
      result: { ...RESULT, contract: 2, costOfCapital },
      updateNotesMd: '```json\n{ "beta": { "value": 1.4, "kind": "company" } }\n```',
    });
    const cost = screen.getByText(new RegExp(`✗ ${translations.en.groundingGateCostOfCapital}`));
    expect(cost).toHaveClass("text-danger");
    const inputs = screen.getByText(new RegExp(`✗ ${translations.en.groundingGateFixedInputs}`));
    expect(inputs).toHaveClass("text-warning");
    expect(inputs.closest("p")!.textContent).toContain("beta 1.00 vs 1.40");
    expect(screen.getByText(new RegExp(`✗ ${translations.en.groundingGateLeverBasis}`))).toHaveClass("text-danger");
    expect(screen.getByText(new RegExp(`— ${translations.en.groundingGateDcfRecompute}`))).toHaveClass("text-muted");
  });

  it("draws a DCF with no declared flows in red", () => {
    renderCard({ result: { ...RESULT, method: "DCF", contract: 2 } });
    expect(screen.getByText(new RegExp(`✗ ${translations.en.groundingGateDcfRecompute}`))).toHaveClass("text-danger");
  });

  it("names the four declared levers in Italian", () => {
    languageControl.language = "it";
    renderCard();
    for (const name of ["Costo del capitale: il conto torna", "Dati fissati dall'aggiornamento web rispettati", "Origine del multiplo verificata", "DCF rifatto dai suoi flussi"]) {
      expect(screen.getByText(name, { exact: false })).toBeInTheDocument();
    }
  });

  it("shows twenty gates on a report", () => {
    const { container } = renderCard({ reportMd: "## 1. Summary" });
    const rows = [...container.querySelectorAll("p")].filter((p) => /^[✓✗—] /.test(p.textContent ?? "") && p.className.startsWith("text-sm"));
    const names = Object.values(GATE_LABEL_KEY).map((key) => translations.en[key]);
    expect(rows.filter((p) => names.some((name) => p.textContent!.includes(name)))).toHaveLength(20);
  });

  it("names the price the gates were checked against", () => {
    const { unmount } = renderCard();
    expect(screen.getByText(/checks against the live price · 11\.11 EUR/)).toBeInTheDocument();
    unmount();

    renderCard({ priceSource: "analysis" });
    expect(screen.getByText(/checks against the price at analysis \(live quote unavailable\) · 11\.11 EUR/)).toBeInTheDocument();
  });

  it("appends sections_present when the report Markdown is passed, and only then", () => {
    const { unmount } = renderCard();
    expect(screen.queryByText(/All 10 report sections present/)).not.toBeInTheDocument();
    unmount();

    renderCard({ reportMd: "## 1. Summary\n\n## 8. Valuation" });
    expect(screen.getByText(/All 10 report sections present/)).toBeInTheDocument();
    expect(screen.getByText("— missing 2,3,4,5,6,7,9,10")).toBeInTheDocument();
  });
});

describe("the line of the valuations the run weighed", () => {
  const runOf = (...entries: Array<[string, number]>): RunFacts => ({ samples: entries.map(([method, base]) => ({ method, bear: base - 5, base, bull: base + 5 })), failedGates: [] });
  const FIVE = runOf(["P/B", 40], ["P/E", 44], ["P/B", 46], ["P/B", 48], ["P/E", 52]);

  const en = (key: keyof typeof translations.en) => translations.en[key];
  const inItalian = (key: keyof typeof translations.it) => translations.it[key];

  it("says how many, by which methods, their range in the valuation's currency, how far apart, and which one is shown", () => {
    renderCard({ result: { ...RESULT, currency: "GBP", run: FIVE } });
    expect(
      screen.getByText("5 valuations, 3 by P/B, 2 by P/E · base intrinsic value 40.00 to 52.00 GBP (spread 26.1%) · the median is the one shown above")
    ).toBeInTheDocument();
  });

  it("comes before the market price, which «shown above» would otherwise point at", () => {
    renderCard({ result: { ...RESULT, run: FIVE } });
    const line = screen.getByText(/the median is the one shown above/);
    expect(line.compareDocumentPosition(screen.getByText(/checks against the live price/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("names a single method once, with no count that reads as a multiple", () => {
    const one = runOf(["EV/EBITDA", 40], ["EV/EBITDA", 44], ["EV/EBITDA", 46]);
    expect(runSamplesLine(one, "EUR", en)).toBe("3 valuations, all by EV/EBITDA · base intrinsic value 40.00 to 46.00 EUR (spread 13.6%) · the median is the one shown above");
    expect(runSamplesLine(one, "EUR", inItalian)).toBe("3 valutazioni, tutte con EV/EBITDA · valore intrinseco base da 40.00 a 46.00 EUR (scarto 13.6%) · qui sopra c'è la mediana");
  });

  it("reads in Italian", () => {
    expect(runSamplesLine(FIVE, "EUR", inItalian)).toBe("5 valutazioni, 3 con P/B, 2 con P/E · valore intrinseco base da 40.00 a 52.00 EUR (scarto 26.1%) · qui sopra c'è la mediana");
  });

  it("puts the most used method first whatever its value, and a dash for a spread that does not exist", () => {
    expect(runSamplesLine(runOf(["P/E", -1], ["P/B", 0], ["P/B", 1]), "EUR", en)).toBe(
      "3 valuations, 2 by P/B, 1 by P/E · base intrinsic value -1.00 to 1.00 EUR (spread —) · the median is the one shown above"
    );
  });

  it("shows a dash for a valuation that named no method", () => {
    expect(runSamplesLine(runOf(["P/B", 1], ["", 2], ["P/B", 3]), "EUR", en)).toContain("3 valuations, 2 by P/B, 1 by — · ");
  });

  it("is absent on an analysis saved before, and on a single valuation", () => {
    const { unmount } = renderCard();
    expect(screen.queryByText(/valuations, |base intrinsic value/)).not.toBeInTheDocument();
    unmount();
    renderCard({ result: { ...RESULT, run: runOf(["P/B", 40]) } });
    expect(screen.queryByText(/valuations, |base intrinsic value/)).not.toBeInTheDocument();
  });
});
