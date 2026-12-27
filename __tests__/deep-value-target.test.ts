// @vitest-environment node
// Where the /deep-value command writes. Every URL here is invented: no connection is opened.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assertWritable, defaultProveDir, loadEnvFiles, useTarget } from "@/scripts/deep-value/target";

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "dv-target-"));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

// An environment of the test's own: the real one is never read nor written here.
const envOf = (vars: Record<string, string> = {}) => ({ ...vars }) as NodeJS.ProcessEnv;

const REMOTE = "libsql://esempio-uno.example.test";
const OTHER_REMOTE = "libsql://esempio-due.example.test";

describe("useTarget", () => {
  it("without --produzione points every database variable at the isolated file, whatever the environment says", () => {
    const env = envOf({ TURSO_DATABASE_URL: REMOTE, TURSO_AUTH_TOKEN: "segreto", DATABASE_URL: REMOTE });
    const target = useTarget(["stato", "AAA"], env, { proveDir: dir, envDir: dir });
    const url = `file:${path.join(dir, "prove.db")}`;
    expect(target).toEqual({ kind: "prove", url, proveDir: dir });
    expect(env).toMatchObject({ TURSO_DATABASE_URL: url, DATABASE_URL: url, TURSO_AUTH_TOKEN: "" });
  });

  it("without --produzione never reads the env files", () => {
    fs.writeFileSync(path.join(dir, ".env.local"), `TURSO_DATABASE_URL=${REMOTE}\n`);
    const env = envOf({});
    expect(useTarget([], env, { proveDir: dir, envDir: dir }).url.startsWith("file:")).toBe(true);
  });

  it("with --produzione refuses a local file passed off as production, and a missing URL", () => {
    expect(() => useTarget(["--produzione"], envOf({ TURSO_DATABASE_URL: "file:./dev.db" }), { proveDir: dir, envDir: dir })).toThrow(/--produzione/);
    expect(() => useTarget(["--produzione"], envOf(), { proveDir: dir, envDir: dir })).toThrow(/--produzione/);
  });

  it("with --produzione a variable already in the environment wins over the files", () => {
    fs.writeFileSync(path.join(dir, ".env"), `TURSO_DATABASE_URL=${OTHER_REMOTE}\n`);
    fs.writeFileSync(path.join(dir, ".env.local"), `TURSO_DATABASE_URL=${OTHER_REMOTE}\n`);
    const env = envOf({ TURSO_DATABASE_URL: REMOTE });
    expect(useTarget(["--produzione"], env, { proveDir: dir, envDir: dir })).toEqual({ kind: "produzione", url: REMOTE, proveDir: dir });
  });

  it("with --produzione .env.local wins over .env, and the other variables are filled in", () => {
    fs.writeFileSync(path.join(dir, ".env"), `TURSO_DATABASE_URL=${OTHER_REMOTE}\nTURSO_AUTH_TOKEN=uno\n`);
    fs.writeFileSync(path.join(dir, ".env.local"), `TURSO_DATABASE_URL="${REMOTE}"\nDEEP_VALUE_USER_EMAIL=prova@example.test\n`);
    const env = envOf({});
    expect(useTarget(["--produzione"], env, { proveDir: dir, envDir: dir }).url).toBe(REMOTE);
    expect(env).toMatchObject({ TURSO_AUTH_TOKEN: "uno", DEEP_VALUE_USER_EMAIL: "prova@example.test" });
  });
});

describe("loadEnvFiles", () => {
  it("does nothing in a folder with no env file", () => {
    const env = envOf({ A: "1" });
    loadEnvFiles(env, dir);
    expect(env).toEqual({ A: "1" });
  });
});

describe("assertWritable", () => {
  it("refuses a database that is not a local file without the flag, before any connection", () => {
    expect(() => assertWritable({ kind: "prove", url: REMOTE, proveDir: dir }, ["chiudi"])).toThrow(/scrittura rifiutata/);
    expect(() => assertWritable({ kind: "produzione", url: REMOTE, proveDir: dir }, [])).toThrow(/scrittura rifiutata/);
  });

  it("lets a local file through, and a remote one with the flag", () => {
    expect(() => assertWritable({ kind: "prove", url: `file:${path.join(dir, "prove.db")}`, proveDir: dir }, [])).not.toThrow();
    expect(() => assertWritable({ kind: "produzione", url: REMOTE, proveDir: dir }, ["--produzione"])).not.toThrow();
  });
});

describe("defaultProveDir", () => {
  it("is DEEP_VALUE_PROVE_DIR when set, else a folder outside the repository", () => {
    expect(defaultProveDir(envOf({ DEEP_VALUE_PROVE_DIR: dir }))).toBe(dir);
    expect(defaultProveDir(envOf())).toBe(path.join(os.homedir(), "Documents", "stock-analysis-runs", "prove"));
  });
});
