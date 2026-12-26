# 20 — Lo storico dei dati e le ipotesi contro il consuntivo

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 24 rilievi, nessuna decisione.
> **Dipende da**: 07b2 unita (la pagina del titolo coi grafici), 13a unita (`DeepValueResult.fx`), 16b unita (`updatedFrom`, `value_restated`, `rescale` esportata, `figuresDiffer`, `latestWebDataset`). **La usano**: 23d (`sharesChanged`, § 4.3; `isClosedYear`, § 4.2). Chiude la sesta misura di qualità (T-219) che la 17 le lascia.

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
| H2 | Fra un dataset e quello che aggiorna, e fra due gruppi consecutivi, la pagina dice che cosa è cambiato: anni aggiunti e non più coperti, cifre aggiunte, tolte e cambiate oltre l'1 % e oltre l'arrotondamento con cui sono scritte; le cifre calcolate dal codice e le azioni prese dalla quotazione non contano; con valute diverse dice che non si confronta | `__tests__/dataset-diff.test.ts`, `__tests__/dataset-history.test.ts` (chi si confronta con chi) |
| H3 | Accanto a ogni analisi finita che aveva assunto una cifra per un anno ormai pubblicato, la pagina mostra l'assunto (ribassista, base, rialzista) e il pubblicato, nella stessa unità e valuta, con lo scarto; dove il confronto non si può fare dice perché | `__tests__/assumptions-vs-actual.test.ts`; e2e sul titolo `STOR` |
| H4 | «Pubblicato» vuol dire: un anno successivo all'ultimo **chiuso** del dataset dell'analisi, chiuso in un dataset più recente (il suo conto economico ha ricavi o utile), con la cifra non calcolata dal codice; per ogni anno e ogni cifra vale il più recente che la ha pubblicata, nella valuta del dataset dell'analisi | stesso test |
| H5 | Nessuna AI, nessuna conversione di valuta, nessuna cifra calcolata sul client: i dataset non attraversano il confine | il test del caricatore; `git grep --untracked -n -e "lib/ai/" -e "lib/fx" -- components/stock/dataset-history.tsx components/stock/assumptions-check.tsx lib/datasets/dataset-history.ts lib/datasets/dataset-diff.ts lib/datasets/closed-year.ts lib/report/assumptions-vs-actual.ts` vuoto (`--untracked`: i file nuovi non sono ancora nel commit); `git grep --untracked -n -e "datasets/dataset-diff" -e "datasets/dataset-history" -e "report/assumptions-vs-actual" -- components lib/dataset-client.ts` trova solo righe `import type` (scritte su una riga sola) |
| H6 | I dataset non si cancellano: è una regola scritta nella guida, e la voce esce da `CLAUDE.md § Not yet present` | documentazione |

## 3. Decisioni

- **Dell'owner**: D-250 (sulla pagina del titolo, senza AI: l'elenco dei dataset con ciò che cambia fra due, e accanto a ogni analisi vecchia ciò che assumeva per un anno ormai pubblicato e ciò che è uscito; chiude la richiesta 2 della revisione), D-25.
- **Adottate, ribaltabili**: T-247 (i dataset non si cancellano mai: sono lo storico), T-219 misura 6.
- **Adottate qui, ribaltabili** (T-267):
  - **Il confronto è fra consecutivi**, uno alla volta, a richiesta: la pagina lo chiede quando si apre la riga. Un aggiornamento si confronta col dataset che aggiorna, anche se è ripiegato sotto di lui: è lì che stanno le cifre riesposte; gli altri col gruppo precedente per data. Un fuso non è un aggiornamento, nemmeno quando lo è la sua metà web: si confronta col gruppo precedente, mai con le sue due metà né con la base della sua metà web, nemmeno quando un'analisi le usa e fanno gruppo da sole. Chi si confronta per data guarda solo dataset più vecchi di lui.
  - **Una catena di aggiornamenti si appiattisce** sotto l'ultimo, in ordine di data, e si ferma alla prima base che un'analisi usa: quella resta una testa.
  - **Ogni dataset compare una volta sola**: se due teste lo reclamano sta sotto la più vecchia. Succede a ogni «Aggiorna dati» su un fuso, che riusa lo stesso incolla.
  - **Si confrontano i bilanci** (`financials`, ogni campo di `STATEMENT_FIELD_KIND`); multipli, stime e peer cambiano a ogni ricerca per natura e non si confrontano.
  - **Se due cifre differiscono lo dice la funzione della 16b** (2026-12-26): `figuresDiffer` (`lib/datasets/update-dataset.ts`), qui e per le note accanto al consuntivo. Vuole più dell'1 % e più dell'arrotondamento con cui le cifre sono scritte (3,42 contro 3 in una riga di soli interi non è una differenza), e confronta gli investimenti in valore assoluto. Nessuna soglia sua in questa spec: lo storico e l'avviso `value_restated` non si contraddicono.
  - **Fra un incolla e una ricerca web una differenza si chiama «fonte diversa»**, non «riesposta»: le due raccolgono su basi diverse (rettificato o contabile). Vale anche fra un fuso e un dataset di un'altra origine, con una frase sua; fra due fusi no.
  - **«Riesposta» si dice solo fra un aggiornamento e la base che aggiorna** (2026-12-26, precisa T-267). Fra due dataset della stessa origine che non sono uno l'aggiornamento dell'altro (due ricerche intere, due incolla, due fusi) la parola è «cambiata»: può essere la ricerca, non la società.
  - **Il consuntivo si sceglie per ciascun anno e ciascuna cifra** (2026-12-26, precisa T-267): è quello del dataset leggibile più recente, successivo a quello dell'analisi e nella sua stessa valuta, che ha quell'anno chiuso e quella cifra pubblicata. Un incolla parziale, o in un'altra valuta, salvato per ultimo non nasconde ciò che una ricerca aveva già trovato; nemmeno una ricerca più recente che quella cifra l'ha solo calcolata: fra una pubblicata e una calcolata dello stesso anno vale la pubblicata, come nella 16b. Il salto «l'ha calcolata l'app» c'è solo se nessun dataset la ha pubblicata. Se un dataset intermedio della stessa origine dava un'altra cifra per lo stesso anno, la riga porta la nota «riesposta» o «cambiata», con la regola qui sopra.
  - **Che cosa si mette accanto al consuntivo**: il driver di un metodo a multiplo quando il suo anno era futuro (EBITDA, utile netto, RAB); il sentiero dei dividendi; i flussi di un DCF contro il flusso di cassa libero pubblicato, con una nota fissa che i due non sono la stessa misura; su banche, assicurazioni e immobiliari il rendimento atteso contro quello pubblicato, con la nota «atteso lungo il ciclo». Il driver di un P/B non si confronta: è già un consuntivo.
  - **Per azione**: se le azioni dell'ultimo esercizio chiuso dell'analisi differiscono oltre il 2 % fra il suo dataset e quello del consuntivo (un frazionamento, un raggruppamento), i valori per azione non si confrontano e una nota lo dice. Si guarda lo stesso anno e lo stesso campo, prima le azioni medie diluite: dopo un frazionamento sono loro a essere ripresentate per gli anni a confronto. Un riacquisto fra un anno e l'altro non c'entra. Se nessun campo è confrontabile, i valori si mostrano.
  - **Con bilancio e quotazione in due valute** i dividendi per azione non si confrontano (sarebbe un terzo posto per i cambi: regola 13). Se l'analisi non dichiara il cambio (salvata prima della 13a) non si confrontano nemmeno driver e flussi: nessuna regola diceva in che valuta stessero.
  - **Driver e flussi si leggono nell'unità che l'analisi dichiara** (`result.units`), non in quella del suo dataset: è il consuntivo che si riscala; senza un'unità nota non si confrontano, e una nota lo dice.
  - **Si guardano otto analisi.** Prima si tengono le analisi finite coi valori il cui dataset è leggibile (è in `stored`), poi si prendono le otto più recenti.
  - **Un rendimento atteso si confronta solo sulla sua base**: se il dataset dell'analisi non ha il patrimonio tangibile (o l'attivo netto tangibile) del suo ultimo esercizio, il rendimento può essere sul patrimonio intero; non si confronta, e una nota lo dice.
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

`listTickerDatasets(userId, ticker): Promise<{ items: DatasetHistoryItem[]; stored: Map<string, StoredDataset> }>` in `store.ts`: una sola `findMany` del titolo, più recenti prima, con `_count: { analyses }`; ogni riga passa una volta da `parseStoredDataset`, che dà `readable` e, per le leggibili, la voce di `stored` (per id). `currency`, `units`, `coverageLabel` sono colonne e si leggono anche da una riga illeggibile. Su una riga illeggibile `updatedFrom` e `mergedFrom` sono `null`: non reclama nessuna parte, e le sue metà o la sua base restano teste se nessun altro le reclama; lei stessa può stare sotto un dataset leggibile che la reclama. Una riga leggibile col solo `researchJson` rotto ha `updatedFrom` nullo. Su un fuso `updatedFrom` è `null`: la route della fusione gli copia `research` dalla metà web (`app/api/datasets/route.ts:98`), ma è la metà web che aggiorna.

**Chi è parte.** Le metà di un fuso (`mergedFrom`) e la base di un aggiornamento (`updatedFrom`), **solo** se nessuna analisi le usa da sole (`analyses === 0`); altrimenti restano teste. La catena A→B→C (B aggiorna A, C aggiorna B) si appiattisce: C testa, B e A parti; se un'analisi usa B, C è una testa sola e B è la testa di un gruppo con A fra le parti. Lo stesso per la catena sotto la metà web di un fuso. Ogni dataset compare una volta sola: se due teste lo reclamano (l'incolla riusato da «Aggiorna dati», la base di un aggiornamento che era già metà di un fuso) sta sotto la più vecchia, e lì la catena dell'altra si ferma.

**Con chi si confronta** (`comparesWith`), nell'ordine: un dataset illeggibile con nessuno; un dataset con `updatedFrom` nell'elenco con quello, anche se è una parte (`null` se quello è illeggibile); la testa senza `updatedFrom`, o la base più vecchia della catena quando la testa è un aggiornamento, con la testa leggibile più recente fra quelle con `createdAt` precedente **al suo** (di chi si confronta, non della testa del suo gruppo), e `null` se non ce n'è; ogni altra parte (una metà di un fuso senza `updatedFrom`, la base in fondo alla catena sotto la sua metà web) con nessuno. Per un fuso si saltano le sue due metà e ogni dataset della catena `updatedFrom` della sua metà web, anche quando sono teste perché un'analisi le usa; se non resta nessuna testa leggibile più vecchia, `null`.

### 4.2 Il confronto (`lib/datasets/dataset-diff.ts`, puro)

```ts
/** `before` and `after` are both in the newer dataset's units. */
export type FigureChange = { fiscalYear: number; field: FinancialField; before: number | null; after: number | null; kind: "added" | "removed" | "changed" };
export type DatasetDiff =
  | { comparable: true; yearsAdded: number[]; yearsRemoved: number[]; changes: FigureChange[]; differentSource: boolean }
  | { comparable: false; reason: "currency" | "units" };

export function diffDatasets(older: StoredDataset, newer: StoredDataset): DatasetDiff;
```

Regole: valute diverse → `currency`; un'unità ignota → `units`; unità note e diverse → le cifre del vecchio si mostrano riscalate a quelle del nuovo (`rescale`, esportata dalla 16b). `yearsAdded` sono gli anni che ha solo il nuovo, `yearsRemoved` quelli che ha solo il vecchio. Un anno chiuso (`isClosedYear`) nel nuovo e non nel vecchio conta come anno aggiunto e le sue cifre non si confrontano: nel vecchio era una riga infra-annuale o parziale. Per ogni altro anno in entrambi, com'è, e per ogni chiave di `STATEMENT_FIELD_KIND` (così le righe aggiunte dalle spec 13a, 13b e 14 entrano da sole): vuota → piena `added`; piena → vuota `removed`; entrambe piene e `figuresDiffer(field, before, after)` vera → `changed`. `figuresDiffer(field: FinancialField, before: FigureSide, after: FigureSide): boolean`, con `FigureSide = { row: FiscalYearFinancials; factor: number; hasQuoteShares: boolean }`, si importa da `lib/datasets/update-dataset.ts` (16b): `row` è la riga com'è salvata, mai già riscalata (la precisione si conta sui decimali scritti); `factor` è `UNIT_SCALE[unità del vecchio] / UNIT_SCALE[unità del nuovo]` (`lib/report/units.ts`) per il vecchio e 1 per il nuovo; `hasQuoteShares` dice se l'anno è in `derivedYearsOf(warnings).sharesFromQuote` di quel dataset. La tolleranza non si riscrive qui. Si saltano: un campo calcolato in quell'anno in una delle due, e `sharesOutstanding` negli anni in cui viene dalla quotazione. Li dice `derivedYearsOf(warnings)` (`lib/datasets/derived-years.ts`, 07b), che legge gli anni dal `detail` per i tre `*_derived` e da `fiscalYear` per `shares_from_quote`. Passano a usarla `derivedYearsKept` (`merge-sources.ts:228`), che oggi divide il `detail` per conto suo, e `lib/datasets/update-dataset.ts` (16b), la cui funzione locale che legge gli anni dal `detail` si toglie; il comportamento non cambia, e `merge-datasets.test.ts` e `update-dataset.test.ts` restano verdi senza modifiche. `differentSource` è vero quando le due origini non sono uguali: `paste` contro `web`, e `merged` contro una delle due; fra due `merged` è falso.

`isClosedYear` nasce in un modulo suo, `lib/datasets/closed-year.ts` (puro), e la importano `dataset-diff.ts` e `assumptions-vs-actual.ts`:

```ts
/** A year the company has closed: its income statement has revenue or net income (a row with
 *  the balance sheet alone is an interim one). */
export function isClosedYear(row: Pick<FiscalYearFinancials, "revenue" | "netIncome">): boolean;
```

`GET /api/datasets/diff?older=<id>&newer=<id>` (`app/api/datasets/diff/route.ts`): 401; `older` e `newer` si validano con zod (`z.string().min(1)`), se uno manca o è vuoto 400, prima di ogni lettura; poi le due righe con `userId` nel `where` e lo stesso titolo, altrimenti 404; una illeggibile → 409; risponde `DatasetDiff`. Client: `fetchDatasetDiff(older, newer)` in `lib/dataset-client.ts`.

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
export type ActualNote = "restated" | "changed" | "flow_not_same_measure" | "through_the_cycle";
export type AssumedVsActual = Omit<Assumed, "fiscalYear"> & { fiscalYear: number; actual: number; deltaPct: number | null; notes: ActualNote[] };
export type SkipReason = "currency" | "units" | "two_currencies" | "shares_changed" | "derived" | "book_basis";
export type SkippedAssumption = { kind: AssumedKind; field: ActualField; fiscalYear: number; reason: SkipReason };

/** What an analysis assumed, year by year, for the years after the last one its own dataset closed. */
export function assumedFigures(result: DeepValueResult, own: FinancialDataset): Assumed[];
/** Whether the shares of one fiscal year differ by more than 2 % between two datasets: a split or a
 *  merger of shares. False when no field can be compared. */
export function sharesChanged(own: StoredDataset, latest: StoredDataset, fiscalYear: number): boolean;
/** The assumed figures whose year a later dataset has since reported as a closed year. `later`: every
 *  readable dataset newer than `own`, newest first. */
export function compareWithActual(
  assumed: Assumed[],
  result: Pick<DeepValueResult, "currency" | "units" | "fx">,
  own: StoredDataset, later: StoredDataset[]
): { rows: AssumedVsActual[]; skipped: SkippedAssumption[] };
```

`assumedFigures`, con `last` = l'ultimo esercizio **chiuso** (`isClosedYear`, § 4.2) del dataset dell'analisi; se nessuno è chiuso, nessuna ipotesi:

| Da dove | Quando | Campo del consuntivo |
|---|---|---|
| il ponte del metodo principale e di quello di controllo (`driverValue`, per scenario dove c'è) | `driverYear` intero e `> last`, e la famiglia del metodo (`methodFamily`) è `evebitda` → `ebitda`; `pe` → `netIncome`; `evrab` → `regulatedAssetBase` | come a sinistra |
| `dividends.path` (un anno per riga, tre scenari) | ogni anno `> last` | `dividendsPerShare` (`perShare`) |
| `dcf` (`firstYear + i`, `flows[i]` dei tre scenari) | ogni anno `> last` | `freeCashFlow`, con la nota `flow_not_same_measure` |
| `leverBasis.roe`, su `run.profile` `financial` o `real_estate`; nessuna riga se `roe` è nullo | una sola ipotesi con `fiscalYear: null`, `bear` e `bull` nulli | `rote` (finanziario) o `ffoReturn` = `fundsFromOperations / netTangibleAssets × 100` (immobiliare), con la nota `through_the_cycle`. `ffoReturn` si calcola solo con i due campi non nulli e `netTangibleAssets > 0` (la stessa condizione di `propertyBookYears`, 14); altrimenti il dataset non ha la cifra |

`compareWithActual` espande `fiscalYear: null` negli esercizi dopo `last` chiusi in almeno un dataset di `later`; di ogni ipotesi tiene solo gli anni chiusi in almeno uno (`isClosedYear`: gli altri non sono ancora usciti, e non sono un salto). Per ciascun anno e ciascuna cifra il **dataset scelto** è il primo di `later` (dal più nuovo), nella stessa valuta di `own`, che ha quell'anno chiuso e quella cifra **pubblicata**, cioè non nulla e non calcolata dal codice per quell'anno (`derivedYearsOf` sui suoi avvisi; per `ffoReturn` i due campi, che sono sempre pubblicati); la sua è la cifra del consuntivo. Se nessun dataset, in nessuna valuta, ha quell'anno chiuso con quella cifra, pubblicata o calcolata, nessuna riga e nessun salto. Unità e azioni si controllano sul dataset scelto, che dopo i primi due motivi c'è sempre. Per ciascuna ipotesi vale il primo motivo di salto, in quest'ordine; due salti con lo stesso campo, anno e motivo (metodo principale e di controllo sullo stesso driver) sono uno solo:

1. `derived`: quell'anno è chiuso e la cifra c'è, ma in ogni dataset di `later` che la ha, in qualunque valuta, è calcolata dal codice. `ffoReturn` mai: è un rapporto fra due cifre pubblicate.
2. `currency`: la cifra è pubblicata solo in dataset di `later` in una valuta diversa da quella di `own`; vale per ogni ipotesi.
3. `two_currencies`: per i dividendi, se `!sameCurrency(result.currency, own.dataset.meta.reportingCurrency)` (la stessa valuta del dataset scelto) o c'è `result.fx` (13a); per driver e flussi, se le due valute sono diverse e `result.fx` manca (un'analisi salvata prima della 13a). Il rendimento è una percentuale e non si salta.
4. `units`: per driver e flussi, se manca `result.units` o l'unità del dataset scelto.
5. `shares_changed`: per un valore per azione, se `sharesChanged(own, <dataset scelto>, last)`. È una funzione esportata: vera se le azioni della riga `fiscalYear` di `own` e della riga dello stesso anno dell'altro dataset differiscono oltre il 2 %, sullo stesso campo: `sharesDiluted` se c'è da tutte e due le parti, altrimenti `sharesOutstanding`, che non si usa se per quell'anno una delle due l'ha presa dalla quotazione (`derivedYearsOf(…).sharesFromQuote`). Le due cifre si portano prima alla stessa unità (`UNIT_SCALE`, `lib/report/units.ts`). Se nessun campo è confrontabile, o manca un'unità, è falsa e non si salta.
6. `book_basis`, solo per `return`: la riga `last` di `own` non ha la cifra su cui il rendimento poggia (`tangibleBookValue` sul finanziario, `netTangibleAssets` sull'immobiliare): il rendimento atteso può essere sul patrimonio intero, e non si mette accanto a uno sul tangibile.

Per driver e flussi `actual` è la cifra del dataset scelto riscalata a `result.units`, l'unità in cui il modello li ha scritti (`components/report/types.ts`, `ValuationUnits`); valori per azione e percentuali non si riscalano. `deltaPct = (actual − base) / |base|`, `null` con `base` zero. Le note `restated` e `changed`: uno dei dataset di mezzo (quelli di `later` più vecchi del dataset scelto) **della stessa origine del dataset scelto** (per un fuso solo un altro fuso, mai le sue due metà), nella stessa valuta e **con quell'anno chiuso** (`isClosedYear`), dava per quell'anno e quel campo una cifra pubblicata (non calcolata dal codice) diversa per `figuresDiffer` (§ 4.2), con la riga del dataset di mezzo come `before` e quella del dataset scelto come `after`; per `ffoReturn` basta che differisca uno dei suoi due campi. Se a uno dei due manca l'unità, il fattore è 1 per i valori per azione e i rapporti, che non si riscalano, e per ogni altro campo la nota non c'è. È `restated` se quel dataset sta nella catena `research.updatedFrom` del dataset scelto, che è un `web`; `changed` in ogni altro caso. Una riga ne porta al più una: `restated` prevale.

### 4.4 Il caricatore e la pagina

- `lib/stocks/stock-page-data.ts`: `StockPageData` guadagna `datasetHistory: DatasetHistoryGroup[]` e `assumptionChecks: { analysisId: string; rows: AssumedVsActual[]; skipped: SkippedAssumption[] }[]`. Il caricatore, sul server, legge i dataset una volta sola, con `listTickerDatasets`; dal primo leggibile vengono anche `dataset` e `hasUnreadableNewer` (`latestReadableDataset` della 07b non ha più lettori e si toglie). Prima si tengono le analisi finite coi valori il cui dataset è leggibile (è in `stored`), poi si prendono le otto più recenti. Per ciascuna, `own = stored.get(datasetId)`, `later` = tutti i leggibili con `createdAt` successivo a quello di `own`, dal più nuovo, usati o no da un'analisi, e `compareWithActual`. Anche il dataset della scheda dei dividendi (07b2 § 4.3) si prende da `stored`. Solo i risultati attraversano il confine. Un'analisi senza righe e senza salti non compare nell'elenco.
- `components/stock/dataset-history.tsx` (nel posto lasciato dalla 07b, in fondo): per ogni gruppo una riga (data, origine (`datasetOriginPaste`, `datasetOriginWeb`, `datasetOriginMerged`, come `dataset-line.tsx` della 07b), periodo, «usato da N analisi», anche con zero, «non leggibile» dove una riga non si legge), con le sue parti sotto, rientrate; accanto a ogni voce con `comparesWith`, testa o parte, il pulsante «Che cosa è cambiato»: alla prima apertura chiama `fetchDatasetDiff(comparesWith, id)` e mostra gli anni aggiunti (`datasetYearsAdded`), gli anni non più coperti (`datasetYearsRemoved`) e una tabella (`.rtable`) anno (`dividendChartYear`, c'è già), voce (`datasetFigureColumn`), prima (`datasetBeforeColumn`), dopo (`datasetAfterColumn`), che cosa è successo (`datasetOutcomeColumn`): la parola sta sulla riga, non in testa. `added` → `datasetFigureAdded`; `removed` → `datasetFigureRemoved`; `changed` → `datasetRestated` quando `comparesWith` è l'`updatedFrom` della voce, altrimenti `datasetFigureChanged`, e nessuna parola se `differentSource`, dove in testa alla tabella c'è la frase della fonte (`datasetMergedSource` se una delle due origini è `merged`, altrimenti `datasetDifferentSource`). Una cella vuota è «—». «Nessuna cifra cambiata» compare solo con `yearsAdded`, `yearsRemoved` e `changes` tutti vuoti. Durante la richiesta il pulsante è disabilitato e la riga mostra `loadingState` (c'è già). Su un errore si legge `datasetDiffFailed`, mai il testo della route, e riaprire la riga rifà la richiesta. Un esito riuscito si tiene e non si richiede.
- `components/stock/assumptions-check.tsx`: dentro `analyses-timeline.tsx`, sotto la riga dell'analisi che ha un controllo: «Ipotesi contro consuntivo», una tabella anno (`dividendChartYear`), voce (`datasetFigureColumn`; nella cella l'etichetta del campo, per `ffoReturn` la chiave `actualFfoReturn`), ribassista, base, rialzista (`bearLabel`, `baseLabel`, `bullLabel`, ci sono già), pubblicato (`actualColumn`), scarto (`assumedGapColumn`); sotto, le note e i salti in parole (`restated` → `datasetRestated`, `changed` → `datasetFigureChanged`, accanto alla cifra pubblicata). Un caso che manca (ribassista e rialzista del metodo di controllo e del rendimento) è «—».
- Le etichette: `components/report/dataset-tables.tsx` esporta `FIELD_LABEL_KEY`, `PER_SHARE` e `RATIOS`, e le due tabelle nuove li leggono: nessun secondo elenco di etichette.
- Formati: nello storico, valori per azione (`PER_SHARE`) con `priceDigits`; rapporti (`RATIOS`) in percentuale con due decimali, come nelle tabelle del dataset; numeri di azioni con la sola unità, senza valuta; ogni altro campo con valuta e unità del dataset più recente dei due; nelle ipotesi, importi con l'unità dell'analisi (`readSavedResult(a.resultJson)?.units`: assunto e pubblicato arrivano già lì) e percentuali con una cifra decimale; per azione con `priceDigits`; scarto con una cifra decimale e il segno.

Chiavi nuove (EN / IT): `stockSectionDataHistory` «Data history» / «Storico dei dati»; `datasetUsedBy` «used by {n} analyses» / «usato da {n} analisi»; `datasetUsedByOne` «used by 1 analysis» / «usato da 1 analisi», scelta con `analyses === 1` (come `savedAnalysisSingular` in `portfolio-list.tsx`; lo zero usa la forma plurale); `datasetUnreadable` «not readable» / «non leggibile»; `datasetWhatChanged` «What changed» / «Che cosa è cambiato»; `datasetNoChange` «No figure changed» / «Nessuna cifra cambiata»; `datasetYearsAdded` «Years added: {years}» / «Anni aggiunti: {years}»; `datasetYearsRemoved` «Years no longer covered: {years}» / «Anni non più coperti: {years}»; `datasetFigureAdded` «added» / «aggiunta»; `datasetFigureRemoved` «no longer there» / «non più presente»; `datasetFigureChanged` «changed» / «cambiata»; `datasetDiffFailed` «The comparison could not be loaded: try again.» / «Il confronto non si è caricato: riprova.»; `datasetDifferentSource` «Different sources: a paste and a web research collect on different bases.» / «Fonti diverse: un incolla e una ricerca web raccolgono su basi diverse.»; `datasetMergedSource` «Different sources: one of the two joins a paste and a web research.» / «Fonti diverse: uno dei due unisce un incolla e una ricerca web.»; `actualFfoReturn` «FFO return on net tangible assets» / «Rendimento dell'FFO sull'attivo netto tangibile»; `datasetRestated` «restated» / «riesposta»; `datasetNotComparable` «Not compared: the two datasets are in different currencies or units.» / «Non confrontati: i due dataset hanno valute o unità diverse.»; `assumedVsActualTitle` «Assumptions against what was published» / «Ipotesi contro consuntivo»; `datasetFigureColumn` «Figure» / «Voce»; `datasetBeforeColumn` «Before» / «Prima»; `datasetAfterColumn` «After» / «Dopo»; `datasetOutcomeColumn` «What happened» / «Che cosa è successo»; `actualColumn` «Published» / «Pubblicato»; `assumedGapColumn` «Gap to base» / «Scarto dalla base»; `noteFlowNotSame` «The valuation's cash flow and the company's free cash flow are not the same measure: read the gap as an indication.» / «Il flusso della valutazione e il flusso di cassa libero della società non sono la stessa misura: lo scarto è un'indicazione.»; `noteThroughTheCycle` «Expected through the cycle, not for this year.» / «Atteso lungo il ciclo, non per quest'anno.»; `skippedSharesChanged` «{figure} {year}: not compared, the share count has changed since (a split or a merger of shares).» / «{figure} {year}: non confrontato, il numero di azioni è cambiato nel frattempo (un frazionamento o un raggruppamento).»; `skippedTwoCurrencies` «{figure} {year}: not compared, the statements and the share are in two currencies.» / «{figure} {year}: non confrontato, bilancio e azione sono in due valute.»; `skippedDerived` «{figure} {year}: not compared, the company did not publish this figure (the app computed it).» / «{figure} {year}: non confrontato, la società non ha pubblicato questa cifra (l'ha calcolata l'app).»; `skippedCurrency` «{figure} {year}: not compared, the published figure is in another currency.» / «{figure} {year}: non confrontato, la cifra pubblicata è in un'altra valuta.»; `skippedUnits` «{figure} {year}: not compared, the unit of the figures is not known.» / «{figure} {year}: non confrontato, l'unità delle cifre non è nota.»; `skippedBookBasis` «{figure} {year}: not compared, the expected return may be on the whole book, the published one is on the tangible book.» / «{figure} {year}: non confrontato, il rendimento atteso può essere sul patrimonio intero, quello pubblicato è sul tangibile.». In ogni frase `skipped*`, `{figure}` è la stessa etichetta della colonna «voce» della tabella.

### 4.5 Il seed e l'e2e

`scripts/seed-e2e.ts`: un titolo nuovo `STOR` (utente A): un dataset `web` del 2025 (esercizi 2022–2024), un'analisi finita su quello (metodo principale DCF con `firstYear` 2025 e cinque flussi per ciascuno dei tre scenari, 2025–2029: sotto i cinque `sanitizeDcf` toglie l'intero blocco `dcf`; controllo EV/EBITDA con `driverYear` 2025: il ponte di controllo porta il solo caso base, quindi ribassista e rialzista di quella riga sono «—»; sentiero dei dividendi 2025–2027), poi un dataset `web` più recente con `research.updatedFrom` = l'id del primo (esercizi 2022–2025: 2022 e 2023 uguali alla base, come li lascia `updateDataset`; i ricavi 2024 riesposti del +5 %, con l'avviso `{ code: "value_restated", severity: "warn", fiscalYear: 2024, detail: "revenue: 2000 → 2100" }`; il 2025 pubblicato con EBITDA, flusso di cassa e DPS). Dataset, analisi (`currency`, `priceCurrency`, `units: "millions"`) e quotazione sono tutti in USD e in milioni, con le stesse azioni nei due dataset. Il simbolo (`TICKERS`), gli id dei due dataset e dell'analisi (`IDS`) e la quotazione finta (`QUOTE_STUBS`: 40, USD) stanno in `e2e/support/fixtures.ts`: senza la quotazione finta `/api/quote` e `/api/history` rispondono 400 e la fotografia esce senza prezzo né verdetto. `e2e/pages.spec.ts`: su `/stocks/STOR` due righe nello storico, «Che cosa è cambiato» con l'anno aggiunto e la riga dei ricavi 2024 («restated»), e sotto l'analisi tre righe di ipotesi (EBITDA, flusso, DPS del 2025) coi valori del seed.

I valori del seed (milioni di USD, azioni in milioni):

| Che cosa | Valori |
|---|---|
| Date | primo dataset `2025-04-10T09:00:00Z`, analisi `2025-04-10T10:00:00Z`, secondo dataset `2026-04-10T09:00:00Z`: la striscia dei tre titoli recenti della home non cambia |
| Nei due dataset, ogni anno | azioni 80 (`sharesDiluted` e `sharesOutstanding`), debito lordo 627, cassa 200, debito netto 427, minoranze 0 |
| Ricavi 2022 / 2023 / 2024 | 1.800 / 1.900 / 2.000 nel primo; nel secondo il 2024 è 2.100 e il 2025 è 2.200 |
| Le righe seguenti, 2022 / 2023 / 2024 / 2025 | il primo dataset ha i soli primi tre anni; nel secondo quei tre anni sono uguali |
| EBITDA; ammortamenti; EBIT | 400 / 430 / 460 / 480; 110 / 115 / 120 / 125; 290 / 315 / 340 / 355 |
| Utile netto; EPS | 168 / 184 / 200 / 208; 2,10 / 2,30 / 2,50 / 2,60 |
| Flusso operativo; investimenti; flusso di cassa libero | 315 / 330 / 350 / 365; −110 / −115 / −120 / −125; 205 / 215 / 230 / 240 |
| DPS | 0,85 / 0,90 / 0,95 / 1,05 |
| Patrimonio netto | 1.000 / 1.110 / 1.240 / 1.360 |
| Ogni altro campo di `financials` | `null` |
| Multipli: capitalizzazione; valore d'impresa | 3.200 / 3.200 / 3.200 / 3.280; 3.627 / 3.627 / 3.627 / 3.707 |
| Multipli: EV/EBITDA; P/E; P/B | 9,07 / 8,43 / 7,88 / 7,72; 19,05 / 17,39 / 16,00 / 15,77; 3,20 / 2,88 / 2,58 / 2,41; gli altri campi `null` |
| Oggi, sul secondo dataset col prezzo a 40 | EV/EBITDA 7,6, P/E 15,4, P/B 2,35: i tre marcatori della 07b2 ci sono |
| Stime del primo dataset, 2025 / 2026 | ricavi 2.100 / 2.200, EBITDA 500 / 520, utile netto 212 / 224, EPS 2,65 / 2,80, EBIT `null` |
| Stime del secondo, 2026 / 2027 | ricavi 2.300 / 2.400, EBITDA 500 / 520, utile netto 216 / 228, EPS 2,70 / 2,85, EBIT `null` |
| `meta` | USD, `millions`, `latestPeriodLabel` «FY2024» e «FY2025» (lo stesso in `coverageLabel`), `fiscalYearEnd` «December», nessun profilo (vale `operating`); nessun peer |
| Fonti e avvisi | ogni riga cita una relazione annuale inventata su `ir.stor.example`, `web` e verificata; nessun avviso nel primo dataset, il solo `value_restated` nel secondo |
| DCF (FCFF, `firstYear` 2025), base | flussi 250 / 260 / 270 / 280 / 290, tasso 8, crescita 2, valore d'impresa 4.427 |
| DCF, ribassista | flussi 220 / 225 / 230 / 235 / 240, tasso 9, crescita 1,5, valore d'impresa 3.002 |
| DCF, rialzista | flussi 280 / 295 / 310 / 325 / 340, tasso 7,5, crescita 2,5, valore d'impresa 6.100 |
| Valori intrinseci (ribassista / base / rialzista) | 32,19 / 50,00 / 70,91; margine 15 %, prezzi d'acquisto 27,36 / 42,50 / 60,28 |
| `priceAtAnalysis` | 41: con la quotazione a 40 nessun motivo della 19a scatta |
| Controllo EV/EBITDA | driver 500 del 2025, multiplo 8,5, 47,79 per azione |
| DPS (ribassista / base / rialzista) | 2025: 0,90 / 1,00 / 1,10; 2026: 0,93 / 1,05 / 1,18; 2027: 0,96 / 1,10 / 1,26; `lastDps` 0,95 |
| Pubblicato 2025 (secondo dataset) | EBITDA 480 (−4,0 %), flusso di cassa libero 240 (−4,0 %), DPS 1,05 (+5,0 %); nessuno calcolato dal codice (nessun avviso `*_derived`) |

L'analisi non ha `run` né lenti, e `STOR` non ha voci in watchlist o in portafoglio: i conteggi dei badge di affidabilità in `e2e/pages.spec.ts` non cambiano.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: tutto è lettura a schermo; niente di un'analisi vecchia entra in un prompt (la regola 9 lo vieta, e questa spec non tocca un builder).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: è la verifica più lenta e più onesta: ciò che il modello ha assunto, contro ciò che la società ha poi pubblicato. Nessun modello la legge né la commenta.
- **Valute** (regola 13): niente conversioni; dove le valute non coincidono non si confronta e lo si dice (`datasetNotComparable` fra due dataset, `skipped` accanto all'analisi).
- **Mai un elenco di campi a mano**: il confronto cicla su `STATEMENT_FIELD_KIND`, che `satisfies Record<FinancialField, …>` tiene completo.
- **`driverYear` non è garantito intero** (`sanitizeBridgeCore`, `lib/report/parse-deep-value-json.ts:131`): un anno non intero si salta.
- **Una riga illeggibile non si nasconde**: «i dataset sono lo storico» vale anche per lei; non entra in nessun confronto.
- **Una sola lettura di tutti i dataset del titolo**, ogni riga analizzata una volta; nessuna lettura per id. Servono tutti: per dire se una riga si legge va analizzata intera, e le note «riesposta» e «cambiata» guardano anche i dataset che nessuna analisi usa.
- **Nessun DDL**: le parentele stanno in `researchJson` (`updatedFrom`) e in `dataJson` (`datasetMeta.pasteDatasetId`, `webDatasetId`).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/dataset-diff.test.ts` | anno aggiunto; anno presente solo nel vecchio → `yearsRemoved`; 2025 col solo stato patrimoniale nel vecchio, chiuso nel nuovo → `yearsAdded: [2025]`, nessun `changed` sul 2025; cifra aggiunta, tolta, cambiata del 2 %; cambiata dello 0,5 % ignorata; minoranze 3 miliardi in una riga tutta di interi → 3.420 milioni, e 3,42 → 3 miliardi col nuovo tutto di interi → nessun `changed`; `capex` −500 → 500 nessun `changed`, −500 → 600 sì, con le due cifre col loro segno; DPS da 0 a 0,10 → `changed` senza dividere per zero; EBITDA calcolato in una delle due ignorato; azioni dalla quotazione ignorate, con l'avviso vero (`fiscalYear` 2024, `detail` «Yahoo Finance, 2026-12-01»); migliaia contro milioni riscalate, con `before` in milioni; valute diverse → non confrontabile; `paste` contro `web` e `merged` contro `web` → `differentSource`; `merged` contro `merged` → no; una riga della 13b (attivi ponderati) entra senza toccare il modulo | un elenco di campi scritto a mano; confrontare le cifre di un anno chiuso solo nel nuovo; una soglia dell'1 % scritta qui al posto di `figuresDiffer`; passarle la riga già riscalata |
| Puro | `__tests__/dataset-history.test.ts` | un fuso porta sotto di sé le sue due metà; un aggiornamento la sua base, salvo che un'analisi la usi; la catena A→B→C sotto C, coi confronti C con B, B con A, A col gruppo precedente; la stessa con B usato da un'analisi: due gruppi, e C si confronta con B; le metà di un fuso senza `updatedFrom` non hanno `comparesWith`; M0 = P + A, poi B aggiorna A, poi M1 = P + B (`updatedFrom` nullo sui due fusi): M1 porta sotto di sé il solo B, M0 porta P e A, M1 si confronta con M0 e B con A; W usato da un'analisi, poi P, poi M = P + W: `comparesWith` di M è `null`; A usato da un'analisi, poi P, B che aggiorna A, M = P + B: M non si confronta con A, B sì; A web, P incolla, C aggiorna A, nessuna analisi: C si confronta con A, A con nessuno (P è più recente), P con nessuno; una riga illeggibile mai confrontata; un fuso illeggibile e le sue due metà → tre teste; l'ordine | confrontare solo le teste; mettere un dataset conteso sotto la testa più recente; prendere il gruppo precedente senza saltare metà e catena di un fuso; cercare nel gruppo che segue nell'elenco senza guardare la data |
| Puro | `__tests__/assumptions-vs-actual.test.ts` | driver EV/EBITDA del 2025 su dataset fino al 2024 → una riga; lo stesso driver con `driverYear` 2024 → niente; P/B di una banca → niente driver, una riga `return` con la nota per ogni anno chiuso dopo `last`; `roe` nullo → nessuna; banca senza `tangibleBookValue` nella riga `last` → `skipped: book_basis`, e lo stesso per un'immobiliare senza `netTangibleAssets`; immobiliare: `ffoReturn` dai due campi pubblicati, mai `derived`; attivo netto tangibile zero o negativo → nessuna riga; ogni fixture con un DCF ha almeno cinque flussi per scenario, come li lascia passare `sanitizeDcf`; DPS 2025–2027 col solo 2025 pubblicato → una riga; anno col solo stato patrimoniale → non chiuso; dataset dell'analisi 2022–2024 più una riga 2025 col solo stato patrimoniale → l'ipotesi sul 2025 resta; EBITDA calcolato nell'unico dataset che lo ha → `skipped: derived`; EBITDA pubblicato in una ricerca e calcolato nella successiva → la riga resta, col pubblicato; EBITDA calcolato nella valuta di `own` e pubblicato solo in un'altra → `skipped: currency`; azioni diluite del 2024 cambiate del 50 % fra i due dataset → `skipped: shares_changed`; un riacquisto fra il 2024 e il 2025, col 2024 uguale nei due → nessun salto; un conteggio del 2024 preso dalla quotazione non si confronta; analisi in miliardi su dataset in milioni → `actual` in miliardi; `result.units` assente → `skipped: units` per driver e flussi, non per i DPS; `result.fx` → DPS in `skipped: two_currencies`, driver confrontato; valute diverse senza `fx` → anche driver e flussi; la cifra solo in un dataset in un'altra valuta → `skipped: currency`; web col 2025 chiuso, poi un incolla fino al 2024 → la riga resta; poi un incolla col solo conto economico 2025 → la riga del flusso resta; poi un incolla in un'altra valuta → nessun salto; metodo principale e di controllo sullo stesso driver, senza `result.units` → un salto solo per quel campo; un dataset di mezzo che nessuna analisi usa, base dell'aggiornamento scelto, con un'altra cifra → nota `restated`; lo stesso fra due ricerche intere → nota `changed`; una differenza che sta nell'arrotondamento → nessuna nota; `ffoReturn` con l'FFO del dataset di mezzo diverso → nota; il dataset scelto è un fuso, con le sue due metà di mezzo, una con un'altra cifra → nessuna nota; un dataset di mezzo con l'anno in una riga col solo stato patrimoniale → nessuna nota; `sharesChanged` falsa quando nessun campo è confrontabile | contare come pubblicato un anno presente ma non chiuso; riscalare all'unità del dataset dell'analisi; leggere il solo dataset più recente; scegliere il più recente che ha la cifra, anche calcolata; togliere il confronto sull'origine |
| Route | `__tests__/datasets-diff-route.test.ts` | 401; senza `newer` → 400 e nessuna lettura del database; un id altrui → 404; titoli diversi → 404; illeggibile → 409 | togliere `userId` dal `where` |
| Server | `__tests__/stock-page-data.test.ts` | lo storico e i controlli nel risultato; nessun dataset attraversa il confine oltre a quelli della 07b e della 07b2; al più otto analisi; nove analisi, la più recente col dataset illeggibile → le otto seguenti sono tutte controllate; una sola `findMany` sui dataset; un dataset non usato da alcuna analisi arriva a `later`; una riga `merged` col `researchJson` copiato dalla metà web (`updatedFrom` = A) ha `updatedFrom` nullo in `datasetHistory`, e si confronta col fuso precedente, non con A | leggere i soli dataset delle analisi; leggere `updatedFrom` anche da un fuso; prendere le otto più recenti prima di guardare se il dataset si legge |
| Componente | `__tests__/dataset-history.test.tsx`, `assumptions-check.test.tsx` | il confronto si chiede solo all'apertura; una riga per ciascun tipo (aggiunta, tolta, cambiata), con la sua parola; «riesposta» contro la base che la voce aggiorna, «cambiata» fra due ricerche intere, nessuna parola con `differentSource`; solo anni tolti → la riga degli anni, non «Nessuna cifra cambiata»; un errore, poi una riapertura che riesce; la seconda apertura dopo un successo non richiama; una sola analisi → «used by 1 analysis»; le note e i salti in parole; EBITDA 2025 confrontato e DPS 2025 saltato: la frase del salto nomina il dividendo | chiedere tutti i confronti al montaggio; scrivere «riesposta» ogni volta che `differentSource` è falso |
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

- `doc/guide/dataset.md`: «The dataset history» (i dataset non si cancellano; come si raggruppano; le regole del confronto, con `figuresDiffer` del § 5.3 a dire se una cifra è cambiata; che cosa vuol dire pubblicato); `doc/guide/analisi-salvate.md`: le due sezioni della pagina del titolo e che cosa si mette accanto al consuntivo, coi limiti (il flusso del DCF, il rendimento lungo il ciclo).
- `doc/guide/collaudo.md` § 4: `STOR` nell'elenco del seed; § 6: la sesta misura di qualità si legge qui.
- `CLAUDE.md`: da § Not yet present si toglie «No cleanup of `FinancialDataset` rows…» (D-224: è una regola, scritta in `dataset.md`; −191 caratteri); in «Current Features» una riga «Data history» (nome, domanda, rimando: al più 200 caratteri); «Last Updated» riscritta a parità di lunghezza; saldo atteso circa zero.
- `AGENTS.md`: `GET /api/datasets/diff` nell'elenco degli endpoint; `listTickerDatasets` (`store.ts`) e `fetchDatasetDiff` (`dataset-client.ts`) sulla riga `dataset`; i quattro moduli nuovi (`dataset-history.ts`, `dataset-diff.ts`, `closed-year.ts`, `assumptions-vs-actual.ts`) sulle righe dei loro gruppi; nessuna riga in più.
- `Draft Release Temp.md`: una voce.
- Indice: C-43 si rilegge contro il codice; riga B3.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Un commento dell'AI sullo scarto fra ipotesi e consuntivo | chiuso per scelta (D-250: senza AI) |
| Il confronto fra due dataset a scelta | chiuso per scelta (§ 3): ogni voce ha il suo solo confronto, con la base che aggiorna o col gruppo precedente |
| Correggere i valori per azione dopo un frazionamento | limite dichiarato in `dataset.md`: si saltano, con la nota |
| Cancellare un dataset | chiuso per regola (T-247) |

---

`/implementa doc/evoluzioni/20-storico-dati.md` · Opus 5.6 · medium · L · quattro moduli puri (elenco, confronto, anno chiuso, ipotesi contro consuntivo), una route, due sezioni sulla pagina del titolo e un titolo di seed con due dataset.
