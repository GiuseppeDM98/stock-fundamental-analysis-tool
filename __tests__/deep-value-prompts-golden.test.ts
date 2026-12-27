// Golden capture-and-diff test of the Deep Value and lens prompts on the single dataset
// path (every report and lens is built on a financial dataset since 2026-11-09). It pins
// the whole text the model reads, on one invented dataset (fixtures/dataset-fenicottero.ts).
// Since 2026-11-22 a Deep Value run is four requests: the web update (7), the valuation
// (1, 2, 9 on a regulated company that pays out most of what it earns, 10 on a bank) and the report in two
// halves (8), or (11) where the run could not value the stock.
//
// Regenerated only when a spec declares it, with `-u` and the diff read section by section
// and reported in that session's notes. Any other diff is a regression: a change to a shared
// builder that leaked into a prompt nobody meant to change.
//
// It replaced, on 2026-11-09, the golden of the prompts without a dataset (Quick mode),
// deleted with that path.
import { describe, it, expect } from "vitest";
import {
  buildUpdateSystemPrompt,
  buildUpdateUserPrompt,
  buildValuationSystemPrompt,
  buildValuationUserPrompt,
  buildReportSystemPrompt,
  buildReportUserPrompt,
  buildReportContinuationPrompt,
  buildAnalystSystemPrompt,
  buildAnalystBlindUserPrompt,
  buildAnalystReconcileUserPrompt,
  buildAnalystFinalUserPrompt,
} from "@/lib/ai/deep-value-prompts";
import { reportRequest } from "@/lib/ai/deep-value-requests";
import { formatMethodRuleForPrompt, requiredMethods } from "@/lib/grounding/method-rule";
import { buildGroundingPromptContext } from "@/lib/grounding/prompt-format";
import type { UpdateFacts } from "@/lib/report/update-facts";
import { ANALYST_ANGLES } from "@/types/analysis";
import type { GroundingBlock } from "@/types/grounding";
import { DATASET_AIRONE } from "./fixtures/dataset-airone";
import { DATASET_FENICOTTERO } from "./fixtures/dataset-fenicottero";

const CURRENT_DATE = "November 9, 2026";
const PRICE = 11.4;
const MOS = 20;

// The lenses get the extract, never the raw paste (the verify route passes no blocks).
const CONTEXT = buildGroundingPromptContext([], DATASET_FENICOTTERO, PRICE, "EUR");
// The paste block the income statement was transcribed from (its id is the rows' blockId).
const PASTE_BLOCK: GroundingBlock = {
  id: "fx-b1",
  kind: "income_statement",
  text: "Fenicottero Holding — conto economico (EUR m)\nRicavi 1.000 / 1.100 / 1.200 / 1.250\nEBITDA 200 / 220 / 240 / 250",
};
const CONTEXT_WITH_PASTE = buildGroundingPromptContext([PASTE_BLOCK], DATASET_FENICOTTERO, PRICE, "EUR");

// The methods the profile sets: this dataset pays out 36% of its earnings, under the threshold.
const METHOD_RULE = formatMethodRuleForPrompt(requiredMethods(DATASET_FENICOTTERO, "operating"));
// The same company as a regulated one that pays out 70% of its EPS in the last three years.
const REGULATED: typeof DATASET_FENICOTTERO = {
  ...DATASET_FENICOTTERO,
  meta: { ...DATASET_FENICOTTERO.meta, profile: "regulated", profileSource: "decider", profileReason: "Its tariff is set by a regulator." },
  financials: DATASET_FENICOTTERO.financials.map((row, i) => (i === 0 ? row : { ...row, dividendsPerShare: Number((row.eps! * 0.7).toFixed(3)) })),
};

// The base report's gates, as formatGatesForPrompt writes them (two lines suffice: the
// golden pins where the section lands, the gate texts are pinned by their own tests).
const GATES_TEXT =
  "--- DETERMINISTIC GATES ON THE BASE REPORT (computed in code — NOT the model's judgment) ---\n✓ scenario_order: bear 8.00 · base 10.00 · bull 12.00\n✗ bear_breaks_price: bear 12.00 · price 11.40\n--- END DETERMINISTIC GATES ---";

// The lens's own Phase-1 checks, as formatLensGatesForPrompt writes them.
const OWN_GATES_TEXT =
  "--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS (computed in code — NOT a judgment) ---\nFAIL horizon_consistent — bull 2027 · base 2026 · bear 2026\nFAIL cost_of_capital — Ke 3.45 + 0.90 × 5.50 + 0.00 = 8.40 (declared 8.90) · WACC 8.40 (declared 8.90)\n5 checks passed, 2 could not be computed.\n--- END GATES ---";

// The web update's notes and the valuation's output the later phases read (invented).
const UPDATE_NOTES =
  "## 1. After the dataset\nNothing published after FY2025.\n## 3. Cost of capital\nBTP 10Y 3.50% (https://example.com/btp, November 1, 2026)";
const FACTS: UpdateFacts = {
  riskFree: { value: 3.5, asOf: "2026-11-02", source: "https://example.com/btp" },
  beta: { value: 0.9, kind: "company", asOf: "2026-11-02", source: "https://example.com/beta" },
  netDebt: { value: 400, perimeter: "leases included", asOf: "2026-06-30", source: "https://example.com/h1" },
  sharesOutstanding: { value: 100, asOf: "2026-06-30", source: "https://example.com/h1" },
};
// As the server saves it: the declared intrinsic values, the margin it computed (15 of base, 5
// for a width of 0.6) and the buy prices written with it.
const RESULT_JSON = JSON.stringify({
  method: "EV/EBITDA",
  currency: "EUR",
  bull: { fairValue: 12, intrinsic: 15 },
  base: { fairValue: 10, intrinsic: 12.5 },
  bear: { fairValue: 6, intrinsic: 7.5 },
  marginOfSafety: { percent: 20, factors: [{ code: "base", points: 15, value: null }, { code: "scenario_width", points: 5, value: 0.6 }] },
});
const MEMO = "EV/EBITDA on the FY2025 EBITDA, anchored to the median of the dataset's multiples.";

describe("Deep Value prompts on a dataset — golden", () => {
  it("(1) valuation: system and user prompt, no paste block", () => {
    expect(buildValuationSystemPrompt({ profile: "operating", language: "Italiano", currentDate: CURRENT_DATE, grounding: CONTEXT })).toMatchSnapshot();
    expect(
      buildValuationUserPrompt({ ticker: "FNCT.MI", currentPrice: PRICE, currency: "EUR", currentDate: CURRENT_DATE, grounding: CONTEXT, updateNotes: UPDATE_NOTES, facts: FACTS, methodRuleText: METHOD_RULE })
    ).toMatchSnapshot();
  });

  it("(2) valuation: user prompt with the income-statement paste block", () => {
    expect(
      buildValuationUserPrompt({
        ticker: "FNCT.MI",
        currentPrice: PRICE,
        currency: "EUR",
        currentDate: CURRENT_DATE,
        grounding: CONTEXT_WITH_PASTE,
        updateNotes: UPDATE_NOTES,
        facts: null,
        methodRuleText: METHOD_RULE,
      })
    ).toMatchSnapshot();
  });

  it("(9) valuation: user prompt of a regulated company over the payout threshold", () => {
    const prompt = buildValuationUserPrompt({
      ticker: "FNCT.MI",
      currentPrice: PRICE,
      currency: "EUR",
      currentDate: CURRENT_DATE,
      grounding: buildGroundingPromptContext([], REGULATED, PRICE, "EUR"),
      updateNotes: UPDATE_NOTES,
      facts: FACTS,
      methodRuleText: formatMethodRuleForPrompt(requiredMethods(REGULATED, "regulated")),
    });
    expect(prompt).toContain("- Cross-check: DDM");
    expect(prompt).toMatchSnapshot();
  });

  it("(10) valuation: system and user prompt of a bank", () => {
    const grounding = buildGroundingPromptContext([], DATASET_AIRONE, 14, "EUR", [], null, "financial");
    const system = buildValuationSystemPrompt({ language: "Italiano", currentDate: CURRENT_DATE, grounding, profile: "financial" });
    expect(system).toContain("## Financial profile — a bank or an insurer (MANDATORY)");
    expect(system).toMatchSnapshot();
    const user = buildValuationUserPrompt({
      ticker: "AIRN.MI",
      currentPrice: 14,
      currency: "EUR",
      currentDate: CURRENT_DATE,
      grounding,
      updateNotes: UPDATE_NOTES,
      facts: FACTS,
      methodRuleText: formatMethodRuleForPrompt(requiredMethods(DATASET_AIRONE, "financial")),
    });
    expect(user).toContain("- Primary method: P/B\n- Cross-check: P/E — payout 40% on 3 of the last 3 fiscal years");
    expect(user).toMatchSnapshot();
  });

  it("(7) web update: system and user prompt", () => {
    expect(buildUpdateSystemPrompt({ language: "Italiano", currentDate: CURRENT_DATE, units: "millions", reportingCurrency: "EUR" })).toMatchSnapshot();
    expect(
      buildUpdateUserPrompt({
        ticker: "FNCT.MI",
        companyName: "Fenicottero Holding",
        currency: "EUR",
        latestPeriodLabel: "FY2025",
        fiscalYearEnd: "December",
        reportingCurrency: "EUR",
        researchNotes: null,
      })
    ).toMatchSnapshot();
  });

  it("(8) report: system prompt, first message and continuation", () => {
    expect(buildReportSystemPrompt({ language: "Italiano", mosPercent: MOS })).toMatchSnapshot();
    expect(
      buildReportUserPrompt({
        ticker: "FNCT.MI",
        currentPrice: PRICE,
        currency: "EUR",
        language: "Italiano",
        currentDate: CURRENT_DATE,
        mosPercent: MOS,
        grounding: CONTEXT,
        updateNotes: UPDATE_NOTES,
        resultJson: RESULT_JSON,
        memo: MEMO,
        methodRuleText: METHOD_RULE,
      })
    ).toMatchSnapshot();
    expect(buildReportContinuationPrompt({ language: "Italiano" })).toMatchSnapshot();
  });
});

describe("Deep Value report of an analysis that could not value the stock — golden", () => {
  it("(11) report: system prompt and first message, as the request builds them, with no buy price to name", () => {
    const attempt = (intrinsic: number) => ({ fairValue: intrinsic, intrinsic });
    const samples = [4, 5, 6, 7.5, 9].map((base) => ({ method: "EV/EBITDA", bear: base - 2, base, bull: base + 2 }));
    const resultJson = JSON.stringify({
      method: "EV/EBITDA",
      currency: "EUR",
      bull: attempt(8),
      base: attempt(6),
      bear: attempt(4),
      crossCheck: { method: "DCF", intrinsicPerShare: 7, reconciliation: "I flussi partono da un anno debole." },
      run: { samples, failedGates: [], profile: "operating", unvaluable: ["samples_disagree"] },
    });
    const run = { ticker: "FNCT.MI", companyName: "Fenicottero Holding", language: "Italiano", currentDate: CURRENT_DATE, currentPrice: PRICE, currency: "EUR", grounding: CONTEXT, updateNotesMd: UPDATE_NOTES, resultJson, valuationMemo: MEMO, reportMd: "## 1. Panoramica", mosPercent: 0 };
    const { system, messages } = reportRequest(run, 1);
    const user = messages[0].content;
    expect(system).toMatchSnapshot();
    expect(user).toMatchSnapshot();
    expect(user).toContain("- the run's valuations are more than 50% apart (lowest 4.00, highest 9.00)");
    // Named once, to say there is none; and no figure to take for one.
    expect(system.match(/buy target/gi)).toEqual(["buy target"]);
    expect(system).toContain("There is no buy target:");
    expect(user).not.toMatch(/buy target|fairValue|MoS/i);
    // Both halves send the same prefix.
    expect(reportRequest(run, 2).messages[0].content).toBe(user);
    expect(reportRequest(run, 2).system).toBe(system);
  });
});

describe("Analyst lens prompts on a dataset — golden", () => {
  it.each(ANALYST_ANGLES)("(3) %s system prompt, blind-first", (angle) => {
    expect(buildAnalystSystemPrompt({ profile: "operating", angle, language: "Italiano", currentDate: CURRENT_DATE, grounding: CONTEXT })).toMatchSnapshot();
  });

  it("(4) Phase 1 user prompt (no report)", () => {
    expect(
      buildAnalystBlindUserPrompt({ ticker: "FNCT.MI", language: "Italiano", currentDate: CURRENT_DATE, currentPrice: PRICE, currency: "EUR", facts: FACTS, grounding: CONTEXT })
    ).toMatchSnapshot();
  });

  it("(5) Phase 2 user prompt, with the base report's gates", () => {
    expect(
      buildAnalystReconcileUserPrompt({
        ticker: "FNCT.MI",
        reportMd: "## 1. Panoramica\nReport di prova fenicottero.",
        language: "Italiano",
        currentDate: CURRENT_DATE,
        blind: { bull: 12, base: 10, bear: 8 },
        gatesText: GATES_TEXT,
      })
    ).toMatchSnapshot();
  });

  it("(6) Phase 3 user prompt, the final numbers", () => {
    expect(buildAnalystFinalUserPrompt({ language: "Italiano", ownGatesText: OWN_GATES_TEXT })).toMatchSnapshot();
  });
});
