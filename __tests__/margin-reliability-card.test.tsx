import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

// The setup file mocks the language as English; some tests read the card in Italian.
const lang = vi.hoisted(() => ({ current: "en" as "en" | "it" }));
vi.mock("@/context/language-context", async () => {
  const { translations: all, LANGUAGE_LOCALE } = await import("@/lib/i18n/translations");
  return { useLanguage: () => ({ language: lang.current, t: (key: keyof typeof all.en) => all[lang.current][key], locale: LANGUAGE_LOCALE[lang.current] }) };
});

import { MarginReliabilityCard, runSamplesLine } from "@/components/report/margin-reliability-card";
import { ReliabilityBadge } from "@/components/report/reliability-badge";
import FairValueCards from "@/components/report/fair-value-cards";
import RecapTable from "@/components/report/recap-table";
import { translations } from "@/lib/i18n/translations";
import type { AnalystResult, RunFacts } from "@/components/report/types";
import type { MosFactor } from "@/lib/report/margin-of-safety";
import { readValuation, type Reliability } from "@/lib/report/valuation-read";

const runOf = (...entries: Array<[string, number]>): RunFacts => ({ samples: entries.map(([method, base]) => ({ method, bear: base - 5, base, bull: base + 5 })), failedGates: [] });
const FIVE = runOf(["P/B", 40], ["P/E", 44], ["P/B", 46], ["P/B", 48], ["P/E", 52]);
const FACTORS: MosFactor[] = [
  { code: "base", points: 15, value: null },
  { code: "scenario_width", points: 10, value: 0.98 },
  { code: "cross_check_far", points: 0, value: 0.05 },
  { code: "samples_spread", points: 5, value: 0.261 },
  { code: "small_cap", points: 5, value: 20_000_000 },
  { code: "cyclical", points: 0, value: "medium" },
  { code: "unpredictable", points: 0, value: "medium" },
];

const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.65, intrinsic });
/** A result worth 46 with everything the server writes since 2026-12-25. */
function resultWith(overrides: Partial<AnalystResult> = {}): AnalystResult {
  return {
    method: "P/B",
    sector: "Test",
    currency: "EUR",
    bear: scenario(20),
    base: scenario(46),
    bull: scenario(65),
    judgments: { cyclicality: "medium", predictability: "high", note: "Invented note on the business." },
    marginOfSafety: { percent: 35, factors: FACTORS },
    run: FIVE,
    ...overrides,
  };
}
function readOf(result: AnalystResult, mosPercent = 35, price: number | null = 20) {
  return readValuation(
    {
      id: "a", ticker: "QKKA", companyName: "Quokka", reportMd: "", mosPercent, currency: "EUR", createdAt: "2026-12-25T00:00:00.000Z",
      fairValueBear: result.bear.fairValue, fairValueBase: result.base.fairValue, fairValueBull: result.bull.fairValue,
      resultJson: JSON.stringify(result),
    },
    price == null ? null : { price, currency: "EUR" }
  )!;
}
const renderCard = (result: AnalystResult, mosPercent = 35) => render(<MarginReliabilityCard read={readOf(result, mosPercent)} result={result} />);

beforeEach(() => {
  lang.current = "en";
});

describe("MarginReliabilityCard", () => {
  it("lists the factors that gave points, and only those", () => {
    renderCard(resultWith());
    expect(screen.getByRole("heading", { name: "Margin of safety 35%" })).toBeInTheDocument();
    expect(screen.getByText("starting point 15 · wide scenarios (98% of the base) +10 · valuations 26% apart +5 · market cap under 300 million +5")).toBeInTheDocument();
    expect(screen.getByText("Cyclicality: medium · Predictability: high")).toBeInTheDocument();
    expect(screen.getByText("Invented note on the business.")).toBeInTheDocument();
    expect(screen.queryByText(/chosen by the user/)).not.toBeInTheDocument();
  });

  it("says where the points stop when they pass the ceiling", () => {
    const over = FACTORS.map((f) => (f.code === "cyclical" || f.code === "unpredictable" ? { ...f, points: 5 } : f));
    renderCard(resultWith({ marginOfSafety: { percent: 40, factors: over } }), 40);
    expect(screen.getByText(/cyclical business \+5 · hard to predict \+5 · it stops at 40$/)).toBeInTheDocument();
  });

  it("reads in Italian", () => {
    lang.current = "it";
    renderCard(resultWith());
    expect(screen.getByRole("heading", { name: "Margine di sicurezza 35 %" })).toBeInTheDocument();
    expect(screen.getByText("partenza 15 · scenari larghi (98 % del base) +10 · valutazioni disperse del 26 % +5 · capitalizzazione sotto 300 milioni +5")).toBeInTheDocument();
    expect(screen.getByText("Ciclicità: media · Prevedibilità: alta")).toBeInTheDocument();
    // Dispersion 26% and two methods.
    expect(screen.getByRole("heading", { name: "Affidabilità: bassa" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["le valutazioni sono lontane fra loro", "le valutazioni hanno usato metodi diversi"]);
  });

  it("leaves no empty line where the judgments have no note", () => {
    const { container } = renderCard(resultWith({ judgments: { cyclicality: "low", predictability: "low", note: "" } }));
    expect([...container.querySelectorAll("p")].filter((p) => !p.textContent?.trim())).toEqual([]);
  });

  it("with no reason says so", () => {
    renderCard(resultWith({ run: runOf(["P/B", 45], ["P/B", 46], ["P/B", 47]) }));
    expect(screen.getByRole("heading", { name: "Reliability: high" })).toBeInTheDocument();
    expect(screen.getByText("no warning sign")).toBeInTheDocument();
  });

  it("on an analysis saved before says the user chose the margin, and nothing else", () => {
    const { marginOfSafety: _m, run: _r, judgments: _j, ...old } = resultWith();
    const { container } = renderCard(old as AnalystResult, 25);
    expect(container.textContent).toBe("Margin of safety 25% — chosen by the user");
  });

  it("has no line of valuations for a single one", () => {
    renderCard(resultWith({ run: runOf(["P/B", 46]) }));
    expect(screen.queryByText(/base intrinsic value/)).not.toBeInTheDocument();
  });

  it("closes with the valuations the run weighed", () => {
    renderCard(resultWith({ currency: "GBP" }));
    expect(screen.getByText("5 valuations, 3 by P/B, 2 by P/E · base intrinsic value 40.0 to 52.0 GBP (spread 26.1%) · the base FV in the table is the median")).toBeInTheDocument();
  });
});

describe("runSamplesLine", () => {
  const en = (key: keyof typeof translations.en) => translations.en[key];
  const inItalian = (key: keyof typeof translations.it) => translations.it[key];

  it("names a single method once, with no count that reads as a multiple", () => {
    const one = runOf(["EV/EBITDA", 40], ["EV/EBITDA", 44], ["EV/EBITDA", 46]);
    expect(runSamplesLine(one, "EUR", en, "en-US")).toBe("3 valuations, all by EV/EBITDA · base intrinsic value 40.0 to 46.0 EUR (spread 13.6%) · the base FV in the table is the median");
    expect(runSamplesLine(one, "EUR", inItalian, "it-IT").replace(/\u00a0/g, " ")).toBe(
      "3 valutazioni, tutte con EV/EBITDA · valore intrinseco base da 40,0 a 46,0 EUR (scarto 13,6 %) · in tabella l'FV base è la mediana"
    );
  });

  it("counts mixed methods in words, in Italian too", () => {
    expect(runSamplesLine(FIVE, "EUR", inItalian, "it-IT")).toContain("5 valutazioni, 3 con P/B, 2 con P/E · ");
  });

  it("counts two spellings of one method once, as the reliability does", () => {
    const spelled = runOf(["EV/EBITDA", 40], ["EV/EBITDA (peers)", 44], ["ev/ebitda", 46]);
    expect(runSamplesLine(spelled, "EUR", en, "en-US")).toContain("3 valuations, all by EV/EBITDA · ");
    // Two methods outside every family stay two.
    expect(runSamplesLine(runOf(["Appraisal", 40], ["appraisal ", 44], ["Liquidation", 46]), "EUR", en, "en-US")).toContain("2 by Appraisal, 1 by Liquidation · ");
  });

  it("puts the most used method first whatever its value, and a dash for a spread that does not exist", () => {
    expect(runSamplesLine(runOf(["P/E", -1], ["P/B", 0], ["P/B", 1]), "EUR", en, "en-US")).toBe(
      "3 valuations, 2 by P/B, 1 by P/E · base intrinsic value -1.00 to 1.00 EUR (spread —) · the base FV in the table is the median"
    );
  });

  it("shows a dash for a valuation that named no method", () => {
    expect(runSamplesLine(runOf(["P/B", 1], ["", 2], ["P/B", 3]), "EUR", en, "en-US")).toContain("3 valuations, 2 by P/B, 1 by — · ");
  });
});

describe("ReliabilityBadge", () => {
  it("draws nothing without a reliability", () => {
    expect(render(<ReliabilityBadge reliability={null} />).container).toBeEmptyDOMElement();
  });

  it("carries its reasons in the title, never the verdict's colours", () => {
    const low: Reliability = { level: "low", reasons: ["cross_check_far", "weak_signal"] };
    render(<ReliabilityBadge reliability={low} />);
    const badge = screen.getByText("low reliability");
    expect(badge).toHaveAttribute("title", "the cross-check is far from the base · the price is too close to the base for scenarios this wide");
    expect(badge.className).not.toMatch(/emerald|amber|rose|red|sky/);
  });

  it("says so in the title when there is no reason", () => {
    lang.current = "it";
    render(<ReliabilityBadge reliability={{ level: "high", reasons: [] }} />);
    expect(screen.getByText("affidabilità alta")).toHaveAttribute("title", "nessun segnale d'allarme");
  });
});

describe("the valuations' range beside the base intrinsic value", () => {
  const RESULT = resultWith({ currency: "EUR", bear: { fairValue: 10 }, base: { fairValue: 14.1 }, bull: { fairValue: 18 } });
  const range = { low: 17.5, high: 20.46 };
  const cards = (samplesRange: typeof range | null, mosPercent = 25) => (
    <FairValueCards result={RESULT} currentPrice={20} mosPercent={mosPercent} scenarioLabels={{ bull: "Bull", base: "Base", bear: "Bear" }} fvShort="FV" samplesRange={samplesRange} />
  );
  const table = (samplesRange: typeof range | null, price: number | null = 20) => (
    <RecapTable
      result={RESULT} currentPrice={price} mosPercent={25} samplesRange={samplesRange} fvShort="FV" title="Recap"
      currentPriceLabel="Price" bearLabel="Bear" baseLabel="Base" bullLabel="Bull" scenarioHeader="Scenario" vsPriceHeader="vs" buyTargetHeader="Buy" fairValueHeader="FV"
    />
  );

  it("sits on the base card alone", () => {
    lang.current = "it";
    const { container } = render(cards(range));
    const [bull, base, bear] = [...container.firstElementChild!.children].map((c) => c.textContent);
    expect(base).toContain("EUR 14,1");
    expect(base).toContain("FV EUR 18,8 (17,5–20,5)");
    expect(bull).not.toContain("–");
    expect(bear).not.toContain("–");
  });

  it("is absent without one, and still shown on a value that has no margin", () => {
    expect(render(cards(null)).container.textContent).not.toContain("–");
    expect(render(cards(range, 0)).container.textContent).toContain("(17.5–20.5)");
  });

  it("sits on the base row of the recap, whose price keeps two decimals", () => {
    lang.current = "it";
    render(table(range));
    const rows = screen.getAllByRole("row").map((r) => r.textContent);
    expect(rows[1]).toBe("Price20.00—");
    expect(rows[2]).toMatch(/^Bear10,0FV 13,3-50\.0%$/);
    expect(rows[3]).toMatch(/^Base14,1FV 18,8 \(17,5–20,5\)-29\.5%$/);
    expect(rows[4]).toMatch(/^Bull18,0FV 24,0-10\.0%$/);
  });

  it("writes a price under 1 with the decimals its estimates have", () => {
    render(table(null, 0.102));
    expect(screen.getAllByRole("row")[1].textContent).toBe("Price0.102—");
  });

  it("writes the scenarios to three figures when there is no price either", () => {
    render(table(null, null));
    expect(screen.getAllByRole("row")[2].textContent).toBe("Base14.1FV 18.8—");
  });
});

describe("MarginReliabilityCard — which data is thin", () => {
  beforeEach(() => {
    lang.current = "en";
  });

  it("names, under the reason, each way the data is thin and no other", () => {
    const steady = runOf(["P/B", 45], ["P/B", 46], ["P/B", 47]);
    const result = resultWith({ run: { ...steady, dataWeak: ["history_short", "check_unavailable"] } });
    render(<MarginReliabilityCard read={readOf(result)} result={result} />);
    expect(screen.getByRole("heading", { name: "Reliability: medium" })).toBeInTheDocument();
    expect(screen.getByText("the data under the valuation is thin")).toBeInTheDocument();
    expect(screen.getByText("the multiple's own history is under three years")).toBeInTheDocument();
    expect(screen.getByText("an arithmetic check could not be made: a figure is missing")).toBeInTheDocument();
    expect(screen.queryByText("a statement of the last year has a source nobody opened, or none")).not.toBeInTheDocument();
  });
});
