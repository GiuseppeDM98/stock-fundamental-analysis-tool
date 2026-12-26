# 13a — Righe e leve: patrimonio tangibile, premio extra, cambio dichiarato, RAB

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 12b unita (il contratto è a 5, il golden delle lenti è rigenerato). **La usano**: 13b, 14, 17, 21 (`lib/fx.ts`).

Quattro cure note prima del giro: ciascuna chiude un punto dove oggi il modello sceglie o converte da solo e il codice non può dire niente.

## 1. Il problema oggi

1. **Il patrimonio tangibile non si trova.** La ricerca lo chiede «as the company states it» (`PROFILE_COLLECT.financial`, `lib/ai/research-prompt.ts:138`) e vieta ogni aritmetica (:239-243); due ricerche su due, su una banca e un'assicurazione, non l'hanno trovato (indice § 5, riga 23). Senza `tangibleBookValue` dell'ultimo esercizio `checkBankBook` (`lib/grounding/declared-levers.ts`) non vede il driver e `justified_ptbv` non è mai verde. Nel dataset non c'è una riga per le attività immateriali: `git grep -n "goodwill\|intangibleAssets" lib types components app` trova solo testo di prompt. Per EBITDA e flusso di cassa lo stesso problema è già risolto: li calcola il codice (`deriveMissingEbitda`, `deriveMissingFcf`, `lib/ai/research-to-dataset.ts:187-224`).
2. **Il premio extra lo sceglie ogni valutazione.** `costOfEquity = riskFree + beta × premio + extraPremium`; tasso e beta sono fatti fissi della nota web, il premio una costante, e `extraPremium` «is 0 unless your rationale names the reason» (`lib/ai/deep-value-prompts.ts:200`). L'unico vincolo del codice è `extraPremium >= 0` (`checkCostOfCapital`, `declared-levers.ts:73`). Sulle analisi vere del 2026-12-26 è ciò che sposta di più il valore da un campione all'altro (indice § 8).
3. **Bilancio in una valuta, quotazione in un'altra: converte il modello, a un cambio che nessuno dichiara.** Il prompt della valutazione non dice in che valuta esprimere il valore (`"currency": "<ISO 4217 code, 3 letters>"`, :511); `isPriceComparable` (`lib/grounding/postcheck.ts:1164`) confronta la valuta **dichiarata dal modello** con la quotazione, quindi se il modello risponde nella valuta della quotazione verdetto e distanze escono normalmente. L'unico avviso è una riga del contesto («Do not divide the current price … without first converting them … at a stated FX rate», `lib/grounding/prompt-format.ts:307`). Nel codice non esiste un cambio per le valutazioni: `git grep -n "fxRate\|exchangeRate"` trova solo portafoglio e fotografia serale.
4. **Il driver di un EV/RAB non è confrontato con la RAB del dataset.** `regulatedAssetBase` serve a scegliere il metodo (`lib/grounding/method-rule.ts:91`, `:111`); `checkLever` (`postcheck.ts:991`) tratta solo il premio.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| A1 | Su un finanziario la ricerca raccoglie le attività immateriali e, dove il patrimonio tangibile non è pubblicato, lo calcola il codice con l'avviso `tbv_derived` | `__tests__/research-to-dataset.test.ts`; `__tests__/research-contract.test.ts` |
| A2 | Con quel patrimonio `justified_ptbv` può essere verde su una banca la cui ricerca non lo trova pubblicato | `__tests__/method-gates.test.ts` (o il file che copre `checkJustifiedPtbv`); la corsa col comando sul titolo finanziario fisso |
| A3 | Il premio extra è il quinto fatto della nota web, fra 0 e 3 punti, uguale per tutte le valutazioni e le lenti; un valore dichiarato diverso o sopra 3 è rosso | `__tests__/update-facts.test.ts`, test di `checkFixedInputs` |
| A4 | Con bilancio e quotazione in valute diverse il cambio BCE del giorno è un dato fisso scritto dal server; il risultato dichiara il cambio usato; l'aritmetica del ponte e il passo per azione del DCF lo applicano; uno scarto oltre l'1 % è rosso | `__tests__/fx.test.ts`, `__tests__/grounding-postcheck.test.ts`, `__tests__/deep-value-route.test.ts` |
| A5 | Con le stesse valute non cambia un carattere dei prompt né un controllo | golden: i casi esistenti della valutazione cambiano **solo** nelle righe del premio extra; un caso nuovo per le due valute |
| A6 | Se il cambio non si legge la fase della nota web fallisce prima di chiamare il modello: ritentabile per un guasto, definitiva con una frase sua per una coppia che la BCE non pubblica | route test |
| A7 | Su un EV/RAB il driver dichiarato è confrontato con la RAB dell'anno, quando il dataset ce l'ha | test di `checkLever` |
| A8 | Una quotazione in pence con bilancio in euro o sterline dà un cambio verso i pence (cento volte quello verso la sterlina), e l'analisi salva `GBp` come valuta, quindi ha un verdetto | `__tests__/fx.test.ts`, `__tests__/analyses-store.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-231 (premio extra dalla nota web, tetto 3), D-232 (patrimonio tangibile calcolato; riga nuova), D-233 (cambio dato dal codice e dichiarato; D-25 resta per i confronti prezzo↔valore).
- **Adottate, ribaltabili**: T-223 (`extraPremium` quinto fatto), T-224 (`intangibleAssets`, `tbv_derived`), T-225 **precisata qui**: se il cambio non si legge per un guasto la fase fallisce e si ritenta; non è un esito «non so valutarla» (un guasto di rete non è un giudizio sul titolo).
- **Adottate qui**:
  - Il premio extra ha una **griglia**: 0, più 1 punto per ciascuna di tre condizioni (società piccola; dipendenza da un solo attivo, cliente o concessione; attività in gran parte in un Paese il cui rischio il titolo di Stato del Paese di quotazione non prezza). La nota dice quali valgono.
  - Il patrimonio tangibile si calcola **solo nella ricerca** (come EBITDA e flusso di cassa): un dataset incollato porta ciò che la tabella dice.
  - Il contratto passa da 5 a **6**: premio extra fisso e cambio dichiarato si giudicano dal 6 in su.
  - `lib/fx.ts` nasce qui, piccolo; la 21 lo allarga per i lotti (C-38).
  - Restano «non calcolabili per valute diverse», come oggi: la copertura del dividendo, la distanza del debito netto, il multiplo implicito dal mercato. Convertirli è un lavoro a sé e non cambia un numero della valutazione. Il rendimento implicito invece si calcola: confronta dividendi e prezzo, che dopo questa spec sono nella stessa valuta.
  - Una coppia di valute che la BCE non pubblica **non è un guasto**: la corsa non parte, con una frase sua, e non si ritenta.

## 4. La soluzione

### 4.1 Patrimonio tangibile calcolato

- `types/grounding.ts` `FiscalYearFinancials`: `intangibleAssets: number | null; // goodwill plus other intangibles, the balance-sheet lines` dopo `tangibleBookValue`.
- `lib/grounding/schema.ts` `financialsRowSchema`: `intangibleAssets: nullableNumber.default(null)`.
- `types/dataset.ts`: `STATEMENT_FIELD_KIND.intangibleAssets = "balance"`; `PROFILE_FIELDS` la aggiunge (i suoi `null` non entrano nel prompt). `lib/datasets/merge-sources.ts` `MONETARY_FINANCIAL_FIELDS` la aggiunge.
- `lib/ai/research-schema.ts` (riga `financials`), `lib/ai/grounding-extract-schema.ts` (stato patrimoniale e `fullFinancialsRowSchema`), `FINANCIALS_EXAMPLE` (`research-prompt.ts:45-76`): la chiave nuova, a `null` nell'esempio.
- `PROFILE_COLLECT.financial` (`research-prompt.ts:138-139`), al posto della riga su `tangibleBookValue`:

```
- intangibleAssets: goodwill plus other intangible assets, the balance-sheet lines (attività
  immateriali, avviamento compreso), in the dataset's unit; when the balance sheet shows them as
  two lines, add them: with the full-year DPS, the only sums you may do;
- tangibleBookValue: ONLY when the company states it (tangible book value, tangible equity);
  null otherwise: the server computes totalEquity − intangibleAssets;
```

- `lib/ai/grounding-extract-prompt.ts:58`: accanto a `tangibleBookValue`, «intangibleAssets (goodwill plus other intangibles) when the balance sheet states them».
- `lib/ai/research-to-dataset.ts`:

```ts
function deriveMissingTangibleBook(rows: FiscalYearFinancials[]): ReconciliationWarning[] {
  const years: number[] = [];
  for (const row of rows) {
    if (row.tangibleBookValue != null || row.totalEquity == null || row.intangibleAssets == null) continue;
    row.tangibleBookValue = roundSum(row.totalEquity, -Math.abs(row.intangibleAssets));
    years.push(row.fiscalYear);
  }
  return years.length === 0 ? [] : [{ code: "tbv_derived", severity: "info", fiscalYear: null, detail: years.join(", ") }];
}
```

  chiamata in `researchToDataset` (:237) **solo** con `profile === "financial"`: `const derived = profile === "financial" ? deriveMissingTangibleBook(financials) : [...deriveMissingEbitda(financials), ...deriveMissingFcf(financials)];`
- `lib/datasets/parse.ts` `DATASET_WARNING_CODES` guadagna `"tbv_derived"` (prima di ogni scrittura: un codice fuori lista fa leggere `null` l'intero dataset); `lib/grounding/reconcile.ts` l'unione dei codici; `secondaryWarningsKept` (`merge-sources.ts`) lo tiene per gli anni in cui la riga unita ha un `tangibleBookValue` che l'incolla non aveva: il campo è fra quelli riempiti uno per uno (`FILLED_FIELDS`, :154-156), quindi arriva dal web anche quando lo stato patrimoniale è dell'incolla; la regola è quella di `shares_from_quote` (`isCountKept`), non quella di `ebitda_derived`. Il divieto di aritmetica del prompt (`research-prompt.ts:239-243`) guadagna la seconda eccezione nella sua frase finale: «The exceptions are the full-year ordinary DPS as interim + final, and goodwill plus other intangibles when they are two lines.»
- Testi: `WARNING_KEY` (`components/report/grounding-preview.tsx:38`) e il dizionario, una frase come quella di `ebitda_derived`, senza segnaposto («Tangible book value computed as equity minus intangibles» / «Patrimonio tangibile calcolato come patrimonio netto meno attività immateriali»): gli anni li aggiungono da sole le superfici, dal `detail`; `components/report/dataset-tables.tsx`: la riga «Intangible assets» / «Attività immateriali» fra le righe per profilo.

### 4.2 Il premio extra, quinto fatto

- `lib/ai/valuation-constants.ts`: `export const EXTRA_PREMIUM_MAX_PP = 3; export const VALUATION_CONTRACT = 6;` (e il commento dei contratti: «6 = the extra premium is a fixed input, and a valuation in another currency than its statements declares the rate»).
- `lib/report/update-facts.ts`: `UpdateFacts.extraPremium: (UpdateFact & { reason: string | null }) | null`; `FACT_KEYS` la aggiunge; in `parseUpdateFacts`: valido solo se è un intero fra 0 e `EXTRA_PREMIUM_MAX_PP` (la griglia dà 0, 1, 2 o 3), altrimenti `null`; `reason` tagliata a 160 caratteri. `NO_FACTS` (`lib/grounding/postcheck.ts`, la costante usata per le lenti senza fatti) guadagna `extraPremium: null` e `fx: null`. In `formatUpdateFactsForPrompt`, dopo la riga del premio di mercato:

```ts
facts?.extraPremium
  ? `- Extra premium on the cost of equity: ${facts.extraPremium.value} percentage points — ${facts.extraPremium.reason ?? "no reason given"}. You do not choose it.`
  : "- Extra premium on the cost of equity: 0 — the research step gave none, or one outside 0–3. You do not choose it.",
```

- `lib/ai/deep-value-prompts.ts`, prompt della nota web: al punto 3 (:364) si aggiunge la frase

```
Also the extra premium on the cost of equity, between 0 and ${EXTRA_PREMIUM_MAX_PP} percentage points: 0, plus 1 point for each of these that holds, and say which in one phrase: the company is small (a market value under 300 million of the trading currency's major unit: pounds, not pence); it depends on a single asset, customer or concession; most of its business is in a country whose risk the bond of the listing country does not price.
```

  e nel blocco dei fatti (:376-385) «the five facts» e la riga `"extraPremium": { "value": <0, 1, 2 or 3>, "reason": "<which of the three conditions hold — none: \"none\">", "asOf": null, "source": null } | null`.
- Blocco «Cost of capital — fixed inputs» (:198-206): la riga su `extraPremium` diventa «costOfEquity = riskFree + beta × equityRiskPremium + extraPremium. extraPremium is the FIXED INPUTS value: you do not choose it, and it is never negative.»; nell'esempio JSON (:240) `"extraPremium": <pp — the FIXED INPUTS value>`.
- `checkFixedInputs` (`declared-levers.ts:129`) cambia firma: `checkFixedInputs(c, facts, baseBridge, contract, latestShares?, currencies?: { dataset: string | null; result: string; fx: { rate: number } | undefined })`. Dal contratto 6: `compare("extra premium", c.extraPremium, facts.extraPremium?.value ?? 0, 0.01)`, e rosso comunque se `c.extraPremium > EXTRA_PREMIUM_MAX_PP`. Un fatto assente o fuori griglia vale 0 e la riga lo dice: «extra premium not found or out of range: 0 used» (T-223); qui non c'è un «non trovato» che lascia libero il modello.
- `marketCapOf` (dalla 10 in `lib/report/valuation-close.ts`) divide la capitalizzazione per `majorOf(ctx.currency).perMajor`: in pence la soglia `SMALL_CAP` di 300 milioni varrebbe 3 milioni di sterline.
- `lib/grounding/prompt-format.ts:424` (il testo di riparazione): «The premium, the extra premium, a risk-free rate FIXED INPUTS gives and the shares … are never yours to choose.»
- `components/report/web-update-card.tsx`: la riga del quinto fatto, col motivo.

### 4.3 Il cambio dichiarato

**`lib/fx.ts`** (puro più una funzione di rete; nessun `server-only`, così lo script del comando lo importa):

```ts
export type FxFact = { from: string; to: string; rate: number; date: string; source: "ECB" };

const MINOR_UNITS: Record<string, { major: string; perMajor: number }> = {
  GBp: { major: "GBP", perMajor: 100 }, GBX: { major: "GBP", perMajor: 100 },
  ZAc: { major: "ZAR", perMajor: 100 }, ILA: { major: "ILS", perMajor: 100 },
};

/** The major currency a code is quoted in and how many of the code make one of it (GBp: GBP, 100). */
export function majorOf(code: string): { major: string; perMajor: number } {
  return MINOR_UNITS[code] ?? { major: code.toUpperCase(), perMajor: 1 };
}

/** Units of `to` for one unit of `from`, from the two ECB rates against the euro. Pure. */
export function crossRate(fromPerEur: number, toPerEur: number, from: string, to: string): number {
  return (toPerEur / fromPerEur) * (majorOf(to).perMajor / majorOf(from).perMajor);
}

export type FxResult = { kind: "ok"; fact: FxFact } | { kind: "unsupported" } | { kind: "error" };

/** The ECB reference rate on a day (the last fixing before it on a weekend). `unsupported`: the
 *  service answers and has no such currency; `error`: it could not be reached. */
export async function fetchFx(from: string, to: string, dateIso: string | "latest", fetcher: typeof fetch = fetch): Promise<FxResult>;
```

`fetchFx` chiede `https://api.frankfurter.dev/v1/<data|latest>?base=EUR&symbols=<from maggiore>,<to maggiore>` (lo stesso servizio che net-worth-tracker usa per le operazioni; l'euro vale 1 senza chiederlo), timeout 10 s, un secondo tentativo; una risposta che arriva senza una delle due valute è `unsupported`, tutto il resto `error`; `date` è quella che la risposta dichiara.

**Dove nasce.** In `runUpdatePhase` (`lib/ai/deep-value-phases.ts:166`), **prima della chiamata al modello** (un cambio che manca non deve costare una nota web): se `stored.dataset.meta.reportingCurrency` e la valuta della quotazione sono note e `!sameCurrency(...)`, `const fx = await fetchFx(reportingCurrency, quoteCurrency, "latest")`. `error` → `failPhase(ctx, ch, <frase>, true)` («The exchange rate could not be read. Retry.» / «Il cambio non si è potuto leggere. Riprova.»); `unsupported` → `failPhase(ctx, ch, <frase>, false)` («The statements are in {from} and the share trades in {to}: no reference rate is published for this pair, so the app cannot value it.» / «Il bilancio è in {from} e l'azione quota in {to}: per questa coppia non c'è un cambio di riferimento, quindi l'app non la valuta.»); entrambe le frasi sono nuove in `lib/ai/error-status.ts`. Arrivata la nota, il server scrive sempre il blocco dei fatti con `withFxFact(notesMd, fx | null)` (nuova, in `update-facts.ts`): con un cambio riscrive l'ultimo fence aggiungendo la chiave `"fx"` (o ne aggiunge uno con la sola `fx` se il modello non ne ha scritto); con `null` (una valuta sola, o valuta del bilancio ignota) **toglie** una chiave `fx` che il modello avesse scritto. In ogni caso il cambio è del server, mai del modello. Un blocco che contiene la sola `fx` conta come «nessun blocco del modello»: `checkFixedInputs` resta rosso con «no facts block in the web update» quando nessuna delle cinque chiavi del modello (`riskFree`, `beta`, `netDebt`, `sharesOutstanding`, `extraPremium`) è presente. `FACT_KEYS` guadagna `"fx"`; `UpdateFacts.fx: FxFact | null`. Nel comando (C-35) la stessa cosa la fa `chiudi update`.

**Che cosa legge il modello.** `formatUpdateFactsForPrompt` aggiunge, solo quando `facts.fx` c'è:

```
- Exchange rate: 1 ${fx.from} = ${fx.rate} ${fx.to} (ECB, ${fx.date}). The statements are in ${fx.from}, the share trades in ${fx.to}.
```

e il system della valutazione e delle lenti guadagna, **solo in quel caso**, il blocco:

```
## Two currencies
The dataset is in ${from}; the share is quoted in ${to}. Keep every monetary figure of a bridge (driverValue, netDebt, minorities, excessCapital) and every DCF flow in ${from}, in the dataset's unit. "normalizedNetIncome" is in ${from} too. Convert only the last step: a scenario's intrinsicValue, its bridge's intrinsicPerShare, the cross-check's intrinsicPerShare, the sensitivity table, and in the dividend block "lastDps", every dividend and every "cover", are per share in ${to}, at the FIXED INPUTS exchange rate and no other. "currency" is ${to}. Declare the rate you applied in "fx".
```

con, nell'esempio JSON, `"fx": { "from": "${from}", "to": "${to}", "rate": <the FIXED INPUTS rate> },`. `buildValuationSystemPrompt` e `buildAnalystSystemPrompt` ricevono `fx: FxFact | null` da `valuationRequest` / `LensContext` (C-35). La riga di `prompt-format.ts:307` sta nel blocco del dataset, che arriva anche al report (che non riceve FIXED INPUTS): `GroundingPromptContext` guadagna `fx?: FxFact | null` e la riga stampa il cambio stesso quando c'è («…convert them to the quote currency at 1 ${from} = ${rate} ${to} (ECB, ${date}), and at no other rate»), e resta com'è oggi quando non c'è.

**Che cosa rifà il codice.** `components/report/types.ts`: `DeepValueResult.fx?: { from: string; to: string; rate: number }`; il sanitizer (`parse-deep-value-json.ts`) lo conserva se `rate` è finito e positivo. Una funzione sola dice per quanto moltiplicare un valore per azione ricavato dal ponte:

```ts
/** What turns a per-share amount in the dataset's currency into the result's: the declared rate, or 1. */
export const perShareRate = (result: { fx?: { rate: number } }): number => result.fx?.rate ?? 1;
```

usata **in ogni punto che mescola un valore per azione e le cifre del ponte**: `checkOneScenario` (`postcheck.ts:306`: `recomputedIntrinsic = (…) / bridge.shares * rate`) e l'aritmetica del ponte di controllo (:556-559); `impliedMultiple` (:316) e l'`equityValue` di `checkCrossCheckBridge` (:565-568), dove il valore per azione si divide per `rate` prima di moltiplicarlo per le azioni; `driverIsTheEv` (:275-279, e con lui `isEvOnEbitda`), stessa divisione: senza, in pence un DCF la cui etichetta nomina l'EBITDA non verrebbe più riconosciuto come «driver = EV»; `bridgePerShare` (`declared-levers.ts:371`); `solveLevers` (12a: `needed` si calcola su `target / rate`, e la sua guardia sul ponte che non ridà il valore base confronta con `base / rate`). `checkDcfRecompute` guadagna un ultimo parametro `rate = 1`: il ramo `sameCurrencies = false` **resta** (valute diverse o ignote senza `fx`: «per share not checked», come oggi, anche su un'analisi salvata prima del contratto 6) e il passo per azione si calcola, con `rate`, solo quando `result.fx` c'è. `isDriverComparable` (`postcheck.ts:1094`) diventa vero anche con due valute quando `result.fx` c'è: per regola il driver è nella valuta del dataset.

`checkFixedInputs`, dal contratto 6, con `currencies.dataset` e `currencies.result` note e diverse: `fx` non dichiarato → rosso («no exchange rate declared»); fatto assente → rosso («no exchange rate in the web update»); `|dichiarato − fatto| / fatto > 0.01` → rosso; altrimenti la parte «fx 0.9123 vs 0.9123 (ECB, 2026-12-24)». Con le stesse valute un `fx` dichiarato è rosso («an exchange rate declared on one currency»).

**La colonna della valuta.** `finishValuationPhase` (`lib/analyses-store.ts:250`) salva `currency` solo se passa `/^[A-Z]{3}$/`: un'analisi in `GBp` l'avrebbe nulla, e `readValuation`, che legge la colonna, non le darebbe mai un verdetto. La condizione diventa `/^[A-Z]{3}$/.test(c) || majorOf(c).perMajor !== 1` (`c` = `result.currency`): un'unità minore nota si salva com'è. Il commento sopra la funzione (:235) lo dice.

**A schermo.** `web-update-card.tsx`: la riga del cambio. `components/report/recap-table.tsx`: sotto la tabella, quando `result.fx` c'è, `t("recapConvertedAt")` («Per-share values converted at 1 {from} = {rate} {to} (ECB)» / «Valori per azione convertiti a 1 {from} = {rate} {to} (BCE)»).

### 4.4 Il driver di un EV/RAB contro la RAB

In `checkLever` (`postcheck.ts:991`), quando `isRab` e il contratto è ≥ 6, dopo `checkLeverBasis` (che sul premio EV/RAB, senza storia nel dataset, dà quasi sempre «non ricalcolabile»). Come si compongono i due esiti:

| Caso | Stato di `lever_basis` | Dettaglio accodato |
|---|---|---|
| La riga del dataset con `fiscalYear === bridge.driverYear` ha la RAB e `rel(bridge.driverValue, rab) > DRIVER_TOLERANCE` (0,03) | `fail`, qualunque fosse l'esito della base | «driver {a} vs regulated asset base {b} ({anno})» |
| Stessa riga, driver entro il 3 % | quello della base, invariato | lo stesso confronto |
| `driverYear` dopo l'ultimo esercizio | quello della base | «driver {a} for {anno}; last published asset base {b} ({anno})»: mostrato, non giudicato |
| Nessuna RAB nel dataset per quell'anno né dopo | `unavailable` con `missingData` (C-36), salvo che la base sia già `fail` | «no regulated asset base in the dataset» |

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: il cambio è quello del giorno della corsa, letto dal codice; il premio extra lo decide la nota web sui fatti della società; nessuno dei due legge una posizione o un'analisi precedente.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: il patrimonio tangibile non lo calcola il modello (resta il divieto di aritmetica del prompt della ricerca); il cambio lo scrive il server nel blocco dei fatti e il modello dichiara solo quello che ha applicato; il premio extra dichiarato si confronta col fatto.
- **Valute** (regola 13). Qui vuol dire che: `sameCurrency` resta l'unica porta dei confronti prezzo↔valore; il verdetto si calcola perché il risultato è nella valuta della quotazione, non perché il codice converte un prezzo. I tre controlli elencati in § 3 restano «currency mismatch».
- **`DATASET_WARNING_CODES` prima della scrittura**: un `tbv_derived` salvato con la lista vecchia rende illeggibile il dataset intero.
- **Nessun campo nuovo senza decisione** (regola 21): `intangibleAssets` (D-232), `extraPremium` nei fatti (D-231), `fx` nel risultato e nei fatti (D-233). Niente altro.
- **Il golden**: cambiano la nota web (un caso), le valutazioni e le lenti nelle sole righe del premio extra; nasce un caso «due valute». Ogni altra differenza è un errore.
- **Sotto i 240 s**: la nota web fa una chiamata di rete in più, con timeout di 10 s; nessuna richiesta al modello cambia di durata in modo misurabile.
- **Il patrimonio netto è «attribuibile alla capogruppo», le immateriali sono consolidate**: su un gruppo con molte minoranze il patrimonio tangibile calcolato è un po' più basso del vero. Limite dichiarato nella guida.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/research-to-dataset.test.ts` | finanziario con patrimonio 1.000 e immateriali 200 → 800 e `tbv_derived`; patrimonio tangibile pubblicato → intatto; profilo operativo → nessun calcolo | calcolarlo per ogni profilo |
| Contratto | `__tests__/research-contract.test.ts`, `__tests__/grounding-extract-contract.test.ts` | esempio e schema con la chiave nuova | — |
| Puro | `__tests__/update-facts.test.ts` | `extraPremium` 2 valido, 3,5 → `null`, negativo → `null`; `withFxFact` aggiunge la chiave all'ultimo fence, sostituisce quella del modello, crea il fence se manca; `stripUpdateFacts` toglie anche quello | accettare un `fx` scritto dal modello |
| Puro | `__tests__/fx.test.ts` | `crossRate` USD→EUR; EUR→GBp è cento volte EUR→GBP; `majorOf("ZAc")`; `fetchFx` con una risposta finta (`ok`), con errore di rete (`error`), con una valuta che il servizio non ha (`unsupported`) | dimenticare `perMajor` |
| Puro | `__tests__/grounding-postcheck.test.ts` e il file di `declared-levers` | ponte in USD con `fx.rate` 0,9: l'aritmetica torna sul valore in EUR; `fixed_inputs` rosso a 0,92 contro 0,90; rosso senza `fx` con due valute; rosso con `fx` su una valuta sola; premio extra 2 contro un fatto 1 rosso; 4 rosso; contratto 5 non giudicato; EV/RAB col driver al 5 % dalla RAB rosso | applicare `rate` anche al driver; togliere il ramo `sameCurrencies` |
| Puro | gli stessi file | `driverIsTheEv` e il multiplo implicito del controllo con cambio 0,9 e con cambio 100 (pence); un'analisi a due valute col contratto 5 e senza `fx` resta «per share not checked»; un blocco dei fatti con la sola `fx` lascia `fixed_inputs` rosso; un `fx` del modello su una valuta sola sparisce; `extraPremium` 2,4 → non valido, e la riga dice «0 used»; la tabella dei quattro casi dell'EV/RAB; `marketCapOf` in pence | dimenticare `driverIsTheEv` |
| Puro | `__tests__/datasets-parse.test.ts`, `__tests__/merge-datasets.test.ts` | un dataset salvato con `tbv_derived` si rilegge; bilancio incollato più patrimonio tangibile calcolato dal web: l'avviso resta | codice fuori lista; regola di `ebitda_derived` |
| Route | `__tests__/deep-value-route.test.ts` | fase `update` con due valute: cambio non leggibile → errore ritentabile; coppia non pubblicata → errore non ritentabile con la sua frase; in entrambi i casi **nessuna chiamata al modello** | leggere il cambio dopo la nota |
| Store | `__tests__/analyses-store.test.ts` | `finishValuationPhase` salva `GBp` e `ZAc` come sono; `sterline` ed `EUR (euro)` diventano `null` | tornare alla sola espressione `/^[A-Z]{3}$/` |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | i cambi dichiarati in § 5 e il caso nuovo | — |
| e2e | `e2e/pages.spec.ts` | la pagina della banca del seed mostra la riga «Attività immateriali» (il seed guadagna il campo) | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie della pagina dell'analisi della banca del seed e della scheda dell'aggiornamento web, a 1280 e 390.
- **Col comando, senza spesa** (regola 18): `/deep-value ENI.MI CE.MI` **con la ricerca rifatta** sul titolo finanziario (la riga nuova nasce lì). Attesi: sul finanziario `intangibleAssets` presente, `tangibleBookValue` pubblicato o `tbv_derived`, `justified_ptbv` non più «driver non visibile»; su entrambi il premio extra uguale nei cinque campioni e nelle lenti. La pagina del collaudo riporta lo scarto dei cinque campioni prima e dopo (misura).
- **Due valute, col comando**: un titolo del giro col bilancio in dollari e la quotazione in euro (TEN.MI, lotto 3 di D-240, anticipato qui come prova): `fx` nei fatti, dichiarato dai campioni, `fixed_inputs` che lo confronta, aritmetica del ponte verde. Atteso: verdetto presente e riga «convertiti a…» sotto la tabella.
- **Dopo**: le stesse pagine; in più la riga del quinto fatto nella scheda dell'aggiornamento web.
- **Impatto su chi usa l'app**: una banca può passare da «controllo non calcolabile» a verde; un titolo col bilancio in altra valuta dice a che cambio è stato convertito.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL (le righe vivono in `dataJson`, i fatti in `updateNotesMd`, `fx` in `resultJson`).

## 9. Documentazione

- `doc/guide/dataset.md`: § 5.3 la riga nuova e `tbv_derived` (via la frase «the tangible book on neither of the two financial companies»); § 5.1 `fixed_inputs` (premio extra, cambio), `lever_basis` (RAB), `justified_ptbv`.
- `doc/guide/valutazione.md`: § 1.2 i cinque fatti; § 6.1 il premio extra come dato fisso; § 2.7 le due valute. Controllare il tetto delle 400 righe.
- `doc/guide/yahoo.md`: niente. `SETUP.md`: il servizio dei cambi fra i servizi esterni, senza chiave.
- `CLAUDE.md § Not yet present`: si toglie «The driver of an EV/RAB valuation is not checked…» (D-224); «Last Updated».
- `AGENTS.md`: `lib/fx.ts` nella riga `shared`; saldo zero.
- Indice: C-38 nasce qui con questi nomi; la domanda del patrimonio tangibile e quella del premio extra di § 8 sono chiuse nel codice.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Attivi ponderati, crediti deteriorati, commissioni, margine assicurativo, obiettivo di capitale; il capitale in eccesso rifatto | 13b |
| Il cambio sui lotti del portafoglio, la route `/api/fx/rate` | 21 (usa `lib/fx.ts`) |
| Il prezzo in pence scritto «350 GBp» (fino ad allora `Intl` legge `GBp` come sterline) | 21 |
| Copertura del dividendo, debito netto e multiplo implicito con due valute | restano «non calcolabili per valute diverse»: limite scritto in `dataset.md` § 5.1 |
| Il patrimonio tangibile calcolato su un dataset incollato | chiuso per scelta (§ 3): un incolla porta ciò che la tabella dice |

---

`/implementa doc/evoluzioni/13a-righe-e-leve.md` · Opus 5.6 · medium · L · una riga nuova del dataset, due fatti nuovi nella nota web, un campo nuovo nel risultato e il contratto da 5 a 6.
