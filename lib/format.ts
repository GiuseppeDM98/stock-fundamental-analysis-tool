/**
 * Formats a number as currency with symbol and decimal places.
 *
 * Uses Intl.NumberFormat for locale-aware formatting that automatically
 * handles currency symbols, thousand separators, and decimal points.
 *
 * @param value - Numeric value to format
 * @param currency - Three-letter ISO currency code (e.g., "USD", "EUR")
 * @param locale - BCP 47 locale tag (e.g., "en-US", "de-DE")
 * @returns Formatted currency string (e.g., "$1,234.56")
 */
export function formatCurrency(value: number, currency = "USD", locale = "en-US"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(value);
}

/**
 * Formats large numbers in compact notation (K, M, B, T).
 *
 * Useful for displaying market cap and other large financial figures
 * in a space-efficient way.
 *
 * @param value - Numeric value to format
 * @param locale - BCP 47 locale tag
 * @returns Compact notation string (e.g., "1.23B", "456.78M")
 */
export function formatCompactNumber(value: number, locale = "en-US"): string {
  return new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 2
  }).format(value);
}

/**
 * Formats a decimal as a percentage with specified precision.
 *
 * Expects decimal input (0.15 becomes "15.0%").
 *
 * @param value - Decimal value (e.g., 0.15 for 15%)
 * @param fractionDigits - Number of decimal places to show
 * @param locale - BCP 47 locale tag
 * @returns Percentage string (e.g., "15.0%")
 */
export function formatPercent(value: number, fractionDigits = 1, locale = "en-US"): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits
  }).format(value);
}

/**
 * The decimals a share price is written with: two, up to four under 1.
 *
 * Beside an estimate at three significant figures, a price of 0.102 cut to "0.10" read as lower
 * than an estimate of 0.101 (owner, 2026-12-25). /portfolio has its own rule, up to four always.
 *
 * @param price - The price about to be formatted
 * @returns The two Intl.NumberFormat options
 */
export function priceDigits(price: number): { minimumFractionDigits: number; maximumFractionDigits: number } {
  return { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(price) < 1 ? 4 : 2 };
}

/**
 * A share price with its currency symbol, as formatCurrency writes it from 1 up.
 *
 * @param price - The price, in its own currency
 * @param currency - Three-letter ISO currency code
 * @returns "€11.40", "€0.102"
 */
export function formatSharePrice(price: number, currency: string): string {
  if (Math.abs(price) >= 1) return formatCurrency(price, currency);
  return new Intl.NumberFormat("en-US", { style: "currency", currency, ...priceDigits(price) }).format(price);
}

/**
 * A share price as a bare number, "11.40" or "0.102", the same in every language: the checks
 * and the prompts write a per-share value with it too, or "bear 0.10 · price 0.102" would
 * compare two precisions.
 *
 * @param price - The price or per-share value, in its own currency
 * @returns The figure without symbol or thousand separators
 */
export function formatBarePrice(price: number): string {
  return Math.abs(price) < 1 ? new Intl.NumberFormat("en-US", priceDigits(price)).format(price) : price.toFixed(2);
}
