// The valuation methods a company's profile sets, and the sums on its dividends the code can
// redo. Until 2026-12-25 the prompt listed methods by sector and the model picked: on the five
// tickers measured on 2026-11-28 the primary method changed on one and the cross-check on
// three, and with the cross-check changed the verdict of the gate that reads it.
// Pure: the prompts, the gates and the dividend card all read it from here.
import { withoutFloatNoise } from "@/lib/report/valuation";
import type { FiscalYearFinancials, GroundedFinancials, ValuationProfile } from "@/types/grounding";

/** From this share of its earnings paid out, a company's cross-check is a dividend model. Under
 *  it a DDM undervalues whoever keeps its earnings (a bank paying 37%: -35 to -42%). */
export const DDM_CROSS_CHECK_MIN_PAYOUT = 0.5;
const PAYOUT_YEARS = 3;

export const METHODS_BY_PROFILE: Record<ValuationProfile, { primary: string[]; crossCheck: string[] }> = {
  operating: { primary: ["DCF"], crossCheck: ["EV/EBITDA"] },
  financial: { primary: ["P/B"], crossCheck: ["P/E"] },
  // EV/RAB when the dataset has the regulated asset base (requiredMethods).
  regulated: { primary: ["EV/EBITDA"], crossCheck: ["DCF"] },
  holding: { primary: ["NAV", "SOTP"], crossCheck: ["P/B"] },
};

/** The one reader of the dataset's profile for the choice of the methods. */
export function datasetProfile(extract: GroundedFinancials | null): ValuationProfile {
  return extract?.meta.profile ?? "operating";
}

export type Payout = { ratio: number; years: number };

/**
 * Dividends over earnings, each summed on the years among the last three fiscal years that
 * allow the comparison (counted back from the last reported one, a missing year never
 * replaced by an older one): an average of the yearly ratios let one year of nearly no earnings decide the
 * method (30%, 30% and 1,500% averaged 520%, when the company had paid out 45% of what it
 * earned; owner, 2026-12-25). Per share, so that years written differently add up: a year's
 * earnings are its EPS; without one, net income over the shares; with neither in the dataset,
 * free cash flow over the shares. A year without DPS (or with a negative one, a sign misread in
 * the source), or whose earnings, read that way, are missing or not above zero, is skipped, and
 * `years` says how many were used.
 * @param dataset its rows ascending by fiscal year.
 * @param sharesFallback the web update's share count, in the dataset's own share unit: used
 *   for a row that has none, and never on a dataset that does not say its unit.
 * @returns null when no year allows it; ratio 0 for a company that paid nothing.
 */
export function payoutRatio(dataset: GroundedFinancials, sharesFallback: number | null = null): Payout | null {
  let [paid, earned, years] = [0, 0, 0];
  const fallback = dataset.meta.units ? sharesFallback : null;
  const lastYear = dataset.financials.at(-1)?.fiscalYear ?? 0;
  for (const f of dataset.financials.filter((row) => row.fiscalYear > lastYear - PAYOUT_YEARS)) {
    const dps = f.dividendsPerShare;
    if (dps == null || dps < 0) continue;
    // sharesToday's order, with a count of zero read as a missing one.
    const shares = f.sharesOutstanding || f.sharesDiluted || fallback;
    const total = f.netIncome ?? f.freeCashFlow;
    const perShare = f.eps ?? (shares && total != null ? total / shares : null);
    // A year in loss is left out with its dividend, never read on its cash flow, which would
    // enter the sum as that year's earnings (owner, 2026-12-25).
    if (perShare == null || perShare <= 0) continue;
    paid += dps;
    earned += perShare;
    years += 1;
  }
  if (years === 0) return null;
  // Without the noise of binary arithmetic: exactly half must be on the threshold.
  return { ratio: withoutFloatNoise(paid / earned), years };
}

/** Whether the payout asks for the dividend model, and for the return the price implies. */
export function isHighPayout(payout: Payout | null): boolean {
  return payout != null && payout.ratio >= DDM_CROSS_CHECK_MIN_PAYOUT;
}

/** A payout as it is written: whole percent, but never "50%" for one that is under 50%. */
export function formatPayout(ratio: number): string {
  const rounded = Math.round(ratio * 100);
  const readsAsReached = ratio < DDM_CROSS_CHECK_MIN_PAYOUT && rounded >= DDM_CROSS_CHECK_MIN_PAYOUT * 100;
  return `${readsAsReached ? (Math.floor(ratio * 1000) / 10).toFixed(1) : rounded}%`;
}

/** The payout with the years it was summed on, as a check writes it. */
export function describePayout(payout: Payout | null): string {
  if (!payout) return "payout not computable";
  return `payout ${formatPayout(payout.ratio)} ${payout.years === PAYOUT_YEARS ? "over the last 3 years" : `on ${payout.years} of the last 3 years`}`;
}

export type RequiredMethods = { profile: ValuationProfile; primary: string[]; crossCheck: string[]; payout: Payout | null };

const RAB_YEARS = 3;

/** A regulated company is valued on its asset base when the dataset has a recent one. */
function hasRab(dataset: GroundedFinancials): boolean {
  return dataset.financials.slice(-RAB_YEARS).some((f) => (f.regulatedAssetBase ?? 0) > 0);
}

const isRabPrimary = (profile: ValuationProfile, dataset: GroundedFinancials) => profile === "regulated" && hasRab(dataset);

const FINANCIAL_ROWS = ["tangibleBookValue", "rote", "netInterestIncome", "costIncome", "costOfRisk", "cet1Ratio", "combinedRatio", "solvencyRatio"] as const;
// What the search for a bank is told to leave empty.
const NOT_ASKED_ON_A_BANK = ["ebitda", "netDebt", "freeCashFlow"] as const;

/** Why the dataset has none of the rows its profile stands on, or null when it has some, or when
 *  nobody chose the profile and no research is known to have asked for them:
 *  - "unasked": the user chose the profile after the research, which never asked for them (for a
 *    bank corrected to another profile, its EBITDA, net debt and cash flow). The preview offers to
 *    run it again on a web dataset;
 *  - "notFound": the research asked and found none of them. Running it again would cost and find
 *    nothing, so the preview only says it.
 *  @param researchedFor the profile the dataset's web research ran for (ResearchMeta.profile). */
export function profileRowsMissing(extract: GroundedFinancials, researchedFor: ValuationProfile | undefined): "unasked" | "notFound" | null {
  const { profile, profileSource } = extract.meta;
  const lacks = (fields: readonly (keyof FiscalYearFinancials)[]) => extract.financials.every((f) => fields.every((field) => f[field] == null));
  const lacksOwn = (profile === "financial" && lacks(FINANCIAL_ROWS)) || (profile === "regulated" && lacks(["regulatedAssetBase"]));
  if (researchedFor === profile) return lacksOwn ? "notFound" : null;
  const isUnasked = lacksOwn || (researchedFor === "financial" && lacks(NOT_ASKED_ON_A_BANK));
  return profileSource === "user" && isUnasked ? "unasked" : null;
}

/**
 * The pair of methods the valuation must use: the profile's own, with the DDM as the
 * cross-check whenever the company distributes at least half of what it earns.
 * @param profile the one the run uses: the dataset's at valuation time, the saved run's
 *   afterwards (the dataset's can be corrected later, and an old valuation must not be judged
 *   by a rule it never read).
 */
export function requiredMethods(dataset: GroundedFinancials, profile: ValuationProfile, sharesFallback: number | null = null): RequiredMethods {
  const payout = payoutRatio(dataset, sharesFallback);
  const { primary: profilePrimary, crossCheck } = METHODS_BY_PROFILE[profile];
  const primary = isRabPrimary(profile, dataset) ? ["EV/RAB"] : profilePrimary;
  return { profile, primary, crossCheck: isHighPayout(payout) ? ["DDM"] : crossCheck, payout };
}

/** The DDM of the prompt's convention: three explicit years, then Gordon growth, each dividend
 *  discounted at the end of its year at the cost of equity.
 *  @returns null when the rate is at or below growth. */
export function recomputeDdm(dps: [number, number, number], longTermGrowthPp: number, costOfEquityPp: number): number | null {
  const ke = costOfEquityPp / 100;
  const g = longTermGrowthPp / 100;
  if (ke <= g) return null;
  const explicit = dps.reduce((sum, d, i) => sum + d / (1 + ke) ** (i + 1), 0);
  return explicit + (dps[2] * (1 + g)) / (ke - g) / (1 + ke) ** 3;
}

export type ImpliedReturn = { impliedPp: number; yieldPp: number; growthPp: number; costOfEquityPp: number };

/**
 * What the price implies: next year's base dividend over the price, plus its long-term growth.
 * The gate and the dividend card read this one function.
 * @param price in the dividend's own currency (the caller compares the two).
 * @returns null under the payout threshold, without the declared growth or cost of equity, or
 *   without a positive price or a dividend next year (one that is suspended is no yield of 0%).
 */
export function impliedReturn(
  required: RequiredMethods | null,
  dividends: { path: { base: number }[]; longTermGrowth?: number } | null | undefined,
  costOfEquityPp: number | null | undefined,
  price: number | null
): ImpliedReturn | null {
  if (!required || !isHighPayout(required.payout)) return null;
  if (!dividends?.path.length || dividends.longTermGrowth == null || costOfEquityPp == null || !price || price <= 0 || dividends.path[0].base <= 0) return null;
  const yieldPp = (dividends.path[0].base / price) * 100;
  return { impliedPp: withoutFloatNoise(yieldPp + dividends.longTermGrowth), yieldPp, growthPp: dividends.longTermGrowth, costOfEquityPp };
}

/** The METHOD RULE block of the valuation and report messages. */
export function formatMethodRuleForPrompt({ profile, primary, crossCheck, payout }: RequiredMethods): string {
  const reason = !payout
    ? "payout not computable from the dataset"
    : isHighPayout(payout)
      ? `the company paid out ${formatPayout(payout.ratio)} of its earnings over ${payout.years} of the last 3 fiscal years (the threshold is 50%)`
      : `payout ${formatPayout(payout.ratio)} on ${payout.years} of the last 3 fiscal years, under the 50% threshold`;
  const assetBase = profile !== "regulated" ? "" : primary[0] === "EV/RAB" ? " — the dataset has the regulated asset base" : " — the dataset has no regulated asset base";
  return `METHOD RULE (computed by the tool from the dataset)
- Profile: ${profile}
- Primary method: ${primary.join(" or ")}${assetBase}
- Cross-check: ${crossCheck.join(" or ")} — ${reason}`;
}
