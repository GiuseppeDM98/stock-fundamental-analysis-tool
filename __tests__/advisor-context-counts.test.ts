import { describe, it, expect } from "vitest";
import { advisorContextCounts } from "@/lib/advisor-context-counts";

describe("advisorContextCounts", () => {
  it("counts open lots and finished analyses only, as the prompt receives them", () => {
    const positions = [{ closedAt: null }, { closedAt: "2026-01-10T00:00:00.000Z" }, {}];
    const analyses = [{ runStatus: "done" }, { runStatus: null }, {}, { runStatus: "running" }, { runStatus: "failed" }];
    expect(advisorContextCounts(positions, analyses)).toEqual({ positions: 2, analyses: 3 });
  });

  it("counts nothing for an answer that is not a list (an error body)", () => {
    expect(advisorContextCounts({ error: "x" }, null)).toEqual({ positions: 0, analyses: 0 });
  });
});
