# 13b — Banche e assicurazioni: sei righe nuove e il capitale in eccesso rifatto dal codice

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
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
| B4 | Un capitale in eccesso dichiarato sopra il tetto (oltre il 3 %) rende rosso `justified_ptbv`; dichiarato senza che il dataset abbia l'obiettivo e le due cifre, anche, pure quando il dataset non ha storia del RoTE e il multiplo non è a formula | stesso file |
| B5 | Un capitale in eccesso a zero o assente non cambia l'esito del controllo; un'analisi salvata col contratto ≤ 6 non è giudicata su questo punto | stesso file |
| B6 | Il prompt della valutazione e delle lenti di un finanziario dice il tetto e che il codice lo rifà; quello degli altri profili non cambia di un carattere | golden: cambiano il caso (10) e ogni caso che porta `FINANCIAL_PROFILE_BLOCK`; nessun altro |
| B7 | La pagina dell'analisi della banca del seed mostra, nella scheda dei controlli, la riga del tetto accanto al capitale in eccesso dichiarato | `e2e/pages.spec.ts`; fotografia del collaudo |

## 3. Decisioni

- **Dell'owner**: D-234 (le righe nuove e il controllo); **D-285** (2026-12-26, davanti a questa spec: una **sesta riga**, il requisito di capitale Solvency II, perché il codice rifaccia l'eccesso anche su un'assicurazione; scelta contro «mostrato come non verificato» e «su un'assicurazione vale zero»).
- **Adottate qui, ribaltabili** (T-255):
  - Il controllo vive **dentro `justified_ptbv`**, come terza parte accanto all'utile e al patrimonio: i codici restano 25 e nessun elenco di codici cambia (la 13a ha fatto lo stesso con la RAB dentro `lever_basis`).
  - I crediti deteriorati sono un **rapporto** (`nplRatio`, lordo, in punti percentuali, come la società lo pubblica), non un importo: è la forma in cui le banche lo pubblicano e in cui si confronta fra anni.
  - L'obiettivo è **un numero solo**, `capitalTarget`, in punti percentuali: l'obiettivo sul CET1 per una banca, l'estremo basso dell'intervallo Solvency II per un'assicurazione. A quale dei due coefficienti si riferisce lo dice la sua grandezza: un obiettivo Solvency II non sta mai sotto il 50 %, uno sul CET1 mai sopra.
  - Attivi ponderati, requisito, margine dei contratti e obiettivo si raccolgono **solo per l'ultimo esercizio** (il controllo legge quello); crediti deteriorati e commissioni per gli ultimi `PROFILE_ROWS_YEARS`.
  - Un eccesso dichiarato **senza tetto calcolabile è rosso**, non «non verificabile»: il prompt dice di dichiarare 0 quando il dataset non ha l'obiettivo, quindi un importo sopra zero è una regola violata che il codice vede.
  - Con due valute senza un cambio dichiarato, o con quella del dataset ignota, l'importo **non si confronta** col tetto (come il driver in `checkBankBook`): il controllo resta «non verificabile» e lo dice. L'obiettivo mancante resta rosso anche lì: non confronta importi.
  - Un obiettivo **sotto 1** è una frazione scritta al posto dei punti percentuali (0,13 per 13 %): vale come mancante, perché darebbe un tetto molte volte più alto del vero.
  - La nota sotto il riepilogo dice che i controlli **confrontano** l'eccesso col tetto, non che lo rispetta: resta vera anche quando il controllo è rosso.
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
  capitalTarget: number | null; // the level of its capital ratio the company says it steers by: CET1 (bank) or the low end of its Solvency II range (insurer)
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
  solvencyCapitalRequirement (an insurer's SCR, in the dataset's unit);
  contractualServiceMargin (an insurer's IFRS 17 CSM at year end, net of reinsurance when both
  are given);
  capitalTarget, in percentage points: the level of its capital ratio the company says it steers
  by. For a bank the CET1 ratio it targets (its stated target or management buffer, NOT the
  regulatory minimum); for an insurer the LOWER end of its stated Solvency II range. null when
  the company states none: never the regulatory minimum in its place.
  A search result that states one of these four is enough, an exception to the web_fetch rule
  above: never open a document for one of these figures alone.
```

`lib/ai/grounding-extract-prompt.ts`: alla riga del conto economico (:40) si aggiunge `feeIncome (net fee and commission income)`; alla riga dello stato patrimoniale (:58) «riskWeightedAssets, solvencyCapitalRequirement, contractualServiceMargin, in the table's unit; nplRatio and capitalTarget (the capital ratio the company says it targets), in PERCENTAGE POINTS», sempre «only when the table states them». Nello stesso file si aggiornano anche:

- i tre esempi JSON, con le chiavi nuove a `null`: conto economico `feeIncome`; stato patrimoniale (:63) le altre cinque; blocco `other` (:127) tutte e sei. Se ne manca una, `__tests__/grounding-extract-contract.test.ts` è rosso;
- la frase del blocco `other` che elenca i rapporti «in PERCENTAGE POINTS» (:123): vi entrano `nplRatio` e `capitalTarget`. Qui nessun errore avvisa: senza, un obiettivo può arrivare come 0,13.

Nessuna cifra derivata: le sei sono come la società le pubblica (il divieto di aritmetica del prompt resta; il tetto lo calcola il controllo, non la ricerca).

### 4.3 Il tetto e il controllo

`lib/grounding/declared-levers.ts`, accanto a `checkBankBook`:

```ts
const EXCESS_CONTRACT = 7;           // the first contract whose prompt names the ceiling
// What tells the two regimes apart from the target alone (2026-12-26): no insurer steers its
// Solvency II ratio under 50%, no bank its CET1 over it.
const SOLVENCY_TARGET_FLOOR_PP = 50;

// Partial: a row without them reads as one that lacks them.
type CapitalYear = { fiscalYear: number } & Partial<Pick<FiscalYearFinancials, "cet1Ratio" | "riskWeightedAssets" | "solvencyRatio" | "solvencyCapitalRequirement" | "capitalTarget">>;
export type ExcessCeiling = { ceiling: number; part: string };

/** The most capital a company holds above its own target, in the dataset's unit: a bank's
 *  (CET1 − target) × risk-weighted assets, an insurer's (Solvency II − target) × requirement.
 *  Null when the year states no target, or not the two figures the target is measured on. */
export function excessCapitalCeiling(row: CapitalYear | undefined): ExcessCeiling | null {
  if (!row || !num(row.capitalTarget) || row.capitalTarget < 1) return null; // under 1 it is a fraction, not percentage points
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
  if (!found) return { ok: false, part: `excess ${amount(declared)} declared: the dataset states no capital target for ${base.driverYear} to measure it on` };
  if (!isComparable) return { ok: true, part: "excess not compared: two currencies, or an unknown one" };
  return { ok: declared <= found.ceiling * (1 + DRIVER_TOLERANCE) + FLOAT_SLACK, part: `excess ${amount(declared)} vs at most ${found.part}` };
}
```

`BankYear` (:264) diventa i sei campi di oggi `& CapitalYear`: essendo i cinque campi nuovi facoltativi, le righe scritte a mano in `__tests__/gates-by-profile.test.ts` (:111, :150, :243) non si toccano. In `checkJustifiedPtbv` (:334) il tetto si calcola **prima** dell'uscita anticipata (:346-348), che si riscrive: senza storia del RoTE quell'uscita rende «non calcolabile» un multiplo che non è a formula, e l'eccesso, che il ponte somma comunque, passerebbe senza un rosso.

```ts
  const capital = base ? checkExcess(base, otherExcess ?? [], rows, contract, isDriverComparable) : { ok: true, part: null };
  if (!basis || basis.kind !== "formula" || !num(basis.roe) || !base) {
    if (history.length > 0) return { code, status: "fail", detail: "no justified multiple declared" };
    return capital.ok ? { code, status: "unavailable", detail: noHistory } : { code, status: "fail", detail: `${noHistory} · ${capital.part}` };
  }
```

`otherExcess?: (number | undefined)[]` è un'opzione nuova dell'ultimo argomento, che `postcheck.ts:1097` riempie con `[result.bull?.bridge?.excessCapital, result.bear?.bridge?.excessCapital]` (il capitale in eccesso è dichiarato per scenario, e oggi il controllo legge il solo base); è facoltativa, quindi `tsc` non avvisa se la chiamata la perde: lo prova il test di § 6. `isDriverComparable` è quello di oggi, che dalla 13a è vero anche con due valute quando il cambio è dichiarato (il ponte resta nella valuta del dataset); quando è falso `checkBankBook` impedisce già il verde. `parts` diventa `[...income.parts, driver.part, ...(capital.part ? [capital.part] : [])]`; nei due punti in cui si decide lo stato, `income.ok && driver.ok` diventa `income.ok && driver.ok && capital.ok` (il ramo senza storia del RoTE, :349, e `isOk`, :362). Le righe arrivano già intere (`ctx.dataset?.financials`, `postcheck.ts:1097`). Diventano falsi e si riscrivono: «…its amount is not verified.» / «…il suo ammontare non è verificato.» (`bridgeExcessCapitalNote`, `lib/i18n/translations.ts:1066`, `:1850`) e il commento di `components/report/recap-table.tsx:28-30`. La nota diventa «The valuation adds it to the multiple; the checks compare it with what the capital ratios leave above the company's own target.» / «La valutazione lo somma al multiplo; i controlli lo confrontano con ciò che i coefficienti lasciano sopra l'obiettivo della società.»: `ExcessCapitalLine` la stampa per ogni eccesso sopra zero, anche col controllo rosso, quindi non può dire che il tetto è rispettato.

Il commento di `ValuationBridge.excessCapital` (`components/report/types.ts:34-36`) si riscrive: «Declared by the model; the code holds it to the ceiling the dataset's capital ratios give (declared-levers.ts)».

Perché la riga è quella di `base.driverYear` e non l'ultima: `checkBankBook` rende già rosso un driver che non è dell'ultimo esercizio, quindi sul verde le due coincidono; sul rosso il dettaglio dice entrambe le cose.

### 4.4 Che cosa legge il modello

`FINANCIAL_PROFILE_BLOCK` (`deep-value-prompts.ts:210`), la riga «Excess capital» (:216) diventa:

```
- Excess capital: only capital above what the company itself targets, and only the part management has said it will return or deploy. The dataset gives the most it can be, at the last fiscal year: for a bank (cet1Ratio − capitalTarget) × riskWeightedAssets / 100, for an insurer (solvencyRatio − capitalTarget) × solvencyCapitalRequirement / 100. Declare the amount in the bridge as "excessCapital", in the unit of "units", at most that; 0 when the dataset has no capitalTarget for that year: an excess the code cannot redo stays out of the value. Never count the whole buffer. The code redoes the ceiling and fails an amount above it.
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
- **Un gruppo con banca e assicurazione** (un conglomerato finanziario) ha entrambi i coefficienti: il controllo segue quello a cui si riferisce l'obiettivo, e non somma i due eccessi. Limite scritto nella guida; il giro lo prova (lotto 1).
- **Il golden**: cambiano il caso (10) e ogni caso che porta il blocco del profilo finanziario. Un caso di un altro profilo che si muove è un errore (di solito una riga finita fuori da `PROFILE_FIELDS`).
- **Sotto i 240 s** (regola 16): la parte `statements` della ricerca di un finanziario raccoglie sei cifre in più, quattro delle quali per un solo anno e trovabili da un risultato di ricerca. Durata attesa invariata; la leva resta `PROFILE_ROWS_YEARS`, da 3 a 1. Nessuna richiesta di valutazione cambia di durata.
- **I conti scritti accanto ai nomi**: «otto righe», «dieci campi» in commenti e guide diventano forme aperte (COMMENTS.md § Keep Comments Updated).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/gates-by-profile.test.ts` | `excessCapitalCeiling`: banca con CET1 15, obiettivo 13, attivi 5.000 → 100; assicurazione con Solvency 210, obiettivo 180, requisito 1.000 → 300; coefficiente sotto l'obiettivo → 0; senza obiettivo → `null`; obiettivo 180 con le sole cifre di una banca → `null`; obiettivo 0,13 (una frazione) → `null` | scegliere il regime dalle cifre presenti invece che dall'obiettivo |
| Puro | stesso file | `checkJustifiedPtbv` col contratto 7: eccesso 100 su tetto 100 verde; 103 verde; 104 rosso; eccesso 60 senza obiettivo rosso, col dettaglio «states no capital target»; eccesso 0 senza obiettivo invariato; contratto 6 con eccesso sopra il tetto invariato; senza storia del RoTE e con `kind: "peers"`, eccesso 60 senza obiettivo rosso, lo stesso senza eccesso non calcolabile; valuta del dataset ignota ed eccesso sopra il tetto → `unavailable` col testo «excess not compared» | togliere la tolleranza; giudicare sotto il contratto 7; calcolare il tetto dopo l'uscita anticipata; non passare `isDriverComparable` |
| Puro | stesso file | il tetto si legge sulla riga di `driverYear`, non sull'ultima; un eccesso sotto il tetto nel base e sopra nel rialzista è rosso, **attraverso `checkValuationBridges`** (gli helper `bank(...)` e `gate(...)` del file, col contratto 7 e `DATASET_AIRONE` a cui il test aggiunge sull'ultimo anno attivi ponderati 5.000 e obiettivo 13); una quota spostata dal driver all'eccesso oltre il tetto è rossa anche se la somma torna col patrimonio tangibile | `rows.at(-1)`; togliere `otherExcess` dalla chiamata di `postcheck.ts` |
| Componente | `__tests__/recap-table.test.tsx` (:15-21) | la frase nuova della nota; il titolo del test, che oggi dice «that nobody verified it», dice che i controlli confrontano l'importo | — |
| Contratto | `__tests__/research-contract.test.ts`, `__tests__/grounding-extract-contract.test.ts` | esempio e schema con le sei chiavi; «the statements by profile» nomina le sei sul finanziario e nessuna sugli altri | — |
| Puro | `__tests__/merge-datasets.test.ts`, `__tests__/datasets-parse.test.ts` | un incolla senza le sei più una ricerca che le ha: restano nel dataset unito; un dataset salvato prima si rilegge con le sei a `null` | toglierle da `PROFILE_FIELDS` |
| Puro | `__tests__/method-rule.test.ts` (`profileRowsMissing`) | un dataset finanziario con la sola `riskWeightedAssets` non è «notFound» | — |
| Prompt | `__tests__/deep-value-prompts-contract.test.ts` | la valutazione e la lente sul profilo `financial` contengono «at most that; 0 when the dataset has no capitalTarget»; quelle sul profilo `operating` no | mettere il tetto in `scenarioJsonLine` |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | i soli casi dichiarati in § 5 | — |
| e2e | `e2e/pages.spec.ts` | la pagina della banca del seed mostra le righe nuove valorizzate e, nei controlli, «vs at most» col tetto; il caso che riscrive il ponte (:228) resta coerente | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie della pagina dell'analisi della banca del seed (tabella del dataset e scheda dei controlli) a 1280 e 390.
- **Col comando, senza spesa** (regola 18): `/deep-value ENI.MI CE.MI` **con la ricerca rifatta** sul finanziario, più un'assicurazione del giro anticipata come prova (G.MI, lotto 5 di D-240). Attesi: su CE.MI le righe nuove presenti dove la banca le pubblica e, se dichiara un eccesso, il tetto nel dettaglio di `justified_ptbv`; su G.MI requisito e obiettivo presenti e il tetto calcolato sul regime Solvency II; su ENI.MI nessuna differenza nel prompt né nei controlli. La pagina del collaudo dice, per i due finanziari, l'eccesso dichiarato dai cinque campioni e il tetto (prima non c'era un tetto: è la cifra che deve muoversi).
- **Dopo**: le stesse pagine, con le righe e la parte nuova del controllo.
- **Impatto su chi usa l'app**: su una banca o un'assicurazione il capitale in eccesso non può più gonfiare il valore oltre ciò che i coefficienti pubblicati lasciano; un'analisi che lo dichiara senza un obiettivo nel dataset esce col controllo rosso e l'affidabilità più bassa.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL (le righe vivono in `dataJson`, il contratto in `resultJson`).

## 9. Documentazione

- `doc/guide/dataset.md`: § 5.3 le sei righe e chi le raccoglie; § 5.1 `justified_ptbv` con la terza parte (il tetto, i due regimi, la regola dell'obiettivo, l'importo non confrontato fra valute diverse o ignote) e i due limiti (la parte «da restituire» non verificabile; il conglomerato).
- `doc/guide/valutazione.md` § 1.5: via ciò che dice «the excess capital … is not verified»; il contratto 7.
- `CLAUDE.md § Not yet present`: si toglie la voce «No risk-weighted assets, non-performing loans, fee income or contractual service margin…» (D-224); «Last Updated». «25 gates» non cambia.
- `AGENTS.md`: niente (nessun file nuovo); saldo zero.
- Indice: C-34 guadagna le sei righe, `excessCapitalCeiling`, l'opzione `otherExcess?` di `checkJustifiedPtbv` e il contratto 7; regola 8 (golden).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Verificare che il management abbia davvero annunciato la restituzione | limite dichiarato in `dataset.md` § 5.1: resta un giudizio sotto il tetto |
| Sommare l'eccesso della banca e quello dell'assicurazione in un conglomerato | limite dichiarato nella guida; se il giro (17) lo trova rilevante diventa un rilievo con la sua correzione |
| Un profilo per le società immobiliari | 14 |
| Usare il margine dei contratti in un metodo di valutazione suo (valore intrinseco di un'assicurazione vita) | chiuso per scelta: la riga informa il rendimento, il metodo resta il P/B sul patrimonio tangibile (C-33) |

---

`/implementa doc/evoluzioni/13b-banche-assicurazioni.md` · Opus 5.6 · medium · M · sei righe nuove del dataset in ogni schema che le elenca, un controllo dentro `justified_ptbv` e il contratto da 6 a 7.
