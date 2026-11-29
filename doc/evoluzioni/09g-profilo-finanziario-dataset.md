# 09g — Il profilo finanziario e le righe del dataset che mancano: banche e assicurazioni, RAB, azioni di fine periodo

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.7, proposta 7); lettura adversariale da fare (prossima sessione). È la spec che D-120 rimandava a dopo la serie (D-182 la porta qui).
> **Branch**: `feature/financial-profile` da `develop`. **Dipende da**: 09f (il profilo nel dataset, la regola dei metodi, il decisore), 09b (`leverBasis`, i fatti della nota web). **La leggono**: 07b (i grafici dei fondamentali per profilo).
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-99, D-120, D-182; scelte T-95, T-96; contratto C-34; regole § 7: 8, 9, 13, 16, 17.

## 1. Il problema oggi (prove, commit `0590986`; cifre da `confronto.json`, `revisione3.json`)

| Ticker | Gate sempre «non calcolabile» nelle 5 run (su 17) | Campi nulli nell'ultimo esercizio del dataset |
|---|---|---|
| CE.MI (banca) | 7: `basis_same`, `multiple_vs_market`, `trailing_forward`, `netdebt_trajectory`, `roic_vs_wacc`, `cross_check_basis`, `dividend_coverage` | azioni, patrimonio netto, debito, debito netto, capex, flusso libero |
| G.MI (assicurazione) | gli stessi 7 | EBITDA, EBIT, azioni, debito, flussi |
| ENAV.MI (regolata) | 3 sempre, 4 a volte | utile per azione, azioni, debito, cassa, flussi |
| ZEST.MI (holding) | 6 | debito, capex, flusso libero |
| RACE.MI | 4 | — |

- Su banche e assicurazioni sette gate su diciassette non hanno senso: cercano un ponte su EBITDA, un debito netto, un flusso libero (R-19). La card dei controlli li mostra grigi, e ciò che per una banca conta (capitale, redditività del patrimonio tangibile, costo del rischio) non è nel dataset: `financialsRowSchema` (`lib/grounding/schema.ts:50-70`) ha le righe di una società industriale.
- La ricerca chiede a tutti le stesse righe (`PART_TEXT.statements.collect`, `lib/ai/research-prompt.ts`): «revenue, ebitda … totalDebt, cashAndEquivalents, netDebt … cfo, capex» (R-20).
- Le azioni mancano in tre dataset su cinque (`sharesDiluted` nullo su CE.MI, G.MI, ENAV.MI): la distribuzione di ENAV.MI si calcola solo con le azioni prese altrove (09f), `dividend_coverage` non si calcola, e il ponte usa un numero di azioni che cambia fra le run (R-10).
- Per ENAV.MI il metodo primario oscilla fra DCF ed EV/EBITDA (R-4); la base regolatoria, che darebbe un EV/RAB, non ha una riga.

## 2. Obiettivo e criteri di accettazione

Il dataset porta le righe che il profilo chiede; la ricerca le raccoglie; la valutazione di una banca o di un'assicurazione usa il patrimonio tangibile e il capitale in eccesso; i gate senza senso per il profilo non si mostrano e uno nuovo verifica il multiplo giustificato.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | Dieci campi nuovi, tutti nullable con default `null`, in `financialsRowSchema` e nello schema della ricerca; un dataset salvato prima si legge senza migrazione | `grounding-schema.test.ts`, `research-contract.test.ts` |
| 2 | La parte `statements` della ricerca chiede le righe del profilo deciso (09f) e `sharesOutstanding` per tutti | contratto del prompt della ricerca; `research-to-dataset.test.ts` |
| 3 | L'anteprima e le tabelle del dataset mostrano le righe del profilo, con la fonte | `dataset-tables.test.tsx` |
| 4 | Regolato con la RAB nel dataset → primario EV/RAB (`requiredMethods`) | `method-rule.test.ts` |
| 5 | Profilo finanziario: il prompt ha il blocco suo; il ponte ammette `excessCapital`; il gate `justified_ptbv` | contratto dei prompt; golden (1)–(6) rigenerati, (10) aggiunto; `grounding-postcheck.test.ts` |
| 6 | `GATES_BY_PROFILE`: i gate non pertinenti al profilo non sono calcolati né mostrati; la card dice quanti | `gates-by-profile.test.ts`, `valuation-checks-card.test.tsx` |
| 7 | `sharesOutstanding` è preferito a `sharesDiluted` dove serve un numero di azioni di oggi (distribuzione, `dividend_coverage`, confronto coi fatti della nota) | test dei tre lettori |
| 8 | **Run di confronto** (§ 7): ricerca rifatta su CE.MI ed ENAV.MI: righe nuove presenti, gate «non calcolabile» in calo | export nella cartella del giro |

## 3. Decisioni

Già prese: D-120 (i campi, il P/TBV giustificato, il capitale in eccesso), D-182, T-96. Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- **Unità**: i rapporti sono in punti percentuali (`cet1Ratio` 15,2; `costIncome` 48,5; `costOfRisk` 0,45; `combinedRatio` 94,1; `solvencyRatio` 212; `rote` 14,3); `tangibleBookValue`, `netInterestIncome`, `regulatedAssetBase` nell'unità del dataset; `sharesOutstanding` nella scala delle azioni.
- **Le righe del profilo si chiedono per gli ultimi tre esercizi**, non cinque: stanno nei comunicati dei risultati, che la ricerca legge già.
- **Il metodo dei finanziari resta «P/B»** nell'elenco chiuso dei metodi; il driver è il patrimonio tangibile quando il dataset lo ha.
- **Il capitale in eccesso** lo dichiara il modello nel ponte e il conto del ponte lo somma; il suo ammontare non è verificabile (mancano gli attivi ponderati) e la pagina lo dice mostrando quanto pesa sul valore.
- **Gate nascosti**: finanziario → `basis_same`, `multiple_vs_market`, `trailing_forward`, `netdebt_trajectory`, `roic_vs_wacc`, `dividend_coverage` (sei dei sette sempre grigi nel giro; `cross_check_basis` resta perché dalla 09f rifà il DDM). Holding → `basis_same`, `multiple_vs_market`, `trailing_forward`, `roic_vs_wacc`. Operativo e regolato → nessuno.
- **Soglia sulle azioni in `fixed_inputs`** (rimandata dalla 09b): si fissa in questa sessione dalla cifra annotata al ritiro della 09b (indice § 3.21, distanza fra azioni del ponte e fatti della nota): la soglia più piccola che lascia verdi quelle run, arrotondata al punto percentuale intero sopra. Se la cifra non è stata annotata, il confronto resta mostrato senza soglia e la riga va in `CLAUDE.md § Not yet present`.
- **Paste**: lo schema dell'estrazione accetta i campi nuovi e il prompt li elenca in una riga; nessuna run reale di paste (D-99).

## 4. La soluzione

### 4.1 Lo schema (C-34)

`lib/grounding/schema.ts`, `financialsRowSchema`, dopo `dividendsPerShare`:

```ts
  // Added by spec 09g: defaulted so every extract saved before parses.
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

Le fonti per riga restano tre (`income`, `balance`, `cashFlow`): `tangibleBookValue`, `cet1Ratio`, `solvencyRatio`, `regulatedAssetBase`, `sharesOutstanding` appartengono a `balance`; `rote`, `costIncome`, `costOfRisk`, `netInterestIncome`, `combinedRatio` a `income`. Nessuna colonna, nessuna DDL: le righe vivono in `dataJson`.

`lib/ai/research-schema.ts`, `financialsRowSchema` della ricerca: gli stessi dieci campi, `nullableNumber.default(null)`. `lib/ai/grounding-extract-schema.ts`: idem.

### 4.2 La ricerca, per intero dove cambia (`lib/ai/research-prompt.ts`)

`buildResearchSystemPrompt({ currentDate, part, profile })`: per la parte `statements` il blocco `collect` riceve in coda la riga delle azioni (per tutti) e il blocco del profilo.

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

Profili `operating` e `holding`: nessun blocco in più. L'esempio JSON della parte (`FINANCIALS_EXAMPLE`) mostra i dieci campi a `null`, così «Exactly the keys shown» vale per tutti. La regola «Never compute a figure from other figures» resta: il patrimonio tangibile si prende dove la società lo scrive, non si calcola.

Il profilo arriva al builder dalla richiesta della parte `statements`, dove il decisore ha appena risposto (09f). `research-to-dataset.ts` copia i dieci campi nelle righe.

Estrazione del paste (`lib/ai/grounding-extract-prompt.ts`): una riga in più nell'elenco dei campi, con le stesse unità.

### 4.3 La regola dei metodi (`lib/grounding/method-rule.ts`)

```ts
/** A regulated company is valued on its asset base when the dataset has one. */
function hasRab(dataset: GroundedFinancials): boolean {
  return dataset.financials.slice(-3).some((f) => f.regulatedAssetBase != null);
}
// in requiredMethods:
const primary = profile === "regulated" && hasRab(dataset) ? ["EV/RAB"] : base.primary;
```

`payoutRatio`: le azioni di una riga sono `f.sharesOutstanding ?? f.sharesDiluted ?? sharesFallback`. `dividendCoverageRatio` (`postcheck.ts:690`): `latest.sharesOutstanding ?? latest.sharesDiluted`. `checkFixedInputs` (09b): il confronto delle azioni usa, nell'ordine, il fatto della nota web e la riga più recente del dataset, con la soglia di § 3.

### 4.4 I prompt della valutazione, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

**(a) Blocco nuovo** `FINANCIAL_PROFILE_BLOCK`, inserito dopo `COST_OF_CAPITAL_BLOCK` solo quando `meta.profile` è `financial` (il prompt di sistema riceve il profilo; i cinque campioni di una run lo condividono, quindi la cache del prompt tiene):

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
- Equity-value methods (P/E, P/B, Residual Income, DDM, DCF on FCFE): driverValue = the EQUITY driver (net income, book value or tangible book value, DPS, FCFE), "netDebt": 0 and "minorities": 0 (the driver is already an equity figure), "multiple" = the equity multiple (P/E, P/B) or omitted (RI, DDM, FCFE). For a bank or an insurer the bridge may add "excessCapital": the per-share value is then (multiple × driverValue + excessCapital) / shares.
- EV/RAB: driverValue = the regulated asset base of driverYear, "multiple" = the EV/RAB premium you apply (1.00 = the asset base itself); netDebt and minorities as for EV methods. SOTP, NAV: driverValue = the summed value already computed, "multiple" omitted.
````

**(c) Il ponte dello scenario nel JSON** (`scenarioJsonLine`) guadagna, dopo `"shares"`:

````text
      "excessCapital": <capital above the company's own target that will be returned or deployed, SAME unit as the dataset's meta.units — banks and insurers only, OMIT otherwise>,
````

**(d) `METHOD RULE`** (09f) scrive per un regolato con la RAB: «- Primary method: EV/RAB — the dataset has the regulated asset base».

### 4.5 Tipi, sanificatore, gate

- `ValuationBridge.excessCapital?: number` (`components/report/types.ts`); `sanitizeBridgeCore` lo tiene se è un numero finito ≥ 0, altrimenti lo toglie. Il conto del ponte (`checkOneScenario`) somma `excessCapital` al valore del capitale prima di dividere per le azioni.
- `lib/grounding/gates-by-profile.ts` (puro):

```ts
import type { GateCode } from "@/lib/grounding/postcheck";
import type { ValuationProfile } from "@/types/dataset";

const EBITDA_BRIDGE_GATES: GateCode[] = ["basis_same", "multiple_vs_market", "trailing_forward", "roic_vs_wacc"];

/** The gates that have no meaning for a profile: not computed, not shown. Measured on the
 *  five-ticker tour of 2026-11-28: on a bank and an insurer these were unavailable in 5 runs
 *  of 5; a grey row that can never turn green tells the reader nothing. */
export const GATES_BY_PROFILE: Record<ValuationProfile, GateCode[]> = {
  operating: [],
  regulated: [],
  holding: EBITDA_BRIDGE_GATES,
  financial: [...EBITDA_BRIDGE_GATES, "netdebt_trajectory", "dividend_coverage"],
};

export function gatesForProfile<T extends { code: GateCode }>(gates: T[], profile: ValuationProfile): { shown: T[]; hidden: number } {
  const skip = new Set(GATES_BY_PROFILE[profile]);
  const shown = gates.filter((g) => !skip.has(g.code) && (g.code !== "justified_ptbv" || profile === "financial"));
  return { shown, hidden: gates.length - shown.length };
}
```

- `GateCode` + `"justified_ptbv"`; i gate diventano 25, in coda prima di `kill_price`. In `lib/grounding/declared-levers.ts`:

```ts
const DRIVER_TOLERANCE = 0.03; // ANCHOR_TOLERANCE

/** Financial profile only. Two things the justified multiple rests on, read against the
 *  dataset: the return the model assumes is one the company has earned, and the driver is
 *  the tangible book value the dataset reports. The multiple's own arithmetic is lever_basis. */
export function checkJustifiedPtbv(
  basis: LeverBasis | undefined,
  base: { driverValue: number; driverYear: number } | undefined,
  rows: { fiscalYear: number; rote: number | null; tangibleBookValue: number | null }[],
  profile: ValuationProfile
): Gate {
  const code = "justified_ptbv" as const;
  if (profile !== "financial") return { code, status: "unavailable", detail: "not a financial profile" };
  const history = rows.map((r) => r.rote).filter((v): v is number => v != null);
  if (!basis || basis.kind !== "formula" || basis.roe == null || !base) return { code, status: "fail", detail: "no justified multiple declared" };
  if (history.length === 0) return { code, status: "unavailable", detail: "no RoTE history in the dataset" };
  const max = Math.max(...history);
  const parts = [`RoTE assumed ${basis.roe.toFixed(1)}% · reported ${Math.min(...history).toFixed(1)}–${max.toFixed(1)}% over ${history.length}y`];
  let ok = basis.roe <= max;
  const row = rows.find((r) => r.fiscalYear === base.driverYear);
  if (row?.tangibleBookValue != null) {
    const d = Math.abs(base.driverValue - row.tangibleBookValue) / Math.abs(row.tangibleBookValue);
    ok &&= d <= DRIVER_TOLERANCE;
    parts.push(`driver ${base.driverValue.toFixed(0)} vs tangible book ${row.tangibleBookValue.toFixed(0)} (${base.driverYear})`);
  } else parts.push(`driver year ${base.driverYear} is not a reported year`);
  return { code, status: ok ? "pass" : "fail", detail: parts.join(" · ") };
}
```

- `checkValuationBridges` applica `gatesForProfile` in uscita: `PostCheck` guadagna `hiddenByProfile: number`. Per una lente il profilo è lo stesso del dataset.

### 4.6 Pagine

- **Tabelle del dataset** (`components/dataset-tables.tsx`, anteprima e pagina dell'analisi): un gruppo di righe «Banca o assicurazione» / «Regolata» quando almeno un valore c'è, con `SourceChip`; `sharesOutstanding` accanto alle azioni diluite. Per un profilo finanziario le righe sempre vuote (EBITDA, debito netto, capex, flusso libero) non si mostrano.
- **Card dei controlli**: solo i gate pertinenti; in fondo «6 controlli non pertinenti al profilo finanziario» (`gatesHiddenByProfile`), con l'elenco al tocco.
- **Ponte sul report**: quando c'è `excessCapital`, una riga «capitale in eccesso» con la sua quota del valore per azione.
- **Seed e2e**: un dataset finanziario di fantasia con la sua analisi.
- i18n EN/IT: le dieci etichette di riga, il gate nuovo, la riga dei controlli nascosti.

## 5. Vincoli e trappole

- **Position-blind** (regola 9): nulla di questa spec tocca l'utente; i campi nuovi sono fatti di bilancio.
- **Una valuta sola** (regola 13): i campi monetari nuovi sono nell'unità e nella valuta di bilancio del dataset; nessuna conversione. `units_match` continua a valere per i ponti.
- **Golden** (regola 8): si rigenerano (1)–(6) (le due righe di `BRIDGE_RULE`, `excessCapital` nel ponte); nasce il caso **(10)**: profilo finanziario (dataset di fantasia), che fissa `FINANCIAL_PROFILE_BLOCK` e `METHOD RULE` con P/B. Il golden della ricerca, se esiste, guadagna i blocchi di profilo; se non esiste, il test di contratto li fissa.
- **I 240 s** (regola 16): la parte `statements` è la più lunga misurata, 126 s, con 10 ricerche e 5 fetch. Le righe del profilo stanno negli stessi comunicati. **Leva dichiarata**: le righe del profilo solo per l'ultimo esercizio invece di tre, se nella run di confronto la parte passa i 200 s.
- **Il modello dichiara, il codice verifica**: il patrimonio tangibile e il RoTE sono fatti con fonte; il rendimento assunto è una dichiarazione che il gate confronta con la storia; il capitale in eccesso è una dichiarazione che il codice somma e mostra, e non verifica.
- **`sharesOutstanding` contro `sharesDiluted`**: l'utile per azione resta sulle azioni diluite medie; il numero di azioni «di oggi» è quello di fine periodo. Non si sostituiscono a vicenda nei conti storici.
- **Compatibilità**: un dataset vecchio di una banca ha i dieci campi nulli: `justified_ptbv` è «non calcolabile · nessuna storia di RoTE» e la valutazione usa il patrimonio contabile. La cura è rifare la ricerca (non c'è aggiornamento incrementale: `CLAUDE.md § Not yet present`).
- **Fusione dei dataset** (`mergeDatasets`): i campi nuovi seguono la regola degli altri (il primario vince, il secondario riempie i nulli): il test di fusione ne copre uno.
- **Avvisi di riconciliazione**: un controllo esistente che segnala «EBITDA mancante» o «debito netto mancante» su un profilo finanziario è rumore: gli avvisi di copertura leggono `GATES_BY_PROFILE` allo stesso modo (nessun avviso per un campo che il profilo non usa).
- **Assicurazioni**: `tangibleBookValue` e `rote` valgono anche per loro; `cet1Ratio`, `costOfRisk`, `netInterestIncome` restano nulli, e viceversa per le banche.
- **ENAV.MI**: è regolata sui costi determinati e può non pubblicare una RAB. È un esito ammesso: `regulatedAssetBase` nullo, nota che dice la base, primario EV/EBITDA.

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Schema | un estratto senza i dieci campi si legge con tutti `null`; con `cet1Ratio: "15%"` → errore | default tolto |
| Ricerca | prompt `statements` con profilo finanziario contiene «BANK OR AN INSURER» e non lo contiene per `operating`; regolato contiene «REGULATED»; tutti contengono `sharesOutstanding` | profilo non passato al builder |
| Ricerca | `research-to-dataset` porta `tangibleBookValue` e `sharesOutstanding` nelle righe con la fonte `balance` | campo dimenticato nella copia |
| Regola | regolato con RAB in una delle ultime tre righe → primario EV/RAB; senza → EV/EBITDA; distribuzione con `sharesOutstanding` 500 e `sharesDiluted` 520 usa 500 | ordine dei ripieghi invertito |
| Gate | `gatesForProfile`: finanziario nasconde 6 codici e mostra `justified_ptbv`; operativo non nasconde nulla e non mostra `justified_ptbv` | filtro su `includes` del codice sbagliato |
| Gate | `justified_ptbv`: RoTE assunto 14 con storia 9–13 → rosso; 12 → verde; driver 1.050 contro patrimonio tangibile 1.000 → rosso (5 %); 1.020 → verde; senza storia → non calcolabile; `leverBasis` assente → rosso | `<=` → `<` sul massimo |
| Ponte | (1,2 × 1.000 + 60) / 100 azioni = 12,60 per azione dichiarato 12,60 → conto verde; senza sommare il capitale in eccesso (12,00) → rosso | `excessCapital` ignorato |
| Sanificatore | `excessCapital: -5` tolto; `excessCapital: 60` tenuto | — |
| Postcheck | `dividend_coverage` usa `sharesOutstanding` quando c'è | — |
| Contratto prompt | profilo finanziario: il prompt di sistema contiene il blocco; profilo operativo: no; `BRIDGE_RULE` con la riga EV/RAB nuova | blocco sempre presente |
| Golden | (1)–(6) rigenerati; (10) nuovo | — |
| Componenti | tabelle con il gruppo del profilo e senza le righe vuote; card dei controlli con «6 controlli non pertinenti» | — |
| Fusione | primario senza `cet1Ratio`, secondario con → riempito | — |
| e2e | l'anteprima e la pagina del dataset finanziario del seed mostrano le righe nuove e i controlli giusti | — |

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; un dataset vecchio (senza i campi) si legge come prima | verde |
| B | seed nuovo: il dataset finanziario e la sua analisi | letti dal DB |
| C | script (headed): anteprima con le righe della banca e le fonti; pagina dell'analisi coi controlli del profilo e la riga dei nascosti; il ponte con il capitale in eccesso | come dichiarato |
| D | sotto la UI: col server finto, la parte `statements` di un profilo finanziario riceve il blocco della banca nel prompt di sistema; il dataset salvato ha i campi | come dichiarato, letto dal DB |
| E | il dataset di un altro utente non si legge (404) | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: l'anteprima di CE.MI con le righe della banca; la sua analisi; ENAV.MI; phone | — |
| G | ripristino | — |

**La run di confronto (regola 17).** Qui il dataset esportato non basta: la spec cambia ciò che la ricerca raccoglie. Su CE.MI ed ENAV.MI: **ricerca rifatta** (1,21 $ e 1,11 $ nel giro), poi un'analisi ciascuno con cinque campioni, senza lenti (2,0–2,8 $ l'una). Ticker e OK dell'owner prima di ogni richiesta. Costo stimato **6,3–7,9 $**. Il dataset del giro (`<TICKER>-run1.json`, campo `dataset`) è il termine di confronto. Export in `<TICKER>-09g.json` e `<TICKER>-09g-research.json`; gli script nella cartella del giro.

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Azioni nel dataset di CE.MI ed ENAV.MI | `sharesDiluted` nullo in ogni esercizio | `sharesOutstanding` presente nell'ultimo esercizio di tutti e due |
| Righe della banca su CE.MI | non esistono | `tangibleBookValue`, `rote`, `cet1Ratio`, `costIncome` presenti per almeno due esercizi su tre |
| Gate «non calcolabile» mostrati su CE.MI | 7 su 17 | al più 1 fra quelli mostrati; 6 nascosti perché non pertinenti |
| `justified_ptbv` su CE.MI | non esiste | calcolato (verde o rosso) |
| `dividend_coverage` su ENAV.MI | non calcolabile in 5 run su 5 (azioni mancanti) | calcolato |
| RAB di ENAV.MI | non cercata | presente, oppure nulla con la nota che dice su quale base è regolata: in quel caso il primario resta EV/EBITDA, e lo si scrive |
| Durata della parte `statements` | massimo 126 s | sotto 240 s |
| Azioni del ponte base contro azioni del dataset | cambiano fra le run (R-10) | uguali entro la soglia di § 3 nei dieci campioni |

Una cifra che non si muove come dichiarato è un rilievo da scrivere, non una run da rifare.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile. I dataset in archivio restano validi, con i campi nuovi nulli; per averli si rifà la ricerca. La produzione non ha dati reali fino a fine serie (D-98).

## 9. Documentazione

- `doc/guide/valutazione.md`: § 5 (le righe per profilo, le azioni di fine periodo), § 5.1 (`justified_ptbv`, i gate per profilo: 24 → 25, di cui mostrati quelli del profilo), § 5.2 (la ricerca per profilo), § 1 (il blocco finanziario, l'EV/RAB). Saldo righe ≤ +6: il tetto è 400 e questa è l'ultima spec della revisione, quindi **prima di aggiungere si misura** (`wc -l`) e si riscrive ciò che le sei spec precedenti hanno reso superato.
- `AGENTS.md § Directory Structure`: `gates-by-profile.ts` nella riga di `lib/grounding/`; saldo zero.
- `CLAUDE.md`: «Last Updated»; la riga «Financial dataset»; i controlli (25); via da «Not yet present» l'EV/RAB dei regolati; dentro: gli attivi ponderati e il margine dei servizi contrattuali (D-120 li nominava) non sono nel dataset.
- Indice: stato, T di § 3, C-34 «in codice dal …», D-120 chiusa. **Ritiro della revisione**: con questa spec ritirata, `09-revisione-del-modello.md` versa nelle guide ciò che deve restare e si cancella (lo dice la sua intestazione).

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Attivi ponderati per il rischio, crediti deteriorati, commissioni, margine dei servizi contrattuali (gli altri campi di D-120) | `CLAUDE.md § Not yet present`: entrano quando una misura mostra che il capitale in eccesso dichiarato non è credibile senza |
| Verificare l'ammontare del capitale in eccesso | lo stesso erede |
| Verificare che il driver di un EV/RAB sia la RAB del dataset | `CLAUDE.md § Not yet present` |
| L'aggiornamento incrementale di un dataset | `CLAUDE.md § Not yet present` (spec 05a) |
| I grafici dei fondamentali per profilo | 07b |
| Run reali da paste | D-99: l'owner non ha la fonte |
| Un profilo per immobiliari e fondi distinto da `holding` | richiesta alla pianificazione, se un ticker lo chiede |

## 11. Prompt per implementarla

> Modello: Claude Opus 5.5, effort `medium` (contratto condiviso C-34, schema del dataset letto da ricerca, estrazione, fusione, gate e pagine; ogni criterio è chiuso da un test o dalla run di confronto). Taglia: L. Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09g-profilo-finanziario-dataset.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-99, D-120,
  D-182, T-95, T-96, C-29, C-33, C-34, § 3.21 (le cifre annotate al ritiro della 09b) e le
  regole 8, 9, 13, 16 e 17 di § 7; del documento doc/evoluzioni/09-revisione-del-modello.md
  il paragrafo 2.7
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 1, § 5,
  § 5.1, § 5.2, § 5.3) e doc/guide/collaudo.md (§ 6)
- Tocca la UI (le tabelle del dataset, la card dei controlli, una riga del ponte): leggi
  DESIGN.md e PRODUCT.md prima di disegnare
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì (feature/financial-profile da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): requiredMethods, decideProfile e
meta.profile (09f), checkLeverBasis e checkFixedInputs (09b), financialsRowSchema (in
lib/grounding/schema.ts e in lib/ai/research-schema.ts), PART_TEXT, research-to-dataset,
mergeDatasets, sanitizeBridgeCore, checkOneScenario, dividendCoverageRatio, BRIDGE_RULE,
DatasetTables.

Ordine: (1) baseline e schermate; (2) i dieci campi nei tre schemi, con la lettura di un
estratto vecchio; (3) gates-by-profile, checkJustifiedPtbv e hasRab coi test e le mutazioni,
una alla volta; (4) il prompt della ricerca per profilo e research-to-dataset; (5) i prompt
della valutazione e il golden (1)-(6) più il caso (10): il diff lo leggi a mano e me lo
riassumi; (6) sanificatore, conto del ponte, postcheck; la soglia sulle azioni dalla cifra
di § 3.21; (7) tabelle, card dei controlli, ponte; (8) seed ed e2e; (9) collaudo § 7 una
fase per messaggio; per la run di confronto mi chiedi ticker e OK prima di ogni ricerca e
di ogni analisi; gli script stanno nella cartella del giro, mai nel repo; (10) npm run
ci:local; (11) documenti di § 9 misurati (valutazione.md sotto 400 righe: misura prima di
aggiungere); (12) SESSION_NOTES nelle destinazioni, riassunto del diff e delle cifre contro
le attese, poi il mio OK per il commit
"feat: financial profile, dataset rows by profile, period-end shares".
Mai la produzione.
```
