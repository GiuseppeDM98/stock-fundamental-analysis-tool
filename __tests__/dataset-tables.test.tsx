import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { render, screen, within } from "@testing-library/react";

import { DatasetTables } from "@/components/report/dataset-tables";
import { pasteSource } from "@/lib/grounding/merge";
import { emptyRowSources } from "@/types/dataset";
import { makeExtract, makeFinancialsRow, makeMeta, makeMultiplesRow } from "./grounding-test-helpers";

// Invented, round figures: five years of income statement from one block, the balance
// sheet of the last year from another block with no source recorded.
const YEARS = [2021, 2022, 2023, 2024, 2025];
const EXTRACT = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
  financials: YEARS.map((fiscalYear, i) =>
    makeFinancialsRow({
      fiscalYear,
      revenue: 800 + 50 * i,
      eps: 0.7 + 0.05 * i,
      totalDebt: fiscalYear === 2025 ? 400 : null,
      sources: { ...emptyRowSources(), income: pasteSource("blk-is"), mixed: { income: fiscalYear === 2025, balance: false, cashFlow: false } },
    })
  ),
  multiples: [makeMultiplesRow({ fiscalYear: 2025, pe: 12, source: pasteSource("blk-mult") })],
});

describe("DatasetTables", () => {
  it("shows the income statement with one column per year and the source row first", () => {
    render(createElement(DatasetTables, { extract: EXTRACT }));
    const income = within(screen.getByTestId("dataset-table-income"));
    expect(income.getByText("Income statement")).toBeInTheDocument();
    expect(income.getByText("EUR · millions")).toBeInTheDocument();
    const [header, sourceRow, revenueRow] = income.getAllByRole("row");
    expect(within(header).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["", ...YEARS.map(String)]);
    expect(within(sourceRow).getByText("Source")).toBeInTheDocument();
    expect(within(sourceRow).getAllByText(/paste/)).toHaveLength(5);
    expect(within(sourceRow).getByText("+1")).toBeInTheDocument();
    expect(revenueRow.textContent).toContain("1,000");
    // EPS with two decimals, a missing value as a dash.
    expect(income.getByText("0.90")).toBeInTheDocument();
  });

  it("writes earnings and dividends per share under 1 with up to four decimals, and a ratio with two", () => {
    const extract = makeExtract({
      financials: [makeFinancialsRow({ fiscalYear: 2025, eps: 0.0125, dividendsPerShare: 0.0035 })],
      multiples: [makeMultiplesRow({ fiscalYear: 2025, pb: 0.4567 })],
    });
    render(createElement(DatasetTables, { extract }));
    for (const figure of ["0.0125", "0.0035", "0.46"]) expect(screen.getByText(figure)).toBeInTheDocument();
  });

  it("shows a statement with values but no recorded source with a dash chip, and hides the empty ones", () => {
    render(createElement(DatasetTables, { extract: EXTRACT }));
    const balance = within(screen.getByTestId("dataset-table-balance"));
    const sourceRow = balance.getAllByRole("row")[1];
    expect(within(sourceRow).getAllByText("—")).toHaveLength(5);
    expect(screen.queryByTestId("dataset-table-cashFlow")).not.toBeInTheDocument();
    expect(screen.queryByTestId("dataset-table-estimates")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("dataset-table-multiples")).getByText("12.00")).toBeInTheDocument();
  });

  it("keeps the three most recent years when compact", () => {
    render(createElement(DatasetTables, { extract: EXTRACT, compact: true }));
    const header = within(screen.getByTestId("dataset-table-income")).getAllByRole("row")[0];
    expect(within(header).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["", "2023", "2024", "2025"]);
  });

  it("shows the rows of a bank with their values, and no empty row that does not describe one", () => {
    const bank = { fiscalYear: 2025, revenue: 640, tangibleBookValue: 1000, rote: 13, costOfRisk: 0.45, cet1Ratio: 15.2, sharesOutstanding: 100, totalEquity: 1120 };
    const extract = (profile: "financial" | "operating") => makeExtract({ meta: makeMeta({ units: "millions", profile }), financials: [makeFinancialsRow(bank)] });
    const { unmount } = render(createElement(DatasetTables, { extract: extract("financial") }));
    const valueOf = (label: string) => screen.getByText(label).closest("tr")!.lastElementChild!.textContent;
    expect(valueOf("Tangible book value")).toBe("1,000");
    expect(valueOf("RoTE (%)")).toBe("13.00");
    expect(valueOf("Cost of risk (%)")).toBe("0.45");
    expect(valueOf("Shares outstanding")).toBe("100");
    expect(within(screen.getByTestId("dataset-table-balance")).getByText("CET1 ratio (%)")).toBeInTheDocument();
    for (const label of ["Combined ratio (%)", "Regulated asset base (RAB)", "EBITDA", "Net debt", "Total debt"]) expect(screen.queryByText(label)).not.toBeInTheDocument();
    // A figure every company has, not found, still says so.
    expect(valueOf("Net income")).toBe("—");
    unmount();
    render(createElement(DatasetTables, { extract: extract("operating") }));
    expect(valueOf("EBITDA")).toBe("—");
    expect(screen.queryByText("Combined ratio (%)")).not.toBeInTheDocument();
  });

  it("still shows a bank's EBITDA when an older dataset has one, and in a compact table reads the years on screen", () => {
    const rows = [2021, 2022, 2023, 2024].map((fiscalYear) => makeFinancialsRow({ fiscalYear, revenue: 600, ebitda: fiscalYear === 2021 ? 200 : null }));
    const extract = makeExtract({ meta: makeMeta({ profile: "financial" }), financials: rows });
    const { unmount } = render(createElement(DatasetTables, { extract }));
    expect(screen.getByText("EBITDA")).toBeInTheDocument();
    unmount();
    render(createElement(DatasetTables, { extract, compact: true }));
    expect(screen.queryByText("EBITDA")).not.toBeInTheDocument();
  });

  it("shows a web source by its host, and an unverified one as such", () => {
    const opened = { kind: "web" as const, url: "https://www.ir.ornitorinco.example/annual-report-2025.pdf", title: "Annual report 2025", asOf: "2026-03", blockId: null, verified: true };
    const notOpened = { kind: "web" as const, url: "https://data.example/ORNT/multiples", title: "ORNT multiples", asOf: "2026-09", blockId: null, verified: false };
    render(
      createElement(DatasetTables, {
        extract: makeExtract({
          meta: makeMeta({ reportingCurrency: "USD", units: "millions" }),
          financials: [makeFinancialsRow({ fiscalYear: 2025, revenue: 1080, depreciationAmortization: 75, sources: { ...emptyRowSources(), income: opened, cashFlow: opened } })],
          multiples: [makeMultiplesRow({ fiscalYear: 2025, pe: 21, source: notOpened })],
        }),
      })
    );
    const incomeSource = within(screen.getByTestId("dataset-table-income")).getAllByRole("row")[1];
    expect(within(incomeSource).getByText("🌐 ir.ornitorinco.example")).toBeInTheDocument();
    expect(within(incomeSource).queryByText(/unverified/)).not.toBeInTheDocument();
    const multiplesSource = within(screen.getByTestId("dataset-table-multiples")).getAllByRole("row")[1];
    expect(within(multiplesSource).getByText("🌐 data.example")).toBeInTheDocument();
    expect(within(multiplesSource).getByText("· unverified")).toBeInTheDocument();
    // D&A sits in the cash flow table, the input of an EBITDA the research computed.
    const daRow = within(screen.getByTestId("dataset-table-cashFlow")).getByText("D&A").closest("tr")!;
    expect(daRow.textContent).toContain("75");
  });
});
