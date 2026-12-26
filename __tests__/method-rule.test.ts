import { describe, it, expect } from "vitest";
import { datasetProfile, formatMethodRuleForPrompt, formatPayout, impliedReturn, METHODS_BY_PROFILE, payoutRatio, profileRowsMissing, recomputeDdm, requiredMethods, type RequiredMethods } from "@/lib/grounding/method-rule";
import { methodFamily } from "@/lib/grounding/method-family";
import { VALUATION_PROFILES, type FiscalYearFinancials } from "@/types/grounding";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";

// Invented, round figures.
type Row = Partial<Omit<FiscalYearFinancials, "fiscalYear">>;
const dataset = (...rows: Row[]) => makeExtract({ meta: makeMeta({ units: "millions" }), financials: rows.map((row, i) => makeFinancialsRow({ fiscalYear: 2026 - rows.length + i, ...row })) });
/** Three years that each pay out this share of an EPS of 1. */
const paying = (ratio: number) => dataset(...[1, 2, 3].map(() => ({ dividendsPerShare: ratio, eps: 1 })));

describe("payoutRatio", () => {
  it("weighs the last three years, not the whole history", () => {
    const history = dataset({ dividendsPerShare: 2, eps: 1 }, { dividendsPerShare: 0.5, eps: 1 }, { dividendsPerShare: 0.6, eps: 1 }, { dividendsPerShare: 0.7, eps: 1 });
    expect(payoutRatio(history)).toEqual({ ratio: 0.6, years: 3 });
  });

  it("sums the dividends over the earnings, so a year of nearly no earnings does not decide", () => {
    const depressed = dataset(...[1, 1, 0.02].map((eps) => ({ dividendsPerShare: 0.3, eps })));
    const payout = payoutRatio(depressed)!;
    // 0.90 over 2.02; the average of 30%, 30% and 1,500% would be 520%.
    expect(payout.ratio).toBeCloseTo(0.4455, 4);
    expect(requiredMethods(depressed, "regulated").crossCheck).toEqual(["DCF"]);
  });

  it("adds up years written in different ways, per share", () => {
    // EPS 1, then 300 of net income on 100 shares, then 200 of cash flow on 100 shares: 3 over 6.
    const mixed = dataset({ dividendsPerShare: 1, eps: 1 }, { dividendsPerShare: 1, netIncome: 300, sharesDiluted: 100 }, { dividendsPerShare: 1, freeCashFlow: 200, sharesDiluted: 100 });
    expect(payoutRatio(mixed)).toEqual({ ratio: 0.5, years: 3 });
  });

  it("without an EPS weighs the dividends on net income, before free cash flow", () => {
    expect(payoutRatio(dataset({ dividendsPerShare: 0.3, sharesDiluted: 500, netIncome: 100, freeCashFlow: 300 }))).toEqual({ ratio: 1.5, years: 1 });
    expect(payoutRatio(dataset({ dividendsPerShare: 0.3, sharesDiluted: 500, freeCashFlow: 300 }))).toEqual({ ratio: 0.5, years: 1 });
  });

  it("takes the web update's shares for a row that has none, and only then", () => {
    const row = { dividendsPerShare: 0.3, netIncome: 100 };
    expect(payoutRatio(dataset(row))).toBeNull();
    expect(payoutRatio(dataset(row), 500)).toEqual({ ratio: 1.5, years: 1 });
    expect(payoutRatio(dataset({ ...row, sharesDiluted: 100 }), 500)).toEqual({ ratio: 0.3, years: 1 });
  });

  it("counts three fiscal years back from the last one, not three rows", () => {
    const year = (fiscalYear: number, dividendsPerShare: number) => makeFinancialsRow({ fiscalYear, dividendsPerShare, eps: 1 });
    // 0.65 over 2; with the row of 2019 in it, 1.55 over 3 would ask for the DDM.
    expect(payoutRatio(makeExtract({ financials: [year(2019, 0.9), year(2024, 0.3), year(2025, 0.35)] }))).toEqual({ ratio: 0.325, years: 2 });
  });

  it("never divides by the web update's shares on a dataset that does not say its unit", () => {
    const row = makeFinancialsRow({ fiscalYear: 2025, dividendsPerShare: 0.27, netIncome: 900 });
    expect(payoutRatio(makeExtract({ financials: [row] }), 541_744_385)).toBeNull();
    // The row's own count is in the row's own unit.
    expect(payoutRatio(makeExtract({ financials: [{ ...row, sharesDiluted: 1000 }] }), 541_744_385)).toEqual({ ratio: 0.3, years: 1 });
  });

  it("never reads a year in loss on its cash flow, however it is written", () => {
    const year = { dividendsPerShare: 0.8, eps: 1 };
    const cash = { dividendsPerShare: 0.8, sharesDiluted: 100, freeCashFlow: 500 };
    // 1.60 over 2; on the cash flow of the third year it would be 2.40 over 7, 34%.
    for (const loss of [{ ...cash, eps: -3 }, { ...cash, eps: -3, netIncome: 50 }, { ...cash, netIncome: -300 }, { ...cash, eps: 0 }, { ...cash, netIncome: 0 }]) {
      expect(payoutRatio(dataset(year, year, loss))).toEqual({ ratio: 0.8, years: 2 });
    }
  });

  it("skips a year in loss and says how many it used", () => {
    const loss = { dividendsPerShare: 0.3, eps: -0.1, netIncome: -10, sharesDiluted: 100, freeCashFlow: -5 };
    expect(payoutRatio(dataset({ dividendsPerShare: 0.4, eps: 1 }, loss, { dividendsPerShare: 0.6, eps: 1 }))).toEqual({ ratio: 0.5, years: 2 });
  });

  it("is null when no year allows it, and 0 for a company that paid nothing", () => {
    expect(payoutRatio(dataset({ eps: 1 }))).toBeNull();
    expect(payoutRatio(dataset())).toBeNull();
    expect(payoutRatio(paying(0))).toEqual({ ratio: 0, years: 3 });
  });
});

describe("requiredMethods", () => {
  it("keeps the profile's own cross-check under half of the earnings, and takes the DDM from there on", () => {
    expect(requiredMethods(paying(0.6), "regulated")).toMatchObject({ profile: "regulated", primary: ["EV/EBITDA"], crossCheck: ["DDM"] });
    expect(requiredMethods(paying(0.49), "regulated").crossCheck).toEqual(["DCF"]);
    expect(requiredMethods(paying(0.5), "regulated").crossCheck).toEqual(["DDM"]);
    // 1.20 over 2.40, 0.4999999999999999 in binary arithmetic.
    expect(requiredMethods(dataset({ dividendsPerShare: 0.48, eps: 0.7 }, { dividendsPerShare: 0.59, eps: 0.8 }, { dividendsPerShare: 0.13, eps: 0.9 }), "financial").crossCheck).toEqual(["DDM"]);
  });

  it("keeps the profile's own when the payout cannot be computed", () => {
    expect(requiredMethods(dataset({}), "financial")).toEqual({ profile: "financial", primary: ["P/B"], crossCheck: ["P/E"], payout: null });
  });

  it("skips a dividend written as an outflow, and reads a share count of zero as none", () => {
    expect(payoutRatio(dataset({ dividendsPerShare: -0.9, eps: 1 }, { dividendsPerShare: 0.4, eps: 1 }))).toEqual({ ratio: 0.4, years: 1 });
    expect(payoutRatio(dataset({ dividendsPerShare: 0.3, sharesDiluted: 0, netIncome: 100 }), 500)).toEqual({ ratio: 1.5, years: 1 });
  });

  it("reads a method spelled in full as the one it is, and a peer's as none", () => {
    expect(["Discounted Cash Flow", "Dividend Discount Model", "Sum-of-the-parts", "Net Asset Value", "Price/Earnings", "Price-to-Earnings", "Price-to-Book", "Justified P/B", "EV to EBITDA"].map(methodFamily)).toEqual(["dcf", "ddm", "sotp", "nav", "pe", "pe", "pb", "pb", "evebitda"]);
    expect(["P/BV", "Justified P/BV", "P/TBV", "Justified P/TBV", "P/B on tangible book", "Price to tangible book", "P/tangible book value"].map(methodFamily)).toEqual(Array(7).fill("pb"));
    expect(["Peer P/E", "Price target", "EV/Sales", "Discount to NAV"].map(methodFamily)).toEqual([null, null, null, null]);
  });

  it("reads no return from a dividend that is suspended", () => {
    expect(impliedReturn(requiredMethods(paying(0.6), "regulated"), { path: [{ base: 0 }, { base: 0.5 }], longTermGrowth: 2 }, 8, 10)).toBeNull();
  });

  it("values a network on its asset base when one of the last three years has it", () => {
    const rab = (...years: (number | null)[]) => requiredMethods(dataset(...years.map((regulatedAssetBase) => ({ regulatedAssetBase, dividendsPerShare: 0.3, eps: 1 }))), "regulated");
    expect(rab(null, 2000, null)).toMatchObject({ primary: ["EV/RAB"], crossCheck: ["DCF"] });
    expect(rab(2000, null, null, null).primary).toEqual(["EV/EBITDA"]);
    expect(rab(null).primary).toEqual(["EV/EBITDA"]);
    expect(requiredMethods(dataset({ regulatedAssetBase: 2000 }), "operating").primary).toEqual(["DCF"]);
  });

  it("lets a holding be valued by its assets or by the sum of its parts", () => {
    expect(requiredMethods(paying(0), "holding").primary).toEqual(["NAV", "SOTP"]);
  });

  it("names only methods the gates can recognise, never the same one twice", () => {
    for (const profile of VALUATION_PROFILES) {
      const { primary, crossCheck } = METHODS_BY_PROFILE[profile];
      const families = [...primary, ...crossCheck].map(methodFamily);
      expect(families).not.toContain(null);
      expect(new Set(families).size).toBe(families.length);
    }
  });

  it("reads a dataset nobody classified as an operating company", () => {
    expect(datasetProfile(null)).toBe("operating");
    expect(datasetProfile(makeExtract())).toBe("operating");
    expect(datasetProfile(makeExtract({ meta: makeMeta({ profile: "holding" }) }))).toBe("holding");
  });
});

describe("recomputeDdm", () => {
  it("discounts three years and a growing value after them", () => {
    // 0.9259 + 0.9002 + 0.8732 + 1.10 × 1.02 / 0.06 / 1.08^3 = 14.8446.
    expect(recomputeDdm([1, 1.05, 1.1], 2, 8)).toBeCloseTo(17.5439, 3);
  });

  it("has no value when the rate does not exceed the growth", () => {
    expect(recomputeDdm([1, 1, 1], 2, 2)).toBeNull();
    expect(recomputeDdm([1, 1, 1], 3, 2)).toBeNull();
  });
});

describe("impliedReturn", () => {
  const dividends = { path: [{ base: 0.54 }, { base: 0.6 }, { base: 0.7 }], longTermGrowth: 2 };
  const over = requiredMethods(paying(0.6), "regulated");

  it("adds the first base dividend's yield to its long-term growth", () => {
    const implied = impliedReturn(over, dividends, 8.4, 10)!;
    expect(implied).toMatchObject({ impliedPp: 7.4, growthPp: 2, costOfEquityPp: 8.4 });
    expect(implied.yieldPp).toBeCloseTo(5.4, 10);
  });

  it("is nothing under the threshold, or without a price, the growth or the cost of equity", () => {
    expect(impliedReturn(requiredMethods(paying(0.49), "regulated"), dividends, 8.4, 10)).toBeNull();
    expect(impliedReturn(null, dividends, 8.4, 10)).toBeNull();
    for (const price of [null, 0, -1]) expect(impliedReturn(over, dividends, 8.4, price)).toBeNull();
    expect(impliedReturn(over, { path: dividends.path }, 8.4, 10)).toBeNull();
    expect(impliedReturn(over, dividends, null, 10)).toBeNull();
    expect(impliedReturn(over, null, 8.4, 10)).toBeNull();
  });
});

describe("a regulated company's primary method", () => {
  it("is EV/RAB on an asset base, never on a zero", () => {
    const primaryOn = (regulatedAssetBase: number) => requiredMethods(dataset({}, { regulatedAssetBase }), "regulated", null).primary[0];
    expect(primaryOn(2000)).toBe("EV/RAB");
    expect(primaryOn(0)).toBe("EV/EBITDA");
  });
});

describe("profileRowsMissing", () => {
  const of = (profile: "financial" | "regulated" | "operating" | "holding", row: Row = {}, profileSource: "user" | "decider" | "default" = "user", researchedFor?: "financial" | "regulated" | "operating" | "holding") => {
    const extract = dataset({}, row);
    return profileRowsMissing({ ...extract, meta: { ...extract.meta, profile, profileSource } }, researchedFor);
  };
  it("is true for a profile the user chose on a dataset without any of its rows", () => {
    expect(of("financial")).toBe("unasked");
    expect(of("regulated")).toBe("unasked");
  });
  it("is nothing once one is there, for a profile nobody chose, and for one with no rows of its own", () => {
    expect(of("financial", { tangibleBookValue: 1000 })).toBeNull();
    expect(of("financial", { rote: 12 })).toBeNull();
    expect(of("regulated", { regulatedAssetBase: 2000 })).toBeNull();
    expect(of("financial", {}, "decider")).toBeNull();
    expect(of("operating")).toBeNull();
    expect(of("holding")).toBeNull();
    expect(of("financial", { combinedRatio: 94 })).toBeNull();
  });
  it("says not found once the research was run for that profile, whoever chose it", () => {
    expect(of("regulated", {}, "user", "operating")).toBe("unasked");
    expect(of("regulated", {}, "user", "regulated")).toBe("notFound");
    expect(of("financial", {}, "decider", "financial")).toBe("notFound");
    expect(of("financial", { rote: 12 }, "decider", "financial")).toBeNull();
    expect(of("operating", {}, "decider", "operating")).toBeNull();
  });
  it("is true for a bank corrected to another profile: its research was told to leave EBITDA, debt and cash flow out", () => {
    const none: Row = { ebitda: null, netDebt: null, freeCashFlow: null };
    expect(of("operating", none, "user", "financial")).toBe("unasked");
    expect(of("holding", none, "user", "financial")).toBe("unasked");
    expect(of("operating", { ...none, ebitda: 300 }, "user", "financial")).toBeNull();
    expect(of("operating", none, "user", "regulated")).toBeNull();
  });
});

describe("formatMethodRuleForPrompt", () => {
  const rule = (overrides: Partial<RequiredMethods>) =>
    formatMethodRuleForPrompt({ profile: "regulated", primary: ["EV/EBITDA"], crossCheck: ["DCF"], payout: null, ...overrides }).split("\n");

  it("writes the pair and why the cross-check is that one", () => {
    expect(rule({ crossCheck: ["DDM"], payout: { ratio: 1.314, years: 3 } })).toEqual([
      "METHOD RULE (computed by the tool from the dataset)",
      "- Profile: regulated",
      "- Primary method: EV/EBITDA — the dataset has no regulated asset base",
      "- Cross-check: DDM — the company paid out 131% of its earnings over 3 of the last 3 fiscal years (the threshold is 50%)",
    ]);
    expect(rule({ payout: { ratio: 0.37, years: 2 } })[3]).toBe("- Cross-check: DCF — payout 37% on 2 of the last 3 fiscal years, under the 50% threshold");
    expect(rule({})[3]).toBe("- Cross-check: DCF — payout not computable from the dataset");
    expect(rule({ primary: ["EV/RAB"] })[2]).toBe("- Primary method: EV/RAB — the dataset has the regulated asset base");
    expect(rule({ profile: "holding", primary: ["NAV", "SOTP"] })[2]).toBe("- Primary method: NAV or SOTP");
  });

  it("never writes 50% for a payout under it", () => {
    expect(formatPayout(0.4996)).toBe("49.9%");
    expect(formatPayout(0.494)).toBe("49%");
    expect(formatPayout(0.5)).toBe("50%");
  });
});
