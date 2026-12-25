# 09g — Il profilo finanziario e le righe del dataset che mancano: banche e assicurazioni, RAB, azioni di fine periodo

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.7, proposta 7); riletta in modo adversariale il 2026-11-29: 36 rilievi, 15 decisioni (D-190, D-197, D-198, D-199, D-210, D-211, T-99, T-116, T-117, T-118, T-146…T-150). È la spec che D-120 rimandava a dopo la serie (D-182 la porta qui).
> **Branch**: `feature/financial-profile` da `develop`. **Dipende da**: 09f unita il 2026-12-25 (il profilo nel dataset, `requiredMethods`, il decisore, `run.profile`, `opts.profile`), 09b unita il 2026-12-24 (`leverBasis`, i fatti della nota web, `checkFixedInputs`, `scripts/comparison-run.ts`), 09d2 unita il 2026-12-25 (`ARITHMETIC_GATES`), 09e unita il 2026-12-25 (le lenti: `isLens`, `LENS_UNDECLARED_GATES`, `LENS_REPAIRABLE_GATES`). **La leggono**: 07b (i grafici dei fondamentali per profilo), 08b.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-99, D-120, D-182, D-190, D-197, D-198, D-199, D-210, D-211; scelte T-95, T-96, T-99, T-101, T-116, T-117, T-118, T-146…T-150, T-195, T-196, T-197, T-199, T-202; contratto C-34 (e C-29, C-32, C-33, che qui cambiano); regole § 7: 1, 8, 9, 13, 16, 17.

## 1. Il problema oggi (prove, commit `0590986`; cifre da `confronto.json`, `revisione3.json`)

| Ticker | Gate «non calcolabile» nelle 5 run (su 17) | Campi nulli nell'ultimo esercizio del dataset |
|---|---|---|
| CE.MI (banca) | 7 sempre: `basis_same`, `multiple_vs_market`, `trailing_forward`, `netdebt_trajectory`, `roic_vs_wacc`, `cross_check_basis`, `dividend_coverage` | azioni, patrimonio netto, debito, debito netto, capex, flusso libero |
| G.MI (assicurazione) | gli stessi 7 | EBITDA, EBIT, debito, debito netto, flussi |
| ENAV.MI (regolata) | da 4 a 6 secondo la run | utile per azione, azioni, debito, cassa, flussi |
| ZEST.MI (holding) | 6 | debito, capex, flusso libero |
| RACE.MI | 4 | — |

- Su banche e assicurazioni sette gate su diciassette non hanno senso: cercano un ponte su EBITDA, un debito netto, un flusso libero (R-19). La card dei controlli li mostra grigi, e ciò che per una banca conta (capitale, redditività del patrimonio tangibile, costo del rischio) non è nel dataset: `FiscalYearFinancials` (`types/grounding.ts`, da riga 57) ha le righe di una società industriale.
- La ricerca chiede a tutti le stesse righe (`PART_TEXT.statements.collect`, `lib/ai/research-prompt.ts`) (R-20), e su una banca il codice deriva un EBITDA che non descrive nulla (`deriveMissingEbitda`, `lib/ai/research-to-dataset.ts:195`: avviso `ebitda_derived` su CE.MI).
- Le azioni mancano in due dataset su cinque (`sharesDiluted` nullo in ogni esercizio di CE.MI ed ENAV.MI); su ZEST.MI sono la media ponderata (160,5 milioni contro 198,1 di fine periodo). La distribuzione di ENAV.MI si calcola solo con le azioni prese altrove (09f), `dividend_coverage` non si calcola, e il ponte usa un numero di azioni che cambia fra le run (R-10): il prompt dice solo «SAME unit as sharesDiluted» (`deep-value-prompts.ts:114`).
- Per ENAV.MI il metodo primario oscilla fra DCF ed EV/EBITDA (R-4); la base regolatoria, che darebbe un EV/RAB, non ha una riga.

## 2. Obiettivo e criteri di accettazione

Il dataset porta le righe che il profilo chiede; la ricerca le raccoglie; la valutazione di una banca o di un'assicurazione usa il patrimonio tangibile e il capitale in eccesso; i gate senza senso per il profilo non si mostrano né si contano, e uno nuovo verifica il multiplo giustificato.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | Dieci campi nuovi, tutti nullable con default `null`, nel tipo, nei tre schemi (dataset, ricerca, estrazione) e nella fusione; un dataset salvato prima si legge senza migrazione | `grounding-schema.test.ts`, `research-contract.test.ts`, `grounding-extract-contract.test.ts`, test di fusione |
| 2 | La parte `statements` della ricerca chiede le righe del profilo e `sharesOutstanding` per tutti; su un profilo finanziario non deriva EBITDA né flusso libero | `research-contract.test.ts`, `research-to-dataset.test.ts` |
| 3 | Le tabelle del dataset mostrano le righe nuove che hanno un valore; l'anteprima avvisa quando il profilo scelto dall'utente non ha le sue righe e offre di rifare la ricerca (D-197) | `dataset-tables.test.tsx`, `grounding-preview.test.tsx` |
| 4 | Regolato con la RAB nel dataset → primario EV/RAB (`requiredMethods`) | `method-rule.test.ts` |
| 5 | Profilo finanziario: il blocco suo nel prompt della valutazione e delle lenti; il ponte ammette `excessCapital`; il gate `justified_ptbv`; le lenti vincolate alla regola (D-199) | contratto dei prompt; golden (1), (3) ×3, (9) rigenerati, (10) aggiunto; `grounding-postcheck.test.ts`; `verify-route.test.ts` |
| 6 | I gate non pertinenti al profilo non sono mostrati né contati da nessun lettore (D-198); la card dice quanti; gli avvisi del ponte EV/EBITDA tacciono su un finanziario | `gates-by-profile.test.ts`, `valuation-checks-card.test.tsx`, `grounding-warnings.test.ts` |
| 7 | Dove serve il numero di azioni di oggi vale `sharesOutstanding ?? sharesDiluted` (T-116); `fixed_inputs` giudica le azioni del ponte al 2 % (D-211) | `shares.test.ts` e i test dei lettori |
| 8 | **Run di confronto** (§ 7): ricerca rifatta su quattro ticker, analisi su due | `misure-09g.md` e gli export nella cartella del giro |

## 3. Decisioni

Già prese: D-120 (i campi, il P/TBV giustificato, il capitale in eccesso), D-182, T-96. Dalla lettura adversariale del 2026-11-29:

- **D-190**: `justified_ptbv` fallito è **rosso** (`SEVERE_FAIL_GATES`) e conta nell'affidabilità (`ARITHMETIC_GATES`).
- **D-197**: quando l'utente corregge il profilo dopo la ricerca e le righe del profilo nuovo mancano, l'anteprima lo dice e offre di rifare la ricerca con quel profilo.
- **D-198**: gate nascosti per profilo. Finanziario: `basis_same`, `multiple_vs_market`, `trailing_forward`, `netdebt_trajectory`, `roic_vs_wacc`, `dividend_coverage`, `dcf_recompute` (sette). Holding: `basis_same`, `multiple_vs_market`, `trailing_forward`, `roic_vs_wacc`, `dcf_recompute` (cinque). Regolato quando il primario della regola è EV/RAB: i quattro del ponte su EBITDA. Operativo: nessuno. `cross_check_basis` e `implied_return` restano, grigi col motivo sotto la soglia di distribuzione. Su un finanziario tacciono gli avvisi del dataset sul ponte EV/EBITDA.
- **D-199**: su un profilo finanziario le lenti ricevono il blocco del profilo e `METHOD RULE`, e la regola le vincola: `method_by_profile`, `lever_basis` e `justified_ptbv` si calcolano sui loro numeri. Sugli altri profili la lente sceglie il suo metodo.
- **D-210** (eccezione alla regola 17): la run di confronto rifà la ricerca. CE.MI ed ENAV.MI con ricerca e analisi, G.MI e ZEST.MI con la sola ricerca.
- **D-211**: la soglia sulle azioni in `fixed_inputs` è fissata: 2 % fra le azioni del ponte base e quelle di oggi.
- **T-99**: il server scrive `contract: 4`. Sotto 4, `justified_ptbv`, la soglia sulle azioni e il vincolo delle lenti sono «saved before this check».
- **T-116**: ogni lettore del numero di azioni **di oggi** passa a `sharesToday(row)` = `sharesOutstanding ?? sharesDiluted`: la distribuzione, la copertura del dividendo (gate e card), `fixed_inputs`, la capitalizzazione degli ancoraggi, `netdebt_trajectory`, il totale dei dividendi della riconciliazione, l'avviso `missing_bridge_inputs`, e la riga `"shares"` del prompt. I conti storici per azione (l'utile per azione ricalcolato, il salto delle azioni fra esercizi) restano su `sharesDiluted`.
- **T-117**: l'estratto dei prompt tace i dieci campi nuovi quando sono nulli: un operativo non paga cinquanta chiavi vuote, e i golden che contengono l'estratto non cambiano.
- **T-146**: nelle tabelle del dataset ogni campo nuovo sta nella tabella del suo prospetto, con la fonte di quel prospetto; una riga dei dieci campi si mostra solo se almeno un esercizio ha il valore. Nessun gruppo a parte.
- **T-147**: su un profilo finanziario il JSON della lente dichiara anche `leverBasis` (la formula del multiplo giustificato): senza, `justified_ptbv` non avrebbe un rendimento da confrontare.
- **T-148, superata da T-196** (09f, 2026-12-25): la ricerca parte già dal profilo che l'utente ha scelto su un dataset del ticker (`userChosenProfile`, prima del decisore). «Rifai la ricerca» di D-197 non passa niente nel corpo.
- **T-149**: gli avvisi taciuti per profilo stanno in una costante, `WARNINGS_HIDDEN_BY_PROFILE`, letta da una funzione sola (`warningsForProfile`) nei tre punti dove gli avvisi si compongono; su un finanziario la ricerca non deriva EBITDA né flusso libero.
- **T-150**: il seed e2e guadagna una banca di fantasia, Banca Airone (`AIRN.MI`), dataset e analisi.
- **Unità**: i rapporti sono in punti percentuali (`cet1Ratio` 15,2; `costIncome` 48,5; `costOfRisk` 0,45; `combinedRatio` 94,1; `solvencyRatio` 212; `rote` 14,3); `tangibleBookValue`, `netInterestIncome`, `regulatedAssetBase` nell'unità del dataset; `sharesOutstanding` nella scala delle azioni.
- **Le righe del profilo si chiedono per gli ultimi tre esercizi** (`PROFILE_ROWS_YEARS = 3`), non cinque: stanno nei comunicati dei risultati, che la ricerca legge già.
- **Il metodo dei finanziari resta «P/B»** nell'elenco chiuso dei metodi; il driver è il patrimonio tangibile quando il dataset lo ha.
- **Il capitale in eccesso** lo dichiara il modello nel ponte dello scenario e il conto del ponte lo somma; il suo ammontare non è verificabile (mancano gli attivi ponderati) e la pagina lo dice mostrando quanto pesa sul valore.
- **Paste**: lo schema dell'estrazione accetta i campi nuovi; nessuna run reale di paste (D-99).

## 4. La soluzione

File toccati: circa 34 di codice e 15 di test. Una sessione.

### 4.1 Lo schema (C-34)

`types/grounding.ts`, `FiscalYearFinancials`: dieci campi `number | null`. `lib/grounding/schema.ts`, `financialsRowSchema`, dopo `dividendsPerShare`:

```ts
  // Added 2026-11: defaulted so every extract saved before parses.
  sharesOutstanding: nullableNumber.default(null),   // period end, net of treasury shares
  // Financial profile (banks, insurers): ratios in percentage points.
  tangibleBookValue: nullableNumber.default(null),   // attributable equity − intangibles, dataset unit
  rote: nullableNumber.default(null),                // return on tangible equity, as reported
  cet1Ratio: nullableNumber.default(null),
  costIncome: nullableNumber.default(null),
  costOfRisk: nullableNumber.default(null),          // loan-loss provisions over loans
  netInterestIncome: nullableNumber.default(null),
  combinedRatio: nullableNumber.default(null),       // insurers, P&C
  solvencyRatio: nullableNumber.default(null),       // insurers, Solvency II
  // Regulated profile.
  regulatedAssetBase: nullableNumber.default(null),  // year end, as the regulator or the company states it
```

Chi altro li porta, uno per uno:

- `types/dataset.ts`, `STATEMENT_FIELD_KIND` (le fonti per riga restano tre): `sharesOutstanding`, `tangibleBookValue`, `cet1Ratio`, `solvencyRatio`, `regulatedAssetBase` → `balance`; `rote`, `costIncome`, `costOfRisk`, `netInterestIncome`, `combinedRatio` → `income`. `lib/ai/research-to-dataset.ts` copia i campi di `STATEMENT_FIELD_KIND` (riga 56): li porta senza altro.
- `lib/ai/research-schema.ts`, `financialsRowSchema` della ricerca: gli stessi dieci campi, `nullableNumber.default(null)`.
- `lib/ai/grounding-extract-schema.ts`, uno schema per tipo di blocco, campi obbligatori e nullable come gli altri: `income_statement` + `rote`, `costIncome`, `costOfRisk`, `netInterestIncome`, `combinedRatio`; `balance_sheet` + `tangibleBookValue`, `cet1Ratio`, `solvencyRatio`, `regulatedAssetBase`, `sharesOutstanding`; `other` tutti e dieci. Gli esempi di `KIND_CONFIG` (`lib/ai/grounding-extract-prompt.ts`) mostrano i campi a `null` e una riga dice le unità; `toFullFinancialsRow` (`app/api/ai/grounding/extract/route.ts:103`) copia i dieci campi, uno per riga come gli altri.
- `lib/datasets/merge-sources.ts`, `MONETARY_FINANCIAL_FIELDS` guadagna `tangibleBookValue`, `netInterestIncome`, `regulatedAssetBase`, `sharesOutstanding`: si riscalano quando le unità dei due dataset differiscono. I sei rapporti no. Per il resto i campi nuovi seguono la regola degli altri (il primario vince, il secondario riempie i nulli).
- `lib/grounding/prompt-format.ts`, `formatExtract` (T-117): il sostituto di `JSON.stringify` rende `undefined` anche per ognuno dei dieci campi quando il valore è `null`.
- `lib/grounding/shares.ts` (nuovo, puro): `sharesToday(row: Pick<FiscalYearFinancials, "sharesOutstanding" | "sharesDiluted">): number | null` rende `row.sharesOutstanding ?? row.sharesDiluted`.

Nessuna colonna, nessuna DDL: le righe vivono in `dataJson`.

### 4.2 La ricerca, per intero dove cambia (`lib/ai/research-prompt.ts`)

`buildResearchSystemPrompt({ currentDate, part, profile }: { currentDate: string; part: ResearchPart; profile: ValuationProfile })`: per la parte `statements` il blocco `collect` riceve in coda la riga delle azioni (per tutti) e il blocco del profilo; le altre parti ignorano `profile`. `export const PROFILE_ROWS_YEARS = 3`, e i due blocchi scrivono quel numero.

Per tutti, dopo la riga «- cash flow: …»:

````text
- share count today: sharesOutstanding — the shares outstanding at year end, net of treasury
  shares, from the balance-sheet notes or the cover of the annual report (not the
  weighted-average count of the EPS note: that is sharesDiluted).
````

Profilo `financial`:

````text
THIS COMPANY IS A BANK OR AN INSURER. EBITDA, net debt, capex and free cash flow do not describe
it: leave ebitda, totalDebt, netDebt, capex and freeCashFlow null without searching for them,
and collect instead, for the last 3 fiscal years (ratios in percentage points, 15.2 = 15.2%):
- tangibleBookValue: equity attributable to shareholders minus goodwill and other intangibles,
  as the company states it (tangible book value, tangible equity);
- rote: return on tangible equity as the company reports it (not ROE);
- for a bank: netInterestIncome; costIncome (cost/income ratio); costOfRisk (loan-loss provisions
  over customer loans, in percentage points: 45 basis points is 0.45); cet1Ratio (CET1 ratio,
  fully loaded when both are given);
- for an insurer: combinedRatio (property & casualty); solvencyRatio (Solvency II ratio).
revenue is the bank's total income (operating income, margine di intermediazione) or the insurer's
gross written premiums; say which in meta.notes. A field that does not apply to this company is null.
````

Profilo `regulated`:

````text
THIS COMPANY IS A REGULATED NETWORK OR INFRASTRUCTURE OPERATOR. Collect also, for the last 3
fiscal years:
- regulatedAssetBase: the regulatory asset base (RAB) at year end, as the regulator or the
  company states it, in the dataset's unit. When the company is regulated on another base
  (determined costs, a tariff cap without an asset base), regulatedAssetBase is null and
  meta.notes says which base the regulation uses.
````

Profili `operating` e `holding`: nessun blocco in più. L'esempio JSON della parte (`FINANCIALS_EXAMPLE`) mostra i dieci campi a `null`, così «Exactly the keys shown» vale per tutti. La regola «Never compute a figure from other figures» resta: il patrimonio tangibile si prende dove la società lo scrive.

Nella rotta (`app/api/ai/research/route.ts`):

- Il profilo arriva al builder dal decisore, chiamato poco prima nella stessa richiesta della parte `statements` (09f).
- **Profilo scelto dall'utente** (T-196, in codice dalla 09f): la parte `statements` lo legge da `userChosenProfile(userId, ticker)` prima del decisore, e il blocco del profilo nel prompt segue quello; nessun campo nuovo nel corpo della richiesta.
- **Nessuna derivazione su un finanziario**: `combineResearchParts` passa il profilo a `researchToDataset(output, seenUrls, profile)`; con `financial`, `deriveMissingEbitda` e `deriveMissingFcf` non si chiamano e gli avvisi `ebitda_derived` e `fcf_derived` non nascono.

### 4.3 La regola dei metodi e le azioni

`lib/grounding/method-rule.ts`:

```ts
/** A regulated company is valued on its asset base when the dataset has one. */
function hasRab(dataset: GroundedFinancials): boolean {
  return dataset.financials.slice(-3).some((f) => f.regulatedAssetBase != null);
}
// in requiredMethods:
const primary = profile === "regulated" && hasRab(dataset) ? ["EV/RAB"] : base.primary;

/** true when the user-chosen profile asks for rows the dataset does not have: the preview
 *  then offers to run the research again with that profile. */
export function profileRowsMissing(extract: GroundedFinancials): boolean {
  if (extract.meta.profileSource !== "user") return false;
  const rows = extract.financials;
  if (extract.meta.profile === "financial") return rows.every((f) => f.tangibleBookValue == null && f.rote == null);
  if (extract.meta.profile === "regulated") return rows.every((f) => f.regulatedAssetBase == null);
  return false;
}
```

`formatMethodRuleForPrompt`, seconda riga per un regolato: con la RAB «- Primary method: EV/RAB — the dataset has the regulated asset base»; senza «- Primary method: EV/EBITDA — the dataset has no regulated asset base». Gli altri profili come nella 09f.

I lettori delle azioni di oggi (T-116), ognuno con `sharesToday`:

| Lettore | Oggi | Dopo |
|---|---|---|
| `payoutRatio` (`method-rule.ts`) | `f.sharesDiluted \|\| fallback` (zero azioni vale «mancano»; `fallback` è `sharesFallback` solo se il dataset dice la sua unità) | `f.sharesOutstanding \|\| f.sharesDiluted \|\| fallback` |
| `dividendCoverageRatio` (`postcheck.ts:699-701`), usato dal gate e, esercizio per esercizio, da `lib/dividends/projection.ts:61` (la card dei dividendi) | `latest.sharesDiluted` | `sharesToday(latest)` |
| `netdebt_trajectory` (`postcheck.ts:462-465`) | `latestFy.sharesDiluted` | `sharesToday(latestFy)` |
| ancoraggi (`lib/grounding/anchors.ts:169-172`, `269-277`, `329-362`) | `latestFy.sharesDiluted` | `sharesToday(latestFy)` |
| totale dei dividendi nella riconciliazione (`lib/grounding/reconcile.ts:181-182`) | `latestFy.sharesDiluted` | `sharesToday(latestFy)` |
| `hasBridgeInputs` (`lib/grounding-warnings.ts:72-77`) | `latestFy.sharesDiluted != null` | `sharesToday(latestFy) != null` |
| `checkFixedInputs` (09b) | il fatto della nota, mostrato | vedi sotto |

Restano su `sharesDiluted`: l'utile per azione ricalcolato (`reconcile.ts:105-107`) e il salto delle azioni fra esercizi (`reconcile.ts:145-146`).

(Dalla 09b, 2026-12-24: `baseBridge.netDebt` può essere `null`; il gate è «non calcolabile» quando manca il fatto del tasso o del beta (T-160), e dal 2026-12-25 anche quando il beta trovato è fuori da 0,3–2,5, com'è su CE.MI (T-192): lì l'attesa di un verde vale se la ricerca trova un beta plausibile; nelle due run di confronto `facts.sharesOutstanding` è **nullo** in due su due, quindi la soglia poggia sulla riga del dataset, `latestShares`, e la distanza misurata su quella prende il posto di «shares not found by the web update», che resta se manca anche `latestShares`; nella 09g uno zero pubblicato vale come non trovato (oggi non riceve né distanza né nome); `FAMILY_MULTIPLE` di `postcheck.ts` dice quali metodi applicano un multiplo, e l’EV/RAB col multiplo ci entra, o `lever_basis` resta «the method applies no multiple»; dal contratto 2 un multiplo mancante su una famiglia di `FAMILY_MULTIPLE` è un fallimento (T-163), ma per l’EV/RAB la soglia è il contratto 4: nei contratti 2 e 3 il prompt gli faceva omettere il multiplo.) **`checkFixedInputs(c, facts, baseBridge, contract, latestShares?: number | null)`** (modifica C-29): chi chiama passa `sharesToday` dell'ultima riga del dataset. Le azioni di riferimento sono `[facts?.sharesOutstanding?.value, latestShares].find((v) => v != null && v > 0) ?? null`. Dal contratto 4, con riferimento e ponte base presenti, una distanza relativa sopra `SHARES_TOLERANCE = 0.02` fa fallire il gate, e la parte del dettaglio è «shares 3.1% from today's count (threshold 2%)»; sotto il contratto 4 la distanza è mostrata e non giudicata, come nella 09b. Senza fatti il gate di un report resta fallito come nella 09b («no facts block in the web update»); su una lente è «non calcolabile» (`NO_FACTS`, T-186), salvo senza costo del capitale, con un premio diverso dalla costante, un beta fuori da 0,3–2,5 (T-192) o, dal contratto 4, azioni oltre la soglia. In entrambi i casi il dettaglio porta la distanza dalle azioni della riga.

### 4.4 I prompt della valutazione, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

**(a) Blocco nuovo** `FINANCIAL_PROFILE_BLOCK`. `buildValuationSystemPrompt` guadagna `profile: ValuationProfile` (quello di inizio richiesta, 09f) e lo inserisce subito dopo `COST_OF_CAPITAL_BLOCK` solo quando è `financial`; i cinque campioni di una run lo condividono, quindi la cache del prompt tiene.

````text
## Financial profile — a bank or an insurer (MANDATORY)
This company's balance sheet is its business: deposits, loans and reserves are raw material, not financing. Therefore:
- No enterprise value, no EBITDA, no net debt, no free cash flow: every bridge is an equity bridge ("netDebt": 0, "minorities": 0).
- Primary method: P/B on TANGIBLE book value. Fair value per share = [tangible book value × (RoTE − g) / (cost of equity − g) + excess capital] / shares. "driver" is the tangible book value of driverYear (the dataset's tangibleBookValue when it has it, else book value — say which), "multiple" is the justified multiple, leverBasis.kind is "formula" with "roe" = the return on tangible equity you expect THROUGH THE CYCLE.
- The through-the-cycle RoTE is not last year's. Normalize the cost of risk (the dataset's costOfRisk history; a year far below its average flatters the return) and the rate environment (net interest income moves with rates: say what you assume). For an insurer, normalize the combined ratio for large-loss years. A RoTE above every year the dataset reports needs a stated reason.
- Excess capital: only capital above what the company itself targets (a CET1 ratio above its stated target or management buffer; a Solvency II ratio above its stated range), and only the part management has said it will return or deploy. Declare the amount in the bridge as "excessCapital", in the unit of "units"; 0 when the company states no target. Never count the whole buffer.
- Scenarios differ through the return (cost of risk, margins, combined ratio) and growth — not through the multiple alone.
- Peers: same business model only (a commercial bank against commercial banks, a composite insurer against composite insurers).
- "assumptions.roic" is null: return on invested capital has no meaning here. The dividend "coverKind" is "eps".
````

**(b) `BRIDGE_RULE`**, le due righe che cambiano, per intero:

````text
- Equity-value methods (P/E, P/B, Residual Income, DDM, DCF on FCFE): driverValue = the EQUITY driver (net income, book value or tangible book value, DPS; for a DCF on FCFE the equity value you summed), "netDebt": 0 and "minorities": 0 (the driver is already an equity figure), "multiple" = the equity multiple (P/E, P/B) or omitted (RI, DDM, FCFE). For a bank or an insurer the bridge may add "excessCapital": the per-share value is then (multiple × driverValue + excessCapital) / shares.
- EV/RAB: driverValue = the regulated asset base of driverYear, "multiple" = the EV/RAB premium you apply (1.00 = the asset base itself); netDebt and minorities as for EV methods. SOTP, NAV: driverValue = the summed value already computed, "multiple" omitted.
````

**(c) Il ponte dello scenario nel JSON** (`scenarioJsonLine`), tre righe:

- `"multiple"`: «OMIT this whole key for DCF/DDM/NAV/SOTP/Residual Income» (EV-RAB esce dall'elenco: ora lo dichiara).
- `"shares"`: `BRIDGE_UNIT.shares` diventa `"the shares outstanding today — the dataset's sharesOutstanding of the latest fiscal year, else its sharesDiluted — on the dataset's share scale"`. Vale anche per il ponte del metodo di controllo, che usa la stessa costante.
- dopo `"shares"`, una riga nuova, solo nel ponte degli scenari:

````text
      "excessCapital": <capital above the company's own target that will be returned or deployed, SAME unit as the dataset's meta.units — banks and insurers only, OMIT otherwise>,
````

**(d) Step 1** (09f), riga `regulated` della tabella: «EV/EBITDA on the company's own history — EV/RAB when METHOD RULE says the dataset has the regulated asset base».

**(e) Le lenti sul profilo finanziario** (D-199, T-147). `buildAnalystSystemPrompt` guadagna `profile: ValuationProfile`. Quando è `financial`:

- dopo `COST_OF_CAPITAL_BLOCK` (09e) entrano `FINANCIAL_PROFILE_BLOCK` e questo paragrafo, per intero:

````text
## Method (financial profile)
METHOD RULE in the first message binds you too: your primary method and your cross-check are the ones it names. Your independence is in the assumptions — the return through the cycle, the growth, the cost of risk, the excess capital — not in the method.
````

- nei due esempi JSON la riga `crossCheck` è quella della valutazione (`assumptionsCrossCheckJson({ methodRule: true })`), e dopo `costOfCapitalJsonLine()` (in codice dalla 09e, senza virgola finale) entra `leverBasisJsonLine()`, la riga `"leverBasis"` di `declaredLeversJson()` resa anch'essa senza virgola finale: `${costOfCapitalJsonLine()},\n${leverBasisJsonLine()}${killPriceLine}` (`killPriceLine` comincia con la sua virgola; il test «writes two JSON templates that parse» lo controlla). `declaredLeversJson()` mette la virgola da sé, e il golden (1) su quella riga non cambia.
- `buildAnalystBlindUserPrompt` e `buildAnalystUserPrompt` (il primo messaggio quando la fase 1 è degradata) guadagnano `methodRuleText?: string` e lo mettono dopo `FIXED INPUTS`, con una riga vuota sopra e sotto.

Sugli altri profili i prompt delle lenti sono quelli della 09e, byte per byte. `app/api/ai/deep-value/verify/route.ts` legge il profilo da `readSavedResult(row.resultJson).run?.profile` (assente → `operating`) e, quando è `financial`, calcola `methodRuleText` come la fase `report` (09f).

### 4.5 Tipi, sanificatore, gate

- `lib/ai/valuation-constants.ts`: `VALUATION_CONTRACT = 4`.
- `ValuationBridge.excessCapital?: number` (`components/report/types.ts`). `sanitizeScenarioBridge` lo tiene se è un numero finito ≥ 0, altrimenti lo toglie; `sanitizeCrossCheck` lo toglie sempre (vale solo sui ponti degli scenari). Il conto del ponte (`checkOneScenario`) somma `excessCapital` al valore del capitale prima di dividere per le azioni. Il sanificatore non conosce il profilo: un `excessCapital` su un profilo non finanziario è tenuto, sommato e mostrato.
- `lib/grounding/gates-by-profile.ts` (puro):

```ts
import type { GateCode } from "@/lib/grounding/postcheck";
import type { ReconciliationWarning } from "@/lib/grounding/reconcile";
import type { ValuationProfile } from "@/types/grounding";

const EBITDA_BRIDGE_GATES: GateCode[] = ["basis_same", "multiple_vs_market", "trailing_forward", "roic_vs_wacc"];

/** The gates that have no meaning for a profile: not shown, not counted by any reader.
 *  Measured on the five-ticker tour of 2026-11-28: on a bank and an insurer these were
 *  unavailable in 5 runs of 5; a grey row that can never turn green tells the reader nothing. */
export const GATES_BY_PROFILE: Record<ValuationProfile, GateCode[]> = {
  operating: [],
  regulated: [], // the four EBITDA-bridge gates when the rule's primary method is EV/RAB
  holding: [...EBITDA_BRIDGE_GATES, "dcf_recompute"],
  financial: [...EBITDA_BRIDGE_GATES, "netdebt_trajectory", "dividend_coverage", "dcf_recompute"],
};

export function gatesForProfile<T extends { code: GateCode }>(gates: T[], profile: ValuationProfile, primaryIsRab: boolean): { shown: T[]; hidden: GateCode[] } {
  const skip = new Set<GateCode>(profile === "regulated" && primaryIsRab ? EBITDA_BRIDGE_GATES : GATES_BY_PROFILE[profile]);
  return { shown: gates.filter((g) => !skip.has(g.code)), hidden: gates.filter((g) => skip.has(g.code)).map((g) => g.code) };
}

/** The dataset warnings about an EV/EBITDA bridge, silent where the profile has no such bridge. */
export const WARNINGS_HIDDEN_BY_PROFILE: Record<ValuationProfile, ReconciliationWarning["code"][]> = {
  operating: [], regulated: [], holding: [],
  financial: ["missing_bridge_inputs", "no_multiples", "basis_unverifiable"],
};

export function warningsForProfile(warnings: ReconciliationWarning[], profile: ValuationProfile): ReconciliationWarning[] {
  const skip = new Set(WARNINGS_HIDDEN_BY_PROFILE[profile]);
  return warnings.filter((w) => !skip.has(w.code));
}
```

Gli avvisi si compongono in tre punti, e `warningsForProfile` si applica in ognuno col profilo che quel punto ha:

| Dove | Profilo |
|---|---|
| `computeDatasetAnchors` (`lib/datasets/anchors-bundle.ts:38`, l'anteprima) | `datasetProfile(extract)` |
| `buildGroundingPromptContext` (`lib/grounding/prompt-format.ts:410`, i prompt), che guadagna in coda il parametro `profile: ValuationProfile = "operating"` | `app/api/ai/deep-value/route.ts` passa `readSavedResult(claimed.resultJson)?.run?.profile ?? datasetProfile(stored.dataset)`; `verify/route.ts` passa il `run.profile` dell'analisi, altrimenti `operating` |
| `computeCardData` (`components/report/valuation-checks-card.tsx:116`, la pagina dell'analisi) | `result.run?.profile ?? "operating"`, lo stesso che passa a `checkValuationBridges` |

- `GATE_CODES` (`lib/grounding/gate-codes.ts`, T-167) + `"justified_ptbv"`, in `buildGates` in coda prima di `kill_price`: i codici diventano 25. `buildGates` lo aggiunge **solo** quando il profilo è `financial`: su un altro profilo non si calcola e non entra in nessun conto. In `lib/grounding/declared-levers.ts`:

```ts
const DRIVER_TOLERANCE = 0.03;
const PTBV_CONTRACT = 4;

/** Financial profile only. Two things the justified multiple rests on, read against the
 *  dataset: the return the model assumes is one the company has earned, and the driver is
 *  the tangible book value the dataset reports. The multiple's own arithmetic is lever_basis. */
export function checkJustifiedPtbv(
  basis: LeverBasis | undefined,
  base: { driverValue: number; driverYear: number } | undefined,
  rows: { fiscalYear: number; rote: number | null; tangibleBookValue: number | null }[],
  contract: number
): Gate {
  const code = "justified_ptbv" as const;
  if (contract < PTBV_CONTRACT) return { code, status: "unavailable", detail: BEFORE_THIS_CHECK };
  const history = rows.map((r) => r.rote).filter((v): v is number => v != null);
  if (history.length === 0) return { code, status: "unavailable", detail: "no RoTE history in the dataset" };
  if (!basis || basis.kind !== "formula" || basis.roe == null || !base) return { code, status: "fail", detail: "no justified multiple declared" };
  const max = Math.max(...history);
  const parts = [`RoTE assumed ${basis.roe.toFixed(1)}% · reported ${Math.min(...history).toFixed(1)}–${max.toFixed(1)}% over ${history.length}y`];
  let ok = basis.roe <= max;
  const row = rows.find((r) => r.fiscalYear === base.driverYear);
  if (row?.tangibleBookValue != null && row.tangibleBookValue !== 0) {
    const d = Math.abs(base.driverValue - row.tangibleBookValue) / Math.abs(row.tangibleBookValue);
    ok &&= d <= DRIVER_TOLERANCE;
    parts.push(`driver ${base.driverValue.toFixed(0)} vs tangible book ${row.tangibleBookValue.toFixed(0)} (${base.driverYear})`);
  } else parts.push(`no tangible book value for ${base.driverYear} in the dataset`);
  return { code, status: ok ? "pass" : "fail", detail: parts.join(" · ") };
}
```

- **`checkValuationBridges`**: il profilo è `opts?.profile ?? "operating"` (senza `run.profile`, o senza dataset, nulla si nasconde). In uscita applica `gatesForProfile(gates, profile, required?.primary[0] === "EV/RAB")`: `PostCheck.gates` sono i mostrati e `PostCheck.hiddenByProfile: GateCode[]` i nascosti. Ogni lettore — la card, `run.failedGates` (09c), l'affidabilità (09d2), i gate della lente (09e) — vede solo i mostrati.
- **Le lenti** (D-199): `checkMethodByProfile` (09f) rende «a lens chooses its own method» solo quando `isLens` e il profilo non è `financial`; su `financial`, dal contratto 4 del JSON della lente, si calcola come sul report (sotto: «saved before this check»). Lo stesso vale per `lever_basis` (09e lo dava sempre «non calcolabile» su una lente) e per `justified_ptbv`. `dcf_recompute` su una lente resta «non calcolabile», ed è comunque nascosto sul finanziario. In `checkDeclaredLevers` l'uscita `if (isLens)` vale per `lever_basis` solo fuori dal profilo `financial`; si riscrivono `LENS_DECLARES_NO_LEVER` e i commenti che dicono che una lente non dichiara la leva (`LENS_REPAIRABLE_GATES`, `opts.isLens`, `components/analyst-panel.tsx`, `components/report/types.ts`).
- **Chi chiama, che cosa cambia**: `components/analyst-panel.tsx` (due chiamate), la terza richiesta di `verify/route.ts` e `lensesOf` in `scripts/comparison-run.ts` passano `{ isLens: true, profile }` (`exportAnalysis` passa `{ profile }`) col profilo dell'analisi (`run.profile`; il pannello lo riceve in una prop `profile: ValuationProfile | null`). Nel pannello, `LENS_UNDECLARED_GATES` diventa una funzione, `lensUndeclaredGates(profile)`: l'elenco della 09f, meno `lever_basis` e `method_by_profile` quando il profilo è `financial`; `FINAL_CARD_GATES` guadagna `method_by_profile`, `lever_basis` e `justified_ptbv`, che compaiono solo quando il gate c'è e non è nascosto. `LENS_REPAIRABLE_GATES` (09e) guadagna `lever_basis` (il conto della formula); `justified_ptbv` e `method_by_profile` no: confrontano con la storia e con la regola, e una lente che li ha rossi lo dice nella critica. `finalGatesToShow` del pannello legge `LENS_REPAIRABLE_GATES`: `lever_basis` vi entra da sé, gli altri due si vedono accanto alla card cieca solo nella lettura della prima fase.
- `components/report/valuation-checks-card.tsx`: `SEVERE_FAIL_GATES` e `GATE_LABEL_KEY` guadagnano `justified_ptbv`; `lib/report/reliability.ts`: `ARITHMETIC_GATES` guadagna `justified_ptbv` (undici codici).

Conti dopo questa spec: 25 codici. Su un report `checkValuationBridges` calcola 22 gate (23 sul finanziario) e ne mostra: operativo 22, regolato 22 (18 a EV/RAB), holding 17, finanziario 16; la pagina aggiunge `sections_present`.

### 4.6 Pagine

- **Tabelle del dataset** (`components/report/dataset-tables.tsx`, `<DatasetTables extract compact? />`, anteprima e pagina dell'analisi; T-146): i campi nuovi compaiono nella tabella del loro prospetto perché `buildTables` legge `STATEMENT_FIELD_KIND`. Una riga dei dieci campi si mostra solo se almeno un esercizio ha il valore; su un profilo `financial` lo stesso vale per `ebitda`, `totalDebt`, `netDebt`, `capex`, `freeCashFlow`. `TWO_DECIMALS` guadagna i sei rapporti; `FIELD_LABEL_KEY` dieci chiavi (`fieldSharesOutstanding` «Shares outstanding (period end)» / «Azioni in circolazione (fine periodo)», `fieldTangibleBookValue`, `fieldRote`, `fieldCet1Ratio`, `fieldCostIncome`, `fieldCostOfRisk`, `fieldNetInterestIncome`, `fieldCombinedRatio`, `fieldSolvencyRatio`, `fieldRegulatedAssetBase`, coi nomi correnti EN e IT della grandezza).
- **Anteprima** (`components/report/grounding-preview.tsx`, D-197): quando `profileRowsMissing(extract)`, sotto il profilo una nota in ambra, `datasetProfileRowsMissing` (in `<DatasetProfile>`, `components/report/dataset-profile.tsx`, che la 09f monta anche nella vista di riuso: chi corregge lì la vede), «This profile's rows are not in the dataset.» / «Le righe di questo profilo non sono nel dataset.», e, per un dataset di origine web, il pulsante `datasetRedoResearch` («Run the research again» / «Rifai la ricerca»), che in `components/dataset-section.tsx` chiama `runResearch` (il profilo scelto è già sul dataset: T-196). Per un paste, la sola nota.
- **Card dei controlli**: solo i gate mostrati; in fondo, quando `hiddenByProfile` non è vuoto, una riga dalla chiave `gatesHiddenByProfile` (T-118): «{count} checks not relevant to this profile ({profile})» / «{count} controlli non pertinenti a questo profilo ({profile})», con `{profile}` dall'etichetta del profilo (09f) e, nell'attributo `title`, le etichette dei codici nascosti. Etichetta del gate nuovo, `groundingGateJustifiedPtbv`: «Justified multiple rests on the reported RoTE and tangible book» / «Multiplo giustificato appoggiato a RoTE e patrimonio tangibile pubblicati».
- **Ponte sul report**: quando uno scenario ha `excessCapital`, una riga «Excess capital» / «Capitale in eccesso» (`bridgeExcessCapital`) con l'importo e la sua quota del valore per azione.
- **Card dei dividendi**: su un finanziario `dividend_coverage` è nascosto e la card non mostra la copertura sul flusso libero (il flusso è nullo): mostra la copertura dello scenario (09f).

## 5. Vincoli e trappole

- **Position-blind** (regola 9): nulla di questa spec tocca l'utente; i campi nuovi sono fatti di bilancio. Le lenti sul profilo finanziario ricevono la regola dei metodi, non i numeri del report.
- **Una valuta sola** (regola 13): i campi monetari nuovi sono nell'unità e nella valuta di bilancio del dataset; nessuna conversione. `units_match` continua a valere per i ponti.
- **Golden** (regola 8): si rigenerano **(1)** (le due righe di `BRIDGE_RULE`, le tre righe del ponte, la riga `regulated` di Step 1), **(3) ×3** (`BRIDGE_RULE` e il ponte, che le lenti condividono) e **(9)** (la riga del primario di un regolato senza RAB). **(2), (4)–(8)** restano identici: l'estratto non cambia (T-117) e il fixture Fenicottero è operativo. Nasce **(10)**: prompt di sistema e messaggio utente della valutazione su un profilo finanziario, dal fixture nuovo `__tests__/fixtures/dataset-airone.ts` (Banca Airone, le cifre del seed di § 6), che fissa `FINANCIAL_PROFILE_BLOCK` e `METHOD RULE` con P/B e P/E. Il fixture Fenicottero riceve i dieci campi a `null` (è scritto campo per campo). La ricerca non ha un golden: `research-contract.test.ts` fissa i blocchi di profilo e la riga di `sharesOutstanding`. I prompt delle lenti sul finanziario li fissa il test di contratto.
- **I 240 s** (regola 16): la parte `statements` è la più lunga misurata, 126 s, con 10 ricerche e 5 fetch; le righe del profilo stanno negli stessi comunicati. Attesa: sotto 240 s. **Leva dichiarata**: `PROFILE_ROWS_YEARS` da 3 a 1 se nella run di confronto la parte passa i 240 s, poi una sola rimisura; il gradino di `RESEARCH_PART_BUDGET` (`doc/guide/valutazione.md § 2.9`) resta com'è. Su DeepSeek la durata è una stima.
- **Il modello dichiara, il codice verifica**: il patrimonio tangibile e il RoTE sono fatti con fonte; il rendimento assunto è una dichiarazione che il gate confronta con la storia; il capitale in eccesso è una dichiarazione che il codice somma e mostra, e non verifica.
- **`sharesOutstanding` contro `sharesDiluted`**: l'utile per azione resta sulle azioni diluite medie; il numero di azioni «di oggi» è quello di fine periodo (T-116). Con una riga che ha solo uno dei due, `sharesToday` rende quello.
- **Compatibilità**: un dataset vecchio di una banca ha i dieci campi nulli: `justified_ptbv` è «no RoTE history in the dataset» e la valutazione usa il patrimonio contabile. Un'analisi sotto il contratto 4 non nasconde nulla di nuovo se non ha `run.profile` (sotto il contratto 3), e `justified_ptbv` è «saved before this check». La cura è rifare la ricerca.
- **Bordi**: RoTE assunto uguale al massimo della storia → verde (`<=`); driver al 3 % esatto dal patrimonio tangibile → verde; patrimonio tangibile 0 o assente nell'anno del driver → il confronto del driver si salta e il dettaglio lo dice; azioni al 2 % esatto → verdi.
- **Assicurazioni**: `tangibleBookValue` e `rote` valgono anche per loro; `cet1Ratio`, `costOfRisk`, `netInterestIncome` restano nulli, e viceversa per le banche.
- **ENAV.MI**: è regolata sui costi determinati e può non pubblicare una RAB. È un esito ammesso: `regulatedAssetBase` nullo, nota che dice la base, primario EV/EBITDA.
- **Stampa e telefono**: le tabelle del dataset e la card dei controlli si stampano come oggi, con le righe nuove; la riga dei controlli nascosti va a capo sul telefono; l'anteprima non si stampa.
- **Skill `/deep-value`**: da riallineare (D-76).

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Schema | un estratto senza i dieci campi si legge con tutti `null`; con `cet1Ratio: "15%"` → errore | default tolto |
| Estratto | `formatExtract`: riga con `tangibleBookValue: null` → la chiave non c'è; con 1.000 → c'è | campi nulli stampati |
| Ricerca | prompt `statements` con profilo finanziario contiene «BANK OR AN INSURER» e non lo contiene per `operating`; regolato contiene «REGULATED»; tutti contengono `sharesOutstanding`; le parti `market` ed `estimates` non cambiano col profilo | profilo non passato al builder |
| Ricerca | `research-to-dataset`: `tangibleBookValue` e `sharesOutstanding` nelle righe con la fonte `balance`; profilo finanziario con EBIT e ammortamenti presenti → `ebitda` resta nullo e nessun `ebitda_derived`; profilo operativo → derivato come oggi | derivazione sempre attiva |
| Rotta ricerca | col profilo `financial` scelto dall'utente su un dataset del ticker (`userChosenProfile`, provato dalla 09f) la parte `statements` riceve il blocco della banca | blocco scelto dal decisore |
| Estrazione | `grounding-extract-contract.test.ts` verde coi campi nuovi; `grounding-extract-route.test.ts`: un `balance_sheet` con `tangibleBookValue` arriva nell'estratto | campo dimenticato nella copia |
| Fusione | primario in `thousands` con `tangibleBookValue` 1.000.000, secondario in `millions` → 1.000 nella scala del risultato; `cet1Ratio` invariato; primario senza `cet1Ratio`, secondario con → riempito | campo fuori da `MONETARY_FINANCIAL_FIELDS` |
| Azioni | `sharesToday`: 500 e 520 → 500; solo diluite → 520; nessuna → `null` | ordine invertito |
| Azioni | distribuzione con `sharesOutstanding` 500 e `sharesDiluted` 520 usa 500; `dividend_coverage`, `netdebt_trajectory` e la capitalizzazione degli ancoraggi usano 500; la card dei dividendi (`projection.ts`) pure; l'utile per azione ricalcolato della riconciliazione usa 520 | un lettore rimasto su `sharesDiluted` |
| Gate azioni | `checkFixedInputs` al contratto 4: fatto 500 e ponte 500 → 0 %, verde; ponte 511 (2,2 %) → fallito; ponte 510 (2,0 %) → verde; senza fatto, riga 480 e ponte 500 → 4,2 % nel dettaglio; al contratto 3 la distanza è mostrata e non giudicata | soglia a 0,2 |
| Regola | regolato con RAB in una delle ultime tre righe → primario EV/RAB; senza → EV/EBITDA; le due forme della riga di `METHOD RULE`; `profileRowsMissing`: profilo `financial` scelto dall'utente senza `tangibleBookValue` né `rote` → vero; deciso dal decisore → falso | condizione sulla fonte tolta |
| Gate profilo | `gatesForProfile`: finanziario nasconde i sette codici; holding cinque; regolato a EV/RAB quattro, regolato a EV/EBITDA zero; operativo zero; un codice assente dall'elenco in ingresso non si conta | `dcf_recompute` fuori dal finanziario |
| Gate profilo | `checkValuationBridges` su un operativo non contiene `justified_ptbv` e `hiddenByProfile` è vuoto; su un finanziario lo contiene; `run.failedGates` non contiene mai un codice nascosto | filtro dopo il conto dei falliti |
| Gate P/TBV | RoTE assunto 14 con storia 9–13 → rosso; 13 → verde; 12 → verde; driver 1.050 contro patrimonio tangibile 1.000 → rosso (5 %); 1.030 → verde; 1.020 → verde; senza storia → non calcolabile, con e senza base `formula`; contratto 3 → «saved before this check»; contratto 4 con storia e senza `leverBasis` → rosso; patrimonio tangibile 0 → confronto saltato | `<=` → `<` sul massimo |
| Ponte | (1,5 × 1.000 + 60) / 100 azioni = 15,60 per azione dichiarato 15,60 → conto verde; senza sommare il capitale in eccesso (15,00) → rosso | `excessCapital` ignorato |
| Sanificatore | `excessCapital: -5` tolto; 60 tenuto sullo scenario; 60 tolto dal ponte del controllo | — |
| Avvisi | `warningsForProfile`: su `financial` via `missing_bridge_inputs`, `no_multiples`, `basis_unverifiable`; su `operating` restano; `buildGroundingPromptContext` col profilo `financial`, `computeDatasetAnchors` di un dataset finanziario e la card di un'analisi con `run.profile: "financial"` non li portano | filtro tolto da uno dei tre punti |
| Lenti | `verify-route.test.ts`: analisi con `run.profile: "financial"` → il prompt di sistema della lente contiene il blocco e «binds you too», il messaggio cieco `METHOD RULE`, il JSON `"leverBasis"`; con `operating` nessuno dei tre. Gate: lente finanziaria col P/E → `method_by_profile` fallito; lente operativa → «a lens chooses its own method» | profilo non letto da `run` |
| Pannello | `analyst-panel.test.tsx`: su `financial` le card mostrano `method_by_profile`, `lever_basis`, `justified_ptbv`; su `operating` no | — |
| Contratto prompt | profilo finanziario: il prompt di sistema della valutazione contiene il blocco; operativo: no; `BRIDGE_RULE` con la riga EV/RAB nuova; la riga `"multiple"` non nomina più EV-RAB; `"shares"` nomina `sharesOutstanding` | blocco sempre presente |
| Golden | (1), (3) ×3, (9) rigenerati; (10) nuovo; (2), (4)–(8) identici | — |
| Affidabilità | `failedGates: ["justified_ptbv"]` → `gate_failed` | — |
| Componenti | tabelle: le righe nuove coi valori e non quelle vuote; su un finanziario niente EBITDA vuoto; `costOfRisk` 0,45 a due decimali. Card dei controlli: «7 checks not relevant to this profile (Bank or insurer)» e i codici nel `title`. Anteprima: la nota e il pulsante quando `profileRowsMissing`; il pulsante solo per l'origine web. Ponte con la riga del capitale in eccesso | — |
| e2e | la pagina dell'analisi di `AIRN.MI` mostra 17 controlli, la riga dei sette nascosti, le righe della banca nelle tabelle e la riga del capitale in eccesso; quella di `FNCT.MI` mostra 23 controlli e nessuna riga dei nascosti | — |

**Seed dopo la 09g** (`scripts/seed-e2e.ts`, T-150). Prima di toccarlo: `git grep -n "toHaveCount" e2e/` e ogni attesa che conta analisi, card o ticker si aggiorna. Nuovo: `TICKERS.bank = "AIRN.MI"` in `e2e/support/fixtures.ts`, lo stub delle quotazioni a 14,00 EUR, il dataset `e2e_ds_bank` e l'analisi `e2e_an_bank` dell'utente A.

- Dataset (Banca Airone, EUR, milioni, origine web, `profile: "financial"`, `profileSource: "decider"`), esercizi 2023–2025: `tangibleBookValue` 900 / 950 / 1.000; `rote` 9 / 11 / 13; `cet1Ratio` 14,5 / 15,0 / 15,2; `costIncome` 52 / 50 / 48,5; `costOfRisk` 0,60 / 0,50 / 0,45; `netInterestIncome` 300 / 330 / 350; `sharesOutstanding` e `sharesDiluted` 100; utile per azione 1,00 / 1,10 / 1,25 e dividendo 0,40 / 0,45 / 0,50 (distribuzione 40 % su 3); `ebitda`, `totalDebt`, `netDebt`, `capex`, `freeCashFlow` nulli.
- Analisi: `contract: 4`, `run.profile: "financial"`, metodo P/B, `costOfCapital.costOfEquity` 9,0, `leverBasis { kind: "formula", roe: 12, growth: 3 }`; base: driver 1.000 (2025) × 1,50 + `excessCapital` 60, su 100 azioni = 15,60; rialzista RoTE 13 → 1,667 → 17,27; ribassista RoTE 10 → 1,167 → 12,27; controllo P/E; margine 15 senza fattori (ampiezza 0,32; giudizi `low`/`low`; capitalizzazione 1.400 milioni) → prezzi d'acquisto 13,26 / 14,68 / 10,43; dividendi col sentiero, `cover` e `longTermGrowth` della 09f.
- Esiti attesi: sette nascosti, 16 gate mostrati più `sections_present`; `justified_ptbv` verde «RoTE assumed 12.0% · reported 9.0–13.0% over 3y · driver 1000 vs tangible book 1000 (2025)»; `lever_basis` verde a 1,50; `method_by_profile` verde (P/B, P/E); `implied_return` «payout …, under the 50% threshold».
- `GROUNDED_RESULT` (FNCT.MI) passa a `contract: 4`: le azioni del ponte sono quelle dei fatti della nota (distanza 0 %), `fixed_inputs` resta verde e il suo dettaglio guadagna la parte delle azioni; nessun gate nascosto (regolato senza RAB), 22 gate più `sections_present`.

**Schermate**: cambiano `hub` e `analyses` (un ticker in più) e `analysis-grounded` con la sua stampa (il dettaglio di `fixed_inputs` guadagna la distanza delle azioni); si rigenerano con `npm run e2e:visual:update`, e il diff delle immagini si guarda prima di tenerle: ogni altra schermata deve restare identica.

## 7. Collaudo (WORKFLOW.md § 2)

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; un dataset vecchio (senza i campi) si legge come prima | verde |
| B | seed nuovo: il dataset e l'analisi di Banca Airone | letti dal DB |
| C | script Playwright: la pagina di AIRN.MI coi 17 controlli, la riga dei nascosti col suo `title`, le righe della banca con la fonte, il ponte col capitale in eccesso; l'anteprima di FNCT.MI corretta a «Bank or insurer» mostra la nota delle righe mancanti (il pulsante no: è un paste) | come dichiarato |
| D | sotto la UI, col server finto della 09c (il decisore finto risponde `known: true` e `financial`): la parte `statements` riceve il blocco della banca nel prompt di sistema; il dataset salvato ha i campi e nessun `ebitda_derived`; corretto il profilo del dataset a `regulated` col `PATCH`, una seconda ricerca non chiama il decisore e riceve il blocco del regolato | come dichiarato, letto dal DB e dalle richieste registrate |
| E | il dataset di un altro utente non si legge (404) | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | **prima e dopo** (obbligo 5), a 1280 e a 390: la pagina di `e2e_an_grounded` con la card dei controlli aperta; l'anteprima di FNCT.MI corretta a «Bank or insurer» su `/analyze`; la pagina di `e2e_an_bank` (AIRN.MI, il seed nuovo), col solo «dopo»; dalla run di confronto, col solo «dopo»: l'anteprima e la pagina di CE.MI e di ENAV.MI, l'anteprima di G.MI e di ZEST.MI | sulla prima cambia solo il dettaglio di `fixed_inputs`, che guadagna la distanza delle azioni; l'anteprima corretta guadagna la nota delle righe mancanti; AIRN.MI mostra 17 controlli, la riga dei nascosti, le righe della banca e il capitale in eccesso nel ponte, e CE.MI legge allo stesso modo; ENAV.MI, G.MI e ZEST.MI mostrano le righe nuove che hanno un valore |
| G | ripristino; il server finto cancellato | — |

**La run di confronto (regola 17, con l'eccezione di D-210).** Qui il dataset esportato non basta: la spec cambia ciò che la ricerca raccoglie. `scripts/comparison-run.ts` (09b) guadagna `research <ticker>` (le tre parti della ricerca sul server isolato, una richiesta alla volta, con le durate annotate) ed `export-dataset <datasetId> <file-uscita.json>`.

1. **Ricerca rifatta su quattro ticker**: CE.MI, ENAV.MI, G.MI, ZEST.MI (nel giro 1,11–1,21 $ l'una): `research`, poi `export-dataset … <TICKER>-09g-research.json`.
2. **Un'analisi su CE.MI e una su ENAV.MI** dal dataset nuovo, cinque campioni, senza lenti (2,0–2,8 $ l'una): `run`, poi `export … <TICKER>-09g.json`.

L'OK dell'owner si chiede una volta, con l'elenco e il costo, prima delle quattro ricerche e delle due analisi: sono chiamate a pagamento, il solo passo suo in questa sessione. Costo stimato **8,7–10,3 $** a listino. Il dataset del giro (`<TICKER>-run1.json`, campo `dataset`) è il termine di confronto. Le cifre misurate vanno in `misure-09g.md` nella cartella del giro (T-101).

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Profilo deciso | non esiste | CE.MI e G.MI `financial`, ENAV.MI `regulated`, ZEST.MI non deciso (il decisore non la conosce: T-195), con `holding` scelto a mano prima della ricerca |
| Azioni nel dataset di CE.MI ed ENAV.MI | `sharesDiluted` nullo in ogni esercizio | `sharesOutstanding` presente nell'ultimo esercizio di tutti e due |
| Azioni di ZEST.MI | 160,5 milioni (media ponderata) | `sharesOutstanding` presente e sopra `sharesDiluted` (198,1 milioni a fine periodo nel giro) |
| Righe della banca su CE.MI | non esistono | `tangibleBookValue`, `rote`, `cet1Ratio`, `costIncome` presenti per almeno due esercizi su tre; nessun `ebitda_derived` |
| Righe dell'assicurazione su G.MI | non esistono | `combinedRatio` e `solvencyRatio` presenti per almeno due esercizi su tre |
| Gate «non calcolabile» mostrati su CE.MI | 7 su 17 | al più 2 (`cross_check_basis` e `implied_return`, tutti e due per la distribuzione sotto soglia); 7 nascosti |
| `justified_ptbv` su CE.MI | non esiste | calcolato (verde o rosso) |
| `dividend_coverage` su ENAV.MI | non calcolabile in 5 run su 5 (azioni mancanti) | calcolato |
| RAB di ENAV.MI | non cercata | presente, oppure nulla con la nota che dice su quale base è regolata: in quel caso il primario resta EV/EBITDA, e lo si scrive |
| Durata della parte `statements` | massimo 126 s | sotto 240 s su tutti e quattro |
| Azioni del ponte base contro azioni di oggi | cambiano fra le run (R-10) | entro il 2 % nei dieci campioni; il campione scelto ha `fixed_inputs` verde sulle azioni |

Una cifra che non si muove come dichiarato è un rilievo da scrivere in `misure-09g.md` e nella frase d'esito dell'indice, non una run da rifare.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile. I dataset in archivio restano validi, con i campi nuovi nulli; per averli si rifà la ricerca. La produzione non ha dati reali fino a fine serie (D-98).

## 9. Documentazione

Misure d'inizio: quelle lasciate dalla 09f; si rimisurano a inizio sessione (`wc -l`), e il tetto è 400 righe per guida.

- `doc/guide/valutazione.md`: § 1 (il blocco finanziario, l'EV/RAB), § 3 (le lenti vincolate sul profilo finanziario). Saldo ≤ +5.
- `doc/guide/dataset.md`: § 5 (le righe per profilo, le azioni di fine periodo e chi le legge), § 5.1 (`justified_ptbv`, i gate nascosti per profilo: 24 → 25 codici; la soglia sulle azioni), § 5.2 (la ricerca per profilo). Saldo ≤ +10.
- `AGENTS.md § Directory Structure`: `gates-by-profile.ts` e `shares.ts` nella riga di `lib/grounding/`. Saldo zero.
- `CLAUDE.md`, per sezione: «Last Updated» sostituita (≤ 1.100 caratteri, saldo ≈ 0); «Current Features», riga dei controlli: «24 gates» → «25 gates» (0); «Not yet present»: −1 riga, l'EV/RAB dei regolati (≈ −125); la riga delle lenti della 09e riscritta, «A lens declares no `dcf`, and `leverBasis` only on a financial profile: its `dcf_recompute` gate is never computed, its `lever_basis` only there (spec 09e, 09g)» (≈ +30); +2 righe: «No risk-weighted assets, non-performing loans, fee income or contractual service margin in the dataset: the excess capital a valuation declares is added and shown, not verified (spec 09g)» (≈ +190) e «The driver of an EV/RAB valuation is not checked against the dataset's asset base (spec 09g)» (≈ +105). Saldo atteso ≈ +200.
- Indice: stato, C-34 «in codice dal …», D-120 chiusa; la frase con l'esito della run di confronto. **Chiusura della revisione**, in questa sessione e nello stesso commit (dal 2026-12-17): `09-revisione-del-modello.md` versa nelle guide ciò che deve restare e si cancella (lo dice la sua intestazione); il saldo per guida si dichiara prima di scrivere, e una guida che passerebbe 400 righe si spezza per tema (regola 3).

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Attivi ponderati per il rischio, crediti deteriorati, commissioni, margine dei servizi contrattuali (gli altri campi di D-120) | `CLAUDE.md § Not yet present`: entrano quando una misura mostra che il capitale in eccesso dichiarato non è credibile senza |
| Verificare l'ammontare del capitale in eccesso | lo stesso erede |
| Verificare che il driver di un EV/RAB sia la RAB del dataset | `CLAUDE.md § Not yet present` |
| Le lenti che dichiarano `dcf` | `CLAUDE.md § Not yet present` (09e) |
| L'aggiornamento incrementale di un dataset | `CLAUDE.md § Not yet present` (spec 05a) |
| I grafici dei fondamentali per profilo | 07b |
| Run reali da paste | D-99: l'owner non ha la fonte |
| Un profilo per immobiliari e fondi distinto da `holding` | richiesta alla pianificazione, se un ticker lo chiede |
| Il riallineamento della skill `/deep-value` | D-76 |

## 11. Come si implementa

`/implementa doc/evoluzioni/09g-profilo-finanziario-dataset.md`

> Modello: Claude Opus 5.5, effort `medium` (contratto condiviso C-34, schema del dataset letto da ricerca, estrazione, fusione, gate, lenti e pagine; ogni criterio è chiuso da un test o dalla run di confronto). Taglia: L (circa 34 file di codice e 15 di test toccati). Una sessione, un branch, un commit.

Oltre ai passi del comando, questa spec chiede:

Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-99, D-120,
D-182, D-190, D-197, D-198, D-199, D-210, D-211, T-95, T-96, T-99, T-101, T-116, T-117,
T-118, T-146…T-150, T-195, T-196, T-197, T-199, T-202, C-9, C-29, C-32, C-33, C-34 e le regole 1, 8, 9, 13, 16 e 17 di § 7;
del documento doc/evoluzioni/09-revisione-del-modello.md il paragrafo 2.7; nella cartella
del giro, misure-09b.md (le distanze fra le azioni del ponte e i fatti) e misure-09f.md.

Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 1, § 2.9,
§ 3), doc/guide/dataset.md (§ 5, § 5.1, § 5.2, § 5.3) e doc/guide/collaudo.md (§ 6).

Tocca la UI (le tabelle del dataset, l'anteprima, la card dei controlli, una riga del
ponte): leggi DESIGN.md e PRODUCT.md prima di disegnare.

Grep di partenza (se uno manca, fermati e dimmelo): requiredMethods, decideProfile,
datasetProfile, formatMethodRuleForPrompt, run.profile e opts.profile (09f), checkLeverBasis,
checkFixedInputs, declaredLeversJson e scripts/comparison-run.ts (09b), ARITHMETIC_GATES
(09d2), costOfCapitalJsonLine, LENS_UNDECLARED_GATES, LENS_REPAIRABLE_GATES e
FINAL_CARD_GATES (09e), FiscalYearFinancials, financialsRowSchema (in lib/grounding/schema.ts
e in lib/ai/research-schema.ts), STATEMENT_FIELD_KIND, MONETARY_FINANCIAL_FIELDS, PART_TEXT,
FINANCIALS_EXAMPLE, KIND_CONFIG, toFullFinancialsRow, deriveMissingEbitda, combineResearchParts,
mergeDatasets, formatExtract, buildGroundingPromptContext, computeDatasetAnchors, computeCardData,
buildMarketImpliedWarnings, sanitizeBridgeCore,
sanitizeScenarioBridge, sanitizeCrossCheck, checkOneScenario, dividendCoverageRatio,
BRIDGE_RULE, BRIDGE_UNIT, scenarioJsonLine, buildValuationSystemPrompt,
buildAnalystSystemPrompt, DatasetTables, GroundingPreview.

Ordine: (1) baseline e schermate; (2) i dieci campi nel tipo, nei tre schemi, nella fusione
e nel formatter dell'estratto, con la lettura di un estratto vecchio; (3) sharesToday e i
suoi lettori; (4) gates-by-profile, checkJustifiedPtbv, hasRab e la soglia sulle azioni,
coi test e le mutazioni, una alla volta; (5) il prompt della ricerca per profilo
e research-to-dataset; (6) i prompt della valutazione e delle lenti e il
golden (1), (3) e (9) più il caso (10): il diff lo leggi a mano e me lo riassumi; (2) e
(4)-(8) devono restare identici; (7) sanificatore, conto del ponte, postcheck, lenti e
pannello; (8) tabelle, anteprima, card dei controlli, ponte; (9) seed, e2e e schermate;
(10) collaudo § 7; per la run di confronto mi chiedi una volta l'OK per
le ricerche e le analisi, col costo, poi usi scripts/comparison-run.ts, e gli export e le
cifre restano nella cartella del giro, mai nel repo; (11) documenti
di § 9 misurati (guide entro 400 righe: misura prima di aggiungere; CLAUDE.md per sezione),
con la chiusura della revisione; (12) npm run ci:local, per ultimo.

Nella pagina del collaudo le cifre contro le attese.

Titolo del commit: "feat: financial profile, dataset rows by profile, period-end shares"

Mai la produzione.
