import { describe, it, expect, vi, beforeEach } from "vitest";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";

import { GATE_LABEL_KEY, ValuationChecksCard } from "@/components/report/valuation-checks-card";
import { translations } from "@/lib/i18n/translations";
import type { DeepValueResult, Scenario } from "@/components/report/types";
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
    currentPrice?: number;
  } = {}
) {
  return render(
    createElement(ValuationChecksCard, {
      result: overrides.result ?? RESULT,
      extract: overrides.extract === undefined ? EXTRACT : overrides.extract,
      mosPercent: 0,
      currentPrice: overrides.currentPrice ?? PRICE_AT_3_5X,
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
    for (const name of ["Costo del capitale: il conto torna", "Dati fissati dall'aggiornamento web e azioni di oggi rispettati", "Origine del multiplo verificata", "DCF rifatto dai suoi flussi"]) {
      expect(screen.getByText(name, { exact: false })).toBeInTheDocument();
    }
  });

  it("shows twenty-three gates on a report", () => {
    const { container } = renderCard({ reportMd: "## 1. Summary" });
    const rows = [...container.querySelectorAll("p")].filter((p) => /^[✓✗—] /.test(p.textContent ?? "") && p.className.startsWith("text-sm"));
    const names = Object.values(GATE_LABEL_KEY).map((key) => translations.en[key]);
    expect(rows.filter((p) => names.some((name) => p.textContent!.includes(name)))).toHaveLength(23);
  });

  it("judges an analysis by the profile it was valued under, never the dataset's current one", () => {
    const run = { samples: [], failedGates: [], profile: "financial" as const };
    const corrected = { ...EXTRACT, meta: { ...EXTRACT.meta, profile: "regulated" as const } };
    const { unmount } = renderCard({ result: { ...RESULT, contract: 3, run }, extract: corrected });
    expect(screen.getByText(/Methods set by the company's profile/).parentElement).toHaveTextContent("financial · payout not computable · primary EV/EBITDA (rule: P/B)");
    unmount();
    renderCard({ extract: corrected });
    expect(screen.getByText(/Methods set by the company's profile/).parentElement).toHaveTextContent("saved before this check");
  });

  it("counts under the list the checks that say nothing of a bank, and names them on hover", () => {
    const run = { samples: [], failedGates: [], profile: "financial" as const };
    const { unmount } = renderCard({ result: { ...RESULT, contract: 4, run } });
    const line = screen.getByText("7 checks not relevant to this profile (Bank or insurer)");
    expect(line.title.split(" · ")).toHaveLength(7);
    expect(line.title).toContain("Same EBITDA basis");
    expect(screen.queryByText(/DCF redone from its flows/)).not.toBeInTheDocument();
    expect(screen.getByText(/Justified multiple against the reported RoTE/)).toBeInTheDocument();
    unmount();
    renderCard({ result: { ...RESULT, contract: 4, run: { ...run, profile: "operating" } } });
    expect(screen.queryByText(/not relevant to this profile/)).not.toBeInTheDocument();
  });

  it("shows a return no year has earned in red", () => {
    const extract = { ...EXTRACT, financials: [{ ...EXTRACT.financials[0], rote: 12, tangibleBookValue: DRIVER }] };
    const leverBasis = { kind: "formula" as const, anchorValue: null, roe: 15, growth: 3, note: "" };
    renderCard({ extract, result: { ...RESULT, contract: 4, leverBasis, run: { samples: [], failedGates: [], profile: "financial" } } });
    expect(screen.getByText(/Justified multiple against the reported RoTE/)).toHaveClass("text-danger");
  });

  it("gives a bank no caveat on an EBITDA it does not have", () => {
    const bare = { ...EXTRACT, multiples: [], financials: [{ ...EXTRACT.financials[0], ebitda: null }] };
    const show = (profile: "financial" | "operating") => renderCard({ extract: bare, result: { ...RESULT, contract: 4, run: { samples: [], failedGates: [], profile } } });
    const caveats = [translations.en.groundingBasisRowTitle, translations.en.groundingNoMarketImplied, /provider EV or EV\/EBITDA absent/];
    const { unmount } = show("operating");
    for (const text of caveats) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    unmount();
    show("financial");
    for (const text of caveats) expect(screen.queryByText(text)).not.toBeInTheDocument();
  });

  it("shows a dividend a scenario cannot pay in red, and a method off the rule in amber", () => {
    const year = (n: number) => ({ year: n, bull: 1, base: 1, bear: 1, cover: { bull: 2, base: 2, bear: 0.5 } });
    renderCard({
      result: { ...RESULT, contract: 3, run: { samples: [], failedGates: [], profile: "financial" }, dividends: { policy: "", lastDps: 1, coverKind: "eps", path: [year(2026), year(2027), year(2028)] } },
    });
    expect(screen.getByText(/Each scenario can pay its dividend/)).toHaveClass("text-danger");
    expect(screen.getByText(/Methods set by the company's profile/)).toHaveClass("text-warning");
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

it("names a price under 1 with up to four decimals", () => {
  renderCard({ currentPrice: 0.102 });
  expect(screen.getByText(/checks against the live price · 0\.102 EUR/)).toBeInTheDocument();
});

it("leaves the valuations the run weighed to the card above it", () => {
  const samples = [40, 44, 52].map((base) => ({ method: "P/B", bear: base - 5, base, bull: base + 5 }));
  renderCard({ result: { ...RESULT, run: { samples, failedGates: [] } } });
  expect(screen.getByText(/checks against the live price/)).toBeInTheDocument();
  expect(screen.queryByText(/base intrinsic value/)).not.toBeInTheDocument();
});

describe("ValuationChecksCard — an analysis that could not value the stock", () => {
  const weighted = (extra: object = {}): DeepValueResult => ({ ...RESULT, bear: { ...RESULT.bear, probability: 0.25 }, base: { ...RESULT.base, probability: 0.5 }, bull: { ...RESULT.bull, probability: 0.25 }, ...extra });
  const run = { samples: [{ method: "EV/EBITDA", bear: 1, base: 2, bull: 3 }], failedGates: [] };

  it("keeps the arithmetic and the gates, and drops the buy target, the upside and the margin's tick", () => {
    renderCard({ result: weighted({ run: { ...run, unvaluable: ["samples_disagree"] } }) });
    expect(screen.getAllByText(/Bridge arithmetic/)).toHaveLength(3);
    expect(screen.getByText(/Scenario order bear < base < bull/)).toBeInTheDocument();
    expect(screen.queryByText(/Intrinsic value matches its bridge/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Expected value/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Buy target/)).not.toBeInTheDocument();
  });

  it("shows all of them on any other analysis", () => {
    renderCard({ result: weighted({ run }) });
    expect(screen.getAllByText(/Intrinsic value matches its bridge/)).toHaveLength(3);
    expect(screen.getByText(/Expected value/)).toBeInTheDocument();
    expect(screen.getByText(/Buy target/)).toBeInTheDocument();
  });

  it("draws no line for a bridge whose arithmetic has no tick of its own, a DCF's", () => {
    const flat = (s: Scenario): Scenario => ({ ...s, bridge: { ...s.bridge!, multiple: undefined } });
    renderCard({ result: { ...weighted({ run: { ...run, unvaluable: ["samples_disagree"] } }), method: "DCF", bear: flat(RESULT.bear), base: flat(RESULT.base), bull: flat(RESULT.bull) } });
    for (const label of ["Bear", "Base", "Bull"]) expect(screen.queryByText(label, { exact: true })).not.toBeInTheDocument();
  });
});
