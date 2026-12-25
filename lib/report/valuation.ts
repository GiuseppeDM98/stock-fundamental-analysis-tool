// Shared valuation math for Deep Value reports.
//
// Stored Deep Value fair values (`fairValue{Bear,Base,Bull}`, and the reviewer's
// `reviewFairValue*`) are MoS-adjusted **buy targets** — intrinsic × (1 − mos). The columns
// never hold the intrinsic value; it is reconstructed on the fly. This one formula was
// copy-pasted across the analyses list, the watchlist (client + server digest), the recap
// table, the fair-value cards and the advisor prompts; centralize it here.

/** The number without the noise of binary arithmetic: 22 × 0.70 is 15.399999999999999, and a
 *  price of 15.40 would then read above its own buy price. Twelve significant digits, never
 *  the cents: a share worth 0.12 keeps every digit it has. */
export function withoutFloatNoise(value: number): number {
  return Number(value.toPrecision(12));
}

/**
 * Reconstructs the intrinsic fair value from a stored MoS-adjusted buy target.
 *
 * @param buyTarget   The stored value (= intrinsic × (1 − mos)).
 * @param mosFraction Margin of safety as a fraction in [0, 1) — e.g. 0.2 for 20%.
 * @returns           The intrinsic fair value (unchanged when mos is 0).
 */
export function grossUpToIntrinsic(buyTarget: number, mosFraction: number): number {
  return mosFraction > 0 ? withoutFloatNoise(buyTarget / (1 - mosFraction)) : buyTarget;
}

/**
 * A bear/base/bull valuation triple (buy-target scale unless stated otherwise). Lives here
 * — the pure valuation module — so both server code (watchlist digest) and the client ruler
 * can share it without importing types from a "use client" component.
 */
export type Triple = { bear: number; base: number; bull: number };

/** The intrinsic triple of a saved result's JSON: what each scenario declares, or its buy
 *  target grossed up on one saved before scenarios carried `intrinsic` (2026-12-25).
 *  @param mosFraction the margin those buy targets were discounted by. */
export function savedIntrinsicTriple(
  result: Record<keyof Triple, { fairValue: number; intrinsic?: number }>,
  mosFraction: number
): Triple {
  const intrinsicOf = (s: { fairValue: number; intrinsic?: number }) => s.intrinsic ?? grossUpToIntrinsic(s.fairValue, mosFraction);
  return { bear: intrinsicOf(result.bear), base: intrinsicOf(result.base), bull: intrinsicOf(result.bull) };
}

/** A buy-target triple grossed up to the intrinsic scale, leg by leg. */
export function grossUpTriple(t: Triple, mosFraction: number): Triple {
  return {
    bear: grossUpToIntrinsic(t.bear, mosFraction),
    base: grossUpToIntrinsic(t.base, mosFraction),
    bull: grossUpToIntrinsic(t.bull, mosFraction),
  };
}
