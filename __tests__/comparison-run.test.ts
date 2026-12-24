// @vitest-environment node
// The comparison-run script never opens a database that is not a local file: production is a
// libsql:// URL, and a wrong environment must stop it before it connects.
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

import { exportAnalysis, importDataset, runComparison } from "@/scripts/comparison-run";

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
