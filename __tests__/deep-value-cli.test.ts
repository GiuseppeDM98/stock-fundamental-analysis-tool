// @vitest-environment node
// The commands of /deep-value on a throwaway `file:` database, with the schema applied as the
// e2e tooling applies it. Every figure, company and address is invented. The command must not
// call a model, not even through an import of an import: the three modules that hold a client
// are replaced by ones that throw when loaded, and every case below still passes.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/client", () => {
  throw new Error("lib/ai/client must not be loaded by the /deep-value command");
});
vi.mock("@/lib/ai/tool-loop", () => {
  throw new Error("lib/ai/tool-loop must not be loaded by the /deep-value command");
});
vi.mock("@/lib/ai/profile-decider", () => {
  throw new Error("lib/ai/profile-decider must not be loaded by the /deep-value command");
});
const getQuoteMock = vi.fn();
vi.mock("@/lib/yahoo-client", () => ({ getQuote: (...args: unknown[]) => getQuoteMock(...args) }));

import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma/client";
import { reportRequest, updateRequest, valuationRequest } from "@/lib/ai/deep-value-requests";
import { buildLensContext, lensBlindRequest, lensFinalRequest, lensReconcileRequest, storedBlind } from "@/lib/ai/lens-requests";
import { datasetProfile } from "@/lib/grounding/method-rule";
import { buildGroundingPromptContext } from "@/lib/grounding/prompt-format";
import { ANALYST_COLUMNS } from "@/lib/report/consensus";
import { readSavedResult } from "@/lib/report/parse-deep-value-json";
import { readValuation } from "@/lib/report/valuation-read";
import { useTarget, type Target } from "@/scripts/deep-value/target";
import { ANALYST_ANGLES, type AnalystAngle, type SavedAnalysis } from "@/types/analysis";
import { makeExtract, makeMeta, threeYears } from "./grounding-test-helpers";

type Commands = typeof import("@/scripts/deep-value/commands");
type Ctx = { target: Target; workDir: string };

const MODEL = "modello-di-sessione";
const SAVED_ENV = { TURSO_DATABASE_URL: process.env.TURSO_DATABASE_URL, TURSO_AUTH_TOKEN: process.env.TURSO_AUTH_TOKEN, DATABASE_URL: process.env.DATABASE_URL };

let root: string;
let ctx: Ctx;
let commands: Commands;
let db: PrismaClient;
let userId: string;
let server: http.Server;
let base: string;

const QUOTE = { ticker: "X", shortName: "Società Inventata SpA", currency: "EUR", exchange: "MIL", region: "EU", regularMarketPrice: 10, regularMarketChange: 0, regularMarketChangePercent: 0, marketCap: null, sharesOutstanding: null, quoteType: "EQUITY", fetchedAt: "2026-01-01T00:00:00.000Z" };

beforeAll(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "dv-cli-"));
  // The target first, the app's modules after: lib/db.ts reads its URL when it is loaded.
  const target = useTarget([], process.env, { proveDir: path.join(root, "prove") });
  ctx = { target, workDir: path.join(root, "out") };
  commands = await import("@/scripts/deep-value/commands");
  await commands.prepara(ctx);
  ({ db } = await import("@/lib/db"));
  userId = await commands.resolveUserId(target);
  getQuoteMock.mockImplementation(async (ticker: string) => ({ ...QUOTE, ticker }));

  server = http.createServer((req, res) => {
    const url = req.url ?? "";
    if (url.startsWith("/vietato")) return res.writeHead(403).end("no");
    if (url.startsWith("/vuoto")) return res.writeHead(200, { "content-type": "text/html" }).end("");
    if (url.startsWith("/rinvio")) return res.writeHead(302, { location: "/arrivo.pdf" }).end();
    if (url.startsWith("/generico")) return res.writeHead(200, { "content-type": "application/octet-stream" }).end("%PDF-1.7 documento inventato");
    if (url.startsWith("/enorme")) return res.writeHead(200, { "content-type": "application/pdf", "content-length": String(90 * 1024 * 1024) }).end("x");
    if (url.startsWith("/muto")) return;
    if (url.startsWith("/gonfio")) {
      // No declared length: only the bytes say how long it is.
      res.writeHead(200, { "content-type": "application/pdf" });
      res.write(Buffer.alloc(3000));
      return res.end();
    }
    res.writeHead(200, { "content-type": url.endsWith(".pdf") ? "application/pdf" : "text/html; charset=utf-8" }).end(`documento inventato ${url}`);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 240_000);

afterAll(async () => {
  server?.closeAllConnections();
  await new Promise((resolve) => server?.close(resolve));
  await db?.$disconnect();
  Object.assign(process.env, SAVED_ENV);
  for (const [key, value] of Object.entries(SAVED_ENV)) if (value === undefined) delete process.env[key];
  try {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // On Windows the database file can stay locked until the worker exits: the folder is in
    // the system's temporary directory, and what it holds is invented.
  }
});

// ─── Helpers ─────────────────────────────────────────────────────────────────────────────────

const dirOf = (ticker: string) => path.join(ctx.workDir, ticker);
const researchDir = (ticker: string) => path.join(dirOf(ticker), "research");
const fenced = (value: unknown) => `Diario della ricerca: ho aperto i documenti e letto i prospetti.\n\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\``;
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const registry = (ticker: string) =>
  (fs.existsSync(path.join(dirOf(ticker), "docs", "registro.jsonl")) ? fs.readFileSync(path.join(dirOf(ticker), "docs", "registro.jsonl"), "utf8") : "")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { part: string | null; url: string; finalUrl: string; file: string; sha256: string; bytes: number });
const datasetCount = (ticker: string) => db.financialDataset.count({ where: { userId, ticker } });

const financialRow = (fiscalYear: number, income: string) => ({
  fiscalYear,
  revenue: 1000 + (fiscalYear - 2023) * 100,
  ebitda: 200 + (fiscalYear - 2023) * 20,
  ebit: 150,
  netIncome: 90,
  eps: 0.9,
  sharesDiluted: 100,
  dividendsPerShare: 0.3,
  totalEquity: 600,
  netDebt: 300,
  cfo: 150,
  capex: -60,
  freeCashFlow: 90,
  sharesOutstanding: 100,
  sourceIds: { income, balance: "ar25", cashFlow: "ar25" },
});

/** The three answers of a research, as agents would write them: a diary, then the JSON. */
function researchAnswers(ticker: string, cited: { opened: string; neverOpened?: string }) {
  const sources = [
    { id: "ar25", url: cited.opened, title: "Relazione annuale 2025", asOf: "2025", kind: "annual_report" },
    ...(cited.neverOpened ? [{ id: "pr23", url: cited.neverOpened, title: "Comunicato 2023", asOf: "2023", kind: "press_release" }] : []),
  ];
  const statements = {
    meta: { reportingCurrency: "EUR", units: "millions", latestPeriodLabel: "FY2025", fiscalYearEnd: "December", notes: "EBITDA come riportato." },
    sources,
    financials: [financialRow(2023, cited.neverOpened ? "pr23" : "ar25"), financialRow(2024, "ar25"), financialRow(2025, "ar25")],
  };
  const market = { notes: "Multipli dal sito della società.", sources: [sources[0]], multiples: [{ fiscalYear: 2025, evEbitda: 8, pe: 12, sourceId: "ar25" }], peers: [] };
  const estimates = { notes: "Stime pubblicate.", sources: [sources[0]], estimates: [{ fiscalYear: 2026, revenue: 1300, ebitda: 260, sourceId: "ar25" }] };
  write(path.join(researchDir(ticker), "statements.md"), fenced(statements));
  write(path.join(researchDir(ticker), "market.md"), fenced(market));
  write(path.join(researchDir(ticker), "estimates.md"), fenced(estimates));
}

/** A research ready to be closed: the quote, the profile, the documents downloaded, the answers. */
async function researchReady(ticker: string, options: { neverOpened?: string; profile?: string } = {}) {
  await commands.quotazione(ctx, ticker);
  await commands.profilo(ctx, ticker, options.profile ?? "operating");
  await commands.scarica(ctx, ticker, `${base}/${ticker}/relazione.pdf`, { parte: "statements" });
  researchAnswers(ticker, { opened: `${base}/${ticker}/relazione.pdf?utm_source=newsletter`, neverOpened: options.neverOpened });
}

const storedDataset = async (id: string) => {
  const row = await db.financialDataset.findUniqueOrThrow({ where: { id } });
  return { data: JSON.parse(row.dataJson), warnings: JSON.parse(row.warningsJson ?? "[]") as { code: string; detail: string }[], research: JSON.parse(row.researchJson ?? "null") };
};

// ─── The research ────────────────────────────────────────────────────────────────────────────

describe("scarica", () => {
  it("saves the document under a name of its own and records it in the registry", async () => {
    const out = (await commands.scarica(ctx, "SCA", `${base}/bilancio.pdf`, { parte: "statements" })) as { file: string; bytes: number };
    const [row] = registry("SCA");
    expect(fs.readFileSync(out.file)).toHaveLength(out.bytes);
    expect(path.basename(out.file)).toMatch(/^1-[0-9a-f]{8}\.pdf$/);
    expect(row).toMatchObject({ part: "statements", url: `${base}/bilancio.pdf`, finalUrl: `${base}/bilancio.pdf`, bytes: out.bytes });
    expect(row.sha256).toBe(createHash("sha256").update(fs.readFileSync(out.file)).digest("hex"));
  });

  it("leaves neither a file nor a registry row on a 403, an empty body, an unknown part or an address that is not http(s)", async () => {
    const before = registry("SCA").length;
    const files = fs.readdirSync(path.join(dirOf("SCA"), "docs")).length;
    await expect(commands.scarica(ctx, "SCA", `${base}/vietato`)).rejects.toThrow(/stato 403/);
    await expect(commands.scarica(ctx, "SCA", `${base}/vuoto`)).rejects.toThrow(/vuoto/);
    await expect(commands.scarica(ctx, "SCA", `${base}/bilancio.pdf`, { parte: "bilanci" })).rejects.toThrow(/parte sconosciuta/);
    await expect(commands.scarica(ctx, "SCA", "file:///etc/passwd")).rejects.toThrow(/http/);
    expect(registry("SCA")).toHaveLength(before);
    expect(fs.readdirSync(path.join(dirOf("SCA"), "docs"))).toHaveLength(files);
  });

  it("refuses a document over 80 MB and one that does not answer in time, leaving nothing behind", async () => {
    const before = registry("SCA").length;
    await expect(commands.scarica(ctx, "SCA", `${base}/enorme`)).rejects.toThrow(/80 MB/);
    await expect(commands.scarica(ctx, "SCA", `${base}/muto`, { timeoutMs: 200 })).rejects.toThrow(/tempo scaduto/);
    await expect(commands.scarica(ctx, "SCA", `${base}/gonfio`, { maxBytes: 1000 })).rejects.toThrow(/80 MB/);
    expect(await commands.scarica(ctx, "SCA", `${base}/gonfio`, { maxBytes: 3000 })).toMatchObject({ bytes: 3000 });
    fs.writeFileSync(path.join(dirOf("SCA"), "docs", "registro.jsonl"), registry("SCA").slice(0, before).map((row) => `${JSON.stringify(row)}\n`).join(""));
    expect(registry("SCA")).toHaveLength(before);
  });

  it("names a PDF by its first bytes when the site serves it as a generic download with no extension", async () => {
    const out = (await commands.scarica(ctx, "SCA", `${base}/generico`)) as { file: string };
    expect(out.file.endsWith(".pdf")).toBe(true);
  });

  it("follows a redirect and records both the address asked and the one reached", async () => {
    await commands.scarica(ctx, "SCA", `${base}/rinvio`);
    expect(registry("SCA").at(-1)).toMatchObject({ part: null, url: `${base}/rinvio`, finalUrl: `${base}/arrivo.pdf` });
  });
});

describe("misura", () => {
  it("writes one entry per part, replaces only that part, and takes a missing count as 0", async () => {
    await commands.misura(ctx, "MIS", "statements", { ms: 300_000, ricerche: 7 });
    await commands.misura(ctx, "MIS", "market", { ms: 200_000 });
    await commands.misura(ctx, "MIS", "statements", { ms: 100_000, ricerche: 2 });
    expect(JSON.parse(fs.readFileSync(path.join(researchDir("MIS"), "stats.json"), "utf8"))).toEqual({
      statements: { searches: 2, durationMs: 100_000 },
      market: { searches: 0, durationMs: 200_000 },
    });
  });

  it("refuses an unknown part, a negative or fractional number, and a missing duration", async () => {
    await expect(commands.misura(ctx, "MIS", "profile", { ms: 1 })).rejects.toThrow(/parte sconosciuta/);
    await expect(commands.misura(ctx, "MIS", "market", { ms: -1 })).rejects.toThrow(/--ms/);
    await expect(commands.misura(ctx, "MIS", "market", { ms: 10, ricerche: 1.5 })).rejects.toThrow(/--ricerche/);
    await expect(commands.misura(ctx, "MIS", "market", {})).rejects.toThrow(/--ms/);
  });
});

describe("ricerca-prompt and profilo", () => {
  it("asks the classifier with the app's prompt, and stops the statements on a company it does not know", async () => {
    await commands.quotazione(ctx, "PRF");
    const asked = (await commands.ricercaPrompt(ctx, "PRF", "profile")) as { agente: boolean; files: { system: string; user: string }; risposta: string };
    expect(asked.agente).toBe(true);
    expect(fs.readFileSync(asked.files.system, "utf8")).toContain("You classify a listed company into ONE valuation profile");
    const user = fs.readFileSync(asked.files.user, "utf8");
    expect(user).toContain("Società Inventata SpA (PRF)");
    expect(user).toContain('"profile": "operating|financial|regulated|holding"');

    await expect(commands.ricercaPrompt(ctx, "PRF", "statements")).rejects.toThrow(/manca il profilo/);
    write(asked.risposta, JSON.stringify({ known: false, profile: "operating", reason: "I do not know this company." }));
    await expect(commands.ricercaPrompt(ctx, "PRF", "statements")).rejects.toThrow(/non è deciso/);
    expect(fs.existsSync(path.join(researchDir("PRF"), "profile.json"))).toBe(false);
    // An answer that is not JSON is an undecided one too.
    write(asked.risposta, "It is probably a bank.");
    await expect(commands.ricercaPrompt(ctx, "PRF", "statements")).rejects.toThrow(/non è deciso/);
  });

  it("after `profilo <T> financial` the statements ask for a bank's rows, and the profile is the user's", async () => {
    await commands.profilo(ctx, "PRF", "financial");
    const prompt = (await commands.ricercaPrompt(ctx, "PRF", "statements")) as { files: { system: string; user: string } };
    expect(fs.readFileSync(prompt.files.system, "utf8")).toContain("THIS COMPANY IS A BANK OR AN INSURER");
    expect(fs.readFileSync(prompt.files.user, "utf8")).toContain("Research Società Inventata SpA (PRF");
    expect(JSON.parse(fs.readFileSync(path.join(researchDir("PRF"), "profile.json"), "utf8"))).toEqual({ profile: "financial", profileSource: "user", profileReason: null });
  });

  it("a classifier that knows the company decides the profile, cut to what a dataset keeps", async () => {
    await commands.quotazione(ctx, "PRG");
    const asked = (await commands.ricercaPrompt(ctx, "PRG", "profile")) as { risposta: string };
    write(asked.risposta, '```json\n{"known": true, "profile": "regulated", "reason": "Its tariff is set by a regulator."}\n```');
    const prompt = (await commands.ricercaPrompt(ctx, "PRG", "statements")) as { files: { system: string } };
    expect(fs.readFileSync(prompt.files.system, "utf8")).toContain("REGULATED NETWORK");
    expect(JSON.parse(fs.readFileSync(path.join(researchDir("PRG"), "profile.json"), "utf8"))).toEqual({ profile: "regulated", profileSource: "decider", profileReason: "Its tariff is set by a regulator." });
  });

  it("market and estimates are built on what the statements declared", async () => {
    await researchReady("PRM");
    const prompt = (await commands.ricercaPrompt(ctx, "PRM", "market")) as { files: { user: string }; risposta: string };
    expect(fs.readFileSync(prompt.files.user, "utf8")).toContain("report in EUR, in millions, fiscal year end December, latest period FY2025, fiscal years 2023, 2024, 2025");
    expect(prompt.risposta).toBe(path.join(researchDir("PRM"), "market.md"));
    // Asked again, the answer an earlier agent left is gone: a new agent that wrote nothing closes nothing.
    expect(fs.existsSync(prompt.risposta)).toBe(false);
    fs.rmSync(path.join(researchDir("PRM"), "statements.md"));
    await expect(commands.ricercaPrompt(ctx, "PRM", "estimates")).rejects.toThrow(/statements: il file manca/);
  });

  it("refuses a profile off the list, and an unknown step", async () => {
    await expect(commands.profilo(ctx, "PRF", "bank")).rejects.toThrow(/profilo sconosciuto/);
    await expect(commands.ricercaPrompt(ctx, "PRF", "peers")).rejects.toThrow(/passo sconosciuto/);
  });

  it("a new research moves the earlier one aside: its answers no longer close anything, and two in a row leave two folders", async () => {
    await researchReady("PRV");
    await commands.ricercaPrompt(ctx, "PRV", "profile");
    // The folders are new and empty: the statements of the run before are not read.
    await commands.profilo(ctx, "PRV", "operating");
    await expect(commands.ricercaChiudi(ctx, "PRV", { modello: MODEL })).rejects.toThrow(/statements: il file manca/);
    expect(await datasetCount("PRV")).toBe(0);
    researchAnswers("PRV", { opened: `${base}/PRV/relazione.pdf` });
    await commands.ricercaPrompt(ctx, "PRV", "profile");
    const kept = fs.readdirSync(path.join(dirOf("PRV"), "precedenti"));
    expect(kept).toHaveLength(2);
    expect(fs.existsSync(path.join(dirOf("PRV"), "precedenti", kept[0], "research", "statements.md"))).toBe(true);
    expect(fs.readdirSync(researchDir("PRV")).filter((name) => name.endsWith(".md") && !name.includes("profile"))).toEqual([]);
  });
});

describe("ricerca-chiudi", () => {
  it("verifies a source only against the registry: a cited address never downloaded is unverified, with its warning", async () => {
    const neverOpened = "https://esempio.example.test/comunicato-2023";
    await researchReady("RCA", { neverOpened });
    const out = (await commands.ricercaChiudi(ctx, "RCA", { modello: MODEL })) as { datasetId: string; unverified: string[]; warnings: { code: string; detail: string }[]; scartate: unknown[]; saltate: string[] };
    expect(out.unverified).toEqual([neverOpened]);
    expect(out.warnings).toContainEqual(expect.objectContaining({ code: "source_unverified", detail: neverOpened }));
    expect(out.scartate).toEqual([]);
    expect(out.saltate).toEqual([]);
    const { data, research } = await storedDataset(out.datasetId);
    const byYear = Object.fromEntries(data.financials.map((row: { fiscalYear: number; sources: { income: { verified: boolean } } }) => [row.fiscalYear, row.sources.income.verified]));
    // 2025 cites the downloaded page with a tracking query: the same page. 2023 cites one nobody downloaded.
    expect(byYear).toEqual({ 2023: false, 2024: true, 2025: true });
    // The model is the catalog id the app's research runs on; who answered is the session.
    expect(research).toMatchObject({ model: "claude-sonnet-5-5", servedBy: `claude-code:${MODEL}`, effort: "high", unverifiedSources: [neverOpened] });
    expect(data.meta).toMatchObject({ profile: "operating", profileSource: "user" });
  });

  it("counts searches, fetches and duration per part, from `misura` and from the registry", async () => {
    await researchReady("RCB");
    await commands.scarica(ctx, "RCB", `${base}/RCB/comunicato.html`, { parte: "statements" });
    await commands.scarica(ctx, "RCB", `${base}/RCB/multipli.html`, { parte: "market" });
    await commands.scarica(ctx, "RCB", `${base}/RCB/stime.html`, { parte: "estimates" });
    await commands.scarica(ctx, "RCB", `${base}/RCB/senza-parte.html`);
    await commands.misura(ctx, "RCB", "statements", { ms: 300_000, ricerche: 7 });
    await commands.misura(ctx, "RCB", "market", { ms: 200_000, ricerche: 3 });
    await commands.misura(ctx, "RCB", "estimates", { ms: 100_000, ricerche: 2 });
    const out = (await commands.ricercaChiudi(ctx, "RCB", { modello: MODEL })) as { datasetId: string };
    const { research } = await storedDataset(out.datasetId);
    expect(research).toMatchObject({ searches: 12, durationMs: 600_000, fetches: 4 });
    expect(research.parts).toEqual([
      { part: "statements", status: "done", searches: 7, fetches: 2, durationMs: 300_000 },
      { part: "market", status: "done", searches: 3, fetches: 1, durationMs: 200_000 },
      { part: "estimates", status: "done", searches: 2, fetches: 1, durationMs: 100_000 },
    ]);
  });

  it("a registry row whose file changed is discarded, and its source is no longer verified", async () => {
    await researchReady("RCC");
    const [row] = registry("RCC");
    fs.appendFileSync(path.join(dirOf("RCC"), "docs", row.file), "manomesso");
    const out = (await commands.ricercaChiudi(ctx, "RCC", { modello: MODEL })) as { datasetId: string; scartate: { url: string; motivo: string }[]; unverified: string[] };
    expect(out.scartate).toEqual([expect.objectContaining({ url: `${base}/RCC/relazione.pdf`, motivo: "la dimensione non torna" })]);
    expect(out.unverified).toEqual([`${base}/RCC/relazione.pdf?utm_source=newsletter`]);
  });

  it("a file of the same size with other bytes is discarded too: the fingerprint is checked", async () => {
    await researchReady("RCI");
    const [row] = registry("RCI");
    const file = path.join(dirOf("RCI"), "docs", row.file);
    fs.writeFileSync(file, Buffer.alloc(fs.statSync(file).size, "x"));
    const out = (await commands.ricercaChiudi(ctx, "RCI", { modello: MODEL })) as { scartate: { motivo: string }[]; unverified: string[] };
    expect(out.scartate).toEqual([expect.objectContaining({ motivo: "l'impronta non torna" })]);
    expect(out.unverified).toHaveLength(1);
  });

  it("after a redirect a source is verified by the address asked and by the one reached", async () => {
    await commands.quotazione(ctx, "RCL");
    await commands.profilo(ctx, "RCL", "operating");
    await commands.scarica(ctx, "RCL", `${base}/rinvio`, { parte: "statements" });
    // 2023 cites the address asked, the other years the one the download arrived at.
    researchAnswers("RCL", { opened: `${base}/arrivo.pdf`, neverOpened: `${base}/rinvio` });
    const out = (await commands.ricercaChiudi(ctx, "RCL", { modello: MODEL })) as { unverified: string[] };
    expect(out.unverified).toEqual([]);
  });

  it("names every failed part and writes nothing: a missing file is not a skipped part", async () => {
    await researchReady("RCD");
    fs.rmSync(path.join(researchDir("RCD"), "estimates.md"));
    await expect(commands.ricercaChiudi(ctx, "RCD", { modello: MODEL })).rejects.toThrow(/estimates: il file manca/);
    write(path.join(researchDir("RCD"), "estimates.md"), fenced({ notes: null, sources: [], estimates: "nessuna" }));
    await expect(commands.ricercaChiudi(ctx, "RCD", { modello: MODEL })).rejects.toThrow(/estimates: rifiutato dallo schema/);
    fs.rmSync(path.join(researchDir("RCD"), "estimates.md"));
    fs.rmSync(path.join(researchDir("RCD"), "market.md"));
    const both = commands.ricercaChiudi(ctx, "RCD", { modello: MODEL });
    await expect(both).rejects.toThrow(/market: il file manca/);
    await expect(both).rejects.toThrow(/estimates: il file manca/);
    expect(await datasetCount("RCD")).toBe(0);
  });

  it("with --salta the part is recorded as skipped, with the warning on the dataset", async () => {
    await researchReady("RCE");
    // A page of the statements downloaded under the part that is then skipped: still opened.
    fs.rmSync(path.join(dirOf("RCE"), "docs"), { recursive: true });
    await commands.scarica(ctx, "RCE", `${base}/RCE/relazione.pdf`, { parte: "estimates" });
    fs.rmSync(path.join(researchDir("RCE"), "estimates.md"));
    const out = (await commands.ricercaChiudi(ctx, "RCE", { modello: MODEL, salta: ["estimates"] })) as { datasetId: string; saltate: string[]; unverified: string[] };
    expect(out.saltate).toEqual(["estimates"]);
    expect(out.unverified).toEqual([]);
    const { data, warnings, research } = await storedDataset(out.datasetId);
    expect(warnings).toContainEqual({ code: "research_part_skipped", severity: "info", fiscalYear: null, detail: "estimates" });
    expect(data.estimates).toEqual([]);
    expect(data.multiples).toHaveLength(1);
    expect(research.parts).toContainEqual({ part: "estimates", status: "skipped", searches: 0, fetches: 0, durationMs: 0 });
    // What `stato` says of a reused dataset.
    const state = (await commands.stato(ctx, ["RCE"])) as { titoli: { dataset: { saltate: string[]; profileSource: string } }[] };
    expect(state.titoli[0].dataset).toMatchObject({ saltate: ["estimates"], profileSource: "user" });
  });

  it("a skip does not excuse another part, the statements are never skipped, and the model is required", async () => {
    await researchReady("RCF");
    write(path.join(researchDir("RCF"), "market.md"), fenced({ notes: null, sources: "x", multiples: [], peers: [] }));
    await expect(commands.ricercaChiudi(ctx, "RCF", { modello: MODEL, salta: ["estimates"] })).rejects.toThrow(/market: rifiutato dallo schema/);
    await expect(commands.ricercaChiudi(ctx, "RCF", { modello: MODEL, salta: ["statements"] })).rejects.toThrow(/mai i bilanci/);
    await expect(commands.ricercaChiudi(ctx, "RCF", { modello: MODEL, salta: ["peers"] })).rejects.toThrow(/--salta peers/);
    await expect(commands.ricercaChiudi(ctx, "RCF", {})).rejects.toThrow(/--modello/);
    expect(await datasetCount("RCF")).toBe(0);
  });

  it("statements without a financial row stop the ticker", async () => {
    await researchReady("RCG");
    write(path.join(researchDir("RCG"), "statements.md"), fenced({ meta: { reportingCurrency: "EUR", units: "millions", latestPeriodLabel: null, fiscalYearEnd: null, notes: null }, sources: [{ id: "a", url: `${base}/x`, title: "x", asOf: null, kind: "other" }], financials: [] }));
    await expect(commands.ricercaChiudi(ctx, "RCG", { modello: MODEL })).rejects.toThrow(/statements: nessun dato finanziario/);
  });

  it("`profilo --dataset` writes the owner's choice on a saved dataset", async () => {
    await researchReady("RCH");
    const { datasetId } = (await commands.ricercaChiudi(ctx, "RCH", { modello: MODEL })) as { datasetId: string };
    await commands.profilo(ctx, "RCH", "holding", { dataset: datasetId });
    expect((await storedDataset(datasetId)).data.meta).toMatchObject({ profile: "holding", profileSource: "user" });
    await expect(commands.profilo(ctx, "RCH", "holding", { dataset: "non-esiste" })).rejects.toThrow(/non trovato/);
    // The choice describes the company: the next research of the ticker asks no classifier.
    expect(await commands.ricercaPrompt(ctx, "RCH", "profile")).toEqual({ agente: false, profilo: "holding" });
    expect(JSON.parse(fs.readFileSync(path.join(researchDir("RCH"), "profile.json"), "utf8"))).toMatchObject({ profile: "holding", profileSource: "user" });
    expect(fs.existsSync(path.join(researchDir("RCH"), "profile.system.md"))).toBe(false);
  });
});

// ─── The run ─────────────────────────────────────────────────────────────────────────────────

const MINUTE_MS = 60_000;
const FACTS = '```json\n{"riskFree":{"value":3.5,"asOf":"2026-11-02","source":"https://example.com/btp"},"beta":{"value":0.9,"asOf":"2026-11-02","source":"https://example.com/beta"},"netDebt":{"value":300,"asOf":"2025-12-31","source":"https://example.com/ar"},"sharesOutstanding":{"value":100,"asOf":"2025-12-31","source":"https://example.com/ar"}}\n```';
const NOTES = `## 1. Dopo il dataset\nNiente di pubblicato dopo l'esercizio 2025.\n\n${FACTS}`;

/** A valuation sample around `baseValue`; `extra` is what an agent might add of its own. */
function sample(baseValue: number, extra: Record<string, unknown> = {}): string {
  const scenario = (value: number, probability: number) => ({ intrinsicValue: value, probability });
  return `Memo del campione a ${baseValue}.\n\n\`\`\`json\n${JSON.stringify({ method: "DCF", sector: "Industrials", currency: "EUR", units: "millions", bull: scenario(baseValue * 1.3, 0.25), base: scenario(baseValue, 0.5), bear: scenario(baseValue * 0.7, 0.25), ...extra })}\n\`\`\``;
}

const sections = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `## ${from + i}. Sezione ${from + i}\nTesto della sezione ${from + i}.`).join("\n\n");
const rowOf = (id: string) => db.analysis.findUniqueOrThrow({ where: { id } });
const savedOf = (row: Awaited<ReturnType<typeof rowOf>>) => ({ ...row, createdAt: row.createdAt.toISOString(), runStartedAt: row.runStartedAt?.toISOString() ?? null }) as unknown as SavedAnalysis;

/** A lens's context as the verify route builds it, from the row, its dataset and the quote the lens committed on (12, read at its first phase). */
async function expectedLens(id: string, angle: "skeptic" | "optimist" | "quality") {
  const { readLensRow } = await import("@/lib/analyses-store");
  const { readAnalysisGrounding } = await import("@/lib/datasets/store");
  const row = (await readLensRow(id, userId, angle))!;
  return buildLensContext({
    row,
    angle,
    language: "Italiano",
    grounding: (await readAnalysisGrounding(userId, row))!,
    quote: { price: 12, currency: "EUR" },
    currentDate: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
  })!;
}

/** The run's texts as the app's route builds them for a phase, from the row and its stored dataset alone. */
async function expectedTexts(id: string) {
  const { getFinancialDataset } = await import("@/lib/datasets/store");
  const row = await rowOf(id);
  const stored = (await getFinancialDataset(userId, row.datasetId!))!;
  const price = row.priceAtAnalysis ?? 0;
  const currency = row.priceCurrency ?? "USD";
  const profile = readSavedResult(row.resultJson)?.run?.profile ?? datasetProfile(stored.dataset);
  return {
    ticker: row.ticker,
    companyName: row.companyName,
    language: row.reportLanguage ?? "English",
    currentDate: row.createdAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
    currentPrice: price,
    currency,
    grounding: buildGroundingPromptContext(stored.blocks, stored.dataset, price, currency, stored.warnings, stored.research?.notes ?? null, profile),
    updateNotesMd: row.updateNotesMd,
    resultJson: row.resultJson,
    valuationMemo: row.valuationMemo,
    reportMd: row.reportMd,
    mosPercent: row.mosPercent,
  };
}

describe("a run, from `avvia` to the lenses", () => {
  const T = "RUN";
  let datasetId: string;
  let analysisId: string;
  const answer = (name: string, text: string) => write(path.join(dirOf(T), "phases", name), text);

  beforeAll(async () => {
    await researchReady(T);
    ({ datasetId } = (await commands.ricercaChiudi(ctx, T, { modello: MODEL })) as { datasetId: string });
  });

  it("`avvia` refuses a quote older than 30 minutes, a missing model and another ticker's dataset, and creates no row", async () => {
    const quoteFile = path.join(dirOf(T), "quote.json");
    const fresh = fs.readFileSync(quoteFile, "utf8");
    write(quoteFile, JSON.stringify({ ...JSON.parse(fresh), fetchedAt: new Date(Date.now() - 2 * 3_600_000).toISOString() }));
    await expect(commands.avvia(ctx, T, datasetId, { modello: MODEL })).rejects.toThrow(/30 minuti/);
    write(quoteFile, fresh);
    await expect(commands.avvia(ctx, T, datasetId, {})).rejects.toThrow(/--modello/);
    await commands.quotazione(ctx, "ALTRO");
    await expect(commands.avvia(ctx, "ALTRO", datasetId, { modello: MODEL })).rejects.toThrow(/non di ALTRO/);
    expect(await db.analysis.count({ where: { userId } })).toBe(0);
  });

  it("`avvia` creates the row as the app does, and says who produces it", async () => {
    // The price is the one of quote.json, read when the command says: 11 here, while a new quote would say 10.
    const quoteFile = path.join(dirOf(T), "quote.json");
    write(quoteFile, JSON.stringify({ ...JSON.parse(fs.readFileSync(quoteFile, "utf8")), regularMarketPrice: 11 }));
    ({ analysisId } = (await commands.avvia(ctx, T, datasetId, { modello: MODEL })) as { analysisId: string });
    expect(await rowOf(analysisId)).toMatchObject({ ticker: T, runStatus: "running", runPhase: "update", aiModel: `claude-code:${MODEL}`, aiEffort: "high", priceAtAnalysis: 11, priceCurrency: "EUR", reportLanguage: "Italiano", datasetId });
    const state = (await commands.stato(ctx, [T])) as { titoli: { da: string }[] };
    expect(state.titoli[0].da).toBe("update");
  });

  it("update: only the text after the marker reaches the row; a missing marker or facts block writes nothing", async () => {
    // A run started three days ago: its prompts carry its own date, never today's.
    await db.analysis.update({ where: { id: analysisId }, data: { createdAt: new Date(Date.now() - 3 * 86_400_000) } });
    const { files, risposta } = (await commands.prompt(ctx, analysisId, "update")) as { files: { system: string; messages: string }; risposta: string };
    const expected = updateRequest(await expectedTexts(analysisId));
    expect(fs.readFileSync(files.system, "utf8")).toBe(expected.system);
    expect(JSON.parse(fs.readFileSync(files.messages, "utf8"))).toEqual(expected.messages);
    expect(expected.system).toContain("financial research assistant");
    expect(expected.messages[0].content).toContain("EBITDA come riportato.");
    expect(risposta).toBe(path.join(dirOf(T), "phases", "update.answer.md"));
    await expect(commands.chiudi(ctx, analysisId, "update", [answer("u-senza.md", NOTES)])).rejects.toThrow(/manca il marcatore/);
    await expect(commands.chiudi(ctx, analysisId, "update", [answer("u-fatti.md", "<!--notes-->\n## 1. Solo prosa")])).rejects.toThrow(/blocco json dei fatti/);
    await expect(commands.chiudi(ctx, analysisId, "update", [path.join(dirOf(T), "phases", "non-c-e.md")])).rejects.toThrow(/manca/);
    expect((await rowOf(analysisId)).updateNotesMd).toBeNull();
    await commands.chiudi(ctx, analysisId, "update", [answer("update.answer.md", `Cerco le notizie.\n<!--notes-->${NOTES}`)]);
    expect(await rowOf(analysisId)).toMatchObject({ updateNotesMd: NOTES, runPhase: "valuation", runStartedAt: null });
  });

  it("valuation: under three valid samples the row is left as it was, and the same phase closes later", async () => {
    // The warnings saved with the dataset reach the valuation: one is planted for this prompt.
    const datasetRow = await db.financialDataset.findUniqueOrThrow({ where: { id: datasetId } });
    await db.financialDataset.update({ where: { id: datasetId }, data: { warningsJson: JSON.stringify([{ code: "ebitda_derived", severity: "warn", fiscalYear: 2025, detail: "EBITDA ricostruito dal test." }]) } });
    const { files, risposta } = (await commands.prompt(ctx, analysisId, "valuation")) as { files: { system: string; messages: string }; risposta: string[] };
    const expected = valuationRequest(await expectedTexts(analysisId), "operating");
    await db.financialDataset.update({ where: { id: datasetId }, data: { warningsJson: datasetRow.warningsJson } });
    expect(JSON.stringify(expected)).toContain("EBITDA ricostruito dal test.");
    expect(fs.readFileSync(files.system, "utf8")).toBe(expected.system);
    expect(JSON.parse(fs.readFileSync(files.messages, "utf8"))).toEqual(expected.messages);
    expect(expected.messages[0].content).toContain("METHOD RULE");
    expect(risposta.map((file) => path.basename(file))).toEqual([1, 2, 3, 4, 5].map((n) => `valuation.${n}.answer.md`));
    const before = await rowOf(analysisId);
    const weak = [answer("campione-1.md", sample(10)), answer("campione-2.md", sample(12)), answer("campione-3.md", "Non riesco a valutarla."), answer("campione-4.md", sample(11, { currency: "" })), answer("campione-5.md", sample(13, { bear: undefined }))];
    await expect(commands.chiudi(ctx, analysisId, "valuation", weak)).rejects.toThrow(/2 campioni validi su 5/);
    // A path given by hand that leads nowhere is named: it is a mistake, not a sample that failed.
    await expect(commands.chiudi(ctx, analysisId, "valuation", [weak[0], weak[1], "phases/mai-scritto.md"])).rejects.toThrow(/il file della risposta manca: phases\/mai-scritto\.md/);
    // An empty answer is a lost sample, and the refusal says which.
    await expect(commands.chiudi(ctx, analysisId, "valuation", [weak[0], weak[1], answer("bianco.md", "  ")])).rejects.toThrow(/2 campioni validi su 3.*senza risposta: 3/);
    // A phase ahead of the row is refused, and one behind it is never asked again.
    await expect(commands.chiudi(ctx, analysisId, "report1", [answer("presto.md", `<!--report-->${sections(1, 4)}`)])).rejects.toThrow(/non è alla fase report1/);
    await expect(commands.prompt(ctx, analysisId, "update")).rejects.toThrow(/la fase update è già scritta.*alla fase valuation/);
    // With no paths and no answers there is nothing to close.
    for (const name of fs.readdirSync(path.join(dirOf(T), "phases"))) if (/^valuation\.\d\.answer\.md$/.test(name)) fs.rmSync(path.join(dirOf(T), "phases", name));
    await expect(commands.chiudi(ctx, analysisId, "valuation", [])).rejects.toThrow(/nessuna risposta della valutazione/);
    // Six files, or one answer passed twice, are refused before anything is weighed.
    const six = [10, 11, 12, 13, 14, 15].map((value, i) => answer(`sei.${i}.md`, sample(value)));
    await expect(commands.chiudi(ctx, analysisId, "valuation", six)).rejects.toThrow(/al più 5/);
    await expect(commands.chiudi(ctx, analysisId, "valuation", [six[0], six[0], six[1]])).rejects.toThrow(/due volte/);
    await expect(commands.chiudi(ctx, analysisId, "valuation", [six[0], answer("copia.md", sample(10)), six[1]])).rejects.toThrow(/due volte/);
    expect(await rowOf(analysisId)).toEqual(before);
    // Asking the phase again removes what the earlier agents answered.
    answer("valuation.1.answer.md", sample(10));
    answer("valuation.answer.md", sample(10));
    await commands.prompt(ctx, analysisId, "valuation");
    expect(fs.readdirSync(path.join(dirOf(T), "phases")).filter((name) => name.startsWith("valuation") && name.endsWith(".answer.md"))).toEqual([]);

    // An agent that writes the server's own fields is ignored in them.
    const five = [16, 12, 14, 15, 13].map((value, i) => answer(`valuation.${i + 1}.answer.md`, sample(value, { marginOfSafety: { percent: 1, factors: [] }, run: { samples: [], failedGates: [] }, contract: 99, bull: { intrinsicValue: value * 1.3, probability: 0.25, fairValue: 999 } })));
    const out = (await commands.chiudi(ctx, analysisId, "valuation", five)) as { chosenSample: number; mosPercent: number; validSamples: number };
    expect(out).toMatchObject({ chosenSample: 3, validSamples: 5 });
    const row = await rowOf(analysisId);
    const result = readSavedResult(row.resultJson)!;
    expect(row).toMatchObject({ runPhase: "report1", runStartedAt: null, mosPercent: out.mosPercent, currency: "EUR", valuationMethod: "DCF" });
    expect(result.run?.samples.map((s) => s.base)).toEqual([12, 13, 14, 15, 16]);
    expect(result.marginOfSafety?.percent).toBe(out.mosPercent);
    expect(out.mosPercent).toBeGreaterThanOrEqual(15);
    // The buy prices are the code's: intrinsic less the computed margin, never 999.
    expect(row.fairValueBase).toBeCloseTo(14 * (1 - out.mosPercent / 100), 10);
    expect(row.fairValueBull).toBeCloseTo(14 * 1.3 * (1 - out.mosPercent / 100), 10);
    expect(row.valuationMemo).toBe("Memo del campione a 14.");
  });

  it("report: each half is saved without its marker, the second continues the first, and the report has ten sections", async () => {
    await expect(commands.prompt(ctx, analysisId, "report2")).rejects.toThrow(/prima metà/);
    const first = (await commands.prompt(ctx, analysisId, "report1")) as { files: { system: string; messages: string } };
    const expectedFirst = reportRequest(await expectedTexts(analysisId), 1);
    expect(fs.readFileSync(first.files.system, "utf8")).toBe(expectedFirst.system);
    expect(JSON.parse(fs.readFileSync(first.files.messages, "utf8"))).toEqual(expectedFirst.messages);
    await expect(commands.chiudi(ctx, analysisId, "report1", [answer("r-senza.md", sections(1, 4))])).rejects.toThrow(/manca il marcatore/);
    await commands.chiudi(ctx, analysisId, "report1", [answer("report1.answer.md", `Ecco il report.\n<!--report-->\n${sections(1, 4)}`)]);
    expect(await rowOf(analysisId)).toMatchObject({ reportMd: `\n${sections(1, 4)}`, runPhase: "report2", runStatus: "running" });

    const { files } = (await commands.prompt(ctx, analysisId, "report2")) as { files: { system: string; messages: string } };
    const messages = JSON.parse(fs.readFileSync(files.messages, "utf8")) as { role: string; content: string }[];
    const expectedSecond = reportRequest(await expectedTexts(analysisId), 2);
    expect(fs.readFileSync(files.system, "utf8")).toBe(expectedSecond.system);
    expect(messages).toEqual(expectedSecond.messages);
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(messages[1].content.split("<!--report-->")).toHaveLength(2);

    // The answer's path as the command's text writes it: from the ticker's folder.
    answer("report2.answer.md", `<!--report-->\n${sections(5, 10)}`);
    await commands.chiudi(ctx, analysisId, "report2", ["phases/report2.answer.md"]);
    const row = await rowOf(analysisId);
    expect(row).toMatchObject({ runStatus: "done", runPhase: null });
    for (let n = 1; n <= 10; n++) expect(row.reportMd).toMatch(new RegExp(`^## ${n}\\. `, "m"));
    expect(row.reportMd).not.toContain("<!--report-->");
    expect(row.reportMd.trimEnd().endsWith("```")).toBe(true);

    // A phase the row is past is never written again: typed twice, or on a finished analysis.
    // The answer's path may be the short one, from the ticker's folder; `next` is where the row is.
    for (const [phase, file] of [["report2", "phases/report2.answer.md"], ["update", "phases/update.answer.md"]] as const) {
      expect(await commands.chiudi(ctx, analysisId, phase, [file])).toEqual({ phase, next: null, giaChiusa: true });
    }
    expect(await rowOf(analysisId)).toEqual(row);
    await expect(commands.prompt(ctx, analysisId, "valuation")).rejects.toThrow(/la fase valuation è già scritta.*finita/);
  });

  it("the row reads as one of the app's: verdict, reliability, the margin with its factors; the export says the same", async () => {
    const row = await rowOf(analysisId);
    const read = readValuation(savedOf(row), { price: 11, currency: "EUR" })!;
    expect(read.verdict).not.toBeNull();
    expect(read.reliability).not.toBeNull();
    expect(read.marginOfSafety).not.toBeNull();
    expect(read.mosSource).toBe("analysis");
    expect(read.samplesRange).toEqual({ low: 12, high: 16, count: 5 });

    const { file } = (await commands.esporta(ctx, analysisId)) as { file: string };
    expect(path.dirname(file)).toBe(ctx.target.proveDir);
    const exported = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(exported.derived.reliability).toEqual(read.reliability);
    expect(exported.derived.verdict).toBe(read.verdict);
    expect(exported.analysis.aiModel).toBe(`claude-code:${MODEL}`);
    const state = (await commands.stato(ctx, [T])) as { titoli: { da: string | null }[] };
    expect(state.titoli[0].da).toBeNull();
  });

  const COMMITMENT = { method: "EV/EBITDA", sector: "Industrials", currency: "EUR", bull: { intrinsicValue: 15 }, base: { intrinsicValue: 12 }, bear: { intrinsicValue: 9 } };
  // The command's memory of an angle: without it the next prompt takes the lens as it is.
  const forgetLens = (angle: string) => fs.rmSync(path.join(dirOf(T), "phases", `lens-${angle}.quote.json`), { force: true });
  const emptyQuality = { qualityBlindJson: null, qualityCritiqueMd: null, qualityResultJson: null, qualityFairValueBase: null, qualityFairValueBull: null, qualityFairValueBear: null, qualityValuationMethod: null };
  const blindText = (value: unknown) => `\`\`\`json\n${JSON.stringify(value)}\n\`\`\`\nIl debito netto pesa più dei multipli.`;

  it("a lens's three phases are saved with no claim, under file names without a colon", async () => {
    getQuoteMock.mockImplementationOnce(async (ticker: string) => ({ ...QUOTE, ticker, regularMarketPrice: 12 }));
    const blindPrompt = (await commands.prompt(ctx, analysisId, "lens-blind:skeptic")) as { files: { system: string; messages: string }; risposta: string };
    // What the command wrote is what the app would send for this row, dataset and quote.
    const lens = await expectedLens(analysisId, "skeptic");
    expect(fs.readFileSync(blindPrompt.files.system, "utf8")).toBe(lensBlindRequest(lens).system);
    expect(JSON.parse(fs.readFileSync(blindPrompt.files.messages, "utf8"))).toEqual(lensBlindRequest(lens).messages);
    expect(blindPrompt.risposta).toBe(path.join(dirOf(T), "phases", "lens-blind-skeptic.answer.md"));
    const names = fs.readdirSync(path.join(dirOf(T), "phases"));
    expect(names).toEqual(expect.arrayContaining(["lens-blind-skeptic.system.md", "lens-blind-skeptic.messages.json", "lens-skeptic.quote.json"]));
    expect(names.some((name) => name.includes(":"))).toBe(false);

    expect(await commands.chiudi(ctx, analysisId, "lens-blind:skeptic", [answer("lens-blind-skeptic.answer.md", blindText(COMMITMENT))])).toMatchObject({ degraded: false });
    const blind = JSON.parse((await rowOf(analysisId)).reviewBlindJson!);
    expect(blind).toMatchObject({ phase1Quote: { price: 12, currency: "EUR" }, rationale: "Il debito netto pesa più dei multipli.", base: { intrinsic: 12 } });

    const reconcile = (await commands.prompt(ctx, analysisId, "lens-reconcile:skeptic")) as { files: { system: string; messages: string } };
    expect(JSON.parse(fs.readFileSync(reconcile.files.messages, "utf8"))).toHaveLength(3);
    const committed = await expectedLens(analysisId, "skeptic");
    expect(fs.readFileSync(reconcile.files.system, "utf8")).toBe(lensReconcileRequest(committed, storedBlind(committed)).system);
    expect(JSON.parse(fs.readFileSync(reconcile.files.messages, "utf8"))).toEqual(lensReconcileRequest(committed, storedBlind(committed)).messages);
    await expect(commands.prompt(ctx, analysisId, "lens-final:skeptic")).rejects.toThrow(/manca la critica/);
    // A lens's answer too may be named from the ticker's folder.
    answer("lens-reconcile-skeptic.answer.md", "Rileggo il report.\n<!--critique-->La ripresa dei margini non è nel caso base.");
    await commands.chiudi(ctx, analysisId, "lens-reconcile:skeptic", ["phases/lens-reconcile-skeptic.answer.md"]);
    expect((await rowOf(analysisId)).reviewMd).toBe("La ripresa dei margini non è nel caso base.");

    const final = (await commands.prompt(ctx, analysisId, "lens-final:skeptic")) as { files: { system: string; messages: string } };
    expect(JSON.parse(fs.readFileSync(final.files.messages, "utf8"))).toHaveLength(5);
    const criticised = await expectedLens(analysisId, "skeptic");
    const expectedFinal = lensFinalRequest(criticised, storedBlind(criticised), criticised.row.critiqueMd!);
    expect(fs.readFileSync(final.files.system, "utf8")).toBe(expectedFinal.system);
    expect(JSON.parse(fs.readFileSync(final.files.messages, "utf8"))).toEqual(expectedFinal.messages);
    await expect(commands.chiudi(ctx, analysisId, "lens-final:skeptic", [answer("f-senza.md", "Confermo i numeri.")])).rejects.toThrow(/numeri finali/);
    expect((await rowOf(analysisId)).reviewResultJson).toBeNull();
    await commands.chiudi(ctx, analysisId, "lens-final:skeptic", [answer("lens-final-skeptic.answer.md", `\`\`\`json\n${JSON.stringify({ ...COMMITMENT, base: { intrinsicValue: 11 } })}\n\`\`\``)]);
    const row = await rowOf(analysisId);
    expect(row.reviewFairValueBase).toBeCloseTo(11 * (1 - row.mosPercent / 100), 10);
    expect(row).toMatchObject({ runStatus: "done", reviewValuationMethod: "EV/EBITDA" });
    const state = (await commands.stato(ctx, [T])) as { titoli: { lenti: string[] }[] };
    expect(state.titoli[0].lenti).toEqual(["skeptic"]);
  });

  it("the files of an angle are one analysis's: another analysis of the ticker is not closed with them, and one of the app has no lens from here", async () => {
    // A second finished analysis of the same ticker.
    const { id: _id, ...copy } = await rowOf(analysisId);
    const other = (await db.analysis.create({ data: copy })).id;
    await commands.prompt(ctx, other, "lens-blind:quality");
    const answered = answer("lens-blind-quality.answer.md", blindText(COMMITMENT));
    const before = await rowOf(analysisId);
    await expect(commands.chiudi(ctx, analysisId, "lens-blind:quality", [answered])).rejects.toThrow(/non sono dell'analisi/);
    // The angle's files are the analysis's they were last asked for, and the other's close stops.
    const owner = () => JSON.parse(fs.readFileSync(path.join(dirOf(T), "phases", "lens-skeptic.quote.json"), "utf8")).analysisId;
    // The copy holds the skeptic lens of the first, which this folder has no record of for it.
    await expect(commands.prompt(ctx, other, "lens-blind:skeptic")).rejects.toThrow(/non è vuota e il comando non l'ha scritta/);
    await commands.prompt(ctx, other, "lens-blind:skeptic", { rifai: true });
    expect(owner()).toBe(other);
    const numbers = answer("lens-final-skeptic.answer.md", `\`\`\`json\n${JSON.stringify({ ...COMMITMENT, base: { intrinsicValue: 99 } })}\n\`\`\``);
    await expect(commands.chiudi(ctx, analysisId, "lens-final:skeptic", [numbers])).rejects.toThrow(/non sono dell'analisi/);
    expect(owner()).toBe(other);
    // Its own lens, whose file is now the other's: a later phase is not asked on it, only a new start.
    await expect(commands.prompt(ctx, analysisId, "lens-reconcile:skeptic")).rejects.toThrow(/non è vuota e il comando non l'ha scritta/);
    expect(owner()).toBe(other);
    await commands.chiudi(ctx, other, "lens-blind:quality", [answered]);
    await commands.prompt(ctx, other, "lens-reconcile:quality");
    await expect(commands.chiudi(ctx, analysisId, "lens-reconcile:quality", [answer("lens-reconcile-quality.answer.md", "<!--critique-->Scritta per l'altra analisi.")])).rejects.toThrow(/non sono dell'analisi/);
    expect(await rowOf(analysisId)).toEqual(before);

    // An analysis the app's own calls made: its lenses are the app's.
    await db.analysis.update({ where: { id: other }, data: { aiModel: "claude-opus-5-5" } });
    await expect(commands.prompt(ctx, other, "lens-blind:quality")).rejects.toThrow(/avviata dall'app/);
    await expect(commands.chiudi(ctx, other, "lens-blind:quality", [answered])).rejects.toThrow(/avviata dall'app/);
    expect((await rowOf(other)).qualityBlindJson).not.toBeNull();
    await db.analysis.delete({ where: { id: other } });
    forgetLens("quality");
    forgetLens("skeptic");
  });

  it("a commitment without the three values is no error: the column stays null and the critique says so", async () => {
    await commands.prompt(ctx, analysisId, "lens-blind:optimist");
    await expect(commands.chiudi(ctx, analysisId, "lens-blind:optimist", [answer("vuoto.md", "  ")])).rejects.toThrow(/vuoto/);
    const out = await commands.chiudi(ctx, analysisId, "lens-blind:optimist", [answer("lens-blind-optimist.answer.md", blindText({ ...COMMITMENT, bear: undefined }))]);
    expect(out).toMatchObject({ degraded: true });
    expect((await rowOf(analysisId)).optimistBlindJson).toBeNull();

    const reconcile = (await commands.prompt(ctx, analysisId, "lens-reconcile:optimist")) as { files: { messages: string } };
    expect(JSON.parse(fs.readFileSync(reconcile.files.messages, "utf8"))).toHaveLength(1);
    // A critique that is only a JSON block is no critique: nothing is written.
    await expect(commands.chiudi(ctx, analysisId, "lens-reconcile:optimist", [answer("c-vuota.md", '<!--critique-->\n```json\n{"a":1}\n```')])).rejects.toThrow(/critica è vuota/);
    await expect(commands.chiudi(ctx, analysisId, "lens-reconcile:optimist", [answer("c-senza.md", "Una critica senza marcatore.")])).rejects.toThrow(/manca il marcatore/);
    expect((await rowOf(analysisId)).optimistCritiqueMd).toBeNull();
    await commands.chiudi(ctx, analysisId, "lens-reconcile:optimist", [answer("lens-reconcile-optimist.answer.md", "<!--critique-->Il portafoglio ordini regge la crescita.")]);
    const critique = (await rowOf(analysisId)).optimistCritiqueMd!;
    expect(critique.startsWith("Il portafoglio ordini regge la crescita.\n\n_[La Fase 1")).toBe(true);
  });

  it("the command writes nothing, and asks nothing again, on a lens the app wrote since it last read it", async () => {
    forgetLens("quality");
    // A later phase on an empty lens with no record says what to run first.
    await expect(commands.prompt(ctx, analysisId, "lens-reconcile:quality")).rejects.toThrow(/è vuota: lancia prima/);
    const appBlind = (await rowOf(analysisId)).reviewBlindJson!;
    const appWrites = (data: Record<string, unknown>) => db.analysis.update({ where: { id: analysisId }, data });
    const blind = () => commands.chiudi(ctx, analysisId, "lens-blind:quality", [answer("lens-blind-quality.answer.md", blindText(COMMITMENT))]);
    const numbers = `\`\`\`json\n${JSON.stringify({ ...COMMITMENT, base: { intrinsicValue: 11 } })}\n\`\`\``;
    const final = (text = numbers) => commands.chiudi(ctx, analysisId, "lens-final:quality", [answer("lens-final-quality.answer.md", text)]);

    // Phase 1: the app's commitment arrives between the prompt and the close.
    await commands.prompt(ctx, analysisId, "lens-blind:quality");
    await appWrites({ qualityBlindJson: appBlind });
    await expect(blind()).rejects.toThrow(/è cambiata da quando/);
    // Asking the phase again would adopt the app's lens and then overwrite it: refused too.
    await expect(commands.prompt(ctx, analysisId, "lens-blind:quality")).rejects.toThrow(/è cambiata da quando/);
    expect((await rowOf(analysisId)).qualityBlindJson).toBe(appBlind);

    // With no record at all (the file gone) a lens that holds something is not the command's to restart…
    forgetLens("quality");
    await expect(commands.prompt(ctx, analysisId, "lens-blind:quality")).rejects.toThrow(/non è vuota e il comando non l'ha scritta/);
    // …nor to go on with from a later phase, even on the owner's yes…
    await expect(commands.prompt(ctx, analysisId, "lens-reconcile:quality", { rifai: true })).rejects.toThrow(/non è vuota e il comando non l'ha scritta/);
    expect((await rowOf(analysisId)).qualityBlindJson).toBe(appBlind);
    // …which starts it over from Phase 1.
    await commands.prompt(ctx, analysisId, "lens-blind:quality", { rifai: true });
    await blind();
    const ownBlind = (await rowOf(analysisId)).qualityBlindJson!;
    expect(ownBlind).not.toBe(appBlind);

    // Phase 2: a critique is never saved beside a commitment it did not answer.
    await commands.prompt(ctx, analysisId, "lens-reconcile:quality");
    await appWrites({ qualityBlindJson: appBlind });
    const reconcile = () => commands.chiudi(ctx, analysisId, "lens-reconcile:quality", [answer("lens-reconcile-quality.answer.md", "<!--critique-->La qualità regge.")]);
    await expect(reconcile()).rejects.toThrow(/è cambiata da quando/);
    expect((await rowOf(analysisId)).qualityCritiqueMd).toBeNull();
    await appWrites({ qualityBlindJson: ownBlind });
    await reconcile();
    const ownCritique = (await rowOf(analysisId)).qualityCritiqueMd!;

    // Phase 3: numbers are never saved beside a critique they did not answer…
    await commands.prompt(ctx, analysisId, "lens-final:quality");
    await appWrites({ qualityCritiqueMd: "Una critica scritta dall'app." });
    await expect(final()).rejects.toThrow(/è cambiata da quando/);
    expect((await rowOf(analysisId)).qualityResultJson).toBeNull();
    // …nor over numbers the app wrote on the same critique while the agent worked…
    await appWrites({ qualityCritiqueMd: ownCritique, qualityResultJson: '{"app":true}' });
    await expect(final()).rejects.toThrow(/è cambiata da quando/);
    // …and an answer that is bad as well says the lens changed, so the phase is not asked again.
    await expect(final("Confermo i numeri.")).rejects.toThrow(/è cambiata da quando/);
    await expect(commands.prompt(ctx, analysisId, "lens-final:quality")).rejects.toThrow(/è cambiata da quando/);
    await expect(commands.prompt(ctx, analysisId, "lens-blind:quality")).rejects.toThrow(/è cambiata da quando/);
    expect((await rowOf(analysisId)).qualityResultJson).toBe('{"app":true}');

    // An earlier phase's close, typed with its old answer while a later prompt is out, is not asked again.
    await appWrites({ qualityResultJson: null });
    await expect(blind()).rejects.toThrow(/è già chiusa: la lente è a lens-final/);
    expect((await rowOf(analysisId)).qualityCritiqueMd).toBe(ownCritique);

    // A file from before this record names nothing the lens held: its close asks for a new prompt.
    const quoteFile = path.join(dirOf(T), "phases", "lens-quality.quote.json");
    const { seen: _seen, ...old } = JSON.parse(fs.readFileSync(quoteFile, "utf8"));
    fs.writeFileSync(quoteFile, JSON.stringify(old));
    await expect(final()).rejects.toThrow(/non ha il suo `prompt`/);
    // …and no later phase is asked on a lens it has no record of.
    await expect(commands.prompt(ctx, analysisId, "lens-final:quality")).rejects.toThrow(/non è vuota e il comando non l'ha scritta/);
    expect((await rowOf(analysisId)).qualityResultJson).toBeNull();
    await appWrites(emptyQuality);
    forgetLens("quality");
  });

  it("a lens's close typed again says the phase is closed and writes nothing, also when the first one wrote and died before recording it", async () => {
    const quoteFile = path.join(dirOf(T), "phases", "lens-quality.quote.json");
    const unrecorded = () => {
      const { closed: _closed, ...rest } = JSON.parse(fs.readFileSync(quoteFile, "utf8"));
      fs.writeFileSync(quoteFile, JSON.stringify(rest));
    };
    const blind = () => commands.chiudi(ctx, analysisId, "lens-blind:quality", [answer("lens-blind-quality.answer.md", blindText(COMMITMENT))]);
    await commands.prompt(ctx, analysisId, "lens-blind:quality");
    expect(await blind()).toMatchObject({ degraded: false });
    const saved = (await rowOf(analysisId)).qualityBlindJson;
    expect(await blind()).toEqual({ angle: "quality", giaChiusa: true });
    // The write went through, the record of it did not.
    unrecorded();
    expect(await blind()).toEqual({ angle: "quality", giaChiusa: true });
    expect((await rowOf(analysisId)).qualityBlindJson).toBe(saved);

    const reconcile = () => commands.chiudi(ctx, analysisId, "lens-reconcile:quality", [answer("lens-reconcile-quality.answer.md", "<!--critique-->La qualità regge.")]);
    await commands.prompt(ctx, analysisId, "lens-reconcile:quality");
    await reconcile();
    unrecorded();
    // In that state the same phase is not asked again, nor the lens started over: what is on
    // the row may be the app's, if the command's write never arrived.
    await expect(commands.prompt(ctx, analysisId, "lens-reconcile:quality")).rejects.toThrow(/è cambiata da quando/);
    await expect(commands.prompt(ctx, analysisId, "lens-blind:quality")).rejects.toThrow(/è cambiata da quando/);
    // The next phase's prompt knows the write as the command's own.
    await commands.prompt(ctx, analysisId, "lens-final:quality");

    const numbers = `\`\`\`json\n${JSON.stringify({ ...COMMITMENT, base: { intrinsicValue: 11 } })}\n\`\`\``;
    const final = () => commands.chiudi(ctx, analysisId, "lens-final:quality", [answer("lens-final-quality.answer.md", numbers)]);
    await commands.prompt(ctx, analysisId, "lens-final:quality");
    await final();
    const result = (await rowOf(analysisId)).qualityResultJson;
    expect(result).not.toBeNull();
    unrecorded();
    expect(await final()).toEqual({ angle: "quality", giaChiusa: true });
    // A change that is not this phase's own write is not taken for it.
    unrecorded();
    await db.analysis.update({ where: { id: analysisId }, data: { qualityCritiqueMd: "Una critica scritta dall'app." } });
    await expect(final()).rejects.toThrow(/è cambiata da quando/);
    expect((await rowOf(analysisId)).qualityResultJson).toBe(result);
    await db.analysis.update({ where: { id: analysisId }, data: emptyQuality });
    forgetLens("quality");
  });

  it("an answer written with Windows line ends keeps its json block", async () => {
    await commands.prompt(ctx, analysisId, "lens-blind:quality");
    const out = await commands.chiudi(ctx, analysisId, "lens-blind:quality", [answer("lens-blind-quality.answer.md", blindText(COMMITMENT).replace(/\n/g, "\r\n"))]);
    expect(out).toMatchObject({ degraded: false });
    expect((await rowOf(analysisId)).qualityBlindJson).not.toBeNull();
    await db.analysis.update({ where: { id: analysisId }, data: emptyQuality });
    forgetLens("quality");
  });

  it("a lens's close on a target built for the isolated file never writes on a remote database", async () => {
    const remote = "libsql://esempio-remoto.example.test";
    const mismatched: Ctx = { target: { kind: "prove", url: remote, proveDir: ctx.target.proveDir }, workDir: ctx.workDir };
    const before = { db: process.env.DATABASE_URL, turso: process.env.TURSO_DATABASE_URL };
    await commands.prompt(ctx, analysisId, "lens-blind:quality");
    // The environment names the same remote database, so the first guard (the URL chosen) passes.
    process.env.TURSO_DATABASE_URL = remote;
    try {
      await expect(commands.chiudi(mismatched, analysisId, "lens-blind:quality", [answer("lens-blind-quality.answer.md", blindText(COMMITMENT))])).rejects.toThrow(/scrittura rifiutata/);
      expect((await rowOf(analysisId)).qualityBlindJson).toBeNull();
    } finally {
      process.env.DATABASE_URL = before.db;
      process.env.TURSO_DATABASE_URL = before.turso;
    }
    forgetLens("quality");
  });

  it("`avvia` stops where the app would not start: a fund, or a profile nobody confirmed; no row is made", async () => {
    const quoteFile = path.join(dirOf(T), "quote.json");
    const rows = () => db.analysis.count({ where: { userId, ticker: T } });
    const before = await rows();
    getQuoteMock.mockResolvedValueOnce({ ...QUOTE, ticker: T, quoteType: "ETF" });
    expect(await commands.quotazione(ctx, T)).toMatchObject({ quoteType: "ETF" });
    await expect(commands.avvia(ctx, T, datasetId, { modello: MODEL })).rejects.toThrow(/non è l'azione di una società/);
    // Nor does its research: four agents would work for a refusal.
    for (const step of ["profile", "statements"]) await expect(commands.ricercaPrompt(ctx, T, step)).rejects.toThrow(/la ricerca non parte: non è l'azione di una società/);
    await commands.quotazione(ctx, T);

    const stored = await db.financialDataset.findUniqueOrThrow({ where: { id: datasetId } });
    const data = JSON.parse(stored.dataJson);
    await db.financialDataset.update({ where: { id: datasetId }, data: { dataJson: JSON.stringify({ ...data, meta: { ...data.meta, profileSource: "default" } }) } });
    await expect(commands.avvia(ctx, T, datasetId, { modello: MODEL })).rejects.toThrow(/profilo della società non è confermato/);
    await db.financialDataset.update({ where: { id: datasetId }, data: { dataJson: stored.dataJson } });
    expect(await rows()).toBe(before);
    expect(fs.existsSync(quoteFile)).toBe(true);
  });

  it("a lens does not run on an analysis that is not finished, nor a phase on an unknown name", async () => {
    await commands.quotazione(ctx, T);
    const { analysisId: second } = (await commands.avvia(ctx, T, datasetId, { modello: MODEL })) as { analysisId: string };
    await expect(commands.prompt(ctx, second, "lens-blind:skeptic")).rejects.toThrow(/non è finita/);
    await expect(commands.prompt(ctx, second, "lens-blind:pessimist")).rejects.toThrow(/fase sconosciuta/);
    await expect(commands.prompt(ctx, second, "report3")).rejects.toThrow(/fase sconosciuta/);
    await expect(commands.prompt(ctx, "non-esiste", "update")).rejects.toThrow(/non trovata/);
    await expect(commands.prompt(ctx, second, "valuation")).rejects.toThrow(/manca la nota web/);
    // The files of the run before moved aside when this one started.
    expect(fs.readdirSync(path.join(dirOf(T), "phases"))).toEqual([]);
    // `confronta` reads only the finished ones.
    const compared = (await commands.confronta(ctx, T)) as { ultima: { analysisId: string; base: number; scrittaDa: string }; precedente: unknown };
    expect(compared.ultima).toMatchObject({ analysisId, base: 14, scrittaDa: `claude-code:${MODEL}` });
    expect((compared.ultima as { affidabilita?: unknown }).affidabilita).toEqual(readValuation(savedOf(await rowOf(analysisId)), { price: 11, currency: "EUR" })!.reliability);
    expect(compared.precedente).toBeNull();
    await db.analysis.delete({ where: { id: second } });
  });
});

describe("what the command refuses to close, and a close that was cut", () => {
  const T = "RU2";
  let datasetId: string;
  let first: string;
  const answer = (name: string, text: string) => write(path.join(dirOf(T), "phases", name), text);
  const five = () => [18, 10, 14, 16, 12].map((value, i) => answer(`valuation.${i + 1}.answer.md`, sample(value)));

  beforeAll(async () => {
    await researchReady(T);
    ({ datasetId } = (await commands.ricercaChiudi(ctx, T, { modello: MODEL })) as { datasetId: string });
    ({ analysisId: first } = (await commands.avvia(ctx, T, datasetId, { modello: MODEL })) as { analysisId: string });
    await commands.prompt(ctx, first, "update");
    await commands.chiudi(ctx, first, "update", [answer("update.answer.md", `<!--notes-->${NOTES}`)]);
  });

  it("readRunModel says who started a run, to its owner alone", async () => {
    const { readRunModel } = await import("@/lib/analyses-store");
    expect(await readRunModel(userId, first)).toBe(`claude-code:${MODEL}`);
    expect(await readRunModel("un-altro-utente", first)).toBeUndefined();
    expect(await readRunModel(userId, "non-esiste")).toBeUndefined();
  });

  it("a close cut between its claim and its write is repeated with the same files, instead of leaving the row taken", async () => {
    const { claimRunPhase } = await import("@/lib/analyses-store");
    await commands.prompt(ctx, first, "valuation");
    const files = five();
    // One agent of the five wrote nothing: the second.
    fs.rmSync(files[1]);
    // The claim landed, the write did not, and not even the claim's answer came back: the row
    // is taken by a request nobody runs, and run.json still records the start.
    const claimed = await claimRunPhase(userId, first, "valuation");
    expect((await commands.stato(ctx, [T])) as object).toMatchObject({ titoli: [{ da: "valuation", risposte: files.filter((_, i) => i !== 1) }] });
    // No paths: the five the prompt named. The sample kept carries its own number, not its
    // place among those that answered (18, ·, 14, 16, 12: the lower of the two central ones).
    expect(await commands.chiudi(ctx, first, "valuation", [])).toMatchObject({ next: "report1", validSamples: 4, mancanti: [2], chosenSample: 3 });
    expect(await rowOf(first)).toMatchObject({ runPhase: "report1", runStartedAt: null });
    expect(JSON.parse(fs.readFileSync(path.join(dirOf(T), "run.json"), "utf8")).runStartedAt).toBe(claimed.runStartedAt.toISOString());
    // The write landed and its answer was lost: the same close, typed again, writes nothing.
    const closedRow = await rowOf(first);
    expect(await commands.chiudi(ctx, first, "valuation", [])).toEqual({ phase: "valuation", next: "report1", giaChiusa: true });
    expect(await commands.chiudi(ctx, first, "update", ["phases/update.answer.md"])).toEqual({ phase: "update", next: "report1", giaChiusa: true });
    expect(await rowOf(first)).toEqual(closedRow);
    // And every claim of the command is recorded before its write.
    await commands.prompt(ctx, first, "report1");
    await commands.chiudi(ctx, first, "report1", [answer("report1.answer.md", `<!--report-->${sections(1, 4)}`)]);
    const recorded = JSON.parse(fs.readFileSync(path.join(dirOf(T), "run.json"), "utf8"));
    expect(recorded.id).toBe(first);
    expect(recorded.runStartedAt).not.toBe(claimed.runStartedAt.toISOString());
  });

  it("a run the app started is neither prompted nor closed from here", async () => {
    const app = await plantAnalysis("RU3", 10 * MINUTE_MS, { runStatus: "running", runPhase: "report1", datasetId });
    await db.analysis.update({ where: { id: app }, data: { aiModel: "claude-opus-5-5", createdAt: new Date() } });
    write(path.join(dirOf("RU3"), "run.json"), JSON.stringify({ id: app, userId, runStartedAt: new Date().toISOString() }));
    await expect(commands.prompt(ctx, app, "report1")).rejects.toThrow(/avviata dall'app/);
    await expect(commands.chiudi(ctx, app, "report1", [answer("x.md", `<!--report-->${sections(1, 4)}`)])).rejects.toThrow(/avviata dall'app/);
    expect(await rowOf(app)).toMatchObject({ runPhase: "report1", reportMd: "" });
  });

  it("after a second `avvia` on the ticker the first run's files are no longer its own: nothing of the second is saved on it", async () => {
    await commands.quotazione(ctx, T);
    const { analysisId: second } = (await commands.avvia(ctx, T, datasetId, { modello: MODEL })) as { analysisId: string };
    const before = await rowOf(first);
    const half = answer("report2.answer.md", `<!--report-->${sections(5, 10)}`);
    await expect(commands.chiudi(ctx, first, "report2", [half])).rejects.toThrow(/non sono dell'analisi/);
    await expect(commands.prompt(ctx, first, "report2")).rejects.toThrow(/non sono dell'analisi/);
    expect(await rowOf(first)).toEqual(before);
    expect((await commands.stato(ctx, [T])) as object).toMatchObject({ titoli: [{ da: "update", analisi: { id: second } }] });
  });
});

describe("the command line", () => {
  const cli = (args: string[], env: Record<string, string> = {}) =>
    spawnSync("npx", ["tsx", "--tsconfig", "scripts/tsconfig.scripts.json", "scripts/deep-value/cli.ts", ...args], {
      encoding: "utf8",
      shell: true,
      env: { ...process.env, DEEP_VALUE_PROVE_DIR: path.join(root, "prove-cli"), ...env },
    });

  it("two arguments that do not go together: exit 1, the reason on stderr, nothing on stdout, nothing created", () => {
    const run = cli(["stato", "--lotto", "0", "--riusa-dataset"]);
    expect(run.status).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain("`--riusa-dataset` non vale in un lotto");
    expect(fs.existsSync(path.join(root, "prove-cli"))).toBe(false);
  }, 60_000);

  it("with --produzione and no confirmation prints the host as JSON and opens nothing", () => {
    const run = cli(["prepara", "--produzione"], { TURSO_DATABASE_URL: "libsql://esempio-cli.example.test", TURSO_AUTH_TOKEN: "" });
    expect(run.status).toBe(0);
    expect(JSON.parse(run.stdout)).toEqual({ target: { kind: "produzione", url: "libsql://esempio-cli.example.test", proveDir: path.join(root, "prove-cli") }, host: "esempio-cli.example.test" });
  }, 60_000);

  it("an unknown command and a missing operand say how the command is written", () => {
    expect(cli(["valuta"]).stderr).toContain("uso: cli.ts");
    const run = cli(["scarica", "AAA"]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("uso: cli.ts scarica");
  }, 60_000);
});

// ─── prepara, stato, confronta ───────────────────────────────────────────────────────────────

const MINUTE = MINUTE_MS;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 20, 10);

const DATA = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: threeYears({ revenue: 1000, ebitda: 200, freeCashFlow: 100 }, { sharesOutstanding: 100 }) });

async function plantDataset(ticker: string, ageMs: number, warnings: unknown[] = []): Promise<string> {
  const createdAt = new Date(NOW - ageMs);
  const row = await db.financialDataset.create({
    data: {
      userId,
      ticker,
      origin: "web",
      currency: "EUR",
      units: "millions",
      dataJson: JSON.stringify({ ...DATA, datasetMeta: { ticker, createdAt: createdAt.toISOString(), origin: "web", pasteDatasetId: null, webDatasetId: null } }),
      warningsJson: JSON.stringify(warnings),
      createdAt,
    },
  });
  return row.id;
}

/** A lens that ran to its numbers. */
const lensColumns = (angles: AnalystAngle[]) =>
  Object.fromEntries(
    angles.flatMap((angle) => {
      const c = ANALYST_COLUMNS[angle];
      return [[c.critique, "Critica."], [c.result, "{}"], [c.bull, 12], [c.base, 10], [c.bear, 8]];
    })
  );

async function plantAnalysis(ticker: string, ageMs: number, state: { runStatus: "done" | "running" | "failed"; runPhase?: string | null; lenses?: AnalystAngle[]; datasetId?: string; base?: number }): Promise<string> {
  const base = state.base ?? 10;
  const done = state.runStatus === "done";
  const row = await db.analysis.create({
    data: {
      userId,
      ticker,
      companyName: `${ticker} SpA`,
      reportMd: done ? "## 1. Report" : "",
      mosPercent: 20,
      runStatus: state.runStatus,
      runPhase: state.runPhase ?? null,
      runStartedAt: null,
      createdAt: new Date(NOW - ageMs),
      datasetId: state.datasetId ?? null,
      aiModel: `claude-code:${MODEL}`,
      ...(done ? { fairValueBull: base * 1.2, fairValueBase: base, fairValueBear: base * 0.8, valuationMethod: "DCF", currency: "EUR", priceAtAnalysis: base, priceCurrency: "EUR" } : {}),
      ...lensColumns(state.lenses ?? []),
    },
  });
  return row.id;
}

/** A finished analysis whose five valuations, from 4 to 9, are too far apart. */
async function plantNotValuable(ticker: string, ageMs: number): Promise<string> {
  const id = await plantAnalysis(ticker, ageMs, { runStatus: "done", datasetId: await plantDataset(ticker, ageMs) });
  const scenario = (value: number) => ({ fairValue: value, intrinsic: value, probability: value === 6 ? 0.5 : 0.25 });
  const run = { samples: [4, 5, 6, 7.5, 9].map((base) => ({ method: "DCF", bear: base - 2, base, bull: base + 2 })), failedGates: [], profile: "operating", unvaluable: ["samples_disagree"] };
  await db.analysis.update({
    where: { id },
    data: { mosPercent: 0, fairValueBull: null, fairValueBase: null, fairValueBear: null, resultJson: JSON.stringify({ method: "DCF", sector: "Industrials", currency: "EUR", bull: scenario(8), base: scenario(6), bear: scenario(4), contract: 4, run }) },
  });
  return id;
}

/** The working folder of a run the command started here: `run.json` names its analysis. */
const plantRunFile = (ticker: string, id: string, runStartedAt: Date = new Date(NOW)) =>
  write(path.join(dirOf(ticker), "run.json"), JSON.stringify({ id, userId, runStartedAt: runStartedAt.toISOString() }));

describe("prepara", () => {
  it("with --produzione and no confirmation shows the host and opens nothing", async () => {
    const produzione: Ctx = { target: { kind: "produzione", url: "libsql://esempio-prod.example.test", proveDir: ctx.target.proveDir }, workDir: ctx.workDir };
    // Any module of the app loaded for this target would refuse: the environment names another database.
    expect(await commands.prepara(produzione)).toEqual({ target: produzione.target, host: "esempio-prod.example.test" });
    await expect(commands.prepara(produzione, { confermato: true })).rejects.toThrow(/non è quello scelto/);
  });

  it("in production the rows are the one user's, or the one DEEP_VALUE_USER_EMAIL names; with several and no variable it stops", async () => {
    // The same file passed as production: the rule reads the table, not the address.
    const produzione: Target = { kind: "produzione", url: ctx.target.url, proveDir: ctx.target.proveDir };
    expect(await commands.resolveUserId(produzione)).toBe(userId);
    expect(await commands.prepara({ target: produzione, workDir: ctx.workDir }, { confermato: true })).toEqual({ target: produzione, host: "", userId });
    const other = await db.user.create({ data: { email: "secondo@example.test", passwordHash: "x" } });
    try {
      await expect(commands.resolveUserId(produzione)).rejects.toThrow(/più utenti/);
      process.env.DEEP_VALUE_USER_EMAIL = "secondo@example.test";
      expect(await commands.resolveUserId(produzione)).toBe(other.id);
      process.env.DEEP_VALUE_USER_EMAIL = "nessuno@example.test";
      await expect(commands.resolveUserId(produzione)).rejects.toThrow(/nessun utente/);
      // On the isolated database the variable is never read.
      expect(await commands.resolveUserId(ctx.target)).toBe(userId);
    } finally {
      delete process.env.DEEP_VALUE_USER_EMAIL;
      await db.user.delete({ where: { id: other.id } });
    }
  });

  it("is repeatable: the same user, and a password file written once", async () => {
    const access = path.join(ctx.target.proveDir, "accesso.txt");
    const first = fs.readFileSync(access, "utf8");
    expect(first.split("\n")[0]).toBe("prove@example.test");
    expect(await commands.prepara(ctx)).toMatchObject({ userId });
    expect(fs.readFileSync(access, "utf8")).toBe(first);
  }, 120_000);

  it("checkSchema names the column a database lacks, and writes nothing", async () => {
    const behind = path.join(root, "indietro.db");
    execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: `file:${behind}` }, stdio: "pipe", shell: process.platform === "win32" });
    const other = new PrismaClient({ adapter: new PrismaLibSql({ url: `file:${behind}` }) });
    try {
      await expect(commands.checkSchema(other)).resolves.toBeUndefined();
      await other.$executeRawUnsafe('ALTER TABLE "Analysis" DROP COLUMN "valuationMemo"');
      await expect(commands.checkSchema(other)).rejects.toThrow(/indietro rispetto a questo codice: manca .*valuationMemo/);
      expect(await other.user.count()).toBe(0);
    } finally {
      await other.$disconnect();
    }
  }, 120_000);
});

describe("stato", () => {
  const da = async (ticker: string) => ((await commands.stato(ctx, [ticker], { now: NOW })) as { titoli: { da: string | null; nonRipresa?: string; risposte?: string[]; dataset: { saltate: string[] } | null }[] }).titoli[0];

  it("a run interrupted within the hour resumes from its phase; past it, a new analysis on a recent dataset", async () => {
    await plantDataset("STA", 3 * DAY);
    const id = await plantAnalysis("STA", 59 * MINUTE, { runStatus: "running", runPhase: "report1" });
    // Without its working files here the run cannot go on from this folder, and the state says so.
    expect(await da("STA")).toMatchObject({ da: "analisi", nonRipresa: "i file di lavoro di questa corsa non sono in questa cartella" });
    plantRunFile("STA", id);
    expect(await da("STA")).toMatchObject({ da: "report1", risposte: [] });
    expect((await da("STA")).nonRipresa).toBeUndefined();
    // What the phase's agent already wrote is named: a resume closes with it instead of asking again.
    const written = path.join(dirOf("STA"), "phases", "report1.answer.md");
    write(written, "<!--report-->una metà");
    write(path.join(dirOf("STA"), "phases", "report2.answer.md"), "di un'altra fase");
    expect((await da("STA")).risposte).toEqual([written]);
    await db.analysis.update({ where: { id }, data: { createdAt: new Date(NOW - 61 * MINUTE) } });
    expect(await da("STA")).toMatchObject({ da: "analisi", nonRipresa: expect.stringContaining("più di un'ora fa") });
  });

  it("never offers to resume what the command cannot close, a run of the app or a failed one, and says why; its own request left in flight is taken up again", async () => {
    await plantDataset("STD", 3 * DAY);
    const id = await plantAnalysis("STD", 30 * MINUTE, { runStatus: "running", runPhase: "report1" });
    plantRunFile("STD", id);
    expect((await da("STD")).da).toBe("report1");
    // Only the app writes a failure: its Retry is the app's.
    await db.analysis.update({ where: { id }, data: { runStatus: "failed" } });
    expect(await da("STD")).toMatchObject({ da: "analisi", nonRipresa: "fallita" });
    // A run the app's own calls started, stopped between two phases.
    await db.analysis.update({ where: { id }, data: { runStatus: "running", aiModel: "claude-opus-5-5" } });
    expect(await da("STD")).toMatchObject({ da: "analisi", nonRipresa: expect.stringContaining("avviata dall'app") });
    // A claim of the command cut before its write, recorded in run.json or not (its answer may
    // have been lost): the same phase is offered again.
    await db.analysis.update({ where: { id }, data: { aiModel: `claude-code:${MODEL}`, runStartedAt: new Date(NOW - 10 * MINUTE) } });
    expect((await da("STD")).da).toBe("report1");
  });

  it("a ticker never analysed starts from the analysis with a dataset of the last seven days, else from the research", async () => {
    expect((await da("STB")).da).toBe("ricerca");
    await plantDataset("STB", 8 * DAY);
    expect((await da("STB")).da).toBe("ricerca");
    await plantDataset("STB", 3 * DAY, [{ code: "research_part_skipped", severity: "info", fiscalYear: null, detail: "market" }]);
    const state = await da("STB");
    expect(state.da).toBe("analisi");
    expect(state.dataset?.saltate).toEqual(["market"]);
  });

  it("a finished analysis has nothing left to resume", async () => {
    await plantAnalysis("STC", 2 * DAY, { runStatus: "done" });
    expect((await da("STC")).da).toBeNull();
  });
});

describe("stato --lotto", () => {
  const lotsFile = () => path.join(ctx.target.proveDir, "lotti.json");
  const writeLots = (lots: unknown) => write(lotsFile(), JSON.stringify(lots));
  type Lot = { daFare: { ticker: string; da: string; analysisId?: string; datasetId?: string; lenti?: string[]; profilo?: string }[]; fatti: string[]; fermati: { ticker: string; rilievo: string }[]; iniziato: string };
  const lot = async (n: string) => (await commands.stato(ctx, [], { lotto: n, now: NOW })) as Lot;

  it("with --riusa-dataset stops before reading or writing anything", async () => {
    writeLots({ lotti: { "1": ["LTA"] } });
    const before = fs.readFileSync(lotsFile(), "utf8");
    await expect(commands.stato(ctx, [], { lotto: "1", riusaDataset: true, now: NOW })).rejects.toThrow(/`--riusa-dataset` non vale in un lotto/);
    expect(fs.readFileSync(lotsFile(), "utf8")).toBe(before);
    // Without a lot the flag changes nothing.
    expect(await commands.stato(ctx, ["LTA"], { riusaDataset: true, now: NOW })).toEqual(await commands.stato(ctx, ["LTA"], { now: NOW }));
  });

  it("writes when the lot began once, and never again", async () => {
    writeLots({ lotti: { "2": ["LTB"] } });
    const first = await lot("2");
    expect(first.iniziato).toBe(new Date(NOW).toISOString());
    expect(JSON.parse(fs.readFileSync(lotsFile(), "utf8")).iniziati).toEqual({ "2": first.iniziato });
    const later = (await commands.stato(ctx, [], { lotto: "2", now: NOW + DAY })) as Lot;
    expect(later.iniziato).toBe(first.iniziato);
    await expect(commands.stato(ctx, [], { lotto: "9", now: NOW })).rejects.toThrow(/lotto 9/);
  });

  it("says what is left of a lot that began ten days ago", async () => {
    const started = new Date(NOW - 10 * DAY).toISOString();
    writeLots({
      lotti: { "1": ["LFA", "LFB", "LFE", "LLE", "LAP", "LIN", "LIO", "LPR"] },
      iniziati: { "1": started },
      fermati: { LFE: "rilievo 7" },
      profili: { LPR: "financial" },
    });
    // Finished with its three lenses after the lot began: done.
    await plantAnalysis("LFA", 2 * DAY, { runStatus: "done", lenses: [...ANALYST_ANGLES] });
    // Finished, lenses and all, before the lot began: to redo, and its dataset of then is not reused.
    await plantAnalysis("LFB", 12 * DAY, { runStatus: "done", lenses: [...ANALYST_ANGLES] });
    // Stopped by a finding, even though it is finished.
    await plantAnalysis("LFE", 2 * DAY, { runStatus: "done", lenses: [...ANALYST_ANGLES] });
    // Finished with two lenses: the third alone is left.
    const lensesLeft = await plantAnalysis("LLE", 2 * DAY, { runStatus: "done", lenses: ["skeptic", "optimist"] });
    // Finished by the app after the lot began, one lens missing: not the command's, so its
    // lenses are not offered (the scripts would refuse them) and the ticker is done from the start.
    const byApp = await plantAnalysis("LAP", 2 * DAY, { runStatus: "done", lenses: ["skeptic", "optimist"] });
    await db.analysis.update({ where: { id: byApp }, data: { aiModel: "claude-opus-5-5" } });
    // Interrupted two hours ago: never resumed, and the lot says why; a new analysis on a dataset of three days, a research on one of eight.
    await plantAnalysis("LIN", 120 * MINUTE, { runStatus: "running", runPhase: "report1" });
    const recent = await plantDataset("LIN", 3 * DAY);
    await plantAnalysis("LIO", 120 * MINUTE, { runStatus: "failed", runPhase: "valuation" });
    await plantDataset("LIO", 8 * DAY);

    const state = await lot("1");
    expect(state.fatti).toEqual(["LFA"]);
    expect(state.fermati).toEqual([{ ticker: "LFE", rilievo: "rilievo 7" }]);
    expect(state.daFare).toEqual([
      { ticker: "LFB", da: "ricerca" },
      { ticker: "LLE", da: "lenti", analysisId: lensesLeft, lenti: ["quality"] },
      { ticker: "LAP", da: "ricerca" },
      { ticker: "LIN", da: "analisi", datasetId: recent, nonRipresa: "i file di lavoro di questa corsa non sono in questa cartella" },
      { ticker: "LIO", da: "ricerca", nonRipresa: "fallita" },
      { ticker: "LPR", da: "ricerca", profilo: "financial" },
    ]);
  });

  it("counts a ticker that could not be valued as done: no lens is left on it", async () => {
    writeLots({ lotti: { "4": ["LNV"] }, iniziati: { "4": new Date(NOW - 10 * DAY).toISOString() } });
    await plantNotValuable("LNV", DAY);
    const state = await lot("4");
    expect(state.fatti).toEqual(["LNV"]);
    expect(state.daFare).toEqual([]);
  });

  it("resumes within the hour, and never reuses a dataset born before the lot", async () => {
    writeLots({ lotti: { "3": ["LRA", "LRB"] }, iniziati: { "3": new Date(NOW - 60 * MINUTE).toISOString() } });
    const resumable = await plantAnalysis("LRA", 30 * MINUTE, { runStatus: "running", runPhase: "report2" });
    plantRunFile("LRA", resumable);
    // A dataset of yesterday: recent, but older than the lot.
    await plantDataset("LRB", DAY);
    expect((await lot("3")).daFare).toEqual([
      { ticker: "LRA", da: "report2", analysisId: resumable, risposte: [] },
      { ticker: "LRB", da: "ricerca" },
    ]);
  });
});

describe("confronta", () => {
  it("puts the last two finished analyses side by side, and no unfinished one", async () => {
    await expect(commands.confronta(ctx, "CFR")).rejects.toThrow(/nessuna analisi finita/);
    const older = await plantAnalysis("CFR", 5 * DAY, { runStatus: "done", base: 8 });
    expect(await commands.confronta(ctx, "CFR")).toMatchObject({ ultima: { analysisId: older }, precedente: null });
    const newer = await plantAnalysis("CFR", 2 * DAY, { runStatus: "done", base: 10 });
    await plantAnalysis("CFR", DAY, { runStatus: "failed", runPhase: "valuation" });
    await plantAnalysis("CFR", 9 * DAY, { runStatus: "done", base: 6 });
    const compared = (await commands.confronta(ctx, "CFR")) as { ultima: Record<string, unknown>; precedente: Record<string, unknown> };
    expect(compared.ultima).toMatchObject({ analysisId: newer, metodo: "DCF", base: 12.5, ribassista: 10, rialzista: 15, margine: 20, verdetto: "buy", controlliFalliti: [] });
    expect(compared.precedente).toMatchObject({ analysisId: older, base: 10 });
  });
});

describe("an analysis that could not value its stock", () => {
  it("`stato` says so, and a lens is asked neither its prompt nor its close: exit with the reason, no file written", async () => {
    const id = await plantNotValuable("NVS", DAY);
    const { titoli } = (await commands.stato(ctx, ["NVS"], { now: NOW })) as { titoli: Record<string, unknown>[] };
    expect(titoli[0]).toMatchObject({ esito: "non so valutarla", lenti: [], da: null });
    await expect(commands.prompt(ctx, id, "lens-blind:skeptic")).rejects.toThrow(/non so valutarla/);
    expect(fs.existsSync(path.join(dirOf("NVS"), "phases"))).toBe(false);
  });

  it("a valuation closed again still says so: the first answer may have been lost", async () => {
    const id = await plantNotValuable("NVG", DAY);
    write(path.join(dirOf("NVG"), "run.json"), JSON.stringify({ id, userId, runStartedAt: null }));
    expect(await commands.chiudi(ctx, id, "valuation", [])).toEqual({ phase: "valuation", next: null, giaChiusa: true, esito: "non so valutarla" });
    await db.analysis.update({ where: { id }, data: { runStatus: "running", runPhase: "report1" } });
    expect(await commands.chiudi(ctx, id, "valuation", [])).toEqual({ phase: "valuation", next: "report1", giaChiusa: true, esito: "non so valutarla" });
  });

  it("`esporta` writes no expected value: it would carry a buy target and an upside", async () => {
    const id = await plantNotValuable("NVE", DAY);
    await db.analysis.update({ where: { id }, data: { priceAtAnalysis: 5, priceCurrency: "EUR" } });
    const { file } = (await commands.esporta(ctx, id)) as { file: string };
    expect(JSON.parse(fs.readFileSync(file, "utf8")).derived).toMatchObject({ verdict: null, reliability: null, expectedValue: null, scenarios: [{}, {}, {}] });
  });

  it("`confronta` gives its reasons with the measure and the range of its valuations, beside the values of the other", async () => {
    const valued = await plantAnalysis("NVC", 5 * DAY, { runStatus: "done", base: 8 });
    const id = await plantNotValuable("NVC", DAY);
    const { ultima, precedente } = (await commands.confronta(ctx, "NVC")) as { ultima: Record<string, unknown>; precedente: Record<string, unknown> };
    expect(precedente).toMatchObject({ analysisId: valued, ribassista: 8, base: 10, rialzista: 12, verdetto: "buy" });
    expect(ultima).toMatchObject({
      analysisId: id,
      metodo: "DCF",
      esito: "non so valutarla",
      motivi: ["the run's valuations are more than 50% apart (lowest 4.00, highest 9.00)"],
      campioni: { low: 4, high: 9, count: 5 },
    });
    // Its gates were never run: an empty list would read as «none failed».
    for (const key of ["base", "margine", "verdetto", "affidabilita", "controlliFalliti"]) expect(ultima).not.toHaveProperty(key);
  });
});

describe("consumo and esporta", () => {
  it("appends one line per ticker to consumi.jsonl, and refuses what is not a count", async () => {
    await commands.consumo(ctx, "CNS", JSON.stringify({ tokens: 1_200_000, minutes: 31, agents: 17, phases: { ricerca: 400_000 } }));
    const file = write(path.join(root, "consumo.json"), JSON.stringify({ tokens: 900_000, minutes: 25, agents: 16 }));
    await commands.consumo(ctx, "CNT", file);
    const lines = fs.readFileSync(path.join(ctx.target.proveDir, "consumi.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    expect(lines).toEqual([
      expect.objectContaining({ ticker: "CNS", tokens: 1_200_000, minutes: 31, agents: 17, phases: { ricerca: 400_000 } }),
      expect.objectContaining({ ticker: "CNT", tokens: 900_000, minutes: 25, agents: 16, phases: null }),
    ]);
    await expect(commands.consumo(ctx, "CNS", "molti")).rejects.toThrow(/non è un JSON/);
    await expect(commands.consumo(ctx, "CNS", JSON.stringify({ tokens: "tanti", minutes: 1, agents: 1 }))).rejects.toThrow(/tokens/);
  });

  it("never exports from production", async () => {
    const produzione: Ctx = { target: { kind: "produzione", url: "libsql://esempio-prod.example.test", proveDir: ctx.target.proveDir }, workDir: ctx.workDir };
    expect(await commands.esporta(produzione, "qualunque")).toMatchObject({ saltato: true });
    await expect(commands.esporta(ctx, "non-esiste")).rejects.toThrow(/non trovata/);
  });
});
