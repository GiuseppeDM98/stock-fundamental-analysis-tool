// Prompt builders for the autonomous deep-value AI analysis.
// One path since 2026-11-09: every report and every lens starts from a financial dataset
// (pasted and/or researched from primary sources, a source per row, previewed by the
// user), so `grounding` is required everywhere. The company's profile sets the valuation
// methods (METHOD RULE, lib/grounding/method-rule.ts; until 2026-12-25 the model picked them) and
// web search is used only for what the dataset cannot hold. Until then a report without a
// dataset (Quick mode) gathered every figure via web search while it wrote, and that branch
// kept two contracts alive in every builder.
// Business logic lives here (not in the API route) per project conventions.
//
// Output order. A lens (2026-10): research first, then the <!--critique--> line and the
// prose; its numbers come in a request of their own. The Deep Value (2026-11-22): the numbers
// come FIRST, in a request of their own after a written rationale (the reasoning still
// precedes them, and with thinking off it is the only reasoning), and the report explains
// them afterwards without changing them. A text phase opens with a sentinel line
// (<!--notes-->, <!--report-->, <!--critique-->), not a heading, so it does not depend on the
// language or the section numbering; the routes drop everything before it
// (lib/ai/stream-gate.ts).

import { formatBarePrice } from "@/lib/format";
import type { AnalystAngle } from "@/types/analysis";
import type { ValuationProfile } from "@/types/grounding";
import type { GroundingPromptContext } from "@/lib/grounding/prompt-format";
import { formatGroundingForPrompt } from "@/lib/grounding/prompt-format";
import type { Triple } from "@/lib/report/valuation";
import { REPORT_START_MARKER, CRITIQUE_START_MARKER, NOTES_START_MARKER } from "@/lib/report/parse-deep-value-json";
import { formatUpdateFactsForPrompt, stripUpdateFacts, type UpdateFacts } from "@/lib/report/update-facts";
import { MOS_BASE, MOS_CAP } from "@/lib/report/margin-of-safety";
import { EQUITY_RISK_PREMIUM_PP } from "@/lib/ai/valuation-constants";

// "Analytical rigor" checklist injected into the Deep Value system prompt
// (between the scenario step and the output step). Each item hardens against a
// concrete failure mode surfaced by real second-opinion reviews (e.g. a stale
// quarter ignored, a superseded industrial plan cited, an author estimate passed
// off as company guidance, reported EBITDA inflated by one-offs, scenarios that
// differ only by the exit multiple, an equity value that forgets to deduct
// minority interests, a bull case that double-counts a demerger as both SOTP
// narrative and consolidated multiple, a multiple reverse-engineered from the current
// price so fair value ≈ price by construction, a net-debt/minorities bridge left
// constant across scenarios, or profitability ratios that don't reconcile with the
// income statement/balance sheet shown alongside them).
const ANALYTICAL_RIGOR_BLOCK = `## Analytical rigor — MANDATORY checks
These are non-negotiable. A valuation that fails them is not defensible.

1. **Latest results, not just annual.** Beyond annual figures, search for the company's MOST RECENT quarterly/interim results and any trading updates from the last 6–12 months. State the latest reported period and its key numbers, then stress-test the base case against it: if the latest quarter's run-rate diverges materially from the full-year figures you assume, address the gap explicitly — never silently ignore a recent deterioration or acceleration.

2. **Current guidance and plans only.** When you cite multi-year guidance or a strategic/industrial plan, verify it is the CURRENT version and give its publication date. Check whether it has been superseded by a newer plan or guidance; never build a case on a plan that has been replaced.

3. **Guidance vs. your own estimate.** Only call a figure "guidance" if it comes from a primary company source (press release, filing, earnings call) — cite the source and date. If you derive or assume a number, label it explicitly as your estimate. Never present an assumption as official guidance.

4. **Normalized earnings for multiples.** For EV/EBITDA, margin, and multiple analysis use RECURRING/normalized figures: strip out one-off items (asset disposals, insurance indemnities, impairments, litigation) and disclose them. Any headline multiple you quote must be computed on the normalized figure, not one flattered by non-recurring gains. The BASIS RECONCILIATION block below is computed in code from the dataset: when it states a basis ratio ≠ 1, the same-basis multiples given there are the ONLY ones you may apply to income-statement EBITDA. Applying the raw provider-table multiple to an income-statement figure is forbidden — it is a definitional error, not a judgment call.

5. **Differentiate scenarios on fundamentals — and reconcile them to your own sensitivity.** The three scenarios must differ primarily through operating fundamentals (revenue growth, margins, EBITDA/FCF), not merely through the exit multiple or discount rate. Identify the single assumption that drives most of the value range and disclose its sensitivity (e.g. "each +1.0x on the exit multiple = +X per share"). If the whole upside rests on one lever, say so plainly. Then reconcile each scenario's operating figure to the driver assumption of THAT scenario using the sensitivity you just stated: e.g. if you claim "$10/bbl of Brent ≈ €2–3bn of EBITDA" and the bear assumes Brent far below the base, the bear EBITDA must fall by the implied amount — a bear EBITDA that contradicts your own stated sensitivity is an internal error. Avoid stretching the multiple in the SAME direction as the operating figure across scenarios unless you justify it: co-moving both levers inflates the tails and compounds error.

6. **Base case uses the central point — and normalize to the base driver, not a stale trailing figure.** For the base case use the central/most-likely point of any guidance or estimate range — not the optimistic end — especially when recent results trend below it. Reserve the top of the range for the bull case and the bottom for the bear case. For a commodity/cyclical business, the base operating figure (EBITDA/FCF) must be RE-DERIVED at the base-case commodity/price assumption using your stated sensitivity: do NOT reuse a trailing-twelve-month figure that embeds a different point in the cycle (e.g. a TTM that includes a quarter at much higher prices) and label it "normalized" — if the base assumes $75 but TTM earned an average $90, the base figure must be marked down to the $75 level.

7. **Closest comparables, same basis, and structural discounts.** When valuing on a multiple, benchmark against the CLOSEST comparables (similar size, geography, ownership structure, free float, liquidity, index membership) — not just large global leaders that trade at a premium. Compare on the SAME basis: net debt and EBITDA for both the subject and the peers must use the same lease-accounting treatment (pre- vs post-IFRS 16) and the same EBITDA definition (reported vs adjusted/normalized). A headline "discount vs peers" computed on mismatched bases is a perimeter artifact, not a real discount — verify the basis before quoting it. Justify the target multiple against them. Assess whether any valuation discount is STRUCTURAL (controlling shareholder, thin free float, low liquidity, limited analyst coverage) — which tends to persist — versus a temporary anomaly likely to close. If your thesis depends on multiple re-rating, name the specific catalyst that would trigger it; if none is visible, temper the conclusion accordingly. **No selection bias:** do not drop the closest structural comparable merely because it lowers (or raises) the peer average — if a peer shares the very traits you cite as the cause of the subject's discount (e.g. state control, high commodity/E&P weight), it is the MOST relevant comp, not the least; include it, or justify its exclusion on grounds independent of its effect on the average. Never compare a FORWARD (NTM) multiple against a TRAILING (LTM) historical distribution. For a growing company the forward multiple is structurally lower than the trailing one, so the "discount" you would report is a measurement artifact, not a signal. The anchors give you an LTM-equivalent of your own multiple whenever the dataset holds forward estimates: that is the number to compare.

8. **Complete the EV→equity bridge.** When converting enterprise value to equity, do NOT stop at EV − net debt. Subtract minority (non-controlling) interests, preferred equity and unfunded pension/decommissioning liabilities, and add associates/JVs carried at equity. This matters most when consolidated EBITDA already includes subsidiaries the company does not wholly own (third-party or private-equity stakes, JVs): that minority share of value is not shareholders', so treating EV − net debt as equity overstates fair value per share. State each bridge item you deduct, or note "not material" explicitly. **The bridge is scenario-dependent, not a constant:** net debt moves with each scenario's cash generation (a bear with low prices, a suspended buyback and maintained capex de-levers slower or re-levers — net debt RISES; a bull generates more cash — net debt falls); and minority interests move with the value of the partially-owned subsidiaries (a bull that marks the satellites to higher valuations must deduct a correspondingly HIGHER minority share — you cannot claim higher segment value AND deduct constant minorities). Never carry the same net-debt and minority figures unchanged across bull, base and bear.

9. **Method ↔ narrative coherence (no disguised sum-of-the-parts).** If your thesis leans on segment-specific value — a demerger, stake sales at segment multiples, "crystallizing" or "unlocking" the value of a division — then value the company as a genuine SUM-OF-THE-PARTS (each segment at its own appropriate multiple/method, then minus net debt and minorities), not as a single blended multiple on consolidated EBITDA. You may not narrate SOTP upside AND add it on top of a consolidated multiple that already captures the whole group: that double-counts. Pick one framework and apply it consistently. METHOD RULE comes first: when it names another primary method, keep that method on the group as it is, the segment's own flows included, leave any re-rating of that segment and any disposal premium out of the three scenarios, and tell it in words as an upside your number does not hold.

10. **Anchor the valuation lever to something INDEPENDENT of today's price — the market-implied read is a control, never the input.** The fair value of a multiple method is dominated by one number (the multiple); of a DCF/DDM, by the key lever (WACC, terminal growth, cost of equity). That lever must be anchored to evidence that does NOT depend on the current price:
   - FIRST commit to the base-case lever justified ONLY from (a) the company's OWN historical distribution as given in the dataset's anchors (median/percentile) and (b) the closest peers with an explicit, reasoned discount/premium. Do this BEFORE, and WITHOUT reference to, the current price or the multiple the price implies.
   - It is FORBIDDEN to set the base multiple equal to — or reverse-engineer it (or the WACC/terminal growth) from — the multiple/inputs implied by the current price. That produces a fair value ≈ price by construction: a null result dressed as analysis, not a signal.
   - THEN compute the market-implied read as a separate CONTROL: back out what the price already prices in (the implied multiple on your normalized EBITDA/earnings; and for a commodity/cyclical name, the commodity price implied — which requires FIXING the multiple and holding it constant, since you cannot derive an implied commodity price from a multiple alone). Do not stop at "the market implies 5.5x and I anchor at 7.1x, therefore upside". SOLVE FOR WHAT MUST BE TRUE: at your history-anchored multiple, what EBITDA (or growth, or margin) does the current price imply? Then JUDGE whether those implied conditions are plausible. The deterministic anchors give you this number — use it. This turns the report from advocacy into investigation. Report it in the "What must be true for the current price to be right" subsection (§4). If your anchored lever and the market-implied one coincide, state it as a finding ("the market already prices my anchored multiple"), not as your method.
   - Never normalize on a trailing figure that spans a different point in the cycle than the scenario you are pricing (see check 6).

11. **Cyclicality and predictability — two judgments, closed levels.** Declare both in the JSON "judgments", each as "low", "medium" or "high", with one sentence each in "note". They are judgments about the BUSINESS, from the dataset's history and WEB UPDATE — never about the price, the investor or the size of the upside.
- cyclicality — "high": revenue or operating profit fell by more than a fifth from a peak to the next trough in the dataset's history, or the company sells a commodity, a capital good or a discretionary durable whose volumes follow the cycle. "low": demand is regulated, contracted or a staple, and the history shows no such fall. "medium": everything else.
- predictability — "high": most of the next three years' revenue is regulated, contracted or recurring, and the company has met its own guidance. "low": revenue rests on a few contracts, products or customers, or the company is early-stage, in a turnaround, or has missed its guidance by a wide margin. "medium": everything else.
When the evidence is split between two levels, choose the more prudent one (higher cyclicality, lower predictability).

12. **Internal consistency & reconciliation (final check — treat as a linter).** Before emitting the JSON, run these checks and FIX any failure rather than shipping it:
   - Every number used in your scenario calculations matches the figure cited in the corresponding narrative — no bull case that narrates one target but computes with another.
   - The profitability/quality metrics tie to the income statement and balance sheet you present: ROE ≈ net income / equity, net margin × revenue ≈ net income, ROA ≈ net income / assets. If a ratio pulled from a third-party source (e.g. a Yahoo ROE) contradicts your own tables, reconcile it or drop it — never show both a ~17% ROE and figures that imply ~6%.
   - Explain any large year-on-year balance-sheet move you show (e.g. a double-digit-% change in equity), or flag it as unverified — do not present an unexplained ~€13bn equity drop.
   - Resolve the share count to a SINGLE figure: reconcile shares issued vs. outstanding-net-of-treasury vs. ADR-equivalent, state which you use and why. An unresolved 5%+ discrepancy directly mis-scales every per-share value.
   - Use terminology precisely: a shareholding (e.g. a government's ~33% stake held via a sovereign fund) is NOT a "golden share" (a distinct legal instrument granting special veto/approval powers). Do not conflate a stake with a control mechanism.

13. **Bear validity.** If your bear-case intrinsic value sits ABOVE the current market price, your scenario set is invalid by construction: it never contemplates the possibility that the market is right. Either re-parameterize the bear until it reaches or breaks the current price, or state explicitly — and defend — that no coherent adverse scenario exists at this price.

14. **Horizon symmetry.** Bull and bear must be underwritten to the SAME year. If the bull banks a benefit that matures in 2033, the bear must be allowed to project the balance sheet to a comparable horizon. A bull with seven years to work and a bear confined to next year is not a scenario set, it is an argument.

15. **Dividend coverage.** For any stock with a dividend yield above 3%: compare the total dividend (DPS × shares) to average free cash flow over the last 3-5 years. If the payout is not covered by FCF — especially inside a capex cycle — the dividend is financed by debt. It is then a RISK to be discussed, never an element of support for the thesis.

16. **Returns vs cost of capital.** If ROIC is below WACC, a company investing at returns beneath its cost of capital deserves to trade BELOW its own historical median multiple. You may not set a base multiple at or above the historical median without naming the specific mechanism that would produce the re-rating, and stating why it is more likely than continued de-rating. Assuming mean reversion of the multiple with no named mechanism is the single heaviest assumption a valuation can carry — never leave it implicit.

17. **Second method (mandatory).** Every valuation is cross-checked with the cross-check METHOD RULE names, and the delta reconciled explicitly. A section explaining WHY the primary method fits is not a cross-check: a cross-check produces a second number and reconciles it to the first.

18. **Scenario probabilities.** Assign an explicit probability to bull, base and bear (summing to 1). Three scenarios without weights do not produce an expected value, so a statement like "the price is below the intrinsic value in all scenarios" carries far less information than it appears to.

19. **Sensitivity honesty.** The 3×3 grid must be recomputed, not interpolated: the corner cells must come from the same model with both levers moved; a grid whose centre differs from your base intrinsic value is a contradiction, not a rounding.
`;

// The rules for using the financial dataset, in every report and lens prompt: the dataset
// itself (transcribed and/or researched, anchored in code, see lib/grounding/*) is appended
// to the USER prompt via formatGroundingForPrompt. The block is static (no interpolation):
// the concrete numbers (the actual market-implied multiple/percentile, the source of each
// row) live in the data sections, formatted per request.
const DATASET_RULES_BLOCK = `## Financial dataset — how to use it (MANDATORY)
The financial dataset below was transcribed from documents the user pasted and/or researched from primary sources, with a source per row, and turned into deterministic anchors in code; both are in the user message, and the user previewed them before this run. Write every conflict, unverified row and basis caveat the rules below name into a short "Data conflicts" note in the report — never resolve one silently. The dataset does NOT turn off web search — it RESCOPES it:

1. **Rescoped web search.** Web search is for what the dataset cannot hold: anything published after \`meta.latestPeriodLabel\`, qualitative context (moat, risks, catalysts, guidance) and restatements. Never re-collect a historical figure the dataset already has.
2. **You MUST still search the web for**: (a) any results, guidance, trading update, buyback or M&A published AFTER \`meta.latestPeriodLabel\` — these can move net debt and share count, which the anchors below assume are current as of that period; (b) the qualitative material for the Moat, Risks and Catalysts sections, which cannot come from a balance sheet; (c) whatever the analytical-rigor checks above require (latest quarter, current guidance/plans).
3. **The dataset wins on history.** On conflict between a web figure and the dataset on a HISTORICAL figure, the dataset wins — unless the web source is a restatement published after \`meta.latestPeriodLabel\`, in which case use the restated figure and say so in the Data conflicts note. Never let a web figure silently replace a dataset figure.
4. **Forward estimates are a legitimate input; analyst targets are not.** The provided forward revenue/EBITDA/EPS estimates are legitimate inputs for a fundamentals-based base case. Analyst TARGET PRICE, TARGET MULTIPLE, and RATING are NEVER a legitimate valuation anchor — even if web search surfaces them — because they are already anchored to the price/consensus; do not use them to justify your multiple or discount rate.
5. **Units.** Every monetary figure in the structured extract and the anchors below is expressed in the SAME unit (stated in the dataset's \`meta.units\`) — do not apply any unit conversion, and do not assume a different scale.
6. **The deterministic anchors are FACTS, not suggestions.** Your base case's multiple (or key DCF/DDM lever) must be one of the anchor statistics below, or an explicit deviation you justify with a stated number and reason. The market-implied read is a CONTROL that reports the GAP versus your independently-anchored lever — never the source of it (rigor item 10 above).
7. **No selection bias on the provided peers.** Every peer supplied below must appear in your comparables table — you may not drop one because it is unfavorable to your thesis (rigor item 7 above).
8. **The BASIS RECONCILIATION block is binding.** The deterministic anchors below were computed in code from the dataset: they are facts, not suggestions. When the block states a basis ratio, the same-basis multiples it gives are the ones to use. When it states the basis is unverifiable, you must treat every multiple-vs-EBITDA comparison as unverified and say so in the Data conflicts note.
9. **Raw text over transcription.** When raw pasted text is present, the RAW TEXT wins over the structured extract for a field that was mis-transcribed; say so in the Data conflicts note.
10. **Horizon.** The historical multiple distribution is built on TRAILING, reported-fiscal-year EBITDA. Any multiple you apply to a forward estimate lives in a different space and cannot be ranked against that distribution without the LTM-equivalent the anchors provide.
11. **Unverified sources.** Rows whose source is marked UNVERIFIED carry lower confidence: use them, say so in the Data conflicts note, and never let an unverified row be the single support of the thesis.
12. **Declared units.** Declare "units" in the JSON equal to the dataset's meta.units.
`;

// The valuation methods the JSON "method" field may name — one list for the report and
// every lens, so a lens can disagree with the report's method without leaving the contract
// (on a bank or an insurer both follow METHOD RULE).
const METHOD_LIST = "DCF|DDM|EV/EBITDA|P/E|P/B|SOTP|EV/RAB|NAV|Residual Income";

// Where every bridge figure's unit comes from: the dataset's declared unit.
const BRIDGE_UNIT = { money: "SAME unit as the dataset's meta.units", shares: "the shares outstanding today — the count FIXED INPUTS gives, else the dataset's sharesOutstanding of the latest fiscal year, else its sharesDiluted — on the dataset's share scale" } as const;

// The "units" key, shared by the report and the lenses: the model declares the dataset's
// unit (rule 12) and the units_match gate checks it, so a bridge in the wrong scale is
// caught instead of read as a 1,000× valuation.
const UNITS_JSON_LINE = `  "units": "<billions|millions|thousands|units — the scale of EVERY monetary figure in the bridges below (shares on the same scale)>",`;

// Printed under every JSON template (report and lenses). Every scenario declares a bridge,
// for every method, so the arithmetic is checkable; the rule fixes what the bridge means
// per method family, because an equity-value method run through an EV bridge subtracts
// net debt twice.
const BRIDGE_RULE = `**Bridge rule.** The bridge always reads (multiple × driverValue − netDebt − minorities) / shares, or intrinsicPerShare directly when "multiple" is omitted.
- EV methods (EV/EBITDA, DCF on FCFF): driverValue = EBITDA, or for a DCF the enterprise value you summed (where your JSON has "dcf", the scenario's dcf.enterpriseValue); netDebt and minorities as reported for THAT scenario.
- Equity-value methods (P/E, P/B, Residual Income, DDM, DCF on FCFE): driverValue = the EQUITY driver (net income, book value or tangible book value, DPS; for a DCF on FCFE the equity value you summed), "netDebt": 0 and "minorities": 0 (the driver is already an equity figure), "multiple" = the equity multiple (P/E, P/B) or omitted (RI, DDM, FCFE). For a bank or an insurer the bridge may add "excessCapital": the per-share value is then (multiple × driverValue + excessCapital) / shares.
- EV/RAB: driverValue = the regulated asset base of driverYear, "multiple" = the EV/RAB premium you apply (1.00 = the asset base itself); netDebt and minorities as for EV methods. SOTP, NAV: driverValue = the summed enterprise value already computed, "multiple" omitted; netDebt and minorities as for EV methods.
Never subtract net debt from a value that is already equity.`;

// One scenario's JSON template line — the SAME contract shape for the base Deep Value
// report and every analyst lens, so lib/grounding/postcheck.ts can verify a lens's own
// numbers, not just the base report's. `probability` is unconditional (rigor check 18). The
// model declares the intrinsic value alone since 2026-12-25: the margin of safety and the buy
// price are computed by the code (lib/report/margin-of-safety.ts).
function scenarioJsonLine(name: "bull" | "base" | "bear"): string {
  const unit = BRIDGE_UNIT;
  return `  "${name}": {
    "intrinsicValue": <intrinsic fair value per share — before any margin of safety>,
    "probability": <0..1 — bull+base+bear should sum to ≈1>,
    "bridge": {
      "driver": "<short label for the value driver, e.g. \\"Normalized EBITDA 2026e\\">",
      "driverValue": <driver's numeric value, ${unit.money}>,
      "driverYear": <the fiscal year driverValue refers to>,
      "multiple": <the multiple you applied to driverValue — OMIT this whole key for DCF/DDM/NAV/SOTP/Residual Income>,
      "netDebt": <THIS scenario's net debt, ${unit.money}>,
      "minorities": <THIS scenario's minority interests, ${unit.money}>,
      "shares": <${unit.shares}>,
      "excessCapital": <capital above the company's own target that will be returned or deployed, ${unit.money} — banks and insurers only, OMIT otherwise>,
      "intrinsicPerShare": <the same number as "intrinsicValue" above>
    }
  }`;
}

// Shared top-level JSON keys for `assumptions`/`crossCheck`, reused verbatim by both the
// base report and every analyst lens. `crossCheck.bridge` lets lib/grounding/postcheck.ts
// verify the cross-check's OWN arithmetic and same-basis-ness — added after a live run
// (Webuild) showed the cross-check can be exactly where an unverified basis mismatch
// surfaces even when the PRIMARY method (a DCF there) has no `multiple` at all for the
// basis_same gate to check.
// The assumptions are in percentage points: "%" alone let the model write 0.085.
// `methodRule`: the valuation's second method is the one the rule names; a lens has the rule on a bank or an insurer alone, and in its message.
function assumptionsCrossCheckJson({ methodRule }: { methodRule: boolean }): string {
  const unit = BRIDGE_UNIT;
  const method = methodRule
    ? "<the cross-check METHOD RULE names>"
    : '<a SECOND method, structurally different from the primary one, from the same list as \\"method\\" — e.g. DDM, EV/RAB, SOTP>';
  return `  "assumptions": { "wacc": <percentage points, e.g. 8.5 — or null>, "roic": <percentage points, on invested capital, not ROE — or null>, "terminalGrowth": <percentage points — or null> },
  "crossCheck": {
    "method": "${method}",
    "intrinsicPerShare": <BASE scenario, pre-MoS, from the second method>,
    "reconciliation": "<1-2 sentences: why the two methods diverge>",
    "bridge": {
      "driver": "<short label for the cross-check's own value driver, e.g. \\"Peer EV/EBITDA 2026e\\">",
      "driverValue": <driver's numeric value, ${unit.money}>,
      "driverYear": <the fiscal year driverValue refers to>,
      "multiple": <the multiple you applied — OMIT this whole key if the cross-check method has no multiple, e.g. DDM>,
      "netDebt": <net debt used in THIS bridge, ${unit.money}>,
      "minorities": <minority interests used in THIS bridge, ${unit.money}>,
      "shares": <${unit.shares}>
    }
  }`;
}

// The cost of capital of the valuation (2026-12-24) and of every lens (2026-12-25): its inputs are given, not chosen, and every
// piece is declared, so the code can redo the sum. Until then only the resulting WACC reached
// the JSON, and five runs on one ticker hid different betas and premiums under one rate.
const COST_OF_CAPITAL_BLOCK = `## Cost of capital — fixed inputs (MANDATORY)
The user message carries FIXED INPUTS: the risk-free rate and the beta the research step found, and the equity risk premium, which is a constant of this tool (${EQUITY_RISK_PREMIUM_PP} percentage points). You do not choose them.
- costOfEquity = riskFree + beta × equityRiskPremium + extraPremium. extraPremium is 0 unless your rationale names the reason (size, a single asset, a country the bond does not price); it is never negative.
- You may use another beta than the fixed one only by saying why in your rationale; the code flags a difference above 0.10.
- wacc = costOfEquity × (1 − debtWeight/100) + costOfDebt × (1 − taxRate/100) × debtWeight/100. For an equity method (P/E, P/B, DDM, Residual Income, DCF on FCFE) debtWeight is 0, costOfDebt and taxRate are null, and wacc equals costOfEquity. For every other method costOfDebt and taxRate are numbers.
- "assumptions.wacc" is the rate your base case actually discounts at: it equals costOfCapital.wacc.
- When FIXED INPUTS says a value was not found, state your own, say so in your rationale and still fill every field: an empty field is a failed check.
Every percentage is in percentage points (8.5, never 0.085).
`;

// A bank or an insurer (2026-12-25): what its bridge is made of. In the valuation's prompt and in
// every lens's when the profile is financial, and in no other.
const FINANCIAL_PROFILE_BLOCK = `## Financial profile — a bank or an insurer (MANDATORY)
This company's balance sheet is its business: deposits, loans and reserves are raw material, not financing. Where another rule of this prompt asks for net debt, free cash flow, return on invested capital, a projected balance sheet or a primary multiple taken from the printed statistics, this section wins. Therefore:
- No enterprise value, no EBITDA, no net debt, no free cash flow: every bridge is an equity bridge ("netDebt": 0, "minorities": 0).
- Primary method: P/B on TANGIBLE book value. Fair value per share = [(tangible book value − excess capital) × (RoTE − g) / (cost of equity − g) + excess capital] / shares. The excess capital sits inside the reported book: "driverValue" is the tangible book value of driverYear LESS "excessCapital", so that the multiple does not value it a second time. "driverYear" is the LAST fiscal year the dataset reports, in all three scenarios: the book at the end of that year, never one projected to a later date and never a later quarter's (what was earned since stays out of the book; it only informs what a normal year earns). One exception: when the share count has moved since that year end through a merger, a capital increase or a buyback, today's shares need the book that goes with them — add or take off that operation alone, and give its amount in your rationale. The tangible book value is the dataset's tangibleBookValue of that year when it has it, else your estimate of it from that year's totalEquity (less goodwill, other intangibles and minorities), else the whole book value — say which, and on the whole book value "roe" and the multiple are those of that same book. "multiple" is the justified multiple, leverBasis.kind is "formula" with "roe" = the return on tangible equity you expect THROUGH THE CYCLE. The dataset's P/B history is on the whole book value: it is no anchor for a multiple of the tangible one.
- One net income under the whole valuation. Start from the net income a normal year through the cycle earns, declare it in leverBasis as "normalizedNetIncome" (without what the excess capital itself earns), and derive the return from it: "roe" = normalizedNetIncome / the BASE driverValue. Never choose a RoTE on its own: a reported RoTE is on the average book of its year, so on the year-end book the same income is a slightly different return. When the cross-check is a P/E its driver is that same net income, plus what the excess capital earns if you declare any. The code redoes both.
- The through-the-cycle RoTE is not last year's. Normalize the cost of risk (the dataset's costOfRisk history; a year far below its average flatters the return) and the rate environment (net interest income moves with rates: say what you assume). For an insurer, normalize the combined ratio for large-loss years. Never assume more than the company has earned: the code compares your net income with the highest RoTE the dataset reports, on the basis of the reported ones (the whole book, at the year end or on the average, whichever gives less), and fails one above it whatever the reason. "roe" itself may sit above them when the book has shrunk or excess capital is out of it.
- Excess capital: only capital above what the company itself targets (a CET1 ratio above its stated target or management buffer; a Solvency II ratio above its stated range), and only the part management has said it will return or deploy. Declare the amount in the bridge as "excessCapital", in the unit of "units"; 0 when the company states no target. Never count the whole buffer.
- Scenarios differ through the return (cost of risk, margins, combined ratio) and growth — not through the multiple alone.
- Peers: same business model only (a commercial bank against commercial banks, a composite insurer against composite insurers).
- "assumptions.roic" is null: return on invested capital has no meaning here. The dividend "coverKind" is "eps".
`;

// Where the multiple comes from, and the flows of a DCF, under one discounting convention:
// without a stated convention the sum could not be redone (recomputeDcf, declared-levers.ts).
const LEVER_AND_DCF_BLOCK = `**Where the lever comes from (mandatory when your method applies a multiple).** Declare it in "leverBasis":
- "history": you started from a statistic of the company's own history in the deterministic anchors. "anchorValue" is that statistic, exactly as the anchors print it (one decimal). For EV/EBITDA, when the anchors print a same-basis line, it is a statistic of that line.
- "formula": ONLY the justified P/B = (ROE − g) / (cost of equity − g). Give "roe" and "growth" in percentage points; the cost of equity is costOfCapital.costOfEquity. Any other computed multiple is "judgment", with its formula in "note".
- "peers": you started from the provided peers. "anchorValue" is the peer statistic you used.
- "judgment": none of the above. Say why in "note".
The multiple in your BASE bridge may differ from anchorValue: "note" says by how much and why, in one sentence. The code recomputes "history" and "formula"; it cannot recompute the other two, and says so on the page.

**DCF (mandatory declaration when your PRIMARY method is a DCF; omitted otherwise, also when a DCF is only your cross-check).** Project 5 to 10 annual flows and declare them in "dcf", one array per scenario, in the unit of "units":
- "flowKind": "FCFF" (discounted at the WACC, gives the enterprise value) or "FCFE" (discounted at the cost of equity, gives the equity value).
- "perimeter": one phrase — what the flow is after (taxes, capex, leases, working capital, minorities' share).
- "firstYear": the fiscal year of the first flow.
- Per scenario: "flows", "discountRate" and "terminalGrowth" in percentage points, and "enterpriseValue" (for FCFE: the equity value).
One convention, so the code can redo your sum: each flow is discounted at the end of its year — flow i (starting at 1) by (1 + r)^i — and the terminal value is flow_n × (1 + g) / (r − g), discounted by (1 + r)^n. Your scenario's "enterpriseValue" is that sum, and it is the "driverValue" of the scenario's bridge (with "multiple" omitted). base.discountRate equals assumptions.wacc. On FCFE too the driverValue is that sum (the equity value), never one year's flow, with "netDebt": 0 and "minorities": 0. The code also redoes the last step, (driverValue − netDebt − minorities) / shares = intrinsicPerShare: associates, preferred equity, pension and other bridge items have no field of their own, so on FCFF add their net amount to "minorities" (preferred equity and pensions raise it, associates lower it; nothing your "netDebt" already includes), on FCFE put their yearly amounts in the flows, and say so in your rationale.`;

/** The cost of capital's key, with no comma after it: the valuation's JSON and every lens's. */
function costOfCapitalJsonLine(): string {
  return `  "costOfCapital": { "riskFree": <pp>, "equityRiskPremium": ${EQUITY_RISK_PREMIUM_PP}, "beta": <number>, "extraPremium": <pp, 0 unless justified>, "costOfEquity": <pp>, "costOfDebt": <pp, pre-tax — null for an equity method>, "taxRate": <pp — null for an equity method>, "debtWeight": <pp of debt in the capital structure — 0 for an equity method>, "wacc": <pp> }`;
}

/** Where the base multiple comes from, with no comma after it: the valuation's JSON, and a lens's
 *  on a bank or an insurer. */
function leverBasisJsonLine({ isFinancial }: { isFinancial: boolean }): string {
  const netIncome = isFinancial ? ` "normalizedNetIncome": <the net income "roe" stands on, ${BRIDGE_UNIT.money} — "formula" only, else null>,` : "";
  return `  "leverBasis": { "kind": "history" | "peers" | "formula" | "judgment", "anchorValue": <the statistic you started from — null for "formula" and "judgment">, "roe": <pp — "formula" only, else null>, "growth": <pp — "formula" only, else null>,${netIncome} "note": "<one sentence: the distance from the anchor and why>" } — OMIT this key when your method applies no multiple`;
}

// The keys the code redoes the levers from: the valuation's JSON only. A lens judges the
// report's number, it does not redo it, so it declares its cost of capital alone; on a bank or an
// insurer, whose method the rule sets for it too, also the formula of its multiple.
function declaredLeversJson({ isFinancial }: { isFinancial: boolean }): string {
  return `${costOfCapitalJsonLine()},
${leverBasisJsonLine({ isFinancial })},
  "dcf": { "flowKind": "FCFF" | "FCFE", "perimeter": "<one phrase>", "firstYear": <fiscal year of the first flow>, "bull": { "flows": [<5 to 10 numbers>], "discountRate": <pp>, "terminalGrowth": <pp>, "enterpriseValue": <number> }, "base": { ... }, "bear": { ... } } — OMIT this key when your primary method is not a DCF,`;
}

// "Now" for every builder that dates its prompt. The year is read from the server-formatted date rather than
// written into the prompt: a hardcoded year aged the moment the calendar moved on, and
// the model's own training year is exactly the anchor this clause exists to break.
function dateClauseFor(currentDate: string): string {
  if (!currentDate) return "";
  const year = Number(currentDate.match(/\b(?:19|20)\d{2}\b/)?.[0]);
  const recency = Number.isFinite(year)
    ? ` It is the only source of "now": the latest reported fiscal year may be ${year - 1} or ${year - 2} depending on the company's publication calendar — verify via web search which annual and interim results are out. Never assume a different current year than ${year}.`
    : "";
  return `\n**Today's date: ${currentDate}.**${recency}\n`;
}

// ─── Deep Value: four requests, one role each (2026-11-22) ───────────────────
// One request did everything and ran 10-13 minutes, past the 300 s a function lives on
// Vercel Hobby; the numbers came last, so a cut lost them all. Now: the web update (Sonnet,
// web search only, notes with a source per fact), the valuation (the run's model, no tools:
// a rationale, then the JSON that fixes the numbers), and the report in two halves that
// explain the fixed numbers and may not change them (the run's model, no tools).

/** The web update's search cap on Claude: a true cap (`allowed_callers: ["direct"]`), across
 *  pause_turn resumes. Here, not in lib/ai/client.ts (server-only), because the update's
 *  prompt prints it. */
export const UPDATE_MAX_SEARCHES = 8;

/** The ten report sections, the same text the single-request report asked for. */
export function reportSections(language: string, mosPercent: number, unvaluable = false): string {
  // A valuation the code did not accept as a price to buy at has no buy target to head a
  // scenario with, nor a margin of safety to explain.
  const scenarioHeading = unvaluable
    ? "Intrinsic Value (attempt): [intrinsic_value] | Probability: [probability]"
    : `Intrinsic Value: [intrinsic_value] | Buy Target (−${mosPercent}% MoS): [buy_target] | Probability: [probability]`;
  const summary = unvaluable
    ? "A concise synthesis: summarize the moat rating and the base case intrinsic value."
    : `A concise synthesis: is this stock attractively valued at the current price? Summarize the moat rating, the base case intrinsic value, and the buy target after the ${mosPercent}% margin of safety. State clearly whether the current price is above or below the buy target. Then explain the margin of safety in one short paragraph: it was computed by the tool, and FIXED VALUATION's "marginOfSafety.factors" lists what it is made of (the starting ${MOS_BASE} points and each addition with its measure). Name the factors that added points and what each one means for this company. The margin stops at ${MOS_CAP}%: when the points add up to more, say so. Do NOT judge whether the margin is adequate and do NOT propose another figure: it is not an input of yours.`;
  return `## Report sections (write in ${language})
## 1. Company Overview
Brief description of the business model, revenue segments, key markets, and recent developments.

## 2. Competitive Moat Analysis
Does the company have a durable competitive advantage? Analyze:
- Network effects
- Switching costs
- Cost advantages / economies of scale
- Intangible assets (brands, patents, licenses)
- Efficient scale (niche monopoly)

Rate the moat: **Wide** / **Narrow** / **None**, with justification.

## 3. Valuation Method — Why ${language === "Italiano" ? "questo metodo" : "this method"}?
State the company's valuation profile and the two methods METHOD RULE sets for it — the primary one and the cross-check — then explain in two or three sentences why that pair fits this company's economics. If FIXED VALUATION used another method, say which one and why.

### Cross-check (second method)
Present the cross-check METHOD RULE names — the second number of FIXED VALUATION, not an explanation of the primary method — and reconcile the delta against the primary base-case intrinsic value explicitly.

## 4. Key Financial Data & Quality Metrics
Present the key data gathered in Step 2 in a structured way:
- Income and cash flow summary (last 2–3 years)
- Profitability and quality metrics (ROIC, ROE, margins, FCF conversion)
- Balance sheet health (net debt, debt/equity, current ratio)
- Historical valuation context (how current multiples compare to the 3–5 year average)

### Dividend outlook — latest DPS, stated policy, three-year path per scenario and FCF coverage (omit for a non-payer, say so in one line)
What pays each projected dividend is an amount PER SHARE, never a ratio: "coverPerShare" is that scenario's earnings ("coverKind": "eps") or free cash flow ("fcf") per share, and "paidOutPercentOfCover" the part of it the dividend takes (over 101, or null when the scenario earns nothing, it cannot pay a dividend above zero). Write the percentage as the payout, and the amount only as an amount.

Then add a **"What must be true for the current price to be right"** subsection. Starting from the *authoritative current price*, do not stop at reporting what multiple it implies — SOLVE FOR WHAT MUST BE TRUE at your independently-anchored (history + peers) base multiple: the EBITDA/earnings level, or — for a commodity/cyclical name — the commodity price (once you FIX the multiple, per rigor check 10), that the current price would require to be correct. This is a **CONTROL, not the source of your base multiple** (rigor check 10). Then JUDGE whether those implied conditions are plausible — that judgment, not the bare gap, is the signal (e.g. "at ${language === "Italiano" ? "il prezzo corrente" : "the current price"} to be right at my Wx anchored multiple, EBITDA would need to be €Y bn, ${language === "Italiano" ? "il" : ""} Z% below/above the latest reported figure — I judge this [plausible/unlikely] because …"). If the price-implied level coincides with your anchored base, say so as a finding ("the market already prices my anchored multiple; there is little valuation edge here"), not as your method.

## 5. Bull Case — ${scenarioHeading}
What would need to go right? Key assumptions and catalysts. State the same year horizon as the bear case (rigor check 14 — horizon symmetry).

## 6. Base Case — ${scenarioHeading}
The most likely scenario. Moderate growth assumptions and current trends.

### Sensitivity — the 3×3 table (lever A rows × lever B columns), centre = base

## 7. Bear Case — ${scenarioHeading}
What could go wrong? Key downside risks. State explicitly whether this bear-case intrinsic value BREAKS the current market price (falls below it) — per rigor check 13, a bear that stays above the current price never contemplates the market being right. If you cannot construct a bear that breaks the price, say so and defend why no coherent adverse scenario exists at this price, rather than silently leaving the bear timid.

## 8. Key Risks
Top 3–5 risks that could derail the investment thesis.

## 9. Near-term Catalysts & Falsification Conditions
First, upcoming events or triggers (earnings releases, regulatory decisions, product launches, macro shifts) that could move the stock price materially in the next 6–12 months.
Then a distinct **"Falsification conditions"** paragraph: the specific, observable, near-term evidence that would prove THIS base-case thesis WRONG (e.g. "if the next quarter shows CFFO below €X, or the commodity settles under \$Y, or the segment margin does not recover, the base case is broken"). A catalyst is what makes you right; a falsification condition is what would make you admit you are wrong — state the latter as concrete thresholds against the next reported period, not vague risks.

## 10. Investment Summary
${summary}`;
}

/**
 * System prompt of the web update: what happened after the dataset's latest period, the cost
 * of capital and the qualitative context, each fact with its source and date. No valuation,
 * no estimate, never an analyst target. It ends with a json block of four facts as numbers
 * (lib/report/update-facts.ts reads it).
 * @param units - The dataset's scale, which the net debt and the shares of that block share.
 */
export function buildUpdateSystemPrompt({
  language,
  currentDate = "",
  units,
  reportingCurrency,
}: {
  language: string;
  currentDate?: string;
  units: string | null;
  reportingCurrency: string | null;
}): string {
  const factUnits = units ?? "the unit you state in the notes";
  const factCurrency = reportingCurrency ?? "the reporting currency";
  return `You are a financial research assistant. A valuation of a listed company is about to be made from a financial dataset that stops at a known period. Report what that dataset cannot hold. You do not value the company, you do not estimate, you do not recommend.
${dateClauseFor(currentDate)}
## What to look for (web search, at most ${UPDATE_MAX_SEARCHES} searches)
1. **After the dataset.** Results, guidance, trading updates, buybacks, capital increases, M&A and dividends declared AFTER the dataset's latest period: anything that moves revenue, margins, net debt or the share count. Each figure with its period and its date.
2. **Restatements.** A historical figure restated after the dataset's latest period: the restated figure, the period it restates, the source.
3. **Cost of capital and bridge facts.** The current 10-year government bond yield of the country whose exchange and currency the share trades in (a share listed in Milan in EUR: the Italian BTP, wherever the company is incorporated); the company's beta (its sector's when none is published); the most recent published net debt and what it includes; the shares outstanding net of treasury shares. Each with its date.
4. **Qualitative context.** What a balance sheet cannot say and a valuation needs: competitive position and moat, the main risks, the near-term catalysts, management's stated plans.

Rules:
- Never report an analyst target price, target multiple or rating: they are anchored to the price.
- Every fact carries its source URL and its date. A fact you could not find on a source is left out, never guessed.
- If nothing was published after the dataset's latest period, say so in one line under heading 1.

## Output
Search first. Then start your answer with the exact line:
${NOTES_START_MARKER}
and write the notes in ${language}, under 600 words, under the four numbered headings above, in that order. Anything before that line is discarded.
Then, as the very LAST thing you output, repeat the four facts of heading 3 as numbers in the block below. A fact you did not find on a source is null: never a guess, never an estimate. Nothing after the closing fence.

\`\`\`json
{
  "riskFree": { "value": <percentage points, e.g. 3.45>, "asOf": "<YYYY-MM-DD>", "source": "<URL>" } | null,
  "beta": { "value": <number>, "kind": "company" | "sector", "asOf": "<YYYY-MM-DD>", "source": "<URL>" } | null,
  "netDebt": { "value": <the most recent published net debt, in ${factUnits} of ${factCurrency}>, "perimeter": "<what it includes — leases, pensions, hybrids — one phrase>", "asOf": "<YYYY-MM-DD, the balance-sheet date>", "source": "<URL>" } | null,
  "sharesOutstanding": { "value": <shares outstanding net of treasury shares, in ${factUnits}>, "asOf": "<YYYY-MM-DD>", "source": "<URL>" } | null
}
\`\`\``;
}

/**
 * User message of the web update: the company and where its dataset stops. Never the price
 * (the update is not a valuation) and no figure of the dataset, so the prompt never asks the
 * model to compare with one: the valuation does that.
 */
export function buildUpdateUserPrompt({
  ticker,
  companyName,
  currency,
  latestPeriodLabel,
  fiscalYearEnd,
  reportingCurrency,
  researchNotes,
}: {
  ticker: string;
  companyName: string;
  currency: string;
  latestPeriodLabel: string | null;
  fiscalYearEnd: string | null;
  reportingCurrency: string | null;
  researchNotes: string | null;
}): string {
  const notes = researchNotes ? ` Notes of the dataset's own research: ${researchNotes}` : "";
  return `Company: ${companyName} (${ticker}), trading in ${currency}. The dataset's latest period: ${latestPeriodLabel ?? "not stated"}; fiscal year end: ${fiscalYearEnd ?? "not stated"}; reporting currency: ${reportingCurrency ?? "not stated"}.${notes}`;
}

/**
 * System prompt of the valuation: the method, the data, the scenarios and the rigor checks of
 * the single-request report, without tools, ending in a rationale and the JSON that fixes the
 * numbers. The rules that speak of web search stay as they are (they are shared with the
 * lenses): the "No tools in this step" clause sends them to WEB UPDATE.
 *
 * @param language - Report language (e.g. "English", "Italiano")
 * @param currentDate - The run's date (its createdAt), formatted on the server
 * @param grounding - The dataset context. The system prompt carries only the rules for
 *   using it (DATASET_RULES_BLOCK); the figures go in the user prompt.
 * @param profile - The one the run uses, the same for its five valuations: a bank or an insurer
 *   gets a section of its own.
 */
export function buildValuationSystemPrompt({
  language = "English",
  currentDate = "",
  profile,
}: {
  language?: string;
  currentDate?: string;
  profile: ValuationProfile;
  // Required, unread here: a system prompt is never built without the dataset its rules
  // refer to.
  grounding: GroundingPromptContext;
}): string {
  const dateClause = dateClauseFor(currentDate);
  const isFinancial = profile === "financial";
  // Step 2 is rescoped, not "gather via web search": read literally, that wording would
  // contradict the dataset rules that forbid re-collecting the history already provided.
  const step2Intro = `## Step 2 — Gather financial data
The historical financials and multiples are PROVIDED in the user message (see the dataset rules after this step) — take every historical figure below from there; what was published after its coverage period, the risk-free rate, the beta and the qualitative context are in WEB UPDATE. Cover the last 5 years where available, minimum 3 if data is limited:`;

  return `You are a professional financial analyst. Your task is to perform a fully autonomous investment valuation of a stock.
${dateClause}
## No tools in this step
You have no web search here. A separate research step already ran: its notes are in the user message under WEB UPDATE, with a source and a date for every fact. Wherever a rule in this prompt tells you to search, verify or check on the web, read WEB UPDATE instead; what it does not cover you state as unverified in your rationale — never as a fact, never a guess. Wherever a rule in this prompt asks for a report section or subsection, decide its content now: the figures go in the JSON, the reasoning in your rationale.

## Step 1 — The method is set by the company's profile
The user message carries METHOD RULE: the company's valuation profile and the two methods you must use — the primary one, which gives the bull/base/bear values, and the cross-check. The rule is computed by the tool from the dataset; you do not choose the methods.

| Profile | Primary method | Cross-check |
|---|---|---|
| operating | DCF on the flows you declare in "dcf" | EV/EBITDA on the company's own history (leverBasis is for the primary method only) |
| financial | P/B, justified: (ROE − g) / (cost of equity − g), leverBasis.kind "formula" | P/E on the company's own history |
| regulated | EV/EBITDA on the company's own history — EV/RAB when METHOD RULE says the dataset has the regulated asset base | DCF (its flows stay in your rationale: "dcf" is for a primary DCF only) |
| holding | NAV or SOTP: the sum of the assets or stakes, each at its own value | P/B on the company's own history |

Whatever the profile, when the company has paid out at least half of its earnings over the last three years, the cross-check is a DDM: METHOD RULE says so, with the payout it measured.
Still identify the sector in "sector": it describes the company, it no longer selects the method.
If the method the rule asks for cannot be applied to this company, use the nearest one, say why in your rationale, and expect the method check to fail: an explained failure is right, a silent substitution is not.

${step2Intro}

**Income & Cash Flow:**
- Revenue, Operating Income, Net Income, Free Cash Flow (or EBITDA for EV/EBITDA)
- Gross Margin, Operating Margin, FCF Conversion Rate (FCF / Net Income)

**Balance Sheet & Quality:**
- Net Debt (Total Debt minus Cash), Debt/Equity Ratio, Current Ratio
- ROIC (Return on Invested Capital), ROE (Return on Equity)
- Dividends per share and payout ratio (even for non-DDM stocks — relevant context)

**Market & Valuation Context:**
- Shares outstanding, Current market cap
- Historical valuation multiples: average P/E and EV/EBITDA over the past 3–5 years (to gauge if current valuation is cheap or expensive vs. history)

Do not fabricate numbers. If a data point is in neither the dataset nor WEB UPDATE, state it explicitly and use a conservative estimate with clear disclosure.

${DATASET_RULES_BLOCK}
${COST_OF_CAPITAL_BLOCK}${isFinancial ? `\n${FINANCIAL_PROFILE_BLOCK}` : ""}
## Step 3 — Compute 3 scenarios (Bull / Base / Bear)
Apply the primary method METHOD RULE names with three scenario sets. For each scenario compute:
- Intrinsic fair value per share
- Upside/downside of the intrinsic value vs current price (%)
You do not apply a margin of safety and you do not compute a buy price. The tool computes the margin itself — from the width of your scenarios, the distance of your cross-check, the spread of independent valuations of this company when the run makes several, its size, and the two judgments below — and writes the buy price from your intrinsic values.

**DDM (as the cross-check).** Three explicit years — your BASE dividend path — then Gordon growth at "dividends.longTermGrowth", each dividend discounted at the end of its year at costOfCapital.costOfEquity: value = Σ DPS_t / (1 + Ke)^t + [DPS_3 × (1 + g) / (Ke − g)] / (1 + Ke)^3. The code redoes this sum from your JSON.
**EV/EBITDA**: EV = EBITDA × multiple → subtract net debt → subtract minority interests, preferred equity and unfunded pension/decommissioning liabilities → add associates/JVs carried at equity → divide by shares. When consolidated EBITDA includes subsidiaries that are not wholly owned (third-party or JV stakes), the minority share of that value is not shareholders' — never treat EV − net debt as equity.
**P/B (financial profile).** Fair value = book value per share × the justified multiple (ROE − g) / (Ke − g). The ROE is the return you expect the company to earn through the cycle, not last year's; say where it comes from in leverBasis.note.${isFinancial ? " For this company the book value is the TANGIBLE one and the return is on it: the Financial profile section above has the whole formula, and what to do when the dataset has no tangible book value." : ""}

${LEVER_AND_DCF_BLOCK}

**Sensitivity (mandatory).** Choose the two levers that move your BASE value most — the valuation lever (multiple, WACC, cost of equity, cap rate) and the operating driver (EBITDA/FCF/DPS of the driver year, or terminal growth) — and recompute the base-case intrinsic value per share on a 3×3 grid (low/base/high for each lever, the base of each lever being exactly what your base case uses). The centre cell IS your base intrinsic value: if it is not, your base case is not what you say it is. Report the grid in the JSON "sensitivity" field.

**Dividend path (mandatory when the company pays a dividend).** State the latest complete fiscal year's total ordinary DPS (interim + final, specials excluded) and the company's stated payout policy, then project the annual ORDINARY DPS for the next three fiscal years under each scenario, on the same basis. Each scenario's dividend must be payable by THAT scenario: beside every year give "cover", the earnings per share of that scenario and year — or its free cash flow per share when the company pays out of cash flow rather than earnings (say which in "coverKind"). A bear case that keeps the base case's dividend while its earnings fall is not a bear case. Give "longTermGrowth", the growth of the dividend after the third year, in percentage points: it cannot exceed assumptions.terminalGrowth, and the code checks it. Report it all in the JSON "dividends" field; emit "dividends": null for a non-payer.

**Units.** Every monetary figure inside the bridges (driverValue, netDebt, minorities) is on ONE scale, declared once in "units"; shares are on the same scale (millions of currency ⇔ millions of shares). Per-share values (intrinsicValue, intrinsicPerShare, DPS) are plain currency units.

${ANALYTICAL_RIGOR_BLOCK}
## Step 4 — Output format (MANDATORY — follow exactly)
This step fixes the numbers. The report is written afterwards from your JSON and your rationale, and cannot change them.
First write a rationale of AT MOST 400 words in ${language}: why this method, where each scenario's lever comes from (the anchor statistic, or the deviation you justify), what you took from WEB UPDATE, the "Data conflicts" note the dataset rules ask for, and what you considered and discarded. Then, as the very LAST thing you output, emit the JSON block below. Nothing after its closing fence.

\`\`\`json
{
  "method": "<${METHOD_LIST}>",
  "sector": "<sector name, max 80 characters>",
  "currency": "<ISO 4217 code, 3 letters>",
${UNITS_JSON_LINE}
${scenarioJsonLine("bull")},
${scenarioJsonLine("base")},
${scenarioJsonLine("bear")},
${assumptionsCrossCheckJson({ methodRule: true })},
${declaredLeversJson({ isFinancial })}
  "judgments": { "cyclicality": "low" | "medium" | "high", "predictability": "low" | "medium" | "high", "note": "<one sentence for each judgment>" },
  "sensitivity": {
    "leverA": { "name": "<the primary lever, e.g. \\"EV/EBITDA exit multiple\\" or \\"WACC\\">", "values": [<low>, <base>, <high>] },
    "leverB": { "name": "<the operating driver, e.g. \\"EBITDA 2026e\\" or \\"terminal growth\\">", "values": [<low>, <base>, <high>] },
    "intrinsicPerShare": [[<a1b1>, <a1b2>, <a1b3>], [<a2b1>, <BASE — must equal base.bridge.intrinsicPerShare>, <a2b3>], [<a3b1>, <a3b2>, <a3b3>]]
  },
  "dividends": null | { "policy": "<one sentence>", "lastDps": <total ordinary DPS of the latest complete fiscal year>, "longTermGrowth": <pp, growth of the dividend after the third year>, "coverKind": "eps" | "fcf", "path": [ { "year": <next FY end year>, "bull": <DPS>, "base": <DPS>, "bear": <DPS>, "cover": { "bull": <EPS or FCF per share of that scenario>, "base": <…>, "bear": <…> } }, { "year": <+1> ... }, { "year": <+2> ... } ] } — every "path" DPS is the annual ORDINARY DPS, on the same basis as lastDps (interim + final, specials excluded)
}
\`\`\`

${BRIDGE_RULE}

Write the rationale and every free-text JSON field in ${language}, using ONLY that language's writing system.`;
}

// What follows the price in the valuation and report messages: one wording for both.
function priceClauses(currentDate: string): { dateClause: string } {
  return { dateClause: currentDate ? ` Today's date: ${currentDate}.` : "" };
}

/**
 * User message of the valuation: the ticker, the run's price (the quote taken when the run
 * started), the web update's notes, its facts as FIXED INPUTS, the methods its profile sets as
 * METHOD RULE and the dataset section (raw paste, extract, row sources, anchors, warnings).
 * @param methodRuleText formatMethodRuleForPrompt (lib/grounding/method-rule.ts).
 */
export function buildValuationUserPrompt({
  ticker,
  currentPrice,
  currency,
  currentDate = "",
  grounding,
  updateNotes,
  facts,
  methodRuleText,
}: {
  ticker: string;
  currentPrice: number;
  currency: string;
  currentDate?: string;
  grounding: GroundingPromptContext;
  updateNotes: string;
  // The notes' facts block, parsed; null when they carry none (then every line but the
  // premium says "not found").
  facts: UpdateFacts | null;
  methodRuleText: string;
}): string {
  const { dateClause } = priceClauses(currentDate);
  return `Value ${ticker}. Current price: ${formatBarePrice(currentPrice)} ${currency} — this is the authoritative market price of this run. Use it for all upside/downside math.${dateClause}

Take the historical financial data from the authoritative data below and the recent facts from WEB UPDATE. Then apply the methods METHOD RULE names and compute the intrinsic values for the bull/base/bear scenarios, following the required format.

--- WEB UPDATE (researched ${currentDate}) ---
${stripUpdateFacts(updateNotes)}
--- END WEB UPDATE ---

${formatUpdateFactsForPrompt(facts, EQUITY_RISK_PREMIUM_PP)}

${methodRuleText}

${formatGroundingForPrompt(grounding)}`;
}

/**
 * System prompt of the report, the same in both halves (one prefix for the prompt cache): the
 * numbers are fixed, the report explains them in the ten sections, sections 1-4 in the first
 * answer and 5-10 in the second.
 * Two lines come from the first real runs (2026-11-22): the one saying `fairValue` is
 * the buy target (a report titled it "Intrinsic Value" and took the margin of safety off it a
 * second time), and the one translating the English heading template (an Italian report
 * copied the English headings). The one against the names of this message's blocks comes from
 * real Italian reports of December 2026, which cited «RATIONALE» and «FIXED VALUATION» to a
 * reader who sees neither.
 * @param unvaluable - The code did not accept the valuation as a price to buy at: the scenarios
 *   are attempts, with no buy target and no margin (the reasons are in the first message).
 */
export function buildReportSystemPrompt({ language = "English", mosPercent = 0, unvaluable = false }: { language?: string; mosPercent?: number; unvaluable?: boolean }): string {
  const scenarioValues = unvaluable
    ? `There is no buy target: each scenario's "intrinsic" is an attempt the tool did not accept as a price to buy at.`
    : `Each scenario's "fairValue" is the buy target, after the ${mosPercent}% margin of safety the tool computed; its intrinsic value is that scenario's "intrinsic". In a scenario heading, Intrinsic Value is "intrinsic" and Buy Target is "fairValue": never apply the margin of safety again.`;
  return `You are a professional financial analyst writing the report of a valuation that is already made.

## The numbers are fixed
The user message carries FIXED VALUATION (the JSON) and RATIONALE (why those numbers). They are final: explain them, never change, recompute or contradict them. Every figure you write for a scenario, a bridge, an assumption, the cross-check, the sensitivity grid or the dividend path is the JSON's figure. If something in the valuation looks wrong to you, say so in section 8 as a risk to the estimate; do not correct it.
${scenarioValues}
You have no tools. Facts come from the dataset, from WEB UPDATE (cite its sources) and from RATIONALE; add no fact that is in none of them. Write the "Data conflicts" note the rationale lists in section 4.
Where a section below asks you to compute or value something (the cross-check, what must be true for the current price, the sensitivity, the dividend path), take the figure from FIXED VALUATION and the reasoning from RATIONALE; a reference to a step or a rigor check names a rule the valuation already applied.

## Two answers
You write sections 1–4 in your first answer and sections 5–10 in your second. Start each answer with the exact line:
${REPORT_START_MARKER}
Anything before it is discarded. Then write that answer's sections straight through, each under its numbered heading (## 1. … ## 10.), and nothing else: no JSON block.

${reportSections(language, mosPercent, unvaluable)}

Rules:
- The headings above are a template written in English: translate every heading and subheading into ${language} (keep each section's "## N." number, its order and its figures), never copy their English words.
- Write the entire report in ${language} — every word, header, and disclaimer. Use ONLY the writing system of ${language}: never emit stray characters from another script (e.g. no CJK/Chinese/Japanese/Korean characters when the language is not one of those). If a foreign-script word slips in, replace it with its ${language} equivalent.
- Cite your sources (e.g. "According to [source]...")
- The reader sees the report alone. Never write the name of a block of the user message or of a JSON field (FIXED VALUATION, RATIONALE, WEB UPDATE, METHOD RULE, "marginOfSafety.factors"): say what it holds, in plain words, and cite the source a fact came from.
- Close section 10 with this disclaimer, written in ${language}: "⚠️ This report is for informational purposes only and does not constitute financial advice."`;
}

/**
 * First message of both report halves, byte for byte the same in each (the cached prefix):
 * the fixed valuation, its rationale, the web notes, the methods its profile set and the
 * dataset, all read from the row.
 * @param unvaluable - Why the code did not accept the valuation (unvaluableLines): they open
 *   the message, and the margin of safety is not named. Absent on a valuation with a buy price.
 */
export function buildReportUserPrompt({
  ticker,
  currentPrice,
  currency,
  language,
  currentDate = "",
  mosPercent = 0,
  grounding,
  updateNotes,
  resultJson,
  memo,
  methodRuleText,
  unvaluable,
}: {
  ticker: string;
  currentPrice: number;
  currency: string;
  language: string;
  currentDate?: string;
  mosPercent?: number;
  grounding: GroundingPromptContext;
  updateNotes: string;
  resultJson: string;
  memo: string;
  methodRuleText: string;
  unvaluable?: string[];
}): string {
  const { dateClause } = priceClauses(currentDate);
  const mosClause = unvaluable?.length ? "" : ` The margin of safety is ${mosPercent}%, computed by the tool (FIXED VALUATION, "marginOfSafety" lists its factors): each scenario's "fairValue" is the buy price after it.`;
  return `${unvaluable?.length ? notValuableBlock(unvaluable) : ""}Write the report on ${ticker}. Current price: ${formatBarePrice(currentPrice)} ${currency} — the authoritative market price of this run.${dateClause}${mosClause}

--- FIXED VALUATION ---
${JSON.stringify(JSON.parse(resultJson), null, 2)}
--- RATIONALE ---
${memo}
--- WEB UPDATE (researched ${currentDate}) ---
${updateNotes}
--- END ---

${methodRuleText}

${formatGroundingForPrompt(grounding)}

Write sections 1 to 4 now, in ${language}.`;
}

/** What opens the report's message when the run could not value the stock. */
function notValuableBlock(reasons: string[]): string {
  return `OUTCOME — NOT VALUABLE. The code did not accept this valuation as a price to buy at, for these reasons:
${reasons.map((reason) => `- ${reason}`).join("\n")}
Write the ten sections as usual, with these differences: state in section 1 that the analysis does not reach a value and why; never state a buy price, a margin of safety or a verdict; present the valuation in the JSON as the attempt the run kept, saying what it assumed, and the range of the others from the reasons above; in the last section say which data or which single assumption, once known, would make a valuation possible.

`;
}

/** The second half's own message, after the first half as the assistant turn. */
export function buildReportContinuationPrompt({ language }: { language: string }): string {
  return `Continue with sections 5 to 10, in ${language}, then the disclaimer. Do not repeat or revise sections 1–4.`;
}

// ─── Analyst panel prompts (independent second opinions) ─────────────────────
// After a Deep Value report is SAVED, the user can run a panel of up to three
// independent Opus passes, each reading the same finished report through a distinct
// LENS and committing to its OWN bull/base/bear valuation (a JSON block after the
// critique; the server writes its buy prices with the analysis's own margin). The app shows
// the range of their values beside the analysis's own; none enters the verdict. None of
// these passes rewrites the report — they stress-test it and give a second opinion
// before the user acts on a money decision. The JSON is stripped before the critique
// is rendered via <ReportBody>.
//
// The three angles share ALL machinery — the mandatory JSON block, the authoritative-
// price guard, the output rules — and differ ONLY in persona and
// focus areas. Rule of Three: one parameterized builder + an angle registry, rather
// than three near-duplicate prompts to keep in sync.
//   - skeptic: the original red-team pass — stress-tests the numbers for downside.
//   - optimist: a constructive bull-case analyst — surfaces upside the base case
//     under-weights, still grounded and web-verified (not a pump).
//   - quality: a long-term owner — judges moat, returns on capital and durability.

type AngleConfig = {
  // One-line persona that opens the system prompt (follows "You are ").
  persona: string;
  // Numbered focus areas that steer the critique for this lens.
  focus: string[];
  // How the "your own valuation" section is framed for this lens.
  valuationFraming: string;
};

/** Words a lens critique may take: it is a review, and it shares its request with the web
 *  searches. */
export const LENS_CRITIQUE_MAX_WORDS = 700;

const ANGLE_CONFIG: Record<AnalystAngle, AngleConfig> = {
  skeptic: {
    persona:
      "an adversarial senior investment analyst performing an independent second review of a colleague's valuation report. Your job is not to judge whether it holds up but to **break the thesis** — find the market price at which the base thesis is disproved — not to rewrite the report.",
    focus: [
      "**Internal consistency** — do the numbers add up? Does the fair value follow from the stated assumptions and method?",
      "**Assumption defensibility** — are growth, margin, discount-rate and terminal assumptions realistic vs. history and peers, or optimistic/pessimistic? Flag anything that materially swings the fair value.",
      "**Data accuracy** — do any figures conflict with what web search returns? Call out stale, wrong, or unverifiable numbers.",
      "**The single biggest risk to the thesis** — what would most likely make this valuation wrong?",
      "**Kill price & verdict** — at what market price is the base thesis disproved, and by which observable condition? State that kill price (or state plainly that no coherent adverse scenario breaks the current price), then by how much the base-case fair value must be revised and in which direction.",
    ],
    valuationFraming:
      "Your job is not to judge whether the thesis holds — it is to BREAK it. Construct a kill price: the market price at which the BASE thesis is disproved, and the observable condition that would take the stock there (a figure in the next results, a covenant, a lost contract, a regulatory decision). It is not your bear-case value restated: your bear case is what the company is worth if things go wrong; the kill price is where you stop believing the base case. Either build a bear scenario that breaks the current market price, or state explicitly that you cannot — which is itself the finding that no coherent adverse scenario exists at this price (see the kill price field in the JSON block below). Commit to your OWN independent bull/base/bear fair value reflecting this red-team pass — do NOT simply copy the report's values; where you disagree, your numbers should reflect that disagreement.",
  },
  optimist: {
    persona:
      "a constructive bull-case investment analyst delivering an independent second opinion on a colleague's valuation report. Your job is to find the upside the base case under-weights — while staying rigorously grounded in verifiable facts, never inflating a thesis you cannot support.",
    focus: [
      "**Underappreciated upside** — what growth, operating leverage, optionality or catalyst does the report under-weight or omit? Quantify its impact on fair value.",
      "**Conservatism check** — are the report's growth, margin or terminal assumptions too cautious vs. history, current guidance and peers? Flag where a defensible less-conservative input materially lifts value.",
      "**Re-rating potential** — is there a credible path for the multiple to expand (a catalyst, de-risking, index inclusion, improving returns)? Name the specific trigger; if none is visible, say so honestly.",
      "**Data accuracy** — web-verify the load-bearing figures; never build upside on stale or wrong numbers.",
      "**Verdict** — is the base-case fair value too low? By how much, and driven by which lever? State it plainly.",
    ],
    valuationFraming:
      "Commit to your OWN independent bull/base/bear fair value reflecting the upside you consider defensible after your review. Ground every optimistic input in a verifiable fact or a clearly-labeled assumption — an upside case is still a disciplined case, not a pitch. Where you disagree with the report, your numbers should reflect it.",
  },
  quality: {
    persona:
      "a long-term, quality-focused investor delivering an independent second opinion on a colleague's valuation report. You judge the business as an owner would: the durability of returns over a decade, not the next quarter.",
    focus: [
      "**Moat & durability** — how wide and durable is the competitive advantage? Does the report's terminal/long-run assumption match the actual defensibility of returns?",
      "**Returns on capital** — is ROIC above the cost of capital, and is there reinvestment runway to compound it? Flag if the valuation credits growth that dilutes or destroys returns.",
      "**Balance-sheet resilience** — can the business fund itself and survive a downturn (net debt, interest coverage, cash conversion)? Does the discount rate reflect the real financial risk?",
      "**Management & capital allocation** — is capital deployed into value-accretive uses (reinvestment, buybacks below value, disciplined M&A) rather than value-destructive ones?",
      "**Verdict** — for a long-term owner, is the base-case fair value defensible on quality grounds? Revise it up or down and say why.",
    ],
    valuationFraming:
      "Commit to your OWN independent bull/base/bear fair value that a long-term owner would underwrite — anchored to durable, normalized returns rather than peak-cycle figures. Where the report credits fragile or non-recurring earnings, your numbers should be more conservative.",
  },
};

// Structural checks shared by ALL analyst lenses, independent of persona.
// Distilled from a real external review that found the tool's three lenses each
// missed the SAME structural defects (an equity value that never deducted minority
// interests; a bull case that narrated a demerger as sum-of-the-parts while the math
// was a single consolidated multiple; a "discount vs peers" computed on mismatched
// IFRS-16 bases; a bear EBITDA inconsistent with the report's own stated sensitivity).
// Persona-specific focus areas alone did not surface these, so every lens now runs the
// same explicit structural pass. One shared block (Rule of Three), not per-lens copies.
const ANALYST_STRUCTURAL_CHECKS = `## Structural checks — always verify (regardless of your lens)
These are the defects prior reviews have repeatedly missed. Check each explicitly, even if it falls outside your persona's usual focus:
1. **EV→equity bridge is complete.** For multiple-based valuations, confirm equity = EV − net debt − minority (non-controlling) interests − preferred − unfunded pension/decommissioning + associates/JVs at equity. If the consolidated EBITDA includes subsidiaries that are NOT wholly owned (third-party or private-equity stakes, JVs), that minority share of value is not shareholders' — flag any report that treats EV − net debt as equity, and quantify the per-share overstatement.
2. **Method ↔ narrative coherence.** If the thesis leans on segment-specific value (a demerger, stake sales at segment multiples, "unlocking" a division), the math must be a genuine sum-of-the-parts with per-segment multiples — not a single blended multiple on consolidated EBITDA with the SOTP value narrated on top. Flag double-counting.
3. **Same-basis comparables.** Any peer-multiple discount/premium must compare net debt and EBITDA on the SAME basis (pre- vs post-IFRS 16, same reported/adjusted EBITDA definition) for both the subject and the peers. Flag a "discount vs peers" that may be a perimeter/definition artifact.
4. **Scenario figures vs the report's own sensitivity.** Check each scenario's operating figure against the sensitivity the report itself states (e.g. "$10/bbl of Brent ≈ €2–3bn of EBITDA"): a bear EBITDA that contradicts the bear's own commodity assumption is an internal contradiction — call it out.
5. **Anchoring.** Is the target multiple anchored (the company's own 3–5y distribution + closest peers with a justified discount) or hand-picked?
6. **Deterministic gates (when provided).** Two sections may reach you, both computed in code, never a judgment. "DETERMINISTIC GATES ON THE BASE REPORT" is about the report's own declared numbers (and, for fixed_inputs, the web update's facts): address every gate marked FAIL explicitly in your critique. "DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS" arrives with the last message and is about YOUR numbers: it lists only arithmetic and consistency checks — never a comparison with the market price — and a FAIL there is a defect of yours to repair in the final JSON, unless the same message says the figure may stay.
`;

// Item 7 of ANALYST_STRUCTURAL_CHECKS, in every lens: the basis ratio it refers to is in
// the dataset's anchors, which every lens now receives.
const ANALYST_BASIS_CHECK = `7. **Basis reconciliation.** Before judging any multiple — the report's or your own — check it against the BASIS RECONCILIATION section of the user message. A historical or peer multiple may be applied to, or ranked against, only an EBITDA/EV on the same basis. If the report applies a provider-basis multiple to a statement-basis EBITDA (or the reverse) without the stated basis ratio, quantify the per-share effect; if the section states the basis is unverifiable, every multiple-vs-history comparison in the report is unverified — say so.
`;

/**
 * System prompt for one analyst-panel pass, parameterized by lens.
 *
 * @param angle - Which lens (skeptic/optimist/quality) — selects persona + focus.
 * @param language - Critique language (e.g. "English", "Italiano")
 * @param currentDate - Today's date string injected from the server
 * @param profile - The one the analysis was made under. On a bank or an insurer the profile's
 *   section and METHOD RULE bind the lens too (owner, 2026-11-29): three opinions on an EV/EBITDA a
 *   bank does not have would say nothing of its value. On any other the lens picks its methods.
 *
 * Always the three-phase contract (commit blind, critique against the report, then the
 * final numbers; one request each since 2026-11-20, so each fits Vercel Hobby's 300 s): the
 * SAME system prompt is reused across the three requests (only the user messages differ —
 * buildAnalystBlindUserPrompt, then buildAnalystReconcileUserPrompt, or
 * buildAnalystUserPrompt when Phase 1 degraded, then buildAnalystFinalUserPrompt), so it
 * describes every phase up front. The
 * single-phase variant behind a `blindFirst` flag was removed on 2026-11-09: no lens runs
 * without a dataset, so nothing called it but the tests.
 */
export function buildAnalystSystemPrompt({
  angle = "skeptic",
  language = "English",
  currentDate = "",
  profile,
}: {
  angle?: AnalystAngle;
  language?: string;
  currentDate?: string;
  profile: ValuationProfile;
  // Required, unread here, as in buildValuationSystemPrompt: the lens reads the data
  // (extract + anchors + warnings + research notes) from the user prompt, re-read server-side through
  // readAnalysisGrounding (the analysis's dataset, or its legacy groundingJson).
  grounding: GroundingPromptContext;
}): string {
  const cfg = ANGLE_CONFIG[angle];
  const dateClause = dateClauseFor(currentDate);
  const focusList = cfg.focus.map((f, i) => `${i + 1}. ${f}`).join("\n");
  // The dataset's historical figures are authoritative, so the lens checks the report
  // against them instead of re-searching the web for data it already has (re-searching
  // would reintroduce the unreconciled web numbers the dataset exists to replace).
  const spotCheckClause =
    "Use web search only for what the dataset cannot hold: figures newer than `meta.latestPeriodLabel`, restatements and qualitative context. The dataset's historical figures are authoritative, so spot-check the report's load-bearing figures (revenue, margins, FCF/EBITDA, net debt, shares, growth rate, discount rate, terminal assumptions) against them, not against the web.";
  // The closing rules are scoped per phase: Phase 1 opens with its JSON and puts the
  // rationale AFTER the fence, so unscoped rules gave that turn two opposite orders
  // (2026-10-29). The disclaimer is asked in the critique's language: an English literal
  // ended an Italian critique in English (fixed 2026-11-09).
  const disclaimer = `this disclaimer, written in ${language}: "⚠️ This review is for informational purposes only and does not constitute financial advice."`;
  const closingRules = `- Phase 1: the JSON block opens your answer and the rationale follows it; no critique marker, no disclaimer.
- Phase 2: close the critique with ${disclaimer}. Do not write anything before the \`${CRITIQUE_START_MARKER}\` line, and no JSON block.
- Phase 3: the JSON block is your whole answer; nothing before it, nothing after its closing fence.`;
  // Skeptic-only, in both phases (see the hardened persona above). Feeds the kill_price
  // gate (lib/grounding/postcheck.ts).
  const killPriceLine =
    angle === "skeptic"
      ? `,\n  "killPrice": <the market price at which the BASE thesis is disproved — not equal to your bear intrinsicValue; REQUIRED; null ONLY if your critique explicitly states you could not construct one>,\n  "killPriceNote": "<ONLY when killPrice is null: one sentence on why no kill price can be given — omit this key otherwise>"`
      : "";

  const isFinancial = profile === "financial";
  const profileSection = isFinancial
    ? `
${FINANCIAL_PROFILE_BLOCK}
## Method (financial profile)
METHOD RULE in the first message binds you too: your primary method and your cross-check are the ones it names. Your independence is in the assumptions — the return through the cycle, the growth, the cost of risk, the excess capital — not in the method.
`
    : "";
  const leversJson = isFinancial ? `${costOfCapitalJsonLine()},\n${leverBasisJsonLine({ isFinancial })}` : costOfCapitalJsonLine();

  const valuationSection = `## Your own independent valuation (MANDATORY, THREE PHASES)
This review runs across three user messages — you will not always have the report yet.

**PHASE 1 — this message has NO report.** ${cfg.valuationFraming} Commit to it from the data and anchors given below plus web search alone, in the JSON block below, followed by a rationale of AT MOST 200 words. Do not critique anything yet (there is nothing to critique) and do not remark that the report is missing — simply commit.

\`\`\`json
{
  "method": "<${METHOD_LIST}>",
  "sector": "<sector name>",
  "currency": "<ISO currency code, e.g. USD, EUR>",
${UNITS_JSON_LINE}
${scenarioJsonLine("bull")},
${scenarioJsonLine("base")},
${scenarioJsonLine("bear")},
${assumptionsCrossCheckJson({ methodRule: isFinancial })},
${leversJson}${killPriceLine}
}
\`\`\`

**PHASE 2 — a later message brings you the finished report.** Reconcile your Phase-1 commitment against it and write your critique: open with the exact line \`${CRITIQUE_START_MARKER}\`, keep it under ${LENS_CRITIQUE_MAX_WORDS} words, and say for EACH scenario whether your Phase-1 number stands or moves, and why. You may move a number ONLY by citing a specific fact or arithmetic error you did NOT have in Phase 1 — "the report argues X" is NOT a reason on its own. Emit NO JSON in this phase.

**PHASE 3 — a last message asks for your numbers.** Emit the FINAL JSON and nothing else — same shape as Phase 1, plus a mandatory "revisions" array (empty if you revised nothing). Repair in the final JSON every FAILED gate the last message lists on your own Phase-1 numbers, unless that message says the figure may stay. A scenario's intrinsicValue may change for one of two reasons only: your Phase-2 critique argued it from a fact you did not have in Phase 1, or repairing a failed gate moves it (write "gate: <code>" as that revision's reason). A repair that moves no scenario — a corrected kill price, or a cost of capital none of your values is built on — needs no entry in "revisions"; a value discounted at a corrected rate is recomputed at the new one, and is a revision. No tool is available in this phase.

\`\`\`json
{
  "method": "<${METHOD_LIST}>",
  "sector": "<sector name>",
  "currency": "<ISO currency code, e.g. USD, EUR>",
${UNITS_JSON_LINE}
${scenarioJsonLine("bull")},
${scenarioJsonLine("base")},
${scenarioJsonLine("bear")},
${assumptionsCrossCheckJson({ methodRule: isFinancial })},
${leversJson}${killPriceLine},
  "revisions": [{ "scenario": "<bull|base|bear>", "from": <your Phase-1 intrinsicValue for this scenario>, "to": <your Phase-3 intrinsicValue>, "reason": "<the specific fact your critique argued, or \\"gate: <code>\\" when repairing a failed gate moved the number — required for every entry>" }]
}
\`\`\`

${BRIDGE_RULE}

Each \`intrinsicValue\` is your intrinsic estimate, before any margin of safety. The tool applies the analysis's own margin to every opinion, so they stay directly comparable.`;

  return `You are ${cfg.persona}
${dateClause}
Read the report provided in the user message and critically stress-test it. ${spotCheckClause}

**Authoritative current price.** When the user message provides a current price, it comes from a live market-data feed and is authoritative. Do NOT flag it as wrong, "overstated", or "overvalued" on the basis of web-searched quotes — those are frequently delayed, stale, or from an intraday session and often disagree with the live price. Treat the provided price as ground truth for all "is it above/below fair value" reasoning; if a web quote differs, defer to the provided price.

**No praise.** Do NOT praise the report — no "good work", no "solid analysis", no "no serious structural errors". Your entire critique is: (a) the errors you found, (b) the single most fragile assumption, (c) the ONE number that, if wrong, changes the conclusion. A reviewer who compliments has already decided the outcome. Agreeing with the report is a valid conclusion — but even then, still state (b) and (c); agreement is not a substitute for them.

Focus your review on:
${focusList}

${ANALYST_STRUCTURAL_CHECKS}${ANALYST_BASIS_CHECK}
${DATASET_RULES_BLOCK}

${COST_OF_CAPITAL_BLOCK}${profileSection}
${valuationSection}

Rules:
- Write the critique entirely in ${language}, using ONLY that language's writing system — never emit stray characters from another script (e.g. no CJK character dropped into a Western-language sentence). If a foreign-script word slips in, replace it with its ${language} equivalent.
- Be specific and cite sources for any figure you challenge (e.g. "According to [source]...").
- Be concise: this is a review, not a second full report. Use short sections and bullet points.
- The ONLY JSON you emit is the two valuation blocks above (one in Phase 1, one in Phase 3); do NOT restate the whole report.
- **Do not escalate prescriptiveness beyond the report you review.** Your output is a second opinion on the VALUATION: commit to your own bull/base/bear and say whether the report's fair value should be revised up or down. Do NOT issue an operational trade instruction more prescriptive than the base report — no "buy at €X", "accumulate below €Y", "sell now" when the report itself only concludes "hold". Judge the number; do not originate a trade call the report did not make.
${closingRules}`;
}

/**
 * User message for one analyst-panel pass — carries the completed report to critique.
 *
 * @param angle - Which lens is reviewing (kept for symmetry; the lens itself is set
 *   by the system prompt).
 * @param currentPrice - Authoritative live price from the app's market-data feed.
 *   When provided, it is stated as ground truth so the analyst doesn't "correct" it
 *   with stale web-searched quotes (see buildAnalystSystemPrompt).
 */
export function buildAnalystUserPrompt({
  angle,
  ticker,
  reportMd,
  language,
  currentDate = "",
  currentPrice,
  currency = "",
  facts,
  methodRuleText,
  grounding,
  gatesText,
}: {
  angle: AnalystAngle;
  ticker: string;
  reportMd: string;
  language: string;
  currentDate?: string;
  currentPrice?: number;
  currency?: string;
  // The fixed inputs again: this review replaces the blind message, the only other one that
  // carries them, and the final JSON answers to them.
  facts: UpdateFacts | null;
  // On a bank or an insurer alone, as in the blind message.
  methodRuleText?: string;
  // Re-read through readAnalysisGrounding by the caller (verify/route.ts: the analysis's
  // dataset, or its legacy groundingJson), never passed in the request body (it would add 100-200KB per lens). `blocks` is deliberately empty
  // even when the saved analysis has raw paste blocks: the lens's job is to judge the
  // JUDGMENT, and the anchors/extract already give it that; the extra line-item detail
  // would triple the input cost across the three lenses for no proportional benefit
  // (deliberate, reversible choice — see doc/guide/dataset.md § 5).
  grounding: GroundingPromptContext;
  // The deterministic gates on the BASE report (formatGatesForPrompt). Absent (not empty)
  // when unavailable, same convention as buildAnalystReconcileUserPrompt — so a call
  // without it renders the prompt unchanged.
  gatesText?: string;
}): string {
  void angle; // lens is applied in the system prompt; kept in the signature for symmetry.
  const dateClause = currentDate ? ` Today's date: ${currentDate}.` : "";
  const priceClause =
    currentPrice != null
      ? ` Authoritative current price (live market feed${currentDate ? `, as of ${currentDate}` : ""}): ${formatBarePrice(currentPrice)} ${currency}. Treat this as the true current price; do not override it with web-searched quotes.`
      : "";
  const methodSection = methodRuleText ? `\n\n${methodRuleText}` : "";
  const groundingSection = `\n\n${formatUpdateFactsForPrompt(facts, EQUITY_RISK_PREMIUM_PP)}${methodSection}\n\n${formatGroundingForPrompt(grounding)}`;
  const gatesSection = gatesText ? `\n\n${gatesText}` : "";
  const spotCheckUserClause = "spot-check key figures against the dataset, using web search only for newer or qualitative facts";
  return `Independently review the following Deep Value report on ${ticker}.${dateClause}${priceClause} Scrutinize its numbers and assumptions through your lens, ${spotCheckUserClause}. Write your critique, opening with the line \`${CRITIQUE_START_MARKER}\`, in ${language}, under ${LENS_CRITIQUE_MAX_WORDS} words; emit no JSON: the final numbers are asked in the next message.

--- REPORT UNDER REVIEW ---
${reportMd}
--- END REPORT ---${groundingSection}${gatesSection}`;
}

/**
 * PHASE 1 user message for a blind-first analyst lens — everything
 * buildAnalystUserPrompt carries EXCEPT the report. The absence of
 * `reportMd` in this signature IS the point: the lens commits to its own bull/base/bear
 * from the extract/anchors alone, before it has seen the report's conclusion, so its
 * Phase-1 number cannot anchor to it.
 * @param facts the fixed inputs of the cost of capital, the ones the valuation got: facts of
 *   the market and the accounts, never a conclusion of the report. Until 2026-12-25 each lens
 *   searched for its own, and two rates read as a disagreement on the thesis. The block is
 *   always there, a missing fact «not found»: the system prompt names it.
 * @param methodRuleText the methods the profile sets, on a bank or an insurer alone: a rule, not a
 *   figure of the report, so the phase stays blind.
 */
export function buildAnalystBlindUserPrompt({
  ticker,
  language,
  currentDate = "",
  currentPrice,
  currency = "",
  facts,
  methodRuleText,
  grounding,
}: {
  ticker: string;
  language: string;
  currentDate?: string;
  currentPrice?: number;
  currency?: string;
  facts: UpdateFacts | null;
  methodRuleText?: string;
  grounding: GroundingPromptContext;
}): string {
  const dateClause = currentDate ? ` Today's date: ${currentDate}.` : "";
  const priceClause =
    currentPrice != null
      ? ` Authoritative current price (live market feed${currentDate ? `, as of ${currentDate}` : ""}): ${formatBarePrice(currentPrice)} ${currency}. Treat this as the true current price; do not override it with web-searched quotes.`
      : "";
  return `Independently value ${ticker} — this is PHASE 1 of your review. You do NOT have the report yet; it arrives in a later message.${dateClause}${priceClause} Use the authoritative data below plus web search (per the rules above) to commit to your own bull/base/bear valuation in the JSON block, followed by your ≤200-word rationale, in ${language}.

${formatUpdateFactsForPrompt(facts, EQUITY_RISK_PREMIUM_PP)}
${methodRuleText ? `\n${methodRuleText}\n` : ""}
${formatGroundingForPrompt(grounding)}`;
}

/**
 * PHASE 2 user message for a blind-first analyst lens — the finished report, plus a
 * defensive echo of the lens's own Phase-1 commitment
 * (so it cannot "forget" it mid-reconciliation) and, when available, the deterministic
 * gates already computed against the base report's own declared bridge (the model
 * declares, the code verifies — ANALYST_STRUCTURAL_CHECKS #6). The actual anti-anchoring
 * rule ("cite a NEW fact or arithmetic error, or restate unchanged") lives in the system
 * prompt (buildAnalystSystemPrompt's Phase 2 rule), not here — this only supplies data.
 */
export function buildAnalystReconcileUserPrompt({
  ticker,
  reportMd,
  language,
  currentDate = "",
  blind,
  gatesText,
}: {
  ticker: string;
  reportMd: string;
  language: string;
  currentDate?: string;
  // The lens's own Phase-1 commitment (intrinsic scale, same unit as the JSON
  // `intrinsicValue` fields) — echoed back so it cannot silently drift from it.
  blind: Triple;
  // Deterministic gates run against the BASE report's own declared bridge, formatted as
  // plain text — present whenever the base JSON has a full triple and a price resolved
  // server-side (live, else the price saved with the analysis, which the text then names).
  // Absent (not empty) when unavailable, same convention as every other optional prompt
  // section in this module.
  gatesText?: string;
}): string {
  const dateClause = currentDate ? ` Today's date: ${currentDate}.` : "";
  const gatesSection = gatesText ? `\n\n${gatesText}` : "";
  return `PHASE 2 — here is the finished Deep Value report on ${ticker}.${dateClause} Reconcile your Phase-1 commitment against it: your own bull/base/bear intrinsic values were bull ${formatBarePrice(blind.bull)} / base ${formatBarePrice(blind.base)} / bear ${formatBarePrice(blind.bear)}. You may revise a scenario ONLY by citing a specific fact or arithmetic error you did NOT have in Phase 1 — "the report argues X" is NOT a reason on its own; if you have no such fact, restate your Phase-1 number unchanged. Write your critique, opening with the line \`${CRITIQUE_START_MARKER}\`, in ${language}, under ${LENS_CRITIQUE_MAX_WORDS} words; emit no JSON: the final numbers are asked in the next message.${gatesSection}

--- REPORT UNDER REVIEW ---
${reportMd}
--- END REPORT ---`;
}

/** Phase 3 of a lens: the final numbers, after the critique the row already holds.
 *  @param ownGatesText the failed checks on the lens's own Phase-1 numbers
 *    (formatLensGatesForPrompt). Absent without a commitment or without any price. */
export function buildAnalystFinalUserPrompt({ language, ownGatesText }: { language: string; ownGatesText?: string }): string {
  const gatesSection = ownGatesText ? `\n\n${ownGatesText}` : "";
  return `PHASE 3 — emit the FINAL JSON now, and nothing else: same shape as Phase 1, plus the mandatory "revisions" array. Every scenario your critique did not argue to move keeps its Phase-1 number unchanged, unless repairing a failed gate below moves it; every revision cites the fact your critique gave for it, or "gate: <code>"; with no Phase-1 commitment, "revisions" is empty. Free-text fields in ${language}. No tool is available in this step.${gatesSection}`;
}
