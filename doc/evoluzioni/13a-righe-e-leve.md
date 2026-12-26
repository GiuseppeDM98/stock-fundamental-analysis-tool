# 13a — Righe e leve: patrimonio tangibile, premio extra, cambio dichiarato, RAB

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 27 rilievi, 1 decisione.
> **Dipende da**: 12b unita (il contratto è a 5, il golden delle lenti è rigenerato). **La usano**: 13b, 14, 17, 19c (`DeepValueResult.fx`), 20 (`DeepValueResult.fx`), 21 (`lib/fx.ts`, `QuoteResponse.currencyAssumed`), 23a, 23b e 23d (`QuoteResponse.currencyAssumed`), 08b2 (`majorOf` nella frase del righello).

Quattro cure note prima del giro: ciascuna chiude un punto dove oggi il modello sceglie o converte da solo e il codice non può dire niente.

## 1. Il problema oggi

1. **Il patrimonio tangibile non si trova.** La ricerca lo chiede «as the company states it» (`PROFILE_COLLECT.financial`, `lib/ai/research-prompt.ts:138`) e vieta ogni aritmetica (:239-243); due ricerche su due, su una banca e un'assicurazione, non l'hanno trovato (indice § 5, riga 23). Senza `tangibleBookValue` dell'ultimo esercizio `checkBankBook` (`lib/grounding/declared-levers.ts`) non vede il driver e `justified_ptbv` non è mai verde. Nel dataset non c'è una riga per le attività immateriali: `git grep -n "goodwill\|intangibleAssets" lib types components app` trova solo testo di prompt. Per EBITDA e flusso di cassa lo stesso problema è già risolto: li calcola il codice (`deriveMissingEbitda`, `deriveMissingFcf`, `lib/ai/research-to-dataset.ts:192-224`).
2. **Il premio extra lo sceglie ogni valutazione.** `costOfEquity = riskFree + beta × premio + extraPremium`; tasso e beta sono fatti fissi della nota web, il premio una costante, e `extraPremium` «is 0 unless your rationale names the reason» (`lib/ai/deep-value-prompts.ts:200`). L'unico vincolo del codice è `extraPremium >= 0` (`checkCostOfCapital`, `declared-levers.ts:73`). Sulle analisi vere del 2026-12-26 è ciò che sposta di più il valore da un campione all'altro (indice § 8). Fra i motivi che il prompt ammette c'è la dimensione («size»), che il margine di sicurezza conta già: sotto i 300 milioni il codice aggiunge 5 punti (`small_cap`, `lib/report/margin-of-safety.ts:69`), quindi la stessa società piccola può pagare due volte.
3. **Bilancio in una valuta, quotazione in un'altra: converte il modello, a un cambio che nessuno dichiara.** Il prompt della valutazione non dice in che valuta esprimere il valore (`"currency": "<ISO 4217 code, 3 letters>"`, :511); `isPriceComparable` (`lib/grounding/postcheck.ts:1164`) confronta la valuta **dichiarata dal modello** con la quotazione, quindi se il modello risponde nella valuta della quotazione verdetto e distanze escono normalmente. L'unico avviso è una riga del contesto («Do not divide the current price … without first converting them … at a stated FX rate», `lib/grounding/prompt-format.ts:307`). Nel codice non esiste un cambio per le valutazioni: `git grep -n "fxRate\|exchangeRate"` trova solo portafoglio e fotografia serale.
4. **Il driver di un EV/RAB non è confrontato con la RAB del dataset.** `regulatedAssetBase` serve a scegliere il metodo (`lib/grounding/method-rule.ts:91`, `:111`); `checkLever` (`postcheck.ts:991`) tratta solo il premio.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| A1 | Su un finanziario la ricerca raccoglie le attività immateriali e, dove il patrimonio tangibile non è pubblicato, lo calcola il codice con l'avviso `tbv_derived` | `__tests__/research-to-dataset.test.ts`; `__tests__/research-contract.test.ts` |
| A2 | Con quel patrimonio `justified_ptbv` può essere verde su una banca la cui ricerca non lo trova pubblicato | `__tests__/gates-by-profile.test.ts`: con `rote` pubblicato e patrimonio tangibile 800 calcolato da `researchToDataset` (1.000 − 200), driver 800 → verde; senza storia del RoTE resta «non calcolabile» (`declared-levers.ts:352`); la corsa col comando sul titolo finanziario fisso |
| A3 | Il premio extra è il quinto fatto della nota web, 0, 1 o 2 punti, uguale per tutte le valutazioni e le lenti; un valore dichiarato diverso, o sopra il tetto di 3, è rosso. La dimensione della società non è fra le sue condizioni: pesa una volta sola, nel margine di sicurezza | `__tests__/update-facts.test.ts`, `__tests__/declared-levers.test.ts` (`checkFixedInputs`), `__tests__/deep-value-prompts-contract.test.ts` (le due condizioni, nessuna sulla dimensione) |
| A4 | Con bilancio e quotazione in valute diverse il cambio BCE del giorno è un dato fisso scritto dal server; il risultato dichiara il cambio usato ed è nella valuta della quotazione; l'aritmetica del ponte, il passo per azione del DCF e le leve della scheda «Che cosa bisogna credere» lo applicano; uno scarto oltre l'1 % o una valuta diversa da quella del fatto è rosso | `__tests__/fx.test.ts`, `__tests__/declared-levers.test.ts`, `__tests__/grounding-postcheck.test.ts`, `__tests__/implied-belief.test.ts`, `__tests__/deep-value-route.test.ts`, `__tests__/deep-value-cli.test.ts` |
| A5 | Con le stesse valute non cambia un carattere dei prompt né un controllo | golden: i casi esistenti della valutazione cambiano **solo** nelle righe del premio extra; un caso nuovo per le due valute |
| A6 | Se il cambio non si legge la fase della nota web fallisce prima di chiamare il modello: ritentabile per un guasto, non ritentabile dal pannello, con una frase sua, per una coppia che la BCE non pubblica; nel comando si ferma `prompt … update` | `__tests__/deep-value-route.test.ts`, `__tests__/deep-value-cli.test.ts` |
| A7 | Su un EV/RAB il driver dichiarato è confrontato con la RAB dell'anno, quando il dataset ce l'ha | `__tests__/grounding-postcheck.test.ts` (`checkLever`) |
| A8 | Una quotazione in pence con bilancio in euro o sterline dà un cambio verso i pence (cento volte quello verso la sterlina; dalla sterlina è 100 per definizione, senza leggere la rete), e l'analisi salva `GBp` come valuta, quindi ha un verdetto | `__tests__/fx.test.ts`, `__tests__/analyses-store.test.ts` |
| A9 | Con bilancio e azione in due valute la scheda dei dividendi non disegna lo storico e la previsione sullo stesso asse e nomina le due valute | `__tests__/dividend-outlook.test.tsx` |

## 3. Decisioni

- **Dell'owner**: D-231 (premio extra dalla nota web, tetto 3), D-232 (patrimonio tangibile calcolato; riga nuova), D-233 (cambio dato dal codice e dichiarato; D-25 resta per i confronti prezzo↔valore). Del 2026-12-26: D-301 («società piccola» esce dal premio extra: la dimensione pesa una volta sola, nel margine di sicurezza, dove la calcola il codice; il premio va da 0 a 2 e il tetto di 3 punti resta nel codice; precisa D-231).
- **Adottate, ribaltabili**: T-223 (`extraPremium` quinto fatto; i valori validi sono 0, 1 e 2, per D-301), T-224 (`intangibleAssets`, `tbv_derived`), T-225 **precisata qui**: se il cambio non si legge per un guasto la fase fallisce e si ritenta; non è un esito «non so valutarla» (un guasto di rete non è un giudizio sul titolo).
- **Adottate qui**:
  - Il premio extra ha una **griglia**: 0, più 1 punto per ciascuna di due condizioni (dipendenza da un solo attivo, cliente o concessione; attività in gran parte in un Paese il cui rischio il titolo di Stato del Paese di quotazione non prezza). La nota dice quali valgono. È il solo valore a giudizio del blocco: 0 quando nessuna vale, mai `null`, senza fonte.
  - (2026-12-26) Un fatto di 3 è fuori griglia, quindi vale 0 come ogni valore non valido (T-223), anche se sta sotto il tetto: il tetto di 3 si applica al premio che la valutazione o la lente dichiara, con una frase sua nel controllo.
  - (2026-12-26) Del servizio dei cambi solo un 404 o un 422 vuol dire «codice non pubblicato»; ogni altro stato è un guasto ritentabile. Sbagliare in quel verso costa un «Riprova» in più, senza spesa.
  - Il patrimonio tangibile si calcola **solo nella ricerca** (come EBITDA e flusso di cassa): un dataset incollato porta ciò che la tabella dice.
  - Il contratto passa da 5 a **6**: premio extra fisso e cambio dichiarato si giudicano dal 6 in su.
  - `lib/fx.ts` nasce qui, piccolo; la 21 lo allarga per i lotti (C-38).
  - Restano «non calcolabili per valute diverse», come oggi: la copertura del dividendo, la distanza del debito netto, il multiplo implicito dal mercato. Convertirli è un lavoro a sé e non cambia un numero della valutazione. Il rendimento implicito invece si calcola: confronta dividendi e prezzo, che dopo questa spec sono nella stessa valuta.
  - Una coppia di valute che la BCE non pubblica **non è un guasto**: la fase della nota web si ferma prima della chiamata al modello, con una frase sua, e il pannello non offre «Riprova». Dalla lista «Riprova» resta, come per ogni corsa fallita (`canRetry`): rilegge il cambio e si ferma di nuovo con la stessa frase, senza spesa.

## 4. La soluzione

### 4.1 Patrimonio tangibile calcolato

- `types/grounding.ts` `FiscalYearFinancials`: `intangibleAssets: number | null; // goodwill plus other intangibles, the balance-sheet lines` dopo `tangibleBookValue`.
- `lib/grounding/schema.ts` `financialsRowSchema`: `intangibleAssets: nullableNumber.default(null)`.
- `types/dataset.ts`: `STATEMENT_FIELD_KIND.intangibleAssets = "balance"`; `PROFILE_FIELDS` la aggiunge (i suoi `null` non entrano nel prompt). `lib/datasets/merge-sources.ts` `MONETARY_FINANCIAL_FIELDS` la aggiunge.
- `lib/ai/research-schema.ts` (riga `financials`), `lib/ai/grounding-extract-schema.ts` (stato patrimoniale e `fullFinancialsRowSchema`), `FINANCIALS_EXAMPLE` (`research-prompt.ts:45-76`): la chiave nuova, a `null` nell'esempio. `app/api/ai/grounding/extract/route.ts` (`toFullFinancialsRow`) guadagna `intangibleAssets`.
- `FINANCIAL_ROWS` (`lib/grounding/method-rule.ts`) **non cambia**: le sole attività immateriali non bastano a dire che le righe del profilo ci sono.
- Le righe scritte a mano nei test che guadagnano la chiave a `null`: `__tests__/grounding-test-helpers.ts`, `__tests__/fixtures/dataset-fenicottero.ts` (`NO_PROFILE_ROWS`), `__tests__/research-parts.test.ts`, `__tests__/grounding-extract-route.test.ts` (la riga di stato patrimoniale). `__tests__/fixtures/dataset-airone.ts` resta senza il campo: un valore lì cambierebbe il golden della banca; il valore va solo nel seed e2e.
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

  chiamata in `researchToDataset` (:242) **solo** con `profile === "financial"`: `const derived = profile === "financial" ? deriveMissingTangibleBook(financials) : [...deriveMissingEbitda(financials), ...deriveMissingFcf(financials)];`
- **Un patrimonio tangibile calcolato può essere negativo** (immateriali sopra il patrimonio netto): il dataset lo tiene e lo mostra com'è. In `checkBankBook` (`declared-levers.ts:312`) la condizione del ramo diventa `row?.tangibleBookValue != null && row.tangibleBookValue > 0`; un valore non positivo cade nel ramo del patrimonio intero (il driver non può superarlo), con `isSeen: false` e il testo «tangible book value of {anno} not positive ({v})» al posto di «no tangible book value for {anno} in the dataset». `bookMissing` (11) resta falso: il dato c'è.
- `lib/datasets/parse.ts` `DATASET_WARNING_CODES` guadagna `"tbv_derived"` (prima di ogni scrittura: un codice fuori lista fa leggere `null` l'intero dataset); `lib/grounding/reconcile.ts` l'unione dei codici; `secondaryWarningsKept` (`merge-sources.ts`) lo tiene per gli anni in cui la riga unita ha un `tangibleBookValue` che l'incolla non aveva: il campo è fra quelli riempiti uno per uno (`FILLED_FIELDS`, :154-156), quindi arriva dal web anche quando lo stato patrimoniale è dell'incolla; la regola è quella di `shares_from_quote` (`isCountKept`), non quella di `ebitda_derived`. Il divieto di aritmetica del prompt (`research-prompt.ts:239-243`) guadagna la seconda eccezione nella sua frase finale: «The exceptions are the full-year ordinary DPS as interim + final, and goodwill plus other intangibles when they are two lines.»
- Testi: `WARNING_KEY` (`components/report/grounding-preview.tsx:38`) e il dizionario, una frase come quella di `ebitda_derived`, senza segnaposto («Tangible book value computed as equity minus intangibles» / «Patrimonio tangibile calcolato come patrimonio netto meno attività immateriali»): gli anni li aggiungono da sole le superfici, dal `detail`; `components/report/dataset-tables.tsx`: la riga «Intangible assets» / «Attività immateriali» fra le righe per profilo, con la sua voce in `FIELD_LABEL_KEY`.

### 4.2 Il premio extra, quinto fatto

- `lib/ai/valuation-constants.ts`: `export const EXTRA_PREMIUM_GRID_MAX_PP = 2;` (il massimo della griglia: due condizioni da 1 punto), `export const EXTRA_PREMIUM_MAX_PP = 3;` (il tetto su ciò che una valutazione dichiara), `export const VALUATION_CONTRACT = 6;` (e il commento dei contratti: «6 = the extra premium is a fixed input, and a valuation in another currency than its statements declares the rate»).
- `lib/report/update-facts.ts`: `UpdateFacts.extraPremium: (UpdateFact & { reason: string | null }) | null`; `FACT_KEYS` la aggiunge; in `parseUpdateFacts`: valido solo se è un intero fra 0 e `EXTRA_PREMIUM_GRID_MAX_PP` (la griglia dà 0, 1 o 2), altrimenti `null`; `reason` tagliata a 160 caratteri, e una vuota si legge `null`. `UpdateFacts` guadagna anche `hasModelFacts: boolean`, che `parseUpdateFacts` legge dal JSON grezzo: vero se almeno una delle cinque chiavi del modello (`riskFree`, `beta`, `netDebt`, `sharesOutstanding`, `extraPremium`) c'è (`k in raw`), anche a `null`. `NO_FACTS` (`lib/grounding/postcheck.ts`, la costante usata per le lenti senza fatti) guadagna `extraPremium: null`, `fx: null` e `hasModelFacts: true`. In `formatUpdateFactsForPrompt`, dopo la riga del premio di mercato:

```ts
facts?.extraPremium
  ? `- Extra premium on the cost of equity: ${facts.extraPremium.value} percentage points — ${facts.extraPremium.reason ?? (facts.extraPremium.value === 0 ? "none of the conditions holds" : "no reason given")}. You do not choose it.`
  : `- Extra premium on the cost of equity: 0 — the research step gave none, or one that is not 0, 1 or ${EXTRA_PREMIUM_GRID_MAX_PP}. You do not choose it.`,
```

- `lib/ai/deep-value-prompts.ts`, prompt della nota web: al punto 3 (:364) si aggiunge la frase

```
Also the extra premium on the cost of equity, in percentage points: 0, plus 1 point for each of these that holds, and say which in one phrase: the company depends on a single asset, customer or concession; most of its business is in a country whose risk the bond of the listing country does not price. Its size is not one of them: the tool counts it elsewhere.
```

  Nel blocco dei fatti (:376-385): «the five facts»; dopo «never a guess, never an estimate.» la frase

```
extraPremium is the one value here that is a judgment, not a published figure: it is 0 when none of the conditions holds, never null, and it needs no source.
```

  e, dopo `sharesOutstanding`, la riga `"extraPremium": { "value": <0, 1 or 2>, "reason": "<which conditions hold, one phrase in ${language}; empty when none>", "asOf": null, "source": null }`, senza il «| null» che le altre quattro hanno. Se il modello scrive lo stesso `null`, il codice lo legge come 0 (T-223).
- Blocco «Cost of capital — fixed inputs» (:198-206): la riga su `extraPremium` diventa «costOfEquity = riskFree + beta × equityRiskPremium + extraPremium. extraPremium is the FIXED INPUTS value: you do not choose it, and it is never negative.»; nell'esempio JSON (:240) `"extraPremium": <pp — the FIXED INPUTS value>`.
- `checkFixedInputs` (`declared-levers.ts:129`) cambia firma: `checkFixedInputs(c, facts, baseBridge, contract, latestShares?, currencies?: { dataset: string | null; result: string; fx: { from: string; to: string; rate: number } | undefined; isLens: boolean })`: `currencies` lo passa `checkDeclaredLevers`, e che cosa se ne fa sta in § 4.3. Dal contratto 6: `compare("extra premium", c.extraPremium, facts.extraPremium?.value ?? 0, 0.01)`, e rosso comunque se `c.extraPremium > EXTRA_PREMIUM_MAX_PP`, con in più la parte «extra premium 4 above the cap of 3». Un fatto assente o fuori griglia vale 0 e la riga lo dice: «extra premium not found or out of range: 0 used» (T-223); qui non c'è un «non trovato» che lascia libero il modello. Le parti del premio extra e del cambio si scrivono subito dopo il beta.
- `marketCapOf` (dalla 10 in `lib/report/valuation-close.ts`) divide la capitalizzazione per `majorOf(ctx.currency).perMajor`: in pence la soglia `SMALL_CAP` di 300 milioni varrebbe 3 milioni di sterline. È il solo posto dove la dimensione pesa (D-301): `computeMarginOfSafety` non cambia, né la sua soglia né i suoi 5 punti.
- `lib/grounding/prompt-format.ts:424` (il testo di riparazione): «The premium, the extra premium, a risk-free rate FIXED INPUTS gives and the shares … are never yours to choose.»
- `components/report/web-update-card.tsx`: la riga del quinto fatto. Chiavi nuove `webUpdateFactExtraPremium` («Extra premium on the cost of equity» / «Premio extra sul costo del capitale») e `webUpdateFactExtraPremiumNone` («not found or out of range: 0 used» / «non trovato o fuori intervallo: si usa 0»). La riga mostra il valore in punti percentuali e il motivo come nota; con il fatto nullo mostra 0 e la seconda chiave come nota, mai «non trovato». Compare solo se il blocco grezzo ha la chiave `extraPremium` (`hasFactKey(notesMd, key): boolean`, nuova in `update-facts.ts`): un'analisi salvata prima resta com'è.

### 4.3 Il cambio dichiarato

**`lib/fx.ts`** (puro più una funzione di rete; nessun `server-only`, così lo script del comando lo importa):

```ts
export type FxFact = { from: string; to: string; rate: number; date: string; source: "ECB" | "unit" };

const MINOR_UNITS: Record<string, { major: string; perMajor: number }> = {
  GBp: { major: "GBP", perMajor: 100 }, GBX: { major: "GBP", perMajor: 100 },
  ZAc: { major: "ZAR", perMajor: 100 }, ILA: { major: "ILS", perMajor: 100 },
};

/** The major currency a code is quoted in and how many of the code make one of it (GBp: GBP, 100). */
export function majorOf(code: string): { major: string; perMajor: number } {
  return MINOR_UNITS[code] ?? { major: code.toUpperCase(), perMajor: 1 };
}

const isCode = (code: string) => /^[A-Z]{3}$/.test(code) || Object.keys(MINOR_UNITS).includes(code);

/** Whether a figure in `a` needs a rate to be read in `b`: both are currency codes and they are not
 *  the same unit. A text that is no code («€», «eur») is an unknown currency: no rate. */
export function needsFx(a: string | null | undefined, b: string | null | undefined): boolean {
  const [left, right] = [a?.trim() ?? "", b?.trim() ?? ""];
  if (!isCode(left) || !isCode(right)) return false;
  const [from, to] = [majorOf(left), majorOf(right)];
  return from.major !== to.major || from.perMajor !== to.perMajor;
}

/** Units of `to` for one unit of `from`, from the two ECB rates against the euro, to six
 *  significant digits: the number the facts block, the prompts and the gate all share. Pure. */
export function crossRate(fromPerEur: number, toPerEur: number, from: string, to: string): number {
  const rate = (toPerEur / fromPerEur) * (majorOf(to).perMajor / majorOf(from).perMajor);
  return Number(rate.toPrecision(6));
}

export type FxResult = { kind: "ok"; fact: FxFact } | { kind: "unsupported" } | { kind: "error" };

/** The ECB reference rate on a day (the last fixing before it on a weekend). `unsupported`: the
 *  service answers and has no such currency; `error`: it could not be read. Two units of one
 *  currency (GBP, GBp) never reach the network. */
export async function fetchFx(from: string, to: string, dateIso: string | "latest", fetcher: typeof fetch = fetch): Promise<FxResult>;
```

`fetchFx` chiede `https://api.frankfurter.dev/v1/<data|latest>?base=EUR&symbols=<from maggiore>,<to maggiore>` (lo stesso servizio che net-worth-tracker usa per le operazioni; l'euro vale 1 senza chiederlo), timeout 10 s, un secondo tentativo; `date` è quella che la risposta dichiara. È `unsupported` un 200 senza una delle valute chieste, oppure un 404 o 422 (il servizio rifiuta il codice); è `error` tutto il resto: rete, tempo scaduto, 429, 403, 5xx, ogni altro stato, corpo illeggibile.

Se `majorOf(from).major === majorOf(to).major` (bilancio in GBP, quotazione in GBp) `fetchFx` non chiama la rete: rende `ok` con `rate = majorOf(to).perMajor / majorOf(from).perMajor`, `date` di oggi e `source: "unit"`. Con `"unit"` la riga dei FIXED INPUTS, quella di `prompt-format.ts` e il dettaglio di `checkFixedInputs` scrivono «(by definition)» al posto di «(ECB, {date})».

Il cambio di `crossRate` ha sei cifre significative (0,853024; 0,00578123; 86,4021). A schermo (`web-update-card.tsx`, `recap-table.tsx`) si scrive con `toLocaleString(locale, { maximumSignificantDigits: 5 })`; nel dettaglio di `checkFixedInputs` con `Number(v.toPrecision(5))`, mai a quattro decimali fissi: uno yen è circa 0,006 euro.

**Quando serve un cambio** lo dice una funzione sola, `needsFx`. Un testo che non è un codice («€», «US$», «eur») è una valuta ignota: nessun cambio, nessun blocco, il comportamento di oggi. La usano `runUpdatePhase`, `prompt <id> update` del comando e `checkFixedInputs`.

**Una quotazione senza valuta** oggi vale «USD» (`lib/yahoo-client.ts:160`): una valuta presunta non deve dare un cambio. `QuoteResponse.currencyAssumed?: true` (`types/market.ts`, messo da `lib/yahoo-client.ts` quando Yahoo non dà la valuta) nasce qui; la 21 lo riusa. Nei due punti di `app/api/ai/deep-value/route.ts` che la salvano (`prepareNewRun` e il prezzo riletto in `prepareContinuation`), e in `avvia` del comando, `priceCurrency` è `null` quando la valuta è presunta. `runUpdatePhase` decide il cambio su `ctx.claimed.priceCurrency`, mai su `ctx.currency` (che ripiega su «USD»): con `null` nessun cambio e nessun blocco «Two currencies», come oggi. Il messaggio della valutazione continua a nominare «USD» (`ctx.currency`), come oggi. Se poi la valutazione risponde in una valuta diversa da quella del bilancio, anche proprio in quel «USD» presunto, sul report `fixed_inputs` è rosso con «no exchange rate in the web update» (seconda riga della tabella più sotto): ha convertito a un cambio che nessuno ha dato.

**Dove nasce.** In `runUpdatePhase` (`lib/ai/deep-value-phases.ts:166`), **prima della chiamata al modello** (un cambio che manca non deve costare una nota web): se `needsFx(stored.dataset.meta.reportingCurrency, claimed.priceCurrency)`, `const fx = await fetchFx(reportingCurrency, priceCurrency, "latest")`. `error` → `failPhase(ctx, ch, <frase>, true)` («The exchange rate could not be read. Retry.» / «Il cambio non si è potuto leggere. Riprova.»); `unsupported` → `failPhase(ctx, ch, <frase>, false)` («The statements are in {from} and the share trades in {to}: no reference rate is published for this pair, so the app cannot value it.» / «Il bilancio è in {from} e l'azione quota in {to}: per questa coppia non c'è un cambio di riferimento, quindi l'app non la valuta.»); entrambe le frasi sono nuove in `lib/ai/error-status.ts`. Arrivata la nota, il server scrive sempre il blocco dei fatti con `withFxFact(notesMd, fx | null)` (nuova, in `update-facts.ts`): con un cambio riscrive l'ultimo fence aggiungendo la chiave `"fx"` (o ne aggiunge uno con la sola `fx` se il modello non ne ha scritto); con `null` (una valuta sola, o una delle due ignota) **toglie** una chiave `fx` che il modello avesse scritto. In ogni caso il cambio è del server, mai del modello. `FACT_KEYS` guadagna `"fx"`; `UpdateFacts.fx: FxFact | null`.

Un blocco che contiene la sola `fx` conta come «nessun blocco del modello»: sul report `checkFixedInputs` dà «no facts block in the web update» (rosso) quando `facts` è nullo o `hasModelFacts` è falso; le cinque chiavi a `null` restano invece «non trovate», cioè «non calcolabile», come oggi. Questo vale per il solo report. Per una lente un blocco senza nessuna delle cinque chiavi del modello vale come nessun blocco (T-186): `checkDeclaredLevers` le passa `{ ...NO_FACTS, fx: facts?.fx ?? null }`, quindi tasso e beta sono «non trovati» e il controllo è «non calcolabile», mentre premio, premio extra e cambio si giudicano. `NO_FACTS` ha `hasModelFacts: true`, così una lente non prende mai il ramo rosso.

**Nel comando** (C-35) il cambio lo legge `prompt <id> update`, prima di scrivere i file del prompt, e lo salva in `phases/update.fx.json` (`null` con una valuta sola o ignota); `chiudi update` lo rilegge e lo passa a `withFxFact`, e se il file manca esce con 1 senza toccare la riga. `error`: `prompt` esce con 1, nessun file, riga intatta, si ripete. `unsupported`: `failAnalysisRun` con l'handle di `run.json` e la frase, esce con 1, e il titolo si ferma col motivo. La funzione di `scripts/deep-value/commands.ts` riceve il `fetcher` come opzione (default `fetch`), per i test.

**Che cosa legge il modello.** `formatUpdateFactsForPrompt` aggiunge, solo quando `facts.fx` c'è:

```
- Exchange rate: 1 ${fx.from} = ${fx.rate} ${fx.to} (${fx.source === "unit" ? "by definition" : `ECB, ${fx.date}`}). The statements are in ${fx.from}, the share trades in ${fx.to}.
```

e il system della valutazione e delle lenti guadagna, **solo in quel caso**, il blocco:

```
## Two currencies
The dataset is in ${from}; the share is quoted in ${to}. Keep every monetary figure of a bridge (driverValue, netDebt, minorities, excessCapital) and every DCF flow in ${from}, in the dataset's unit. "normalizedNetIncome" is in ${from} too. Convert only the last step: a scenario's intrinsicValue, its bridge's intrinsicPerShare, the cross-check's intrinsicPerShare, the sensitivity table, and in the dividend block "lastDps", every dividend and every "cover", are per share in ${to}, at the FIXED INPUTS exchange rate and no other. "currency" is ${to}. Declare the rate you applied in "fx".
```

Nella sola variante delle lenti il blocco finisce con: «"killPrice" and the "from" and "to" of every "revisions" entry are per share in ${to} too.»

Nell'esempio JSON entra `"fx": { "from": "${from}", "to": "${to}", "rate": <the FIXED INPUTS rate> },` e, con `fx`, anche la riga della valuta diventa `"currency": "${to}"`, nella valutazione e nei due esempi delle lenti (`deep-value-prompts.ts:511`, `:843`, `:861`); senza `fx` resta com'è. `buildValuationSystemPrompt` e `buildAnalystSystemPrompt` ricevono `fx: FxFact | null` da `valuationRequest` / `LensContext` (C-35).

La riga di `prompt-format.ts:307` sta nel blocco del dataset, che arriva anche al report (che non riceve FIXED INPUTS): `GroundingPromptContext` guadagna `fx?: FxFact | null` e la riga stampa il cambio stesso quando c'è («…convert them to the quote currency at 1 ${from} = ${rate} ${to} (ECB, ${date}), and at no other rate») e finisce con «In the valuation, the bridge figures and the DCF flows are in ${from}, the per-share values in ${to}: name the currency beside each figure you write.»; resta com'è oggi quando non c'è. Il campo lo riempie `buildGroundingPromptContext`, con un ottavo argomento `fx: FxFact | null = null`. Lo passano tutti e tre i chiamanti, da `parseUpdateFacts(<updateNotesMd della riga>)?.fx ?? null`: `phaseContext` (route `deep-value`), `buildLensContext` (che ha la riga) e `prompt` del comando. Nella fase `update` è `null`: la nota non c'è ancora.

La griglia dei valori per azione (`formatGrid`, `prompt-format.ts:263`) è calcolata nella valuta del bilancio: `formatGrid(grid, fx)` scrive, solo quando `ctx.fx` c'è, «resulting per-share value in ${fx.from}, the statements' currency, not the quote's»; senza `fx` il testo resta identico.

**Che cosa rifà il codice.** `components/report/types.ts`: `DeepValueResult.fx?: { from: string; to: string; rate: number }`; il sanitizer (`parse-deep-value-json.ts`) lo conserva se `rate` è finito e positivo. Una funzione sola, `perShareRate`, nello stesso file (C-38), dice per quanto moltiplicare un valore per azione ricavato dal ponte:

```ts
/** What turns a per-share amount in the dataset's currency into the result's: the declared rate, or 1. */
export const perShareRate = (result: { fx?: { rate: number } }): number => result.fx?.rate ?? 1;
```

usata **in ogni punto che mescola un valore per azione e le cifre del ponte**: `checkOneScenario` (`postcheck.ts:319`: `recomputedIntrinsic = (…) / bridge.shares * rate`) e l'aritmetica del ponte di controllo (:556-559); `impliedMultiple` (:339-342) e l'`equityValue` di `checkCrossCheckBridge` (:565-568), dove il valore per azione si divide per `rate` prima di moltiplicarlo per le azioni; `driverIsTheEv` (:275-279, e con lui `isEvOnEbitda`), stessa divisione: senza, in pence un DCF la cui etichetta nomina l'EBITDA non verrebbe più riconosciuto come «driver = EV»; `bridgePerShare` (`declared-levers.ts:371`); `solveLevers` (12a: `needed` si calcola su `target / rate`; la sua guardia chiama `bridgePerShare`, esportata dalla 12a, col `rate`, e confronta il risultato con `base`: il cambio si applica una volta sola); e `ExcessCapitalLine` (`components/report/recap-table.tsx:31`): `const value = (bridge.intrinsicPerShare * bridge.shares) / perShareRate(result)`, e l'unità stampata accanto all'importo è `result.fx?.from ?? result.currency`, perché il capitale in eccesso resta nella valuta del bilancio.

`checkDcfRecompute` guadagna un ultimo parametro `rate = 1`: il ramo `sameCurrencies = false` **resta** (valute diverse o ignote senza `fx`: «per share not checked», come oggi, anche su un'analisi salvata prima del contratto 6) e il passo per azione si calcola, con `rate`, solo quando `result.fx` c'è. La funzione non vede `fx`: è `checkDeclaredLevers` che le passa `sameCurrencies = !ctx.dataset || sameCurrency(…) || result.fx != null` e `rate = perShareRate(result)`; così un cambio dichiarato di 1 si calcola, e il ramo `false` resta solo per due valute senza `fx`. `isDriverComparable` (`postcheck.ts:1094`) diventa vero anche con due valute quando `result.fx` c'è: per regola il driver è nella valuta del dataset.

`checkFixedInputs`, dal contratto 6, giudica il cambio in quest'ordine (il confronto dei codici è `sameCurrency`):

| Caso | Esito |
|---|---|
| `facts.fx` c'è, qualunque valuta il risultato dichiari | rosso se `currencies.result` non è `facts.fx.to` («currency GBP, expected GBp»), se `fx` non è dichiarato («no exchange rate declared»), se `fx.from` o `fx.to` non sono quelli del fatto («exchange rate USD to GBP, expected USD to GBp»), o se il cambio dichiarato dista dal fatto più dell'1 % (`rel(dichiarato, fatto) > 0.01`); altrimenti la parte «fx 0.91234 vs 0.91234 (ECB, 2026-12-24)» |
| `facts.fx` manca e `needsFx(currencies.dataset, currencies.result)` è vero (una nota scritta da una versione precedente, o una quotazione di valuta presunta); si guarda prima del cambio dichiarato | sul report rosso («no exchange rate in the web update»); su una lente (`currencies.isLens`), che la nota non l'ha scritta, «non calcolabile» con la stessa frase (T-186) |
| `facts.fx` manca, `sameCurrency` delle due valute è vero e `fx` è dichiarato | rosso («an exchange rate declared on one currency») |
| Ogni altro caso (una valuta sola senza `fx`, una valuta ignota) | il cambio non si giudica e non si nomina |

**La colonna della valuta.** `finishValuationPhase` (`lib/analyses-store.ts:250`) salva `currency` solo se passa `/^[A-Z]{3}$/`: un'analisi in `GBp` l'avrebbe nulla, e `readValuation`, che legge la colonna, non le darebbe mai un verdetto. La condizione diventa `/^[A-Z]{3}$/.test(c) || majorOf(c).perMajor !== 1` (`c` = `result.currency`): un'unità minore nota si salva com'è. Il commento sopra la funzione (:235) lo dice.

**A schermo.**

- `web-update-card.tsx`: la riga del cambio, `webUpdateFactFx` («Exchange rate» / «Cambio»), valore «1 {from} = {rate} {to}», e sotto la fonte: `webUpdateFactFxEcb` («ECB, {date}» / «BCE, {date}») o, con `source: "unit"`, `webUpdateFactFxUnit` («by definition» / «per definizione»). La riga compare solo con `facts.fx`.
- `components/report/recap-table.tsx`: sotto la tabella, quando `result.fx` c'è, `t("recapConvertedAt")` («Per-share values converted at 1 {from} = {rate} {to} (ECB)» / «Valori per azione convertiti a 1 {from} = {rate} {to} (BCE)»). La tabella legge `result.fx`, che non porta la fonte, e la ricava con `majorOf`: con la stessa valuta maggiore la frase è `recapConvertedUnit` («Per-share values in {to}: 1 {from} = {rate} {to}» / «Valori per azione in {to}: 1 {from} = {rate} {to}»).
- `components/report/dividend-outlook.tsx`: quando la valuta del bilancio (`extract.meta.reportingCurrency`) e `result.currency` sono entrambe note e `!sameCurrency(...)`, e ci sono sia lo storico sia il sentiero previsto, i due non stanno sullo stesso grafico: `<DividendChart>` riceve `path={null}` e `currency` = la valuta del bilancio; la previsione sta nella sola `<DividendPathTable>`, con `result.currency`, che in quel caso si mostra anche senza `cover`; la casella dell'ultimo dividendo scrive la valuta del bilancio accanto alla cifra; sotto il grafico compare `t("dividendTwoCurrencies")` («History in {from}, forecast in {to}: not drawn together.» / «Storico in {from}, previsione in {to}: non disegnati insieme.»). Nessuna conversione.

### 4.4 Il driver di un EV/RAB contro la RAB

In `checkLever` (`postcheck.ts:991`), quando `isRab` e il contratto è ≥ 6, dopo `checkLeverBasis` (che sul premio EV/RAB, senza storia nel dataset, dà quasi sempre «non ricalcolabile»). Il confronto si fa solo se `result.units === dataset.meta.units` e le valute sono confrontabili (la stessa condizione di `isDriverComparable`: stessa valuta, o `result.fx` dichiarato); altrimenti l'esito è quello della base, senza dettaglio accodato. Una RAB vale se è maggiore di zero, come in `hasRab`. Come si compongono i due esiti:

| Caso | Stato di `lever_basis` | Dettaglio accodato |
|---|---|---|
| La riga del dataset con `fiscalYear === bridge.driverYear` ha la RAB e `rel(bridge.driverValue, rab) > DRIVER_TOLERANCE` (0,03) | `fail`, qualunque fosse l'esito della base | «driver {a} vs regulated asset base {b} ({anno})» |
| Stessa riga, driver entro il 3 % | quello della base, invariato | lo stesso confronto |
| L'esercizio `driverYear` non ha la RAB (o non è nel dataset) ma un altro esercizio sì | quello della base | «driver {a} for {anno}; nearest published asset base {b} ({anno b})»: mostrato, non giudicato. Il più vicino è l'ultimo esercizio con la RAB prima di `driverYear`, o in mancanza il primo dopo |
| Nessun esercizio del dataset ha la RAB | `unavailable` con `missingData` (C-36), salvo che la base sia già `fail` | «no regulated asset base in the dataset» |

La quarta riga è il settimo punto di `missingData`, oltre ai sei della 11: `lever_basis` è un controllo aritmetico, quindi l'affidabilità lo conta come «dati deboli» (D-227, C-36). È voluto.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: il cambio è quello del giorno della corsa, letto dal codice; il premio extra lo decide la nota web sui fatti della società; nessuno dei due legge una posizione o un'analisi precedente.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: il patrimonio tangibile non lo calcola il modello (resta il divieto di aritmetica del prompt della ricerca); il cambio lo scrive il server nel blocco dei fatti e il modello dichiara solo quello che ha applicato; il premio extra dichiarato si confronta col fatto.
- **Valute** (regola 13). Qui vuol dire che: `sameCurrency` resta l'unica porta dei confronti prezzo↔valore; il verdetto si calcola perché il risultato è nella valuta della quotazione, non perché il codice converte un prezzo. I tre punti elencati in § 3 restano come oggi, testo compreso: la copertura del dividendo dice «currency mismatch», `multiple_vs_market` dice «market-implied multiple unavailable» (su un ponte non EV/EBITDA, il suo motivo di sempre), la distanza del debito netto in `fixed_inputs` non si scrive.
- **Che cosa risponde il servizio dei cambi** (`https://api.frankfurter.dev/v1/latest?base=EUR&symbols=…`, provato il 2026-12-26, 21 § 5): un codice non pubblicato accanto a uno noto → 200 senza quel codice; un codice non pubblicato da solo (il caso in cui l'altra valuta è l'euro) → 404. Sono i due casi `unsupported` di § 4.3, e si scrivono nel commento di `fetchFx`.
- **`DATASET_WARNING_CODES` prima della scrittura**: un `tbv_derived` salvato con la lista vecchia rende illeggibile il dataset intero.
- **Nessun campo nuovo senza decisione** (regola 21): `intangibleAssets` (D-232), `extraPremium` nei fatti (D-231, D-301), `fx` nel risultato e nei fatti (D-233). Fuori dal JSON e dal dataset, due segnali che scrive il codice: `UpdateFacts.hasModelFacts` e `QuoteResponse.currencyAssumed`. Niente altro.
- **Il golden**: cambiano la nota web (un caso), le valutazioni e le lenti nelle sole righe del premio extra; nasce un caso «due valute» (con l'etichetta della valuta sulla griglia dei valori per azione). Ogni altra differenza è un errore.
- **Test esistenti che cambiano esito** (non sono regressioni): `__tests__/deep-value-prompts-contract.test.ts` (il blocco della nota web: «the five facts», e la chiave `extraPremium`); `__tests__/update-facts.test.ts` («reads the four facts…»: il risultato ha in più `extraPremium: null`, `fx: null` e `hasModelFacts: true`); `__tests__/grounding-schema.test.ts` (`PROFILE_FIELDS` da 10 a 11); `__tests__/grounding-prompt-format.test.ts:369` (il testo di riparazione con «the extra premium»); `e2e/pages.spec.ts:195` (`dt` da 4 a 5). Le fixture `FACTS` dei test prendono i tre campi nuovi di `UpdateFacts`. Nel seed `GROUNDED_UPDATE_FACTS` e `BANK_UPDATE_FACTS` guadagnano `extraPremium: { value: 0, reason: null, asOf: null, source: null }`, uguale allo 0 che le due analisi dichiarano. Le parti del premio extra e del cambio stanno subito dopo il beta (§ 4.2) perché le frasi già fissate dai test (`verify-route.test.ts:613` e `:746`, `e2e/pages.spec.ts:174`) restino intere.
- **Sotto i 240 s**: la nota web fa prima una lettura di rete in più: al più 20 s (due tentativi da 10 s), solo con due valute; nessuna richiesta al modello cambia di durata in modo misurabile.
- **Il patrimonio netto è «attribuibile alla capogruppo», le immateriali sono consolidate**: su un gruppo con molte minoranze il patrimonio tangibile calcolato è un po' più basso del vero. Limite dichiarato nella guida.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/research-to-dataset.test.ts` | finanziario con patrimonio 1.000 e immateriali 200 → 800 e `tbv_derived`; patrimonio tangibile pubblicato → intatto; profilo operativo → nessun calcolo | calcolarlo per ogni profilo |
| Puro | `__tests__/gates-by-profile.test.ts` | con `rote` pubblicato e il patrimonio tangibile 800 calcolato da `researchToDataset`, driver 800 → `justified_ptbv` verde; senza storia del RoTE → `unavailable`; patrimonio 900, immateriali 1.200, driver 800 → `unavailable`, mai `fail` per il driver | non chiamare `deriveMissingTangibleBook`; tornare alla condizione di verità in `checkBankBook` |
| Contratto | `__tests__/research-contract.test.ts`, `__tests__/grounding-extract-contract.test.ts` | esempio e schema con la chiave nuova | — |
| Puro | `__tests__/update-facts.test.ts` | `extraPremium` 0, 1 e 2 validi, 3 → `null` (sotto il tetto ma fuori griglia), 3,5 → `null`, negativo → `null`, e con `null` la riga dei FIXED INPUTS dice 0; `withFxFact` aggiunge la chiave all'ultimo fence, sostituisce quella del modello, crea il fence se manca; `stripUpdateFacts` toglie anche quello; `hasModelFacts` vero con le cinque chiavi a `null`, falso con la sola `fx`; un motivo vuoto → `null`; `hasFactKey` | accettare un `fx` scritto dal modello; validare il fatto con `EXTRA_PREMIUM_MAX_PP` invece che con la griglia |
| Contratto | `__tests__/deep-value-prompts-contract.test.ts` | il prompt della nota web nomina le due condizioni e la frase «Its size is not one of them: the tool counts it elsewhere.»; non contiene «the company is small» né «300 million»; contiene «extraPremium is the one value here that is a judgment» e «"value": <0, 1 or 2>»; la riga di `extraPremium` non finisce con «\| null»; i prompt della valutazione e delle lenti non contengono più «names the reason (size» | rimettere la condizione sulla dimensione; rimettere «\| null» |
| Puro | `__tests__/fx.test.ts` | `crossRate(1.1723, 1, "USD", "EUR")` → 0,853024; un cambio sotto 0,01 conserva sei cifre; EUR→GBp è cento volte EUR→GBP; `majorOf("ZAc")`; `needsFx` falso per «€»/«EUR», «eur»/«EUR», «GBX»/«GBp», `null`, vero per «USD»/«EUR» e «GBP»/«GBp»; `fetchFx` con una risposta finta (`ok`), errore di rete, 503 e 400 (`error`), un 200 senza la valuta e un 404 (`unsupported`); GBP→GBp = 100 e GBp→GBP = 0,01 senza chiamate al `fetcher` | dimenticare `perMajor`; mettere il 404 fra gli `error`; chiamare la rete fra sterline e pence |
| Puro | `__tests__/yahoo-client.test.ts` | senza valuta da Yahoo: `currency` «USD» e `currencyAssumed: true`; con la valuta il campo manca | non mettere il campo |
| Puro | `__tests__/grounding-postcheck.test.ts` e `__tests__/declared-levers.test.ts` | ponte in USD con `fx.rate` 0,9: l'aritmetica torna sul valore in EUR; `fixed_inputs` rosso a 0,92 contro 0,90; rosso senza `fx` con due valute; rosso con `fx` su una valuta sola; `currency: "GBP"` con cambio giusto verso GBp → rosso; `currency` uguale a quella del bilancio, senza `fx`, con `facts.fx` presente → rosso; dataset «€», risultato «EUR», senza `fx` → non rosso per il cambio; bilancio in EUR, nessun `facts.fx`, risultato in USD → rosso sul report, e risultato in EUR → il cambio non si giudica; premio extra 2 contro un fatto 1 rosso; 4 rosso, e il dettaglio contiene «above the cap of 3»; contratto 5 non giudicato; EV/RAB col driver al 5 % dalla RAB rosso | applicare `rate` anche al driver; togliere il ramo `sameCurrencies`; confrontare il solo `rate`; non giudicare il cambio quando `facts.fx` manca; togliere il tetto di 3 |
| Puro | gli stessi file | `driverIsTheEv` e il multiplo implicito del controllo con cambio 0,9 e con cambio 100 (pence); un'analisi a due valute col contratto 5 e senza `fx` resta «per share not checked»; un cambio dichiarato di 1 fa calcolare il passo per azione; sul report un blocco con la sola `fx` → `fail`, le cinque chiavi a `null` → `unavailable`, come oggi; su una lente a due valute la sola `fx` col cambio dichiarato giusto → `unavailable`, e una nota senza `fx` → `unavailable`, non `fail`; un `fx` del modello su una valuta sola sparisce; `extraPremium` 2,4 → non valido, e la riga dice «0 used»; la tabella dei quattro casi dell'EV/RAB, più driver 2025 con RAB solo nel 2024, driver 2024 con RAB solo nel 2025, unità diverse, due valute senza `fx`; `marketCapOf` in pence | dimenticare `driverIsTheEv`; trattare la lente come il report |
| Puro | `__tests__/implied-belief.test.ts` (della 12a) | ponte in USD (multiplo 8, driver 500, debito netto 1.000, azioni 100: 30 dollari per azione) con `fx.rate` 0,9 e valore base 27 EUR: al prezzo di 18,90 EUR il multiplo implicito è 6,2 e il driver 387,5; lo stesso risultato senza `fx` → `null` | dividere per `rate` anche `base` nella guardia; calcolare `needed` su `target` |
| Puro | `__tests__/datasets-parse.test.ts`, `__tests__/merge-datasets.test.ts` | un dataset salvato con `tbv_derived` si rilegge; bilancio incollato più patrimonio tangibile calcolato dal web: l'avviso resta | codice fuori lista; regola di `ebitda_derived` |
| Route | `__tests__/deep-value-route.test.ts` | fase `update` con due valute: cambio non leggibile → errore ritentabile; coppia non pubblicata → errore non ritentabile con la sua frase; in entrambi i casi **nessuna chiamata al modello**; quotazione con `currencyAssumed` e bilancio in EUR → nessuna chiamata al servizio dei cambi, `priceCurrency` nullo; su due valute il messaggio di `report1` contiene «1 USD = … EUR (ECB, …)» | leggere il cambio dopo la nota; decidere il cambio su `ctx.currency`; non passare l'ottavo argomento in `phaseContext` |
| Script | `__tests__/deep-value-cli.test.ts`, con un `fetcher` finto | i tre esiti di `prompt … update` (`ok`: `phases/update.fx.json` scritto; `error`: uscita 1, nessun file, riga intatta; `unsupported`: uscita 1, riga `failed` con la frase); `chiudi update` scrive `fx` nel blocco dei fatti ed esce con 1 se il file manca; il messaggio di `report1` contiene la riga del cambio | leggere il cambio in `chiudi` |
| Componente | `__tests__/recap-table.test.tsx` | la frase del cambio c'è con `result.fx` e manca senza; fra GBP e GBp è `recapConvertedUnit`; con `fx.rate` 100 la quota del capitale in eccesso è la stessa del caso senza `fx` con valori per azione cento volte più piccoli, e l'unità è quella del bilancio | stampare la frase sempre; non dividere per `perShareRate` |
| Componente | `__tests__/web-update-card.test.tsx` | quinto fatto col motivo; premio nullo letto 0 con la sua nota; riga assente su note senza la chiave; riga del cambio solo con `fx` | trattare il premio come gli altri fatti nulli |
| Componente | `__tests__/dividend-outlook.test.tsx` | dataset in GBP e risultato in GBp → nessuna serie prevista nel grafico, tabella presente anche senza `cover`, le due valute nominate; stessa valuta → come oggi | passare `result.currency` alle barre storiche |
| Store | `__tests__/analyses-store.test.ts` | `finishValuationPhase` salva `GBp` e `ZAc` come sono; `sterline` ed `EUR (euro)` diventano `null` | tornare alla sola espressione `/^[A-Z]{3}$/` |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | i cambi dichiarati in § 5 e il caso nuovo | — |
| e2e | `e2e/pages.spec.ts` | la pagina della banca del seed mostra la riga «Attività immateriali» (il seed guadagna il campo) | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie della pagina dell'analisi della banca del seed e della scheda dell'aggiornamento web, a 1280 e 390.
- **Col comando, senza spesa** (regola 18; prima del lancio la sessione dice all'owner quanti titoli sono, tre con quello a due valute, e il consumo atteso, dalla misura per titolo in `consumi.jsonl`): `/deep-value ENI.MI CE.MI` **con la ricerca rifatta** sul titolo finanziario (la riga nuova nasce lì). Attesi: sul finanziario `intangibleAssets` presente, `tangibleBookValue` pubblicato o `tbv_derived`, `justified_ptbv` non più «driver non visibile»; su entrambi il premio extra 0, 1 o 2, uguale nei cinque campioni e nelle lenti, con un motivo che nomina solo le due condizioni e mai la dimensione. La pagina del collaudo riporta lo scarto dei cinque campioni prima e dopo (misura).
- **Due valute, col comando**: un titolo del giro col bilancio in dollari e la quotazione in euro (`/deep-value TEN.MI`, lotto 3 di D-240, anticipato qui come prova): `fx` nei fatti, dichiarato dai campioni, `fixed_inputs` che lo confronta, aritmetica del ponte verde. Atteso: verdetto presente e riga «convertiti a…» sotto la tabella. Fotografie: la pagina dell'analisi di TEN.MI, con l'app avviata sul database delle prove (porta 3200, come nella 10), a 1280 e 390: tabella di riepilogo con la riga «convertiti a…», scheda della nota web con cambio e premio extra, scheda dei controlli, scheda dei dividendi con storico e previsione separati.
- **Dopo**: le stesse pagine; in più la riga del quinto fatto nella scheda dell'aggiornamento web.
- **Impatto su chi usa l'app**: una banca può passare da «controllo non calcolabile» a verde; un titolo col bilancio in altra valuta dice a che cambio è stato convertito; una società piccola non paga più la dimensione anche sul tasso, solo nel margine di sicurezza.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL (le righe vivono in `dataJson`, i fatti in `updateNotesMd`, `fx` in `resultJson`).

## 9. Documentazione

- `doc/guide/dataset.md`: § 5.3 la riga nuova e `tbv_derived` (via la frase «the tangible book on neither of the two financial companies»); § 5.1 `fixed_inputs` (premio extra, cambio), `lever_basis` (RAB), `justified_ptbv`; i punti di `missingData` diventano sette (EV/RAB senza la RAB in nessun esercizio del dataset); § 5.4 la scheda dei dividendi con due valute.
- `doc/guide/valutazione.md`: § 1.2 i cinque fatti; § 6.1 il premio extra come dato fisso, con le due condizioni, il massimo di 2, il tetto di 3 e la dimensione che pesa solo nel margine; § 1.4, riga `small_cap`: un prezzo in pence si divide per cento, al posto di «in practice never on a price quoted in pence…»; § 2.7 le due valute.
- `doc/guide/yahoo.md`: niente. `SETUP.md`: il servizio dei cambi fra i servizi esterni, senza chiave.
- `CLAUDE.md § Not yet present`: si toglie «The driver of an EV/RAB valuation is not checked…» (D-224); «Last Updated».
- `AGENTS.md`: `lib/fx.ts` nella riga `shared`; in `report/` «the web update's notes and its four facts» diventa «…and its facts».
- **Saldi attesi**: `valutazione.md` sotto +7 righe (tetto 400; se lo sfora, le due valute vanno in `dataset.md` § 5.1), `dataset.md` sotto +3, `AGENTS.md` zero, `CLAUDE.md` in calo (via una voce di «Not yet present»).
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
