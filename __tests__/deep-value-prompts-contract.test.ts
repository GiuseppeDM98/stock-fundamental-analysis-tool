import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildAnalystBlindUserPrompt,
  buildAnalystFinalUserPrompt,
  buildAnalystReconcileUserPrompt,
  buildAnalystSystemPrompt,
  buildAnalystUserPrompt,
  buildReportContinuationPrompt,
  buildReportSystemPrompt,
  buildReportUserPrompt,
  buildUpdateSystemPrompt,
  buildUpdateUserPrompt,
  buildValuationSystemPrompt,
  buildValuationUserPrompt,
  UPDATE_MAX_SEARCHES,
} from "@/lib/ai/deep-value-prompts";
import { CRITIQUE_START_MARKER, NOTES_START_MARKER, REPORT_START_MARKER } from "@/lib/report/parse-deep-value-json";
import { buildGroundingPromptContext } from "@/lib/grounding/prompt-format";
import { EQUITY_RISK_PREMIUM_PP } from "@/lib/ai/valuation-constants";
import { parseUpdateFacts } from "@/lib/report/update-facts";
import { makeExtract, makeFinancialsRow, makeMeta } from "./grounding-test-helpers";

// The output contract the routes and the parser rely on: the web notes after their sentinel
// line, the valuation's JSON block last, the report after its sentinel line with no JSON. A wording change that drops one of these breaks
// the stream gate or the parser silently, so each is pinned here by content (the golden
// snapshot pins the whole text, but a regenerated snapshot would not notice).

const METHODS = "DCF|DDM|EV/EBITDA|P/E|P/B|SOTP|EV/RAB|NAV|Residual Income";

// Invented, round figures: every builder takes a dataset since 2026-11-09.
const GROUNDING = buildGroundingPromptContext(
  [],
  makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
    financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: 1000, netDebt: 500, sharesDiluted: 100 })],
  }),
  10,
  "EUR"
);

const METHOD_RULE = "METHOD RULE (computed by the tool from the dataset)\n- Profile: operating\n- Primary method: DCF\n- Cross-check: EV/EBITDA — payout 37% on 3 of the last 3 fiscal years, under the 50% threshold";

// Invented, round figures for the phases after the web update.
const RESULT_JSON = JSON.stringify({ method: "EV/EBITDA", currency: "EUR", bull: { fairValue: 12 }, base: { fairValue: 10 }, bear: { fairValue: 8 } });
const REPORT_HEADINGS = [
  "## 1. Company Overview",
  "## 2. Competitive Moat Analysis",
  "## 3. Valuation Method",
  "## 4. Key Financial Data & Quality Metrics",
  "## 5. Bull Case",
  "## 6. Base Case",
  "## 7. Bear Case",
  "## 8. Key Risks",
  "## 9. Near-term Catalysts & Falsification Conditions",
  "## 10. Investment Summary",
];

describe("Deep Value valuation prompt — no tools, a rationale, the JSON last", () => {
  const valuation = buildValuationSystemPrompt({ profile: "operating", language: "English", currentDate: "October 11, 2026", grounding: GROUNDING });

  it("has no tools and sends every search rule to WEB UPDATE", () => {
    expect(valuation).toContain("## No tools in this step");
    expect(valuation).toContain("Wherever a rule in this prompt tells you to search, verify or check on the web, read WEB UPDATE instead");
    expect(valuation).not.toContain("web search to identify");
    expect(valuation).not.toContain("After that line do not call any tool");
  });

  it("asks for a rationale under the word cap, then the JSON block as the very last thing", () => {
    expect(valuation).toContain("First write a rationale of AT MOST 400 words in English");
    expect(valuation).toContain("as the very LAST thing you output, emit the JSON block below. Nothing after its closing fence.");
    expect(valuation).toContain("Write the rationale and every free-text JSON field in English");
  });

  it("writes none of the report's sections", () => {
    for (const heading of REPORT_HEADINGS) expect(valuation).not.toContain(heading);
    expect(valuation).not.toContain(REPORT_START_MARKER);
  });

  it("declares units, sensitivity and dividends in the JSON template", () => {
    expect(valuation).toContain('"units": "<billions|millions|thousands|units');
    expect(valuation).toContain('"sensitivity": {');
    expect(valuation).toContain('"leverA": {');
    expect(valuation).toContain('"leverB": {');
    expect(valuation).toContain("<BASE — must equal base.bridge.intrinsicPerShare>");
    expect(valuation).toContain('"dividends": null | {');
    expect(valuation).toContain("**Sensitivity (mandatory).**");
    expect(valuation).toContain("**Dividend path (mandatory when the company pays a dividend).**");
    expect(valuation).toContain("19. **Sensitivity honesty.**");
  });

  it("puts the dividend path on the same ordinary-DPS basis as lastDps, in the sentence and the template", () => {
    expect(valuation).toContain(
      "then project the annual ORDINARY DPS for the next three fiscal years under each scenario, on the same basis."
    );
    expect(valuation).toContain('every "path" DPS is the annual ORDINARY DPS, on the same basis as lastDps (interim + final, specials excluded)');
  });

  it("asks for a bridge in the dataset's unit, with the bridge rule and percentage-point assumptions", () => {
    expect(valuation).toContain("\"driverValue\": <driver's numeric value, SAME unit as the dataset's meta.units>");
    expect(valuation).not.toContain('in the unit you declare in "units"');
    expect(valuation).toContain("**Bridge rule.**");
    expect(valuation).toContain("Equity-value methods (P/E, P/B, Residual Income, DDM, DCF on FCFE)");
    expect(valuation).toContain("Never subtract net debt from a value that is already equity.");
    expect(valuation).toContain('"wacc": <percentage points, e.g. 8.5 — or null>');
    expect(valuation).not.toContain("<% or null>");
    // bull, base, bear and the cross-check each carry one bridge.
    expect(valuation.split('"bridge": {')).toHaveLength(5);
  });

  it("pins the rest of the template: cross-check, sector, currency and units", () => {
    expect(valuation).toContain('"crossCheck": {');
    expect(valuation).toContain('"sector": "<sector name, max 80 characters>"');
    expect(valuation).toContain('"currency": "<ISO 4217 code, 3 letters>"');
    expect(valuation).toContain("**Units.** Every monetary figure inside the bridges");
  });

  it("sets the methods by the profile and leaves none to choose", () => {
    expect(valuation).toContain(`"method": "<${METHODS}>"`);
    expect(valuation).toContain("## Step 1 — The method is set by the company's profile");
    for (const row of ["| operating | DCF", "| financial | P/B, justified", "| regulated | EV/EBITDA", "| holding | NAV or SOTP"]) expect(valuation).toContain(row);
    expect(valuation).toContain('"method": "<the cross-check METHOD RULE names>"');
    expect(valuation).toContain("cross-checked with the cross-check METHOD RULE names");
    const user = buildValuationUserPrompt({ ticker: "T", currentPrice: 10, currency: "EUR", grounding: GROUNDING, updateNotes: "", facts: null, methodRuleText: METHOD_RULE });
    expect(user).toContain(`\n\n${METHOD_RULE}\n\n`);
    expect(user).toContain("Then apply the methods METHOD RULE names");
    for (const text of [valuation, user]) {
      expect(text).not.toMatch(/choose the (appropriate )?valuation method/i);
      expect(text).not.toContain("Pick the method");
      expect(text).not.toContain("a SECOND method, structurally different");
    }
  });

  it("tells the report that a cover is an amount per share, beside the part of it paid out", () => {
    const system = buildReportSystemPrompt({ language: "English", part: "first" } as never);
    expect(system).toContain('What pays each projected dividend is an amount PER SHARE, never a ratio: "coverPerShare"');
    expect(system).toContain('"paidOutPercentOfCover" the part of it the dividend takes');
  });

  it("asks what pays each scenario's dividend, its growth, and the DDM sum the code redoes", () => {
    expect(valuation).toContain('"longTermGrowth": <pp, growth of the dividend after the third year>, "coverKind": "eps" | "fcf"');
    expect(valuation).toContain('"cover": { "bull": <EPS or FCF per share of that scenario>');
    expect(valuation).toContain("Each scenario's dividend must be payable by THAT scenario");
    expect(valuation).toContain("value = Σ DPS_t / (1 + Ke)^t + [DPS_3 × (1 + g) / (Ke − g)] / (1 + Ke)^3");
  });

  it("prints the dataset without its profile: the rule beside it is the only place that names one", () => {
    const dataset = makeExtract({
      meta: makeMeta({ units: "millions", profile: "holding", profileSource: "decider", profileReason: "motivo-fenicottero" }),
      financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: 1000 })],
    });
    const grounding = buildGroundingPromptContext([], dataset, 10, "EUR");
    const blind = buildAnalystBlindUserPrompt({ ticker: "T", language: "English", facts: null, grounding });
    const user = buildValuationUserPrompt({ ticker: "T", currentPrice: 10, currency: "EUR", grounding, updateNotes: "", facts: null, methodRuleText: METHOD_RULE });
    for (const text of [blind, user]) {
      expect(text).not.toContain("motivo-fenicottero");
      expect(text).not.toContain("profileSource");
      expect(text).not.toContain("holding");
    }
  });

  it("asks for the cost of capital piece by piece, the lever's origin and the flows of a DCF", () => {
    expect(valuation).toContain('"costOfCapital": {');
    expect(valuation).toContain('"leverBasis": {');
    expect(valuation).toContain('"dcf": {');
    expect(valuation).toContain("## Cost of capital — fixed inputs (MANDATORY)");
    expect(valuation).toContain("flow i (starting at 1) by (1 + r)^i — and the terminal value is flow_n × (1 + g) / (r − g), discounted by (1 + r)^n");
    // The shared bridge rule names the flow itself as an FCFE's driver: here it is their sum.
    expect(valuation).toContain('On FCFE too the driverValue is that sum (the equity value), never one year\'s flow');
    // A bridge has no field for associates or pensions, and the code redoes its last step; not in
    // netDebt, which the trajectory and the web update's fact are compared with.
    expect(valuation).toContain('so on FCFF add their net amount to "minorities"');
    // The premium is the code's constant, in the rule and in the template.
    expect(valuation).toContain(`constant of this tool (${EQUITY_RISK_PREMIUM_PP} percentage points)`);
    expect(valuation).toContain(`"equityRiskPremium": ${EQUITY_RISK_PREMIUM_PP},`);
    // The two instructions they replace are gone: a second one would contradict the first.
    expect(valuation).not.toContain("Project 10 years of FCF");
    expect(valuation).not.toContain("the company's home country");
  });

  it("gives the valuation its fixed inputs and the notes without their block, and nothing about the user's position", () => {
    const notes = '## 3. Cost of capital\nBTP.\n\n```json\n{ "riskFree": { "value": 3.45, "asOf": "2026-10-10", "source": "https://example.com/btp" }, "beta": null }\n```';
    const user = buildValuationUserPrompt({
      ticker: "FNCT.MI",
      currentPrice: 10,
      currency: "EUR",
      currentDate: "October 11, 2026",
      grounding: GROUNDING,
      updateNotes: notes,
      facts: parseUpdateFacts(notes),
      methodRuleText: METHOD_RULE,
    });
    expect(user).toContain("FIXED INPUTS (found by the research step; you do not choose them)");
    expect(user).toContain("- Risk-free rate: 3.45%");
    expect(user).toContain("- Beta: not found by the research step");
    expect(user).toContain(`- Equity risk premium: ${EQUITY_RISK_PREMIUM_PP} percentage points`);
    expect(user).not.toContain('"riskFree"');
    for (const word of ["position", "average cost", "PMC", "shares held", "previous estimate"]) expect(user).not.toContain(word);
  });

  it("derives the current year from the date instead of hardcoding one", () => {
    expect(valuation).toContain("may be 2025 or 2024");
    expect(valuation).toContain("Never assume a different current year than 2026.");
    expect(valuation).not.toContain("current year is 2025");
    expect(buildValuationSystemPrompt({ profile: "operating", currentDate: "", grounding: GROUNDING })).not.toContain("Today's date");
  });
});

describe("Deep Value report prompt — the fixed numbers explained, in two answers", () => {
  const report = buildReportSystemPrompt({ language: "English", mosPercent: 20 });

  it("treats the valuation as final and takes every computed figure from it", () => {
    expect(report).toContain("They are final: explain them, never change, recompute or contradict them.");
    expect(report).toContain("take the figure from FIXED VALUATION and the reasoning from RATIONALE");
    expect(report).toContain("You have no tools.");
  });

  it("asks for the English heading template translated into the report's language", () => {
    // A real Italian run (2026-11-22) copied the headings in English ("Valuation Method — Why questo metodo?").
    const italian = buildReportSystemPrompt({ language: "Italiano", mosPercent: 20 });
    expect(italian).toContain("translate every heading and subheading into Italiano");
    expect(italian).toContain(`keep each section's "## N." number`);
  });

  it("says fairValue is already the buy target, so the margin of safety is not applied twice", () => {
    // A real run (2026-11-22) titled the buy target "Intrinsic Value" and took 20% off it again.
    expect(report).toContain(`Each scenario's "fairValue" is the buy target, after the 20% margin of safety the tool computed`);
    expect(report).toContain(`Intrinsic Value is "intrinsic" and Buy Target is "fairValue": never apply the margin of safety again.`);
  });

  it("carries the ten section headings and no JSON template", () => {
    for (const heading of REPORT_HEADINGS) expect(report).toContain(heading);
    expect(report).not.toContain('"bridge": {');
    expect(report).not.toContain('"sensitivity": {');
    expect(report).toContain("no JSON block.");
  });

  it("explains the pair of methods the rule set, without naming its block to the reader", () => {
    expect(report).toContain("State the company's valuation profile and the two methods METHOD RULE sets for it");
    expect(report).toContain("(FIXED VALUATION, RATIONALE, WEB UPDATE, METHOD RULE,");
    expect(report).not.toContain("Explain why the chosen method");
  });

  it("opens each answer with the report marker and splits the sections 1–4 / 5–10", () => {
    expect(report).toContain(`Start each answer with the exact line:\n${REPORT_START_MARKER}\n`);
    expect(report).toContain("You write sections 1–4 in your first answer and sections 5–10 in your second.");
    expect(buildReportContinuationPrompt({ language: "English" })).toContain("Continue with sections 5 to 10, in English, then the disclaimer. Do not repeat or revise sections 1–4.");
  });

  it("closes section 10 with the disclaimer in the report's language", () => {
    expect(report).toContain('Close section 10 with this disclaimer, written in English: "⚠️ This report is for informational purposes only and does not constitute financial advice."');
    expect(buildReportSystemPrompt({ language: "Italiano", mosPercent: 20 })).toContain("Close section 10 with this disclaimer, written in Italiano:");
  });

  it("puts the fixed valuation, the rationale and the web notes in the first message", () => {
    const user = buildReportUserPrompt({
      ticker: "FNCT.MI",
      currentPrice: 10,
      currency: "EUR",
      language: "English",
      currentDate: "October 11, 2026",
      mosPercent: 20,
      grounding: GROUNDING,
      updateNotes: "Nothing after FY2025.",
      resultJson: RESULT_JSON,
      memo: "Median multiple.",
      methodRuleText: METHOD_RULE,
    });
    expect(user).toContain("--- FIXED VALUATION ---\n{\n");
    expect(user).toContain("--- RATIONALE ---\nMedian multiple.");
    expect(user).toContain("Nothing after FY2025.");
    expect(user).toContain(`--- END ---\n\n${METHOD_RULE}\n\n`);
    expect(user).toContain("Write sections 1 to 4 now, in English.");
    expect(user).not.toContain("1 to 5");
  });
});

describe("Deep Value web update prompt — facts with sources, never a valuation", () => {
  const update = buildUpdateSystemPrompt({ language: "English", currentDate: "October 11, 2026", units: "millions", reportingCurrency: "EUR" });

  it("forbids analyst targets, asks for restatements with their period, and caps the searches", () => {
    expect(update).toContain("Never report an analyst target price");
    expect(update).toContain("the period it restates");
    expect(update).not.toContain("the dataset already holds");
    expect(update).toContain(`at most ${UPDATE_MAX_SEARCHES} searches`);
    expect(update).toContain(`start your answer with the exact line:\n${NOTES_START_MARKER}\n`);
  });

  it("closes with the block of the four facts, on the dataset's scale, and nothing after it", () => {
    for (const key of ["riskFree", "beta", "netDebt", "sharesOutstanding"]) expect(update).toContain(`"${key}": { "value": <`);
    expect(update).toContain("net debt, in millions of EUR>");
    expect(update).toContain("net of treasury shares, in millions>");
    expect(update).toContain("as the very LAST thing you output, repeat the four facts of heading 3 as numbers");
    expect(update.trimEnd().endsWith("```")).toBe(true);
    // The bond is the one of the exchange and currency the share trades in.
    expect(update).toContain("the Italian BTP, wherever the company is incorporated");
    const unknown = buildUpdateSystemPrompt({ language: "English", units: null, reportingCurrency: null });
    expect(unknown).toContain("in the unit you state in the notes of the reporting currency>");
  });

  it("never gives the model the price", () => {
    const user = buildUpdateUserPrompt({
      ticker: "FNCT.MI",
      companyName: "Fenicottero Holding",
      currency: "EUR",
      latestPeriodLabel: "FY2025",
      fiscalYearEnd: "December",
      reportingCurrency: "EUR",
      researchNotes: null,
    });
    expect(user).toContain("FNCT.MI");
    expect(user).toContain("FY2025");
    expect(user).not.toMatch(/price/i);
    expect(user).not.toContain("10.00");
  });
});

describe("Prompts by profile", () => {
  const valuation = (profile: "operating" | "financial" | "regulated" | "holding") => buildValuationSystemPrompt({ language: "English", currentDate: "October 11, 2026", grounding: GROUNDING, profile });
  const lensOf = (profile: "operating" | "financial" | "regulated" | "holding", angle: "skeptic" | "optimist" | "quality" = "skeptic") => buildAnalystSystemPrompt({ angle, language: "English", currentDate: "October 11, 2026", grounding: GROUNDING, profile });
  const BLOCK = "## Financial profile — a bank or an insurer (MANDATORY)";

  it("gives a bank's section to the valuation and the lenses of a bank, and to no other", () => {
    for (const build of [valuation, lensOf]) {
      expect(build("financial")).toContain(BLOCK);
      for (const profile of ["operating", "regulated", "holding"] as const) expect(build(profile)).toBe(build("operating"));
      expect(build("operating")).not.toContain(BLOCK);
    }
    expect(valuation("financial")).toContain("For this company the book value is the TANGIBLE one");
    // One net income under the return and the cross-check, and the excess capital valued once.
    for (const prompt of [valuation("financial"), lensOf("financial")]) {
      expect(prompt).toContain("[(tangible book value − excess capital) × (RoTE − g) / (cost of equity − g) + excess capital] / shares");
      expect(prompt).toContain('"roe" = normalizedNetIncome / the BASE driverValue');
      expect(prompt).toContain('"driverYear" is the LAST fiscal year the dataset reports, in all three scenarios');
      expect(prompt).toContain("today's shares need the book that goes with them");
    }
    for (const build of [valuation, lensOf]) expect(build("operating")).not.toContain("normalizedNetIncome");
  });

  it("declares the premium on the asset base, today's shares and the excess capital in every bridge", () => {
    for (const prompt of [valuation("operating"), lensOf("operating")]) {
      expect(prompt).toContain('- EV/RAB: driverValue = the regulated asset base of driverYear, "multiple" = the EV/RAB premium');
      expect(prompt).toContain("OMIT this whole key for DCF/DDM/NAV/SOTP/Residual Income>");
      expect(prompt).not.toContain("EV-RAB");
      expect(prompt).toContain('"shares": <the shares outstanding today — the count FIXED INPUTS gives, else the dataset\'s sharesOutstanding of the latest fiscal year, else its sharesDiluted');
      // The scenarios' bridges alone: three in each template, none in the cross-check's.
      const templates = prompt.match(/"excessCapital": <capital above/g)!.length;
      expect(templates).toBe(prompt === valuation("operating") ? 3 : 6);
    }
  });

  it("binds a lens on a bank to METHOD RULE, and asks it where its multiple comes from", () => {
    for (const angle of ["skeptic", "optimist", "quality"] as const) {
      const lens = lensOf("financial", angle);
      expect(lens).toContain("METHOD RULE in the first message binds you too");
      const templates = [...lens.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]);
      expect(templates).toHaveLength(2);
      for (const template of templates) {
        expect(template).toContain('"method": "<the cross-check METHOD RULE names>"');
        expect(template.match(/"leverBasis"/g)).toHaveLength(1);
        // One comma after each key but the last: with the notes beside the values taken out, it parses.
        const json = template
          .replace(/"<(?:[^"\\]|\\.)*>"/g, '"x"')
          .replace(/<[^<>]*(?:<[^<>]*>[^<>]*)*>/g, "1")
          .replace(/"history" \| "peers" \| "formula" \| "judgment"/, '"formula"')
          .replace(" — OMIT this key when your method applies no multiple", "");
        expect(Object.keys(JSON.parse(json).leverBasis)).toEqual(["kind", "anchorValue", "roe", "growth", "normalizedNetIncome", "note"]);
      }
    }
  });

  it("puts the rule after the fixed inputs in the first message of a lens, and in the review that replaces it", () => {
    const shared = { ticker: "AIRN.MI", language: "English", currentPrice: 14, currency: "EUR", facts: null, grounding: GROUNDING };
    const rule = "METHOD RULE (computed by the tool from the dataset)\n- Profile: financial";
    const messages = (methodRuleText?: string) => [
      buildAnalystBlindUserPrompt({ ...shared, methodRuleText }),
      buildAnalystUserPrompt({ ...shared, angle: "skeptic", reportMd: "Report.", methodRuleText }),
    ];
    for (const message of messages(rule)) {
      expect(message).toContain(`\n\n${rule}\n\n--- `);
      expect(message.indexOf("FIXED INPUTS")).toBeLessThan(message.indexOf(rule));
    }
    messages().forEach((message, i) => {
      expect(message).not.toContain("METHOD RULE");
      expect(message).toBe(messages(rule)[i].replace(`${rule}\n\n`, ""));
    });
  });
});

describe("Analyst lens prompts — Phase 2 the critique alone, Phase 3 the JSON, no sensitivity", () => {
  const lens = buildAnalystSystemPrompt({ profile: "operating", angle: "skeptic", language: "English", currentDate: "October 11, 2026", grounding: GROUNDING });

  it("asks Phase 2 for the critique alone, under the word cap, and Phase 3 for the JSON alone", () => {
    expect(lens).toContain(`open with the exact line \`${CRITIQUE_START_MARKER}\`, keep it under 700 words`);
    expect(lens).toContain("Emit NO JSON in this phase.");
    expect(lens).toContain("**PHASE 3 — a last message asks for your numbers.** Emit the FINAL JSON and nothing else");
    expect(lens).toContain('"from": <your Phase-1 intrinsicValue for this scenario>, "to": <your Phase-3 intrinsicValue>');
    expect(lens).toContain(
      `- Phase 2: close the critique with this disclaimer, written in English: "⚠️ This review is for informational purposes only and does not constitute financial advice.". Do not write anything before the \`${CRITIQUE_START_MARKER}\` line, and no JSON block.`
    );
    expect(lens).toContain("- Phase 3: the JSON block is your whole answer; nothing before it, nothing after its closing fence.");
    expect(lens).toContain("(one in Phase 1, one in Phase 3)");
    expect(lens).not.toContain("as the very LAST thing.");
    expect(lens).not.toContain("MUST be the very FIRST thing");
  });

  it("always describes the three phases: there is no single-phase lens prompt (removed 2026-11-09)", () => {
    expect(lens).toContain("## Your own independent valuation (MANDATORY, THREE PHASES)");
    expect(lens).toContain("This review runs across three user messages");
    expect(lens).toContain("**PHASE 1 — this message has NO report.**");
    expect(lens).not.toContain("## Your own independent valuation (MANDATORY)\n");
    expect(lens).not.toContain("\n- Close the critique with");
  });

  it("lets a lens choose its own method and its own second one", () => {
    expect(lens).not.toContain("METHOD RULE");
    expect(lens.split('"method": "<a SECOND method, structurally different from the primary one, from the same list as \\"method\\" — e.g. DDM, EV/RAB, SOTP>"')).toHaveLength(3);
  });

  it("carries units and a bridge with the bridge rule, but no sensitivity or dividends", () => {
    expect(lens).toContain('"units": "<billions|millions|thousands|units');
    expect(lens).toContain('"bridge": {');
    expect(lens).toContain("**Bridge rule.**");
    expect(lens).toContain(`"method": "<${METHODS}>"`);
    expect(lens).not.toContain('"sensitivity"');
    expect(lens).not.toContain('"dividends"');
    // The cost of capital in both templates; never the levers a lens does not redo.
    expect(lens.split('"costOfCapital": {')).toHaveLength(3);
    for (const key of ['"leverBasis"', '"dcf": {']) expect(lens).not.toContain(key);
  });

  it("keeps Phase 1 JSON-first and Phase 2 a critique with no JSON", () => {
    const blind = buildAnalystSystemPrompt({ profile: "operating", angle: "optimist", currentDate: "October 11, 2026", grounding: GROUNDING });
    expect(blind).toContain("Commit to it from the data and anchors given below plus web search alone, in the JSON block below, followed by a rationale");
    expect(blind).toContain("Emit NO JSON in this phase.");
    expect(blind.split(`"method": "<${METHODS}>"`)).toHaveLength(3);
    expect(blind.split('"units": "<billions')).toHaveLength(3);
  });

  it("scopes the closing rules per phase, with the disclaimer in the critique's language", () => {
    const blind = buildAnalystSystemPrompt({ profile: "operating", angle: "optimist", currentDate: "October 11, 2026", language: "Italiano", grounding: GROUNDING });
    expect(blind).toContain("- Phase 1: the JSON block opens your answer and the rationale follows it; no critique marker, no disclaimer.");
    expect(blind).toContain(
      `- Phase 2: close the critique with this disclaimer, written in Italiano: "⚠️ This review is for informational purposes only and does not constitute financial advice.". Do not write anything before the \`${CRITIQUE_START_MARKER}\` line, and no JSON block.`
    );
    expect(blind).not.toContain(`\n- Do not write anything before the \`${CRITIQUE_START_MARKER}\` line`);
    expect(blind).not.toContain("\n- Close the critique with");
  });

  it("asks the reconcile message for the critique under the cap, with no JSON and no margin of safety", () => {
    const reconcile = buildAnalystReconcileUserPrompt({ ticker: "FNCT.MI", reportMd: "# R", language: "English", blind: { bull: 12, base: 10, bear: 8 } });
    expect(reconcile).toContain("under 700 words");
    expect(reconcile).toContain("emit no JSON: the final numbers are asked in the next message.");
    expect(reconcile).not.toContain("FINAL JSON");
    expect(reconcile).not.toContain("margin of safety");
  });

  it("asks the degraded single-request review for the critique alone too", () => {
    const review = buildAnalystUserPrompt({ angle: "skeptic", ticker: "FNCT.MI", reportMd: "# R", language: "English", facts: null, grounding: GROUNDING });
    expect(review).toContain("emit no JSON");
    expect(review).not.toContain("JSON block");
  });

  it("asks Phase 3 for the JSON alone, with no margin of safety and no tool", () => {
    const final = buildAnalystFinalUserPrompt({ language: "English" });
    expect(final).toContain("PHASE 3 — emit the FINAL JSON now, and nothing else");
    expect(final).toContain("No tool is available in this step.");
    expect(final).not.toContain("margin of safety");
  });

  it("writes two JSON templates that parse, for every lens, once the placeholders are figures", () => {
    for (const angle of ["skeptic", "optimist", "quality"] as const) {
      const system = buildAnalystSystemPrompt({ profile: "operating", angle, language: "English", currentDate: "October 11, 2026", grounding: GROUNDING });
      const templates = [...system.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]);
      expect(templates).toHaveLength(2);
      const parsed = templates.map((template) =>
        // A quoted placeholder is a string already, its inner quotes escaped; a bare one stands
        // for a number, and holds no quote of its own but round a field's name.
        JSON.parse(template.replace(/"<(?:[^"\\]|\\.)*>"/g, '"x"').replace(/<[^<>]*(?:<[^<>]*>[^<>]*)*>/g, "1"))
      );
      // The parse above swallows a placeholder whole: this one's inner quotes are checked by hand.
      expect(templates[1]).toContain('or \\"gate: <code>\\" when');
      for (const json of parsed) {
        expect(Object.keys(json.costOfCapital)).toEqual(["riskFree", "equityRiskPremium", "beta", "extraPremium", "costOfEquity", "costOfDebt", "taxRate", "debtWeight", "wacc"]);
        expect(json.costOfCapital.equityRiskPremium).toBe(5.5);
        expect("killPrice" in json).toBe(angle === "skeptic");
      }
      expect(parsed[1].revisions).toHaveLength(1);
      expect(parsed[0]).not.toHaveProperty("revisions");
    }
  });

  it("fixes the inputs of the cost of capital, in the system prompt and in both messages that open a lens", () => {
    expect(lens).toContain("## Cost of capital — fixed inputs (MANDATORY)");
    const facts = { riskFree: { value: 3.5, asOf: null, source: null }, beta: null, netDebt: null, sharesOutstanding: null };
    for (const given of [facts, null]) {
      const blind = buildAnalystBlindUserPrompt({ ticker: "T", language: "English", facts: given, grounding: GROUNDING });
      const review = buildAnalystUserPrompt({ angle: "skeptic", ticker: "T", reportMd: "# R", language: "English", facts: given, grounding: GROUNDING });
      for (const message of [blind, review]) {
        expect(message).toContain("FIXED INPUTS (found by the research step; you do not choose them)");
        expect(message).toContain(given ? "- Risk-free rate: 3.5%" : "- Risk-free rate: not found by the research step");
        expect(message).toContain("- Equity risk premium: 5.5 percentage points");
        expect(message).toContain("- Beta: not found by the research step");
      }
    }
  });

  it("asks the Skeptic for the price that disproves the base thesis, not for its bear case again", () => {
    expect(lens).toContain("It is not your bear-case value restated");
    expect(lens).toContain('"killPrice": <the market price at which the BASE thesis is disproved — not equal to your bear intrinsicValue; REQUIRED;');
    expect(lens).not.toContain("below which");
  });

  it("tells a lens which gates are its own to repair, and that no other reason moves a number", () => {
    expect(lens).toContain('"DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS" arrives with the last message');
    expect(lens).toContain("never a comparison with the market price");
    expect(lens).toContain('write "gate: <code>" as that revision\'s reason');
    // The last message asks to redo the sum: this one never offers a corrected rate as a repair that moves nothing.
    expect(lens).toContain("a value discounted at a corrected rate is recomputed at the new one, and is a revision");
    expect(lens).not.toContain("a corrected cost of capital");
    expect(lens).toContain("unless that message says the figure may stay");
    const own = "--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS ---";
    expect(buildAnalystFinalUserPrompt({ language: "English", ownGatesText: own }).endsWith(`in this step.\n\n${own}`)).toBe(true);
    expect(buildAnalystFinalUserPrompt({ language: "English" }).endsWith("in this step.")).toBe(true);
  });

  it("derives the current year from the date in the lens prompt too", () => {
    expect(lens).toContain("may be 2025 or 2024");
    expect(lens).toContain("Never assume a different current year than 2026.");
    expect(lens).not.toContain("current year is 2025");
  });
});

// Since 2026-12-25 the code computes the margin and writes the buy prices: the model that
// values, and the lenses that review, declare intrinsic values and are given no margin.
describe("the margin of safety is the tool's, not the model's", () => {
  // Nothing but the builders' own words: no report, no figure, no notes.
  const EMPTY = buildGroundingPromptContext([], makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }) }), null, "EUR", [], null);
  const lensMessages = [
    buildAnalystBlindUserPrompt({ ticker: "T", language: "English", facts: null, grounding: EMPTY }),
    buildAnalystUserPrompt({ angle: "skeptic", ticker: "T", reportMd: "", language: "English", facts: null, grounding: EMPTY }),
    buildAnalystReconcileUserPrompt({ ticker: "T", reportMd: "", language: "English", blind: { bull: 12, base: 10, bear: 8 } }),
    buildAnalystFinalUserPrompt({ language: "English" }),
  ];
  const valuationMessages = [
    buildValuationSystemPrompt({ profile: "operating", language: "English", grounding: EMPTY }),
    buildValuationUserPrompt({ ticker: "T", currentPrice: 10, currency: "EUR", grounding: EMPTY, updateNotes: "", facts: null, methodRuleText: "" }),
  ];
  const lensSystems = (["skeptic", "optimist", "quality"] as const).map((angle) => buildAnalystSystemPrompt({ profile: "operating", angle, grounding: EMPTY }));

  it("names no margin and asks no buy target of the valuation or of a lens", () => {
    for (const text of [...valuationMessages, ...lensSystems, ...lensMessages]) {
      expect(text).not.toMatch(/margin of safety of/i);
      expect(text).not.toMatch(/buy target/i);
      expect(text).not.toContain("fairValue");
    }
  });

  it("asks every scenario for its intrinsic value, and the valuation alone for the two judgments", () => {
    expect(valuationMessages[0].split('"intrinsicValue": <')).toHaveLength(4);
    expect(valuationMessages[0]).toContain('"judgments": { "cyclicality": "low" | "medium" | "high"');
    expect(valuationMessages[0]).toContain("never about the price, the investor or the size of the upside");
    for (const lens of lensSystems) {
      expect(lens.split('"intrinsicValue": <')).toHaveLength(7); // three scenarios in each of two templates
      expect(lens).not.toContain('"judgments"');
    }
  });

  it("tells the report who computed the margin and where its factors are", () => {
    const report = buildReportSystemPrompt({ mosPercent: 30 });
    expect(report).toContain("it was computed by the tool");
    expect(report).toContain('"marginOfSafety.factors"');
    // The points of a real run added up to 45 under a margin of 40, and its report did not say why.
    expect(report).toContain("The margin stops at 40%: when the points add up to more, say so.");
    // A real Italian run (2026-12-25) printed «FIXED VALUATION, alla voce "marginOfSafety.factors"».
    expect(report).toContain("Never write the name of a block of the user message or of a JSON field");
    expect(report).not.toContain("the user's chosen input");
    const message = buildReportUserPrompt({ ticker: "T", currentPrice: 10, currency: "EUR", language: "English", mosPercent: 30, grounding: EMPTY, updateNotes: "", resultJson: "{}", memo: "", methodRuleText: "" });
    expect(message).toContain("The margin of safety is 30%, computed by the tool");
  });
});

describe("prompt source", () => {
  it("hardcodes no year the calendar has already passed", () => {
    const source = readFileSync(join(__dirname, "..", "lib", "ai", "deep-value-prompts.ts"), "utf8");
    expect(source).not.toMatch(/\b2025\b/);
  });

  it("has no branch left for a prompt without a dataset", () => {
    const source = readFileSync(join(__dirname, "..", "lib", "ai", "deep-value-prompts.ts"), "utf8");
    expect(source).not.toContain("grounding?:");
    expect(source).not.toContain("GroundingPromptContext | undefined");
    expect(source).not.toContain("grounding ?");
  });
});
