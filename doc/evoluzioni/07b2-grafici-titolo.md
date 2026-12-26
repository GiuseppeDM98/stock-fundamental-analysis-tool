# 07b2 — I grafici della pagina del titolo: fondamentali per profilo, multipli, storia delle stime, dividendi

> **Stato**: da implementare (scritta il 2026-12-26; nata dalla divisione della 07b, T-262). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 07b unita (la pagina, il caricatore, i posti lasciati); 14 unita (i cinque profili e le loro righe). **La usano**: 20 (i suoi confronti stanno accanto a questi grafici), 08b2.

La pagina del titolo mostra il verdetto e il prezzo; non mostra ancora i numeri che li reggono, anno per anno.

## 1. Il problema oggi

1. **Nessun grafico dei fondamentali.** I Recharts dell'app sono due: `components/portfolio-history-chart.tsx` (colori esadecimali, nessuna tabella per lettori di schermo) e `components/report/dividend-chart.tsx`, che è il modello da seguire (`<figure>`, `role="img"` sul solo grafico, tabella `sr-only`, token `--chart-*`, `SourceLegend`, nessuna animazione).
2. **Un grafico uguale per tutti non ha senso**: su una banca EBITDA, debito netto e flusso di cassa libero sono vuoti per scelta (C-34); su una rete conta la RAB; su un'immobiliare l'attivo netto tangibile e l'FFO (14). Il dataset porta le righe per profilo (`PROFILE_FIELDS`, `types/dataset.ts:99`) e nessuna pagina le disegna.
3. **Le cifre calcolate dal codice non si distinguono** a colpo d'occhio: EBITDA, flusso di cassa libero e patrimonio tangibile possono essere derivati (`ebitda_derived`, `fcf_derived`, `tbv_derived`: gli anni li legge `derivedYearsOf`, 07b).
4. **La storia delle stime ha due difetti che la pagina erediterebbe** (`lib/report/evolution.ts`): `computeEvolution` divide due valori base senza guardare la valuta (:34-37, :47-49: un'analisi in sterline e una in pence danno un salto di cento volte, contro l'invariante della valuta unica); `computeEvolutionChain` salta la coppia se un lato non ha valori (:70-74), quindi con una «non so valutarla» in mezzo (11) il passo fra le due analisi buone non esce. Li legge anche `/analyses` (`components/analyses-list.tsx:337`), e `buildTickerSummary` li porta con sé (`TickerSummary.evolution`, `lib/stocks/ticker-summary.ts`) senza che nessuno li scriva. La colonna `currency` tiene solo tre maiuscole (`lib/analyses-store.ts:250`): un'analisi in `GBp` l'ha nulla, e la sua valuta sta nel solo `resultJson`.
5. **Il marcatore «oggi» dei multipli ha un bordo scoperto**: `computeMarketImplied` (`lib/grounding/anchors.ts:255`) risponde `null` senza le minoranze o a valute diverse, ma non ha una guardia su un EBITDA zero o negativo.
6. **I colori di serie sono quattro e tre hanno già un significato** (`app/globals.css:140-145`: `--chart-2/3/4` sono rialzista, base, ribassista; `--chart-1` lo storico).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| F1 | I grafici dei fondamentali seguono il profilo del dataset, dalla tabella di § 4.1; una serie tutta vuota non si disegna, un grafico senza serie non si mostra | `__tests__/chart-specs.test.ts`, `__tests__/fundamentals-charts.test.tsx`; e2e su `AIRN.MI`, `RETE`, `IMMO` |
| F2 | Una barra calcolata dal codice ha il contorno continuo e nessun riempimento; una stima ha il contorno tratteggiato e un riempimento leggero; ciascuna ha la sua voce in legenda, e la tabella per lettori di schermo le nomina | `__tests__/chart-specs.test.ts`, componente |
| F3 | Ogni grafico dal dataset ha la legenda delle fonti, la tabella per lettori di schermo, l'unità sull'asse (`valuta unità`), e stampa su fondo chiaro | componente; `print.css` |
| F4 | Il grafico dei multipli mostra la banda fra il 25° e il 75° percentile, la mediana e il marcatore di oggi, che c'è solo a valute uguali e con un denominatore positivo | `__tests__/multiples-chart.test.tsx` |
| F5 | La storia delle stime mette sull'asse del tempo valore base, intervallo delle lenti e prezzo di allora, solo fra analisi nella stessa valuta, e il prezzo di allora solo se è in quella; una «non so valutarla» non spezza la catena | `__tests__/evolution.test.ts`, `__tests__/estimates-history-chart.test.tsx` |
| F6 | Sulla pagina c'è la scheda dei dividendi dell'ultima analisi coi valori, calcolata sul dataset **di quell'analisi**; non c'è se l'ultimo esito è «non so valutarla» | `__tests__/stock-page-data.test.ts`; e2e |
| F7 | Nessuna serie neutra usa un colore di scenario | `git grep -n "chart-[234]" -- components/stock ':!components/stock/estimates-history-chart.tsx'` vuoto; in quel file il solo `--chart-3`, e solo per il valore base |

## 3. Decisioni

- **Dell'owner**: D-17 (i quattro gruppi di grafici: risultati e margini; cassa, investimenti, dividendi e debito su EBITDA; utile per azione e dividendi, col grafico dei dividendi una volta sola; multipli storici col marcatore di oggi e storia delle stime), D-104 (l'EBITDA calcolato si dichiara), D-25.
- **Adottate, ribaltabili**: T-245 (i grafici per profilo; sul finanziario RoTE, patrimonio tangibile e il coefficiente di capitale o il combined ratio; sul regolato la RAB), T-29 nei punti ancora veri (grafici dal dataset più recente; marcatori solo a valute uguali; le formule; la scheda dei dividendi sul dataset dell'analisi).
- **Adottate qui, ribaltabili** (T-263):
  - **La tabella dei grafici è un dato**, `CHARTS_BY_PROFILE: Record<ValuationProfile, ChartSpec[]>`: un profilo nuovo senza la sua voce non compila.
  - **Colori**: le serie storiche usano `--chart-1` a tre opacità (1, 0,6, 0,35) per le barre e `--chart-axis` per le linee, continue o tratteggiate; `--chart-2/3/4` restano di rialzista, base e ribassista. La tavolozza definitiva è della 08b2 (§ 4.4).
  - **La storia delle stime non disegna una «non so valutarla»**: la elenca nella tabella per lettori di schermo e nella legenda («1 analisi senza valore»).
  - **I due difetti di `evolution.ts` si correggono qui**, anche per `/analyses`; la valuta di un'analisi si legge dalla colonna e, dove è nulla, dal suo `resultJson` (`analysisCurrency`), come fanno già le lenti (T-185).
  - **Le stime si disegnano solo dopo l'ultimo esercizio pubblicato** e per le sole voci che una stima ha (ricavi, EBITDA, utile netto e i due margini). Su una linea il punto stimato è un cerchio vuoto: il tratteggio distingue già le due linee fra loro.
  - **«Oggi» è l'ultima categoria del grafico dei multipli**, con lo storico vuoto: il marcatore ha così un'ascissa sua.
  - **Un titolo di seed nuovo, `RETE`** (solo dataset, profilo regolato con la RAB): nessun seed ha una RAB, e aggiungerla a `FNCT.MI` ne sposterebbe i controlli fissati dall'e2e.

## 4. La soluzione

### 4.1 Che cosa si disegna (`components/stock/chart-specs.ts`, puro)

```ts
export type SeriesKey =
  | keyof Omit<FiscalYearFinancials, "fiscalYear" | "sources">
  | "ebitdaMargin" | "netMargin" | "netDebtToEbitda" | "dividendsTotal" | "capexAbs";
export type ChartSeries = { key: SeriesKey; mark: "bar" | "line"; axis: "amount" | "percent" | "times"; labelKey: keyof Translations };
export type ChartSpec = { id: string; ariaKey: keyof Translations; series: ChartSeries[] };

export const CHARTS_BY_PROFILE: Record<ValuationProfile, ChartSpec[]> = { /* the table below */ };

export type ChartRow = { fiscalYear: number; isEstimate: boolean; values: Partial<Record<SeriesKey, number | null>> };

/** One row per fiscal year with every series of the spec computed, null where it cannot be;
 *  then one per estimate of a year after the last reported one, with the figures an estimate has. */
export function chartRows(spec: ChartSpec, rows: FiscalYearFinancials[], estimates: ForwardEstimate[]): ChartRow[];
/** The series of a spec that have at least one reported value: an empty one is not drawn. */
export function drawnSeries(spec: ChartSpec, rows: FiscalYearFinancials[]): ChartSeries[];

/** The rows of a multiple's chart: one per fiscal year, then «today» with no historical value,
 *  only when there is a value of today to mark. */
export function multipleRows(key: "evEbitda" | "pe" | "pb", multiples: FiscalYearMultiples[], today: number | null, todayLabel: string): { label: string; value: number | null }[];
```

Una stima (`ForwardEstimate`, `types/grounding.ts`) ha solo ricavi, EBITDA, EBIT, utile netto e utile per azione: in una riga `isEstimate` sono piene al più `revenue`, `ebitda`, `netIncome`, `ebitdaMargin`, `netMargin`, e ogni altra serie è `null`.

| Profilo | Grafico | Barre (importi) | Linee |
|---|---|---|---|
| operativo, regolato | risultati | ricavi, EBITDA, utile netto | margine EBITDA, margine netto (%) |
| operativo, regolato | cassa | flusso di cassa libero, investimenti, dividendi totali | debito netto su EBITDA (volte) |
| regolato | base regolata | RAB | — |
| finanziario | redditività | patrimonio tangibile, utile netto | RoTE (%) |
| finanziario | capitale | — | CET1, indice di solvibilità, combined ratio, obiettivo di capitale (%) |
| holding | patrimonio | patrimonio netto, utile netto | — |
| immobiliare | gestione | attivo netto tangibile, FFO, canoni netti | debito su immobili, occupazione (%) |

Le serie calcolate: `ebitdaMargin = ebitda / revenue × 100` e `netMargin = netIncome / revenue × 100` (vuote se `revenue ≤ 0`); `dividendsTotal = dividendsPerShare × sharesToday(row)` (vuota se manca uno dei due; in legenda «dividendi (calcolati)»); `capexAbs = |capex|`; `netDebtToEbitda = netDebt / ebitda` (vuota se `ebitda ≤ 0`). Sul grafico «capitale» il combined ratio e l'indice di solvibilità di una banca sono vuoti e non si disegnano, e viceversa: resta il coefficiente giusto senza un `if`.

### 4.2 I componenti (`components/stock/`)

- **`fundamentals-charts.tsx`**: per ogni `ChartSpec` del profilo con almeno una serie, un `ComposedChart` nella forma di `dividend-chart.tsx`. Asse sinistro per gli importi (etichetta `${meta.reportingCurrency} ${meta.units}`), destro per percentuali o volte. Una barra il cui anno è in `data.dataset.derivedYears[key]` (`ebitda`, `freeCashFlow`, `tangibleBookValue`: le chiavi sono i nomi dei campi) ha il contorno continuo e nessun riempimento, con la voce di legenda `t("stockDerivedFigure")`. Le righe `isEstimate` proseguono la serie: barra col contorno tratteggiato e un riempimento leggero, punto vuoto sulle linee, con la voce di legenda `t("stockEstimateFigure")`, che c'è solo se una stima è disegnata. La tabella `sr-only` scrive le stesse due parole accanto alla cifra. Sotto, `<SourceLegend extract />`; nel tooltip il `SourceChip` del prospetto.
- **`multiples-chart.tsx`**: una `LineChart` per ogni multiplo che il dataset ha (`evEbitda`, `pe`, `pb`), con `ReferenceArea` fra p25 e p75 e `ReferenceLine` sulla mediana (da `computeMultipleStats`, senza etichette sul bordo). Il marcatore di oggi (`ReferenceDot`), solo se `sameCurrency(meta.reportingCurrency, quote.currency)`: EV/EBITDA = `computeMarketImplied(price, quote.currency, dataset, computeBasisReconciliation(dataset))?.impliedOnProvider`, e solo se l'EBITDA dell'ultimo esercizio è positivo; P/E = `price / eps` con `eps > 0`; P/B = `price / (totalEquity / sharesToday(row))` con il denominatore positivo. I dati vengono da `multipleRows`: col marcatore l'ultima riga ha l'etichetta `t("stockMultipleToday")` e lo storico nullo, e il `ReferenceDot` ha `x` uguale a quell'etichetta, `y` il multiplo di oggi e `ifOverflow="extendDomain"`, così l'asse Y lo comprende (il valore predefinito, `discard`, lo farebbe sparire in silenzio). Senza marcatore la riga non c'è e la legenda non lo nomina.
- **`estimates-history-chart.tsx`**: `ComposedChart` con X = l'istante del salvataggio (asse numerico: due analisi nello stesso giorno sono due punti); per ogni analisi coi valori e nella valuta dell'ultima coi valori (`sameCurrency` su `analysisCurrency`, § 4.4): il valore base (punto, `--chart-3`: qui è davvero «base»), l'intervallo delle lenti (`lensRange`: un tratto verticale), il prezzo di allora (linea, `--chart-1`), solo se `sameCurrency(a.priceCurrency, analysisCurrency(a))`: `priceAtAnalysis` è nella valuta della quotazione, e 350 pence accanto a 4 sterline non stanno su un asse; senza, il punto del prezzo manca e il valore base resta; `connectNulls={false}`. Compare da due analisi in su.
- **`per-share-section.tsx`**: le barre dell'utile per azione (`eps`, `priceDigits`) e, se `hasDividendOutlook`, `<DividendOutlook result extract price position required />` (`components/report/dividend-outlook.tsx`): il grafico dei dividendi ci sta già dentro, una volta sola. Non si monta quando l'ultimo esito è «non so valutarla».
- **`dataset-section-compact.tsx`**, al posto della riga della 07b, che contiene: `<DatasetLine>` (`dataset-line.tsx`, 07b: data, origine e avviso; senza un dataset leggibile resta solo lei), `<DatasetTables extract compact />` (`.rtable`), «Aggiorna dati» (`window.location.href = /analyze?ticker=…`).
- Ogni scheda di grafico porta `.print-report` (`app/print.css:21-37`), così i token si ridefiniscono su fondo chiaro.

### 4.3 Il caricatore (aggiunte a `lib/stocks/stock-page-data.ts`)

`StockPageData` guadagna `dividends: { result: DeepValueResult; extract: GroundedFinancials; requiredShares: number | null } | null`: per l'ultima analisi finita coi valori, `readSavedResult(resultJson)`; l'estratto del **suo** dataset (`getFinancialDataset(userId, datasetId)`; se è lo stesso di `data.dataset` non si rilegge); `requiredShares` = le azioni dei fatti della sua nota web (`parseUpdateFacts(updateNotesMd)?.sharesOutstanding?.value`), lette sul server con una `findFirst` filtrata per utente: al client arriva il numero, non la nota. `null` se l'ultima finita è «non so valutarla», o senza dataset. Il client calcola `required = requiredMethods(extract, result.run.profile, requiredShares)` come `components/analysis-detail-body.tsx:154-159`.

### 4.4 La storia delle stime (`lib/report/evolution.ts`)

```ts
export type Evolution = {
  prevDate: string;
  currDate: string;
  base: SourceDelta | null;   // null only with currencyMismatch
  currencyMismatch: boolean;  // the two analyses are not in one known currency: no delta
};

/** The currency of an analysis: its column, or the result's own where the column is null (pence). */
export function analysisCurrency(a: Pick<SavedAnalysis, "currency" | "resultJson">): string | null;
```

- `analysisCurrency(a)` = `a.currency ?? readSavedResult(a.resultJson)?.currency ?? null`; la stringa vuota, che il lettore scrive quando il modello non dichiara la valuta, vale «ignota» (`sameCurrency` la rifiuta già).
- `computeEvolution(prev, curr)`: `null` come oggi se manca un valore base; altrimenti, se `!sameCurrency(analysisCurrency(prev), analysisCurrency(curr))`, `base: null` e `currencyMismatch: true`. In `/analyses` `EvolutionDiff` (`components/analyses-list.tsx:245`) scrive allora `t("evolutionCurrencyMismatch")` al posto di `DeltaFigure`: la nota dei prezzi, `verdictCurrencyMismatch`, parla di quotazione e qui sarebbe falsa. `TickerSummary.evolution` cambia tipo e non ha lettori da adattare.
- `computeEvolutionChain(analyses)`: la catena si costruisce sulle sole analisi coi valori (`readValuation(a, null) !== null`), ciascuna contro la precedente coi valori; le altre non producono passi e non li spezzano.

### 4.5 Chiavi, seed, e2e

Chiavi nuove (EN / IT): `stockSectionFundamentals` «Fundamentals» / «Fondamentali»; `stockSectionMultiples` «Multiples» / «Multipli»; `stockSectionEstimates` «Estimate history» / «Storia delle stime»; `stockSectionPerShare` «Per share and dividends» / «Per azione e dividendi»; `stockSectionDataset` «Dataset» / «Dataset»; `stockDatasetRefresh` «Refresh data» / «Aggiorna dati»; `stockDerivedFigure` «computed by the app» / «calcolato dall'app»; `stockEstimateFigure` «estimate» / «stima»; `evolutionCurrencyMismatch` «Not compared: the two analyses are in different currencies» / «Non confrontate: le due analisi sono in valute diverse»; `stockDividendsComputed` «dividends (computed)» / «dividendi (calcolati)»; `stockEstimatesUnvalued` «{n} analysis without a value» / «{n} analisi senza valore»; un'etichetta e una frase `…Aria` per ciascun grafico della tabella; `stockMultipleToday` «today» / «oggi».

`scripts/seed-e2e.ts`: `RETE` (utente A): un dataset `web` col profilo `regulated`, tre esercizi con ricavi, EBITDA, utile e `regulatedAssetBase` 900 / 950 / 1.000, in EUR; nessuna analisi. Il suo simbolo (`TICKERS`), l'id del dataset (`IDS`) e la quotazione finta (`QUOTE_STUBS`: 20, EUR) stanno in `e2e/support/fixtures.ts`: senza la quotazione finta `/api/quote` e `/api/history` rispondono 400 e la pagina resta senza prezzo. `e2e/pages.spec.ts`: `/stocks/FNCT.MI` mostra la scheda dei dividendi (`dividend-outlook`); `/stocks/AIRN.MI` mostra «redditività» e «capitale» e non «cassa»; `/stocks/RETE` mostra «base regolata»; `/stocks/IMMO` «gestione»; `/stocks/CAPR` (stime vuote) nessuna voce «stima» in legenda, che invece `/stocks/ORNT` ha; `/stocks/NVAL` nessuna scheda dei dividendi. `e2e/visual.spec.ts`: `stock-ornt` e `stock-airn` si rifanno coi grafici.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: i grafici leggono dataset e analisi salvate; il rendimento sul costo della scheda dei dividendi è calcolato a schermo dalla posizione, e niente di questo entra in un prompt.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: ogni serie calcolata (margini, dividendi totali, debito su EBITDA) è del codice, dichiarata come tale; nessun grafico mostra come «pubblicata» una cifra derivata.
- **Valute** (regola 13): il marcatore di oggi e la storia delle stime solo a valute uguali; mai una conversione.
- **Il dataset dei grafici è l'ultimo leggibile; quello della scheda dei dividendi è quello dell'analisi**: così la copertura coincide col controllo della pagina del report. Sono due oggetti diversi nel caricatore, apposta.
- **Niente etichette sulle linee di riferimento al bordo** (`AGENTS.md § Recharts Patterns`): mediana e banda si spiegano in legenda.
- **Recharts in jsdom**: come nella 07b; le asserzioni sulle tabelle `sr-only`.
- **`SourceLegend` legge le fonti dei prospetti, non dei multipli** (`source-legend.tsx:33-35`): sotto il grafico dei multipli la legenda è quella del blocco `multiples`, scritta dal componente con `SourceChip`.
- **Un colore d'evento nuovo va registrato** in `.impeccable/config.json` (`AGENTS.md:342-344`): questa spec non ne introduce.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/chart-specs.test.ts` | ogni profilo ha la sua voce; `chartRows`: margini, dividendi calcolati, `|capex|`, debito su EBITDA vuoto con EBITDA ≤ 0; una stima di un anno già pubblicato non dà una riga, quella dell'anno dopo sì, con `isEstimate` e il flusso di cassa vuoto; `drawnSeries` toglie la serie tutta vuota; su una banca il grafico «cassa» non esiste; `multipleRows` finisce con la categoria di oggi e lo storico nullo, e senza un valore di oggi non l'ha | dividere per un EBITDA negativo; togliere la riga di oggi |
| Componente | `__tests__/fundamentals-charts.test.tsx` | una riga `sr-only` per anno; grafico senza serie non montato; barra calcolata dichiarata in legenda e nella tabella; stime presenti solo se il dataset le ha, con la parola «stima» nella tabella e la loro voce di legenda, diversa da quella delle cifre calcolate | — |
| Componente | `__tests__/multiples-chart.test.tsx` | marcatore P/E solo a valute uguali e con `eps > 0`; nessun marcatore EV/EBITDA senza minoranze o con EBITDA ≤ 0; banda e mediana nella tabella | togliere `sameCurrency` |
| Puro | `__tests__/evolution.test.ts` | un'analisi in GBP e una in pence (`currency` nulla e `GBp` nel `resultJson`): `base` nullo e `currencyMismatch`; due in pence: lo scarto c'è; A, «non so valutarla», C: un passo A→C. **I casi di oggi cambiano**: la fixture `makeAnalysis` guadagna `currency: "USD"` e ogni analisi coi valori la terna intera (oggi ha quasi ovunque la sola base, e `readValuation` darebbe `null`); «skips steps whose base value is missing…» diventa due passi, c→d e a→c; il caso che fissa le chiavi `["base","currDate","prevDate"]` guadagna `currencyMismatch` | dividere senza guardare la valuta; leggere la sola colonna |
| Componente | `__tests__/estimates-history-chart.test.tsx`, `analyses-list-*.test.tsx` | i punti delle sole analisi coi valori e nella stessa valuta; un'analisi in GBP col prezzo di allora in GBp: il valore base c'è, il prezzo no; `evolutionCurrencyMismatch` su `/analyses` | togliere `sameCurrency` sul prezzo di allora |
| Server | `__tests__/stock-page-data.test.ts` | `dividends` sul dataset dell'analisi e non sull'ultimo; `null` su «non so valutarla»; la nota web non è nel risultato | leggere `data.dataset` |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | § 4.5 | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** di `/stocks/ORNT`, `/stocks/AIRN.MI`, `/stocks/IMMO`, `/stocks/NVAL` e di `/analyses` (la riga dell'evoluzione), a 1280 e 390.
- **Dopo**: le stesse, coi grafici; `/stocks/RETE` nuova; la stampa di `/stocks/ORNT` (grafici su fondo chiaro). Atteso su `/analyses`: identica, tranne dove due analisi dello stesso titolo sono in valute diverse (nel seed non ce ne sono: lo prova il test).
- **L'analisi vera, senza spesa**: la pagina di un titolo del database isolato del comando, coi grafici del suo profilo.
- **Impatto su chi usa l'app**: la pagina del titolo mostra l'andamento dei conti per il tipo di società che è; l'evoluzione delle stime non può più mostrare un salto dovuto alla valuta.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/analisi-salvate.md`: «The stock page» guadagna i grafici (la tabella per profilo, le formule, i colori, i due dataset); § dell'evoluzione: le due regole nuove.
- `AGENTS.md § Recharts Patterns`: i tre schemi (asse del tempo coi segni come seconda serie, che alimenta il tooltip; banda e mediana, col marcatore di oggi su una categoria sua; tabella `sr-only` sorella) al posto delle righe che descrivono un caso solo; saldo zero. `CLAUDE.md`: «Last Updated».
- Indice: C-12 guadagna `dividends`; riga B1b.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Le ipotesi di un'analisi contro il consuntivo, sugli stessi assi | 20 |
| La tavolozza dei grafici e il loro aspetto in ogni tema | 08b2 (§ 4.4) |
| I grafici sul pannello dal vivo di `/analyze` | chiuso per scelta: lì c'è la scheda dei dividendi (24), i grafici stanno sulla pagina del titolo |

---

`/implementa doc/evoluzioni/07b2-grafici-titolo.md` · Opus 5.6 · medium · L · cinque componenti di grafici guidati da una tabella per profilo, due correzioni a un modulo che legge anche `/analyses`, un titolo di seed e l'e2e sui cinque profili.
