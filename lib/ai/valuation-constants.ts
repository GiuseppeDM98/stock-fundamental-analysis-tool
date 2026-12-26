// The constants a valuation is written under, shared by the prompt (server) and the gates that
// also run in the browser: no server-only here.

/** The equity risk premium every valuation uses, in percentage points. A constant of the
 *  tool, not a judgment of the run: in the five-ticker measure of 2026-11-28 the model wrote
 *  5.5 in 16 runs of 22 and 4.5-5.0 on one ticker, with the same WACC in all five. */
export const EQUITY_RISK_PREMIUM_PP = 5.5;

/** The betas a cost of equity can stand on (the owner, 2026-12-25). A published beta outside
 *  them is a statistic of a thinly traded share, not a risk: 0.149 for a listed bank, which
 *  every lens refused in its first answer. Such a beta is shown, and is no fixed input. */
export const PLAUSIBLE_BETA = { min: 0.3, max: 2.5 };
export const isPlausibleBeta = (beta: number): boolean => beta >= PLAUSIBLE_BETA.min && beta <= PLAUSIBLE_BETA.max;

/** The contract a valuation is written under. The server stamps it on the result when the
 *  valuation ends, and on a lens's numbers when its first and last phase end; the model never
 *  writes it. 2 = declared levers (cost of capital, lever
 *  basis, DCF flows); 3 = methods set by the company's profile, and dividends each scenario can
 *  pay; 4 = a bank or an insurer on its tangible book, lenses included, a premium on EV/RAB, and
 *  the bridge's shares judged against today's. A saved result without it predates them. */
export const VALUATION_CONTRACT = 4;
