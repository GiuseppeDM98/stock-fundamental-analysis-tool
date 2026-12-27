import "server-only";
import { getQuote } from "@/lib/yahoo-client";
import type { QuoteResponse } from "@/types/market";

/**
 * A quote for a write that must not depend on Yahoo: null when it fails or takes longer than
 * `ms`. Adding a lot or a watched ticker reads the instrument's type from it, and stays
 * possible with Yahoo down or slow.
 */
export async function quoteWithin(ticker: string, ms = 4000): Promise<QuoteResponse | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([getQuote(ticker).catch(() => null), tooLate]);
  } finally {
    clearTimeout(timer);
  }
}
