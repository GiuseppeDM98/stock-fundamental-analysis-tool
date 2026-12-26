// The facts block the web update closes its notes with: read, stripped and printed.
import { describe, it, expect } from "vitest";
import { formatUpdateFactsForPrompt, parseUpdateFacts, stripUpdateFacts } from "@/lib/report/update-facts";

// Invented, round figures.
const FACTS = {
  riskFree: { value: 3.45, asOf: "2026-11-02", source: "https://example.com/btp" },
  beta: { value: 0.9, kind: "company", asOf: "2026-11-01", source: "https://example.com/beta" },
  netDebt: { value: 400, perimeter: "leases included", asOf: "2026-06-30", source: "https://example.com/h1" },
  sharesOutstanding: { value: 100, asOf: "2026-06-30", source: "https://example.com/shares" },
};
const fence = (value: unknown) => "```json\n" + JSON.stringify(value, null, 2) + "\n```";
const PROSE = "## 1. After the dataset\n- Revenue 600.";
const NOTES = `${PROSE}\n\n${fence(FACTS)}`;

describe("parseUpdateFacts", () => {
  it("reads the four facts from the closing block", () => {
    expect(parseUpdateFacts(NOTES)).toEqual(FACTS);
  });

  it("reads a member without a numeric value as null, and the others as they are", () => {
    const facts = parseUpdateFacts(`${PROSE}\n\n${fence({ ...FACTS, beta: { kind: "company" }, netDebt: { value: "400" } })}`);
    expect(facts?.beta).toBeNull();
    expect(facts?.netDebt).toBeNull();
    expect(parseUpdateFacts(`${PROSE}\n\n${fence({ ...FACTS, sharesOutstanding: { value: 0 } })}`)?.sharesOutstanding).toBeNull();
    expect(facts?.riskFree?.value).toBe(3.45);
  });

  it("is null for notes with no block, a broken one, or a last block that names none of the facts", () => {
    expect(parseUpdateFacts(PROSE)).toBeNull();
    expect(parseUpdateFacts(null)).toBeNull();
    expect(parseUpdateFacts(`${PROSE}\n\n\`\`\`json\n{ "riskFree": \n\`\`\``)).toBeNull();
    expect(parseUpdateFacts(`${PROSE}\n\n${fence({ revenue: 600 })}`)).toBeNull();
    // Still streaming: the fence is open.
    expect(parseUpdateFacts(`${PROSE}\n\n\`\`\`json\n{ "riskFree": null`)).toBeNull();
  });

  it("reads the last block when the notes hold another one", () => {
    const notes = `${PROSE}\n\n${fence({ riskFree: { value: 9 } })}\n\nMore prose.\n\n${fence(FACTS)}`;
    expect(parseUpdateFacts(notes)?.riskFree?.value).toBe(3.45);
  });

  it("drops a rate written as a fraction instead of rescaling it", () => {
    const at = (value: number) => parseUpdateFacts(fence({ ...FACTS, riskFree: { value } }))?.riskFree?.value;
    expect(at(0.0345)).toBeUndefined();
    expect(at(3.45)).toBe(3.45);
    expect(at(345)).toBeUndefined();
  });

  it("keeps only an ISO date, and drops an address too long to be followed instead of cutting it", () => {
    const read = (over: object) => parseUpdateFacts(fence({ ...FACTS, riskFree: { value: 3.45, ...over } }))?.riskFree;
    expect(read({ asOf: "2026-11-02T10:00:00Z" })?.asOf).toBe("2026-11-02");
    expect(read({ asOf: "2026-11" })?.asOf).toBe("2026-11");
    for (const asOf of ["September 30, 2026", "2026/09/30", "2026-9-30", "2026-09-3", "2026-09-301", "2026 09 30", "2026-06 30", "2026 Q3", "2026.09.30", "2026 Sep 30", "2026-06.30"]) expect(read({ asOf })?.asOf).toBeNull();
    for (const asOf of ["2026-06-30 (H1 report)", "2026-06-30, unaudited", "2026-06-30 10:00", "2026-06-30 9 months"]) expect(read({ asOf })?.asOf).toBe("2026-06-30");
    const long = `https://example.com/${"a".repeat(400)}`;
    expect(read({ source: long })?.source).toBe(long);
    expect(read({ source: long.repeat(6) })?.source).toBeNull();
  });

  it("hands the beta back to the model when the one found is outside the plausible range", () => {
    const prompt = (value: number) => formatUpdateFactsForPrompt(parseUpdateFacts(fence({ ...FACTS, beta: { value, kind: "company" } })), 5.5);
    expect(prompt(0.149)).toContain("- Beta: 0.149 — company (as of undated, no source) — NOT a fixed input: outside the plausible range 0.3–2.5, so do not use it.");
    expect(prompt(2.6)).toContain("NOT a fixed input");
    // Negative or absurd: refused with its figure, never «not found».
    for (const value of [-0.05, 0, 12]) expect(prompt(value)).toContain(`- Beta: ${value} — company (as of undated, no source) — NOT a fixed input`);
    expect(formatUpdateFactsForPrompt(parseUpdateFacts(fence({ ...FACTS, beta: null })), 5.5)).toContain("- Beta: not found by the research step: state your own, between 0.3 and 2.5");
    for (const value of [0.3, 0.9, 2.5]) expect(prompt(value)).not.toContain("NOT a fixed input");
  });

  it("keeps a sector beta apart from the company's, and an impossible one to refuse it by name", () => {
    expect(parseUpdateFacts(fence({ ...FACTS, beta: { value: 1.2, kind: "sector" } }))?.beta).toMatchObject({ value: 1.2, kind: "sector" });
    expect(parseUpdateFacts(fence({ ...FACTS, beta: { value: 12, kind: "company" } }))?.beta).toMatchObject({ value: 12 });
  });
});

describe("stripUpdateFacts", () => {
  it("removes the block, and leaves notes without one unchanged", () => {
    expect(stripUpdateFacts(NOTES)).toBe(PROSE);
    expect(stripUpdateFacts(PROSE)).toBe(PROSE);
    const other = `${PROSE}\n\n${fence({ revenue: 600 })}`;
    expect(stripUpdateFacts(other)).toBe(other);
  });

  it("keeps the prose between two blocks", () => {
    const stripped = stripUpdateFacts(`${fence({ revenue: 600 })}\n\nMore prose.\n\n${fence(FACTS)}`);
    expect(stripped).toContain("More prose.");
    expect(stripped).toContain('"revenue": 600');
    expect(stripped).not.toContain("riskFree");
  });

  it("reads and strips the block when the server appended lines after it, and keeps those lines", () => {
    const tail = "\n\n_[Partial update: the search-round limit was reached.]_\n\n_[Answered by another model.]_";
    expect(parseUpdateFacts(NOTES + tail)?.sharesOutstanding?.value).toBe(100);
    expect(stripUpdateFacts(NOTES + tail)).toBe(PROSE + tail);
  });
});

describe("formatUpdateFactsForPrompt", () => {
  it("prints each fact with its date and source, and the premium as a constant", () => {
    const text = formatUpdateFactsForPrompt(parseUpdateFacts(NOTES), 5.5);
    expect(text).toContain("- Risk-free rate: 3.45% — 10-year government bond yield (as of 2026-11-02, https://example.com/btp)");
    expect(text).toContain("- Beta: 0.9 — company (as of 2026-11-01");
    expect(text).toContain("- Most recent net debt: 400 — leases included (as of 2026-06-30");
    expect(text).toContain("- Equity risk premium: 5.5 percentage points — a constant of this tool");
  });

  it("says «not found» for a missing fact, and still prints the premium", () => {
    const text = formatUpdateFactsForPrompt(null, 5.5);
    expect(text.match(/not found by the research step/g)).toHaveLength(4);
    expect(text).toContain("- Equity risk premium: 5.5");
  });
});
