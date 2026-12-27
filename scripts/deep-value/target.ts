// Where the /deep-value command writes: the one place that decides it (2026-12-26). Without
// `--produzione` it is always an isolated SQLite file outside the repository; with it, the
// database the env files name, and never a local file passed off as production.
//
// It must run BEFORE lib/db.ts is imported: that module reads TURSO_DATABASE_URL when it is
// loaded, so cli.ts calls useTarget first and loads every module of the app afterwards.
// No import of the app here, on purpose.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";

export type Target = { kind: "prove" | "produzione"; url: string; proveDir: string };

export type TargetOptions = {
  /** Where the isolated database and the exports live. Default: DEEP_VALUE_PROVE_DIR, else ~/Documents/stock-analysis-runs/prove. */
  proveDir?: string;
  /** The folder whose .env and .env.local name production. Default: the repo root. A test passes an empty one. */
  envDir?: string;
};

export const REPO_ROOT = path.resolve(__dirname, "..", "..");

export function defaultProveDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.DEEP_VALUE_PROVE_DIR ?? path.join(os.homedir(), "Documents", "stock-analysis-runs", "prove");
}

/** Fills `env` from `.env`, then `.env.local` (whose values replace the first file's), writing
 *  only the variables `env` does not have: the process environment wins, then .env.local,
 *  then .env, as in Next.js. `tsx` loads neither file by itself. */
export function loadEnvFiles(env: NodeJS.ProcessEnv, envDir: string = REPO_ROOT): void {
  const fromFiles: Record<string, string | undefined> = {};
  for (const name of [".env", ".env.local"]) {
    const file = path.join(envDir, name);
    if (fs.existsSync(file)) Object.assign(fromFiles, parseEnv(fs.readFileSync(file, "utf8")));
  }
  for (const [key, value] of Object.entries(fromFiles)) {
    if (env[key] === undefined && value !== undefined) env[key] = value;
  }
}

/** Fixes the database for this process. Without `--produzione` it is always the isolated file;
 *  with it, the URL the env names, and never a local file passed off as production.
 *  @throws with `--produzione` when no remote URL is named. */
export function useTarget(argv: string[], env: NodeJS.ProcessEnv = process.env, options: TargetOptions = {}): Target {
  const proveDir = options.proveDir ?? defaultProveDir(env);
  if (!argv.includes("--produzione")) {
    const url = `file:${path.join(proveDir, "prove.db")}`;
    env.TURSO_DATABASE_URL = url;
    env.TURSO_AUTH_TOKEN = "";
    env.DATABASE_URL = url;
    return { kind: "prove", url, proveDir };
  }
  // Precedence: the process environment, then .env.local, then .env, as in Next.js.
  // Every variable missing from `env` is filled in; the scripts use TURSO_* and DEEP_VALUE_USER_EMAIL.
  loadEnvFiles(env, options.envDir);
  const url = env.TURSO_DATABASE_URL;
  if (!url || url.startsWith("file:")) throw new Error("--produzione: TURSO_DATABASE_URL manca o è un file locale");
  return { kind: "produzione", url, proveDir };
}

/** Every write goes through here: an URL that is not a file needs the flag.
 *  @throws on a remote database without `--produzione`. */
export function assertWritable(target: Target, argv: string[]): void {
  if (!target.url.startsWith("file:") && !argv.includes("--produzione")) {
    throw new Error("scrittura rifiutata: il database non è un file locale e manca --produzione");
  }
}
