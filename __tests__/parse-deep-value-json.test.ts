// Coverage for lib/report/parse-deep-value-json.ts: the report's last fence, the shape
// sanitizer every model block goes through, and a lens's persisted blind commitment.
import { describe, it, expect } from "vitest";
import {
  parseDeepValueJson,
  stripJsonBlock,
  stripTrailingOpenJsonFence,
  parseBlindJson,
  hasDeclaredIntrinsic,
  hasFullTriple,
  sanitizeDeepValueResult,
  sanitizeSensitivity,
  sanitizeDividends,
  sanitizeUnits,
  REPORT_START_MARKER,
  CRITIQUE_START_MARKER,
  lastJsonFence,
  withResultFence,
  readSavedResult,
  resultJsonForPrompt,
  sanitizeDcf,
  sanitizeLeverBasis,
  NOTES_START_MARKER,
} from "@/lib/report/parse-deep-value-json";
import type { AnalystResult } from "@/components/report/types";

const BLIND_COLUMN = JSON.stringify({ method: "DCF", sector: "Utilities", currency: "EUR", bull: { fairValue: 10 }, base: { fairValue: 8 }, bear: { fairValue: 5 }, rationale: "  Net debt dominates.  " });
const FINAL_BLOCK = '```json\n{"method":"DCF","sector":"Utilities","currency":"EUR","bull":{"fairValue":11},"base":{"fairValue":9},"bear":{"fairValue":6}}\n```';

describe("parseDeepValueJson / stripJsonBlock — unchanged behavior", () => {
  it("parses a single json block", () => {
    expect(parseDeepValueJson(FINAL_BLOCK)?.base?.fairValue).toBe(9);
  });

  it("returns null when no block is present", () => {
    expect(parseDeepValueJson("just prose, no fence")).toBeNull();
  });

  it("strips the block, leaving surrounding prose", () => {
    const text = `${FINAL_BLOCK}\nSome critique text.`;
    expect(stripJsonBlock(text)).toBe("Some critique text.");
  });
});

describe("report first, JSON last — the parser reads the LAST fence", () => {
  const OLDER_FENCE = '```json\n{"method":"DCF","sector":"S","currency":"EUR","bull":{"fairValue":30},"base":{"fairValue":20},"bear":{"fairValue":10}}\n```';

  it("resolves to the second of two fences", () => {
    const text = `${OLDER_FENCE}\nprose\n${FINAL_BLOCK}`;
    expect(parseDeepValueJson(text)?.base?.fairValue).toBe(9);
  });

  it("parses a report saved with its only block at the top exactly as before", () => {
    const leading = `${FINAL_BLOCK}\n\n## 1. Overview\n\nBody.`;
    expect(parseDeepValueJson(leading)?.base?.fairValue).toBe(9);
    expect(stripJsonBlock(leading)).toBe("\n## 1. Overview\n\nBody.");
  });

  it("parses a report whose block closes it", () => {
    const trailing = `${REPORT_START_MARKER}\n## 1. Overview\n\nBody.\n\n${FINAL_BLOCK}`;
    expect(parseDeepValueJson(trailing)?.bull?.fairValue).toBe(11);
  });

  it("strips every fence and every repeated marker", () => {
    const text = `${REPORT_START_MARKER}\n## 1. A\n${OLDER_FENCE}\nmiddle ${REPORT_START_MARKER}\n${CRITIQUE_START_MARKER}tail\n${FINAL_BLOCK}`;
    const stripped = stripJsonBlock(text);
    expect(stripped).not.toContain("```json");
    expect(stripped).not.toContain(REPORT_START_MARKER);
    expect(stripped).not.toContain(CRITIQUE_START_MARKER);
    expect(stripped).toContain("## 1. A");
    expect(stripped).toContain("middle");
    expect(stripped).toContain("tail");
  });

});

describe("lastJsonFence", () => {
  it("returns the body of the last ```json fence, unparsed", () => {
    const text = `log\n\`\`\`json\n{"a":1}\n\`\`\`\nmore\n\`\`\`json\n{"b":2}\n\`\`\`\n`;
    expect(lastJsonFence(text)).toBe('{"b":2}');
    expect(lastJsonFence("no fence here")).toBeNull();
    // Unparseable content still comes back: the caller's schema judges it.
    expect(lastJsonFence("```json\n{broken\n```")).toBe("{broken");
  });
});

describe("stripTrailingOpenJsonFence", () => {
  it("hides an unclosed json fence still streaming at the end", () => {
    expect(stripTrailingOpenJsonFence('## 10. Summary\nDone.\n\n```json\n{"method":"DC')).toBe("## 10. Summary\nDone.\n\n");
  });

  it("hides a fence whose closing backticks have not fully arrived", () => {
    expect(stripTrailingOpenJsonFence('Body\n```json\n{"a":1}\n``')).toBe("Body\n");
  });

  it("returns the text unchanged when the last fence is closed or there is none", () => {
    const closed = `Body\n${FINAL_BLOCK}`;
    expect(stripTrailingOpenJsonFence(closed)).toBe(closed);
    expect(stripTrailingOpenJsonFence("plain prose")).toBe("plain prose");
  });

});

describe("parseBlindJson — the persisted commitment column", () => {
  it("reads the column, its rationale trimmed", () => {
    const parsed = parseBlindJson(BLIND_COLUMN)!;
    expect(parsed.base?.fairValue).toBe(8);
    expect(parsed.rationale).toBe("Net debt dominates.");
  });

  it("returns null for an empty column, a non-JSON one or JSON that is not an object", () => {
    expect(parseBlindJson("")).toBeNull();
    expect(parseBlindJson("{ not json")).toBeNull();
    expect(parseBlindJson("42")).toBeNull();
  });

  it("drops a rationale that is not a string: a number or an object never reaches the reconcile turn", () => {
    const base = { method: "DCF", sector: "", currency: "EUR" };
    expect(parseBlindJson(JSON.stringify({ ...base, rationale: 42 }))!).not.toHaveProperty("rationale");
    expect(parseBlindJson(JSON.stringify({ ...base, rationale: { text: "Net debt." } }))!).not.toHaveProperty("rationale");
  });

  it("caps the rationale at 2500 characters", () => {
    const long = parseBlindJson(JSON.stringify({ method: "DCF", sector: "", currency: "EUR", rationale: "x".repeat(3000) }))!;
    expect(long.rationale).toHaveLength(2500);
  });

  it("reads the quote Phase 1 worked on, null included; an invalid one is left out", () => {
    const base = { method: "DCF", sector: "", currency: "EUR" };
    expect(parseBlindJson(JSON.stringify({ ...base, phase1Quote: { price: 10, currency: "EUR" } }))!.phase1Quote).toEqual({ price: 10, currency: "EUR" });
    expect(parseBlindJson(JSON.stringify({ ...base, phase1Quote: null }))!.phase1Quote).toBeNull();
    expect(parseBlindJson(JSON.stringify({ ...base, phase1Quote: { price: -1, currency: "EUR" } }))!).not.toHaveProperty("phase1Quote");
    expect(parseBlindJson(JSON.stringify(base))!).not.toHaveProperty("phase1Quote");
  });

  it("never keeps a quote the model wrote in its own block", () => {
    const block = "```json\n" + JSON.stringify({ method: "DCF", sector: "", currency: "EUR", phase1Quote: { price: 99, currency: "EUR" } }) + "\n```";
    expect(parseDeepValueJson(block)!).not.toHaveProperty("phase1Quote");
  });
});

describe("parseDeepValueJson — shape sanitization (untrusted model JSON)", () => {
  const fence = (obj: unknown) => "```json\n" + JSON.stringify(obj) + "\n```";
  const VALID_BRIDGE = { driver: "EBITDA", driverValue: 1000, driverYear: 2025, multiple: 5, netDebt: 500, minorities: 200, shares: 100, intrinsicPerShare: 43 };

  it("keeps the excess capital of a scenario when it is an amount, and never on the cross-check", () => {
    const bridgeWith = (excessCapital: unknown) =>
      sanitizeDeepValueResult({
        method: "P/B",
        base: { intrinsicValue: 43, bridge: { ...VALID_BRIDGE, excessCapital } },
        crossCheck: { method: "P/E", intrinsicPerShare: 40, bridge: { ...VALID_BRIDGE, excessCapital } },
      })!;
    expect(bridgeWith(60).base!.bridge!.excessCapital).toBe(60);
    expect(bridgeWith(0).base!.bridge!.excessCapital).toBe(0);
    for (const bad of [-5, "60", null, Infinity]) expect(bridgeWith(bad).base!.bridge).toEqual(VALID_BRIDGE);
    expect(bridgeWith(60).crossCheck!.bridge).not.toHaveProperty("excessCapital");
  });


  it("drops malformed optional fields instead of propagating them", () => {
    const parsed = parseDeepValueJson(
      fence({
        method: "EV/EBITDA",
        sector: "Utilities",
        currency: "EUR",
        bull: { fairValue: 12, probability: "0.25", bridge: "see text" },
        base: { fairValue: 10, probability: 0.5, bridge: { ...VALID_BRIDGE, netDebt: null } },
        bear: { fairValue: 7, probability: null, bridge: VALID_BRIDGE },
        assumptions: "n/a",
        crossCheck: { method: "DDM", intrinsicPerShare: "11", reconciliation: "x" },
        revisions: "none",
      })
    )!;
    expect(parsed.bull).toEqual({ fairValue: 12 }); // string probability + string bridge dropped
    expect(parsed.base).toEqual({ fairValue: 10, probability: 0.5 }); // bridge missing a term ⇒ whole bridge dropped
    expect(parsed.bear?.bridge).toEqual(VALID_BRIDGE);
    expect(parsed.bear?.probability).toBeUndefined();
    expect(parsed.assumptions).toBeUndefined();
    expect(parsed.crossCheck).toBeUndefined();
    expect(parsed.revisions).toBeUndefined();
  });

  it("keeps a bridge whose only defect is an invalid optional `multiple` (DCF/DDM omit it legitimately)", () => {
    const parsed = parseDeepValueJson(fence({ method: "DCF", sector: "", currency: "EUR", bull: { fairValue: 1 }, base: { fairValue: 1, bridge: { ...VALID_BRIDGE, multiple: "n/a" } }, bear: { fairValue: 1 } }))!;
    expect(parsed.base?.bridge).toBeDefined();
    expect(parsed.base?.bridge?.multiple).toBeUndefined();
  });

  it("nulls individual assumption levers that aren't numbers, keeping the valid ones", () => {
    const parsed = parseDeepValueJson(fence({ method: "DCF", sector: "", currency: "EUR", base: { fairValue: 1 }, assumptions: { wacc: 6.5, roic: "8", terminalGrowth: null } }))!;
    expect(parsed.assumptions).toEqual({ wacc: 6.5, roic: null, terminalGrowth: null });
  });

  it("nulls an assumption outside [-50, 100] percentage points, keeping the boundaries", () => {
    const parsed = parseDeepValueJson(fence({ method: "DCF", sector: "", currency: "EUR", base: { fairValue: 1 }, assumptions: { wacc: 850, roic: -50, terminalGrowth: 100 } }))!;
    expect(parsed.assumptions).toEqual({ wacc: null, roic: -50, terminalGrowth: 100 });
    const below = parseDeepValueJson(fence({ method: "DCF", sector: "", currency: "EUR", base: { fairValue: 1 }, assumptions: { wacc: 8, roic: -51, terminalGrowth: 2 } }))!;
    expect(below.assumptions?.roic).toBeNull();
  });

  it("keeps a declared unit only when it is on the list", () => {
    expect(sanitizeUnits("millions")).toBe("millions");
    expect(sanitizeUnits("EUR m")).toBeUndefined();
    expect(sanitizeUnits(1e6)).toBeUndefined();
    const parsed = parseDeepValueJson(fence({ method: "DCF", sector: "", currency: "EUR", units: "billions", base: { fairValue: 1 } }))!;
    expect(parsed.units).toBe("billions");
  });

  it("drops a scenario with no numeric fairValue rather than passing a wrong-typed one along", () => {
    const parsed = parseDeepValueJson(fence({ method: "DCF", sector: "", currency: "EUR", bull: { fairValue: "12" }, base: { fairValue: 10 }, bear: null }))!;
    expect(parsed.bull).toBeUndefined();
    expect(parsed.bear).toBeUndefined();
    expect(parsed.base?.fairValue).toBe(10);
  });

  it("keeps the killPrice key only when the block had it — its presence drives the kill_price gate", () => {
    const base = { method: "DCF", sector: "", currency: "EUR", bull: { fairValue: 3 }, base: { fairValue: 2 }, bear: { fairValue: 1 } };
    expect("killPrice" in parseDeepValueJson(fence(base))!).toBe(false);
    expect(parseDeepValueJson(fence({ ...base, killPrice: 1.5 }))!.killPrice).toBe(1.5);
    // Declared but unusable ⇒ null (judged by the gate), never dropped from it.
    expect(parseDeepValueJson(fence({ ...base, killPrice: "around 1.5" }))!.killPrice).toBeNull();
  });

  it("keeps a non-empty killPriceNote (trimmed) and drops an empty or non-string one", () => {
    const base = { method: "DCF", sector: "", currency: "EUR", bull: { fairValue: 3 }, base: { fairValue: 2 }, bear: { fairValue: 1 }, killPrice: null };
    expect(parseDeepValueJson(fence({ ...base, killPriceNote: "  no single trigger  " }))!.killPriceNote).toBe("no single trigger");
    expect(parseDeepValueJson(fence({ ...base, killPriceNote: "   " }))!.killPriceNote).toBeUndefined();
    expect(parseDeepValueJson(fence({ ...base, killPriceNote: 42 }))!.killPriceNote).toBeUndefined();
  });

  it("keeps only well-formed revisions entries", () => {
    const parsed = parseDeepValueJson(
      fence({
        method: "DCF",
        sector: "",
        currency: "EUR",
        base: { fairValue: 2 },
        revisions: [{ scenario: "base", from: 2.5, to: 2, reason: "FY25 capex restated" }, { scenario: "middle", from: 1, to: 2, reason: "x" }, { scenario: "bull", from: "3", to: 2 }, null],
      })
    )!;
    expect(parsed.revisions).toEqual([{ scenario: "base", from: 2.5, to: 2, reason: "FY25 capex restated" }]);
  });

  it("returns null — never throws — when the block is valid JSON but not an object", () => {
    expect(parseDeepValueJson("```json\nnull\n```")).toBeNull();
    expect(parseDeepValueJson("```json\n[1, 2]\n```")).toBeNull();
    expect(parseDeepValueJson('```json\n"text"\n```')).toBeNull();
  });

  it("sanitizes the blind commitment the same way", () => {
    const parsed = parseBlindJson(JSON.stringify({ method: "DCF", sector: "", currency: "EUR", base: { fairValue: 2, bridge: 7 }, killPrice: 1 }))!;
    expect(parsed.base).toEqual({ fairValue: 2 });
    expect(parsed.killPrice).toBe(1);
  });
});

describe("hasFullTriple — the only door to consumers that need bull/base/bear", () => {
  const fence = (obj: unknown) => "```json\n" + JSON.stringify(obj) + "\n```";

  it("is false when a scenario was dropped by the sanitizer (missing bear)", () => {
    const parsed = parseDeepValueJson(fence({ method: "DCF", sector: "", currency: "EUR", bull: { fairValue: 3 }, base: { fairValue: 2 } }));
    expect(parsed).not.toBeNull();
    expect(hasFullTriple(parsed)).toBe(false);
  });

  it("is false on null", () => {
    expect(hasFullTriple(null)).toBe(false);
  });

  it("is true with all three scenarios, and narrows the type", () => {
    const parsed = parseDeepValueJson(fence({ method: "DCF", sector: "", currency: "EUR", bull: { fairValue: 3 }, base: { fairValue: 2 }, bear: { fairValue: 1 } }));
    expect(hasFullTriple(parsed)).toBe(true);
    if (hasFullTriple(parsed)) expect(parsed.bear.fairValue).toBe(1);
  });
});

describe("sensitivity and dividends — drop, never repair", () => {
  const LEVER_A = { name: "EV/EBITDA exit multiple", values: [7, 8, 9] };
  const LEVER_B = { name: "EBITDA 2026e", values: [190, 200, 210] };
  const GRID = [[10.2, 10.9, 11.6], [12.1, 12.9, 13.7], [14, 14.9, 15.8]];
  const PATH = [
    { year: 2026, bull: 0.44, base: 0.42, bear: 0.4 },
    { year: 2027, bull: 0.48, base: 0.44, bear: 0.38 },
    { year: 2028, bull: 0.52, base: 0.46, bear: 0.36 },
  ];

  it("keeps a well-formed 3×3 grid", () => {
    expect(sanitizeSensitivity({ leverA: LEVER_A, leverB: LEVER_B, intrinsicPerShare: GRID })).toEqual({ leverA: LEVER_A, leverB: LEVER_B, intrinsicPerShare: GRID });
  });

  it("drops a 2×3 grid, a row of two, a non-finite cell or an unnamed lever", () => {
    expect(sanitizeSensitivity({ leverA: LEVER_A, leverB: LEVER_B, intrinsicPerShare: GRID.slice(0, 2) })).toBeUndefined();
    expect(sanitizeSensitivity({ leverA: LEVER_A, leverB: LEVER_B, intrinsicPerShare: [GRID[0], [12.1, 12.9], GRID[2]] })).toBeUndefined();
    expect(sanitizeSensitivity({ leverA: LEVER_A, leverB: LEVER_B, intrinsicPerShare: [GRID[0], [12.1, "12.9", 13.7], GRID[2]] })).toBeUndefined();
    expect(sanitizeSensitivity({ leverA: { ...LEVER_A, name: " " }, leverB: LEVER_B, intrinsicPerShare: GRID })).toBeUndefined();
    expect(sanitizeSensitivity({ leverA: { ...LEVER_A, values: [7, 8] }, leverB: LEVER_B, intrinsicPerShare: GRID })).toBeUndefined();
  });

  it("carries a well-formed grid through parseDeepValueJson and drops a malformed one", () => {
    const fence = (obj: unknown) => "```json\n" + JSON.stringify(obj) + "\n```";
    const base = { method: "EV/EBITDA", sector: "", currency: "EUR", base: { fairValue: 1 } };
    expect(parseDeepValueJson(fence({ ...base, sensitivity: { leverA: LEVER_A, leverB: LEVER_B, intrinsicPerShare: GRID } }))!.sensitivity).toEqual({
      leverA: LEVER_A,
      leverB: LEVER_B,
      intrinsicPerShare: GRID,
    });
    expect("sensitivity" in parseDeepValueJson(fence({ ...base, sensitivity: { leverA: LEVER_A, leverB: LEVER_B, intrinsicPerShare: GRID.slice(0, 2) } }))!).toBe(false);
  });

  it("keeps a declared non-payer (null) apart from a missing outlook", () => {
    expect(sanitizeDividends(null)).toBeNull();
    expect(sanitizeDividends(undefined)).toBeUndefined();
    const fence = (obj: unknown) => "```json\n" + JSON.stringify(obj) + "\n```";
    const base = { method: "DDM", sector: "", currency: "EUR", base: { fairValue: 1 } };
    expect(parseDeepValueJson(fence({ ...base, dividends: null }))!.dividends).toBeNull();
    expect("dividends" in parseDeepValueJson(fence(base))!).toBe(false);
  });

  it("keeps a three-year path and drops a path of two, a negative DPS or a fractional year", () => {
    const valid = { policy: "Pays out about 60% of net income.", lastDps: 0.4, path: PATH };
    expect(sanitizeDividends(valid)).toEqual(valid);
    expect(sanitizeDividends({ ...valid, path: PATH.slice(0, 2) })).toBeUndefined();
    expect(sanitizeDividends({ ...valid, lastDps: -0.1 })).toBeUndefined();
    expect(sanitizeDividends({ ...valid, path: [{ ...PATH[0], bear: -1 }, PATH[1], PATH[2]] })).toBeUndefined();
    expect(sanitizeDividends({ ...valid, path: [{ ...PATH[0], year: 2026.5 }, PATH[1], PATH[2]] })).toBeUndefined();
    expect(sanitizeDividends({ ...valid, policy: 3 })).toBeUndefined();
  });

  it("keeps the growth, the kind and each year's cover, below zero too, and drops a malformed one alone", () => {
    const cover = { bull: 1, base: 0.9, bear: -0.2 };
    const valid = { policy: "None stated.", lastDps: 0.4, longTermGrowth: 1.5, coverKind: "eps", path: PATH.map((y) => ({ ...y, cover })) };
    expect(sanitizeDividends(valid)).toEqual(valid);
    const broken = sanitizeDividends({ ...valid, longTermGrowth: "1.5", coverKind: "ebitda", path: valid.path.map((y, i) => (i === 1 ? { ...y, cover: { bull: 1, base: "0.9", bear: 0.5 } } : y)) })!;
    expect(broken).not.toHaveProperty("longTermGrowth");
    expect(broken).not.toHaveProperty("coverKind");
    expect(broken.path.map((y) => y.cover)).toEqual([cover, undefined, cover]);
    expect(broken.path[1].base).toBe(PATH[1].base);
  });
});

describe("the declared levers — kept whole or dropped, never repaired", () => {
  const scenario = { flows: [100, 110, 121, 133, 146], discountRate: 10, terminalGrowth: 2, enterpriseValue: 1500 };
  const dcf = { flowKind: "FCFF", perimeter: "after tax", firstYear: 2026, bull: scenario, base: scenario, bear: scenario };
  const costOfCapital = { riskFree: 3.5, equityRiskPremium: 5.5, beta: 0.9, extraPremium: 0, costOfEquity: 8.45, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 8.45 };
  const leverBasis = { kind: "history", anchorValue: 7.8, roe: null, growth: null, note: "at the median" };
  const triple = { method: "DCF", sector: "S", currency: "EUR", bull: { fairValue: 12 }, base: { fairValue: 10 }, bear: { fairValue: 8 } };
  const parse = (extra: object) => parseDeepValueJson("```json\n" + JSON.stringify({ ...triple, ...extra }) + "\n```");

  it("keeps the three declarations of a well-formed block", () => {
    expect(parse({ costOfCapital, leverBasis, dcf })).toMatchObject({ costOfCapital, leverBasis, dcf });
  });

  it("drops a DCF with four or eleven flows, an unknown kind of flow, a missing value or a non-integer year, whole", () => {
    const at = (flows: unknown) => sanitizeDcf({ ...dcf, bear: { ...scenario, flows } });
    expect(at([1, 2, 3, 4])).toBeUndefined();
    expect(at(Array(11).fill(1))).toBeUndefined();
    expect(at([1, 2, 3, 4, "5"])).toBeUndefined();
    expect(sanitizeDcf({ ...dcf, flowKind: "FCF" })).toBeUndefined();
    expect(sanitizeDcf({ ...dcf, firstYear: 2026.5 })).toBeUndefined();
    expect(sanitizeDcf({ ...dcf, base: { ...scenario, enterpriseValue: null } })).toBeUndefined();
    // The run does not fail for it: the triple is still there.
    expect(hasFullTriple(parse({ dcf: { ...dcf, flowKind: "FCF" } }))).toBe(true);
  });

  it("drops a lever of an unknown kind, and reads a missing note as empty", () => {
    expect(sanitizeLeverBasis({ ...leverBasis, kind: "median" })).toBeUndefined();
    expect(sanitizeLeverBasis({ kind: "judgment" })).toEqual({ kind: "judgment", anchorValue: null, roe: null, growth: null, note: "" });
  });

  it("keeps the net income a bank's return stands on, and reads a malformed one as not declared", () => {
    expect(sanitizeLeverBasis({ ...leverBasis, normalizedNetIncome: 120 })).toMatchObject({ normalizedNetIncome: 120 });
    expect(sanitizeLeverBasis({ ...leverBasis, normalizedNetIncome: "120" })).toMatchObject({ normalizedNetIncome: null });
    expect(sanitizeLeverBasis(leverBasis)).not.toHaveProperty("normalizedNetIncome");
  });

  it("leaves a rate written as a fraction as it is, and nulls an impossible piece", () => {
    const kept = parse({ costOfCapital: { ...costOfCapital, wacc: 0.085, beta: 7, costOfEquity: 850 } })?.costOfCapital;
    expect(kept?.wacc).toBe(0.085);
    expect(kept?.beta).toBeNull();
    expect(kept?.costOfEquity).toBeNull();
    expect(kept?.riskFree).toBe(3.5);
  });

  it("never keeps a contract the model wrote, and reads the server's back from the column", () => {
    expect(parse({ contract: 9 })).not.toHaveProperty("contract");
    expect(readSavedResult(JSON.stringify({ ...triple, contract: 2 }))?.contract).toBe(2);
    for (const contract of ["2", 0, 1.5, null]) expect(readSavedResult(JSON.stringify({ ...triple, contract }))).not.toHaveProperty("contract");
    expect(readSavedResult(JSON.stringify(triple))).not.toHaveProperty("contract");
    for (const column of [null, undefined, "", "not json", "[]"]) expect(readSavedResult(column)).toBeNull();
  });
});

describe("the facts of the run, written by the server beside the valuation", () => {
  const base = { method: "DCF", sector: "Utilities", currency: "EUR", bull: { fairValue: 12 }, base: { fairValue: 10 }, bear: { fairValue: 7 } };
  const samples = [10, 11, 12, 13, 14].map((b) => ({ method: "DCF", bear: b - 3, base: b, bull: b + 2 }));
  const run = { samples, failedGates: ["cost_of_capital", "scenario_order"] };
  const saved = (value: unknown) => readSavedResult(JSON.stringify({ ...base, run: value }));

  it("never keeps a run the model wrote, in a valuation or a lens", () => {
    expect(parseDeepValueJson("```json\n" + JSON.stringify({ ...base, run }) + "\n```")).not.toHaveProperty("run");
    expect(parseDeepValueJson("```json\n" + JSON.stringify({ ...base, killPrice: 5, run }) + "\n```")).not.toHaveProperty("run");
  });

  it("reads a well-formed run back from the column", () => {
    expect(saved(run)?.run).toEqual(run);
    expect(saved({ samples: samples.slice(0, 1), failedGates: [] })?.run?.samples).toHaveLength(1);
    expect(readSavedResult(JSON.stringify(base))).not.toHaveProperty("run");
  });

  it("reads the run's profile back, and an unknown one costs the profile alone", () => {
    expect(saved({ ...run, profile: "regulated" })?.run).toEqual({ ...run, profile: "regulated" });
    expect(saved({ ...run, profile: "bank" })?.run).toEqual(run);
  });

  it.each([
    ["a sample without a numeric base", { samples: [...samples.slice(0, 4), { ...samples[4], base: "14" }], failedGates: [] }],
    ["a sample without a method", { samples: [{ bear: 1, base: 2, bull: 3 }], failedGates: [] }],
    ["an unknown gate", { samples, failedGates: ["cost_of_capital", "made_up"] }],
    ["no samples", { samples: [], failedGates: [] }],
    ["six samples", { samples: [...samples, samples[0]], failedGates: [] }],
    ["no list of gates", { samples }],
    ["not an object", "five"],
  ])("drops the whole run on %s", (_what, value) => {
    const result = saved(value);
    expect(result?.base?.fairValue).toBe(10);
    expect(result).not.toHaveProperty("run");
  });

  it("leaves the run out of what the report's prompt carries, and nothing else", () => {
    expect(JSON.parse(resultJsonForPrompt(JSON.stringify({ ...base, contract: 2, run })))).toEqual({ ...base, contract: 2 });
    expect(JSON.parse(resultJsonForPrompt(JSON.stringify(base)))).toEqual(base);
    expect(resultJsonForPrompt("not json")).toBe("not json");
  });

  it("takes the buy prices off a valuation the code did not accept, and off no other", () => {
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic, intrinsic });
    const base = { method: "DCF", currency: "EUR", bull: scenario(8), base: scenario(6), bear: scenario(4) };
    const samples = [{ method: "DCF", bear: 4, base: 6, bull: 8 }];
    const sent = (run: object) => JSON.parse(resultJsonForPrompt(JSON.stringify({ ...base, run: { samples, failedGates: [], ...run } })));
    expect(sent({ unvaluable: ["samples_disagree"] })).toEqual({ method: "DCF", currency: "EUR", bull: { intrinsic: 8 }, base: { intrinsic: 6 }, bear: { intrinsic: 4 } });
    expect(sent({})).toEqual(base);
    expect(sent({ unvaluable: [] })).toEqual(base);
  });

  it("names what pays a dividend as an amount per share, with the part of it paid out", () => {
    const year = (cover?: object) => ({ year: 2027, bull: 0.32, base: 0.31, bear: 0.29, ...(cover && { cover }) });
    const dividends = (path: object[]) => JSON.parse(resultJsonForPrompt(JSON.stringify({ method: "EV/EBITDA", dividends: { coverKind: "fcf", path } }))).dividends.path;
    expect(dividends([year({ bull: 0.46, base: 0.41, bear: 0.33 }), year({ bull: 0.16, base: 0, bear: -0.1 }), year()])).toEqual([
      // The bear pays out most of what it has: read as shares, 33% looked the safest.
      { ...year(), coverPerShare: { bull: 0.46, base: 0.41, bear: 0.33 }, paidOutPercentOfCover: { bull: 69.57, base: 75.61, bear: 87.88 } },
      { ...year(), coverPerShare: { bull: 0.16, base: 0, bear: -0.1 }, paidOutPercentOfCover: { bull: 200, base: null, bear: null } },
      year(),
    ]);
    // Over the check's 1%, and said so: rounded to 101 it read as payable.
    expect(dividends([{ year: 2027, bull: 0.507, base: 1, bear: 0.507, cover: { bull: 0.5, base: 0.99, bear: 0.5 } }])[0].paidOutPercentOfCover).toMatchObject({ bull: 101.4, base: 101.01 });
  });
});

describe("withResultFence — the valuation's JSON closes the saved report", () => {
  const RESULT = JSON.stringify({ method: "DCF", sector: "Utilities", currency: "EUR", bull: { fairValue: 12 }, base: { fairValue: 10 }, bear: { fairValue: 7 } });

  it("makes the stored numbers the report's last fence, and strips back to the report", () => {
    const saved = withResultFence("## 1. Business\nText.\n\n## 10. Verdict\nHold.\n", RESULT);
    const parsed = parseDeepValueJson(saved);
    expect(parsed?.bull?.fairValue).toBe(12);
    expect(parsed?.base?.fairValue).toBe(10);
    expect(parsed?.bear?.fairValue).toBe(7);
    expect(stripJsonBlock(saved).trim()).toBe("## 1. Business\nText.\n\n## 10. Verdict\nHold.");
  });

  it("wins over a fence the model wrote into the report", () => {
    const saved = withResultFence('## 10. Verdict\n```json\n{"bull":{"fairValue":99},"base":{"fairValue":98},"bear":{"fairValue":97}}\n```\n', RESULT);
    expect(parseDeepValueJson(saved)?.bull?.fairValue).toBe(12);
  });
});

describe("stripJsonBlock — the web notes marker", () => {
  it("strips the notes start marker", () => {
    expect(stripJsonBlock(`${NOTES_START_MARKER}\n## Results\nFact.`)).not.toContain(NOTES_START_MARKER);
  });
});

describe("intrinsic values, buy prices and the computed margin", () => {
  const block = (scenario: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    sanitizeDeepValueResult({ method: "DCF", currency: "EUR", bull: scenario, base: scenario, bear: scenario, ...extra })!;

  it("reads the model's intrinsicValue, ignoring a fairValue beside it", () => {
    expect(block({ intrinsicValue: 100, fairValue: 70 }).base).toEqual({ intrinsic: 100, fairValue: 100 });
  });

  it("keeps both figures of a saved row, and the lone buy price of an older one", () => {
    expect(block({ fairValue: 70, intrinsic: 100 }).base).toEqual({ fairValue: 70, intrinsic: 100 });
    expect(block({ fairValue: 70 }).base).toEqual({ fairValue: 70 });
    expect(block({ intrinsicValue: "100" }).base).toBeUndefined();
  });

  it("says whether every scenario declares its intrinsic value", () => {
    const declared = block({ intrinsicValue: 100 }) as AnalystResult;
    expect(hasDeclaredIntrinsic(declared)).toBe(true);
    expect(hasDeclaredIntrinsic({ ...declared, bear: { fairValue: 70 } })).toBe(false);
  });

  it("keeps both judgments or none, the note capped at 400 characters", () => {
    const judgments = { cyclicality: "high", predictability: "low", note: "n".repeat(500) };
    expect(block({ intrinsicValue: 1 }, { judgments }).judgments).toEqual({ ...judgments, note: "n".repeat(400) });
    expect(block({ intrinsicValue: 1 }, { judgments: { ...judgments, note: 3 } }).judgments).toMatchObject({ note: "" });
    expect(block({ intrinsicValue: 1 }, { judgments: { ...judgments, predictability: " Low" } }).judgments).toMatchObject({ predictability: "low" });
    for (const bad of [{ ...judgments, cyclicality: "extreme" }, { cyclicality: "high", note: "" }, "high"]) {
      expect(block({ intrinsicValue: 1 }, { judgments: bad })).not.toHaveProperty("judgments");
    }
  });

  const margin = { percent: 25, factors: [{ code: "base", points: 15, value: null }, { code: "scenario_width", points: 5, value: 0.6 }, { code: "cyclical", points: 5, value: "high" }] };
  const saved = (marginOfSafety: unknown) => readSavedResult(JSON.stringify({ method: "DCF", currency: "EUR", base: { fairValue: 75, intrinsic: 100 }, marginOfSafety }))!;

  it("never keeps a margin the model wrote, and reads the server's back from the column", () => {
    expect(block({ intrinsicValue: 100 }, { marginOfSafety: margin })).not.toHaveProperty("marginOfSafety");
    expect(saved(margin).marginOfSafety).toEqual(margin);
    expect(saved(margin).base).toEqual({ fairValue: 75, intrinsic: 100 });
  });

  it("drops a malformed margin whole", () => {
    const withFactor = (factor: unknown) => ({ ...margin, factors: [...margin.factors, factor] });
    for (const bad of [
      { ...margin, percent: 55 },
      { ...margin, percent: "25" },
      { percent: 25 },
      withFactor({ code: "lucky", points: 5, value: null }),
      withFactor({ code: "small_cap", points: "5", value: null }),
      withFactor({ code: "small_cap", points: 5 }),
      withFactor({ code: "cyclical", points: 5, value: "extreme" }),
    ]) {
      expect(saved(bad)).not.toHaveProperty("marginOfSafety");
    }
  });
});
