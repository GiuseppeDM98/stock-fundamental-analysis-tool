# 12a — I giudizi: che cosa bisogna credere, che cosa ribalta il verdetto, tre cifre nel testo

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 11 unita (un'analisi «non so valutarla» non ha questa scheda). **La usano**: 12b (il golden), 17 (la misura 5 di T-219).

## 1. Il problema oggi

L'owner (punto 8): quando la distanza dal mercato è grande, l'analisi deve dire che cosa bisognerebbe credere perché abbia ragione il prezzo di oggi, e quale singola assunzione ribalta il verdetto.

1. **«Che cosa deve essere vero» lo scrive il modello, e solo per un metodo.** Il report ha il sottotitolo «What must be true for the current price to be right» (`reportSections`, `lib/ai/deep-value-prompts.ts:284`, dentro la sezione 4), ma il numero che il codice gli dà esiste solo per un ponte EV/EBITDA: `computeImpliedExpectations` (`lib/grounding/anchors.ts:323`) restituisce `null` senza EBITDA, debito netto, minoranze o storia del multiplo, e la riga nel prompt (`lib/grounding/prompt-format.ts:319`) parla solo di «implied EBITDA». Su una banca (P/B), su un DCF, su una holding il modello fa il conto da sé: nessuno lo rifà.
2. **Niente dice quale ipotesi ribalta il verdetto.** Ricerca nel codice di `reverseDcf|breakeven|impliedWacc|solveFor|flip` in `lib`, `components`, `app`, `types`: solo dieci chiavi `reverseDcf*` morte nel dizionario (`lib/i18n/translations.ts:346-355`, più il commento di sezione alla 345), senza un uso. La griglia di sensibilità 3×3 mostra come si muove il valore, non dove il verdetto cambia. Solo lo Scettico, quando gira, dà un «numero che ribalta la conclusione».
3. **Le leve per fare il conto ci sono già tutte, dichiarate e rifatte dal codice**: il ponte (`ValuationBridge`: `driverValue`, `multiple?`, `netDebt`, `minorities`, `shares`, `excessCapital?`), i flussi del DCF (`DcfDeclaration`, rifatti da `recomputeDcf`, `lib/grounding/declared-levers.ts:54`). Manca solo chi le risolve all'indietro.
4. **La prosa del report scrive le stime con le cifre che vuole.** Le card usano `formatEstimate` (tre cifre significative, `lib/format-estimate.ts`); `resultJsonForPrompt` passa al report i numeri come sono salvati e il prompt non ha una regola sulle cifre: accanto a una card che dice 12,9 il testo può dire «12,90» (voce di `CLAUDE.md § Not yet present`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| A1 | Per ogni analisi con valori e un prezzo confrontabile il codice calcola, sul metodo principale, il valore di ciascuna leva a cui il valore base eguaglia il prezzo di oggi | `__tests__/implied-belief.test.ts` (multiplo, DCF su FCFF, DCF su FCFE, ponte senza multiplo) |
| A2 | Lo stesso conto verso il prezzo d'acquisto dice quanto deve muoversi una sola leva perché il verdetto passi da «acquisto» a non acquisto o viceversa | stesso file |
| A3 | La scheda «Che cosa bisogna credere» è sulla pagina dell'analisi e sul pannello dal vivo; non compare su un'analisi «non so valutarla» né con un prezzo in altra valuta | `__tests__/implied-belief-card.test.tsx`; la pagina del seed |
| A4 | Il report riceve quei numeri dal codice e li usa: nel sottotitolo «What must be true» non rifà il conto; se il prezzo dista almeno il 25 % dal valore base scrive anche il paragrafo sull'ipotesi che ribalta | golden (cambiano le istantanee (8) 1 e (8) 2 e quella del report «non so valutarla» nata con la 11; la (8) 3, la continuazione, resta identica); la corsa col comando |
| A5 | Nel report ogni stima per azione è scritta a tre cifre significative, nella lingua del report; prezzi, EPS e DPS pubblicati restano come sono | golden; la corsa col comando: le tre intestazioni degli scenari portano le cifre delle card |
| A6 | Le dieci chiavi `reverseDcf*` morte spariscono, col loro commento | `git grep -n reverseDcf -- lib components app types __tests__` → nessun esito |

## 3. Decisioni

- **Adottata, ribaltabile**: T-221 (lo calcola il codice dalle leve dichiarate, senza campi nuovi nel JSON; la scheda c'è sempre, il paragrafo nel report da 25 % in su).
- **Adottate qui**:
  - Le leve risolte sono quelle del **metodo principale**: su un ponte a multiplo, il multiplo e il driver; su un DCF, il tasso di sconto e la scala dei flussi; su un ponte senza multiplo (somma delle parti, valore degli attivi), il driver. Il metodo di controllo non si risolve.
  - **Fino alla 13a le leve non si risolvono su un ponte in un'altra valuta** (bilancio in dollari, azione in euro): `solveLevers` restituisce `null` quando il ponte non ridà il valore base; la 13a applica il cambio dichiarato.
  - **Niente controllo nuovo** (i codici restano 25): le cifre delle intestazioni sono per chi legge, e i numeri che contano li mostrano le card, scritte dal codice. La regola delle tre cifre è del prompt, coi numeri già formattati passati al modello.
  - La scheda non sceglie «la» leva: le elenca. Sceglierla è un giudizio, e lo scrive il report.

## 4. La soluzione

### 4.1 `lib/report/implied-belief.ts` (puro, nuovo)

```ts
import type { AnalystResult, DcfScenario } from "@/components/report/types";
import { recomputeDcf } from "@/lib/grounding/declared-levers";
import { methodFamily } from "@/lib/grounding/method-family";
import { withoutFloatNoise } from "@/lib/report/valuation";

export const FAR_FROM_PRICE = 0.25;

export type BeliefLever =
  | { kind: "multiple"; declared: number; implied: number }
  | { kind: "driver"; label: string; year: number; declared: number; implied: number }
  /** Percentage points; null when no rate between growth and 60% gives the target. */
  | { kind: "discountRate"; declared: number; implied: number | null }
  /** The share of the declared flows the target needs: 0.8 = four fifths of every flow. */
  | { kind: "flows"; implied: number };

export type ImpliedBelief = {
  /** The per-share value the levers are solved for. */
  target: number;
  /** (target − base intrinsic) / base intrinsic, a fraction. */
  change: number;
  levers: BeliefLever[];
};

const MAX_RATE_PP = 60;

/** The discount rate at which the declared flows are worth `value`, by bisection: the value falls as the rate rises. */
function rateFor(scenario: DcfScenario, value: number): number | null {
  const worth = (rate: number) => {
    const r = recomputeDcf({ ...scenario, discountRate: rate });
    return r.ok ? r.enterpriseValue : null;
  };
  let low = scenario.terminalGrowth + 0.01;
  let high = MAX_RATE_PP;
  const atLow = worth(low);
  // A value that is not positive at a rate (first flows negative) is below any target: null there
  // reads as «too low», never as «no answer».
  const atHigh = worth(high) ?? 0;
  if (atLow == null || value > atLow || value < atHigh) return null;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    const at = worth(mid) ?? 0;
    if (at > value) low = mid;
    else high = mid;
  }
  return withoutFloatNoise(Number(((low + high) / 2).toFixed(2)));
}

/** The per-share value a multiple bridge gives back; null for a bridge with no multiple (a DCF's is checked by dcf_recompute). */
function bridgeValue(b: NonNullable<AnalystResult["base"]["bridge"]>): number | null {
  return b.multiple == null ? null : (b.multiple * b.driverValue - b.netDebt - b.minorities + (b.excessCapital ?? 0)) / b.shares;
}

/** The base scenario's levers, each solved alone for a per-share value. Null without a base bridge. */
export function solveLevers(result: AnalystResult, target: number): ImpliedBelief | null {
  const bridge = result.base.bridge;
  const base = result.base.intrinsic ?? bridge?.intrinsicPerShare;
  if (!bridge || bridge.shares === 0 || base == null || !(base > 0) || !(target > 0)) return null;
  // What the driver side of the bridge must be worth for the share to be worth `target`.
  const needed = target * bridge.shares - (bridge.excessCapital ?? 0) + bridge.netDebt + bridge.minorities;
  if (!(needed > 0)) return null;

  const levers: BeliefLever[] = [];
  // Until the statements' currency and the share's are bridged by a declared rate (13a), a bridge
  // that does not give the base value back within 1% is not solved: its figures are in another currency.
  const own = bridgeValue(bridge);
  if (own != null && Math.abs(own - base) / base > 0.01) return null;

  const dcf = methodFamily(result.method) === "dcf" ? result.dcf?.base : undefined;
  const declared = dcf ? recomputeDcf(dcf) : null;
  if (dcf && declared?.ok) {
    levers.push({ kind: "discountRate", declared: dcf.discountRate, implied: rateFor(dcf, needed) });
    levers.push({ kind: "flows", implied: withoutFloatNoise(needed / declared.enterpriseValue) });
  } else if (bridge.multiple != null && bridge.multiple > 0 && bridge.driverValue > 0) {
    levers.push({ kind: "multiple", declared: bridge.multiple, implied: withoutFloatNoise(needed / bridge.driverValue) });
    levers.push({ kind: "driver", label: bridge.driver, year: bridge.driverYear, declared: bridge.driverValue, implied: withoutFloatNoise(needed / bridge.multiple) });
  } else if (bridge.driverValue > 0) {
    levers.push({ kind: "driver", label: bridge.driver, year: bridge.driverYear, declared: bridge.driverValue, implied: withoutFloatNoise(needed) });
  }
  return levers.length ? { target, change: withoutFloatNoise((target - base) / base), levers } : null;
}

/** What one would have to believe for today's price to be the right value. */
export const impliedBelief = (result: AnalystResult, price: number): ImpliedBelief | null => solveLevers(result, price);

/** How far one lever must move for the buy price to land on today's price: the verdict's edge. */
export function verdictFlip(result: AnalystResult, price: number, mosPercent: number): ImpliedBelief | null {
  return mosPercent >= 100 ? null : solveLevers(result, withoutFloatNoise(price / (1 - mosPercent / 100)));
}

/** The price is far enough from the base value for the report to argue the gap. */
export function isFarFromPrice(result: AnalystResult, price: number): boolean {
  const base = result.base.intrinsic ?? result.base.bridge?.intrinsicPerShare;
  return base != null && base > 0 && withoutFloatNoise(Math.abs(price - base) / base) >= FAR_FROM_PRICE;
}
```

Note per chi implementa: le famiglie di `methodFamily` sono minuscole (`"dcf"`, `lib/grounding/method-family.ts:15`). Su un DCF su FCFE il ponte ha debito netto e minoranze a zero (lo controlla `dcf_recompute`), quindi `needed` è già il valore del capitale. I valori per azione si scrivono con `formatEstimate`; il multiplo con **due** decimali e «x» (su una banca 0,92 e 0,88 con una cifra sola sarebbero «0,9x invece di 0,9x»; i controlli lo scrivono già con `toFixed(2)`); il tasso con due decimali e «%»; il driver con `formatEstimate` seguito dall'unità del dataset per esteso (`result.units`: «milioni», «miliardi»…) e dall'anno solo se l'etichetta `bridge.driver` non lo contiene già; la scala dei flussi come percentuale intera.

### 4.2 Il testo per il report: `formatBeliefForPrompt`

Nello stesso modulo:

```ts
export function formatBeliefForPrompt(result: AnalystResult, price: number, mosPercent: number, locale: string): string
```

Restituisce, o la stringa vuota quando `impliedBelief` è `null`:

```
--- PRICE-IMPLIED (computed by the tool: use these figures as they are) ---
For the current price (<prezzo>) to be the right value, <variazione>% <below|above> the base intrinsic value, ONE of these would have to hold, the others as valued:
- <leva>: <implicito> instead of <dichiarato>
…
The verdict flips where the buy price equals the current price, i.e. at a base intrinsic value of <target>: ONE of these, the others as valued:
- <leva>: <implicito> instead of <dichiarato>
…
GAP: <far|not far> (the price is <x>% from the base intrinsic value; far from 25%).
```

Una leva con `implied: null` si scrive «no discount rate between the terminal growth and 60% gives this value».

### 4.3 Il prompt del report

`buildReportUserPrompt` (`lib/ai/deep-value-prompts.ts:621`) guadagna `priceImplied: string` e `figures: string`; li mette dopo `--- END ---` e prima di `methodRuleText`. `reportRequest` (C-35) li costruisce: `formatBeliefForPrompt(result, currentPrice, mosPercent, reportLocale(language))` quando `sameCurrency(result.currency, currency)` **e l'analisi non è «non so valutarla»** (`run.unvaluable` assente), altrimenti stringa vuota; e `figures` (su un'analisi «non so valutarla» coi soli valori intrinseci, senza «buy target»: lì gli scenari non hanno un prezzo d'acquisto e il blocco OUTCOME della 11 lo vieta):

```
--- FIGURES TO PRINT (three significant figures, already in <language>'s number format) ---
Bull: intrinsic <a> · buy target <b>
Base: intrinsic <c> · buy target <d>
Bear: intrinsic <e> · buy target <f>
Cross-check base intrinsic: <g>
```

`reportLocale(language: string): "it-IT" | "en-US"` è nuova in `deep-value-prompts.ts` (`"it-IT"` per «Italiano» e «Italian», come `runErrorMessage` in `lib/ai/error-status.ts:91`).

`buildReportSystemPrompt` (:592) guadagna due regole nell'elenco «Rules» (testo esatto):

```
- Every per-share ESTIMATE you write (an intrinsic value, a buy target, the cross-check's value, a cell of the sensitivity table) has three significant figures, in ${language}'s number format, exactly as FIGURES TO PRINT writes the ones it lists (12.9, never 12.90; 0.812; 1290). A market price, a published EPS or DPS and every figure of the dataset keep the digits they have.
- In "What must be true for the current price to be right" take every figure from PRICE-IMPLIED: do not solve anything yourself. When the message has no PRICE-IMPLIED block, say in one sentence that the level the price implies could not be computed, and give no figure. The dataset's own "What must be true" line is a control on the historical median multiple: do not quote it in this subsection. Judge whether what it would take is plausible. When GAP reads "far", add a paragraph headed "The assumption that flips the verdict": name the ONE lever of PRICE-IMPLIED you judge most likely to move as far as the flip needs, say why, and what evidence in the next reported period would show it moving.
```

Tre righe che ci sono già cambiano, perché oggi ordinano il contrario: alla :596 «Every figure you write for a scenario, a bridge, an assumption, the cross-check, the sensitivity grid or the dividend path is the JSON's figure» si aggiunge «, written as FIGURES TO PRINT writes it»; alla :599 dall'elenco «(the cross-check, what must be true for the current price, the sensitivity, the dividend path)» esce «what must be true for the current price» e in coda alla frase entra «; what must be true for the current price comes from PRICE-IMPLIED»; alla :612, nella parentesi dei nomi che il report non deve mai scrivere, entrano `PRICE-IMPLIED`, `FIGURES TO PRINT` e `GAP`.

Nel sottotitolo di `reportSections` (:284) la frase «SOLVE FOR WHAT MUST BE TRUE at your independently-anchored (history + peers) base multiple: the EBITDA/earnings level, or … that the current price would require to be correct» diventa «REPORT WHAT MUST BE TRUE, from PRICE-IMPLIED: the level of each lever the current price would require»; il resto del sottotitolo resta. Con `priceImplied` vuota (valute diverse, nessun ponte, un prezzo sotto la cassa netta) vale la frase della regola sul blocco assente.

Il prompt della valutazione (`ANALYTICAL_RIGOR_BLOCK`, rigor check 10) non si tocca: lì il prezzo resta un controllo e mai un ingresso.

### 4.4 La scheda

`components/report/implied-belief-card.tsx`: `<ImpliedBeliefCard result={…} price={…} currency={…} mosPercent={…} />`, dentro un `.print-report`. Due blocchi con l'etichetta in maiuscolo (`DESIGN.md`, Label Doctrine):

- **«Perché abbia ragione il prezzo di oggi»**: «Il prezzo (<prezzo>) è il <x>% <sotto|sopra> il valore stimato. Basterebbe una sola di queste:» e una riga per leva («Multiplo: 6,2x invece di 8,0x», «EBITDA 2027: 388 invece di 500», «Tasso di sconto: 8,40% invece di 7,50%», «Flussi di cassa: il 78% di quelli stimati»).
- **«Che cosa ribalta il verdetto»**: «Il prezzo d'acquisto arriva al prezzo di oggi con una sola di queste:» e le righe.

Si monta in `components/analysis-detail-body.tsx` dopo `MarginReliabilityCard` e prima di `ValuationChecksCard` (:221), e in `components/deep-value-panel.tsx` dopo la sua `MarginReliabilityCard` (:443), solo quando `read` c'è, `read.price != null` e `!read.currencyMismatch`. Non ha stato né richieste. Chiavi i18n (EN / IT): `impliedBeliefTitle` «What you would have to believe» / «Che cosa bisogna credere»; `impliedBeliefPriceRight` «For today's price to be right» / «Perché abbia ragione il prezzo di oggi»; `impliedBeliefOneOf` «The price ({price}) is {pct}% {side} the estimated value. One of these alone would do:» / «Il prezzo ({price}) è il {pct}% {side} il valore stimato. Basterebbe una sola di queste:» (`{side}`: «below»/«above», «sotto»/«sopra»); `impliedBeliefFlip` «What flips the verdict» / «Che cosa ribalta il verdetto»; `impliedBeliefFlipOneOf` «The buy price lands on today's price with one of these alone:» / «Il prezzo d'acquisto arriva al prezzo di oggi con una sola di queste:»; `beliefLeverMultiple` «Multiple» / «Multiplo»; `beliefLeverRate` «Discount rate» / «Tasso di sconto»; `beliefLeverFlows` «Cash flows: {pct}% of the estimated ones» / «Flussi di cassa: il {pct}% di quelli stimati»; `beliefInsteadOf` «{implied} instead of {declared}» / «{implied} invece di {declared}»; `beliefNoRate` «no discount rate gives this value» / «nessun tasso di sconto dà questo valore». La riga del driver usa l'etichetta dichiarata (`bridge.driver`) al posto di una chiave. Le dieci chiavi `reverseDcf*` e il commento di sezione si tolgono da tipo, `en` e `it`.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: `solveLevers` legge il risultato salvato e il prezzo del giorno; il prezzo era già nel prompt del report come «authoritative market price» e resta un controllo. Niente del blocco PRICE-IMPLIED entra nel prompt della valutazione, che fissa i numeri prima e senza guardare il prezzo (rigor check 10).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: il conto all'indietro lo fa il codice sulle leve che `dcf_recompute` e l'aritmetica del ponte hanno già rifatto; il modello riceve i numeri e ne dà solo il giudizio.
- **Una regola di valuta** (D-25): prezzo e risultato in valute diverse → nessuna scheda e nessun blocco, mai una conversione.
- **`recomputeDcf` risponde `ok: false`** con un tasso non sopra la crescita: `rateFor` parte da `terminalGrowth + 0,01` e restituisce `null` invece di lanciare.
- **Hydration**: la scheda formatta numeri con la lingua della pagina (`useLanguage().locale`), quindi non serve la guardia `mounted` (`AGENTS.md § Component Patterns`).
- **Un componente fratello di `<ReportShell>` stampa scuro** (gotcha 27): la scheda porta `.print-report`.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/implied-belief.test.ts` | ponte a multiplo (multiplo 8, driver 500, debito netto 1.000, azioni 100: valore 30; al prezzo 21 il multiplo implicito è 6,2 e il driver 387,5); col margine al 20 % il ribaltamento è a 26,25 (multiplo 7,25); DCF su FCFF: la scala dei flussi è `needed / EV` e il tasso trovato ridà `needed` entro lo 0,1 %; prezzo sopra ogni valore raggiungibile → tasso `null`; FCFE; ponte senza multiplo; una banca (driver 1.000, multiplo 1,1, capitale in eccesso 100, azioni 100, debito 0: valore 12; al prezzo 10 il multiplo implicito è 0,90, e 1,00 se l'eccesso è dimenticato); flussi coi primi anni negativi ([-300, -100, 100, 200, 300], crescita 2 %): un bersaglio raggiungibile ha un tasso; un ponte che non ridà il valore base entro l'1 % → `null`; senza ponte, con azioni 0 o con valore ≤ 0 → `null`; `isFarFromPrice` a 0,25 esatto è vero | dimenticare `excessCapital`; confrontare la famiglia con `"DCF"` maiuscolo; usare `bridge.intrinsicPerShare × shares` al posto di `needed` |
| Componente | `__tests__/implied-belief-card.test.tsx` | le righe per leva nelle due lingue; 0,92 e 0,88 si leggono diversi | una cifra decimale sul multiplo |
| Componente | i test di `AnalysisDetailBody` e `__tests__/deep-value-panel.test.tsx` | la scheda non si monta con `read.currencyMismatch`, senza prezzo, su «non so valutarla» | togliere la condizione su `currencyMismatch` |
| Prompt | `__tests__/deep-value-prompts-contract.test.ts` | il messaggio del report contiene PRICE-IMPLIED e FIGURES TO PRINT; con valute diverse PRICE-IMPLIED manca; su «non so valutarla» PRICE-IMPLIED manca e FIGURES non ha «buy target»; le cifre di FIGURES sono `formatEstimate` nella lingua | passare i numeri grezzi |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | cambiano (8) 1 (system), (8) 2 (primo messaggio) e l'istantanea del report «non so valutarla» della 11; la (8) 3 e ogni altro caso restano identici: diff letto a mano e riportato nel commit | — |
| Dizionario | `__tests__/translations*.test.ts` (o il test che fissa la parità EN/IT) | nessuna chiave `reverseDcf*` | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografia della pagina dell'analisi `GROUNDED` del seed a 1280 e 390.
- **Col comando, senza spesa** (regola 18): `/deep-value ENI.MI CE.MI --riusa-dataset`. Atteso: nei due report il sottotitolo «What must be true» porta le cifre del blocco PRICE-IMPLIED (una banca compresa: prima lì non c'era un numero del codice); le tre intestazioni degli scenari hanno le cifre delle card; il paragrafo sull'ipotesi che ribalta c'è se e solo se GAP è «far». La pagina del collaudo riporta le due sezioni 4 prima e dopo.
- **Dopo**: la stessa pagina del seed con la scheda nuova fra margine e controlli, a 1280 e 390, e in stampa. Non cambia nient'altro.
- **Impatto su chi usa l'app**: una scheda in più sulla pagina dell'analisi; il report nuovo cita numeri che il codice ha calcolato.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/valutazione.md` § 1.2 (il report): PRICE-IMPLIED e FIGURES TO PRINT; § 2.5 la scheda. Saldo atteso sotto +12 righe.
- `CLAUDE.md § Not yet present`: si toglie «No three-figure rule for the report's own prose» (D-224); «Last Updated».
- `AGENTS.md`: `implied-belief.ts` nella riga `report/`, `implied-belief-card` fra i componenti del report; saldo zero.
- `DESIGN.md`: niente (la scheda usa i pezzi che ci sono; il redesign la riprende).
- Indice: regola 8, la riga della 12a è già scritta.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Le lenti che ricevono le stesse cifre | 12b |
| Le ipotesi salvate contro i conti usciti dopo | 20 |
| Un controllo del codice sulle cifre della prosa | chiuso per scelta (§ 3): le cifre che contano le scrivono le card |
| L'aspetto definitivo della scheda | 08b2 |

---

`/implementa doc/evoluzioni/12a-giudizi.md` · Opus 5.6 · medium · M · cambia il prompt del report e rigenera tre casi del golden, col diff da leggere a mano.
