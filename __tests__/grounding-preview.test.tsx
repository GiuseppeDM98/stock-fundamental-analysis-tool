import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { GroundingPreview, warningLabelKey } from "@/components/report/grounding-preview";
import { DATASET_WARNING_CODES } from "@/lib/datasets/parse";
import type { GroundingExtractResponse } from "@/lib/grounding-client";
import { computeBasisReconciliation } from "@/lib/grounding/basis";
import {
  computeImpliedExpectations,
  computeMarketImplied,
  computeMultipleStats,
  computeValuationGrid,
} from "@/lib/grounding/anchors";
import { translations } from "@/lib/i18n/translations";
import { makeEstimateRow, makeExtract, makeFinancialsRow, makeMeta, makeMultiplesRow } from "./grounding-test-helpers";

// Rendered in Italian on purpose: the grid row labels in the pure lib are plain English,
// so only a non-English render proves they are translated at display time.
vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    language: "it" as const,
    setLanguage: () => {},
    t: (key: string) => translations.it[key as keyof typeof translations.it] ?? key,
    locale: "it-IT",
  }),
}));

// Two overlapping years with a reported EV (kE computable, but n=2 ⇒ low confidence), no
// market-cap data (kB not estimable ⇒ assumed), and a forward estimate for the grid's
// third row and the implied-expectations read.
const BRIDGE = { netDebt: 11500, minorityInterest: 3200, sharesDiluted: 3150 };
const EXTRACT = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
  financials: [
    makeFinancialsRow({ fiscalYear: 2024, ebitda: 13600, ...BRIDGE }),
    makeFinancialsRow({ fiscalYear: 2025, ebitda: 14200, ...BRIDGE }),
  ],
  multiples: [
    makeMultiplesRow({ fiscalYear: 2023, evEbitda: 3.0 }),
    makeMultiplesRow({ fiscalYear: 2024, evEbitda: 3.4, enterpriseValue: 3.4 * 13600 }),
    makeMultiplesRow({ fiscalYear: 2025, evEbitda: 4.0, enterpriseValue: 4.0 * 14200 }),
  ],
  estimates: [makeEstimateRow({ fiscalYear: 2026, ebitda: 15100 })],
});

function buildResult(extract = EXTRACT): GroundingExtractResponse {
  const basis = computeBasisReconciliation(extract);
  return {
    blockResults: [],
    failedBlockIds: [],
    extract: extract,
    basis,
    stats: computeMultipleStats(extract.multiples),
    grid: computeValuationGrid(extract, basis),
    marketImplied: computeMarketImplied(16, "EUR", extract, basis),
    impliedExpectations: computeImpliedExpectations(16, "EUR", extract, basis),
    warnings: [],
  };
}

function renderPreview(result: GroundingExtractResponse = buildResult()) {
  return render(createElement(GroundingPreview, { ticker: "ENI.MI", result, confirmed: false, onEdit: () => {}, onConfirm: () => {} }));
}

describe("GroundingPreview — a profile the dataset was never asked about", () => {
  const chosen = (row: object = {}) => ({ ...EXTRACT, meta: { ...EXTRACT.meta, profile: "financial" as const, profileSource: "user" as const }, financials: EXTRACT.financials.map((r) => ({ ...r, ...row })) });
  const show = (extract: typeof EXTRACT, onRedoResearch?: () => void) =>
    render(createElement(GroundingPreview, { ticker: "ENI.MI", result: buildResult(extract), confirmed: false, onConfirm: () => {}, onProfileChange: () => {}, onRedoResearch }));
  const NOTE = "Le righe di questo profilo non sono nel dataset.";

  it("says its rows are missing, and runs the research again on a click", () => {
    const redo = vi.fn();
    show(chosen(), redo);
    expect(screen.getByText(NOTE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Rifai la ricerca" }));
    expect(redo).toHaveBeenCalledTimes(1);
  });

  it("gives the note alone where there is no research to run, and none once a row is there", () => {
    const { unmount } = show(chosen());
    expect(screen.getByText(NOTE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rifai la ricerca" })).not.toBeInTheDocument();
    unmount();
    show(chosen({ tangibleBookValue: 1000 }), vi.fn()).unmount();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
    // Asked for and not found: a new research, paid again, would not find them either.
    render(createElement(GroundingPreview, { ticker: "ENI.MI", result: buildResult(chosen()), confirmed: false, onConfirm: () => {}, onProfileChange: () => {}, researchedFor: "financial", onRedoResearch: vi.fn() }));
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
    expect(screen.getByText(/ha cercato i dati propri di questo profilo e non li ha trovati/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rifai la ricerca" })).not.toBeInTheDocument();
  });

  it("drops the caveats on an EBITDA a bank does not have", () => {
    const bare = { ...EXTRACT, multiples: [], financials: EXTRACT.financials.map((r) => ({ ...r, ebitda: null })) };
    const warnings = [{ code: "basis_unverifiable" as const, severity: "warn" as const, fiscalYear: null, detail: "statement EBITDA absent" }];
    const preview = (extract: typeof EXTRACT) => render(createElement(GroundingPreview, { ticker: "ENI.MI", result: { ...buildResult(extract), warnings }, confirmed: false, onConfirm: () => {} }));
    const { unmount } = preview(bare);
    expect(screen.getByText(translations.it.groundingNoMarketImplied)).toBeInTheDocument();
    expect(screen.getByText(/statement EBITDA absent/)).toBeInTheDocument();
    unmount();
    preview({ ...bare, meta: { ...bare.meta, profile: "financial" } } as typeof EXTRACT);
    for (const text of [translations.it.groundingNoMarketImplied, translations.it.groundingBasisRowTitle]) expect(screen.queryByText(text)).not.toBeInTheDocument();
    expect(screen.queryByText(/statement EBITDA absent/)).not.toBeInTheDocument();
  });
});

describe("GroundingPreview", () => {
  it("translates the grid row labels and tags each row with its horizon", () => {
    renderPreview();
    // The dataset tables come first; the grid is the table with the horizon tags.
    const grid = within(screen.getAllByRole("table").find((table) => within(table).queryByText("trailing"))!);

    expect(grid.getByText(/Ultimo esercizio \(2025\)/)).toBeInTheDocument();
    expect(grid.getByText(/Mediana 5a/)).toBeInTheDocument();
    expect(grid.getByText(/2026e/)).toBeInTheDocument();
    expect(grid.getByText("trailing")).toBeInTheDocument();
    expect(grid.getByText("metà ciclo")).toBeInTheDocument();
    expect(grid.getByText("forward")).toBeInTheDocument();
    expect(screen.queryByText(/Last FY/)).not.toBeInTheDocument();
  });

  it("writes a grid value under 1 with up to four decimals", () => {
    renderPreview(buildResult({ ...EXTRACT, financials: EXTRACT.financials.map((row) => ({ ...row, sharesDiluted: 315_000 })) }));
    // Median 3.4 × 14,200 − 11,500 − 3,200 = 33,580, over 315,000 shares.
    expect(screen.getByText("0.1066")).toBeInTheDocument();
  });

  it("labels the raw EV/EBITDA history as provider basis, apart from the same-basis grid", () => {
    renderPreview();

    expect(screen.getByText(/tabella grezza, base fornitore/)).toBeInTheDocument();
    expect(screen.getByText(/stessa base del conto economico, riscalata per kE/)).toBeInTheDocument();
  });

  it("shows a low kE confidence and an assumed kB", () => {
    renderPreview();

    expect(screen.getByText(/affidabilità: bassa/)).toBeInTheDocument();
    expect(screen.getByText(/Affidabilità bassa/)).toBeInTheDocument();
    expect(screen.getByText(/kB assunto = 1/)).toBeInTheDocument();
  });

  it("renders the 'what must be true' implied-expectations read", () => {
    renderPreview();

    expect(screen.getByText("Cosa deve essere vero")).toBeInTheDocument();
    expect(screen.getByText(/il prezzo attuale richiede un EBITDA di/)).toBeInTheDocument();
    expect(screen.getByText(/Multiplo che il mercato paga sulla prossima stima/)).toBeInTheDocument();
  });

  it("omits the implied-expectations read when the route could not compute it", () => {
    renderPreview({ ...buildResult(), impliedExpectations: null });

    expect(screen.queryByText("Cosa deve essere vero")).not.toBeInTheDocument();
  });

  it("opens on the dataset tables, with the source row first", () => {
    renderPreview();
    const income = within(screen.getByTestId("dataset-table-income"));
    expect(income.getByText("Conto economico")).toBeInTheDocument();
    const [sourceRow] = income.getAllByRole("row").slice(1); // after the header row
    expect(within(sourceRow).getByText("Fonte")).toBeInTheDocument();
  });

  it("offers a retry for each failed block, and only with an onRetry", () => {
    const onRetry = vi.fn();
    const result = { ...buildResult(), failedBlockIds: ["blk-2"] };
    render(
      createElement(GroundingPreview, {
        ticker: "AAA.MI",
        result,
        confirmed: false,
        onEdit: () => {},
        onConfirm: () => {},
        failedBlocks: [{ id: "blk-2", position: 2 }],
        onRetry,
      })
    );
    fireEvent.click(screen.getByRole("button", { name: /Riprova questo blocco #2/ }));
    expect(onRetry).toHaveBeenCalledWith("blk-2");
  });

  it("shows the profile with the classifier's reason, and hands up the user's choice", () => {
    const onProfileChange = vi.fn();
    const decided = makeExtract({ ...EXTRACT, meta: makeMeta({ ...EXTRACT.meta, profile: "regulated", profileSource: "decider", profileReason: "A regulator sets its tariff." }) });
    render(createElement(GroundingPreview, { ticker: "AAA", result: buildResult(decided), confirmed: false, onConfirm: vi.fn(), onProfileChange }));
    const select = screen.getByRole("combobox", { name: "Profilo" });
    expect(select).toHaveValue("regulated");
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Società operativa", "Banca o assicurazione", "Regolata", "Holding"]);
    expect(screen.getByText("A regulator sets its tariff.")).toBeInTheDocument();
    fireEvent.change(select, { target: { value: "financial" } });
    expect(onProfileChange).toHaveBeenCalledWith("financial");
  });

  it("says who chose it, or that nobody did, and is plain text where it cannot be changed", () => {
    const at = (meta: object) => createElement(GroundingPreview, { ticker: "AAA", result: buildResult(makeExtract({ ...EXTRACT, meta: makeMeta({ ...EXTRACT.meta, ...meta }) })), confirmed: false, onConfirm: vi.fn() });
    const { rerender } = render(at({ profile: "holding", profileSource: "user", profileReason: null }));
    expect(screen.getByTestId("dataset-profile")).toHaveTextContent("ProfiloHoldingscelto da te");
    expect(screen.queryByRole("combobox")).toBeNull();
    // A dataset saved before profiles: undecided, in amber.
    rerender(at({}));
    expect(screen.getByText("Non deciso: conferma il profilo prima di lanciare.")).toHaveClass("text-warning");
    expect(screen.getByTestId("dataset-profile")).toHaveTextContent("Società operativa");
  });

  it("renders no retry button without an onRetry", () => {
    renderPreview();
    expect(screen.queryByRole("button", { name: /Riprova questo blocco/ })).not.toBeInTheDocument();
  });
});

describe("warningLabelKey", () => {
  // The code → label map is a Partial record, so the compiler does not catch a code added
  // without its label: every stored dataset code must read as words, in both languages.
  it.each(DATASET_WARNING_CODES)("gives the stored code %s its own label in English and Italian", (code) => {
    const key = warningLabelKey(code);
    expect(key).not.toBe("groundingWarnGeneric");
    expect(translations.en[key]).toBeTruthy();
    expect(translations.it[key]).toBeTruthy();
  });
});
