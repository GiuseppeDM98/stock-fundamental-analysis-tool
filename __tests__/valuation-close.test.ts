// The closing of a valuation, shared by the app's phase and the /deep-value command: what one
// answer is worth, and what the run keeps of the answers it got. Invented, round figures.
import { describe, it, expect } from "vitest";
import { VALUATION_CONTRACT } from "@/lib/ai/valuation-constants";
import { candidateFromText, closeValuation, type CloseContext, type ValuationCandidate } from "@/lib/report/valuation-close";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";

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

const CONTEXT: CloseContext = {
  extract: makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: [makeFinancialsRow({ fiscalYear: 2025, revenue: 1000 })] }),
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
    const candidates = [18, 10, 14, 16, 12].map((base, i) => candidate(base, i + 1));
    const closed = closeValuation(candidates, CONTEXT, 3);
    expect(closed).not.toBeNull();
    // The third by index declared 14, the median of 10, 12, 14, 16, 18.
    expect(closed!.chosenIndex).toBe(3);
    expect(closed!.memo).toBe("Memo of the valuation at 14.");
    expect(closed!.result.run?.samples.map((s) => s.base)).toEqual([10, 12, 14, 16, 18]);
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
