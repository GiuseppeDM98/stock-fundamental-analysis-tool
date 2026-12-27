# 19a — «Analisi superata: prima rifalla», e le date dei risultati da Yahoo

> **Stato**: da implementare (scritta il 2026-12-26; la 19 è divisa in 19a, 19b, 19c: T-264). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 21 rilievi, 2 decisioni.
> **Dipende da**: 07b unita (la pagina del titolo), 10 unita (`stato` del comando: § 4.7), 11 unita (`readLatest`, C-36), 12b unita (la pill e il pulsante delle lenti da fare: § 4.4), 15 unita (la ricerca delle date fissa su Sonnet 5.6), 16b unita (la ricerca che aggiorna un dataset: S8). **La usano**: 19b (l'avviso «sono usciti i risultati», `RESULTS_NOTICE_AFTER_DAYS`), 19c, 23a (la riga del riepilogo con `stale`), 23b (`stale`, `redoFrom`, `lastResultsOf`, `earningsTickersOf`), 23c (la strategia pesa solo analisi non superate), 23d (`stale`, `redoFrom`).

Un titolo valutato «da comprare» sotto 8 che scende a 6 non è un affare più grande: è un titolo su cui il mercato sa qualcosa che l'analisi non sa (punto 6). Oggi l'app continua a dire «compra».

## 1. Il problema oggi

1. **Il verdetto non sa quando è stato dato.** `readValuation(a, quote)` (`lib/report/valuation-read.ts:76`) è puro, senza «oggi» e senza la data dei risultati; non legge `priceAtAnalysis`. Lo leggono `/analyses` (`components/analyses-list.tsx:321`), la watchlist (`watchlist-client.tsx:176`), il portafoglio (`portfolio-list.tsx:121`, `:123`, `:243`), la pagina dell'analisi (`analysis-detail-body.tsx:167`), il pannello dal vivo di `/analyze` (`deep-value-panel.tsx:265`), la home e la riga del consulente attraverso `buildTickerSummary` (`lib/stocks/ticker-summary.ts:85`), il digest (`lib/watchlist-analysis.ts:109-120`).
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
| S1 | Un'analisi è **superata** per uno o più di tre motivi: sono usciti risultati dopo il giorno in cui è stata fatta (`results_after`); il prezzo è sceso sotto il suo prezzo d'acquisto ribassista dopo che è stata fatta (`below_bear`: se il prezzo salvato con l'analisi era già sotto quella soglia non scatta); il prezzo è sceso di almeno il 30 % dal prezzo che c'era quando è stata fatta (`price_drop`). Nessuna regola sull'età | `__tests__/staleness.test.ts` |
| S2 | Lo calcola una funzione sola, dentro la lettura unica: `readValuation` e le sue sorelle ricevono un terzo argomento (il giorno di oggi, l'ultima data dei risultati) | `__tests__/valuation-read.test.ts` (la sua tabella di casi) |
| S3 | Il verdetto non cambia; accanto compare «Analisi superata: prima rifalla» coi motivi, su ogni superficie che mostra un verdetto: `/analyses`, pagina dell'analisi (anche in stampa), pagina del titolo, watchlist, portafoglio, home, digest (al posto della nota verde), riga del consulente (non il pannello dal vivo di `/analyze`: § 4.4) | componenti; `e2e/pages.spec.ts` (la prova «lo stesso verdetto su quattro superfici» si allarga all'avviso) |
| S4 | Il falso avviso sparisce: `isAnalysisStalePreEarnings`, la pillola `staleSinceEarnings` e `staleForEarnings` non esistono più | `git grep -n "staleSinceEarnings\|isAnalysisStalePreEarnings\|staleForEarnings" -- app lib components __tests__ doc/guide AGENTS.md` vuoto |
| S5 | Il cron del mattino legge da Yahoo le date dei risultati dei titoli in portafoglio e in watchlist, senza AI, anche per chi ha solo lotti o le email spente: una data di oggi o futura diventa la prossima, una passata l'ultima uscita (tranne quando è stimata e Yahoo non dà anche una data di oggi o futura); una prossima data **confermata** ormai passata diventa l'ultima uscita, una stimata mai; l'ultima data uscita non si cancella mai. Dove la quotazione non porta date le chiede al calendario di Yahoo (`calendarEvents`) | `__tests__/earnings-merge.test.ts`, `__tests__/watchlist-digest-items.test.ts`, `__tests__/yahoo-client.test.ts` |
| S6 | La ricerca AI delle date non cancella una data: una risposta vuota lascia ciò che c'è, e una data già passata non diventa mai la prossima; che trovi o no una data nuova, una prossima data **confermata** ormai passata diventa prima l'ultima uscita | `__tests__/earnings-route.test.ts` |
| S7 | Nessuna funzione di questa spec legge l'orologio da sé | `git grep -n "Date.now()\|new Date()" -- lib/earnings.ts lib/report/staleness.ts` vuoto |
| S8 | Un dataset salvato prima dell'ultima data dei risultati non si propone per il riuso: `/analyze` e `/deep-value` partono dalla ricerca | `__tests__/datasets-latest-route.test.ts`, `__tests__/deep-value-cli.test.ts` |
| S9 | Il cron del mattino riconosce le 8 di Roma, d'inverno e d'estate, comunque il runtime scriva l'ora | `__tests__/cron-hour.test.ts` |
| S10 | L'invito a rifare l'analisi dopo i risultati parte al settimo giorno: prima, quando i risultati sono il solo motivo, l'avviso resta ma dice «rifalla dal {data dei risultati + 7 giorni}, quando i conti saranno online» al posto del collegamento «Rifai l'analisi»; con un motivo di prezzo il collegamento c'è subito. I pulsanti che rifanno l'analisi già presenti sulle pagine restano | `__tests__/staleness.test.ts` (`redoFrom`), `__tests__/stale-notice.test.tsx`, `__tests__/email-digest-*.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-245 (i tre casi; nessuna regola sull'età; lo calcola il codice), **D-286** (il ribassista è il prezzo d'acquisto ribassista), D-246 (l'avviso ovunque compare il verdetto, che non cambia), D-248 (dopo ogni pubblicazione di risultati la strada proposta è tutta: ricerca, analisi, lenti), D-249 (le date dal cron, da Yahoo, gratis; l'AI dove Yahoo non ha nulla; nessuna AI nel cron), **D-293** (2026-12-26: l'invito a rifare l'analisi dopo i risultati parte al settimo giorno. L'analisi resta superata dal giorno dopo i risultati, quindi fuori dai pesi; nei primi sette giorni, quando `results_after` è il solo motivo, l'avviso dice da quando rifarla al posto del collegamento e il prossimo passo non la propone; con `below_bear` o `price_drop` l'invito è immediato. Il pulsante per rifarla sulla pagina resta. Precisa D-245 e D-249), **D-306** (2026-12-26: `below_bear` scatta solo se il prezzo è sceso sotto il prezzo d'acquisto ribassista dopo l'analisi, non quando il prezzo salvato era già sotto quella soglia; senza un prezzo salvato confrontabile scatta sul solo prezzo di oggi; un ulteriore calo del 30 % resta coperto da `price_drop`. Precisa D-286).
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
  - **Si giudica l'analisi che dà il verdetto mostrato**: nelle liste quella che `readLatest` fa parlare per il titolo (la più recente finita con valori o «non so valutarla»), anche se un salvataggio più nuovo è senza valori; nella pagina dell'analisi, quella.
  - **Il filtro «Under FV» tiene un «compra» superato**, con l'avviso: il verdetto non cambia (D-246).
  - **Yahoo e l'AI sulla prossima data**: vale Yahoo, tranne quando la riga ha una data futura trovata dall'AI come «confermata» da meno di 30 giorni.
  - **Dove la quotazione non porta date, il cron le chiede a `calendarEvents`** di Yahoo, gratis, una volta per simbolo (§ 4.5): l'AI resta per i titoli su cui Yahoo non ha nulla in nessuno dei due. Più giorni distinti di `calendarEvents` sono gli estremi di un intervallo: vale il primo, come stima, così l'inizio di un intervallo già cominciato non passa per una data uscita (2026-12-26).
  - **Una data confermata ormai passata conta subito come uscita**, a ogni lettura (`lastResultsOf`, § 4.5), senza aspettare che il cron la sposti: vale nel fine settimana, quando il cron non gira, e per un titolo solo analizzato (2026-12-26).
  - **Il cron copre portafoglio e watchlist** (D-249): un titolo solo analizzato ha una data solo se l'owner l'ha chiesta all'AI dal badge, e il cron non gliela aggiorna finché il consulente non lo prende fra i suoi (23b, 23c).
  - **Su un'analisi superata non si propone di lanciare tutte le lenti**: prima si rifà l'analisi, poi le lenti (D-248); ogni lente resta lanciabile da sola (2026-12-26).
  - **Anche la riga del consulente dice da quando rifarla** nei primi sette giorni dai risultati: senza, la chat inviterebbe a rifare subito ciò che l'avviso dice di aspettare (2026-12-26).
  - **Senza una quotazione i motivi di prezzo non si conoscono**: nei primi sette giorni dai risultati l'avviso dice la data; se poi la quotazione porta un motivo di prezzo, al suo posto compare il collegamento (2026-12-26).
  - **L'ora del cron si corregge qui**, non nella 19b: le date di S5 dipendono da quel controllo.
  - **Della regola 4 del prompt dell'Advisor** (`lib/ai/advisor-prompts.ts:107`) si toglie la sola frase «Acknowledge if they are old (> 3 months).», che contraddice «nessuna regola sull'età»; la prima frase resta e la numerazione non cambia.

## 4. La soluzione

### 4.1 Lo schema

```prisma
model EarningsEstimate {
  // … as it is
  lastResultsDate DateTime? // the latest results date already out; never erased by a refresh
  source          String    @default("ai") // "yahoo" | "ai": who gave nextEarningsDate
}
```

`DATABASE_URL="file:./dev.db" npx prisma migrate dev --name earnings_last_results` (due `ADD COLUMN`). I lettori con l'elenco dei campi scritto a mano si aggiornano tutti (un campo non elencato si perde in silenzio): `serialize` e la `select` di `app/api/earnings/route.ts:37-51`, `:60-66`; `types/earnings.ts:13`; `app/api/ai/advisor/route.ts:101` e `:161-167`; `lib/watchlist-analysis.ts:65`; `TickerSummaryInput.earnings` (`ticker-summary.ts:41`); il caricatore della pagina del titolo (07b). Due lettori nuovi: `app/analyses/[id]/page.tsx`, che oggi non legge questa tabella (§ 4.4), e `app/api/datasets/latest/route.ts` (§ 4.7). Sul filo `lastResultsDate` è un ISO intero come `nextEarningsDate` (`toISOString()`): chi confronta riduce al giorno (§ 4.2, § 4.5).

### 4.2 La regola (`lib/report/staleness.ts`, puro)

```ts
export const STALE_REASONS = ["results_after", "below_bear", "price_drop"] as const;
export type StaleReason = (typeof STALE_REASONS)[number];
export const PRICE_DROP_STALE = 0.3;
/** Days after the results before the app invites to redo the analysis: the accounts must be online first. */
export const RESULTS_NOTICE_AFTER_DAYS = 7;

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
  a: Pick<SavedAnalysis, "createdAt" | "priceAtAnalysis" | "priceCurrency" | "currency">,
  quote: QuoteInput,
  bearBuyTarget: { value: number; comparablePrice: number | null } | null,
  ctx: StaleContext
): StaleReason[] {
  const reasons: StaleReason[] = [];
  const results = ctx.lastResultsDate ? dayOf(ctx.lastResultsDate) : null;
  if (results && results < ctx.today && isBeforeResults(a.createdAt, results)) reasons.push("results_after");
  const then = a.priceAtAnalysis;
  const now = quote?.price;
  // already under it on the day of the analysis: redoing it would not take the reason away
  const wasUnder = bearBuyTarget != null && then != null && then > 0 && sameCurrency(a.priceCurrency, a.currency) && then < bearBuyTarget.value;
  if (bearBuyTarget?.comparablePrice != null && bearBuyTarget.comparablePrice < bearBuyTarget.value && !wasUnder) reasons.push("below_bear");
  // the tolerance keeps an exact 30% fall in: 3 * 0.7 is 2.0999999999999996
  if (then != null && then > 0 && now != null && now > 0 && sameCurrency(a.priceCurrency, quote?.currency) && now <= then * (1 - PRICE_DROP_STALE) * (1 + 1e-9)) reasons.push("price_drop");
  return reasons;
}

/** The day to redo the analysis from (YYYY-MM-DD), while the new accounts are not online yet:
 *  only when the results are the only reason. Null when there is nothing to wait for. */
export function redoFrom(reasons: StaleReason[], lastResultsDate: string | null, today: string): string | null {
  if (!lastResultsDate || reasons.length !== 1 || reasons[0] !== "results_after") return null;
  const from = new Date(dayOf(lastResultsDate));
  from.setUTCDate(from.getUTCDate() + RESULTS_NOTICE_AFTER_DAYS);
  const day = dayOf(from);
  return day > today ? day : null;
}

/** What the notice prints beside the reasons: the day the results came out, the fall in percent (30 = −30%),
 *  the day to redo the analysis from. */
export type StaleDetail = { resultsDate: string | null; dropPct: number | null; redoFrom: string | null };

export function staleDetail(a: Pick<SavedAnalysis, "priceAtAnalysis">, quote: QuoteInput, reasons: StaleReason[], ctx: StaleContext): StaleDetail {
  const then = a.priceAtAnalysis;
  const now = quote?.price;
  return {
    resultsDate: reasons.includes("results_after") && ctx.lastResultsDate ? dayOf(ctx.lastResultsDate) : null,
    dropPct: reasons.includes("price_drop") && then != null && now != null ? (1 - now / then) * 100 : null,
    redoFrom: redoFrom(reasons, ctx.lastResultsDate, ctx.today),
  };
}
```

`below_bear` guarda il prezzo salvato con l'analisi solo quando è confrontabile coi valori (`priceCurrency` uguale a `currency`): se era già sotto il prezzo d'acquisto ribassista il motivo non scatta, nemmeno quando il prezzo scende ancora, e resta `price_drop`. Senza un prezzo salvato confrontabile (nullo, non positivo, senza valuta o in un'altra) scatta sul solo prezzo di oggi (D-306).

`redoFrom` (D-293): risultati il 10 → dall'11 al 16 rende il 17, dal 17 `null`. Con un secondo motivo rende `null` da subito. Lo stato non cambia: `staleReasons` dà `results_after` dal giorno dopo i risultati, anche in quei giorni. La costante nasce qui e la 19b la importa.

`dayOf` accetta anche un `Date`: nel digest le righe hanno `createdAt` come `Date` (`lib/watchlist-analysis.ts:90-94`), e un confronto fra stringhe si romperebbe solo lì, senza un errore di tipo. E riduce al giorno anche `lastResultsDate`: le route la rendono come ISO intero, e «2026-03-10T00:00:00.000Z» confrontata così com'è con «2026-03-10» risulterebbe successiva allo stesso giorno.

### 4.3 La lettura (`lib/report/valuation-read.ts`, `latest-analysis.ts`)

- `readValuation(a, quote, ctx?: StaleContext): ValuationRead | null`: `ValuationRead` guadagna `stale: StaleReason[] | null` (`null` senza `ctx`: non calcolato), con `bearBuyTarget = { value: buyTarget.bear, comparablePrice: <il prezzo confrontabile che già calcola, :103> }`. Accanto a `stale` porta `staleDetail: StaleDetail | null` (`null` senza `ctx`).
- `readUnvaluable(a, quote?, ctx?)` (11): `UnvaluableRead` guadagna `stale` e `staleDetail`, con gli stessi tipi; `bearBuyTarget` è `null`.
- `readLatest(analysesNewestFirst, quote, ctx?)`, `readLatestValuation(…, ctx?)`: passano `ctx` avanti. `digestPriceRead(price, quoteCurrency, a, ctx?)` lo passa avanti e `DigestPriceRead` guadagna `stale` e `staleDetail`, anche nel ritorno anticipato (nessun prezzo, un'altra valuta: `read?.stale ?? null`). `getExitSignal` non cambia: su una «non so valutarla» non ha lettura (11), quindi non può portare l'avviso.
- Chi costruisce uno `StaleContext` prende `lastResultsDate` da `lastResultsOf(riga, today)` (§ 4.5), mai dalla colonna da sola.
- `buildTickerSummary`: `TickerSummaryInput` guadagna `today: string | null` e `earnings.lastResultsDate`; costruisce il contesto da sé con `lastResultsOf(input.earnings, today)`; `TickerSummary.stale: StaleReason[]` al posto di `staleForEarnings` (vuoto senza giorno) e `TickerSummary.staleDetail: StaleDetail | null`, presi da `readLatest`, per una valutata e per una «non so valutarla». `TickerSummary` porta anche `today: string | null`, perché `formatTickerSummaryForPrompt(s)` riceve solo lui e chiama `isFutureEarnings` (:196): senza giorno la parte `next earnings` non si stampa. La stessa funzione stampa `stale: results_after, price_drop` quando `stale` non è vuoto, e quando `staleDetail.redoFrom` non è nullo gli aggiunge la data (`stale: results_after (redo from 2026-03-17)`): sulla riga valutata subito dopo verdetto e affidabilità, e sulla riga «not valuable» (11) subito dopo i motivi, cioè anche nel ramo che esce prima perché `latest` è nullo; sulla riga «no valuation» non c'è mai. Il prezzo che serve a `price_drop` su una «non so valutarla» non posseduta c'è già: dalla 11 la route dell'Advisor quota i titoli con `readLatest(group, null).kind !== "none"`.
- `lib/earnings.ts`: via `isAnalysisStalePreEarnings` e `EARNINGS_QUARTER_DAYS`; `isFutureEarnings(date: string | null, today: string): boolean` riceve il giorno, riduce la data al suo e risponde vero per `>= today` (una data di oggi conta ancora come futura, come adesso); una data illeggibile risponde falso, come adesso, prima di passare da `dayOf` (che lancerebbe). Il commento di testa del file e quello di `isFutureEarnings`, che parlano di una data letta da Yahoo sulla quotazione, si riscrivono al vero.

### 4.4 A schermo

`components/report/stale-notice.tsx`: `<StaleNotice reasons detail ticker compact? />`, con `detail: StaleDetail | null`. Ambra (lo stesso token della pillola che sostituisce), il testo `t("staleTitle")` e sotto un motivo per riga: `{date}` è `formatEarningsDate(detail.resultsDate, locale)`, `{pct}` è `detail.dropPct` in percentuale intera; poi un collegamento «Rifai l'analisi» (`/analyze?ticker=…`, con `<a>`: gotcha 15). Quando `detail.redoFrom` non è nullo, al posto del collegamento c'è il testo `t("staleRedoFrom")`, con `{date}` = `formatEarningsDate(detail.redoFrom, locale)` (D-293): sparisce solo quel collegamento, mentre i pulsanti che rifanno l'analisi già presenti (`reAnalyzeBtn` in `components/analyses-list.tsx`, `rerunAnalysis` in `components/analysis-detail-chrome.tsx`) restano. `compact` rende il solo testo, coi motivi e, quando c'è, `staleRedoFrom` nel `title`, **senza collegamento**: serve dove l'avviso sta già dentro un collegamento (la home). La forma piena non sta mai dentro un `<button>` o un `<Link>`. Non rende niente con `reasons` vuoto o `null`. Variante di stampa in bianco e nero dentro `.print-report`.

| Superficie | Dove | Il giorno di oggi |
|---|---|---|
| `/analyses`, scheda | nella riga di `EarningsBadge` (`analyses-list.tsx:466-475`), fuori dal pulsante che apre la scheda, al posto della pillola | il giorno di `openedAt` (:657-658), che è `null` al primo disegno: senza giorno niente avviso |
| `/analyses`, striscia dei prossimi risultati | nessun avviso: nelle righe di `upcomingEarnings` (:803-818) si toglie il campo `stale` e nel disegno (:906-932) il ramo ambra; restano le sole date di oggi o future | lo stesso; finché è nullo la striscia non c'è |
| Pagina dell'analisi | `app/analyses/[id]/page.tsx` legge `db.earningsEstimate.findUnique({ where: { userId_ticker: { userId: session.user.id, ticker: analysis.ticker } }, select: { nextEarningsDate: true, lastResultsDate: true, confidence: true } })` e passa `lastResultsDate: string \| null` (`lastResultsOf` della riga, con le `Date` portate a ISO e il giorno del server) ad `AnalysisDetailBody`, che costruisce il `ctx` per `readValuation` (`components/analysis-detail-body.tsx:167`) e `readUnvaluable`; l'avviso sta sotto il verdetto (`components/report/report-shell.tsx:95-137`). Durante il caricamento della quotazione l'avviso mostra già `results_after`, che è in `read.stale` e non dipende dal prezzo. `below_bear` e `price_drop` non si possono prevedere e compaiono con la quotazione, senza spazio riservato: `placeholderRead` resta senza `ctx`. Se la quotazione non arriva, sul prezzo salvato con l'analisi vale il solo `results_after`: gli altri due confronterebbero quel prezzo con sé stesso e non scattano mai | preso al montaggio |
| Pagina del titolo | nell'intestazione, nel posto lasciato dalla 07b | preso al montaggio |
| Watchlist | nella riga di `EarningsBadge` (`watchlist-client.tsx:313-327`), fuori dal pulsante, al posto della pillola | preso al montaggio |
| Portafoglio | la riga chiama `readLatest(tickerAnalyses, { price: currentPrice, currency: quoteCurrency }, ctx)` e prende `stale` e `staleDetail` da `read`, sia con `kind: "valued"` sia con `kind: "unvaluable"`; l'avviso sta accanto al segnale d'uscita (`portfolio-list.tsx:312-327`), non solo dentro la tendina, e si vede anche quando il segnale non c'è | preso al montaggio |
| Home | accanto al badge (`hub-client.tsx:198-204`), in forma `compact`: la riga è tutta un `<Link>`; la home comincia a chiamare `fetchEarnings()` (oggi passa `earnings: null`, :168) | preso al montaggio |
| Digest | § 4.6 | `now` del cron |
| Pannello dal vivo di `/analyze` (`components/deep-value-panel.tsx:265`) | nessun avviso: la lettura resta senza `ctx`, quindi `stale` è `null`. L'analisi è appena finita ed è letta al prezzo a cui è stata fatta; l'avviso compare quando la si riapre | — |
| Riga del consulente | `formatTickerSummaryForPrompt`; la spiegazione della riga (`advisor-prompts.ts:99`) guadagna: «`stale`: the analysis is superseded (results came out after it, the price has gone under its bear-case buy price, or it fell 30% since): say that the analysis must be redone before acting on its verdict. With `redo from <date>`, say to redo it from that day, when the new accounts are online, not before.» | `const today = new Date().toISOString().slice(0, 10)`, calcolato nella route accanto a `currentDate` (`app/api/ai/advisor/route.ts:61-65`), che è un testo in inglese («December 26, 2026») e resta solo per il prompt |

**Le lenti su un'analisi superata.** Con `stale` non vuoto la pill `lensesToDo` (12b) non compare su `/analyses`, e `AnalystPanel`, che sulla pagina dell'analisi riceve la prop `isStale?: boolean`, non mostra il pulsante `analystRunAll` col suo costo: prima si rifà l'analisi, poi le lenti (D-248). Ogni lente resta lanciabile dalla sua scheda, e la partenza di default alla fine di una corsa (`runAll`) non cambia.

Chiavi nuove (EN / IT): `staleTitle` «Analysis superseded: redo it first» / «Analisi superata: prima rifalla»; `staleResultsAfter` «results came out on {date}, after this analysis» / «sono usciti i risultati il {date}, dopo questa analisi»; `staleBelowBear` «the price is under even the pessimistic scenario's buy price» / «il prezzo è sotto il prezzo d'acquisto perfino dello scenario pessimista»; `stalePriceDrop` «the price fell {pct} since the analysis» / «il prezzo è sceso del {pct} dall'analisi»; `staleRedo` «Redo the analysis» / «Rifai l'analisi»; `staleRedoFrom` «redo it from {date}, when the accounts are online» / «rifalla dal {date}, quando i conti saranno online». La chiave `staleSinceEarnings` si toglie; `EarningsBadge` (`components/earnings-badge.tsx`) perde la prop `stale` e guadagna `source?: "yahoo" | "ai" | null`: mostra «Trova la data (AI)» senza `fetchedAt` **oppure** con `source === "yahoo"` e `nextEarningsDate` nulla; i tre chiamanti che offrono la ricerca (`/analyses`, watchlist, portafoglio) gliela passano. Il quarto, `components/stock/stock-header.tsx` (07b), no: è senza `onRefresh` (D-48). Passa però il giorno di oggi a `isFutureEarnings`; prima del montaggio il badge non c'è.

### 4.5 Le date da Yahoo

- `types/market.ts` `QuoteResponse` guadagna `earningsDates: string[]` (i giorni `YYYY-MM-DD` distinti di `earningsTimestamp` e `earningsTimestampStart`, in ordine crescente; vuoto quando mancano) e `earningsDateIsEstimate: boolean | null` (`isEarningsDateEstimate`); `getQuote` li riempie, senza una chiamata in più.
- `lib/yahoo-client.ts`: `getEarningsCalendar(ticker: string): Promise<{ dates: string[]; isEstimate: boolean | null }>` (nuova) chiama `yahooFinance.quoteSummary(ticker, { modules: ["calendarEvents"] })` dentro `withRetry` e legge `calendarEvents.earnings`: i giorni `YYYY-MM-DD` distinti di `earningsDate`, in ordine crescente. Nessun giorno (o nessun `calendarEvents`) → `{ dates: [], isEstimate: null }`; un giorno → quello, con `isEarningsDateEstimate ?? null`; più giorni, che sono gli estremi di un intervallo → il solo primo, con `isEstimate: true`. Un errore si rilancia con `normalizeYahooError`, come in `getQuote`. La chiama solo il giro delle date del cron (sotto), mai una pagina.
- `lib/earnings.ts` (puro; `dayOf` viene da `lib/report/staleness.ts`):

```ts
export type EarningsRow = { nextEarningsDate: string | null; lastResultsDate: string | null; confidence: EarningsConfidence; source: "yahoo" | "ai"; fetchedAt: string };
/** Only the fields to write: an absent one is left as it is on the row. */
export type EarningsWrite = Partial<Pick<EarningsRow, "nextEarningsDate" | "lastResultsDate" | "confidence" | "source">>;

type ResultsRow = Pick<EarningsRow, "nextEarningsDate" | "lastResultsDate" | "confidence">;

const AI_CONFIRMED_HOLDS_DAYS = 30;

/** A CONFIRMED next date that has passed becomes the last results date: it is never lost.
 *  Null when there is nothing to roll. */
export function rollPassedDate(row: ResultsRow | null, today: string): { nextEarningsDate: null; lastResultsDate: string; confidence: "unknown" } | null;

/** The latest results date already out, for every reader: a confirmed next date that has
 *  passed counts at once, before any job rolls it. */
export function lastResultsOf(row: ResultsRow | null, today: string): string | null {
  return rollPassedDate(row, today)?.lastResultsDate ?? row?.lastResultsDate ?? null;
}

/** What the morning job writes from the quote; null when there is nothing to change. */
export function mergeYahooEarnings(row: EarningsRow | null, yahoo: { dates: string[]; isEstimate: boolean | null }, today: string): EarningsWrite | null;
```

  Tutte riducono ogni data al suo giorno (`dayOf`) prima di confrontarla: la riga porta ISO interi.

  `rollPassedDate` agisce solo con `confidence === "confirmed"` e `nextEarningsDate` **prima di** oggi: `lastResultsDate` = la più recente fra quella data e la salvata, la prossima si svuota e prende `confidence: "unknown"`. Una data di oggi resta la prossima; una stimata passata resta dov'è (`isFutureEarnings` la nasconde già).

  `lastResultsOf` è la lettura di tutti: ogni lettore che costruisce uno `StaleContext`, e `GET /api/datasets/latest`, passa di qui. Una data confermata ormai passata conta subito, anche nel fine settimana (il cron gira dal lunedì al venerdì) e per un titolo solo analizzato.

  `mergeYahooEarnings`: prima `rollPassedDate`. Poi, fra le date di Yahoo:
  - la più recente **prima di** oggi è candidata a ultima uscita: `lastResultsDate = max(salvata, data)`. Vale solo se `isEstimate !== true`, oppure se Yahoo dà anche una data di oggi o futura (allora `isEstimate` parla di quella);
  - la più vicina **di oggi o futura** diventa la prossima (`confidence: "confirmed"` se `isEstimate === false`, altrimenti `"estimated"`; `source: "yahoo"`), **tranne** quando la riga ha una prossima data di oggi o futura con `source: "ai"`, `confidence: "confirmed"` e `fetchedAt` da meno di 30 giorni.

  La prossima data si scrive solo se cambiano il giorno o `confidence`: a parità di entrambi la riga resta com'è, con la sua fonte, la citazione e `fetchedAt`, anche se `source` è `"ai"`.

  Quando cambia solo `lastResultsDate`, `confidence` e `source` non compaiono nel risultato. `null` se niente cambia.
- `lib/watchlist-analysis.ts`, in `runWatchlistAnalysisForUserInternal` (:39, la funzione comune al cron e all'invio a mano), **prima di ogni uscita anticipata** (oggi :45): si leggono le voci, i lotti aperti e le righe `EarningsEstimate` (la `select` di :65 guadagna `lastResultsDate`, `source`, `fetchedAt`); poi un primo giro sui simboli di `earningsTickersOf(userId): Promise<string[]>` (nello stesso file: i simboli distinti di watchlist ∪ lotti aperti; una funzione sola, che la 23b e la 23c allargano) legge la quotazione di ciascuno **una volta sola** e la tiene in una `Map`, con la pausa di 500 ms di oggi, applica `mergeYahooEarnings`, fa l'`upsert` e aggiorna la riga in memoria. È la prima scrittura di questo cron: sta in un `try/catch` per titolo, che registra l'errore con `console.warn` (simbolo e messaggio), e non ferma il digest. Il giro delle schede prende quotazione e date da lì: non chiama più `fetchQuote` e non aspetta.
  - `fetchQuote` (:15) ritorna anche `earningsDates` ed `earningsDateIsEstimate` (vuoto e `null` quando la quotazione non arriva).
  - Quando la quotazione è arrivata (`price` non nullo) con `earningsDates` vuoto, il primo giro, dopo averla messa nella `Map`, chiama `getEarningsCalendar(simbolo)` una volta e passa a `mergeYahooEarnings` le sue `dates` e il suo `isEstimate`; negli altri casi passa quelle della quotazione. La chiamata ha un `try/catch` suo: un errore vale come nessuna data, con lo stesso `console.warn`, e una confermata ormai passata si sposta lo stesso. La pausa di 500 ms resta una per simbolo, dopo le sue chiamate.
  - L'`upsert`: `update` = i campi del risultato, e quando c'è `source: "yahoo"` anche `sourceUrl: null` e `fetchedAt: now` (la citazione e la data dell'AI erano di un'altra data); senza `source` non tocca `sourceUrl` né `fetchedAt`, o i 30 giorni della data confermata dall'AI non scadrebbero mai. `create` = `{ source: "yahoo", …risultato }`.
  - Le date di `EarningsWrite` e di `rollPassedDate` sono giorni `YYYY-MM-DD`: chi scrive (il cron e `POST /api/earnings`) le converte con `new Date(giorno)` prima dell'`upsert`, perché Prisma rifiuta una data senza ora e il tipo `string` passa `tsc`; `null` resta `null`, un campo assente resta assente.
  - `runWatchlistAnalysisForAllUsers` (:192) prende gli utenti con una voce di watchlist **o** un lotto aperto (`OR: [{ watchlistItems: { some: {} } }, { positions: { some: { closedAt: null } } }]`) e legge anche `watchlistEnabled`, che entra in `UserForWatchlist` e decide solo il digest: dopo il giro delle date, la funzione esce se è falso o se la watchlist è vuota. Il commento di `watchlistEnabled` in `prisma/schema.prisma:28` («the cron skips this user entirely») si riscrive.
- `app/api/earnings/route.ts` (`POST`, la ricerca AI a richiesta): legge la riga, e in entrambi i casi applica **prima** `rollPassedDate`. Con una data trovata di oggi o futura: diventa la prossima, con `confidence` e `sourceUrl` della risposta, `source: "ai"`, `fetchedAt: now` (la vecchia prossima confermata e passata è già in `lastResultsDate`). Con `null`: la prossima e i suoi campi restano; se però non c'è una prossima data di oggi o futura, scrive `source: "ai"` e `fetchedAt: now`, così il badge dice «nessuna data trovata» e non propone di nuovo la prima ricerca. Una data trovata **prima di oggi** non è una prossima data: se la risposta la dà `confirmed`, `lastResultsDate` diventa la più recente fra quella e la salvata, altrimenti la data si ignora; in entrambi i casi il resto si tratta come una risposta `null`, e una prossima data futura già salvata resta coi suoi campi. Senza una riga salvata, con `null` la si crea, come oggi: `{ nextEarningsDate: null, confidence: "unknown", sourceUrl: null, source: "ai", fetchedAt: now }`, più `lastResultsDate` quando la data trovata era passata e `confirmed`. Il commento di testa (:4-5, «Yahoo was dropped…») si riscrive.
- `lib/cron-hour.ts` (nuovo, puro): `isEightAmInRome(now: Date): boolean`, con lo stesso `Intl.DateTimeFormat` di oggi e il confronto fra numeri (`Number(parte) === 8`: vero per «8» e per «08»). `app/api/cron/watchlist-analysis/route.ts` toglie la sua funzione, importa questa e chiama `isEightAmInRome(new Date())`: da un `route.ts` Next ammette solo i metodi HTTP e la configurazione, una funzione esportata da lì ferma `next build`. Il resto della route lo cambia la 19b.

### 4.6 Il digest (`lib/email.ts`)

Entrambe le varianti di `DigestItem` (11) guadagnano `stale: StaleReason[]` e `staleDetail: StaleDetail | null`: `valued` da `digestPriceRead`, `unvaluable` dalla sua `UnvaluableRead`. In `buildValuedCard` e `buildUnvaluableCard` (`lib/email.ts`): con `stale` non vuoto, una riga ambra piatta (un colore pieno aggiunto a `C`, :89-99: «a mail client may drop an rgba background»): «Analisi superata: prima rifalla.» e i motivi in italiano, con le parole di § 4.4: la data con `formatDate` (:126), il calo in percentuale intera, presi da `staleDetail`. Quando `staleDetail.redoFrom` non è nullo la riga finisce con «Rifalla dal {data}, quando i conti saranno online.» (D-293). Sulla scheda `valued` sta al posto di `underNote` (:238-243) e per ogni verdetto; la nota verde esiste solo lì, e resta solo su un «compra» non superato. `earningsNote` (:147-161): il ramo «Sono passati N giorni dai risultati attesi — aggiorna la data» sparisce e una data passata non rende niente (una confermata è ora `lastResultsDate`, una stimata non dice che i risultati siano usciti); «Risultati finanziari oggi» resta.

### 4.7 Il dataset da riusare (`app/api/datasets/latest/route.ts`)

Dopo `latestFinancialDataset` (:26), con un dataset trovato, la route legge `db.earningsEstimate.findUnique({ where: { userId_ticker: { userId: session.user.id, ticker: query.data.ticker } }, select: { nextEarningsDate: true, lastResultsDate: true, confidence: true } })`, porta le `Date` a ISO e risponde 204, come quando non c'è niente, se `isBeforeResults(stored.createdAt, lastResultsOf(row, today))`, con `today` il giorno UTC calcolato nella route. Senza riga o senza data il dataset si propone come oggi. La schermata di `/analyze` non cambia: riceve «nessun dataset» (`components/dataset-section.tsx:212-219`) e parte dalle scelte della ricerca, che dalla 16b aggiorna l'ultimo dataset `web` invece di rifare ogni anno. Il dataset resta salvato. Il commento di testa della route dice la regola.

Vale anche per un dataset incollato o fuso: l'incolla di prima dei risultati non si fonde con la ricerca nuova, come già oggi per un dataset di oltre 7 giorni; chi lo vuole lo incolla di nuovo.

La stessa regola vale per il comando: in `scripts/deep-value/commands.ts` `stato` non propone (nemmeno con `--lotto`, `da = "analisi"`) un dataset per cui `isBeforeResults(dataset.createdAt, lastResultsOf(<riga EarningsEstimate dell'utente e del titolo>, today))` è vero: il titolo riparte dalla ricerca, anche con `--riusa-dataset`, e la riga di `stato` dice il motivo. Senza questo l'analisi nuova, fatta sulle cifre vecchie, avrebbe un `createdAt` successivo ai risultati e non risulterebbe mai superata.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: «superata» è una lettura a schermo, nel digest e nella riga del consulente; non entra in un prompt di Deep Value, lente o ricerca. Rifare l'analisi passa il solo simbolo.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun modello decide se un'analisi è superata; il consulente lo legge già calcolato.
- **Valute** (regola 13): `below_bear` usa il prezzo confrontabile della lettura (stessa valuta dei valori) e guarda il prezzo salvato con l'analisi solo se `priceCurrency` è la valuta dei valori; `price_drop` confronta due quotazioni nella loro valuta; mai una conversione.
- **Nessuna AI nel cron** (`AGENTS.md:324`, `monitor.md:40-46`): il cron legge solo Yahoo: una quotazione per simbolo, più `calendarEvents` dove la quotazione non porta date.
- **La route del cron risponde `skipped` fuori dalle 8 di Roma**: la scrittura delle date si prova chiamando `runWatchlistAnalysisForAllUsers`, non la route. Che cosa renda il runtime di Vercel («8» o «08») non è misurato: il confronto fra numeri vale per entrambi.
- **Il golden non si tocca** (indice § 7, regola 8): dei prompt cambia solo quello dell'Advisor, che nel golden non c'è. Se si muove, è un errore.
- **L'orologio è un argomento**: i componenti prendono il giorno una volta al montaggio; prima del montaggio l'avviso non c'è (niente differenza fra server e client). Su `/analyses` l'istante del montaggio è `openedAt` (`components/analyses-list.tsx`), quello che la 10 passa alle righe di stato come `readAt`; l'orologio che la 10 rilegge a fine ora (`runClock`, `useRunClock`) serve solo alle righe di stato e non è il giorno dell'avviso.
- **Il servizio esterno, che cosa provare per primo** (senza spesa): uno script di sessione chiama `quote` di `yahoo-finance2` (non `getQuote`, che oggi non rende questi campi) su cinque titoli di Borsa Italiana e due esteri (fra cui `ENI.MI`, `ENEL.MI` e `AAPL`, che servono al giro del cron di § 7) e stampa **separati** i valori grezzi di `earningsTimestamp`, `earningsTimestampStart` e `isEarningsDateEstimate`; sugli stessi titoli chiama `quoteSummary` col modulo `calendarEvents` e stampa `earningsDate` e `isEarningsDateEstimate` (la libreria lancia su una risposta malformata: un titolo alla volta, in `try/catch`). Atteso: almeno una data per titolo, passata o futura, fra le due letture. L'esito va nella pagina del collaudo e non cambia il codice: § 4.5 prende entrambi i campi della quotazione, che coincidano o no, e chiede `calendarEvents` dove sono vuoti. Dove Yahoo non dà date in nessuna delle due letture, la data è quella che l'owner chiede all'AI dal badge, e `monitor.md` lo scrive come limite: `results_after` vale solo dove una data c'è.
- **Mirror**: `EarningsEstimate` non è `Analysis`, ma ha più lettori con l'elenco dei campi a mano: quelli di § 4.1, compresi i due nuovi (la pagina dell'analisi e la route del dataset da riusare).
- **Il seed**: `FNCT` ha la prossima data a +45 giorni e un'analisi di settembre: oggi mostra la pillola per il falso avviso, dopo no; le immagini di `/analyses` e `/watchlist` cambiano. Servono due righe nuove: un titolo con `lastResultsDate` dopo la sua analisi (un titolo nuovo, non uno di quelli di cui `e2e/pages.spec.ts:512-590` apre il dataset da riusare, cioè `TICKERS.grounded`, `TICKERS.panel` e `TICKERS.skipped`: con una data dei risultati successiva al dataset, la regola di § 4.7 lo nasconderebbe) e un titolo col prezzo dello stub al 65 % del `priceAtAnalysis` e il prezzo d'acquisto ribassista più basso di quello, così il suo solo motivo è `price_drop`. Il primo ha l'analisi del 2026-08-05 e `lastResultsDate` fissa al 2026-08-20: è passata più di una settimana, quindi l'avviso porta il collegamento e le immagini non cambiano da un giorno all'altro. I due titoli nuovi sono dell'utente A, ciascuno con un'analisi finita coi valori, una voce di watchlist e un lotto aperto; simboli, id e quotazioni finte stanno in `e2e/support/fixtures.ts`. La watchlist di A passa da 5 (dalla 11) a 7 voci: si aggiornano i due conteggi di `e2e/pages.spec.ts` (`toBe(4)` a :899 e :967 al commit di riferimento, 5 dopo la 11). Le due analisi non portano una `run`, così i conteggi dei badge di affidabilità (:738; su `/analyses` sono 4: 2 al commit di riferimento, più uno dalla 11 e uno dalla 14) non cambiano, e hanno un `createdAt` precedente a quello della banca (2026-09-10), così i tre titoli recenti della home restano gli stessi. I lotti aperti del portafoglio il test li conta dal database: lì non si tocca niente. `LMRA` (prezzo dello stub 1,5, prezzo d'acquisto ribassista 1,6, nessun `priceAtAnalysis`: vale il solo prezzo di oggi) diventa superata per `below_bear`: è l'esempio di quel motivo, e cambiano anche le immagini di `/analyses` e `/portfolio`.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/staleness.test.ts` | risultati il giorno dopo → sì; lo stesso giorno → no, anche con `lastResultsDate` come ISO intero («2026-03-10T00:00:00.000Z» su un'analisi del 10 marzo); una data futura o di oggi → no; acquisto ribassista 60 e prezzo all'analisi 70: oggi 59 → `below_bear`, 60 → no; prezzo all'analisi 59, oggi 58 → nessun motivo, oggi 41 → il solo `price_drop`; `priceAtAnalysis` nullo, oggi 59 → `below_bear`; prezzo all'analisi 59 con `priceCurrency` nulla o diversa da `currency`, oggi 59 → `below_bear`; `redoFrom` coi risultati del 10 marzo e il solo `results_after`: l'11 e il 16 → «2026-03-17», il 17 → `null`, l'11 con anche `price_drop` o `below_bear` → `null`, l'11 con la data come ISO intero → «2026-03-17», e in quei giorni `staleReasons` dà comunque `results_after`; `staleDetail` porta la stessa `redoFrom`; prezzo 7 da 10 → `price_drop`, 7,1 → no; 2,1 da 3 → `price_drop`; `staleDetail`: da 10 a 7 → `dropPct` 30 (`toBeCloseTo`), senza `price_drop` → `null`, `resultsDate` è il giorno solo con `results_after`; `priceCurrency` nulla o diversa → niente `price_drop`; GBp contro GBp con analisi in GBP → `price_drop` sì; `createdAt` come `Date` | `<=` al posto di `<` su `below_bear` (rossa a 60); togliere `!wasUnder` (rossa da 59 a 58); togliere da `wasUnder` il confronto fra le valute; `>=` sul giorno; `>=` al posto di `>` in `redoFrom` (rossa il 17); togliere da `redoFrom` il controllo del solo motivo; togliere la tolleranza (rossa a 2,1) |
| Puro | `__tests__/valuation-read.test.ts` | senza `ctx` `stale` è `null`; con `ctx` i tre motivi; margine 20, prezzo d'acquisto ribassista 60 (valore stimato ribassista 75), prezzo all'analisi 80: quotazione 70 → `stale` senza `below_bear`, 59 → con; il verdetto è identico con e senza; una «non so valutarla» con risultati dopo → `results_after` | cambiare il verdetto quando è superata; passare `intrinsic.bear` al posto di `buyTarget.bear` (rossa a 70) |
| Puro | `__tests__/latest-analysis.test.ts` (:200, :216) e i `toEqual` di `digestPriceRead` in `__tests__/valuation-read.test.ts` (:298-299, :305) | gli oggetti attesi di `digestPriceRead` guadagnano `stale: null` e `staleDetail: null` (senza `ctx`); con `ctx`, `digestPriceRead` porta i motivi anche dove il verdetto manca (altra valuta, nessun prezzo); quelli di `getExitSignal` restano identici | perdere `stale` nel ritorno anticipato |
| Puro | `__tests__/earnings-merge.test.ts` | prossima data confermata e passata → ultima uscita, e la prossima vuota con `confidence: "unknown"`; data di oggi → resta la prossima; stimata passata → non promossa e non toccata; Yahoo passata più vecchia della salvata → niente; Yahoo passata con `isEstimate: true` e nessuna futura → niente; Yahoo con una passata e una futura, `isEstimate: true` → entrambe scritte, la futura `estimated`; Yahoo futura sostituisce una stima; non sostituisce una confermata dall'AI di 10 giorni fa, sì una di 40; la riga con le date come ISO intero, prossima di oggi → resta la prossima; solo l'ultima uscita cambia → `source` e `confidence` assenti dal risultato; stesso giorno e stessa `confidence` con `source: "ai"` → `null`; niente da cambiare → `null`; `lastResultsOf`: confermata di ieri senza `lastResultsDate` → ieri, stimata di ieri → `null`, confermata di oggi → `null` | cancellare `lastResultsDate`; leggere in `lastResultsOf` la sola colonna; `<=` al posto di `<` su oggi; tenere una sola delle due date di Yahoo |
| Puro | `__tests__/earnings.test.ts` | `isFutureEarnings(date, today)`: ieri no, oggi sì, domani sì, `null` no; via i casi di `isAnalysisStalePreEarnings` (:33-61) | `>` al posto di `>=` |
| Puro | `__tests__/ticker-summary.test.ts` | `stale` e `staleDetail` nel riepilogo; nella riga del prompt un caso per la riga valutata (dopo verdetto e affidabilità) e uno per la «not valuable» (dopo i motivi); risultati di ieri come solo motivo → la riga dice `redo from` con la data, di otto giorni fa → no; con `today` nullo `stale` è vuoto e la riga non dice `next earnings`; via il caso `staleForEarnings` (:77-86) | stampare `stale` solo sulla riga valutata; non stampare `redoFrom` |
| Puro | `__tests__/advisor-prompts.test.ts` | il prompt spiega `stale` e `redo from`, e non contiene «3 months» | rimettere la frase |
| Route | `__tests__/advisor-route-summaries.test.ts` | una «non so valutarla» non posseduta viene quotata, e scesa del 30 % ha `stale: price_drop` nella sua riga | lasciare il riepilogo senza `today` |
| Server | `__tests__/watchlist-digest-items.test.ts` | il cron scrive le date per watchlist e lotti aperti, anche per un titolo senza analisi, per un utente coi soli lotti e per uno con le email spente (e a questi due nessun invio); una sola lettura della quotazione per simbolo; `getEarningsCalendar` (finto) chiamata una volta per un simbolo quotato senza date, e la sua data finisce sulla riga, mai per uno con le date sulla quotazione né per uno senza quotazione; se lancia, la scheda del titolo nel digest c'è lo stesso col suo prezzo e una prossima confermata e passata diventa ultima uscita; una scrittura da Yahoo della prossima porta `sourceUrl: null` e `fetchedAt`, una della sola ultima uscita no; un errore su un titolo non ferma gli altri e finisce in `console.warn`; `upsert` riceve oggetti `Date`; `DigestItem.stale` su una scheda `valued` e su una `unvaluable`; nessuna chiamata AI | leggere solo la watchlist; passare la stringa a `upsert`; non chiamare `getEarningsCalendar`; chiamarla per ogni simbolo |
| Adattatore | `__tests__/yahoo-client.test.ts` (il finto `yahoo-finance2` guadagna `quoteSummary`) | `getQuote`: `earningsTimestamp` e `earningsTimestampStart` in due giorni diversi → due giorni in ordine crescente, nello stesso giorno → uno, assenti → `[]` ed `earningsDateIsEstimate` `null`; `getEarningsCalendar`: un giorno con `isEarningsDateEstimate: false` → quel giorno e `false`; due giorni → il solo primo e `true`; nessun `calendarEvents` → `[]` e `null`; un errore si rilancia | leggere il solo `earningsTimestamp`; rendere tutti e due i giorni dell'intervallo |
| Route | `__tests__/earnings-route.test.ts` (nasce nella 15; il suo finto `db` guadagna `earningsEstimate.findUnique`) | risposta `null` dell'AI: la prossima confermata e passata diventa ultima uscita, una prossima futura resta coi suoi campi; data nuova trovata con la vecchia confermata e passata → la vecchia in `lastResultsDate`, la nuova come prossima con `source: "ai"`; risposta `null` su una riga `source: "yahoo"` senza prossima data → `source: "ai"` e `fetchedAt` di ora; risposta `null` con una prossima futura → `source` e `fetchedAt` invariati; data passata `confirmed` → in `lastResultsDate`, e la prossima futura già salvata resta; data passata `estimated` → nessuna data scritta; risposta `null` senza riga → riga creata con `source: "ai"` e nessuna data; `upsert` riceve oggetti `Date` | applicare `rollPassedDate` solo con `null`; non scrivere `source` con `null`; scrivere come prossima una data passata; passare la stringa a `upsert` |
| Route | `__tests__/datasets-latest-route.test.ts` (nuovo) | dataset del 9 marzo e risultati del 10 → 204; dataset del 10 marzo → 200 col dataset; nessuna riga, o nessuna data uscita → 200; prossima data confermata, passata dopo il dataset, con `lastResultsDate` nulla → 204; un dataset `merged` di prima dei risultati → 204; la riga si cerca con l'utente della sessione e il simbolo normalizzato. Il finto `db` di `__tests__/datasets-route.test.ts` guadagna `earningsEstimate.findUnique` | togliere il confronto; leggere la sola `lastResultsDate` |
| Comando | `__tests__/deep-value-cli.test.ts` | con l'orologio fermo all'11 marzo, un dataset del 9 marzo e risultati del 10: `stato <T>` su un titolo la cui ultima corsa è interrotta da due ore → `da` = `"ricerca"`, col motivo; lo stesso con `stato --lotto 1` e `iniziati["1"]` all'8 marzo; con un dataset del 10 marzo → `da` = `"analisi"` in tutti e due | togliere il confronto da `stato` |
| Puro | `__tests__/cron-hour.test.ts` (nuovo) | `isEightAmInRome` vera alle 07:00 UTC d'inverno e alle 06:00 UTC d'estate, falsa un'ora prima e dopo | confrontare la stringa con `"8"` (rossa dove il runtime rende «08», come Node 24.22); sostituire il fuso con uno scarto fisso (`now.getUTCHours() + 1 === 8`): rossa d'estate |
| Email | `__tests__/email-digest-*.test.ts` | «compra» superato: riga ambra con la data dei risultati e il calo in percentuale, e nessuna nota verde; «compra» non superato: nota verde; «non so valutarla» superata: riga ambra; risultati di tre giorni fa come solo motivo: la riga dice «Rifalla dal» con la data, con anche il calo no; una prossima data di oggi: «Risultati finanziari oggi»; una passata: nessuna riga dei risultati | togliere la frase «Rifalla dal»; lasciare la nota verde su un «compra» superato |
| Componente | `__tests__/stale-notice.test.tsx` (nuovo), `analyses-list-*`, `analyst-panel`, `watchlist-client`, `portfolio-list`, `hub-run-status` (il finto `fetch` risponde anche a `/api/earnings`) | l'avviso dove c'è il verdetto, con la data e la percentuale nei motivi (in `compact` nel `title`); con `detail.redoFrom` la frase con la data e nessun collegamento a `/analyze` dentro l'avviso, senza `redoFrom` il collegamento e nessuna frase, e in tutti e due i casi il pulsante `reAnalyzeBtn` della scheda di `/analyses` c'è; niente al primo disegno; in portafoglio una «non so valutarla» con risultati usciti dopo → avviso nella riga; un'analisi superata con le lenti da fare: nessuna pill e nessun «lancia le lenti da fare», i tre pulsanti singoli ci sono; nessun `<a>` dell'avviso dentro un `<a>` o un `<button>` (home, `/analyses`, watchlist); il badge con `source: "yahoo"` e nessuna data propone «Trova la data (AI)», con `"ai"` dice «nessuna data trovata» | il collegamento anche in `compact`; il collegamento anche con `redoFrom`; prendere `stale` da `readLatestValuation` in portafoglio; ignorare `isStale` nel pannello delle lenti |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | i due titoli nuovi del seed mostrano l'avviso su `/analyses`, watchlist, portafoglio, pagina del titolo e pagina dell'analisi; `FNCT` non mostra più niente; i due conteggi della watchlist di A (:899, :967) diventano 7. `LMRA` si vede solo in `e2e/visual.spec.ts` (`/analyses` e `/portfolio`): in `e2e/pages.spec.ts` non c'è più, perché `e2e/authorization.spec.ts`, che gira prima sullo stesso database, ne cancella l'analisi e il lotto | — |

## 7. Il collaudo

- **Prima del codice**: lo script di § 5 su Yahoo, e l'esito nella pagina.
- **A**: `ci:local` verde; fotografie **prima** di `/analyses`, `/watchlist`, `/portfolio`, home, pagina dell'analisi e del titolo di `FNCT` e di `ORNT`, a 1280 e 390; l'HTML del digest reso senza invio (`renderWatchlistDigestHtml`).
- **Dopo**: le stesse; atteso: su `FNCT` la pillola sparisce; l'avviso compare su `LMRA` (`below_bear`) in `/analyses` e in portafoglio, e sui due titoli nuovi, coi motivi giusti, su ogni superficie tranne la home, la cui striscia mostra i tre titoli più recenti (lì lo prova il test del componente); il verdetto di ogni titolo identico a prima; il digest con la riga ambra sul titolo superato.
- **I primi sette giorni dai risultati**: sull'ambiente isolato uno script di sessione porta la `lastResultsDate` del titolo nuovo a tre giorni fa; fotografie di `/analyses`, della pagina dell'analisi e del titolo, a 1280 e 390, e l'HTML del digest. Atteso: l'avviso resta, dice «rifalla dal» con la data di fra quattro giorni, non porta il collegamento, e i pulsanti per rifare l'analisi fuori dall'avviso ci sono. Poi il seed si rilancia.
- **Il giro del cron a mano**, sull'ambiente isolato, con uno script di sessione che chiama `runWatchlistAnalysisForAllUsers` (§ 5: la route risponde `skipped` fuori dalle 8 di Roma; il modulo è `server-only`: il tsconfig di `doc/guide/collaudo.md`), con l'app accesa (le quotazioni passano da `/api/quote`) e `watchlistEnabled` messo prima a falso sugli utenti del seed, così non parte nessun invio. I titoli del seed sono inventati e Yahoo non li conosce (`doc/guide/collaudo.md`), quindi prima del giro lo script aggiunge sul database isolato, all'utente A, due titoli veri in watchlist (`ENI.MI`, `AAPL`) e un lotto aperto di un terzo (`ENEL.MI`). Atteso: le righe `EarningsEstimate` di quelli per cui lo script di § 5 ha trovato una data, sulla quotazione o in `calendarEvents`, compreso il titolo col solo lotto; nessuna riga nuova né cambiata da Yahoo per i titoli del seed, e nessun arresto del giro. Alla fine il seed si rilancia.
- **Impatto su chi usa l'app**: un «compra» può portare accanto «prima rifalla»; nella prima settimana dopo i risultati l'avviso dice da quale giorno rifarla, e il collegamento compare dal settimo; un titolo che costava già meno del prezzo d'acquisto ribassista quando è stato analizzato non risulta superato per questo; la pillola «Nuovi dati dall'ultima analisi» non c'è più; le date dei risultati si aggiornano da sole ogni mattina; dopo i risultati `/analyze` e `/deep-value` non ripropongono il dataset di prima e partono dalla ricerca; su un'analisi superata spariscono la pill e il pulsante che lanciano le lenti da fare; se in produzione l'ora era letta come «08», il digest del mattino comincia ad arrivare da questo rilascio.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso, col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_earnings_last_results` (additiva).
2. Rilettura: `PRAGMA table_info("EarningsEstimate")` con le due colonne.

## 9. Documentazione

- `doc/guide/analisi-salvate.md`: «Superseded analyses» (i tre motivi, il ribassista usato e il prezzo salvato che era già sotto, i sette giorni prima dell'invito a rifarla, dove compare, che cosa non fa). `doc/guide/monitor.md`: il calendario (:46 «no separate "last earnings" field is needed» , :70 e :72 si riscrivono: Yahoo per l'ultima data, l'AI per la prossima dove manca), la scrittura del cron, e lo schema «DST-proof» (:28-36), il cui esempio confronta l'ora come stringa: passa al confronto fra numeri di `lib/cron-hour.ts`. `doc/guide/valutazione.md` § 2.7: una riga di rimando; § 2.10 (:223, :227): `stale` al posto di `staleForEarnings`. `doc/guide/advisor.md`: la riga del riepilogo. `doc/guide/dataset.md` (:62 e :64): il dataset di prima dei risultati non si ripropone, nemmeno al comando; l'incolla di prima dei risultati non si fonde con la ricerca nuova, come già un dataset di oltre 7 giorni: chi lo vuole lo incolla di nuovo. `doc/guide/yahoo.md`: `getEarningsCalendar` nella riga d'apertura e un punto in «Key Gotchas» (le due date della quotazione, l'intervallo di `calendarEvents`, chi la chiama).
- `CLAUDE.md`: la riga «Next-earnings calendar» di «Current Features» («AI-sourced» diventa «Yahoo and AI»); una riga nuova «Superseded analyses»; «Last Updated». `AGENTS.md`: `staleness.ts`, `stale-notice.tsx` e `cron-hour.ts` sulle righe dei loro gruppi (nella riga `monitor` esce `isAnalysisStalePreEarnings()`); `getEarningsCalendar` nelle due righe che elencano le letture da Yahoo (:48, :79); saldo zero.
- Indice: la parte 19a di C-36 uguale alle firme di § 4.2, § 4.3, § 4.4 e § 4.5; riga B2a.
- Saldi attesi, sulla misura d'inizio sessione: `analisi-salvate.md` circa +14 righe; `monitor.md` circa +6; `valutazione.md` al più +2 (tetto 400: se le spec precedenti l'hanno riempita, il rimando va in `analisi-salvate.md`); `advisor.md` +1; `dataset.md` al più +1; `yahoo.md` +1; `CLAUDE.md` circa +200 caratteri; `AGENTS.md` zero righe.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| L'avviso in app e per email «sono usciti i risultati: rifai l'analisi», sette giorni dopo | 19b |
| Il parere dell'AI «È ancora valida?» | 19c |
| Il prossimo passo che non propone di rifare un'analisi nei primi sette giorni dai risultati (D-293): la regola è `redoFrom`, qui | 23b, 23d |
| «Prima rifai l'analisi» al posto di «valuta una vendita» | 23d (D-266) |
| L'aggiornamento automatico delle date per i titoli solo analizzati | 23b e 23c, da quando il consulente prende il titolo fra i suoi; prima, l'unica data è quella chiesta all'AI dal badge (§ 3) |

---

`/implementa doc/evoluzioni/19a-analisi-superata.md` · Opus 5.6 · medium · L · una regola nuova dentro la lettura unica, otto superfici che la mostrano, la prima scrittura del cron del mattino e la sua ora corretta, il dataset vecchio che non si ripropone e una migrazione.
