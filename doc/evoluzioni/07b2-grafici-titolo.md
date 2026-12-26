# 07b2 — I grafici della pagina del titolo: fondamentali per profilo, multipli, storia delle stime, dividendi

> **Stato**: da implementare (scritta il 2026-12-26; nata dalla divisione della 07b, T-262). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 23 rilievi, nessuna decisione.
> **Dipende da**: 07b unita (la pagina, il caricatore, i posti lasciati); 14 unita (i cinque profili e le loro righe). **La usano**: 20 (i suoi confronti stanno accanto a questi grafici), 08b2.

La pagina del titolo mostra il verdetto e il prezzo; non mostra ancora i numeri che li reggono, anno per anno.

## 1. Il problema oggi

1. **Nessun grafico dei fondamentali.** I Recharts dell'app sono due: `components/portfolio-history-chart.tsx` (colori esadecimali, nessuna tabella per lettori di schermo) e `components/report/dividend-chart.tsx`, che è il modello da seguire (`<figure>`, `role="img"` sul solo grafico, tabella `sr-only`, token `--chart-*`, `SourceLegend`, nessuna animazione).
2. **Un grafico uguale per tutti non ha senso**: su una banca EBITDA, debito netto e flusso di cassa libero sono vuoti per scelta (C-34); su una rete conta la RAB; su un'immobiliare l'attivo netto tangibile e l'FFO (14). Il dataset porta le righe per profilo (`PROFILE_FIELDS`, `types/dataset.ts:99`) e nessuna pagina le disegna.
3. **Le cifre calcolate dal codice non si distinguono** a colpo d'occhio: EBITDA, flusso di cassa libero e patrimonio tangibile possono essere derivati (`ebitda_derived`, `fcf_derived`, `tbv_derived`: gli anni li legge `derivedYearsOf`, 07b).
4. **La storia delle stime ha due difetti che la pagina erediterebbe** (`lib/report/evolution.ts`): `computeEvolution` divide due valori base senza guardare la valuta (:34-37, :47-49: un'analisi in sterline e una in pence danno un salto di cento volte, contro l'invariante della valuta unica); `computeEvolutionChain` salta la coppia se un lato non ha valori (:70-74), quindi con una «non so valutarla» in mezzo (11) il passo fra le due analisi buone non esce. Li legge anche `/analyses` (`components/analyses-list.tsx:337`), e `buildTickerSummary` li porta con sé (`TickerSummary.evolution`, `lib/stocks/ticker-summary.ts`) senza che nessuno li scriva. Fino alla 13a la colonna `currency` teneva solo tre maiuscole (`lib/analyses-store.ts:250`): un'analisi in `GBp` salvata prima l'ha nulla, e la sua valuta sta nel solo `resultJson`; dalla 13a la colonna porta `GBp`.
5. **Il marcatore «oggi» dei multipli ha un bordo scoperto**: `computeMarketImplied` (`lib/grounding/anchors.ts:255`) risponde `null` senza le minoranze o a valute diverse, ma non ha una guardia su un EBITDA zero o negativo, né su un multiplo negativo (una cassa netta oltre la capitalizzazione).
6. **I colori di serie sono quattro e tre hanno già un significato** (`app/globals.css:140-145`: `--chart-2/3/4` sono rialzista, base, ribassista; `--chart-1` lo storico).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| F1 | I grafici dei fondamentali seguono il profilo del dataset, dalla tabella di § 4.1; una serie tutta vuota non si disegna, un grafico senza serie non si mostra | `__tests__/chart-specs.test.ts`, `__tests__/fundamentals-charts.test.tsx`; e2e su `AIRN.MI`, `RETE`, `IMMO` |
| F2 | Una barra calcolata dal codice ha il contorno continuo e nessun riempimento; una stima ha il contorno tratteggiato e un riempimento leggero; ciascuna ha la sua voce in legenda, e la tabella per lettori di schermo le nomina; una linea calcolata dal codice (i margini, il debito su EBITDA) lo dice in legenda e nella tabella | `__tests__/chart-specs.test.ts`, componente |
| F3 | Ogni grafico dal dataset ha la legenda delle fonti, la tabella per lettori di schermo, l'unità sull'asse e nella tabella (`valuta · unità` per gli importi, la sola valuta per l'utile per azione; i multipli non ne hanno), e stampa su fondo chiaro; ogni grafico della pagina, anche i multipli, la storia delle stime e l'utile per azione, ha la sua frase per lettori di schermo (`role="img"`) in inglese e in italiano | componente (`fundamentals-charts`, `multiples-chart`, `estimates-history-chart`, `per-share-section`); `print.css` |
| F4 | Il grafico dei multipli mostra la banda fra il 25° e il 75° percentile, la mediana e il marcatore di oggi, che c'è solo a valute uguali e con un denominatore e un multiplo positivi | `__tests__/multiples-chart.test.tsx` |
| F5 | La storia delle stime mette sull'asse del tempo valore base, intervallo delle lenti e prezzo di allora, solo fra analisi nella stessa valuta, e il prezzo di allora solo se è in quella; una «non so valutarla» non spezza la catena; le analisi lasciate fuori si contano in legenda; nella tabella quelle senza valore hanno ciascuna la sua riga, quelle in un'altra valuta o senza valuta sono contate | `__tests__/evolution.test.ts`, `__tests__/estimates-history-chart.test.tsx` |
| F6 | Sulla pagina c'è la scheda dei dividendi dell'ultima analisi coi valori, calcolata sul dataset **di quell'analisi**, col rendimento sul costo dei soli lotti aperti; non c'è se l'ultimo esito è «non so valutarla», e le barre dell'utile per azione restano | `__tests__/stock-page-data.test.ts`, `__tests__/per-share-section.test.tsx`; e2e |
| F7 | Nessuna serie neutra usa un colore di scenario | `git grep --untracked -n -E "chart-[234]" -- components/stock ':!components/stock/estimates-history-chart.tsx'` vuoto (`--untracked`: i file nuovi non sono ancora nel commit); lo stesso comando sul solo `components/stock/estimates-history-chart.tsx` dà almeno una riga, tutte con `--chart-3` e solo per il valore base |

## 3. Decisioni

- **Dell'owner**: D-17 (i quattro gruppi di grafici: risultati e margini; cassa, investimenti, dividendi e debito su EBITDA; utile per azione e dividendi, col grafico dei dividendi una volta sola; multipli storici col marcatore di oggi e storia delle stime), D-104 (l'EBITDA calcolato si dichiara), D-25.
- **Adottate, ribaltabili**: T-245 (i grafici per profilo; sul finanziario RoTE, patrimonio tangibile e il coefficiente di capitale o il combined ratio; sul regolato la RAB), T-29 nei punti ancora veri (grafici dal dataset più recente; marcatori solo a valute uguali; le formule; la scheda dei dividendi sul dataset dell'analisi).
- **Adottate qui, ribaltabili** (T-263):
  - **La tabella dei grafici è un dato**, `CHARTS_BY_PROFILE: Record<ValuationProfile, ChartSpec[]>`: un profilo nuovo senza la sua voce non compila.
  - **Colori** (2026-12-26): le barre dei fondamentali usano `--chart-1` a opacità 0,6, 0,4 e 0,25, nell'ordine della tabella di § 4.1; le linee `--chart-axis` a opacità piena, spesse 2, coi punti bordati di `var(--card)` come in `dividend-chart.tsx`: oggi `--chart-1` e `--chart-axis` sono lo stesso colore (`--muted`), e su una barra piena la linea sparirebbe. Ogni linea di un grafico ha un tratto suo, assegnato per posizione nella tabella di § 4.1 e quindi fisso per serie: continua, `8 4`, `2 4`, `14 4 2 4`; la legenda mostra il campione del tratto, come `dividend-chart.tsx`. `--chart-2/3/4` restano di rialzista, base e ribassista. La tavolozza definitiva è della 08b2 (§ 4.4).
  - **I titoli dei grafici sono nomi brevi** (2026-12-26), scritti in § 4.5 nelle due lingue: «Risultati e margini», «Cassa e debito», «Base regolata (RAB)», «Redditività», «Capitale», «Patrimonio», «Gestione immobiliare».
  - **Ogni grafico ha la sua frase per lettori di schermo** (2026-12-26), scritta in § 4.5 nelle due lingue: i sette di § 4.1, i multipli (una frase sola col nome del multiplo dentro), la storia delle stime e le barre dell'utile per azione.
  - **Le barre dell'utile per azione restano anche con l'ultimo esito «non so valutarla»** (2026-12-26): vengono dal dataset, non dalla valutazione; manca la sola scheda dei dividendi.
  - **La storia delle stime non disegna un'analisi finita senza la terna dei valori** (una «non so valutarla», o una salvata senza i suoi numeri): la elenca nella tabella per lettori di schermo e la conta nella legenda («Senza valore: 1»), che ha quella voce solo se ce n'è almeno una.
  - **L'utile per azione porta la sola valuta** (2026-12-26), sull'asse e nella tabella: l'unità del dataset («millions») vale per gli importi. I multipli non hanno unità.
  - **Il rendimento sul costo è sui soli lotti aperti** (2026-12-26), come nella pagina dell'analisi: un lotto venduto non è più una posizione.
  - **I due difetti di `evolution.ts` si correggono qui**, anche per `/analyses`; la valuta di un'analisi si legge dalla colonna e, dove è nulla, dal suo `resultJson` (`analysisCurrency`), come fanno già le lenti (T-185).
  - **Le stime si disegnano solo dopo l'ultimo esercizio pubblicato** e per le sole voci che una stima ha (ricavi, EBITDA, utile netto e i due margini). Su una linea il punto stimato è un cerchio vuoto: il tratteggio distingue già le linee fra loro.
  - **«Oggi» è l'ultima categoria del grafico dei multipli**, con lo storico vuoto: il marcatore ha così un'ascissa sua.
  - **Un titolo di seed nuovo, `RETE`** (solo dataset, profilo regolato con la RAB): nessun seed ha una RAB, e aggiungerla a `FNCT.MI` ne sposterebbe i controlli fissati dall'e2e.

## 4. La soluzione

### 4.1 Che cosa si disegna (`lib/stocks/chart-specs.ts`, puro)

Sta in `lib/`, accanto a `ticker-summary.ts` e `stock-page-data.ts`, perché calcola cifre; i colori e i segni restano nei componenti.

```ts
export type SeriesKey =
  | keyof Omit<FiscalYearFinancials, "fiscalYear" | "sources">
  | "ebitdaMargin" | "netMargin" | "netDebtToEbitda" | "dividendsTotal" | "capexAbs";
export type ChartSeries = { key: SeriesKey; mark: "bar" | "line"; axis: "amount" | "percent" | "times"; labelKey: keyof Translations };
export type ChartSpec = { id: string; titleKey: keyof Translations; ariaKey: keyof Translations; series: ChartSeries[] };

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

| Profilo | Grafico (`id`) | Barre (importi) | Linee |
|---|---|---|---|
| operativo, regolato | risultati (`results`) | ricavi, EBITDA, utile netto | margine EBITDA, margine netto (%) |
| operativo, regolato | cassa (`cash`) | flusso di cassa libero, investimenti, dividendi totali | debito netto su EBITDA (volte) |
| regolato | base regolata (`rab`) | RAB | — |
| finanziario | redditività (`profitability`) | patrimonio tangibile, utile netto | RoTE (%) |
| finanziario | capitale (`capital`) | — | CET1, indice di solvibilità, combined ratio, obiettivo di capitale (%) |
| holding | patrimonio (`equity`) | patrimonio netto, utile netto | — |
| immobiliare | gestione (`property`) | attivo netto tangibile, FFO, canoni netti | debito su immobili, occupazione (%) |

Le serie calcolate: `ebitdaMargin = ebitda / revenue × 100` e `netMargin = netIncome / revenue × 100` (vuote se `revenue ≤ 0`); `dividendsTotal = dividendsPerShare × sharesToday(row)` (vuota se manca uno dei due; in legenda «dividendi (calcolati)»); `capexAbs = |capex|`; `netDebtToEbitda = netDebt / ebitda` (vuota se `ebitda ≤ 0`). Sul grafico «capitale» le serie vuote non si disegnano: su una banca restano CET1 e obiettivo, su un'assicurazione solvibilità, combined ratio e obiettivo, senza un `if`.

### 4.2 I componenti (`components/stock/`)

- **La frase per lettori di schermo**, uguale per tutti i grafici: `role="img"` e `aria-label` stanno sul contenitore del solo grafico, e la tabella `sr-only`, sua sorella, ha la stessa frase come `<caption>`, come in `dividend-chart.tsx`. La frase è `t(spec.ariaKey)` per i fondamentali, `t("stockMultipleAria").replace("{multiple}", …)` per ogni multiplo, col suo nome (`t("datasetFieldEvEbitda")`, `t("datasetFieldPe")`, `t("datasetFieldPb")`), `t("stockEstimatesAria")` per la storia delle stime, `t("stockEpsAria")` per le barre dell'utile per azione. I testi sono in § 4.5.
- **`fundamentals-charts.tsx`**: per ogni `ChartSpec` del profilo con almeno una serie, un `ComposedChart` nella forma di `dividend-chart.tsx`, col titolo `t(spec.titleKey)`, dentro un contenitore con ``data-testid={`fundamentals-${spec.id}`}``. Asse sinistro per gli importi, con l'etichetta `[meta.reportingCurrency, meta.units].filter(Boolean).join(" · ")`, come in `dataset-tables.tsx`: le due voci sono annullabili, e senza nessuna delle due l'etichetta non c'è; destro per percentuali o volte. Una barra è calcolata se la serie è `dividendsTotal` (in tutti gli anni) o se il suo anno è in `data.dataset.derivedYears[key]`, che si legge solo per `ebitda`, `freeCashFlow` e `tangibleBookValue` (le chiavi sono i nomi dei campi): contorno continuo, nessun riempimento. La voce di legenda è `t("stockDerivedFigure")`; `dividendsTotal` ha già la parola nella sua etichetta (`stockDividendsComputed`). Le linee `ebitdaMargin`, `netMargin` e `netDebtToEbitda` sono sempre calcolate: la loro voce di legenda e l'intestazione della loro colonna `sr-only` portano fra parentesi `t("stockDerivedFigure")`. Le righe `isEstimate` proseguono la serie: barra col contorno tratteggiato e un riempimento leggero, punto vuoto sulle linee, con la voce di legenda `t("stockEstimateFigure")`, che c'è solo se una stima è disegnata. Le due voci di legenda portano `data-testid="legend-derived"` e `data-testid="legend-estimate"` (una per grafico che le ha). La tabella `sr-only` scrive le stesse due parole accanto alla cifra, e l'unità degli importi nell'intestazione. Sotto, `<SourceLegend extract />`; nel tooltip il `SourceChip` del prospetto. Su una riga `isEstimate` il tooltip mostra invece il `SourceChip` della stima (`ForwardEstimate.source` di quell'anno, cercata in `extract.estimates`), e se una stima è disegnata le fonti delle stime disegnate, senza doppioni, stanno accanto alla legenda, scritte dal componente con `SourceChip` come sotto i multipli.
- **`multiples-chart.tsx`**: una `LineChart` per ogni multiplo che il dataset ha (`evEbitda`, `pe`, `pb`), con `ReferenceArea` fra p25 e p75 e `ReferenceLine` sulla mediana (da `computeMultipleStats`, senza etichette sul bordo: in legenda `t("stockMultipleBand")` e `t("stockMultipleMedian")`). Il marcatore di oggi (`ReferenceDot`), solo se `sameCurrency(meta.reportingCurrency, quote.currency)`: EV/EBITDA = `computeMarketImplied(price, quote.currency, dataset, computeBasisReconciliation(dataset))?.impliedOnProvider`, e solo se l'EBITDA dell'ultimo esercizio e il multiplo ottenuto sono tutti e due positivi (con una cassa netta oltre la capitalizzazione il multiplo è negativo e non dice niente); P/E = `price / eps` con `eps > 0`; P/B = `price / (totalEquity / sharesToday(row))` con il denominatore positivo. I dati vengono da `multipleRows`: col marcatore l'ultima riga ha l'etichetta `t("stockMultipleToday")` e lo storico nullo, e il `ReferenceDot` ha `x` uguale a quell'etichetta, `y` il multiplo di oggi e `ifOverflow="extendDomain"`, così l'asse Y lo comprende (il valore predefinito, `discard`, lo farebbe sparire in silenzio). Senza marcatore la riga non c'è e la legenda non lo nomina. Sotto ogni grafico le fonti delle righe `multiples` disegnate, cioè quelle con un valore per quel multiplo (`FiscalYearMultiples.source`), scritte con `SourceChip`, perché `SourceLegend` non le legge (§ 5): una per sito (`sourceHost`), la verificata separata dalla non verificata, e nessuna per una riga senza fonte.
- **`estimates-history-chart.tsx`**: `ComposedChart` con X = l'istante del salvataggio (asse numerico: due analisi nello stesso giorno sono due punti); per ogni analisi coi valori e nella valuta dell'ultima coi valori (`sameCurrency` su `analysisCurrency`, § 4.4): il valore base (punto, `--chart-3`: qui è davvero «base»), l'intervallo delle lenti (`lensRange`), un tratto verticale `--chart-axis` con un trattino orizzontale ai due estremi (con una lente sola resta il trattino al suo valore; la tabella `sr-only` lo scrive con `formatLensRange`, `lib/format-estimate.ts`, come le altre superfici), il prezzo di allora (linea, `--chart-1`), solo se `sameCurrency(a.priceCurrency, analysisCurrency(a))`: `priceAtAnalysis` è nella valuta della quotazione, e 350 pence accanto a 4 sterline non stanno su un asse; senza, il punto del prezzo manca e il valore base resta; `connectNulls={false}`. In legenda `t("stockEstimateBase")`, `t("stockEstimateLenses")` e `t("stockEstimatePrice")`. Il grafico compare con almeno due analisi disegnabili (coi valori e nella valuta dell'ultima coi valori); se quella valuta è ignota non compare. Le analisi coi valori escluse per la valuta non si disegnano: si contano in legenda e nella tabella `sr-only` con `t("stockEstimatesOtherCurrency")`, se ce n'è almeno una. In `t("stockEstimatesUnvalued")` `{n}` conta le analisi finite per cui `readValuation(a, null)` è `null`: nella tabella `sr-only` ciascuna ha la sua riga, con la data e «—» al posto delle cifre, come le celle vuote di `dividend-chart.tsx`.
- **`per-share-section.tsx`**: le barre dell'utile per azione (`eps`, `priceDigits`), con l'asse che porta l'etichetta `meta.reportingCurrency`, se c'è (mai `meta.units`: è una cifra per azione), la tabella `sr-only` (una riga per anno, l'intestazione della cifra `t("datasetFieldEps")` con la stessa valuta fra parentesi, se c'è) e `<SourceLegend extract statement="income" />`, e, se `hasDividendOutlook`, `<DividendOutlook result extract price position required />` (`components/report/dividend-outlook.tsx`): il grafico dei dividendi ci sta già dentro, una volta sola. `position` si calcola nel componente: `aggregateOpenLots` (`lib/portfolio-math.ts`, che somma tutto ciò che riceve) sui soli lotti di `data.positions` con `closedAt` nullo (`data.positions` porta anche i venduti), con `currency` uguale alla valuta di quei lotti se è una sola, altrimenti `null`, come in `app/analyses/[id]/page.tsx:67-78`; senza lotti aperti `position` è `null`. Le barre dell'utile per azione leggono `data.dataset` e ci sono ogni volta che almeno un anno ha `eps`, anche quando l'ultimo esito è «non so valutarla»: in quel caso manca la sola scheda dei dividendi (`data.dividends` è `null`). Senza `eps` e senza scheda la sezione non si monta. `hasDividendOutlook` si sposta qui da `components/analysis-detail-body.tsx` a `components/report/dividend-outlook.tsx` (seguono gli import di `analysis-detail-body.tsx` e di `__tests__/dividend-outlook.test.tsx:6`): importarla da dov'è porterebbe nella pagina del titolo il corpo della pagina salvata.
- **`dataset-section-compact.tsx`**, al posto della riga della 07b, che contiene: `<DatasetLine>` (`dataset-line.tsx`, 07b: data, origine e avviso; senza un dataset leggibile resta solo lei), `<DatasetTables extract compact />` (`.rtable`), il pulsante `t("datasetRefreshBtn")` (la chiave c'è già: «Refresh data» / «Aggiorna dati»), con `window.location.href = /analyze?ticker=…` e `print:hidden` come le altre azioni della pagina.
- Ogni scheda di grafico porta `.print-report` (`app/print.css:21-37`), così i token si ridefiniscono su fondo chiaro.

### 4.3 Il caricatore (aggiunte a `lib/stocks/stock-page-data.ts`)

`StockPageData` guadagna `dividends: { result: DeepValueResult; extract: GroundedFinancials; requiredShares: number | null } | null`: per l'ultima analisi finita coi valori, `readSavedResult(resultJson)`; l'estratto del **suo** dataset (`getFinancialDataset(userId, datasetId)`; se è lo stesso di `data.dataset` non si rilegge); `requiredShares` = le azioni dei fatti della sua nota web (`parseUpdateFacts(updateNotesMd)?.sharesOutstanding?.value`), lette sul server con una `findFirst` filtrata per utente: al client arriva il numero, non la nota. `null` se l'ultima finita è «non so valutarla», senza dataset, o se `readSavedResult(resultJson)` non passa `hasFullTriple` (colonna vuota, illeggibile o senza la terna: nessun ripiego sul testo del report). Il client calcola, come `components/analysis-detail-body.tsx:154-159`, `const profile = result.run?.profile; const required = profile ? requiredMethods(extract, profile, requiredShares) : null`.

### 4.4 La storia delle stime (`lib/report/evolution.ts`)

```ts
export type Evolution = {
  prevDate: string;
  currDate: string;
  base: SourceDelta | null;   // null only with currencyMismatch
  currencyMismatch: boolean;  // the two analyses are not in one known currency: no delta
};

/** The currency of an analysis: its column, or the result's own where the column is null (an
 *  analysis in pence saved before the column kept minor units). */
export function analysisCurrency(a: Pick<SavedAnalysis, "currency" | "resultJson">): string | null;
```

- `analysisCurrency(a)` = `a.currency ?? readSavedResult(a.resultJson)?.currency ?? null`; la stringa vuota, che il lettore scrive quando il modello non dichiara la valuta, vale «ignota» (`sameCurrency` la rifiuta già).
- `computeEvolution(prev, curr)`: `null` come oggi se manca un valore base; altrimenti, se `!sameCurrency(analysisCurrency(prev), analysisCurrency(curr))`, `base: null` e `currencyMismatch: true`. In `/analyses` `EvolutionDiff` (`components/analyses-list.tsx:245`) scrive allora `t("evolutionCurrencyMismatch")` al posto di `DeltaFigure`: la nota dei prezzi, `verdictCurrencyMismatch`, parla di quotazione e qui sarebbe falsa. `TickerSummary.evolution` cambia tipo e non ha lettori da adattare.
- `computeEvolutionChain(analyses)`: la catena si costruisce sulle sole analisi coi valori (`readValuation(a, null) !== null`), ciascuna contro la precedente coi valori; le altre non producono passi e non li spezzano.
- Si riscrivono i commenti che dicono «adjacent pair»: `computeEvolutionChain`, `EvolutionDiff` e la costante `evolutionSteps` in `components/analyses-list.tsx`, `TickerSummary.evolution`.

### 4.5 Chiavi, seed, e2e

Chiavi nuove (EN / IT): `stockSectionFundamentals` «Fundamentals» / «Fondamentali»; `stockSectionMultiples` «Multiples» / «Multipli»; `stockSectionEstimates` «Estimate history» / «Storia delle stime»; `stockSectionPerShare` «Per share and dividends» / «Per azione e dividendi»; `stockSectionDataset` «Dataset» / «Dataset»; `stockDerivedFigure` «computed by the app» / «calcolato dall'app»; `stockEstimateFigure` «estimate» / «stima»; `evolutionCurrencyMismatch` «Not compared: the two analyses are in different currencies, or one does not say which» / «Non confrontate: le due analisi sono in valute diverse, o una non dice la sua»; `stockDividendsComputed` «dividends (computed)» / «dividendi (calcolati)»; `stockEstimatesUnvalued` «Without a value: {n}» / «Senza valore: {n}»; `stockEstimatesOtherCurrency` «Not drawn, in another or unknown currency: {n}» / «Non disegnate, in un'altra valuta o senza valuta: {n}»; `stockMultipleToday` «today» / «oggi»; `stockMultipleBand` «25th to 75th percentile» / «dal 25° al 75° percentile»; `stockMultipleMedian` «median» / «mediana»; `stockEstimateBase` «base value» / «valore base»; `stockEstimateLenses` «lens range» / «intervallo delle lenti»; `stockEstimatePrice` «price at analysis» / «prezzo all'analisi».

I titoli dei grafici di § 4.1: `stockChartResults` «Results and margins» / «Risultati e margini»; `stockChartCash` «Cash and debt» / «Cassa e debito»; `stockChartRab` «Regulated asset base (RAB)» / «Base regolata (RAB)»; `stockChartProfitability` «Profitability» / «Redditività»; `stockChartCapital` «Capital» / «Capitale»; `stockChartEquity` «Equity» / «Patrimonio»; `stockChartProperty` «Property operations» / «Gestione immobiliare». Per ciascuno la chiave `…Aria`: il titolo seguito da «, by fiscal year» / «, per esercizio» (`stockChartResultsAria` «Results and margins, by fiscal year» / «Risultati e margini, per esercizio»). Le frasi degli altri grafici: `stockMultipleAria` «{multiple}, by fiscal year» / «{multiple}, per esercizio»; `stockEstimatesAria` «Estimate history, by analysis date» / «Storia delle stime, per data dell'analisi»; `stockEpsAria` «Earnings per share, by fiscal year» / «Utile per azione, per esercizio».

Le serie che sono righe del dataset riusano la chiave `datasetField*` che hanno in `dataset-tables.tsx` (`capexAbs` usa `datasetFieldCapex`); `dividendsTotal` usa `stockDividendsComputed`. Nuove: `stockSeriesEbitdaMargin` «EBITDA margin (%)» / «Margine EBITDA (%)»; `stockSeriesNetMargin` «Net margin (%)» / «Margine netto (%)»; `stockSeriesNetDebtToEbitda` «Net debt / EBITDA (x)» / «Debito netto / EBITDA (x)».

`scripts/seed-e2e.ts`: `RETE` (utente A): un dataset `web` col profilo `regulated`, tre esercizi con ricavi, EBITDA, utile e `regulatedAssetBase` 900 / 950 / 1.000, in EUR; nessuna analisi. Il suo simbolo (`TICKERS`), l'id del dataset (`IDS`) e la quotazione finta (`QUOTE_STUBS`: 20, EUR) stanno in `e2e/support/fixtures.ts`: senza la quotazione finta `/api/quote` e `/api/history` rispondono 400 e la pagina resta senza prezzo. `e2e/pages.spec.ts`: `/stocks/FNCT.MI` mostra la scheda dei dividendi (`dividend-outlook`); `/stocks/AIRN.MI` mostra `fundamentals-profitability` e `fundamentals-capital` e non `fundamentals-cash`; `/stocks/RETE` mostra `fundamentals-rab`; `/stocks/IMMO` `fundamentals-property`: ogni grafico si cerca per `data-testid`, e dentro si legge il suo titolo inglese; `/stocks/CAPR` (stime vuote) non ha nessun `legend-estimate`, `/stocks/ORNT` ne ha almeno uno: si cerca l'identificativo, non la parola, che sta anche nel titolo della storia delle stime e nella tabella del dataset; `/stocks/NVAL` nessuna scheda dei dividendi. `e2e/visual.spec.ts`: `stock-airn` nasce qui, a 1280 e 390; `stock-ornt` e `stock-nval` cambiano coi grafici; `stock-empty` resta uguale.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: i grafici leggono dataset e analisi salvate; il rendimento sul costo della scheda dei dividendi è calcolato a schermo dalla posizione, e niente di questo entra in un prompt.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: ogni serie calcolata (margini, dividendi totali, debito su EBITDA) è del codice, dichiarata come tale; nessun grafico mostra come «pubblicata» una cifra derivata.
- **Valute** (regola 13): il marcatore di oggi e la storia delle stime solo a valute uguali; mai una conversione.
- **Il dataset dei grafici è l'ultimo leggibile; quello della scheda dei dividendi è quello dell'analisi**: così la copertura coincide col controllo della pagina del report. Sono due oggetti diversi nel caricatore, apposta.
- **Niente etichette sulle linee di riferimento al bordo** (`AGENTS.md § Recharts Patterns`): mediana e banda si spiegano in legenda.
- **Recharts in jsdom**: come nella 07b; le asserzioni sulle tabelle `sr-only`.
- **`SourceLegend` legge le fonti dei prospetti, non dei multipli né delle stime** (`source-legend.tsx:33-35`): sotto il grafico dei multipli la legenda è quella del blocco `multiples`, e accanto a quella dei fondamentali stanno le fonti delle stime disegnate; le scrive il componente con `SourceChip`.
- **Un colore d'evento nuovo va registrato** in `.impeccable/config.json` (`AGENTS.md:342-344`): questa spec non ne introduce.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/chart-specs.test.ts` | ogni profilo ha la sua voce; `chartRows`: margini, dividendi calcolati, `|capex|`, debito su EBITDA vuoto con EBITDA ≤ 0; una stima di un anno già pubblicato non dà una riga, quella dell'anno dopo sì, con `isEstimate` e il flusso di cassa vuoto; `drawnSeries` toglie la serie tutta vuota; su una banca il grafico «cassa» non esiste; `multipleRows` finisce con la categoria di oggi e lo storico nullo, e senza un valore di oggi non l'ha | dividere per un EBITDA negativo; togliere la riga di oggi |
| Componente | `__tests__/fundamentals-charts.test.tsx` | una riga `sr-only` per anno; grafico senza serie non montato; barra calcolata dichiarata in legenda e nella tabella; i dividendi totali senza riempimento; un margine dichiarato calcolato in legenda e nella tabella; un'assicurazione: tre linee con tre tratti diversi in legenda; stime presenti solo se il dataset le ha, con la parola «stima» nella tabella e la loro voce di legenda (`legend-estimate`), diversa da quella delle cifre calcolate (`legend-derived`), e la loro fonte accanto alla legenda; l'unità nell'intestazione della tabella `sr-only`, e niente «null» con valuta e unità ignote; `source-legend` presente; ogni grafico si trova per ruolo `img` col nome della sua `ariaKey`, e la tabella ha la stessa frase come `<caption>` | ignorare `derivedYears`; non disegnare la voce di legenda delle stime; togliere `SourceLegend`; togliere `aria-label` |
| Componente | `__tests__/per-share-section.test.tsx` | con `dividends` nullo le barre dell'utile per azione ci sono e la scheda no; senza `eps` e senza scheda la sezione non c'è; le barre si trovano per ruolo `img` col nome `stockEpsAria`, con la tabella `sr-only` (una riga per anno) e la `source-legend`; l'intestazione della cifra ha la sola valuta («EUR», senza «millions»); un lotto aperto e uno venduto a un altro prezzo: il rendimento sul costo è sul solo lotto aperto; due lotti aperti in valute diverse: nessun rendimento sul costo | montare la sezione solo con `dividends`; togliere `aria-label` dalle barre; scrivere `valuta · unità` nell'intestazione; passare tutti i lotti ad `aggregateOpenLots`; prendere la valuta del primo lotto |
| Componente | `__tests__/multiples-chart.test.tsx` | marcatore P/E solo a valute uguali e con `eps > 0`; nessun marcatore EV/EBITDA senza minoranze, con EBITDA ≤ 0 o con una cassa netta maggiore della capitalizzazione; banda e mediana nella tabella; con tre multipli, tre grafici di ruolo `img` con tre nomi diversi («EV/EBITDA, by fiscal year»…), senza `{multiple}` nel testo; la fonte delle righe `multiples` è sotto il grafico, una volta sola se due anni vengono dallo stesso sito | togliere `sameCurrency`; togliere il `replace` del nome; togliere i `SourceChip` |
| Puro | `__tests__/evolution.test.ts` | colonna `GBP` contro colonna `GBp`, e colonna `GBP` contro colonna nulla con `GBp` nel `resultJson`: `base` nullo e `currencyMismatch` in tutti e due i casi; lo stesso con le due valute ignote; due in pence, tutte e due con la colonna nulla e `GBp` nel `resultJson`: lo scarto c'è (è il caso che rende rossa la lettura della sola colonna); una colonna `GBp` e l'altra nulla con `GBp` nel `resultJson`: lo scarto c'è; A, «non so valutarla», C: un passo A→C. **I casi di oggi cambiano**: la fixture `makeAnalysis` guadagna `currency: "USD"` e ogni analisi coi valori la terna intera (oggi ha quasi ovunque la sola base, e `readValuation` darebbe `null`); «skips steps whose base value is missing…» diventa due passi, c→d e a→c; il caso che fissa le chiavi `["base","currDate","prevDate"]` guadagna `currencyMismatch`; gli accessi a `base` nei casi esistenti diventano `base!`, perché ora è annullabile | dividere senza guardare la valuta; leggere la sola colonna |
| Componente | `__tests__/estimates-history-chart.test.tsx`, `analyses-list-*.test.tsx` | i punti delle sole analisi coi valori e nella stessa valuta; un'analisi in GBP col prezzo di allora in GBp: il valore base c'è, il prezzo no; ultima senza valuta → niente grafico; due in USD e una in EUR (l'ultima in USD) → due punti e la nota con 1; una sola disegnabile → niente grafico; un'analisi con una lente sola, il cui valore è nella tabella con `lensRangeSingle`; una finita senza la terna contata in `stockEstimatesUnvalued`, con la sua riga nella tabella (la data e «—»); il grafico si trova per ruolo `img` col nome `stockEstimatesAria`; `evolutionCurrencyMismatch` su `/analyses` | togliere `sameCurrency` sul prezzo di allora; togliere il filtro di valuta fra le analisi; togliere dalla tabella le righe senza valore; togliere `aria-label` |
| Server | `__tests__/stock-page-data.test.ts` | `dividends` sul dataset dell'analisi e non sull'ultimo; `null` su «non so valutarla»; `null` su un'analisi con la terna e il dataset ma senza `resultJson`; la nota web non è nel risultato | leggere `data.dataset` |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | § 4.5 | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** di `/stocks/ORNT`, `/stocks/AIRN.MI`, `/stocks/IMMO`, `/stocks/NVAL` e di `/analyses` (la riga dell'evoluzione), a 1280 e 390.
- **Dopo**: le stesse, coi grafici; su `/stocks/ORNT` la linea del margine si legge anche dove attraversa una barra, e in italiano ogni grafico ha la sua frase per lettori di schermo in italiano (`aria-label`, letto dalla pagina); `/stocks/RETE` nuova; la stampa di `/stocks/ORNT` (grafici su fondo chiaro). Atteso su `/analyses`: identica, tranne dove due analisi dello stesso titolo sono in valute diverse (nel seed non ce ne sono: lo prova il test).
- **L'analisi vera, senza spesa**: la pagina di un titolo del database isolato del comando, coi grafici del suo profilo.
- **Impatto su chi usa l'app**: la pagina del titolo mostra l'andamento dei conti per il tipo di società che è; l'evoluzione delle stime non può più mostrare un salto dovuto alla valuta.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/analisi-salvate.md`: «The stock page» guadagna i grafici (la tabella per profilo, le formule, i colori, i due dataset); l'inciso sull'evoluzione («a Δ per adjacent save»): le due regole nuove.
- `doc/guide/valutazione.md` § 2.6: la catena si costruisce sulle sole analisi coi valori, ciascuna contro la precedente coi valori, e un passo fra due valute diverse, o ignote, non ha scarto (`base: null`, `currencyMismatch`); riscrittura della frase «one `Evolution` per adjacent pair», saldo zero.
- `doc/guide/dataset.md` § 5.4: la scheda dei dividendi sta anche sulla pagina del titolo, sul dataset dell'analisi; `hasDividendOutlook` sta in `components/report/dividend-outlook.tsx`. `doc/guide/collaudo.md` § 4: `RETE` nell'elenco del seed.
- `AGENTS.md § Recharts Patterns`: i tre schemi (asse del tempo coi segni come seconda serie, che alimenta il tooltip; banda e mediana, col marcatore di oggi su una categoria sua; tabella `sr-only` sorella, con la frase dell'`aria-label` come `<caption>`) al posto delle righe che descrivono un caso solo; saldo zero.
- `CLAUDE.md`: § Current Features, la riga «Dividend outlook» diventa (`/analyses/[id]`, `/stocks/[ticker]`); § Not yet present, «only on the saved detail page» diventa «only on the saved detail page and the stock page»; «Last Updated».
- Indice: C-12 guadagna `dividends`; riga B1b.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Le ipotesi di un'analisi contro il consuntivo, sugli stessi assi | 20 |
| La tavolozza dei grafici e il loro aspetto in ogni tema | 08b2 (§ 4.4) |
| I grafici sul pannello dal vivo di `/analyze` | chiuso per scelta: lì c'è la scheda dei dividendi (24), i grafici stanno sulla pagina del titolo |

---

`/implementa doc/evoluzioni/07b2-grafici-titolo.md` · Opus 5.6 · medium · L · cinque componenti di grafici guidati da una tabella per profilo, due correzioni a un modulo che legge anche `/analyses`, un titolo di seed e l'e2e su quattro dei cinque profili (la holding non è nel seed).
