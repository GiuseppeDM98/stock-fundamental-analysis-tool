# 13b — Banche e assicurazioni: sei righe nuove e il capitale in eccesso rifatto dal codice

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 20 rilievi, nessuna decisione.
> **Dipende da**: 13a unita (`intangibleAssets` e `tbv_derived` esistono, il contratto è a 6). **La usano**: 14 (il golden), 17 (i lotti con banche e assicurazioni).

Oggi il capitale in eccesso di una banca o di un'assicurazione entra nel valore così come il modello lo dichiara: è l'unica cifra del ponte di un finanziario che il codice somma senza poterla rifare.

## 1. Il problema oggi

1. **Il capitale in eccesso è dichiarato, sommato e mostrato, mai verificato.** Il prompt lo definisce (`FINANCIAL_PROFILE_BLOCK`, `lib/ai/deep-value-prompts.ts:216`: «only capital above what the company itself targets … Declare the amount in the bridge as "excessCapital" … 0 when the company states no target. Never count the whole buffer»); il conto del ponte lo somma (`lib/grounding/postcheck.ts:319`); `checkBankBook` (`lib/grounding/declared-levers.ts:297`) lo usa solo per ricomporre il patrimonio (`book = driverValue + excess`) e `checkOneNetIncome` (:254) per ciò che rende. Nessuna riga confronta l'importo con qualcosa: il commento di `components/report/types.ts:34-36` lo dice («the code cannot verify its amount»), e `CLAUDE.md § Not yet present` lo elenca. Il buco concreto: `checkBankBook` controlla la **somma** driver + eccesso contro il patrimonio tangibile, quindi una quota **spostata** dal driver all'eccesso passa, e sposta il valore (l'eccesso vale 1, il driver vale il multiplo: con un multiplo sotto 1 gonfia).
2. **Il dataset non ha le cifre su cui misurarlo.** `git grep -n "riskWeighted\|nonPerforming\|feeIncome\|contractualServiceMargin\|capitalTarget\|solvencyCapitalRequirement" lib types components app` non trova niente. Le righe di un finanziario sono otto (`FINANCIAL_ROWS`, `lib/grounding/method-rule.ts:96`): c'è il coefficiente CET1 e l'indice Solvency II, non gli attivi ponderati, non il requisito, non l'obiettivo che la società si dà.
3. **Mancano tre righe che servono a normalizzare il rendimento.** Il blocco del profilo chiede di normalizzare il costo del rischio e l'ambiente dei tassi (:215) e il dataset non porta né i crediti deteriorati (che dicono se gli accantonamenti devono ancora arrivare) né le commissioni (la parte dei ricavi che non segue i tassi); per un'assicurazione vita manca il margine dei contratti (IFRS 17), utile non ancora guadagnato che non sta nel patrimonio tangibile.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| B1 | Su un finanziario la ricerca raccoglie sei righe nuove: attivi ponderati per il rischio, crediti deteriorati (rapporto), commissioni nette, margine dei contratti assicurativi, requisito di capitale Solvency II, obiettivo di capitale dichiarato | `__tests__/research-contract.test.ts` (esempio ↔ schema, «the statements by profile») |
| B2 | Le sei righe si leggono anche da un incolla, si salvano, si rileggono, si fondono e si vedono nella tabella del dataset solo quando hanno un valore | `__tests__/grounding-extract-contract.test.ts`, `__tests__/merge-datasets.test.ts`, `e2e/pages.spec.ts` |
| B3 | Il codice rifà il tetto del capitale in eccesso: banca (CET1 − obiettivo) × attivi ponderati; assicurazione (Solvency II − obiettivo) × requisito; all'ultimo esercizio | `__tests__/gates-by-profile.test.ts`, `describe("the excess capital a bank or an insurer declares")` |
| B4 | Un capitale in eccesso dichiarato sopra il tetto (oltre il 3 %), a valute confrontabili, rende rosso `justified_ptbv`; dichiarato quando al dataset manca, per quell'anno, una delle tre cifre del tetto (il coefficiente, l'obiettivo, gli attivi ponderati o il requisito), anche, pure quando il dataset non ha storia del RoTE e il multiplo non è a formula | stesso file |
| B5 | Un capitale in eccesso a zero o assente non cambia l'esito del controllo; un'analisi salvata col contratto ≤ 6 non è giudicata su questo punto; con due valute senza un cambio dichiarato, o con quella del dataset ignota, un eccesso dichiarato non si confronta col tetto: il controllo non è mai verde e il dettaglio dice «excess not compared» (una cifra mancante del tetto resta rossa anche lì) | stesso file |
| B6 | Il prompt della valutazione e delle lenti di un finanziario dice il tetto e che il codice lo rifà; quello degli altri profili non cambia di un carattere | golden: cambiano il caso (10) e ogni caso che porta `FINANCIAL_PROFILE_BLOCK`; nessun altro |
| B7 | La pagina dell'analisi della banca del seed mostra, nella scheda dei controlli, la riga del tetto accanto al capitale in eccesso dichiarato | `e2e/pages.spec.ts`; fotografia del collaudo |

## 3. Decisioni

- **Dell'owner**: D-234 (le righe nuove e il controllo); **D-285** (2026-12-26, davanti a questa spec: una **sesta riga**, il requisito di capitale Solvency II, perché il codice rifaccia l'eccesso anche su un'assicurazione; scelta contro «mostrato come non verificato» e «su un'assicurazione vale zero»).
- **Adottate qui, ribaltabili** (T-255):
  - Il controllo vive **dentro `justified_ptbv`**, come terza parte accanto all'utile e al patrimonio: i codici restano 25 e nessun elenco di codici cambia (la 13a ha fatto lo stesso con la RAB dentro `lever_basis`).
  - I crediti deteriorati sono un **rapporto** (`nplRatio`, lordo, in punti percentuali, come la società lo pubblica), non un importo: è la forma in cui le banche lo pubblicano e in cui si confronta fra anni.
  - L'obiettivo è **un numero solo**, `capitalTarget`, in punti percentuali: il livello di CET1 per una banca, l'indice Solvency II per un'assicurazione; quando la società dichiara un intervallo, l'estremo basso, per entrambe. A quale dei due coefficienti si riferisce lo dice la sua grandezza: un obiettivo Solvency II non sta mai sotto il 50 %, uno sul CET1 mai sopra. Un obiettivo da 5 a meno di 50 si legge quindi sempre sul CET1, anche su un'assicurazione: lì mancano CET1 e attivi ponderati, il tetto non si calcola e un eccesso dichiarato è rosso (2026-12-26).
  - Attivi ponderati, requisito, margine dei contratti e obiettivo si raccolgono **solo per l'ultimo esercizio** (il controllo legge quello); crediti deteriorati e commissioni per gli ultimi `PROFILE_ROWS_YEARS`.
  - Un eccesso dichiarato **senza tetto calcolabile è rosso**, non «non verificabile»: il prompt dice di dichiarare 0 quando al dataset manca una delle tre cifre del tetto, quindi un importo sopra zero è una regola violata che il codice vede.
  - Con due valute senza un cambio dichiarato, o con quella del dataset ignota, l'importo **non si confronta** col tetto (come il driver in `checkBankBook`): il controllo resta «non verificabile» e lo dice. Una cifra mancante del tetto resta rossa anche lì: non confronta importi.
  - Un obiettivo **sotto 5** è una frazione (0,13 per 13 %, 1,8 per 180 %) o un cuscino sopra il requisito, non un livello: vale come mancante, perché darebbe un tetto molte volte più alto del vero.
  - La nota sotto il riepilogo non dice che l'eccesso è stato confrontato né che rispetta il tetto: rimanda ai controlli, e resta vera in ogni caso.
  - L'etichetta del controllo **non cambia** («Justified multiple against the reported RoTE and tangible book») (2026-12-26): l'eccesso lo dice il dettaglio, stampato accanto, come già l'utile dichiarato e il P/E di controllo.
  - Il contratto passa da 6 a **7**: il tetto si giudica dal 7 in su.

## 4. La soluzione

### 4.1 Le sei righe

| Campo | Prospetto | Monetario | Chi |
|---|---|---|---|
| `riskWeightedAssets` | `balance` | sì | banca |
| `nplRatio` | `balance` | no (punti percentuali) | banca |
| `feeIncome` | `income` | sì | banca, gestore |
| `contractualServiceMargin` | `balance` | sì | assicurazione |
| `solvencyCapitalRequirement` | `balance` | sì | assicurazione |
| `capitalTarget` | `balance` | no (punti percentuali) | entrambe |

Per ciascuna, negli stessi punti in cui la 09g ha messo le sue dieci e la 13a `intangibleAssets`:

- `types/grounding.ts` `FiscalYearFinancials`, dopo `solvencyRatio`:

```ts
  riskWeightedAssets: number | null; // banks, year end
  nplRatio: number | null; // gross non-performing exposures over gross customer loans, as the bank reports it
  feeIncome: number | null; // net fee and commission income
  contractualServiceMargin: number | null; // insurers, IFRS 17, year end: profit not yet earned
  solvencyCapitalRequirement: number | null; // insurers, Solvency II, year end
  capitalTarget: number | null; // the level of its capital ratio the company says it steers by, CET1 (bank) or Solvency II (insurer); the low end when it states a range
```

- `lib/grounding/schema.ts` `financialsRowSchema`: le sei con `nullableNumber.default(null)`.
- `types/dataset.ts`: `STATEMENT_FIELD_KIND` (colonna «Prospetto»); `PROFILE_FIELDS` guadagna le sei (così i loro `null` non entrano nel prompt, `lib/grounding/prompt-format.ts:86`, la tabella le mostra solo se valorizzate, `components/report/dataset-tables.tsx:73`, e la fusione le riempie una per una, `lib/datasets/merge-sources.ts:68`).
- `lib/datasets/merge-sources.ts` `MONETARY_FINANCIAL_FIELDS`: le quattro monetarie.
- `lib/ai/research-schema.ts` (riga `financials`) e `FINANCIALS_EXAMPLE` (`lib/ai/research-prompt.ts:45-76`): le sei chiavi, a `null` nell'esempio.
- `lib/ai/grounding-extract-schema.ts`: `feeIncome` nel conto economico; le altre cinque nello stato patrimoniale; tutte in `fullFinancialsRowSchema`. `toFullFinancialsRow` (`app/api/ai/grounding/extract/route.ts:108-139`) le copia campo per campo (qui `tsc` avvisa).
- **Dove nessun errore avvisa** se una riga manca: `MONETARY_FINANCIAL_FIELDS` (un importo dimenticato non si riscala in una fusione con unità diverse), `PROFILE_FIELDS`, `FIELD_LABEL_KEY` (l'etichetta esce `undefined`), `RATIOS` (un rapporto esce senza decimali), `FINANCIAL_ROWS`. Le righe scritte a mano nei test: `__tests__/grounding-test-helpers.ts:38-40`, `__tests__/fixtures/dataset-fenicottero.ts:35`, `__tests__/research-parts.test.ts:45-47`, `__tests__/grounding-extract-route.test.ts:41`, `:126`, `:129`; `__tests__/grounding-schema.test.ts:62` conta `PROFILE_FIELDS` (10 oggi, 11 dopo la 13a, 17 qui).
- `lib/grounding/method-rule.ts:96` `FINANCIAL_ROWS`: le sei in coda (un dataset che ha solo quelle non è «senza le righe del profilo»).
- `components/report/dataset-tables.tsx`: `FIELD_LABEL_KEY` (sei chiavi nuove del dizionario), `RATIOS` (:67) guadagna `nplRatio` e `capitalTarget`.
- Dizionario (`lib/i18n/translations.ts`, accanto alle etichette delle righe per profilo): «Risk-weighted assets» / «Attivi ponderati per il rischio»; «Non-performing loans, gross ratio (%)» / «Crediti deteriorati, rapporto lordo (%)»; «Net fees and commissions» / «Commissioni nette»; «Contractual service margin» / «Margine dei contratti assicurativi»; «Solvency capital requirement» / «Requisito di capitale (Solvency II)»; «Stated capital target (%)» / «Obiettivo di capitale dichiarato (%)». I due rapporti portano «(%)» come gli altri della tabella: la cella stampa il numero nudo.
- `scripts/seed-e2e.ts` `bankWebDataset` (:461-517): `nplRatio` 3.2 / 2.9 / 2.6, `feeIncome` 180 / 190 / 200; sul solo 2025 `riskWeightedAssets: 5000`, `capitalTarget: 13`. Con `cet1Ratio` 15.2 il tetto è (15,2 − 13) % × 5.000 = 110, e lo scenario del seed (`excessCapital: 60`, :519-524) resta verde.
- `__tests__/fixtures/dataset-airone.ts` riceve gli stessi valori: `nplRatio` 3.2 / 2.9 / 2.6, `feeIncome` 180 / 190 / 200, sul solo 2025 `riskWeightedAssets: 5000` e `capitalTarget: 13`, e gli `intangibleAssets` che la 13a ha messo nel solo seed. Così il suo commento, che la dice uguale alla banca del seed, torna vero. Il caso (10) del golden cambia quindi nel blocco del profilo e nelle righe del dataset.

### 4.2 La ricerca e l'incolla

`PROFILE_COLLECT.financial` (`lib/ai/research-prompt.ts:133`, nella forma che la 13a gli lascia): le due righe «for a bank» e «for an insurer» diventano

```
- for a bank: netInterestIncome; feeIncome (net fee and commission income); costIncome
  (cost/income ratio); costOfRisk (loan-loss provisions over customer loans, in percentage
  points: 45 basis points is 0.45); nplRatio (gross non-performing exposures over gross customer
  loans, in percentage points, as the bank reports it); cet1Ratio (CET1 ratio, fully loaded when
  both are given);
- for an insurer: combinedRatio (property & casualty); solvencyRatio (Solvency II ratio); for an
  asset manager: feeIncome (net commissions);
- for the LAST fiscal year only (null on the other years):
  riskWeightedAssets (a bank's, in the dataset's unit);
  solvencyCapitalRequirement (an insurer's SCR, in the dataset's unit).
  Convert their scale to the dataset's (billions to millions) before writing them. As a check
  only, never as a source: the ratio times the figure (CET1 ratio × riskWeightedAssets,
  Solvency II ratio × solvencyCapitalRequirement) is of the same order as the company's equity;
  a thousand times apart means the wrong scale;
  contractualServiceMargin (an insurer's IFRS 17 CSM at year end, net of reinsurance when both
  are given);
  capitalTarget, in percentage points: the level of its capital ratio the company says it steers
  by. For a bank the CET1 ratio it targets, as a LEVEL (13 for 13%), never the regulatory
  minimum; a buffer stated as a distance over the requirement (250 basis points above it) is not
  a level: null, unless the company also states the CET1 level it leads to; when it states a
  range, the LOWER end, as for an insurer. For an insurer the LOWER end of its stated Solvency II
  range. null when the company states none: never the regulatory minimum in its place.
  A group with both a bank and an insurer: collect the rows of both, and as capitalTarget the one
  it states for the group, else that of the business with the larger share of its equity; say in
  meta.notes which ratio it refers to.
  A search result that states one of these four is enough, an exception to the web_fetch rule
  above: never open a document for one of these figures alone.
```

`lib/ai/grounding-extract-prompt.ts`: alla riga del conto economico (:40) si aggiunge `feeIncome (net fee and commission income)`; alla riga dello stato patrimoniale (:58) «riskWeightedAssets, solvencyCapitalRequirement, contractualServiceMargin, in the table's unit; nplRatio and capitalTarget (the LEVEL of its capital ratio the company says it targets, the lower end of a range), in PERCENTAGE POINTS», sempre «only when the table states them». Nello stesso file si aggiornano anche:

- i tre esempi JSON, con le chiavi nuove a `null`: conto economico `feeIncome`; stato patrimoniale (:63) le altre cinque; blocco `other` (:127) tutte e sei. Se ne manca una, `__tests__/grounding-extract-contract.test.ts` è rosso;
- la frase del blocco `other` che elenca i rapporti «in PERCENTAGE POINTS» (:123): vi entrano `nplRatio` e `capitalTarget`, e subito dopo la frase si aggiunge «capitalTarget is the LEVEL of its capital ratio the company says it targets, the lower end of a range.», la stessa regola dello stato patrimoniale. Qui nessun errore avvisa: senza, un obiettivo può arrivare come 0,13, o come l'estremo alto di un intervallo.

Nessuna cifra derivata: le sei sono come la società le pubblica (il divieto di aritmetica del prompt resta; il tetto lo calcola il controllo, non la ricerca).

### 4.3 Il tetto e il controllo

`lib/grounding/declared-levers.ts`, accanto a `checkBankBook`:

```ts
const EXCESS_CONTRACT = 7;           // the first contract whose prompt names the ceiling
// What tells the two regimes apart from the target alone (2026-12-26): no insurer steers its
// Solvency II ratio under 50%, no bank its CET1 over it.
const SOLVENCY_TARGET_FLOOR_PP = 50;
const CET1_TARGET_FLOOR_PP = 5; // under it a target is a fraction or a buffer over the requirement, never a level (the CET1 minimum alone is 4.5%)

// Partial: a row without them reads as one that lacks them.
type CapitalYear = { fiscalYear: number } & Partial<Pick<FiscalYearFinancials, "cet1Ratio" | "riskWeightedAssets" | "solvencyRatio" | "solvencyCapitalRequirement" | "capitalTarget">>;
export type ExcessCeiling = { ceiling: number; part: string };

/** The most capital a company holds above its own target, in the dataset's unit: a bank's
 *  (CET1 − target) × risk-weighted assets, an insurer's (Solvency II − target) × requirement.
 *  Null when the year states no target, or one too low to be a level, or not the two figures the
 *  target is measured on. */
export function excessCapitalCeiling(row: CapitalYear | undefined): ExcessCeiling | null {
  if (!row || !num(row.capitalTarget) || row.capitalTarget < CET1_TARGET_FLOOR_PP) return null;
  const isSolvency = row.capitalTarget >= SOLVENCY_TARGET_FLOOR_PP;
  const ratio = isSolvency ? row.solvencyRatio : row.cet1Ratio;
  const base = isSolvency ? row.solvencyCapitalRequirement : row.riskWeightedAssets;
  if (!num(ratio) || !num(base) || base <= 0) return null;
  const ceiling = Math.max(0, ((ratio - row.capitalTarget) / 100) * base);
  const names = isSolvency ? ["Solvency II", "capital requirement"] : ["CET1", "risk-weighted assets"];
  return { ceiling, part: `(${names[0]} ${exact(ratio, 1)}% − target ${exact(row.capitalTarget, 1)}%) × ${names[1]} ${amount(base)} = ${amount(ceiling)}` };
}

/** @param isComparable false between two currencies, or an unknown one: the amount is not weighed. */
function checkExcess(base: EquityBridge, others: (number | undefined)[], rows: CapitalYear[], contract: number, isComparable: boolean): { ok: boolean; part: string | null } {
  // The highest of the three scenarios: the ceiling binds each of them, and the base is not always the largest.
  const declared = Math.max(base.excessCapital ?? 0, ...others.map((v) => v ?? 0));
  if (contract < EXCESS_CONTRACT || declared <= 0) return { ok: true, part: null };
  const found = excessCapitalCeiling(rows.find((r) => r.fiscalYear === base.driverYear));
  if (!found) return { ok: false, part: `excess ${amount(declared)} declared: the dataset lacks a figure for ${base.driverYear} to measure it on (the capital ratio, the company's own target, or the risk-weighted assets / capital requirement)` };
  if (!isComparable) return { ok: true, part: "excess not compared: two currencies, or an unknown one" };
  return { ok: declared <= found.ceiling * (1 + DRIVER_TOLERANCE) + FLOAT_SLACK, part: `excess ${amount(declared)} vs at most ${found.part}` };
}
```

`BankYear` (:264) diventa i sei campi di oggi `& CapitalYear`: essendo i cinque campi nuovi facoltativi, le righe scritte a mano in `__tests__/gates-by-profile.test.ts` (:111, :150, :243) non si toccano. In `checkJustifiedPtbv` (:334) il tetto si calcola **prima** dell'uscita anticipata (:346-348), che si riscrive: senza storia del RoTE quell'uscita rende «non calcolabile» un multiplo che non è a formula, e l'eccesso, che il ponte somma comunque, passerebbe senza un rosso.

```ts
  const capital = base ? checkExcess(base, otherExcess ?? [], rows, contract, isDriverComparable) : { ok: true, part: null };
  if (!basis || basis.kind !== "formula" || !num(basis.roe) || !base) {
    if (history.length > 0) return { code, status: "fail", detail: "no justified multiple declared" };
    return { code, status: capital.ok ? "unavailable" : "fail", detail: capital.part ? `${noHistory} · ${capital.part}` : noHistory };
  }
```

`otherExcess?: (number | undefined)[]` è un'opzione nuova dell'ultimo argomento, che `postcheck.ts:1097` riempie con `[result.bull?.bridge?.excessCapital, result.bear?.bridge?.excessCapital]` (il capitale in eccesso è dichiarato per scenario, e oggi il controllo legge il solo base); è facoltativa, quindi `tsc` non avvisa se la chiamata la perde: lo prova il test di § 6. `isDriverComparable` è quello di oggi, che dalla 13a è vero anche con due valute quando il cambio è dichiarato (il ponte resta nella valuta del dataset); quando è falso `checkBankBook` impedisce già il verde. `parts` diventa `[...income.parts, driver.part, ...(capital.part ? [capital.part] : [])]`; nei due punti in cui si decide lo stato, `income.ok && driver.ok` diventa `income.ok && driver.ok && capital.ok` (il ramo senza storia del RoTE, :349, e `isOk`, :362). Le righe arrivano già intere (`ctx.dataset?.financials`, `postcheck.ts:1097`). Diventano falsi e si riscrivono: «…its amount is not verified.» / «…il suo ammontare non è verificato.» (`bridgeExcessCapitalNote`, `lib/i18n/translations.ts:1066`, `:1850`) e il commento di `components/report/recap-table.tsx:28-30` («verified by nothing» diventa «held to a ceiling by the checks where the dataset gives one»). La nota diventa «The valuation declares it and adds it to the multiple; when the checks hold it to a ceiling, they say so.» / «La valutazione lo dichiara e lo somma al multiplo; quando i controlli lo confrontano con un tetto, lo dicono.»: è vera col controllo rosso, con due valute, senza tetto calcolabile e su un'analisi salvata prima del contratto 7, quindi `ExcessCapitalLine` non guarda il contratto.

`ExcessCapitalLine` lavora già nella valuta del dataset (13a § 4.3: il valore per azione diviso per `perShareRate`, l'unità da `result.fx?.from ?? result.currency`): qui cambiano solo la nota e il commento, il conto non si tocca.

Il commento di `checkJustifiedPtbv` (:326-333) perde il conto («Three things») e dice anche l'eccesso: «What the justified multiple rests on: …; and the excess capital the bridge adds is no more than the capital ratios leave above the company's own target, checked even where the multiple is not a formula», dove i puntini sono le tre cose di oggi, parola per parola; guadagna `@param options.otherExcess the bull's and the bear's excess capital: the ceiling binds every scenario`.

Il commento di `ValuationBridge.excessCapital` (`components/report/types.ts:34-36`) si riscrive: «Declared by the model; the code holds it to the ceiling the dataset's capital ratios give (declared-levers.ts)».

Perché la riga è quella di `base.driverYear` e non l'ultima: `checkBankBook` rende già rosso un driver che non è dell'ultimo esercizio, quindi sul verde le due coincidono; sul rosso il dettaglio dice entrambe le cose.

### 4.4 Che cosa legge il modello

`FINANCIAL_PROFILE_BLOCK` (`deep-value-prompts.ts:210`), la riga «Excess capital» (:216) diventa:

```
- Excess capital: only capital above what the company itself targets, and only the part management has said it will return or deploy. The dataset gives the most it can be, at the last fiscal year: for a bank (cet1Ratio − capitalTarget) × riskWeightedAssets / 100, for an insurer (solvencyRatio − capitalTarget) × solvencyCapitalRequirement / 100. A capitalTarget of 50 or more refers to the Solvency II ratio, a lower one to the CET1 ratio: use only the formula it refers to, and never add the two. A capitalTarget under 5 is a fraction or a buffer over the requirement, not a level: treat it as missing. Declare the amount in the bridge as "excessCapital", in the unit of "units", at most that; 0 when the dataset lacks, for that year, any one of the three figures of that formula (the ratio, capitalTarget, or the risk-weighted assets / capital requirement), and 0 when the ratio is at or below capitalTarget: an excess the code cannot redo stays out of the value. Never count the whole buffer. The code redoes the ceiling and fails an amount above it.
```

e dopo la riga sul rendimento attraverso il ciclo (:215) si aggiungono due righe:

```
- When the dataset has them, nplRatio and feeIncome inform that normalization: a non-performing ratio well above what the cost-of-risk history has absorbed says provisions are still to come; fees are the part of income that does not move with rates.
- A life insurer's contractualServiceMargin is profit not yet earned and is not in the tangible book: never add it to the driver, and say in your rationale whether your through-the-cycle return counts on its release.
```

`lib/ai/valuation-constants.ts`: `VALUATION_CONTRACT = 7`, col commento «7 = a bank's or an insurer's excess capital is held to the ceiling its capital ratios give». L'esempio JSON del ponte (`scenarioJsonLine`, :159) non si tocca: lo leggono tutti i profili e tutte le lenti, e il tetto sta già nel blocco finanziario.

Tutto passa dai moduli di C-35 (`valuationRequest`, `lensBlindRequest`): il comando eredita il blocco nuovo senza una riga sua.

## 5. Vincoli e trappole

- **Il modello dichiara, il codice verifica.** Qui vuol dire che: il capitale in eccesso resta una dichiarazione del modello, ma ha un tetto che il codice calcola da tre cifre pubblicate; la parte «che il management ha detto di voler restituire» non è verificabile e resta un giudizio, sotto quel tetto. Limite scritto nella guida.
- **Position-blind.** Qui vuol dire che: nessuna delle sei righe e nessuna parte del controllo legge una posizione o un'analisi precedente.
- **Nessun campo nuovo senza decisione** (regola 21): le cinque righe di D-234 più quella di D-285. Nessun campo nuovo nel JSON della valutazione.
- **`PROFILE_FIELDS` governa tre comportamenti insieme** (prompt, tabella, fusione): una riga aggiunta a `FiscalYearFinancials` e non a `PROFILE_FIELDS` stampa un `null` nel prompt di ogni società operativa e sposta il golden di tutti i casi.
- **Un gruppo con banca e assicurazione** (un conglomerato finanziario) ha entrambi i coefficienti: il controllo segue quello a cui si riferisce l'obiettivo, e non somma i due eccessi; la ricerca sa quale obiettivo raccogliere (§ 4.2) e la valutazione quale formula usare (§ 4.4). Limite scritto nella guida; il giro lo prova (lotto 1).
- **La scala degli attivi ponderati e del requisito non è verificata dal codice**: una cifra in miliardi in un dataset in milioni sposta il tetto di mille volte. Se è troppo alta, una quota spostata dal driver all'eccesso passa (la somma la tiene ancora `checkBankBook`); se è troppo bassa, il controllo è rosso. Il dettaglio stampa le tre cifre, così si vede. Limite scritto in `dataset.md` § 5.1.
- **Un dataset salvato prima di questa spec e riusato entro 7 giorni** non ha le sei righe: il prompt chiede eccesso 0, e un eccesso dichiarato lo stesso è rosso («the dataset lacks a figure for…»). L'anteprima non propone di rifare la ricerca, perché `profileRowsMissing` scatta solo se mancano tutte le righe del profilo. Nessun avviso nuovo: la produzione è vuota (D-98) e il caso finisce da solo in 7 giorni.
- **Il golden**: cambiano il caso (10), anche nelle righe del dataset (§ 4.1, la fixture), e ogni caso che porta il blocco del profilo finanziario. Un caso di un altro profilo che si muove è un errore (di solito una riga finita fuori da `PROFILE_FIELDS`).
- **Sotto i 240 s** (regola 16): durata attesa della parte `statements` di un finanziario fra 85 e 126 s, quella misurata oggi (`valutazione.md` § 2.9), più qualche ricerca per le sei cifre, che si dividono il budget di 10 ricerche e 5 letture con le altre: il budget non cambia. La leva è `PROFILE_ROWS_YEARS`, da 3 a 1: toglie due anni alle righe del profilo, non le quattro cifre del solo ultimo esercizio; se non basta, il passo di `RESEARCH_PART_BUDGET` già scritto in `valutazione.md` § 2.9. La misura la fanno le sei run di riscontro della 17. Nessuna richiesta di valutazione cambia di durata.
- **I conti scritti accanto ai nomi**: «otto righe», «dieci campi» in commenti e guide diventano forme aperte (COMMENTS.md § Keep Comments Updated).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/gates-by-profile.test.ts` | `excessCapitalCeiling`: banca con CET1 15, obiettivo 13, attivi 5.000 → 100; assicurazione con Solvency 210, obiettivo 180, requisito 1.000 → 300; coefficiente sotto l'obiettivo → 0; senza obiettivo → `null`; obiettivo 180 con le sole cifre di una banca → `null`; obiettivo 13 con le sole cifre di un'assicurazione → `null`; obiettivo 0,13 (una frazione), 2,5 (un cuscino) e 1,8 (una frazione di Solvency II), su una riga che ha CET1 e attivi ponderati → `null` | scegliere il regime dalle cifre presenti invece che dall'obiettivo; tornare alla soglia 1 |
| Puro | stesso file | `checkJustifiedPtbv` col contratto 7: eccesso 100 su tetto 100 verde; 103 verde; 104 rosso; eccesso 60 senza obiettivo rosso, col dettaglio «the dataset lacks a figure for 2025»; obiettivo 13 e CET1 15 senza attivi ponderati, eccesso 60 → rosso con lo stesso testo; eccesso 0 senza obiettivo invariato; contratto 6 con eccesso sopra il tetto invariato; senza storia del RoTE e con `kind: "peers"`, eccesso 60 senza obiettivo rosso, lo stesso senza eccesso non calcolabile; valuta del dataset ignota ed eccesso sopra il tetto → `unavailable` col testo «excess not compared»; senza storia del RoTE, con `kind: "peers"`, valuta del dataset ignota e i tre dati del tetto presenti → `unavailable` col testo «excess not compared» | togliere la tolleranza; giudicare sotto il contratto 7; calcolare il tetto dopo l'uscita anticipata; passare `true` a `checkExcess` al posto di `isDriverComparable`; rendere il solo `noHistory` quando `capital.ok`; tornare a un dettaglio che nomina il solo obiettivo |
| Puro | stesso file | il tetto si legge sulla riga di `driverYear`, non sull'ultima; un eccesso sotto il tetto nel base e sopra nel rialzista è rosso, **attraverso `checkValuationBridges`** (gli helper `bank(...)` e `gate(...)` del file, col contratto 7 e `DATASET_AIRONE` com'è: tetto 110); una quota spostata dal driver all'eccesso oltre il tetto è rossa anche se la somma torna col patrimonio tangibile | `rows.at(-1)`; togliere `otherExcess` dalla chiamata di `postcheck.ts` |
| Componente | `__tests__/recap-table.test.tsx` (:15-21) | la frase nuova della nota; il titolo del test, che oggi finisce con «and that nobody verified it», finisce con «and that the checks say when it was held to a ceiling» | — |
| Componente | `__tests__/dataset-tables.test.tsx` | una riga di profilo `financial` con le sei valorizzate mostra le sei etichette, `capitalTarget` 180 stampato «180.00» e il requisito senza decimali | togliere una chiave da `FIELD_LABEL_KEY`, o `capitalTarget` da `RATIOS` |
| Contratto | `__tests__/research-contract.test.ts`, `__tests__/grounding-extract-contract.test.ts` | esempio e schema con le sei chiavi; «the statements by profile» nomina le sei sul finanziario e nessuna sugli altri | — |
| Contratto | `__tests__/grounding-extract-contract.test.ts` | le istruzioni di `balance_sheet` e di `other` nominano `nplRatio` e `capitalTarget` fra i rapporti «in PERCENTAGE POINTS», e tutte e due contengono «the lower end of a range» | toglierli dalla frase di `other`; togliere da `other` la frase su `capitalTarget` |
| Puro | `__tests__/merge-datasets.test.ts`, «rescales the amounts and the period-end shares, never the ratios» | le quattro monetarie entrano in `amounts`, `nplRatio` e `capitalTarget` in `ratios` | togliere `riskWeightedAssets` da `MONETARY_FINANCIAL_FIELDS` |
| Puro | `__tests__/merge-datasets.test.ts`, `__tests__/datasets-parse.test.ts` | un incolla senza le sei più una ricerca che le ha: restano nel dataset unito; un dataset salvato prima si rilegge con le sei a `null` | toglierle da `PROFILE_FIELDS` |
| Puro | `__tests__/method-rule.test.ts` (`profileRowsMissing`) | un dataset finanziario con la sola `riskWeightedAssets` non è «notFound» | togliere `riskWeightedAssets` da `FINANCIAL_ROWS` |
| Prompt | `__tests__/deep-value-prompts-contract.test.ts` | la valutazione e la lente sul profilo `financial` contengono «at most that; 0 when the dataset lacks, for that year, any one of the three figures», «never add the two» e «A capitalTarget under 5»; quelle sul profilo `operating` no | mettere il tetto in `scenarioJsonLine`; togliere dal blocco la frase sull'obiettivo sotto 5 |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | i soli casi dichiarati in § 5 | — |
| e2e | `e2e/pages.spec.ts`, il test «a bank's analysis shows the checks and the rows of a bank…» | nella tabella del dataset le righe Risk-weighted assets 5,000, Non-performing loans 3.20 / 2.90 / 2.60, Net fees and commissions 180 / 190 / 200 e Stated capital target 13.00; il dettaglio di `justified_ptbv` finisce con «excess 60.00 vs at most (CET1 15.2% − target 13.0%) × risk-weighted assets 5000 = 110»; l'asserzione sul ponte (:228: intrinseco 15.6, eccesso 60) resta com'è, e il contratto si confronta già con `VALUATION_CONTRACT` (12b) | togliere `capitalTarget` dal seed |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie della pagina dell'analisi della banca del seed, prima e dopo: riepilogo con la riga del capitale in eccesso, scheda dei controlli e tabella del dataset, a 1280 in inglese e a 390 in italiano.
- **Col comando, senza spesa** (regola 18): `/deep-value ENI.MI CE.MI` **con la ricerca rifatta** sul finanziario, più un'assicurazione del giro anticipata come prova (G.MI, lotto 5 di D-240). Attesi: su CE.MI le righe nuove presenti dove la banca le pubblica e, se dichiara un eccesso, il tetto nel dettaglio di `justified_ptbv`; su G.MI requisito e obiettivo presenti e il tetto calcolato sul regime Solvency II; su ENI.MI nessuna differenza nel prompt né nei controlli. La pagina del collaudo dice, per i due finanziari, l'eccesso dichiarato dai cinque campioni e il tetto (prima non c'era un tetto: è la cifra che deve muoversi).
- **Dopo**: le stesse pagine, con le righe, la nota e la parte nuova del controllo; e la tabella del dataset di G.MI, con l'app avviata sul database del comando (T-218): sono le righe dell'assicurazione, che il seed non ha.
- **Impatto su chi usa l'app**: su una banca o un'assicurazione il capitale in eccesso non può più gonfiare il valore oltre ciò che i coefficienti pubblicati lasciano; un'analisi che lo dichiara quando al dataset manca una delle tre cifre del tetto esce col controllo rosso e l'affidabilità più bassa.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL (le righe vivono in `dataJson`, il contratto in `resultJson`).

## 9. Documentazione

- `doc/guide/dataset.md`: § 5.3 le sei righe e chi le raccoglie, e via «no part looks for the capital target a bank states, which is what its excess capital is measured from»; § 5.1 `justified_ptbv` con la terza parte (il tetto, i due regimi, la regola dell'obiettivo, l'importo non confrontato fra valute diverse o ignote) e i tre limiti (la parte «da restituire» non verificabile; il conglomerato; la scala degli attivi ponderati e del requisito).
- `doc/guide/valutazione.md` § 1.5: via «the excess capital is declared, not verified…» e «neither the research nor the web update looks for the company's stated target, so a valuation without it declares 0, while a lens can search for it»; al loro posto: «the research looks for the target on the last fiscal year; without it, or without the figures the ceiling is measured on, the excess is 0, for a lens too, whatever it finds on the web; the ceiling binds the three scenarios, while the bull's and the bear's returns and drivers are still not redone»; il contratto 7.
- `CLAUDE.md § Not yet present`: si toglie la voce «No risk-weighted assets, non-performing loans, fee income or contractual service margin…» (D-224); «Last Updated». «25 gates» non cambia.
- `AGENTS.md`: niente (nessun file nuovo); saldo zero.
- Indice: C-34 guadagna le sei righe, `excessCapitalCeiling`, l'opzione `otherExcess?` di `checkJustifiedPtbv` e il contratto 7; regola 8 (golden).
- Saldi attesi: `CLAUDE.md` § Not yet present circa −240 caratteri (la voce tolta), «Last Updated» sostituita entro 1.100; `dataset.md` al più +3 righe; `valutazione.md` sotto +7 righe, 0 attese (le frasi nuove prendono il posto di quelle tolte nello stesso paragrafo); `AGENTS.md` 0.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Verificare che il management abbia davvero annunciato la restituzione | limite dichiarato in `dataset.md` § 5.1: resta un giudizio sotto il tetto |
| Sommare l'eccesso della banca e quello dell'assicurazione in un conglomerato | limite dichiarato nella guida; se il giro (17) lo trova rilevante diventa un rilievo con la sua correzione |
| Un profilo per le società immobiliari | 14 |
| Usare il margine dei contratti in un metodo di valutazione suo (valore intrinseco di un'assicurazione vita) | chiuso per scelta: la riga informa il rendimento, il metodo resta il P/B sul patrimonio tangibile (C-33) |

---

`/implementa doc/evoluzioni/13b-banche-assicurazioni.md` · Opus 5.6 · medium · M · sei righe nuove del dataset in ogni schema che le elenca, un controllo dentro `justified_ptbv` e il contratto da 6 a 7.
