# 16b — La ricerca incrementale e la ripresa a scheda chiusa

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 26 rilievi, nessuna decisione.
> **Dipende da**: 16a unita (lo strumento di lettura, i bilanci per parte). **La usano**: 17 (le run di riscontro), 19a (la ricerca dopo i risultati aggiorna un dataset), 19b (l'avviso «ricerca interrotta»), 20 (lo storico legge `updatedFrom` e `value_restated`, e decide con `figuresDiffer` se una cifra è cambiata).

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
| R2 | Il dataset che ne esce tiene gli anni che la ricerca non ha riletto, prende dal nuovo ogni cifra che il nuovo ha, tiene la vecchia pubblicata dove il nuovo non l'ha o l'ha solo calcolata, rifà sulla riga unita ogni cifra calcolata di un anno riletto, porta con sé gli avvisi del vecchio che valgono ancora (cifre calcolate, azioni prese dalla quotazione, fonti non verificate o sconosciute, conflitti, riesposizioni), e segnala ogni cifra pubblicata cambiata oltre l'1 %, rapporti compresi, con un avviso suo, `value_restated`; un investimento scritto col segno opposto e lo stesso importo non è una cifra cambiata | `__tests__/update-dataset.test.ts` |
| R3 | La base non vale, e la ricerca è intera, se: non c'è un dataset `web`; ha meno di tre esercizi; è senza unità o valuta; il suo ultimo esercizio è più vecchio di due anni; è stato cercato per un altro profilo; nei suoi ultimi due esercizi non ha né le azioni diluite né l'EPS con l'utile netto; l'utente ha chiesto «rifai tutto» | i primi sei casi in `__tests__/update-dataset.test.ts` (`updateBaseOf`), il settimo in `__tests__/research-route.test.ts` (`full: true`) |
| R4 | Se il bilancio nuovo è in un'altra valuta o senza unità, se fra gli anni in archivio e quelli riletti manca un esercizio, se il numero di azioni è stato riesposto o non si può confrontare (nessun esercizio in comune, o nessuno con le azioni diluite, o l'EPS a parità di utile, da tutte e due le parti), o se la base non si legge più, la ricerca non salva un dataset di due anni: appena letti i bilanci, prima di pagare multipli e stime, chiede la ricerca intera con una frase sua, e un clic la avvia | `__tests__/update-dataset.test.ts` (`needsFullReason`), route test, `__tests__/use-research-run.test.tsx` |
| R5 | «Rifai tutta la ricerca» è a un clic, prima di partire, accanto ad «Aggiorna dati» e, quando esiste un dataset `web` più vecchio di quelli che la pagina propone, accanto a «Cerca i dati sul web»; finiti i bilanci, la riga della ricerca dice che sta aggiornando un dataset, e di che data | route test, componente |
| R6 | Riaprendo `/analyze` su un titolo con una ricerca a metà, più recente del suo ultimo dataset `web`, la pagina la mostra in un riquadro sopra il resto, con le parti fatte e un pulsante «Riprendi»; il dataset salvato resta usabile; niente parte da solo | route test, `__tests__/dataset-section.test.tsx`, `__tests__/use-research-run.test.tsx` |
| R7 | Una parte già in corso da meno di 330 s non si rilancia, e la chiusura nemmeno: la seconda richiesta riceve 409, la pagina dice da che ora si può riprendere e non la rimanda da sola; due richieste insieme non pagano la stessa parte né salvano due dataset | route test, store test, `__tests__/use-research-run.test.tsx`, `__tests__/dataset-section.test.tsx` |
| R8 | La ricerca ripresa fonde l'incolla scelto all'avvio | route test, componente |
| R9 | Nella run di confronto la ricerca incrementale di un titolo costa meno della metà di quella intera dello stesso titolo, e le cifre degli anni riletti coincidono | la run (col sì), `misure-16b.md` |
| R10 | Le note della ricerca restano accanto agli anni che descrivono: dopo un aggiornamento la valutazione e le lenti leggono, per gli anni in archivio, la nota della ricerca che li ha trovati, e la data | `__tests__/update-dataset.test.ts`, `__tests__/research-route.test.ts` |
| R11 | Un classificatore che non risponde, o un nuovo tentativo dei bilanci, non cambia il profilo già noto della società: l'aggiornamento di una banca resta un aggiornamento con le righe di una banca | `__tests__/research-route.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-239 (incrementale quando esiste un dataset precedente: l'ultimo bilancio, due esercizi, gli altri tenuti, le cifre riesposte segnalate; «rifai tutto» a un clic). La ripresa a scheda chiusa entra per D-224 (esito dell'elenco «Not yet present»).
- **Adottate qui, ribaltabili** (T-259):
  - **La base è l'ultimo dataset `web` del titolo**, qualunque sia il dataset in vista, mai un incolla né un fuso. Di un fuso in vista è di norma la metà web; se nel frattempo c'è un `web` più recente, vale quello.
  - **Il dataset aggiornato resta `origin: "web"`**, con `ResearchMeta.updatedFrom` = l'id della base. Nessuna origine nuova.
  - **Dove il nuovo non ha una cifra che il vecchio ha pubblicata per lo stesso anno, resta la vecchia**: una cifra pubblicata non sparisce perché una ricerca non l'ha ritrovata. Vale anche quando il nuovo ha solo una cifra calcolata dal codice: fra una pubblicata e una calcolata dello stesso anno resta la pubblicata.
  - **Una cifra calcolata non si eredita in un anno riletto**: il codice la rifà sulla riga unita, così usa sempre gli addendi che la riga mostra.
  - **«Riesposta» è una differenza oltre l'1 % fra due cifre pubblicate** dello stesso anno, a unità pareggiate, e più grande dell'arrotondamento con cui sono scritte; una cifra che una delle due ricerche ha calcolato (`ebitda_derived`, `fcf_derived`, `tbv_derived`) non si confronta.
  - **Gli investimenti (`capex`) si confrontano in valore assoluto** (2026-12-26): sono salvati col segno della pagina (−500 in un documento, 500 in un altro), e due cifre di segno opposto con lo stesso importo, entro la tolleranza, non sono una riesposizione. Per ogni altra cifra il segno conta: un utile che diventa perdita è cambiato.
  - **Una regola sola per dire se due cifre differiscono** (2026-12-26): `figuresDiffer`, esportata da `lib/datasets/update-dataset.ts`; la 20 la importa per lo storico, così l'avviso e lo storico non si contraddicono.
  - **Un avviso ereditato parla nell'unità della tabella** (2026-12-26): se il vecchio si riscala, si riscalano anche le cifre scritte nel `detail` dei suoi `value_restated` e `value_conflict`.
  - **Azioni riesposte: ricerca intera** (2026-12-26). Se nello stesso esercizio il numero di azioni differisce di oltre il 20 % fra la base e la ricerca nuova (`SHARES_RESTATED_TOLERANCE = 0.2`: un frazionamento, un raggruppamento), se le due non hanno un esercizio in comune, o se in nessuno di quelli in comune si possono confrontare le azioni diluite o l'EPS a parità di utile, l'aggiornamento si ferma subito dopo i bilanci e chiede la ricerca intera: gli anni che non rilegge resterebbero con utile, dividendo e azioni sulla base di prima, dentro la stessa tabella.
  - **Una base che non permette quel confronto non è una base** (2026-12-26): se nei suoi ultimi due esercizi mancano sia le azioni diluite sia l'EPS con l'utile netto, la ricerca è intera dall'avvio; altrimenti ogni aggiornamento pagherebbe i bilanci per poi chiedere la ricerca intera.
  - **Multipli, stime e peer vengono dal nuovo per intero**: sono dati di oggi. Dal vecchio restano solo i multipli degli anni che il nuovo non copre.
  - **Al modello vanno solo anni** (l'ultimo in archivio ai bilanci, l'elenco degli anni alle altre due parti), mai una cifra del dataset vecchio (la regola in testa a `research-prompt.ts:11-14` resta): il confronto è del codice.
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

`DATABASE_URL="file:./dev.db" npx prisma migrate dev --name research_run_resume`: tre `ALTER TABLE … ADD COLUMN` e un indice. `ResearchMeta` (`types/dataset.ts:150`) guadagna `updatedFrom?: string` e `yearNotes?: ResearchYearNotes[]` (`export type ResearchYearNotes = { years: number[]; researchedAt: string; notes: string }`, stesso file; § 4.2), opzionali anche nel lettore (`lib/datasets/parse.ts:51-75`). `DATASET_WARNING_CODES` (`parse.ts:22`) guadagna `"value_restated"` **prima di ogni scrittura**; con lui `lib/grounding/reconcile.ts` (l'unione dei codici), `WARNING_KEY` (`components/report/grounding-preview.tsx:41-61`) e due traduzioni: «Restated since the previous research» / «Cifra riesposta rispetto alla ricerca precedente», senza segnaposto: anno e `detail` li aggiungono già le superfici (`dataset-section.tsx:422-424`).

### 4.2 La base e l'unione (`lib/datasets/update-dataset.ts`, puro)

```ts
export const UPDATE_YEARS = 2;          // fiscal years an update reads
export const UPDATE_MAX_GAP_YEARS = 2;  // a base older than this is no base: two years cannot fill the hole
const RESTATED_TOLERANCE = 0.01;
const SHARES_RESTATED_TOLERANCE = 0.2; // the same year's count further apart than this is another basis (a split)

/** The dataset a new research updates, or null when the research must be whole. */
export function updateBaseOf(latestWeb: StoredDataset | null, profile: ValuationProfile, currentYear: number): StoredDataset | null {
  if (!latestWeb) return null;
  const { dataset, research } = latestWeb;
  const last = dataset.financials.at(-1)?.fiscalYear;
  if (last == null || dataset.financials.length < MIN_FISCAL_YEARS) return null;
  if (!dataset.meta.units || !dataset.meta.reportingCurrency) return null;
  if (currentYear - last > UPDATE_MAX_GAP_YEARS) return null;
  // without a share basis in the years the update rereads, needsFullReason could only answer "shares"
  if (!dataset.financials.slice(-UPDATE_YEARS).some(hasShareBasis)) return null;
  return (research?.profile ?? "operating") === profile ? latestWeb : null;
}

/** Whether a row can say on which share basis it stands; a zero counts as missing. */
function hasShareBasis(row: FiscalYearFinancials): boolean {
  return !!row.sharesDiluted || (!!row.eps && row.netIncome != null);
}

/** One side of a comparison: the year's row as its dataset stores it, the factor that brings it to
 *  the common units (1 when it is on them), whether its sharesOutstanding is the quote's. */
export type FigureSide = { row: FiscalYearFinancials; factor: number; hasQuoteShares: boolean };

/** Whether two figures of the same field and fiscal year differ: over RESTATED_TOLERANCE, beyond the
 *  rounding they are written with, capex by its amount alone. False when either is null. Which figures
 *  are worth comparing (published, not the quote's) is the caller's to say. */
export function figuresDiffer(field: FinancialField, before: FigureSide, after: FigureSide): boolean;

type Statements = Pick<GroundedFinancials, "meta" | "financials">;
/** "base" is the route's own: a base that no longer reads never gets here. */
export type UpdateRefusal = Exclude<NeedsFullReason, "base">;

/** Why the fresh statements cannot be joined to the previous ones, or null. The route asks it as soon
 *  as the statements are written, before the other two parts are paid; updateDataset asks it again. */
export function needsFullReason(previous: Statements, fresh: Statements): UpdateRefusal | null;

export type UpdateResult =
  | { kind: "updated"; dataset: GroundedFinancials; warnings: ReconciliationWarning[]; unverifiedUrls: string[] }
  | { kind: "needs_full"; reason: UpdateRefusal };

/** The previous dataset brought up to date with a research of its last years. `fresh` is the extract of
 *  combineResearchParts, before the quote's count of shares; `derived` the warnings stored with each. */
export function updateDataset(previous: FinancialDataset, fresh: GroundedFinancials, derived: { previous: ReconciliationWarning[]; fresh: ReconciliationWarning[] }): UpdateResult;

/** The notes of an updated dataset, each beside the fiscal years it describes, oldest first. */
export function updatedYearNotes(base: StoredDataset, fresh: { years: number[]; researchedAt: string; notes: string | null }): ResearchYearNotes[];
/** Those notes as the one text the valuation and the lenses read, or null when there are none. */
export function joinYearNotes(entries: readonly ResearchYearNotes[]): string | null;
```

Le regole di `updateDataset`, nell'ordine:

1. `needsFullReason`: il primo motivo che vale, in quest'ordine, e `updateDataset` risponde `needs_full` con quello.
   - Valute diverse (`sameCurrency`) → `"currency"`.
   - Un'unità ignota da una delle due parti → `"units"`.
   - Nell'unione manca un esercizio fra l'ultimo della base e l'ultimo del nuovo → `"gap"`: lo schema accetta anche una riga sola, e i controlli anno su anno leggono righe contigue come anni consecutivi.
   - Azioni riesposte, o non confrontabili → `"shares"`. Ogni anno in comune si confronta su `sharesDiluted`, a unità pareggiate, quando c'è da tutte e due le parti; se manca da una, su `eps`, quando c'è da tutte e due le parti e `netIncome` c'è in tutte e due ed è uguale entro l'1 % (`|nuovo − vecchio| / (|vecchio| || 1)`, a unità pareggiate); altrimenti quell'anno non è confrontabile. Uno zero in `sharesDiluted` o in `eps` vale come mancante. Il motivo vale se in un anno confrontabile lo scarto `|nuovo − vecchio| / |vecchio|` supera `SHARES_RESTATED_TOLERANCE`, e anche se nessun anno è confrontabile: perché le due parti non hanno un anno in comune, o perché in nessuno di quelli in comune ci sono le cifre per farlo. Un solo anno confrontabile e concorde basta per proseguire.

   Senza motivi, con unità diverse e note, il vecchio si riscala a quelle del nuovo (`rescale`, `merge-sources.ts:107`, da esportare).
2. `financials`: l'unione per `fiscalYear`, in ordine crescente. Un anno solo nel vecchio, o solo nel nuovo, resta com'è, con le sue fonti. Un anno in entrambi: campo per campo vince il nuovo quando non è `null`, altrimenti resta il vecchio, con tre eccezioni:
   - una cifra che nel nuovo è calcolata (EBITDA, flusso di cassa libero, patrimonio tangibile, per gli anni nel `detail` di `ebitda_derived`, `fcf_derived`, `tbv_derived`) non sostituisce una cifra pubblicata del vecchio, cioè non nullo e non elencato negli stessi avvisi suoi: resta la vecchia. `researchToDataset` calcola prima dell'unione: senza questa regola la cifra pubblicata sparirebbe in silenzio;
   - una cifra calcolata non si eredita in un anno riletto. Finita l'unione dei campi, in ogni anno presente in entrambi EBITDA, flusso di cassa libero e patrimonio tangibile che non vengono da una cifra pubblicata (di una delle due parti) si azzerano e si rifanno sulla riga unita, con le stesse funzioni di `researchToDataset` e la stessa scelta per profilo (`fresh.meta.profile`): l'espressione che sceglie le derivazioni (`lib/ai/research-to-dataset.ts:242`, coi rami della 13a e della 14) diventa una funzione esportata, `deriveMissingFigures(rows, profile): ReconciliationWarning[]`, che `researchToDataset` e `updateDataset` chiamano tutti e due. Così il calcolo usa sempre gli addendi che la riga mostra, e si fa anche quando un addendo viene dal vecchio e l'altro dal nuovo;
   - la `sharesOutstanding` che il vecchio aveva dalla quotazione (`shares_from_quote` di quell'anno) non si porta: il campo resta com'è nel nuovo.

   Le fonti, prospetto per prospetto, si scrivono prima di rifare i calcoli (una cifra calcolata azzerata non conta come rimasta dal vecchio): quella del nuovo, con `sources.mixed[kind]` vero se almeno un campo è rimasto dal vecchio. Un prospetto le cui cifre vengono tutte dal vecchio tiene la fonte e il `mixed` del vecchio. Se la fonte nuova è nulla e almeno un campo è rimasto dal vecchio, la fonte è quella del vecchio, con `mixed` vero.
3. Per ogni chiave di `STATEMENT_FIELD_KIND` (importi, cifre per azione e rapporti: mai un elenco a mano, così le righe aggiunte dalle 13a, 13b e 14 entrano da sole e la 20 segue la stessa regola) di un anno in entrambi per cui `figuresDiffer(field, before, after)` è vero (`before` e `after` sono le righe del vecchio e del nuovo com'erano prima dell'unione, il fattore del vecchio è quello del riscalo, quello del nuovo è 1), e con l'anno non elencato per quel campo in un avviso `*_derived` di una delle due parti (gli elenchi come arrivano in `derived`): un avviso `{ code: "value_restated", severity: "warn", fiscalYear, detail: "<campo>: <vecchio> → <nuovo>" }` (`severity` ammette solo `"warn"` e `"info"`, `lib/datasets/parse.ts:42`: un altro valore renderebbe illeggibile l'intero dataset). `sharesOutstanding` riempita dalla quotazione (`shares_from_quote`) non si confronta: cambia a ogni ricerca senza che la società abbia riesposto niente.

   `figuresDiffer` porta le due cifre alla stessa unità (`scaled`, `merge-sources.ts`, da esportare, per i soli campi sulla scala delle unità: `MONETARY_FINANCIAL_FIELDS`, `merge-sources.ts:48`, da esportare; mai EPS, dividendo per azione e percentuali) e risponde vero quando valgono tutte e due:
   - `|dopo − prima| / (|prima| || 1) > RESTATED_TOLERANCE` (lo stesso denominatore della fusione, `merge-sources.ts:159`: una cifra di prima a zero non divide per zero). Di `capex`, e solo di lui, si confrontano i valori assoluti, qui e nella condizione seguente: è salvato col segno della pagina, quindi −500 e 500 non sono una riesposizione, −500 e 600 sì (e il `detail` porta le due cifre col loro segno);
   - per i campi sulla scala delle unità, la differenza è più grande dell'arrotondamento. La precisione di una riga è mezza unità dell'ultimo decimale, contando il numero massimo di decimali fra le cifre di quella scala della riga intera (tranne la `sharesOutstanding` presa dalla quotazione, `hasQuoteShares`), non della cifra sola: JSON perde gli zeri finali. Si conta sulla riga com'è salvata e si moltiplica per il suo fattore. `|dopo − prima|` deve superare la maggiore delle due precisioni.
4. `multiples`: il nuovo; in più gli anni del vecchio che il nuovo non ha. `estimates`, `peers`, `meta` (unità, valuta, etichetta del periodo, profilo): il nuovo. `datasetMeta` lo scrive `saveFinancialDataset` (`lib/datasets/store.ts:29-39`), non l'unione.
5. Avvisi: quelli del nuovo, tranne i `*_derived` e i `source_unverified`, che si riscrivono; più quelli del vecchio che valgono ancora:
   - i `*_derived`, un avviso solo per codice, con gli anni in ordine crescente: quelli rifatti dalla regola 2, più gli anni calcolati che esistono solo nel nuovo o solo nel vecchio; senza anni l'avviso non c'è. È ciò che leggerà `derivedYearsOf`, che nasce dopo, con la 07b, e serve anche alla 20; qui gli anni si leggono dal `detail` (`"2023, 2024"`) con una funzione locale di `update-dataset.ts`, come fa `derivedYearsKept` (`merge-sources.ts:228`);
   - `shares_from_quote`, solo per un anno che il nuovo non ha;
   - `value_conflict` e `value_restated` del vecchio, letti dal campo che precede i due punti nel `detail`: se è un campo dei bilanci (`STATEMENT_FIELD_KIND`), solo quando l'anno è fra i `financials` del vecchio e non fra quelli del nuovo; se è un campo dei soli multipli, solo quando quell'anno di `multiples` viene dal vecchio (i multipli del nuovo coprono più anni dei suoi bilanci);
   - `source_unknown_id` del vecchio, solo per un anno dei `financials` che il nuovo non ha e la cui riga ha ancora almeno una fonte nulla.

   Se il vecchio è stato riscalato, il `detail` di ogni `value_conflict` e `value_restated` che gli resta passa da `rescaleWarningDetail(detail: string, factor: number): string` (nuova, esportata da `merge-sources.ts`): se il campo che precede i due punti è in `MONETARY_FINANCIAL_FIELDS` o in `MONETARY_MULTIPLE_FIELDS`, ogni numero dopo i due punti si moltiplica per il fattore con `scaled`; altrimenti il testo resta com'è. Così ogni avviso di un dataset è nell'unità del dataset, anche dopo più aggiornamenti, e la fusione con l'incolla lo riscala col fattore giusto. Le etichette di un dataset `web` sono solo «(web)»: nel testo non ci sono altri numeri.

   `source_unverified` e `unverifiedUrls` si ricalcolano dalle righe unite, come fa la fusione: le fonti `web` non verificate che citano (`citedSources`, `merge-sources.ts:199`, da esportare col parametro `GroundedFinancials`), più la fonte non verificata del vecchio quando un campo rimasto dal vecchio sta in un prospetto che cita il nuovo. `closeRun` scrive `unverifiedUrls` in `research.unverifiedSources`.

**La fusione con l'incolla** (`secondaryWarningsKept`, `merge-sources.ts:257`): con un incolla il dataset che si usa è quello fuso, e oggi l'avviso nuovo si perderebbe lì. Tiene `value_restated` quando il campo nominato nel `detail` (ciò che precede i due punti) è nullo nella riga dell'incolla di quell'anno e pieno nella riga unita: la regola di `isCountKept` (:277). Se l'unità del web è diversa da quella del dataset fuso e il campo è in `MONETARY_FINANCIAL_FIELDS` (azioni comprese), i due numeri del `detail` si riscalano con `rescaleWarningDetail` e il fattore della fusione (`UNIT_SCALE[secondary.meta.units] / UNIT_SCALE[merged.meta.units]`): accanto a una tabella in migliaia l'avviso parla in migliaia. Gli altri campi restano come sono.

**Le note per anno.** Che cosa sia l'EBITDA di una ricerca (rettificato o contabile) sta solo nelle sue note, e le note arrivano alla valutazione e alle lenti: quelle degli anni in archivio non si perdono. `updatedYearNotes` parte dalle voci della base (`research.yearNotes`; senza, una voce sola con tutti i suoi esercizi, la sua data e le sue `notes`, se ci sono), lascia a ciascuna i soli anni che il nuovo non ha riletto, toglie quelle rimaste senza anni, e aggiunge in coda la voce della ricerca nuova coi suoi anni, se ha note. `joinYearNotes` ne fa un testo, dalla più vecchia: «FY2021–FY2023 (research of 2026-12-26): <note>», voci separate da « · » (un anno solo «FY2021»; anni non contigui separati da virgole). Una ricerca intera non scrive `yearNotes` e le sue `notes` restano come oggi.

### 4.3 La route (`app/api/ai/research/route.ts`)

- Corpo d'avvio: `{ ticker, full?: boolean, pasteDatasetId?: string }` (`.strict()`). All'avvio, nell'ordine:
  1. `const latestWeb = await latestWebDataset(userId, ticker)` (nuova in `lib/datasets/store.ts`: come `latestFinancialDataset`, con `origin: "web"`);
  2. il profilo, **una volta sola, in `start`**: `userChosenProfile`, poi il classificatore. Se `userChosenProfile` è nullo e il classificatore rende `profileSource: "default"`, e `latestWeb` ha nei metadati un `profileSource` diverso da `default`, valgono i suoi tre campi (`profile`, `profileSource`, `profileReason`), anche con `full: true`: un classificatore che non risponde non cambia il profilo già noto della società. Il profilo si passa a `runPart`, che non lo richiede;
  3. `const base = body.full ? null : updateBaseOf(latestWeb, profile.profile, new Date().getUTCFullYear())`;
  4. `startResearchRun` scrive `baseDatasetId`, `pasteDatasetId` e `partStartedAt` = adesso.

  La risposta d'avvio e quella di ogni parte guadagnano `mode: ResearchMode` e, in `update`, `baseCreatedAt`.
- **La base si rilegge** (`getFinancialDataset(userId, run.baseDatasetId)`) in ogni richiesta `{ runId, part }` di una run che ne ha una, prima di chiamare il modello. Se non si legge, la run si cancella e la risposta è 409 `needsFull: "base"`.
- **Un nuovo tentativo dei bilanci** (`{ runId, part: "statements" }`) su una run con `baseDatasetId`: il profilo è `userChosenProfile`, altrimenti quello della base (i tre campi di `base.dataset.meta`) quando il suo `profileSource` è presente e diverso da `default`, senza richiamare il classificatore: un suo timeout direbbe `operating` e cambierebbe il profilo a metà. Con una base mai decisa il profilo si decide come all'avvio. Se il profilo così ottenuto è diverso da `base.research?.profile ?? "operating"`, la route azzera `baseDatasetId` sulla run (`clearResearchBase`) e la ricerca è intera (`mode: "full"`). Senza `baseDatasetId` il nuovo tentativo decide il profilo come all'avvio.
- La parte dei bilanci: `buildResearchSystemPrompt({ currentDate, part, profile, update })` con `update?: { lastFiscalYear: number } | null` (opzionale: `ricerca-prompt` del comando e i test di contratto non lo passano). In aggiornamento il blocco «WHAT TO COLLECT» (`research-prompt.ts:173`) comincia con

```
WHAT TO COLLECT — an UPDATE: the dataset on file ends with fiscal year ${lastFiscalYear}. Collect only the last ${UPDATE_YEARS} fiscal years the company has published (the newest and the one before it, as the NEWEST document states them: a restated comparative is the figure to take), group/consolidated, same basis. Do not collect earlier years.
```

  e le righe per profilo dicono «for those ${UPDATE_YEARS} fiscal years» al posto di `PROFILE_ROWS_YEARS`. Lo schema della parte accetta già due righe (`financials … .min(1).max(8)`, `lib/ai/research-schema.ts:131`).
- Le parti dopo i bilanci, in aggiornamento: `userPromptOf` (:100-106) passa come `fiscalYears` l'unione, crescente, degli anni della base e di quelli riletti. Solo gli anni, nessuna cifra: senza, il prompt nominerebbe due esercizi accanto a un sistema che chiede i multipli degli ultimi cinque.
- **Il controllo dopo i bilanci.** In aggiornamento, appena scritto il record dei bilanci e prima di rispondere con `next`, la route chiama `needsFullReason(base.dataset, combineResearchParts(run.records).extract)` sulla run riletta (`combineResearchParts` accetta le altre due parti ancora nulle). Se serve la ricerca intera cancella la run e risponde subito 409 `needsFull`: multipli e stime non si pagano. Il controllo dentro `updateDataset` resta come rete.
- La chiusura (la richiesta che scrive il terzo record): con `baseDatasetId`, nell'ordine `combineResearchParts`, `updateDataset(base.dataset, combined.extract, { previous: base.warnings, fresh: combined.warnings })`, poi `fillSharesFromQuote` **sul dataset unito** (prima dell'unione il conto di oggi coprirebbe una cifra pubblicata nel vecchio). `updated` → si salva un dataset `web` con `research.updatedFrom`, `research.unverifiedSources = unverifiedUrls`, `research.yearNotes = updatedYearNotes(base, { years, researchedAt, notes })` (gli anni di `combined.extract.financials`, adesso in ISO, le note di `researchPartsSummary`) e `research.notes = joinYearNotes(research.yearNotes)`, il testo che valutazione e lenti leggono già; `needs_full` → la route **cancella la run** e risponde 409 `{ error, needsFull: <motivo> }`, col motivo di tipo `NeedsFullReason = "currency" | "units" | "gap" | "shares" | "base"` (in `types/dataset.ts`). `"base"` lo scrive la route, non `updateDataset`. Nessun dataset di due anni si salva.
- Le frasi, una per motivo, che la pagina sceglie dal `needsFull`:
  - `currency`: «The company now reports in another currency: run the whole research.» / «La società ora pubblica in un'altra valuta: rifai tutta la ricerca.»
  - `units`: «This research did not say in which unit its figures are: run the whole research.» / «Questa ricerca non ha detto in che unità sono le cifre: rifai tutta la ricerca.»
  - `gap`: «The research did not find one of the years in between: run the whole research.» / «La ricerca non ha trovato uno degli esercizi di mezzo: rifai tutta la ricerca.»
  - `shares`: «The number of shares was restated, or cannot be compared: run the whole research.» / «Il numero di azioni è stato riesposto, o non si può confrontare: rifai tutta la ricerca.»
  - `base`: «The dataset to update can no longer be read: run the whole research.» / «Il dataset da aggiornare non si legge più: rifai tutta la ricerca.»
- **L'ordine di una richiesta `{ runId, part, skip? }`**:
  1. lettura della run (assente → 404, come oggi);
  2. controllo d'ordine (409 con `next`, come oggi); con i tre record già scritti la richiesta è la sola chiusura, e passa anch'essa dai punti seguenti;
  3. `claimResearchPart(userId, runId, now)` (nuova, in `research-run-store.ts`): un `updateMany` che scrive `partStartedAt = now` solo dove è `null` o più vecchio di `RESEARCH_PART_RETRY_AFTER_MS` (330 s, lo stesso tempo di `RUN_RETRY_AFTER_MS`, `lib/report/run-status.ts:23`);
  4. **rilettura della run**: se non c'è più → 404. Con 0 righe prenotate → 409 `running` (sotto), o 409 con `next` se nel frattempo la prenotazione altrui è stata liberata. Con la prenotazione presa, se la parte attesa non è più quella della prima lettura, si libera la prenotazione e si risponde 409 con `next`;
  5. la base, il modello, il record, la chiusura.

  Vale anche per `skip`. All'avvio la riga nasce già prenotata.
- **Il 409 `running`** è `{ error: "part running", runId, part, running: true, retryAt, mode, baseCreatedAt }`, **senza `next`**: per il client un 409 con `next` vuol dire «riparti subito da lì» (`use-research-run.ts:51`), e rimanderebbe la richiesta tre volte. `retryAt` è `partStartedAt` + 330 s, in ISO: una funzione tagliata a 300 s non esegue codice finale e lascia la prenotazione scritta, quindi la pagina deve sapere quando scade.
- **La prenotazione copre l'intera richiesta, chiusura compresa.** La libera un solo punto, un `finally` della route (avvio compreso), con `releaseResearchPart(userId, runId, startedAt)`: un `updateMany` che azzera `partStartedAt` solo se vale ancora l'istante scritto da questa richiesta (0 righe se la run è stata cancellata o se un'altra l'ha ripresa). `saveResearchPart` non tocca `partStartedAt`.
- `GET /api/ai/research?ticker=<T>` (accanto a `?runId=`): fra le run dell'utente per quel titolo create da meno di 24 ore e dopo l'ultimo dataset `web` del titolo (`latestWebDataset`; senza, vale il solo tempo), la più recente **fra quelle che** hanno il record dei bilanci o una parte in corso (`partStartedAt` di meno di 330 s): una run morta prima dei bilanci non ne nasconde una precedente che si può riprendere. Risponde `ResearchResume & { webDatasetAt }`; senza una run `{ runId: null, webDatasetAt }`. `webDatasetAt: string | null` è il `createdAt` di quel dataset, di qualunque età. Non chiama il modello e non scrive.
- **I tipi e le funzioni**:
  - `types/dataset.ts`: `export type ResearchMode = "update" | "full"`; `export type ResearchResume = { runId: string; next: ResearchPart | null; running: boolean; retryAt: string | null; mode: ResearchMode; baseCreatedAt: string | null; pasteDatasetId: string | null; startedAt: string }`, con `startedAt` = `createdAt` della run (non `partStartedAt`), `retryAt` nullo senza una parte in corso e `baseCreatedAt` nullo anche quando la base non si legge più;
  - `lib/datasets/research-run-store.ts`: `ResearchRunRow` guadagna `partStartedAt: Date | null`, `baseDatasetId: string | null`, `pasteDatasetId: string | null`, e `startResearchRun` li riceve nel suo `input`; `claimResearchPart(userId: string, runId: string, now: Date): Promise<number>` (le righe prenotate); `releaseResearchPart(userId: string, runId: string, startedAt: Date): Promise<void>`; `clearResearchBase(userId: string, runId: string): Promise<void>`; `latestResumableRun(userId: string, ticker: string, latestWebAt: Date | null, now: Date): Promise<(ResearchRunRow & { records: ResearchPartRecords }) | null>`. `next`, `running`, `retryAt` e `mode` (`update` quando `baseDatasetId` non è nullo) li calcola la route.

### 4.4 Il client

- `lib/dataset-client.ts`: `startResearch(ticker, options?: { full?: boolean; pasteDatasetId?: string })`; `readResearchByTicker(ticker): Promise<{ run: ResearchResume | null; webDatasetAt: string | null }>`; `ResearchStep` guadagna `mode: ResearchMode` e `baseCreatedAt?: string`; `ResearchPartError` guadagna `running: boolean`, `retryAt: string | null`, `mode: ResearchMode | null`, `baseCreatedAt: string | null` e `needsFull: NeedsFullReason | null`, letti dal corpo.
- `e2e/support/test.ts` `installNetworkGuards` (:82, il rifiuto di `/api/ai/**` a :103): una `GET` con percorso esatto `/api/ai/research` passa (`route.continue()`: non chiama il modello e non scrive); ogni altro metodo e ogni altra `/api/ai/**` restano rifiutati e registrati. Senza, ogni test che apre `/analyze` fallirebbe. Si aggiorna il commento in testa al file.
- `components/use-research-run.ts`:
  - `ResearchRunState` guadagna `{ kind: "resumable"; runId; next: ResearchPart | null; done: ResearchPart[]; running: boolean; retryAt: string | null; mode: ResearchMode }`; `failed` guadagna `needsFull: NeedsFullReason | null`; `running`, `failed` e `resumable` guadagnano `updatingFrom: string | null` (la `baseCreatedAt` della prima risposta con `mode: "update"`, o della run ripresa).
  - Azioni nuove: `offer(run: ResearchResume)`, che porta allo stato `resumable` senza mandare richieste e non fa niente con una catena in volo; `resume()`, da `resumable` senza `running` o con `retryAt` passato: riparte da `next` con la stessa catena di `retry`, e con `next: null` richiede la sola chiusura mandando `part: "estimates"` (la route chiude senza modello, `route.ts:281-282`); `start({ full?, pasteDatasetId? })`. `retry` senza una run riparte con le opzioni dell'ultimo `start`.
  - `resolveFailure`, prima del ramo del 409 con `next`: con `running` porta allo stato `resumable` con `running: true`, `retryAt`, `mode` e `baseCreatedAt` del corpo, `next` = la `part` del corpo e `done` = `partsBefore(part)`, senza altre richieste (in `offer`, `done` = `partsBefore(next)`, o tutte e tre con `next: null`); con `needsFull` porta a `failed` con quel motivo e `runId: null`.
  - Resta la regola: niente parte da un effetto.
- `components/dataset-section.tsx`, la ricerca a metà: all'apertura, insieme a `fetchLatestDataset`, `readResearchByTicker`: la sua `run`, quando c'è, va a `offer`, e `webDatasetAt` resta nello stato del componente (azzerato al cambio di titolo). Non è uno stato di `Lookup`: è un riquadro sopra la vista corrente (`reuse`, `empty` o `research`), mostrato quando lo stato dell'hook è `resumable`; sotto restano il dataset e «Usa questo dataset». Un errore di questa lettura non mostra niente e non blocca il resto. Nel riquadro la riga delle parti mostra ✓ sulle fatte e: se `running` e finché `retryAt` non è passato, la frase «A part of this research is still running, or was cut: you can resume it at {time}» / «Una parte di questa ricerca è ancora in corso, o si è interrotta: puoi riprenderla alle {ora}» (ora e minuti locali) e nessun pulsante, che compaiono da soli passato quell'istante (un timer nel componente, nessuna richiesta); altrimenti il pulsante «Resume the research» / «Riprendi la ricerca» e, accanto, «Start over» / «Ricomincia». `partRowState` (:87-96) legge `done` anche da `resumable` (le altre parti restano in attesa: che una sia in corso lo dice la frase); in quello stato la riga delle parti di :382 non si disegna, la mostra il riquadro.
- **I pulsanti sotto il riquadro.** Con lo stato `resumable`, `running: true` e `retryAt` non ancora passato, ogni pulsante che avvia una ricerca (cerca, aggiorna, rifai tutta la ricerca, rifai per il profilo) è disattivato: la prenotazione è della run, non del titolo, e un avvio nuovo pagherebbe di nuovo i bilanci. «Usa questo dataset» e i pulsanti dell'incolla restano attivi. Passato `retryAt`, o con `running: false`, sono tutti attivi: avviare una ricerca vale «Ricomincia».
- L'incolla di una run ripresa: «Riprendi» e «Ricomincia» portano `Lookup` a `research` con `paste` = `pasteDatasetId` della `GET ?ticker=` e, come `seed`, i blocchi letti con `fetchDataset(id)` (`lib/dataset-client.ts:35`, oggi senza chiamanti); se quella lettura fallisce `seed` resta `undefined` e la ricerca prosegue. Da lì `finishResearch` (:274-289) fonde come oggi: nella catena normale, e quando lo stato `resumable` viene da un 409, l'incolla è già in `Lookup.research.paste`.
- **«Ricomincia» rifà la stessa specie di ricerca**: chiama `runResearch(paste, { full: mode === "full" })`, col `mode` dello stato `resumable` (dalla `GET ?ticker=` o dal 409 `running`): una ricerca intera ricomincia intera, un aggiornamento come aggiornamento.
- «Rifai tutta la ricerca»: accanto ad «Aggiorna dati» (`datasetRefreshBtn`, :433 in `reuse`, :484 in `preview`), quando il dataset è `web` o `merged`, il pulsante secondario «Redo the whole research» / «Rifai tutta la ricerca» parte con `full: true` e lo stesso incolla da fondere. La pagina però propone un dataset solo se è recente (7 giorni, `types/dataset.ts:113`; dalla 19a mai se è precedente ai risultati), mentre la base non ha quel limite: perciò lo stesso pulsante c'è anche in `empty`, accanto a «Cerca i dati sul web», e in `reuse` su un incolla solo, quando `webDatasetAt` non è nullo; se quella lettura fallisce lì non c'è. `runResearch(paste, { full? })` passa a `start` anche `pasteDatasetId: paste?.id`. `onRedoResearch` dal profilo (:413, :468) parte già con `full: true`. Nessun comando ferma una catena in corso.
- La riga «Updating the dataset of {date}: the last two fiscal years» / «Aggiornamento del dataset del {date}: gli ultimi due esercizi» compare quando `updatingFrom` non è nullo: dalla prima risposta, cioè dopo i bilanci, e resta sulle parti seguenti e nella ripresa. Prima la pagina non lo sa: il modo dipende dal profilo, che il server decide all'avvio.
- Uno stato `failed` con `needsFull` mostra la frase del motivo (§ 4.3) e, al posto di «Riprova», il pulsante «Rifai tutta la ricerca», che chiama `runResearch(lookup.paste, { full: true })`.

### 4.5 Lo script di confronto (`scripts/comparison-run.ts`)

`researchStartBody(ticker: string, update: boolean)`, esportata e pura, dà `{ ticker }` con `update` e `{ ticker, full: true }` senza; `runResearch(ticker: string, { update = false }: { update?: boolean } = {})` la usa per il primo invio; testata, uso e `main` guadagnano `research <ticker> [--update]`.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: il prompt dei bilanci riceve l'ultimo esercizio in archivio, quello delle altre due parti l'elenco degli anni (base e riletti); del dataset vecchio nient'altro: né cifre, né prezzo, né posizione.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: «riesposta» non lo dice il modello: lo calcola `updateDataset` confrontando due cifre pubblicate.
- **`DATASET_WARNING_CODES` prima della scrittura**: un `value_restated` salvato con la lista vecchia fa leggere `null` l'intero dataset.
- **Limite: la base di calcolo degli anni in archivio.** Al modello non si dice su quale base sono calcolati EBITDA ed EBIT degli anni in archivio: un cambio di base si vede da `value_restated` solo quando la cifra di un esercizio in comune è pubblicata in tutte e due le ricerche; altrimenti lo dicono solo le note per anno.
- **`origin: "merged"` non si tocca**: continua a voler dire incolla più web, e la route dei dataset continua a rifiutare coppie diverse.
- **Una run ripresa a cavallo di una spec che cambia i modelli** si riprende sul successore (gli alias della 15).
- **Sotto i 240 s** (regola 16): la parte dei bilanci in aggiornamento legge un documento invece di due o tre: attesa sotto i 120 s; nessuna leva nuova (resta quella della 16a).
- **Migrazioni** (regola 12): additiva; si applica su Turso a fine sessione, col sì, prima del deploy.
- **I dataset non si cancellano** (T-247, la 20 lo scrive nella guida): l'aggiornamento crea una riga nuova, la base resta.
- **Il golden non cambia.**

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/update-dataset.test.ts` | `updateBaseOf`: i primi sei casi di R3 (il settimo è della route), e una base col solo EPS e l'utile netto, senza azioni diluite, è una base; ogni riga dei casi che seguono ha le azioni diluite uguali da tutte e due le parti, salvo dove il caso dice altro; `needsFullReason` e `updateDataset`: valute diverse → `currency`; nuovo senza unità → `units`; base fino al 2024 e nuovo solo 2026, o nuovo 2024 e 2026 → `gap`; base fino al 2024 e nuovo 2024 e 2025 → `updated`; base fino al 2024 e nuovo 2025 e 2026 (nessun anno in comune) → `shares`; azioni diluite 100 → 1.000 nello stesso anno → `shares`; 100 → 103 → `updated` con `value_restated`; azioni assenti da una parte, EPS 5 → 0,5 e utile uguale → `shares`; azioni assenti da una parte, EPS 5 → 5,1 e utile 1.000 → 1.100 nel solo anno in comune → `shares`; né azioni né EPS nell'anno in comune → `shares`; due anni in comune, uno senza azioni né EPS e l'altro con le azioni uguali → `updated`; EBITDA pubblicato nel vecchio e calcolato nel nuovo → resta il vecchio, `mixed`, e per quell'anno né `ebitda_derived` né `value_restated`, anche con uno scarto oltre l'1 %; vecchio EBIT 100, ammortamenti 50, EBITDA 150 calcolato, e nuovo EBIT 130 senza ammortamenti → EBITDA 180 e l'anno in `ebitda_derived`; nuovo col solo EBIT e vecchio coi soli ammortamenti → EBITDA calcolato; EBITDA calcolato in un anno solo vecchio e in uno solo nuovo → un `ebitda_derived` con tutti e due gli anni; azioni dalla quotazione del vecchio non portate in un anno riletto, tenute col loro avviso in un anno solo vecchio; un prospetto tutto dal vecchio tiene la sua fonte; una fonte non verificata del vecchio ancora citata torna in `source_unverified` e in `unverifiedUrls`, una non più citata no; anno solo nel vecchio tenuto; campo nullo nel nuovo tenuto dal vecchio con `mixed`; ricavi 1.000 → 1.080 dello stesso anno → `value_restated` con «revenue: 1000 → 1080»; 1.000 → 1.005 nessun avviso; `cet1Ratio` 15,2 → 13,8 → `value_restated` con «cet1Ratio: 15.2 → 13.8»; EBITDA derivato in una delle due non confrontato; vecchio in migliaia e nuovo in milioni riscalato prima del confronto; minoranze 3.420 migliaia → 3 milioni in una riga tutta di interi, nessun avviso; EPS 2,0 → 2,4, avviso; ricavi 1,0 → 1,08 miliardi in una riga con altre cifre a due decimali, avviso; `capex` −500 → 500 e −500 → 503, nessun avviso; −500 → 600, avviso con «capex: -500 → 600»; utile netto −500 → 500, avviso; `figuresDiffer` da sola: una cifra nulla da una parte → falso, `sharesOutstanding` con molti decimali e `hasQuoteShares` non cambia la precisione della riga; vecchio in migliaia e nuovo in milioni: un `value_restated` del vecchio «revenue: 1000000 → 1080000» su un anno non riletto esce «revenue: 1000 → 1080», uno su `eps` non cambia; del vecchio: conflitto sui ricavi 2022 tenuto quando il 2022 non è riletto; conflitto sul `pe` 2022 lasciato cadere quando il nuovo ha i multipli 2022; `source_unknown_id` 2022 tenuto; `value_restated` 2024 tenuto su una catena in cui il 2024 non è più riletto; `updatedYearNotes` e `joinYearNotes`: una catena A→B→C in cui B e C rileggono gli stessi due anni tiene le note di A per gli anni di A e lascia cadere quelle di B; una base senza note non fa una voce; stime e peer solo dal nuovo; multipli di un anno vecchio tenuti | confrontare prima di riscalare; confrontare `capex` col segno; confrontare in valore assoluto ogni campo; trattare come concorde un anno non confrontabile; togliere `hasShareBasis` da `updateBaseOf`; copiare il `detail` del vecchio senza riscalarlo; ereditare la cifra calcolata; leggere gli anni calcolati della regola 3 dagli avvisi riscritti dalla regola 5 invece che da `derived`; ciclare su `MONETARY_FINANCIAL_FIELDS`; contare i decimali della sola cifra; confrontare solo il primo esercizio del nuovo; filtrare tutti i codici del vecchio sui soli anni dei bilanci; tenere le note della sola base immediata |
| Puro | `__tests__/merge-datasets.test.ts` | `secondaryWarningsKept` tiene `value_restated` quando l'incolla non ha quel campo e la riga unita sì; lo lascia cadere quando la cifra è dell'incolla; incolla in migliaia e web in milioni: «revenue: 1000 → 1080» esce «revenue: 1000000 → 1080000», una `eps` non cambia | non aggiungere il codice alla funzione; copiare il `detail` senza riscalarlo |
| Puro | `__tests__/datasets-parse.test.ts` | un dataset con `value_restated`, `research.updatedFrom` e `research.yearNotes` si rilegge con tutti e tre; uno salvato prima si rilegge senza | togliere `value_restated` da `DATASET_WARNING_CODES`; togliere `updatedFrom` da `researchMetaSchema` |
| Contratto | `__tests__/research-contract.test.ts` | in aggiornamento il prompt dei bilanci dice «only the last 2 fiscal years» e l'anno in archivio, e differisce da quello intero solo nella riga d'apertura di WHAT TO COLLECT e negli anni delle righe per profilo; i prompt di sistema delle altre parti sono identici a quelli dell'intera | lasciare `PROFILE_ROWS_YEARS` nelle righe per profilo |
| Store | `__tests__/research-run-store.test.ts` | `claimResearchPart`: prima richiesta 1 riga, seconda entro 330 s 0 righe, dopo 331 s 1 riga; `releaseResearchPart` azzera solo la propria prenotazione e `saveResearchPart` non la tocca; `latestResumableRun` prende la più recente entro 24 ore, ignora un altro utente e ignora una run creata prima dell'ultimo dataset `web`; A coi bilanci, B più recente senza bilanci e con `partStartedAt` di 400 s fa → A; con `partStartedAt` di 100 s fa → B | togliere il confronto sul tempo; liberare senza guardare l'istante; prendere la più recente e poi controllare i bilanci |
| Route | `__tests__/research-route.test.ts` | avvio con base → `mode: "update"`, il prompt dell'aggiornamento e `decideProfile` chiamato una volta sola; `full: true` → intera (il settimo caso di R3); classificatore in errore con una base `financial` decisa dal classificatore → `mode: "update"` e il prompt con le righe della banca; con una base mai decisa → `operating`, `default`, come oggi; nuovo tentativo dei bilanci con base → il prompt dell'aggiornamento e `decideProfile` non richiamato (con una base mai decisa, richiamato); con un profilo scelto nel frattempo diverso → `mode: "full"`; con la base illeggibile → 409 `needsFull: "base"`, run cancellata, modello non chiamato; in aggiornamento il prompt utente dei multipli elenca gli anni della base e quelli riletti; con una base i cui ricavi sono 987654, quella cifra non compare né in `system` né in `messages` di nessuna delle tre parti; valuta cambiata → 409 `needsFull: "currency"` alla risposta dei bilanci, run cancellata, modello chiamato una volta sola; lo stesso con le azioni riesposte (`shares`); base illeggibile prima di una parte dopo i bilanci → 409 `needsFull: "base"`, nessun dataset salvato e il modello non chiamato; alla chiusura le azioni della quotazione scritte sul dataset unito, `research.yearNotes` con la voce della base e `research.notes` composto; 409 «part running» con `running: true`, `retryAt` e `mode`, senza `next`; parte scritta da un'altra richiesta fra la lettura e la prenotazione → modello non chiamato e 409 con `next`; run cancellata → 404, non `running`; due chiusure insieme → un solo `saveFinancialDataset`, la seconda 409 `running`; una parte fallita lascia `partStartedAt` nullo; `GET ?ticker=` nei quattro casi (niente, a metà, in corso con `retryAt`, a metà ma con un dataset `web` più recente → `runId: null`), e `webDatasetAt` in tutti: la data dell'ultimo `web` anche oltre i 7 giorni, `null` senza | chiamare `fillSharesFromQuote` prima dell'unione; togliere il confronto fra la run e l'ultimo dataset `web`; usare il profilo non deciso; aggiungere i ricavi della base a `userPromptOf`; controllare la valuta solo alla chiusura; togliere la rilettura della run dopo la prenotazione; liberare la prenotazione in `saveResearchPart` |
| Client | `__tests__/dataset-client-research.test.ts` | `running`, `retryAt`, `mode` e `needsFull` del corpo arrivano su `ResearchPartError`; `full` e `pasteDatasetId` nel corpo d'avvio | non leggere `running` dal corpo del 409 |
| Hook e componente | `__tests__/use-research-run.test.tsx`, `__tests__/dataset-section.test.tsx` | lo stato `resumable` non lancia niente da solo; `resume()` riparte dalla parte attesa, e con `next: null` richiede la chiusura con `estimates`; un 409 `running` non produce una seconda `continueResearch`; un 409 `needsFull` porta a `failed` senza run, e il suo pulsante chiama `start` con `full: true` e lo stesso incolla; dataset e run a metà insieme: il riquadro sopra, «Usa questo dataset» che funziona sotto; la lettura della run che fallisce non mostra niente; il pulsante «Rifai tutta la ricerca» manda `full: true` in `reuse` e in `preview`, e su un incolla solo e in `empty` c'è solo con `webDatasetAt`; una run a metà offerta in `research` (dopo un 409 `running`) mostra una riga delle parti sola, coi ✓ sulle fatte; la riga dell'aggiornamento dalla prima risposta con `mode: "update"`; l'incolla della run ripresa viene fuso; `running` con `retryAt` futuro → la frase con l'ora e nessun pulsante, con `retryAt` passato → il pulsante c'è e nessuna richiesta è partita da sola; «Ricomincia» su una run `mode: "full"` manda `full: true`, su una `update` no; con dataset riusabile e run `running: true`, «Aggiorna dati» e «Rifai tutta la ricerca» sono disattivati e «Usa questo dataset» no, con `running: false` sono attivi | lanciare la ripresa in un effetto; disattivare guardando solo `researching` |
| Script | `__tests__/comparison-run.test.ts` | `researchStartBody`: il corpo d'avvio con e senza `--update` | togliere `full: true` |
| e2e | `e2e/pages.spec.ts` | il seed guadagna una `ResearchRun` a metà, creata all'ora del seed, per un titolo nuovo in `TICKERS` e `QUOTE_STUBS`, senza dataset: la pagina mostra «Riprendi la ricerca»; la `GET` di lettura passa la guardia, un `POST` alla stessa route la fa ancora fallire (si prova nella pagina, e il test toglie la voce attesa da `forbiddenCalls`) | lasciar passare ogni metodo |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie di `/analyze` a 1280 e 390 in sei stati. I dati si scrivono dopo il seed, sul solo database isolato, con uno script di sessione che non resta nel repo:
  1. «Rifai tutta la ricerca» accanto ad «Aggiorna dati»: ORNT com'è nel seed;
  2. una run a metà di ORNT coi bilanci validi, più recente del suo dataset;
  3. la stessa con `partStartedAt` scritto subito prima dello scatto (vale 330 s);
  4. il dataset `web` di CAPR retrodatato a 20 giorni (colonna `createdAt`): il pulsante accanto a «Cerca i dati sul web».

  Gli altri due rispondendo dal browser alla `POST /api/ai/research`, senza modello:

  5. la riga «Aggiornamento del dataset del…», con la prima risposta in `mode: "update"` e la seconda richiesta lasciata in attesa;
  6. il motivo `needsFull` col suo pulsante, con un 409 `needsFull: "currency"`.
- **La run di confronto** (regola 17), con un sì solo chiesto nominando le due ricerche, e il costo detto al lancio (stima per tutte e due: 2–3 $ più un terzo): sul database isolato appena preparato, `scripts/comparison-run.ts import` del dataset intero di ENI.MI che la 16a ha esportato nella cartella del giro, poi `research ENI.MI --update`: una ricerca in aggiornamento dello stesso titolo. **Dichiarato prima**: costo sotto la metà dell'intera; parte dei bilanci sotto i 120 s; le cifre dei due anni riletti uguali a quelle del dataset base (nessun `value_restated`, o solo quelli che il documento spiega: la pagina li elenca per campo, senza cifre del titolo nel repo). Poi una seconda ricerca in aggiornamento di ENI.MI, dalla pagina («Aggiorna dati»), sullo stesso database isolato: si chiude la scheda dopo la parte dei bilanci e si riapre; la pagina deve offrire la ripresa, e «Riprendi» la porta alla fine senza rifare i bilanci. Il costo e la durata di R9 si leggono sulla prima.
- **Impatto su chi usa l'app**: «Aggiorna dati» costa e dura meno; una ricerca interrotta si riprende; una cifra riesposta si vede come avviso sul dataset, anche dopo la fusione con un incolla.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso e la run a pagamento, ciascuna col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_research_run_resume` su Turso (additiva: nessun dump obbligatorio, conteggi prima e dopo).
2. Rilettura: `PRAGMA table_info("ResearchRun")` con le tre colonne; `PRAGMA index_list("ResearchRun")` con l'indice nuovo.

## 9. Documentazione

- `doc/guide/dataset.md` § 5.3: l'aggiornamento (la base, le regole dell'unione, le cifre calcolate rifatte, `value_restated` con la regola di `figuresDiffer` (l'1 %, l'arrotondamento, gli investimenti in valore assoluto), `updatedFrom`, le note per anno, quando una base non vale, i cinque motivi della ricerca intera, il profilo noto che vale quando il classificatore non risponde), la ripresa (per titolo, 24 ore, solo se più recente dell'ultimo dataset `web`, la prenotazione della parte in corso e `retryAt`), e il limite sulla base di calcolo degli anni in archivio (§ 5); via «Nothing resumes a research once its tab is closed» (:71) e le due frasi sui limiti che questa spec chiude (:75: la seconda scheda che paga due volte; la riga che nessun client conosce).
- `CLAUDE.md § Not yet present`: si tolgono «No incremental refresh of a web dataset…» e «No resume of a web research after its tab was closed…» (D-224); «Last Updated». `AGENTS.md`: `update-dataset.ts` nella riga del suo gruppo; saldo zero.
- `doc/guide/collaudo.md` (:20): la guardia delle e2e lascia passare la sola `GET /api/ai/research`; la riga della run di confronto (:71) nomina `research <ticker> [--update]`.
- I commenti di `use-research-run.ts:16-17`, di `startResearchRun` (`research-run-store.ts:30-31`) e della testata di `app/api/ai/research/route.ts` si riscrivono al vero.
- Indice: la parte di questa spec in C-41 porta le firme del § 4, e alla chiusura si riallinea al codice unito; riga A9b con la migrazione nella colonna «Produzione».
- Saldi: `CLAUDE.md` § Not yet present −305 caratteri (due righe), «Last Updated» sostituita (al più 1.100 caratteri); `AGENTS.md` nessuna riga in più; `dataset.md` poche righe in più in § 5.3, lontano dal tetto di 400 (109 oggi); `collaudo.md` nessuna riga in più.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| L'avviso «ricerca interrotta: riprendila» | 19b (T-229 e) |
| L'elenco dei dataset di un titolo con ciò che cambia fra due | 20 (legge `updatedFrom` e `value_restated`) |
| L'aggiornamento nel comando | chiuso per scelta (§ 3): il comando rifà tutto |
| Aggiornare un dataset incollato | chiuso per scelta: un incolla si aggiorna incollando |

---

`/implementa doc/evoluzioni/16b-incrementale-e-ripresa.md` · Opus 5.6 · medium · L · una migrazione, un modulo puro di unione, la route della ricerca con due modi e una prenotazione della parte in corso, sei stati a schermo da fotografare e una run a pagamento.
