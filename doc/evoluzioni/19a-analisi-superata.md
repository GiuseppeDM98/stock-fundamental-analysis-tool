# 19a — «Analisi superata: prima rifalla», e le date dei risultati da Yahoo

> **Stato**: da implementare (scritta il 2026-12-26; la 19 è divisa in 19a, 19b, 19c: T-264). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 07b unita (la pagina del titolo), 11 unita (`readLatest`, C-36), 15 unita (la ricerca delle date fissa su Sonnet 5.6), 16b unita (la ricerca che aggiorna un dataset: S8). **La usano**: 19b (l'avviso «sono usciti i risultati»), 19c, 23c (la strategia pesa solo analisi non superate), 23d.

Un titolo valutato «da comprare» sotto 8 che scende a 6 non è un affare più grande: è un titolo su cui il mercato sa qualcosa che l'analisi non sa (punto 6). Oggi l'app continua a dire «compra».

## 1. Il problema oggi

1. **Il verdetto non sa quando è stato dato.** `readValuation(a, quote)` (`lib/report/valuation-read.ts:76`) è puro, senza «oggi» e senza la data dei risultati; non legge `priceAtAnalysis`. Lo leggono `/analyses` (`components/analyses-list.tsx:321`), la watchlist (`watchlist-client.tsx:176`), il portafoglio (`portfolio-list.tsx:121`, `:123`, `:243`), la pagina dell'analisi (`analysis-detail-body.tsx:167`), la home e la riga del consulente attraverso `buildTickerSummary` (`lib/stocks/ticker-summary.ts:85`), il digest (`lib/watchlist-analysis.ts:109-120`).
2. **L'unico segnale d'età è sbagliato.** `isAnalysisStalePreEarnings` (`lib/earnings.ts:60-73`): con una prossima data dei risultati oltre 90 giorni, `earnings − 90 giorni` è ancora nel futuro e ogni analisi già fatta risulta «con nuovi dati» (:71-72). `__tests__/earnings.test.ts:33-61` non ha quel caso. La pillola ambra «Nuovi dati dall'ultima analisi» la mostrano `/analyses` e la watchlist; il portafoglio, la pagina dell'analisi, la home e il digest no; `TickerSummary.staleForEarnings` non lo legge nessuno. E `/analyses` la calcola sull'ultima analisi finita (:326), il riepilogo su quella coi valori (`ticker-summary.ts:128`): possono dire cose opposte.
3. **Non esiste «l'ultima data dei risultati».** `EarningsEstimate` (`prisma/schema.prisma:259`) ha solo `nextEarningsDate`; la ricerca AI cancella la data salvata quando risponde `null` (`app/api/earnings/route.ts:177`), anche se era passata. «Solo date future» è una riga di prompt (`lib/ai/earnings-prompt.ts:40`).
4. **Yahoo non è letto per le date**: `getQuote` (`lib/yahoo-client.ts:157-169`) riceve già la risposta che porta `earningsTimestamp`, `earningsTimestampStart`, `isEarningsDateEstimate` (`node_modules/yahoo-finance2/…/quote.d.ts:125-141`) e non li legge. Fu tolto apposta: per molti titoli di Borsa Italiana `earningsTimestamp` resta fermo all'ultimo trimestre pubblicato (`doc/guide/monitor.md:70`). Per «l'ultima data uscita» è proprio ciò che serve. Sono due campi distinti: tenerne uno solo butta l'altra data.
5. **L'orologio è dentro le funzioni** (`Date.now()` in `earnings.ts:35`, `:71`), contro la convenzione scritta in `lib/report/run-status.ts:8-9` («`now` is always a parameter»).
6. **Nel digest la nota verde invita a comprare** qualunque cosa sia successa dopo l'analisi (`lib/email.ts:238-243`).
7. **`/analyze` ripropone un dataset di prima dei risultati**: `GET /api/datasets/latest` (`app/api/datasets/latest/route.ts:15-29`) dà il più recente degli ultimi 7 giorni (`DATASET_REUSE_MAX_AGE_DAYS`, `types/dataset.ts:113`) senza guardare se nel frattempo sono usciti i conti: l'analisi «rifatta» poggerebbe sulle cifre vecchie.
8. **Il cron del mattino può non girare affatto**: `isEightAmInRome` (`app/api/cron/watchlist-analysis/route.ts:10-17`) confronta una stringa (`Intl.DateTimeFormat(…, { hour: "numeric", hourCycle: "h23" })`) con `"8"`. Dove il runtime rende `"08"` la route risponde sempre `skipped`, in silenzio. Node 24.22 sulla macchina di sviluppo rende proprio `"08"` (provato il 2026-12-26, alle 07:00 UTC di gennaio e alle 06:00 UTC di luglio). Nessun test lo copre, e le date di S5 le scrive questo cron.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| S1 | Un'analisi è **superata** per uno o più di tre motivi: sono usciti risultati dopo il giorno in cui è stata fatta (`results_after`); il prezzo è sotto il suo prezzo d'acquisto ribassista (`below_bear`); il prezzo è sceso di almeno il 30 % dal prezzo che c'era quando è stata fatta (`price_drop`). Nessuna regola sull'età | `__tests__/staleness.test.ts` |
| S2 | Lo calcola una funzione sola, dentro la lettura unica: `readValuation` e le sue sorelle ricevono un terzo argomento (il giorno di oggi, l'ultima data dei risultati) | `__tests__/valuation-read.test.ts` (la sua tabella di casi) |
| S3 | Il verdetto non cambia; accanto compare «Analisi superata: prima rifalla» coi motivi, su ogni superficie che mostra un verdetto: `/analyses`, pagina dell'analisi (anche in stampa), pagina del titolo, watchlist, portafoglio, home, digest (al posto della nota verde), riga del consulente | componenti; `e2e/pages.spec.ts` (la prova «lo stesso verdetto su quattro superfici» si allarga all'avviso) |
| S4 | Il falso avviso sparisce: `isAnalysisStalePreEarnings`, la pillola `staleSinceEarnings` e `staleForEarnings` non esistono più | `git grep -n "staleSinceEarnings\|isAnalysisStalePreEarnings\|staleForEarnings" -- app lib components __tests__ doc/guide AGENTS.md` vuoto |
| S5 | Il cron del mattino legge da Yahoo le date dei risultati dei titoli in portafoglio e in watchlist, senza AI, anche per chi ha solo lotti o le email spente: una data di oggi o futura diventa la prossima, una passata l'ultima uscita (tranne quando è stimata e Yahoo non dà anche una data di oggi o futura); una prossima data **confermata** ormai passata diventa l'ultima uscita, una stimata mai; l'ultima data uscita non si cancella mai | `__tests__/earnings-merge.test.ts`, `__tests__/watchlist-digest-items.test.ts` |
| S6 | La ricerca AI delle date non cancella una data: una risposta vuota lascia ciò che c'è; che trovi o no una data nuova, una prossima data **confermata** ormai passata diventa prima l'ultima uscita | `__tests__/earnings-route.test.ts` |
| S7 | Nessuna funzione di questa spec legge l'orologio da sé | `git grep -n "Date.now()\|new Date()" -- lib/earnings.ts lib/report/staleness.ts` vuoto |
| S8 | Un dataset salvato prima dell'ultima data dei risultati non si propone per il riuso: `/analyze` parte dalla ricerca | `__tests__/datasets-latest-route.test.ts` |
| S9 | Il cron del mattino riconosce le 8 di Roma, d'inverno e d'estate, comunque il runtime scriva l'ora | `__tests__/cron-hour.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-245 (i tre casi; nessuna regola sull'età; lo calcola il codice), **D-286** (il ribassista è il prezzo d'acquisto ribassista), D-246 (l'avviso ovunque compare il verdetto, che non cambia), D-248 (dopo ogni pubblicazione di risultati la strada proposta è tutta: ricerca, analisi, lenti), D-249 (le date dal cron, da Yahoo, gratis; l'AI dove Yahoo non ha nulla; nessuna AI nel cron).
- **Adottate, ribaltabili**: T-228 (dentro `readValuation`, terzo argomento; i tre codici), T-232 (l'ultima data uscita e la fonte; mai cancellare una data passata; il falso avviso corretto qui).
- **Adottate qui, ribaltabili** (T-264):
  - **La 19 si divide** (regola 15): 19a questa; 19b gli avvisi; 19c il parere «È ancora valida?».
  - **«Dopo» vuol dire dal giorno dopo**: i risultati contano se la loro data è un giorno di calendario successivo a quello dell'analisi (UTC). Un'analisi fatta il giorno dei risultati non è superata da loro.
  - **Una data vale come «uscita» dal giorno dopo**: il giorno stesso è ancora la prossima (il cron gira alle 8 di Roma e molte società pubblicano a mercato chiuso), e il digest continua a dire «Risultati finanziari oggi».
  - **Una data stimata non diventa mai «ultima uscita»**: passata, resta dov'è, nascosta come oggi, finché una data nuova la sostituisce. Una data passata di Yahoo si promuove se `isEstimate` non è vero, o se Yahoo dà anche una data di oggi o futura (allora `isEstimate` parla di quella); una futura è «confermata» solo con `isEstimate` falso, altrimenti «stimata».
  - **Un dataset salvato prima dell'ultima data dei risultati non si propone per il riuso** (D-248), con la stessa regola del giorno dopo; un dataset salvato il giorno dei risultati si propone ancora.
  - **Il badge propone «Trova la data (AI)»** anche su una riga scritta da Yahoo senza una prossima data: l'AI non è mai stata chiesta.
  - **Il calo del 30 % si misura fra due quotazioni** (`priceAtAnalysis` nella sua `priceCurrency` contro la quotazione di oggi): vale anche dove il verdetto manca perché l'analisi è in un'altra valuta. Una riga senza `priceCurrency` salta il motivo.
  - **Una «non so valutarla» può essere superata** per `results_after` e `price_drop` (rifarla coi conti nuovi può sbloccarla); non ha un ribassista.
  - **Si giudica l'analisi che la superficie mostra**: le liste l'ultima, la pagina dell'analisi quella.
  - **Il filtro «Under FV» tiene un «compra» superato**, con l'avviso: il verdetto non cambia (D-246).
  - **Yahoo e l'AI sulla prossima data**: vale Yahoo, tranne quando la riga ha una data futura trovata dall'AI come «confermata» da meno di 30 giorni.
  - **Il cron copre portafoglio e watchlist** (D-249): un titolo solo analizzato non ha una data e può essere superato solo per il prezzo.
  - **L'ora del cron si corregge qui**, non nella 19b: le date di S5 dipendono da quel controllo.
  - **La regola 4 del prompt dell'Advisor** («acknowledge if they are old, > 3 months», `lib/ai/advisor-prompts.ts:107`) si toglie: contraddice «nessuna regola sull'età».

## 4. La soluzione

### 4.1 Lo schema

```prisma
model EarningsEstimate {
  // … as it is
  lastResultsDate DateTime? // the latest results date already out; never erased by a refresh
  source          String    @default("ai") // "yahoo" | "ai": who gave nextEarningsDate
}
```

`npx prisma migrate dev --name earnings_last_results` (due `ADD COLUMN`). I lettori con l'elenco dei campi scritto a mano si aggiornano tutti (un campo non elencato si perde in silenzio): `serialize` e la `select` di `app/api/earnings/route.ts:37-51`, `:60-66`; `types/earnings.ts:13`; `app/api/ai/advisor/route.ts:101` e `:161-167`; `lib/watchlist-analysis.ts:65`; `TickerSummaryInput.earnings` (`ticker-summary.ts:41`); il caricatore della pagina del titolo (07b). Due lettori nuovi: `app/analyses/[id]/page.tsx`, che oggi non legge questa tabella (§ 4.4), e `app/api/datasets/latest/route.ts` (§ 4.7). Sul filo `lastResultsDate` è un ISO intero come `nextEarningsDate` (`toISOString()`): chi confronta riduce al giorno (§ 4.2, § 4.5).

### 4.2 La regola (`lib/report/staleness.ts`, puro)

```ts
export const STALE_REASONS = ["results_after", "below_bear", "price_drop"] as const;
export type StaleReason = (typeof STALE_REASONS)[number];
export const PRICE_DROP_STALE = 0.3;

/** What a reading needs to know about the day. `today` is a calendar day, YYYY-MM-DD (UTC);
 *  `lastResultsDate` a day or a full ISO instant, read by its day. */
export type StaleContext = { today: string; lastResultsDate: string | null };

export const dayOf = (iso: string | Date): string => new Date(iso).toISOString().slice(0, 10);

/** Whether results came out after the day of `at`: from the next calendar day on, UTC. */
export function isBeforeResults(at: string | Date, lastResultsDate: string | Date | null): boolean {
  return lastResultsDate != null && dayOf(lastResultsDate) > dayOf(at);
}

/** Why an analysis no longer says what to do today; empty when it still does. */
export function staleReasons(
  a: Pick<SavedAnalysis, "createdAt" | "priceAtAnalysis" | "priceCurrency">,
  quote: QuoteInput,
  bearBuyTarget: { value: number; comparablePrice: number | null } | null,
  ctx: StaleContext
): StaleReason[] {
  const reasons: StaleReason[] = [];
  const results = ctx.lastResultsDate ? dayOf(ctx.lastResultsDate) : null;
  if (results && results < ctx.today && isBeforeResults(a.createdAt, results)) reasons.push("results_after");
  if (bearBuyTarget?.comparablePrice != null && bearBuyTarget.comparablePrice < bearBuyTarget.value) reasons.push("below_bear");
  const then = a.priceAtAnalysis;
  const now = quote?.price;
  if (then != null && then > 0 && now != null && now > 0 && sameCurrency(a.priceCurrency, quote?.currency) && now <= then * (1 - PRICE_DROP_STALE)) reasons.push("price_drop");
  return reasons;
}
```

`dayOf` accetta anche un `Date`: nel digest le righe hanno `createdAt` come `Date` (`lib/watchlist-analysis.ts:90-94`), e un confronto fra stringhe si romperebbe solo lì, senza un errore di tipo. E riduce al giorno anche `lastResultsDate`: le route la rendono come ISO intero, e «2026-03-10T00:00:00.000Z» confrontata così com'è con «2026-03-10» risulterebbe successiva allo stesso giorno.

### 4.3 La lettura (`lib/report/valuation-read.ts`, `latest-analysis.ts`)

- `readValuation(a, quote, ctx?: StaleContext): ValuationRead | null`: `ValuationRead` guadagna `stale: StaleReason[] | null` (`null` senza `ctx`: non calcolato), con `bearBuyTarget = { value: buyTarget.bear, comparablePrice: <il prezzo confrontabile che già calcola, :103> }`.
- `readUnvaluable(a, quote?, ctx?)` (11): `UnvaluableRead.stale`, con `bearBuyTarget: null`.
- `readLatest(analysesNewestFirst, quote, ctx?)`, `readLatestValuation(…, ctx?)`, `getExitSignal(currentPrice, quoteCurrency, analysesNewestFirst, ctx?)` (ritorna anche `stale`), `digestPriceRead(price, quoteCurrency, a, ctx?)`: lo passano avanti.
- `buildTickerSummary`: `TickerSummaryInput` guadagna `today: string | null` e `earnings.lastResultsDate`; `TickerSummary.stale: StaleReason[]` al posto di `staleForEarnings` (vuoto senza giorno). `TickerSummary` porta anche `today: string | null`, perché `formatTickerSummaryForPrompt(s)` riceve solo lui e chiama `isFutureEarnings` (:196): senza giorno la parte `next earnings` non si stampa. La stessa funzione stampa `stale: results_after, price_drop` quando `stale` non è vuoto.
- `lib/earnings.ts`: via `isAnalysisStalePreEarnings` e `EARNINGS_QUARTER_DAYS`; `isFutureEarnings(date: string | null, today: string): boolean` riceve il giorno, riduce la data al suo e risponde vero per `>= today` (una data di oggi conta ancora come futura, come adesso); una data illeggibile risponde falso, come adesso, prima di passare da `dayOf` (che lancerebbe). Il commento di testa del file e quello di `isFutureEarnings`, che parlano di una data letta da Yahoo sulla quotazione, si riscrivono al vero.

### 4.4 A schermo

`components/report/stale-notice.tsx`: `<StaleNotice reasons ticker compact? />`. Ambra (lo stesso token della pillola che sostituisce), il testo `t("staleTitle")` e sotto un motivo per riga; un collegamento «Rifai l'analisi» (`/analyze?ticker=…`, con `<a>`: gotcha 15). `compact` rende il solo testo, coi motivi nel `title` e **senza collegamento**: serve dove l'avviso sta già dentro un collegamento (la home). La forma piena non sta mai dentro un `<button>` o un `<Link>`. Non rende niente con `reasons` vuoto o `null`. Variante di stampa in bianco e nero dentro `.print-report`.

| Superficie | Dove | Il giorno di oggi |
|---|---|---|
| `/analyses`, scheda | nella riga di `EarningsBadge` (`analyses-list.tsx:466-475`), fuori dal pulsante che apre la scheda, al posto della pillola | il giorno di `openedAt` (:657-658), che è `null` al primo disegno: senza giorno niente avviso |
| `/analyses`, striscia dei prossimi risultati | nessun avviso: nelle righe di `upcomingEarnings` (:803-818) si toglie il campo `stale` e nel disegno (:906-932) il ramo ambra; restano le sole date di oggi o future | lo stesso; finché è nullo la striscia non c'è |
| Pagina dell'analisi | `app/analyses/[id]/page.tsx` legge `db.earningsEstimate.findUnique({ where: { userId_ticker: { userId: session.user.id, ticker: analysis.ticker } }, select: { lastResultsDate: true } })` e passa `lastResultsDate: string \| null` (il giorno) ad `AnalysisDetailBody`, che costruisce il `ctx` per `readValuation` (`components/analysis-detail-body.tsx:167`) e `readUnvaluable`; l'avviso sta sotto il verdetto (`components/report/report-shell.tsx:95-137`), anche sul prezzo di riserva; lo spazio è riservato durante il caricamento come per il verdetto | preso al montaggio |
| Pagina del titolo | nell'intestazione, nel posto lasciato dalla 07b | preso al montaggio |
| Watchlist | nella riga di `EarningsBadge` (`watchlist-client.tsx:313-327`), fuori dal pulsante, al posto della pillola | preso al montaggio |
| Portafoglio | nella riga, accanto al segnale d'uscita (`portfolio-list.tsx:312-327`), non solo dentro la tendina | preso al montaggio |
| Home | accanto al badge (`hub-client.tsx:198-204`), in forma `compact`: la riga è tutta un `<Link>`; la home comincia a chiamare `fetchEarnings()` (oggi passa `earnings: null`, :168) | preso al montaggio |
| Digest | § 4.6 | `now` del cron |
| Riga del consulente | `formatTickerSummaryForPrompt`; la spiegazione della riga (`advisor-prompts.ts:99`) guadagna: «`stale`: the analysis is superseded (results came out after it, the price is under its bear-case buy price, or it fell 30% since): say that the analysis must be redone before acting on its verdict.» | `const today = new Date().toISOString().slice(0, 10)`, calcolato nella route accanto a `currentDate` (`app/api/ai/advisor/route.ts:61-65`), che è un testo in inglese («December 26, 2026») e resta solo per il prompt |

Chiavi nuove (EN / IT): `staleTitle` «Analysis superseded: redo it first» / «Analisi superata: prima rifalla»; `staleResultsAfter` «results came out on {date}, after this analysis» / «sono usciti i risultati il {date}, dopo questa analisi»; `staleBelowBear` «the price is under even the pessimistic scenario's buy price» / «il prezzo è sotto il prezzo d'acquisto perfino dello scenario pessimista»; `stalePriceDrop` «the price fell {pct} since the analysis» / «il prezzo è sceso del {pct} dall'analisi»; `staleRedo` «Redo the analysis» / «Rifai l'analisi». La chiave `staleSinceEarnings` si toglie; `EarningsBadge` (`components/earnings-badge.tsx`) perde la prop `stale` e guadagna `source?: "yahoo" | "ai" | null`: mostra «Trova la data (AI)» senza `fetchedAt` **oppure** con `source === "yahoo"` e `nextEarningsDate` nulla; i tre chiamanti (`/analyses`, watchlist, portafoglio) gliela passano.

### 4.5 Le date da Yahoo

- `types/market.ts` `QuoteResponse` guadagna `earningsDates: string[]` (i giorni `YYYY-MM-DD` distinti di `earningsTimestamp` e `earningsTimestampStart`, in ordine crescente; vuoto quando mancano) e `earningsDateIsEstimate: boolean | null` (`isEarningsDateEstimate`); `getQuote` li riempie. Nessuna chiamata in più.
- `lib/earnings.ts` (puro; `dayOf` viene da `lib/report/staleness.ts`):

```ts
export type EarningsRow = { nextEarningsDate: string | null; lastResultsDate: string | null; confidence: EarningsConfidence; source: "yahoo" | "ai"; fetchedAt: string };
/** Only the fields to write: an absent one is left as it is on the row. */
export type EarningsWrite = Partial<Pick<EarningsRow, "nextEarningsDate" | "lastResultsDate" | "confidence" | "source">>;

const AI_CONFIRMED_HOLDS_DAYS = 30;

/** A CONFIRMED next date that has passed becomes the last results date: it is never lost.
 *  Null when there is nothing to roll. */
export function rollPassedDate(row: EarningsRow | null, today: string): { nextEarningsDate: null; lastResultsDate: string; confidence: "unknown" } | null;

/** What the morning job writes from the quote; null when there is nothing to change. */
export function mergeYahooEarnings(row: EarningsRow | null, yahoo: { dates: string[]; isEstimate: boolean | null }, today: string): EarningsWrite | null;
```

  Tutte riducono ogni data al suo giorno (`dayOf`) prima di confrontarla: la riga porta ISO interi.

  `rollPassedDate` agisce solo con `confidence === "confirmed"` e `nextEarningsDate` **prima di** oggi: `lastResultsDate` = la più recente fra quella data e la salvata, la prossima si svuota e prende `confidence: "unknown"`. Una data di oggi resta la prossima; una stimata passata resta dov'è (`isFutureEarnings` la nasconde già).

  `mergeYahooEarnings`: prima `rollPassedDate`. Poi, fra le date di Yahoo:
  - la più recente **prima di** oggi è candidata a ultima uscita: `lastResultsDate = max(salvata, data)`. Vale solo se `isEstimate !== true`, oppure se Yahoo dà anche una data di oggi o futura (allora `isEstimate` parla di quella);
  - la più vicina **di oggi o futura** diventa la prossima (`confidence: "confirmed"` se `isEstimate === false`, altrimenti `"estimated"`; `source: "yahoo"`), **tranne** quando la riga ha una prossima data di oggi o futura con `source: "ai"`, `confidence: "confirmed"` e `fetchedAt` da meno di 30 giorni.

  Quando cambia solo `lastResultsDate`, `confidence` e `source` non compaiono nel risultato. `null` se niente cambia.
- `lib/watchlist-analysis.ts`, in `runWatchlistAnalysisForUserInternal` (:39, la funzione comune al cron e all'invio a mano), **prima di ogni uscita anticipata** (oggi :45): si leggono le voci, i lotti aperti e le righe `EarningsEstimate` (la `select` di :65 guadagna `lastResultsDate`, `source`, `fetchedAt`); poi un primo giro sui simboli distinti di watchlist ∪ lotti aperti legge la quotazione di ciascuno **una volta sola** e la tiene in una `Map`, con la pausa di 500 ms di oggi, applica `mergeYahooEarnings`, fa l'`upsert` e aggiorna la riga in memoria. È la prima scrittura di questo cron: sta in un `try/catch` per titolo, e non ferma il digest. Il giro delle schede prende quotazione e date da lì: non chiama più `fetchQuote` e non aspetta.
  - `fetchQuote` (:15) ritorna anche `earningsDates` ed `earningsDateIsEstimate` (vuoto e `null` quando la quotazione non arriva).
  - L'`upsert`: `update` = i campi del risultato, e quando c'è `source: "yahoo"` anche `sourceUrl: null` e `fetchedAt: now` (la citazione e la data dell'AI erano di un'altra data); senza `source` non tocca `sourceUrl` né `fetchedAt`, o i 30 giorni della data confermata dall'AI non scadrebbero mai. `create` = `{ source: "yahoo", …risultato }`.
  - `runWatchlistAnalysisForAllUsers` (:192) prende gli utenti con una voce di watchlist **o** un lotto aperto (`OR: [{ watchlistItems: { some: {} } }, { positions: { some: { closedAt: null } } }]`) e legge anche `watchlistEnabled`, che entra in `UserForWatchlist` e decide solo il digest: dopo il giro delle date, la funzione esce se è falso o se la watchlist è vuota. Il commento di `watchlistEnabled` in `prisma/schema.prisma:28` («the cron skips this user entirely») si riscrive.
- `app/api/earnings/route.ts` (`POST`, la ricerca AI a richiesta): legge la riga, e in entrambi i casi applica **prima** `rollPassedDate`. Con una data trovata: diventa la prossima, con `confidence` e `sourceUrl` della risposta, `source: "ai"`, `fetchedAt: now` (la vecchia prossima confermata e passata è già in `lastResultsDate`). Con `null`: la prossima e i suoi campi restano; se però non c'è una prossima data di oggi o futura, scrive `source: "ai"` e `fetchedAt: now`, così il badge dice «nessuna data trovata» e non propone di nuovo la prima ricerca. Il commento di testa (:4-5, «Yahoo was dropped…») si riscrive.
- `lib/cron-hour.ts` (nuovo, puro): `isEightAmInRome(now: Date): boolean`, con lo stesso `Intl.DateTimeFormat` di oggi e il confronto fra numeri (`Number(parte) === 8`: vero per «8» e per «08»). `app/api/cron/watchlist-analysis/route.ts` toglie la sua funzione, importa questa e chiama `isEightAmInRome(new Date())`: da un `route.ts` Next ammette solo i metodi HTTP e la configurazione, una funzione esportata da lì ferma `next build`. Il resto della route lo cambia la 19b.

### 4.6 Il digest (`lib/email.ts`)

Entrambe le varianti di `DigestItem` (11) guadagnano `stale: StaleReason[]`: `valued` da `digestPriceRead`, `unvaluable` da `UnvaluableRead.stale`. In `buildCard` (:217), nelle due schede: con `stale` non vuoto, una riga ambra piatta (un colore pieno aggiunto a `C`, :89-99: «a mail client may drop an rgba background»): «Analisi superata: prima rifalla.» e i motivi in italiano. Sulla scheda `valued` sta al posto di `underNote` (:238-243) e per ogni verdetto; la nota verde esiste solo lì, e resta solo su un «compra» non superato. `earningsNote` (:147-161): il ramo «Sono passati N giorni dai risultati attesi — aggiorna la data» sparisce e una data passata non rende niente (una confermata è ora `lastResultsDate`, una stimata non dice che i risultati siano usciti); «Risultati finanziari oggi» resta.

### 4.7 Il dataset da riusare (`app/api/datasets/latest/route.ts`)

Dopo `latestFinancialDataset` (:26), con un dataset trovato, la route legge `db.earningsEstimate.findUnique({ where: { userId_ticker: { userId: session.user.id, ticker: query.data.ticker } }, select: { lastResultsDate: true } })` e risponde 204, come quando non c'è niente, se `isBeforeResults(stored.createdAt, row?.lastResultsDate ?? null)`. Senza riga o senza data il dataset si propone come oggi. La schermata di `/analyze` non cambia: riceve «nessun dataset» (`components/dataset-section.tsx:212-219`) e parte dalle scelte della ricerca, che dalla 16b aggiorna l'ultimo dataset `web` invece di rifare ogni anno. Il dataset resta salvato. Il commento di testa della route dice la regola.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: «superata» è una lettura a schermo, nel digest e nella riga del consulente; non entra in un prompt di Deep Value, lente o ricerca. Rifare l'analisi passa il solo simbolo.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun modello decide se un'analisi è superata; il consulente lo legge già calcolato.
- **Valute** (regola 13): `below_bear` usa il prezzo confrontabile della lettura (stessa valuta dei valori); `price_drop` confronta due quotazioni nella loro valuta; mai una conversione.
- **Nessuna AI nel cron** (`AGENTS.md:324`, `monitor.md:40-46`): il cron legge solo quotazioni, una per simbolo.
- **La route del cron risponde `skipped` fuori dalle 8 di Roma**: la scrittura delle date si prova chiamando `runWatchlistAnalysisForAllUsers`, non la route. Che cosa renda il runtime di Vercel («8» o «08») non è misurato: il confronto fra numeri vale per entrambi.
- **L'orologio è un argomento**: i componenti prendono il giorno una volta al montaggio; prima del montaggio l'avviso non c'è (niente differenza fra server e client).
- **Il servizio esterno, che cosa provare per primo** (senza spesa): uno script di sessione chiama `quote` di `yahoo-finance2` (non `getQuote`, che oggi non rende questi campi) su cinque titoli di Borsa Italiana e due esteri e stampa **separati** i valori grezzi di `earningsTimestamp`, `earningsTimestampStart` e `isEarningsDateEstimate`. Atteso: almeno una data, passata o futura. Che i due campi coincidano o no, la regola di § 4.5 non cambia: li prende entrambi. Se per i titoli italiani sono vuoti tutti e due in più della metà dei casi, la sessione prova `quoteSummary` col modulo `calendarEvents` sugli stessi titoli (la libreria lancia su una risposta malformata: un titolo alla volta, in `try/catch`); se anche lì manca, le date restano quelle che l'owner chiede all'AI dal badge e la guida lo scrive come limite: `results_after` vale solo dove una data c'è.
- **Mirror**: `EarningsEstimate` non è `Analysis`, ma ha più lettori con l'elenco dei campi a mano: quelli di § 4.1, compresi i due nuovi (la pagina dell'analisi e la route del dataset da riusare).
- **Il seed**: `FNCT` ha la prossima data a +45 giorni e un'analisi di settembre: oggi mostra la pillola per il falso avviso, dopo no; le immagini di `/analyses` e `/watchlist` cambiano. Servono due righe nuove: un titolo con `lastResultsDate` dopo la sua analisi (un titolo nuovo, non uno di quelli di cui `e2e/pages.spec.ts:512-590` apre il dataset da riusare, cioè `TICKERS.grounded`, `TICKERS.panel` e `TICKERS.skipped`: con una data dei risultati successiva al dataset, la regola di § 4.7 lo nasconderebbe) e un titolo col prezzo dello stub al 65 % del `priceAtAnalysis`.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/staleness.test.ts` | risultati il giorno dopo → sì; lo stesso giorno → no, anche con `lastResultsDate` come ISO intero («2026-03-10T00:00:00.000Z» su un'analisi del 10 marzo); una data futura o di oggi → no; prezzo 59 con acquisto ribassista 60 → `below_bear`, 60 → no; prezzo 7 da 10 → `price_drop`, 7,1 → no; `priceCurrency` nulla o diversa → niente `price_drop`; GBp contro GBp con analisi in GBP → `price_drop` sì; `createdAt` come `Date` | usare il valore stimato ribassista; `>=` sul giorno |
| Puro | `__tests__/valuation-read.test.ts` | senza `ctx` `stale` è `null`; con `ctx` i tre motivi; il verdetto è identico con e senza; una «non so valutarla» con risultati dopo → `results_after` | cambiare il verdetto quando è superata |
| Puro | `__tests__/earnings-merge.test.ts` | prossima data confermata e passata → ultima uscita, e la prossima vuota con `confidence: "unknown"`; data di oggi → resta la prossima; stimata passata → non promossa e non toccata; Yahoo passata più vecchia della salvata → niente; Yahoo passata con `isEstimate: true` e nessuna futura → niente; Yahoo con una passata e una futura, `isEstimate: true` → entrambe scritte, la futura `estimated`; Yahoo futura sostituisce una stima; non sostituisce una confermata dall'AI di 10 giorni fa, sì una di 40; la riga con le date come ISO intero, prossima di oggi → resta la prossima; solo l'ultima uscita cambia → `source` e `confidence` assenti dal risultato; niente da cambiare → `null` | cancellare `lastResultsDate`; `<=` al posto di `<` su oggi; tenere una sola delle due date di Yahoo |
| Puro | `__tests__/earnings.test.ts` | `isFutureEarnings(date, today)`: ieri no, oggi sì, domani sì, `null` no; via i casi di `isAnalysisStalePreEarnings` (:33-61) | `>` al posto di `>=` |
| Puro | `__tests__/ticker-summary.test.ts` | `stale` nel riepilogo e nella riga del prompt; con `today` nullo `stale` è vuoto e la riga non dice `next earnings`; via il caso `staleForEarnings` (:77-86) | — |
| Server | `__tests__/watchlist-digest-items.test.ts` | il cron scrive le date per watchlist e lotti aperti, anche per un titolo senza analisi, per un utente coi soli lotti e per uno con le email spente (e a questi due nessun invio); una sola lettura della quotazione per simbolo; una scrittura da Yahoo della prossima porta `sourceUrl: null` e `fetchedAt`, una della sola ultima uscita no; un errore su un titolo non ferma gli altri; `DigestItem.stale` su una scheda `valued` e su una `unvaluable`; nessuna chiamata AI | leggere solo la watchlist |
| Route | `__tests__/earnings-route.test.ts` (nasce nella 15; il suo finto `db` guadagna `earningsEstimate.findUnique`) | risposta `null` dell'AI: la prossima confermata e passata diventa ultima uscita, una prossima futura resta coi suoi campi; data nuova trovata con la vecchia confermata e passata → la vecchia in `lastResultsDate`, la nuova come prossima con `source: "ai"`; risposta `null` su una riga `source: "yahoo"` senza prossima data → `source: "ai"` e `fetchedAt` di ora; risposta `null` con una prossima futura → `source` e `fetchedAt` invariati | applicare `rollPassedDate` solo con `null`; non scrivere `source` con `null` |
| Route | `__tests__/datasets-latest-route.test.ts` (nuovo) | dataset del 9 marzo e risultati del 10 → 204; dataset del 10 marzo → 200 col dataset; nessuna riga o `lastResultsDate` nulla → 200; la riga si cerca con l'utente della sessione e il simbolo normalizzato. Il finto `db` di `__tests__/datasets-route.test.ts` guadagna `earningsEstimate.findUnique` | togliere il confronto |
| Puro | `__tests__/cron-hour.test.ts` (nuovo) | `isEightAmInRome` vera alle 07:00 UTC d'inverno e alle 06:00 UTC d'estate, falsa un'ora prima e dopo | confrontare la stringa con `"8"` (rossa dove il runtime rende «08», come Node 24.22); sostituire il fuso con uno scarto fisso (`now.getUTCHours() + 1 === 8`): rossa d'estate |
| Email | `__tests__/email-digest-*.test.ts` | «compra» superato: riga ambra e nessuna nota verde; «compra» non superato: nota verde; «non so valutarla» superata: riga ambra; una prossima data di oggi: «Risultati finanziari oggi»; una passata: nessuna riga dei risultati | — |
| Componente | `stale-notice`, `analyses-list-*`, `watchlist-client`, `portfolio-list`, `hub-run-status` (il finto `fetch` risponde anche a `/api/earnings`) | l'avviso dove c'è il verdetto; niente al primo disegno; nessun `<a>` dell'avviso dentro un `<a>` o un `<button>` (home, `/analyses`, watchlist); il badge con `source: "yahoo"` e nessuna data propone «Trova la data (AI)», con `"ai"` dice «nessuna data trovata» | il collegamento anche in `compact` |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | i due titoli nuovi del seed mostrano l'avviso su `/analyses`, watchlist, portafoglio, pagina del titolo e pagina dell'analisi; `FNCT` non mostra più niente | — |

## 7. Il collaudo

- **Prima del codice**: lo script di § 5 su Yahoo, e l'esito nella pagina.
- **A**: `ci:local` verde; fotografie **prima** di `/analyses`, `/watchlist`, `/portfolio`, home, pagina dell'analisi e del titolo di `FNCT` e di `ORNT`, a 1280 e 390; l'HTML del digest reso senza invio (`renderWatchlistDigestHtml`).
- **Dopo**: le stesse; atteso: su `FNCT` la pillola sparisce; sui due titoli nuovi l'avviso coi motivi giusti su ogni superficie; il verdetto di ogni titolo identico a prima; il digest con la riga ambra sul titolo superato.
- **Il giro del cron a mano**, sull'ambiente isolato, con uno script di sessione che chiama `runWatchlistAnalysisForAllUsers` (§ 5: la route risponde `skipped` fuori dalle 8 di Roma; il modulo è `server-only`: il tsconfig di `doc/guide/collaudo.md`), con l'app accesa (le quotazioni passano da `/api/quote`) e `watchlistEnabled` messo prima a falso sugli utenti del seed, così non parte nessun invio: le righe `EarningsEstimate` scritte per i titoli del seed in portafoglio e in watchlist.
- **Impatto su chi usa l'app**: un «compra» può portare accanto «prima rifalla»; la pillola «Nuovi dati dall'ultima analisi» non c'è più; le date dei risultati si aggiornano da sole ogni mattina; dopo i risultati `/analyze` non ripropone il dataset di prima e parte dalla ricerca; se in produzione l'ora era letta come «08», il digest del mattino comincia ad arrivare da questo rilascio.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso, col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_earnings_last_results` (additiva).
2. Rilettura: `PRAGMA table_info("EarningsEstimate")` con le due colonne.

## 9. Documentazione

- `doc/guide/analisi-salvate.md`: «Superseded analyses» (i tre motivi, il ribassista usato, dove compare, che cosa non fa). `doc/guide/monitor.md`: il calendario (:46 «no separate "last earnings" field is needed» , :70 e :72 si riscrivono: Yahoo per l'ultima data, l'AI per la prossima dove manca), la scrittura del cron, e lo schema «DST-proof» (:28-36), il cui esempio confronta l'ora come stringa: passa al confronto fra numeri di `lib/cron-hour.ts`. `doc/guide/valutazione.md` § 2.7: una riga di rimando; § 2.10 (:223, :227): `stale` al posto di `staleForEarnings`. `doc/guide/advisor.md`: la riga del riepilogo. `doc/guide/dataset.md` (:62 e :64): il dataset di prima dei risultati non si ripropone.
- `CLAUDE.md`: la riga «Next-earnings calendar» di «Current Features» («AI-sourced» diventa «Yahoo and AI»); una riga nuova «Superseded analyses»; «Last Updated». `AGENTS.md`: `staleness.ts`, `stale-notice.tsx` e `cron-hour.ts` sulle righe dei loro gruppi (nella riga `monitor` esce `isAnalysisStalePreEarnings()`); saldo zero.
- Indice: C-36 guadagna la «superata» con queste firme; riga B2a.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| L'avviso in app e per email «sono usciti i risultati: rifai l'analisi», sette giorni dopo | 19b |
| Il parere dell'AI «È ancora valida?» | 19c |
| «Prima rifai l'analisi» al posto di «valuta una vendita» | 23d (D-266) |
| Le date per i titoli solo analizzati | chiuso per scelta (§ 3): D-249 nomina portafoglio e watchlist |

---

`/implementa doc/evoluzioni/19a-analisi-superata.md` · Opus 5.6 · medium · L · una regola nuova dentro la lettura unica, otto superfici che la mostrano, la prima scrittura del cron del mattino e la sua ora corretta, il dataset vecchio che non si ripropone e una migrazione.
