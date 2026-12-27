// A saved analysis as an export file: the row, its dataset, and what the app reads from it
// (`derived`: gates, verdict, reliability, scenarios, lenses), recomputed with the app's own
// functions at the price the run was valued at. Shared by scripts/comparison-run.ts and the
// /deep-value command (scripts/deep-value/commands.ts): the caller opens the database, says
// what the export is in `note` and writes the file. No import from e2e/ nor from a module that
// calls a model.
import type { PrismaClient } from "../generated/prisma/client";
import { parseStoredDataset } from "../lib/datasets/parse";
import { buildDividendProjection } from "../lib/dividends/projection";
import { checkReportStructure, checkValuationBridges, withDeclaredKillPrice } from "../lib/grounding/postcheck";
import { ANALYST_COLUMNS } from "../lib/report/consensus";
import { hasFullTriple, parseBlindJson, readSavedResult, stripJsonBlock, type ParsedAnalystResult } from "../lib/report/parse-deep-value-json";
import { parseUpdateFacts } from "../lib/report/update-facts";
import { readValuation } from "../lib/report/valuation-read";
import { samplesSpread } from "../lib/report/valuation-samples";
import type { GroundedFinancials } from "../types/grounding";
import { ANALYST_ANGLES, type SavedAnalysis } from "../types/analysis";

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

/**
 * The export of one analysis. The keys are those of every earlier export.
 * @param options.atPrice - Adds the verdict at that price: two runs of a ticker made hours
 *   apart are compared on one.
 * @param options.note - What the export is and where it comes from, written by the caller.
 * @param options.requests - The durations of the run's requests, when the caller kept them.
 * @throws when the analysis does not exist.
 */
export async function exportRow(db: PrismaClient, analysisId: string, options: { atPrice?: number; note: string; requests?: unknown[] }): Promise<object> {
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
    // How far that verdict can be trusted, as the page says it; null on a row with no read.
    reliability: read?.reliability ?? null,
    verdictAtPrice: options.atPrice == null ? null : { price: options.atPrice, verdict: readValuation(saved, { price: options.atPrice, currency })?.verdict ?? null },
    samples: result?.run?.samples ?? null,
    samplesSpread: result?.run ? samplesSpread(result.run.samples) : null,
    storedBuyTargets: { bull: analysis.fairValueBull, base: analysis.fairValueBase, bear: analysis.fairValueBear },
    storedIntrinsic: read?.intrinsic ?? null,
    result,
    gates: postCheck ? [...postCheck.gates, checkReportStructure(stripJsonBlock(analysis.reportMd))] : [],
    hiddenByProfile: postCheck?.hiddenByProfile ?? [],
    scenarios: postCheck?.scenarios ?? [],
    // A buy price and an upside: an analysis that could not value the stock has neither.
    expectedValue: result?.run?.unvaluable?.length ? null : (postCheck?.expectedValue ?? null),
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
  return {
    exportedAt: new Date().toISOString(),
    note: options.note,
    ticker: analysis.ticker,
    run: 1,
    analysis,
    dataset,
    telemetry: { requests: options.requests ?? [], outcome: analysis.runStatus },
    derived,
  };
}
