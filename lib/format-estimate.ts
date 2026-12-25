/** A per-share ESTIMATE, to three significant figures: 12.34 → 12.3, 456.7 → 457,
 *  0.4321 → 0.432, 80 → 80.0. The same stock valued twice moves by more than the third
 *  figure, so a cent would claim a precision nothing has. Market prices are facts and keep
 *  their own format, and so do the checks, whose rows compare two numbers within 1%.
 *  @param locale always the page's (never the system's: the server and the browser differ). */
export function formatEstimate(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumSignificantDigits: 3, maximumSignificantDigits: 3 }).format(value);
}

/** "12.3–14.5": the range of a run's valuations, beside an intrinsic base. */
export function formatEstimateRange(low: number, high: number, locale: string): string {
  return `${formatEstimate(low, locale)}–${formatEstimate(high, locale)}`;
}
