import { describe, it, expect } from "vitest";
import {
  lensBases,
  lensRange,
  analystTriple,
  presentAnalysts,
  ANALYST_COLUMNS,
} from "@/lib/report/consensus";
import type { SavedAnalysis } from "@/types/analysis";

function makeAnalysis(overrides: Partial<SavedAnalysis>): SavedAnalysis {
  return {
    id: "id",
    ticker: "TEST",
    companyName: "Test Co",
    reportMd: "",
    mosPercent: 0,
    priceAtAnalysis: null,
    fairValueBull: null,
    fairValueBase: null,
    fairValueBear: null,
    valuationMethod: null,
    reviewMd: null,
    reviewFairValueBull: null,
    reviewFairValueBase: null,
    reviewFairValueBear: null,
    reviewValuationMethod: null,
    optimistCritiqueMd: null,
    optimistFairValueBull: null,
    optimistFairValueBase: null,
    optimistFairValueBear: null,
    optimistValuationMethod: null,
    qualityCritiqueMd: null,
    qualityFairValueBull: null,
    qualityFairValueBase: null,
    qualityFairValueBear: null,
    qualityValuationMethod: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("analystTriple", () => {
  it("returns null when a lens has incomplete fair values", () => {
    const a = makeAnalysis({ reviewFairValueBase: 90 }); // missing bear/bull
    expect(analystTriple(a, "skeptic")).toBeNull();
  });

  it("reads a lens's full triple and leaves others null", () => {
    const a = makeAnalysis({
      reviewFairValueBear: 70,
      reviewFairValueBase: 90,
      reviewFairValueBull: 110,
    });
    expect(analystTriple(a, "skeptic")).toEqual({ bear: 70, base: 90, bull: 110 });
    expect(analystTriple(a, "optimist")).toBeNull();
    expect(analystTriple(a, "quality")).toBeNull();
  });
});

describe("presentAnalysts", () => {
  it("lists only lenses with a full triple, in display order", () => {
    const a = makeAnalysis({
      reviewFairValueBear: 70,
      reviewFairValueBase: 90,
      reviewFairValueBull: 110,
      qualityFairValueBear: 60,
      qualityFairValueBase: 80,
      qualityFairValueBull: 100,
    });
    expect(presentAnalysts(a).map((x) => x.angle)).toEqual(["skeptic", "quality"]);
  });
});

describe("lensBases / lensRange", () => {
  // Buy targets at a 25% margin: worth 80 / 120 / 140.
  const skeptic = { reviewFairValueBear: 45, reviewFairValueBase: 60, reviewFairValueBull: 75 };
  const optimist = { optimistFairValueBear: 67.5, optimistFairValueBase: 90, optimistFairValueBull: 112.5 };
  const quality = { qualityFairValueBear: 78.75, qualityFairValueBase: 105, qualityFairValueBull: 131.25 };

  it("grosses each lens's base up by the analysis's margin, in display order", () => {
    expect(lensBases(makeAnalysis({ mosPercent: 25, ...quality, ...skeptic, ...optimist }))).toEqual([80, 120, 140]);
  });

  it("gives the lowest and the highest with how many ran", () => {
    expect(lensRange(makeAnalysis({ mosPercent: 25, ...skeptic, ...optimist, ...quality }))).toEqual({ low: 80, high: 140, count: 3 });
  });

  it("is one value for one lens, and null for none", () => {
    expect(lensRange(makeAnalysis({ mosPercent: 25, ...skeptic }))).toEqual({ low: 80, high: 80, count: 1 });
    expect(lensRange(makeAnalysis({ fairValueBear: 80, fairValueBase: 100, fairValueBull: 120 }))).toBeNull();
    expect(lensBases(makeAnalysis({}))).toEqual([]);
  });
});

describe("ANALYST_COLUMNS", () => {
  it("maps each lens's final JSON to its own result column", () => {
    expect(ANALYST_COLUMNS.skeptic.result).toBe("reviewResultJson");
    expect(ANALYST_COLUMNS.optimist.result).toBe("optimistResultJson");
    expect(ANALYST_COLUMNS.quality.result).toBe("qualityResultJson");
  });
});
