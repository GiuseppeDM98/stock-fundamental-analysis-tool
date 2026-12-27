// When an analysis says it cannot value a stock, and when a run does not start at all.
import { describe, it, expect } from "vitest";
import type { AnalystResult } from "@/components/report/types";
import { dataGaps, isShare, methodsDistance, runBlockers, unvaluableLines, unvaluableReasons, type UnvaluableInput } from "@/lib/report/valuability";
import type { FiscalYearFinancials, ValuationProfile } from "@/types/grounding";
import { makeExtract, makeFinancialsRow, makeMeta, threeYears } from "./grounding-test-helpers";
import { NOT_VALUABLE_RESULT } from "./unvaluable-test-helpers";

const extractOf = (profile: ValuationProfile, financials: FiscalYearFinancials[]) => makeExtract({ meta: makeMeta({ profile, profileSource: "decider" }), financials });
const OPERATING = { revenue: 1000, ebitda: 200, freeCashFlow: 100 };
const SHARES = { sharesOutstanding: 100 };

describe("runBlockers", () => {
  const confirmed = makeExtract({ meta: makeMeta({ profileSource: "user" }) });

  it("stops on an instrument Yahoo says is not a share, never on one it says nothing of", () => {
    expect(isShare("EQUITY")).toBe(true);
    expect(isShare(null)).toBe(true);
    expect(isShare(undefined)).toBe(true);
    expect(isShare("ETF")).toBe(false);
    expect(runBlockers(confirmed, "ETF")).toEqual(["not_a_share"]);
    expect(runBlockers(confirmed, null)).toEqual([]);
  });

  it("stops on a profile nobody confirmed, a dataset saved before profiles included", () => {
    expect(runBlockers(makeExtract({ meta: makeMeta({ profileSource: "default" }) }), "EQUITY")).toEqual(["profile_unconfirmed"]);
    expect(runBlockers(makeExtract(), "CRYPTOCURRENCY")).toEqual(["not_a_share", "profile_unconfirmed"]);
    expect(runBlockers(makeExtract({ meta: makeMeta({ profileSource: "decider" }) }), "EQUITY")).toEqual([]);
  });
});

describe("dataGaps", () => {
  it("asks for three fiscal years", () => {
    expect(dataGaps(extractOf("operating", threeYears(OPERATING, SHARES)))).toEqual([]);
    expect(dataGaps(extractOf("operating", threeYears(OPERATING, SHARES).slice(-2)))).toEqual(["few_years"]);
    expect(dataGaps(extractOf("operating", []))).toEqual(["few_years", "rows_missing"]);
  });

  it("asks an operating company for a cash flow in its last year, free or operating", () => {
    const last = (row: Partial<FiscalYearFinancials>) => dataGaps(extractOf("operating", threeYears(OPERATING, { ...SHARES, freeCashFlow: null, ...row })));
    expect(last({})).toEqual(["rows_missing"]);
    expect(last({ cfo: 120 })).toEqual([]);
    expect(last({ freeCashFlow: 90 })).toEqual([]);
    // An EBIT stands in for an EBITDA; a missing revenue has no stand-in.
    expect(last({ cfo: 120, ebitda: null, ebit: 150 })).toEqual([]);
    expect(last({ cfo: 120, revenue: null })).toEqual(["rows_missing"]);
  });

  it("asks a regulated company for no cash flow, and for no revenue where a recent year has its asset base", () => {
    expect(dataGaps(extractOf("regulated", threeYears({ revenue: 1000, ebitda: 200 }, SHARES)))).toEqual([]);
    const bare = (rab: (number | null)[]) => rab.map((regulatedAssetBase, i) => makeFinancialsRow({ fiscalYear: 2023 + i, regulatedAssetBase, ...(i === 2 ? SHARES : {}) }));
    // The asset base of the year before the last is one the method reads.
    expect(dataGaps(extractOf("regulated", bare([null, 3000, null])))).toEqual([]);
    expect(dataGaps(extractOf("regulated", bare([null, null, null])))).toEqual(["rows_missing"]);
  });

  it("asks a bank for its income and equity, a holding for its equity", () => {
    expect(dataGaps(extractOf("financial", threeYears({ netIncome: 100, totalEquity: 1000 }, SHARES)))).toEqual([]);
    expect(dataGaps(extractOf("financial", threeYears({ totalEquity: 1000 }, SHARES)))).toEqual(["rows_missing"]);
    expect(dataGaps(extractOf("holding", threeYears({ totalEquity: 1000 }, SHARES)))).toEqual([]);
    expect(dataGaps(extractOf("holding", threeYears({ netIncome: 100 }, SHARES)))).toEqual(["rows_missing"]);
  });

  it("asks for a share count, unless it is known elsewhere", () => {
    const noShares = extractOf("operating", threeYears(OPERATING));
    expect(dataGaps(noShares)).toEqual(["rows_missing"]);
    expect(dataGaps(noShares, true)).toEqual([]);
    // A zero is a count nobody found.
    expect(dataGaps(extractOf("operating", threeYears(OPERATING, { sharesOutstanding: null, sharesDiluted: 0 })))).toEqual(["rows_missing"]);
  });
});

describe("unvaluableReasons", () => {
  const samplesAt = (...bases: number[]) => bases.map((base) => ({ method: "DCF", bear: base - 1, base, bull: base + 1 }));
  const reasons = (overrides: Partial<UnvaluableInput>) => unvaluableReasons({ baseIntrinsic: 10, crossCheckIntrinsic: 11, samples: samplesAt(9, 10, 11), gaps: [], ...overrides });

  it("accepts a valuation with none of the four signs", () => {
    expect(reasons({})).toEqual([]);
    expect(reasons({ crossCheckIntrinsic: null, samples: samplesAt(10) })).toEqual([]);
  });

  it("any gap in the data is one reason", () => {
    expect(reasons({ gaps: ["few_years"] })).toEqual(["data_insufficient"]);
    expect(reasons({ gaps: ["few_years", "rows_missing"] })).toEqual(["data_insufficient"]);
  });

  it("a base of zero or less is worth no price, and no distance is measured from it", () => {
    expect(reasons({ baseIntrinsic: 0, crossCheckIntrinsic: 10 })).toEqual(["value_not_positive"]);
    expect(reasons({ baseIntrinsic: -5, crossCheckIntrinsic: 10 })).toEqual(["value_not_positive"]);
  });

  it("valuations over 50% apart, and exactly 50% is not", () => {
    expect(reasons({ samples: samplesAt(7.5, 10, 12.5) })).toEqual([]);
    expect(reasons({ samples: samplesAt(7.5, 10, 12.6) })).toEqual(["samples_disagree"]);
  });

  it("two methods over 60% apart, on either side, and exactly 60% is not", () => {
    expect(reasons({ crossCheckIntrinsic: 16 })).toEqual([]);
    expect(reasons({ crossCheckIntrinsic: 4 })).toEqual([]);
    expect(reasons({ crossCheckIntrinsic: 16.1 })).toEqual(["methods_far"]);
    expect(reasons({ crossCheckIntrinsic: 3.9 })).toEqual(["methods_far"]);
    // 1.92 against 1.2 is 60%, whatever the binary noise.
    expect(methodsDistance(1.2, 1.92)).toBe(0.6);
  });

  it("lists every reason, in a fixed order", () => {
    expect(reasons({ gaps: ["rows_missing"], samples: samplesAt(2, 10, 20), crossCheckIntrinsic: 50 })).toEqual(["data_insufficient", "samples_disagree", "methods_far"]);
  });
});

describe("unvaluableLines", () => {
  const result = NOT_VALUABLE_RESULT as AnalystResult;
  const run = NOT_VALUABLE_RESULT.run!;
  const two = extractOf("operating", threeYears(OPERATING, SHARES).slice(-2));

  it("writes each reason with its measure", () => {
    expect(unvaluableLines({ ...run, unvaluable: ["data_insufficient", "samples_disagree"], dataGaps: ["few_years", "rows_missing"] }, result, extractOf("operating", threeYears({ revenue: 1000 }, SHARES).slice(-2)))).toEqual([
      "the dataset has 2 fiscal years, fewer than 3",
      "the dataset lacks the rows the operating method needs for 2025",
      "the run's valuations are more than 50% apart (lowest 4.00, highest 9.00)",
    ]);
    expect(unvaluableLines({ ...run, unvaluable: ["value_not_positive"] }, result, two)).toEqual(["the base value is zero or negative"]);
    const far = { ...result, crossCheck: { method: "EV/EBITDA", intrinsicPerShare: 12, reconciliation: "" } };
    expect(unvaluableLines({ ...run, unvaluable: ["methods_far"] }, far, two)).toEqual(["the two methods are more than 60% apart (DCF 6.00, EV/EBITDA 12.00)"]);
  });

  it("names the shares when they alone are missing, not the rows of the method", () => {
    const gap = { ...run, unvaluable: ["data_insufficient" as const], dataGaps: ["rows_missing" as const] };
    expect(unvaluableLines(gap, result, extractOf("operating", threeYears(OPERATING)))).toEqual(["neither the dataset nor the web update has the number of shares"]);
  });

  it("judges the rows by the run's own profile, not by one the dataset was given later", () => {
    const gap = { ...run, profile: "operating" as const, unvaluable: ["data_insufficient" as const], dataGaps: ["rows_missing" as const] };
    const corrected = extractOf("holding", threeYears({ revenue: 1000, totalEquity: 900 }, SHARES));
    expect(unvaluableLines(gap, result, corrected)).toEqual(["the dataset lacks the rows the operating method needs for 2025"]);
  });

  it("is never empty on thin data, even without its gaps", () => {
    expect(unvaluableLines({ ...run, unvaluable: ["data_insufficient"], dataGaps: undefined }, result, two)).toEqual(["the dataset is not enough to value the stock"]);
  });

  it("names no year on a dataset that has none", () => {
    const none = { ...run, unvaluable: ["data_insufficient" as const], dataGaps: ["few_years" as const, "rows_missing" as const] };
    expect(unvaluableLines(none, result, extractOf("operating", []))).toEqual(["the dataset has 0 fiscal years, fewer than 3", "the dataset lacks the rows the operating method needs"]);
  });
});
