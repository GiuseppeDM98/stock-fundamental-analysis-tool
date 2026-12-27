// The commands of /deep-value (2026-12-26), one exported function each, run by cli.ts and by
// the tests. The command produces an analysis with the app's own code: the prompts are the
// app's request builders written to files, the answers are files written by agents of a Claude
// Code session, and everything that turns an answer into a row (the checks on a research, the
// median of the valuations, the margin, the gates, every write) is the app's function, called
// here. Nothing in this folder calls a model.
//
// Three rules hold for every command:
// - where it writes is decided once, by target.ts, before any module of the app is loaded:
//   the app's modules that open the database are imported inside the functions (`app()`),
//   never at the top of this file;
// - a command that closes a phase reads and validates everything first and writes last: a
//   missing file, an absent marker or too few valid valuations leave the row as it was;
// - no number an agent wrote reaches a column without the app's own sanitizer and closing code,
//   and no command reads a position, a watchlist row or an earlier analysis into a prompt.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { pickBlindCommitment } from "@/lib/ai/blind-commitment";
import { reportRequest, updateRequest, valuationRequest, type RequestText, type RunTexts } from "@/lib/ai/deep-value-requests";
import { asSaved, buildLensContext, degradedBlindNote, lensBlindRequest, lensFinalRequest, lensReconcileRequest, storedBlind, type LensContext } from "@/lib/ai/lens-requests";
import { profileDeciderPrompt, profileFromAnswer } from "@/lib/ai/profile-prompt";
import { combineResearchParts, OPTIONAL_RESEARCH_PARTS, researchPartsSummary, type ResearchPartRecords } from "@/lib/ai/research-parts";
import { buildResearchPartUserPrompt, buildResearchSystemPrompt, buildResearchUserPrompt } from "@/lib/ai/research-prompt";
import { hasNoFinancialRows, preprocessResearchOutput, RESEARCH_PART_SCHEMAS, type StatementsPartOutput } from "@/lib/ai/research-schema";
import { normalizeUrl } from "@/lib/ai/research-to-dataset";
import { createStreamGate } from "@/lib/ai/stream-gate";
import { computeDatasetAnchors } from "@/lib/datasets/anchors-bundle";
import { DATASET_WARNING_CODES } from "@/lib/datasets/parse";
import { datasetProfile } from "@/lib/grounding/method-rule";
import { buildGroundingPromptContext } from "@/lib/grounding/prompt-format";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import { profileFieldsSchema } from "@/lib/grounding/schema";
import { fillSharesFromQuote } from "@/lib/grounding/shares";
import { ANALYST_COLUMNS } from "@/lib/report/consensus";
import { lensNextPhase } from "@/lib/report/lens-progress";
import {
  CRITIQUE_START_MARKER,
  hasDeclaredIntrinsic,
  hasFullTriple,
  lastJsonFence,
  NOTES_START_MARKER,
  parseBlindJson,
  parseDeepValueJson,
  readSavedResult,
  REPORT_START_MARKER,
  sanitizeDeepValueResult,
  stripJsonBlock,
  withResultFence,
  type Phase1Quote,
} from "@/lib/report/parse-deep-value-json";
import { commandModelId, producedByCommand } from "@/lib/report/produced-by";
import { retryPlanOf } from "@/lib/report/run-status";
import { parseUpdateFacts } from "@/lib/report/update-facts";
import { candidateFromText, closeValuation, type ValuationCandidate } from "@/lib/report/valuation-close";
import { isShare, runBlockers, unvaluableLines, type BlockReason } from "@/lib/report/valuability";
import { readUnvaluable, readValuation } from "@/lib/report/valuation-read";
import { MIN_VALID_SAMPLES, VALUATION_SAMPLES } from "@/lib/report/valuation-samples";
import { normalizeTicker } from "@/lib/ticker";
import { DEEP_VALUE_PHASES, isDeepValuePhase, type DeepValuePhase } from "@/types/ai-run";
import { ANALYST_ANGLES, type AnalystAngle, type SavedAnalysis } from "@/types/analysis";
import { DATASET_REUSE_MAX_AGE_DAYS, RESEARCH_PARTS, type ResearchMeta, type ResearchPart, type StoredDataset } from "@/types/dataset";
import { VALUATION_PROFILES, type ProfileFields, type ValuationProfile } from "@/types/grounding";
import type { QuoteResponse } from "@/types/market";
import { exportRow } from "../export-row";
import { assertWritable, REPO_ROOT, type Target } from "./target";

/** What every command runs with: where it writes, and where the working folders are. */
export type Ctx = { target: Target; workDir: string };

/** A command that cannot go on: cli.ts prints the message on stderr and exits with 1. */
export class CommandError extends Error {}

const fail = (message: string): never => {
  throw new CommandError(message);
};

/** A command line that misses an operand: how the command is written. */
export const usage = (form: string): never => fail(`uso: cli.ts ${form}`);

/** The user the isolated database's rows belong to. */
export const PROVE_EMAIL = "prove@example.test";
/** A quote older than this is not the price an analysis starts on. */
export const QUOTE_MAX_AGE_MS = 30 * 60 * 1000;
export const DOWNLOAD_TIMEOUT_MS = 60_000;
export const DOWNLOAD_MAX_BYTES = 80 * 1024 * 1024;

const DAY_MS = 86_400_000;
const COMMAND_LANGUAGE = "Italiano";
const longDate = (date: Date) => date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

// ─── The app's modules that open the database, loaded after the target is fixed ────────────────

/** The stores, the database and the quote reader. lib/db.ts reads the URL when it is loaded,
 *  so the environment must already name this target's database.
 *  @throws when it names another one: a module was loaded before useTarget. */
async function app(ctx: Ctx) {
  if (process.env.TURSO_DATABASE_URL !== ctx.target.url) fail("il database dell'ambiente non è quello scelto da useTarget: nessun modulo dell'app va caricato prima");
  const [{ db }, analyses, datasets, yahoo, preferences] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/analyses-store"),
    import("@/lib/datasets/store"),
    import("@/lib/yahoo-client"),
    import("@/lib/ai/ai-preferences"),
  ]);
  return { db, analyses, datasets, getQuote: yahoo.getQuote, researchModel: preferences.RESEARCH_AI_SETTINGS.model };
}

/** Every write goes through here: a target built for the isolated file never reaches a remote one. */
function writable(ctx: Ctx): void {
  assertWritable(ctx.target, ctx.target.kind === "produzione" ? ["--produzione"] : []);
}

/**
 * Whose rows these are, the one place that says it: on the isolated database the fixture
 * user `prepara` creates; in production the user of DEEP_VALUE_USER_EMAIL, else the only user
 * of the table.
 * @throws when the user is missing («lancia prima prepara») or, in production without the
 *   variable, when there is not exactly one.
 */
export async function resolveUserId(target: Target): Promise<string> {
  const { db } = await import("@/lib/db");
  if (target.kind === "prove") {
    const user = await db.user.findUnique({ where: { email: PROVE_EMAIL }, select: { id: true } });
    return user?.id ?? fail("l'utente delle prove non esiste: lancia prima `prepara`");
  }
  const email = process.env.DEEP_VALUE_USER_EMAIL;
  if (email) {
    const user = await db.user.findUnique({ where: { email }, select: { id: true } });
    return user?.id ?? fail("nessun utente con l'indirizzo di DEEP_VALUE_USER_EMAIL");
  }
  const users = await db.user.findMany({ select: { id: true }, take: 2 });
  if (users.length !== 1) fail(`in produzione ci sono ${users.length === 0 ? "zero" : "più"} utenti: indica il tuo in DEEP_VALUE_USER_EMAIL (.env.local)`);
  return users[0].id;
}

// ─── Files ───────────────────────────────────────────────────────────────────────────────────

const tickerDir = (ctx: Ctx, ticker: string) => path.join(ctx.workDir, normalizeTicker(ticker));
// Windows line ends become \n: the parsers of an answer look for a fence followed by \n, and a
// file an agent wrote with \r\n would otherwise lose its json block without an error.
const readText = (file: string): string | null => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : null);
const writeJson = (file: string, value: unknown) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function readJson<T>(file: string): T | null {
  const text = readText(file);
  if (text == null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** aaaammgg-hhmmss, local time: the name of a folder of an earlier run. */
function stamp(date: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
}

/** Moves the named folders of an earlier run under `precedenti/<stamp>/` and leaves new, empty
 *  ones: what a run reads is then only what it wrote. Two runs in one second get two folders. */
function startFresh(dir: string, names: string[]): void {
  const used = names.filter((name) => fs.existsSync(path.join(dir, name)) && fs.readdirSync(path.join(dir, name)).length > 0);
  if (used.length > 0) {
    const base = path.join(dir, "precedenti", stamp());
    let archive = base;
    for (let n = 2; fs.existsSync(archive); n++) archive = `${base}-${n}`;
    fs.mkdirSync(archive, { recursive: true });
    for (const name of used) fs.renameSync(path.join(dir, name), path.join(archive, name));
  }
  for (const name of names) fs.mkdirSync(path.join(dir, name), { recursive: true });
}

// ─── prepara ─────────────────────────────────────────────────────────────────────────────────

const delegateName = (model: string) => model.charAt(0).toLowerCase() + model.slice(1);

/**
 * Whether the database has the schema this code reads: one read-only `findFirst()` per model,
 * with every column. A column or a table the code knows and the database lacks is the case
 * that would fail in the middle of an analysis; one more in the database is no error.
 * @throws naming what is missing.
 */
export async function checkSchema(db: PrismaClient): Promise<void> {
  const { Prisma } = await import("@/generated/prisma/client");
  const delegates = db as unknown as Record<string, { findFirst(): Promise<unknown> }>;
  for (const model of Object.values(Prisma.ModelName)) {
    try {
      await delegates[delegateName(model)].findFirst();
    } catch (err) {
      const known = err as { code?: string; meta?: { column?: string; table?: string; modelName?: string }; message?: string };
      const message = known.message ?? "";
      const missing =
        known.code === "P2022" || /no such column/i.test(message)
          ? (known.meta?.column ?? /no such column: ([\w.]+)/i.exec(message)?.[1] ?? `una colonna di ${model}`)
          : known.code === "P2021" || /no such table/i.test(message)
            ? (known.meta?.table ?? /no such table: ([\w.]+)/i.exec(message)?.[1] ?? `la tabella ${model}`)
            : null;
      if (missing == null) throw err;
      fail(`Il database di produzione è indietro rispetto a questo codice: manca ${missing}. Applica prima la migrazione (AGENTS.md § Prisma 7 + Turso).`);
    }
  }
}

/**
 * Prepares the target. On the isolated database: the folder, the schema of this repository
 * (`prisma migrate deploy`, nothing deleted and nothing seeded) and the fixture user, whose
 * password goes to `accesso.txt` beside the database. With `--produzione`: only the host, with
 * no connection opened, so that the command can show it and ask; with `confermato`, after the
 * owner's yes, the schema check and the user.
 */
export async function prepara(ctx: Ctx, options: { confermato?: boolean } = {}): Promise<object> {
  const { target } = ctx;
  if (target.kind === "produzione") {
    const host = new URL(target.url).host;
    if (!options.confermato) return { target, host };
    const { db } = await app(ctx);
    await checkSchema(db);
    return { target, host, userId: await resolveUserId(target) };
  }

  writable(ctx);
  fs.mkdirSync(target.proveDir, { recursive: true });
  // Node refuses to start a .cmd file without a shell on Windows; the arguments are fixed.
  const windows = process.platform === "win32";
  execFileSync(windows ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], {
    cwd: REPO_ROOT,
    env: { ...process.env, DATABASE_URL: target.url },
    // Captured: the command's stdout is its JSON and nothing else.
    stdio: "pipe",
    shell: windows,
  });
  const { db } = await app(ctx);
  const existing = await db.user.findUnique({ where: { email: PROVE_EMAIL }, select: { id: true } });
  if (existing) return { target, userId: existing.id };
  const password = randomBytes(12).toString("base64url");
  const { default: bcrypt } = await import("bcryptjs");
  const user = await db.user.create({ data: { email: PROVE_EMAIL, passwordHash: await bcrypt.hash(password, 12) }, select: { id: true } });
  // To look at the analyses in the app started on this file; never printed.
  fs.writeFileSync(path.join(target.proveDir, "accesso.txt"), `${PROVE_EMAIL}\n${password}\n`);
  return { target, userId: user.id };
}

// ─── quotazione ──────────────────────────────────────────────────────────────────────────────

type SavedQuote = QuoteResponse & { fetchedAt: string };

/** Reads the quote and writes it, with the instant, to `quote.json`. Nothing else moves. */
export async function quotazione(ctx: Ctx, ticker: string): Promise<object> {
  const { getQuote } = await app(ctx);
  const quote: SavedQuote = { ...(await getQuote(ticker)), fetchedAt: new Date().toISOString() };
  const dir = tickerDir(ctx, ticker);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "quote.json");
  writeJson(file, quote);
  return { file, price: quote.regularMarketPrice, currency: quote.currency, quoteType: quote.quoteType, fetchedAt: quote.fetchedAt };
}

function readQuote(ctx: Ctx, ticker: string): SavedQuote {
  return readJson<SavedQuote>(path.join(tickerDir(ctx, ticker), "quote.json")) ?? fail(`manca quote.json di ${normalizeTicker(ticker)}: lancia prima \`quotazione\``);
}

// ─── scarica ─────────────────────────────────────────────────────────────────────────────────

type RegistryRow = { part: ResearchPart | null; url: string; finalUrl: string; file: string; sha256: string; bytes: number; contentType: string | null; fetchedAt: string };

const EXTENSION_BY_TYPE: Record<string, string> = {
  "application/pdf": "pdf",
  "text/html": "html",
  "application/xhtml+xml": "html",
  "application/json": "json",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/xml": "xml",
  "text/xml": "xml",
};

const researchPartOf = (value: string | undefined): ResearchPart | null => RESEARCH_PARTS.find((part) => part === value) ?? null;

function registryOf(docsDir: string): RegistryRow[] {
  const text = readText(path.join(docsDir, "registro.jsonl")) ?? "";
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as RegistryRow);
}

/** The whole body, or a failure past the size limit: the declared length first, then the bytes. */
async function readBody(res: Response, maxBytes: number): Promise<Buffer> {
  if (Number(res.headers.get("content-length") ?? 0) > maxBytes) fail("il documento supera gli 80 MB");
  const chunks: Buffer[] = [];
  let bytes = 0;
  const reader = res.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      fail("il documento supera gli 80 MB");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/**
 * Downloads one document into `docs/` and records it in `docs/registro.jsonl`: the registry,
 * written here and never by an agent, is what later says that a cited address was really
 * opened. The file is untrusted data: named by this code, never run.
 * @throws, leaving neither a file nor a registry row, on an address that is not http(s), a
 *   status outside 2xx, an empty body, more than 80 MB or 60 seconds.
 */
export async function scarica(ctx: Ctx, ticker: string, url: string, options: { parte?: string; timeoutMs?: number; maxBytes?: number } = {}): Promise<object> {
  const part = options.parte === undefined ? null : (researchPartOf(options.parte) ?? fail(`parte sconosciuta: ${options.parte} (${RESEARCH_PARTS.join(", ")})`));
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return fail(`indirizzo non valido: ${url}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") fail("si scaricano solo indirizzi http(s)");

  let res: Response;
  let body: Buffer;
  try {
    res = await fetch(parsed, { redirect: "follow", signal: AbortSignal.timeout(options.timeoutMs ?? DOWNLOAD_TIMEOUT_MS) });
    if (!res.ok) fail(`${url}: stato ${res.status}`);
    body = await readBody(res, options.maxBytes ?? DOWNLOAD_MAX_BYTES);
  } catch (err) {
    if (err instanceof CommandError) throw err;
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return fail(`${url}: ${timedOut ? "tempo scaduto (60 s)" : err instanceof Error ? err.message : "scaricamento fallito"}`);
  }
  if (body.byteLength === 0) fail(`${url}: documento vuoto`);

  const docsDir = path.join(tickerDir(ctx, ticker), "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  const sha256 = createHash("sha256").update(body).digest("hex");
  const contentType = res.headers.get("content-type");
  const fromPath = /\.([a-z0-9]{1,5})$/i.exec(parsed.pathname)?.[1]?.toLowerCase();
  // A PDF is told by its first bytes: some sites serve one as a generic download, from an
  // address with no extension, and a file the agent cannot open as a PDF is of no use to it.
  const isPdf = body.subarray(0, 5).toString("latin1") === "%PDF-";
  const extension = isPdf ? "pdf" : (EXTENSION_BY_TYPE[(contentType ?? "").split(";")[0].trim().toLowerCase()] ?? fromPath ?? "bin");
  const file = `${registryOf(docsDir).length + 1}-${sha256.slice(0, 8)}.${extension}`;
  fs.writeFileSync(path.join(docsDir, file), body);
  const row: RegistryRow = { part, url, finalUrl: res.url || url, file, sha256, bytes: body.byteLength, contentType, fetchedAt: new Date().toISOString() };
  fs.appendFileSync(path.join(docsDir, "registro.jsonl"), `${JSON.stringify(row)}\n`);
  return { file: path.join(docsDir, file), bytes: row.bytes, contentType };
}

// ─── The research ────────────────────────────────────────────────────────────────────────────

type ResearchStep = "profile" | ResearchPart;

const PROFILE_ANSWER_FORMAT = `Answer with one JSON object and nothing else: { "known": true|false, "profile": "${VALUATION_PROFILES.join("|")}", "reason": "<one sentence>" }`;

/** The JSON of an agent's answer: the whole text, or its last fence. Undefined when neither parses. */
function jsonOf(text: string): unknown {
  for (const candidate of [text.trim(), lastJsonFence(text)]) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // Tried as the other form below.
    }
  }
  return undefined;
}

type PartOutput<P extends ResearchPart> = z.infer<(typeof RESEARCH_PART_SCHEMAS)[P]>;
type PartRead<P extends ResearchPart> = { ok: true; output: PartOutput<P> } | { ok: false; reason: string };

/** One part's answer as the app's research route reads it: the last fence, the preprocess, the
 *  part's schema; the statements must hold financial rows. */
function readPart<P extends ResearchPart>(researchDir: string, part: P): PartRead<P> {
  const text = readText(path.join(researchDir, `${part}.md`));
  if (text == null) return { ok: false, reason: "il file manca" };
  const fence = lastJsonFence(text);
  if (fence == null) return { ok: false, reason: "nessun blocco json" };
  let raw: unknown;
  try {
    raw = JSON.parse(fence);
  } catch {
    return { ok: false, reason: "json non valido" };
  }
  const preprocessed = preprocessResearchOutput(raw);
  if (part === "statements" && hasNoFinancialRows(preprocessed)) return { ok: false, reason: "nessun dato finanziario" };
  const parsed = RESEARCH_PART_SCHEMAS[part].safeParse(preprocessed);
  if (!parsed.success) return { ok: false, reason: "rifiutato dallo schema" };
  return { ok: true, output: parsed.data as PartOutput<P> };
}

function readProfile(researchDir: string): ProfileFields | null {
  const saved = profileFieldsSchema.safeParse(readJson(path.join(researchDir, "profile.json")));
  return saved.success ? saved.data : null;
}

/**
 * Writes the two prompt files of one step of a research. `profile` opens a new research: the
 * documents and answers of an earlier one move aside first, and a profile the user chose for
 * the ticker needs no agent. `statements` settles the profile (the agent's answer, read as the
 * app reads its classifier's) and stops on an undecided one; `market` and `estimates` are
 * built on what the statements declared.
 */
export async function ricercaPrompt(ctx: Ctx, ticker: string, step: string): Promise<object> {
  const part = step === "profile" ? step : (researchPartOf(step) ?? fail(`passo sconosciuto: ${step} (profile, ${RESEARCH_PARTS.join(", ")})`));
  const dir = tickerDir(ctx, ticker);
  const researchDir = path.join(dir, "research");
  const quote = readQuote(ctx, ticker);
  // As the app's research: four agents on a fund would end on the refusal of `avvia`.
  if (!isShare(quote.quoteType)) fail(`la ricerca non parte: ${BLOCK_WORDS.not_a_share}`);
  const listing = { ticker: normalizeTicker(ticker), companyName: quote.shortName, exchange: quote.exchange, quoteCurrency: quote.currency };
  const write = (system: string, user: string, answer: string) => {
    const files = { system: path.join(researchDir, `${part}.system.md`), user: path.join(researchDir, `${part}.user.md`) };
    fs.writeFileSync(files.system, system);
    fs.writeFileSync(files.user, user);
    // The step is asked again: what an earlier agent answered is not this request's answer.
    fs.rmSync(path.join(researchDir, answer), { force: true });
    return { agente: true, files, risposta: path.join(researchDir, answer) };
  };

  if (part === "profile") {
    startFresh(dir, ["docs", "research"]);
    const { datasets } = await app(ctx);
    const chosen = await datasets.userChosenProfile(await resolveUserId(ctx.target), listing.ticker);
    if (chosen) {
      writeJson(path.join(researchDir, "profile.json"), chosen);
      return { agente: false, profilo: chosen.profile };
    }
    const prompt = profileDeciderPrompt(listing);
    return write(prompt.system, `${prompt.user}\n\n${PROFILE_ANSWER_FORMAT}`, "profile.answer.json");
  }

  const currentDate = longDate(new Date());
  if (part === "statements") {
    let profile = readProfile(researchDir);
    if (!profile) {
      const answer = readText(path.join(researchDir, "profile.answer.json"));
      if (answer == null) fail("manca il profilo: lancia prima `ricerca-prompt <T> profile` e il suo agente");
      // An answer that does not read as JSON is an undecided one, like any other the app refuses.
      const decided = profileFromAnswer(jsonOf(answer ?? ""));
      if (decided.profileSource === "default") {
        fail("il profilo della società non è deciso: scrivilo con `profilo <T> <profilo>` (dal lotto, o chiedendo all'owner) e riprova");
      }
      writeJson(path.join(researchDir, "profile.json"), decided);
      profile = decided;
    }
    return write(buildResearchSystemPrompt({ currentDate, part, profile: profile.profile }), buildResearchUserPrompt(listing), "statements.md");
  }

  const statements = readPart(researchDir, "statements");
  if (!statements.ok) return fail(`statements: ${statements.reason}`);
  const output: StatementsPartOutput = statements.output;
  const fiscalYears = [...new Set(output.financials.map((row) => row.fiscalYear))].sort((a, b) => a - b);
  return write(buildResearchSystemPrompt({ currentDate, part, profile: "operating" }), buildResearchPartUserPrompt({ ...listing, meta: output.meta, fiscalYears }), `${part}.md`);
}

/** Writes the profile the owner chose: before the statements, for the research that follows
 *  (`research/profile.json`, saved with the dataset as the user's own); with a dataset id, on a
 *  dataset already saved, as the app's correction does. */
export async function profilo(ctx: Ctx, ticker: string, profile: string, options: { dataset?: string } = {}): Promise<object> {
  const chosen: ValuationProfile = VALUATION_PROFILES.find((p) => p === profile) ?? fail(`profilo sconosciuto: ${profile} (${VALUATION_PROFILES.join(", ")})`);
  if (options.dataset) {
    writable(ctx);
    const { datasets } = await app(ctx);
    const written = await datasets.setDatasetProfile(await resolveUserId(ctx.target), options.dataset, chosen);
    if (!written) fail(`dataset ${options.dataset} non trovato`);
    return { datasetId: options.dataset, profile: chosen, profileSource: "user" };
  }
  const researchDir = path.join(tickerDir(ctx, ticker), "research");
  fs.mkdirSync(researchDir, { recursive: true });
  const fields: ProfileFields = { profile: chosen, profileSource: "user", profileReason: null };
  writeJson(path.join(researchDir, "profile.json"), fields);
  return fields;
}

type PartStats = { searches: number; durationMs: number };

const wholeNumber = (value: number | undefined, name: string): number =>
  value !== undefined && Number.isInteger(value) && value >= 0 ? value : fail(`${name} deve essere un intero non negativo`);

/** Records how long one part's agent took and how many searches it made, from the agent's own
 *  summary: one entry per part, written by this script and never by an agent. A number the
 *  summary does not give is 0, never an estimate. */
export async function misura(ctx: Ctx, ticker: string, part: string, options: { ms?: number; ricerche?: number }): Promise<object> {
  const known = researchPartOf(part) ?? fail(`parte sconosciuta: ${part} (${RESEARCH_PARTS.join(", ")})`);
  const entry: PartStats = { searches: wholeNumber(options.ricerche ?? 0, "--ricerche"), durationMs: wholeNumber(options.ms, "--ms") };
  const researchDir = path.join(tickerDir(ctx, ticker), "research");
  fs.mkdirSync(researchDir, { recursive: true });
  const file = path.join(researchDir, "stats.json");
  const stats = { ...(readJson<Partial<Record<ResearchPart, PartStats>>>(file) ?? {}), [known]: entry };
  writeJson(file, stats);
  return stats;
}

/**
 * Closes a research: the three answers become a dataset through the app's own checks, as the
 * research route's close does. A source is verified only when its address is in the registry of
 * the files downloaded (and the file is still the one downloaded), never because an agent cites
 * it. A part named in `salta` is recorded as skipped; any other part that is missing or invalid
 * stops the command, which names every one of them and writes nothing.
 * @throws without the model, on a skip of the statements, on any failed part.
 */
export async function ricercaChiudi(ctx: Ctx, ticker: string, options: { modello?: string; salta?: string[] }): Promise<object> {
  const model = options.modello || fail("manca --modello: l'id del modello della sessione");
  const skipped = (options.salta ?? []).map((part) => OPTIONAL_RESEARCH_PARTS.find((p) => p === part) ?? fail(`--salta ${part}: si saltano solo ${OPTIONAL_RESEARCH_PARTS.join(" e ")}, mai i bilanci`));
  const dir = tickerDir(ctx, ticker);
  const researchDir = path.join(dir, "research");
  const docsDir = path.join(dir, "docs");

  // Every part that is read, before anything is judged: the message names them all.
  const statements = readPart(researchDir, "statements");
  const market = skipped.includes("market") ? null : readPart(researchDir, "market");
  const estimates = skipped.includes("estimates") ? null : readPart(researchDir, "estimates");
  const failures = [["statements", statements] as const, ["market", market] as const, ["estimates", estimates] as const].flatMap(([part, read]) => (read && !read.ok ? [`${part}: ${read.reason}`] : []));
  if (failures.length > 0) fail(`ricerca non chiusa, niente è stato scritto. ${failures.join("; ")}`);
  const profile = readProfile(researchDir) ?? fail("manca research/profile.json: il profilo si risolve con `ricerca-prompt <T> statements`");

  // The registry, each row checked against its file: one that no longer matches verifies nothing.
  const good: RegistryRow[] = [];
  const scartate: { url: string; file: string; motivo: string }[] = [];
  for (const row of registryOf(docsDir)) {
    const file = path.join(docsDir, row.file);
    const bytes = fs.existsSync(file) ? fs.readFileSync(file) : null;
    const motivo = bytes == null ? "il file manca" : bytes.byteLength !== row.bytes ? "la dimensione non torna" : createHash("sha256").update(bytes).digest("hex") !== row.sha256 ? "l'impronta non torna" : null;
    if (motivo) scartate.push({ url: row.url, file: row.file, motivo });
    else good.push(row);
  }
  // Every address of every good row, whatever its part: a page downloaded for a part that was
  // then skipped still verifies the row of another part that cites it.
  const seenUrls = [...new Set(good.flatMap((row) => [row.url, row.finalUrl]).map(normalizeUrl))];
  const stats = readJson<Partial<Record<ResearchPart, PartStats>>>(path.join(researchDir, "stats.json")) ?? {};
  const counters = (part: ResearchPart) => ({
    seenUrls,
    searches: stats[part]?.searches ?? 0,
    fetches: good.filter((row) => row.part === part).length,
    durationMs: stats[part]?.durationMs ?? 0,
    servedBy: commandModelId(model),
  });
  const records: ResearchPartRecords = {
    statements: statements.ok ? { status: "done", output: statements.output, ...counters("statements"), ...profile } : null,
    market: market?.ok ? { status: "done", output: market.output, ...counters("market") } : { status: "skipped" },
    estimates: estimates?.ok ? { status: "done", output: estimates.output, ...counters("estimates") } : { status: "skipped" },
  };

  const combined = combineResearchParts(records);
  if (combined.extract.financials.length === 0) fail("nessun dato finanziario nei bilanci");
  const skippedWarnings: ReconciliationWarning[] = combined.skipped.map((part) => ({ code: "research_part_skipped", severity: "info", fiscalYear: null, detail: part }));
  const { datasets, getQuote, researchModel } = await app(ctx);
  // The model is the catalog id the app's research would run on: the reader of a stored dataset
  // validates that field. Who answered is in `servedBy`.
  const research: ResearchMeta = { model: researchModel, effort: "high", profile: combined.extract.meta.profile, unverifiedSources: combined.unverified, ...researchPartsSummary(records) };

  // A quote taken now, best-effort as in the app: it costs the market-implied read and the
  // count of shares, not the dataset. The price never reaches a research prompt.
  const live = await getQuote(ticker).catch(() => null);
  const filled = fillSharesFromQuote(combined.extract, live && { ...live, price: live.regularMarketPrice });
  const keptCodes: readonly string[] = DATASET_WARNING_CODES;
  const userId = await resolveUserId(ctx.target);
  writable(ctx);
  const datasetId = await datasets.saveFinancialDataset(userId, {
    ticker,
    origin: "web",
    dataset: filled.dataset,
    blocks: null,
    warnings: [...combined.warnings.filter((w) => keptCodes.includes(w.code)), ...skippedWarnings, ...filled.warnings],
    research,
  });
  // Read back what was stored: a row that would not parse is caught here, not at its first use.
  const stored = (await datasets.getFinancialDataset(userId, datasetId)) ?? fail("il dataset salvato non si rilegge");
  const anchors = computeDatasetAnchors(stored.dataset, live && { price: live.regularMarketPrice, currency: live.currency });
  return { datasetId, warnings: [...stored.warnings, ...anchors.warnings], unverified: research.unverifiedSources, scartate, saltate: combined.skipped };
}

// ─── The analysis ────────────────────────────────────────────────────────────────────────────

/** `run.json`: the analysis the files of `phases/` belong to, with the last request the command
 *  took on its row (the start, then each claim). What decides is `id`; the request is kept for
 *  whoever reads the folder after a run that stopped. */
type SavedHandle = { id: string; userId: string; runStartedAt: string };

const runFile = (ctx: Ctx, ticker: string) => path.join(tickerDir(ctx, ticker), "run.json");

/** The handle of `run.json` when it is this analysis's. The working folder is the ticker's:
 *  after a second `avvia` on the same ticker its files are another run's, and closing the first
 *  with them would save one analysis's answers on another. @throws when it is not. */
function ownRun(ctx: Ctx, row: { id: string; ticker: string }, userId: string): SavedHandle {
  const handle = readJson<SavedHandle>(runFile(ctx, row.ticker));
  if (!handle || handle.id !== row.id || handle.userId !== userId) {
    return fail(`i file di lavoro di ${row.ticker} non sono dell'analisi ${row.id} (run.json è di un'altra corsa): questa non si può più proseguire da qui`);
  }
  return handle;
}

/**
 * Starts an analysis on a dataset: the row is created as the app creates it, at its web update,
 * with the price of `quote.json` and the model of the session as who produced it. The handle
 * goes to `run.json`, which names the analysis the working files belong to; the start leaves the
 * update taken, and its close uses that request (no claim can follow a start at once).
 * @throws, creating no row, without a quote of the last 30 minutes, without the model, on a
 *   dataset that is missing or of another ticker, or where the app would not start either
 *   (runBlockers).
 */
export async function avvia(ctx: Ctx, ticker: string, datasetId: string, options: { modello?: string; now?: number }): Promise<object> {
  const model = options.modello || fail("manca --modello: l'id del modello della sessione");
  const quote = readQuote(ctx, ticker);
  const age = (options.now ?? Date.now()) - new Date(quote.fetchedAt).getTime();
  if (!(age <= QUOTE_MAX_AGE_MS)) fail("la quotazione ha più di 30 minuti: lancia di nuovo `quotazione`");
  const { analyses, datasets } = await app(ctx);
  const userId = await resolveUserId(ctx.target);
  const stored = (await datasets.getFinancialDataset(userId, datasetId)) ?? fail(`dataset ${datasetId} non trovato`);
  const normalized = normalizeTicker(ticker);
  if (stored.dataset.datasetMeta.ticker !== normalized) fail(`il dataset ${datasetId} è di ${stored.dataset.datasetMeta.ticker}, non di ${normalized}`);
  const blockers = runBlockers(stored.dataset, quote.quoteType);
  if (blockers.length > 0) fail(`l'analisi non parte: ${blockers.map((reason) => BLOCK_WORDS[reason]).join("; ")}`);

  const dir = tickerDir(ctx, ticker);
  // A resume does not come through here, and finds the files of its run where they were.
  startFresh(dir, ["phases"]);
  writable(ctx);
  const handle = await analyses.startAnalysisRun(userId, {
    ticker: normalized,
    companyName: quote.shortName || normalized,
    datasetId: stored.id,
    reportLanguage: COMMAND_LANGUAGE,
    aiModel: commandModelId(model),
    aiEffort: "high",
    aiThinking: true,
    priceAtAnalysis: quote.regularMarketPrice > 0 ? quote.regularMarketPrice : null,
    priceCurrency: quote.currency ?? null,
  });
  const saved: SavedHandle = { id: handle.id, userId, runStartedAt: handle.runStartedAt.toISOString() };
  writeJson(runFile(ctx, ticker), saved);
  return { analysisId: handle.id };
}

const BLOCK_WORDS: Record<BlockReason, string> = {
  not_a_share: "non è l'azione di una società",
  profile_unconfirmed: "il profilo della società non è confermato (`profilo <T> <profilo> --dataset <id>`)",
};

/** What the command says of an analysis that could not value its stock: it has no verdict, and
 *  no lens to run. */
const NOT_VALUABLE = "non so valutarla";
const saysNotValuable = (row: { resultJson: string | null }) => (readSavedResult(row.resultJson)?.run?.unvaluable?.length ?? 0) > 0;

const LENS_STEPS = ["lens-blind", "lens-reconcile", "lens-final"] as const;
type LensStep = (typeof LENS_STEPS)[number];
type Step = { kind: DeepValuePhase; angle: null } | { kind: LensStep; angle: AnalystAngle };

function stepOf(phase: string): Step {
  const [kind, angle, extra] = phase.split(":");
  if (isDeepValuePhase(kind) && angle === undefined) return { kind, angle: null };
  const lensStep = LENS_STEPS.find((step) => step === kind);
  const known = ANALYST_ANGLES.find((a) => a === angle);
  if (lensStep && known && extra === undefined) return { kind: lensStep, angle: known };
  return fail(`fase sconosciuta: ${phase} (${DEEP_VALUE_PHASES.join(", ")}, ${LENS_STEPS.map((step) => `${step}:<${ANALYST_ANGLES.join("|")}>`).join(", ")})`);
}

/** The name a phase's files carry: a colon would hide the file on Windows. */
const phaseFile = (phase: string) => phase.replace(/:/g, "-");

type App = Awaited<ReturnType<typeof app>>;

/** The row of an analysis of this target's user, with its dataset. */
async function readRun(loaded: App, userId: string, analysisId: string) {
  const row = (await loaded.db.analysis.findFirst({ where: { id: analysisId, userId } })) ?? fail(`analisi ${analysisId} non trovata`);
  const stored: StoredDataset = (row.datasetId ? await loaded.datasets.getFinancialDataset(userId, row.datasetId) : null) ?? fail(`il dataset dell'analisi ${analysisId} non si legge più`);
  return { row, stored };
}

type RunRow = Awaited<ReturnType<typeof readRun>>["row"];

/** The run's frozen inputs, all from the row, as the app's route builds them for a phase: its
 *  price (0 without one), its currency, its date, and the profile the valuation was made under
 *  once it is on the row. */
function runTextsOf(row: RunRow, stored: StoredDataset): RunTexts {
  const currentPrice = row.priceAtAnalysis ?? 0;
  const currency = row.priceCurrency ?? "USD";
  const profile = readSavedResult(row.resultJson)?.run?.profile ?? datasetProfile(stored.dataset);
  return {
    ticker: row.ticker,
    companyName: row.companyName,
    language: row.reportLanguage ?? "English",
    currentDate: longDate(row.createdAt),
    currentPrice,
    currency,
    grounding: buildGroundingPromptContext(stored.blocks, stored.dataset, currentPrice, currency, stored.warnings, stored.research?.notes ?? null, profile),
    updateNotesMd: row.updateNotesMd,
    resultJson: row.resultJson,
    valuationMemo: row.valuationMemo,
    reportMd: row.reportMd,
    mosPercent: row.mosPercent,
  };
}

/** What a lens holds on its row: its commitment, its critique and its final result. */
type LensSeen = { blindJson: string | null; critiqueMd: string | null; resultJson: string | null };
/**
 * The angle's file beside its prompts. Besides the quote it is the command's memory of the
 * lens: `step` and `seen`, the phase its last `prompt` was written for and what the lens held
 * then; `closed`, what the lens held right after that phase's close; `closing`, set just
 * before the close writes. Between a prompt and its close an agent works for minutes, and the
 * app can run the same lens on the same analysis: the command writes, and asks again, only on
 * a lens that is as it last knew it, so what the app wrote (and paid for) is never overwritten
 * and no critique or numbers are saved beside a text they did not answer.
 */
type LensQuoteFile = { analysisId: string; quote: Phase1Quote; step?: LensStep; seen?: LensSeen; closing?: boolean; closed?: LensSeen };
const sameLens = (a: LensSeen, b: LensSeen) => a.blindJson === b.blindJson && a.critiqueMd === b.critiqueMd && a.resultJson === b.resultJson;
/** What the command last knew of the lens; undefined for a file from before this record. */
const knownLens = (file: LensQuoteFile | null): LensSeen | undefined => {
  const known = file?.closed ?? file?.seen;
  return known && known.resultJson !== undefined ? known : undefined;
};
const emptyLens = (lens: LensSeen) => lens.blindJson === null && lens.critiqueMd === null && lens.resultJson === null;
const lensChanged = (angle: AnalystAngle, what: string): never =>
  fail(`la lente ${angle} ${what} (può averla scritta l'app, dalla pagina dell'analisi): niente è stato scritto. Chiedi all'utente se tenere la lente che c'è; per rifarla da capo, col suo sì: \`prompt <id> lens-blind:${angle} --rifai\``);

/** The three columns of one lens, as they are now. */
async function lensState(loaded: App, userId: string, analysisId: string, angle: AnalystAngle): Promise<LensSeen> {
  const c = ANALYST_COLUMNS[angle];
  const row = (await loaded.db.analysis.findFirst({ where: { id: analysisId, userId }, select: { [c.blind]: true, [c.critique]: true, [c.result]: true } })) as Record<string, unknown> | null;
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  return { blindJson: text(row?.[c.blind]), critiqueMd: text(row?.[c.critique]), resultJson: text(row?.[c.result]) };
}

/** Whether the lens, changed since the prompt, is as this phase's own write would leave it: a
 *  close that wrote and then died before recording it (`closing`) is taken for done. */
function writtenByClose(step: LensStep, seen: LensSeen, now: LensSeen): boolean {
  if (step === "lens-blind") return now.critiqueMd === null && now.resultJson === null;
  if (step === "lens-reconcile") return now.blindJson === seen.blindJson && now.critiqueMd !== null && now.critiqueMd !== seen.critiqueMd && now.resultJson === null;
  return now.blindJson === seen.blindJson && now.critiqueMd === seen.critiqueMd && now.resultJson !== null && now.resultJson !== seen.resultJson;
}

/**
 * Whether a lens's close may write. Run before the answer is read, so a bad answer on a lens
 * that changed says the lens changed.
 * @returns "closed" when this phase is already on the row (a close typed again after its answer
 *   was lost), else what the lens held at the phase's prompt.
 * @throws on a file of another analysis or another phase, and on a lens that changed.
 */
async function lensCloseGate(loaded: App, userId: string, analysisId: string, angle: AnalystAngle, quoteFile: string, step: LensStep): Promise<"closed" | LensSeen> {
  const file = readJson<LensQuoteFile>(quoteFile);
  if (file?.analysisId !== analysisId) return fail(`i file della lente ${angle} in ${path.dirname(quoteFile)} non sono dell'analisi ${analysisId}: lancia prima il suo \`prompt\``);
  const seen = knownLens({ ...file, closed: undefined });
  if (file.step && LENS_STEPS.indexOf(file.step) > LENS_STEPS.indexOf(step)) {
    return fail(`${step}:${angle} è già chiusa: la lente è a ${file.step}. Prosegui da lì, senza rifare questa fase`);
  }
  if (file.step !== step || !seen) {
    return fail(`${step}:${angle} non ha il suo \`prompt\`: l'ultimo scritto per questa lente è ${file.step ?? "di una versione di prima"}. Lancia \`prompt ${analysisId} ${step}:${angle}\` e richiedi la risposta`);
  }
  const now = await lensState(loaded, userId, analysisId, angle);
  if (file.closed && sameLens(now, file.closed)) return "closed";
  if (sameLens(now, seen)) return seen;
  if (file.closing && !file.closed && writtenByClose(step, seen, now)) {
    writeJson(quoteFile, { ...file, closed: now } satisfies LensQuoteFile);
    return "closed";
  }
  return lensChanged(angle, `è cambiata da quando ${step} è stata preparata`);
}

/** Marks the angle's file just before the close writes, and records the lens right after. */
const lensClosing = (quoteFile: string) => writeJson(quoteFile, { ...readJson<LensQuoteFile>(quoteFile)!, closing: true });
async function lensClosed(loaded: App, userId: string, analysisId: string, angle: AnalystAngle, quoteFile: string): Promise<void> {
  writeJson(quoteFile, { ...readJson<LensQuoteFile>(quoteFile)!, closed: await lensState(loaded, userId, analysisId, angle) });
}

/**
 * The context of one lens of a finished analysis, as the verify route prepares it.
 * @param quoteFrom - "live": Phase 1 reads the quote now (best-effort) and saves it beside the
 *   prompts; "saved": that file, the quote Phase 1 is closed with; "row": the quote the stored
 *   commitment worked on, else the file when Phase 1 left no commitment.
 * @param asking - The phase a prompt is being written for: the angle's files become this
 *   analysis's and this phase's (`lens-<angle>.quote.json` names both, with what the lens
 *   holds now). A close requires them to be: the folder is the ticker's, and an answer written
 *   for another analysis of it must not be saved on this one.
 * @param rifai - With a `lens-blind` prompt: start the lens over whatever it holds (the owner's
 *   yes to losing it).
 * @throws when a prompt is asked on a lens that is not as the command last knew it, or that
 *   holds something the command has no record of: it may be the app's.
 * @throws on an analysis the app's own calls made: its lenses are run from the app.
 */
async function lensOf(ctx: Ctx, loaded: App, userId: string, analysisId: string, angle: AnalystAngle, quoteFrom: "live" | "saved" | "row", asking: LensStep | false, rifai = false): Promise<{ lens: LensContext; phasesDir: string; quote: Phase1Quote }> {
  // Before the row: a lens the app writes between the two reads is then newer in the prompt
  // than in this record, and the close stops.
  const seen = asking ? await lensState(loaded, userId, analysisId, angle) : undefined;
  const row = (await loaded.analyses.readLensRow(analysisId, userId, angle)) ?? fail(`analisi ${analysisId} non trovata`);
  commandRun({ id: analysisId, aiModel: (await loaded.analyses.readRunModel(userId, analysisId)) ?? null });
  // A lens reviews a finished report; for the same reason nothing here claims the row.
  if (row.runStatus !== "done") fail(`l'analisi ${analysisId} non è finita: le lenti girano su un report finito`);
  if (saysNotValuable(row)) fail(`l'analisi ${analysisId} dice «${NOT_VALUABLE}»: non ha numeri su cui dare un secondo parere, e le lenti non si fanno`);
  const phasesDir = path.join(tickerDir(ctx, row.ticker), "phases");
  fs.mkdirSync(phasesDir, { recursive: true });
  const quoteFile = path.join(phasesDir, `lens-${angle}.quote.json`);
  // Before the angle's file is rewritten: a prompt that cannot be written leaves it as it was.
  if (asking === "lens-final" && !row.critiqueMd) fail("manca la critica: prima `lens-reconcile`");
  let quote: Phase1Quote;
  const prior = readJson<LensQuoteFile>(quoteFile);
  if (asking && seen && !(rifai && asking === "lens-blind")) {
    const mine = prior?.analysisId === analysisId ? prior : null;
    let known = knownLens(mine);
    // A close that wrote and died before recording it: the lens is as that write left it. Only
    // for the phase after it: the same phase asked again, or a new start, would write over
    // what is there, which may be the app's if that write never arrived.
    const next = mine?.step ? LENS_STEPS.indexOf(asking) === LENS_STEPS.indexOf(mine.step) + 1 : false;
    if (next && known && mine?.step && mine.seen && mine.closing && !mine.closed && writtenByClose(mine.step, mine.seen, seen)) known = seen;
    if (!known && asking !== "lens-blind" && emptyLens(seen)) fail(`la lente ${angle} è vuota: lancia prima \`prompt ${analysisId} lens-blind:${angle}\``);
    if (known ? !sameLens(known, seen) : !(asking === "lens-blind" && emptyLens(seen))) {
      lensChanged(angle, known ? "è cambiata da quando il comando l'ha letta l'ultima volta" : "non è vuota e il comando non l'ha scritta in questa cartella");
    }
  }
  if (quoteFrom === "live") {
    const live = await loaded.getQuote(row.ticker).catch(() => null);
    quote = live && live.regularMarketPrice > 0 ? { price: live.regularMarketPrice, currency: live.currency ?? "" } : null;
    writeJson(quoteFile, { analysisId, quote, step: asking || undefined, seen } satisfies LensQuoteFile);
  } else {
    const read = prior;
    // A file left by a lens of another analysis of the ticker is not this one's.
    const saved = read?.analysisId === analysisId ? read : null;
    if (!asking && saved == null) fail(`i file della lente ${angle} in ${phasesDir} non sono dell'analisi ${analysisId}: lancia prima il suo \`prompt\``);
    const committed = quoteFrom === "row" ? parseBlindJson(row.blindJson ?? "")?.phase1Quote : undefined;
    if (committed === undefined && saved == null) fail(`manca ${quoteFile}: lancia prima \`prompt ${analysisId} lens-blind:${angle}\``);
    quote = committed !== undefined ? committed : (saved?.quote ?? null);
    if (asking) writeJson(quoteFile, { analysisId, quote, step: asking, seen } satisfies LensQuoteFile);
  }
  const grounding = (await loaded.datasets.readAnalysisGrounding(userId, row)) ?? fail(`il dataset dell'analisi ${analysisId} non si legge più`);
  const lens = buildLensContext({ row, angle, language: row.reportLanguage ?? COMMAND_LANGUAGE, grounding, quote, currentDate: longDate(new Date()) }) ?? fail("le ancore del dataset non si costruiscono: la lente non ha dati su cui impegnarsi");
  return { lens, phasesDir, quote };
}

/**
 * Writes what the app would send for one phase: `phases/<phase>.system.md` and
 * `.messages.json`, from the row and its dataset alone.
 * @throws on a phase whose input is not on the row yet.
 */
export async function prompt(ctx: Ctx, analysisId: string, phase: string, options: { rifai?: boolean } = {}): Promise<object> {
  const step = stepOf(phase);
  const loaded = await app(ctx);
  const userId = await resolveUserId(ctx.target);
  let request: RequestText;
  let phasesDir: string;
  if (step.angle) {
    const prepared = await lensOf(ctx, loaded, userId, analysisId, step.angle, step.kind === "lens-blind" ? "live" : "row", step.kind, options.rifai === true);
    phasesDir = prepared.phasesDir;
    const { lens } = prepared;
    if (step.kind === "lens-blind") request = lensBlindRequest(lens);
    else if (step.kind === "lens-reconcile") request = lensReconcileRequest(lens, storedBlind(lens));
    else request = lensFinalRequest(lens, storedBlind(lens), lens.row.critiqueMd || fail("manca la critica: prima `lens-reconcile`"));
  } else {
    const { row, stored } = await readRun(loaded, userId, analysisId);
    commandRun(row);
    ownRun(ctx, row, userId);
    // Asking again for a phase already on the row would send agents to write what no close
    // will take, and remove nothing useful: the run goes on from where the row is.
    if (reachedPhase(row) > DEEP_VALUE_PHASES.indexOf(step.kind)) fail(`la fase ${step.kind} è già scritta: l'analisi ${row.id} è ${row.runStatus === "done" ? "finita" : `alla fase ${row.runPhase}`}`);
    phasesDir = path.join(tickerDir(ctx, row.ticker), "phases");
    fs.mkdirSync(phasesDir, { recursive: true });
    const run = runTextsOf(row, stored);
    if (step.kind === "update") request = updateRequest(run);
    else if (step.kind === "valuation") request = valuationRequest(run.updateNotesMd ? run : fail("manca la nota web: prima `chiudi update`"), datasetProfile(stored.dataset));
    else if (!run.resultJson) request = fail("manca la valutazione: prima `chiudi valuation`");
    else if (step.kind === "report2" && !run.reportMd) request = fail("manca la prima metà del report: prima `chiudi report1`");
    else request = reportRequest(run, step.kind === "report1" ? 1 : 2);
  }
  const name = phaseFile(phase);
  const base = path.join(phasesDir, name);
  const files = { system: `${base}.system.md`, messages: `${base}.messages.json` };
  fs.writeFileSync(files.system, request.system);
  writeJson(files.messages, request.messages);
  // The phase is asked again: an answer an earlier agent left is not this request's, and a new
  // agent that wrote nothing must not be closed with it.
  for (const file of fs.readdirSync(phasesDir)) {
    if (file === `${name}.answer.md` || (file.startsWith(`${name}.`) && file.endsWith(".answer.md"))) fs.rmSync(path.join(phasesDir, file));
  }
  // Where the agents write: one file, or one per sample for the valuation.
  const risposta = step.kind === "valuation" ? Array.from({ length: VALUATION_SAMPLES }, (_, i) => `${base}.${i + 1}.answer.md`) : `${base}.answer.md`;
  return { files, risposta };
}

/** How far a run has got: the index of the phase it is at, past the last one when finished. */
const reachedPhase = (row: { runStatus: string | null; runPhase: string | null }) =>
  row.runStatus === "done" ? DEEP_VALUE_PHASES.length : isDeepValuePhase(row.runPhase) ? DEEP_VALUE_PHASES.indexOf(row.runPhase) : -1;

/** An answer's path as the command may write it: as `prompt` printed it, or from the ticker's
 *  working folder (`phases/update.answer.md`), since the scripts run from the repo's root. */
const answerPath = (ctx: Ctx, ticker: string, file: string): string => {
  const fromTicker = path.join(tickerDir(ctx, ticker), file);
  return !fs.existsSync(file) && !path.isAbsolute(file) && fs.existsSync(fromTicker) ? fromTicker : file;
};

/** An agent's answer: the file must exist and hold something. */
function answerOf(file: string | undefined): string {
  const text = file ? readText(file) : null;
  if (text == null) fail(`il file della risposta manca: ${file ?? "(nessuno)"}`);
  if (text!.trim() === "") fail(`il file della risposta è vuoto: ${file}`);
  return text!;
}

/** The text after the phase's marker, as the app's stream gate keeps it: the marker and what
 *  precedes it never reach the row. @throws when the marker is absent or nothing follows it. */
function afterMarker(text: string, marker: string, file: string | undefined): string {
  const gate = createStreamGate(marker);
  const kept = gate.push(text);
  if (!gate.opened()) fail(`${file}: manca il marcatore ${marker}`);
  if (kept.trim() === "") fail(`${file}: niente dopo il marcatore ${marker}`);
  return kept;
}

/** A run the app's own calls started is closed by the app, never from here: the row would keep
 *  the app's model while a Claude Code session wrote its text. @throws on such a row. */
function commandRun(row: { id: string; aiModel: string | null }): void {
  if (producedByCommand(row.aiModel) == null) fail(`l'analisi ${row.id} è stata avviata dall'app: si riprende dall'app, non dal comando`);
}

/**
 * Takes the row for one phase, as the app's request does. A row of the command is taken by the
 * command alone (the app refuses it) and by one script at a time, so a request already in flight
 * at this phase is no one at work: it is the start (`avvia` leaves the update taken), or a close
 * of this phase that was cut after its claim, the claim's own answer lost included. That request
 * is used again; a new claim would be refused, for 330 s as still in progress and then for good
 * as out of order, and nothing could free the row.
 * @throws with the app's own refusal (not found, out of order).
 */
async function claim(ctx: Ctx, loaded: App, userId: string, row: RunRow, phase: DeepValuePhase): Promise<{ id: string; userId: string; runStartedAt: Date; reportMd: string; resultJson: string | null }> {
  ownRun(ctx, row, userId);
  const record = (runStartedAt: Date) => writeJson(runFile(ctx, row.ticker), { id: row.id, userId, runStartedAt: runStartedAt.toISOString() } satisfies SavedHandle);
  if (row.runStatus === "running" && row.runPhase === phase && row.runStartedAt != null) {
    record(row.runStartedAt);
    return { id: row.id, userId, runStartedAt: row.runStartedAt, reportMd: row.reportMd, resultJson: row.resultJson };
  }
  try {
    const claimed = await loaded.analyses.claimRunPhase(userId, row.id, phase);
    record(claimed.runStartedAt);
    return claimed;
  } catch (err) {
    if (err instanceof CommandError) throw err;
    return fail(`l'analisi ${row.id} non è alla fase ${phase}: ${err instanceof Error ? err.message : err}`);
  }
}

const written = (count: number, what: string) => {
  if (count === 0) fail(`${what}: nessuna riga scritta (la riga è cambiata o non c'è più)`);
};

async function closeLens(ctx: Ctx, loaded: App, userId: string, analysisId: string, step: { kind: LensStep; angle: AnalystAngle }, given: string | undefined): Promise<object> {
  const { analyses } = loaded;
  const owner = (await loaded.db.analysis.findFirst({ where: { id: analysisId, userId }, select: { ticker: true } })) ?? fail(`analisi ${analysisId} non trovata`);
  const file = given && answerPath(ctx, owner.ticker, given);
  const { angle } = step;
  commandRun({ id: analysisId, aiModel: (await analyses.readRunModel(userId, analysisId)) ?? null });
  const quoteFile = path.join(tickerDir(ctx, owner.ticker), "phases", `lens-${angle}.quote.json`);
  const seen = await lensCloseGate(loaded, userId, analysisId, angle, quoteFile, step.kind);
  if (seen === "closed") return { angle, giaChiusa: true };
  const text = answerOf(file);
  if (step.kind === "lens-blind") {
    const { lens, quote } = await lensOf(ctx, loaded, userId, analysisId, angle, "saved", false);
    const picked = pickBlindCommitment(text);
    const clean = picked ? sanitizeDeepValueResult(picked.result) : null;
    // A commitment without the three intrinsic values is no error: the lens goes on as a
    // single-phase review, as in the app.
    const blind = hasFullTriple(clean) && hasDeclaredIntrinsic(clean) ? asSaved(clean, lens) : null;
    writable(ctx);
    lensClosing(quoteFile);
    written(await analyses.saveLensBlind(analysisId, userId, angle, blind && picked ? { ...blind, rationale: picked.rationale, phase1Quote: quote } : null), "lens-blind");
    await lensClosed(loaded, userId, analysisId, angle, quoteFile);
    return { angle, degraded: blind === null };
  }
  if (step.kind === "lens-reconcile") {
    const critique = afterMarker(text, CRITIQUE_START_MARKER, file);
    if (stripJsonBlock(critique).trim() === "") fail(`${file}: la critica è vuota`);
    const { lens } = await lensOf(ctx, loaded, userId, analysisId, angle, "row", false);
    const noted = storedBlind(lens) ? critique : `${critique}\n\n${degradedBlindNote(lens.isItalian)}`;
    writable(ctx);
    lensClosing(quoteFile);
    // Keyed on the commitment recorded at the prompt, not on the row as it is now.
    written(await analyses.saveLensCritique(analysisId, userId, angle, stripJsonBlock(noted), seen.blindJson), "lens-reconcile");
    await lensClosed(loaded, userId, analysisId, angle, quoteFile);
    return { angle, degraded: storedBlind(lens) === null };
  }
  const parsed = parseDeepValueJson(text);
  if (!hasFullTriple(parsed) || !hasDeclaredIntrinsic(parsed)) return fail(`${file}: i numeri finali non ci sono (tre valori intrinseci)`);
  const { lens } = await lensOf(ctx, loaded, userId, analysisId, angle, "row", false);
  // The critique recorded at the prompt is the one the numbers answer.
  const critiqueMd = seen.critiqueMd || fail("manca la critica: prima `lens-reconcile`");
  // The column holds an ISO code alone; the result knows an analysis in pence.
  const analysisCurrency = lens.row.currency ?? readSavedResult(lens.row.resultJson)?.currency ?? null;
  const result = asSaved(parsed, lens);
  writable(ctx);
  lensClosing(quoteFile);
  written(await analyses.saveLensResult(analysisId, userId, angle, critiqueMd, result, analysisCurrency), "lens-final");
  await lensClosed(loaded, userId, analysisId, angle, quoteFile);
  return { angle, method: result.method, base: result.base.intrinsic ?? null };
}

/**
 * Closes one phase with the answers of its agents, through the app's own writes. Everything is
 * read and validated first; the row is touched last, so a refused answer leaves a phase that
 * can be closed again.
 * @param files - One answer; for the valuation, one per sample.
 */
export async function chiudi(ctx: Ctx, analysisId: string, phase: string, given: string[]): Promise<object> {
  const step = stepOf(phase);
  const loaded = await app(ctx);
  const { analyses } = loaded;
  const userId = await resolveUserId(ctx.target);
  if (step.angle) return closeLens(ctx, loaded, userId, analysisId, step, given[0]);
  const { row, stored } = await readRun(loaded, userId, analysisId);
  const files = given.map((file) => answerPath(ctx, row.ticker, file));
  commandRun(row);
  ownRun(ctx, row, userId);
  // A phase the row is already past was written: by a close whose answer was lost on the way
  // back, or by a command typed twice. Nothing is written again (the update's write, which
  // takes no new claim, would otherwise send a finished analysis back to its valuation).
  // `next` is where the row is, not the phase after the one asked: the two differ when the
  // command is typed on a run that went further.
  if (reachedPhase(row) > DEEP_VALUE_PHASES.indexOf(step.kind)) return { phase: step.kind, next: row.runStatus === "done" ? null : row.runPhase, giaChiusa: true, ...(saysNotValuable(row) && { esito: NOT_VALUABLE }) };

  if (step.kind === "update") {
    const notes = afterMarker(answerOf(files[0]), NOTES_START_MARKER, files[0]);
    if (!parseUpdateFacts(notes)) fail(`${files[0]}: manca il blocco json dei fatti in coda alla nota`);
    writable(ctx);
    // The start left the update taken: `claim` uses that request.
    written(await analyses.finishUpdatePhase(await claim(ctx, loaded, userId, row, "update"), notes), "update");
    return { phase: "update", next: "valuation" };
  }

  if (step.kind === "valuation") {
    // Without paths, the five files `prompt` named: there a sample whose agent wrote nothing is
    // a lost sample, as a call that never answered is in the app, and the others still decide
    // if they are enough. A path given by hand must exist: a mistyped one is named, never
    // counted as a sample that failed.
    const standard = files.length === 0;
    if (standard) files.push(...Array.from({ length: VALUATION_SAMPLES }, (_, i) => path.join(tickerDir(ctx, row.ticker), "phases", `valuation.${i + 1}.answer.md`)));
    // The app asks for five and no more, each its own answer: a sixth would make every reader
    // drop the run's facts, and one answer passed twice would count as two that agree.
    if (files.length > VALUATION_SAMPLES) fail(`i campioni sono al più ${VALUATION_SAMPLES}: ne sono arrivati ${files.length}`);
    const absent = files.filter((file) => !fs.existsSync(file));
    if (!standard && absent.length > 0) fail(`il file della risposta manca: ${absent.join(", ")}`);
    if (absent.length === files.length) fail(`nessuna risposta della valutazione in ${path.dirname(files[0])}: gli agenti scrivono valuation.<n>.answer.md`);
    const texts = files.map((file) => readText(file)).map((text) => (text != null && text.trim() !== "" ? text : null));
    const mancanti = texts.flatMap((text, i) => (text == null ? [i + 1] : []));
    const present = texts.filter((text): text is string => text != null);
    if (new Set(files.map((file) => path.resolve(file))).size !== files.length || new Set(present).size !== present.length) fail("lo stesso campione è passato due volte: ogni file è la risposta di un agente diverso");
    const outcomes = texts.map((text, i) => (text == null ? "no_valuation" : candidateFromText(text, "end_turn", i + 1)));
    const candidates = outcomes.filter((outcome): outcome is ValuationCandidate => typeof outcome !== "string");
    const run = runTextsOf(row, stored);
    const closed = closeValuation(
      candidates,
      { extract: run.grounding.extract, currentPrice: run.currentPrice, currency: run.currency, updateNotesMd: row.updateNotesMd, profile: datasetProfile(stored.dataset) },
      MIN_VALID_SAMPLES
    );
    if (!closed) return fail(`valutazione non chiusa, la riga è intatta: ${candidates.length} campioni validi su ${files.length}, ne servono ${MIN_VALID_SAMPLES} nella stessa valuta${mancanti.length > 0 ? ` (senza risposta: ${mancanti.join(", ")})` : ""}`);
    writable(ctx);
    const claimed = await claim(ctx, loaded, userId, row, "valuation");
    written(await analyses.finishValuationPhase(claimed, { result: closed.result, memo: closed.memo, mosPercent: closed.mosPercent, unvaluable: closed.unvaluable }), "valuation");
    return { phase: "valuation", next: "report1", chosenSample: closed.chosenIndex, validSamples: candidates.length, mancanti, mosPercent: closed.mosPercent, failedGates: closed.result.run?.failedGates ?? [], ...(closed.unvaluable.length > 0 ? { esito: NOT_VALUABLE, motivi: closed.unvaluable } : {}) };
  }

  const half = afterMarker(answerOf(files[0]), REPORT_START_MARKER, files[0]);
  if (step.kind === "report1") {
    writable(ctx);
    const claimed = await claim(ctx, loaded, userId, row, "report1");
    written(await analyses.finishReportPart(claimed, { reportMd: half, last: false }), "report1");
    return { phase: "report1", next: "report2" };
  }
  if (!row.resultJson || !row.reportMd) return fail("manca la valutazione o la prima metà del report sulla riga");
  writable(ctx);
  const claimed = await claim(ctx, loaded, userId, row, "report2");
  // The two halves joined as the app joins them, then the stored valuation as the last fence.
  const reportMd = withResultFence(`${claimed.reportMd}\n\n${half}`, claimed.resultJson ?? row.resultJson);
  written(await analyses.finishReportPart(claimed, { reportMd, last: true }), "report2");
  return { phase: "report2", next: null, analysisId };
}

// ─── stato ───────────────────────────────────────────────────────────────────────────────────

type Lots = { lotti?: Record<string, string[]>; iniziati?: Record<string, string>; fermati?: Record<string, string>; profili?: Record<string, string> };
type Todo = { ticker: string; da: string; analysisId?: string; datasetId?: string; lenti?: AnalystAngle[]; profilo?: string; risposte?: string[]; nonRipresa?: string };

const missingLenses = (row: Record<string, unknown>) => ANALYST_ANGLES.filter((angle) => lensNextPhase(row, angle) !== null);
const isFresh = (dataset: StoredDataset | null, now: number, after = 0) => {
  if (!dataset) return false;
  const born = new Date(dataset.createdAt).getTime();
  return born > after && now - born < DATASET_REUSE_MAX_AGE_DAYS * DAY_MS;
};

type StateRow = { id: string; ticker: string; runStatus: string; runPhase: string | null; runStartedAt: Date | null; createdAt: Date; aiModel: string | null };

/**
 * The phase an unfinished run resumes from, within the hour of its start, or why it does not:
 * a run the app started resumes there (as the app refuses the command's), only the app writes
 * a failure, a run whose working files are not in this folder cannot be closed from it, and
 * past the hour the quote and the web notes are too old.
 */
function resumeOf(ctx: Ctx, row: StateRow, now: number): { phase: DeepValuePhase; perche: null } | { phase: null; perche: string } {
  const no = (perche: string) => ({ phase: null, perche });
  if (producedByCommand(row.aiModel) == null) return no("avviata dall'app: si riprende dall'app");
  if (row.runStatus !== "running") return no("fallita");
  if (readJson<SavedHandle>(runFile(ctx, row.ticker))?.id !== row.id) return no("i file di lavoro di questa corsa non sono in questa cartella");
  const plan = retryPlanOf(row, now);
  return plan.restart ? no("avviata più di un'ora fa: prezzo e nota web sono superati") : { phase: plan.phase, perche: null };
}

/** The answers already written for a phase since its last `prompt` (which removes the earlier
 *  ones): a session that stopped before its `chiudi` closes with these instead of asking again. */
function answersOf(ctx: Ctx, ticker: string, phase: DeepValuePhase): string[] {
  const base = path.join(tickerDir(ctx, ticker), "phases", phase);
  const files = phase === "valuation" ? Array.from({ length: VALUATION_SAMPLES }, (_, i) => `${base}.${i + 1}.answer.md`) : [`${base}.answer.md`];
  return files.filter((file) => (readText(file) ?? "").trim() !== "");
}

/**
 * Where each ticker stands, and what the command does next (`da`). With a lot, what is left to
 * do in it: the tickers already analysed since the lot began are skipped, a dataset born before
 * it is never reused, and the first call writes when the lot began.
 * @throws, before reading or writing anything, on `--lotto` with `--riusa-dataset`.
 */
export async function stato(ctx: Ctx, tickers: string[], options: { lotto?: string; riusaDataset?: boolean; now?: number } = {}): Promise<object> {
  if (options.lotto !== undefined && options.riusaDataset) fail("`--riusa-dataset` non vale in un lotto: un dataset nato prima dell'inizio del lotto non si riusa");
  const now = options.now ?? Date.now();
  const { db, datasets } = await app(ctx);
  const userId = await resolveUserId(ctx.target);
  const latestAnalysis = (ticker: string) => db.analysis.findFirst({ where: { userId, ticker }, orderBy: { createdAt: "desc" } });
  // A lot is the command's round: an analysis the app made in the meantime is none of its
  // (its lenses could not be run from here either), and the ticker is done by the command.
  const latestInLot = (ticker: string, after: Date) =>
    db.analysis.findFirst({ where: { userId, ticker, createdAt: { gt: after }, aiModel: { startsWith: commandModelId("") } }, orderBy: { createdAt: "desc" } });

  if (options.lotto === undefined) {
    const righe = [];
    for (const raw of tickers) {
      const ticker = normalizeTicker(raw);
      const dataset = await datasets.latestFinancialDataset(userId, ticker);
      const analysis = await latestAnalysis(ticker);
      const resume = analysis && analysis.runStatus !== "done" ? resumeOf(ctx, analysis, now) : null;
      const phase = resume?.phase ?? null;
      const da = analysis?.runStatus === "done" ? null : (phase ?? (isFresh(dataset, now) ? "analisi" : "ricerca"));
      righe.push({
        ticker,
        dataset: dataset && {
          id: dataset.id,
          createdAt: dataset.createdAt,
          profileSource: dataset.dataset.meta.profileSource ?? "default",
          saltate: dataset.warnings.filter((w) => w.code === "research_part_skipped").map((w) => w.detail),
        },
        analisi: analysis && { id: analysis.id, runStatus: analysis.runStatus, runPhase: analysis.runPhase, createdAt: analysis.createdAt.toISOString() },
        // Finished with no value: nothing is left to do on it, and no lens will run.
        ...(analysis?.runStatus === "done" && saysNotValuable(analysis) ? { esito: NOT_VALUABLE } : {}),
        lenti: analysis?.runStatus === "done" ? ANALYST_ANGLES.filter((angle) => !missingLenses(analysis).includes(angle)) : [],
        da,
        ...(phase ? { risposte: answersOf(ctx, ticker, phase) } : {}),
        ...(resume?.perche ? { nonRipresa: resume.perche } : {}),
      });
    }
    return { titoli: righe };
  }

  const file = path.join(ctx.target.proveDir, "lotti.json");
  const lots = readJson<Lots>(file) ?? fail(`manca ${file}: i lotti del giro`);
  const lot = lots.lotti?.[options.lotto] ?? fail(`il lotto ${options.lotto} non è in ${file}`);
  let started = lots.iniziati?.[options.lotto];
  if (!started) {
    started = new Date(now).toISOString();
    writeJson(file, { ...lots, iniziati: { ...lots.iniziati, [options.lotto]: started } });
  }
  const startedAt = new Date(started);
  const daFare: Todo[] = [];
  const fatti: string[] = [];
  const fermati: { ticker: string; rilievo: string }[] = [];
  for (const raw of lot) {
    const ticker = normalizeTicker(raw);
    const rilievo = lots.fermati?.[raw] ?? lots.fermati?.[ticker];
    if (rilievo) {
      fermati.push({ ticker, rilievo });
      continue;
    }
    const profilo = lots.profili?.[raw] ?? lots.profili?.[ticker];
    const todo = (rest: Omit<Todo, "ticker" | "profilo">) => daFare.push({ ticker, ...rest, ...(profilo ? { profilo } : {}) });
    // Only what was born in the lot counts: an analysis finished before it is redone.
    const analysis = await latestInLot(ticker, startedAt);
    if (analysis?.runStatus === "done") {
      const lenti = saysNotValuable(analysis) ? [] : missingLenses(analysis);
      if (lenti.length === 0) fatti.push(ticker);
      else todo({ da: "lenti", analysisId: analysis.id, lenti });
      continue;
    }
    const resume = analysis ? resumeOf(ctx, analysis, now) : null;
    if (analysis && resume?.phase) {
      todo({ da: resume.phase, analysisId: analysis.id, risposte: answersOf(ctx, ticker, resume.phase) });
      continue;
    }
    const why = resume?.perche ? { nonRipresa: resume.perche } : {};
    const dataset = await datasets.latestFinancialDataset(userId, ticker);
    if (dataset && isFresh(dataset, now, startedAt.getTime())) todo({ da: "analisi", datasetId: dataset.id, ...why });
    else todo({ da: "ricerca", ...why });
  }
  return { lotto: options.lotto, iniziato: started, daFare, fatti, fermati };
}

// ─── esporta, confronta, consumo ─────────────────────────────────────────────────────────────

/** Writes the analysis as an export file beside the isolated database. Never from production:
 *  the proofs stay out of the repository and the real analyses stay in the app. */
export async function esporta(ctx: Ctx, analysisId: string): Promise<object> {
  if (ctx.target.kind === "produzione") return { saltato: true, motivo: "con --produzione non si esporta: l'analisi si legge nell'app" };
  const { db } = await app(ctx);
  const userId = await resolveUserId(ctx.target);
  const row = (await db.analysis.findFirst({ where: { id: analysisId, userId }, select: { ticker: true, createdAt: true } })) ?? fail(`analisi ${analysisId} non trovata`);
  const content = await exportRow(db, analysisId, { note: `Analisi di /deep-value sul database isolato delle prove (${PROVE_EMAIL}).`, requests: [] });
  const file = path.join(ctx.target.proveDir, `${row.ticker}-${stamp(row.createdAt).slice(0, 8)}-${analysisId}.json`);
  writeJson(file, content);
  return { file };
}

/** The last two finished analyses of a ticker side by side, each at the price saved with it.
 *  One that could not value the stock has its reasons with their measures and the range of its
 *  valuations instead of the values, and no failed checks: none was run on it.
 *  It reads two analyses and writes nothing: what it prints never enters a prompt. */
export async function confronta(ctx: Ctx, ticker: string): Promise<object> {
  const { db, datasets } = await app(ctx);
  const userId = await resolveUserId(ctx.target);
  const normalized = normalizeTicker(ticker);
  const rows = await db.analysis.findMany({ where: { userId, ticker: normalized, runStatus: "done" }, orderBy: { createdAt: "desc" }, take: 2 });
  if (rows.length === 0) fail(`nessuna analisi finita di ${normalized}`);
  const column = async (row: (typeof rows)[number]) => {
    const saved = { ...row, createdAt: row.createdAt.toISOString(), runStartedAt: row.runStartedAt?.toISOString() ?? null } as unknown as SavedAnalysis;
    const result = readSavedResult(row.resultJson);
    const who = { analysisId: row.id, del: row.createdAt.toISOString(), scrittaDa: row.aiModel, metodo: row.valuationMethod, valuta: row.currency };
    const unvaluable = readUnvaluable(saved);
    if (unvaluable) {
      const extract = await datasets.readAnalysisExtract(userId, row);
      const motivi = result?.run && hasFullTriple(result) && extract ? unvaluableLines(result.run, result, extract) : unvaluable.reasons;
      return { ...who, esito: NOT_VALUABLE, motivi, campioni: unvaluable.samplesRange, prezzoSalvato: row.priceAtAnalysis };
    }
    const read = readValuation(saved, { price: row.priceAtAnalysis, currency: row.priceCurrency });
    return {
      ...who,
      ribassista: read?.intrinsic.bear ?? null,
      base: read?.intrinsic.base ?? null,
      rialzista: read?.intrinsic.bull ?? null,
      margine: row.mosPercent,
      prezzoSalvato: row.priceAtAnalysis,
      verdetto: read?.verdict ?? null,
      affidabilita: read?.reliability ?? null,
      controlliFalliti: result?.run?.failedGates ?? [],
    };
  };
  return { ticker: normalized, ultima: await column(rows[0]), precedente: rows[1] ? await column(rows[1]) : null };
}

/** Appends what one ticker cost the subscription to `consumi.jsonl`: the sums of its agents'
 *  own summaries, the relaunched ones included. @param json - The object, or a file that holds it. */
export async function consumo(ctx: Ctx, ticker: string, json: string): Promise<object> {
  const text = fs.existsSync(json) ? fs.readFileSync(json, "utf8") : json;
  let parsed: { tokens?: unknown; minutes?: unknown; agents?: unknown; phases?: unknown };
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail("il consumo non è un JSON: { tokens, minutes, agents, phases }");
  }
  const amount = (value: unknown, name: string): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fail(`${name} deve essere un numero non negativo`));
  const row = {
    ticker: normalizeTicker(ticker),
    at: new Date().toISOString(),
    tokens: amount(parsed.tokens, "tokens"),
    minutes: amount(parsed.minutes, "minutes"),
    agents: amount(parsed.agents, "agents"),
    phases: parsed.phases ?? null,
  };
  fs.mkdirSync(ctx.target.proveDir, { recursive: true });
  const file = path.join(ctx.target.proveDir, "consumi.jsonl");
  fs.appendFileSync(file, `${JSON.stringify(row)}\n`);
  return { file, ...row };
}
