import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { ComparisonTable, ValuationRuler } from "@/components/report/valuation-ruler";

// Invented: a buy target of 80.46 at a 20% margin is worth 100.575.
const LABELS = { analysis: "Analysis", consensus: "Consensus", bear: "Bear", base: "Base", bull: "Bull" };
const textOf = (container: HTMLElement) => container.textContent!.replace(/\u00a0/g, " ");

describe("ValuationRuler", () => {
  const ruler = (currency?: string) => (
    <ValuationRuler
      min={8.904} max={1234.5} price={11.4} buyTargetEdge={80} fvEdge={100} priceLabel="Price" currency={currency}
      markers={{ analysisLabel: "FV", analysis: 100.575, analysts: [{ key: "skeptic", label: "Skeptic", value: 12.345 }], consensusLabel: "Consensus", consensus: 56.46 }}
    />
  );

  it("writes every estimate to three figures and the price to two decimals", () => {
    const text = textOf(render(ruler()).container);
    for (const part of ["8.90", "1,230", "FV101", "Skeptic12.3", "Consensus56.5"]) expect(text).toContain(part);
    expect(text).toMatch(/Price11[.,]40/);
  });

  it("puts the currency after an estimate", () => {
    const text = textOf(render(ruler("EUR")).container);
    for (const part of ["8.90 EUR", "FV101 EUR", "Skeptic12.3 EUR", "Consensus56.5 EUR"]) expect(text).toContain(part);
  });
});

it("writes a price under 1 with up to four decimals", () => {
  const { container } = render(<ValuationRuler min={0.05} max={0.2} price={0.102} buyTargetEdge={0.07} fvEdge={0.11} priceLabel="Price" />);
  expect(textOf(container)).toMatch(/Price0[.,]102/);
});

describe("ComparisonTable", () => {
  it("writes its figures to three figures on both levels", () => {
    const table = (level: "intrinsic" | "buyTarget") => <ComparisonTable analysis={{ bear: 60.04, base: 80.46, bull: 98.76 }} mos={0.2} level={level} labels={LABELS} currency="EUR" />;
    expect(textOf(render(table("buyTarget")).container)).toContain("Bull98.8 EURBase80.5 EURBear60.0 EUR");
    expect(textOf(render(table("intrinsic")).container)).toContain("Bull123 EURBase101 EURBear75.1 EUR");
  });
});
