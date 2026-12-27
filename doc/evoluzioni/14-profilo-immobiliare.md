# 14 — Il quinto profilo: società immobiliari

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 17 rilievi, nessuna decisione.
> **Dipende da**: 13b unita (il contratto è a 7, `justified_ptbv` ha tre parti). **La usano**: 15 (l'ultimo golden del blocco), 17 (il lotto 3 porta una SIIQ; una delle sei run di riscontro è su questo profilo), 07b2 (i grafici dell'immobiliare e il titolo `IMMO` del seed), 20 (`ffoReturn`, da `fundsFromOperations` e `netTangibleAssets`).

Una società che possiede immobili e li affitta oggi cade nel profilo `holding` e viene valutata come somma di attività stimate dal modello, senza una riga del dataset che dica quanto valgono gli immobili né quanto rendono.

## 1. Il problema oggi

1. **I profili sono quattro e nessuno è immobiliare.** `VALUATION_PROFILES = ["operating", "financial", "regulated", "holding"]` (`types/grounding.ts:138`); il classificatore mette «a real-estate vehicle» dentro `holding` (`lib/ai/profile-decider.ts:19`). `git grep -n -i "real[_ -]\?estate\|REIT\|immobil" lib types components app` trova solo quella riga.
2. **Su `holding` il metodo è NAV o SOTP** (`METHODS_BY_PROFILE`, `lib/grounding/method-rule.ts:14-20`): il driver è «the value of the assets», che il modello stima e che nessun controllo confronta col dataset (`lever_basis` su un NAV è «non ricalcolabile»; nessun controllo come `justified_ptbv`, che gira solo con `profile === "financial"`, `lib/grounding/postcheck.ts:1093`).
3. **Il dataset non ha le righe di un'immobiliare**: né l'attivo netto tangibile (EPRA NTA), né il flusso della gestione ricorrente (FFO), né il valore degli immobili, i canoni netti, il rapporto fra debito e immobili, l'occupazione. Le prove del giro del 2026-11-28 lo dicono per la SIIQ del lotto 3: «per un immobiliare contano FFO e NAV» (fuori dal repo).
4. **Il payout si misura sull'utile** (`payoutRatio`, `method-rule.ts:44`): su un'immobiliare l'utile porta le rivalutazioni degli immobili, quindi un anno di svalutazioni salta l'anno o dà un payout senza senso, e la regola «almeno metà distribuita → il controllo è un DDM» scatta a caso.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| I1 | Esiste il profilo `real_estate`: il classificatore lo sceglie per una società che possiede immobili e li affitta, l'utente lo può scegliere, e ogni tabella indicizzata per profilo ha la sua voce | `tsc` (i `Record<ValuationProfile, …>`); `__tests__/profile-decider.test.ts`; e2e sul selettore |
| I2 | Su quel profilo la ricerca raccoglie sei righe: attivo netto tangibile, FFO, canoni netti, valore degli immobili, loan to value, occupazione | `__tests__/research-contract.test.ts` |
| I3 | Il metodo principale è il P/B sull'attivo netto tangibile, giustificato dal rendimento dell'FFO; il controllo è un NAV (immobili al rendimento dichiarato, meno il debito), o un DDM quando la società distribuisce almeno metà dell'FFO | `__tests__/method-rule.test.ts` |
| I4 | Il codice rifà il multiplo giustificato, tiene il driver all'attivo netto tangibile dell'ultimo esercizio (3 %) e l'FFO assunto sotto il rendimento più alto che la società ha già fatto: è `justified_ptbv` con le righe dell'immobiliare | `__tests__/gates-by-profile.test.ts` |
| I5 | Il payout di un'immobiliare si misura sull'FFO, e la scheda dei dividendi, `dividend_payable` e il prompt del report lo dicono; senza FFO in nessuno dei tre anni resta il conto sull'utile, detto come tale | `__tests__/method-rule.test.ts` (`payoutRatio`); `__tests__/dividend-outlook.test.tsx`; `__tests__/method-gates.test.ts` |
| I6 | I prompt degli altri profili cambiano in una sola riga (la tabella dei metodi guadagna la quinta); le lenti non cambiano | golden: i casi di valutazione nella sola riga della tabella; un caso nuovo sul profilo `real_estate` |
| I7 | La pagina dell'analisi di un'immobiliare del seed mostra il profilo, le sei righe e il controllo con le parole dell'immobiliare («FFO return», «net tangible assets») | `e2e/pages.spec.ts`; fotografie |
| I8 | Un dataset già salvato come `holding` per un'immobiliare, portato a `real_estate` dall'utente, dice che le righe del profilo non sono state chieste e propone di rifare la ricerca; lo stesso fa un dataset cercato come `real_estate` e portato a un altro profilo, a cui manca l'EBITDA o il flusso di cassa libero | `__tests__/method-rule.test.ts` (`profileRowsMissing`) |
| I9 | Una banca, un'assicurazione o un'immobiliare con meno di tre anni di P/B nelle statistiche non perde affidabilità per quella storia: il suo multiplo viene dalla formula | `__tests__/reliability.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-235 (un quinto profilo, immobiliare, con le sue righe e i suoi due metodi; estende C-33).
- **Adottate qui, ribaltabili** (T-256):
  - Il profilo si chiama `real_estate`; a schermo «Property company» / «Società immobiliare». Ci entra chi **possiede immobili e li affitta** (SIIQ, REIT, società di investimento immobiliare); chi costruisce per vendere resta `operating`.
  - **Metodo principale: P/B sull'attivo netto tangibile**, col multiplo giustificato `(rendimento dell'FFO − g) / (costo del capitale − g)`: è la stessa famiglia e la stessa formula della banca, col patrimonio tangibile sostituito dall'EPRA NTA e l'utile dall'FFO. Nessun nome di metodo nuovo: `METHOD_LIST` e `methodFamily` non cambiano.
  - **Controllo: NAV** (gli immobili del dataset al rendimento che il modello dichiara, meno debito netto e minoranze: lo sguardo sulle attività accanto a quello sul reddito), o **DDM** con la regola del payout che vale per ogni profilo, misurato qui sull'FFO.
  - **Le righe sono sei**: `netTangibleAssets`, `fundsFromOperations`, `netRentalIncome`, `investmentProperty`, `loanToValue`, `occupancyRate`.
  - **Nessun codice nuovo**: il controllo è `justified_ptbv` con le righe dell'immobiliare e le sue parole. I codici restano 25.
  - **Una lente su un'immobiliare sceglie il suo metodo**, come sugli altri profili non finanziari: niente blocco del profilo nel prompt delle lenti.
  - **Il payout non mescola due basi**: se almeno uno dei tre anni ha l'FFO si contano solo gli anni che lo hanno; se nessuno lo ha, vale il conto sull'utile di oggi, e il prompt dice «earnings».
  - **La copertura dichiarata di ogni dividendo è sempre l'FFO per azione**, qualunque sia il metodo di controllo, e a schermo e nel report si legge «FFO»: l'utile contabile porta le rivalutazioni. `coverKind` resta `"eps"`.
  - **L'etichetta di `justified_ptbv`** sul profilo immobiliare è una seconda chiave del dizionario; quella della banca non cambia.
  - **Il contratto resta 7**: un'analisi con questo profilo non può esistere prima di questa spec.
  - L'attivo netto tangibile si raccoglie **come totale**; se la società lo pubblica solo per azione la riga resta vuota, la nota lo dice e il driver ripiega sul patrimonio netto (il controllo allora non lo vede: «non verificabile»).
  - **La storia del multiplo non conta per l'affidabilità sui profili `financial` e `real_estate`** (2026-12-26): `dataWeaknessOf` non dà `history_short` quando il P/B è giustificato dalla formula. Cambia quindi anche il badge di una banca o di un'assicurazione con meno di tre anni di P/B, non solo quello di un'immobiliare.
  - **Una parola sola per il libro in ogni dettaglio di `justified_ptbv`** (2026-12-26): su una banca «tangible book value» diventa «tangible book» anche dove il dato manca o non è positivo; cambia la dicitura, non il conto.

## 4. La soluzione

### 4.1 Il profilo, ovunque è elencato

- `types/grounding.ts:138`: `VALUATION_PROFILES = ["operating", "financial", "regulated", "holding", "real_estate"] as const`. Lo schema (`profileFieldsSchema`, `lib/grounding/schema.ts`), l'enum dello strumento del classificatore e il selettore (`components/report/dataset-profile.tsx:68-72`) leggono questo elenco.
- `lib/ai/profile-prompt.ts` (`profileDeciderPrompt`, C-35; oggi il testo è `SYSTEM` in `lib/ai/profile-decider.ts:13-22`): dopo la riga `regulated` si aggiunge

```
- "real_estate": a property company — a REIT, a SIIQ or any company whose business is owning buildings and renting them out (shopping centres, offices, logistics, residential). A developer that builds to sell is "operating".
```

  e dalla riga `holding` si toglie «a real-estate vehicle».
- `lib/grounding/method-rule.ts`:

```ts
export const METHODS_BY_PROFILE: Record<ValuationProfile, { primary: string[]; crossCheck: string[] }> = {
  // … the four as they are
  // P/B on the net tangible assets: the bank's formula, with the funds from operations as the income.
  real_estate: { primary: ["P/B"], crossCheck: ["NAV"] },
};
```

- `lib/grounding/gates-by-profile.ts`: `GATES_BY_PROFILE.real_estate = [...EBITDA_BRIDGE_GATES, "netdebt_trajectory", "dividend_coverage", "dcf_recompute"]` (gli stessi del finanziario: il ponte principale è sul patrimonio, e la media del flusso di cassa libero di un'immobiliare porta acquisti e vendite di immobili); `WARNINGS_HIDDEN_BY_PROFILE.real_estate = ["missing_bridge_inputs", "no_multiples", "basis_unverifiable"]`, come il finanziario: nessuno dei metodi del profilo usa un ponte EV/EBITDA.
- Le tre guardie `profile === "financial" && … kE == null` (`lib/grounding/prompt-format.ts:156`, `components/report/grounding-preview.tsx:241`, `components/report/valuation-checks-card.tsx:184`) valgono anche per `real_estate`; nel prompt la riga dell'immobiliare è «Basis reconciliation: not applicable — this company's profile is not valued on an EV/EBITDA bridge, and the dataset cannot verify the EBITDA basis of any such multiple.» (la leggono anche le lenti, che su un'immobiliare possono scegliere un EV/EBITDA). Con `kE` calcolabile tutto resta come sugli altri profili.
- `lib/grounding/postcheck.ts:1170`: una lente su un'immobiliare si legge come su `operating`, al pari della holding: `opts?.isLens && (profile === "holding" || profile === "real_estate") ? "operating" : profile`.
- `components/report/dataset-profile.tsx:15` `PROFILE_LABEL_KEY.real_estate = "profileRealEstate"`; dizionario: «Property company» / «Società immobiliare».
- `lib/report/valuability.ts` (dalla 11, C-36) `REQUIRED_ROWS.real_estate = (r) => r.totalEquity != null && (r.fundsFromOperations ?? r.netIncome) != null`.

`tsc` trova i cinque `Record<ValuationProfile, …>` senza la voce (`METHODS_BY_PROFILE`, `GATES_BY_PROFILE`, `WARNINGS_HIDDEN_BY_PROFILE`, `PROFILE_LABEL_KEY` e, dalla 11, `REQUIRED_ROWS`): è il primo passo dell'implementazione. **Nessun errore avvisa** per: `PROFILE_COLLECT` (è `Partial`), `profileRowsMissing`, il testo del classificatore, la tabella dei metodi nel prompt (scritta a mano), `formatMethodRuleForPrompt`, le tre guardie su `kE` qui sopra. I confronti con `"financial"` che trattano l'immobiliare come gli altri profili per scelta sono: `dataset-tables.tsx:121` e i rami delle lenti (`postcheck.ts:672`, `:819`, `:1022`, e `buildLensContext` in `lib/ai/lens-requests.ts`, dalla 10; al commit `7a351fb` è `app/api/ai/deep-value/verify/route.ts:291`). L'unico test che si accorge da solo del profilo nuovo è `__tests__/method-rule.test.ts:119-126` (itera sui profili e vuole famiglie note e distinte: P/B e NAV lo sono).

### 4.2 Le sei righe

| Campo | Prospetto | Monetario |
|---|---|---|
| `netTangibleAssets` | `balance` | sì |
| `fundsFromOperations` | `income` | sì |
| `netRentalIncome` | `income` | sì |
| `investmentProperty` | `balance` | sì |
| `loanToValue` | `balance` | no (punti percentuali) |
| `occupancyRate` | `balance` | no (punti percentuali) |

Negli stessi punti delle righe della 13b (§ 4.1 di quella spec): `FiscalYearFinancials` (dopo `regulatedAssetBase`, sotto un commento `// Property companies.`), `financialsRowSchema`, `STATEMENT_FIELD_KIND`, `PROFILE_FIELDS`, `MONETARY_FINANCIAL_FIELDS` (le quattro monetarie), `research-schema.ts`, `FINANCIALS_EXAMPLE`, `grounding-extract-schema.ts` (conto economico: `fundsFromOperations`, `netRentalIncome`; stato patrimoniale: le altre), `dataset-tables.tsx` (`FIELD_LABEL_KEY`; `RATIOS` guadagna `loanToValue` e `occupancyRate`). Etichette: «Net tangible assets (EPRA NTA)» / «Attivo netto tangibile (EPRA NTA)»; «Funds from operations (FFO)» / «Flusso della gestione ricorrente (FFO)»; «Net rental income» / «Canoni netti»; «Investment property (fair value)» / «Immobili di investimento (valore equo)»; «Loan to value (%)» / «Debito su immobili, LTV (%)»; «Occupancy (%)» / «Occupazione (%)». `__tests__/grounding-schema.test.ts:62` conta `PROFILE_FIELDS`: da 17 a 23; le righe scritte a mano nei test sono quelle elencate in 13b § 4.1.

`PROFILE_COLLECT.real_estate` (`lib/ai/research-prompt.ts:134`):

```
THIS COMPANY IS A PROPERTY COMPANY. Collect the statements as for any company, with one difference:
for this company the server computes neither ebitda nor freeCashFlow. Give them only when the
company states them, null otherwise.
Collect also, for the last ${PROFILE_ROWS_YEARS} fiscal years (ratios in percentage points, 43.2 = 43.2%):
- netTangibleAssets: the EPRA net tangible assets (EPRA NTA; EPRA NAV in the years before it
  existed), as a TOTAL in the dataset's unit. When the company states it only per share,
  netTangibleAssets is null and meta.notes carries the per-share figure;
- fundsFromOperations: the funds from operations (FFO) as the company states them; when it
  publishes no FFO, its EPRA earnings — say which in meta.notes;
- netRentalIncome: rental income less the property costs not recharged to tenants;
- investmentProperty: the fair value of the property portfolio, as the balance sheet or the
  company's own valuation summary states it;
- loanToValue: the loan-to-value ratio as the company states it;
- occupancyRate: the occupancy of the portfolio (financial occupancy when both are given).
```

`lib/ai/grounding-extract-prompt.ts`. Conto economico: una riga nuova dopo la :40, che è riservata a banche e assicurazioni: `- for a property company, only when the table states them: fundsFromOperations (FFO; EPRA earnings when no FFO is given) and netRentalIncome, monetary values, as totals and never per share; null otherwise`. Stato patrimoniale: si estende la :58 con `netTangibleAssets (EPRA NTA, the total, never the per-share figure) and investmentProperty, monetary values; loanToValue and occupancyRate, in PERCENTAGE POINTS`. Nello stesso file, come nella 13b: le chiavi nuove a `null` nei tre esempi JSON (conto economico le due sue; stato patrimoniale, :63, le altre quattro; blocco `other`, :127, tutte e sei), e `loanToValue` e `occupancyRate` nella frase del blocco `other` che elenca i rapporti «in PERCENTAGE POINTS» (:123), dove nessun errore avvisa.

`profileRowsMissing` (`method-rule.ts:108`): `const REAL_ESTATE_ROWS = ["netTangibleAssets", "fundsFromOperations", "netRentalIncome", "investmentProperty", "loanToValue", "occupancyRate"] as const;` e `lacksOwn` guadagna `|| (profile === "real_estate" && lacks(REAL_ESTATE_ROWS))`. `isUnasked` guadagna `|| (researchedFor === "real_estate" && (lacks(["ebitda"]) || lacks(["freeCashFlow"])))`: la ricerca di un'immobiliare non li calcola, quindi chi corregge il profilo legge «unasked» e può rifarla. Sono due condizioni in «o», non una lista sola: `lacks` vuole vuoti tutti i campi che riceve, e un EBITDA pubblicato nasconderebbe il flusso di cassa mancante.

`researchToDataset` (`lib/ai/research-to-dataset.ts:242`): su `real_estate` **nessuna derivazione** (il finanziario, dalla 13a, ha quella del patrimonio tangibile):

```ts
const derived =
  profile === "financial" ? deriveMissingTangibleBook(financials)
  : profile === "real_estate" ? []
  : [...deriveMissingEbitda(financials), ...deriveMissingFcf(financials)];
```

Il perché: l'EBIT pubblicato di un'immobiliare può contenere le rivalutazioni degli immobili (un EBITDA derivato le porterebbe con sé) e il suo flusso di cassa libero porta acquisti e vendite. Le due righe restano ciò che la società pubblica, o vuote.

### 4.3 Il payout sull'FFO

`payoutRatio(dataset, sharesFallback = null, profile: ValuationProfile = "operating")` (`method-rule.ts:44`), e `type Payout = { ratio: number; years: number; onFfo?: true }` (:27). Su `real_estate`, se almeno uno dei tre anni ha `fundsFromOperations` e un numero di azioni (lo stesso `shares` di oggi, ripiego compreso), si contano **solo** gli anni che li hanno: il guadagno per azione è `fundsFromOperations / shares`, un anno con l'FFO a zero o negativo si salta come oggi una perdita, e il risultato porta `onFfo: true`. Se nessuno dei tre li ha, vale il conto di oggi, senza `onFfo`. Un ripiego riga per riga mescolerebbe l'FFO con un utile che porta le rivalutazioni. `requiredMethods` (:124) gli passa il profilo. Gli altri chiamanti passano già da `requiredMethods` (`methodRuleText` in `lib/ai/deep-value-requests.ts` e `buildLensContext` in `lib/ai/lens-requests.ts`, dove li ha spostati la 10; `components/analysis-detail-body.tsx:159`; `postcheck.ts:1165`).

`formatMethodRuleForPrompt` (:162): su `real_estate` la riga del metodo principale finisce con ` — on the net tangible assets (EPRA NTA)`. La frase del payout dice «of its funds from operations» al posto di «of its earnings» solo quando `payout.onFfo` c'è: la funzione non riceve il dataset, la base la sa da lì. Su `real_estate` anche il ramo sotto soglia dice la base: «payout N% of its funds from operations on …» con `payout.onFfo`, «payout N% of its earnings on …» senza. `describePayout` (:80) con `onFfo` scrive «payout N% of FFO …» (la leggono `method_by_profile` e `implied_return`). Su `real_estate` il blocco guadagna un'ultima riga, sempre, con o senza `onFfo`: `- Dividend cover: "eps" here means funds from operations per share; call it funds from operations, never earnings.` Il blocco arriva alla valutazione e al report: senza, il prompt del report (`deep-value-prompts.ts:313`) chiama «earnings» la copertura. Gli altri profili non cambiano di un carattere.

**La scheda dei dividendi parla di FFO.** Sul profilo `real_estate` la copertura che il modello dichiara è l'FFO per azione (§ 4.5), quindi «EPS» sarebbe falso:

- `components/report/dividend-path-table.tsx`: `DividendPathTable` riceve `isOnFfo: boolean` (da `required?.profile === "real_estate"` in `dividend-outlook.tsx:183`); con `coverKind` `"eps"` e `isOnFfo` usa la chiave nuova `dividendCoverFfo` («FFO {value}» in entrambe le lingue).
- `components/report/dividend-outlook.tsx:102`: sullo stesso profilo la casella del payout dell'ultimo anno usa la chiave nuova `dividendPayoutFfo` («Payout (FFO)» / «Payout (su FFO)») e vale `dps / (fundsFromOperations / sharesToday(row))` (`lib/grounding/shares.ts`), sulla riga dell'extract con il `fiscalYear` di `last`; «—» se l'FFO o le azioni mancano, o se l'FFO non è positivo. `payoutOnEps` (`lib/dividends/projection.ts:65`) non cambia.
- La casella del payout cumulato (:106) usa, con `required.payout.onFfo`, la chiave nuova `dividendPayoutCumulativeFfo` («Cumulative payout on FFO ({years}y)» / «Payout cumulato sull'FFO ({years}a)»).
- `checkDividendPayable` (`postcheck.ts:831`) riceve il profilo come ultimo argomento dalla chiamata in `buildGates` (:1091) e scrive «FFO» al posto di «EPS» quando il profilo è `real_estate` e `coverKind` è `"eps"`.

### 4.4 Il controllo: `justified_ptbv` con le righe dell'immobiliare

`lib/grounding/declared-levers.ts`:

```ts
/** The words a book check speaks in: a bank's, or a property company's. */
export type BookWords = { ret: string; book: string };
export const BANK_WORDS: BookWords = { ret: "RoTE", book: "tangible book" };
export const PROPERTY_WORDS: BookWords = { ret: "FFO return", book: "net tangible assets" };

/** A property company read as the book check reads a bank: the book is the net tangible assets,
 *  the income the funds from operations, the return one over the other at the year end. */
export function propertyBookYears(rows: FiscalYearFinancials[]): BankYear[] {
  return rows.map((r) => ({
    fiscalYear: r.fiscalYear,
    tangibleBookValue: r.netTangibleAssets,
    netIncome: r.fundsFromOperations,
    rote: num(r.fundsFromOperations) && num(r.netTangibleAssets) && r.netTangibleAssets > 0 ? (r.fundsFromOperations / r.netTangibleAssets) * 100 : null,
    totalEquity: r.totalEquity,
    sharesDiluted: r.sharesDiluted,
    cet1Ratio: null, riskWeightedAssets: null, solvencyRatio: null, solvencyCapitalRequirement: null, capitalTarget: null,
  }));
}
```

`BankYear` è esportato. `checkJustifiedPtbv` guadagna `words?: BookWords` nell'oggetto delle opzioni (default `BANK_WORDS`) e lo passa a `checkBankBook`: ogni «RoTE», «tangible book» e «tangible book value» scritto nei dettagli diventa `words.ret` e `words.book`, compreso il testo della 13a per un libro non positivo («tangible book value of {anno} not positive ({v})», che su un'immobiliare è «net tangible assets of {anno} not positive ({v})»). `BANK_WORDS.book` è «tangible book»: su una banca i due dettagli che oggi dicono «tangible book value» perdono la parola «value» e diventano «no tangible book for {anno} in the dataset» e «tangible book of {anno} not positive ({v})»; gli altri testi della banca non cambiano. In `__tests__/gates-by-profile.test.ts` si riallineano a queste due frasi le asserzioni che contengono «no tangible book value for» (:151, :152, :303) e quelle della 13a sul libro non positivo che contengono «tangible book value of». Niente altro cambia nel conto: il driver contro il libro dell'ultimo esercizio (3 %), l'utile contro `roe × driver`, il tetto sul rendimento più alto pubblicato, le azioni mosse dopo la chiusura. Un capitale in eccesso dichiarato su un'immobiliare è rosso da sé (13b: nessun obiettivo nel dataset).

`postcheck.ts:1093`:

```ts
  if (profile === "financial" || (profile === "real_estate" && !isLens)) {
    const isProperty = profile === "real_estate";
    const rows = ctx.dataset?.financials ?? [];
    // … isDriverComparable, today as they are
    const peBridge = !isProperty && methodFamily(result.crossCheck?.method ?? "") === "pe" ? result.crossCheck?.bridge : undefined;
    gates.push(checkJustifiedPtbv(result.leverBasis, result.base?.bridge, isProperty ? propertyBookYears(rows) : rows, contract, isDriverComparable,
      {
        peBridge, costOfEquity: result.costOfCapital?.costOfEquity, today,
        otherExcess: [result.bull?.bridge?.excessCapital, result.bear?.bridge?.excessCapital], // the 13b's: optional, tsc is silent without it
        words: isProperty ? PROPERTY_WORDS : BANK_WORDS,
      }));
  }
```

Si riscrivono i tre commenti che diventano falsi: `lib/grounding/gate-codes.ts:32` e la testa di `checkJustifiedPtbv` (banche, assicurazioni e società immobiliari) e quello sopra `gatesForProfile(…)` in `postcheck.ts:1168` (una lente su una holding o su un'immobiliare). «banks and insurers only» accanto a `excessCapital` in `deep-value-prompts.ts:159` resta: è vero, ed è nel golden.

`dataWeaknessOf` (`lib/report/reliability.ts`, dalla 11): la storia del multiplo non si guarda quando il profilo del dataset (`datasetProfile(extract)`) è `financial` o `real_estate`, perché lì il P/B è giustificato dalla formula e non usa la storia (T-251: «la storia che il metodo usa»). La firma non cambia.

### 4.5 Che cosa legge il modello

`lib/ai/deep-value-prompts.ts`:

- La tabella dei metodi (:454-459) guadagna la riga

```
| real_estate | P/B on the net tangible assets, justified: (FFO return − g) / (cost of equity − g), leverBasis.kind "formula" | NAV: the property portfolio at the yield you state, less net debt and minorities |
```

- `buildValuationSystemPrompt` (:434): `const isOnBook = profile === "financial" || profile === "real_estate";` al posto di `isFinancial` dove decide `declaredLeversJson` (:517: `normalizedNetIncome` nel JSON); il blocco del profilo diventa `profile === "financial" ? FINANCIAL_PROFILE_BLOCK : profile === "real_estate" ? REAL_ESTATE_PROFILE_BLOCK : ""`. Anche la coda della riga «P/B (financial profile)» (:492) guadagna un ramo: con `profile === "real_estate"` è ` For this company the book value is the NET TANGIBLE ASSETS and the return is the funds from operations over them: the Real-estate profile section above has the whole formula, and what to do when the dataset has no net tangible assets.`; sugli altri profili il testo non cambia di un carattere. `leverBasisJsonLine` e `declaredLeversJson` rinominano il parametro in `isOnBook`. In `buildAnalystSystemPrompt` (:795) cambia la sola chiamata, `declaredLeversJson({ isOnBook: isFinancial })` (la 12b l'ha messa al posto di :832): una lente su un'immobiliare non ha il blocco del profilo, e il testo prodotto resta identico.
- Il blocco nuovo:

```
## Real-estate profile — a property company (MANDATORY)
This company's value is the buildings it owns and rents out. Where another rule of this prompt asks for a DCF, a return on invested capital, a projected balance sheet or a primary multiple taken from the printed statistics, this section wins. Therefore:
- Primary method: P/B on the NET TANGIBLE ASSETS (EPRA NTA). Fair value per share = net tangible assets × (FFO return − g) / (cost of equity − g) / shares. The net tangible assets are already net of debt and of minorities: the primary bridge is an equity bridge ("netDebt": 0, "minorities": 0, no "excessCapital"). "driverValue" is the dataset's netTangibleAssets of driverYear, and "driverYear" is the LAST fiscal year the dataset reports, in all three scenarios; when the dataset has no netTangibleAssets for that year, the totalEquity of that year — say which. "multiple" is the justified multiple, leverBasis.kind is "formula" with "roe" = the return on net tangible assets you expect THROUGH THE CYCLE. Write "method" exactly as "P/B", never "P/NTA" or "P/NAV".
- One recurring income under the whole valuation. Start from the funds from operations a normal year earns — rents less property costs, overheads, interest and tax, WITHOUT revaluations and without gains on disposals — declare it in leverBasis as "normalizedNetIncome", and derive the return from it: "roe" = normalizedNetIncome / the BASE driverValue. The code redoes it.
- The through-the-cycle income is not last year's. Normalize occupancy and rents (the dataset's occupancyRate and netRentalIncome history: indexation fades, leases expire), and the cost of debt at the rates the company will refinance at (loanToValue says how much of the portfolio that is). Never assume more than the company has earned: the code compares your income with the highest FFO return on net tangible assets the dataset reports and fails one above it.
- A value under the net tangible assets is the normal result when the FFO return is under the cost of equity: do not pull the multiple towards 1.
- Cross-check, when METHOD RULE says NAV: revalue the portfolio yourself — the dataset's investmentProperty at the yield you think the market asks today, stated in your rationale. That value is the bridge's "driverValue" (an enterprise value, as for every NAV), and net debt and minorities come off it as for EV methods: never start a NAV from the net tangible assets, which are already net of debt. It is the asset view beside the income view of the primary method.
- Dividend path, whatever the cross-check: "coverKind" is "eps" and every "cover" is that scenario's funds from operations per share, never its accounting EPS (which carries the revaluations). METHOD RULE measures the payout on the funds from operations when the dataset has them.
- Scenarios differ through rents, occupancy, the cost of debt and growth — not through the multiple alone.
- Peers: same asset class only (shopping centres against shopping centres, logistics against logistics).
- "assumptions.roic" is null.
```

Tutto passa dai moduli di C-35. La riga che il comando accoda al messaggio dell'agente del profilo (`ricerca-prompt … profile` in `scripts/deep-value/commands.ts`) costruisce l'elenco da `VALUATION_PROFILES`: `real_estate` vi entra da solo, e lo prova il test di § 6 su `__tests__/deep-value-cli.test.ts`.

### 4.6 Il seed e il golden

- `scripts/seed-e2e.ts`: un titolo nuovo `IMMO` (utente A), sul modello di `bankWebDataset`: dataset `web`, `profile: "real_estate"`, `profileSource: "decider"`, tre esercizi con ricavi 150 / 155 / 160, EBITDA 110 / 114 / 118, utile −20 / 60 / 70, patrimonio netto 1.150 / 1.180 / 1.220, `netTangibleAssets` 1.200 / 1.220 / 1.250, `fundsFromOperations` 62 / 65 / 68, `netRentalIncome` 120 / 124 / 128, `investmentProperty` 2.100 / 2.120 / 2.150, `loanToValue` 44 / 43.5 / 43, `occupancyRate` 95 / 95.5 / 96, azioni 100, DPS 0.40 / 0.45 / 0.50, utile per azione −0.20 / 0.60 / 0.70, ogni altro campo `null`, `multiples`, `estimates` e `peers` vuoti; un'analisi `done` sul modello di `BANK_RESULT`, col metodo «P/B», driver 1.250 dell'ultimo anno, `leverBasis` a formula con `roe` 5.4 e `normalizedNetIncome` 67.5, controllo «DDM» (il payout sull'FFO è 1,35 / 1,95 = 69 %), `run.profile: "real_estate"`, senza `dataWeak` nel `run` e senza lenti. In `e2e/support/fixtures.ts` entrano `TICKERS.property` (`"IMMO"`), `IDS.datasetProperty` (`"e2e_ds_immo"`), `IDS.analysisProperty` (`"e2e_an_immo"`), `DECOY.propertyCompany` (`"Martora Immobiliare S.p.A."`, il `companyName` dell'analisi), `DECOY.propertyReport` (`"martora-report"`, nel testo del report) e la quotazione finta; seed e test leggono da lì. I valori, da cui dipendono i controlli:

| Che cosa | Valori |
|---|---|
| Prezzo | 9 EUR, in `priceAtAnalysis` e in `QUOTE_STUBS` (`[TICKERS.property]: { price: 9, currency: "EUR", changePercent: 0 }`; senza, `/api/quote` e `/api/history` finti rispondono 400) |
| Costo del capitale | `riskFree` 3.2, premio 5.5, `beta` 0.6, extra 0 → `costOfEquity` e `wacc` 6.5; `debtWeight` 0; `costOfDebt` e `taxRate` `null` |
| Fatti della nota web | `riskFree` 3.2, `beta` 0.6, `extraPremium` 0, `sharesOutstanding` 100; `netDebt` `null` |
| `assumptions` | `{ wacc: 6.5, roic: null, terminalGrowth: 1 }` |
| `leverBasis` | `growth` 1, `roe` 5.4: (5,4 − 1) / (6,5 − 1) = 0,80 |
| Scenari (driver 1.250, anno 2025, azioni 100, debito e minoranze 0, nessun `excessCapital`) | ribassista 0,64 → 8.00; base 0,80 → 10.00; rialzista 0,90 → 11.25; probabilità 0,25 / 0,5 / 0,25 |
| Sensibilità | rendimento dell'FFO [4.9, 5.4, 5.9] × costo del capitale [6, 6.5, 7] = [[9.75, 8.86, 8.13], [11, 10, 9.17], [12.25, 11.14, 10.21]] |
| Dividendi | `lastDps` 0.50, `longTermGrowth` 1, `coverKind` `"eps"` |
| DPS 2026-2028 | base 0.51 / 0.52 / 0.53; ribassista 0.45 / 0.45 / 0.46; rialzista 0.53 / 0.55 / 0.57 |
| `cover` (FFO per azione) | base 0.68 / 0.69 / 0.70; ribassista 0.58 / 0.58 / 0.59; rialzista 0.72 / 0.74 / 0.76 |
| Controllo DDM, senza `bridge` | 0,4789 + 0,4585 + 0,4388 + 8,0572 = 9.43 (−6 % dal base) |
| Campioni (base) | 9.6 / 9.8 / 10 / 10.2 / 10.4, col ribassista a −2 e il rialzista a +1.25 |
| Giudizi e margine | ciclicità `low`, prevedibilità `high`; `computeMarginOfSafety` dà 15, i prezzi d'acquisto li scrive `applyMarginOfSafety`, come sulla banca |

  Attesi verdi: `justified_ptbv` (5,4 % contro un massimo pubblicato di 5,44 %; driver 1.250 = 1.250), `lever_basis`, `cost_of_capital`, `fixed_inputs`, `cross_check`, `cross_check_basis`, `implied_return` (5,7 + 1 = 6,7 % contro 6,5 %, base 10 sopra il prezzo 9), `dividend_payable`, `method_by_profile`, `sensitivity_center`; sette controlli nascosti. Se alla prima corsa uno di questi non è verde, si rifà a mano il conto della sua riga: se torna, l'errore è nel codice nuovo; se non torna, si corregge il valore del seed. Un controllo non si allenta per il seed.
  `createdAt` dell'analisi `2026-08-20T10:00:00Z`: prima di quella della banca (2026-09-10), così la striscia dei tre titoli recenti della home non cambia. L'analisi porta una `run`, quindi un badge di affidabilità in più nell'elenco: in `e2e/pages.spec.ts:738` il conteggio di `/analyses` cresce di uno (quello di `/watchlist` no: `IMMO` non è in watchlist).
- `__tests__/deep-value-prompts-golden.test.ts`: un `DATASET_CICOGNA` (immobiliare, in `__tests__/fixtures/dataset-cicogna.ts` accanto agli altri due), con le sei righe piene, `multiples` vuoto, `ebitda` e `freeCashFlow` `null` in ogni esercizio (quindi `kE` nullo), e un caso nuovo, col primo numero libero nel file (la 11 e la 13a ne hanno già aggiunto uno ciascuna): sistema e messaggio della valutazione sul profilo `real_estate`; il messaggio fotografato porta la riga «Basis reconciliation: not applicable — this company's profile…».

## 5. Vincoli e trappole

- **Il modello dichiara, il codice verifica.** Qui vuol dire che: l'attivo netto tangibile e l'FFO vengono dal dataset, non dal modello; il multiplo giustificato, il rendimento e il driver si rifanno nel codice; il rendimento a cui il controllo NAV rivaluta gli immobili è un giudizio dichiarato, e come su ogni NAV il suo driver non è verificato (lo dice già `lever_basis`).
- **Position-blind.** Qui vuol dire che: niente del profilo legge una posizione; il profilo lo decide il classificatore dal nome e dal simbolo, o l'utente sul dataset.
- **I due metodi possono distare oltre il 60 %.** Col controllo NAV (payout sull'FFO sotto la metà, o non calcolabile), un'immobiliare che rende molto meno del costo del capitale ha un multiplo giustificato basso: sotto circa 0,62, se il NAV è vicino all'attivo netto tangibile, l'analisi si salva «non so valutarla» (`methods_far`, dalla 11), come per ogni altro titolo. È D-226 applicata senza eccezioni per profilo, non un errore: non si tocca la soglia e non si avvicina il multiplo a 1.
- **Nessun campo nuovo senza decisione** (regola 21): le sei righe sono «le sue righe» di D-235. Nessun campo e nessun valore nuovo nel JSON della valutazione (`coverKind` resta `"eps" | "fcf"`).
- **Le righe nuove vanno in `PROFILE_FIELDS`**, per la stessa ragione della 13b: fuori da lì spostano il golden di ogni profilo.
- **Un dataset `holding` di un'immobiliare salvato prima** non cambia da solo: lo cambia l'utente dal selettore, e `profileRowsMissing` risponde `"unasked"` (le righe non sono state chieste: rifai la ricerca). La produzione è vuota (D-98): nessuna migrazione di righe.
- **Il golden**: i casi di valutazione cambiano nella sola riga in più della tabella dei metodi; le lenti restano identiche; nasce un caso nuovo, la valutazione sul profilo `real_estate`, col primo numero libero nel file. Ogni altra differenza è un errore.
- **Sotto i 240 s** (regola 16): la parte `statements` di un'immobiliare raccoglie sei righe in più per tre anni, quasi tutte nella stessa tabella dei risultati annuali. Durata attesa: sopra quella del regolato, che raccoglie una riga sola, e vicina a quella di un finanziario; sotto i 240 s (la parte `statements` più lunga misurata finora è di 126 s). È una stima: la misurano le sei run di riscontro della 17. La leva è `PROFILE_ROWS_YEARS`, da 3 a 1. Il classificatore non cambia tetto (10 s).
- **L'etichetta del controllo a schermo** oggi nomina il RoTE e il patrimonio tangibile (`groundingGateJustifiedPtbv`): sul profilo `real_estate` si usa la chiave nuova `groundingGateJustifiedPnta`, «Justified multiple against the reported FFO return and net tangible assets» / «Multiplo giustificato, contro rendimento dell'FFO e attivo netto tangibile pubblicati». `GATE_LABEL_KEY` (`components/report/valuation-checks-card.tsx:81`, un `Record` per codice) non cambia; `GateRow` (:113) riceve `profile` e sceglie la chiave nuova quando `gate.code === "justified_ptbv" && profile === "real_estate"`. La card delle lenti non si tocca: su un'immobiliare le lenti non hanno questo controllo.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/method-rule.test.ts` | `requiredMethods` su `real_estate`: P/B e NAV; con DPS 0,50 e FFO per azione 0,68 il controllo è DDM; con un utile negativo e FFO positivo il payout si calcola lo stesso (sull'utile salterebbe l'anno); un anno su tre senza FFO → `years: 2` e `onFfo: true`; nessun anno con l'FFO → il conto di oggi senza `onFfo`, e la frase di `formatMethodRuleForPrompt` dice «of its earnings»; `formatMethodRuleForPrompt` porta la riga «Dividend cover» su `real_estate` e su nessun altro profilo; sotto soglia la frase dice «of its funds from operations» con `onFfo` e «of its earnings» senza, e su `operating` è quella di oggi; `describePayout` con `onFfo` dice «of FFO» | misurare il payout sull'EPS; ripiegare sull'EPS riga per riga; scrivere la riga su ogni profilo; lasciare il ramo sotto soglia senza la base |
| Puro | stesso file | `profileRowsMissing`: `real_estate` scelto dall'utente su un dataset senza le sei righe → `"unasked"`; cercato per `real_estate` e non trovate → `"notFound"`; cercato come `real_estate` e corretto a `operating`: senza EBITDA e senza flusso di cassa → `"unasked"`, col solo EBITDA → `"unasked"`, con entrambi → `null` | togliere la condizione su `researchedFor === "real_estate"` |
| Puro | `__tests__/gates-by-profile.test.ts` | `propertyBookYears` (rendimento 68 / 1.250 = 5,44 %); `checkJustifiedPtbv` con `PROPERTY_WORDS`: driver 1.250 contro NTA 1.250 verde, 1.300 rosso; `roe` 6,5 sopra il più alto pubblicato rosso; i dettagli dicono «FFO return» e «net tangible assets» e mai «RoTE»; con un NTA negativo il dettaglio dice «net tangible assets of {anno} not positive» e mai «tangible book»; su una banca, con le parole predefinite, i due dettagli sono «no tangible book for {anno} in the dataset» e «tangible book of {anno} not positive ({v})»; `gatesForProfile` nasconde i sette codici; `warningsForProfile` su `real_estate` tace `missing_bridge_inputs`, `no_multiples` e `basis_unverifiable` e tiene `eps_mismatch` | lasciare `BANK_WORDS` sull'immobiliare; lasciare «tangible book value» scritto a mano in uno dei due dettagli; lasciare `[]` in `WARNINGS_HIDDEN_BY_PROFILE` |
| Prompt | `__tests__/gates-by-profile.test.ts` (il testo di `formatGroundingForPrompt`), accanto al caso gemello della banca | su `DATASET_CICOGNA` (`multiples` vuoto, EBITDA `null`: `kE` nullo) il testo porta «this company's profile is not valued on an EV/EBITDA bridge» e mai «UNVERIFIABLE»; sullo stesso dataset letto come `operating` porta «UNVERIFIABLE»; su `DATASET_FENICOTTERO` (`kE` 1,00) letto come `real_estate` porta la riga `kE = 1.00` come su `operating` | in `prompt-format.ts`: lasciare la guardia sul solo `"financial"`; togliere la condizione su `kE` |
| Componente | `__tests__/grounding-preview.test.tsx`, accanto al caso gemello della banca, con lo stesso dataset `bare` (`multiples` vuoto, EBITDA `null`) e profilo `real_estate` | l'anteprima non mostra né la riga della base EBITDA (`groundingBasisRowTitle`) né la nota `groundingNoMarketImplied`; senza profilo le mostra come oggi | in `grounding-preview.tsx`: lasciare la guardia sul solo `"financial"` |
| Componente | `__tests__/valuation-checks-card.test.tsx`, accanto al caso gemello della banca, con lo stesso dataset `bare` (`multiples` vuoto, EBITDA `null`) e `run.profile` `real_estate` | la scheda dei controlli non mostra né la riga della base EBITDA né la nota `groundingNoMarketImplied`; su `operating` le mostra come oggi | in `valuation-checks-card.tsx`: lasciare la guardia sul solo `"financial"` |
| Componente | `__tests__/valuation-checks-card.test.tsx` | `justified_ptbv` su `run.profile` `real_estate` ha l'etichetta «Justified multiple against the reported FFO return and net tangible assets»; su `financial` quella di oggi | lasciare in `GateRow` la sola `GATE_LABEL_KEY` |
| Puro | `__tests__/valuability.test.ts` | `dataGaps` su un dataset `real_estate` di tre esercizi con le azioni: patrimonio netto e FFO, senza utile → nessuna lacuna; patrimonio netto e utile, senza FFO → nessuna; senza FFO e senza utile → `rows_missing`; senza patrimonio netto → `rows_missing` | leggere il solo `netIncome` |
| Puro | `__tests__/reliability.test.ts` | un P/B su `financial` e su `real_estate` con `multiples` vuoto non dà `history_short`; un EV/EBITDA su `operating` con due anni lo dà | togliere l'eccezione sul profilo |
| Puro | `__tests__/grounding-postcheck.test.ts` | un report `real_estate` porta `justified_ptbv`; una lente sullo stesso profilo no, e vede i controlli come su `operating` | togliere `!isLens` |
| Puro | `__tests__/research-to-dataset.test.ts` | su `real_estate`, EBIT e ammortamenti, flusso operativo e investimenti presenti: `ebitda` e `freeCashFlow` restano `null`, nessun avviso di derivazione | derivarli come su `operating` |
| Puro | `__tests__/method-gates.test.ts` (`describe("dividend_payable")`) | su `real_estate` il dettaglio dice «FFO», sugli altri profili «EPS» | non passare il profilo |
| Contratto | `__tests__/research-contract.test.ts`, `__tests__/grounding-extract-contract.test.ts`, `__tests__/profile-decider.test.ts` | schema, esempio e prompt con le sei righe; l'enum dello strumento ha cinque valori; il testo del classificatore nomina `real_estate` e non mette più gli immobili in `holding` | — |
| Script | `__tests__/deep-value-cli.test.ts` | il messaggio scritto da `ricerca-prompt` per `profile` contiene ogni voce di `VALUATION_PROFILES` | rimettere l'elenco a mano |
| Prompt | `__tests__/deep-value-prompts-contract.test.ts` | il sistema di una valutazione `real_estate` porta il blocco (con `every "cover"` in FFO e mai `coverPerShare`) e `normalizedNetIncome`; quello di una operativa no | — |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | § 5 | — |
| Componente | `__tests__/dataset-section.test.tsx` (`describe("DatasetSection — the company's valuation profile")`) | cinque opzioni, la quinta «Property company»; scelta, chiama il salvataggio del profilo con `real_estate` | — |
| Componente | `__tests__/dividend-outlook.test.tsx` | con `required.profile` `real_estate`: «FFO 0.680» sotto il dividendo, «Payout (FFO)» sulla riga dell'ultimo anno, «Cumulative payout on FFO (3y)»; «—» senza FFO; su un altro profilo le etichette di oggi | lasciare `dividendCoverEps` |
| e2e | `e2e/pages.spec.ts` | la pagina dell'analisi di `IMMO`: profilo, righe, controllo con l'etichetta nuova («✓ Justified multiple against the reported FFO return and net tangible assets») e i dettagli «FFO return» e «net tangible assets»; la scheda dei dividendi con «FFO» | — |
| e2e | `e2e/pages.spec.ts` (il test del profilo senza righe, :529) | su `/analyze` il selettore offre «Property company», la salva nel dataset (`meta.profile` `real_estate`) e dice che le righe del profilo mancano; poi si torna al profilo del seed | — |

## 7. Il collaudo

- **A**: `ci:local` verde. Fotografie a 1280 e 390. **Prima** (sul codice di partenza): il selettore del profilo su un dataset, con quattro voci; la pagina dell'analisi della banca del seed; `/analyses`. **Dopo**: le stesse, più la pagina dell'analisi di `IMMO` (tabella del dataset, scheda dei controlli, badge del metodo, scheda dei dividendi con le tre etichette in FFO). Devono cambiare il selettore (una quinta voce) e `/analyses` (la riga di `IMMO`); la pagina della banca no. La pagina di `IMMO` non ha un prima: nella pagina del collaudo lo si dice.
- **Col comando, senza spesa** (regola 18): due lanci. Il primo è il piccolo controllo, `/deep-value ENI.MI CE.MI --riusa-dataset`, seguito da `confronta`: il dataset è quello dell'ultima corsa (una ricerca nuova muoverebbe i numeri da sola) e del prompt cambia una riga, quindi nessun numero deve muoversi per effetto di questa spec: stessi metodi, valore base nell'intervallo dei cinque campioni dell'analisi precedente dello stesso titolo; nota web e quotazione sono nuove, quindi uno scarto fuori dall'intervallo si riporta nella pagina e non si attribuisce da solo alla spec. Su CE.MI l'affidabilità può perdere il solo motivo della storia corta del multiplo (I9). Il secondo, anticipato come prova, è la SIIQ del lotto 3 di D-240, `/deep-value IGD.MI`, **con la ricerca rifatta** (senza `--riusa-dataset`). Attesi su IGD.MI: il classificatore risponde `real_estate`; il dataset porta le righe che la società pubblica; metodo principale P/B sull'attivo netto tangibile, controllo DDM o NAV secondo il payout sull'FFO; `justified_ptbv` calcolato, con le parole dell'immobiliare; se il controllo è il NAV, «non so valutarla» per `methods_far` è un esito ammesso. Per IGD.MI la pagina del collaudo dice profilo, metodi, stato del controllo e, in quel caso, la distanza in percentuale fra i due metodi, senza altre cifre del titolo.
- **Impatto su chi usa l'app**: un'immobiliare non è più valutata come una holding; chi ha un dataset di un'immobiliare salvato come holding lo vede ancora così finché non cambia il profilo; una banca o un'assicurazione con meno di tre anni di P/B nelle statistiche non perde più affidabilità per quella storia.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL (profilo e righe vivono in `dataJson`).

## 9. Documentazione

- `doc/guide/valutazione.md` § 1 (i profili e i loro metodi: la quinta riga; il payout sull'FFO); § 2.7 (l'affidabilità: la storia del multiplo non conta su `financial` e `real_estate`); § 3 (le lenti su un'immobiliare scelgono il metodo); § 2.9 («If a research part passes 240 s»): `PROFILE_ROWS_YEARS` è la prima leva anche su un'immobiliare.
- `doc/guide/dataset.md` § 5 (la voce «The company's profile»): i profili sono cinque, e un'immobiliare corretta a un altro profilo può essere senza EBITDA e flusso di cassa libero; § 5.3 (le sei righe, chi le raccoglie, il caso «solo per azione»); § 5.1 (`justified_ptbv` sui due profili; i controlli e gli avvisi nascosti); § 5.4 (la scheda dei dividendi in FFO).
- `CLAUDE.md`: niente in § Not yet present; «Last Updated».
- Saldi attesi: `valutazione.md` sotto +8 righe, `dataset.md` al più +8, `CLAUDE.md` solo la voce «Last Updated», `AGENTS.md` zero. Si misura a inizio sessione; tetto 400 righe per guida (regola 3).
- Indice: C-33 guadagna il quinto profilo, la firma nuova di `payoutRatio` e `Payout.onFfo?`; C-34 le sei righe; C-36 e T-251 l'eccezione di `dataWeaknessOf` (la storia del multiplo non si guarda su `financial` e `real_estate`); regola 8 (golden).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Un metodo «P/FFO» con un nome suo | chiuso per scelta: il rendimento dell'FFO è già dentro il multiplo giustificato |
| Un blocco del profilo nel prompt delle lenti | chiuso per scelta (§ 3): come su regolato e holding |
| L'attivo netto tangibile pubblicato solo per azione | limite dichiarato in `dataset.md` § 5.3; se il giro (17) lo incontra diventa un rilievo |
| Chi costruisce per vendere, i fondi immobiliari quotati (non sono azioni di una società: bloccati dalla 11) | `operating`; 11 |
| La run a pagamento su questo profilo | 17 (una delle sei run di riscontro, T-248) |

---

`/implementa doc/evoluzioni/14-profilo-immobiliare.md` · Opus 5.6 · medium · L · un quinto valore in ogni tabella per profilo, sei righe del dataset, un blocco di prompt e `justified_ptbv` esteso a un secondo profilo.
