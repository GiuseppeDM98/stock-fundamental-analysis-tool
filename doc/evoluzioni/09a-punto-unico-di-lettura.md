# 09a — Un solo punto di lettura: verdetto, prezzo d'acquisto, distanza, intervallo delle lenti, affidabilità

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.9, proposta 1); riletta in modo adversariale il 2026-11-29: 31 rilievi, 5 decisioni (D-191, D-200, D-201, T-102…T-105).
> **Branch**: `refactor/valuation-read` da `develop`. **Dipende da**: 01 ritirata (C-2 `verdictBasis`), 03 ritirata (C-24 `comparablePrice`), 07a ritirata il 2026-11-28 (C-12 `buildTickerSummary`). **La leggono**: 09d1, 09d2, 09e, 07b.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-169, D-183, D-186, D-188, D-191, D-200, D-201; scelte T-80, T-81, T-102, T-103, T-104, T-105; contratto C-28.

## 1. Il problema oggi (prove, commit `0590986`, 2026-11-29)

La stessa lettura (quale analisi vale, qual è il prezzo d'acquisto, il prezzo è confrontabile, che verdetto esce, a che distanza) è ricomposta a mano in cinque posti, e le copie non coincidono.

| Dove | Che cosa fa | Prova |
|---|---|---|
| `/analyses`, la card | `latestAnalysisWithValues` + `verdictBasis` + `comparablePrice` + risalita in linea + `getVerdict` + distanza + `getSignalStrength` | `components/analyses-list.tsx:330-393` |
| `/analyses`, il filtro «sotto il valore» | scarta con `price >= basis.buyTargetBase`: a prezzo uguale al prezzo d'acquisto la card dice **buy** (`<=` in `getVerdict`) e il filtro la toglie | `components/analyses-list.tsx:826` contro `lib/report/verdict.ts` |
| Watchlist, la riga | la stessa sequenza, col margine della riga; il consenso ricalcolato in linea con `meanTriple` | `components/watchlist-client.tsx:194-259` |
| Digest | risalita in linea tre volte; `upside = (acquisto − prezzo) / prezzo`, mentre la mail mostra `(prezzo − acquisto) / acquisto` | `lib/watchlist-analysis.ts:102-134`, `lib/report/latest-analysis.ts:117`, `lib/email.ts:157-168` |
| Portafoglio, l'elenco delle analisi di un titolo | `a.fairValueBase / (1 - a.mosPercent / 100)` in linea, senza valuta accanto alle cifre | `components/portfolio-list.tsx:157-161` |
| Report (pagina salvata e pannello live) | `fairValue / (1 - mosPercent / 100)` in linea in due componenti; il prezzo confrontabile ricalcolato in linea; **nessun verdetto** | `components/report/fair-value-cards.tsx:45`, `recap-table.tsx:47`, `report-shell.tsx:58` |
| Tabella di confronto (`ComparisonTable.project`) | `t.bear / (1 - mos)` in linea per le tre voci | `components/report/valuation-ruler.tsx:237` |
| Riepilogo per ticker | l'unico punto già raccolto, usato solo da hub e Advisor | `lib/stocks/ticker-summary.ts:86-141` |

Due predicati dicono «run finita»: `isDone` (`lib/report/run-status.ts:29`) e il privato `isUnfinishedRun` (`lib/report/latest-analysis.ts:14`); oggi coincidono, ma sono due.

Perché adesso: le spec 09d1 (margine calcolato dal codice), 09d2 (affidabilità) e 09e (lenti fuori dal numero) cambiano la regola del verdetto. Con cinque copie, ogni cambio va rifatto cinque volte e una resta indietro. Rilievo: revisione § 2.9 (R-6, R-17, R-21 leggono tutti da qui).

## 2. Obiettivo e criteri di accettazione

Ogni superficie legge verdetto, prezzo d'acquisto della base del verdetto, distanza dal prezzo d'acquisto, segnale, intervallo delle lenti e affidabilità da `readValuation` / `readLatestValuation` (C-28). Nessun numero mostrato cambia (T-80), salvo le cinque divergenze dichiarate al criterio 4.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | Esiste `lib/report/valuation-read.ts`, puro (nessun import da `app/`, `components/`, Prisma), con i tipi e le due funzioni di C-28 | `__tests__/valuation-read.test.ts` + grep degli import |
| 2 | **Parità**: sulla tabella di caratterizzazione (§ 6.1, scritta sul codice di `0590986` PRIMA del refactor) le funzioni di oggi e, dopo, `readValuation` con le sue deleghe rendono gli stessi valori | la stessa tabella verde al passo 1 sulle funzioni di oggi e dopo il refactor su `readValuation` |
| 3 | `getVerdict` e `getSignalStrength` sono chiamati solo da `lib/report/valuation-read.ts`; la risalita all'intrinseco è scritta una volta sola (`grossUpToIntrinsic`), mai come divisione in linea, nemmeno in un commento | grep in § 6.4, riportato in SESSION_NOTES |
| 4 | Le cinque divergenze: (a) il filtro «sotto il valore» tiene il titolo a prezzo uguale al prezzo d'acquisto; (b) `DigestPriceRead.upside` è `(prezzo − acquisto) / acquisto` (T-81); (c) l'elenco delle analisi nel portafoglio mostra la valuta dell'analisi accanto alle cifre (che restano quelle del solo report: è uno storico per analisi, non un verdetto); (d) la pagina dell'analisi salvata mostra verdetto e distanza; (e) una riga con la sola base (ribassista o rialzista mancante) non ha più una base del verdetto (T-104) | un test per ciascuna, § 6.2 |
| 5 | `verdictBasis`, `watchlistBuyTarget`, `digestPriceRead`, `getExitSignal` tengono la firma e delegano; `buildTickerSummary` tiene i campi di C-12, col loro significato di oggi, e poggia su `readLatestValuation` | `latest-analysis.test.ts`, `ticker-summary.test.ts`, `watchlist-mos.test.ts` verdi senza modifiche alle attese (salvo `upside`) |
| 6 | Un solo predicato «run finita»: `isUnfinishedRun` sparisce, resta `isDone` | grep: zero occorrenze |
| 7 | `reliability` è nel tipo e vale sempre `null`; nessuna superficie la mostra | test del tipo e grep di `reliability` nei componenti: zero |
| 8 | Stesso seed, stesso verdetto su `/analyses`, watchlist, hub e pagina dell'analisi; la riga dell'Advisor non cambia di un carattere | le quattro superfici: e2e § 6.3; la riga dell'Advisor: `ticker-summary.test.ts` (riga attesa invariata) e `advisor-route-summaries.test.ts` |

## 3. Decisioni

Già prese: D-169 (il segnale usa il cono dell'analisi attorno alla base del verdetto), D-186 (l'affidabilità si mostra accanto e non cambia il verdetto: qui nasce solo il campo), T-80, T-81, e dalla lettura adversariale del 2026-11-29:

- **D-191**: il pannello live di `/analyze` non riceve il verdetto in questa spec: non ha una riga salvata finché la run non è finita. Lo riceve nella 09d2, che a fine run rilegge la riga salvata. Fino ad allora una riga di `CLAUDE.md § Not yet present`, che la 09d2 toglie.
- **D-200**: le colonne «vs price» di `FairValueCards` e `RecapTable` restano col loro calcolo `(valore − prezzo) / prezzo`: sono il potenziale di rialzo verso il valore di uno scenario, non la distanza dal prezzo d'acquisto. La definizione unica di T-81 riguarda la distanza dal prezzo d'acquisto.
- **D-201**: sulla pagina dell'analisi il badge del verdetto compare anche quando il prezzo è quello di riserva (`priceAtAnalysis`), con accanto l'etichetta esistente `recapPriceAtAnalysis` («Prezzo all'analisi»).
- **T-102**: questa spec sposta § 5 di `doc/guide/valutazione.md` in `doc/guide/dataset.md` (§ 9): la guida è a 356 righe su un tetto di 400 e le sei spec dopo ci scrivono tutte.
- **T-103**: una lente finita sulla pagina salvata non aggiorna il verdetto fino al ricaricamento: `readValuation` riceve l'analisi del caricamento. Dalla 09e il verdetto non dipende più dalle lenti.
- **T-104**: `readValuation` vuole la terna intera ovunque: una riga con la sola base non ha base del verdetto. Nessun chiamante di oggi la incontra (passano tutti da `latestAnalysisWithValues`, che già vuole la terna); C-2 si aggiorna.
- **T-105**: il collaudo dei tre titoli di fantasia gira in una finestra Playwright con le quote servite da `page.route`; il digest si legge da uno script che stampa `renderWatchlistDigestHtml`.

Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- Il verdetto sulla pagina dell'analisi salvata riguarda **quell'analisi**, non l'ultima del titolo: `readValuation(a, quote)`.
- `mosSource` vale `"user"` per ogni analisi fino alla 09d1.
- `ReliabilityReason` nasce già coi sei motivi che la 09d2 calcola (D-204 aggiunge `weak_signal`): il tipo non cambia più.

## 4. La soluzione

### 4.1 `lib/report/valuation-read.ts` (C-28)

```ts
// One reading point for every surface that weighs a price against a saved valuation.
// Pure: no I/O, no formatting. A page formats; it never recomputes.
import type { SavedAnalysis } from "@/types/analysis";
import { sameCurrency } from "@/lib/grounding/currency";
import { consensusTriple, presentAnalysts } from "@/lib/report/consensus";
import { isDone } from "@/lib/report/run-status";
import { getSignalStrength, type SignalStrength } from "@/lib/report/signal";
import { grossUpToIntrinsic, type Triple } from "@/lib/report/valuation";
import { getVerdict, type Verdict } from "@/lib/report/verdict";

export type ReliabilityLevel = "high" | "medium" | "low";
export type ReliabilityReason =
  | "samples_spread" | "methods_differ" | "cross_check_far" | "lens_outside" | "gate_failed" | "weak_signal";
export type Reliability = { level: ReliabilityLevel; reasons: ReliabilityReason[] };

/** The live quote in its own currency; null when it could not be fetched. */
export type QuoteInput = { price: number | null | undefined; currency: string | null | undefined } | null;

export type ValuationRead = {
  analysis: SavedAnalysis;
  /** Before the margin of safety. Bear and bull are the analysis's own; base is the base
   *  the verdict is measured on (D-169): the consensus once a lens ran. It is NOT the
   *  report's own base: a surface that shows the report's triple reads the columns. */
  intrinsic: Triple;
  /** After the margin of safety: the price to buy at, per scenario. */
  buyTarget: Triple;
  /** The margin applied, in percent (0–80). */
  mosPercent: number;
  mosSource: "user" | "analysis";
  /** Where the base comes from. "consensus" until the lenses leave the number (09e). */
  source: "analysis" | "consensus";
  /** The lenses' intrinsic bases, shown beside the number; null when no lens ran. */
  lensRange: { low: number; high: number; count: number } | null;
  /** The quote as given: shown even when it cannot be compared. */
  price: number | null;
  /** A price is there but in another currency: no verdict, distance or signal. */
  currencyMismatch: boolean;
  verdict: Verdict | null;
  /** (price − buy target) / buy target × 100: negative under the buy price (T-81).
   *  Null without a comparable price, and when the buy target is not positive. */
  distanceToBuyPct: number | null;
  /** Null without a comparable price, and when the intrinsic base is not positive. */
  distanceToIntrinsicPct: number | null;
  signal: SignalStrength | null;
  /** Always null until 09d2. */
  reliability: Reliability | null;
};

export type ReadOptions = {
  /** A margin other than the analysis's own, as a FRACTION (the watchlist row, until 09d1). */
  mosFractionOverride?: number;
};

function hasTriple(a: SavedAnalysis): boolean {
  return a.fairValueBear != null && a.fairValueBase != null && a.fairValueBull != null;
}

export function readValuation(a: SavedAnalysis, quote: QuoteInput, opts: ReadOptions = {}): ValuationRead | null {
  if (!isDone(a) || !hasTriple(a)) return null;

  const ownMos = (a.mosPercent ?? 0) / 100;
  const consensus = consensusTriple(a); // buy targets; null when no lens ran
  // The stored value (or the consensus mean) IS the buy target: never rebuilt through the
  // gross-up, so a list that showed 82.50 yesterday shows 82.50 today.
  const storedBuyBase = consensus ? consensus.base : a.fairValueBase!;
  const intrinsic: Triple = {
    bear: grossUpToIntrinsic(a.fairValueBear!, ownMos),
    base: grossUpToIntrinsic(storedBuyBase, ownMos),
    bull: grossUpToIntrinsic(a.fairValueBull!, ownMos),
  };

  const override = opts.mosFractionOverride;
  const buyTarget: Triple =
    override == null
      ? { bear: a.fairValueBear!, base: storedBuyBase, bull: a.fairValueBull! }
      : { bear: intrinsic.bear * (1 - override), base: intrinsic.base * (1 - override), bull: intrinsic.bull * (1 - override) };

  const lensBases = presentAnalysts(a).map(({ triple }) => grossUpToIntrinsic(triple.base, ownMos));
  const lensRange = lensBases.length
    ? { low: Math.min(...lensBases), high: Math.max(...lensBases), count: lensBases.length }
    : null;

  const given = quote?.price ?? null;
  const comparable = given != null && sameCurrency(quote?.currency, a.currency) ? given : null;

  return {
    analysis: a,
    intrinsic,
    buyTarget,
    // The saved percent as it is: 7 / 100 * 100 is not 7.
    mosPercent: override == null ? (a.mosPercent ?? 0) : override * 100,
    mosSource: "user",
    source: consensus ? "consensus" : "analysis",
    lensRange,
    price: given,
    currencyMismatch: given != null && comparable == null,
    verdict: comparable == null ? null : getVerdict(comparable, buyTarget.base, intrinsic.base),
    distanceToBuyPct:
      comparable == null || buyTarget.base <= 0 ? null : ((comparable - buyTarget.base) / buyTarget.base) * 100,
    distanceToIntrinsicPct:
      comparable == null || intrinsic.base <= 0 ? null : ((comparable - intrinsic.base) / intrinsic.base) * 100,
    signal: comparable == null ? null : getSignalStrength(comparable, intrinsic),
    reliability: null,
  };
}

/** The newest finished analysis with a full triple, read against the quote. */
export function readLatestValuation(
  analysesNewestFirst: SavedAnalysis[],
  quote: QuoteInput,
  opts: ReadOptions = {}
): ValuationRead | null {
  for (const a of analysesNewestFirst) {
    const read = readValuation(a, quote, opts);
    if (read) return read;
  }
  return null;
}
```

### 4.2 Chi delega (`lib/report/latest-analysis.ts`)

Le cinque funzioni esportate tengono la firma e poggiano su `readValuation`:

- `latestAnalysisWithValues(list)` → `readLatestValuation(list, null)?.analysis ?? null`.
- `verdictBasis(a)` → da `readValuation(a, null)`: `{ buyTargetBase: buyTarget.base, intrinsicBase: intrinsic.base, source }`; `null` senza lettura (T-104: anche con la sola base).
- `watchlistBuyTarget(a, f)` → `readValuation(a, null, { mosFractionOverride: f })?.buyTarget.base ?? null`.
- `getExitSignal(price, currency, list)` → `const read = readLatestValuation(list, { price, currency })`. Senza lettura `{ triggered: false, fairValueBase: null, currencyMismatch: false }`; con `read.verdict == null` (nessun prezzo confrontabile) `{ triggered: false, fairValueBase: null, currencyMismatch: read.currencyMismatch }`; altrimenti `{ triggered: read.price! >= read.intrinsic.base, fairValueBase: read.intrinsic.base, currencyMismatch: false }`. Il confronto è `>=` sull'intrinseco e non `verdict === "over"`: a prezzo uguale all'intrinseco il verdetto è watch e il segnale scatta, come oggi.
- `digestPriceRead(price, currency, a, f)` → `const read = readValuation(a, { price, currency }, { mosFractionOverride: f })`. `upside` si calcola direttamente, `(price − read.buyTarget.base) / read.buyTarget.base` (T-81: il segno si inverte, sotto il prezzo d'acquisto è negativo), e non da `distanceToBuyPct / 100`, che non rende lo stesso valore bit per bit; `status = read.verdict === "buy" ? "under" : "over"`; senza lettura o senza prezzo confrontabile `{ upside: null, status: "unknown", currencyMismatch }`. Il commento del tipo `DigestPriceRead.upside` si aggiorna.
- `comparablePrice` e `currencyMismatch` restano come sono (C-24: li usano il report, il pannello live e il banner della posizione).
- `isUnfinishedRun` è cancellato.

### 4.3 Le superfici

| Superficie | Cambia così |
|---|---|
| `components/analyses-list.tsx` (card `TickerGroup`) | un `const read = readLatestValuation(analyses, { price: currentPrice, currency: quoteCurrency })`; `ruler`, `verdict`, `buyTargetPct`, `weakSignal`, `isCurrencyMismatch` leggono da `read`. `presentAnalysts`/`consensusTriple` restano per la tabella di confronto. Il commento alla riga 357 si riscrive senza la formula. |
| `components/analyses-list.tsx` (filtro, nel `useMemo` di `AnalysesList`) | la card non è in scope: il filtro fa la sua lettura, `const read = readLatestValuation(group, { price: currentPrices[ticker], currency: quoteCurrencies[ticker] }); if (underFvOnly && read?.verdict !== "buy") continue;` |
| `components/watchlist-client.tsx` (`WatchlistCard`) | la card riceve già `analysis` (scelta a monte con `latestAnalysisWithValues`, che resta) e i prezzi `currentPrice`/`priceCurrency`: `const read = readValuation(analysis, { price: currentPrice, currency: priceCurrency }, { mosFractionOverride: item.mosPercent })`. Da `read` vengono `verdict`, il prezzo d'acquisto base, `buyTargetPct`, `weakSignal`, `isCurrencyMismatch` e la base intrinseca del verdetto; spariscono il `getVerdict` e il `getSignalStrength` in linea. `toBuyTarget`, `projectMark` e `toBuyTargetTriple` restano: servono al righello e alla tabella, le cui terne restano da `consensus.ts`. |
| `lib/watchlist-analysis.ts` | una chiamata a `digestPriceRead` e una a `watchlistBuyTarget` per riga, come oggi: `adjustedBase`, `upside`, `status`, `currencyMismatch` vengono da lì. `DigestItem.fairValueBear/Base/Bull` restano la terna intrinseca **del solo report** (la riga «Analisi» della mail non cambia): le tre risalite in linea passano da un helper `grossUpTriple(triple, mosFraction)` esportato da `lib/report/valuation.ts`, che `ticker-summary.ts` oggi tiene privato; lo usano anche le terne delle lenti. |
| `lib/email.ts` | `priceVsTargetCell` (riga 157) legge `item.upside * 100` invece di ricalcolare; il testo resta `<|d| a una cifra>% sopra|sotto il buy target (consenso|analisi)`. Il commento di `DigestItem.upside` (riga 49) dice la definizione nuova. La riga «Buy target» della tabella non cambia. |
| `components/portfolio-list.tsx:157-161` | l'elenco è uno storico per analisi e resta sui valori del solo report: `Buy Target <valuta> <fairValueBase>` e `FV <valuta> <grossUpToIntrinsic(fairValueBase, mos)>`; a margine zero resta la sola `FV base <valuta> <valore>`. Senza `a.currency` le cifre restano senza prefisso, come oggi. Nessun verdetto qui: quello sta nel segnale d'uscita, che passa da `getExitSignal`. |
| `components/report/fair-value-cards.tsx`, `recap-table.tsx` | la risalita passa da `grossUpToIntrinsic`. Le colonne «vs price» non cambiano (D-200). |
| `components/report/valuation-ruler.tsx` (`ComparisonTable.project`, riga 237) | la risalita passa da `grossUpTriple`; il commento alla riga 209 si riscrive senza la formula. |
| `components/report/report-shell.tsx` | (1) le righe 58-59 usano `comparablePrice(currentPrice, priceCurrency, { currency: result.currency })` e `currencyMismatch(...)` di C-24 al posto di `sameCurrency` in linea: il pannello live non ha una riga salvata e legge da lì. (2) Due prop opzionali nuove: `read?: ValuationRead \| null` e `verdictLabels?: { verdict: Record<Verdict, string>; below: string; above: string; priceNote: string \| null }` (il componente non traduce: le stringhe arrivano da chi lo usa). Con `read?.verdict` e `verdictLabels` mostra, accanto a `MethodBadges`, il badge del verdetto (`VERDICT_BADGE`) con `verdictLabels.verdict[read.verdict]`, poi `Math.abs(read.distanceToBuyPct).toFixed(1)% ` seguito da `below` quando la distanza è `<= 0` e da `above` altrimenti, poi `priceNote` in piccolo quando non è `null`. Con `distanceToBuyPct == null` resta il solo badge. Nella stampa il badge resta, in grigio. |
| `app/analyses/[id]/page.tsx` | passa a `AnalysisDetailBody` una prop nuova e obbligatoria `analysis: SavedAnalysis`, costruita dalla riga che ha già letto: le colonne di `ANALYSIS_LIST_SELECT` con `createdAt.toISOString()`; nessun blob di testo (`readValuation` legge colonne numeriche, valuta, margine e stato della run). |
| `components/analysis-detail-body.tsx` | quando il prezzo della pagina è pronto calcola `readValuation(analysis, { price: price.value, currency: price.currency })` (gotcha #34: un prezzo per pagina salvata) e lo passa a `ReportShell` con `verdictLabels`: `verdict` da `t("verdictBuy" \| "verdictWatch" \| "verdictOver")`; `below`/`above` da `belowBuyTargetConsensusPhrase`/`aboveBuyTargetConsensusPhrase` quando `read.source === "consensus"`, altrimenti da `belowBuyTargetPhrase`/`aboveBuyTargetPhrase`; `priceNote = t("recapPriceAtAnalysis")` quando `price.source === "analysis"` (D-201), altrimenti `null`. Il badge legge le colonne: una riga col risultato nel JSON e le colonne `fairValue*` vuote mostra le card e nessun badge. Una lente che finisce sulla pagina non rifà la lettura (T-103). |
| `components/deep-value-panel.tsx` | non passa `read` né `verdictLabels` (D-191). |
| `lib/stocks/ticker-summary.ts` | `buildTickerSummary` chiama `readLatestValuation(analyses, quote)` e ne ricava `latest` (`read.analysis`), `basis` (`buyTarget.base`, `intrinsic.base`, `source`), `verdict`, `distanceToBuyTargetPct`, `signal`, `currencyMismatch`; `watchlistBuyTarget` da una seconda lettura con l'override. **`TickerSummary.intrinsic` resta la terna intrinseca del solo report** (`grossUpTriple` sulle colonne dell'analisi), non `read.intrinsic`: con una lente la base del report (100) e quella del verdetto (90) sono diverse, e la riga dell'Advisor stampa la prima. `consensus` e `analysts` restano da `consensus.ts`. I campi di C-12 non cambiano nome né significato. |

Nessun prompt AI, nessuno schema JSON, nessuna DDL, nessuna chiave i18n nuova.

## 5. Vincoli e trappole

- **Una valuta sola** (invariante): il confronto passa da `sameCurrency` dentro `readValuation`; nessuna superficie rifà il controllo. Unica eccezione: `ReportShell`, che per le sue colonne usa `comparablePrice` di C-24 (serve anche al pannello live, che non ha una riga salvata). Il prezzo si mostra anche quando non è confrontabile.
- **`read.intrinsic.base` non è la base del report**: è la base del verdetto (il consenso quando una lente ha girato). Chi mostra la terna del report (riepilogo per ticker, riga «Analisi» del digest, elenco del portafoglio, card del report) legge le colonne dell'analisi.
- **Position-blind**: questa spec non tocca nessun prompt. La riga dell'Advisor (`formatTickerSummaryForPrompt`) non cambia di un carattere: `ticker-summary.test.ts` e `advisor-route-summaries.test.ts` lo tengono.
- **Golden dei prompt**: non si rigenera (regola 8 dell'indice, dichiarazione del 2026-11-29). Se `deep-value-prompts-golden.test.ts` diventa rosso, qualcosa è stato toccato per errore.
- **Nessuna run AI, nessun limite dei 240 s in gioco.**
- **`isDone` contro righe senza stato**: `isDone` accetta `runStatus == null`; le fixture dei test esistenti non hanno la colonna. Non stringere il predicato.
- **Parità al centesimo**: senza override il prezzo d'acquisto base è il valore salvato (o la media del consenso), non `intrinseco × (1 − margine)`: il giro per la risalita cambierebbe l'ultima cifra.
- **Margine della watchlist**: è una frazione (gotcha #33); `mosPercent` del risultato è in percento.
- **Card header**: il badge sulla pagina dell'analisi non va dentro un toggle (gotcha #24).
- **Idratazione**: il prezzo della pagina si risolve nel client dopo il montaggio, quindi il badge non esiste nell'HTML del server; la distanza usa `toFixed(1)`, come le liste, non `Intl`.
- **Screenshot**: cambiano `analysis-grounded`, `analysis-panel` e le loro due varianti `-print`, su desktop e phone (otto immagini). Si rigenerano con `npx playwright test e2e/visual.spec.ts --project=visual-desktop --project=visual-phone -g "analysis-(grounded|panel)" --update-snapshots`, guardando ogni differenza a occhio prima di accettarla; ogni altra schermata resta verde senza rigenerare (`npm run e2e:visual:update` le rigenererebbe tutte: non si usa).

## 6. Test

Cifre inventate, ticker di fantasia.

### 6.1 Unit — `__tests__/valuation-read.test.ts`

Primo passo della sessione, prima di toccare il codice: la **tabella di caratterizzazione**. È un array di casi `{ nome, analysis, quote, override?, atteso: { buyTargetBase, intrinsicBase, source, verdict, distanceToBuyPct, signal, watchlistBuyTarget, exitTriggered } }`, coi valori attesi scritti come letterali. I casi coprono: nessuna lente / una lente / tre lenti × margine 0 / 25 × prezzo sotto, uguale al prezzo d'acquisto, fra i due, uguale all'intrinseco, sopra × valuta uguale / diversa × run finita / in corso × con e senza override.

- **Al passo 1** (codice di oggi) un `describe` la verifica sulle funzioni vecchie: `verdictBasis`, `watchlistBuyTarget`, `getExitSignal`, più `getVerdict` e `getSignalStrength` chiamati con gli stessi argomenti che usa `components/analyses-list.tsx:373-393`. Deve essere verde prima di ogni modifica.
- **Dopo il refactor** un secondo `describe` verifica gli stessi casi su `readValuation` e sulle deleghe; il primo `describe` si cancella (le funzioni vecchie non si possono più chiamare fuori da `valuation-read.ts`).
- `lensRange`, `distanceToIntrinsicPct`, `mosPercent` e `reliability` non hanno una controparte vecchia: stanno solo nei test nuovi qui sotto.
- Il caso «base sì, ribassista `null`» sta fuori dalla tabella: oggi `verdictBasis` rende una base, dopo `null` (divergenza (e), § 6.2).

| Test | Mutazione che lo deve far fallire |
|---|---|
| base dal consenso quando una lente ha girato; `source` lo dice | `storedBuyBase = a.fairValueBase` |
| ribassista e rialzista restano dell'analisi anche col consenso (D-169) | `intrinsic.bear` dalla terna del consenso |
| prezzo uguale al prezzo d'acquisto → `buy`; uguale all'intrinseco → `watch` | `<` in `getVerdict` |
| valuta diversa: `price` valorizzato, `currencyMismatch` vero, verdetto, distanze e segnale `null` | tolto `sameCurrency` |
| override 0,10 su margine dell'analisi 25: `buyTarget.base = intrinseco × 0,90`, `mosPercent = 10` | override ignorato |
| senza override `buyTarget.base` è identico (`toBe`) al valore salvato | `intrinsic.base * (1 - ownMos)` |
| margine salvato 7 → `mosPercent` è `7` (`toBe`) | `(override ?? ownMos) * 100` |
| `lensRange` low/high/count sugli intrinseci delle lenti; `null` senza lenti | `Math.min` sui prezzi d'acquisto |
| run in corso o fallita con numeri → `null`; `readLatestValuation` salta alla precedente | tolto `isDone` |
| base del prezzo d'acquisto 0 → `distanceToBuyPct` e `distanceToIntrinsicPct` `null`, verdetto presente | tolta la guardia `<= 0` |
| `getExitSignal` a prezzo uguale all'intrinseco → `triggered: true`, `fairValueBase` = l'intrinseco | `read.verdict === "over"` |
| `reliability` è `null` | — (test del contratto) |

### 6.2 Le divergenze

| Test | File | Mutazione |
|---|---|---|
| (a) «sotto il valore» tiene il titolo a prezzo = prezzo d'acquisto | `__tests__/analyses-list-under-fv.test.tsx` (nuovo: oggi nessun test prova il filtro) | `!== "buy"` → `price >= buyTarget` |
| (b) `digestPriceRead`: acquisto 82,50, prezzo 95 → `upside` `toBeCloseTo(0.1515, 4)` (prima −0,1316) | `latest-analysis.test.ts` | denominatore `comparable` |
| (b) la mail scrive «15.2% sopra il buy target (consenso)» | `email-digest-currency.test.ts` | segno invertito: «sotto» |
| (c) l'elenco del portafoglio: caso nuovo con `mosPercent: 25`, `fairValueBase: 75`, `currency: "EUR"` → «Buy Target EUR 75.00 · FV EUR 100.00»; la fixture esistente a margine zero → «FV base EUR 100.00» | `portfolio-list-load.test.tsx` | valuta tolta |
| (d) la pagina dell'analisi mostra il badge e la distanza; nessun badge con valuta diversa; col prezzo di riserva il badge e «Prezzo all'analisi» (D-201) | `analysis-detail-body.test.tsx` (gli 11 test esistenti ricevono la prop `analysis` dalla fixture) | `read` non passato; `priceNote` sempre `null` |
| (e) `verdictBasis`, `watchlistBuyTarget`, `digestPriceRead` su una riga con base e senza ribassista → `null` / `null` / `status: "unknown"` | `latest-analysis.test.ts` | `hasTriple` che guarda la sola base |

### 6.3 e2e — `e2e/pages.spec.ts`

Il seed `scripts/seed-e2e.ts` ha già `ORNT` con analisi (base del report 135, margine 25), tre lenti (consenso 112,50, intrinseco 150) e la riga in watchlist a 0,25. Alla quote di `QUOTE_STUBS` (150 USD) consenso e solo report danno entrambi WATCH: il test non distinguerebbe. Il test nuovo registra `page.route("**/api/quote/ORNT")` con **120 USD** (la rotta di pagina vince su quella di contesto della fixture): col consenso 112,50 < 120 ≤ 150 → **WATCH**; col solo report 120 ≤ 135 → BUY. Legge la parola del verdetto su `/analyses`, sulla watchlist, sull'hub e su `/analyses/[id]` e le pretende tutte «WATCH». Mutazione: una superficie che legge la base del solo report → quella superficie dice BUY e il test è rosso.

### 6.4 Grep di chiusura

```bash
grep -rn "getVerdict(\|getSignalStrength(" app components lib --include=*.ts --include=*.tsx | grep -v "lib/report/\(valuation-read\|verdict\|signal\)\.ts"   # atteso: vuoto
grep -rn "/ (1 - " components lib --include=*.ts --include=*.tsx | grep -i mos                                                                         # atteso: solo lib/report/valuation.ts
grep -rn "isUnfinishedRun" lib components app                                                                                                           # atteso: vuoto
grep -rn "valutazione.md § 5\|valutazione.md\` § 5" --include=*.md --include=*.ts --include=*.tsx . --exclude-dir=node_modules --exclude-dir=.next | grep -v "doc/evoluzioni/"   # atteso: vuoto (T-102)
```

## 7. Collaudo guidato

Sul DB isolato (`WORKFLOW.md § 3`), mai la produzione. Nessuna run AI: la regola 17 dell'indice (run di confronto) vale dalla 09b. Seed usa-e-getta sull'utente A del seed e2e, con tre titoli di fantasia e parole civetta nei nomi:

- `QKKA` «Quokka Zaffiro»: analisi in EUR, margine 20, prezzo d'acquisto base 80,00 (intrinseco 100,00), ribassista 60,00, rialzista 96,00, nessuna lente; quote 80,00 EUR.
- `PNGL` «Pangolino Ambra»: analisi in EUR, margine 25, base del report 75,00 (ribassista 52,50, rialzista 93,75), lenti 60,00 / 90,00 / 105,00 → consenso 82,50 (intrinseco 110,00); quote 95,00 EUR; una riga `WatchlistItem` col margine 0,25; un lotto aperto (10 azioni a 70,00 EUR).
- `ECHD.L` «Echidna Cobalto»: analisi in GBP, margine 20, prezzo d'acquisto base 4,00 (ribassista 3,00, rialzista 4,80); quote 400 GBp.
- L'analisi di un altro utente per la fase E è quella dell'utente B già nel seed e2e.

**Le quote** (T-105): sul DB isolato le quote sono live e i tre ticker non esistono (`doc/guide/collaudo.md`). La UI si guarda in una finestra Playwright headed con lo `storageState` dell'utente A e `page.route("**/api/quote/*")` che risponde 80,00 EUR a `QKKA`, 95,00 EUR a `PNGL`, 400 GBp a `ECHD.L`. Il digest prende la quote dal server, dove `page.route` non arriva, e senza chiave Resend non scrive l'HTML in nessun log: il cron **non si lancia**; uno script `tsx` legge le righe del seed, costruisce i `DigestItem` con `digestPriceRead` e le stesse tre quote e stampa `renderWatchlistDigestHtml({ runDate, items })`.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline: `npm run test`, `npm run typecheck`, tabella di caratterizzazione verde sul codice di oggi | verde |
| B | seed; il refactor è attivo: lo script chiama `/api/analyses` e controlla sul DB che le righe del seed ci siano | 3 analisi nuove, 3 lenti su `PNGL`, 1 riga in watchlist, 1 lotto |
| C | finestra Playwright: `QKKA` → «BUY 0%» su `/analyses`, e resta con «sotto il valore» acceso; `PNGL` → «WATCH +15%» su `/analyses` e watchlist, «WATCH» sull'hub, «WATCH» e «15.2% above buy target (consensus)» su `/analyses/[id]` (in italiano «15.2% sopra il buy target (consenso)»); `ECHD.L` → nessun verdetto e la nota di valuta; `/portfolio` → «Buy Target EUR 75.00 · FV EUR 100.00» nell'elenco delle analisi di `PNGL` | come dichiarato; le parole «Zaffiro», «Ambra», «Cobalto» non compaiono fuori dal loro titolo |
| D | sotto la UI: lo script del digest → la riga di `PNGL` dice «15.2% sopra il buy target (consenso)» e la riga «Analisi» mostra la terna del solo report (70,00 / 100,00 / 125,00); `POST /api/ai/advisor` non si chiama (nessuna run AI): lo stesso script stampa `formatTickerSummaryForPrompt` per `PNGL` e la confronta con la riga che il codice di `0590986` rende sugli stessi dati (salvata alla fase A) | identiche al carattere |
| E | senza sessione `/analyses/[id]` → redirect a `/login`; l'analisi dell'utente B → 404 | come dichiarato |
| F | giro dell'owner nella finestra Playwright, al più cinque cose: la pagina di `PNGL` col badge; la stessa lettura su `/analyses` e watchlist; il filtro con `QKKA`; `ECHD.L`; la pagina su phone (390 px, nessuno scroll orizzontale) | — |
| G | ripristino: seed rimosso, script cancellati, `node ~/.claude/processi-collaudo.mjs` → nessuno | — |

Poi `npm run ci:local`.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile d'ambiente. Il testo della mail non cambia (la cella calcolava già la distanza con la definizione nuova): cambia solo il campo `upside` che la alimenta. Nessun dato salvato cambia.

## 9. Documentazione

Misure d'inizio (2026-11-29): `valutazione.md` 356 righe, `AGENTS.md` 487 righe, `CLAUDE.md` 14.553 caratteri (misura della regola 3).

- **`doc/guide/dataset.md` (nuovo, T-102)**: riceve § 5 di `valutazione.md` (oggi righe 211-303: dataset, § 5.1 gate, § 5.2 la riga del dataset, § 5.3 ricerca, § 5.4 dividendi) **coi numeri § 5…§ 5.4 invariati**, preceduto da titolo e riga «Files» dell'area; ≈ 98 righe. In `valutazione.md` resta l'intestazione di § 5 con due righe di rimando, così § 6 e § 7 tengono il numero: la guida scende a ≈ 266 righe. Ogni rimando a «valutazione.md § 5…» fuori da `doc/evoluzioni/` passa a «dataset.md § 5…» (grep 4 di § 6.4): le tre righe della tabella di `CLAUDE.md`, i rimandi interni di `valutazione.md`, `doc/guide/shell.md`, `doc/guide/collaudo.md`, i commenti di `app/api/ai/research/route.ts` e `lib/ai/deep-value-prompts.ts`.
- `doc/guide/valutazione.md § 2.7`: il punto unico (`readValuation`), le due cose che rende (intrinseco e prezzo d'acquisto), la definizione di distanza, il badge della pagina col prezzo di riserva; saldo ≤ +4, riscrivendo il paragrafo che oggi elenca `verdictBasis` e `comparablePrice`. `§ 2.10`: il riepilogo poggia su `readLatestValuation`, e `intrinsic` resta la terna del solo report (saldo zero).
- `doc/guide/analisi-salvate.md`: «l'implementazione di riferimento» non è più `/analyses` ma `lib/report/valuation-read.ts`; il filtro con `<=` (saldo ≤ +1).
- `doc/guide/monitor.md`: le due righe sul digest (oggi 44 e 64) dicono `upside = (prezzo − acquisto) / acquisto` e nominano `digestPriceRead` sopra `readValuation` (saldo zero). `doc/guide/portafoglio.md`: l'elenco delle analisi con la valuta (saldo zero). `doc/guide/advisor.md`: il riepilogo poggia sul punto unico (saldo zero).
- `AGENTS.md`: `valuation-read.ts` dentro la riga esistente di `lib/report/`; la riga 321 nomina `readValuation` come implementazione di riferimento al posto di `/analyses`; il gotcha #34 nomina `readValuation`; l'elenco § Guides riceve la riga di `dataset.md`. Saldo **+1** (487 → 488), dichiarato: è la riga della guida nuova (T-102).
- `CLAUDE.md`, per sezione: «Last Updated» sostituita (≤ 1.100 caratteri, saldo ≈ 0); «Current Features»: tre rimandi da `valutazione.md § 5…` a `dataset.md § 5…` (≈ −12); «Hard invariants»: nella regola della valuta `via comparablePrice in lib/report/latest-analysis.ts outside the gates` diventa `via readValuation in lib/report/valuation-read.ts outside the gates` (≈ +5); «Project Structure»: nessuna modifica; «Not yet present»: +1 riga, «No verdict on the live Deep Value panel of /analyze: it has no saved row until the run ends; spec 09d2 adds it (spec 09a)» (≈ +130). Saldo atteso ≈ +125.
- Indice: stato della spec; le scelte di § 3 in § 4; C-28 «in codice dal …»; C-2 «null senza terna completa» (T-104).

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Mostrare l'affidabilità | 09d2 (il calcolo e ogni superficie) |
| Togliere il margine per riga della watchlist e lo slider | 09d1 (D-178) |
| La base dal solo report quando una lente ha girato | 09e (D-180) |
| Tre cifre significative | 09d2 (D-187, D-195) |
| Il verdetto sul pannello live | 09d2 (D-191); fino ad allora `CLAUDE.md § Not yet present` |
| Il verdetto che si aggiorna quando una lente finisce sulla pagina | nessuno: dalla 09e il verdetto non dipende dalle lenti (T-103) |
| Le colonne «vs price» del report | nessuno: restano (D-200) |
| La pagina del titolo | 07b, che nasce su `readLatestValuation` |

## 11. Prompt per implementarla

> Modello: Claude Fable 5.2, effort `medium` (refactor che attraversa sei aree; il contratto è già scritto e ogni criterio è chiuso da un test). Taglia: M. Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09a-punto-unico-di-lettura.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-169, D-183,
  D-186, D-188, D-191, D-200, D-201, T-80, T-81, T-102, T-103, T-104, T-105, C-2, C-12, C-24,
  C-28 e le regole di § 7
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 2.4, § 2.7,
  § 2.10 e § 5, che questa sessione sposta), doc/guide/analisi-salvate.md, doc/guide/monitor.md,
  doc/guide/portafoglio.md, doc/guide/advisor.md, doc/guide/collaudo.md
- Tocca la UI (un badge sulla pagina dell'analisi): leggi DESIGN.md e PRODUCT.md prima di
  disegnare
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — il server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì (refactor/valuation-read da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): verdictBasis, watchlistBuyTarget,
digestPriceRead, getExitSignal, buildTickerSummary, comparablePrice, isDone, consensusTriple,
presentAnalysts, grossUpToIntrinsic, grossUpTriple, priceVsTargetCell.

Ordine: (1) baseline e tabella di caratterizzazione sulle funzioni di oggi (§ 6.1), verde;
la riga dell'Advisor di oggi salvata per la fase D; (2) lib/report/valuation-read.ts coi suoi
test e le mutazioni dichiarate, una alla volta, ripristinando dopo ognuna; (3) le deleghe di
§ 4.2; (4) le superfici di § 4.3, una per volta, coi test di § 6.2; (5) e2e § 6.3 e le otto
schermate rigenerate col comando di § 5; (6) i grep di § 6.4; (7) collaudo § 7, una fase per
messaggio con l'esito atteso detto prima, il mio giro prima di smontare; (8) npm run ci:local;
(9) documenti di § 9 misurati, con lo spostamento di § 5 della guida in doc/guide/dataset.md;
(10) SESSION_NOTES nelle destinazioni, poi il riassunto del diff e il mio OK per il commit
"refactor: one reading point for verdict, buy price and distance".
Nessuna run AI in questa sessione. Mai la produzione.
```
