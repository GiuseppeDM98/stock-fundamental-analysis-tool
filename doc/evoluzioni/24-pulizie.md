# 24 — Le pulizie: quattro colonne morte, la scheda dei dividendi dal vivo, la cache delle quotazioni

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 14 rilievi, nessuna decisione.
> **Dipende da**: 07b unita (nessun ripiego sulle analisi senza dataset), 07b2 unita (`hasDividendOutlook` sta già in `components/report/dividend-outlook.tsx`), 23d unita (l'ultimo lettore delle quotazioni a gruppi), 15 unita (le due colonne del thinking non più lette), 12b unita (il pannello dal vivo monta già le lenti e legge il dataset). **La usano**: 25 (applica in produzione la migrazione che questa scrive), 08b2.

Quattro cose piccole che la serie ha lasciato indietro, e che svuotano l'elenco «Not yet present» (D-224).

## 1. Il problema oggi

1. **`Analysis.groundingJson` non è più scritta da nessuno** (in `app` e `lib`: nessuno scrittore; solo `scripts/seed-e2e.ts:921`) ed è ancora letta: `readAnalysisExtract` e `readAnalysisGrounding` (`lib/datasets/store.ts:125-148`) ripiegano su di lei quando il dataset manca o non si legge (`parseStoredExtract`, `lib/grounding/schema.ts:180`); la guardia della route delle lenti (`app/api/ai/deep-value/verify/route.ts:225`, :258); `LensRow.groundingJson` (`lib/analyses-store.ts:369`, :398). La produzione è vuota dal 2026-10-29 (D-98).
2. **`WatchlistItem.mosPercent`** è una colonna che niente legge dal 2026-12-25 (`prisma/schema.prisma:213`, `@default(0.20)`); `POST` e `PATCH` della watchlist la rimandano nella riga intera.
3. **`User.aiThinkingEnabled` e `Analysis.aiThinking`** restano nello schema dalla 15, non più lette né scritte (T-257).
4. **La scheda dei dividendi sta sulla pagina salvata (`components/analysis-detail-body.tsx:244-254`) e sulla pagina del titolo (07b2), non sul pannello dal vivo**; chi finisce un'analisi su `/analyze` non la vede finché non apre la pagina. Su una corsa riaperta con `?resume=` manca anche la scheda dei controlli: è dietro `runInputs?.dataset`, che lì è `null` (`components/deep-value-panel.tsx:160`, `:448`).
5. **La route delle quotazioni non ha cache, autenticazione né validazione** (`app/api/quote/[ticker]/route.ts`): ogni pagina la chiama per ogni titolo, a ogni apertura (sei chiamanti nel client più il digest via HTTP, `lib/watchlist-analysis.ts:18`). `createTtlMap` (`lib/cache/ttl-map.ts:12`) è pronto e lo usa solo lo storico del prezzo (`lib/price-history.ts:12`). È la priorità 1 di `CLAUDE.md § Next Priorities`.
6. **In produzione gira ancora il codice di `main`**, che legge `mosPercent` e `groundingJson` (`main:app/api/watchlist/route.ts:42`, `:76`; `main:lib/analyses-store.ts:268`): le colonne non si possono togliere lì prima della promozione (D-159).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| P1 | Nel codice, nei test e nel seed non resta `groundingJson`, né `WatchlistItem.mosPercent`, né `aiThinking`, né `aiThinkingEnabled` | `git grep -n -e groundingJson -e aiThinking -- app lib components types scripts __tests__ e2e` vuoto (`aiThinking` copre anche `aiThinkingEnabled`); `git grep -n "mosPercent" -- app/api/watchlist lib/watchlist-analysis.ts prisma/schema.prisma` senza la colonna della watchlist |
| P2 | Un'analisi senza dataset resta leggibile e senza lenti, come oggi; non ripiega più su niente | `__tests__/verify-route.test.ts`; e2e |
| P3 | La migrazione toglie le quattro colonne con `ALTER TABLE … DROP COLUMN` e non ricostruisce nessuna tabella; in locale e in e2e si applica subito, in produzione no | il file della migrazione; la prova di § 7 |
| P4 | A corsa finita il pannello di `/analyze` mostra la scheda dei dividendi, fra la scheda dei controlli e le lenti, anche su una corsa riaperta con `?resume=`, dove ci sono tutte e tre; non su un esito «non so valutarla», né con un JSON incompleto o una riga non riletta | componente; e2e (`?resume=` su un'analisi finita) |
| P5 | Il corpo della richiesta che avvia una corsa non porta niente della posizione | `__tests__/deep-value-panel.test.tsx` |
| P6 | Una quotazione chiesta due volte in un minuto fa una chiamata sola a Yahoo; due richieste insieme ne fanno una; un errore non si tiene; un simbolo non valido è 400 senza chiamare Yahoo | `__tests__/quote-route.test.ts`, `__tests__/quote-cache.test.ts` |
| P7 | Il prezzo salvato con un'analisi e la fotografia serale leggono sempre una quotazione fresca | i test delle due route |
| P8 | `CLAUDE.md § Not yet present` è vuota | la sezione |

## 3. Decisioni

- **Dell'owner**: D-272 (via il ramo che legge le analisi senza dataset e la colonna `groundingJson`; via `mosPercent` della watchlist; la scheda dei dividendi anche sul pannello dal vivo), D-224 (l'elenco finisce vuoto), D-159 (una sola promozione a fine serie), D-98.
- **Adottate, ribaltabili**: T-243 (la cache delle quotazioni entra qui), T-257 (le due colonne del thinking si tolgono con questa migrazione).
- **Adottate qui, ribaltabili** (T-274):
  - **«Il ramo che legge le analisi senza dataset» è il ripiego su `groundingJson`**, non il caso «analisi senza dataset»: quello resta (`Analysis.datasetId` è facoltativo, cancellare un dataset non si può ma una riga vecchia può non averlo) e continua a dire «le lenti hanno bisogno del dataset».
  - **La migrazione è scritta a mano come quattro `DROP COLUMN`**: una ricostruzione, applicata in produzione dopo le migrazioni delle spec seguenti (la 08b1 aggiunge colonne a `User`), cancellerebbe quelle colonne coi loro valori, senza un errore.
  - **La scheda dal vivo usa il prezzo della corsa** (`priceAtAnalysis`), come le altre schede del pannello, nella valuta della quotazione salvata con la riga (`priceCurrency`; ignota resta ignota, mai quella del report), e **mostra il rendimento sul costo** che la scheda ha già (il dividendo per azione sul costo medio; quello sugli incassati di D-287, della 22, è un'altra cifra e qui non compare): i lotti si leggono dopo la fine della corsa, mai prima.
  - **La cache dura 60 secondi**, tiene solo i successi, unisce le richieste in volo. Restano fuori, sempre freschi: il prezzo che una corsa salva, la quotazione della lente cieca, la fotografia serale. Il consulente («Domande libere» e il percorso guidato) passa dalla cache: chiede una quotazione per ogni titolo, ed è la raffica più grossa. Ricerca, estrazione, salvataggio di un dataset, watchlist (anche a gruppi), correzione della valuta di un lotto e comando non si toccano: chiedono una quotazione alla volta, o in fila, e la ricerca ne ricava le azioni che scrive nel dataset.
  - **La route delle quotazioni resta pubblica** (la usa la pagina d'ingresso per chi non è entrato): guadagna la validazione del simbolo.
  - **La riga del seed con `groundingJson`** diventa un'analisi con un dataset suo e senza il blocco dei dividendi: è l'unica prova e2e del rendimento «trailing». Quel dataset porta la data dell'analisi (2026-08-01): così l'ultimo di `FNCT.MI` resta `IDS.datasetGrounded`, che `/analyze` offre.

## 4. La soluzione

### 4.1 Le quattro colonne

- `prisma/schema.prisma`: via `Analysis.groundingJson` (e il commento di `datasetId`, :99, che la nomina), `Analysis.aiThinking`, `WatchlistItem.mosPercent`, `User.aiThinkingEnabled`.
- `DATABASE_URL="file:./dev.db" npx prisma migrate dev --create-only --name drop_dead_columns`, poi il file si **riscrive a mano**:

```sql
-- Four columns nothing reads any more (2026-12): the legacy extract of an analysis, the
-- watchlist's own margin, and the two thinking switches. Plain DROP COLUMN on purpose: a
-- rebuilt table, applied to production after the migrations written later, would lose their
-- columns. None of the four is a key, unique, indexed or part of a foreign key.
ALTER TABLE "Analysis" DROP COLUMN "groundingJson";
ALTER TABLE "Analysis" DROP COLUMN "aiThinking";
ALTER TABLE "WatchlistItem" DROP COLUMN "mosPercent";
ALTER TABLE "User" DROP COLUMN "aiThinkingEnabled";
```

  In locale e in e2e si applica nell'ordine dei nomi (`e2e/prepare-db.ts:45`). **In produzione non si applica con questa spec**: resta scritta nella riga B10 dell'indice e la applica la 25, dopo la promozione e l'analisi di produzione (25 § 4.3).
- `lib/datasets/store.ts`: `readAnalysisExtract(userId, analysis: { datasetId: string | null })` e `readAnalysisGrounding` leggono il solo dataset (`null` senza); il ripiego (:142-147) sparisce. `parseStoredExtract` (`lib/grounding/schema.ts:180`) sparisce; `groundingPayloadSchema` resta (lo usa `POST /api/datasets`).
- `app/api/ai/deep-value/verify/route.ts:225`, `:258`: la guardia guarda il solo `datasetId`; il messaggio «analysis has no dataset: re-run it with one» resta. `LensRow` (`lib/analyses-store.ts:369`, `:398`) perde il campo. In `app/analyses/[id]/page.tsx` cambia solo il commento a :91 (sotto, fra i commenti): la chiamata a :94 passa la riga intera di Prisma e la riga ricostruita (:105-130) non ha mai avuto il campo.
- `app/api/watchlist/route.ts` e `[id]/route.ts`: le risposte non portano più `mosPercent` (nessun lettore nel client).
- Il comando (`.claude/commands/deep-value.md`, `scripts/deep-value/`): ogni lettura con `{ datasetId, groundingJson }` diventa `{ datasetId }`.
- I test: `__tests__/verify-route.test.ts` :121 (la fixture), :192-198 (resta, ripulito: «an analysis with no dataset»), :650-655 (si toglie); `__tests__/grounding-schema.test.ts:72-136`: i casi che provano i `default` dello schema attraverso `parseStoredExtract` (:92 i campi di mercato nati dopo; :98 le fonti nate dopo, con `sources.mixed` non condiviso fra due righe) si riscrivono nello stesso file su `groundedFinancialsSchema.safeParse(extract)`, insieme ai casi del profilo (:78-90): lo stesso schema legge i dataset vivi. Il caso dell'estratto senza `financials` passa in `__tests__/datasets-parse.test.ts`, su `parseStoredDataset` → `null`. Il JSON malformato è già provato lì; i casi del payload senza `extract` e della colonna vuota si tolgono con `parseStoredExtract`. `__tests__/analyses-contract.test.ts`: via `aiThinking` (:42) e l'asserzione su `groundingJson` (:74, col nome del caso a :71); resta quella sulle colonne esatte. `__tests__/datasets-store.test.ts:30-84`: si toglie il caso del ripiego (:67-73) con `LEGACY_JSON` (:30-32); il caso degli avvisi (:81-85) perde la metà legacy; il caso «is null when the analysis has neither» (:75-77) diventa `{ datasetId: null }` con un `findFirst` finto che renderebbe `DATASET_ROW`, e chiede anche che `findFirst` non sia chiamato; si aggiunge il dataset illeggibile (`dataJson` malformato) → `null`; gli altri perdono `groundingJson` dall'argomento.
- Gli altri posti che P1 trova:
  - **commenti**, riscritti senza la colonna: `types/analysis.ts:67` e :100-107 (il commento «DELIBERATELY NOT a field» si toglie), `types/grounding.ts:169`, `lib/ai/deep-value-prompts.ts:798` e :937, `lib/grounding/prompt-format.ts:36` e :105, `lib/grounding/schema.ts:3`, `lib/datasets/store.ts:125-138`, `lib/analyses-select.ts:10`, `app/api/analyses/route.ts:16`, `app/analyses/[id]/page.tsx:91`, `e2e/support/fixtures.ts:25`, `scripts/seed-e2e.ts:14`, :291 e :906;
  - **finti utenti e finte righe dei test**, che perdono `aiThinkingEnabled` e `aiThinking` ovunque la 15 li abbia lasciati: `ai-preferences`, `settings-ai-patch`, `deep-value-route`, `research-route`, `verify-route`, `analyses-store`, `deep-value-phases` (tutti `.test.ts` in `__tests__/`);
  - **il caso della 15 su `PATCH /api/settings/ai`** («non scrive la colonna del thinking») asserisce l'oggetto `data` esatto, `{ aiModel, aiEffort }`, senza nominare la colonna.
- L'e2e: cinque `SELECT` nominano `groundingJson` (`e2e/pages.spec.ts:115-123`, `:421-426`, `:469-475`, `:609-615`, `:808-812`) e una `mosPercent` (:920-931): senza la colonna falliscono tutte con «no such column». Si riscrivono senza; del caso :920-931 resta la parte utile (i testi «MoS −20%» e «WATCH +10%»). Il caso :468 cambia nome («an older grounded analysis reads its own dataset»): `datasetId` atteso `IDS.datasetGroundingLegacy` (oggi nullo, :473), e «le righe senza fonti» si asserisce su `FinancialDataset.dataJson` di quell'id (`financials[0].sources` non definito). Nel caso del rendimento «trailing» (:407-410) `resultJson` atteso non nullo e senza `dividends` (oggi è atteso nullo).
- Il seed (`scripts/seed-e2e.ts`): la riga `e2e_an_grounding_legacy` (:921) diventa un'analisi con `datasetId: IDS.datasetGroundingLegacy` e `resultJson: JSON.stringify(sanitizeDeepValueResult({ ...GROUNDED_RESULT, dividends: undefined }))`: gli stessi valori del blocco JSON del report. Si parte da `GROUNDED_RESULT`, non da `GROUNDED_RESULT_COLUMN` (che cambia il settore), e senza `contract`, `run` né `marginOfSafety`: così controlli, margine e affidabilità della pagina restano quelli di oggi. Il dataset è nuovo: id fisso `datasetGroundingLegacy: "e2e_ds_fnct_legacy"` in `e2e/support/fixtures.ts`, creato in `seedDatasets` (che gira prima di `seedAnalyses`) con utente, titolo, `origin: "paste"`, `currency`, `units` e `coverageLabel` come `IDS.datasetGrounded`; `dataJson` = `{ ...groundedExtractV1(), datasetMeta: { ticker: TICKERS.grounded, createdAt: "2026-08-01T09:00:00.000Z", origin: "paste", pasteDatasetId: null, webDatasetId: null } }` (senza `datasetMeta` `parseStoredDataset` rende `null` e la pagina perde tabelle e lenti: `lib/datasets/parse.ts`, `storedDatasetSchema`); `blocksJson` = `GROUNDED_BLOCKS`, `warningsJson` `"[]"`, `createdAt` 2026-08-01T09:00:00Z come l'analisi (con la data di oggi diventerebbe l'ultimo del titolo, senza profilo, e farebbe cadere i due casi di `/analyze` a :512 e :528). Via `mosPercent` dalle voci di watchlist e `aiThinking` dalle analisi (:872, :901).

### 4.2 La scheda dei dividendi sul pannello dal vivo

- `hasDividendOutlook` si importa da `components/report/dividend-outlook.tsx`, dove l'ha portata la 07b2 insieme agli import di `components/analysis-detail-body.tsx`, di `components/stock/per-share-section.tsx` e di `__tests__/dividend-outlook.test.tsx`: qui non si sposta niente.
- `lib/portfolio-math.ts`: `openLotsOf(lots: (OpenLot & { ticker: string; currency: string; closedAt?: Date | string | null })[], ticker: string): { totalShares: number; weightedAvgCost: number; currency: string | null } | null` (i lotti aperti del titolo; `currency` nulla se sono in valute diverse), costruita su `aggregateOpenLots`: la regola oggi scritta in linea in `app/analyses/[id]/page.tsx:67-78`, che passa a usarla. Il tipo è strutturale perché la chiamano la pagina dell'analisi con le righe di Prisma (`closedAt` è una `Date`) e, con le `Position` del client (è una stringa), il pannello e `components/stock/per-share-section.tsx` (07b2), dove la `position` di `<DividendOutlook>` diventa `openLotsOf(data.positions, data.ticker)` (`data.positions` porta anche i lotti venduti, 07b) e il conto dei lotti aperti che la 07b2 ha scritto per lei si toglie.
- **L'estratto è uno solo per tutto il pannello** (`components/deep-value-panel.tsx`): quello che la 12b tiene in `lensExtract`, cioè il dataset del clic quando è quello della riga, altrimenti quello letto con `fetchDataset(row.datasetId)`. Il pannello lo legge già una volta per riga finita con `readExtract(row)` (12b § 4.1), anche su una riga `?resume=` già finita, dopo «Riprova» e dopo il 409: qui si usa quella lettura e non se ne aggiunge un'altra:

```tsx
// null while the row's dataset is being read, and for good when the read failed or the row names none.
const extractRead = row != null && lensExtract?.id === row.id;
const extract = extractRead ? lensExtract.extract : null;
```

  Lo ricevono `<ValuationChecksCard>` (la cui condizione passa da `runInputs?.dataset` a `extract`, e la prop da `runInputs.dataset.extract` a `extract`), `<DividendOutlook>` e `<AnalystPanel>`: così anche su una corsa riaperta con `?resume=` ci sono tutte e tre, in quest'ordine.
- `components/deep-value-panel.tsx`, nella vista finale (`view === "done"`), fra `<ValuationChecksCard>` e `<AnalystPanel>` (12b), se `hasFullTriple(result)`, la riga non è «non so valutarla» (`readUnvaluable(row) === null`, 11), `extractRead` e `hasDividendOutlook(result, extract)`: come la pagina salvata. Con una riga non riletta o un JSON incompleto la scheda non c'è.

```tsx
<DividendOutlook
  result={result}
  extract={extract}                       // the panel's one extract, above
  // An unknown quote currency stays unknown, as on the checks card: never the report's.
  price={runPrice != null ? { value: runPrice, currency: runCurrency ?? "" } : null}
  position={position}                     // openLotsOf(await fetchPositions(), row.ticker), asked once the run is done
  required={required}                     // as analysis-detail-body.tsx:154-159
/>
```

  La scheda si monta solo quando la lettura del dataset è finita (`extractRead`): prima mostrerebbe una copertura «non calcolabile» che poi cambia. Se la lettura fallisce, o la riga non ha `datasetId`, si monta con `extract` nullo (se `hasDividendOutlook(result, null)`), come la pagina salvata con un dataset illeggibile. Cambiata la riga, una risposta in ritardo per quella di prima si scarta, come per i lotti.

  `runCurrency` è già nel pannello (:263, `row?.priceCurrency ?? null`). Con la valuta ignota `sameCurrency` è falso e la scheda mostra la sua nota al posto del rendimento.

  I lotti si chiedono in un effetto legato a `view === "done"` e a `row.id`, **non** in `onDone` (12b), che tace quando un'altra scheda ha già finito la riga (il 409) e su una riga `?resume=` già finita: l'effetto vale in tutti e tre i casi. Cambiata la riga, `position` riparte da nulla e una risposta in ritardo per quella di prima si scarta; un errore lascia `position` nulla e la scheda senza il rendimento sul costo. Da questo effetto non parte nessuna richiesta AI.
- I testi che dicono «of a saved analysis» (`dividend-outlook.tsx:3`, `lib/dividends/projection.ts:1`) si riscrivono.

### 4.3 La cache delle quotazioni

`lib/quote-cache.ts` (`server-only`), sul modello di `lib/price-history.ts`:

```ts
export const QUOTE_TTL_MS = 60 * 1000;
/** The quote of a ticker, at most a minute old: one call to Yahoo for every reader in that minute, and one for two requests in flight. Failures are never kept. */
export async function getCachedQuote(ticker: string): Promise<QuoteResponse>;
```

- La mappa si crea con `createTtlMap<QuoteResponse>(QUOTE_TTL_MS, () => Date.now())`: la funzione freccia legge l'orologio a ogni chiamata, così i timer finti del test la spostano. Col valore predefinito `Date.now` si fissa all'import del modulo e il caso dei 61 secondi resterebbe rosso.
- `app/api/quote/[ticker]/route.ts`: `decodeTicker` (07b) e `tickerSchema` → 400 «Invalid ticker.» senza chiamare Yahoo; poi `getCachedQuote`; gli errori come oggi (503 sul limite di Yahoo, 400 sul resto).
- Passano dalla cache: la route (quindi tutte le pagine e il digest via HTTP), `verifySymbols` (23b), tutte le quotazioni che leggono gli stadi `interview` e `titles` di `POST /api/ai/advisor/path` (23a, 23b: quelle dei pesi e, in `titles`, quelle degli esiti dei titoli analizzati; `verifySymbols` compreso), quelle che `GET /api/advisor/path` e la risposta di `titles` danno a `withKnown` (23b), `loadAdvisorState`, `loadFollowUp` e `loadFollowUpWithWeights` (23b, 23d: quindi anche `GET` e `POST /api/advisor/follow-up`), `loadWeightsInput` (23c: quindi anche `GET /api/advisor/weights`), la route del parere (19c), `app/api/ai/advisor/route.ts:131` (una quotazione per titolo).
- Restano su `getQuote` diretto: `app/api/ai/deep-value/route.ts` (il prezzo che la corsa salva), `app/api/ai/deep-value/verify/route.ts` (la quotazione della lente cieca), `lib/portfolio-snapshots.ts:122` (la fotografia), `POST /api/positions` (la valuta del lotto) e `PATCH /api/positions/currency` (21, la stessa ragione); e ogni altro chiamante, che non si tocca: `app/api/ai/research/route.ts` (:210, :251), `app/api/ai/grounding/extract/route.ts:285`, `app/api/datasets/route.ts:108`, `POST /api/watchlist` (11; questa e `POST /api/positions` attraverso `quoteWithin`, `lib/quote-within.ts`, che chiama `getQuote`) e `POST /api/watchlist/batch` (23b, in fila con 150 ms), `scripts/deep-value/` (10).
- `__tests__/quote-route.test.ts`: il primo caso ottiene un successo su un simbolo e un caso seguente si aspetta un 503 sullo stesso: con la cache il secondo riceverebbe il successo tenuto. Ogni caso usa un simbolo suo, come `__tests__/history-route.test.ts` (la cache vive per tutto il file): il caso del 503 passa da `ORNT` a un simbolo non ancora chiesto.
- I test dei lettori che passano dalla cache (`advisor-route-positions.test.ts`, `advisor-route-summaries.test.ts`, `verify-symbols.test.ts` e quelli della 19c, 23a, 23b, 23c e 23d che fingono `getQuote` per uno dei lettori qui sopra) fingono `getCachedQuote` di `@/lib/quote-cache` al posto di `getQuote` di `@/lib/yahoo-client`: con la cache vera un prezzo passerebbe da un caso all'altro.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: il pannello da cui parte una corsa ora legge i lotti, ma **dopo** la fine e solo per la scheda; il corpo di `run.start({ ticker, language, datasetId, model, effort })` resta senza posizione, e un test lo tiene.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: niente cambia in un controllo; la scheda dal vivo mostra la stessa copertura della pagina salvata, sullo stesso dataset.
- **Migrazioni** (regola 12): una migrazione che toglie va da sola, dopo il deploy del codice che non legge più, con dump fuori dal repo e conteggi di tutte le tabelle prima e dopo. In produzione non c'è la tabella `_prisma_migrations` (`AGENTS.md:206`): niente segnala che questa non è applicata, tranne la riga dell'indice e la 25. `SETUP.md § Turso` applica ogni file in ordine di nome: va bene su un database nuovo, non sulla produzione di questa serie, e la guida lo dice.
- **La finestra fra la promozione e la migrazione**: il codice nuovo sul database vecchio regge perché le quattro colonne hanno un default o sono facoltative (`aiThinkingEnabled DEFAULT true`, `mosPercent DEFAULT 0.20`, le altre due nulle). È dedotto dallo schema: lo prova il passo di § 7.
- **Dopo una modifica allo schema il server di sviluppo si riavvia** (gotcha 7 di `AGENTS.md`).
- **Una richiesta in più rompe i test del pannello che contano le chiamate** (`__tests__/deep-value-panel.test.tsx:56-63`, :240; `deep-value-panel-watchlist.test.tsx:121`): i lotti si chiedono a corsa finita e il finto `fetch` risponde per indirizzo. I casi della 12b «zero richieste AI» (nessuna verso `/api/ai/`) aprendo una riga `?resume=` già finita o rimontando il pannello restano tali: ora parte anche `GET /api/positions`.
- **Un fratello di `<ReportShell>` non ha lo stile di stampa** se non sta in `.print-report` (gotcha 27): la scheda porta già la classe sulla sua `<section>`.
- **La cache è per processo**: su Vercel ogni istanza ha la sua; un minuto è poco perché due istanze diano prezzi che si contraddicono in modo visibile.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Server | `__tests__/datasets-store.test.ts` | con un `findFirst` finto che renderebbe una riga valida, `{ datasetId: null }` → `null` e `findFirst` non chiamato; dataset illeggibile → `null`; la query porta `userId`. Che non ci sia più un ripiego lo prova il `git grep` di P1 | togliere il controllo su `datasetId` nullo (la lettura partirebbe con `id: null` e renderebbe la riga finta) |
| Route | `__tests__/verify-route.test.ts` | 400 «no dataset» senza chiamare il modello; il caso legacy non c'è più | togliere la guardia su `datasetId` |
| Puro | `__tests__/grounding-schema.test.ts`, `datasets-parse.test.ts` | i `default` dello schema su un dataset salvato prima dei campi di mercato e delle fonti; `mixed` non condiviso; un dataset senza `financials` → `null` | togliere `.default(null)` a `marketCap` in `multiplesRowSchema`; scrivere il default di `sources` come oggetto (`.default(emptyRowSources())`) invece che come funzione: `mixed` diventa condiviso fra le righe |
| Puro | `__tests__/portfolio-math.test.ts` | `openLotsOf`: solo i lotti aperti del titolo, con `closedAt` stringa e `Date`; valute diverse → `currency` nulla; nessun lotto → `null` | contare un lotto venduto |
| Componente | `__tests__/per-share-section.test.tsx` (07b2) | un lotto aperto e uno venduto a un altro prezzo: il rendimento sul costo della scheda è sul solo lotto aperto; due lotti aperti in valute diverse: nessun rendimento sul costo | passare alla scheda `aggregateOpenLots(data.positions)` con la valuta del primo lotto |
| Componente | `__tests__/deep-value-panel.test.tsx` | a corsa finita la scheda fra i controlli e le lenti; non su «non so valutarla», non su una riga col JSON incompleto né su una riga non riletta; con `?resume=` su una finita usa il dataset letto e ci sono anche i controlli e le lenti; la scheda non c'è finché la lettura del dataset è in volo; lettura fallita e `dividends` dichiarato → la scheda senza storia; il corpo di `start` senza posizione; i lotti chiesti dopo la fine, anche su una riga che un'altra scheda ha finito (409) e su `?resume=` già finita, dove le richieste AI restano zero; `priceCurrency` nulla → nessun rendimento sul prezzo, la nota | chiedere i lotti al montaggio; chiederli in `onDone`; ripiegare su `row.currency`; togliere `extractRead` dalla condizione; lasciare la scheda dei controlli dietro `runInputs?.dataset`; passare `position` a `run.start` e scriverla nel corpo della richiesta |
| Server | `__tests__/quote-cache.test.ts` | due letture in 59 s una chiamata, a 61 s due; due in volo una; un errore non si tiene | tenere l'errore |
| Route | `__tests__/quote-route.test.ts` | simbolo non valido → 400 senza chiamata; `%5EGSPC` letto; 503 sul limite | chiamare `getCachedQuote` prima di validare il simbolo |
| Route | `__tests__/deep-value-route.test.ts`, `portfolio-snapshots.test.ts` | nello stesso caso, due richieste (per la fotografia due giri) sullo stesso titolo entro un minuto, con due prezzi diversi: la seconda salva il secondo prezzo, `getQuote` chiamato due volte (una chiamata sola resterebbe verde anche con la cache, che al primo giro chiama lo stesso finto `getQuote`) | passare dalla cache il prezzo della corsa, e quello della fotografia |
| e2e | `e2e/pages.spec.ts` | `/analyze?ticker=…&resume=<analisi finita>` mostra la scheda dei controlli e, sotto, quella dei dividendi; la pagina dell'analisi ex legacy mostra ancora il rendimento «trailing»; le `SELECT` riscritte | non montare la scheda su una riga `?resume=` già finita |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** del pannello di `/analyze` su una corsa finita (`?resume=`), della pagina dell'analisi ex legacy, della watchlist, a 1280 e 390.
- **La migrazione provata fuori ordine**, su un database `file:` usa e getta: tutte le migrazioni fino a questa **esclusa**, poi una colonna finta aggiunta a `User` (come farà la 08b1), poi questa, con le quattro istruzioni in un solo `migrate()` di `@libsql/client`, come in produzione. Atteso: le quattro colonne non ci sono più, la colonna finta c'è ancora col suo valore, i conteggi di tutte le tabelle uguali.
- **Il codice nuovo sul database vecchio**: lo stesso database fermo a prima di questa migrazione, col client generato dallo schema nuovo: creare una voce di watchlist, un'analisi, leggere un utente. Atteso: nessun errore.
- **Dopo**: le stesse pagine; atteso: il pannello riaperto con `?resume=` con la scheda dei controlli e quella dei dividendi; il resto identico (su `/stocks/FNCT.MI`, fuori dalle fotografie, lo «Storico dei dati» ha una riga in più, il dataset nuovo del seed, «usato da 1 analisi»; e il dataset di oggi guadagna il pulsante «Che cosa è cambiato», che aperto dice «Nessuna cifra cambiata»: i due hanno gli stessi bilanci).
- **Impatto su chi usa l'app**: la scheda dei dividendi compare appena finisce un'analisi, e un'analisi finita riaperta da `/analyze` mostra anche la scheda dei controlli; le pagine fanno meno chiamate per i prezzi (un prezzo può avere fino a un minuto).
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno in questa sessione; la migrazione in produzione è della 25.

## 8. Messa in esercizio

Niente con questa spec. Resta scritto nella riga B10 dell'indice, per la 25: dopo la promozione a `main` e l'analisi di produzione (25 § 4.3), dump di Turso, la migrazione provata sul dump ripristinato in un `file:` usa e getta (25 § 4.2), conteggi, `SELECT COUNT(*) FROM "Analysis" WHERE "groundingJson" IS NOT NULL` (atteso 0, D-98; se non è 0 la migrazione non si applica e resta un passo aperto, 25 § 4.4), le quattro `DROP COLUMN` in un batch, `PRAGMA table_info` delle tre tabelle, i conteggi di nuovo.

## 9. Documentazione

- `doc/guide/dataset.md` (:58 «`groundingJson` is no longer written … older rows keep it»; :63 il lettore unico, senza «else the legacy `groundingJson` through `parseStoredExtract`»; :103 la scheda dei dividendi anche sul pannello), `doc/guide/collaudo.md` (:38 la riga legacy; § 4 la riga sulla watchlist con «an unread margin»), `doc/guide/valutazione.md` (:96 e :110, che non nominano più `aiThinking`; :115, via la frase su `Analysis.groundingJson`; :165 `mosPercent`; :252, via «nor a legacy `groundingJson`»), `doc/guide/monitor.md` (:63, via la parentesi sulla colonna `mosPercent`), `doc/guide/yahoo.md` (la cache: un minuto, chi resta fuori), `doc/guide/analisi-salvate.md`.
- `CLAUDE.md`: § Not yet present resta col titolo e la frase «Nothing is left out today (2026-12).»; si tolgono le ultime voci (il backfill di `groundingJson`, la scheda sul pannello dal vivo, `mosPercent`); § Next Priorities perde la priorità 1; § Known Issues: via «no caching» dalla riga sulla route delle quotazioni; § Current Features: la riga «Dividend outlook», che dalla 07b2 dice (`/analyses/[id]`, `/stocks/[ticker]`), guadagna `/analyze`; «Last Updated». `README.md` (:44, :77; § API Reference, `GET /api/quote/[ticker]`: un minuto di cache), `Draft Release Temp.md` (:75: la voce sui dividendi portata allo stato finale, non duplicata), `SETUP.md § Turso` (la nota sull'ordine dei file). `AGENTS.md` (:28 «rate limits, a minute of cache per process» al posto di «no caching»; :107 `/api/quote/[ticker]`: public, cached a minute; :230 il contratto di lettura; :482, gotcha 33: via la frase su `WatchlistItem.mosPercent`; `lib/quote-cache.ts` sulla riga del suo gruppo); saldo zero.
- Indice: C-21 (`{ datasetId }`), C-13 (fra i lettori della cache, accanto a `loadFollowUp`, anche `loadFollowUpWithWeights`); riga B10 con quattro colonne, la 07b2 fra le dipendenze e la migrazione dopo l'analisi di produzione (25 § 4.3).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Applicare la migrazione in produzione | 25, dopo la promozione e l'analisi di produzione (25 § 4.3) |
| Una cache condivisa fra istanze | chiuso per scelta: un minuto per processo basta |
| Autenticare la route delle quotazioni | chiuso per scelta (§ 3): la usa la pagina d'ingresso |
| L'aspetto del pannello dal vivo | 08b2 |

---

`/implementa doc/evoluzioni/24-pulizie.md` · Opus 5.6 · medium · M · quattro colonne tolte con una migrazione scritta a mano e provata fuori ordine, un ripiego di lettura cancellato coi suoi test spostati, una scheda in più sul pannello e una cache.
