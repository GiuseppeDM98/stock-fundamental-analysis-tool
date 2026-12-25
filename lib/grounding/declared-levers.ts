// The gates on what the model declares about its own levers (2026-12-24): the cost of capital
// piece by piece, where the multiple comes from, and the flows of a DCF. Each one redoes the
// sum from the declared pieces, or compares a piece with the web update's facts. Before, the
// JSON carried only the results (a WACC, a multiple, an enterprise value), and two runs that
// differed could not say which piece had moved.
// Pure. lib/grounding/postcheck.ts reads the arguments from the result and orders the gates.
import { formatBarePrice } from "@/lib/format";
import type { CostOfCapital, DcfDeclaration, DcfScenario, LeverBasis, ValuationBridge } from "@/components/report/types";
import type { Gate } from "@/lib/grounding/postcheck";
import type { UpdateFacts } from "@/lib/report/update-facts";
import { EQUITY_RISK_PREMIUM_PP, isPlausibleBeta, PLAUSIBLE_BETA } from "@/lib/ai/valuation-constants";

const RATE_TOLERANCE_PP = 0.05;      // half of the first decimal: a rate rounded to one passes
const BETA_TOLERANCE = 0.10;         // the owner's threshold for a beta other than the research step's (2026-11-29)
const FORMULA_TOLERANCE = 0.02;      // the justified P/B, from inputs written rounded
const DCF_TOLERANCE = 0.02;          // flows are written rounded
const MULTIPLE_ROUNDING = 0.05;      // half of the one decimal a multiple is often written with
const CENT_ROUNDING = 0.005;         // half a cent: the most a per-share value may be rounded by
const EV_IS_DRIVER_TOLERANCE = 0.01; // the ARITHMETIC_TOLERANCE of the bridges
const ANCHOR_PRINT_TOLERANCE = 0.05; // half of the one decimal the prompt prints an anchor with
const LEVERS_CONTRACT = 2;           // the first contract that asks for these declarations
// A decimal difference that equals a tolerance must pass: 1.10 − 1.00 is 0.10000000000000009.
const FLOAT_SLACK = 1e-9;
// The sanitizer drops a malformed declaration whole, so the gate cannot tell the two apart.
const NOT_DECLARED = "not declared, or malformed";
const BEFORE_THIS_CHECK = "saved before this check";

/** One printed statistic of a multiple: the raw provider series, or the same-basis one. */
export type AnchorStat = { name: string; value: number };

const num = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const within = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance + FLOAT_SLACK;
const rel = (a: number, b: number) => Math.abs(a - b) / (Math.abs(b) || 1);
/** A missing declaration is a failure from the contract that asks for it, and only
 *  unavailable on a result saved before it. */
const missing = (code: Gate["code"], contract: number): Gate =>
  contract >= LEVERS_CONTRACT
    ? { code, status: "fail", detail: NOT_DECLARED }
    : { code, status: "unavailable", detail: BEFORE_THIS_CHECK };

/** A dataset in billions declares values of a few units: two decimals there, none above. */
const amount = (v: number) => v.toFixed(Math.abs(v) < 100 ? 2 : 0);

export type DcfRecompute =
  | { ok: true; enterpriseValue: number; terminalShare: number }
  | { ok: false; reason: "rate_le_growth" | "non_positive" };

/** The declared flows, summed by the prompt's convention. */
export function recomputeDcf(s: DcfScenario): DcfRecompute {
  const r = s.discountRate / 100;
  const g = s.terminalGrowth / 100;
  const n = s.flows.length;
  if (r <= g || r <= -1) return { ok: false, reason: "rate_le_growth" };
  const explicit = s.flows.reduce((sum, f, i) => sum + f / (1 + r) ** (i + 1), 0);
  const terminal = (s.flows[n - 1] * (1 + g)) / (r - g) / (1 + r) ** n;
  const enterpriseValue = explicit + terminal;
  return enterpriseValue > 0
    ? { ok: true, enterpriseValue, terminalShare: terminal / enterpriseValue }
    : { ok: false, reason: "non_positive" };
}

/** At least two decimals (or `atLeast`), up to four when the figure has them: a beta of 0.6643 printed as
 *  0.66 shows a sum that does not add up beside a green tick. */
function exact(value: number, atLeast = 2): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: atLeast, maximumFractionDigits: 4, useGrouping: false });
}

export function checkCostOfCapital(c: CostOfCapital | undefined, assumedWacc: number | null | undefined, contract: number): Gate {
  const code = "cost_of_capital" as const;
  if (!c) return missing(code, contract);
  const { riskFree, equityRiskPremium, beta, extraPremium, costOfEquity, debtWeight, wacc } = c;
  // assumptions.wacc included: the prompt makes it the declared WACC, and an empty field a
  // failed check.
  if (!num(riskFree) || !num(equityRiskPremium) || !num(beta) || !num(extraPremium) || !num(costOfEquity) || !num(debtWeight) || !num(wacc) || !num(assumedWacc)) {
    const pieces = { "risk-free": riskFree, premium: equityRiskPremium, beta, "extra premium": extraPremium, "cost of equity": costOfEquity, "debt weight": debtWeight, WACC: wacc, "assumptions.wacc": assumedWacc };
    const absent = Object.entries(pieces).filter(([, value]) => !num(value)).map(([name]) => name);
    return { code, status: "fail", detail: `missing: ${absent.join(", ")}` };
  }
  // 0.0845 for 8.45: every difference below would then sit inside the tolerance.
  if (costOfEquity < 1 || wacc < 1) return { code, status: "fail", detail: "rates written as fractions, not percentage points" };
  const ke = riskFree + beta * equityRiskPremium + extraPremium;
  const w = debtWeight / 100;
  // With debt in the structure both the cost of debt and the tax rate are needed: a missing
  // one must not be read as zero.
  if (w > 0 && (!num(c.costOfDebt) || !num(c.taxRate))) {
    return { code, status: "fail", detail: "cost of debt or tax rate missing" };
  }
  const kd = c.costOfDebt ?? 0;
  const tax = (c.taxRate ?? 0) / 100;
  // From the DECLARED cost of equity, which the line above has just checked: starting from the
  // recomputed one would add its rounding to the WACC's own and fail a sum that is right.
  const recomputedWacc = costOfEquity * (1 - w) + kd * (1 - tax) * w;
  const ok =
    extraPremium >= 0 &&
    // Below zero (a net cash written as a weight) the sum would lift the WACC above the Ke.
    debtWeight >= 0 &&
    within(ke, costOfEquity, RATE_TOLERANCE_PP) &&
    within(recomputedWacc, wacc, RATE_TOLERANCE_PP) &&
    within(assumedWacc, wacc, RATE_TOLERANCE_PP);
  // With debt, the pieces too: the reader can then redo the sum from the line alone.
  const debtShare = w > 0 ? `${exact(costOfEquity)} × ${exact(100 - debtWeight, 0)}% + ${exact(kd)} × (1 − ${exact(tax * 100, 0)}%) × ${exact(debtWeight, 0)}% = ` : "";
  const detail = `Ke ${exact(riskFree)} + ${exact(beta)} × ${exact(equityRiskPremium)} + ${exact(extraPremium)} = ${ke.toFixed(2)} (declared ${exact(costOfEquity)}) · WACC ${debtShare}${recomputedWacc.toFixed(2)} (declared ${wacc.toFixed(2)}, used ${assumedWacc.toFixed(2)})`;
  return { code, status: ok ? "pass" : "fail", detail };
}

export function checkFixedInputs(
  c: CostOfCapital | undefined,
  facts: UpdateFacts | null | undefined,
  // netDebt null: an equity bridge, whose net debt is 0 by rule and says nothing.
  baseBridge: { netDebt: number | null; shares: number } | undefined,
  contract: number
): Gate {
  const code = "fixed_inputs" as const;
  if (contract < LEVERS_CONTRACT) return { code, status: "unavailable", detail: BEFORE_THIS_CHECK };
  if (!c) return { code, status: "fail", detail: NOT_DECLARED };
  const parts: string[] = [];
  let ok = true;
  if (num(c.equityRiskPremium)) {
    const same = within(c.equityRiskPremium, EQUITY_RISK_PREMIUM_PP, 0.01);
    ok &&= same;
    parts.push(`premium ${c.equityRiskPremium.toFixed(2)} vs ${EQUITY_RISK_PREMIUM_PP.toFixed(2)} (fixed)`);
  } else ok = false;
  // A run of this contract whose notes lost the block: the premium is still checked, the
  // rest cannot be, and the gate says so instead of passing.
  if (!facts) return { code, status: "fail", detail: [...parts, "no facts block in the web update"].join(" · ") };
  // A fact the research did not find leaves its input unchecked: the gate names it and reads
  // unavailable, never a pass on the premium alone. A fact with no declared input is a fail.
  let unchecked = false;
  const compare = (label: string, declared: number | null, found: number | undefined, tolerance: number) => {
    if (found === undefined) {
      unchecked = true;
      parts.push(`${label} not found by the web update`);
      return;
    }
    ok &&= num(declared) && within(declared, found, tolerance);
    parts.push(`${label} ${num(declared) ? exact(declared) : "n/a"} vs ${exact(found)}`);
  };
  compare("risk-free", c.riskFree, facts.riskFree?.value, RATE_TOLERANCE_PP);
  // A beta outside the plausible range is never a match, found or not; one found there is no
  // fixed input, so the valuation's own cannot be compared with it: unavailable, not failed.
  const range = `${PLAUSIBLE_BETA.min}–${PLAUSIBLE_BETA.max}`;
  if (num(c.beta) && !isPlausibleBeta(c.beta)) {
    ok = false;
    parts.push(`beta ${exact(c.beta)} outside the plausible range ${range}`);
  } else if (num(c.beta) && facts.beta && !isPlausibleBeta(facts.beta.value)) {
    unchecked = true;
    parts.push(`beta ${exact(c.beta)} its own: the ${exact(facts.beta.value)} found is outside the plausible range ${range}`);
  } else compare("beta", c.beta, facts.beta?.value, BETA_TOLERANCE);
  // Shown, never judged: a scenario may project both to its driver year. A fact the research
  // did not find is named, or its absence would read as a match. The line says «not judged»:
  // under a tick, a net debt 739% away reads as a check that did not look (a perimeter apart).
  const distances: string[] = [];
  const distance = (label: string, used: number, found: number | undefined) => {
    if (found === undefined) parts.push(`${label} not found by the web update`);
    else if (found !== 0) distances.push(`${label} ${(rel(used, found) * 100).toFixed(1)}%`);
  };
  if (baseBridge && num(baseBridge.netDebt)) distance("net debt", baseBridge.netDebt, facts.netDebt?.value);
  if (baseBridge) distance("shares", baseBridge.shares, facts.sharesOutstanding?.value);
  if (distances.length > 0) parts.push(`not judged, distance from the latest published: ${distances.join(", ")}`);
  return { code, status: !ok ? "fail" : unchecked ? "unavailable" : "pass", detail: parts.join(" · ") };
}

export function checkLeverBasis(
  basis: LeverBasis | undefined,
  baseMultiple: number | undefined,         // undefined: the method applies none; NaN: it does, and the bridge has none
  anchors: AnchorStat[] | null,             // the printed statistics of the method's own multiple
  isPriceToBook: boolean,                   // methodFamily(result.method) === "pb"
  costOfEquity: number | null | undefined,
  contract: number
): Gate {
  const code = "lever_basis" as const;
  if (baseMultiple === undefined) return { code, status: "unavailable", detail: "the method applies no multiple" };
  if (!num(baseMultiple)) return contract < LEVERS_CONTRACT ? missing(code, contract) : { code, status: "fail", detail: "no base bridge, or no multiple on it" };
  if (!basis) return missing(code, contract);
  if (basis.kind === "peers" || basis.kind === "judgment") {
    return { code, status: "unavailable", detail: `${basis.kind}: not recomputable · applied ${baseMultiple.toFixed(2)}x` };
  }
  if (basis.kind === "formula") {
    if (!isPriceToBook) return { code, status: "unavailable", detail: "formula: only P/B is recomputable" };
    if (!num(basis.roe) || !num(basis.growth) || !num(costOfEquity)) return { code, status: "fail", detail: "formula: roe, growth or cost of equity missing" };
    if (costOfEquity <= basis.growth) return { code, status: "fail", detail: `cost of equity ${costOfEquity.toFixed(2)} ≤ growth ${basis.growth.toFixed(2)}` };
    const justified = (basis.roe - basis.growth) / (costOfEquity - basis.growth);
    // Relative, or within its rounding when the multiple is written to one decimal: 2% of a
    // P/B of 0.9 is less than that. A second decimal says it was not rounded there.
    const oneDecimal = within(baseMultiple, Number(baseMultiple.toFixed(1)), 0);
    const matches = rel(baseMultiple, justified) <= FORMULA_TOLERANCE || (oneDecimal && within(baseMultiple, justified, MULTIPLE_ROUNDING));
    return { code, status: matches ? "pass" : "fail", detail: `(${exact(basis.roe, 1)} − ${exact(basis.growth, 1)}) / (${exact(costOfEquity)} − ${exact(basis.growth, 1)}) = ${justified.toFixed(2)}x · applied ${baseMultiple.toFixed(2)}x` };
  }
  // history
  if (!anchors || anchors.length === 0) return { code, status: "unavailable", detail: "no history of this multiple in the dataset" };
  if (!num(basis.anchorValue)) return { code, status: "fail", detail: "history: no anchor value" };
  if (basis.anchorValue <= 0) return { code, status: "fail", detail: "history: anchor not positive" };
  // The model quotes the statistic as the prompt prints it, to one decimal, so the band is
  // absolute (3% of a P/B of 0.85 is less than its rounding) and measured from the value
  // itself: toFixed prints 0.85 as 0.8, and a reader who rounds it writes 0.9.
  const { anchorValue } = basis;
  const hit = anchors.find((s) => within(anchorValue, s.value, ANCHOR_PRINT_TOLERANCE));
  const distance = `applied ${baseMultiple.toFixed(2)}x, ${((baseMultiple / basis.anchorValue - 1) * 100).toFixed(1)}% from the anchor`;
  return hit
    ? { code, status: "pass", detail: `anchor ${exact(basis.anchorValue, 1)}x = ${hit.name} of own history · ${distance}` }
    : { code, status: "fail", detail: `anchor ${exact(basis.anchorValue, 1)}x matches no anchor of own history · ${distance}` };
}

const bridgePerShare = (bridge: ValuationBridge): number =>
  bridge.shares === 0 ? NaN : (bridge.driverValue - bridge.netDebt - bridge.minorities) / bridge.shares;

/** Half of the last decimal a figure was written with (JSON drops a trailing zero: 0.10 is 0.1). */
const halfLastDecimal = (v: number) => 0.5 / 10 ** (String(v).split(".")[1]?.length ?? 0);

/** How far apart rounding alone can put a declared value per share and its bridge: the value's
 *  own, plus that of the bridge's figures over the shares (a zero is exact), half a cent at most.
 *  Half a cent for all would let 0.1125 stand on a bridge worth 0.1080; the value's own alone
 *  would fail 0.1088 on a bridge written in whole millions. */
function roundingSlack({ driverValue, netDebt, minorities, shares, intrinsicPerShare }: ValuationBridge): number {
  const equity = [driverValue, netDebt, minorities].reduce((sum, v) => sum + (v === 0 ? 0 : halfLastDecimal(v)), 0);
  const fromBridge = (equity + Math.abs(intrinsicPerShare) * halfLastDecimal(shares)) / Math.abs(shares);
  return Math.min(CENT_ROUNDING, halfLastDecimal(intrinsicPerShare) + fromBridge);
}

/** The value per share follows from the bridge (a DCF declares no multiple, so no other check
 *  redoes that step). It may be written rounded, and is worth no less than nothing: a
 *  wiped-out bear says 0. "rounded" is a match only rounding explains: the line shows it. */
function perShareMatch(bridge: ValuationBridge): "exact" | "rounded" | "off" {
  const perShare = bridgePerShare(bridge);
  const declared = bridge.intrinsicPerShare;
  if (perShare < 0 && declared === 0) return "exact";
  if (declared !== 0 && rel(perShare, declared) <= EV_IS_DRIVER_TOLERANCE) return "exact";
  return within(perShare, declared, roundingSlack(bridge)) ? "rounded" : "off";
}

/** What a scenario's bridge must say after its flows were summed: null when it agrees. The
 *  driver is the declared sum, and an equity value has no debt to take. */
function bridgeDefect(flowKind: DcfDeclaration["flowKind"], enterpriseValue: number, bridge: ValuationBridge | undefined): string | null {
  if (!bridge) return " · no bridge";
  if (rel(bridge.driverValue, enterpriseValue) > EV_IS_DRIVER_TOLERANCE) return " ≠ bridge";
  if (flowKind === "FCFE" && (bridge.netDebt !== 0 || bridge.minorities !== 0)) return " · debt taken off an equity value";
  return null;
}

export function checkDcfRecompute(
  dcf: DcfDeclaration | undefined,
  isDcfMethod: boolean,
  bridges: { bull?: ValuationBridge; base?: ValuationBridge; bear?: ValuationBridge },
  assumedWacc: number | null | undefined,
  contract: number,
  // False: the statements are in one currency and the value per share in another, so a bridge
  // left in the first misses it by the exchange rate, which nobody declares.
  sameCurrencies = true
): Gate {
  const code = "dcf_recompute" as const;
  if (!dcf) return isDcfMethod ? missing(code, contract) : { code, status: "unavailable", detail: "not a DCF" };
  if (!isDcfMethod) return { code, status: "fail", detail: "dcf declared on a non-DCF method" };
  const parts: string[] = [];
  let ok = true;
  let unchecked = false;
  for (const name of ["bear", "base", "bull"] as const) {
    const s = dcf[name];
    const re = recomputeDcf(s);
    if (!re.ok) {
      ok = false;
      parts.push(`${name}: ${re.reason === "rate_le_growth" ? "rate ≤ growth" : "value not positive"}`);
      continue;
    }
    const sumOk = rel(re.enterpriseValue, s.enterpriseValue) <= DCF_TOLERANCE;
    const bridge = bridges[name];
    let defect = bridgeDefect(dcf.flowKind, s.enterpriseValue, bridge);
    let rounded = "";
    const match = defect === null && bridge ? perShareMatch(bridge) : "exact";
    if (bridge && match !== "exact") {
      const perShare = ` · per share ${formatBarePrice(bridge.intrinsicPerShare)} vs ${formatBarePrice(bridgePerShare(bridge))} from the bridge`;
      if (match === "rounded") rounded = `${perShare}, within rounding`;
      else if (sameCurrencies || bridge.shares === 0) defect = perShare;
      else unchecked = true;
    }
    ok &&= sumOk && defect === null;
    parts.push(`${name} ${amount(s.enterpriseValue)} vs ${amount(re.enterpriseValue)} recomputed${defect ?? rounded} · terminal ${(re.terminalShare * 100).toFixed(0)}%`);
  }
  if (num(assumedWacc) && !within(dcf.base.discountRate, assumedWacc, RATE_TOLERANCE_PP)) {
    ok = false;
    parts.push(`base rate ${dcf.base.discountRate.toFixed(2)} ≠ wacc ${assumedWacc.toFixed(2)}`);
  }
  if (unchecked) parts.push("per share not checked: two currencies, or an unknown one");
  return { code, status: !ok ? "fail" : unchecked ? "unavailable" : "pass", detail: parts.join(" · ") };
}
