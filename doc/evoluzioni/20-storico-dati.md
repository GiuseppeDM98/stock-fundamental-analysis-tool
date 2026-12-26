# 20 — Lo storico dei dati e le ipotesi contro il consuntivo

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 07b2 unita (la pagina del titolo coi grafici), 16b unita (`updatedFrom`, `value_restated`, `rescale` esportata, `latestWebDataset`). **La usano**: 17 (la sesta misura di qualità), 23d.

Ogni ricerca salva un dataset nuovo e nessuno cancella i vecchi: la storia dei dati di un titolo esiste già nel database (punto 3 dell'owner). Non esiste un posto dove leggerla, né un modo di chiedere a un'analisi di un anno fa: che cosa avevi assunto, e che cosa è uscito?

## 1. Il problema oggi

1. **I dataset si accumulano e non si vedono.** Ogni salvataggio è un `create` (`lib/datasets/store.ts:40`); l'unico aggiornamento è il profilo (:87); nessuna route cancella (`app/api/datasets/**` non ha `DELETE`); cancellare un'analisi lascia il suo dataset (`onDelete: SetNull`, `prisma/schema.prisma:98-99`). Nessuna funzione elenca i dataset di un titolo: l'unico `findMany` è dentro `userChosenProfile` (:109). `CLAUDE.md § Not yet present` lo elenca come «No cleanup of `FinancialDataset` rows».
2. **Un confronto fra due dataset non esiste.** La fusione incolla + web ha la soglia dell'1 % (`VALUE_CONFLICT_TOLERANCE`, `lib/datasets/merge-sources.ts:42`, :159) e la 16b segnala le cifre riesposte, ma solo fra una base e il suo aggiornamento, come testo libero nel `detail` di un avviso.
3. **Le ipotesi di un'analisi sono salvate per anno, e nessuno le rilegge**: il driver del ponte col suo anno (`ValuationBridge.driverYear`, `driverValue`), il sentiero dei dividendi (`DividendPath.path`, un anno per riga coi tre scenari), i flussi del DCF (`DcfDeclaration.firstYear`, `flows`), il rendimento atteso (`LeverBasis.roe`) (`components/report/types.ts`). `lib/report/evolution.ts` confronta solo il valore base fra due analisi.
4. **«Pubblicato» non è ovvio.** Una riga di `financials` non prova un esercizio chiuso: un incolla di una semestrale può creare l'anno col solo stato patrimoniale (`lib/ai/grounding-extract-prompt.ts:53`: «one row per fiscal year (or as-of date)»). Il driver di una banca è per regola l'ultimo anno già pubblicato (`lib/ai/deep-value-prompts.ts:213`): lì non c'è niente da confrontare. EBITDA e flusso di cassa possono essere calcolati dal codice. Le azioni di fine anno possono essere quelle di oggi prese dalla quotazione (`lib/grounding/shares.ts:45-47`).
5. **La pagina dell'analisi non porta il suo `datasetId`** al client (`app/analyses/[id]/page.tsx:105-130`), e `fetchDataset` non ha chiamanti (`lib/dataset-client.ts:35`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| H1 | La pagina del titolo ha la sezione «Storico dei dati»: ogni dataset salvato del titolo con data, origine, periodo coperto, quante analisi lo usano; le righe intermedie di una fusione o di un aggiornamento raggruppate sotto il loro esito; una riga illeggibile mostrata come tale | `__tests__/dataset-history.test.ts`; e2e |
| H2 | Fra un dataset e quello che aggiorna, e fra due gruppi consecutivi, la pagina dice che cosa è cambiato: anni aggiunti, cifre aggiunte, cifre cambiate oltre l'1 %; le cifre calcolate dal codice e le azioni prese dalla quotazione non contano; con valute diverse dice che non si confronta | `__tests__/dataset-diff.test.ts`, `__tests__/dataset-history.test.ts` (chi si confronta con chi) |
| H3 | Accanto a ogni analisi finita che aveva assunto una cifra per un anno ormai pubblicato, la pagina mostra l'assunto (ribassista, base, rialzista) e il pubblicato, nella stessa unità e valuta, con lo scarto; dove il confronto non si può fare dice perché | `__tests__/assumptions-vs-actual.test.ts`; e2e sul titolo `STOR` |
| H4 | «Pubblicato» vuol dire: un anno successivo all'ultimo **chiuso** del dataset dell'analisi, chiuso nel dataset più recente (il suo conto economico ha ricavi o utile), con la cifra non calcolata dal codice | stesso test |
| H5 | Nessuna AI, nessuna conversione di valuta, nessuna cifra calcolata sul client: i dataset non attraversano il confine | il test del caricatore; `git grep` degli import |
| H6 | I dataset non si cancellano: è una regola scritta nella guida, e la voce esce da `CLAUDE.md § Not yet present` | documentazione |

## 3. Decisioni

- **Dell'owner**: D-250 (sulla pagina del titolo, senza AI: l'elenco dei dataset con ciò che cambia fra due, e accanto a ogni analisi vecchia ciò che assumeva per un anno ormai pubblicato e ciò che è uscito; chiude la richiesta 2 della revisione), D-25.
- **Adottate, ribaltabili**: T-247 (i dataset non si cancellano mai: sono lo storico), T-219 misura 6.
- **Adottate qui, ribaltabili** (T-267):
  - **Il confronto è fra consecutivi**, uno alla volta, a richiesta: la pagina lo chiede quando si apre la riga. Un aggiornamento si confronta col dataset che aggiorna, anche se è ripiegato sotto di lui: è lì che stanno le cifre riesposte; gli altri col gruppo precedente per data. Un fuso non è un aggiornamento, nemmeno quando lo è la sua metà web: si confronta col gruppo precedente, mai con le sue due metà né con la base della sua metà web.
  - **Una catena di aggiornamenti si appiattisce** sotto l'ultimo, in ordine di data, e si ferma alla prima base che un'analisi usa: quella resta una testa.
  - **Ogni dataset compare una volta sola**: se due teste lo reclamano sta sotto la più vecchia. Succede a ogni «Aggiorna dati» su un fuso, che riusa lo stesso incolla.
  - **Si confrontano i bilanci** (`financials`, ogni campo di `STATEMENT_FIELD_KIND`); multipli, stime e peer cambiano a ogni ricerca per natura e non si confrontano.
  - **Fra un incolla e una ricerca web una differenza si chiama «fonte diversa»**, non «riesposta»: le due raccolgono su basi diverse (rettificato o contabile). Vale anche fra un fuso e un dataset di un'altra origine, con una frase sua; fra due fusi no.
  - **Il consuntivo è quello del dataset più recente leggibile**; se un dataset intermedio dava un'altra cifra per lo stesso anno, la riga porta la nota «riesposta».
  - **Che cosa si mette accanto al consuntivo**: il driver di un metodo a multiplo quando il suo anno era futuro (EBITDA, utile netto, RAB); il sentiero dei dividendi; i flussi di un DCF contro il flusso di cassa libero pubblicato, con una nota fissa che i due non sono la stessa misura; su banche, assicurazioni e immobiliari il rendimento atteso contro quello pubblicato, con la nota «atteso lungo il ciclo». Il driver di un P/B non si confronta: è già un consuntivo.
  - **Per azione**: se le azioni dell'ultimo esercizio chiuso dell'analisi differiscono oltre il 2 % fra il suo dataset e l'ultimo (un frazionamento, un raggruppamento), i valori per azione non si confrontano e una nota lo dice. Si guarda lo stesso anno e lo stesso campo, prima le azioni medie diluite: dopo un frazionamento sono loro a essere ripresentate per gli anni a confronto. Un riacquisto fra un anno e l'altro non c'entra. Se nessun campo è confrontabile, i valori si mostrano.
  - **Con bilancio e quotazione in due valute** i dividendi per azione non si confrontano (sarebbe un terzo posto per i cambi: regola 13). Se l'analisi non dichiara il cambio (salvata prima della 13a) non si confrontano nemmeno driver e flussi: nessuna regola diceva in che valuta stessero.
  - **Driver e flussi si leggono nell'unità che l'analisi dichiara** (`result.units`), non in quella del suo dataset: è il consuntivo che si riscala; senza un'unità nota non si confrontano, e una nota lo dice.
  - **Si guardano le ultime otto analisi finite del titolo**, e solo quelle con un dataset leggibile.
  - **Nessun colore di giudizio sullo scarto**: è un numero, più e meno.

## 4. La soluzione

### 4.1 L'elenco (`lib/datasets/dataset-history.ts`, puro; la lettura in `lib/datasets/store.ts`)

```ts
export type DatasetHistoryItem = {
  id: string; createdAt: string; origin: DatasetOrigin;
  coverageLabel: string | null; currency: string | null; units: string | null;
  analyses: number;                       // how many saved analyses stand on it
  readable: boolean;
  updatedFrom: string | null;             // research.updatedFrom of a web dataset; null on a merged one, which copies its web half's research
  mergedFrom: { pasteDatasetId: string | null; webDatasetId: string | null } | null;
};
/** `comparesWith`: the older dataset «What changed» is asked against; null when there is none. */
export type DatasetHistoryEntry = DatasetHistoryItem & { comparesWith: string | null };
export type DatasetHistoryGroup = { head: DatasetHistoryEntry; parts: DatasetHistoryEntry[] };

/** Newest first; a merged dataset carries its paste and web halves, an update the chain of its
 *  bases, as parts, newest first: a chain stops at the first base an analysis stands on. Each dataset
 *  appears once: claimed by two heads, it goes under the older one. */
export function groupDatasetHistory(items: DatasetHistoryItem[]): DatasetHistoryGroup[];
```

`listTickerDatasets(userId, ticker): Promise<{ items: DatasetHistoryItem[]; stored: Map<string, StoredDataset> }>` in `store.ts`: una sola `findMany` del titolo, più recenti prima, con `_count: { analyses }`; ogni riga passa una volta da `parseStoredDataset`, che dà `readable` e, per le leggibili, la voce di `stored` (per id). `currency`, `units`, `coverageLabel` sono colonne e si leggono anche da una riga illeggibile. Su un fuso `updatedFrom` è `null`: la route della fusione gli copia `research` dalla metà web (`app/api/datasets/route.ts:98`), ma è la metà web che aggiorna.

**Chi è parte.** Le metà di un fuso (`mergedFrom`) e la base di un aggiornamento (`updatedFrom`), **solo** se nessuna analisi le usa da sole (`analyses === 0`); altrimenti restano teste. La catena A→B→C (B aggiorna A, C aggiorna B) si appiattisce: C testa, B e A parti; se un'analisi usa B, C è una testa sola e B è la testa di un gruppo con A fra le parti. Lo stesso per la catena sotto la metà web di un fuso. Ogni dataset compare una volta sola: se due teste lo reclamano (l'incolla riusato da «Aggiorna dati», la base di un aggiornamento che era già metà di un fuso) sta sotto la più vecchia, e lì la catena dell'altra si ferma.

**Con chi si confronta** (`comparesWith`), nell'ordine: un dataset illeggibile con nessuno; un dataset con `updatedFrom` nell'elenco con quello, anche se è una parte (`null` se quello è illeggibile); la testa senza `updatedFrom`, o la base più vecchia della catena quando la testa è un aggiornamento, con la testa leggibile più vicina fra i gruppi precedenti; ogni altra parte (una metà di un fuso senza `updatedFrom`, la base in fondo alla catena sotto la sua metà web) con nessuno.

### 4.2 Il confronto (`lib/datasets/dataset-diff.ts`, puro)

```ts
export const DIFF_TOLERANCE = 0.01;      // the merge's and the update's own

export type FigureChange = { fiscalYear: number; field: FinancialField; before: number | null; after: number | null; kind: "added" | "removed" | "changed" };
export type DatasetDiff =
  | { comparable: true; yearsAdded: number[]; yearsRemoved: number[]; changes: FigureChange[]; differentSource: boolean }
  | { comparable: false; reason: "currency" | "units" };

export function diffDatasets(older: StoredDataset, newer: StoredDataset): DatasetDiff;
```

Regole: valute diverse → `currency`; un'unità ignota → `units`; unità note e diverse → il vecchio si riscala a quelle del nuovo (`rescale`, esportata dalla 16b). Per ogni anno in entrambi e per ogni chiave di `STATEMENT_FIELD_KIND` (così le righe aggiunte dalle spec 13a, 13b e 14 entrano da sole): vuota → piena `added`; piena → vuota `removed`; entrambe piene e `|dopo − prima| / (|prima| || 1) > DIFF_TOLERANCE` → `changed`. Si saltano: un campo calcolato in quell'anno in una delle due, e `sharesOutstanding` negli anni in cui viene dalla quotazione. Li dice `derivedYearsOf(warnings)` (`lib/datasets/derived-years.ts`, 07b), che legge gli anni dal `detail` per i tre `*_derived` e da `fiscalYear` per `shares_from_quote`; `derivedYearsKept` (`merge-sources.ts:228`), che oggi divide il `detail` per conto suo, passa a usarla. `differentSource` è vero quando le due origini non sono uguali: `paste` contro `web`, e `merged` contro una delle due; fra due `merged` è falso.

`GET /api/datasets/diff?older=<id>&newer=<id>` (`app/api/datasets/diff/route.ts`): 401; le due righe con `userId` nel `where` e lo stesso titolo, altrimenti 404; una illeggibile → 409; risponde `DatasetDiff`. Client: `fetchDatasetDiff(older, newer)` in `lib/dataset-client.ts`.

### 4.3 Le ipotesi contro il consuntivo (`lib/report/assumptions-vs-actual.ts`, puro)

```ts
export type AssumedKind = "driver" | "dps" | "dcf_flow" | "return";
/** A row of the dataset, or the one ratio the code computes from two published rows. */
export type ActualField = FinancialField | "ffoReturn";
export type Assumed = {
  kind: AssumedKind; field: ActualField;
  fiscalYear: number | null;              // null: every closed year after the analysis's last one
  bear: number | null; base: number; bull: number | null;
  perShare: boolean;
};
export type ActualNote = "restated" | "flow_not_same_measure" | "through_the_cycle";
export type AssumedVsActual = Omit<Assumed, "fiscalYear"> & { fiscalYear: number; actual: number; deltaPct: number | null; notes: ActualNote[] };
export type SkipReason = "currency" | "units" | "two_currencies" | "shares_changed" | "derived";
export type SkippedAssumption = { kind: AssumedKind; fiscalYear: number; reason: SkipReason };

/** A year the company has closed: its income statement has revenue or net income (a row with
 *  the balance sheet alone is an interim one). */
export function isClosedYear(row: Pick<FiscalYearFinancials, "revenue" | "netIncome">): boolean;
/** What an analysis assumed, year by year, for the years after the last one its own dataset closed. */
export function assumedFigures(result: DeepValueResult, own: FinancialDataset): Assumed[];
/** The assumed figures whose year the latest dataset has since reported as a closed year. */
export function compareWithActual(
  assumed: Assumed[],
  result: Pick<DeepValueResult, "currency" | "units" | "fx">,
  own: StoredDataset, latest: StoredDataset, between: StoredDataset[]
): { rows: AssumedVsActual[]; skipped: SkippedAssumption[] };
```

`assumedFigures`, con `last` = l'ultimo esercizio **chiuso** (`isClosedYear`) del dataset dell'analisi; se nessuno è chiuso, nessuna ipotesi:

| Da dove | Quando | Campo del consuntivo |
|---|---|---|
| il ponte del metodo principale e di quello di controllo (`driverValue`, per scenario dove c'è) | `driverYear` intero e `> last`, e la famiglia del metodo (`methodFamily`) è `evebitda` → `ebitda`; `pe` → `netIncome`; `evrab` → `regulatedAssetBase` | come a sinistra |
| `dividends.path` (un anno per riga, tre scenari) | ogni anno `> last` | `dividendsPerShare` (`perShare`) |
| `dcf` (`firstYear + i`, `flows[i]` dei tre scenari) | ogni anno `> last` | `freeCashFlow`, con la nota `flow_not_same_measure` |
| `leverBasis.roe`, su `run.profile` `financial` o `real_estate`; nessuna riga se `roe` è nullo | una sola ipotesi con `fiscalYear: null`, `bear` e `bull` nulli | `rote` (finanziario) o `ffoReturn` = `fundsFromOperations / netTangibleAssets × 100` (immobiliare), con la nota `through_the_cycle` |

`compareWithActual` espande `fiscalYear: null` negli esercizi chiusi del dataset più recente dopo `last`; di ogni ipotesi tiene solo gli anni chiusi lì (`isClosedYear`: gli altri non sono ancora usciti, e non sono un salto). Se il consuntivo non ha la cifra, nessuna riga. Poi, per ciascuna, il primo motivo di salto che vale, in quest'ordine:

1. `currency`: i due dataset (`own`, `latest`) sono in valute diverse; vale per ogni ipotesi.
2. `two_currencies`: per i dividendi, se `!sameCurrency(result.currency, latest.dataset.meta.reportingCurrency)` o c'è `result.fx` (13a); per driver e flussi, se le due valute sono diverse e `result.fx` manca (un'analisi salvata prima della 13a). Il rendimento è una percentuale e non si salta.
3. `units`: per driver e flussi, se manca `result.units` o l'unità di `latest`.
4. `shares_changed`: per un valore per azione, se le azioni della riga `last` di `own` e della riga dello stesso anno di `latest` differiscono oltre il 2 %, sullo stesso campo: `sharesDiluted` se c'è da tutte e due le parti, altrimenti `sharesOutstanding`, che non si usa se per quell'anno una delle due l'ha presa dalla quotazione (`derivedYearsOf(…).sharesFromQuote`). Le due cifre si portano prima alla stessa unità (`UNIT_SCALE`, `lib/report/units.ts`). Se nessun campo è confrontabile, o manca un'unità, non si salta.
5. `derived`: la cifra del consuntivo è calcolata dal codice per quell'anno. `ffoReturn` no: è un rapporto fra due cifre pubblicate.

Per driver e flussi `actual` è la cifra di `latest` riscalata a `result.units`, l'unità in cui il modello li ha scritti (`components/report/types.ts`, `ValuationUnits`); valori per azione e percentuali non si riscalano. `deltaPct = (actual − base) / |base|`, `null` con `base` zero. `restated`: uno dei dataset di mezzo (`between`), nella stessa valuta e portato alla stessa unità, dava per quell'anno e quel campo una cifra pubblicata (non calcolata dal codice) diversa oltre la tolleranza.

### 4.4 Il caricatore e la pagina

- `lib/stocks/stock-page-data.ts`: `StockPageData` guadagna `datasetHistory: DatasetHistoryGroup[]` e `assumptionChecks: { analysisId: string; rows: AssumedVsActual[]; skipped: SkippedAssumption[] }[]`. Il caricatore, sul server, legge i dataset una volta sola, con `listTickerDatasets`: `latest` è il primo leggibile (e da lì vengono anche `dataset` e `hasUnreadableNewer`: `latestReadableDataset` della 07b non ha più lettori e si toglie); per le ultime otto analisi finite coi valori e con `datasetId`, `own = stored.get(datasetId)` (senza, l'analisi si salta), `between` = i leggibili con `createdAt` fra `own` e `latest`, usati o no da un'analisi, e `compareWithActual`. Anche il dataset della scheda dei dividendi (07b2 § 4.3) si prende da `stored`. Solo i risultati attraversano il confine. Un'analisi senza righe e senza salti non compare nell'elenco.
- `components/stock/dataset-history.tsx` (nel posto lasciato dalla 07b, in fondo): per ogni gruppo una riga (data, origine (`datasetOriginPaste`, `datasetOriginWeb`, `datasetOriginMerged`, come `dataset-line.tsx` della 07b), periodo, «usato da N analisi», «non leggibile» dove serve), con le sue parti sotto, rientrate; accanto a ogni voce con `comparesWith`, testa o parte, il pulsante «Che cosa è cambiato»: alla prima apertura chiama `fetchDatasetDiff(comparesWith, id)` e mostra anni aggiunti e una tabella (`.rtable`) anno, voce, prima, dopo, con in testa «riesposta» o, se `differentSource`, la frase della fonte (`datasetMergedSource` se una delle due origini è `merged`, altrimenti `datasetDifferentSource`); senza differenze: «Nessuna cifra cambiata».
- `components/stock/assumptions-check.tsx`: dentro `analyses-timeline.tsx`, sotto la riga dell'analisi che ha un controllo: «Ipotesi contro consuntivo», una tabella anno, voce (etichetta del campo; per `ffoReturn` la chiave `actualFfoReturn`), ribassista, base, rialzista, pubblicato, scarto; sotto, le note e i salti in parole.
- Formati: nello storico, importi con l'unità del dataset più recente dei due; nelle ipotesi, importi con l'unità dell'analisi (`readSavedResult(a.resultJson)?.units`: assunto e pubblicato arrivano già lì) e percentuali con una cifra decimale; per azione con `priceDigits`; scarto con una cifra decimale e il segno.

Chiavi nuove (EN / IT): `stockSectionDataHistory` «Data history» / «Storico dei dati»; `datasetUsedBy` «used by {n} analyses» / «usato da {n} analisi»; `datasetUnreadable` «not readable» / «non leggibile»; `datasetWhatChanged` «What changed» / «Che cosa è cambiato»; `datasetNoChange` «No figure changed» / «Nessuna cifra cambiata»; `datasetYearsAdded` «Years added: {years}» / «Anni aggiunti: {years}»; `datasetDifferentSource` «Different sources: a paste and a web research collect on different bases.» / «Fonti diverse: un incolla e una ricerca web raccolgono su basi diverse.»; `datasetMergedSource` «Different sources: one of the two joins a paste and a web research.» / «Fonti diverse: uno dei due unisce un incolla e una ricerca web.»; `actualFfoReturn` «FFO return on net tangible assets» / «Rendimento dell'FFO sull'attivo netto tangibile»; `datasetRestated` «restated» / «riesposta»; `datasetNotComparable` «Not compared: the two datasets are in different currencies or units.» / «Non confrontati: i due dataset hanno valute o unità diverse.»; `assumedVsActualTitle` «Assumptions against what was published» / «Ipotesi contro consuntivo»; `assumedColumn` «assumed» / «assunto»; `actualColumn` «published» / «pubblicato»; `noteFlowNotSame` «The valuation's cash flow and the company's free cash flow are not the same measure: read the gap as an indication.» / «Il flusso della valutazione e il flusso di cassa libero della società non sono la stessa misura: lo scarto è un'indicazione.»; `noteThroughTheCycle` «Expected through the cycle, not for this year.» / «Atteso lungo il ciclo, non per quest'anno.»; `skippedSharesChanged` «{year}: not compared, the share count has changed since (a split or a merger of shares).» / «{year}: non confrontato, il numero di azioni è cambiato nel frattempo (un frazionamento o un raggruppamento).»; `skippedTwoCurrencies` «{year}: not compared, the statements and the share are in two currencies.» / «{year}: non confrontato, bilancio e azione sono in due valute.»; `skippedDerived` «{year}: not compared, the company did not publish this figure (the app computed it).» / «{year}: non confrontato, la società non ha pubblicato questa cifra (l'ha calcolata l'app).»; `skippedCurrency` «{year}: not compared, the company now reports in another currency.» / «{year}: non confrontato, la società ora pubblica in un'altra valuta.»; `skippedUnits` «{year}: not compared, the unit of the figures is not known.» / «{year}: non confrontato, l'unità delle cifre non è nota.».

### 4.5 Il seed e l'e2e

`scripts/seed-e2e.ts`: un titolo nuovo `STOR` (utente A): un dataset `web` del 2025 (esercizi 2022–2024), un'analisi finita su quello (metodo principale DCF con `firstYear` 2025 e tre flussi; controllo EV/EBITDA con `driverYear` 2025; sentiero dei dividendi 2025–2027), poi un dataset `web` più recente con `research.updatedFrom` (esercizi 2023–2025: i ricavi 2024 riesposti del +5 %, il 2025 pubblicato con EBITDA, flusso di cassa e DPS). Dataset, analisi (`currency`, `priceCurrency`, `units: "millions"`) e quotazione sono tutti in USD e in milioni, con le stesse azioni nei due dataset. Il simbolo (`TICKERS`), gli id dei due dataset e dell'analisi (`IDS`) e la quotazione finta (`QUOTE_STUBS`: 40, USD) stanno in `e2e/support/fixtures.ts`: senza la quotazione finta `/api/quote` e `/api/history` rispondono 400 e la fotografia esce senza prezzo né verdetto. `e2e/pages.spec.ts`: su `/stocks/STOR` due righe nello storico, «Che cosa è cambiato» con l'anno aggiunto e la riga dei ricavi 2024, e sotto l'analisi tre righe di ipotesi (EBITDA, flusso, DPS del 2025) coi valori del seed.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: tutto è lettura a schermo; niente di un'analisi vecchia entra in un prompt (la regola 9 lo vieta, e questa spec non tocca un builder).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: è la verifica più lenta e più onesta: ciò che il modello ha assunto, contro ciò che la società ha poi pubblicato. Nessun modello la legge né la commenta.
- **Valute** (regola 13): niente conversioni; dove le valute non coincidono non si confronta e lo si dice (`datasetNotComparable` fra due dataset, `skipped` accanto all'analisi).
- **Mai un elenco di campi a mano**: il confronto cicla su `STATEMENT_FIELD_KIND`, che `satisfies Record<FinancialField, …>` tiene completo.
- **`driverYear` non è garantito intero** (`sanitizeBridgeCore`, `lib/report/parse-deep-value-json.ts:131`): un anno non intero si salta.
- **Una riga illeggibile non si nasconde**: «i dataset sono lo storico» vale anche per lei; non entra in nessun confronto.
- **Una sola lettura di tutti i dataset del titolo**, ogni riga analizzata una volta; nessuna lettura per id. Servono tutti: per dire se una riga si legge va analizzata intera, e la nota «riesposta» guarda anche i dataset che nessuna analisi usa.
- **Nessun DDL**: le parentele stanno in `researchJson` (`updatedFrom`) e in `dataJson` (`datasetMeta.pasteDatasetId`, `webDatasetId`).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/dataset-diff.test.ts` | anno aggiunto; cifra aggiunta, tolta, cambiata del 2 %; cambiata dello 0,5 % ignorata; prima a zero e dopo 0,10 → `changed` senza dividere per zero; EBITDA calcolato in una delle due ignorato; azioni dalla quotazione ignorate, con l'avviso vero (`fiscalYear` 2024, `detail` «Yahoo Finance, 2026-12-01»); migliaia contro milioni riscalate; valute diverse → non confrontabile; `paste` contro `web` e `merged` contro `web` → `differentSource`; `merged` contro `merged` → no; una riga della 13b (attivi ponderati) entra senza toccare il modulo | un elenco di campi scritto a mano |
| Puro | `__tests__/dataset-history.test.ts` | un fuso porta sotto di sé le sue due metà; un aggiornamento la sua base, salvo che un'analisi la usi; la catena A→B→C sotto C, coi confronti C con B, B con A, A col gruppo precedente; la stessa con B usato da un'analisi: due gruppi, e C si confronta con B; le metà di un fuso senza `updatedFrom` non hanno `comparesWith`; M0 = P + A, poi B aggiorna A, poi M1 = P + B (`updatedFrom` nullo sui due fusi): M1 porta sotto di sé il solo B, M0 porta P e A, M1 si confronta con M0 e B con A; una riga illeggibile mai confrontata; l'ordine | confrontare solo le teste; mettere un dataset conteso sotto la testa più recente |
| Puro | `__tests__/assumptions-vs-actual.test.ts` | driver EV/EBITDA del 2025 su dataset fino al 2024 → una riga; lo stesso driver con `driverYear` 2024 → niente; P/B di una banca → niente driver, una riga `return` con la nota per ogni anno chiuso dopo `last`; `roe` nullo → nessuna; immobiliare: `ffoReturn` dai due campi pubblicati, mai `derived`; DPS 2025–2027 col solo 2025 pubblicato → una riga; anno col solo stato patrimoniale → non chiuso; dataset dell'analisi 2022–2024 più una riga 2025 col solo stato patrimoniale → l'ipotesi sul 2025 resta; consuntivo calcolato → `skipped: derived`; azioni diluite del 2024 cambiate del 50 % fra i due dataset → `skipped: shares_changed`; un riacquisto fra il 2024 e il 2025, col 2024 uguale nei due → nessun salto; un conteggio del 2024 preso dalla quotazione non si confronta; analisi in miliardi su dataset in milioni → `actual` in miliardi; `result.units` assente → `skipped: units` per driver e flussi, non per i DPS; `result.fx` → DPS in `skipped: two_currencies`, driver confrontato; valute diverse senza `fx` → anche driver e flussi; due dataset in valute diverse → `skipped: currency`; un dataset di mezzo che nessuna analisi usa, con un'altra cifra → nota `restated` | contare come pubblicato un anno presente ma non chiuso; riscalare all'unità del dataset dell'analisi |
| Route | `__tests__/datasets-diff-route.test.ts` | 401; un id altrui → 404; titoli diversi → 404; illeggibile → 409 | togliere `userId` dal `where` |
| Server | `__tests__/stock-page-data.test.ts` | lo storico e i controlli nel risultato; nessun dataset attraversa il confine oltre a quelli della 07b e della 07b2; al più otto analisi; una sola `findMany` sui dataset; un dataset di mezzo non usato da alcuna analisi arriva a `between`; una riga `merged` col `researchJson` copiato dalla metà web (`updatedFrom` = A) ha `updatedFrom` nullo in `datasetHistory`, e si confronta col fuso precedente, non con A | leggere i soli dataset delle analisi; leggere `updatedFrom` anche da un fuso |
| Componente | `__tests__/dataset-history.test.tsx`, `assumptions-check.test.tsx` | il confronto si chiede solo all'apertura; le note e i salti in parole | chiedere tutti i confronti al montaggio |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | § 4.5; `stock-stor` a 1280 e 390 | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** di `/stocks/ORNT` e `/stocks/STOR` (questa, col seed nuovo e il codice vecchio: senza le due sezioni).
- **Dopo**: le stesse, con lo storico e le ipotesi; l'apertura di «Che cosa è cambiato»; a 390 nessuno scorrimento orizzontale.
- **Sul database isolato del comando**, senza spesa: un titolo che le spec precedenti hanno analizzato due volte con due ricerche (ENI.MI o CE.MI): lo storico mostra i due dataset e ciò che cambia fra due ricerche indipendenti. È una misura per il giro (17, misura 4): la pagina del collaudo dice quante cifre differiscono, senza scriverle.
- **Impatto su chi usa l'app**: in fondo alla pagina di un titolo c'è la storia dei suoi dati; sotto un'analisi vecchia, quando esce il bilancio che aveva previsto, compare il confronto.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/dataset.md`: «The dataset history» (i dataset non si cancellano; come si raggruppano; le regole del confronto; che cosa vuol dire pubblicato); `doc/guide/analisi-salvate.md`: le due sezioni della pagina del titolo e che cosa si mette accanto al consuntivo, coi limiti (il flusso del DCF, il rendimento lungo il ciclo).
- `doc/guide/collaudo.md` § 6: la sesta misura di qualità si legge qui.
- `CLAUDE.md`: da § Not yet present si toglie «No cleanup of `FinancialDataset` rows…» (D-224: è una regola, scritta in `dataset.md`); una riga «Data history» in «Current Features»; «Last Updated». `AGENTS.md`: i tre moduli nuovi sulle righe dei loro gruppi; saldo zero.
- Indice: C-43 nasce qui; riga B3.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Un commento dell'AI sullo scarto fra ipotesi e consuntivo | chiuso per scelta (D-250: senza AI) |
| Il confronto fra due dataset a scelta | chiuso per scelta (§ 3): ogni voce ha il suo solo confronto, con la base che aggiorna o col gruppo precedente |
| Correggere i valori per azione dopo un frazionamento | limite dichiarato in `dataset.md`: si saltano, con la nota |
| Cancellare un dataset | chiuso per regola (T-247) |

---

`/implementa doc/evoluzioni/20-storico-dati.md` · Opus 5.6 · medium · L · tre moduli puri (elenco, confronto, ipotesi contro consuntivo), una route, due sezioni sulla pagina del titolo e un titolo di seed con due dataset.
