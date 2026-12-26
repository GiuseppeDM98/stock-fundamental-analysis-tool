/**
 * A comparison run: one real Deep Value run on a dataset exported from an earlier one, so that
 * only the code (and the model's own variance) differs between the two.
 *
 *   npx tsx scripts/comparison-run.ts import <export.json> [--profile <p>]    → the dataset's id
 *   npx tsx --tsconfig <file> scripts/comparison-run.ts profile <ticker> <company name> → JSON on stdout
 *   npx tsx scripts/comparison-run.ts research <ticker>                       → the dataset's id
 *   npx tsx scripts/comparison-run.ts export-dataset <datasetId> <out.json>
 *   npx tsx scripts/comparison-run.ts run <ticker> <datasetId> [--lenses]     → the analysis's id
 *   npx tsx scripts/comparison-run.ts run <ticker> <datasetId> --resume <analysisId> [--lenses]
 *   npx tsx scripts/comparison-run.ts lenses <analysisId>                     → the analysis's id
 *   npx tsx scripts/comparison-run.ts export <analysisId> <out.json> [--price <n>]
 *   npx tsx scripts/comparison-run.ts margin <folder>                         → JSON on stdout
 *   npx tsx scripts/comparison-run.ts reliability <export.json>...            → JSON on stdout
 *
 * `margin` applies the margin-of-safety rule to runs already exported (`<TICKER>-run<N>.json`),
 * with no request, no server and no database; `reliability` reads the exports it is given the
 * same way: the verdict of each at the price saved with it, and how far to trust it. `profile`
 * asks the classifier what kind of company a ticker is (one small PAID call, no server and no
 * database; it loads a server-only module, so it needs the tsconfig of doc/guide/collaudo.md
 * § 6), and `import --profile` writes that answer on the dataset. The rest
 * only ever touches the isolated `file:` database (e2e/support/env.ts) and the server started
 * by hand on it (port 3200, WORKFLOW.md § 3), signed in as fixture user A. `research` runs the
 * three parts of a web research as /analyze does (a profile the user chose on an earlier dataset
 * of the ticker holds), and `export-dataset` writes a dataset alone, in the shape `import` reads.
 * `research`, `run` and `lenses` call PAID models: they start only with the owner's yes. `lenses` runs the three lenses of a
 * finished analysis again from their first phase, over the ones it has: export it before. The export goes outside the repository;
 * this file holds no figure and no ticker.
 *
 * `research`, `run` and `lenses` leave the durations of their requests in `.e2e/comparison-<id>.json`,
 * which the exports read back. The tokens and searches of each request are in the server's log
 * (`[tool-loop] round N usage`, `sample M round N` inside the valuation), one request at a time
 * because this driver never sends two.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../generated/prisma/client";
import { E2E_BASE_URL, E2E_DB_URL, E2E_DIR, assertIsolatedDatabaseUrl } from "../e2e/support/env";
import { E2E_PASSWORD, USER_A } from "../e2e/support/fixtures";
import { parseStoredDataset } from "../lib/datasets/parse";
import { buildDividendProjection } from "../lib/dividends/projection";
import { checkReportStructure, checkValuationBridges, withDeclaredKillPrice } from "../lib/grounding/postcheck";
import { ANALYST_COLUMNS } from "../lib/report/consensus";
import { lensNextPhase } from "../lib/report/lens-progress";
import { computeMarginOfSafety, type MarginOfSafety } from "../lib/report/margin-of-safety";
import { hasFullTriple, parseBlindJson, readSavedResult, stripJsonBlock, type ParsedAnalystResult } from "../lib/report/parse-deep-value-json";
import { UNIT_SCALE } from "../lib/report/units";
import { parseUpdateFacts } from "../lib/report/update-facts";
import { withoutFloatNoise } from "../lib/report/valuation";
import { readValuation, type Reliability } from "../lib/report/valuation-read";
import { samplesSpread, type ValuationSample } from "../lib/report/valuation-samples";
import { getVerdict, type Verdict } from "../lib/report/verdict";
import type { AnalystResult } from "../components/report/types";
import { VALUATION_PROFILES, type GroundedFinancials, type ValuationProfile } from "../types/grounding";
import { parseSseEvent } from "../lib/sse-reader";
import { DEEP_VALUE_PHASES, LENS_PHASES, isDeepValuePhase, nextDeepValuePhase, type AiRunEvent, type DeepValuePhase } from "../types/ai-run";
import { ANALYST_ANGLES, type SavedAnalysis } from "../types/analysis";

type RequestRecord = { what: string; startedAt: string; wallMs: number; httpStatus: number; terminal: "done" | "error" | "cut" | "refused"; error?: string };

function openDatabase(url: string, where: string): PrismaClient {
  assertIsolatedDatabaseUrl(url, where);
  return new PrismaClient({ adapter: new PrismaLibSql({ url }) });
}

/** @param id of the analysis, or of the dataset a research saved. */
const telemetryPath = (id: string) => path.join(E2E_DIR, `comparison-${id}.json`);

/** Plants the `dataset` of an export as a row of fixture user A, dated now so that it is
 *  neither stale nor confused with the original.
 *  @param profile the classifier's answer, written as its own; without it the dataset keeps
 *    what the export has (undecided, on one made before profiles). @returns its id. */
export async function importDataset(file: string, url: string = E2E_DB_URL, profile?: ValuationProfile): Promise<string> {
  const db = openDatabase(url, "comparison-run import");
  try {
    const { dataset } = JSON.parse(fs.readFileSync(file, "utf8")) as { dataset?: Record<string, string | null> };
    if (!dataset?.dataJson || !dataset.ticker || !dataset.origin) throw new Error(`${file}: no dataset to import`);
    const createdAt = new Date();
    const data = JSON.parse(dataset.dataJson) as GroundedFinancials;
    const dataJson = profile ? JSON.stringify({ ...data, meta: { ...data.meta, profile, profileSource: "decider", profileReason: null } }) : dataset.dataJson;
    const row = await db.financialDataset.create({
      data: {
        userId: USER_A.id,
        ticker: dataset.ticker,
        origin: dataset.origin,
        currency: dataset.currency ?? null,
        units: dataset.units ?? null,
        coverageLabel: dataset.coverageLabel ?? null,
        dataJson,
        blocksJson: dataset.blocksJson ?? null,
        warningsJson: dataset.warningsJson ?? "[]",
        researchJson: dataset.researchJson ?? null,
        createdAt,
      },
    });
    // A row the app could not read would surface only as «dataset not found», after the login.
    if (!parseStoredDataset(row)) throw new Error(`${file}: the dataset does not validate against today's schema`);
    return row.id;
  } finally {
    await db.$disconnect();
  }
}

type HttpResult = { status: number; headers: http.IncomingHttpHeaders; body: string };

/** One request with node:http: Node's fetch gives up after 300 s without response headers,
 *  and a phase may be longer than that when a model is slow. A connection lost half-way
 *  resolves with what had arrived (the stage event names the paid run); one that never
 *  answered rejects. */
function request(method: string, route: string, headers: Record<string, string>, body?: string): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const req = http.request(`${E2E_BASE_URL}${route}`, { method, headers: { ...headers, ...(body ? { "Content-Length": String(Buffer.byteLength(body)) } : {}) } }, (res) => {
      const chunks: Buffer[] = [];
      const settle = () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") });
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", settle);
      res.on("error", settle);
    });
    req.on("error", reject);
    req.end(body);
  });
}

/** Signs in as user A over HTTP. The sessions the suite saves are signed with its own secret,
 *  which a server started by hand refuses. @returns the cookie header. */
async function signIn(): Promise<string> {
  const jar = new Map<string, string>();
  const keep = (res: HttpResult) => {
    for (const cookie of res.headers["set-cookie"] ?? []) {
      const [pair] = cookie.split(";");
      jar.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
  };
  const header = () => [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  const csrf = await request("GET", "/api/auth/csrf", {});
  keep(csrf);
  const form = new URLSearchParams({ csrfToken: (JSON.parse(csrf.body) as { csrfToken: string }).csrfToken, email: USER_A.email, password: E2E_PASSWORD, json: "true" });
  keep(await request("POST", "/api/auth/callback/credentials", { Cookie: header(), "Content-Type": "application/x-www-form-urlencoded" }, form.toString()));
  const session = JSON.parse((await request("GET", "/api/auth/session", { Cookie: header() })).body) as { user?: { id?: string } } | null;
  // The id proves the server reads the isolated database: fixture user A exists nowhere else.
  if (session?.user?.id !== USER_A.id) throw new Error("sign-in as fixture user A failed: is the isolated server on this database?");
  return header();
}

type PhaseEnd = { record: RequestRecord; events: AiRunEvent[] };

/** One staged request, read to its terminal event. */
async function runPhase(cookie: string, route: string, what: string, body: Record<string, unknown>): Promise<PhaseEnd> {
  const startedAt = new Date();
  // A server gone before it answered is a record too («refused», status 0): the run it
  // belongs to can be resumed.
  const lost = (error: Error): HttpResult => ({ status: 0, headers: {}, body: error.message });
  const res = await request("POST", route, { Cookie: cookie, "Content-Type": "application/json" }, JSON.stringify(body)).catch(lost);
  const wallMs = Date.now() - startedAt.getTime();
  const base = { what, startedAt: startedAt.toISOString(), wallMs, httpStatus: res.status };
  if (res.status !== 200) return { record: { ...base, terminal: "refused", error: res.body.slice(0, 300) }, events: [] };
  // The tail after the last blank line is the half-written event of a cut stream.
  const events = res.body
    .split("\n\n")
    .slice(0, -1)
    .map((raw) => parseSseEvent<AiRunEvent>(raw))
    .filter((event): event is AiRunEvent => event != null);
  const last = events.at(-1);
  const terminal = last?.type === "done" || last?.type === "error" ? last.type : "cut";
  return { record: { ...base, terminal, ...(last?.type === "error" ? { error: last.error } : {}) }, events };
}

/** The analysis as the server left it: whether its report is finished, and the phase each
 *  lens stands at, so that nothing already paid for is asked again (within
 *  the hour of the run: later the server starts an unfinished report over, with a new quote). */
async function readRow(analysisId: string): Promise<SavedAnalysis> {
  const db = openDatabase(E2E_DB_URL, "comparison-run run");
  try {
    const row = await db.analysis.findUnique({ where: { id: analysisId } });
    if (!row) throw new Error(`analysis ${analysisId} not found`);
    return row as unknown as SavedAnalysis;
  } finally {
    await db.$disconnect();
  }
}

const readRecords = (analysisId: string): RequestRecord[] =>
  fs.existsSync(telemetryPath(analysisId)) ? (JSON.parse(fs.readFileSync(telemetryPath(analysisId), "utf8")) as RequestRecord[]) : [];

const logRecord = (record: RequestRecord) =>
  console.log(`${record.what}: ${record.terminal} in ${Math.round(record.wallMs / 1000)} s${record.error ? ` — ${record.error}` : ""}`);

/** Empties the three lenses of an analysis, so that whatever a stopped rerun leaves on the row
 *  is of this round: a resume skips a complete lens, and one of the round before would be
 *  exported as if it had been run again. */
export async function clearLenses(analysisId: string, url: string = E2E_DB_URL): Promise<void> {
  const db = openDatabase(url, "comparison-run lenses");
  try {
    const columns = ANALYST_ANGLES.flatMap((angle) => Object.values(ANALYST_COLUMNS[angle]));
    await db.analysis.update({ where: { id: analysisId }, data: Object.fromEntries(columns.map((column) => [column, null])) });
  } finally {
    await db.$disconnect();
  }
}

/** The three lenses of a finished analysis, run again from their first phase; stops at the
 *  first request that is not done (`run … --resume <id> --lenses` finishes what is left).
 *  The telemetry starts over: it is that of the lenses on the row. @returns the analysis's id. */
export async function rerunLenses(analysisId: string): Promise<string> {
  const { ticker, runStatus } = await readRow(analysisId);
  if (runStatus !== "done") throw new Error(`analysis ${analysisId} is not finished`);
  const cookie = await signIn();
  await clearLenses(analysisId);
  const records: RequestRecord[] = [];
  for (const angle of ANALYST_ANGLES) {
    for (const phase of LENS_PHASES) {
      const { record } = await runPhase(cookie, "/api/ai/deep-value/verify", `${angle} ${phase}`, { ticker, analysisId, angle, language: "Italiano", phase });
      records.push(record);
      fs.writeFileSync(telemetryPath(analysisId), JSON.stringify(records, null, 2));
      logRecord(record);
      if (record.terminal !== "done") throw new Error(`stopped at ${record.what}; resume with run ${ticker} <datasetId> --resume ${analysisId} --lenses`);
    }
  }
  return analysisId;
}

/** The whole chain of a run, one request at a time; stops at the first phase that is not done,
 *  naming the command that resumes it. @returns the analysis's id. */
export async function runComparison(ticker: string, datasetId: string, { lenses = false, resume }: { lenses?: boolean; resume?: string } = {}): Promise<string> {
  assertIsolatedDatabaseUrl(E2E_DB_URL, "comparison-run run");
  const cookie = await signIn();
  let analysisId = resume ?? null;
  const records: RequestRecord[] = resume ? readRecords(resume) : [];
  const note = ({ record }: PhaseEnd) => {
    records.push(record);
    if (analysisId) fs.writeFileSync(telemetryPath(analysisId), JSON.stringify(records, null, 2));
    logRecord(record);
    if (record.terminal !== "done") throw new Error(`stopped at ${record.what}${analysisId ? `; resume with --resume ${analysisId}${lenses ? " --lenses" : ""}` : ""}`);
  };

  let phase: DeepValuePhase | null = resume ? null : DEEP_VALUE_PHASES[0];
  let body: Record<string, unknown> = resume ? { analysisId: resume } : { ticker, datasetId, language: "Italiano" };
  let reportDone = resume != null && (await readRow(resume)).runStatus === "done";
  while (!reportDone) {
    const end = await runPhase(cookie, "/api/ai/deep-value", phase ?? "resume", body);
    const opened = end.events[0]?.type === "stage" ? end.events[0] : null;
    analysisId ??= opened?.analysisId ?? null;
    // A resume runs the phase the row stands at: the stage event names it.
    if (opened && isDeepValuePhase(opened.stage)) phase = opened.stage;
    end.record.what = phase ?? end.record.what;
    note(end);
    phase = phase && nextDeepValuePhase(phase);
    body = { analysisId, phase };
    reportDone = phase === null;
  }

  if (lenses) {
    const row = await readRow(analysisId!);
    for (const angle of ANALYST_ANGLES) {
      const from = lensNextPhase(row, angle);
      for (const lensPhase of from ? LENS_PHASES.slice(LENS_PHASES.indexOf(from)) : []) {
        note(await runPhase(cookie, "/api/ai/deep-value/verify", `${angle} ${lensPhase}`, { ticker, analysisId, angle, language: "Italiano", phase: lensPhase }));
      }
    }
  }
  return analysisId!;
}

type ResearchAnswer = { runId?: string; next?: string | null; error?: string; result?: { datasetId: string } };

/** A web research, one part at a time, as /analyze asks for them. Stops at the first part that
 *  fails, naming it: what the parts before it collected stays on the server for a day.
 *  @returns the id of the dataset it saved. */
export async function runResearch(ticker: string): Promise<string> {
  assertIsolatedDatabaseUrl(E2E_DB_URL, "comparison-run research");
  const cookie = await signIn();
  const records: RequestRecord[] = [];
  let part: string = "statements";
  let body: Record<string, unknown> = { ticker };
  for (;;) {
    const startedAt = new Date();
    const res = await request("POST", "/api/ai/research", { Cookie: cookie, "Content-Type": "application/json" }, JSON.stringify(body));
    const answer = JSON.parse(res.body) as ResearchAnswer;
    const isDone = res.status === 200;
    const record: RequestRecord = {
      what: `research ${part}`,
      startedAt: startedAt.toISOString(),
      wallMs: Date.now() - startedAt.getTime(),
      httpStatus: res.status,
      terminal: isDone ? "done" : "error",
      ...(answer.error && { error: answer.error }),
    };
    records.push(record);
    logRecord(record);
    if (!isDone) throw new Error(`stopped at ${record.what} of run ${answer.runId ?? "?"}`);
    if (answer.result) {
      fs.writeFileSync(telemetryPath(answer.result.datasetId), JSON.stringify(records, null, 2));
      return answer.result.datasetId;
    }
    if (!answer.next) throw new Error("the research answered neither a next part nor a dataset");
    part = answer.next;
    body = { runId: answer.runId, part };
  }
}

/** Writes a dataset's row alone, under the key `import` and the earlier exports use, with the
 *  durations of the research that made it. */
export async function exportDataset(datasetId: string, outFile: string, url: string = E2E_DB_URL): Promise<void> {
  const db = openDatabase(url, "comparison-run export-dataset");
  try {
    const dataset = await db.financialDataset.findUnique({ where: { id: datasetId } });
    if (!dataset) throw new Error(`dataset ${datasetId} not found`);
    fs.writeFileSync(outFile, JSON.stringify({ exportedAt: new Date().toISOString(), ticker: dataset.ticker, dataset, telemetry: { requests: readRecords(datasetId) } }, null, 2));
  } finally {
    await db.$disconnect();
  }
}

/** What each lens said, blind and final, with the gates on its own numbers at the price of
 *  its first phase: a check that was red on the commitment is repaired when it is green on the
 *  final JSON, whatever the lens says. */
function lensesOf(analysis: SavedAnalysis, extract: GroundedFinancials | null) {
  const profile = readSavedResult(analysis.resultJson)?.run?.profile ?? null;
  const facts = parseUpdateFacts(analysis.updateNotesMd);
  return Object.fromEntries(
    ANALYST_ANGLES.map((angle) => {
      const columns = ANALYST_COLUMNS[angle];
      const blindJson = analysis[columns.blind] as string | null | undefined;
      const blind = parseBlindJson(blindJson ?? "");
      const final = readSavedResult(analysis[columns.result] as string | null | undefined);
      const quote = blind?.phase1Quote ?? (analysis.priceAtAnalysis != null ? { price: analysis.priceAtAnalysis, currency: analysis.priceCurrency ?? "" } : null);
      const gatesOf = (result: ParsedAnalystResult | null) =>
        quote && hasFullTriple(result) ? checkValuationBridges(withDeclaredKillPrice(result, angle), analysis.mosPercent, quote.price, quote.currency, extract, facts, { isLens: true, profile })?.gates ?? [] : [];
      return [angle, { blind, final, blindGates: gatesOf(blind), finalGates: gatesOf(final) }];
    })
  );
}

/** Writes an analysis with its dataset, the durations of its requests and what the app reads
 *  from it (`derived`: gates, verdict, scenarios, recomputed with the app's own functions, at
 *  the price the run was valued at). The keys are those of the earlier exports. `atPrice` adds
 *  the verdict at that price: two runs of a ticker made hours apart are compared on one. */
export async function exportAnalysis(analysisId: string, outFile: string, url: string = E2E_DB_URL, atPrice?: number): Promise<void> {
  const db = openDatabase(url, "comparison-run export");
  try {
    const analysis = await db.analysis.findUnique({ where: { id: analysisId } });
    if (!analysis) throw new Error(`analysis ${analysisId} not found`);
    const dataset = analysis.datasetId ? await db.financialDataset.findUnique({ where: { id: analysis.datasetId } }) : null;
    const stored = dataset ? parseStoredDataset(dataset) : null;
    const result = readSavedResult(analysis.resultJson);
    const price = analysis.priceAtAnalysis;
    const currency = analysis.priceCurrency ?? "";
    const saved = { ...analysis, createdAt: analysis.createdAt.toISOString(), runStartedAt: analysis.runStartedAt?.toISOString() ?? null } as unknown as SavedAnalysis;
    const read = readValuation(saved, price == null ? null : { price, currency });
    const extract = stored?.dataset ?? null;
    const postCheck =
      hasFullTriple(result) && price != null ? checkValuationBridges(result, analysis.mosPercent, price, currency, extract, parseUpdateFacts(analysis.updateNotesMd), { profile: result.run?.profile ?? null }) : null;
    const derived = {
      profile: result?.run?.profile ?? null,
      mosPercent: analysis.mosPercent,
      price,
      priceCurrency: analysis.priceCurrency,
      verdict: read?.verdict ?? null,
      verdictAtPrice: atPrice == null ? null : { price: atPrice, verdict: readValuation(saved, { price: atPrice, currency })?.verdict ?? null },
      samples: result?.run?.samples ?? null,
      samplesSpread: result?.run ? samplesSpread(result.run.samples) : null,
      storedBuyTargets: { bull: analysis.fairValueBull, base: analysis.fairValueBase, bear: analysis.fairValueBear },
      storedIntrinsic: read?.intrinsic ?? null,
      result,
      gates: postCheck ? [...postCheck.gates, checkReportStructure(stripJsonBlock(analysis.reportMd))] : [],
      hiddenByProfile: postCheck?.hiddenByProfile ?? [],
      scenarios: postCheck?.scenarios ?? [],
      expectedValue: postCheck?.expectedValue ?? null,
      marketImplied: postCheck?.marketImplied ?? null,
      priceAnchoringFlag: postCheck?.priceAnchoringFlag ?? false,
      crossCheckBridge: postCheck?.crossCheckBridge ?? null,
      basis: postCheck?.basis ?? null,
      updateFacts: parseUpdateFacts(analysis.updateNotesMd),
      dividends: hasFullTriple(result) && extract ? buildDividendProjection(result, extract.financials, price) : null,
      lensRange: read?.lensRange ?? null,
      lenses: lensesOf(saved, extract),
      datasetWarnings: stored?.warnings ?? [],
      datasetResearch: stored?.research ?? null,
      datasetParsed: stored != null,
    };
    const requests = readRecords(analysisId);
    const file = {
      exportedAt: new Date().toISOString(),
      note: `Comparison run on dataset ${analysis.datasetId}, isolated database, fixture user A, MoS ${analysis.mosPercent}, ${analysis.reportLanguage}. Run status: ${analysis.runStatus}.`,
      ticker: analysis.ticker,
      run: 1,
      analysis,
      dataset,
      telemetry: { requests, outcome: analysis.runStatus },
      derived,
    };
    fs.writeFileSync(outFile, JSON.stringify(file, null, 2));
  } finally {
    await db.$disconnect();
  }
}

type ExportedRun = { dataset?: { units?: string | null } | null; derived: { price: number; result: AnalystResult } };
export type MarginOfRun = { run: number; margin: MarginOfSafety; verdictAt25: Verdict; verdict: Verdict };

/** The margin the rule gives each exported run of a folder, by ticker, and the verdict at that
 *  margin beside the one at the 25% those runs were made with. The runs of a ticker stand in
 *  for the five samples of one analysis; none declared the two judgments, so they add nothing. */
export function marginsOfFolder(folder: string): Record<string, MarginOfRun[]> {
  const byTicker = new Map<string, { run: number; exported: ExportedRun }[]>();
  for (const name of fs.readdirSync(folder)) {
    const match = /^(.+)-run(\d+)\.json$/.exec(name);
    if (!match) continue;
    const exported = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")) as ExportedRun;
    byTicker.set(match[1], [...(byTicker.get(match[1]) ?? []), { run: Number(match[2]), exported }]);
  }
  const sampleOf = ({ derived: { result } }: ExportedRun): ValuationSample => {
    const at = (scenario: "bear" | "base" | "bull") => {
      const bridge = result[scenario].bridge;
      if (!bridge) throw new Error(`a run without a ${scenario} bridge has no intrinsic value to read`);
      return bridge.intrinsicPerShare;
    };
    return { method: result.method, bear: at("bear"), base: at("base"), bull: at("bull") };
  };
  return Object.fromEntries(
    [...byTicker].map(([ticker, runs]) => {
      const samples = runs.map(({ exported }) => sampleOf(exported));
      const rows = runs.map(({ run, exported }, i): MarginOfRun => {
        const { price, result } = exported.derived;
        const { bear, base, bull } = samples[i];
        // The dataset's scale before the model's, as the server reads the size.
        const units = (exported.dataset?.units ?? result.units) as keyof typeof UNIT_SCALE | undefined;
        const margin = computeMarginOfSafety({
          intrinsic: { bear, base, bull },
          crossCheckIntrinsic: result.crossCheck?.intrinsicPerShare ?? null,
          samples,
          marketCap: units ? price * result.base.bridge!.shares * UNIT_SCALE[units] : null,
          judgments: null,
        });
        const verdictAt = (percent: number) => getVerdict(price, withoutFloatNoise(base * (1 - percent / 100)), base);
        return { run, margin, verdictAt25: verdictAt(25), verdict: verdictAt(margin.percent) };
      });
      return [ticker, rows.sort((a, b) => a.run - b.run)];
    })
  );
}

export type ReliabilityOfRun = { file: string; price: number | null; currency: string | null; verdict: Verdict | null; reliability: Reliability | null };

/** What the app says of each exported analysis at the price saved with it. */
export function reliabilityOfExports(files: string[]): ReliabilityOfRun[] {
  return files.map((file) => {
    const { analysis } = JSON.parse(fs.readFileSync(file, "utf8")) as { analysis: SavedAnalysis };
    const [price, currency] = [analysis.priceAtAnalysis ?? null, analysis.priceCurrency ?? null];
    const read = readValuation(analysis, { price, currency });
    if (!read) throw new Error(`${file}: no finished valuation to read`);
    return { file: path.basename(file), price, currency, verdict: read.verdict, reliability: read.reliability };
  });
}

const USAGE = "usage: comparison-run.ts import <export.json> [--profile <p>] | profile <ticker> <company name> | research <ticker> | export-dataset <datasetId> <out.json> | run <ticker> <datasetId> [--lenses] [--resume <analysisId>] | lenses <analysisId> | export <analysisId> <out.json> [--price <n>] | margin <folder> | reliability <export.json>...";

async function main(argv: string[]): Promise<void> {
  const lenses = argv.includes("--lenses");
  const resumeAt = argv.indexOf("--resume");
  const resume = resumeAt === -1 ? undefined : argv[resumeAt + 1];
  const priceAt = argv.indexOf("--price");
  const atPrice = priceAt === -1 ? undefined : Number(argv[priceAt + 1]);
  if (atPrice !== undefined && !(atPrice > 0)) throw new Error(USAGE);
  const profileAt = argv.indexOf("--profile");
  const profile = profileAt === -1 ? undefined : VALUATION_PROFILES.find((p) => p === argv[profileAt + 1]);
  if (profileAt !== -1 && !profile) throw new Error(USAGE);
  const isFlagValue = (i: number) => [resumeAt, priceAt, profileAt].some((at) => at !== -1 && i === at + 1);
  const [command, ...operands] = argv.filter((arg, i) => !arg.startsWith("--") && !isFlagValue(i));
  const [first, second] = operands;
  if (command === "margin" && first) return console.log(JSON.stringify(marginsOfFolder(first), null, 2));
  if (command === "reliability" && first) return console.log(JSON.stringify(reliabilityOfExports(operands), null, 2));
  if (command === "research" && first) return console.log(await runResearch(first));
  if (command === "export-dataset" && first && second) return exportDataset(first, second);
  if (command === "import" && first) return console.log(await importDataset(first, E2E_DB_URL, profile));
  if (command === "profile" && first && second) {
    // Loaded here: its server-only module would stop every other command under plain tsx.
    const { decideProfile } = await import("../lib/ai/profile-decider");
    return console.log(JSON.stringify(await decideProfile({ ticker: first, companyName: operands.slice(1).join(" ") }), null, 2));
  }
  if (command === "run" && first && second && (resumeAt === -1 || resume)) return console.log(await runComparison(first, second, { lenses, resume }));
  if (command === "lenses" && first) return console.log(await rerunLenses(first));
  if (command === "export" && first && second) {
    await exportAnalysis(first, second, E2E_DB_URL, atPrice);
    return console.log(`written ${second}`);
  }
  throw new Error(USAGE);
}

// CLI entry point: tsx runs this file as CommonJS, so this tells a direct run from an import.
if (require.main === module) {
  main(process.argv.slice(2)).catch((err) => {
    console.error("[comparison-run]", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
