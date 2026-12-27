"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";

import { DisclaimerBanner } from "@/components/disclaimer-banner";
import { PriceSummary } from "@/components/price-summary";
import { TickerSearch } from "@/components/ticker-search";
import DeepValuePanel from "@/components/deep-value-panel";
import { DatasetSection } from "@/components/dataset-section";
import { useLanguage } from "@/context/language-context";
import { QuoteResponse } from "@/types/market";
import { isShare, runBlockers } from "@/lib/report/valuability";
import type { GroundedFinancials } from "@/types/grounding";

type LoadState = "idle" | "loading" | "success" | "error";

/**
 * Safely retrieves and parses a value from localStorage.
 *
 * Returns fallback if localStorage is unavailable (SSR), the key is missing,
 * or parsing fails — preventing hydration mismatches and crashes from corrupted data.
 */
function getStorageItem<T>(key: string, parser: (value: unknown) => T, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }

  const raw = window.localStorage.getItem(key);
  if (!raw) {
    return fallback;
  }

  try {
    return parser(JSON.parse(raw));
  } catch {
    return fallback;
  }
}

/**
 * Deep-dive analysis page (route `/analyze`).
 *
 * Loads a single ticker's live quote, then hands off to the AI Deep Value panel —
 * which values the confirmed dataset by the methods the company's profile sets. The legacy Yahoo-data valuation engine
 * and scenario tuning were removed: Deep Value is now the only analysis path, so
 * this component only needs the quote (price header + Deep Value reference price).
 * The margin of safety is no input either: the analysis computes its own.
 *
 * Uses the SSR-safe hydration guard to read localStorage and the `?ticker=` URL
 * param (set by advisor chips, watchlist, analyses re-run, and the
 * portfolio exit signal) only on the client. The analysis is always
 * position-blind — no portfolio position or prior estimate is ever passed to the
 * Deep Value panel, so the valuation stays independent (hold/exit reasoning lives
 * in the Advisor; estimate evolution is a deterministic diff on /analyses).
 */
export function AnalyzeClient() {
  const { t } = useLanguage();
  const [ticker, setTicker] = useState("AAPL");
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  // Lifted from DatasetSection and threaded into the Deep Value POST body below as its
  // datasetId: null/unconfirmed keeps Generate disabled (one path since 2026-11-09).
  const [dataset, setDataset] = useState<{ id: string; extract: GroundedFinancials } | null>(null);
  // Tracks whether client-side hydration has completed to prevent localStorage reads during SSR
  const [isHydrated, setIsHydrated] = useState(false);

  // A cut run to show from /analyses (?resume=<id>): prepares the panel's retry state and
  // nothing else — the retry starts from the click, never from a mount (2026-10-27).
  const [resumeId, setResumeId] = useState<string | null>(null);
  // Holds a ticker from ?ticker= URL param so the post-hydration effect can auto-fetch it
  const urlTickerRef = useRef<string | null>(null);

  // SSR hydration: read URL params + persisted state on client mount only.
  useEffect(() => {
    // ?ticker= (from re-run, advisor chip, watchlist, or exit signal) takes precedence
    // over localStorage; ?resume= names a cut run of that ticker (from /analyses). Both are
    // read from the same URLSearchParams BEFORE replaceState clears them. Nothing else is
    // read — the analysis is always position-blind, so no WAC/prevFv is accepted from the URL.
    const params = new URLSearchParams(window.location.search);
    const urlParam = params.get("ticker");
    const resumeParam = params.get("resume");
    if (urlParam) {
      urlTickerRef.current = urlParam.toUpperCase();
      if (resumeParam) setResumeId(resumeParam);
    }
    if (urlParam || resumeParam) window.history.replaceState({}, "", window.location.pathname);

    const storedTicker = urlTickerRef.current ?? getStorageItem("sfa:lastTicker", (value) => String(value), "AAPL");
    setTicker(storedTicker);
    setIsHydrated(true);
  }, []);

  // Persist ticker to localStorage whenever it changes (after hydration only)
  useEffect(() => {
    if (!isHydrated) {
      return;
    }
    // getStorageItem JSON.parses on read, so the stored value must be valid JSON.
    // A bare string like "MSFT" isn't — without stringify the read always threw and
    // fell back to the default (AAPL), so the last ticker never actually persisted.
    window.localStorage.setItem("sfa:lastTicker", JSON.stringify(ticker));
  }, [ticker, isHydrated]);

  /**
   * Fetches the live quote for a ticker: the price, name and currency this page shows and
   * Deep Value reads. The financials come from the dataset (DatasetSection), never Yahoo.
   *
   * @param nextTicker - Stock ticker symbol to load
   */
  const fetchQuote = useCallback(async (nextTicker: string) => {
    setLoadState("loading");
    setErrorMessage("");

    try {
      const res = await fetch(`/api/quote/${encodeURIComponent(nextTicker)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to load quote.");
      }
      setQuote(data);
      setLoadState("success");
    } catch (error) {
      setLoadState("error");
      setErrorMessage(error instanceof Error ? error.message : "Unexpected error.");
    }
  }, []);

  // Auto-fetch when opened via ?ticker= URL param (advisor chip, watchlist, re-run, exit signal)
  useEffect(() => {
    if (isHydrated && urlTickerRef.current) {
      void fetchQuote(urlTickerRef.current);
    }
  }, [isHydrated, fetchQuote]);

  return (
    <main className="mx-auto max-w-7xl p-4 pb-10 sm:p-6 lg:p-8">
      {/* Page header — app chrome, excluded from the PDF export (window.print) */}
      <motion.header initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-5 print:hidden">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{t("appTitle")}</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted">{t("appSubtitle")}</p>
      </motion.header>

      <div className="space-y-4">
        {/* Disclaimer and search form — app chrome, hidden in the PDF export */}
        <div className="print:hidden">
          <DisclaimerBanner />
        </div>
        <div className="print:hidden">
          <TickerSearch
            initialTicker={ticker}
            loading={loadState === "loading"}
            onSearch={(nextTicker) => {
              const normalizedTicker = nextTicker.toUpperCase();
              setTicker(normalizedTicker);
              void fetchQuote(normalizedTicker);
            }}
          />
        </div>

        {/* Loading state */}
        {loadState === "loading" && <div className="card text-sm text-muted">{t("loadingAnalysis")}</div>}

        {/* Error state */}
        {loadState === "error" && (
          <div className="card text-sm text-red-100">
            <p className="font-semibold">{t("errorUnableAnalysis")}</p>
            <p className="mt-1">{errorMessage}</p>
          </div>
        )}

        {/* Success state: price header, the margin-of-safety note, and the AI Deep Value panel.
            print:mt-4 / print:-mb-4 keep the PDF laid out as before Tailwind 4: around the
            print:hidden siblings, its space-y puts the 16px gap after the report (collapsing out
            through this block) instead of before it, which would move every page break. */}
        {loadState === "success" && quote && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="space-y-4 print:mt-4 print:-mb-4"
          >
            {/* Price header and margin note are app chrome — the report shell below
                carries its own masthead, so both are excluded from the PDF export. */}
            <div className="print:hidden">
              <PriceSummary quote={quote} />
            </div>

            {/* A fund, a currency, an index: the price is all this page has to say of it. */}
            {!isShare(quote.quoteType) ? (
              <p className="card text-sm text-slate-300">{t("notAShare")}</p>
            ) : (
              <>
                {/* Where the margin comes from: nothing on this page sets it. */}
                <p className="max-w-3xl text-xs text-muted print:hidden">{t("marginComputedHint")}</p>

                <DatasetSection
                  ticker={ticker}
                  quote={{ price: quote.regularMarketPrice, currency: quote.currency }}
                  value={dataset}
                  onChange={setDataset}
                />

                <DeepValuePanel
                  ticker={ticker}
                  companyName={quote.shortName}
                  currentPrice={quote.regularMarketPrice}
                  currency={quote.currency}
                  dataset={dataset}
                  blockers={dataset ? runBlockers(dataset.extract, quote.quoteType) : []}
                  resumeId={resumeId}
                />
              </>
            )}
          </motion.div>
        )}
      </div>
    </main>
  );
}
