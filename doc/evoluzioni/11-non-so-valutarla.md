# 11 — «Non so valutarla», dati deboli, profilo da confermare, solo azioni

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 10 unita (`closeValuation`, C-35: l'esito lo scrive lei, così il comando lo eredita). **La usano**: 12a, 12b, 07b, 19, 23c.

## 1. Il problema oggi

1. **Un'analisi esce sempre con tre numeri.** Il prompt ordina di usare il metodo più vicino (`lib/ai/deep-value-prompts.ts:463`); una run finisce con una terna o con un guasto tecnico (`FailedRunEnd.reason`: `empty`, `refusal`, `max_tokens`, `no_valuation`, `lib/ai/run-outcome.ts`). Non esiste l'esito «ho provato e non lo so».
2. **Un valore base zero o negativo diventa un prezzo d'acquisto.** `applyMarginOfSafety` (`lib/report/margin-of-safety.ts:99`) rifiuta solo un valore non finito e scrive `fairValue = intrinsic × (1 − p/100)`: con un valore negativo il prezzo d'acquisto è **sopra** il valore. `computeMarginOfSafety` con `base <= 0` non misura né la larghezza né il controllo (zero punti); `getSignalStrength` risponde `"clear"` (`lib/report/signal.ts:41`).
3. **Cinque valutazioni lontanissime danno comunque un verdetto.** `samples_spread` oltre il 15 % è solo un motivo d'affidabilità (`lib/report/reliability.ts:44`); nel giro del 2026-11-28 un titolo aveva uno scarto vicino al triplo di quella soglia e un verdetto (le misure sono nella cartella del giro, fuori dal repo).
4. **Due metodi lontani danno comunque un verdetto.** `cross_check_far` oltre il 25 % è solo un motivo; su un titolo del giro i due metodi distavano più della soglia nuova.
5. **Il profilo non confermato non ferma niente.** `datasetProfile` (`lib/grounding/method-rule.ts:23`) ripiega su `"operating"`; la route `deep-value` non legge `profileSource`; `components/deep-value-panel.tsx:305` abilita «Generate» con il solo dataset. Una holding non riconosciuta viene valutata con DCF ed EV/EBITDA, con una richiesta in ambra che si può ignorare.
6. **I dati deboli non pesano.** `computeReliability` legge campioni, controllo, lenti, controlli falliti e segnale: non le fonti non verificate (`DataSource.verified`, `types/dataset.ts:23`), non un controllo aritmetico che non si può calcolare. Una banca col patrimonio tangibile solo stimato può leggere «alta».
7. **Un ETF verrebbe valutato come una società.** `QuoteResponse` (`types/market.ts:16`) non porta il tipo di strumento; Yahoo lo dà (`quoteType`: provato il 2026-12-26, `"ETF"` per tre ETF, `"EQUITY"` per due azioni di Borsa Italiana, `"CRYPTOCURRENCY"` per una valuta digitale). Né la ricerca, né la valutazione, né `POST /api/watchlist`, né `POST /api/positions` lo guardano.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| A1 | Una valutazione fatta su dati insufficienti, col valore base ≤ 0, coi campioni oltre il 50 % o coi due metodi oltre il 60 % si salva come «non so valutarla»: nessun prezzo d'acquisto, nessun verdetto, i motivi in vista | `__tests__/valuability.test.ts`, `__tests__/valuation-close.test.ts`; la pagina del seed `NVAL` |
| A2 | L'ultima analisi finita di un titolo, se è «non so valutarla», parla per il titolo: nessuna superficie mostra il verdetto di un'analisi più vecchia | `__tests__/valuation-read.test.ts` (`readLatest`), e2e sulla lista |
| A3 | Con un profilo non confermato, o uno strumento che non è un'azione, la valutazione non parte: pulsante spento col motivo, route 400, comando fermo. Con meno di tre esercizi o senza le righe del metodo parte lo stesso e si salva «non so valutarla: dati insufficienti» (D-283) | `__tests__/valuability.test.ts`, `__tests__/deep-value-route.test.ts`, `__tests__/deep-value-panel.test.tsx` |
| A4 | Il settimo motivo d'affidabilità, `data_weak`, scatta nei tre casi di § 4.3 e in nessun altro | `__tests__/reliability.test.ts` |
| A5 | Un'analisi salvata prima di oggi non cambia livello né motivi | `__tests__/valuation-read.test.ts`: un `run` senza `dataWeak` dà gli stessi sei motivi di prima |
| A6 | Uno strumento che Yahoo non dichiara `EQUITY` non si analizza, non entra in watchlist né in portafoglio | route test delle quattro route; `/analyze` mostra la frase |
| A7 | Il report di un'analisi «non so valutarla» dice che cosa è stato provato e perché non regge, senza un prezzo d'acquisto | golden: un caso nuovo; la corsa col comando non ne produce di nuovi sui due titoli fissi |
| A8 | Le lenti non partono su un'analisi «non so valutarla» | `__tests__/verify-route.test.ts`: 409 |

## 3. Decisioni

- **Dell'owner**: D-226 (i quattro casi), D-227 (il settimo motivo; il margine non si tocca), D-228 (solo azioni, ovunque), **D-283** (coi dati insufficienti la valutazione parte comunque e l'esito si salva come «non so valutarla», col report che lo spiega: è la lettura letterale di D-226, scelta contro la proposta di salvare l'esito senza chiamare il modello).
- **Adottate, ribaltabili**: T-220 (lo decide il codice sui fatti della run; soglie costanti; `readValuation` e i motivi).
- **Adottate qui**:
  - **Due momenti.** Fermano l'avvio, senza salvare niente, solo le due cose che non sono un giudizio sul titolo: lo strumento non è un'azione, il profilo non è confermato. Tutto il resto **si salva** come esito: dati insufficienti (D-283), valore ≤ 0, campioni lontani, metodi lontani.
  - **«Meno di tre esercizi» è un motivo di «non so valutarla», non d'affidabilità.** D-226 e D-227 lo nominano entrambe: un'analisi senza verdetto non ha un'affidabilità da abbassare. Nel settimo motivo il suo posto lo prende «la storia che il metodo usa ha meno di tre anni».
  - **Una fonte `null` su un prospetto che ha cifre non conta** come non verificata (è un dataset salvato prima delle fonti); i prospetti guardati sono quelli che il metodo usa (tabella in § 4.3).
  - **Un tipo di strumento che Yahoo non dice (`null`) non blocca**: si blocca solo ciò che Yahoo dichiara diverso da `EQUITY`. Se Yahoo non risponde, aggiungere un lotto o un titolo in watchlist resta possibile.
  - **Il badge è neutro** (a contorno, come quello dell'affidabilità): «non so» non è né verde né rosso.
  - **Su un'analisi «non so valutarla» il report si scrive lo stesso** (spiega il tentativo) e le lenti no.

## 4. La soluzione

### 4.1 `lib/report/valuability.ts` (puro, nuovo)

```ts
import type { GroundedFinancials, ValuationProfile } from "@/types/grounding";
import { sharesToday } from "@/lib/grounding/shares";
import { datasetProfile } from "@/lib/grounding/method-rule";
import { withoutFloatNoise } from "@/lib/report/valuation";
import { samplesSpread, type ValuationSample } from "@/lib/report/valuation-samples";

export const MIN_FISCAL_YEARS = 3;
export const SAMPLES_DISAGREE = 0.5; // (max − min) / |median| of the samples' bases
export const METHODS_FAR = 0.6; // |cross-check − base| / base

export const BLOCK_REASONS = ["not_a_share", "profile_unconfirmed"] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

export const UNVALUABLE_REASONS = ["data_insufficient", "value_not_positive", "samples_disagree", "methods_far"] as const;

export type DataGap = "few_years" | "rows_missing";
export type UnvaluableReason = (typeof UNVALUABLE_REASONS)[number];

/** A quote type Yahoo states and that is not a company's share. Unknown is not blocked. */
export function isShare(quoteType: string | null | undefined): boolean {
  return quoteType == null || quoteType === "EQUITY";
}

// The rows the profile's primary method cannot do without, on the last fiscal year.
const REQUIRED_ROWS: Record<ValuationProfile, (row: GroundedFinancials["financials"][number]) => boolean> = {
  operating: (r) => r.revenue != null && (r.ebitda ?? r.ebit) != null,
  regulated: (r) => r.revenue != null && (r.ebitda ?? r.ebit) != null,
  financial: (r) => r.netIncome != null && r.totalEquity != null,
  holding: (r) => r.totalEquity != null,
};

/** Why a valuation must not start; empty when it may. Neither is a judgment on the stock. */
export function runBlockers(extract: GroundedFinancials, quoteType: string | null | undefined): BlockReason[] {
  const reasons: BlockReason[] = [];
  if (!isShare(quoteType)) reasons.push("not_a_share");
  if ((extract.meta.profileSource ?? "default") === "default") reasons.push("profile_unconfirmed");
  return reasons;
}

/** What the dataset lacks for the profile's method: the run goes on and its outcome says so. */
export function dataGaps(extract: GroundedFinancials): DataGap[] {
  const gaps: DataGap[] = [];
  if (extract.financials.length < MIN_FISCAL_YEARS) gaps.push("few_years");
  const last = extract.financials.at(-1); // sorted by ascending year (dataset.md § 5.3)
  if (!last || !(REQUIRED_ROWS[datasetProfile(extract)](last) && sharesToday(last) != null)) gaps.push("rows_missing");
  return gaps;
}

export type UnvaluableInput = { baseIntrinsic: number; crossCheckIntrinsic: number | null; samples: ValuationSample[]; gaps: DataGap[] };

/** Why the run's valuation cannot be trusted as a price to buy at; empty when it can. */
export function unvaluableReasons({ baseIntrinsic, crossCheckIntrinsic, samples, gaps }: UnvaluableInput): UnvaluableReason[] {
  const reasons: UnvaluableReason[] = [];
  if (gaps.length > 0) reasons.push("data_insufficient");
  if (!(baseIntrinsic > 0)) reasons.push("value_not_positive");
  const spread = samplesSpread(samples);
  if (spread != null && withoutFloatNoise(spread) > SAMPLES_DISAGREE) reasons.push("samples_disagree");
  if (crossCheckIntrinsic != null && baseIntrinsic > 0) {
    const gap = Math.abs(crossCheckIntrinsic - baseIntrinsic) / baseIntrinsic;
    if (withoutFloatNoise(gap) > METHODS_FAR) reasons.push("methods_far");
  }
  return reasons;
}
```

Le soglie sono strette come quelle del margine: una misura esattamente sulla soglia non è un motivo.

### 4.2 La chiusura: `closeValuation` (C-35) e la riga

`RunFacts` (`components/report/types.ts:166`) guadagna due campi, scritti solo dal server:

```ts
export type DataWeakness = "unverified_sources" | "history_short" | "check_unavailable";
export type RunFacts = {
  samples: ValuationSample[];
  failedGates: GateCode[];
  profile?: ValuationProfile;
  /** Why the valuation is no price to buy at (lib/report/valuability.ts); absent when it is one. */
  unvaluable?: UnvaluableReason[];
  /** With `data_insufficient`: what the dataset lacked. */
  dataGaps?: DataGap[];
  /** What is thin in the data the valuation stood on; absent on a run saved before 2026-12. */
  dataWeak?: DataWeakness[];
};
```

`runFactsOf` (`lib/report/parse-deep-value-json.ts:531`) li rilegge in modo tollerante: una lista con un valore sconosciuto vale come assente (non scarta il `run`); una lista vuota non si scrive.

In `closeValuation`, dopo la scelta della mediana:

```ts
const unvaluable = unvaluableReasons({
  baseIntrinsic: intrinsicTriple(chosen.result).base,
  crossCheckIntrinsic: chosen.result.crossCheck?.intrinsicPerShare ?? null,
  samples,
  gaps: dataGaps(ctx.extract),
});
if (unvaluable.length > 0) {
  // No margin and no buy price: the scenarios keep the declared intrinsic values, as attempts.
  const { judgments: _own, ...declared } = chosen.result;
  const gaps = dataGaps(ctx.extract);
  const run: RunFacts = { samples, failedGates: [], profile: ctx.profile, unvaluable, ...(gaps.length > 0 && { dataGaps: gaps }) };
  return { result: { ...declared, contract: VALUATION_CONTRACT, run }, memo: chosen.memo, mosPercent: 0, chosenIndex: chosen.index, unvaluable };
}
```

`ClosedValuation` guadagna `unvaluable: UnvaluableReason[]` (vuota nel caso normale). Nel caso normale `run` porta in più `dataWeak` (§ 4.3) quando non è vuota.

`finishValuationPhase` (`lib/analyses-store.ts:240`) riceve `{ result, memo, mosPercent, unvaluable }`: con `unvaluable.length > 0` scrive `fairValueBull`, `fairValueBase`, `fairValueBear` a `null` e `mosPercent` 0; il resto come oggi (`resultJson`, `valuationMethod`, `currency`, `sector`, `valuationMemo`, `runPhase: "report1"`). `CLEARED_VALUATION` non cambia.

### 4.3 Il settimo motivo: `data_weak`

`lib/grounding/postcheck.ts`: `Gate` guadagna `missingData?: true`, messo **in questi sei punti e in nessun altro** (un controllo che vale per questa società e questo metodo ma a cui manca un dato del dataset):

| Controllo | Motivo `unavailable` | Riga |
|---|---|---|
| `basis_same` | `"kE unavailable"` | `postcheck.ts:389` |
| `cross_check_basis` | `"kE unavailable"` | `postcheck.ts:596` |
| `units_match` | `"units undeclared"` quando manca `dataset.meta.units` (non quando manca solo nel risultato) | `postcheck.ts:885` |
| `lever_basis` | `"no history of this multiple in the dataset"` | `declared-levers.ts:221` |
| `justified_ptbv` | senza storia del RoTE (`history.length === 0`) | `declared-levers.ts:347`, `:352` |
| `justified_ptbv` | l'ultima riga del dataset non ha `tangibleBookValue` (`checkBankBook` lo dice con un campo nuovo, `bookMissing: true`, sul suo esito: **non** ogni `!driver.isSeen`, che è falso anche con due valute o con azioni mosse dopo la chiusura, né `ceiling.isUnclear`) | `declared-levers.ts`, `checkBankBook` |

`lib/report/reliability.ts`:

```ts
const HISTORY_FIELD: Partial<Record<MethodFamily, "evEbitda" | "pe" | "pb">> = { evebitda: "evEbitda", pe: "pe", pb: "pb" };
// The statements a method's bridge stands on: a DCF reads the cash flow too.
const usesCashFlow = (method: string) => methodFamily(method) === "dcf";
const MIN_HISTORY_YEARS = 3;

/** What is thin in the data under a valuation: the server records it with the run. */
export function dataWeaknessOf(extract: GroundedFinancials, method: string, gates: Gate[]): DataWeakness[] {
  const weak: DataWeakness[] = [];
  const last = extract.financials.at(-1);
  const sources = last ? [last.sources.income, last.sources.balance, ...(usesCashFlow(method) ? [last.sources.cashFlow] : [])] : [];
  if (sources.some((s) => s != null && !s.verified)) weak.push("unverified_sources");
  const family = methodFamily(method);
  const field = family ? HISTORY_FIELD[family] : undefined;
  if (field && extract.multiples.filter((m) => m[field] != null).length < MIN_HISTORY_YEARS) weak.push("history_short");
  if (gates.some((g) => g.status === "unavailable" && g.missingData && ARITHMETIC_GATES.includes(g.code))) weak.push("check_unavailable");
  return weak;
}
```

(`methodFamily` e `MethodFamily` sono di `lib/grounding/method-family.ts`: le famiglie sono minuscole, `"evebitda"`, `"pe"`, `"pb"`, `"dcf"`.) `closeValuation` la chiama sui controlli che ha già calcolato per `failedGates` (un solo `checkValuationBridges`: la funzione privata `failedGatesOf` restituisce anche `gates`).

`ReliabilityReason` (`lib/report/valuation-read.ts:17`) guadagna `"data_weak"`, **ultimo** dell'ordine fisso; `ReliabilityInput` guadagna `dataWeak: DataWeakness[]`; in `computeReliability`, dopo `weak_signal`: `if (dataWeak.length > 0) reasons.push("data_weak");`. I livelli restano: nessun motivo alta, uno media, due o più bassa. `readValuation` passa `dataWeak: run.dataWeak ?? []`.

La scheda del margine e dell'affidabilità (`components/report/margin-reliability-card.tsx`) sotto il motivo `data_weak` elenca quali dei tre sono scattati.

### 4.4 La lettura: `lib/report/valuation-read.ts` (C-36)

```ts
export type UnvaluableRead = {
  analysis: SavedAnalysis;
  reasons: UnvaluableReason[];
  /** The run's own valuations, lowest and highest intrinsic base: what was tried. */
  samplesRange: { low: number; high: number; count: number } | null;
};

/** A finished analysis whose run recorded that it is no price to buy at. */
export function readUnvaluable(a: SavedAnalysis): UnvaluableRead | null {
  if (!isDone(a)) return null;
  const run = readSavedResult(a.resultJson)?.run;
  if (!run?.unvaluable?.length) return null;
  const bases = run.samples.map((s) => s.base);
  return {
    analysis: a,
    reasons: run.unvaluable,
    samplesRange: bases.length >= 2 ? { low: Math.min(...bases), high: Math.max(...bases), count: bases.length } : null,
  };
}

export type LatestRead =
  | { kind: "valued"; read: ValuationRead }
  | { kind: "unvaluable"; read: UnvaluableRead }
  | { kind: "none" };

/** Which finished analysis speaks for a ticker: the newest that either values it or says it cannot. */
export function readLatest(analysesNewestFirst: SavedAnalysis[], quote: QuoteInput): LatestRead {
  for (const a of analysesNewestFirst) {
    const unvaluable = readUnvaluable(a);
    if (unvaluable) return { kind: "unvaluable", read: unvaluable };
    const read = readValuation(a, quote);
    if (read) return { kind: "valued", read };
  }
  return { kind: "none" };
}

export function readLatestValuation(analysesNewestFirst: SavedAnalysis[], quote: QuoteInput): ValuationRead | null {
  const latest = readLatest(analysesNewestFirst, quote);
  return latest.kind === "valued" ? latest.read : null;
}
```

`readValuation` non cambia firma: su una riga «non so valutarla» le colonne `fairValue*` sono nulle e risponde `null` come oggi. Chi mostra un badge passa a `readLatest`:

| Superficie | Oggi | Dopo |
|---|---|---|
| `components/analyses-list.tsx:321`, `:775` | `readLatestValuation` | `readLatest`: badge «NON SO VALUTARLA», niente righello; il filtro «Under FV» non la prende |
| `components/watchlist-client.tsx:176` | `readValuation` dell'ultima con valori | `readLatest` sulle analisi del titolo: badge, niente righello |
| `components/hub-client.tsx:160` e `lib/stocks/ticker-summary.ts:85` | `buildTickerSummary` | `TickerSummary` guadagna `unvaluable: { reasons: UnvaluableReason[]; savedAt: string } \| null` (con `latest` nullo, come oggi senza valori: nessun `grossUpTriple` su colonne nulle); la riga del prompt diventa `- <T> [<N> analyses, saved <data>] not valuable (<motivi>)`, seguita come oggi da prezzo, «on watchlist» e `holdingPart` |
| `components/portfolio-list.tsx:123` | `readLatestValuation` | `readLatest`: nella tendina delle analisi il badge; nessun segnale d'uscita (`getExitSignal` resta su `readLatestValuation`, che ora dà `null`) |
| `lib/watchlist-analysis.ts`, `lib/email.ts` | salta i titoli senza terna | `DigestItem` (`lib/email.ts:39`) diventa un'unione: la forma di oggi con `kind: "valued"` e `{ kind: "unvaluable"; ticker; companyName; reasons; price; currency; position; earningsNote; analysisDate; link }`; `buildCard` per la seconda disegna intestazione, prezzo, posizione e risultati come oggi, il badge neutro «NON SO VALUTARLA», i motivi, e nessuna tabella dei valori né prezzo d'acquisto |
| `components/analysis-detail-body.tsx:167`, `components/deep-value-panel.tsx:265` | `readValuation` di quella analisi | `readUnvaluable` prima: se c'è, `<ReportShell unvaluable={…}>` |

Un componente nuovo, `components/report/unvaluable-badge.tsx` (`<UnvaluableBadge reasons />`): stessa forma del `ReliabilityBadge` (`components/report/reliability-badge.tsx:28`), testo `t("verdictUnvaluable")`, i motivi nel `title`. E `components/report/unvaluable-card.tsx` (`<UnvaluableCard read result />`), che `ReportShell` mostra **al posto** di `FairValueCards`, `RecapTable` e del badge del verdetto: titolo «Non so valutarla», i motivi uno per riga con la misura (lo scarto dei campioni, la distanza fra i due metodi, il valore base), poi «Che cosa è stato provato»: il metodo principale e quello di controllo, i valori intrinseci dei campioni da–a (`formatEstimateRange`), con la riga fissa `t("unvaluableNotAPrice")`. `MarginReliabilityCard`, `AnalystPanel` e `DividendOutlook` non si montano (la scheda dei dividendi mostrerebbe rendimenti e sentieri presi dalla valutazione rifiutata); `ValuationChecksCard`, `WebUpdateCard`, il report e le tabelle del dataset restano. Sulla scheda di `/analyses` il testo `noValuationData` non compare quando `readLatest` dà `unvaluable`.

### 4.5 Il blocco prima della run

- `types/market.ts`: `QuoteResponse.quoteType: string | null`; `lib/yahoo-client.ts` `getQuote`: `quoteType: typeof quote.quoteType === "string" ? quote.quoteType : null`.
- `components/deep-value-panel.tsx`: nuova prop `blockers: BlockReason[]` (calcolata da `analyze-client.tsx` con `runBlockers(dataset.extract, quote.quoteType)`); il pulsante è `disabled={!ticker || !dataset || isStreaming || blockers.length > 0}` e sotto compare una riga per motivo (`t("blockNotAShare")`, `t("blockProfileUnconfirmed")`). Con `dataGaps(dataset.extract)` non vuota il pulsante resta acceso e sotto compare `t("dataGapsWarning")` con le lacune: l'analisi partirà e dirà «non so valutarla» (D-283).
- `components/analyze-client.tsx`: con `!isShare(quote.quoteType)` la sezione del dataset e il pannello non si montano; al loro posto `t("notAShare")`.
- `app/api/ai/deep-value/route.ts` `prepareNewRun` (:93): dopo `getQuote`, `runBlockers(stored.dataset, quote.quoteType)`; se non è vuota → 400 `{ error: "run blocked", blockers }`. Una continuazione (`{ analysisId }`) non lo ricontrolla.
- `app/api/ai/research/route.ts` `start` (:250): `!isShare(quote.quoteType)` → 400 `{ error: "not a share" }`.
- `app/api/watchlist/route.ts` POST e `app/api/positions/route.ts` POST: `const quote = await getQuote(body.ticker).catch(() => null); if (quote && !isShare(quote.quoteType)) return 400 { error: "not a share" }`. Una quotazione che non arriva non blocca. I due moduli (`components/watchlist-client.tsx:735`, il modale di `components/portfolio-list.tsx` attraverso `lib/portfolio.ts:23`) riconoscono `error === "not a share"` e mostrano `t("notAShare")`, non la stringa della route.
- `scripts/deep-value/cli.ts` (C-35): `quotazione` scrive anche `quoteType`; `avvia` chiama `runBlockers` e si ferma coi motivi; `stato` legge `readUnvaluable` dell'ultima analisi: se non è nulla la riga dice «non so valutarla», non ci sono lenti da fare e, con `--lotto`, il titolo sta fra i `fatti`; `prompt` di una fase `lens-…` su quell'analisi esce con 1. `.claude/commands/deep-value.md`: dopo `chiudi report2` le lenti non si lanciano su un'analisi «non so valutarla».
- `app/api/ai/deep-value/verify/route.ts` `prepareLens` (:211): se `readSavedResult(row.resultJson)?.run?.unvaluable?.length` → 409 `{ error: "analysis not valuable" }`.

### 4.6 Il report di un'analisi «non so valutarla»

`buildReportUserPrompt` (`lib/ai/deep-value-prompts.ts:621`) guadagna `unvaluable?: string[]`: le righe dei motivi già scritte, con le misure, da `unvaluableLines(run: RunFacts, result: AnalystResult): string[]` (nuova, pura, in `lib/report/valuability.ts`: legge `run.samples`, `run.dataGaps`, il metodo e il controllo del risultato; `resultJsonForPrompt` toglie `run` dal JSON, quindi le misure non possono venire da lì). `reportRequest` (C-35) la costruisce da `readSavedResult(run.resultJson)`. Quando c'è: `mosClause` (:647) non si scrive; `buildReportSystemPrompt` e `reportSections` ricevono `unvaluable: true` e scrivono le intestazioni degli scenari senza «Buy Target (−N% MoS)» (solo «Intrinsic Value (attempt)» e la probabilità), tolgono dalla sezione 10 il paragrafo sul margine e la frase sul prezzo sopra o sotto il buy target; e in testa al messaggio entra questo blocco. Senza `unvaluable` nessun carattere dei due prompt cambia:

```
OUTCOME — NOT VALUABLE. The code did not accept this valuation as a price to buy at, for these reasons: <reasons, one per line, with the measure>.
Write the ten sections as usual, with these differences: state in section 1 that the analysis does not reach a value and why; never state a buy price, a margin of safety or a verdict; present the valuation in the JSON as the attempt the run kept, saying what it assumed, and the range of the others from the reasons above; in the last section say which data or which single assumption, once known, would make a valuation possible.
```

Le frasi dei motivi (`unvaluableLines`): `data_insufficient` «the dataset has <n> fiscal years, fewer than 3» e/o «the dataset lacks the rows the <profile> method needs for <year>»; `value_not_positive` «the base value is zero or negative»; `samples_disagree` «the run's valuations are more than 50% apart (lowest <a>, highest <b>)»; `methods_far` «the two methods are more than 60% apart (<m1> <a>, <m2> <b>)».

### 4.7 i18n e seed

Chiavi nuove (EN / IT): `verdictUnvaluable` «NOT VALUABLE» / «NON SO VALUTARLA»; `unvaluableTitle` «I cannot value it» / «Non so valutarla»; `unvaluableNotAPrice` «These are attempts, not a price to buy at.» / «Sono tentativi, non un prezzo d'acquisto.»; `unvaluableReasonValueNotPositive` «the base value is zero or negative» / «il valore base è zero o negativo»; `unvaluableReasonSamplesDisagree` «the valuations are more than 50% apart» / «le valutazioni distano più del 50%»; `unvaluableReasonMethodsFar` «the two methods are more than 60% apart» / «i due metodi distano più del 60%»; `reliabilityReasonDataWeak` «the data under the valuation is thin» / «i dati sotto la valutazione sono deboli»; `unvaluableReasonDataInsufficient` «the data is not enough to value it» / «i dati non bastano per valutarla»; `dataWeakUnverifiedSources` «a statement of the last year has only a source nobody opened» / «un prospetto dell'ultimo esercizio ha solo una fonte che nessuno ha aperto»; `dataWeakHistoryShort` «the multiple's own history is under three years» / «la storia del multiplo ha meno di tre anni»; `dataWeakCheckUnavailable` «an arithmetic check could not be made: a figure is missing» / «un controllo di conto non si è potuto fare: manca un dato»; `blockNotAShare` «Not a company's share: it is not valued» / «Non è l'azione di una società: non si valuta»; `blockProfileUnconfirmed` («Confirm the company's profile before valuing it» / «Conferma il profilo della società prima di valutarla»); `dataGapsWarning` «The data is thin ({gaps}): the analysis will run and say it cannot value it. Run the research again or add pasted data first.» / «I dati sono pochi ({gaps}): l'analisi partirà e dirà che non sa valutarla. Prima rifai la ricerca o aggiungi dati incollati.»; `dataGapFewYears` «fewer than three fiscal years» / «meno di tre esercizi»; `dataGapRowsMissing` «the rows the method needs are missing» / «mancano le righe che il metodo usa»; `notAShare` «This instrument is not a company's share: the app does not value it.» / «Questo strumento non è l'azione di una società: l'app non lo valuta.». In `lib/stocks/ticker-summary.ts` `REASON_WORDS` guadagna `data_weak: "weak data"`. In `lib/ai/advisor-prompts.ts` (:99, dove i sei motivi sono spiegati uno per uno) si aggiungono due frasi: «"weak data": a statement with no opened source, a multiple with under three years of history, or a check that could not be made for a missing figure.» e «A line that reads "not valuable" is an analysis that ran and could not reach a value: never give a buy or a sell opinion on it; say it has to be redone when its reasons change.»; la frase «A line without a verdict has no comparable live price» diventa «A line without a verdict has no comparable live price, or is not valuable».

`scripts/seed-e2e.ts`: un titolo nuovo `NVAL` (utente A) con un dataset `web` di tre esercizi e un'analisi `done` con `fairValue*` nulli e `resultJson` con `run: { samples: [cinque campioni con base da 4 a 9], failedGates: [], profile: "operating", unvaluable: ["samples_disagree"] }`; in watchlist. Un secondo titolo nuovo, `DWEK` (utente A), con un dataset e un'analisi `done` con valori e `run` di cinque campioni vicini più `dataWeak: ["history_short"]`, per vedere il motivo a schermo. Simboli (`TICKERS`), id (`IDS`) e quotazioni finte (`QUOTE_STUBS`: `price` 8 per `NVAL` e 10 per `DWEK`, `changePercent` 0, `currency` quella delle loro analisi, EUR) di `NVAL` e `DWEK` stanno in `e2e/support/fixtures.ts`: senza la quotazione finta `/api/quote` e `/api/history` rispondono 400. `GROUNDED_RUN` non si tocca: `e2e/pages.spec.ts` («the grounded ticker shows one reliability on every surface») ne fissa l'affidabilità alta.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: `runBlockers`, `unvaluableReasons` e `dataWeaknessOf` leggono dataset, quotazione e campioni; nessun campo viene da una posizione o da un'analisi precedente, come `ReliabilityInput` oggi (commento di testa di `reliability.ts`).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: il modello non può dichiararsi incapace né capace. `unvaluable` e `dataWeak` stanno nel blocco `run`, che `sanitizeDeepValueResult` scarta dal testo di un modello e solo `readSavedResult` rilegge dalla colonna (`parse-deep-value-json.ts:414`).
- **Mirror di un campo persistito** (CLAUDE.md § Hard invariants): `unvaluable` e `dataWeak` vivono dentro `resultJson`, che è già in `ANALYSIS_LIST_SELECT`, `ANALYSIS_SUMMARY_SELECT`, `types/analysis.ts` e nel seed: nessuna colonna nuova, nessun select da toccare.
- **Una riga con `fairValue*` nulli esiste già**: è l'analisi col JSON incompleto (`noValuationData`). Le due si distinguono solo da `run.unvaluable`: chi legge deve chiamare `readUnvaluable` prima di concludere «nessun valore».
- **`getQuote` ha una decina di chiamanti** (`git grep -n "getQuote(" app lib`): il campo nuovo è `string | null` e va aggiunto a ogni oggetto di prova di tipo `QuoteResponse` in `__tests__/` (`AGENTS.md § Testing`, «Type gotcha»).
- **Il golden** cambia in un punto dichiarato: un caso nuovo per il report «non so valutarla». I casi esistenti restano identici byte per byte: se uno cambia, il blocco è stato aggiunto fuori dalla condizione.
- **Etichette dei controlli**: nessun codice a schermo (`GATE_LABEL_KEY`); `missingData` non si mostra, si legge solo in `dataWeaknessOf`.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/valuability.test.ts` | i due motivi di blocco; `dataGaps` con due esercizi e con le righe mancanti → `data_insufficient`; `isShare(null)` vero, `"ETF"` falso; valore 0 e negativo; scarto 0,5 esatto non scatta, 0,51 sì; metodi a 0,6 esatto no; con base ≤ 0 `methods_far` non si misura | `>=` al posto di `>`; togliere il controllo `baseIntrinsic > 0` |
| Puro | `__tests__/valuation-close.test.ts` | campioni con basi 4…9 → `unvaluable: ["samples_disagree"]`, nessun `marginOfSafety`, `mosPercent` 0; caso normale → `unvaluable` vuota e `run.dataWeak` quando serve | applicare comunque `applyMarginOfSafety` |
| Puro | `__tests__/reliability.test.ts` | i sette motivi nell'ordine; `data_weak` da solo dà «media»; ciascuno dei tre inneschi di `dataWeaknessOf`; il rendiconto finanziario non verificato conta su un DCF e non su un P/B; una banca con azioni mosse dopo la chiusura e il patrimonio tangibile presente non è `check_unavailable`; un `unavailable` senza `missingData` non conta; un controllo non aritmetico con `missingData` non conta | contare ogni `unavailable` |
| Puro | `__tests__/valuation-read.test.ts` | `readLatest`: la più recente «non so valutarla» vince su una più vecchia con valori; una run non finita si salta; `readLatestValuation` dà `null` in quel caso; un `run` senza `dataWeak` dà i motivi di prima | far saltare a `readLatest` le righe senza terna |
| Store | `__tests__/analyses-store.test.ts` (o il file che copre `finishValuationPhase`) | con `unvaluable` le tre colonne sono `null` e `mosPercent` 0 | scrivere `.fairValue` |
| Script | `__tests__/deep-value-cli.test.ts` | un'analisi «non so valutarla» nata dopo `iniziati["1"]` sta fra i `fatti` di `stato --lotto 1` e non in `daFare`; `prompt … lens-blind:skeptic` su quell'analisi esce con 1 e non scrive file | guardare le sole lenti fatte |
| Route | `__tests__/deep-value-route.test.ts` | 400 coi `blockers` su profilo `default` e su `quoteType: "ETF"`; con due esercizi la corsa parte; una continuazione passa. **La fixture `datasetRow` del file diventa confermata** (`profileSource: "decider"`): senza, ogni «nuova corsa» già provata lì risponderebbe 400; gli esiti attesi dei test esistenti non cambiano | controllo solo lato client |
| Route | `__tests__/research-route.test.ts`, `__tests__/watchlist-route.test.ts`, `__tests__/positions-route.test.ts`, `__tests__/verify-route.test.ts` | 400 su ETF; quotazione che fallisce → 201; quotazione con `quoteType: null` → 201; 409 sulle lenti | bloccare anche su `quoteType: null` |
| Componenti | `__tests__/deep-value-panel.test.tsx`, `__tests__/analyses-list*.test.tsx`, `__tests__/watchlist*.test.tsx` | pulsante spento con le righe dei motivi; con le sole lacune dei dati pulsante acceso e avviso; badge «NON SO VALUTARLA» e nessun righello; i due moduli mostrano `notAShare` | — |
| Puro | `__tests__/watchlist-digest-items.test.ts`, `__tests__/ticker-summary.test.ts`, `__tests__/latest-analysis.test.ts`, il test del portafoglio che copre il segnale d'uscita | il digest con un titolo «non so valutarla»; la riga del prompt; nessun segnale d'uscita; la riga della tendina | mostrare il verdetto dell'analisi più vecchia |
| Prompt | `__tests__/advisor-prompts*.test.ts` | le due frasi nuove | — |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | un caso nuovo; gli altri identici (diff letto a mano, riportato nel commit) | — |
| e2e | `e2e/pages.spec.ts` | `/analyses` e `/watchlist` mostrano il badge su `NVAL`; la pagina dell'analisi mostra la scheda e non le card dei valori; la watchlist di A passa da 4 a 5 voci: si aggiornano i due `toBe(4)` a :899 e :967 | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie di `/analyses`, `/watchlist`, la pagina dell'analisi `GROUNDED` a 1280 e 390.
- **Col comando, senza spesa** (regola 18): `/deep-value ENI.MI CE.MI` sul database isolato, poi `confronta` dei due. Atteso: nessuno dei due diventa «non so valutarla» (se uno lo diventa la pagina del collaudo dice quale motivo e con quale misura: è un'informazione, non un errore); `run.dataWeak` scritta dove scatta.
- **Dopo**: le stesse pagine più `NVAL`. Deve cambiare: su `NVAL` il badge neutro, la scheda «Non so valutarla» coi motivi e i tentativi, nessuna card dei valori, nessun pannello delle lenti; su `GROUNDED` il motivo «dati deboli» nella scheda dell'affidabilità. Non deve cambiare: il verdetto e i numeri di ogni altra analisi del seed.
- **`/analyze`**: con un dataset dal profilo non confermato il pulsante è spento con la frase; confermato il profilo si accende. Con un dataset di due esercizi il pulsante resta acceso con l'avviso delle lacune. Con uno stub della quotazione `quoteType: "ETF"` la pagina mostra la frase e nient'altro.
- **Impatto su chi usa l'app**: un titolo che oggi avrebbe un verdetto può non averlo più; un ETF già in watchlist o in portafoglio resta (la produzione è vuota, D-98), ma non se ne aggiungono.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL. Nessuna variabile.

## 9. Documentazione

- `doc/guide/valutazione.md`: § 2.7 il settimo motivo e la lettura `readLatest`; § 1.4 una frase («con un valore base non positivo non c'è margine: l'analisi è "non so valutarla"»); § 2.9 l'esito nella chiusura. Il file è a 339 righe su 400: saldo atteso sotto +25; se sfora, le frasi sulla lettura vanno in `analisi-salvate.md`.
- `doc/guide/dataset.md` § 5.1: `missingData` e i sei punti; § 5.2 il blocco prima della run.
- `doc/guide/yahoo.md`: `quoteType`.
- `doc/guide/monitor.md`: il digest con «non so valutarla».
- `CLAUDE.md`: riga «Deep Value Analysis» di «Current Features» (aggiunge «or says it cannot»); «Last Updated». Nessuna voce di «Not yet present» chiusa qui.
- `AGENTS.md`: in `report/` entra `valuability.ts`; nei componenti `unvaluable-badge`, `unvaluable-card`; saldo zero.
- Indice: C-36 nel codice coi nomi scritti; riga A2 «unita».

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Che cosa bisogna credere, l'ipotesi che ribalta il verdetto | 12a |
| Le lenti di default (che non partono su «non so valutarla») | 12b |
| «Analisi superata» nella stessa lettura | 19 (aggiunge il terzo argomento a `readValuation`) |
| Il consulente che esclude dai pesi un titolo «non so valutarla» | 23c |
| Il bilancio in una valuta e la quotazione in un'altra | 13a (il cambio è un dato fisso; se non si legge la fase fallisce e si ritenta: nessun motivo nuovo qui) |
| Le immobiliari | 14 |

---

`/implementa doc/evoluzioni/11-non-so-valutarla.md` · Opus 5.6 · medium · L · tocca due contratti condivisi (la lettura unica e l'affidabilità) e otto superfici.
