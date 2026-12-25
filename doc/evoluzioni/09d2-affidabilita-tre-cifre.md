# 09d2 — L'affidabilità accanto al verdetto, la card del margine, tre cifre significative

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.9, proposta 4) come seconda metà della 09d, divisa in 09d1 e 09d2 alla lettura adversariale (D-189); riletta in modo adversariale il 2026-11-29: 31 rilievi sulla 09d intera, 13 decisioni (D-189, D-190, D-191, D-192, D-195, D-196, D-204, T-118, T-129…T-133).
> **Branch**: `feature/verdict-reliability` da `develop`. **Dipende da**: 09a unita il 2026-12-24 (C-28 `readValuation`, i sei motivi di `ReliabilityReason`, il badge del verdetto sulla pagina), 09b unita il 2026-12-24 (i gate di conto, `SEVERE_FAIL_GATES`), 09c unita il 2026-12-25 (`run.samples`, `run.failedGates`, `samplesSpread`, la riga `runSamplesLine`), 09d1 unita il 2026-12-25 (`marginOfSafety`, `mosSource`, `intrinsic` nel JSON salvato; T-171). **La leggono**: 09e (le lenti nell'affidabilità, il digest), 09f e 09g (un gate in più in `ARITHMETIC_GATES` ciascuna), 07b (l'affidabilità sulla pagina del titolo). **Dalla 09a (D-214, 2026-12-24)**: accanto al badge della pagina dell'analisi va scritto il prezzo d'acquisto su cui la distanza è misurata (quello del consenso quando una lente ha girato): oggi si legge «15.2% above buy target (consensus)» accanto a una base del report che non è quella.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-186, D-187, D-189, D-190, D-191, D-192, D-195, D-196, D-204; scelte T-92, T-101, T-118, T-129…T-133; contratto C-31 (e C-12, C-28, che qui cambiano); regole § 7: 1, 9, 13, 17.

## 1. Il problema oggi (prove, commit `0590986`; cifre da `revisione3.json`)

| Che cosa si misura | Cifra | Fonte |
|---|---|---|
| Gate che entrano in verdetto, consenso o segnale | nessuno | codice |
| Gate falliti nelle 25 run | `cross_check` 8 (CE.MI 3, RACE.MI 5), `netdebt_trajectory` 1; nessun gate di conto | `revisione3.json` |
| Decimali mostrati su stime che si muovono del 9,6–29,4 % fra una run e l'altra | due | revisione, R-21 |

Nel codice:

- Accanto al verdetto c'è un solo indicatore di fiducia, la pillola «weak signal» (`lib/report/signal.ts`), e solo su due liste: `components/analyses-list.tsx:386` e `:471`, `components/watchlist-client.tsx:252` e `:358`. La pagina dell'analisi, l'hub, il portafoglio, il digest e l'Advisor (che riceve `signal low` nella riga del riepilogo) non la mostrano allo stesso modo.
- Dalla 09c la riga ha i campioni e i gate falliti (`run`), e dalla 09d1 il margine coi fattori (`marginOfSafety`): nessuna pagina li mostra, salvo la riga provvisoria «5 valutazioni» sulla card dei controlli.
- Le stime per azione sono scritte con `toFixed(2)`: `components/report/fair-value-cards.tsx:41` e `:45`, `recap-table.tsx:92` e `:94`, `analyst-blind-card.tsx:52`, `:99`, `:104`, `:160`, `components/portfolio-list.tsx:133` e `:160-161`, `components/analyses-list.tsx:229`, `lib/stocks/ticker-summary.ts` (`n2`), `lib/email.ts` (`formatPrice`).

## 2. Obiettivo e criteri di accettazione

Il codice calcola quanto ci si può fidare del verdetto, da sei segnali, e lo mostra accanto al verdetto dovunque il verdetto compare. La pagina dell'analisi mostra di che cosa è fatto il margine. Ogni stima per azione è scritta a tre cifre significative, con l'intervallo dei campioni accanto alla base.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `computeReliability` (T-92, D-204) in `lib/report/reliability.ts`, puro: sei segnali, nessuno → alta, uno → media, due o più → bassa | `__tests__/reliability.test.ts` |
| 2 | `readValuation` rende `reliability` e `samplesRange`; `null` tutti e due su un'analisi senza `run` | `valuation-read.test.ts` |
| 3 | L'affidabilità sta accanto al verdetto su `/analyses`, watchlist, hub, pagina dell'analisi, elenco del portafoglio, pannello live a run finita, digest e riga dell'Advisor (D-186, D-191), e non cambia il verdetto | test per superficie; e2e |
| 4 | La pillola «weak signal» non esiste più: il segnale debole è il sesto motivo dell'affidabilità (D-204) | `grep -rn "weakSignal" app components lib` vuoto |
| 5 | La pagina dell'analisi e il pannello live a run finita mostrano la card del margine: i fattori coi punti su un'analisi nuova, «scelto dall'utente» su una vecchia | `margin-reliability-card.test.tsx` |
| 6 | Ogni stima per azione passa da `formatEstimate` (D-187, D-195), sulle superfici di § 4.5; i prezzi di mercato restano come oggi | `format-estimate.test.ts`; test per superficie; `grep -rnE "(fairValue|intrinsic)[A-Za-z.!?]*\.toFixed" app components lib` vuoto |
| 7 | Accanto alla base intrinseca, l'intervallo dei campioni | test dei componenti |
| 8 | Il prompt dell'Advisor legge l'affidabilità e non consiglia un acquisto su un verdetto ad affidabilità bassa senza dirlo (D-196) | `advisor-prompts.test.ts`, `ticker-summary.test.ts` |
| 9 | **Confronto** (§ 7), senza richieste nuove: l'affidabilità calcolata sugli export della 09c e della 09d1 | `misure-09d2.md` nella cartella del giro |

## 3. Decisioni

Già prese: D-186 (l'affidabilità non cambia il verdetto), D-187 (tre cifre), T-92 (la regola a conteggio). Dalla lettura adversariale del 2026-11-29:

- **D-189**: seconda metà della 09d. Il conto del margine è della 09d1; qui le pagine.
- **D-190**: i gate di conto che contano nell'affidabilità (`ARITHMETIC_GATES`) sono `units_match`, `scenario_order`, `sensitivity_center`, `probabilities`, `basis_same`, `cross_check_basis` e, dalla 09b, `cost_of_capital`, `lever_basis`, `dcf_recompute`: nove codici. `fixed_inputs` resta fuori (è un confronto con un fatto esterno, ambra). `cross_check` resta fuori: la sua distanza è già un segnale suo. La 09f aggiunge `dividend_payable` e la 09g `justified_ptbv`.
- **D-191**: verdetto e affidabilità anche sull'elenco del portafoglio e sul pannello live a run finita, che rilegge la riga salvata. La riga di `CLAUDE.md § Not yet present` lasciata dalla 09a si toglie.
- **D-192**: con un campione solo (DeepSeek) i tre segnali dei campioni non si contano: `samples_spread`, `methods_differ`, `lens_outside`.
- **D-195**: tre cifre significative su **ogni** superficie che mostra una stima per azione: report, liste, watchlist, portafoglio, card delle lenti, digest, riga dell'Advisor. Formato di default di `Intl` nella lingua della pagina: in italiano 1234,5 si scrive «1230» e 12345 «12.300». I prezzi di mercato restano come oggi.
- **D-196**: l'Advisor cita l'affidabilità e non consiglia un acquisto o un incremento poggiando su un verdetto ad affidabilità bassa senza dirlo.
- **D-204**: il segnale debole entra nell'affidabilità come sesto motivo (`weak_signal`) e la pillola sparisce. La regola a conteggio non cambia.
- **T-129**: l'affidabilità si calcola ogni volta che la riga ha `run`, qualunque sia `mosSource`; senza `run` è `null` e nessun livello si mostra. `weak_signal` si conta solo con un prezzo confrontabile. Nelle liste il badge sta accanto al badge del verdetto e compare solo con lui; la card della pagina mostra il livello anche senza prezzo.
- **T-130**: il segnale `cross_check_far` si misura sulla base **dell'analisi** (`result.base.intrinsic`, o la colonna risalita), mai su quella del consenso: è la stessa misura del fattore del margine. Come lui, questo rapporto e la dispersione passano da `withoutFloatNoise` prima della soglia (T-173 dell'indice): al 25 % esatto il motivo non scatta. Lo stesso per il rapporto finale di `getSignalStrength` (`signal / dispersion`, `lib/report/signal.ts`), oggi non pulito: la sua soglia di 0,15 decide `weak_signal`. Un intrinseco diverso dal suo ponte non è fra i `failedGates` (T-179): l'affidabilità non lo vede, lo dice solo la riga della card dei controlli.
- **T-131**: l'intervallo dei campioni è sulla scala intrinseca e si mostra solo accanto a una base intrinseca: sulla card dello scenario base, nella riga base della tabella di riepilogo, nella card del margine. In italiano una stima («18,8») e un prezzo («20.00») hanno separatori diversi sulla stessa card: è dichiarato, i prezzi non cambiano formato in questa spec (D-195).
- **T-132**: il confronto di questa spec non fa richieste nuove: legge gli export delle run di confronto della 09c e della 09d1.
- **T-133**: la card dei controlli tiene i suoi decimali. Le righe dei gate confrontano due numeri entro l'1 %: a tre cifre la differenza che mostrano sparirebbe.
- **T-118**: le etichette con un numero portano segnaposto `{nome}` sostituiti nel componente con `.replace`, come `runPhaseTypical`.

## 4. La soluzione

### 4.1 `lib/report/reliability.ts` (C-31, puro)

```ts
import type { GateCode } from "@/lib/grounding/postcheck";
import type { SignalStrength } from "@/lib/report/signal";
import type { Reliability, ReliabilityReason } from "@/lib/report/valuation-read";
import { samplesSpread, type ValuationSample } from "@/lib/report/valuation-samples";

/** The gates that redo a sum: a failure means the numbers contradict themselves. A gate
 *  that compares with the market, or with a fact from outside, is not here. */
export const ARITHMETIC_GATES: GateCode[] = [
  "units_match", "scenario_order", "sensitivity_center", "probabilities", "basis_same", "cross_check_basis",
  "cost_of_capital", "lever_basis", "dcf_recompute",
];

const SPREAD_HIGH = 0.15;       // the margin's own threshold
const CROSS_CHECK_FAR = 0.25;   // the cross_check gate's own tolerance

export type ReliabilityInput = {
  samples: ValuationSample[];
  /** The analysis's own intrinsic base: never the consensus. */
  baseIntrinsic: number;
  crossCheckIntrinsic: number | null;
  /** The lenses' intrinsic bases; empty when none ran. */
  lensBases: number[];
  failedGates: GateCode[];
  /** How far the verdict stands out of the scenario cone; null without a comparable price. */
  signal: SignalStrength | null;
};

/** How far the verdict can be trusted: six signals, none → high, one → medium, two or
 *  more → low. It never changes the verdict: the uncertainty is already in the price,
 *  through the margin (owner, 2026-11-29). With one sample (a provider that makes one
 *  valuation) the three signals that compare samples are not counted. */
export function computeReliability(input: ReliabilityInput): Reliability {
  const { samples, baseIntrinsic, crossCheckIntrinsic, lensBases, failedGates, signal } = input;
  const reasons: ReliabilityReason[] = [];
  if (samples.length >= 2) {
    const spread = samplesSpread(samples);
    if (spread != null && withoutFloatNoise(spread) > SPREAD_HIGH) reasons.push("samples_spread");
    if (new Set(samples.map((s) => s.method).filter(Boolean)).size > 1) reasons.push("methods_differ");
  }
  if (crossCheckIntrinsic != null && baseIntrinsic > 0 && withoutFloatNoise(Math.abs(crossCheckIntrinsic - baseIntrinsic) / baseIntrinsic) > CROSS_CHECK_FAR) {
    reasons.push("cross_check_far");
  }
  if (samples.length >= 2) {
    const low = Math.min(...samples.map((s) => s.base));
    const high = Math.max(...samples.map((s) => s.base));
    if (lensBases.some((b) => b < low || b > high)) reasons.push("lens_outside");
  }
  if (failedGates.some((g) => ARITHMETIC_GATES.includes(g))) reasons.push("gate_failed");
  if (signal === "low") reasons.push("weak_signal");
  return { level: reasons.length === 0 ? "high" : reasons.length === 1 ? "medium" : "low", reasons };
}
```

L'ordine dei motivi è quello del codice: i test e le pagine lo leggono così.

### 4.2 `readValuation` (`lib/report/valuation-read.ts`, C-28)

Sul risultato che `readValuation` legge già dalla 09d1 (`readSavedResult(a.resultJson)`, oggi per il solo `marginOfSafety`: qui diventa `const result`):

- `const run = result?.run ?? null`.
- Campo nuovo `samplesRange: { low: number; high: number; count: number } | null`: con `run.samples.length >= 2`, il minimo e il massimo delle basi e il numero dei campioni; altrimenti `null`. È sulla scala intrinseca.
- `const ownBase = result?.base.intrinsic ?? grossUpToIntrinsic(a.fairValueBase!, ownMos)` (T-130).
- `reliability = run ? computeReliability({ samples: run.samples, baseIntrinsic: ownBase, crossCheckIntrinsic: result?.crossCheck?.intrinsicPerShare ?? null, lensBases, failedGates: run.failedGates, signal }) : null`, dove `lensBases` e `signal` sono quelli che la funzione calcola già (09a). Il commento del campo perde «Always null until 09d2».
- `verdict`, `distanceToBuyPct`, `buyTarget` non leggono `reliability`: un test lo tiene (stesso verdetto con e senza `run`).

`lib/report/latest-analysis.ts`: `digestPriceRead` rende anche `reliability: Reliability | null` (dalla stessa lettura; `null` senza lettura o senza prezzo confrontabile). `lib/stocks/ticker-summary.ts` (modifica C-12): `TickerSummary` + `reliability: Reliability | null`, da `read.reliability` quando `read.verdict != null`, altrimenti `null`.

### 4.3 `lib/format-estimate.ts`

```ts
/** A per-share ESTIMATE, to three significant figures: 12.34 → 12.3, 456.7 → 457,
 *  0.4321 → 0.432, 80 → 80.0. Market prices keep their own format: they are facts. */
export function formatEstimate(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumSignificantDigits: 3, maximumSignificantDigits: 3 }).format(value);
}

/** "12.3–14.5": the samples' range beside an intrinsic base. */
export function formatEstimateRange(low: number, high: number, locale: string): string {
  return `${formatEstimate(low, locale)}–${formatEstimate(high, locale)}`;
}
```

Il raggruppamento delle migliaia è quello di default di `Intl` per la lingua: `en` scrive «1,230», `it` scrive «1230» e «12.300». Nei componenti la lingua è `useLanguage().locale`; nel digest è `"it"` (la mail è in italiano); nella riga dell'Advisor è `"en"` (il prompt è in inglese). Nei componenti client che ricevono numeri dal server la chiamata sta dietro la guardia `mounted` già in uso (`AGENTS.md`, idratazione).

### 4.4 I componenti nuovi

**`components/report/reliability-badge.tsx`** (client, traduce da sé con `useLanguage()` come `ValuationChecksCard`): `ReliabilityBadge({ reliability }: { reliability: Reliability | null })`. Con `null` non rende nulla. Altrimenti un badge neutro (grigio, mai i colori del verdetto: `DESIGN.md` si legge prima) col testo di `reliabilityBadge` e, in `title`, i motivi separati da « · », o `reliabilityNoReasons` quando non ce ne sono. Su phone il `title` non si vede: i motivi stanno sulla card della pagina dell'analisi. Nella stampa il badge resta, in grigio.

**`components/report/margin-reliability-card.tsx`** (client): `MarginReliabilityCard({ read, result }: { read: ValuationRead; result: ParsedAnalystResult })`. Tre blocchi, ognuno assente quando il suo dato manca:

1. **Il margine.** Con `read.mosSource === "analysis"`: il titolo `mosCardTitle` e l'elenco dei fattori di `read.marginOfSafety.factors` che hanno punti, ognuno con la sua etichetta e i punti: «partenza 15 · scenari larghi (98 % del base) +10 · capitalizzazione sotto 300 milioni +5»; quando la somma passa `MOS_CAP` la riga lo dice («si ferma a 40»: T-172). Sotto, quando `result.judgments` c'è, `judgmentsLine` e la nota, che può essere vuota (T-174): allora la sua riga non c'è. Con `"user"`: `mosCardTitle` seguito da « — » e `mosCardUserChosen`, senza fattori.
2. **L'affidabilità.** Con `read.reliability`: `reliabilityLabel` e sotto i motivi, uno per riga; con zero motivi `reliabilityNoReasons`. Con `null` il blocco manca.
3. **I campioni.** Con `result.run` di almeno due campioni: la riga `runSamplesLine` della 09c, che si sposta qui da `valuation-checks-card.tsx` (funzione e test compresi) e scrive `low` e `high` con `formatEstimate`, seguiti dalla valuta della valutazione (`result.currency`). Il testo è già quello giusto dal 2026-12-25 (D-218: «tutte con EV/EBITDA», mai «×5», la valuta, la mediana detta, la riga prima del prezzo di mercato); restano due punti da correggere qui: l'intervallo è sull'intrinseco mentre si decide sul prezzo d'acquisto, e «qui sopra». «Qui sopra» vale finché la card sta sotto la tabella dei valori e nessun'altra cifra sta fra le due: qui la riga avrà sopra il margine e l'affidabilità, quindi si propone «the median is the one in the table» / «in tabella c'è la mediana». È un testo dell'owner (D-218): glielo si conferma nella pagina del collaudo, e con lui cambiano i test della 09c e `e2e/pages.spec.ts`. Sulla card dei controlli la riga sparisce.

La card sta subito sopra `ValuationChecksCard`, in `components/analysis-detail-body.tsx` e in `components/deep-value-panel.tsx`. Su phone le righe vanno a capo; nella stampa resta.

**Chiavi i18n** (EN / IT; i segnaposto si sostituiscono nel componente):

| Chiave | EN | IT |
|---|---|---|
| `runSamplesLine` (già in codice, 09c; la fine cambia, punto 3) | `{count} valuations, {methods} · base intrinsic value {low} to {high} {currency} (spread {pct}) · the median is the one shown above` | `{count} valutazioni, {methods} · valore intrinseco base da {low} a {high} {currency} (scarto {pct}) · qui sopra c'è la mediana` |
| `runSamplesOneMethod` (già in codice, 09c) | `all by {method}` | `tutte con {method}` |
| `runSamplesMethodCount` (già in codice, 09c: un metodo ogni voce, separate da virgola) | `{n} by {method}` | `{n} con {method}` |
| `mosCardTitle` | `Margin of safety {percent}%` | `Margine di sicurezza {percent} %` |
| `mosCardUserChosen` | `chosen by the user` | `scelto dall'utente` |
| `mosFactorBase` | `starting point` | `partenza` |
| `mosFactorScenarioWidth` | `wide scenarios ({value} of the base)` | `scenari larghi ({value} del base)` |
| `mosFactorCrossCheckFar` | `cross-check {value} away` | `metodo di controllo distante {value}` |
| `mosFactorSamplesSpread` | `valuations {value} apart` | `valutazioni disperse del {value}` |
| `mosFactorSmallCap` | `market cap under 300 million` | `capitalizzazione sotto 300 milioni` |
| `mosFactorCyclical` | `cyclical business` | `business ciclico` |
| `mosFactorUnpredictable` | `hard to predict` | `poco prevedibile` |
| `judgmentsLine` | `Cyclicality: {cyclicality} · Predictability: {predictability}` | `Ciclicità: {cyclicality} · Prevedibilità: {predictability}` |
| `levelLow` / `levelMedium` / `levelHigh` | `low` / `medium` / `high` | `bassa` / `media` / `alta` |
| `reliabilityLabel` | `Reliability: {level}` | `Affidabilità: {level}` |
| `reliabilityBadge` | `{level} reliability` | `affidabilità {level}` |
| `reliabilityNoReasons` | `no warning sign` | `nessun segnale d'allarme` |
| `reliabilityReasonSamplesSpread` | `the valuations are far apart` | `le valutazioni sono lontane fra loro` |
| `reliabilityReasonMethodsDiffer` | `the valuations chose different methods` | `le valutazioni hanno scelto metodi diversi` |
| `reliabilityReasonCrossCheckFar` | `the cross-check is far from the base` | `il metodo di controllo è lontano dalla base` |
| `reliabilityReasonLensOutside` | `a lens is outside the valuations' range` | `una lente è fuori dall'intervallo delle valutazioni` |
| `reliabilityReasonGateFailed` | `an arithmetic check failed` | `un controllo di conto è fallito` |
| `reliabilityReasonWeakSignal` | `the price is inside the scenarios' own range` | `il prezzo è dentro la forbice degli scenari` |

`{value}` è il rapporto del fattore in percento senza decimali («98 %»); `{percent}` è `read.mosPercent`. Le chiavi `weakSignalLabel` e `weakSignalHint` sono cancellate.

### 4.5 Le superfici

| Superficie | L'affidabilità | Le tre cifre |
|---|---|---|
| `components/analyses-list.tsx` (card `TickerGroup`) | `<ReliabilityBadge reliability={read.reliability} />` dopo il badge del verdetto (riga 466), dentro la stessa condizione; la pillola (righe 471-476), il paragrafo d'aiuto (righe 560-561) e la variabile `weakSignal` (riga 386) spariscono | `delta.prev` e `delta.curr` (riga 229); le cifre del righello della card |
| `components/watchlist-client.tsx` (`WatchlistCard`) | lo stesso badge dopo quello del verdetto (riga 351); la pillola (righe 358-363) e `weakSignal` (riga 252) spariscono | il prezzo d'acquisto e ogni valore di scenario mostrato; le cifre del righello |
| `components/hub-client.tsx` | `recent` porta anche `reliability` da `buildTickerSummary`; il badge dopo quello del verdetto (riga 198) | nessuna stima mostrata |
| `components/report/report-shell.tsx` | dopo il badge del verdetto (09a), `<ReliabilityBadge reliability={read.reliability} />` | — |
| `components/analysis-detail-body.tsx` | `MarginReliabilityCard` sopra la card dei controlli | — |
| `components/deep-value-panel.tsx` (D-191) | a run finita, con `row`: `const read = readValuation(row, { price: runPrice, currency: runCurrency })`; lo passa a `ReportShell` con `verdictLabels` costruite come in `analysis-detail-body` e `priceNote: t("recapPriceAtAnalysis")` (il prezzo della run è quello dell'analisi); rende `MarginReliabilityCard` sopra la card dei controlli. Senza `row` (riga non rileggibile) nulla di tutto questo | — |
| `components/portfolio-list.tsx` (`TickerAnalysesInline`, D-191) | `const read = readLatestValuation(analyses, { price: currentPrice, currency: quoteCurrency })`; nel pannello aperto, sopra l'elenco, quando `read?.verdict` c'è: il badge del verdetto (`VERDICT_BADGE`, etichette `verdictBuy`/`verdictWatch`/`verdictOver`) e `<ReliabilityBadge>`. Il segnale d'uscita resta com'è | `exitSignal.fairValueBase` (riga 133); `Buy Target` e `FV` di ogni riga dello storico (righe 160-161) |
| `components/report/fair-value-cards.tsx` | — | `fairValue` (riga 41) e `FV` (riga 45); sulla card dello scenario **base**, dopo `FV`, l'intervallo fra parentesi quando `samplesRange` c'è: «FV EUR 18,8 (17,5–20,5)». Il componente riceve una prop nuova `samplesRange` da `ReportShell`, che la legge da `read` |
| `components/report/recap-table.tsx` | — | `row.value` delle righe di scenario (riga 92) e `row.intrinsic` (riga 94); nella riga base, dopo l'intrinseco, lo stesso intervallo. La riga del prezzo corrente resta a due decimali |
| `components/report/valuation-ruler.tsx` | — | le etichette dei valori di scenario e la `ComparisonTable`; il segno del prezzo resta nel suo formato |
| `components/report/analyst-blind-card.tsx` | — | i valori cieco e finale (righe 99, 104), `r.from` e `r.to` (riga 160), il kill price (riga 52) |
| `components/report/dividend-outlook.tsx` | — | i valori per azione del percorso per scenario (stime); il DPS storico (un fatto) resta nel suo formato |
| `components/report/valuation-checks-card.tsx` | — | nessuna modifica (T-133); perde la riga dei campioni (§ 4.4) |
| `lib/email.ts` | `DigestItem` + `reliability: ReliabilityLevel \| null` (da `digestPriceRead`, in `lib/watchlist-analysis.ts`); in `priceVsTargetCell`, dopo il testo della distanza, ` · affidabilità <alta\|media\|bassa>` in grigio quando non è `null` | `fvRow` (righe 179-181) e la riga «Buy target» (riga 277) scrivono `${formatEstimate(valore, "it")} ${valuta}`; il prezzo corrente e il prezzo medio di carico restano con `formatPrice` |
| `lib/stocks/ticker-summary.ts` | `formatTickerSummaryForPrompt`: dopo `verdict …`, quando `s.reliability` c'è, ` reliability <level>` seguito dai motivi fra parentesi con le parole `samples spread`, `methods differ`, `cross-check far`, `lens outside`, `gate failed`, `weak signal` (nessuna parentesi con zero motivi). La parte `signal …` (riga 188) sparisce: il segnale debole è un motivo | `triple()` e `consensus base` usano `formatEstimate(v, "en")`; prezzo e prezzo medio di carico restano con `n2` |

**Il prompt dell'Advisor** (`lib/ai/advisor-prompts.ts:98`, D-196). La frase «"signal low" means the verdict sits inside the model's own bull-bear range: treat it as no clear call.» è sostituita da:

````text
"reliability" says how far the verdict can be trusted — high, medium or low — with its reasons in brackets: samples spread (the run's valuations are far apart), methods differ (they chose different methods), cross-check far, lens outside (a lens is outside the valuations' range), gate failed (an arithmetic check failed), weak signal (the price sits inside the model's own bull-bear range). A line without it was saved before the measure existed, or has no comparable price. Never recommend buying or adding on a verdict whose reliability is low without saying so and naming the reasons; on medium, name the reason.
````

Nessuna posizione e nessuna stima precedente entrano in un prompt di valutazione (regola 9): l'Advisor è il solo lettore che vede la posizione, come oggi.

## 5. Vincoli e trappole

- **Il verdetto non cambia** (D-186): `getVerdict` non riceve l'affidabilità. Un test confronta la lettura della stessa analisi con e senza `run`.
- **Position-blind** (regola 9): `ReliabilityInput` legge la valutazione, i campioni, i gate, le lenti e il prezzo di mercato: nessun campo dell'utente.
- **Una valuta sola** (regola 13): `weak_signal` si conta solo con un prezzo confrontabile (`signal` è `null` altrimenti); con valute diverse l'affidabilità resta calcolata sugli altri cinque segnali e nelle liste non si mostra, perché non c'è verdetto.
- **Analisi senza `run`**: nessun livello. Perdono anche la pillola «weak signal» che oggi le accompagna: la produzione è vuota di dati reali fino a fine serie (dal 2026-10-29), e un livello calcolato su un segnale solo sarebbe inventato.
- **Le lenti prima della 09e**: finché la base del verdetto è il consenso (T-80), `signal` e `lens_outside` leggono le lenti come oggi; la 09e li rimisura.
- **Idratazione**: `formatEstimate` usa `Intl` con la lingua passata, mai quella del sistema; nei componenti client coi numeri dal server sta dietro la guardia `mounted`.
- **Golden** (regola 8): nessun caso cambia. Il prompt dell'Advisor non è nel golden: lo tiene `advisor-prompts.test.ts`.
- **Specchio dei campi**: nessuna colonna nuova.
- **I separatori** (T-131): in italiano stime e prezzi hanno separatori diversi. Nessun test asserisce il contrario.

## 6. Test

Cifre inventate e tonde.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit affidabilità | cinque campioni a base 96–104 con un metodo, controllo a 110 su base 100, nessuna lente, nessun gate, `signal: "clear"` → `high`, zero motivi | soglia della dispersione a 0,05 |
| Unit affidabilità | campioni 90–110 (dispersione 0,20) → `medium`, `["samples_spread"]`; più controllo a 130 → `low`, due motivi nell'ordine del codice | conteggio `>= 3` per `low` |
| Unit affidabilità | una lente a 130 con campioni 90–110 → `lens_outside`; una lente a 105 → no | confronto con la base invece che con l'intervallo |
| Unit affidabilità | `failedGates: ["cross_check"]` → non è `gate_failed`; `["fixed_inputs"]` → no; `["dcf_recompute"]` → sì | `cross_check` o `fixed_inputs` dentro `ARITHMETIC_GATES` |
| Unit affidabilità | `signal: "low"` → `weak_signal`; `"moderate"` e `null` → no | `"moderate"` contato |
| Unit affidabilità | un campione solo, una lente lontana, metodo qualunque → nessuno dei tre segnali dei campioni | guardia `samples.length >= 2` tolta |
| Unit formato | 12,34 → «12.3» (`en`) e «12,3» (`it`); 456,7 → «457»; 0,4321 → «0.432»; 80 → «80.0»; 1234,5 → «1,230» (`en`) e «1230» (`it`); 12345 → «12.300» (`it`) | `maximumFractionDigits: 2` |
| Lettura | analisi con `run` e prezzo → `reliability` e `samplesRange` valorizzati; senza `run` → `null`, `null`; con `run` e margine dell'utente → `reliability` valorizzata, `mosSource: "user"`; un campione → `samplesRange: null` | `reliability` legata a `mosSource` |
| Lettura | la stessa analisi con e senza `run` → stesso `verdict`, stesso `distanceToBuyPct` | verdetto che legge l'affidabilità |
| Lettura | con una lente, base del consenso 90 e base dell'analisi 100, controllo a 120 → nessun `cross_check_far` (20 % sulla base dell'analisi; sul consenso sarebbe 33 %) | `baseIntrinsic` dal consenso |
| Riepilogo | `ticker-summary.test.ts`: la riga porta `reliability low (samples spread, cross-check far)`, `reliability high` senza parentesi, niente quando è `null`; nessun `signal`; le stime a tre cifre, il prezzo a due decimali | — |
| Advisor | `advisor-prompts.test.ts`: il prompt contiene «Never recommend buying or adding on a verdict whose reliability is low» e non contiene «signal low» | — |
| Digest | nuovo `__tests__/email-digest-reliability.test.ts`: « · affidabilità bassa» accanto alla distanza; assente con `null`; le stime in «12,3 EUR», il prezzo corrente col suo formato. `email-digest-currency.test.ts` tiene i suoi casi e aggiorna le sole stringhe delle stime | — |
| Componenti | `margin-reliability-card.test.tsx`: fattori coi punti e solo quelli con punti; analisi vecchia → «scelto dall'utente» e nessun blocco dell'affidabilità; zero motivi → «nessun segnale d'allarme»; la riga dei campioni con `formatEstimate`, «tutte con EV/EBITDA» con un metodo solo e «3 con P/B, 2 con P/E» coi metodi misti (mai «×3»), test che la 09c ha già e che si spostano con la funzione | — |
| Componenti | `ReliabilityBadge` assente con `null`; presente accanto al verdetto su `/analyses`, watchlist, hub, portafoglio; assente senza verdetto; nessun testo «weak signal» / «segnale debole» | — |
| Componenti | `deep-value-panel.test.tsx`: a run finita il pannello mostra il badge del verdetto con «Prezzo all'analisi», il badge dell'affidabilità e la card del margine; senza riga rileggibile nessuno dei tre | — |
| Componenti | card dello scenario base: «(17,5–20,5)» accanto a `FV` in italiano; assente con un campione; il prezzo corrente «20.00» | intervallo sulla card bull |
| e2e | stesso seed: lo stesso livello di affidabilità su `/analyses`, watchlist, hub, portafoglio e pagina di FNCT.MI; la base a tre cifre con l'intervallo sulla pagina | — |

**Seed dopo la 09d2** (`scripts/seed-e2e.ts`): nessun dato nuovo. `IDS.analysisGrounded` (FNCT.MI) ha già `run` (09c: cinque campioni da 12,1 a 13,7, `failedGates: []`) e `marginOfSafety` (09d1). Atteso sul seed: dispersione `(13,7 − 12,1) / mediana`, sotto 0,15; un metodo; quindi il livello dipende dal solo prezzo dello stub di FNCT.MI: l'e2e legge il livello sulla pagina dell'analisi e asserisce che le altre quattro superfici mostrano lo stesso testo. ORNT (formato vecchio, senza `run`) non mostra nessun badge di affidabilità su nessuna superficie: è l'altra metà dell'asserzione. **Schermate**: cambiano `hub`, `analyses`, `analysis-grounded`, `analysis-panel`, `analysis-legacy`, `portfolio`, `watchlist` e le due varianti `-print`; `login`, `analyze` e `advisor` restano. Si rigenerano con `npm run e2e:visual:update`: il diff delle immagini si guarda prima di tenerle, e le tre che restano non devono risultare cambiate.

## 7. Collaudo (WORKFLOW.md § 2)

DB isolato, mai la produzione. Nessun passo dell'owner in questa sessione: la spec non fa richieste a pagamento (T-132).

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; schermate rigenerate prima del cambio | verde |
| B | il seed com'è: FNCT.MI (nuova) e ORNT (vecchia) | lette dal DB: `run` e `marginOfSafety` su FNCT.MI, assenti su ORNT |
| C | script Playwright con `page.route("**/api/quote/*")`: su FNCT.MI lo stesso livello su `/analyses`, watchlist, hub, portafoglio, pagina; la card del margine coi fattori del seed; ORNT «scelto dall'utente» e nessun badge; ogni stima a tre cifre e il prezzo a due decimali | come dichiarato |
| C | il segnale debole: con un prezzo dello stub a ridosso della base intrinseca di FNCT.MI il livello scende di un gradino e il motivo è «il prezzo è dentro la forbice degli scenari»; con un prezzo lontano torna su | come dichiarato |
| C | col server finto della 09c una run intera: a fine run il pannello di `/analyze` mostra verdetto, affidabilità e card del margine | come dichiarato |
| D | sotto la UI: la riga dell'Advisor (script `tsx` che stampa `formatTickerSummaryForPrompt` sul seed) porta `reliability …`; il digest in anteprima (script `tsx` che stampa `renderWatchlistDigestHtml`, il cron non si lancia) porta la parola dell'affidabilità e le stime a tre cifre | come dichiarato |
| E | nessun oggetto: la spec non aggiunge rotte né permessi | — |
| **Confronto** | vedi sotto | vedi sotto |
| F | **prima e dopo** (obbligo 5), a 1280 e a 390: la pagina di FNCT.MI e la sua stampa; la pagina di ORNT; `/analyses`, watchlist e hub; `/portfolio` con l'elenco delle analisi aperto; il pannello di `/analyze` a run finita, col server finto; il digest | sulla prima compaiono la card del margine coi fattori, il badge accanto al verdetto, l'intervallo accanto alla base; su ORNT la card dice «scelto dall'utente» e non c'è badge; sulle liste il badge prende il posto della pillola «weak signal»; nel portafoglio e nel pannello live compaiono verdetto e badge; dovunque le stime sono a tre cifre, e nessun verdetto né prezzo di mercato cambia |
| G | ripristino | — |

**Il confronto (regola 17), senza richieste nuove** (T-132). `scripts/comparison-run.ts` guadagna il comando `reliability <export.json>…`: per ogni export stampa in JSON il livello e i motivi di `readValuation(analysis, { price, currency })` sull'analisi esportata, col prezzo salvato con lei. Nessun database, nessuna rete. Si lancia sui quattro export della run di confronto della 09c (due di CE.MI, due di RACE.MI) e su `ZEST.MI-09d1.json`. Le cifre vanno in `misure-09d2.md` nella cartella del giro (T-101).

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Simulazione sulle 25 run del giro coi due soli segnali leggibili run per run (`cross_check_far`, `gate_failed`; dispersione e metodi chiedono campioni sulla stessa nota) | `revisione3.json.reliabilitySim`: CE.MI media in 3 run su 5, RACE.MI media in 5 su 5, le altre alta | è il punto di partenza, non si rifà |
| CE.MI, due analisi della 09c | non esiste | alta o media. `cross_check_far` in almeno una (nel giro il controllo era lontano in 3 run su 5); bassa solo con un secondo motivo, che si annota |
| RACE.MI, due analisi della 09c | non esiste | media o bassa: `cross_check_far` in tutte e due (5 su 5 nel giro); alta è un rilievo |
| ZEST.MI, l'analisi della 09d1 | non esiste | media o bassa: sull'export vero la dispersione dei campioni è oltre la soglia (T-171), quindi un motivo è già acceso; alta è un rilievo |
| Motivi | — | annotati per ognuna delle cinque analisi, col prezzo usato |

Un livello fuori dall'atteso non blocca la spec: si scrive in `misure-09d2.md` e nella frase d'esito dell'indice, col motivo che l'ha dato.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile d'ambiente. Le analisi salvate prima della 09c non mostrano l'affidabilità. Il passo di produzione che resta, nella riga di § 5 dell'indice fino alla fine della serie: alla prima analisi nuova la pagina mostra la card del margine coi fattori e il badge accanto al verdetto.

## 9. Documentazione

Misure d'inizio: quelle lasciate dalla 09d1; si rimisurano a inizio sessione.

- `doc/guide/valutazione.md`: § 2.2 (il pannello a run finita: verdetto, affidabilità, card), § 2.7 (l'affidabilità: i sei segnali in una tabella, la regola a conteggio, che non cambia il verdetto; via il paragrafo sulla pillola «weak signal»; le tre cifre e l'intervallo), § 2.10 (`reliability` nel riepilogo per ticker). Saldo ≤ +8.
- `doc/guide/monitor.md`: il digest con l'affidabilità e le stime a tre cifre (saldo ≤ +1). `doc/guide/analisi-salvate.md`: il badge (≤ +1). `doc/guide/advisor.md`: la riga del riepilogo e la regola del prompt (≤ +2). `doc/guide/portafoglio.md`: verdetto e badge sullo storico (≤ +1). `doc/guide/shell.md § Hub`: il badge (0).
- `AGENTS.md`: `§ Directory Structure`: `reliability.ts` nella riga `report/`, `format-estimate.ts` nella riga `lib/`; `§ Design System`: le stime a tre cifre con `formatEstimate`, i prezzi nel loro formato. Saldo zero.
- `CLAUDE.md`, per sezione: «Last Updated» sostituita (≤ 1.100 caratteri, saldo ≈ 0); «Current Features», riga Saved analyses: «is the price in the buy zone?» diventa «is the price in the buy zone, and how far can the verdict be trusted?» (≈ +45); «Not yet present»: −1 riga (il verdetto sul pannello live, della 09a, ≈ −130), −1 riga (l'elenco dei fattori del margine, della 09d1, ≈ −135). Saldo atteso ≈ −220.
- `DESIGN.md § 8`: il badge neutro dell'affidabilità accanto al badge del verdetto (una riga).
- Indice: stato, C-31 «in codice dal …», C-12 e C-28 aggiornati; la frase con l'esito del confronto.

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Le lenti fuori dalla base del verdetto; `lens_outside` e `signal` rimisurati | 09e |
| `dividend_payable` e `justified_ptbv` dentro `ARITHMETIC_GATES` | 09f, 09g |
| L'affidabilità sulla pagina del titolo | 07b |
| I prezzi di mercato nella lingua della pagina | nessuno: restano come oggi (D-195) |
| L'affidabilità sulle analisi senza `run` | nessuno: non si calcola |

## 11. Come si implementa

`/implementa doc/evoluzioni/09d2-affidabilita-tre-cifre.md`

> Modello: Claude Opus 5.5, effort `medium` (un conto puro e undici superfici; due componenti nuovi da disegnare sul design system; ogni regola è decisa). Taglia: L (circa 20 file di codice e 15 di test toccati, 5 file nuovi). Una sessione, un branch, un commit.

Oltre ai passi del comando, questa spec chiede:

Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-186, D-187,
D-189, D-190, D-191, D-192, D-195, D-196, D-204, T-92, T-101, T-118, T-129…T-133, C-12,
C-28, C-31 e le regole 1, 9, 13 e 17 di § 7; del documento
doc/evoluzioni/09-revisione-del-modello.md il paragrafo 2.9; nella cartella del giro,
misure-09c.md e misure-09d1.md.

Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 2.2,
§ 2.7, § 2.10), doc/guide/monitor.md, doc/guide/analisi-salvate.md, doc/guide/advisor.md,
doc/guide/portafoglio.md, doc/guide/shell.md, doc/guide/collaudo.md.

Tocca la UI (un badge e una card nuovi su otto superfici): leggi DESIGN.md e PRODUCT.md
prima di disegnare.

Grep di partenza (se uno manca, fermati e dimmelo): readValuation, readLatestValuation,
ReliabilityReason e verdictLabels (09a), SEVERE_FAIL_GATES e cost_of_capital (09b),
RunFacts, samplesSpread e runSamplesLine (09c), marginOfSafety, mosSource e MosFactorCode
(09d1), getSignalStrength, weakSignalLabel, digestPriceRead, formatTickerSummaryForPrompt,
buildTickerSummary, TickerAnalysesInline, priceVsTargetCell, fvRow, VERDICT_BADGE,
scripts/comparison-run.ts.

Ordine: (1) baseline e schermate; (2) reliability e format-estimate coi test e le
mutazioni, una alla volta; (3) readValuation, digestPriceRead, buildTickerSummary; (4) il
badge e la card, coi loro test; (5) le superfici di § 4.5, una per volta, togliendo la
pillola weak signal; (6) il digest, la riga e il prompt dell'Advisor; (7) il pannello live
a run finita e il portafoglio; (8) e2e e schermate, il diff delle immagini guardato; (9)
collaudo § 7; il confronto col comando reliability sugli export
della 09c e della 09d1: nessuna richiesta AI, le cifre in misure-09d2.md nella cartella del
giro, mai nel repo; (10) documenti di § 9 misurati (valutazione.md
sotto 400 righe, CLAUDE.md per sezione); (11) npm run ci:local, per ultimo.

Nella pagina del collaudo l'esito del confronto contro le attese.

Titolo del commit: "feat: verdict reliability beside every verdict, estimates to three figures"

Mai la produzione.
