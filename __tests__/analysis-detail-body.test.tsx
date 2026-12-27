import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createElement, type ComponentProps } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";

import type { DeepValueResult, DividendPath } from "@/components/report/types";
import type { SavedAnalysis } from "@/types/analysis";

// The panel is replaced by a recorder: what matters here is the price it is handed, not
// its own behaviour (analyst-panel.test.tsx covers that).
const panelCalls = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }));
vi.mock("@/components/analyst-panel", () => ({
  default: (props: Record<string, unknown>) => {
    panelCalls.props.push(props);
    return null;
  },
}));

import AnalysisDetailBody from "@/components/analysis-detail-body";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";
import { NOT_VALUABLE_RESULT, notValuable } from "./unvaluable-test-helpers";

// Round, invented figures: intrinsic 220 / 180 / 130 at MoS 25 → buy targets 165 / 135 / 97.5.
const RESULT: DeepValueResult = {
  method: "EV/EBITDA",
  sector: "Industrials",
  currency: "USD",
  bull: { fairValue: 165 },
  base: { fairValue: 135 },
  bear: { fairValue: 97.5 },
};

// The saved row behind RESULT: the same buy targets in its columns, no lens.
const ANALYSIS: SavedAnalysis = {
  id: "a1",
  ticker: "ORNT",
  companyName: "Orient Test Corp",
  reportMd: "",
  mosPercent: 25,
  currency: "USD",
  fairValueBull: 165,
  fairValueBase: 135,
  fairValueBear: 97.5,
  runStatus: "done",
  createdAt: "2026-10-01T00:00:00.000Z",
};

type BodyProps = ComponentProps<typeof AnalysisDetailBody>;

// No JSX in this file: with vi.mock present, vitest's mock-hoisting pass parses the raw
// source before the JSX transform runs (the same reason as valuation-checks-card.test.tsx).
function renderBody(overrides: Partial<BodyProps> = {}) {
  const props: BodyProps = {
    // The row is in the currency of its report, as a saved one is.
    analysis: { ...ANALYSIS, currency: overrides.result?.currency ?? ANALYSIS.currency },
    analysisId: "a1",
    ticker: "ORNT",
    companyName: "Orient Test Corp",
    reportDate: "October 1, 2026",
    markdown: "## 1. Summary\n\nBody.",
    result: RESULT,
    mosPercent: 25,
    priceAtAnalysis: 142,
    priceCurrency: "USD",
    groundingExtract: null,
    position: { totalShares: 20, weightedAvgCost: 140, currency: "USD" },
    initialCritiques: {},
    initialBlind: {},
    initialResult: {},
    initialFinal: {},
    ...overrides,
  };
  return render(createElement(AnalysisDetailBody, props));
}

function stubQuote(response: { ok: boolean; status: number; body?: unknown }) {
  const fetchMock = vi.fn(async () => ({ ok: response.ok, status: response.status, json: async () => response.body ?? {} }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const lastPanelProps = () => panelCalls.props[panelCalls.props.length - 1];

describe("AnalysisDetailBody — who wrote the analysis", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("an analysis the /deep-value command wrote carries a «Claude Code» chip, with the session's model in its title", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    renderBody({ analysis: { ...ANALYSIS, aiModel: "claude-code:claude-fable-5-2" } });
    const chip = await screen.findByTestId("produced-by-command");
    expect(chip).toHaveTextContent("Claude Code");
    expect(chip).toHaveAttribute("title", "Analysis written by a Claude Code session on claude-fable-5-2");
  });

  it("an analysis the app's own calls made has no such chip", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    renderBody({ analysis: { ...ANALYSIS, aiModel: "claude-opus-5-5" } });
    expect(await screen.findByText("EV/EBITDA")).toBeInTheDocument();
    expect(screen.queryByTestId("produced-by-command")).not.toBeInTheDocument();
    expect(screen.queryByText("Claude Code")).not.toBeInTheDocument();
  });
});

describe("AnalysisDetailBody — one price for the whole page", () => {
  beforeEach(() => {
    panelCalls.props = [];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("when the quote fails, every surface reads the price at analysis and says so", async () => {
    const fetchMock = stubQuote({ ok: false, status: 503 });
    renderBody();

    expect(await screen.findByText(/checks against the price at analysis \(live quote unavailable\) · 142\.00 USD/)).toBeInTheDocument();
    // Said twice: on the recap's price row and beside the verdict.
    expect(screen.getAllByText("Price at analysis")).toHaveLength(2);
    expect(screen.queryByText("Current Price")).not.toBeInTheDocument();
    expect(lastPanelProps()).toMatchObject({ currentPrice: 142, currency: "USD", priceSource: "analysis" });
    // The banner keeps the shares and the cost, but makes no P&L up from an old price.
    expect(screen.getByText(/20 shares/)).toBeInTheDocument();
    expect(screen.queryByText(/\(\+?-?\d+\.\d%\)/)).not.toBeInTheDocument();
    expect(screen.queryByText("Loading P&L…")).not.toBeInTheDocument();
    expect(screen.getByText("P&L not shown: no live price in the position's currency")).toBeInTheDocument();
    // One quote request for the page, not one per card.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/quote/ORNT");
  });

  it("with a live quote, every surface reads it and the banner shows the live P&L (positive control)", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    renderBody();

    expect(await screen.findByText(/checks against the live price · 150\.00 USD/)).toBeInTheDocument();
    expect(screen.getByText("Current Price")).toBeInTheDocument();
    expect(lastPanelProps()).toMatchObject({ currentPrice: 150, currency: "USD", priceSource: "live" });
    // (150 − 140) × 20 = +200.00 (+7.1%) — the separator follows the runner's locale.
    expect(screen.getByText(/\+200[.,]00 \(\+7\.1%\)/)).toBeInTheDocument();
  });

  it("a live quote in another currency than the report: no distance from the price, no P&L, and a note for each", async () => {
    // An LSE quote in pence against a report and lots in pounds: 350 is not 3.50.
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 350, currency: "GBp" } });
    renderBody({ result: { ...RESULT, currency: "GBP" }, position: { totalShares: 20, weightedAvgCost: 3, currency: "GBP" } });

    expect(
      await screen.findByText("Distance from the price not shown: the price is in another currency than the report (GBp · GBP)")
    ).toBeInTheDocument();
    expect(screen.queryByText("Current Price")).not.toBeInTheDocument();
    expect(screen.getByText("P&L not shown: no live price in the position's currency")).toBeInTheDocument();
    expect(screen.queryByText(/\(\+?-?\d+\.\d%\)/)).not.toBeInTheDocument();
  });

  it("open lots in different currencies (no position currency): the cost as a plain number, no P&L", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    renderBody({ position: { totalShares: 30, weightedAvgCost: 140, currency: null } });

    expect(await screen.findByText(/checks against the live price · 150\.00 USD/)).toBeInTheDocument();
    expect(screen.getByText(/30 shares @ 140[.,]00$/)).toBeInTheDocument();
    // The reason named is the mixed lots, not a missing live price: the quote here is live.
    expect(screen.getByText("P&L not shown: the open lots are in different currencies")).toBeInTheDocument();
    expect(screen.queryByText("P&L not shown: no live price in the position's currency")).not.toBeInTheDocument();
    expect(screen.queryByText(/\(\+?-?\d+\.\d%\)/)).not.toBeInTheDocument();
  });

  it("the dividend card sits between the checks card and the dataset tables, and only with a dividend", async () => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "USD", units: "millions" }),
      financials: [makeFinancialsRow({ fiscalYear: 2025, revenue: 1000, dividendsPerShare: 2, freeCashFlow: 100, sharesDiluted: 20 })],
    });
    const { unmount } = renderBody({ groundingExtract: extract });

    await screen.findByText(/checks against the live price/);
    const checks = screen.getByRole("heading", { name: "Deterministic checks" });
    const dividends = screen.getByTestId("dividend-outlook");
    const tables = screen.getByTestId("dataset-table-income");
    expect(checks.compareDocumentPosition(dividends) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dividends.compareDocumentPosition(tables) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    unmount();

    // Nothing declared and no DPS above 0: no card.
    renderBody({ groundingExtract: makeExtract({ financials: [makeFinancialsRow({ fiscalYear: 2025, dividendsPerShare: 0 })] }) });
    await screen.findByText(/checks against the live price/);
    expect(screen.queryByTestId("dividend-outlook")).not.toBeInTheDocument();
  });

  it("the price at analysis keeps the currency of its quote: GBp under a GBP report is a mismatch, GBP is not", async () => {
    stubQuote({ ok: false, status: 503 });
    const gbp = { result: { ...RESULT, currency: "GBP" }, priceAtAnalysis: 3.5, position: null };
    const { unmount } = renderBody({ ...gbp, priceCurrency: "GBp" });
    expect(
      await screen.findByText("Distance from the price not shown: the price is in another currency than the report (GBp · GBP)")
    ).toBeInTheDocument();
    expect(lastPanelProps()).toMatchObject({ currentPrice: 3.5, currency: "GBp", priceSource: "analysis" });
    unmount();

    // Positive control: the same price in pounds is weighed.
    renderBody({ ...gbp, priceCurrency: "GBP" });
    expect((await screen.findAllByText("Price at analysis")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Distance from the price not shown/)).not.toBeInTheDocument();
  });

  it("without a complete valuation block: the Markdown fallback, no quote fetch, no card, no panel", () => {
    const fetchMock = stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    renderBody({ result: null });

    expect(screen.getByRole("heading", { name: "Orient Test Corp" })).toBeInTheDocument();
    expect(screen.getByText("Body.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Deterministic checks" })).not.toBeInTheDocument();
    expect(panelCalls.props).toHaveLength(0);
  });

  it("with no quote and no saved price: the no-price line in place of the card", async () => {
    stubQuote({ ok: false, status: 503 });
    renderBody({ priceAtAnalysis: null });

    expect(
      await screen.findByText("Deterministic checks need a price: no live quote and no price saved with this analysis.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Deterministic checks" })).not.toBeInTheDocument();
    await waitFor(() => expect(lastPanelProps()).toMatchObject({ currentPrice: null }));
  });

  it("with no price the dividend card still shows, after the no-price line and before the tables, without a yield", async () => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    stubQuote({ ok: false, status: 503 });
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "USD", units: "millions" }),
      financials: [makeFinancialsRow({ fiscalYear: 2025, revenue: 1000, dividendsPerShare: 2, freeCashFlow: 100, sharesDiluted: 20 })],
    });
    renderBody({ priceAtAnalysis: null, groundingExtract: extract });

    const noPrice = await screen.findByText(
      "Deterministic checks need a price: no live quote and no price saved with this analysis."
    );
    const dividends = await screen.findByTestId("dividend-outlook");
    const tables = screen.getByTestId("dataset-table-income");
    expect(noPrice.compareDocumentPosition(dividends) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dividends.compareDocumentPosition(tables) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Last DPS")).toBeInTheDocument();
    // No price, so no yield and no note about a currency that does not exist.
    expect(screen.queryByText(/Trailing yield$|Forward yield$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Yield not shown/)).not.toBeInTheDocument();
    // The cost needs no price: the position's yield on cost stays (USD lots, USD dataset).
    expect(screen.getByText("Trailing yield on cost")).toBeInTheDocument();
  });

  it("lets the lenses run only on the extract the page read: none (an unreadable dataset included) disables them", () => {
    stubQuote({ ok: false, status: 503 });
    renderBody({ groundingExtract: null });
    expect(lastPanelProps()).toMatchObject({ hasDataset: false });

    const extract = makeExtract({ meta: makeMeta({ reportingCurrency: "USD" }), financials: [makeFinancialsRow({ fiscalYear: 2025 })] });
    renderBody({ groundingExtract: extract });
    expect(lastPanelProps()).toMatchObject({ hasDataset: true, groundingExtract: extract });
  });
});

// Buy target 135 and intrinsic 180 in the row's columns (RESULT's own figures).
describe("AnalysisDetailBody — the verdict of this analysis beside the method badges", () => {
  beforeEach(() => {
    panelCalls.props = [];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("on a live quote: the verdict and the distance from the buy target, no note on the price", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    renderBody();

    // 135 < 150 ≤ 180, and (150 − 135) / 135 = 11.1%.
    expect(await screen.findByText("WATCH")).toBeInTheDocument();
    expect(screen.getByText("11.1% above buy target (analysis): USD 135")).toBeInTheDocument();
    expect(screen.queryByText("Price at analysis")).not.toBeInTheDocument();
  });

  it("under the buy target: BUY, and the distance reads below", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 108, currency: "USD" } });
    renderBody();

    expect(await screen.findByText("BUY")).toBeInTheDocument();
    // (108 − 135) / 135 = −20.0%.
    expect(screen.getByText("20.0% below buy target (analysis): USD 135")).toBeInTheDocument();
  });

  it("at a price equal to the buy target: BUY, and the distance reads 0.0% below", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 135, currency: "USD" } });
    renderBody();

    expect(await screen.findByText("BUY")).toBeInTheDocument();
    expect(screen.getByText("0.0% below buy target (analysis): USD 135")).toBeInTheDocument();
  });

  it("a quote of 0 is no quote: the verdict is read on the price saved with the analysis", async () => {
    // The quote route answers 400 for a ticker with no price; a 0 from any other answer is read the same way.
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 0, currency: "USD" } });
    renderBody();

    // 135 < 142 ≤ 180, and (142 − 135) / 135 = 5.2%: never "BUY 100.0% below".
    expect(await screen.findByText("WATCH")).toBeInTheDocument();
    expect(screen.getByText("5.2% above buy target (analysis): USD 135")).toBeInTheDocument();
    expect(screen.getAllByText("Price at analysis").length).toBeGreaterThan(0);
  });

  it("a lens moves neither the verdict nor its distance, and its range stands beside them", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    // A lens at 105 (worth 140) beside the report's 135; a mean would buy at 120.
    renderBody({ analysis: { ...ANALYSIS, reviewFairValueBull: 135, reviewFairValueBase: 105, reviewFairValueBear: 75 } });

    expect(await screen.findByText("WATCH")).toBeInTheDocument();
    expect(screen.getByText("11.1% above buy target (analysis): USD 135")).toBeInTheDocument();
    expect(screen.getByText("WATCH").closest("p")).toHaveTextContent(/USD 135FV USD 180lens 140 · 1, below the valuation$/);
  });

  it("keeps the verdict's place while the quote loads, unseen and unread, and gives it to the live one", async () => {
    let answer!: (response: unknown) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => (answer = resolve))));
    renderBody({ analysis: { ...ANALYSIS, reviewFairValueBull: 135, reviewFairValueBase: 105, reviewFairValueBear: 75 } });

    // Laid out on the price saved with the analysis (142), as wide as the line to come.
    const place = screen.getByText("WATCH").parentElement!;
    expect(place).toHaveClass("invisible");
    expect(place).toHaveAttribute("aria-hidden", "true");
    // The range needs no price: it is on screen, and in its final place.
    expect(screen.getByText(/^lens 140 · 1/).closest(".invisible")).toBeNull();

    await act(async () => answer({ ok: true, status: 200, json: async () => ({ regularMarketPrice: 190, currency: "USD" }) }));
    const shown = screen.getByText("OVER FV").parentElement!;
    expect(shown).not.toHaveClass("invisible");
    expect(shown).not.toHaveAttribute("aria-hidden");
    expect(screen.queryByText("WATCH")).not.toBeInTheDocument();
  });

  it("hands the panel the web update's facts, the analysis's currency, and follows the row it re-reads", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    renderBody({ updateNotesMd: 'Notes.\n\n```json\n{ "beta": { "value": 1.4, "kind": "company" } }\n```' });
    await screen.findByText("WATCH");
    expect(lastPanelProps()).toMatchObject({ updateFacts: { beta: { value: 1.4 } }, analysisCurrency: "USD" });
    expect(screen.queryByText(/^lens /)).not.toBeInTheDocument();

    const row = { ...ANALYSIS, reviewFairValueBull: 135, reviewFairValueBase: 105, reviewFairValueBear: 75 };
    act(() => (lastPanelProps() as unknown as { onRow: (r: typeof row) => void }).onRow(row));
    expect(screen.getByText("lens 140 · 1, below the valuation")).toBeInTheDocument();
    expect(screen.getByText("WATCH")).toBeInTheDocument();
  });

  it("knows the currency of an analysis in pence from its result: the column holds ISO codes alone", async () => {
    stubQuote({ ok: false, status: 503 });
    renderBody({ analysis: { ...ANALYSIS, currency: null, reviewFairValueBull: 135, reviewFairValueBase: 105, reviewFairValueBear: 75 }, result: { ...RESULT, currency: "GBp" } });
    await screen.findByText(/checks against the price at analysis/);
    expect(lastPanelProps()).toMatchObject({ analysisCurrency: "GBp" });
    expect(screen.getByText("lens 140 · 1, below the valuation").parentElement).toHaveTextContent("FV GBp 180");
  });

  it("the lenses' range stays without a price, when there is no verdict to stand beside", async () => {
    stubQuote({ ok: false, status: 503 });
    renderBody({
      priceAtAnalysis: null,
      analysis: {
        ...ANALYSIS,
        reviewFairValueBull: 135, reviewFairValueBase: 105, reviewFairValueBear: 75,
        optimistFairValueBull: 165, optimistFairValueBase: 150, optimistFairValueBear: 120,
      },
    });

    expect(await screen.findByText("lenses 140–200 · 2")).toBeInTheDocument();
    expect(screen.queryByText(/^(BUY|WATCH|OVER FV)$/)).not.toBeInTheDocument();
  });

  it("on a quote in another currency than the analysis: no verdict", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 350, currency: "GBp" } });
    renderBody({ result: { ...RESULT, currency: "GBP" }, position: null });

    await screen.findByText(/Distance from the price not shown/);
    expect(screen.queryByText(/^(BUY|WATCH|OVER FV)$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/buy target \(/)).not.toBeInTheDocument();
  });

  it("on the price saved with the analysis: the verdict stays, and says which price it is read on", async () => {
    stubQuote({ ok: false, status: 503 });
    renderBody();

    // (142 − 135) / 135 = 5.2%.
    expect(await screen.findByText("WATCH")).toBeInTheDocument();
    expect(screen.getByText("5.2% above buy target (analysis): USD 135")).toBeInTheDocument();
    const note = screen.getAllByText("Price at analysis").find((el) => el.tagName === "SPAN");
    expect(note).toBeDefined();
    expect(screen.getByText("WATCH").parentElement).toContainElement(note!);
  });

  /** The same analysis as the server saves it since 2026-12-25: its run beside its numbers. */
  const withRun = (bases: number[]) => {
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.75, intrinsic });
    const result: DeepValueResult = {
      ...RESULT, bull: scenario(220), base: scenario(180), bear: scenario(130),
      run: { samples: bases.map((base) => ({ method: "EV/EBITDA", bear: base - 50, base, bull: base + 40 })), failedGates: [] },
    };
    return { result, analysis: { ...ANALYSIS, resultJson: JSON.stringify(result) } };
  };

  it("shows the reliability beside the verdict, the valuations' range beside the base, and the card of both", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 100, currency: "USD" } });
    renderBody(withRun([150, 180, 200]));

    // 50 on 180 is 28% apart: one reason.
    expect((await screen.findByText("BUY")).parentElement).toContainElement(screen.getByText("medium reliability"));
    expect(screen.getAllByText("(150–200)", { exact: false }).length).toBe(2);
    const card = screen.getByTestId("margin-reliability");
    expect(card).toHaveTextContent("the valuations are far apart");
    // Right above the checks.
    expect(card.compareDocumentPosition(screen.getByText("Deterministic checks")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("reads the payout with the profile the run used and the shares of its web notes", async () => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 100, currency: "USD" } });
    const { result } = withRun([150, 180, 200]);
    const cover = { bull: 9, base: 8, bear: 7 };
    const valued: DeepValueResult = {
      ...result,
      run: { ...result.run!, profile: "regulated" },
      costOfCapital: { riskFree: 3, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 8.5, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 8.5 },
      dividends: { policy: "", lastDps: 5, longTermGrowth: 2, coverKind: "eps", path: [2027, 2028, 2029].map((year) => ({ year, bull: 6, base: 5, bear: 4, cover })) as DividendPath["path"] },
    };
    // No EPS and no shares in the dataset: 5 × 100 shares of the notes over 800 is 62.5%.
    const extract = makeExtract({ meta: makeMeta({ reportingCurrency: "USD", units: "millions" }), financials: [makeFinancialsRow({ fiscalYear: 2026, dividendsPerShare: 5, netIncome: 800 })] });
    const facts = { riskFree: null, beta: null, netDebt: null, sharesOutstanding: { value: 100, asOf: "2026-06-30", source: "https://example.com/shares" } };
    renderBody({ result: valued, groundingExtract: extract, analysis: { ...ANALYSIS, resultJson: JSON.stringify(valued) }, updateNotesMd: `Notes.\n\n\`\`\`json\n${JSON.stringify(facts)}\n\`\`\`` });

    expect(await screen.findByText("Implied return 7.0% (yield 5.0% + long-term growth 2.0%) · cost of equity 8.5%")).toBeInTheDocument();
    expect(screen.getByText("Cumulative payout (1y)").nextElementSibling).toHaveTextContent("62.5%");
  });

  it("without any price keeps the level on the card, and no badge", async () => {
    stubQuote({ ok: false, status: 503 });
    renderBody({ ...withRun([150, 180, 200]), priceAtAnalysis: null });

    expect(await screen.findByText("Reliability: medium")).toBeInTheDocument();
    expect(screen.queryByText("medium reliability")).not.toBeInTheDocument();
  });

  it("an analysis saved before has a card with its margin alone, and no reliability", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 100, currency: "USD" } });
    renderBody();

    expect((await screen.findByTestId("margin-reliability")).textContent).toBe("Margin of safety 25% — chosen by the user");
    expect(screen.getByText("BUY")).toBeInTheDocument();
    expect(screen.queryByText(/reliability/i)).not.toBeInTheDocument();
  });

  it("a row whose columns are empty shows the report's cards and no verdict", async () => {
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 150, currency: "USD" } });
    renderBody({ analysis: { ...ANALYSIS, fairValueBull: null, fairValueBase: null, fairValueBear: null } });

    expect(await screen.findByText(/checks against the live price · 150\.00 USD/)).toBeInTheDocument();
    expect(screen.getAllByText("USD 135").length).toBeGreaterThan(0);
    expect(screen.queryByText(/^(BUY|WATCH|OVER FV)$/)).not.toBeInTheDocument();
  });
});

describe("AnalysisDetailBody — an analysis that could not value the stock", () => {
  const dividends = { policy: "Metà degli utili.", lastDps: 0.4, path: [2026, 2027, 2028].map((year) => ({ year, bull: 0.5, base: 0.4, bear: 0.3 })) } as unknown as DividendPath;
  const renderIt = (result: DeepValueResult, extra: Partial<BodyProps> = {}) =>
    renderBody({ analysis: notValuable({ ticker: "ORNT", resultJson: JSON.stringify(result) }), result, mosPercent: 0, priceAtAnalysis: 8, priceCurrency: "EUR", ...extra });
  beforeEach(() => {
    panelCalls.props = [];
    stubQuote({ ok: true, status: 200, body: { regularMarketPrice: 8, currency: "EUR" } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows why, with the measure, and what was tried, in place of the values and all that hangs on them", async () => {
    renderIt({ ...NOT_VALUABLE_RESULT, dividends });
    const card = await screen.findByTestId("unvaluable-card");
    expect(card).toHaveTextContent("I cannot value it");
    expect(card).toHaveTextContent("the valuations are more than 50% apart · 83%");
    expect(card).toHaveTextContent("Primary method: DCF, base EUR 6.00");
    expect(card).toHaveTextContent("Cross-check: EV/EBITDA, EUR 7.00");
    expect(card).toHaveTextContent("5 valuations, base EUR 4.00–9.00");
    expect(card).toHaveTextContent("These are attempts, not a price to buy at.");

    // The checks and the report stay.
    expect(await screen.findByText("Deterministic checks")).toBeInTheDocument();
    expect(screen.getByText("Body.")).toBeInTheDocument();
    expect(screen.queryByText("Valuation Summary")).not.toBeInTheDocument();
    expect(screen.queryByText(/^(BUY|WATCH|OVER FV)$/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("margin-reliability")).not.toBeInTheDocument();
    expect(screen.queryByTestId("dividend-outlook")).not.toBeInTheDocument();
    expect(panelCalls.props).toHaveLength(0);
  });

  it("writes the other measures: the gaps in the data, the base, the distance of the two methods", async () => {
    const run = { ...NOT_VALUABLE_RESULT.run!, unvaluable: ["data_insufficient", "methods_far"] as const, dataGaps: ["few_years", "rows_missing"] as const };
    // 9.601 against 6 is 60.02%: rounded it would read «more than 60% · 60%».
    renderIt({ ...NOT_VALUABLE_RESULT, crossCheck: { method: "EV/EBITDA", intrinsicPerShare: 9.601, reconciliation: "" }, run: { ...run, unvaluable: [...run.unvaluable], dataGaps: [...run.dataGaps] } });
    const card = await screen.findByTestId("unvaluable-card");
    expect(card).toHaveTextContent("the data is not enough to value it · fewer than three fiscal years, the rows the method needs or the number of shares are missing");
    expect(card).toHaveTextContent("the two methods are more than 60% apart · 61%");
  });

  it("a base under zero is written as it is, with no line for what was not declared", async () => {
    const run = { ...NOT_VALUABLE_RESULT.run!, samples: NOT_VALUABLE_RESULT.run!.samples.slice(0, 1), unvaluable: ["value_not_positive" as const] };
    renderIt({ ...NOT_VALUABLE_RESULT, base: { fairValue: -2, intrinsic: -2 }, crossCheck: undefined, run });
    const card = await screen.findByTestId("unvaluable-card");
    expect(card).toHaveTextContent("the base value is zero or negative · EUR -2.00");
    expect(card).not.toHaveTextContent("Cross-check");
    expect(card).not.toHaveTextContent("valuations, base");
  });
});
