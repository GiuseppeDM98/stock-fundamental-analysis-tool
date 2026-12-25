import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { formatLensRange } from "@/lib/format-estimate";
import { ComparisonTable, LensRangeLine, ValuationRuler } from "@/components/report/valuation-ruler";

// Invented: a buy target of 80.46 at a 20% margin is worth 100.575.
const LABELS = { analysis: "Analysis", bear: "Bear", base: "Base", bull: "Bull" };
const textOf = (container: HTMLElement) => container.textContent!.replace(/\u00a0/g, " ");

describe("ValuationRuler", () => {
  const ruler = (currency?: string) => (
    <ValuationRuler
      min={8.904} max={1234.5} price={11.4} buyTargetEdge={80} fvEdge={100} priceLabel="Price" currency={currency}
      markers={{ analysisLabel: "FV", analysis: 100.575, analysts: [{ key: "skeptic", label: "Skeptic", value: 12.345 }] }}
    />
  );

  it("writes every estimate to three figures and the price to two decimals", () => {
    const text = textOf(render(ruler()).container);
    for (const part of ["8.90", "1,230", "FV101", "Skeptic12.3"]) expect(text).toContain(part);
    expect(text).toMatch(/Price11[.,]40/);
  });

  it("puts the currency after an estimate", () => {
    const text = textOf(render(ruler("EUR")).container);
    for (const part of ["8.90 EUR", "FV101 EUR", "Skeptic12.3 EUR"]) expect(text).toContain(part);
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

describe("the lenses' range", () => {
  const range = { low: 80, high: 140, count: 3 };

  it("stays on the level of the table above it", () => {
    expect(textOf(render(<LensRangeLine range={range} base={100} mos={0.25} level="intrinsic" />).container)).toBe("lenses 80.0–140 · 3");
    expect(textOf(render(<LensRangeLine range={range} base={100} mos={0.25} level="buyTarget" />).container)).toBe("lenses 60.0–105 · 3");
  });

  it("writes one lens as one value", () => {
    expect(textOf(render(<LensRangeLine range={{ low: 120, high: 120, count: 1 }} base={120} mos={0} level="intrinsic" />).container)).toBe("lens 120 · 1");
  });

  it("never writes a range between two figures that read the same", () => {
    expect(textOf(render(<LensRangeLine range={{ low: 13.08, high: 13.12, count: 2 }} base={13.1} mos={0} level="intrinsic" />).container)).toBe("lenses 13.1 · 2");
  });

  it("says when every lens is on one side of the analysis's value, on the level shown", () => {
    const text = (base: number, count = 3, level: "intrinsic" | "buyTarget" = "intrinsic") =>
      textOf(render(<LensRangeLine range={count === 1 ? { low: 80, high: 80, count } : range} base={base} mos={0.25} level={level} />).container);
    expect(text(150)).toBe("lenses 80.0–140 · 3, all below the valuation");
    expect(text(150, 3, "buyTarget")).toBe("lenses 60.0–105 · 3, all below the valuation");
    // The toggle never changes the answer: 1002 and 1004 read the same, 752 and 753 do not.
    const close = (level: "intrinsic" | "buyTarget") => textOf(render(<LensRangeLine range={{ low: 1004, high: 1300, count: 2 }} base={1002} mos={0.25} level={level} />).container);
    expect([close("intrinsic"), close("buyTarget")]).toEqual(["lenses 1,000–1,300 · 2", "lenses 753–975 · 2"]);
    expect(text(79)).toBe("lenses 80.0–140 · 3, all above the valuation");
    expect(text(70, 1)).toBe("lens 80.0 · 1, above the valuation");
    expect(text(90, 1)).toBe("lens 80.0 · 1, below the valuation");
    // The same three figures are not a side, nor is a lens on the value itself.
    expect(text(79.99)).toBe("lenses 80.0–140 · 3");
    expect(text(140.2)).toBe("lenses 80.0–140 · 3");
    expect(text(80)).toBe("lenses 80.0–140 · 3");
  });

  it("writes its figures in the language it is given", () => {
    expect(formatLensRange({ low: 12.34, high: 15.9, count: 2 }, { range: "lenti {low}–{high} · {count}", single: "lente {value} · 1" }, "it")).toBe("lenti 12,3–15,9 · 2");
  });
});
