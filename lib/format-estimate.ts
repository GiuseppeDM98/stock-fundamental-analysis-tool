/** A per-share ESTIMATE, to three significant figures: 12.34 → 12.3, 456.7 → 457,
 *  0.4321 → 0.432, 80 → 80.0. The same stock valued twice moves by more than the third
 *  figure, so a cent would claim a precision nothing has. Market prices are facts and keep
 *  their own format, and so do the checks, whose rows compare two numbers within 1%.
 *  @param locale always the page's (never the system's: the server and the browser differ). */
export function formatEstimate(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumSignificantDigits: 3, maximumSignificantDigits: 3 }).format(value);
}

/** "12.3–14.5": the range of a run's valuations, or of its lenses, beside an intrinsic base. */
export function formatEstimateRange(low: number, high: number, locale: string): string {
  return `${formatEstimate(low, locale)}–${formatEstimate(high, locale)}`;
}

export type LensSideWords = { allAbove: string; allBelow: string; above: string; below: string };

/** The words for lenses that are all above, or all below, the analysis's own base; null when
 *  they are on both sides of it, or on its same three figures. Always asked on intrinsic
 *  values: on buy prices the rounding could change the answer. */
export function lensSide(range: { low: number; high: number; count: number }, base: number, words: LensSideWords, locale: string): string | null {
  const printed = formatEstimate(base, locale);
  if (range.low > base && formatEstimate(range.low, locale) !== printed) return range.count === 1 ? words.above : words.allAbove;
  if (range.high < base && formatEstimate(range.high, locale) !== printed) return range.count === 1 ? words.below : words.allBelow;
  return null;
}

/** "lenses 120–160 · 3", or "lens 120 · 1": the lenses' range in the words of the page.
 *  Lenses that agree to the third figure are one value with their count, never "120–120".
 *  @param labels the templates, with "{low}–{high}" and {count}, or {value}, and where
 *    `side` goes, {side}.
 *  @param side what `lensSide` says of the same lenses. */
export function formatLensRange(
  range: { low: number; high: number; count: number },
  labels: { range: string; single: string },
  locale: string,
  side: string | null = null
): string {
  const [low, high] = [formatEstimate(range.low, locale), formatEstimate(range.high, locale)];
  const one = range.count === 1;
  const text = (one ? labels.single : labels.range).replace("{side}", side ? `, ${side}` : "");
  if (one) return text.replace("{value}", low);
  return text.replace("{low}–{high}", low === high ? low : `${low}–${high}`).replace("{count}", String(range.count));
}
