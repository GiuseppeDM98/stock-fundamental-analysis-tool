# 09b — Le leve dichiarate: costo del capitale, origine del multiplo e flussi del DCF nel JSON; il codice rifà il conto

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.1, § 2.2, proposta 2); riletta in modo adversariale il 2026-11-29: 35 rilievi, 8 decisioni (D-190, D-194, D-202, T-99, T-100, T-106, T-119, T-120).
> **Branch**: `feature/declared-levers` da `develop`. **Dipende da**: 09a (ordine della serie; `doc/guide/dataset.md`, che la 09a crea). **La leggono**: 09c (il JSON dei campioni, lo script delle run di confronto), 09d2 (i gate di conto nell'affidabilità), 09e (le lenti dichiarano `costOfCapital`, `LENS_UNDECLARED_GATES`), 09f (`costOfCapital.costOfEquity` nel rendimento implicito, `contract`), 09g (P/B giustificato, la soglia sulle azioni).
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-176, D-188, D-190, D-194, D-202; scelte T-82, T-83, T-84, T-99, T-100, T-101, T-106, T-119, T-120; contratto C-29; regole § 7: 8 (golden), 16 (i 240 s), 17 (run di confronto).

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

**Come si contano i controlli** (T-119): «gate» è un codice di `GateCode`. Il catalogo passa da 17 a **21** codici. `checkValuationBridges` su un report ne rende 15 oggi e **19** dopo (`kill_price` c'è solo su una lente, `sections_present` lo aggiunge la card dal Markdown); la pagina di un'analisi ne mostra 16 oggi e **20** dopo.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | La nota web porta un blocco di fatti (`riskFree`, `beta`, `netDebt`, `sharesOutstanding`, ognuno con data e fonte); `parseUpdateFacts` lo legge anche quando il server ha accodato una riga dopo, `stripUpdateFacts` lo toglie ai prompt | `__tests__/update-facts.test.ts`; `deep-value-phases.test.ts`; `web-update-card.test.tsx` |
| 2 | Il prompt della valutazione riceve `FIXED INPUTS` e chiede `costOfCapital`, `leverBasis`, `dcf` | `deep-value-prompts-contract.test.ts`; golden (1), (2), (3) ×3 e (7) rigenerati col diff letto a mano |
| 3 | Il sanificatore tiene i tre campi quando sono ben formati e li scarta interi altrimenti; non ripara mai; non tiene mai `contract` dal testo del modello | `parse-deep-value-json.test.ts` |
| 4 | `recomputeDcf` rifà il valore d'impresa dai flussi | `__tests__/declared-levers.test.ts` con un DCF fatto a mano |
| 5 | Quattro gate nuovi (`cost_of_capital`, `fixed_inputs`, `lever_basis`, `dcf_recompute`) in coda agli esistenti, prima di `kill_price`: 19 codici su un report, 20 righe sulla pagina | `grounding-postcheck.test.ts`; `valuation-checks-card.test.tsx` |
| 6 | Un'analisi salvata prima di questa spec (senza `contract`) si legge come oggi: i quattro gate nuovi sono «non calcolabile», mai rossi | test con le due fixture del formato vecchio di § 6 |
| 7 | Una run nuova porta `contract: 2`, scritto dal server: una dichiarazione mancante o un blocco dei fatti perso è un controllo fallito, non «non calcolabile» | `deep-value-route.test.ts`; `grounding-postcheck.test.ts` |
| 8 | Le lenti non cambiano: il loro JSON non chiede i campi nuovi e i quattro gate nuovi non compaiono sulle loro card | golden delle lenti invariato salvo la riga condivisa; `analyst-panel.test.tsx` |
| 9 | **Run di confronto** (§ 7): su CE.MI e RACE.MI `costOfCapital` completo e i gate nuovi calcolati; su RACE.MI il premio è 5,5 | export nella cartella del giro |
| 10 | Nessuna fase passa i 240 s | durate dalle righe `[ai-run]` del log della run di confronto |

## 3. Decisioni

Già prese: T-82 (premio 5,5 costante; tasso e beta dalla nota web; `fixed_inputs` fallisce oltre 0,10 sul beta), T-83 (i fatti sono l'ultimo blocco ```json di `updateNotesMd`), T-84 (il peso del valore finale si mostra, senza soglia). Dalla lettura adversariale del 2026-11-29:

- **D-190** (colore e affidabilità): `cost_of_capital`, `dcf_recompute` e `lever_basis` sono conti rifatti: quando falliscono si mostrano **rossi** (`SEVERE_FAIL_GATES`) e dalla 09d2 contano nell'affidabilità. `fixed_inputs` è un confronto con un fatto esterno: quando fallisce è **ambra**, e resta fuori dall'affidabilità.
- **D-194**: lo script delle run di confronto nasce qui, nel repo: `scripts/comparison-run.ts` (§ 7). Le spec dopo lo usano.
- **D-202**: il tasso privo di rischio è il decennale del Paese della borsa e della valuta in cui il titolo quota (il BTP per ogni `.MI`), come nel giro.
- **T-99** (contratto nuovo o vecchio): il server scrive `contract: 2` nel risultato a fine valutazione; il modello non lo scrive mai. Un gate nuovo legge quel numero: sotto 2 una dichiarazione mancante è «non calcolabile · saved before this check», da 2 in su è fallita («not declared»). Una nota senza blocco dei fatti non fa più passare una run nuova per vecchia.
- **T-100**: fino alla 09e i quattro gate nuovi non compaiono sulle card delle lenti (entrano in `LENS_UNDECLARED_GATES`).
- **T-106**: la fonte di un fatto della nota web si mostra come host con link e la data; nessun chip «verificato» (una URL citata non è una URL aperta).
- **T-120**: `sanitizeDeepValueResult` non tiene mai `contract` dal testo del modello; lo rilegge solo `readSavedResult`, dalla colonna che il server ha scritto.

Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- **Unità**: ogni percentuale di `costOfCapital` e di `dcf` è in punti percentuali (8,5, mai 0,085), come `assumptions`; `debtWeight` e `taxRate` compresi. Il beta è un numero puro.
- **Convenzione del DCF**: sconto a fine anno, valore finale di Gordon sull'ultimo flusso. È nel prompt, perché senza una convenzione il conto non è rifacibile.
- **`dcf` si dichiara solo quando il metodo primario è un DCF.** Un DCF usato come metodo di controllo non dichiara flussi; un `dcf` dichiarato su un metodo che non è un DCF è un controllo fallito.
- **Debito netto e azioni** della nota web si confrontano col ponte base e si mostrano nel dettaglio di `fixed_inputs`, **senza soglia**: uno scenario può proiettarli all'anno del driver. Sulle azioni la soglia (2 %, D-211) nasce nella 09g, che porta nel dataset le azioni di fine periodo; sul debito netto non c'è soglia e non c'è erede.
- **Leva da comparabili o da giudizio**: il codice non la può verificare e lo dice («non calcolabile · peers»). Si verifica la leva da storia (contro le statistiche del dataset, come le stampa il prompt) e quella da formula, che è il solo P/B giustificato.
- Le lenti non dichiarano i campi nuovi qui: la 09e dà loro `costOfCapital`.
- **DeepSeek**: stesso prompt e stesso contratto; nessuna run DeepSeek nel collaudo (D-192), le sue durate restano stime.

## 4. La soluzione

### 4.1 Costanti — `lib/ai/valuation-constants.ts`

```ts
/** The equity risk premium every valuation uses, in percentage points. A constant of the
 *  tool, not a judgment of the run: in the five-ticker measure of 2026-11-28 the model wrote
 *  5.5 in 16 runs of 22 and 4.5-5.0 on one ticker, with the same WACC in all five. */
export const EQUITY_RISK_PREMIUM_PP = 5.5;

/** The contract a valuation is written under. The server stamps it on the result when the
 *  valuation ends; the model never writes it. 2 = declared levers (cost of capital, lever
 *  basis, DCF flows). A saved result without it predates them. */
export const VALUATION_CONTRACT = 2;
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

const OPEN = "```json\n";
const FACT_KEYS = ["riskFree", "beta", "netDebt", "sharesOutstanding"] as const;

/** Where the LAST closed json fence of the notes sits, when it is a facts block (it names at
 *  least one of the four facts). The server may append a line after it (a partial-update
 *  note, a fallback note): the block is the last fence, not the last character. */
function locateFacts(notesMd: string): { start: number; end: number; raw: Record<string, unknown> } | null {
  const start = notesMd.lastIndexOf(OPEN);
  if (start === -1) return null;
  const close = notesMd.indexOf("\n```", start + OPEN.length);
  if (close === -1) return null;
  let raw: unknown;
  try { raw = JSON.parse(notesMd.slice(start + OPEN.length, close)); } catch { return null; }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!FACT_KEYS.some((k) => k in r)) return null;
  return { start, end: close + "\n```".length, raw: r };
}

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

/** The facts block of the web update's notes; null when the notes have none. A member that
 *  is missing or malformed is null: nothing is repaired. */
export function parseUpdateFacts(notesMd: string | null | undefined): UpdateFacts | null {
  const found = notesMd ? locateFacts(notesMd) : null;
  if (!found) return null;
  const r = found.raw as Record<string, Record<string, unknown> | undefined>;
  const beta = fact(r.beta);
  const netDebt = fact(r.netDebt);
  const rf = fact(r.riskFree);
  return {
    // Under 0.1 in absolute value it is a fraction written for percentage points (0.0345
    // for 3.45): dropped, never multiplied. A real yield under 0.10% is lost with it, and
    // the valuation then states its own, as for any fact not found.
    riskFree: rf && Math.abs(rf.value) >= 0.1 && rf.value >= -2 && rf.value <= 30 ? rf : null,
    beta: beta && beta.value > 0 && beta.value < 5
      ? { ...beta, kind: r.beta?.kind === "sector" ? "sector" : "company" } : null,
    netDebt: netDebt
      ? { ...netDebt, perimeter: typeof r.netDebt?.perimeter === "string" ? r.netDebt.perimeter.slice(0, 160) : null } : null,
    sharesOutstanding: fact(r.sharesOutstanding),
  };
}

/** The notes without the facts block: what the prompts quote. Anything the server appended
 *  after the block stays. A notes text without a facts block comes back unchanged. */
export function stripUpdateFacts(notesMd: string): string {
  const found = locateFacts(notesMd);
  if (!found) return notesMd;
  return (notesMd.slice(0, found.start).trimEnd() + notesMd.slice(found.end)).trimEnd();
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

Chi legge e chi scrive le note:

- **La fase `update`** (`runUpdatePhase`, `lib/ai/deep-value-phases.ts`) non cambia il modo di salvare: dopo il testo del modello accoda, come oggi, la riga dell'aggiornamento parziale (`turn.hitIterationCap`) e la nota del fallback (`turn.servedBy`), e `finishUpdatePhase` salva tutto senza tagli (`lib/analyses-store.ts:217`). Il blocco resta dov'è arrivato: `locateFacts` cerca l'ultimo fence, non la fine del testo.
- **I prompt di valutazione e report** ricevono le note passate da `stripUpdateFacts`.
- **La card della nota web** (`components/report/web-update-card.tsx`) toglie già ogni blocco ```json con `stripJsonBlock`: non cambia, e in più mostra la riga dei fatti (§ 4.6).
- **Il pannello live durante lo streaming** (`components/deep-value-panel.tsx:400-403`) rende le note con `stripJsonBlock`, che toglie solo i blocchi chiusi: il blocco dei fatti resta aperto fino all'ultimo pezzo e il JSON comparirebbe a video. Diventa `stripTrailingOpenJsonFence(stripJsonBlock(notes))` (la funzione esiste in `parse-deep-value-json.ts`).

### 4.3 I prompt, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

**(a) Nota web.** Il punto 3 e la sezione `## Output` di `buildUpdateSystemPrompt` diventano:

````text
3. **Cost of capital and bridge facts.** The current 10-year government bond yield of the country whose exchange and currency the share trades in (a share listed in Milan in EUR: the Italian BTP, wherever the company is incorporated); the company's beta (its sector's when none is published); the most recent published net debt and what it includes; the shares outstanding net of treasury shares. Each with its date.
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

`buildUpdateSystemPrompt` riceve due campi nuovi, `units: string | null` e `reportingCurrency: string | null`: con `units` nullo il template scrive «the unit you state in the notes», con `reportingCurrency` nullo «the reporting currency». Li passa `runUpdatePhase` da `ctx.stored.dataset.meta` (`buildUpdateUserPrompt` riceve già `reportingCurrency` da lì; `units` no).

**(b) Valutazione, blocco nuovo** `COST_OF_CAPITAL_BLOCK`, inserito dopo `${DATASET_RULES_BLOCK}` e prima di `## Step 3`. Nello Step 2 spariscono le tre righe del blocco «**Cost of Capital:**» (riga 367: il titolo e i suoi due punti). Nello Step 1 la riga 344 diventa «- **DCF** (discounted cash flow, 5 to 10 explicit years): Technology, …» (il resto della riga invariato).

````text
## Cost of capital — fixed inputs (MANDATORY)
The user message carries FIXED INPUTS: the risk-free rate and the beta the research step found, and the equity risk premium, which is a constant of this tool (${EQUITY_RISK_PREMIUM_PP} percentage points). You do not choose them.
- costOfEquity = riskFree + beta × equityRiskPremium + extraPremium. extraPremium is 0 unless your rationale names the reason (size, a single asset, a country the bond does not price); it is never negative.
- You may use another beta than the fixed one only by saying why in your rationale; the code flags a difference above 0.10.
- wacc = costOfEquity × (1 − debtWeight/100) + costOfDebt × (1 − taxRate/100) × debtWeight/100. For an equity method (P/E, P/B, DDM, Residual Income, DCF on FCFE) debtWeight is 0, costOfDebt and taxRate are null, and wacc equals costOfEquity. For every other method costOfDebt and taxRate are numbers.
- "assumptions.wacc" is the rate your base case actually discounts at: it equals costOfCapital.wacc.
- When FIXED INPUTS says a value was not found, state your own, say so in your rationale and still fill every field: an empty field is a failed check.
Every percentage is in percentage points (8.5, never 0.085).
````

**(c) Valutazione, blocco nuovo** `LEVER_AND_DCF_BLOCK`, inserito nello Step 3 dopo il paragrafo «**P/B**: …» e prima di «**Sensitivity (mandatory).**»; la riga 380 «**DCF**: Project 10 years of FCF, apply WACC discount, add Gordon Growth terminal value.» sparisce:

````text
**Where the lever comes from (mandatory when your method applies a multiple).** Declare it in "leverBasis":
- "history": you started from a statistic of the company's own history in the deterministic anchors. "anchorValue" is that statistic, exactly as the anchors print it (one decimal). For EV/EBITDA, when the anchors print a same-basis line, it is a statistic of that line.
- "formula": ONLY the justified P/B = (ROE − g) / (cost of equity − g). Give "roe" and "growth" in percentage points; the cost of equity is costOfCapital.costOfEquity. Any other computed multiple is "judgment", with its formula in "note".
- "peers": you started from the provided peers. "anchorValue" is the peer statistic you used.
- "judgment": none of the above. Say why in "note".
The multiple in your BASE bridge may differ from anchorValue: "note" says by how much and why, in one sentence. The code recomputes "history" and "formula"; it cannot recompute the other two, and says so on the page.

**DCF (mandatory declaration when your PRIMARY method is a DCF; omitted otherwise, also when a DCF is only your cross-check).** Project 5 to 10 annual flows and declare them in "dcf", one array per scenario, in the unit of "units":
- "flowKind": "FCFF" (discounted at the WACC, gives the enterprise value) or "FCFE" (discounted at the cost of equity, gives the equity value).
- "perimeter": one phrase — what the flow is after (taxes, capex, leases, working capital, minorities' share).
- "firstYear": the fiscal year of the first flow.
- Per scenario: "flows", "discountRate" and "terminalGrowth" in percentage points, and "enterpriseValue" (for FCFE: the equity value).
One convention, so the code can redo your sum: each flow is discounted at the end of its year — flow i (starting at 1) by (1 + r)^i — and the terminal value is flow_n × (1 + g) / (r − g), discounted by (1 + r)^n. Your scenario's "enterpriseValue" is that sum, and it is the "driverValue" of the scenario's bridge (with "multiple" omitted). base.discountRate equals assumptions.wacc.
````

**(d) Valutazione, JSON.** Dopo `${assumptionsCrossCheckJson()},` (riga 405) e prima di `"sensitivity"` entrano tre chiavi (stringa nuova `declaredLeversJson()`, usata solo dalla valutazione: le lenti restano su `assumptionsCrossCheckJson()`, che non cambia):

````text
  "costOfCapital": { "riskFree": <pp>, "equityRiskPremium": ${EQUITY_RISK_PREMIUM_PP}, "beta": <number>, "extraPremium": <pp, 0 unless justified>, "costOfEquity": <pp>, "costOfDebt": <pp, pre-tax — null for an equity method>, "taxRate": <pp — null for an equity method>, "debtWeight": <pp of debt in the capital structure — 0 for an equity method>, "wacc": <pp> },
  "leverBasis": { "kind": "history" | "peers" | "formula" | "judgment", "anchorValue": <the statistic you started from — null for "formula" and "judgment">, "roe": <pp — "formula" only, else null>, "growth": <pp — "formula" only, else null>, "note": "<one sentence: the distance from the anchor and why>" } — OMIT this key when your method applies no multiple,
  "dcf": { "flowKind": "FCFF" | "FCFE", "perimeter": "<one phrase>", "firstYear": <fiscal year of the first flow>, "bull": { "flows": [<5 to 10 numbers>], "discountRate": <pp>, "terminalGrowth": <pp>, "enterpriseValue": <number> }, "base": { ... }, "bear": { ... } } — OMIT this key when your primary method is not a DCF,
````

Nella riga del razionale dello Step 4, «where each scenario's lever comes from (the anchor statistic, or the deviation you justify)» resta com'è: ora ha un campo che la porta.

**(e) Valutazione, messaggio utente.** `buildValuationUserPrompt` riceve un campo nuovo `facts: UpdateFacts | null`; sotto `WEB UPDATE` mette `stripUpdateFacts(updateNotes)`, poi una riga vuota e `formatUpdateFactsForPrompt(facts, EQUITY_RISK_PREMIUM_PP)`. `runValuationPhase` passa `facts: parseUpdateFacts(claimed.updateNotesMd)`. `runReportPart` passa a `buildReportUserPrompt` `updateNotes: stripUpdateFacts(claimed.updateNotesMd ?? "")`: la stessa stringa nelle due metà, perché la seconda legge la cache della prima.

**(f) `BRIDGE_RULE`** (riga 125), riga dei metodi EV: «EV methods (EV/EBITDA, DCF on FCFF): driverValue = EBITDA, or for a DCF the enterprise value you summed (where your JSON has "dcf", the scenario's dcf.enterpriseValue); netDebt and minorities as reported for THAT scenario.» La regola è condivisa con le lenti, il cui JSON non ha `dcf`: la parentesi lo dice. Nel golden delle lenti cambia questa riga sola.

### 4.4 I tipi (`components/report/types.ts`, C-29), il sanificatore e il lettore della riga salvata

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
// on DeepValueResult:
//   costOfCapital?: CostOfCapital; leverBasis?: LeverBasis; dcf?: DcfDeclaration;
//   contract?: number;   // written by the server, read back only by readSavedResult
```

`lib/report/parse-deep-value-json.ts`:

- `sanitizeCostOfCapital`: ogni membro da `percentagePoints` (il modello di oggi: un numero finito in [−50, 100], altrimenti `null`), il beta da `finiteNumber` in (0, 5), altrimenti `null`; un non-oggetto è scartato intero.
- `sanitizeLeverBasis`: `kind` fuori lista → scartato intero; `anchorValue` da `finiteNumber`, `roe` e `growth` da `percentagePoints`, un valore non valido → `null`; `note` tagliata a 300 caratteri, assente → `""`.
- `sanitizeDcf`: `flowKind` in `{FCFF, FCFE}`, `perimeter` stringa (tagliata a 300), `firstYear` intero, e per ognuno dei tre scenari da 5 a 10 flussi tutti finiti, `discountRate` e `terminalGrowth` da `percentagePoints` non nulli, `enterpriseValue` finito. Qualunque violazione → `dcf` scartato intero.
- Nessun campo è mai riparato o completato (invariante: il modello dichiara, il codice verifica). I tre campi sono opzionali per il parse: una forma sbagliata li scarta e non fa fallire la run.
- **`sanitizeDeepValueResult` non copia mai `contract`** (T-120): un blocco del modello che lo scrive non lo fa arrivare al risultato.
- **`readSavedResult(resultJson: string | null | undefined): ParsedAnalystResult | null`** (nuovo, stesso file): `JSON.parse`, poi `sanitizeDeepValueResult`, poi rilegge dal JSON grezzo i campi che scrive il server, qui `contract` (un intero ≥ 1, altrimenti assente). È lo stesso schema di `parseBlindJson`, che rilegge `phase1Quote` dalla colonna e non dal sanificatore. Lo usano i tre lettori della colonna `resultJson`: `app/analyses/[id]/page.tsx:90`, `app/api/ai/deep-value/verify/route.ts:111`, `components/deep-value-panel.tsx:65`. `components/analyst-panel.tsx:63` legge il JSON di una lente e resta su `sanitizeDeepValueResult`.
- **Chi scrive `contract`**: `runValuationPhase` passa a `finishValuationPhase` `{ result: { ...result, contract: VALUATION_CONTRACT }, memo }`. È l'unico punto.

I campi stanno in `resultJson` e arrivano a ogni superficie senza toccare `ANALYSIS_LIST_SELECT` (T-1). Nessuna DDL.

### 4.5 I gate — `lib/grounding/declared-levers.ts` (puro)

```ts
import type { CostOfCapital, DcfDeclaration, DcfScenario, LeverBasis } from "@/components/report/types";
import type { MultipleStats } from "@/lib/grounding/anchors";
import type { Gate } from "@/lib/grounding/postcheck";
import type { UpdateFacts } from "@/lib/report/update-facts";
import { EQUITY_RISK_PREMIUM_PP } from "@/lib/ai/valuation-constants";

const RATE_TOLERANCE_PP = 0.05;      // rounding of a rate written to two decimals
const BETA_TOLERANCE = 0.10;         // the owner's threshold for a beta other than the research step's (2026-11-29)
const DCF_TOLERANCE = 0.02;          // flows are written rounded
const EV_IS_DRIVER_TOLERANCE = 0.01; // the ARITHMETIC_TOLERANCE of the bridges
const ANCHOR_PRINT_TOLERANCE = 0.05; // an anchor is quoted as the prompt prints it: one decimal
const LEVERS_CONTRACT = 2;           // the first contract that asks for these declarations
const NOT_DECLARED = "not declared";
const BEFORE_THIS_CHECK = "saved before this check";

/** One printed statistic of a multiple: the raw provider series, or the same-basis one. */
export type AnchorStat = { name: string; value: number };

const num = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const rel = (a: number, b: number) => Math.abs(a - b) / (Math.abs(b) || 1);
/** A missing declaration is a failure from the contract that asks for it, and only
 *  unavailable on a result saved before it (or on a lens, whose JSON carries no contract). */
const missing = (code: Gate["code"], contract: number): Gate =>
  contract >= LEVERS_CONTRACT
    ? { code, status: "fail", detail: NOT_DECLARED }
    : { code, status: "unavailable", detail: BEFORE_THIS_CHECK };

export type DcfRecompute =
  | { ok: true; enterpriseValue: number; terminalShare: number }
  | { ok: false; reason: "rate_le_growth" | "non_positive" };

/** The declared flows, summed by the prompt's convention. */
export function recomputeDcf(s: DcfScenario): DcfRecompute {
  const r = s.discountRate / 100;
  const g = s.terminalGrowth / 100;
  const n = s.flows.length;
  if (r <= g || r <= -1) return { ok: false, reason: "rate_le_growth" };
  const explicit = s.flows.reduce((sum, f, i) => sum + f / (1 + r) ** (i + 1), 0);
  const terminal = (s.flows[n - 1] * (1 + g)) / (r - g) / (1 + r) ** n;
  const enterpriseValue = explicit + terminal;
  return enterpriseValue > 0
    ? { ok: true, enterpriseValue, terminalShare: terminal / enterpriseValue }
    : { ok: false, reason: "non_positive" };
}

export function checkCostOfCapital(c: CostOfCapital | undefined, assumedWacc: number | null | undefined, contract: number): Gate {
  const code = "cost_of_capital" as const;
  if (!c) return missing(code, contract);
  const { riskFree, equityRiskPremium, beta, costOfEquity, wacc } = c;
  if (!num(riskFree) || !num(equityRiskPremium) || !num(beta) || !num(costOfEquity) || !num(wacc)) {
    return { code, status: "fail", detail: "a piece is missing" };
  }
  const extra = c.extraPremium ?? 0;
  const ke = riskFree + beta * equityRiskPremium + extra;
  const w = (c.debtWeight ?? 0) / 100;
  // With debt in the structure both the cost of debt and the tax rate are needed: a missing
  // one must not be read as zero.
  if (w > 0 && (!num(c.costOfDebt) || !num(c.taxRate))) {
    return { code, status: "fail", detail: "cost of debt or tax rate missing" };
  }
  const kd = c.costOfDebt ?? 0;
  const tax = (c.taxRate ?? 0) / 100;
  const recomputedWacc = ke * (1 - w) + kd * (1 - tax) * w;
  const ok =
    extra >= 0 &&
    Math.abs(ke - costOfEquity) <= RATE_TOLERANCE_PP &&
    Math.abs(recomputedWacc - wacc) <= RATE_TOLERANCE_PP &&
    (!num(assumedWacc) || Math.abs(assumedWacc - wacc) <= RATE_TOLERANCE_PP);
  const detail = `Ke ${riskFree.toFixed(2)} + ${beta.toFixed(2)} × ${equityRiskPremium.toFixed(2)} + ${extra.toFixed(2)} = ${ke.toFixed(2)} (declared ${costOfEquity.toFixed(2)}) · WACC ${recomputedWacc.toFixed(2)} (declared ${wacc.toFixed(2)}${num(assumedWacc) ? `, used ${assumedWacc.toFixed(2)}` : ""})`;
  return { code, status: ok ? "pass" : "fail", detail };
}

export function checkFixedInputs(
  c: CostOfCapital | undefined,
  facts: UpdateFacts | null | undefined,
  baseBridge: { netDebt: number; shares: number } | undefined,
  contract: number
): Gate {
  const code = "fixed_inputs" as const;
  if (contract < LEVERS_CONTRACT) return { code, status: "unavailable", detail: BEFORE_THIS_CHECK };
  if (!c) return { code, status: "fail", detail: NOT_DECLARED };
  const parts: string[] = [];
  let ok = true;
  if (num(c.equityRiskPremium)) {
    const same = Math.abs(c.equityRiskPremium - EQUITY_RISK_PREMIUM_PP) <= 0.01;
    ok &&= same;
    parts.push(`premium ${c.equityRiskPremium.toFixed(2)} vs ${EQUITY_RISK_PREMIUM_PP.toFixed(2)}`);
  } else ok = false;
  // A run of this contract whose notes lost the block: the premium is still checked, the
  // rest cannot be, and the gate says so instead of passing.
  if (!facts) return { code, status: "fail", detail: [...parts, "no facts block in the web update"].join(" · ") };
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
  anchors: AnchorStat[] | null,             // the printed statistics of the method's own multiple
  isPriceToBook: boolean,                   // methodFamily(result.method) === "pb"
  costOfEquity: number | null | undefined,
  contract: number
): Gate {
  const code = "lever_basis" as const;
  if (!num(baseMultiple)) return { code, status: "unavailable", detail: "the method applies no multiple" };
  if (!basis) return missing(code, contract);
  if (basis.kind === "peers" || basis.kind === "judgment") {
    return { code, status: "unavailable", detail: `${basis.kind}: not recomputable · applied ${baseMultiple.toFixed(2)}x` };
  }
  if (basis.kind === "formula") {
    if (!isPriceToBook) return { code, status: "unavailable", detail: "formula: only P/B is recomputable" };
    if (!num(basis.roe) || !num(basis.growth) || !num(costOfEquity)) return { code, status: "fail", detail: "formula: roe, growth or cost of equity missing" };
    if (costOfEquity <= basis.growth) return { code, status: "fail", detail: `cost of equity ${costOfEquity.toFixed(2)} ≤ growth ${basis.growth.toFixed(2)}` };
    const justified = (basis.roe - basis.growth) / (costOfEquity - basis.growth);
    const d = rel(baseMultiple, justified);
    return { code, status: d <= DCF_TOLERANCE ? "pass" : "fail", detail: `(${basis.roe.toFixed(1)} − ${basis.growth.toFixed(1)}) / (${costOfEquity.toFixed(2)} − ${basis.growth.toFixed(1)}) = ${justified.toFixed(2)}x · applied ${baseMultiple.toFixed(2)}x` };
  }
  // history
  if (!anchors || anchors.length === 0) return { code, status: "unavailable", detail: "no history of this multiple in the dataset" };
  if (!num(basis.anchorValue)) return { code, status: "fail", detail: "history: no anchor value" };
  if (basis.anchorValue <= 0) return { code, status: "fail", detail: "history: anchor not positive" };
  // The model quotes the statistic as the prompt prints it, to one decimal: compare with the
  // printed value, in absolute terms (3% of a P/B of 0.85 is less than its rounding).
  const printed = (v: number) => Number(v.toFixed(1));
  const hit = anchors.find((s) => Math.abs(basis.anchorValue! - printed(s.value)) <= ANCHOR_PRINT_TOLERANCE + 1e-9);
  const distance = `applied ${baseMultiple.toFixed(2)}x, ${((baseMultiple / basis.anchorValue - 1) * 100).toFixed(1)}% from the anchor`;
  return hit
    ? { code, status: "pass", detail: `anchor ${basis.anchorValue.toFixed(1)}x = ${hit.name} of own history · ${distance}` }
    : { code, status: "fail", detail: `anchor ${basis.anchorValue.toFixed(1)}x is no statistic of own history · ${distance}` };
}

export function checkDcfRecompute(
  dcf: DcfDeclaration | undefined,
  isDcfMethod: boolean,
  bridgeDriver: { bull?: number; base?: number; bear?: number },
  assumedWacc: number | null | undefined,
  contract: number
): Gate {
  const code = "dcf_recompute" as const;
  if (!dcf) return isDcfMethod ? missing(code, contract) : { code, status: "unavailable", detail: "not a DCF" };
  if (!isDcfMethod) return { code, status: "fail", detail: "dcf declared on a non-DCF method" };
  const parts: string[] = [];
  let ok = true;
  for (const name of ["bear", "base", "bull"] as const) {
    const s = dcf[name];
    const re = recomputeDcf(s);
    if (!re.ok) {
      ok = false;
      parts.push(`${name}: ${re.reason === "rate_le_growth" ? "rate ≤ growth" : "value not positive"}`);
      continue;
    }
    const sumOk = rel(re.enterpriseValue, s.enterpriseValue) <= DCF_TOLERANCE;
    // The scenario's bridge must carry the declared sum as its driver: a bridge on anything
    // else (an EBITDA, a missing bridge) fails here.
    const driver = bridgeDriver[name];
    const driverOk = num(driver) && rel(driver, s.enterpriseValue) <= EV_IS_DRIVER_TOLERANCE;
    ok &&= sumOk && driverOk;
    parts.push(`${name} ${s.enterpriseValue.toFixed(0)} vs ${re.enterpriseValue.toFixed(0)} recomputed${driverOk ? "" : num(driver) ? " ≠ bridge" : " · no bridge"} · terminal ${(re.terminalShare * 100).toFixed(0)}%`);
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
- `checkValuationBridges(rawResult, mosPercent, price, quoteCurrency, extract, facts?: UpdateFacts | null)`: il sesto argomento è opzionale. `contract` si legge da `rawResult` **prima** della ri-sanificazione d'ingresso (`sanitizeDeepValueResult(rawResult)`, che per T-120 lo toglie): un intero ≥ 1, altrimenti 1. Chi chiama porta `contract` solo se ha letto il risultato con `readSavedResult`: il JSON di una lente non lo ha mai.
- `buildGates` aggiunge i quattro gate in quest'ordine (`cost_of_capital`, `fixed_inputs`, `lever_basis`, `dcf_recompute`) dopo `units_match` e prima di `kill_price`, con questi argomenti:
  - `anchors` per `lever_basis`: il multiplo del metodo viene da `methodFamily(result.method)` (`pe` → `pe`, `pb` → `pb`, `evebitda` → `evEbitda`; ogni altra famiglia → `null`). Dalla voce di `computeMultipleStats(extract.multiples)` con quella chiave si prendono le sette statistiche stampate (`min`, `p25`, `median`, `p75`, `max`, `early mean`, `late mean`, le ultime due quando non sono `null`); per `evEbitda` con `ctx.basis.adjustedEvEbitda` presente si aggiungono le cinque della riga same-basis (`same-basis min` … `same-basis max`), che è la riga che il prompt dice di usare (`lib/grounding/prompt-format.ts`, `formatStats`).
  - `isDcfMethod = methodFamily(result.method) === "dcf"`; `isPriceToBook = methodFamily(result.method) === "pb"`.
  - `bridgeDriver`: per un metodo DCF è il `bridge.driverValue` di ogni scenario, **sempre**, senza passare da `driverIsTheEv` (che è vero solo quando il driver è già l'EV entro il 5 %: un driver sbagliato lo renderebbe falso e il controllo sparirebbe). Uno scenario senza ponte lascia la sua voce `undefined`, e il gate la boccia.
  - `baseBridge` per `fixed_inputs`: `{ netDebt, shares }` del ponte base, solo quando `result.units === ctx.dataset?.meta.units`; altrimenti `undefined` (con unità diverse `units_match` è già rosso e le due distanze non avrebbero senso).
- **Chi chiama `checkValuationBridges`, e con che cosa** (dopo questa spec):

| Chi | Risultato | `facts` | Effetto |
|---|---|---|---|
| `components/report/valuation-checks-card.tsx:116` (pagina salvata e pannello live) | il report, da `readSavedResult` (porta `contract`) | `parseUpdateFacts(updateNotesMd)`, dalla prop nuova | i quattro gate calcolati |
| `app/api/ai/deep-value/verify/route.ts`, `buildBaseGatesText` (:102-125) | il report base, da `readSavedResult` | `parseUpdateFacts(analysis.updateNotesMd)`: `LensRow` e il suo select guadagnano `updateNotesMd` | gli stessi gate della card; il messaggio di fase 2 di ogni lente guadagna le quattro righe dei gate nuovi |
| `components/analyst-panel.tsx:310` e `:323` | il JSON di una lente (nessun `contract`) | non passato | i quattro gate «non calcolabile», tolti dalla card da `LENS_UNDECLARED_GATES` |

  In questa spec il server non calcola gate a fine valutazione: quella chiamata nasce con la 09c.

### 4.6 Pagine

- `ValuationChecksCard` (`components/report/valuation-checks-card.tsx`): prop nuova opzionale `updateNotesMd?: string | null`; la passano `components/deep-value-panel.tsx:442` (le sue `notes`) e `components/analysis-detail-body.tsx:177` (`updateNotesMd`). Senza prop la card si comporta come oggi più quattro righe «non calcolabile» o fallite secondo `contract`.
- Quattro voci nuove in `GATE_LABEL_KEY`, col prefisso che la mappa usa già: `groundingGateCostOfCapital`, `groundingGateFixedInputs`, `groundingGateLeverBasis`, `groundingGateDcfRecompute`, in EN e IT. Nessuna chiave «Hint»: `GateRow` mostra etichetta e dettaglio.
- `SEVERE_FAIL_GATES` guadagna `cost_of_capital`, `dcf_recompute`, `lever_basis` (D-190); `fixed_inputs` fallito resta ambra.
- `LENS_UNDECLARED_GATES` (`components/analyst-panel.tsx:44`) guadagna i quattro codici nuovi (T-100).
- `WebUpdateCard` (`components/report/web-update-card.tsx`): sotto le note, una riga coi quattro fatti letti da `parseUpdateFacts(notesMd)`: etichetta, valore, data e la fonte come link col solo host (`sourceHost` di `types/dataset.ts`), senza `SourceChip` (T-106). Un fatto nullo mostra l'etichetta e «non trovato». Senza blocco la riga non c'è. Chiavi nuove in EN e IT: `webUpdateFactRiskFree`, `webUpdateFactBeta`, `webUpdateFactNetDebt`, `webUpdateFactShares`, `webUpdateFactNotFound`. Layout: una griglia a una colonna su phone e a due colonne da `sm`; nella stampa resta.
- Pannello live: lo streaming delle note passa da `stripTrailingOpenJsonFence(stripJsonBlock(notes))` (§ 4.2).

## 5. Vincoli e trappole

- **Position-blind**: `FIXED INPUTS` contiene solo fatti di mercato e di bilancio. Nessun prezzo di carico, nessuna stima precedente. Oggi nessun test dei prompt Deep Value cerca le parole della posizione: `deep-value-prompts-contract.test.ts` guadagna il test (§ 6).
- **Una valuta sola**: il debito netto della nota è nella valuta di bilancio e nell'unità del dataset; il confronto col ponte è un rapporto fra due cifre nella stessa unità, mai convertito. Con `result.units` diversa da `meta.units` `fixed_inputs` non riceve il ponte e non mostra le due distanze.
- **Golden dei prompt** (regola 8): cambiano i casi (1) e (2) (valutazione), (3) ×3 (lenti: la sola riga dei metodi EV di `BRIDGE_RULE`) e (7) (nota web); (4), (5), (6) e (8) restano (il caso (5) usa un `GATES_TEXT` fisso). Il golden passa `facts`: un `UpdateFacts` inventato (tasso 3,50, beta 0,90 `company`, debito netto 400, azioni 100) nel caso (1), `facts: null` nel caso (2), `units: "millions"` e `reportingCurrency: "EUR"` nel caso (7). Il diff si legge a mano e si riporta in SESSION_NOTES: devono cambiare solo il punto 3 e l'`Output` della nota web, le righe 344 e 367-369 e 380, i due blocchi nuovi, le tre chiavi del JSON, `FIXED INPUTS` nel messaggio utente e la riga dei metodi EV. Trappola CRLF del golden: AGENTS.md gotcha #31g.
- **I 240 s** (regola 16). Valutazione: il JSON cresce di 40–60 numeri (≈ 500 token di output, una decina di secondi su Opus 5.5); la più lunga del giro è 177 s. **Leva dichiarata**: `VALUATION_EFFORT_CEILING` da `high` a `medium` se una valutazione della run di confronto passa i 240 s. Nota web: 36–49 s nel giro, stesse 8 ricerche al massimo e ≈ 200 token in più col blocco (≈ 6,8k contro 6,6k misurati, su un tetto di 16.000: basta); leva `UPDATE_MAX_SEARCHES` da 8 a 5. Report, prima metà: è la fase più vicina al suo tetto (11–14,6k token su 16k) e ora legge un risultato più lungo; la run di confronto annota i suoi token in uscita, e oltre il 95 % del tetto è un rilievo scritto per la 09c, senza leva qui.
- **Il modello dichiara, il codice verifica**: nessun valore mancante è riempito dal codice (né il premio, né il tasso). Un `costOfCapital` assente su una run nuova è un gate fallito, non un default.
- **Parse tutto-o-niente** (valutazione.md § 7, gotcha 29): i tre campi nuovi sono opzionali per il parse; una loro forma sbagliata non fa fallire la run, li scarta.
- **Il blocco dei fatti è l'ultimo fence ```json della nota, non il suo ultimo carattere**: dopo può esserci una riga accodata dal server. Un blocco ```json a metà nota seguito dal blocco dei fatti non confonde: si legge l'ultimo. Un ultimo fence che non nomina nessuno dei quattro fatti non è un blocco dei fatti: `parseUpdateFacts` rende `null` e `stripUpdateFacts` non toglie nulla.
- **DCF su FCFE**: `enterpriseValue` è il valore del capitale e il ponte ha debito netto 0 (regola del ponte): `checkDcfRecompute` non distingue, confronta la somma col driver.
- **Lenti**: `assumptionsCrossCheckJson()` resta condivisa e non cambia; le chiavi nuove stanno in una stringa a parte.
- **`lib/ai/valuation-constants.ts` non è server-only**: lo importano il prompt e il gate che gira nel client.
- **Nessuna etichetta della serie nel codice** (regola 1): i commenti dei blocchi qui sopra sono già scritti senza.

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit `update-facts` | blocco in coda → quattro fatti; membro senza `value` → `null`; nota senza blocco → `null`; JSON rotto → `null`; ultimo fence senza nessuna delle quattro chiavi → `null` | tolto il controllo delle chiavi |
| Unit `update-facts` | nota con un blocco ```json a metà più il blocco finale → si leggono i fatti del blocco finale; `stripUpdateFacts` lascia intatta la prosa fra i due blocchi | `indexOf` al posto di `lastIndexOf` |
| Unit `update-facts` | nota col blocco seguito dalla riga «Partial update» e dalla nota del fallback → i fatti si leggono, e `stripUpdateFacts` tiene le due righe | fence ancorato alla fine del testo |
| Unit `update-facts` | `riskFree` 0,0345 → `null`; 3,45 → tenuto | tolta la guardia `>= 0.1` |
| Unit `update-facts` | `formatUpdateFactsForPrompt` scrive «not found by the research step» per un fatto nullo e sempre la riga del premio | riga del premio condizionata ai fatti |
| Unit `declared-levers` | `recomputeDcf`: flussi 100, 110, 121, tasso 10, crescita 2 → espliciti 272,73; finale 121 × 1,02 / 0,08 / 1,331 = 1.159,09; valore 1.431,82; peso del finale 81,0 % | esponente `i` al posto di `i + 1` |
| Unit `declared-levers` | tasso **uguale** alla crescita → `rate_le_growth` e gate rosso col dettaglio «rate ≤ growth»; flussi negativi con valore ≤ 0 → «value not positive» | `r < g` |
| Unit `declared-levers` | `checkCostOfCapital`: 3,50 + 0,90 × 5,5 + 0 = 8,45 dichiarato 8,45 → pass; dichiarato 8,00 → fail; `extraPremium` −0,5 → fail; `assumptions.wacc` 7,5 contro WACC 8,45 → fail; `debtWeight` 20 con `taxRate` nullo → fail «cost of debt or tax rate missing» | tolleranza a 1 punto; `tax ?? 0` senza il controllo |
| Unit `declared-levers` | `checkFixedInputs`: premio 4,5 → fail; beta 1,05 contro fatto 0,90 → fail; beta 0,98 → pass; contratto 1 → unavailable «saved before this check»; contratto 2 senza fatti → fail «no facts block in the web update»; debito netto distante non cambia lo stato; senza `baseBridge` il dettaglio non contiene «net debt» | soglia del beta a 0,5; `contract` ignorato |
| Unit `declared-levers` | `checkLeverBasis` formula: (12 − 3)/(9 − 3) = 1,50 contro 1,50 applicato → pass, contro 1,80 → fail; `formula` su un metodo che non è P/B → unavailable «formula: only P/B is recomputable» | `isPriceToBook` ignorato |
| Unit `declared-levers` | `checkLeverBasis` storia: mediana 0,85 e ancora 0,9 → pass; ancora 9,4 contro «same-basis median» 9,44 → pass e il dettaglio la nomina; ancora 1,0 contro statistiche 0,7 / 0,85 / 1,2 → fail; ancora 0 → fail «anchor not positive»; comparabili → unavailable | tolleranza 0,05 → 0,5 |
| Unit `declared-levers` | `checkDcfRecompute`: metodo DCF senza `dcf` → fail su contratto 2, unavailable su contratto 1; driver del ponte = 0,4 × `enterpriseValue` → fail «≠ bridge»; scenario senza ponte → fail «no bridge»; `dcf` su EV/EBITDA → fail «dcf declared on a non-DCF method» | `driverOk` vero quando il driver manca |
| Unit sanificatore | i tre campi tenuti; `dcf` con 4 flussi scartato intero; `dcf` con `flowKind` fuori lista scartato intero; `leverBasis` senza `note` → `note: ""`; `costOfCapital.wacc` = 0,085 resta 0,085 (non riparato) e il gate lo boccia; un blocco del modello con `"contract": 9` → il risultato non ha `contract` | moltiplicazione ×100 «di cortesia»; `contract` copiato |
| Unit `readSavedResult` | colonna con `contract: 2` → il risultato lo porta; `contract: "2"` o assente → assente | lettura dal sanificatore |
| Postcheck | l'ordine dei 19 codici su un report; fixture vecchia EV/EBITDA (senza `contract`): `cost_of_capital` e `lever_basis` unavailable «saved before this check», `fixed_inputs` unavailable «saved before this check», `dcf_recompute` unavailable «not a DCF»; fixture vecchia DCF: `dcf_recompute` unavailable «saved before this check»; la stessa fixture EV/EBITDA con `contract: 2` e senza i campi: tre fail «not declared» | `contract` letto come sempre 2 |
| Contratto prompt | il prompt della valutazione contiene `costOfCapital`, `leverBasis`, `dcf`, la convenzione dello sconto e il premio preso dalla costante; il prompt di una lente non contiene `"costOfCapital"`; `buildValuationUserPrompt` con fatti inventati non contiene «position», «average cost», «PMC», «shares held», «previous estimate» | costante sostituita da un letterale diverso |
| Golden | casi (1), (2), (3) ×3, (7) rigenerati, diff letto | — |
| Fasi | `deep-value-phases.test.ts`: con `hitIterationCap` e `servedBy` la nota salvata dà `parseUpdateFacts` non nullo; la fase `valuation` salva un risultato con `contract: 2` anche quando il modello scrive `"contract": 9` | `contract` non scritto |
| Componenti | la card dei controlli mostra le quattro etichette in IT e `cost_of_capital` fallito in rosso, `fixed_inputs` fallito in ambra; la card della nota mostra la riga dei fatti con valore e data di un fatto inventato e «non trovato» per un fatto nullo; il pannello live con una nota a blocco aperto non mostra `"riskFree"`; la card di una lente non mostra i quattro gate nuovi | riga dei fatti non resa; `stripTrailingOpenJsonFence` tolto; `LENS_UNDECLARED_GATES` non esteso |
| Rotta | `deep-value-route.test.ts`: la fase `valuation` passa i fatti al prompt (mock del client: il messaggio utente contiene «Risk-free rate: 3.45%» del fatto inventato e non contiene «```json») | fatti non passati |
| Rotta lenti | `verify-route.test.ts`: il messaggio di fase 2 porta la riga di `cost_of_capital` del report base calcolata coi fatti della riga | `updateNotesMd` non selezionato |
| e2e | il seed (qui sotto): la pagina di `e2e_an_grounded` mostra 20 righe di controllo e la riga dei fatti | — |

**Il seed e2e dopo questa spec** (`scripts/seed-e2e.ts`). L'analisi `IDS.analysisGrounded` (FNCT.MI, EV/EBITDA, `assumptions.wacc` 8, multiplo base 8,0 su una storia 7,0–8,2 con mediana 7,8) guadagna: `contract: 2`; `costOfCapital` `{ riskFree: 3.5, equityRiskPremium: 5.5, beta: 1.0, extraPremium: 0, costOfEquity: 9.0, costOfDebt: 5, taxRate: 20, debtWeight: 20, wacc: 8.0 }` (9,0 × 0,8 + 5 × 0,8 × 0,2 = 8,0); `leverBasis` `{ kind: "history", anchorValue: 7.8, roe: null, growth: null, note: … }`; nessun `dcf` (non è un DCF); in coda a `updateNotesMd` il blocco dei fatti con tasso 3,5, beta 1,0 `company`, debito netto 300, azioni 100. Esito atteso sulla pagina: `cost_of_capital`, `fixed_inputs` e `lever_basis` verdi, `dcf_recompute` «non calcolabile · not a DCF». Le altre analisi del seed restano senza `contract`: i quattro gate «non calcolabile». Le schermate visual della pagina cambiano: `analysis-grounded`, `analysis-panel`, `analysis-legacy` e le due varianti `-print`, desktop e phone, si rigenerano col comando della 09a § 5 esteso a `-g "analysis-"`, guardando ogni differenza.

## 7. Collaudo guidato

DB isolato (`WORKFLOW.md § 3`), mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline: `npm run test`, `npm run typecheck`; un'analisi del seed senza `contract` si legge come prima | verde; le 16 righe di oggi più quattro «non calcolabile» |
| B | seed nuovo; lo script legge dal DB il blocco dei fatti dell'analisi seminata | quattro fatti |
| C | script (headed, guardie della suite): la pagina di `e2e_an_grounded` mostra i quattro controlli nuovi coi dettagli attesi; col beta del blocco dei fatti manomesso nel DB (1,0 → 1,3 in `updateNotesMd`) `fixed_inputs` diventa fallito in ambra e gli altri tre non cambiano; col `costOfEquity` manomesso (9,0 → 8,0) `cost_of_capital` diventa rosso | come dichiarato |
| D | sotto la UI: `POST /api/ai/deep-value` con le chiavi AI vuote → 503 (nessuna spesa); il prompt assemblato letto da uno script (`buildValuationUserPrompt`) contiene `FIXED INPUTS` e non il blocco ```json delle note | come dichiarato |
| E | un'analisi di un altro utente → 404 | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: la pagina di RACE.MI coi controlli nuovi; la nota web coi quattro fatti; la pagina su phone | — |
| G | ripristino; script usa-e-getta e proxy cancellati (`scripts/comparison-run.ts` resta: è del repo); processi: nessuno | — |

**Lo script delle run di confronto** (D-194): `scripts/comparison-run.ts`, tracciato, lanciato con `npx tsx`. Parte solo su un DB isolato (`assertIsolatedDatabaseUrl` di `e2e/support/env.ts`, come il seed), usa il codice dell'app e non contiene cifre né ticker. Tre comandi:

- `import <file-export.json>`: legge l'oggetto `dataset` di un export della cartella del giro e crea la riga `FinancialDataset` per l'utente A del seed, con `createdAt` di adesso; stampa l'id.
- `run <ticker> <datasetId> [--lenses]`: con il server isolato acceso (porta 3200), prende il cookie di sessione dallo `storageState` dell'utente A (`STORAGE_STATE.userA`) e chiama `POST /api/ai/deep-value` con `{ ticker, datasetId, language: "Italiano", mosPercent: 25 }`, poi la catena `{ analysisId, phase }` fino a `done`, una richiesta alla volta, con `node:http` (il `fetch` di Node rinuncia a 300 s: `doc/guide/collaudo.md § 6`); annota per richiesta inizio, durata ed esito. Senza `--lenses` non lancia le lenti.
- `export <analysisId> <file-uscita.json>`: scrive l'analisi, il suo dataset, le durate annotate e l'oggetto `derived` (gate, verdetto, scenari, ricalcolati con le funzioni dell'app) con le stesse chiavi di `<TICKER>-run1.json`.

Il file di uscita va **fuori dal repo**, nella cartella del giro. Test: `scripts/` è nel `typecheck`; un test unitario prova che `import` ed `export` rifiutano un URL che non è `file:`.

**La run di confronto (regola 17).** Due run reali, CE.MI e RACE.MI, una per ticker, senza lenti, ognuna col dataset di `stock-analysis-runs/giro-2026-11-28/<TICKER>-run1.json` importato nel DB isolato. Ticker e OK dell'owner prima di ogni run. Costo stimato: 1,06–1,42 $ a run sul listino del giro, quindi **2,1–2,9 $**. Export in `<TICKER>-09b.json` nella stessa cartella; le cifre lette e il loro confronto con le attese si scrivono in `misure-09b.md` nella stessa cartella (T-101): nel repo e nell'indice va solo la frase con l'esito.

Che cosa deve muoversi rispetto a `confronto.json` / `revisione.json`, dichiarato prima:

| Cifra | Nel giro | Atteso |
|---|---|---|
| `costOfCapital` completo nel JSON | 0 run su 25 | 2 su 2 |
| `assumptions.wacc` nullo | 3 su 25 | 0 su 2 |
| Premio di mercato su RACE.MI | 4,5–5,0 in 5 su 5 | 5,5 |
| WACC di RACE.MI | 7,5 in 5 su 5 | sopra 7,5 (il premio sale di 0,5–1,0; il tasso resta il BTP, D-202) |
| Gate `cost_of_capital` e `fixed_inputs` | non esistono | calcolati (verdi o falliti, non «non calcolabile») in 2 su 2 |
| `dcf_recompute` su RACE.MI | non esiste | calcolato; il peso del valore finale letto e annotato (T-84) |
| `lever_basis` su CE.MI (P/B in 5 su 5) | non esiste | dichiarato; calcolato se `history` o `formula` |
| Durata della valutazione | mediana 81–129 s, massimo 177 s | sotto 240 s |
| Durata della nota web | 36–49 s | sotto 240 s |
| Token in uscita della prima metà del report | 11–14,6k su 16k | annotati; oltre 15,2k è un rilievo per la 09c |

«Completo» vuol dire: `riskFree`, `equityRiskPremium`, `beta`, `extraPremium`, `costOfEquity`, `wacc` e `debtWeight` numerici; `costOfDebt` e `taxRate` numerici solo per un metodo sull'impresa (su CE.MI, P/B, sono `null` e `debtWeight` è 0).

Una cifra che non si muove come dichiarato è un rilievo da scrivere in SESSION_NOTES e nel riassunto, non una run da rifare finché non torna. Le distanze di debito netto e azioni dai fatti della nota si annotano in `misure-09b.md`: la 09g le legge da lì.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile. Le analisi salvate restano leggibili (criterio 6). La prima analisi nuova in produzione è il controllo: la nota web deve portare il blocco e la pagina mostrare 20 righe di controllo. La skill `/deep-value` fuori dall'app resta sul formato vecchio fino al suo riallineamento (D-76): le sue analisi non hanno `contract` e leggono «non calcolabile».

## 9. Documentazione

Misure d'inizio: quelle lasciate dalla 09a (`valutazione.md` ≈ 270 righe, `dataset.md` ≈ 98, `AGENTS.md` 488); si rimisurano a inizio sessione.

- `doc/guide/dataset.md § 5.1` (i gate): il catalogo 17 → 21, una riga per gate nuovo, la frase «What a DCF should declare as its driver is an open question of the contract» riscritta (ora è chiusa: il driver è la somma dichiarata); saldo ≤ +6.
- `doc/guide/valutazione.md`: § 1.2 (il JSON campo per campo: tre righe nuove nella tabella e `contract`), § 2.9 (le durate misurate), § 6 (la costante del premio, i fatti della nota, `readSavedResult`); saldo ≤ +8.
- `doc/guide/collaudo.md § 6`: una riga su `scripts/comparison-run.ts` al posto della descrizione del driver usa-e-getta (saldo zero).
- `AGENTS.md § AI Integration`: «il premio di mercato è una costante» e i fatti strutturati, riscrivendo una riga esistente; `§ Directory Structure`: `valuation-constants.ts` nella riga `ai/ (prompts)`, `update-facts.ts` nella riga `report/`, `declared-levers.ts` nella voce `grounding/` della riga `dataset`, `comparison-run.ts` nella riga degli script. Saldo zero.
- `CLAUDE.md`, per sezione: «Last Updated» sostituita (≤ 1.100 caratteri, saldo ≈ 0); «Current Features»: «Deterministic checks (17 gates)» → «(21 gates)» (saldo 0); «Development Commands»: nessuna modifica. Saldo atteso ≈ 0.
- `README.md:43`: l'elenco dei controlli (senza numero) guadagna «the cost of capital, the lever's origin and a DCF's flows».
- Indice: stato, le scelte di § 3 in § 4, C-29 «in codice dal …», la frase con l'esito della run di confronto (le cifre in `misure-09b.md`).

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Le lenti che dichiarano `costOfCapital` e rivedono i quattro gate | 09e |
| La soglia sulle azioni contro le azioni di fine periodo | 09g (2 %, D-211) |
| Una soglia sul debito netto contro il fatto della nota | nessuno: uno scenario può proiettarlo |
| Una soglia sul peso del valore finale | nessuna finché non è misurato (T-84); la misura è la colonna «terminal» della run di confronto, riletta al ritiro della 09c |
| Il sentiero del DDM dichiarato e ricalcolato | 09f |
| I gate di conto dentro l'affidabilità | 09d2 |
| Il calcolo dei gate sul server a fine valutazione | 09c |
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
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-176, D-190,
  D-194, D-202, T-82, T-83, T-84, T-99, T-100, T-101, T-106, T-119, T-120, C-29 e le regole
  8, 16 e 17 di § 7; del documento doc/evoluzioni/09-revisione-del-modello.md i paragrafi
  2.1 e 2.2
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 1.2, § 2,
  § 6, § 7), doc/guide/dataset.md (§ 5.1) e doc/guide/collaudo.md (§ 6, le run AI reali)
- Tocca la UI (quattro righe nella card dei controlli, una riga nella card della nota web):
  leggi DESIGN.md e PRODUCT.md prima di disegnare
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — il server Next — ancora accesi; la seconda riga dell'output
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
checkValuationBridges, buildGates, computeMultipleStats, methodFamily, NOTES_START_MARKER,
VALUATION_EFFORT_CEILING, stripTrailingOpenJsonFence, parseBlindJson, LENS_UNDECLARED_GATES,
SEVERE_FAIL_GATES, assertIsolatedDatabaseUrl.

Ordine: (1) baseline; (2) le costanti, i tipi di components/report/types.ts, update-facts coi
test e le mutazioni; (3) declared-levers coi test e le mutazioni, una alla volta; (4) il
sanificatore, readSavedResult e chi scrive contract; (5) prompt e golden (1), (2), (3) ×3 e
(7): il diff lo leggi a mano e me lo riassumi; (6) postcheck e i tre chiamanti di § 4.5;
(7) card, i18n e lo streaming del pannello live; (8) seed, e2e e le schermate rigenerate;
(9) scripts/comparison-run.ts; (10) collaudo § 7 una fase per messaggio; per la run di
confronto mi chiedi ticker e OK prima di ogni run, importi il dataset dal file esportato nel
DB isolato, e l'export e le cifre restano nella cartella del giro, mai nel repo;
(11) npm run ci:local; (12) documenti di § 9 misurati; (13) SESSION_NOTES nelle destinazioni,
riassunto del diff e dell'esito della run di confronto contro le attese, poi il mio OK per
il commit "feat: declared cost of capital, lever basis and DCF flows, four gates".
Mai la produzione.
```
