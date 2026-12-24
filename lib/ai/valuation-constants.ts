// The constants a valuation is written under, shared by the prompt (server) and the gates that
// also run in the browser: no server-only here.

/** The equity risk premium every valuation uses, in percentage points. A constant of the
 *  tool, not a judgment of the run: in the five-ticker measure of 2026-11-28 the model wrote
 *  5.5 in 16 runs of 22 and 4.5-5.0 on one ticker, with the same WACC in all five. */
export const EQUITY_RISK_PREMIUM_PP = 5.5;

/** The contract a valuation is written under. The server stamps it on the result when the
 *  valuation ends; the model never writes it. 2 = declared levers (cost of capital, lever
 *  basis, DCF flows). A saved result without it predates them. */
export const VALUATION_CONTRACT = 2;
