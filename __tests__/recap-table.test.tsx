import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import RecapTable from "@/components/report/recap-table";
import type { DeepValueResult } from "@/components/report/types";

// Invented, round figures: (1.5 × 1000 + 60) / 100 = 15.60.
const scenario = (multiple: number, value: number, excessCapital?: number) => ({
  fairValue: value,
  bridge: { driver: "Tangible book", driverValue: 1000, driverYear: 2025, multiple, netDebt: 0, minorities: 0, shares: 100, ...(excessCapital !== undefined && { excessCapital }), intrinsicPerShare: value },
});
const result = (excess?: number): DeepValueResult => ({ method: "P/B", sector: "Banks", currency: "EUR", units: "millions", bull: scenario(1.667, 17.27, excess), base: scenario(1.5, 15.6, excess), bear: scenario(1.167, 12.27, excess) });
const LABELS = { title: "Summary", currentPriceLabel: "Price", bearLabel: "Bear", baseLabel: "Base", bullLabel: "Bull", scenarioHeader: "Scenario", vsPriceHeader: "vs", buyTargetHeader: "Buy", fairValueHeader: "Fair", fvShort: "FV" };

describe("RecapTable — excess capital", () => {
  it("says how much each scenario adds, how much of its value that is, and that nobody verified it", () => {
    render(<RecapTable result={result(60)} {...LABELS} />);
    // 60 over 1,227, 1,560 and 1,727 of value.
    expect(screen.getByTestId("excess-capital")).toHaveTextContent(
      "Excess capital (EUR millions): Bear 60, 4.9% of the FV · Base 60, 3.8% of the FV · Bull 60, 3.5% of the FV. The valuation adds it to the multiple; its amount is not verified."
    );
  });

  it("draws no line when none is declared, or it is zero", () => {
    for (const excess of [undefined, 0]) {
      const { unmount } = render(<RecapTable result={result(excess)} {...LABELS} />);
      expect(screen.queryByTestId("excess-capital")).not.toBeInTheDocument();
      unmount();
    }
  });
});
