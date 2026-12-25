// A stock worth cents: every per-share figure the checks, the prompts and the page headers
// write under 1 keeps up to four decimals (owner, 2026-12-25). Cut to two, "bear 0.10 · price
// 0.10" passed or failed with no visible reason, and the model read 0.10 for a price of 0.102.
// From 1 up nothing changes: the prompts' golden pins that.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { PriceSummary } from "@/components/price-summary";
import type { AnalystResult } from "@/components/report/types";
import { ValuationChecksCard } from "@/components/report/valuation-checks-card";
import {
  buildAnalystBlindUserPrompt,
  buildAnalystReconcileUserPrompt,
  buildAnalystUserPrompt,
  buildReportUserPrompt,
  buildValuationUserPrompt,
} from "@/lib/ai/deep-value-prompts";
import { computeBasisReconciliation } from "@/lib/grounding/basis";
import { checkValuationBridges, type GateCode } from "@/lib/grounding/postcheck";
import { buildGroundingPromptContext } from "@/lib/grounding/prompt-format";
import { checkReconciliation } from "@/lib/grounding/reconcile";
import type { QuoteResponse } from "@/types/market";
import { DATASET_FENICOTTERO } from "./fixtures/dataset-fenicottero";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";

const PRICE = 0.102;
const bridge = (intrinsicPerShare: number) => ({ driver: "Book value", driverValue: intrinsicPerShare * 100, driverYear: 2026, multiple: 1, netDebt: 0, minorities: 0, shares: 100, intrinsicPerShare });
const scenario = (intrinsic: number, probability: number) => ({ fairValue: intrinsic, intrinsic, probability, bridge: bridge(intrinsic) });
// Invented: worth 0.0985 / 0.1125 / 0.1304, a second method at 0.1185, no margin.
const RESULT: AnalystResult = {
  method: "P/B",
  sector: "Test",
  currency: "EUR",
  units: "millions",
  bear: scenario(0.0985, 0.25),
  base: scenario(0.1125, 0.5),
  bull: scenario(0.1304, 0.25),
  crossCheck: { method: "DDM", intrinsicPerShare: 0.1185, reconciliation: "x" },
  sensitivity: {
    leverA: { name: "a", values: [1, 2, 3] },
    leverB: { name: "b", values: [1, 2, 3] },
    intrinsicPerShare: [[0.09, 0.1, 0.105], [0.1, 0.1125, 0.12], [0.11, 0.12, 0.13]],
  },
};

describe("a stock under 1 in the checks", () => {
  const detailOf = (code: GateCode, result: AnalystResult = RESULT) => checkValuationBridges(result, 0, PRICE, "EUR", null)!.gates.find((g) => g.code === code)?.detail;

  it.each<[GateCode, string]>([
    ["bear_breaks_price", "bear 0.0985 · price 0.102"],
    ["cross_check", "P/B 0.1125 · DDM 0.1185 · delta 5%"],
    ["scenario_order", "bear 0.0985 · base 0.1125 · bull 0.1304"],
    ["sensitivity_center", "centre 0.1125 · base 0.1125"],
  ])("%s reads «%s»", (code, detail) => {
    expect(detailOf(code)).toBe(detail);
  });

  it("writes the kill price the same", () => {
    expect(detailOf("kill_price", { ...RESULT, killPrice: 0.0725 })).toBe("0.0725");
  });

  it("writes the dividend and the earnings per share the same", () => {
    const rows = [2023, 2024, 2025].map((fiscalYear) => makeFinancialsRow({ fiscalYear, freeCashFlow: 10, sharesDiluted: 1000, eps: 0.02, netIncome: 12.5 }));
    const dataset = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: rows });
    const year = (dps: number) => ({ year: 2026, bear: dps, base: dps, bull: dps });
    const paying = { ...RESULT, dividends: { lastDps: 0.0035, policy: "x", path: [year(0.0042), year(0.0042), year(0.0042)] } } as AnalystResult;
    const check = checkValuationBridges(paying, 0, PRICE, "EUR", dataset)!;
    expect(check.gates.find((g) => g.code === "dividend_coverage")?.detail).toBe("DPS 0.0042 × shares 1000 = 4 · mean FCF(3y) 10 · ratio 0.42");
    expect(checkReconciliation(dataset, computeBasisReconciliation(dataset)).find((w) => w.code === "eps_mismatch")?.detail).toBe("0.02 vs 0.0125");
  });

  it("and so do the card's own lines", () => {
    render(<ValuationChecksCard result={RESULT} extract={null} mosPercent={0} currentPrice={PRICE} currency="EUR" priceSource="live" />);
    // 0.25 × 0.0985 + 0.5 × 0.1125 + 0.25 × 0.1304 = 0.113475, with no margin the buy target too.
    expect(screen.getByText(/checks against the live price · 0\.102 EUR/)).toBeInTheDocument();
    expect(screen.getByText(/Intrinsic 0\.1135 · Buy target 0\.1135/)).toBeInTheDocument();
  });
});

describe("a stock under 1 in the prompts", () => {
  const grounding = buildGroundingPromptContext([], DATASET_FENICOTTERO, PRICE, "EUR");
  const common = { ticker: "PENY", currentPrice: PRICE, currency: "EUR", currentDate: "December 25, 2026", grounding };
  const report = "## 1. Overview\nInvented.";

  it("the valuation grid", () => {
    const diluted = { ...DATASET_FENICOTTERO, financials: DATASET_FENICOTTERO.financials.map((row) => ({ ...row, sharesDiluted: 10_000 })) };
    const prompt = buildValuationUserPrompt({ ...common, grounding: buildGroundingPromptContext([], diluted, PRICE, "EUR"), updateNotes: "", facts: null, methodRuleText: "" });
    // 6.75 × EBITDA 250 − net debt 220 − minorities 20 = 1447.5, over 10,000 shares.
    expect(prompt).toContain("Last FY (2025) [trailing]: 0.1354 | 0.1448 | 0.1541");
  });

  it.each<[string, () => string, string]>([
    ["valuation", () => buildValuationUserPrompt({ ...common, updateNotes: "", facts: null, methodRuleText: "" }), "Current price: 0.102 EUR"],
    ["report", () => buildReportUserPrompt({ ...common, language: "English", mosPercent: 20, updateNotes: "", resultJson: "{}", memo: "", methodRuleText: "" }), "Current price: 0.102 EUR"],
    ["lens, single pass", () => buildAnalystUserPrompt({ facts: null, ...common, angle: "skeptic", language: "English", reportMd: report }), "0.102 EUR. Treat this as the true current price"],
    ["lens, blind", () => buildAnalystBlindUserPrompt({ facts: null, ...common, language: "English" }), "0.102 EUR. Treat this as the true current price"],
    [
      "lens, reconciliation",
      () => buildAnalystReconcileUserPrompt({ ticker: "PENY", language: "English", currentDate: "December 25, 2026", reportMd: report, blind: { bull: 0.1304, base: 0.1125, bear: 0.0985 } }),
      "bull 0.1304 / base 0.1125 / bear 0.0985",
    ],
  ])("%s", (_name, build, text) => {
    expect(build()).toContain(text);
  });
});

describe("the header of /analyze", () => {
  const quote = (regularMarketPrice: number, currency = "EUR") => ({ ticker: "PENY", shortName: "Penny Test Co", exchange: "E2E", currency, regularMarketPrice, marketCap: null }) as unknown as QuoteResponse;

  it.each([[0.102, "EUR", "€0.102"], [0.1, "EUR", "€0.10"], [11.4, "EUR", "€11.40"], [150, "JPY", "¥150"]])("%d %s reads %s", (price, currency, text) => {
    render(<PriceSummary quote={quote(price, currency)} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
