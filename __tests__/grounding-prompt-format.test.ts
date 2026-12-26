import { describe, it, expect } from "vitest";
import { formatGroundingForPrompt, formatLensGatesForPrompt, buildGroundingPromptContext, type GroundingPromptContext } from "@/lib/grounding/prompt-format";
import { computeMultipleStats, computeValuationGrid, computeMarketImplied, computeImpliedExpectations } from "@/lib/grounding/anchors";
import { computeBasisReconciliation } from "@/lib/grounding/basis";
import { checkReconciliation } from "@/lib/grounding/reconcile";
import { makeFinancialsRow, makeMultiplesRow, makeExtract, makeMeta } from "./grounding-test-helpers";
import type { GroundingBlock } from "@/types/grounding";
import type { Gate, GateCode } from "@/lib/grounding/postcheck";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import { pasteSource } from "@/lib/grounding/merge";

// Eni-shaped fixture, same numbers as grounding-postcheck.test.ts, so the anchors below
// are internally consistent (bridge inputs tie to the EV/EBITDA history). No
// marketCap/evSales/enterpriseValue data ⇒ kE unverifiable in THIS fixture — the
// basis-verified case (kE mismatch, Iren-shaped) is its own describe block below.
const EXTRACT = makeExtract({
  meta: makeMeta({ reportingCurrency: "EUR", units: "millions", latestPeriodLabel: "FY2025" }),
  financials: [
    makeFinancialsRow({ fiscalYear: 2025, ebitda: 14200, netDebt: 11500, minorityInterest: 3200, sharesDiluted: 3150 }),
  ],
  multiples: [2.4, 2.6, 2.9, 3.0, 3.2, 3.5, 3.8, 4.1, 4.6, 5.4].map((evEbitda, i) => makeMultiplesRow({ fiscalYear: 2016 + i, evEbitda })),
  peers: [{ ticker: "SHEL", companyName: "Shell plc", multiples: [makeMultiplesRow({ fiscalYear: 2025, evEbitda: 4.1 })] }],
});

const BLOCKS: GroundingBlock[] = [
  { id: "1", kind: "balance_sheet", text: "Net debt 11500, minorities 3200, shares 3150" },
  { id: "2", kind: "peer_valuation", peerTicker: "SHEL", text: "EV/EBITDA 4.1x" },
];

function buildContext(overrides: Partial<GroundingPromptContext> = {}): GroundingPromptContext {
  const basis = computeBasisReconciliation(EXTRACT);
  return {
    blocks: BLOCKS,
    extract: EXTRACT,
    basis,
    stats: computeMultipleStats(EXTRACT.multiples),
    grid: computeValuationGrid(EXTRACT, basis),
    marketImplied: computeMarketImplied(14.18, "EUR", EXTRACT, basis),
    impliedExpectations: computeImpliedExpectations(14.18, "EUR", EXTRACT, basis),
    warnings: checkReconciliation(EXTRACT, basis),
    researchNotes: null,
    ...overrides,
  };
}

describe("formatGroundingForPrompt", () => {
  it("renders sections in order: raw blocks, extract, anchors (basis reconciliation first)", () => {
    const text = formatGroundingForPrompt(buildContext());
    const authIdx = text.indexOf("AUTHORITATIVE FINANCIAL DATA");
    const extractIdx = text.indexOf("STRUCTURED EXTRACT");
    const anchorsIdx = text.indexOf("DETERMINISTIC ANCHORS");
    const basisIdx = text.indexOf("BASIS RECONCILIATION");
    expect(authIdx).toBeGreaterThanOrEqual(0);
    expect(extractIdx).toBeGreaterThan(authIdx);
    expect(anchorsIdx).toBeGreaterThan(extractIdx);
    // Basis reconciliation renders FIRST inside the anchors section.
    expect(basisIdx).toBeGreaterThan(anchorsIdx);
    expect(basisIdx).toBeLessThan(text.indexOf("EV/EBITDA (n=10)"));
  });

  it("labels each raw block by kind, and a peer block by its ticker", () => {
    const text = formatGroundingForPrompt(buildContext());
    expect(text).toContain("[Balance sheet]\nNet debt 11500, minorities 3200, shares 3150");
    expect(text).toContain("[Peer valuation — SHEL]\nEV/EBITDA 4.1x");
  });

  it("embeds the structured extract as parseable JSON", () => {
    const text = formatGroundingForPrompt(buildContext());
    const match = text.match(/```json\n([\s\S]*?)\n```/);
    expect(match).not.toBeNull();
    const parsed = JSON.parse(match![1]);
    expect(parsed.meta.reportingCurrency).toBe("EUR");
    expect(parsed.financials[0].ebitda).toBe(14200);
  });

  it("prints the rows only some companies have where they have a value, and the others always", () => {
    const printed = (row: object) => {
      const text = formatGroundingForPrompt(buildContext({ extract: makeExtract({ financials: [makeFinancialsRow({ fiscalYear: 2025, ...row })] }) }));
      return JSON.parse(text.match(/```json\n([\s\S]*?)\n```/)![1]).financials[0];
    };
    expect(printed({ tangibleBookValue: null })).not.toHaveProperty("tangibleBookValue");
    expect(printed({ tangibleBookValue: 1000 })).toHaveProperty("tangibleBookValue", 1000);
    expect(printed({})).toHaveProperty("ebitda", null);
  });

  it("states the EV/EBITDA stats (raw only, kE unverifiable here) and the current peer multiple with its fiscal year", () => {
    const text = formatGroundingForPrompt(buildContext());
    expect(text).toContain("EV/EBITDA (n=10)");
    // median of [2.4,2.6,2.9,3.0,3.2,3.5,3.8,4.1,4.6,5.4] via type-7 interpolation: "3.4x"
    // (computeMultipleStats itself is covered by grounding-anchors.test.ts; this just
    // asserts the formatter renders whatever it computes).
    expect(text).toContain("median 3.4x");
    expect(text).not.toContain("same-basis, applicable"); // kE null here — no adjusted line
    expect(text).toContain("Peer current EV/EBITDA: SHEL 4.1x (FY2025)");
  });

  it("states the UNVERIFIABLE basis reconciliation when kE is null", () => {
    const text = formatGroundingForPrompt(buildContext());
    expect(text).toContain("UNVERIFIABLE: the dataset's multiples table lacks EV/Revenue");
  });

  it("states the market-implied dual reading with the CONTROL-not-input reminder, using the real computed numbers", () => {
    const text = formatGroundingForPrompt(buildContext());
    // impliedOnStatement = (14.18×3150 + 11500 + 3200) / 14200 ≈ 4.18 (see grounding-postcheck.test.ts)
    expect(text).toContain("implies 4.18x EV/EBITDA on the income-statement basis");
    expect(text).toContain("basis unverified — no provider-basis read available");
    expect(text).toContain("CONTROL, not an input");
    expect(text).toContain("rigor item 10");
  });

  it("omits the WARNINGS section when there are none, and includes it (with the code + detail) when there are", () => {
    const clean = formatGroundingForPrompt(buildContext({ warnings: [] }));
    expect(clean).not.toContain("RECONCILIATION WARNINGS");

    const withWarning = formatGroundingForPrompt(
      buildContext({ warnings: [{ code: "share_count_jump", severity: "warn", fiscalYear: 2025, detail: "3300 → 3150 (4.5%)" }] })
    );
    expect(withWarning).toContain("RECONCILIATION WARNINGS");
    expect(withWarning).toContain("share_count_jump (FY2025) — 3300 → 3150 (4.5%)");
  });

  it("omits the AUTHORITATIVE FINANCIAL DATA section when blocks is empty (the analyst-lens case)", () => {
    const text = formatGroundingForPrompt(buildContext({ blocks: [] }));
    expect(text).not.toContain("AUTHORITATIVE FINANCIAL DATA");
    // The rest still renders — lenses still get extract + anchors + warnings.
    expect(text).toContain("STRUCTURED EXTRACT");
    expect(text).toContain("DETERMINISTIC ANCHORS");
  });

  it("the ANCHORS section is never omitted, even with zero history — the unverifiable basis notice is itself information the model must have", () => {
    const emptyExtract = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR" }) });
    const emptyBasis = computeBasisReconciliation(emptyExtract);
    const text = formatGroundingForPrompt(
      buildContext({ extract: emptyExtract, basis: emptyBasis, stats: [], grid: null, marketImplied: null, impliedExpectations: null, warnings: [] })
    );
    expect(text).toContain("DETERMINISTIC ANCHORS");
    expect(text).toContain("UNVERIFIABLE");
  });
});

describe("formatGroundingForPrompt — basis-verified fixture (Iren-shaped)", () => {
  const statementEbitda = 1353;
  const years = [
    { fiscalYear: 2020, kE: 0.81, evEbitda: 6.6 },
    { fiscalYear: 2021, kE: 0.82, evEbitda: 6.9 },
    { fiscalYear: 2022, kE: 0.83, evEbitda: 7.1 },
    { fiscalYear: 2023, kE: 0.83, evEbitda: 7.1 },
    { fiscalYear: 2024, kE: 0.84, evEbitda: 7.3 },
    { fiscalYear: 2025, kE: 0.85, evEbitda: 7.6 },
  ];
  const irenExtract = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
    financials: years.map((y) => makeFinancialsRow({ fiscalYear: y.fiscalYear, ebitda: statementEbitda })),
    multiples: years.map((y) => {
      const ebitdaProvider = y.kE * statementEbitda;
      return makeMultiplesRow({ fiscalYear: y.fiscalYear, evEbitda: y.evEbitda, enterpriseValue: y.evEbitda * ebitdaProvider });
    }),
  });
  const basis = computeBasisReconciliation(irenExtract);

  function irenContext(): GroundingPromptContext {
    return {
      blocks: [],
      extract: irenExtract,
      basis,
      stats: computeMultipleStats(irenExtract.multiples),
      grid: computeValuationGrid(irenExtract, basis),
      marketImplied: null,
      impliedExpectations: null,
      warnings: checkReconciliation(irenExtract, basis),
      researchNotes: null,
    };
  }

  it("renders the MANDATORY basis-mismatch variant with the haircut spelled out", () => {
    const text = formatGroundingForPrompt(irenContext());
    expect(text).toContain("NOT your judgment");
    expect(text).toContain("kE = 0.83");
    expect(text).toContain("FORBIDDEN to apply the raw table multiple (median 7.1x)");
    expect(text).toContain("same-basis equivalent is 5.9x");
    // The dataset may be a web research with no paste at all (wording fixed 2026-11-09).
    expect(text).toContain("the EBITDA underlying the dataset's multiples table is 17% LOWER than the EBITDA in\nthe dataset's income statement.");
    expect(text).not.toContain("pasted");
  });

  it("labels the EV/EBITDA stats with both the same-basis and provider-basis lines", () => {
    const text = formatGroundingForPrompt(irenContext());
    expect(text).toContain("EV/EBITDA (same-basis, applicable to the income-statement EBITDA; n=6)");
    expect(text).toContain("EV/EBITDA (provider basis — do NOT multiply by the income-statement EBITDA)");
  });
});

describe("buildGroundingPromptContext", () => {
  it("recomputes basis/stats/grid/marketImplied/impliedExpectations/warnings from the extract + price/currency, never trusting a pre-computed copy", () => {
    const ctx = buildGroundingPromptContext(BLOCKS, EXTRACT, 14.18, "EUR");
    expect(ctx.blocks).toBe(BLOCKS);
    expect(ctx.extract).toBe(EXTRACT);
    expect(ctx.basis).toEqual(computeBasisReconciliation(EXTRACT));
    expect(ctx.stats.find((s) => s.key === "evEbitda")?.n).toBe(10);
    expect(ctx.grid).not.toBeNull();
    // marketImplied.impliedOnStatement = (14.18×3150 + 11500 + 3200) / 14200 ≈ 4.18 (same fixture as postcheck tests)
    expect(ctx.marketImplied?.impliedOnStatement).toBeCloseTo(4.180774648, 6);
    expect(ctx.warnings).toEqual(checkReconciliation(EXTRACT, ctx.basis));
  });

  it("passes through an empty blocks array (the analyst-lens case) and a null price (best-effort quote failure)", () => {
    const ctx = buildGroundingPromptContext([], EXTRACT, null, "EUR");
    expect(ctx.blocks).toEqual([]);
    // No price to back out a market-implied read from — degrades to null, not a throw.
    expect(ctx.marketImplied).toBeNull();
    expect(ctx.impliedExpectations).toBeNull();
    // …and no currency to compare against, so no currency_mismatch either.
    expect(ctx.warnings.some((w) => w.code === "currency_mismatch")).toBe(false);
  });

  it("adds currency_mismatch to the warnings and explains the missing market-implied read in the anchors", () => {
    const ctx = buildGroundingPromptContext([], EXTRACT, 15, "USD"); // extract is EUR
    expect(ctx.marketImplied).toBeNull();
    expect(ctx.warnings).toContainEqual({ code: "currency_mismatch", severity: "warn", fiscalYear: null, detail: "EUR vs USD" });
    const text = formatGroundingForPrompt(ctx);
    expect(text).toContain("Market-implied: NOT computed — currency mismatch between the dataset's statements and the quote (EUR vs USD)");
    expect(text).toContain("Do not divide the current price by the dataset's per-share or EBITDA figures");
    expect(text).not.toContain("pasted");
    expect(text).toContain("currency_mismatch — EUR vs USD"); // the warnings section, too
  });
});

describe("formatGroundingForPrompt — reverse-engineering framing of the market-implied control", () => {
  // Iren-shaped with bridge inputs on the latest FY, so computeImpliedExpectations can solve
  // requiredEbitdaAtMedian (kE ≈ 0.83 verified via the Enterprise Value column).
  const years = [
    { fiscalYear: 2020, kE: 0.81, evEbitda: 6.6 },
    { fiscalYear: 2021, kE: 0.82, evEbitda: 6.9 },
    { fiscalYear: 2022, kE: 0.83, evEbitda: 7.1 },
    { fiscalYear: 2023, kE: 0.83, evEbitda: 7.1 },
    { fiscalYear: 2024, kE: 0.84, evEbitda: 7.3 },
    { fiscalYear: 2025, kE: 0.85, evEbitda: 7.6 },
  ];
  const extract = makeExtract({
    meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }),
    financials: years.map((y) => makeFinancialsRow({ fiscalYear: y.fiscalYear, ebitda: 1353, netDebt: 4411.6, minorityInterest: 0, sharesDiluted: 908.8 })),
    multiples: years.map((y) => makeMultiplesRow({ fiscalYear: y.fiscalYear, evEbitda: y.evEbitda, enterpriseValue: y.evEbitda * y.kE * 1353 })),
  });

  it("asks the model to reverse-engineer the price when the 'what must be true' read exists", () => {
    const text = formatGroundingForPrompt(buildGroundingPromptContext([], extract, 2.95, "EUR"));
    expect(text).toContain("report the GAP");
    expect(text).toContain('Then reverse-engineer it: use the "What must be true" read below');
    expect(text).toContain("What must be true for the current price to be right");
  });

  it("keeps the GAP-only framing (no dangling pointer) when there is no reverse-engineered read", () => {
    const text = formatGroundingForPrompt(buildContext()); // kE unverifiable ⇒ requiredEbitdaAtMedian null
    expect(text).toContain("report the GAP");
    expect(text).not.toContain("reverse-engineer it");
  });
});

describe("formatGroundingForPrompt — basis confidence and EV-bridge statements", () => {
  it("says 'Confidence: low' when kE is within tolerance but the per-year ratio is dispersed", () => {
    // per-year kE 0.9 / 1.0 / 1.1 ⇒ median 1.00 (same basis) but spread 0.20 > 0.10 ⇒ low
    const kEs = [0.9, 1.0, 1.1];
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "EUR" }),
      financials: kEs.map((_, i) => makeFinancialsRow({ fiscalYear: 2023 + i, ebitda: 1000 })),
      multiples: kEs.map((kE, i) => makeMultiplesRow({ fiscalYear: 2023 + i, evEbitda: 5, enterpriseValue: kE * 1000 * 5 })),
    });
    const ctx = buildGroundingPromptContext([], extract, null, "EUR");
    expect(ctx.basis.sameBasis).toBe(true);
    expect(ctx.basis.confidence).toBe("low");
    const text = formatGroundingForPrompt(ctx);
    expect(text).toContain("the multiples table and the income statement are on the same EBITDA basis");
    expect(text).toContain("Confidence: low (n=3, spread 0.20)");
  });

  it("no low-confidence caveat on a tight, well-populated same-basis read", () => {
    const kEs = [1.0, 1.0, 1.01];
    const extract = makeExtract({
      financials: kEs.map((_, i) => makeFinancialsRow({ fiscalYear: 2023 + i, ebitda: 1000 })),
      multiples: kEs.map((kE, i) => makeMultiplesRow({ fiscalYear: 2023 + i, evEbitda: 5, enterpriseValue: kE * 1000 * 5 })),
    });
    expect(formatGroundingForPrompt(buildGroundingPromptContext([], extract, null, "EUR"))).not.toContain("Confidence: low");
  });

  it("states the EV bridge is ASSUMED when kB can't be estimated", () => {
    // No marketCap / pe / pb anywhere, and no raw blocks: a web dataset reads the same.
    const text = formatGroundingForPrompt(buildContext({ blocks: [] }));
    expect(text).toContain("EV bridge basis: ASSUMED, not verified (kB treated as 1) — the dataset lacks the Market Cap / Enterprise Value");
    expect(text).not.toContain("the paste");
    expect(text).not.toContain("pasted");
  });

  it("states an observed kB and that the provider-basis reads already scale the bridge by it", () => {
    // kB = (4500 − 3700) / (500 + 200) = 800 / 700 ≈ 1.14
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "EUR" }),
      financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: 1000, netDebt: 500, minorityInterest: 200, sharesDiluted: 100 })],
      multiples: [makeMultiplesRow({ fiscalYear: 2025, evEbitda: 5, enterpriseValue: 4500, marketCap: 3700 })],
    });
    const text = formatGroundingForPrompt(buildGroundingPromptContext([], extract, null, "EUR"));
    expect(text).toContain("EV bridge basis: kB = 1.14 (observed from reported Market Cap / Enterprise Value)");
    expect(text).toContain("already scale the statement bridge by kB");
    expect(text).not.toContain("ASSUMED");
  });
});

describe("buildGroundingPromptContext — a stored dataset's warnings and provenance", () => {
  const conflict: ReconciliationWarning = { code: "value_conflict", severity: "warn", fiscalYear: 2025, detail: "ebitda: 14200 (income_statement #1) vs 15000 (other #2)" };

  it("joins the stored warnings to the recomputed ones, each once", () => {
    const recomputed = buildGroundingPromptContext(BLOCKS, EXTRACT, null, "EUR").warnings;
    const ctx = buildGroundingPromptContext(BLOCKS, EXTRACT, null, "EUR", [conflict, conflict, ...recomputed]);
    expect(ctx.warnings).toEqual([conflict, ...recomputed]);
  });

  it("names a failed block by its kind, not by its place in the editor", () => {
    const failed: ReconciliationWarning = { code: "block_extract_failed", severity: "warn", fiscalYear: null, detail: "cash_flow #3" };
    const text = formatGroundingForPrompt(buildGroundingPromptContext(BLOCKS, EXTRACT, null, "EUR", [failed]));
    expect(text).toContain("⚠ block_extract_failed — Cash flow block could not be transcribed");
    expect(text).not.toContain("#3");
  });

  it("prints the row sources as their own lines, never inside the extract JSON, and keeps the dataset metadata out", () => {
    const sourced = {
      ...EXTRACT,
      financials: EXTRACT.financials.map((f) => ({ ...f, sources: { ...f.sources, income: pasteSource("blk-1") } })),
      multiples: EXTRACT.multiples.map((m) => ({ ...m, source: pasteSource("blk-2") })),
      datasetMeta: { ticker: "AAA.MI", createdAt: "2026-10-27T09:00:00.000Z", origin: "paste", pasteDatasetId: null, webDatasetId: null },
    };
    const text = formatGroundingForPrompt(buildGroundingPromptContext(BLOCKS, sourced, null, "EUR"));
    expect(text).toContain('"ebitda": 14200');
    expect(text).not.toMatch(/sources|blockId|datasetMeta/);
    expect(text).toContain("FY2025 — income: paste");
  });
});

describe("formatLensGatesForPrompt", () => {
  const pass = (code: GateCode): Gate => ({ code, status: "pass", detail: "ok" });
  const HEAD = "--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS (computed in code — NOT a judgment) ---";

  it("lists the failed repairable gates alone, and counts the others of the list", () => {
    const gates: Gate[] = [
      { code: "horizon_consistent", status: "fail", detail: "bull 2027 · base 2026 · bear 2026" },
      { code: "bear_breaks_price", status: "fail", detail: "bear 80.00 · price 60.00" },
      { code: "multiple_vs_market", status: "fail", detail: "base 8.00x · market 8.00x" },
      ...(["units_match", "scenario_order", "probabilities", "fixed_inputs", "kill_price"] as const).map(pass),
      { code: "basis_same", status: "unavailable", detail: "no dataset" },
      { code: "cross_check_basis", status: "unavailable", detail: "no dataset" },
      { code: "cost_of_capital", status: "fail", detail: "Ke 8.40 (declared 8.90)" },
      pass("method_distinct"),
    ];
    expect(formatLensGatesForPrompt(gates)).toBe(
      [
        HEAD,
        "FAIL horizon_consistent — bull 2027 · base 2026 · bear 2026",
        "FAIL cost_of_capital — Ke 8.40 (declared 8.90)",
        "A repair redoes the sum: correct the piece the check names, then recompute every value built on it and let the value move. Never change a year, a label or a multiple so that the old value comes back.",
        "horizon_consistent: bring the scenarios to one year. A scenario that changes year takes THAT year's own driver (the figure you expect for it, not the one you had for the other year) and the multiple you would apply to it, and its value is recomputed from the two.",
        "5 checks passed, 2 could not be computed.",
        "--- END GATES ---",
      ].join("\n")
    );
  });

  it("lets a beta the lens argued for stand, and says so only when its inputs failed", () => {
    const text = formatLensGatesForPrompt([{ code: "fixed_inputs", status: "fail", detail: "beta 1.20 vs 0.90" }]);
    expect(text).toContain("FAIL fixed_inputs — beta 1.20 vs 0.90\nA repair redoes the sum: ");
    expect(text).not.toContain("horizon_consistent:");
    expect(text).toContain("comes back.\nfixed_inputs: a beta between 0.3 and 2.5 that your Phase-1 rationale argued for may stay as it is; repair it if you gave no reason or it is outside that range, and never by moving the difference into extraPremium. The premium, a risk-free rate FIXED INPUTS gives and the shares (today's count, as the check prints it) are never yours to choose.");
    expect(formatLensGatesForPrompt([{ code: "kill_price", status: "fail", detail: "x" }])).not.toContain("fixed_inputs:");
  });

  it("asks for no recomputed value when the check is of a name, a weight or the kill price", () => {
    const fail = (code: Gate["code"]): Gate => ({ code, status: "fail", detail: "x" });
    expect(formatLensGatesForPrompt([fail("units_match"), fail("probabilities"), fail("kill_price")])).not.toContain("A repair redoes the sum");
    expect(formatLensGatesForPrompt([fail("units_match"), fail("cost_of_capital")])).toContain("A repair redoes the sum");
  });

  it("says no check failed when only a gate of the market did", () => {
    expect(formatLensGatesForPrompt([pass("scenario_order"), { code: "bear_breaks_price", status: "fail", detail: "x" }])).toBe(
      `${HEAD}\nNo check failed on your Phase-1 numbers.\n1 checks passed, 0 could not be computed.\n--- END GATES ---`
    );
  });
});
