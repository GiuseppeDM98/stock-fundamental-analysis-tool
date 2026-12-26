# 16b — La ricerca incrementale e la ripresa a scheda chiusa

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 16a unita (lo strumento di lettura, i bilanci per parte). **La usano**: 17 (le run di riscontro), 19 (l'avviso «ricerca interrotta»), 20 (lo storico legge `updatedFrom` e `value_restated`).

Rifare un'analisi dopo ogni trimestrale (punto 3 dell'owner) oggi vuol dire rifare da capo la ricerca di cinque esercizi; e una ricerca la cui scheda si chiude a metà è persa.

## 1. Il problema oggi

1. **Ogni ricerca rifà ogni anno.** Il prompt dei bilanci chiede sempre «the last 5 fiscal years (minimum 3)» (`lib/ai/research-prompt.ts:173`); «Aggiorna dati» chiama la stessa ricerca (`components/dataset-section.tsx:433`, `:484`). `CLAUDE.md § Not yet present` lo elenca.
2. **L'unione che esiste è fatta per incolla + web**, non per vecchio + nuovo: `mergeDatasets` (`lib/datasets/merge-sources.ts:302`) scrive `origin: "merged"` (:310), che in tutta l'app vuol dire incolla più web (`dataset-section.tsx:121`, `app/api/datasets/route.ts:82`); scarta una cifra che il nuovo non ha e il vecchio sì (:157-158); tiene stime di anni ormai chiusi (`unionByYear`, :168-173) e peer abbandonati (:175-187); e una differenza oltre l'1 % esce come `value_conflict` con le etichette delle origini, indistinguibile da un conflitto dentro la stessa ricerca.
3. **Nessuno riprende una ricerca dopo la chiusura della scheda.** Il server saprebbe farlo (`POST { runId, part }` riparte dalla prima parte senza record, `app/api/ai/research/route.ts:278-295`), ma l'identificativo della run vive solo nella memoria del browser (`components/use-research-run.ts:103`) e non esiste una lettura per titolo (`lib/datasets/research-run-store.ts` esporta quattro funzioni, nessuna cerca per ticker). All'apertura `/analyze` cerca il dataset, non una run (`dataset-section.tsx:210-223`).
4. **Niente dice che una parte è in corso**: `ResearchRun` ha solo `createdAt` (`prisma/schema.prisma:174-190`). Una seconda scheda paga la stessa parte due volte e vince l'ultima scrittura (`doc/guide/dataset.md:75`).
5. **La frase «la riga cade dopo 24 ore» è imprecisa** (commento di `use-research-run.ts:16-17`, `CLAUDE.md`): la cancella solo il prossimo avvio di una ricerca dello stesso utente (`research-run-store.ts:36`).
6. **L'incolla da fondere a fine ricerca vive nel browser** (`Lookup.research.paste`, `dataset-section.tsx:63-70`): una ricerca ripresa da un'altra scheda la perderebbe.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| R1 | Quando esiste un dataset `web` del titolo adatto a fare da base, la ricerca dei bilanci chiede gli ultimi due esercizi; multipli e stime si rifanno per intero | `__tests__/research-route.test.ts`, `__tests__/research-contract.test.ts` |
| R2 | Il dataset che ne esce tiene gli anni che la ricerca non ha riletto, prende dal nuovo ogni cifra che il nuovo ha, tiene la vecchia dove il nuovo non l'ha o l'ha solo calcolata, porta con sé gli avvisi del vecchio sulle cifre calcolate, sulle azioni prese dalla quotazione e sulle fonti non verificate che valgono ancora, e segnala ogni cifra pubblicata cambiata oltre l'1 % con un avviso suo, `value_restated` | `__tests__/update-dataset.test.ts` |
| R3 | La base non vale, e la ricerca è intera, se: non c'è un dataset `web`; ha meno di tre esercizi; è senza unità o valuta; il suo ultimo esercizio è più vecchio di due anni; è stato cercato per un altro profilo; l'utente ha chiesto «rifai tutto» | i primi cinque casi in `__tests__/update-dataset.test.ts` (`updateBaseOf`), il sesto in `__tests__/research-route.test.ts` (`full: true`) |
| R4 | Se il bilancio nuovo è in un'altra valuta, o senza unità, o la base non si legge più, la ricerca non salva un dataset di due anni: chiede la ricerca intera con una frase sua, e un clic la avvia | route test, `__tests__/use-research-run.test.tsx` |
| R5 | «Rifai tutta la ricerca» è a un clic, prima di partire, accanto ad «Aggiorna dati» e, quando esiste un dataset `web` più vecchio di quelli che la pagina propone, accanto a «Cerca i dati sul web»; finiti i bilanci, la riga della ricerca dice che sta aggiornando un dataset, e di che data | route test, componente |
| R6 | Riaprendo `/analyze` su un titolo con una ricerca a metà, più recente del suo ultimo dataset `web`, la pagina la mostra in un riquadro sopra il resto, con le parti fatte e un pulsante «Riprendi»; il dataset salvato resta usabile; niente parte da solo | route test, `__tests__/dataset-section.test.tsx`, `__tests__/use-research-run.test.tsx` |
| R7 | Una parte già in corso da meno di 330 s non si rilancia: la seconda richiesta riceve 409, la pagina dice che sta girando e non la rimanda da sola | route test, store test, `__tests__/use-research-run.test.tsx` |
| R8 | La ricerca ripresa fonde l'incolla scelto all'avvio | route test, componente |
| R9 | Nella run di confronto la ricerca incrementale di un titolo costa meno della metà di quella intera dello stesso titolo, e le cifre degli anni riletti coincidono | la run (col sì), `misure-16b.md` |

## 3. Decisioni

- **Dell'owner**: D-239 (incrementale quando esiste un dataset precedente: l'ultimo bilancio, due esercizi, gli altri tenuti, le cifre riesposte segnalate; «rifai tutto» a un clic). La ripresa a scheda chiusa entra per D-224 (esito dell'elenco «Not yet present»).
- **Adottate qui, ribaltabili** (T-259):
  - **La base è l'ultimo dataset `web` del titolo**, mai un incolla né un fuso (un fuso porta alla sua metà web con `webDatasetId`: la base è quella).
  - **Il dataset aggiornato resta `origin: "web"`**, con `ResearchMeta.updatedFrom` = l'id della base. Nessuna origine nuova.
  - **Dove il nuovo non ha una cifra che il vecchio ha per lo stesso anno, resta la vecchia**: una cifra pubblicata non sparisce perché una ricerca non l'ha ritrovata. Vale anche quando il nuovo ha solo una cifra calcolata dal codice: fra una pubblicata e una calcolata dello stesso anno resta la pubblicata.
  - **«Riesposta» è una differenza oltre l'1 % fra due cifre pubblicate** dello stesso anno, a unità pareggiate; una cifra che una delle due ricerche ha calcolato (`ebitda_derived`, `fcf_derived`, `tbv_derived`) non si confronta.
  - **Multipli, stime e peer vengono dal nuovo per intero**: sono dati di oggi. Dal vecchio restano solo i multipli degli anni che il nuovo non copre.
  - **Al modello vanno solo gli anni da leggere**, mai una cifra del dataset vecchio (la regola in testa a `research-prompt.ts:11-14` resta): il confronto è del codice.
  - **Tre colonne nuove su `ResearchRun`**: `partStartedAt`, `baseDatasetId`, `pasteDatasetId`. La riga § 5 dell'indice diceva «Produzione: nessuna»: diventa una migrazione additiva.
  - **Una run si può riprendere per 24 ore** dalla sua creazione; la pulizia resta com'è (al prossimo avvio).
  - **Una run più vecchia dell'ultimo dataset `web` del titolo non si propone**: è stata sostituita (da «Ricomincia», o da una ricerca nuova finita). Non si cancella niente: la toglie la pulizia delle 24 ore. L'avviso della 19b segue la stessa regola.
  - **Il comando rifà sempre tutta la ricerca**: è ciò che serve alle prove. `scripts/comparison-run.ts research <ticker>` passa `full: true`; con `--update` non lo passa, ed è così che si misura questa spec.
  - **Le azioni prese dalla quotazione non si ereditano**: in un anno riletto il conto vecchio cade, e quello di oggi lo scrive `fillSharesFromQuote` dopo l'unione.
  - **La ricerca a metà è un riquadro sopra la vista corrente**, non una vista sua: chi ha un dataset recente può usarlo senza riprendere né pagare.
  - **Una run che chiede la ricerca intera si cancella**: richiudere la stessa darebbe sempre la stessa risposta.

## 4. La soluzione

### 4.1 Lo schema

```prisma
model ResearchRun {
  // … as it is
  partStartedAt  DateTime? // when the request of the part now running started; null between two parts
  baseDatasetId  String?   // the web dataset this research updates; null when it is whole
  pasteDatasetId String?   // the pasted dataset to merge with at the end, chosen at the start
  @@index([userId, ticker, createdAt])
}
```

`npx prisma migrate dev --name research_run_resume`: tre `ALTER TABLE … ADD COLUMN` e un indice. `ResearchMeta` (`types/dataset.ts:150`) guadagna `updatedFrom?: string`, opzionale anche nel lettore (`lib/datasets/parse.ts:51-75`). `DATASET_WARNING_CODES` (`parse.ts:22`) guadagna `"value_restated"` **prima di ogni scrittura**; con lui `lib/grounding/reconcile.ts` (l'unione dei codici), `WARNING_KEY` (`components/report/grounding-preview.tsx:41-61`) e due traduzioni: «Restated since the previous research» / «Cifra riesposta rispetto alla ricerca precedente», senza segnaposto: anno e `detail` li aggiungono già le superfici (`dataset-section.tsx:422-424`).

### 4.2 La base e l'unione (`lib/datasets/update-dataset.ts`, puro)

```ts
export const UPDATE_YEARS = 2;          // fiscal years an update reads
export const UPDATE_MAX_GAP_YEARS = 2;  // a base older than this is no base: two years cannot fill the hole
const RESTATED_TOLERANCE = 0.01;

/** The dataset a new research updates, or null when the research must be whole. */
export function updateBaseOf(latestWeb: StoredDataset | null, profile: ValuationProfile, currentYear: number): StoredDataset | null {
  if (!latestWeb) return null;
  const { dataset, research } = latestWeb;
  const last = dataset.financials.at(-1)?.fiscalYear;
  if (last == null || dataset.financials.length < MIN_FISCAL_YEARS) return null;
  if (!dataset.meta.units || !dataset.meta.reportingCurrency) return null;
  if (currentYear - last > UPDATE_MAX_GAP_YEARS) return null;
  return (research?.profile ?? "operating") === profile ? latestWeb : null;
}

export type UpdateResult =
  | { kind: "updated"; dataset: GroundedFinancials; warnings: ReconciliationWarning[]; unverifiedUrls: string[] }
  | { kind: "needs_full"; reason: "currency" | "units" };

/** The previous dataset brought up to date with a research of its last years. `fresh` is the extract of
 *  combineResearchParts, before the quote's count of shares; `derived` the warnings stored with each. */
export function updateDataset(previous: FinancialDataset, fresh: GroundedFinancials, derived: { previous: ReconciliationWarning[]; fresh: ReconciliationWarning[] }): UpdateResult;
```

Le regole di `updateDataset`, nell'ordine:

1. Valute diverse → `needs_full: "currency"`; un'unità ignota da una delle due parti → `needs_full: "units"`. Unità diverse e note: il vecchio si riscala a quelle del nuovo (`rescale`, `merge-sources.ts:107`, da esportare).
2. `financials`: l'unione per `fiscalYear`, in ordine crescente. Un anno solo nel vecchio resta com'è, con le sue fonti. Un anno in entrambi: campo per campo vince il nuovo quando non è `null`, altrimenti resta il vecchio, con due eccezioni:
   - una cifra che nel nuovo è calcolata (EBITDA, flusso di cassa libero, patrimonio tangibile, per gli anni nel `detail` di `ebitda_derived`, `fcf_derived`, `tbv_derived`) non sostituisce una cifra pubblicata del vecchio, cioè non nullo e non elencato negli stessi avvisi suoi: resta la vecchia, e l'anno esce dal `detail` dell'avviso del nuovo (senza più anni, l'avviso cade). `researchToDataset` calcola prima dell'unione: senza questa regola la cifra pubblicata sparirebbe in silenzio;
   - la `sharesOutstanding` che il vecchio aveva dalla quotazione (`shares_from_quote` di quell'anno) non si porta: il campo resta com'è nel nuovo.

   Le fonti, prospetto per prospetto: quella del nuovo, con `sources.mixed[kind]` vero se almeno un campo è rimasto dal vecchio. Un prospetto le cui cifre vengono tutte dal vecchio tiene la fonte e il `mixed` del vecchio. Se la fonte nuova è nulla e almeno un campo è rimasto dal vecchio, la fonte è quella del vecchio, con `mixed` vero.
3. Per ogni campo monetario o per azione di un anno in entrambi, con le due cifre non nulle e `|nuovo − vecchio| / (|vecchio| || 1) > RESTATED_TOLERANCE` (lo stesso denominatore della fusione, `merge-sources.ts:159`: un vecchio a zero non divide per zero), e l'anno non elencato per quel campo in un avviso `*_derived` di una delle due parti (gli elenchi come arrivano in `derived`, prima della correzione della regola 2): un avviso `{ code: "value_restated", severity: "warn", fiscalYear, detail: "<campo>: <vecchio> → <nuovo>" }` (`severity` ammette solo `"warn"` e `"info"`, `lib/datasets/parse.ts:42`: un altro valore renderebbe illeggibile l'intero dataset). `sharesOutstanding` riempita dalla quotazione (`shares_from_quote`) non si confronta: cambia a ogni ricerca senza che la società abbia riesposto niente.
4. `multiples`: il nuovo; in più gli anni del vecchio che il nuovo non ha. `estimates`, `peers`, `meta` (unità, valuta, etichetta del periodo, profilo): il nuovo. `datasetMeta` lo scrive `saveFinancialDataset` (`lib/datasets/store.ts:29-39`), non l'unione.
5. Avvisi: quelli del nuovo (coi `detail` corretti dalla regola 2), tranne i `source_unverified`, che si ricalcolano. Del vecchio restano:
   - i `*_derived`, per ogni coppia anno/campo la cui cifra viene dal vecchio, anche in un anno riletto (il `detail` si riscrive con quegli anni; se lo stesso codice c'è anche nel nuovo, un avviso solo con gli anni di tutti e due): è ciò che leggerà `derivedYearsOf`, che nasce dopo, con la 07b, e serve anche alla 20; qui gli anni si leggono dal `detail` (`"2023, 2024"`) con una funzione locale di `update-dataset.ts`, come fa `derivedYearsKept` (`merge-sources.ts:228`);
   - `shares_from_quote`, solo per un anno che il nuovo non ha.

   `source_unverified` e `unverifiedUrls` si ricalcolano dalle righe unite, come fa la fusione: le fonti `web` non verificate che citano (`citedSources`, `merge-sources.ts:199`, da esportare col parametro `GroundedFinancials`), più la fonte non verificata del vecchio quando un campo rimasto dal vecchio sta in un prospetto che cita il nuovo. `closeRun` scrive `unverifiedUrls` in `research.unverifiedSources`.

**La fusione con l'incolla** (`secondaryWarningsKept`, `merge-sources.ts:257`): con un incolla il dataset che si usa è quello fuso, e oggi l'avviso nuovo si perderebbe lì. Tiene `value_restated` quando il campo nominato nel `detail` (ciò che precede i due punti) è nullo nella riga dell'incolla di quell'anno e pieno nella riga unita: la regola di `isCountKept` (:277).

### 4.3 La route (`app/api/ai/research/route.ts`)

- Corpo d'avvio: `{ ticker, full?: boolean, pasteDatasetId?: string }` (`.strict()`). All'avvio: il profilo come oggi (`userChosenProfile`, poi il classificatore); `const base = body.full ? null : updateBaseOf(await latestWebDataset(userId, ticker), profile, new Date().getUTCFullYear())` (`latestWebDataset` nuovo in `lib/datasets/store.ts`: come `latestFinancialDataset`, con `origin: "web"`); `startResearchRun` scrive `baseDatasetId` e `pasteDatasetId`. La risposta d'avvio e quella di ogni parte guadagnano `mode: "update" | "full"` e, in `update`, `baseCreatedAt`.
- La parte dei bilanci: `buildResearchSystemPrompt({ currentDate, part, profile, update })` con `update?: { lastFiscalYear: number } | null` (opzionale: `ricerca-prompt` del comando e i test di contratto non lo passano). In aggiornamento il blocco «WHAT TO COLLECT» (`research-prompt.ts:173`) comincia con

```
WHAT TO COLLECT — an UPDATE: the dataset on file ends with fiscal year ${lastFiscalYear}. Collect only the last ${UPDATE_YEARS} fiscal years the company has published (the newest and the one before it, as the NEWEST document states them: a restated comparative is the figure to take), group/consolidated, same basis. Do not collect earlier years.
```

  e le righe per profilo dicono «for those ${UPDATE_YEARS} fiscal years» al posto di `PROFILE_ROWS_YEARS`. Lo schema della parte accetta già due righe (`financials … .min(1).max(8)`, `lib/ai/research-schema.ts:131`).
- Le parti dopo i bilanci, in aggiornamento: `userPromptOf` (:100-106) passa come `fiscalYears` l'unione, crescente, degli anni della base e di quelli riletti. Solo gli anni, nessuna cifra: senza, il prompt nominerebbe due esercizi accanto a un sistema che chiede i multipli degli ultimi cinque. La route legge la base (`getFinancialDataset(userId, run.baseDatasetId)`) prima di chiamare il modello.
- La chiusura (la richiesta che scrive il terzo record): con `baseDatasetId`, nell'ordine `combineResearchParts`, `updateDataset(base.dataset, combined.extract, { previous: base.warnings, fresh: combined.warnings })`, poi `fillSharesFromQuote` **sul dataset unito** (prima dell'unione il conto di oggi coprirebbe una cifra pubblicata nel vecchio). `updated` → si salva un dataset `web` con `research.updatedFrom` e `research.unverifiedSources = unverifiedUrls`; `needs_full` → la route **cancella la run** e risponde 409 `{ error, needsFull: <motivo> }`, col motivo di tipo `NeedsFullReason = "currency" | "units" | "base"` (in `types/dataset.ts`). `"base"` lo scrive la route, non `updateDataset`: la base non si legge più, alla chiusura o prima di una parte dopo i bilanci. Nessun dataset di due anni si salva.
- Le frasi, che la pagina sceglie dal motivo: per `currency` e `units` «The company now reports in another currency (or unit): run the whole research.» / «La società ora pubblica in un'altra valuta (o unità): rifai tutta la ricerca.»; per `base` «The dataset to update can no longer be read: run the whole research.» / «Il dataset da aggiornare non si legge più: rifai tutta la ricerca.»
- Ogni richiesta di parte comincia con `claimResearchPart(userId, runId, part, now)` (nuova, in `research-run-store.ts`): un `updateMany` che scrive `partStartedAt = now` solo dove è `null` o più vecchio di `RESEARCH_PART_RETRY_AFTER_MS` (330 s, lo stesso tempo di `RUN_RETRY_AFTER_MS`, `lib/report/run-status.ts:23`); 0 righe → 409 `{ error: "part running", runId, part, running: true }`, **senza `next`**: per il client un 409 con `next` vuol dire «riparti subito da lì» (`use-research-run.ts:51`), e rimanderebbe la richiesta tre volte. `saveResearchPart` e ogni uscita in errore della parte rimettono `partStartedAt` a `null`.
- `GET /api/ai/research?ticker=<T>` (accanto a `?runId=`): l'ultima run dell'utente per quel titolo, creata da meno di 24 ore e dopo l'ultimo dataset `web` del titolo (`latestWebDataset`; senza, vale il solo tempo), che ha il record dei bilanci o una parte in corso → `{ runId, next, running: boolean, mode, baseCreatedAt, pasteDatasetId, startedAt, webDatasetAt }`; altrimenti `{ runId: null, webDatasetAt }`. `webDatasetAt: string | null` è il `createdAt` di quel dataset, di qualunque età. Non chiama il modello e non scrive.

### 4.4 Il client

- `lib/dataset-client.ts`: `startResearch(ticker, options?: { full?: boolean; pasteDatasetId?: string })`; `readResearchByTicker(ticker): Promise<{ run: ResearchResume | null; webDatasetAt: string | null }>`; `ResearchPartError` guadagna `running: boolean` e `needsFull: NeedsFullReason | null`, letti dal corpo.
- `e2e/support/test.ts` `installNetworkGuards` (:122-126): una `GET` con percorso esatto `/api/ai/research` passa (`route.continue()`: non chiama il modello e non scrive); ogni altro metodo e ogni altra `/api/ai/**` restano rifiutati e registrati. Senza, ogni test che apre `/analyze` fallirebbe. Si aggiorna il commento in testa al file.
- `components/use-research-run.ts`:
  - `ResearchRunState` guadagna `{ kind: "resumable"; runId; next: ResearchPart | null; done: ResearchPart[]; running: boolean }`; `failed` guadagna `needsFull: NeedsFullReason | null`; `running`, `failed` e `resumable` guadagnano `updatingFrom: string | null` (la `baseCreatedAt` della prima risposta con `mode: "update"`, o della run ripresa).
  - Azioni nuove: `offer(run: ResearchResume)`, che porta allo stato `resumable` senza mandare richieste e non fa niente con una catena in volo; `resume()`, da `resumable` senza `running`: riparte da `next` con la stessa catena di `retry`, e con `next: null` richiede la sola chiusura mandando `part: "estimates"` (la route chiude senza modello, `route.ts:281-282`); `start({ full?, pasteDatasetId? })`. `retry` senza una run riparte con le opzioni dell'ultimo `start`.
  - `resolveFailure`, prima del ramo del 409 con `next`: con `running` porta allo stato `resumable` con `running: true`, `next` = la `part` del corpo e `done` = `partsBefore(part)`, senza altre richieste (in `offer`, `done` = `partsBefore(next)`, o tutte e tre con `next: null`); con `needsFull` porta a `failed` con quel motivo e `runId: null`.
  - Resta la regola: niente parte da un effetto.
- `components/dataset-section.tsx`, la ricerca a metà: all'apertura, insieme a `fetchLatestDataset`, `readResearchByTicker`: la sua `run`, quando c'è, va a `offer`, e `webDatasetAt` resta nello stato del componente (azzerato al cambio di titolo). Non è uno stato di `Lookup`: è un riquadro sopra la vista corrente (`reuse`, `empty` o `research`), mostrato quando lo stato dell'hook è `resumable`; sotto restano il dataset e «Usa questo dataset». Un errore di questa lettura non mostra niente e non blocca il resto. Nel riquadro la riga delle parti mostra ✓ sulle fatte e: se `running`, «Research running on another tab or request: wait and reload» / «Ricerca in corso su un'altra scheda o richiesta: aspetta e ricarica»; altrimenti il pulsante «Resume the research» / «Riprendi la ricerca» e, accanto, «Start over» / «Ricomincia». `partRowState` (:87-96) legge `done` anche da `resumable` (le altre parti restano in attesa: che una sia in corso lo dice la frase); in quello stato la riga delle parti di :382 non si disegna, la mostra il riquadro.
- L'incolla di una run ripresa: «Riprendi» e «Ricomincia» portano `Lookup` a `research` con `paste` = `pasteDatasetId` della `GET ?ticker=` e, come `seed`, i blocchi letti con `fetchDataset(id)` (`lib/dataset-client.ts:35`, oggi senza chiamanti); se quella lettura fallisce `seed` resta `undefined` e la ricerca prosegue. Da lì `finishResearch` (:274-289) fonde come oggi: nella catena normale l'incolla è già in `Lookup.research.paste`.
- «Rifai tutta la ricerca»: accanto ad «Aggiorna dati» (`datasetRefreshBtn`, :433 in `reuse`, :484 in `preview`), quando il dataset è `web` o `merged`, il pulsante secondario «Redo the whole research» / «Rifai tutta la ricerca» parte con `full: true` e lo stesso incolla da fondere. La pagina però propone un dataset solo se è recente (7 giorni, `types/dataset.ts:113`; dalla 19a mai se è precedente ai risultati), mentre la base non ha quel limite: perciò lo stesso pulsante c'è anche in `empty`, accanto a «Cerca i dati sul web», e in `reuse` su un incolla solo, quando `webDatasetAt` non è nullo; se quella lettura fallisce lì non c'è. `runResearch(paste, { full? })` passa a `start` anche `pasteDatasetId: paste?.id`. `onRedoResearch` dal profilo (:413, :468) parte già con `full: true`. Nessun comando ferma una catena in corso.
- La riga «Updating the dataset of {date}: the last two fiscal years» / «Aggiornamento del dataset del {date}: gli ultimi due esercizi» compare quando `updatingFrom` non è nullo: dalla prima risposta, cioè dopo i bilanci, e resta sulle parti seguenti e nella ripresa. Prima la pagina non lo sa: il modo dipende dal profilo, che il server decide all'avvio.
- Uno stato `failed` con `needsFull` mostra la frase del motivo (§ 4.3) e, al posto di «Riprova», il pulsante «Rifai tutta la ricerca», che chiama `runResearch(lookup.paste, { full: true })`.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: il prompt dell'aggiornamento riceve un anno (l'ultimo esercizio in archivio) e nient'altro del dataset vecchio; né cifre, né prezzo, né posizione.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: «riesposta» non lo dice il modello: lo calcola `updateDataset` confrontando due cifre pubblicate.
- **`DATASET_WARNING_CODES` prima della scrittura**: un `value_restated` salvato con la lista vecchia fa leggere `null` l'intero dataset.
- **`origin: "merged"` non si tocca**: continua a voler dire incolla più web, e la route dei dataset continua a rifiutare coppie diverse.
- **Una run ripresa a cavallo di una spec che cambia i modelli** si riprende sul successore (gli alias della 15).
- **Sotto i 240 s** (regola 16): la parte dei bilanci in aggiornamento legge un documento invece di due o tre: attesa sotto i 120 s; nessuna leva nuova (resta quella della 16a).
- **Migrazioni** (regola 12): additiva; si applica su Turso a fine sessione, col sì, prima del deploy.
- **I dataset non si cancellano** (T-247, la 20 lo scrive nella guida): l'aggiornamento crea una riga nuova, la base resta.
- **Il golden non cambia.**

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/update-dataset.test.ts` | `updateBaseOf`: i primi cinque casi di R3 (il sesto è della route); `updateDataset`: EBITDA pubblicato nel vecchio e calcolato nel nuovo → resta il vecchio, `mixed`, e per quell'anno né `ebitda_derived` né `value_restated`, anche con uno scarto oltre l'1 %; EBITDA calcolato nel vecchio e assente nel nuovo in un anno riletto → resta, col suo avviso; azioni dalla quotazione del vecchio non portate in un anno riletto, tenute col loro avviso in un anno solo vecchio; un prospetto tutto dal vecchio tiene la sua fonte; una fonte non verificata del vecchio ancora citata torna in `source_unverified` e in `unverifiedUrls`, una non più citata no; anno solo nel vecchio tenuto; campo nullo nel nuovo tenuto dal vecchio con `mixed`; ricavi 1.000 → 1.080 dello stesso anno → `value_restated` con «revenue: 1000 → 1080»; 1.000 → 1.005 nessun avviso; EBITDA derivato in una delle due non confrontato; vecchio in migliaia e nuovo in milioni riscalato prima del confronto; valute diverse → `needs_full`; stime e peer solo dal nuovo; multipli di un anno vecchio tenuti | confrontare prima di riscalare; leggere gli anni calcolati dopo la correzione della regola 2 |
| Puro | `__tests__/merge-datasets.test.ts` | `secondaryWarningsKept` tiene `value_restated` quando l'incolla non ha quel campo e la riga unita sì; lo lascia cadere quando la cifra è dell'incolla | non aggiungere il codice alla funzione |
| Puro | `__tests__/datasets-parse.test.ts` | un dataset con `value_restated` e `research.updatedFrom` si rilegge; uno salvato prima si rilegge senza | — |
| Contratto | `__tests__/research-contract.test.ts` | in aggiornamento il prompt dei bilanci dice «only the last 2 fiscal years» e l'anno in archivio, e non contiene una cifra; le altre parti sono identiche all'intera | passare il dataset al builder |
| Store | `__tests__/research-run-store.test.ts` | `claimResearchPart`: prima richiesta 1 riga, seconda entro 330 s 0 righe, dopo 331 s 1 riga; `saveResearchPart` azzera `partStartedAt`; la lettura per titolo prende la più recente entro 24 ore, ignora un altro utente e ignora una run creata prima dell'ultimo dataset `web` | togliere il confronto sul tempo |
| Route | `__tests__/research-route.test.ts` | avvio con base → `mode: "update"` e il prompt dell'aggiornamento; `full: true` → intera (il sesto caso di R3); in aggiornamento il prompt utente dei multipli elenca gli anni della base e quelli riletti, e nessuna cifra; chiusura con valuta cambiata → 409 `needsFull: "currency"` e la run cancellata; base illeggibile → 409 `needsFull: "base"`, nessun dataset salvato e il modello non chiamato; le azioni della quotazione scritte sul dataset unito; 409 «part running» con `running: true` e senza `next`; `GET ?ticker=` nei quattro casi (niente, a metà, in corso, a metà ma con un dataset `web` più recente → `runId: null`), e `webDatasetAt` in tutti: la data dell'ultimo `web` anche oltre i 7 giorni, `null` senza | chiamare `fillSharesFromQuote` prima dell'unione; togliere il confronto fra la run e l'ultimo dataset `web` |
| Client | `__tests__/dataset-client-research.test.ts` | `running` e `needsFull` del corpo arrivano su `ResearchPartError`; `full` e `pasteDatasetId` nel corpo d'avvio | — |
| Hook e componente | `__tests__/use-research-run.test.tsx`, `__tests__/dataset-section.test.tsx` | lo stato `resumable` non lancia niente da solo; `resume()` riparte dalla parte attesa, e con `next: null` richiede la chiusura con `estimates`; un 409 `running` non produce una seconda `continueResearch`; un 409 `needsFull` porta a `failed` senza run, e il suo pulsante chiama `start` con `full: true` e lo stesso incolla; dataset e run a metà insieme: il riquadro sopra, «Usa questo dataset» che funziona sotto; la lettura della run che fallisce non mostra niente; il pulsante «Rifai tutta la ricerca» manda `full: true` in `reuse` e in `preview`, e su un incolla solo e in `empty` c'è solo con `webDatasetAt`; una run a metà offerta in `research` (dopo un 409 `running`) mostra una riga delle parti sola, coi ✓ sulle fatte; la riga dell'aggiornamento dalla prima risposta con `mode: "update"`; l'incolla della run ripresa viene fuso | lanciare la ripresa in un effetto |
| e2e | `e2e/pages.spec.ts` | il seed guadagna una `ResearchRun` a metà, creata all'ora del seed, per un titolo nuovo in `TICKERS` e `QUOTE_STUBS`, senza dataset: la pagina mostra «Riprendi la ricerca»; la `GET` di lettura passa la guardia, un `POST` alla stessa route la fa ancora fallire (si prova nella pagina, e il test toglie la voce attesa da `forbiddenCalls`) | lasciar passare ogni metodo |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie di `/analyze` a 1280 e 390 nei quattro stati nuovi (run a metà da riprendere, sopra un dataset riusabile; run in corso altrove; «Rifai tutta la ricerca» accanto ad «Aggiorna dati» in `reuse`; lo stesso pulsante accanto a «Cerca i dati sul web», con un dataset `web` di oltre 7 giorni).
- **La run di confronto** (regola 17), col sì e il costo detto al lancio (stima: 2–3 $ più un terzo): sul database isolato appena preparato, `scripts/comparison-run.ts import` del dataset intero di ENI.MI che la 16a ha esportato nella cartella del giro, poi `research ENI.MI --update`: una ricerca in aggiornamento dello stesso titolo. **Dichiarato prima**: costo sotto la metà dell'intera; parte dei bilanci sotto i 120 s; le cifre dei due anni riletti uguali a quelle del dataset base (nessun `value_restated`, o solo quelli che il documento spiega: la pagina li elenca per campo, senza cifre del titolo nel repo). Poi, a metà di una seconda ricerca, si chiude la scheda dopo la parte dei bilanci e si riapre: la pagina deve offrire la ripresa e chiuderla.
- **Impatto su chi usa l'app**: «Aggiorna dati» costa e dura meno; una ricerca interrotta si riprende; una cifra riesposta si vede come avviso sul dataset, anche dopo la fusione con un incolla.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso e la run a pagamento, ciascuna col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_research_run_resume` su Turso (additiva: nessun dump obbligatorio, conteggi prima e dopo).
2. Rilettura: `PRAGMA table_info("ResearchRun")` con le tre colonne; `PRAGMA index_list("ResearchRun")` con l'indice nuovo.

## 9. Documentazione

- `doc/guide/dataset.md` § 5.3: l'aggiornamento (la base, le regole dell'unione, `value_restated`, `updatedFrom`), la ripresa (per titolo, 24 ore, solo se più recente dell'ultimo dataset `web`, il blocco della parte in corso); via «Nothing resumes a research once its tab is closed» (:71) e le due frasi sui limiti che questa spec chiude (:75: la seconda scheda che paga due volte; la riga che nessun client conosce).
- `CLAUDE.md § Not yet present`: si tolgono «No incremental refresh of a web dataset…» e «No resume of a web research after its tab was closed…» (D-224); «Last Updated». `AGENTS.md`: `update-dataset.ts` nella riga del suo gruppo; saldo zero.
- `doc/guide/collaudo.md` (:20): la guardia delle e2e lascia passare la sola `GET /api/ai/research`.
- Il commento di `use-research-run.ts:16-17` si riscrive al vero.
- Indice: C-41 guadagna la parte di questa spec; riga A9b con la migrazione nella colonna «Produzione».

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| L'avviso «ricerca interrotta: riprendila» | 19 (T-229 e) |
| L'elenco dei dataset di un titolo con ciò che cambia fra due | 20 (legge `updatedFrom` e `value_restated`) |
| L'aggiornamento nel comando | chiuso per scelta (§ 3): il comando rifà tutto |
| Aggiornare un dataset incollato | chiuso per scelta: un incolla si aggiorna incollando |

---

`/implementa doc/evoluzioni/16b-incrementale-e-ripresa.md` · Opus 5.6 · medium · L · una migrazione, un modulo puro di unione, la route della ricerca con due modi e un blocco sulla parte in corso, quattro stati nuovi a schermo e una run a pagamento.
