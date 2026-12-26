# 12a — I giudizi: che cosa bisogna credere, che cosa ribalta il verdetto, tre cifre nel testo

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 23 rilievi, 1 decisione.
> **Dipende da**: 11 unita (un'analisi «non so valutarla» non ha questa scheda). **La usano**: 12b (il golden), 13a (`solveLevers` col cambio), 17 (la misura 5 di T-219), 21 (il prezzo di `implied-belief-card.tsx` con `formatQuotedPrice`), 08b2 (l'aspetto della scheda).

## 1. Il problema oggi

L'owner (punto 8): quando la distanza dal mercato è grande, l'analisi deve dire che cosa bisognerebbe credere perché abbia ragione il prezzo di oggi, e quale singola assunzione ribalta il verdetto.

1. **«Che cosa deve essere vero» lo scrive il modello, e solo per un metodo.** Il report ha il sottotitolo «What must be true for the current price to be right» (`reportSections`, `lib/ai/deep-value-prompts.ts:284`, dentro la sezione 4), ma il numero che il codice gli dà esiste solo per un ponte EV/EBITDA: `computeImpliedExpectations` (`lib/grounding/anchors.ts:323`) restituisce `null` senza EBITDA, debito netto, minoranze o storia del multiplo, e la riga nel prompt (`lib/grounding/prompt-format.ts:319`) parla solo di «implied EBITDA». Su una banca (P/B), su un DCF, su una holding il modello fa il conto da sé: nessuno lo rifà.
2. **Niente dice quale ipotesi ribalta il verdetto.** Ricerca nel codice di `reverseDcf|breakeven|impliedWacc|solveFor|flip` in `lib`, `components`, `app`, `types`: solo dieci chiavi `reverseDcf*` morte nel dizionario (`lib/i18n/translations.ts:346-355`, più il commento di sezione alla 345), senza un uso. La griglia di sensibilità 3×3 mostra come si muove il valore, non dove il verdetto cambia. Solo lo Scettico, quando gira, dà un «numero che ribalta la conclusione».
3. **Le leve per fare il conto ci sono già tutte, dichiarate e rifatte dal codice**: il ponte (`ValuationBridge`: `driverValue`, `multiple?`, `netDebt`, `minorities`, `shares`, `excessCapital?`), i flussi del DCF (`DcfDeclaration`, rifatti da `recomputeDcf`, `lib/grounding/declared-levers.ts:54`). Manca solo chi le risolve all'indietro.
4. **La prosa del report scrive le stime con le cifre che vuole.** Le card usano `formatEstimate` (tre cifre significative, `lib/format-estimate.ts`); `resultJsonForPrompt` passa al report i numeri come sono salvati e il prompt non ha una regola sulle cifre: accanto a una card che dice 12,9 il testo può dire «12,90» (voce di `CLAUDE.md § Not yet present`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| A1 | Per ogni analisi con valori, un prezzo confrontabile e un ponte base risolvibile (§ 4.1), il codice calcola, sul metodo principale, il valore di ciascuna leva a cui il valore base eguaglia il prezzo di oggi. Senza ponte, con un ponte che non ridà il valore base entro l'1 %, o con un prezzo sotto la cassa netta non c'è né scheda né blocco PRICE-IMPLIED | `__tests__/implied-belief.test.ts` (multiplo, DCF su FCFF, DCF su FCFE, ponte senza multiplo, prezzo sotto la cassa netta); `__tests__/implied-belief-card.test.tsx` (niente scheda) |
| A2 | Lo stesso conto verso il prezzo d'acquisto dice quanto deve muoversi una sola leva perché il verdetto passi da «acquisto» a non acquisto o viceversa | stesso file |
| A3 | La scheda «Che cosa bisogna credere» è sulla pagina dell'analisi e sul pannello dal vivo, e dice se il prezzo è quello di oggi o quello salvato con l'analisi; non compare su un'analisi «non so valutarla» né con un prezzo in altra valuta | `__tests__/implied-belief-card.test.tsx`; la pagina del seed |
| A4 | Il report riceve quei numeri dal codice e li usa: nel sottotitolo «What must be true» non rifà il conto; se il prezzo dista almeno il 25 % dal valore base scrive anche il paragrafo sull'ipotesi che ribalta | golden (cambiano le istantanee (8) 1 e (8) 2 e quella del report «non so valutarla» nata con la 11; la (8) 3, la continuazione, resta identica); la corsa col comando |
| A5 | Nel report ogni valore per azione stimato (valori intrinseci, prezzi d'acquisto, controllo, griglia) è scritto a tre cifre significative, nel formato della lingua del report; prezzi, EPS, DPS pubblicati e previsti restano come sono | golden; la corsa col comando: le tre intestazioni degli scenari portano le cifre delle card |
| A6 | Per una società ciclica o legata a una materia prima, il report riporta il prezzo della materia prima implicito (o quello su cui poggia un livello del driver) solo se la valutazione l'ha scritto nel suo ragionamento, e com'è scritto lì; non lo calcola mai (D-299) | `__tests__/deep-value-prompts-contract.test.ts`; golden (8) 1; la corsa col comando su ENI.MI, confrontata col ragionamento salvato |
| A7 | Le dieci chiavi `reverseDcf*` morte spariscono, col loro commento | `git grep -n reverseDcf -- lib components app types __tests__` → nessun esito |

## 3. Decisioni

- **Adottata, ribaltabile**: T-221 (lo calcola il codice dalle leve dichiarate, senza campi nuovi nel JSON; la scheda c'è a qualunque distanza del prezzo, quando le leve si risolvono (A1, A3), il paragrafo nel report da 25 % in su).
- **D-299** (owner, 2026-12-26): per una società ciclica o legata a una materia prima, il report riporta il prezzo della materia prima implicito **solo** se la valutazione l'ha già scritto nel suo ragionamento (RATIONALE), e non lo calcola mai da sé. Quel numero resta del modello: il codice non lo rifà, e può mancare.
- **Adottate qui**:
  - Le leve risolte sono quelle del **metodo principale**: su un ponte a multiplo, il multiplo e il driver; su un DCF, il tasso di sconto e la scala dei flussi; su un ponte senza multiplo (somma delle parti, valore degli attivi), il driver. Se su un DCF i flussi non sono dichiarati o `recomputeDcf` non dà un valore, resta la sola leva del driver (il valore d'impresa, o del capitale su FCFE). Il metodo di controllo non si risolve.
  - **Fino alla 13a le leve non si risolvono su un ponte in un'altra valuta** (bilancio in dollari, azione in euro), con o senza multiplo: `solveLevers` restituisce `null` quando il ponte non ridà il valore base entro l'1 %. La stessa guardia esclude un DDM o un Residual Income il cui driver (il dividendo per azione, il patrimonio) non è il valore. La 13a applica il cambio dichiarato.
  - **Niente controllo nuovo** (i codici restano 25): le cifre delle intestazioni sono per chi legge, e i numeri che contano li mostrano le card, scritte dal codice. La regola delle tre cifre è del prompt, coi numeri già formattati passati al modello.
  - La scheda non sceglie «la» leva: le elenca. Sceglierla è un giudizio, e lo scrive il report.
  - **Il formato delle cifre** (2026-12-26): nella scheda la lingua dell'interfaccia; nei due blocchi del prompt sempre l'inglese col punto decimale, qualunque sia la lingua del report. Le cifre nella lingua del report le scrive il modello, come fa già con quelle del JSON e del dataset.
  - **Il prezzo nella scheda** (2026-12-26) è la cifra seguita dal codice della valuta («14,00 EUR», «350,00 GBp»), senza simbolo: `Intl` scrive `GBp` come sterline. La 21 lo passa a `formatQuotedPrice`.
  - **Una formula sola per il ponte** (2026-12-26): `bridgePerShare` di `lib/grounding/declared-levers.ts`, oggi privata, si esporta e la usa anche `solveLevers`.
  - **La guardia dell'1 % non ha tolleranza per l'arrotondamento** (2026-12-26): su un'azione da pochi centesimi la scheda può mancare anche con `dcf_recompute` verde (§ 5). Meglio nessuna leva che una risolta su un ponte che non torna.
  - **Su «non so valutarla» le regole del report non nominano il prezzo d'acquisto** (2026-12-26): la regola delle tre cifre e l'aggiunta alla :596 lo perdono (§ 4.3), come il resto del sistema dopo la 11.

## 4. La soluzione

### 4.1 `lib/report/implied-belief.ts` (puro, nuovo)

In `lib/grounding/declared-levers.ts` (:371) `bridgePerShare` diventa `export const`: la formula resta com'è (il driver non è moltiplicato per il multiplo, perché lì serve ai DCF).

```ts
import type { AnalystResult, DcfScenario } from "@/components/report/types";
import { bridgePerShare, recomputeDcf } from "@/lib/grounding/declared-levers";
import { methodFamily } from "@/lib/grounding/method-family";
import { formatBarePrice } from "@/lib/format";
import { formatEstimate } from "@/lib/format-estimate";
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
  // Not rounded: the card and the prompt print two decimals.
  return withoutFloatNoise((low + high) / 2);
}

/** The per-share value the bridge gives back; with no multiple the driver is already the value. */
const bridgeValue = (b: NonNullable<AnalystResult["base"]["bridge"]>): number =>
  bridgePerShare({ ...b, driverValue: (b.multiple ?? 1) * b.driverValue });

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
  // that does not give the base value back within 1% is not solved: its figures are in another currency,
  // or its driver is not the value (a DDM's DPS).
  if (Math.abs(bridgeValue(bridge) - base) / base > 0.01) return null;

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

Note per chi implementa: le famiglie di `methodFamily` sono minuscole (`"dcf"`, `lib/grounding/method-family.ts:15`). Su un DCF su FCFE il ponte ha debito netto e minoranze a zero (lo controlla `dcf_recompute`), quindi `needed` è già il valore del capitale. Con un margine del 100 % o più `verdictFlip` è `null`: il secondo blocco non c'è, né nella scheda né nel prompt.

Le cifre, nella scheda e nel prompt: i valori per azione si scrivono con `formatEstimate`; il multiplo con **due** decimali e «x» (su una banca 0,92 e 0,88 con una cifra sola sarebbero «0,9x invece di 0,9x»; i controlli lo scrivono già con `toFixed(2)`); il tasso con due decimali e «%»; il driver con `formatEstimate` seguito dall'unità del dataset per esteso (`result.units`), e con l'anno accanto all'etichetta solo se `bridge.driver` non lo contiene già: l'unità a schermo viene dalle chiavi che ci sono già (`groundingUnitBillions`, `groundingUnitMillions`, `groundingUnitThousands`), e con `result.units` assente o `"units"` non si scrive nessuna unità; la scala dei flussi come percentuale intera. La lingua delle cifre è quella dell'interfaccia nella scheda (§ 4.4) e sempre `"en-US"` nel prompt (§ 4.2, § 4.3).

### 4.2 Il testo per il report: `formatBeliefForPrompt`

Nello stesso modulo:

```ts
export function formatBeliefForPrompt(result: AnalystResult, price: number, mosPercent: number): string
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

Le righe delle leve sono «Multiple: 6.20x instead of 8.00x», «EBITDA 2027: 388 millions instead of 500 millions», «Discount rate: 8.40% instead of 7.50%», «Cash flows: 78% of the declared ones». Una leva con `implied: null` si scrive «Discount rate: no discount rate between the terminal growth and 60% gives this value».

- **Le cifre sono sempre in inglese, col punto decimale**, qualunque sia la lingua del report: `const PROMPT_LOCALE = "en-US"` nel modulo, passata a `formatEstimate`; multiplo e tasso con `toFixed(2)`; `<prezzo>` è `formatBarePrice(price)` seguito da `result.currency`, come la prima riga di `buildReportUserPrompt` (il chiamante ha già controllato `sameCurrency`); `<target>` è `formatEstimate(target, PROMPT_LOCALE)` seguito da `result.currency`.
- **L'unità del driver** è la parola inglese di `result.units` («388 millions instead of 500 millions»), con la stessa regola quando manca o è `"units"`; la traduce il report.
- **La variazione** è `|change|` in percentuale intera. Se arrotonda a 0 il primo paragrafo è la sola riga «The current price (<prezzo>) is at the base intrinsic value.», senza leve; il secondo paragrafo e la riga GAP restano.
- **La percentuale di GAP** ha un decimale, troncato e non arrotondato, dopo `withoutFloatNoise` sullo scarto già moltiplicato per 100 (con base 50 e prezzo 73,60 il conto dà 47,19999999999999 e si leggerebbe 47.1 invece di 47.2), così sotto la soglia non si legge mai 25.0.

Accanto, il blocco delle cifre da stampare (§ 4.3):

```ts
export function formatFiguresForPrompt(result: AnalystResult, isUnvaluable: boolean): string
```

### 4.3 Il prompt del report

`buildReportUserPrompt` (`lib/ai/deep-value-prompts.ts:621`) guadagna `priceImplied: string` e `figures: string`; li mette dopo `--- END ---` e prima di `methodRuleText`. Fra `--- END ---` e METHOD RULE vanno prima PRICE-IMPLIED e poi FIGURES TO PRINT, separati da una riga vuota; un blocco vuoto non lascia righe: con entrambi vuoti il testo fra `--- END ---` e METHOD RULE resta quello di oggi (`--- END ---\n\n<METHOD RULE>`). `reportRequest` (C-35) li costruisce: `formatBeliefForPrompt(result, currentPrice, mosPercent)` quando `sameCurrency(result.currency, currency)` **e l'analisi non è «non so valutarla»** (`run.unvaluable` assente), altrimenti stringa vuota; e `figures` con `formatFiguresForPrompt(result, isUnvaluable)` (su un'analisi «non so valutarla» coi soli valori intrinseci, senza «buy target»: lì gli scenari non hanno un prezzo d'acquisto e il blocco OUTCOME della 11 lo vieta):

```
--- FIGURES TO PRINT (per-share estimates, three significant figures, decimal point) ---
Bull: intrinsic <a> · buy target <b>
Base: intrinsic <c> · buy target <d>
Bear: intrinsic <e> · buy target <f>
Cross-check base intrinsic: <g>
```

La riga «Cross-check base intrinsic» si omette quando il risultato non ha `crossCheck`.

Ogni cifra è `formatEstimate(value, PROMPT_LOCALE)`: come in PRICE-IMPLIED, sempre in inglese col punto decimale (12.9 anche per un report in italiano o in francese). Nel formato della lingua del report le volta il modello, per la prima regola qui sotto. `lib/report/implied-belief.ts` lo importa la scheda, un componente client: non importa `lib/ai/deep-value-prompts.ts`.

`buildReportSystemPrompt` (:592) guadagna tre regole nell'elenco «Rules» (testo esatto):

```
- Every per-share ESTIMATE you write (an intrinsic value, a buy target, the cross-check's value, a cell of the sensitivity table) has three significant figures: the ones FIGURES TO PRINT lists have exactly its digits, the others are rounded the same way (12.9, never 12.90; 0.812; 1,290). A market price, a published EPS or DPS and every figure of the dataset keep the digits they have. A projected DPS, a rate, a multiple and a bridge amount keep the JSON's digits; inside the "What must be true" subsection they have PRICE-IMPLIED's digits. The user message writes its figures with a decimal point: write every figure in ${language}'s number format, never changing a digit.
- In "What must be true for the current price to be right" take every figure but a commodity price from PRICE-IMPLIED: do not solve anything yourself. When the message has no PRICE-IMPLIED block, say in one sentence that the level the price implies could not be computed, and give no figure of your own. The dataset's own "What must be true" line is a control on the historical median multiple: do not quote it in this subsection, and do not follow the dataset's instruction to reverse-engineer the price from it. Judge whether what it would take is plausible. For a commodity or cyclical name, when RATIONALE states the commodity price the current price implies, or the one a driver level rests on, report it here as RATIONALE states it; never derive one.
- When PRICE-IMPLIED's GAP reads "far", add to that subsection a paragraph headed "The assumption that flips the verdict": name the ONE lever of PRICE-IMPLIED you judge most likely to move as far as the flip needs, say why, and what evidence in the next reported period would show it moving.
```

Tre righe che ci sono già cambiano, perché oggi ordinano il contrario: alla :596 «Every figure you write for a scenario, a bridge, an assumption, the cross-check, the sensitivity grid or the dividend path is the JSON's figure» si aggiunge «; the per-share estimates among them (intrinsic values, buy targets, the cross-check's value, the sensitivity cells) are written with three significant figures (see Rules), every other figure with the digits the JSON has»; alla :599 dall'elenco «(the cross-check, what must be true for the current price, the sensitivity, the dividend path)» esce «what must be true for the current price» e in coda alla frase entra «; what must be true for the current price comes from PRICE-IMPLIED (a commodity price only from RATIONALE)»; alla :612, nella parentesi dei nomi che il report non deve mai scrivere, entrano, subito dopo METHOD RULE, `PRICE-IMPLIED`, `FIGURES TO PRINT` e `GAP`.

Con `unvaluable: true` (il parametro che la 11 dà a `buildReportSystemPrompt`) la prima regola si scrive senza «a buy target, » e l'aggiunta alla :596 senza «buy targets, »: lì un prezzo d'acquisto non c'è, e il caso «non so valutarla» del golden continua a non contenere «buy target» se non nella frase che lo nega. Il resto delle tre regole e delle tre righe è identico nei due casi.

Nel sottotitolo di `reportSections` (:284) la frase «SOLVE FOR WHAT MUST BE TRUE at your independently-anchored (history + peers) base multiple: the EBITDA/earnings level, or — for a commodity/cyclical name — the commodity price (once you FIX the multiple, per rigor check 10), that the current price would require to be correct» diventa «REPORT WHAT MUST BE TRUE, from PRICE-IMPLIED: the level of each lever the current price would require». Il prezzo della materia prima esce da questa frase, che lo faceva risolvere al report, e resta nella seconda regola, solo dal ragionamento (D-299). Cambia anche l'esempio fra parentesi: «(e.g. "for the current price to be right the multiple would have to be 6.20x instead of 8.00x, the rest as valued — I judge this [plausible/unlikely] because …")»; le due interpolazioni italiane dell'esempio spariscono. Il resto del sottotitolo resta. Con `priceImplied` vuota (valute diverse, nessun ponte, un prezzo sotto la cassa netta) vale la frase della regola sul blocco assente.

Il prompt della valutazione (`ANALYTICAL_RIGOR_BLOCK`, rigor check 10) non si tocca: lì il prezzo resta un controllo e mai un ingresso, ed è lì che la valutazione scrive, per una società ciclica, il prezzo della materia prima implicito che il report può riportare.

### 4.4 La scheda

`components/report/implied-belief-card.tsx`: `<ImpliedBeliefCard result={…} price={…} currency={…} mosPercent={…} priceSource={"live" | "analysis"} />`, dentro un `.print-report`. `priceSource` dice da dove viene il prezzo: con `"live"` i testi dicono «il prezzo di oggi», con `"analysis"` «il prezzo dell'analisi». Due blocchi con l'etichetta in maiuscolo (`DESIGN.md`, Label Doctrine):

- **«Perché abbia ragione il prezzo di oggi»**: «Il prezzo (<prezzo>) è il <x>% <sotto|sopra> il valore stimato. Basterebbe una sola di queste:» e una riga per leva («Multiplo: 6,20x invece di 8,00x», «EBITDA 2027: 388 milioni invece di 500 milioni», «Tasso di sconto: 8,40% invece di 7,50%», «Flussi di cassa: il 78% di quelli stimati»).
- **«Che cosa ribalta il verdetto»**: «Con una sola di queste il prezzo d'acquisto raggiunge il prezzo di oggi:» e le righe.

**Le cifre della scheda** sono nella lingua dell'interfaccia (`locale` di `useLanguage()`): `formatEstimate(value, locale)` per il driver; multiplo e tasso con `Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })`; il prezzo con `Intl.NumberFormat(locale, priceDigits(price))` (`lib/format.ts`), uno spazio non separabile (`\u00a0`) e il codice di `currency`: «14,00 EUR», «350,00 GBp».

Con `priceSource="live"` la scheda chiude con la riga `beliefReportPrice`: il report è scritto col prezzo della corsa, e le sue cifre possono essere diverse da quelle della scheda.

Si monta in `components/analysis-detail-body.tsx` dopo `MarginReliabilityCard` e prima di `ValuationChecksCard` (:221), e in `components/deep-value-panel.tsx` dopo la sua `MarginReliabilityCard` (:443), solo quando `read` c'è, `read.price != null` e `!read.currencyMismatch`. La pagina passa `price={ready.value}`, `currency={ready.currency}` e `priceSource={ready.source}`, come a `ValuationChecksCard`; il pannello, che legge sempre il prezzo salvato sulla riga, passa `runPrice`, `runCurrency ?? ""` e `"analysis"`. Quando `impliedBelief` è `null` (A1) il componente non mostra niente. Non ha stato né richieste. Chiavi i18n (EN / IT): `impliedBeliefTitle` «What you would have to believe» / «Che cosa bisogna credere»; `impliedBeliefPriceRight` «For {when} to be right» / «Perché abbia ragione {when}»; `beliefToday` «today's price» / «il prezzo di oggi»; `beliefAtAnalysis` «the price at analysis» / «il prezzo dell'analisi»; `impliedBeliefOneOf` «The price ({price}) is {pct}% {side} the estimated value. One of these alone would do:» / «Il prezzo ({price}) è il {pct}% {side} il valore stimato. Basterebbe una sola di queste:»; `beliefSideBelow` «below» / «sotto»; `beliefSideAbove` «above» / «sopra»; `impliedBeliefAtValue` «The price is at the estimated value.» / «Il prezzo è pari al valore stimato.»; `impliedBeliefFlip` «What flips the verdict» / «Che cosa ribalta il verdetto»; `impliedBeliefFlipOneOf` «The buy price lands on {when} with one of these alone:» / «Con una sola di queste il prezzo d'acquisto raggiunge {when}:»; `beliefReportPrice` «The report's own figures use the price of the day it was written.» / «Le cifre nel testo del report usano il prezzo del giorno in cui è stato scritto.»; `beliefLeverMultiple` «Multiple» / «Multiplo»; `beliefLeverRate` «Discount rate» / «Tasso di sconto»; `beliefLeverFlows` «Cash flows: {pct}% of the estimated ones» / «Flussi di cassa: il {pct}% di quelli stimati»; `beliefInsteadOf` «{implied} instead of {declared}» / «{implied} invece di {declared}»; `beliefNoRate` «no discount rate gives this value» / «nessun tasso di sconto dà questo valore». La riga del driver usa l'etichetta dichiarata (`bridge.driver`) al posto di una chiave. `{when}` è `beliefToday` o `beliefAtAnalysis`, secondo `priceSource`. `{side}` è `beliefSideBelow` con `change < 0`, altrimenti `beliefSideAbove`. `{pct}` di `impliedBeliefOneOf` è `|change|` in percentuale intera; se arrotonda a 0 il primo blocco mostra solo `impliedBeliefAtValue`, senza leve; il secondo blocco resta. Le dieci chiavi `reverseDcf*` e il commento di sezione si tolgono da tipo, `en` e `it`.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: `solveLevers` legge il risultato salvato e il prezzo del giorno; il prezzo era già nel prompt del report come «authoritative market price» e resta un controllo. Niente del blocco PRICE-IMPLIED entra nel prompt della valutazione, che fissa i numeri prima e senza guardare il prezzo (rigor check 10).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: il conto all'indietro lo fa il codice sulle leve che `dcf_recompute` e l'aritmetica del ponte hanno già rifatto; il modello riceve i numeri e ne dà solo il giudizio.
- **Una regola di valuta** (D-25): prezzo e risultato in valute diverse → nessuna scheda e nessun blocco, mai una conversione.
- **`recomputeDcf` risponde `ok: false`** con un tasso non sopra la crescita: `rateFor` parte da `terminalGrowth + 0,01` e restituisce `null` invece di lanciare.
- **La guardia dell'1 % è la soglia del controllo del ponte** (`ARITHMETIC_TOLERANCE`, `lib/grounding/postcheck.ts:157`), senza tolleranza per l'arrotondamento: su un'azione da pochi centesimi un valore scritto con due decimali può togliere la scheda. Su un ponte a multiplo lì è rosso anche il controllo del ponte; su un DCF `dcf_recompute` può accettare lo stesso scarto come arrotondamento, e la scheda manca comunque. Accettato.
- **Sotto i 240 s** (regola 16): cambiano le due richieste del report (`report1`, `report2`): alcune centinaia di token in più in ingresso e, nella prima metà, al più un paragrafo in più in uscita. Durata attesa come oggi, sotto i 240 s. Non hanno leva (D-152): se una li passa nelle sei run che chiudono la 17, ci si ferma e lo si dice all'owner.
- **Hydration**: la scheda formatta numeri con la lingua della pagina (`useLanguage().locale`), quindi non serve la guardia `mounted` (`AGENTS.md § Component Patterns`).
- **Un componente fratello di `<ReportShell>` stampa scuro** (gotcha 27): la scheda porta `.print-report`.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/implied-belief.test.ts` | ponte a multiplo (multiplo 8, driver 500, debito netto 1.000, azioni 100: valore 30; al prezzo 21 il multiplo implicito è 6,2 e il driver 387,5); col margine al 20 % il ribaltamento è a 26,25 (multiplo 7,25); DCF su FCFF: la scala dei flussi è `needed / EV` e il tasso trovato ridà `needed` entro lo 0,1 %; prezzo sopra ogni valore raggiungibile → tasso `null`; FCFE; ponte senza multiplo; una banca (driver 1.000, multiplo 1,1, capitale in eccesso 100, azioni 100, debito 0: valore 12; al prezzo 10 il multiplo implicito è 0,90, e 1,00 se l'eccesso è dimenticato); flussi coi primi anni negativi ([-300, -100, 100, 200, 300], crescita 2 %): un bersaglio raggiungibile ha un tasso; un ponte a multiplo che non ridà il valore base entro l'1 % → `null`; un DCF su FCFF e una somma delle parti col ponte in un'altra valuta (EV 10.000, debito 2.000, azioni 100, valore dichiarato 72) → `null`; un DDM col DPS come driver → `null`; un DCF senza `dcf` → una sola leva `driver`; senza ponte, con azioni 0 o con valore ≤ 0 → `null`; un prezzo sotto la cassa netta (multiplo 8, driver 500, debito netto −1.000, minoranze 0, azioni 100: valore 50; prezzo 9) → `impliedBelief` `null` e `formatBeliefForPrompt` vuota, anche se `verdictFlip` col margine al 20 % ha un esito; `isFarFromPrice` a 0,25 esatto è vero; `formatBeliefForPrompt`: col prezzo pari al valore il primo paragrafo è la sola riga senza leve, uno scarto del 24,96 % si scrive 24.9 e «not far», uno del 47,2 % (base 50, prezzo 73,60) si scrive 47.2, con `units` assente o `"units"` nessuna unità; le cifre dei due blocchi hanno il punto decimale (al prezzo 21 le righe «Multiple: 6.20x instead of 8.00x» e il prezzo «21.00 EUR»; un valore 12,9 è «12.9»); con margine 100 `verdictFlip` è `null` e il secondo paragrafo non c'è; `formatFiguresForPrompt` senza `crossCheck` non ha la riga del controllo | dimenticare `excessCapital`; saltare la guardia quando manca il multiplo; arrotondare la percentuale di GAP invece di troncarla; confrontare la famiglia con `"DCF"` maiuscolo; usare `bridge.intrinsicPerShare × shares` al posto di `needed`; togliere `needed > 0`; troncare senza `withoutFloatNoise`; `PROMPT_LOCALE` a `"it-IT"`; chiamare `bridgePerShare` senza moltiplicare il driver per il multiplo |
| Componente | `__tests__/implied-belief-card.test.tsx` | le righe per leva nelle due lingue, con le cifre di quella lingua (in italiano «6,20x» e «14,00 EUR», in inglese «6.20x» e «14.00 EUR»); un prezzo di 350 `GBp` si legge «350,00 GBp»; 0,92 e 0,88 si leggono diversi; `units` assente → nessuna unità; le due provenienze del prezzo: «il prezzo di oggi» con la riga di chiusura, «il prezzo dell'analisi» senza; col prezzo pari al valore c'è `impliedBeliefAtValue` senza leve, e il secondo blocco resta; con `impliedBelief` `null` (senza ponte, o prezzo sotto la cassa netta) la scheda non mostra niente | una cifra decimale sul multiplo; scrivere le cifre con `toFixed` invece che con `locale`; scrivere il prezzo col formato di valuta di `Intl`; ignorare `priceSource`; mostrare il secondo blocco quando `impliedBelief` è `null` |
| Componente | i test di `AnalysisDetailBody` e `__tests__/deep-value-panel.test.tsx` | la scheda non si monta con `read.currencyMismatch`, senza prezzo, su «non so valutarla» | togliere la condizione su `currencyMismatch` |
| Prompt | `__tests__/deep-value-requests.test.ts` (nato con la 10) | su un `resultJson` col ponte base `reportRequest` mette PRICE-IMPLIED e FIGURES TO PRINT; con valute diverse PRICE-IMPLIED manca; su «non so valutarla» PRICE-IMPLIED manca e FIGURES non ha «buy target»; le cifre di FIGURES sono a tre cifre significative col punto decimale anche con `language` «Italiano» e «Français» (12,94 esce «12.9») | togliere `sameCurrency`; togliere la condizione su `run.unvaluable`; passare i numeri grezzi |
| Prompt | `__tests__/deep-value-prompts-contract.test.ts` | i due blocchi stanno dopo `--- END ---` e prima della METHOD RULE; con `priceImplied` vuota non resta un'intestazione; il sistema porta le tre regole; contiene, parola per parola, «For a commodity or cyclical name, when RATIONALE states the commodity price the current price implies, or the one a driver level rests on, report it here as RATIONALE states it; never derive one.», e non contiene più «the commodity price (once you FIX the multiple» | mettere i due blocchi dopo il dataset; togliere la frase sulla materia prima; lasciare nel sottotitolo la frase «SOLVE FOR WHAT MUST BE TRUE» |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | cambiano (8) 1 (system: le tre regole, con la frase sulla materia prima di D-299, e il sottotitolo), (8) 2 (primo messaggio) e l'istantanea del report «non so valutarla» della 11; la (8) 3 e ogni altro caso restano identici: diff letto a mano e riportato nel commit. `RESULT_JSON` guadagna `base.bridge` (`driver` "EBITDA 2025", `driverValue` 250, `driverYear` 2025, `multiple` 6.6, `netDebt` 400, `minorities` 0, `shares` 100, `intrinsicPerShare` 12.5) e `units: "millions"`. Con `const result = readSavedResult(RESULT_JSON) as AnalystResult`, il caso (8) passa `priceImplied: formatBeliefForPrompt(result, PRICE, MOS)` e `figures: formatFiguresForPrompt(result, false)`; il caso «non so valutarla» della 11 passa `priceImplied: ""` e le cifre senza buy target (`isUnvaluable` vero), e l'asserzione della 11 su «buy target» in quel caso resta verde | lasciare «a buy target» nella regola delle tre cifre, o «buy targets» nell'aggiunta alla :596, anche con `unvaluable: true` |
| Dizionario | `__tests__/i18n-keys.test.ts` | le chiavi nuove della scheda (`impliedBelief*`, `belief*`) entrano in `NEW_KEYS` (presenti e non vuote in EN e IT; la parità la impone già il tipo `Translations`); un caso nuovo: nessuna chiave di `translations.en` né di `translations.it` comincia con `reverseDcf` | lasciare una chiave `reverseDcf*` nel tipo e nei due dizionari |

Le chiamate a `buildReportUserPrompt` che non provano i due blocchi ricevono `priceImplied: ""` e `figures: ""`: `__tests__/deep-value-prompts-contract.test.ts` (:257, :579), `__tests__/deep-value-prompts-grounding.test.ts` (:138), `__tests__/prices-under-one.test.tsx` (:93).

## 7. Il collaudo

- **A**: `ci:local` verde; fotografia, a 1280 e 390, della pagina dell'analisi `GROUNDED` del seed e di quella della banca (`TICKERS.bank`, P/B col capitale in eccesso).
- **Col comando, senza spesa** (regola 18): `/deep-value ENI.MI CE.MI --riusa-dataset`. Atteso: nei due report il sottotitolo «What must be true» porta le cifre del blocco PRICE-IMPLIED (una banca compresa: prima lì non c'era un numero del codice); le tre intestazioni degli scenari hanno le cifre delle card, col separatore decimale della lingua del report; il paragrafo sull'ipotesi che ribalta c'è se e solo se GAP è «far». Su ENI.MI si apre il ragionamento salvato (`valuationMemo`): se scrive il prezzo del petrolio implicito, o quello su cui poggia l'EBITDA, il sottotitolo lo riporta con la stessa cifra; se non lo scrive, nel sottotitolo non c'è nessun prezzo di materia prima (D-299). La pagina del collaudo riporta le due sezioni 4 prima e dopo.
- **Dopo la corsa col comando**: con l'app avviata sul file delle prove (porta 3200, come nella 10) si fotografano le pagine delle analisi nuove di ENI.MI e CE.MI a 1280 e 390; su ENI.MI, se il metodo principale è il DCF che il suo profilo chiede, la scheda mostra tasso di sconto e flussi.
- **Dopo**: le stesse due pagine del seed con la scheda nuova fra margine e controlli, a 1280 e 390, e in stampa. Sulla pagina di ORNT, un DCF senza ponte, la scheda non c'è: si verifica. Non cambia nient'altro.
- **Impatto su chi usa l'app**: una scheda in più sulla pagina dell'analisi; il report nuovo cita numeri che il codice ha calcolato.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/valutazione.md` § 1.1 (il punto «The report reads its numbers as final»): PRICE-IMPLIED e FIGURES TO PRINT, sempre in inglese col punto decimale, e il prezzo della materia prima riportato solo dal ragionamento della valutazione (D-299); § 2.5 la scheda. Saldo atteso sotto +12 righe.
- `CLAUDE.md`: § Not yet present, si toglie «No three-figure rule for the report's own prose» (D-224; −133 caratteri); § Next Priorities, «Live:» perde la 12a (−5); «Last Updated» sostituita, ≤ 1.100 caratteri (D-21). Saldo atteso: sotto +100 caratteri sulla misura d'inizio sessione.
- `AGENTS.md`: `implied-belief.ts` nella riga `report/`, `implied-belief-card` fra i componenti del report; saldo zero.
- `DESIGN.md`: niente (la scheda usa i pezzi che ci sono; il redesign la riprende).
- Indice: regola 8, la riga della 12a è già scritta; § 6, C-47 nel codice coi nomi scritti.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Le lenti che ricevono le stesse cifre | 12b |
| Le ipotesi salvate contro i conti usciti dopo | 20 |
| Un controllo del codice sulle cifre della prosa | chiuso per scelta (§ 3): le cifre che contano le scrivono le card |
| Il prezzo della materia prima implicito calcolato dal codice | chiuso per scelta dell'owner (D-299): servirebbe un campo nuovo nel JSON, che T-221 esclude |
| Il prezzo della scheda con `formatQuotedPrice` | 21 |
| L'aspetto definitivo della scheda | 08b2 |

---

`/implementa doc/evoluzioni/12a-giudizi.md` · Opus 5.6 · medium · M · cambia il prompt del report e rigenera tre casi del golden, col diff da leggere a mano.
