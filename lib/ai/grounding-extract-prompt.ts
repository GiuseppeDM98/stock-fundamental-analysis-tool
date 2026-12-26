/**
 * Prompt builders for the paste extraction endpoint (Sonnet 5.5, no web
 * search — pure transcription, not judgment). One call per pasted block, scoped by
 * `GroundingBlockKind` so the model only ever attempts the fields relevant to that
 * block's statement type — narrower schema, fewer degrees of freedom, less hallucination
 * risk.
 *
 * KEEP THE JSON EXAMPLES BELOW IN SYNC, FIELD-FOR-FIELD, WITH THE ZOD SCHEMAS in
 * lib/ai/grounding-extract-schema.ts — the pair together IS the output contract, and
 * __tests__/grounding-extract-contract.test.ts fails when they drift.
 * Plain string builders (no server-only): imported by the extraction route only.
 */
import type { GroundingBlockKind } from "@/types/grounding";

// The payout that sets a valuation's cross-check sums this field, and the web research collects
// the ordinary dividend: a special one read in a paste could change the method (2026-12-25).
const DIVIDEND_BASIS = `DIVIDEND BASIS: dividendsPerShare is the ORDINARY dividend of that fiscal year, special/extraordinary dividends excluded. When the source shows an ordinary dividend, extract it. When it states only the interim and the final dividend of a year, add the two. When its figure INCLUDES a special dividend and the source states that special per share, in the same currency, subtract it. These are the only two operations allowed. A special dividend on a row of its own, with nothing saying the other row includes it, is not subtracted: use the other row as given. When a special is included but its amount per share is not stated or is in another currency, or the source shows a single unlabeled dividend, use the figure as given. When it shows only a special dividend for a year, output null.`;

type KindConfig = {
  // English label used only inside the LLM prompt (not user-facing — the UI's own
  // labels go through t(), see components/grounding-input.tsx).
  label: string;
  // Whether the block can carry dividends: DIVIDEND_BASIS then joins its instructions.
  hasDividends?: true;
  // Bullet list of exactly which fields to extract for this block kind.
  instructions: string;
  // Fenced-JSON example — must match the kind's Zod schema (lib/ai/grounding-extract-schema.ts) field-for-field.
  example: string;
};

const KIND_CONFIG: Record<GroundingBlockKind, KindConfig> = {
  income_statement: {
    label: "income statement",
    hasDividends: true,
    instructions: `For this INCOME STATEMENT block, extract one row per fiscal year with ONLY these fields:
- revenue, ebitda, ebit, netIncome (attributable to the parent company)
- eps (diluted, per share)
- sharesDiluted — the weighted-average diluted share count, on the SAME scale as the monetary values (see UNIT NOTE)
- dividendsPerShare
- for a bank or an insurer, only when the table states them: rote (return on TANGIBLE equity, never ROE), costIncome, costOfRisk, combinedRatio — in PERCENTAGE POINTS (14.3 for 14.3%; 45 basis points is 0.45) — and netInterestIncome, a monetary value; null otherwise
SAME-BASIS PAIRING (critical): some sources show MULTIPLE net income bases for the same year (e.g. "Net Income to Common Incl. Extra/Unusual Items" vs "...Excl. Extra/Unusual Items") but only ONE clearly-labeled "Diluted EPS" row. You MUST pick netIncome and eps from the SAME basis — never pair a net income figure computed on one basis with an EPS figure computed on a different one, even if that means using a less prominent row. When both bases are present, prefer the "Excl. Extra/Unusual/Non-recurring Items" (normalized) basis for BOTH netIncome and eps — it matches this app's other normalized-earnings conventions. If only one basis is shown, use it as given.
EBITDA BASIS (same principle): if the source shows more than one EBITDA figure for the same year (e.g. an "as reported" line alongside a company-labeled "Adjusted EBITDA" or "Normalized EBITDA"), extract the ADJUSTED/NORMALIZED one, not the "as reported" one — write-offs and impairments baked into a raw "as reported" EBITDA make it a different, non-comparable basis from the figures this app's own downstream analysis uses elsewhere. If the source shows only a single, unlabeled EBITDA line, use it as given — do not invent an adjustment.
Do NOT extract balance-sheet or cash-flow fields here (no totalEquity, netDebt, cfo, etc.) — those come from other blocks.`,
    example: `{
  "meta": { "reportingCurrency": "EUR", "units": "millions", "latestPeriodLabel": "FY2025", "fiscalYearEnd": "December" },
  "rows": [
    { "fiscalYear": 2025, "revenue": 93727, "ebitda": 14700, "ebit": 6200, "netIncome": 4765, "eps": 1.51, "sharesDiluted": 3150, "dividendsPerShare": 0.94, "rote": null, "costIncome": null, "costOfRisk": null, "netInterestIncome": null, "combinedRatio": null }
  ]
}`,
  },
  balance_sheet: {
    label: "balance sheet",
    instructions: `For this BALANCE SHEET block, extract one row per fiscal year (or as-of date) with ONLY these fields:
- totalEquity (attributable to the parent company)
- minorityInterest — non-controlling interests (NCI); this is the single most commonly missed field, look carefully
- totalDebt, cashAndEquivalents, netDebt
- sharesOutstanding — the shares outstanding at period end, net of treasury shares, on the SAME scale as the monetary values (see UNIT NOTE); never the weighted-average count
- only when the table states them, null otherwise: tangibleBookValue (equity minus goodwill and intangibles) and regulatedAssetBase (RAB), monetary values; cet1Ratio and solvencyRatio, in PERCENTAGE POINTS (15.2 for 15.2%)
Do NOT extract income-statement or cash-flow fields here.`,
    example: `{
  "meta": { "reportingCurrency": "EUR", "units": "millions", "latestPeriodLabel": "FY2025", "fiscalYearEnd": "December" },
  "rows": [
    { "fiscalYear": 2025, "totalEquity": 45200, "minorityInterest": 3200, "totalDebt": 20100, "cashAndEquivalents": 8600, "netDebt": 11500, "sharesOutstanding": 3100, "tangibleBookValue": null, "cet1Ratio": null, "solvencyRatio": null, "regulatedAssetBase": null }
  ]
}`,
  },
  cash_flow: {
    label: "cash flow statement",
    instructions: `For this CASH FLOW block, extract one row per fiscal year with ONLY these fields:
- cfo — cash flow from operations
- capex — capital expenditure (preserve the sign as shown in the source; often negative)
- freeCashFlow
Do NOT extract income-statement or balance-sheet fields here.`,
    example: `{
  "meta": { "reportingCurrency": "EUR", "units": "millions", "latestPeriodLabel": "FY2025", "fiscalYearEnd": "December" },
  "rows": [
    { "fiscalYear": 2025, "cfo": 12800, "capex": -8200, "freeCashFlow": 4600 }
  ]
}`,
  },
  valuation_multiples: {
    label: "historical valuation multiples",
    instructions: `For this HISTORICAL MULTIPLES block, extract one row per fiscal year with ONLY these fields:
- evEbitda, evSales, pe, pb
- fcfYield, dividendYield — as PERCENTAGES (e.g. 6.2 for 6.2%, not 0.062)
- marketCap and enterpriseValue: if the table has explicit Market Cap / Enterprise Value columns, transcribe them (same unit as meta.units). Do NOT compute them from other columns — if they are not present as their own column, output null.`,
    example: `{
  "meta": { "reportingCurrency": "EUR", "units": "millions", "latestPeriodLabel": "FY2025", "fiscalYearEnd": "December" },
  "rows": [
    { "fiscalYear": 2025, "evEbitda": 3.8, "evSales": 0.6, "pe": 9.2, "pb": 0.9, "fcfYield": 8.1, "dividendYield": 6.2, "marketCap": 71400, "enterpriseValue": 91900 }
  ]
}`,
  },
  estimates: {
    label: "forward estimates",
    instructions: `For this FORWARD ESTIMATES block, extract one row per FUTURE fiscal year with ONLY these fields:
- revenue, ebitda, ebit, netIncome, eps
Do NOT extract or infer a target price, target multiple, or analyst rating — those are deliberately out of scope for this feature, even if the pasted text contains them. If the text is only a target-price/rating table with no operating estimates, return an empty rows array.`,
    example: `{
  "meta": { "reportingCurrency": "EUR", "units": "millions", "latestPeriodLabel": "FY2025", "fiscalYearEnd": "December" },
  "rows": [
    { "fiscalYear": 2026, "revenue": 95000, "ebitda": 15100, "ebit": 6500, "netIncome": 4900, "eps": 1.58 }
  ]
}`,
  },
  peer_valuation: {
    label: "peer valuation",
    instructions: `For this PEER block, extract:
- companyName — the peer's full company name, if stated (null if not)
- rows — one row per fiscal year (or a single "current"/TTM row) with ONLY: evEbitda, evSales, pe, pb, fcfYield, dividendYield (percentages), marketCap, enterpriseValue (same unit as meta.units; null unless the table has its own column for them — never computed)
The peer's ticker is already known from context — do not try to extract it.`,
    example: `{
  "meta": { "reportingCurrency": "EUR", "units": "millions", "latestPeriodLabel": "FY2025", "fiscalYearEnd": "December" },
  "companyName": "Shell plc",
  "rows": [
    { "fiscalYear": 2025, "evEbitda": 4.1, "evSales": null, "pe": 10.1, "pb": 1.2, "fcfYield": null, "dividendYield": 4.0, "marketCap": null, "enterpriseValue": null }
  ]
}`,
  },
  other: {
    label: "financial data",
    hasDividends: true,
    instructions: `This block didn't fit one of the specific categories. Extract whatever you can find into the appropriate array(s) — "financials" (income/balance/cash-flow fields, full shape below), "multiples" (valuation multiples), "estimates" (forward operating estimates). OMIT an entire array if the text has nothing for it (do not emit an empty array). Every row you DO include must state EVERY field of its shape — null for anything not present, never omit a key. In "financials", rote, costIncome, costOfRisk, combinedRatio, cet1Ratio and solvencyRatio are in PERCENTAGE POINTS (15.2 for 15.2%; 45 basis points is 0.45), and sharesOutstanding is the period-end count net of treasury shares. In "multiples", fcfYield/dividendYield are PERCENTAGES (6.2 for 6.2%), and marketCap/enterpriseValue are transcribed only from an explicit Market Cap / Enterprise Value column (same unit as meta.units) — never computed from other columns; null otherwise.`,
    example: `{
  "meta": { "reportingCurrency": "EUR", "units": "millions", "latestPeriodLabel": "FY2025", "fiscalYearEnd": "December" },
  "financials": [
    { "fiscalYear": 2025, "revenue": 93727, "ebitda": 14700, "ebit": 6200, "netIncome": 4765, "eps": 1.51, "totalEquity": 45200, "minorityInterest": 3200, "totalDebt": 20100, "cashAndEquivalents": 8600, "netDebt": 11500, "sharesDiluted": 3150, "cfo": 12800, "capex": -8200, "freeCashFlow": 4600, "dividendsPerShare": 0.94, "rote": null, "costIncome": null, "costOfRisk": null, "netInterestIncome": null, "combinedRatio": null, "sharesOutstanding": 3100, "tangibleBookValue": null, "cet1Ratio": null, "solvencyRatio": null, "regulatedAssetBase": null }
  ],
  "multiples": [
    { "fiscalYear": 2025, "evEbitda": 3.8, "evSales": 0.6, "pe": 9.2, "pb": 0.9, "fcfYield": 8.1, "dividendYield": 6.2, "marketCap": null, "enterpriseValue": null }
  ],
  "estimates": [
    { "fiscalYear": 2026, "revenue": 95000, "ebitda": 15100, "ebit": 6500, "netIncome": 4900, "eps": 1.58 }
  ]
}`,
  },
};

/**
 * System prompt for one block's extraction call. Transcription only — the model must
 * not calculate (but for the share count's scale and DIVIDEND_BASIS), infer, or complete
 * missing values (that discretion is exactly what the rest of the dataset path exists to
 * remove from the valuation, so it can't be allowed to creep back in at the transcription step).
 */
export function buildGroundingExtractSystemPrompt({ kind }: { kind: GroundingBlockKind }): string {
  const cfg = KIND_CONFIG[kind];
  return `You are a financial-data transcription assistant. Your ONLY job is to transcribe the pasted ${cfg.label} table below into structured JSON — you do NOT calculate (outside the exceptions named below), infer, estimate, or complete missing values.

RULES (mandatory):
- Transcribe ONLY what is explicitly present in the text. If a value is not stated, output null — never estimate, infer, or carry a value forward from another year.
- Do NOT perform any arithmetic: no computing ratios, no summing, no currency conversion, and no rescaling of monetary values or multiples — copy them exactly as given in the source. The ONLY permitted conversion is the share-count rescaling described in the UNIT NOTE below${cfg.hasDividends ? ", and the ONLY permitted sum and subtraction the two in DIVIDEND BASIS" : ""}.
- UNIT NOTE (critical): infer meta.units — the scale the table's MONETARY values are stated in ("billions" | "millions" | "thousands" | "units") — from its headers/footnotes, and copy every monetary value as shown, on that scale. Share counts must end up on that SAME scale: if the source already states them on it, copy them as-is; if it states them on a different scale (e.g. raw shares, or "in thousands" while money is "in millions"), rescale ONLY the share count to the monetary scale. Example: units "millions" and a share count of 3.15 billion shares → 3150 (not 3150000000, not 3.15). Per-share values (eps, dividendsPerShare), multiples and percentages are never rescaled.
- meta.reportingCurrency is the currency the table is denominated in (e.g. "EUR", "USD") — infer from a header/footnote symbol or label; null if genuinely unclear.
- meta.latestPeriodLabel is the most recent period covered by THIS block (e.g. "FY2025" or "Q1 2026"). meta.fiscalYearEnd is the month the fiscal year ends (e.g. "December"), if stated.
- Preserve the sign shown in the source (e.g. capex is often shown as a negative outflow) — don't force a sign convention.
- Only include rows for fiscal years actually present in the text — never fabricate a year.

${cfg.instructions}${cfg.hasDividends ? `\n${DIVIDEND_BASIS}` : ""}

OUTPUT — your response is the JSON object in this shape (the response format enforces it):
\`\`\`json
${cfg.example}
\`\`\`
`;
}

/** User message carrying the raw pasted text for one block. */
export function buildGroundingExtractUserPrompt({
  kind,
  text,
  peerTicker,
}: {
  kind: GroundingBlockKind;
  text: string;
  peerTicker?: string;
}): string {
  const cfg = KIND_CONFIG[kind];
  const peerClause = kind === "peer_valuation" && peerTicker ? ` This table is for the peer company with ticker ${peerTicker}.` : "";
  return `Transcribe the following pasted ${cfg.label} table into the required JSON.${peerClause}

--- PASTED TEXT ---
${text}
--- END PASTED TEXT ---`;
}
