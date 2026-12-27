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
const update = vi.fn();
const create = vi.fn();
vi.mock("@/generated/prisma/client", () => ({
  PrismaClient: class {
    analysis = { update };
    financialDataset = { create };
    $disconnect = async () => {};
  },
}));

vi.mock("@/e2e/support/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/e2e/support/env")>()),
  E2E_DB_URL: "libsql://example.turso.io",
}));

import { clearLenses, exportAnalysis, importDataset, marginsOfFolder, reliabilityOfExports, runComparison } from "@/scripts/comparison-run";

import { notValuable } from "./unvaluable-test-helpers";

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

describe("comparison-run import", () => {
  const importing = async (profile?: "regulated") => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "import-")), "export.json");
    const meta = { reportingCurrency: "EUR", units: "millions", latestPeriodLabel: null, fiscalYearEnd: null };
    const datasetMeta = { ticker: "QKKA", createdAt: "2026-01-01T00:00:00.000Z", origin: "web", pasteDatasetId: null, webDatasetId: null };
    fs.writeFileSync(file, JSON.stringify({ dataset: { ticker: "QKKA", origin: "web", dataJson: JSON.stringify({ meta, financials: [], multiples: [], estimates: [], peers: [], datasetMeta }) } }));
    create.mockReset().mockImplementation(async ({ data }: { data: object }) => ({ id: "ds1", ...data }));
    await importDataset(file, "file:invented.db", profile);
    return JSON.parse(create.mock.calls[0][0].data.dataJson).meta;
  };

  it("writes the classifier's profile on the dataset when it is given one, and leaves it alone otherwise", async () => {
    expect(await importing("regulated")).toMatchObject({ units: "millions", profile: "regulated", profileSource: "decider" });
    expect(await importing()).not.toHaveProperty("profile");
  });
});

describe("comparison-run lenses", () => {
  it("empties every column of the three lenses before a rerun, and only on a local file", async () => {
    // A resume skips a complete lens: one of the round before would pass for a new one.
    await expect(clearLenses("an1", REMOTE)).rejects.toThrow("refusing to run against database URL");
    expect(update).not.toHaveBeenCalled();
    await clearLenses("an1", "file:invented.db");
    const { where, data } = update.mock.calls[0][0];
    expect(where).toEqual({ id: "an1" });
    expect(Object.keys(data)).toHaveLength(21);
    for (const column of ["reviewMd", "optimistBlindJson", "qualityResultJson", "qualityFairValueBase"]) expect(data[column]).toBeNull();
    expect(Object.keys(data)).not.toContain("resultJson");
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
    // A run that could not value the stock: no margin of its own, and no sample for the others.
    fs.writeFileSync(path.join(folder, "QKKA-run3.json"), JSON.stringify({ derived: { price: 80, result: { method: "DCF", bull: scenario(900), base: scenario(800), bear: scenario(700), run: { unvaluable: ["methods_far"] } } } }));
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
describe("comparison-run reliability", () => {
  it("reads each export at the price saved with it, opening no database", () => {
    opened.mockReset();
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "reliability-"));
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.8, intrinsic });
    const file = path.join(folder, "QKKA-1.json");
    const analysis = {
      id: "a", mosPercent: 20, currency: "EUR", priceAtAnalysis: 60, priceCurrency: "EUR", runStatus: "done", fairValueBear: 60, fairValueBase: 80, fairValueBull: 100,
      resultJson: JSON.stringify({ method: "DCF", sector: "Test", currency: "EUR", bear: scenario(75), base: scenario(100), bull: scenario(125), run: { samples: [80, 100, 120].map((base) => ({ method: "DCF", bear: 1, base, bull: 200 })), failedGates: [] } }),
    };
    fs.writeFileSync(file, JSON.stringify({ analysis }));
    const rows = reliabilityOfExports([file]);
    // Finished, and it could not value the stock: neither figure exists, and that is no error.
    fs.writeFileSync(file, JSON.stringify({ analysis: { ...notValuable(), priceAtAnalysis: 8, priceCurrency: "EUR" } }));
    expect(reliabilityOfExports([file])).toEqual([{ file: "QKKA-1.json", price: 8, currency: "EUR", verdict: null, reliability: null }]);
    fs.writeFileSync(file, JSON.stringify({ analysis: { ...analysis, runStatus: "failed" } }));
    expect(() => reliabilityOfExports([file])).toThrow("no finished valuation to read");
    fs.rmSync(folder, { recursive: true });
    expect(rows).toEqual([{ file: "QKKA-1.json", price: 60, currency: "EUR", verdict: "buy", reliability: { level: "medium", reasons: ["samples_spread"] } }]);
    expect(opened).not.toHaveBeenCalled();
  });
});
