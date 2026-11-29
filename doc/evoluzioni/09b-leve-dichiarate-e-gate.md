# 09b — Le leve dichiarate: costo del capitale, origine del multiplo e flussi del DCF nel JSON; il codice rifà il conto

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.1, § 2.2, proposta 2); lettura adversariale da fare (prossima sessione).
> **Branch**: `feature/declared-levers` da `develop`. **Dipende da**: 09a (ordine della serie; nessun simbolo suo). **La leggono**: 09c (il JSON dei campioni), 09d (i gate di conto nell'affidabilità), 09f (`costOfCapital.costOfEquity` nel rendimento implicito), 09g (P/B giustificato).
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-176, D-188; scelte T-82, T-83, T-84; contratto C-29; regole § 7: 8 (golden), 16 (i 240 s), 17 (run di confronto).

## 1. Il problema oggi (prove, commit `0590986`; cifre da `revisione.json`, `letture.json`)

| Che cosa si misura | Cifra | Rilievo |
|---|---|---|
| Tasso privo di rischio, premio e beta scritti come numeri nel testo | 22 run su 25; **mai nel JSON** | R-28 |
| Premio di mercato usato | 5,5 in 16 run su 22; RACE.MI 4,5–5,0 con WACC 7,5 in 5 run su 5; G.MI run 3 5,75 | R-8 |
| `assumptions.wacc` nullo | 3 run su 25 (G.MI due, ZEST.MI una) | R-8 |
| Dispersione della base spiegata da una leva sola | CE.MI multiplo 19,3 %; G.MI multiplo 27,9 %; RACE.MI EV dichiarato 30,2 %; debito netto ≤ 3,3 % | R-7, R-9, R-10 |

Nel codice:

- Il JSON chiede tre sole leve: `"assumptions": { "wacc", "roic", "terminalGrowth" }` (`lib/ai/deep-value-prompts.ts:159-178`). Tasso, premio e beta non hanno un campo.
- La nota web chiede tasso e beta **in prosa** (punto 3 di `buildUpdateSystemPrompt`, riga 270): il codice non li può leggere.
- Per un DCF il ponte dichiara il risultato, non ciò che lo genera: «EV methods (EV/EBITDA, DCF on FCFF): driverValue = EBITDA or the enterprise value you derived» (`BRIDGE_RULE`, riga 125). I flussi, il tasso per scenario e il valore finale stanno solo nella testa del modello: il gate `sensitivity_center` controlla che la griglia abbia al centro la base, non che la base esca dai flussi.
- La regola 6 del dataset dice che il multiplo «must be one of the anchor statistics below, or an explicit deviation you justify»: quale statistica e quale scarto non sono dichiarati, e nessun gate lo legge (`multiple_vs_market` confronta col multiplo di mercato, solo per EV/EBITDA).

Finché questi pezzi non sono nel JSON, la dispersione fra due run non si può attribuire (è il costo del capitale? il multiplo? i flussi?) e la mediana di cinque (09c) media rumore che il codice potrebbe togliere prima.

## 2. Obiettivo e criteri di accettazione

Il modello dichiara nel JSON il costo del capitale pezzo per pezzo, l'origine della leva e, per un DCF, i flussi di ogni scenario; il codice rifà i tre conti. Tasso e beta li fissa la nota web come fatti strutturati; il premio è una costante.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | La nota web chiude con un blocco di fatti (`riskFree`, `beta`, `netDebt`, `sharesOutstanding`, ognuno con data e fonte); `parseUpdateFacts` lo legge, `stripUpdateFacts` lo toglie a video | `__tests__/update-facts.test.ts`; `web-update-card.test.tsx` |
| 2 | Il prompt della valutazione riceve `FIXED INPUTS` e chiede `costOfCapital`, `leverBasis`, `dcf` | `deep-value-prompts-contract.test.ts`; golden (1)–(7) rigenerati col diff letto a mano |
| 3 | Il sanificatore tiene i tre campi quando sono ben formati e li scarta interi altrimenti; non ripara mai | `parse-deep-value-json.test.ts` |
| 4 | `recomputeDcf` rifà il valore d'impresa dai flussi | `__tests__/declared-levers.test.ts` con un DCF fatto a mano |
| 5 | Quattro gate nuovi (`cost_of_capital`, `fixed_inputs`, `lever_basis`, `dcf_recompute`) in coda agli esistenti, prima di `kill_price`; i gate diventano 21 | `grounding-postcheck.test.ts`; `valuation-checks-card.test.tsx` |
| 6 | Un'analisi salvata prima di questa spec si legge come oggi: i quattro gate nuovi «non calcolabile · non dichiarato» | test con una fixture del formato vecchio |
| 7 | Le lenti non cambiano: il loro JSON non chiede i campi nuovi e i loro gate nuovi sono «non calcolabile» | `deep-value-prompts-golden` casi delle lenti invariati salvo la riga condivisa |
| 8 | **Run di confronto** (§ 7): su CE.MI e RACE.MI `costOfCapital` completo e i gate nuovi calcolati; su RACE.MI il premio è 5,5 | export nella cartella del giro |
| 9 | Nessuna fase passa i 240 s | durate dal log della run di confronto |

## 3. Decisioni

Già prese: T-82 (premio 5,5 costante; tasso e beta dalla nota web; `fixed_inputs` rosso oltre 0,10 sul beta), T-83 (i fatti sono l'ultimo blocco ```json di `updateNotesMd`), T-84 (il peso del valore finale si mostra, senza soglia). Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- **Unità**: ogni percentuale di `costOfCapital` e di `dcf` è in punti percentuali (8,5, mai 0,085), come `assumptions`; `debtWeight` e `taxRate` compresi.
- **Convenzione del DCF**: sconto a fine anno, valore finale di Gordon sull'ultimo flusso. È nel prompt, perché senza una convenzione il conto non è rifacibile.
- **Contratto nuovo o vecchio**: il gate distingue dal sesto argomento. `facts` presente (la nota ha il blocco) = run del contratto nuovo: un campo mancante è **rosso**. `facts` assente = analisi salvata prima, o una lente: «non calcolabile».
- **Debito netto e azioni** della nota web si confrontano col ponte base e si mostrano nel dettaglio di `fixed_inputs`, **senza soglia**: uno scenario può proiettarli all'anno del driver. La soglia sulle azioni la decide la 09g, che porta nel dataset le azioni di fine periodo, sulla misura di questa run di confronto.
- **Leva da comparabili o da giudizio**: il codice non la può verificare e lo dice («non calcolabile · comparabili»). Si verifica la leva da storia (contro le statistiche del dataset) e quella da formula.
- Le lenti non dichiarano i campi nuovi qui: la 09e dà loro `costOfCapital`.

## 4. La soluzione

### 4.1 Costante — `lib/ai/valuation-constants.ts`

```ts
/** The equity risk premium every valuation uses, in percentage points. A constant of the
 *  tool, not a judgment of the run: in the five-ticker measure of 2026-11-28 the model wrote
 *  5.5 in 16 runs of 22 and 4.5-5.0 on one ticker, with the same WACC in all five. */
export const EQUITY_RISK_PREMIUM_PP = 5.5;
```

### 4.2 I fatti della nota web — `lib/report/update-facts.ts` (puro)

```ts
export type UpdateFact = { value: number; asOf: string | null; source: string | null };
export type UpdateFacts = {
  riskFree: UpdateFact | null;                                        // percentage points
  beta: (UpdateFact & { kind: "company" | "sector" }) | null;
  netDebt: (UpdateFact & { perimeter: string | null }) | null;         // the dataset's unit
  sharesOutstanding: UpdateFact | null;                                // the dataset's share unit
};

const FACTS_FENCE_RE = /```json\n([\s\S]*?)\n```\s*$/;

function fact(raw: unknown): UpdateFact | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.value !== "number" || !Number.isFinite(r.value)) return null;
  return {
    value: r.value,
    asOf: typeof r.asOf === "string" ? r.asOf.slice(0, 10) : null,
    source: typeof r.source === "string" ? r.source.slice(0, 300) : null,
  };
}

/** The facts block that closes the web update's notes; null when the notes have none (a run
 *  before 2026-12, or a model that left it out). A member that is missing or malformed is
 *  null: nothing is repaired. */
export function parseUpdateFacts(notesMd: string | null | undefined): UpdateFacts | null {
  const m = notesMd?.match(FACTS_FENCE_RE);
  if (!m) return null;
  let raw: unknown;
  try { raw = JSON.parse(m[1]); } catch { return null; }
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, Record<string, unknown> | undefined>;
  const beta = fact(r.beta);
  const netDebt = fact(r.netDebt);
  const rf = fact(r.riskFree);
  return {
    riskFree: rf && rf.value >= -2 && rf.value <= 30 ? rf : null,
    beta: beta && beta.value > 0 && beta.value < 5
      ? { ...beta, kind: r.beta?.kind === "sector" ? "sector" : "company" } : null,
    netDebt: netDebt
      ? { ...netDebt, perimeter: typeof r.netDebt?.perimeter === "string" ? r.netDebt.perimeter.slice(0, 160) : null } : null,
    sharesOutstanding: fact(r.sharesOutstanding),
  };
}

/** The notes without the facts block: what a page shows and what the prompts quote. */
export function stripUpdateFacts(notesMd: string): string {
  return notesMd.replace(FACTS_FENCE_RE, "").trimEnd();
}

const line = (label: string, f: UpdateFact | null, unit: string, extra = "") =>
  f ? `- ${label}: ${f.value}${unit}${extra} (as of ${f.asOf ?? "undated"}, ${f.source ?? "no source"})`
    : `- ${label}: not found by the research step`;

/** The FIXED INPUTS block of the valuation's user message. */
export function formatUpdateFactsForPrompt(facts: UpdateFacts | null, erpPp: number): string {
  return [
    "FIXED INPUTS (found by the research step; you do not choose them)",
    line("Risk-free rate", facts?.riskFree ?? null, "%", " — 10-year government bond yield"),
    line("Beta", facts?.beta ?? null, "", facts?.beta ? ` — ${facts.beta.kind}` : ""),
    `- Equity risk premium: ${erpPp} percentage points — a constant of this tool`,
    line("Most recent net debt", facts?.netDebt ?? null, "", facts?.netDebt?.perimeter ? ` — ${facts.netDebt.perimeter}` : ""),
    line("Shares outstanding", facts?.sharesOutstanding ?? null, ""),
  ].join("\n");
}
```

La fase `update` salva le note col blocco in coda, com'è arrivato (T-83). Tre lettori passano da `stripUpdateFacts`: la card della nota web, il prompt della valutazione (che riceve le note senza blocco **più** `FIXED INPUTS`), il prompt del report. L'implementatore controlla che nessun taglio di lunghezza cada sulle note prima del salvataggio (oggi `finishUpdatePhase` non ne ha: `lib/analyses-store.ts`); se ne trova uno, il blocco si rimette in coda dopo il taglio.

### 4.3 I prompt, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

**(a) Nota web.** Il punto 3 e la sezione `## Output` di `buildUpdateSystemPrompt` diventano:

````text
3. **Cost of capital and bridge facts.** The current 10-year government bond yield of the company's home country; the company's beta (its sector's when none is published); the most recent published net debt and what it includes; the shares outstanding net of treasury shares. Each with its date.
````

````text
## Output
Search first. Then start your answer with the exact line:
<!--notes-->
and write the notes in ${language}, under 600 words, under the four numbered headings above, in that order. Anything before that line is discarded.
Then, as the very LAST thing you output, repeat the four facts of heading 3 as numbers in the block below. A fact you did not find on a source is null: never a guess, never an estimate. Nothing after the closing fence.

```json
{
  "riskFree": { "value": <percentage points, e.g. 3.45>, "asOf": "<YYYY-MM-DD>", "source": "<URL>" } | null,
  "beta": { "value": <number>, "kind": "company" | "sector", "asOf": "<YYYY-MM-DD>", "source": "<URL>" } | null,
  "netDebt": { "value": <the most recent published net debt, in ${units} of ${reportingCurrency}>, "perimeter": "<what it includes — leases, pensions, hybrids — one phrase>", "asOf": "<YYYY-MM-DD, the balance-sheet date>", "source": "<URL>" } | null,
  "sharesOutstanding": { "value": <shares outstanding net of treasury shares, in ${units}>, "asOf": "<YYYY-MM-DD>", "source": "<URL>" } | null
}
```
````

`buildUpdateSystemPrompt` riceve `units` e `reportingCurrency` (già noti a `buildUpdateUserPrompt`); senza dataset units scrive «the unit you state in the notes».

**(b) Valutazione, blocco nuovo** `COST_OF_CAPITAL_BLOCK`, inserito dopo `${DATASET_RULES_BLOCK}` e prima di `## Step 3`; le due righe «**Cost of Capital:**» dello Step 2 spariscono:

````text
## Cost of capital — fixed inputs (MANDATORY)
The user message carries FIXED INPUTS: the risk-free rate and the beta the research step found, and the equity risk premium, which is a constant of this tool (${EQUITY_RISK_PREMIUM_PP} percentage points). You do not choose them.
- costOfEquity = riskFree + beta × equityRiskPremium + extraPremium. extraPremium is 0 unless your rationale names the reason (size, a single asset, a country the bond does not price); it is never negative.
- You may use another beta than the fixed one only by saying why in your rationale; the code flags a difference above 0.10.
- wacc = costOfEquity × (1 − debtWeight/100) + costOfDebt × (1 − taxRate/100) × debtWeight/100. For an equity method (P/E, P/B, DDM, Residual Income, DCF on FCFE) debtWeight is 0 and wacc equals costOfEquity.
- "assumptions.wacc" is the rate your base case actually discounts at: it equals costOfCapital.wacc.
- When FIXED INPUTS says a value was not found, state your own, say so in your rationale and still fill every field: an empty field is a failed check.
Every percentage is in percentage points (8.5, never 0.085).
````

**(c) Valutazione, blocco nuovo** `LEVER_AND_DCF_BLOCK`, inserito nello Step 3 dopo il paragrafo «**P/B**: …» e prima di «**Sensitivity (mandatory).**»; la riga «**DCF**: Project 10 years of FCF, apply WACC discount, add Gordon Growth terminal value.» sparisce:

````text
**Where the lever comes from (mandatory when your method applies a multiple).** Declare it in "leverBasis":
- "history": you started from a statistic of the company's own history in the deterministic anchors. "anchorValue" is that statistic, exactly as the anchors print it.
- "formula": the multiple is computed, e.g. a justified P/B = (ROE − g) / (cost of equity − g). Give "roe" and "growth" in percentage points; the cost of equity is costOfCapital.costOfEquity.
- "peers": you started from the provided peers. "anchorValue" is the peer statistic you used.
- "judgment": none of the above. Say why in "note".
The multiple in your BASE bridge may differ from anchorValue: "note" says by how much and why, in one sentence. The code recomputes "history" and "formula"; it cannot recompute the other two, and says so on the page.

**DCF (mandatory declaration when your method is a DCF).** Project 5 to 10 annual flows and declare them in "dcf", one array per scenario, in the unit of "units":
- "flowKind": "FCFF" (discounted at the WACC, gives the enterprise value) or "FCFE" (discounted at the cost of equity, gives the equity value).
- "perimeter": one phrase — what the flow is after (taxes, capex, leases, working capital, minorities' share).
- "firstYear": the fiscal year of the first flow.
- Per scenario: "flows", "discountRate" and "terminalGrowth" in percentage points, and "enterpriseValue" (for FCFE: the equity value).
One convention, so the code can redo your sum: each flow is discounted at the end of its year — flow i (starting at 1) by (1 + r)^i — and the terminal value is flow_n × (1 + g) / (r − g), discounted by (1 + r)^n. Your scenario's "enterpriseValue" is that sum, and it is the "driverValue" of the scenario's bridge (with "multiple" omitted). base.discountRate equals assumptions.wacc.
````

**(d) Valutazione, JSON.** Dopo `${assumptionsCrossCheckJson()},` e prima di `"sensitivity"` entrano tre chiavi (stringa nuova `declaredLeversJson()`, usata solo dalla valutazione: le lenti restano su `assumptionsCrossCheckJson()`):

````text
  "costOfCapital": { "riskFree": <pp>, "equityRiskPremium": ${EQUITY_RISK_PREMIUM_PP}, "beta": <number>, "extraPremium": <pp, 0 unless justified>, "costOfEquity": <pp>, "costOfDebt": <pp, pre-tax — null for an equity method>, "taxRate": <pp — null for an equity method>, "debtWeight": <pp of debt in the capital structure — 0 for an equity method>, "wacc": <pp> },
  "leverBasis": { "kind": "history" | "peers" | "formula" | "judgment", "anchorValue": <the statistic you started from — null for "formula" and "judgment">, "roe": <pp — "formula" only, else null>, "growth": <pp — "formula" only, else null>, "note": "<one sentence: the distance from the anchor and why>" } — OMIT this key when your method applies no multiple,
  "dcf": { "flowKind": "FCFF" | "FCFE", "perimeter": "<one phrase>", "firstYear": <fiscal year of the first flow>, "bull": { "flows": [<5 to 10 numbers>], "discountRate": <pp>, "terminalGrowth": <pp>, "enterpriseValue": <number> }, "base": { ... }, "bear": { ... } } — OMIT this key when your method is not a DCF,
````

Nella riga del razionale dello Step 4, «where each scenario's lever comes from (the anchor statistic, or the deviation you justify)» resta com'è: ora ha un campo che la porta.

**(e) Valutazione, messaggio utente.** `buildValuationUserPrompt` riceve `facts: UpdateFacts | null`; sotto `WEB UPDATE` mette le note passate da `stripUpdateFacts`, poi una riga vuota e `formatUpdateFactsForPrompt(facts, EQUITY_RISK_PREMIUM_PP)`.

**(f) `BRIDGE_RULE`**, riga dei metodi EV: «EV methods (EV/EBITDA, DCF on FCFF): driverValue = EBITDA, or for a DCF the scenario's dcf.enterpriseValue; netDebt and minorities as reported for THAT scenario.» La regola è condivisa con le lenti: per loro «dcf.enterpriseValue» è la cifra che derivano, senza il campo (golden delle lenti: cambia questa riga sola).

### 4.4 I tipi (`components/report/types.ts`, C-29) e il sanificatore

```ts
export type CostOfCapital = {
  riskFree: number | null; equityRiskPremium: number | null; beta: number | null; extraPremium: number | null;
  costOfEquity: number | null; costOfDebt: number | null; taxRate: number | null; debtWeight: number | null;
  wacc: number | null;
};
export type LeverBasis = {
  kind: "history" | "peers" | "formula" | "judgment";
  anchorValue: number | null; roe: number | null; growth: number | null; note: string;
};
export type DcfScenario = { flows: number[]; discountRate: number; terminalGrowth: number; enterpriseValue: number };
export type DcfDeclaration = {
  flowKind: "FCFF" | "FCFE"; perimeter: string; firstYear: number;
  bull: DcfScenario; base: DcfScenario; bear: DcfScenario;
};
// on DeepValueResult: costOfCapital?: CostOfCapital; leverBasis?: LeverBasis; dcf?: DcfDeclaration;
```

`lib/report/parse-deep-value-json.ts`: `sanitizeCostOfCapital` (ogni membro da `percentagePoints`, il beta da `finiteNumber` in (0, 5); un non-oggetto è scartato intero), `sanitizeLeverBasis` (`kind` fuori lista → scartato intero; `note` tagliata a 300 caratteri), `sanitizeDcf` (un solo scenario malformato, meno di 5 o più di 10 flussi, o un flusso non finito → scartato intero). Nessun campo è mai riparato o completato (invariante: il modello dichiara, il codice verifica). I tre campi stanno in `resultJson` e arrivano a ogni superficie senza toccare `ANALYSIS_LIST_SELECT` (T-1).

### 4.5 I gate — `lib/grounding/declared-levers.ts` (puro)

```ts
import type { CostOfCapital, DcfDeclaration, DcfScenario, LeverBasis } from "@/components/report/types";
import type { MultipleStats } from "@/lib/grounding/anchors";
import type { Gate } from "@/lib/grounding/postcheck";
import type { UpdateFacts } from "@/lib/report/update-facts";
import { EQUITY_RISK_PREMIUM_PP } from "@/lib/ai/valuation-constants";

const RATE_TOLERANCE_PP = 0.05;      // rounding of a rate written to two decimals
const BETA_TOLERANCE = 0.10;         // T-82
const DCF_TOLERANCE = 0.02;          // flows are written rounded
const EV_IS_DRIVER_TOLERANCE = 0.01; // the ARITHMETIC_TOLERANCE of the bridges
const ANCHOR_TOLERANCE = 0.03;       // the same as multiple_vs_market
const NOT_DECLARED = "not declared";

const num = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const rel = (a: number, b: number) => Math.abs(a - b) / (Math.abs(b) || 1);
/** A missing declaration is a failure on a run of the new contract, and only unavailable
 *  on a row saved before it (or on a lens): `isNewContract` is `facts != null`. */
const missing = (code: Gate["code"], isNewContract: boolean): Gate =>
  ({ code, status: isNewContract ? "fail" : "unavailable", detail: NOT_DECLARED });

/** The declared flows, summed by the prompt's convention. null when the sum has no meaning
 *  (rate at or below growth, a non-finite flow). */
export function recomputeDcf(s: DcfScenario): { enterpriseValue: number; terminalShare: number } | null {
  const r = s.discountRate / 100;
  const g = s.terminalGrowth / 100;
  const n = s.flows.length;
  if (n === 0 || r <= g || r <= -1 || !s.flows.every(Number.isFinite)) return null;
  const explicit = s.flows.reduce((sum, f, i) => sum + f / (1 + r) ** (i + 1), 0);
  const terminal = (s.flows[n - 1] * (1 + g)) / (r - g) / (1 + r) ** n;
  const enterpriseValue = explicit + terminal;
  return enterpriseValue > 0 ? { enterpriseValue, terminalShare: terminal / enterpriseValue } : null;
}

export function checkCostOfCapital(c: CostOfCapital | undefined, assumedWacc: number | null | undefined, isNewContract: boolean): Gate {
  const code = "cost_of_capital" as const;
  if (!c) return missing(code, isNewContract);
  const { riskFree, equityRiskPremium, beta, costOfEquity, wacc } = c;
  if (!num(riskFree) || !num(equityRiskPremium) || !num(beta) || !num(costOfEquity) || !num(wacc)) {
    return { code, status: "fail", detail: "a piece is missing" };
  }
  const extra = c.extraPremium ?? 0;
  const ke = riskFree + beta * equityRiskPremium + extra;
  const w = (c.debtWeight ?? 0) / 100;
  const kd = c.costOfDebt ?? 0;
  const tax = (c.taxRate ?? 0) / 100;
  const recomputedWacc = ke * (1 - w) + kd * (1 - tax) * w;
  const ok =
    extra >= 0 &&
    Math.abs(ke - costOfEquity) <= RATE_TOLERANCE_PP &&
    Math.abs(recomputedWacc - wacc) <= RATE_TOLERANCE_PP &&
    (w === 0 || num(c.costOfDebt)) &&
    (!num(assumedWacc) || Math.abs(assumedWacc - wacc) <= RATE_TOLERANCE_PP);
  const detail = `Ke ${riskFree.toFixed(2)} + ${beta.toFixed(2)} × ${equityRiskPremium.toFixed(2)} + ${extra.toFixed(2)} = ${ke.toFixed(2)} (declared ${costOfEquity.toFixed(2)}) · WACC ${recomputedWacc.toFixed(2)} (declared ${wacc.toFixed(2)}${num(assumedWacc) ? `, used ${assumedWacc.toFixed(2)}` : ""})`;
  return { code, status: ok ? "pass" : "fail", detail };
}

export function checkFixedInputs(
  c: CostOfCapital | undefined,
  facts: UpdateFacts | null | undefined,
  baseBridge: { netDebt: number; shares: number } | undefined
): Gate {
  const code = "fixed_inputs" as const;
  if (!facts) return { code, status: "unavailable", detail: "no facts block in the web update" };
  if (!c) return { code, status: "fail", detail: NOT_DECLARED };
  const parts: string[] = [];
  let ok = true;
  if (num(c.equityRiskPremium)) {
    const same = Math.abs(c.equityRiskPremium - EQUITY_RISK_PREMIUM_PP) <= 0.01;
    ok &&= same;
    parts.push(`premium ${c.equityRiskPremium.toFixed(2)} vs ${EQUITY_RISK_PREMIUM_PP.toFixed(2)}`);
  } else ok = false;
  if (facts.riskFree && num(c.riskFree)) {
    ok &&= Math.abs(c.riskFree - facts.riskFree.value) <= RATE_TOLERANCE_PP;
    parts.push(`risk-free ${c.riskFree.toFixed(2)} vs ${facts.riskFree.value.toFixed(2)}`);
  }
  if (facts.beta && num(c.beta)) {
    ok &&= Math.abs(c.beta - facts.beta.value) <= BETA_TOLERANCE;
    parts.push(`beta ${c.beta.toFixed(2)} vs ${facts.beta.value.toFixed(2)}`);
  }
  // Shown, never judged: a scenario may project both to its driver year.
  if (facts.netDebt && baseBridge) parts.push(`net debt ${((rel(baseBridge.netDebt, facts.netDebt.value)) * 100).toFixed(1)}% from the latest published`);
  if (facts.sharesOutstanding && baseBridge) parts.push(`shares ${((rel(baseBridge.shares, facts.sharesOutstanding.value)) * 100).toFixed(1)}% from the latest published`);
  return { code, status: ok ? "pass" : "fail", detail: parts.join(" · ") };
}

export function checkLeverBasis(
  basis: LeverBasis | undefined,
  baseMultiple: number | undefined,
  stats: MultipleStats | null,              // the dataset's statistics for the method's own multiple
  costOfEquity: number | null | undefined,
  isNewContract: boolean
): Gate {
  const code = "lever_basis" as const;
  if (!num(baseMultiple)) return { code, status: "unavailable", detail: "the method applies no multiple" };
  if (!basis) return missing(code, isNewContract);
  if (basis.kind === "peers" || basis.kind === "judgment") {
    return { code, status: "unavailable", detail: `${basis.kind}: not recomputable · applied ${baseMultiple.toFixed(2)}x` };
  }
  if (basis.kind === "formula") {
    if (!num(basis.roe) || !num(basis.growth) || !num(costOfEquity)) return { code, status: "fail", detail: "formula: roe, growth or cost of equity missing" };
    if (costOfEquity <= basis.growth) return { code, status: "fail", detail: `cost of equity ${costOfEquity.toFixed(2)} ≤ growth ${basis.growth.toFixed(2)}` };
    const justified = (basis.roe - basis.growth) / (costOfEquity - basis.growth);
    const d = rel(baseMultiple, justified);
    return { code, status: d <= DCF_TOLERANCE ? "pass" : "fail", detail: `(${basis.roe.toFixed(1)} − ${basis.growth.toFixed(1)}) / (${costOfEquity.toFixed(2)} − ${basis.growth.toFixed(1)}) = ${justified.toFixed(2)}x · applied ${baseMultiple.toFixed(2)}x` };
  }
  // history
  if (!stats) return { code, status: "unavailable", detail: "no history of this multiple in the dataset" };
  if (!num(basis.anchorValue)) return { code, status: "fail", detail: "history: no anchor value" };
  const named: [string, number | null][] = [
    ["median", stats.median], ["p25", stats.p25], ["p75", stats.p75], ["min", stats.min], ["max", stats.max],
    ["early mean", stats.earlyMean], ["late mean", stats.lateMean],
  ];
  const hit = named.find(([, v]) => num(v) && rel(basis.anchorValue!, v) <= ANCHOR_TOLERANCE);
  const distance = `applied ${baseMultiple.toFixed(2)}x, ${((baseMultiple / basis.anchorValue - 1) * 100).toFixed(1)}% from the anchor`;
  return hit
    ? { code, status: "pass", detail: `anchor ${basis.anchorValue.toFixed(2)}x = ${hit[0]} of own history · ${distance}` }
    : { code, status: "fail", detail: `anchor ${basis.anchorValue.toFixed(2)}x is no statistic of own history (median ${stats.median.toFixed(2)}x) · ${distance}` };
}

export function checkDcfRecompute(
  dcf: DcfDeclaration | undefined,
  isDcfMethod: boolean,
  bridgeDriver: { bull?: number; base?: number; bear?: number },
  assumedWacc: number | null | undefined,
  isNewContract: boolean
): Gate {
  const code = "dcf_recompute" as const;
  if (!dcf) return isDcfMethod ? missing(code, isNewContract) : { code, status: "unavailable", detail: "not a DCF" };
  const parts: string[] = [];
  let ok = true;
  for (const name of ["bear", "base", "bull"] as const) {
    const s = dcf[name];
    const re = recomputeDcf(s);
    if (!re) { ok = false; parts.push(`${name}: rate ≤ growth`); continue; }
    const sumOk = rel(re.enterpriseValue, s.enterpriseValue) <= DCF_TOLERANCE;
    const driver = bridgeDriver[name];
    const driverOk = !num(driver) || rel(driver, s.enterpriseValue) <= EV_IS_DRIVER_TOLERANCE;
    ok &&= sumOk && driverOk;
    parts.push(`${name} ${s.enterpriseValue.toFixed(0)} vs ${re.enterpriseValue.toFixed(0)} recomputed${driverOk ? "" : " ≠ bridge"} · terminal ${(re.terminalShare * 100).toFixed(0)}%`);
  }
  if (num(assumedWacc) && Math.abs(dcf.base.discountRate - assumedWacc) > RATE_TOLERANCE_PP) {
    ok = false;
    parts.push(`base rate ${dcf.base.discountRate.toFixed(2)} ≠ wacc ${assumedWacc.toFixed(2)}`);
  }
  return { code, status: ok ? "pass" : "fail", detail: parts.join(" · ") };
}
```

In `lib/grounding/postcheck.ts`:

- `GateCode` + `"cost_of_capital" | "fixed_inputs" | "lever_basis" | "dcf_recompute"`.
- `checkValuationBridges(rawResult, mosPercent, price, quoteCurrency, extract, facts?: UpdateFacts | null)`: il sesto argomento è opzionale; chi non lo passa ha il comportamento di oggi più quattro gate «non calcolabile».
- `buildGates` li aggiunge in quest'ordine dopo i gate «solo contratto» e prima di `kill_price`. `stats` per `lever_basis` è la voce di `computeMultipleStats(extract.multiples)` del multiplo del metodo (`P/E` → `pe`, `P/B` → `pb`, `EV/EBITDA` → `evEbitda`; gli altri metodi → `null`). `isDcfMethod` da `methodFamily`. `bridgeDriver` è il `driverValue` di ogni scenario quando `driverIsTheEv` (la lettura di D-176).
- Chi chiama: `components/report/valuation-checks-card.tsx` e il server alla fine della fase `valuation` (dove serve dalla 09c) passano `parseUpdateFacts(updateNotesMd)`; le lenti passano `null`.

### 4.6 Pagine

- `ValuationChecksCard`: quattro righe nuove con etichetta e spiegazione in EN/IT (`lib/i18n`: `gateCostOfCapital`, `gateFixedInputs`, `gateLeverBasis`, `gateDcfRecompute`, ciascuna con la sua `…Hint`). Nessun componente nuovo.
- La card della nota web mostra le note senza il blocco, e sotto una riga di quattro fatti con data e `SourceChip` della fonte (il componente esiste dalla spec 04).
- Nessuna DDL.

## 5. Vincoli e trappole

- **Position-blind**: `FIXED INPUTS` contiene solo fatti di mercato e di bilancio. Nessun prezzo di carico, nessuna stima precedente. Il test del contratto dei prompt lo tiene (cerca le parole della posizione nei prompt assemblati).
- **Una valuta sola**: il debito netto della nota è nella valuta di bilancio e nell'unità del dataset; il confronto col ponte è un rapporto fra due cifre nella stessa unità, mai convertito. Se `result.units` è diversa da `meta.units` il gate `units_match` è già rosso e `fixed_inputs` non mostra le due distanze.
- **Golden dei prompt** (regola 8): si rigenerano i casi (1)–(7); il diff si legge a mano e si riporta in SESSION_NOTES: devono cambiare solo il punto 3 e l'`Output` della nota web, i due blocchi nuovi, le tre chiavi del JSON, `FIXED INPUTS` nel messaggio utente e la riga dei metodi EV di `BRIDGE_RULE` (questa anche nei casi delle lenti). Trappola CRLF del golden: AGENTS.md gotcha #31g.
- **I 240 s** (regola 16): il JSON cresce di 40–60 numeri (≈ 500 token di output, una decina di secondi su Opus 5.5). La valutazione più lunga del giro è 177 s. **Leva dichiarata**: `VALUATION_EFFORT_CEILING` da `high` a `medium` se una valutazione della run di confronto passa i 240 s. Il tetto di token della nota web va controllato: il blocco aggiunge ≈ 200 token.
- **Il modello dichiara, il codice verifica**: nessun valore mancante è riempito dal codice (né il premio, né il tasso). Un `costOfCapital` assente su una run nuova è un gate rosso, non un default.
- **Parse tutto-o-niente** (valutazione.md § 7, gotcha 29): i tre campi nuovi sono opzionali per il parse; una loro forma sbagliata non fa fallire la run, li scarta.
- **Il blocco dei fatti è l'ultima cosa della nota**: `FACTS_FENCE_RE` è ancorata alla fine. Una nota che cita un altro blocco ```json nel mezzo non lo confonde.
- **DCF su FCFE**: `enterpriseValue` è il valore del capitale e il ponte ha debito netto 0 (regola del ponte): `checkDcfRecompute` non distingue, confronta la somma col driver.
- **Lenti**: `assumptionsCrossCheckJson()` resta condivisa e non cambia; le chiavi nuove stanno in una stringa a parte.
- **`lib/ai/valuation-constants.ts` non è server-only**: lo importano il prompt e il gate che gira nel client.

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit `update-facts` | blocco in coda → quattro fatti; membro senza `value` → `null`; nota senza blocco → `null`; JSON rotto → `null`; `stripUpdateFacts` lascia la prosa intatta; un blocco ```json nel mezzo non è letto | tolto l'ancoraggio `\s*$` |
| Unit `update-facts` | `formatUpdateFactsForPrompt` scrive «not found by the research step» per un fatto nullo e sempre la riga del premio | riga del premio condizionata ai fatti |
| Unit `declared-levers` | `recomputeDcf`: flussi 100, 110, 121, tasso 10, crescita 2 → espliciti 272,73; finale 121 × 1,02 / 0,08 / 1,331 = 1.159,09; valore 1.431,82; peso del finale 81,0 % | esponente `i` al posto di `i + 1` |
| Unit `declared-levers` | tasso ≤ crescita → `null` e gate rosso | `r < g` |
| Unit `declared-levers` | `checkCostOfCapital`: 3,50 + 0,90 × 5,5 + 0 = 8,45 dichiarato 8,45 → pass; dichiarato 8,00 → fail; `extraPremium` −0,5 → fail; `assumptions.wacc` 7,5 contro WACC 8,45 → fail | tolleranza a 1 punto |
| Unit `declared-levers` | `checkFixedInputs`: premio 4,5 → fail; beta 1,05 contro fatto 0,90 → fail; beta 0,98 → pass; fatti assenti → unavailable; debito netto distante non cambia lo stato | soglia del beta a 0,5 |
| Unit `declared-levers` | `checkLeverBasis`: formula (12 − 3)/(9 − 3) = 1,50 contro 1,50 applicato → pass, contro 1,80 → fail; storia con ancora = mediana → pass, con ancora che non è una statistica → fail; comparabili → unavailable | `rel` invertito |
| Unit `declared-levers` | `checkDcfRecompute`: metodo DCF senza `dcf` → fail su contratto nuovo, unavailable su vecchio; valore dichiarato ≠ `driverValue` del ponte → fail | `driverOk` sempre vero |
| Unit sanificatore | i tre campi tenuti; `dcf` con 4 flussi scartato intero; `costOfCapital.wacc` = 0,085 resta 0,085 (non riparato) e il gate lo boccia | moltiplicazione ×100 «di cortesia» |
| Postcheck | l'ordine dei 21 gate; fixture del formato vecchio → quattro «non calcolabile · not declared» | `isNewContract` sempre vero |
| Contratto prompt | il prompt della valutazione contiene `costOfCapital`, `leverBasis`, `dcf`, la convenzione dello sconto e il premio preso dalla costante; il prompt di una lente non contiene `"costOfCapital"` | costante sostituita da un letterale diverso |
| Golden | casi (1)–(7) rigenerati, diff letto | — |
| Componenti | la card dei controlli mostra le quattro etichette in IT; la card della nota non mostra il blocco e mostra la riga dei fatti | `stripUpdateFacts` non chiamato |
| Rotta | `deep-value-route.test.ts`: la fase `valuation` passa i fatti al prompt (mock del client: il messaggio utente contiene `FIXED INPUTS`) | fatti non passati |
| e2e | il seed aggiunge all'analisi `e2e_an_grounded` il blocco dei fatti e i tre campi: la pagina mostra i 21 controlli e la riga dei fatti | — |

## 7. Collaudo guidato

DB isolato (`WORKFLOW.md § 3`), mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline: `npm run test`, `npm run typecheck`; l'analisi del seed si legge come prima | verde; 17 controlli sull'analisi del formato vecchio più quattro «non calcolabile» |
| B | seed nuovo; lo script legge dal DB il blocco dei fatti dell'analisi seminata | quattro fatti |
| C | script (headed, guardie della suite): la pagina dell'analisi mostra i quattro controlli nuovi coi dettagli attesi; con un `costOfCapital` manomesso nel DB (premio 4,5) `fixed_inputs` diventa rosso e gli altri no | come dichiarato |
| D | sotto la UI: `POST /api/ai/deep-value` con le chiavi AI vuote → 503 (nessuna spesa); il prompt assemblato letto da uno script (`buildValuationUserPrompt`) contiene `FIXED INPUTS` e non il blocco ```json delle note | come dichiarato |
| E | un'analisi di un altro utente → 404 | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: la pagina di RACE.MI coi controlli nuovi; la nota web coi quattro fatti; la pagina su phone | — |
| G | ripristino; script e proxy cancellati; processi: nessuno | — |

**La run di confronto (regola 17).** Due run reali, CE.MI e RACE.MI, una per ticker, senza lenti, ognuna col dataset di `stock-analysis-runs/giro-2026-11-28/<TICKER>-run1.json` (campo `dataset`) importato nel DB isolato da uno script usa-e-getta che vive nella cartella del giro. Ticker e OK dell'owner prima di ogni run. Costo stimato: 1,06–1,42 $ a run sul listino del giro, quindi **2,1–2,9 $**. Export in `<TICKER>-09b.json` nella stessa cartella, con lo script `confronto.mjs` esteso lì (mai nel repo).

Che cosa deve muoversi rispetto a `confronto.json` / `revisione.json`, dichiarato prima:

| Cifra | Nel giro | Atteso |
|---|---|---|
| `costOfCapital` completo nel JSON | 0 run su 25 | 2 su 2 |
| `assumptions.wacc` nullo | 3 su 25 | 0 su 2 |
| Premio di mercato su RACE.MI | 4,5–5,0 in 5 su 5 | 5,5 |
| WACC di RACE.MI | 7,5 in 5 su 5 | sopra 7,5 (il premio sale di 0,5–1,0) |
| Gate `cost_of_capital` e `fixed_inputs` | non esistono | calcolati (verdi o rossi, non «non calcolabile») in 2 su 2 |
| `dcf_recompute` su RACE.MI | non esiste | calcolato; il peso del valore finale letto e annotato (T-84) |
| `lever_basis` su CE.MI (P/B in 5 su 5) | non esiste | dichiarato; calcolato se `history` o `formula` |
| Durata della valutazione | mediana 81–129 s, massimo 177 s | sotto 240 s |

Una cifra che non si muove come dichiarato è un rilievo da scrivere in SESSION_NOTES e nel riassunto, non una run da rifare finché non torna. Le distanze di debito netto e azioni dai fatti della nota si annotano: servono alla 09g.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile. Le analisi salvate restano leggibili (criterio 6). La prima analisi nuova in produzione è il controllo: la nota web deve chiudere col blocco e la pagina mostrare 21 controlli. La skill `/deep-value` fuori dall'app resta sul formato vecchio fino al suo riallineamento (D-76): le sue analisi leggono «non dichiarato».

## 9. Documentazione

- `doc/guide/valutazione.md`: § 5.1 (i gate: 17 → 21, una riga per gate nuovo), § 2 (il JSON: i tre campi), § 6 (la costante del premio, i fatti della nota). Saldo righe ≤ +8: il tetto è 400, oggi 356 più le righe della 09a.
- `AGENTS.md § AI Integration`: «il premio di mercato è una costante» e i fatti strutturati; `§ Directory Structure`: i tre file nuovi nelle righe esistenti di `lib/ai/`, `lib/report/`, `lib/grounding/`. Saldo zero.
- `CLAUDE.md`: «Last Updated»; la riga «Deterministic checks (17 gates)» diventa 21.
- `README.md` se nomina il numero dei controlli.
- Indice: stato, T di § 3, C-29 «in codice dal …», la durata misurata in valutazione.md § 2.9.

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Le lenti che dichiarano `costOfCapital` | 09e |
| Una soglia sulle azioni e sul debito netto contro i fatti della nota | 09g (azioni di fine periodo nel dataset), sulla misura di questa run |
| Una soglia sul peso del valore finale | nessuna finché non è misurato (T-84); la misura è la colonna «terminal» della run di confronto, riletta al ritiro della 09c |
| Il sentiero del DDM dichiarato e ricalcolato | 09f |
| Il tasso privo di rischio di un gruppo globale quotato a Milano | richiesta alla pianificazione (revisione § 6) |
| I gate dentro verdetto o affidabilità | 09d |
| Il riallineamento della skill `/deep-value` | D-76, dopo la 08b |

## 11. Prompt per implementarla

> Modello: Claude Opus 5.5, effort `medium` (contratto condiviso C-29, prompt e gate; ogni criterio è chiuso da un test o dalla run di confronto). Taglia: L. Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09b-leve-dichiarate-e-gate.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, T-82, T-83,
  T-84, C-29 e le regole 8, 16 e 17 di § 7; del documento
  doc/evoluzioni/09-revisione-del-modello.md i paragrafi 2.1 e 2.2
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 2, § 5.1,
  § 6, § 7) e doc/guide/collaudo.md (§ 6, le run AI reali)
- Tocca la UI (quattro righe nella card dei controlli, una riga nella card della nota web):
  leggi DESIGN.md e PRODUCT.md prima di disegnare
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
il branch di sessione da lì (feature/declared-levers da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): readValuation (09a), assumptionsCrossCheckJson,
BRIDGE_RULE, buildUpdateSystemPrompt, buildValuationUserPrompt, sanitizeAssumptions,
checkValuationBridges, buildGates, computeMultipleStats, driverIsTheEv, NOTES_START_MARKER,
VALUATION_EFFORT_CEILING.

Ordine: (1) baseline; (2) costante, update-facts e declared-levers coi test e le mutazioni,
una alla volta; (3) tipi e sanificatore; (4) prompt e golden (1)-(7): il diff lo leggi a mano e
me lo riassumi; (5) postcheck e chi lo chiama; (6) card e i18n; (7) seed ed e2e; (8) collaudo
§ 7 una fase per messaggio; per la run di confronto mi chiedi ticker e OK prima di ogni run,
importi il dataset dal file esportato nel DB isolato, e gli script stanno nella cartella del
giro, mai nel repo; (9) npm run ci:local; (10) documenti di § 9 misurati (valutazione.md
sotto 400 righe); (11) SESSION_NOTES nelle destinazioni, riassunto del diff e delle cifre
della run di confronto contro le attese, poi il mio OK per il commit
"feat: declared cost of capital, lever basis and DCF flows, four gates".
Mai la produzione.
```
