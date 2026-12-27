// The closing of a valuation, shared by the app's phase and the /deep-value command: what one
// answer is worth, and what the run keeps of the answers it got. Invented, round figures.
import { describe, it, expect } from "vitest";
import { VALUATION_CONTRACT } from "@/lib/ai/valuation-constants";
import { candidateFromText, closeValuation, type CloseContext, type ValuationCandidate } from "@/lib/report/valuation-close";
import { emptyRowSources } from "@/types/dataset";
import { makeExtract, makeMeta, threeYears } from "./grounding-test-helpers";

/** A valuation answer: a memo, then the JSON, with the three intrinsic values around `base`. */
function answer(base: number, overrides: Record<string, unknown> = {}): string {
  const json = {
    method: "DCF",
    sector: "Industrials",
    currency: "EUR",
    bull: { intrinsicValue: base * 1.2 },
    base: { intrinsicValue: base },
    bear: { intrinsicValue: base * 0.8 },
    ...overrides,
  };
  return `Memo of the valuation at ${base}.\n\n\`\`\`json\n${JSON.stringify(json)}\n\`\`\``;
}

function candidate(base: number, index: number, overrides: Record<string, unknown> = {}): ValuationCandidate {
  const made = candidateFromText(answer(base, overrides), "end_turn", index);
  if (typeof made === "string") throw new Error(`fixture refused: ${made}`);
  return made;
}

const OPENED = { kind: "web" as const, url: "https://example.com/bilancio", title: "Bilancio", asOf: null, blockId: null, verified: true };
const SOURCED = { ...emptyRowSources(), income: OPENED, balance: OPENED, cashFlow: OPENED };

const CONTEXT: CloseContext = {
  extract: makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: threeYears({ revenue: 1000, ebitda: 200, freeCashFlow: 100 }, { sharesOutstanding: 100, sources: SOURCED }) }),
  currentPrice: 10,
  currency: "EUR",
  updateNotesMd: null,
  profile: "operating",
};

describe("candidateFromText", () => {
  it("keeps a full answer: its numbers, its memo without the JSON, its index", () => {
    const made = candidateFromText(answer(20), "end_turn", 3);
    expect(made).toMatchObject({ index: 3, stopReason: "end_turn", memo: "Memo of the valuation at 20." });
    expect(typeof made === "string" ? null : made.result.base.intrinsic).toBe(20);
  });

  it("refuses an answer without a currency, without the three scenarios, or with buy prices alone", () => {
    expect(candidateFromText(answer(20, { currency: " " }), "end_turn", 1)).toBe("no_valuation");
    expect(candidateFromText(answer(20, { bear: undefined }), "end_turn", 1)).toBe("no_valuation");
    expect(candidateFromText(answer(20, { bull: { fairValue: 24 }, base: { fairValue: 20 }, bear: { fairValue: 16 } }), "end_turn", 1)).toBe("no_valuation");
    expect(candidateFromText("No JSON at all.", "end_turn", 1)).toBe("no_valuation");
  });

  it("names a refusal and a cut at the length limit, whatever the text holds", () => {
    expect(candidateFromText(answer(20), "refusal", 1)).toBe("refusal");
    expect(candidateFromText(answer(20), "max_tokens", 1)).toBe("max_tokens");
  });
});

describe("closeValuation", () => {
  it("keeps the median of five whole, with the margin the code computes and the run's facts", () => {
    const candidates = [16, 12, 14, 15, 13].map((base, i) => candidate(base, i + 1));
    const closed = closeValuation(candidates, CONTEXT, 3);
    expect(closed).not.toBeNull();
    // The third by index declared 14, the median of 12, 13, 14, 15, 16.
    expect(closed!.chosenIndex).toBe(3);
    expect(closed!.memo).toBe("Memo of the valuation at 14.");
    expect(closed!.result.run?.samples.map((s) => s.base)).toEqual([12, 13, 14, 15, 16]);
    expect(closed!.unvaluable).toEqual([]);
    expect(closed!.result.run).not.toHaveProperty("unvaluable");
    expect(closed!.result.run).not.toHaveProperty("dataWeak");
    expect(closed!.result.run?.profile).toBe("operating");
    expect(closed!.result.contract).toBe(VALUATION_CONTRACT);
    // The margin is the code's: the result carries it, and the buy prices are written with it.
    expect(closed!.result.marginOfSafety?.percent).toBe(closed!.mosPercent);
    expect(closed!.mosPercent).toBeGreaterThanOrEqual(15);
    expect(closed!.result.base.intrinsic).toBe(14);
    expect(closed!.result.base.fairValue).toBeCloseTo(14 * (1 - closed!.mosPercent / 100), 10);
  });

  it("ignores a buy price or a margin the model wrote: both are the server's", () => {
    const candidates = [10, 12, 14].map((base, i) => candidate(base, i + 1, { marginOfSafety: { percent: 0, factors: [] }, run: { samples: [] } }));
    const closed = closeValuation(candidates, CONTEXT, 3)!;
    expect(closed.mosPercent).toBeGreaterThanOrEqual(15);
    expect(closed.result.run?.samples).toHaveLength(3);
  });

  it("ranks only the largest group in one currency, never the two together", () => {
    const candidates = [
      candidate(100, 1, { currency: "USD" }),
      candidate(1, 2),
      candidate(110, 3, { currency: "USD" }),
      candidate(2, 4),
      candidate(120, 5, { currency: "USD" }),
    ];
    const closed = closeValuation(candidates, CONTEXT, 3)!;
    expect(closed.result.currency).toBe("USD");
    expect(closed.result.run?.samples.map((s) => s.base)).toEqual([100, 110, 120]);
    expect(closed.chosenIndex).toBe(3);
  });

  it("has no valuation under the samples the run needs", () => {
    const two = [candidate(10, 1), candidate(12, 2)];
    expect(closeValuation(two, CONTEXT, 3)).toBeNull();
    // Where one valuation is asked, one is enough.
    expect(closeValuation(two, CONTEXT, 1)).not.toBeNull();
    // Three in all, but two currencies: no group of three.
    expect(closeValuation([...two, candidate(100, 3, { currency: "USD" })], CONTEXT, 3)).toBeNull();
    expect(closeValuation([], CONTEXT, 1)).toBeNull();
  });
});

describe("closeValuation — «I cannot value it»", () => {
  const SHARES_IN_NOTES = '## Results\n\n```json\n{"riskFree":null,"beta":null,"netDebt":null,"sharesOutstanding":{"value":100,"asOf":null,"source":null}}\n```';
  const withYears = (financials: CloseContext["extract"]["financials"]): CloseContext => ({ ...CONTEXT, extract: { ...CONTEXT.extract, financials } });

  it("keeps the median as an attempt when the valuations are too far apart: no margin, no buy price, no judgments", () => {
    const judgments = { cyclicality: "high", predictability: "low", note: "Una frase." };
    const closed = closeValuation([4, 5, 6, 7.5, 9].map((base, i) => candidate(base, i + 1, { judgments })), CONTEXT, 3)!;
    expect(closed.unvaluable).toEqual(["samples_disagree"]);
    expect(closed.mosPercent).toBe(0);
    expect(closed.memo).toBe("Memo of the valuation at 6.");
    const { result } = closed;
    expect(result.run).toEqual({ samples: expect.any(Array), failedGates: [], profile: "operating", unvaluable: ["samples_disagree"] });
    expect(result.run?.samples).toHaveLength(5);
    expect(result).not.toHaveProperty("marginOfSafety");
    expect(result).not.toHaveProperty("judgments");
    expect(result.contract).toBe(VALUATION_CONTRACT);
    // As declared: nothing was taken off it.
    expect(result.base).toMatchObject({ intrinsic: 6, fairValue: 6 });
  });

  it("weighs the base and the second method of the valuation it keeps", () => {
    const negative = closeValuation([-2, -2, -2].map((base, i) => candidate(base, i + 1)), CONTEXT, 3)!;
    expect(negative.unvaluable).toEqual(["value_not_positive"]);
    const far = (intrinsicPerShare: number) => ({ crossCheck: { method: "EV/EBITDA", intrinsicPerShare, reconciliation: "Lontani." } });
    const three = (cross: number) => closeValuation([10, 10, 10].map((base, i) => candidate(base, i + 1, far(cross))), CONTEXT, 3)!;
    expect(three(17).unvaluable).toEqual(["methods_far"]);
    expect(three(16).unvaluable).toEqual([]);
  });

  it("on two fiscal years needs its three valuations like any other, then says what was missing", () => {
    const thin = withYears(CONTEXT.extract.financials.slice(-2));
    expect(closeValuation([candidate(10, 1), candidate(11, 2)], thin, 3)).toBeNull();
    const closed = closeValuation([candidate(10, 1), candidate(11, 2), candidate(12, 3)], thin, 3)!;
    expect(closed.unvaluable).toEqual(["data_insufficient"]);
    expect(closed.result.run?.dataGaps).toEqual(["few_years"]);
  });

  it("knows the shares the web update found: a dataset without them is then complete", () => {
    const noShares = withYears(threeYears({ revenue: 1000, ebitda: 200, freeCashFlow: 100 }));
    const three = [10, 11, 12].map((base, i) => candidate(base, i + 1));
    expect(closeValuation(three, noShares, 3)!.result.run?.dataGaps).toEqual(["rows_missing"]);
    expect(closeValuation(three, { ...noShares, updateNotesMd: SHARES_IN_NOTES }, 3)!.unvaluable).toEqual([]);
  });

  it("records what is thin in the data of a valuation it accepts", () => {
    const financials = threeYears({ revenue: 1000, ebitda: 200, freeCashFlow: 100 }, { sharesOutstanding: 100, sources: { ...SOURCED, cashFlow: { ...OPENED, verified: false } } });
    const closed = closeValuation([10, 11, 12].map((base, i) => candidate(base, i + 1)), withYears(financials), 3)!;
    expect(closed.unvaluable).toEqual([]);
    expect(closed.result.run?.dataWeak).toEqual(["unverified_sources"]);
  });
});
