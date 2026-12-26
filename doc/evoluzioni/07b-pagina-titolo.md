# 07b — La pagina del titolo `/stocks/[ticker]`: riepilogo, valutazione, storico del prezzo, analisi

> **Stato**: da implementare (riscritta il 2026-12-26 sul metodo nuovo; il file di prima è in `git log -- doc/evoluzioni/07b-pagina-titolo.md`). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 11 unita (`readLatest`, l'esito «non so valutarla», C-36). **La usano**: 07b2 (i grafici), 19 (l'avviso «analisi superata» accanto al verdetto), 20 (lo storico dei dati), 23b, 24.

Sei superfici dell'app portano già un collegamento alla pagina di un titolo, e tutti rispondono 404.

## 1. Il problema oggi

1. **La pagina non esiste.** `app/` non ha `stocks/`. I collegamenti sì, tutti con un cast `as Route` che aspetta la route: `components/analyses-list.tsx:393`, `analysis-detail-chrome.tsx:24`, `hub-client.tsx:194`, `portfolio-list.tsx:252` e `:1395`, `watchlist-client.tsx:242`; più l'email del digest (`stockPageUrl`, `lib/email.ts:209-212`). La barra di navigazione la considera già sua (`isNavActive`, `components/nav-bar.tsx:44-46`). `CLAUDE.md § Not yet present` la elenca.
2. **Il riepilogo per titolo c'è e nessuna pagina lo mostra intero**: `buildTickerSummary` (`lib/stocks/ticker-summary.ts:79`) lo leggono il prompt dell'Advisor e la striscia della home. Non porta l'intervallo dei campioni né il margine: quelli stanno nella lettura (`readLatestValuation`, `lib/report/valuation-read.ts:142`; dalla 11 `readLatest`).
3. **Lo storico del prezzo ha una route e nessun lettore**: `GET /api/history/[ticker]?range=1y|5y` (`app/api/history/[ticker]/route.ts`), cache di un'ora (`lib/price-history.ts`).
4. **I parametri di una pagina arrivano codificati.** In Next 15.5 un segmento dinamico passa da `encodeURIComponent` (`node_modules/next/dist/shared/lib/router/utils/get-dynamic-param.js:37-38`): `^GSPC` arriva `%5EGSPC`. `lib/ticker.ts` ammette quei simboli e `__tests__/email-digest-link.test.ts:90` fissa il collegamento `/stocks/%5EGSPC`. La decodifica oggi è una funzione locale della route dello storico (`safeDecode`, `route.ts:12-18`).
5. **`latestFinancialDataset` legge una riga sola** (`lib/datasets/store.ts:61-71`): se la più recente è illeggibile (un avviso fuori lista annulla l'intera riga, `lib/datasets/parse.ts:18-21`) risponde `null`, non la precedente.
6. **Il montaggio del righello è copiato in due pagine.** `ValuationRuler`, `ComparisonTable` e `LensRangeLine` sono già condivisi (`components/report/valuation-ruler.tsx`); chi li mette insieme no: segni, selettore del livello, tabella e riga delle lenti stanno in `components/analyses-list.tsx:368-382` e `:518-563` e, uguali, in `components/watchlist-client.tsx` (`markers`, righello, selettore, tabella). La pagina del titolo sarebbe la terza copia.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| T1 | `/stocks/<ticker>` risponde per ogni titolo che ha almeno una cosa fra analisi finite, lotti (aperti o chiusi), voce di watchlist, dataset; senza niente mostra lo stato vuoto col prezzo, lo storico e l'invito ad analizzare (non un 404) | `__tests__/stock-page-data.test.ts`; e2e |
| T2 | Un simbolo non valido è 404; `%5EGSPC` apre `^GSPC`; senza sessione si va a `/login`; i dati di un altro utente non compaiono | e2e (`pages.spec.ts`, la coppia A/B) |
| T3 | L'intestazione mostra prezzo, verdetto con l'affidabilità accanto, prezzo d'acquisto e distanza, tutti dalla lettura unica (`readLatest`); su un titolo «non so valutarla» mostra quell'esito e nessun righello; finché il prezzo non è arrivato, o senza un prezzo confrontabile, non mostra né verdetto né affidabilità; con quotazione e analisi in valute diverse lo dice | `__tests__/stock-header.test.tsx`; e2e sul titolo `NVAL` del seed |
| T4 | Il montaggio del righello e della tabella di confronto è lo stesso componente su `/analyses`, sulla watchlist e sulla pagina, con gli stessi valori | `__tests__/valuation-section.test.tsx` (regressione sui valori del righello) |
| T5 | Lo storico del prezzo ha l'asse fino a oggi, un segno per ogni analisi dentro l'intervallo al suo prezzo di allora, il selettore 1 anno / 5 anni; se il prezzo di allora e lo storico sono in valute diverse il segno non c'è; se lo storico non arriva la pagina lo dice e il selettore resta usabile | `__tests__/price-history-chart.test.tsx` (la tabella per lettori di schermo) |
| T6 | L'elenco delle analisi porta data, metodo, valore base, prezzo d'acquisto, l'esito, le lenti fatte e il collegamento al report; un'analisi finita senza valori lo dice; una corsa non finita mostra la riga di stato di `/analyses`, coi suoi pulsanti, anche quando il titolo non ha altro | componente; e2e sui titoli `NSCA` e `PNGL.MI` |
| T7 | La pagina non lancia AI | `git grep -n "onRefresh" -- components/stock` vuoto; e2e: nessuna chiamata a `/api/ai/**` né a `POST /api/earnings` |
| T8 | I sei cast `as Route` verso `/stocks/` non ci sono più, e ogni collegamento del seed risponde 200 | `git grep -n "as Route" -- components` vuoto; e2e |
| T9 | A 390 px nessuno scorrimento orizzontale | visual |

## 3. Decisioni

- **Dell'owner**: D-3 (la route per titolo; `/analyses/[id]` resta il singolo report), D-18 (lo storico del prezzo), D-25 (valute diverse: niente guadagno né segni), D-48 e D-271 (la pagina non lancia AI, nemmeno la ricerca delle date), D-49 (vuota solo senza alcun dato), D-87 (contano le sole analisi finite; le altre hanno la riga di stato), D-246 (l'avviso «analisi superata» anche qui: lo porta la 19), D-270 (niente pagina di confronto fra titoli).
- **Adottate, ribaltabili**: T-20 (il nome e la decodifica), T-245 (niente ripiego sulle analisi senza dataset; la riga di stato; l'asse fino a oggi; badge dell'affidabilità e intervallo, non la scheda del margine; l'analisi vera del collaudo col comando).
- **Adottate qui, ribaltabili** (T-262):
  - **La 07b si divide** (regola 15): questa è la pagina; i grafici dei fondamentali, dei multipli e della storia delle stime sono la **07b2**.
  - **La decodifica sta in un posto solo**, `decodeTicker` in `lib/ticker.ts`: `null` su una sequenza malformata; la usano la pagina e la route dello storico.
  - **Il prezzo è quello di oggi o niente**: come sulle liste, senza il ripiego sul prezzo dell'analisi che ha la pagina del report (D-201 resta lì).
  - **Il dataset mostrato è l'ultimo leggibile**: qui è una riga in fondo alla pagina, «Dati del … (origine)»; se uno più recente non si legge, o se non se ne legge nessuno, la riga lo dice. La 07b2 la sostituisce con la sezione compatta.
  - **Il caricatore risponde sempre coi dati, più `isEmpty`** (la sostanza di D-49 non cambia: le corse non finite da sole non bastano): lo stato vuoto disegna comunque le loro righe di stato (T-245).
  - **Gli anni calcolati dal codice si leggono in un posto solo**, `derivedYearsOf` (`lib/datasets/derived-years.ts`), che nasce qui e serve alla 07b2 e alla 20.
  - **La watchlist adotta qui il montaggio condiviso del righello**: è la stessa copia, con in più la valuta accanto ai valori.
  - **Le analisi sul grafico del prezzo sono punti di una seconda serie**, non `ReferenceDot`: solo una serie alimenta il tooltip.
  - **Dopo «Elimina» su una corsa non finita si resta sulla pagina**, che si rilegge.
  - **Lo stato vuoto mostra prezzo e storico**: chi arriva da una ricerca vede comunque qualcosa del titolo.
  - **Un prezzo in pence si scrive col codice della valuta accanto al numero**, non col formato di valuta di `Intl` (che legge `GBp` come sterline): il difetto è scritto in `doc/guide/yahoo.md`, e la 21 lo chiude per il portafoglio.

## 4. La soluzione

### 4.1 Il caricatore (`lib/stocks/stock-page-data.ts`, `server-only`)

```ts
export type StockPageDataset = {
  id: string;
  createdAt: string;
  origin: DatasetOrigin;
  dataset: FinancialDataset;                 // no pasted blocks, no research notes: they never cross to the client
  derivedYears: DerivedYears;                // from the stored warnings (lib/datasets/derived-years.ts)
};

export type StockPageData = {
  ticker: string;
  companyName: string;
  analyses: SavedAnalysis[];                 // finished, newest first, ANALYSIS_SUMMARY_SELECT (resultJson kept, no text blobs)
  unfinished: Pick<SavedAnalysis, "id" | "ticker" | "runStatus" | "runStartedAt" | "runError" | "runPhase" | "createdAt" | "datasetId">[];
  dataset: StockPageDataset | null;
  hasUnreadableNewer: boolean;               // a row newer than `dataset` did not parse; with `dataset` null, none did
  positions: Position[];                     // open and closed lots
  onWatchlist: boolean;
  earnings: TickerSummaryInput["earnings"];
  dividendsReceivedEur: number | null;
  isEmpty: boolean;                          // no finished analysis, lot, watchlist item or dataset row: unfinished runs do not count
};

/** Everything the page of one ticker shows; `isEmpty` when the user has nothing on it. */
export async function loadStockPageData(userId: string, ticker: string): Promise<StockPageData>;
```

Le letture, in un `Promise.all`, ognuna con `userId` nel `where`: le analisi finite (`runStatus: "done"`, `ANALYSIS_SUMMARY_SELECT`, `lib/analyses-select.ts:74`); le non finite (i soli campi sopra); `latestReadableDataset(userId, ticker)` (nuova in `lib/datasets/store.ts`: le cinque righe più recenti del titolo, la prima che `parseStoredDataset` legge, e se ne ha saltata una); lotti; voce di watchlist; `EarningsEstimate`; `loadDividendTotals(userId)` → il totale del titolo. Le righe diventano `SavedAnalysis` come nella route dell'Advisor (`app/api/ai/advisor/route.ts:108-113`: date in ISO), non come nel digest. `companyName`: dall'analisi più recente, poi da un lotto, poi dalla watchlist, poi il simbolo. `isEmpty` è vero solo se mancano analisi finite, lotti, voce di watchlist e dataset (D-49: le non finite da sole non bastano, ma restano in `unfinished`); una riga di dataset illeggibile conta come un dataset, quindi con sole righe illeggibili `isEmpty` è falso.

`lib/datasets/derived-years.ts` (puro):

```ts
/** The fiscal years of a stored dataset whose figure the company did not publish: computed by
 *  the code, or the quote's share count. The first three keys are the dataset's own fields. */
export type DerivedYears = { ebitda: number[]; freeCashFlow: number[]; tangibleBookValue: number[]; sharesFromQuote: number[] };
export function derivedYearsOf(warnings: ReconciliationWarning[]): DerivedYears;
```

`derivedYearsOf` legge gli anni dal `detail` (`"2023, 2024"`) per `ebitda_derived`, `fcf_derived` e `tbv_derived`, e da `fiscalYear` per `shares_from_quote`, il cui `detail` è «Yahoo Finance, 2026-12-01» (`lib/grounding/shares.ts:75`). Confronta il codice come `string` (`const code: string = w.code`): `tbv_derived` entra nell'unione dei codici con la 13a, e così il modulo compila anche prima di lei, con `tangibleBookValue` vuoto.

`lib/ticker.ts`:

```ts
/** A ticker as a page or a route receives it in the URL, decoded; null when the escape is malformed. */
export function decodeTicker(raw: string): string | null {
  try { return decodeURIComponent(raw); } catch { return null; }
}
```

### 4.2 La pagina (`app/stocks/[ticker]/page.tsx`, server)

`auth()` → senza sessione `redirect("/login")`; `decodeTicker((await params).ticker)` → `null` o `tickerSchema` non valido → `notFound()`; `loadStockPageData`; `generateMetadata`: `${ticker} – Stock`. La pagina non chiama Yahoo dal server: prezzo e storico li chiede il client (`/api/quote`, `/api/history`), così gli stub dell'e2e li vedono.

### 4.3 I componenti (`components/stock/`, client)

- **`stock-page.tsx`**: lo stato `quote: "loading" | { price, currency, changePct } | "unavailable"` e lo storico; `readLatest(data.analyses, quote)` (C-36) e `buildTickerSummary` coi lotti aperti. Lo stato vuoto (`data.isEmpty`): `t("stockPageEmptyTitle")`, prezzo, storico, azioni e, se ce ne sono, le righe di stato di `unfinished` (lo stesso `analyses-timeline.tsx`).
- **`stock-header.tsx`**: nome e simbolo; prezzo (`priceDigits`, col codice della valuta) e variazione del giorno; secondo `LatestRead.kind`: `valued` → badge del verdetto (`VERDICT_BADGE`) e `<ReliabilityBadge>`, tutti e due solo se `read.verdict != null` (`readValuation` calcola l'affidabilità anche senza un prezzo confrontabile, e da sola non dice niente: la regola di `lib/stocks/ticker-summary.ts:122`); con `read.currencyMismatch`, al loro posto, `t("verdictCurrencyMismatch")` con le due valute, come in `analyses-list.tsx:512-516`; prezzo d'acquisto e valore base con `formatEstimate`, l'intervallo dei campioni accanto alla base (`samplesRange`), la distanza; `unvaluable` → `<UnvaluableBadge>` (11) coi motivi; `none` → niente. Con `quote === "loading"` o `"unavailable"` niente verdetto né affidabilità. Poi: il badge della posizione (azioni, costo medio, guadagno % solo a valute uguali), il guadagno realizzato se ci sono solo lotti chiusi, il badge «in watchlist», `<EarningsBadge>` senza `onRefresh` e solo per una data futura (`isFutureEarnings`), i dividendi incassati. Nessun avviso sull'età dell'analisi: lo porta la 19.
- **`components/report/valuation-section.tsx`** (estratto da `analyses-list.tsx`; lo usano `/analyses`, la watchlist e la pagina): `<ValuationSection read level onLevelChange currency? />` = `ValuationRuler` esteso coi segni (analisi e lenti, proiettati sul livello) + il selettore del livello, solo con un margine maggiore di zero + `ComparisonTable` + `LensRangeLine`. Tutto viene da `read` (`intrinsic`, `buyTarget`, `mosPercent`, `lensRange`, `price`, `currencyMismatch`: con valute diverse il prezzo non va sul righello) e da `presentAnalysts(read.analysis)`. `currency` la passa la sola watchlist, come oggi (`watchlist-client.tsx`, la costante `currency`). La riga del verdetto, la nota di valuta e il righello piccolo della scheda chiusa restano nelle due pagine. Sulla pagina del titolo compare solo con `kind: "valued"`; con `unvaluable` al suo posto `<UnvaluableCard>` (11).
- **`price-history-chart.tsx`**: `LineChart` con asse X numerico (`type="number"`, `scale="time"`, dominio dal primo punto a **oggi**) e due serie. La prima, `<Line dataKey="close" connectNulls dot={false}>`, sono le chiusure. La seconda, `<Line dataKey="mark" stroke="none">` con un `dot` che ha riempimento e raggio suoi, sono le analisi: ogni analisi finita con `priceAtAnalysis`, dentro il dominio e con `sameCurrency(a.priceCurrency, history.currency)`, entra nei dati come punto `{ t, close: null, mark: a.priceAtAnalysis, analysis: a }`, in ordine di tempo fra le chiusure (il tooltip prende il punto per posizione). Un punto col solo `close: null` non aprirebbe il tooltip (`filterNull` toglie le voci nulle): per questo `mark` è una serie. I dati li prepara una funzione pura esportata, `priceChartPoints(history, analyses, now)`. Il tooltip legge `payload[0].payload.analysis`: data, valore base con `a.currency`, esito di allora: `readValuation(a, { price: a.priceAtAnalysis, currency: a.priceCurrency })`, o «non so valutarla» (`readUnvaluable`); con `verdict` nullo (prezzo di allora e analisi in due valute) nessun esito. Su un punto senza `analysis` il tooltip scrive la data e la chiusura (`priceDigits`, col codice della valuta dello storico). Selettore 1 anno / 5 anni. Se `/api/history` non risponde 200 (400 o 503) al posto del grafico c'è `t("stockPriceHistoryUnavailable")`, e il selettore resta: cambiare intervallo rifà la richiesta. `<figure>` con `role="img"` sul grafico e la tabella `sr-only` sorella (una riga per analisi segnata); `isAnimationActive={false}`; il colore `--chart-1`; la scheda porta `.print-report` (`AGENTS.md § Recharts`). L'etichetta dell'asse Y è il codice della valuta dello storico.
- **`analyses-timeline.tsx`**: prima le non finite, ciascuna con `<AnalysisRunStatus>` (`components/analysis-run-status.tsx`; `onDelete` chiama la cancellazione e poi `router.refresh()`); poi le finite: data, metodo, l'esito, le lenti fatte, il collegamento a `/analyses/[id]`. L'esito ha tre casi, in quest'ordine: `readUnvaluable(a)` non nullo → «non so valutarla»; la terna dei valori → base e prezzo d'acquisto (`formatEstimate`); nessuno dei due (un'analisi salvata senza i suoi numeri) → `t("noValuationData")`, che c'è già.
- **`dataset-line.tsx`**, in fondo: con `data.dataset`, `t("stockDatasetAsOf")`, la data e l'origine fra parentesi (`datasetOriginPaste`, `datasetOriginWeb`, `datasetOriginMerged`, che ci sono già), e sotto `t("stockDatasetUnreadable")` se `data.hasUnreadableNewer`; senza `data.dataset` e con `hasUnreadableNewer`, `t("stockDatasetNoneReadable")`; altrimenti niente.
- **`stock-actions.tsx`**: «Analizza» (`window.location.href = /analyze?ticker=…`: gotcha 15 di `AGENTS.md`, mai `router.push`); «Aggiungi alla watchlist» / «In watchlist» (`POST /api/watchlist` con `{ ticker, companyName }`; 409 → «In watchlist»); «+ Posizione» (collegamento a `/portfolio`). Tutti `print:hidden`.
- **I posti delle spec seguenti**, scritti come commenti di sezione e nient'altro: sotto la valutazione i grafici (07b2); accanto al verdetto l'avviso della 19; in fondo lo storico dei dati (20).
- I sei cast `as Route` e i due commenti «The cast goes once the /stocks/[ticker] route exists» (`hub-client.tsx:192`, `analysis-detail-chrome.tsx:23`) si tolgono. `app/api/history/[ticker]/route.ts` usa `decodeTicker`.

Chiavi nuove (EN / IT): `stockPageEmptyTitle` «No saved data for this ticker yet» / «Nessun dato salvato per questo titolo»; `stockAnalyzeCta` «Analyze» / «Analizza»; `stockAddPositionCta` «+ Position» / «+ Posizione»; `stockSectionValuation` «Valuation» / «Valutazione»; `stockSectionPrice` «Price history» / «Storico del prezzo»; `stockSectionAnalyses` «Saved analyses» / «Analisi salvate»; `stockRange1y` «1y» / «1 anno»; `stockRange5y` «5y» / «5 anni»; `stockPriceHistoryAria` «Daily close with a mark for each analysis» / «Chiusure giornaliere con un segno per ogni analisi»; `stockDividendsReceived` «Dividends received» / «Dividendi incassati»; `stockRealizedPnl` «Realized P&L» / «Guadagno realizzato»; `stockPriceUnavailable` «Price unavailable» / «Prezzo non disponibile»; `stockDatasetUnreadable` «A newer dataset of this ticker could not be read: the one shown is the latest readable.» / «Un dataset più recente di questo titolo non si legge: quello mostrato è l'ultimo leggibile.»; `stockDatasetNoneReadable` «The datasets of this ticker could not be read.» / «I dataset di questo titolo non si leggono.»; `stockDatasetAsOf` «Data as of» / «Dati del»; `stockPriceHistoryUnavailable` «Price history unavailable» / «Storico del prezzo non disponibile».

### 4.4 Il seed e l'e2e

I titoli che servono ci sono già: `ORNT` (analisi con le lenti, lotto aperto, dataset), `FNCT.MI` (due lotti, dividendi incassati), `AIRN.MI` (banca), `OKPI` (solo watchlist), `PNGL.MI` (un lotto chiuso e un'analisi finita senza valori), `CAPR` (solo dataset), `NSCA` (corse non finite, con dataset e watchlist), `NVAL` e `DWEK` (dalla 11), `BQKA` (dell'utente B). `LMRA` non si usa (lo svuota `authorization.spec.ts`). `e2e/pages.spec.ts`: una prova per ciascuno dei casi di T1, T2, T3, T6 che questi titoli coprono (`PNGL.MI`: guadagno realizzato e il testo di `noValuationData` nell'elenco; `CAPR`: la riga «Dati del»), e che ogni collegamento verso `/stocks/` presente nelle pagine del seed risponda 200. I soli lotti chiusi e le sole corse non finite non hanno un titolo nel seed: li prova `stock-page-data.test.ts`. `e2e/visual.spec.ts`: `stock-ornt`, `stock-nval`, `stock-empty`, a 1280 e 390.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: la pagina mette accanto posizione e valutazione **a schermo**; niente di ciò che carica entra in un prompt. «Analizza» passa il solo simbolo.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun componente calcola un verdetto suo; `getVerdict`, `getSignalStrength` e il margine non si chiamano fuori da `valuation-read.ts` (`AGENTS.md:322`).
- **Valute** (regola 13): guadagno, distanza e segni sul grafico solo a valute uguali; mai una conversione. `priceAtAnalysis` è nella valuta della quotazione di allora, `priceCurrency`, non in quella dell'analisi, `currency` (`types/analysis.ts:98-99`): un prezzo in pence sta su uno storico in pence anche se l'analisi è in sterline, e allora il segno c'è e il verdetto no.
- **I frazionamenti nello storico del prezzo: si prova per primo.** `getPriceHistory` prende `close` da Yahoo (`lib/yahoo-client.ts:200`), e il codice non dice se è rettificato. Prima di scrivere il grafico si chiede `/api/history/<titolo>?range=5y` sull'app isolata (§ 7) per un titolo che ha frazionato le azioni negli ultimi cinque anni e si confronta una chiusura di prima col prezzo di allora. Il grafico non cambia in nessuno dei due casi; cambia la frase del limite in `doc/guide/yahoo.md`: rettificato → «il segno di un'analisi fatta prima di un frazionamento sta lontano dalla linea»; non rettificato → «al frazionamento la linea fa un salto».
- **Che cosa attraversa il confine col client**: mai i blocchi incollati, mai le note di ricerca, mai un `reportMd`; `resultJson` sì (lo leggono affidabilità e campioni).
- **Hydration**: i formati `Intl` senza lingua dietro `mounted`; `formatEstimate` con la lingua del contesto non ne ha bisogno.
- **Recharts in jsdom**: polyfill di `ResizeObserver` nel file di test, `vi.mock("recharts", …)` con contenitore a dimensioni fisse; le asserzioni sulla tabella `sr-only`, mai sull'SVG. Un'analisi fuori dal dominio la toglie `priceChartPoints`, non Recharts: il conto dei segni nei test si fa sul dominio, non con una cifra (le date del seed invecchiano).
- **Le date del seed cadono anche di sabato e domenica** (l'analisi di `ORNT` è di una domenica): per questo l'asse è numerico.
- **`.card` taglia i figli posizionati** (`overflow: hidden`): il tooltip vicino al bordo si guarda a 390.
- **Nessuna query N+1**: tutte in un `Promise.all`.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Server | `__tests__/stock-page-data.test.ts` (`db` finto) | `isEmpty` vero senza niente; falso col solo dataset, coi soli lotti chiusi, con la sola watchlist, con sole righe di dataset illeggibili (`dataset` nullo e `hasUnreadableNewer` vero); le sole corse non finite danno `isEmpty` vero e restano in `unfinished`; ogni query porta `userId`; il dataset più recente illeggibile → il precedente e `hasUnreadableNewer`; i blocchi e le note non sono nel risultato; `derivedYears` dagli avvisi | `latestFinancialDataset` al posto della lettura a cinque righe |
| Puro | `__tests__/ticker.test.ts` | `decodeTicker("%5EGSPC")` → `^GSPC`; `"ENI.MI"` invariato; `"%E0%A4%A"` → `null` | restituire il testo grezzo |
| Puro | `__tests__/derived-years.test.ts` | `ebitda_derived` con «2023, 2024» → i due anni; `shares_from_quote` con `fiscalYear` 2024 e `detail` «Yahoo Finance, 2026-12-01» → `sharesFromQuote: [2024]`; `tbv_derived` → `tangibleBookValue`; nessun avviso → quattro elenchi vuoti | leggere il `detail` di `shares_from_quote` |
| Componente | `__tests__/stock-header.test.tsx` | i tre esiti di `readLatest`; prezzo in caricamento e prezzo `"unavailable"` → niente verdetto né affidabilità; quotazione in un'altra valuta dall'analisi → niente verdetto né affidabilità, e la nota con le due valute; lotto in un'altra valuta → niente guadagno; soli lotti chiusi → realizzato; data dei risultati passata → nessun badge; nessun pulsante che lanci AI | mostrare l'affidabilità durante il caricamento |
| Regressione | `__tests__/valuation-section.test.tsx` | i valori del righello e della tabella di `/analyses` e della watchlist identici prima e dopo l'estrazione, ai due livelli; il selettore assente con margine zero; `currency` accanto ai valori solo se passata | — |
| Componente | `__tests__/price-history-chart.test.tsx` | una riga per analisi dentro il dominio; fuori dominio, senza prezzo, con `priceCurrency` diversa dallo storico o nulla: assente; prezzo di allora e storico in GBp con analisi in GBP → segno presente e nessun verdetto; `priceChartPoints` in ordine di tempo; il dominio arriva a oggi; storico non disponibile → la frase, e il selettore rifà la richiesta | dominio `dataMax`; passare `a.currency` come valuta del prezzo di allora |
| Componente | `__tests__/analyses-timeline.test.tsx` | la riga di stato per una corsa non finita; «non so valutarla» sulla riga giusta; un'analisi finita senza valori e senza `run.unvaluable` → il testo di `noValuationData` | concludere «nessun valore» prima di `readUnvaluable` |
| Componente | `__tests__/dataset-line.test.tsx` | data e origine; l'avviso con un dataset più recente illeggibile; la frase quando nessuno si legge; niente senza dataset | — |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | § 4.4 | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** di `/analyses` (il righello di `ORNT`), della home, del portafoglio e della watchlist, a 1280 e 390.
- **B–E**: come utente A: `/stocks/ORNT` (intestazione, righello, storico coi segni, due analisi), `/stocks/NVAL` (l'esito, nessun righello), `/stocks/OKPI` (sola watchlist), `/stocks/PNGL.MI` (guadagno realizzato, analisi senza valori), `/stocks/CAPR` (solo dataset: la riga «Dati del»), `/stocks/NSCA` (riga di stato), `/stocks/BQKA` (vuota: i dati sono di B; come B si vedono), `/stocks/%5EGSPC`, un simbolo di 21 caratteri (404), senza sessione (`/login`).
- **L'analisi vera, senza spesa** (T-245): sul database isolato del comando (`prove.db`, porta 3200) c'è almeno un titolo analizzato dalle spec precedenti: la sua pagina si apre con la quotazione vera, a 1280 e 390. Sulla stessa app isolata, prima di scrivere il grafico, si fa la prova dei frazionamenti di § 5.
- **Dopo**: le pagine nuove (solo «dopo»); `/analyses`, home, portafoglio e watchlist identiche a prima, coi collegamenti che ora aprono la pagina.
- **Impatto su chi usa l'app**: i collegamenti ai titoli smettono di dare 404.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/analisi-salvate.md` (ha posto: `valutazione.md` è vicino al tetto delle 400 righe): un paragrafo «The stock page» (il caricatore, che cosa attraversa il confine, le sezioni, la regola del prezzo, il dataset leggibile). In `valutazione.md` § 2.10 si riscrivono «Readers today: the Advisor's prompt and the Hub's recent strip» (:223) e «No page calls it yet.» (:225). `doc/guide/yahoo.md`: il limite dei frazionamenti nello storico, con la frase che la prova di § 5 ha scelto.
- `CLAUDE.md`: una riga in «Current Features» («Stock page (`/stocks/[ticker]`)», la domanda, il rimando); «Architecture» › Frontend; da § Not yet present si toglie «No page at `/stocks/[ticker]`…» (D-224); «Last Updated». `AGENTS.md`: `stocks/[ticker]` e `stock/` sulle righe dell'albero; «Shared valuation ruler»: il riferimento è `valuation-section.tsx`; saldo zero.
- `README.md`: la pagina fra le funzioni. `Draft Release Temp.md`: una voce.
- Indice: C-12 guadagna il caricatore con questa forma; riga B1.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| I grafici dei fondamentali per profilo, dei multipli, della storia delle stime; la tabella compatta del dataset; la scheda dei dividendi sulla pagina | 07b2 |
| L'avviso «analisi superata» accanto al verdetto | 19 |
| Lo storico dei dataset e le ipotesi contro il consuntivo | 20 |
| Il prezzo in pence diviso per 100 nei valori del portafoglio | 21 |
| Un confronto fra titoli; la ricerca AI delle date dalla pagina | chiusi per scelta (D-270, D-271) |
| L'aspetto definitivo | 08b2 |

---

`/implementa doc/evoluzioni/07b-pagina-titolo.md` · Opus 5.6 · medium · L · una pagina nuova col suo caricatore, sei componenti, un componente estratto da `/analyses` e dalla watchlist con la sua prova di regressione, e l'e2e su dieci titoli del seed.
