// FinancialDataset persistence: one row per confirmed dataset, read back through
// parseStoredDataset. Every read is scoped to the user, so another user's row reads as none.
import "server-only";
import { db } from "@/lib/db";
import { normalizeTicker } from "@/lib/ticker";
import { parseStoredExtract, profileFieldsSchema } from "@/lib/grounding/schema";
import { parseStoredDataset } from "@/lib/datasets/parse";
import type { GroundedFinancials, GroundingBlock, ProfileFields, ValuationProfile } from "@/types/grounding";
import type { DatasetMeta, DatasetOrigin, FinancialDataset, ResearchMeta, StoredDataset } from "@/types/dataset";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";

const DAY_MS = 86_400_000;

/** Stores a dataset and returns its id. `datasetMeta` is written here, from the server's
 *  clock and the normalized ticker, never taken from the client. */
export async function saveFinancialDataset(
  userId: string,
  input: {
    ticker: string;
    origin: DatasetOrigin;
    dataset: GroundedFinancials;
    blocks: GroundingBlock[] | null;
    warnings: ReconciliationWarning[];
    research?: ResearchMeta | null;
    pasteDatasetId?: string | null;
    webDatasetId?: string | null;
  }
): Promise<string> {
  const createdAt = new Date();
  const ticker = normalizeTicker(input.ticker);
  const datasetMeta: DatasetMeta = {
    ticker,
    createdAt: createdAt.toISOString(),
    origin: input.origin,
    pasteDatasetId: input.pasteDatasetId ?? null,
    webDatasetId: input.webDatasetId ?? null,
  };
  // A client-sent datasetMeta would otherwise ride along in the spread.
  const { datasetMeta: _ignored, ...extract } = input.dataset as Partial<FinancialDataset> & GroundedFinancials;
  const row = await db.financialDataset.create({
    data: {
      userId,
      ticker,
      origin: input.origin,
      currency: extract.meta.reportingCurrency,
      units: extract.meta.units,
      coverageLabel: extract.meta.latestPeriodLabel,
      dataJson: JSON.stringify({ ...extract, datasetMeta } satisfies FinancialDataset),
      blocksJson: input.blocks == null ? null : JSON.stringify(input.blocks),
      warningsJson: JSON.stringify(input.warnings),
      researchJson: input.research == null ? null : JSON.stringify(input.research),
      createdAt,
    },
    select: { id: true },
  });
  return row.id;
}

/** The user's most recent dataset for the ticker, or null. `maxAgeDays` undefined = no age
 *  limit; otherwise only a dataset created in the last `maxAgeDays` days counts. */
export async function latestFinancialDataset(userId: string, ticker: string, maxAgeDays?: number): Promise<StoredDataset | null> {
  const row = await db.financialDataset.findFirst({
    where: {
      userId,
      ticker: normalizeTicker(ticker),
      ...(maxAgeDays === undefined ? {} : { createdAt: { gte: new Date(Date.now() - maxAgeDays * DAY_MS) } }),
    },
    orderBy: { createdAt: "desc" },
  });
  return row ? parseStoredDataset(row) : null;
}

/** The dataset by id, or null when it is missing, malformed or another user's. */
export async function getFinancialDataset(userId: string, id: string): Promise<StoredDataset | null> {
  const row = await db.financialDataset.findFirst({ where: { id, userId } });
  return row ? parseStoredDataset(row) : null;
}

/** Writes the profile the user chose on their own dataset. The analyses already made on it keep
 *  the one they were valued under (`run.profile` in their result).
 *  @returns false when no row was touched: missing, malformed or another user's. */
export async function setDatasetProfile(userId: string, id: string, profile: ValuationProfile): Promise<boolean> {
  const row = await db.financialDataset.findFirst({ where: { id, userId } });
  if (!row || !parseStoredDataset(row)) return false;
  const data = JSON.parse(row.dataJson) as FinancialDataset;
  const meta: GroundedFinancials["meta"] = { ...data.meta, profile, profileSource: "user", profileReason: null };
  const { count } = await db.financialDataset.updateMany({ where: { id, userId }, data: { dataJson: JSON.stringify({ ...data, meta }) } });
  return count > 0;
}

/** The meta of a stored dataset, or null: one unreadable row must not hide an older choice. */
function metaOf(dataJson: string): unknown {
  try {
    return (JSON.parse(dataJson) as { meta?: unknown } | null)?.meta ?? null;
  } catch {
    return null;
  }
}

// How many of a ticker's datasets are read back for a choice of the user: a refresh makes two.
const CHOSEN_PROFILE_LOOKBACK = 10;

/** The profile the user chose for this ticker on one of their latest datasets, or null. The
 *  profile describes the company, not the dataset: a new research or a new extraction keeps the
 *  choice instead of asking the classifier over it. Never throws: a paste asks after its blocks
 *  were extracted and paid for, and a read that failed there would lose them. */
export async function userChosenProfile(userId: string, ticker: string): Promise<ProfileFields | null> {
  try {
    const rows = await db.financialDataset.findMany({
      where: { userId, ticker: normalizeTicker(ticker) },
      orderBy: { createdAt: "desc" },
      take: CHOSEN_PROFILE_LOOKBACK,
      select: { dataJson: true },
    });
    for (const { dataJson } of rows) {
      const saved = profileFieldsSchema.safeParse(metaOf(dataJson));
      if (saved.success && saved.data.profileSource === "user") return saved.data;
    }
  } catch (err) {
    console.warn("[datasets] chosen profile not read", ticker, err);
  }
  return null;
}

type AnalysisGroundingColumns = { datasetId: string | null; groundingJson: string | null };

/** One reader for "the extract of this analysis": the dataset by datasetId, else the legacy
 *  groundingJson through parseStoredExtract (lib/grounding/schema.ts: the extract validated
 *  with groundedFinancialsSchema, so the sources defaults apply), else null. Used by the
 *  detail page. */
export async function readAnalysisExtract(userId: string, analysis: AnalysisGroundingColumns): Promise<GroundedFinancials | null> {
  return (await readAnalysisGrounding(userId, analysis))?.extract ?? null;
}

/** readAnalysisExtract plus the warnings and the research notes stored with the dataset —
 *  none for a legacy groundingJson, which never kept them. Used wherever a lens's
 *  prompt is built (the verify route, the /deep-value command): a lens reads the notes the
 *  report read (since 2026-11-09). */
export async function readAnalysisGrounding(
  userId: string,
  analysis: AnalysisGroundingColumns
): Promise<{ extract: GroundedFinancials; warnings: ReconciliationWarning[]; researchNotes: string | null } | null> {
  if (analysis.datasetId) {
    const stored = await getFinancialDataset(userId, analysis.datasetId);
    if (stored) return { extract: stored.dataset, warnings: stored.warnings, researchNotes: stored.research?.notes ?? null };
  }
  const legacy = parseStoredExtract(analysis.groundingJson);
  return legacy ? { extract: legacy, warnings: [], researchNotes: null } : null;
}
