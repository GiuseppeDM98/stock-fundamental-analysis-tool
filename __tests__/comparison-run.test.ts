// @vitest-environment node
// The comparison-run script never opens a database that is not a local file: production is a
// libsql:// URL, and a wrong environment must stop it before it connects.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";

const opened = vi.fn();
vi.mock("@prisma/adapter-libsql", () => ({
  PrismaLibSql: class {
    constructor(options: unknown) {
      opened(options);
    }
  },
}));
vi.mock("@/generated/prisma/client", () => ({ PrismaClient: class {} }));

vi.mock("@/e2e/support/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/e2e/support/env")>()),
  E2E_DB_URL: "libsql://example.turso.io",
}));

import { exportAnalysis, importDataset, marginsOfFolder, runComparison } from "@/scripts/comparison-run";

const REMOTE = "libsql://example.turso.io";

describe("comparison-run", () => {
  beforeEach(() => opened.mockReset());

  it("import refuses a database that is not a local file, before opening it", async () => {
    await expect(importDataset("export.json", REMOTE)).rejects.toThrow("comparison-run import: refusing to run against database URL");
    expect(opened).not.toHaveBeenCalled();
  });

  it("run refuses it before signing in, so before any paid call", async () => {
    await expect(runComparison("AAA", "ds1")).rejects.toThrow("comparison-run run: refusing to run against database URL");
    expect(opened).not.toHaveBeenCalled();
  });

  it("export refuses it too, and writes nothing", async () => {
    await expect(exportAnalysis("an1", "never-written.json", REMOTE)).rejects.toThrow("comparison-run export: refusing to run against database URL");
    expect(opened).not.toHaveBeenCalled();
  });
});

describe("comparison-run margin", () => {
  beforeEach(() => opened.mockReset());

  it("applies the rule to every exported run, a ticker's runs standing in for its samples", () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "margin-"));
    const scenario = (intrinsicPerShare: number) => ({ fairValue: 0, bridge: { shares: 10, intrinsicPerShare } });
    // Invented: worth 100 and 120 (20 / 110 = 18% apart), 10 million shares at 80.
    const write = (name: string, base: number) =>
      fs.writeFileSync(path.join(folder, name), JSON.stringify({ dataset: { units: "millions" }, derived: { price: 80, result: { method: "DCF", units: "thousands", bull: scenario(base + 20), base: scenario(base), bear: scenario(base - 20) } } }));
    write("QKKA-run2.json", 120);
    write("QKKA-run1.json", 100);
    fs.writeFileSync(path.join(folder, "QKKA-research.json"), "{}");

    const { QKKA } = marginsOfFolder(folder);
    fs.rmSync(folder, { recursive: true });
    expect(QKKA.map((r) => r.run)).toEqual([1, 2]);
    // 15, and 5 for the spread; 800 million on the dataset's scale is no small cap.
    expect(QKKA.map((r) => r.margin.percent)).toEqual([20, 20]);
    // Run 1 buys at 75 with 25% and at 80 with 20%.
    expect([QKKA[0].verdictAt25, QKKA[0].verdict]).toEqual(["watch", "buy"]);
    expect(opened).not.toHaveBeenCalled();
  });
});
