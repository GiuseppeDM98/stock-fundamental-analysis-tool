# 09f — Il metodo per profilo; il DDM di controllo sopra soglia; rendimento implicito e sentiero pagabile

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.3, § 2.4, proposta 6); lettura adversariale da fare (prossima sessione).
> **Branch**: `feature/method-by-profile` da `develop`. **Dipende da**: 09b (`costOfCapital`, `leverBasis`, i fatti della nota web), 09c (i campioni). **La leggono**: 09g (il profilo finanziario, le righe per profilo).
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-120 (ribaltata solo su «dopo tutta la serie»), D-181, D-182; scelte T-95…T-98; contratto C-33; regole § 7: 8, 9, 13, 16, 17.

## 1. Il problema oggi (prove, commit `0590986`; cifre da `confronto.json`, `revisione.json`, `revisione3.json`, `letture.json`)

| Ticker | Metodo primario nelle 5 run | Metodo di controllo nelle 5 run | Gate `cross_check` rosso | Distribuzione media, ultimi 3 esercizi |
|---|---|---|---|---|
| CE.MI | P/B ×5 | P/E ×2, DDM ×3 | 3 su 5: **le tre run col DDM** | 36,5 % |
| G.MI | P/B ×5 | DDM ×4, Residual Income ×1 | 0 | 57,1 % |
| ENAV.MI | EV/EBITDA ×4, DCF ×1 | DDM ×4, EV/EBITDA ×1 | 0 | 131,4 % dell'utile netto |
| RACE.MI | DCF ×5 | EV/EBITDA ×5 | 5 su 5 | 37,0 % |
| ZEST.MI | NAV ×5 | P/B ×5 | 0 | 0 % |

- Il metodo primario cambia su ENAV.MI (R-4); quello di controllo su CE.MI, G.MI ed ENAV.MI (R-5), e con lui cambia l'esito del gate: su CE.MI il DDM sta il 35–42 % sotto il P/B perché la banca trattiene quasi due terzi dell'utile, e il gate è rosso solo quando il modello sceglie quel controllo.
- Rendimento implicito dal prezzo calcolato nel report: 0 run su 20 con dividendo. Sentiero del dividendo legato all'utile di ciascuno scenario: 8 su 20 (R-13). Il gate `dividend_coverage` (`lib/grounding/postcheck.ts:708`) guarda solo il primo anno dello scenario base contro il flusso storico, e non è calcolabile su tre ticker perché al dataset mancano flusso o azioni.

Nel codice il metodo è scelto dal modello su un elenco per **settore**: «**DCF**: Technology, Healthcare… **DDM**: Utilities, companies with stable multi-year dividend history… **P/B**: Banks, Insurance…» (`lib/ai/deep-value-prompts.ts:342-350`), e il controllo è «a SECOND method, structurally different from the primary one» (riga 163), senza regola. Il dataset non dice che tipo di società è: `groundingMetaSchema` ha valuta, unità, periodo e chiusura (`lib/grounding/schema.ts:39-44`).

## 2. Obiettivo e criteri di accettazione

Il dataset porta il profilo della società; il codice ne ricava la coppia di metodi e la scrive nel prompt; un gate verifica che sia stata usata. Sopra la soglia di distribuzione il controllo è un DDM che il codice rifà; il codice calcola il rendimento implicito e verifica che il sentiero di ogni scenario sia pagabile.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `meta.profile` nel dataset, default `"operating"`; i dataset salvati si leggono senza migrazione | `grounding-schema.test.ts` |
| 2 | `decideProfile` (Haiku 5.5, tool forzato) all'inizio della ricerca e all'estrazione di un paste; un errore dà `"operating"` e un avviso | `__tests__/profile-decider.test.ts`, test delle rotte |
| 3 | L'anteprima del dataset mostra il profilo e lo lascia correggere | `grounding-preview.test.tsx`, test della rotta `PATCH` |
| 4 | `requiredMethods` e `payoutRatio` in `lib/grounding/method-rule.ts`, puri | `__tests__/method-rule.test.ts` |
| 5 | Il prompt della valutazione porta la regola per profilo e il blocco `METHOD RULE` del caso | contratto dei prompt; golden (1)–(6) rigenerati, (9) aggiunto |
| 6 | Gate `method_by_profile`, `implied_return`, `dividend_payable`; `cross_check_basis` rifà un DDM di controllo | `grounding-postcheck.test.ts`, `method-rule.test.ts` |
| 7 | La card dei dividendi mostra rendimento implicito e costo del capitale; i gate nuovi nella card dei controlli | test dei componenti |
| 8 | **Run di confronto** (§ 7): su ENAV.MI e CE.MI stesso metodo primario e stesso controllo nei cinque campioni; il decisore classifica i cinque ticker | export nella cartella del giro |

## 3. Decisioni

Già prese: D-181, D-182, T-95 (il profilo nel dataset, scelto dal decisore, correggibile), T-96 (le coppie), T-97 (soglia 50 % su tre esercizi), T-98 (`implied_return` a due segni). Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- **Distribuzione**: per ogni esercizio, nell'ordine: dividendo su utile per azione; se l'utile per azione manca, dividendo × azioni su utile netto; se manca anche l'utile, su flusso di cassa libero. Le azioni sono quelle della riga o, se mancano, quelle dei fatti della nota web (09b). Rifatta sui dataset del giro: CE.MI 36,5 %, G.MI 57,1 %, ENAV.MI 131,4 %, RACE.MI 37,0 %, ZEST.MI 0 %. T-97 si corregge in questo senso.
- **Il decisore gira dove nasce `meta`**: nella prima parte della ricerca (`statements`), che lo tiene nel suo record, e nella rotta di estrazione del paste. Nessuna colonna nuova.
- **Regolato senza RAB**: finché il dataset non ha la RAB (09g) il primario è EV/EBITDA sulla propria storia.
- **Il metodo della regola è obbligato**; se non è applicabile (patrimonio negativo, nessun dividendo sopra soglia per un errore del dataset) il modello usa il più vicino e lo dice: il gate è rosso e la pagina mostra perché. Nessuna eccezione silenziosa.
- **Le lenti scelgono il loro metodo**: per loro `method_by_profile` è «non calcolabile». Sono seconde opinioni (09e).
- **Convenzione del DDM di controllo**: tre anni espliciti (il sentiero base), poi Gordon alla crescita di lungo periodo dichiarata, sconto a fine anno al costo del capitale proprio dichiarato.

## 4. La soluzione

### 4.1 Il profilo nel dataset

`types/dataset.ts`:

```ts
export const VALUATION_PROFILES = ["operating", "financial", "regulated", "holding"] as const;
export type ValuationProfile = (typeof VALUATION_PROFILES)[number];
```

`lib/grounding/schema.ts`: `groundingMetaSchema` + `profile: z.enum(VALUATION_PROFILES).default("operating")`. Un dataset salvato prima si legge `operating` (T-95); un dataset unito (`mergeDatasets`) tiene il profilo del primario.

### 4.2 Il decisore — `lib/ai/profile-decider.ts` (server-only)

```ts
import "server-only";
import { VALUATION_PROFILES, type ValuationProfile } from "@/types/dataset";

export const PROFILE_DECIDER_MODEL = "claude-haiku-5-5";

const SYSTEM = `You classify a listed company into ONE valuation profile. You do not value it.
- "financial": a bank, an insurer, an asset manager or any company whose balance sheet IS the business (deposits, loans, insurance reserves). Its debt is raw material, not financing.
- "regulated": a network or infrastructure operator whose revenue or return is set by a regulator (grids, pipelines, water, airports and air navigation, toll roads under a regulated tariff).
- "holding": an investment holding, a listed fund or incubator, a real-estate vehicle or a conglomerate valued on the sum of its assets or stakes.
- "operating": every other company.
When two profiles fit, choose the one that describes where most of the value comes from. When you do not know the company, answer "operating".`;

const TOOL = {
  name: "set_profile",
  description: "Record the valuation profile of the company.",
  input_schema: {
    type: "object" as const,
    properties: {
      profile: { type: "string", enum: [...VALUATION_PROFILES] },
      reason: { type: "string", description: "One sentence, in English." },
    },
    required: ["profile", "reason"],
  },
};

export type ProfileDecision = { profile: ValuationProfile; reason: string | null; decided: boolean };

/** One forced tool call. Any failure (no key, an API error, an answer outside the list) is
 *  "operating" with decided: false — the dataset then carries a warning and the preview
 *  asks the user to confirm the profile. Never throws. */
export async function decideProfile(input: { ticker: string; companyName: string }): Promise<ProfileDecision> {
  try {
    const message = await anthropicClient().messages.create({
      model: PROFILE_DECIDER_MODEL,
      max_tokens: 200,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: { type: "tool", name: TOOL.name },
      messages: [{ role: "user", content: `${input.companyName} (${input.ticker})` }],
    });
    const call = message.content.find((b) => b.type === "tool_use");
    const raw = call && call.type === "tool_use" ? (call.input as { profile?: unknown; reason?: unknown }) : null;
    const profile = VALUATION_PROFILES.find((p) => p === raw?.profile);
    if (!profile) return { profile: "operating", reason: null, decided: false };
    return { profile, reason: typeof raw?.reason === "string" ? raw.reason.slice(0, 200) : null, decided: true };
  } catch (err) {
    console.warn("[profile-decider]", input.ticker, err);
    return { profile: "operating", reason: null, decided: false };
  }
}
```

`anthropicClient()` è il client Anthropic che `getAiClient` rende per un modello Anthropic (il decisore non segue il modello dell'utente: gira su Claude anche quando la run è su DeepSeek). La richiesta non ha `thinking`: un tool forzato non lo ammette. L'implementatore verifica la forma della chiamata con la skill `claude-api` prima di scriverla; se l'API rifiuta `tool_choice: { type: "tool" }` su Haiku 5.5, la forma di riserva è `{ type: "any" }` con quel solo strumento. Il modello non entra in `AI_MODEL_CATALOG`: non è selezionabile.

Chi lo chiama:

- **Ricerca** (`app/api/ai/research/route.ts`): nella richiesta della parte `statements`, prima della chiamata di ricerca; l'esito sta nel record della parte (`ResearchPartRecord.profile`, `profileDecided`) e `research-to-dataset.ts` lo porta in `meta.profile`. Una parte `statements` rifatta dopo un taglio rifà il decisore: costa meno di un centesimo.
- **Paste** (`app/api/ai/grounding/…`, la rotta di estrazione): l'estratto che torna al client ha `meta.profile`.
- Con `decided: false` il dataset riceve l'avviso `profile_undecided` (severità `info`) fra i `ReconciliationWarning`.
- **Correzione**: `PATCH /api/datasets/[id]` con `{ profile }` (Zod sull'elenco chiuso; proprietà controllata: un dataset altrui è 404) riscrive `dataJson.meta.profile`. L'anteprima (`components/grounding-preview.tsx` / `dataset-section.tsx`) mostra «Profilo: regolato» con un `select` dei quattro valori e, sotto, la frase del decisore; cambiarlo chiama il `PATCH` prima che la run parta. Per un paste non ancora salvato il valore scelto viaggia nel corpo di `POST /api/datasets`.

### 4.3 La regola — `lib/grounding/method-rule.ts` (puro)

```ts
import type { GroundedFinancials } from "@/lib/grounding/schema";
import type { ValuationProfile } from "@/types/dataset";

export const DDM_CROSS_CHECK_MIN_PAYOUT = 0.5;
const PAYOUT_YEARS = 3;

export const METHODS_BY_PROFILE: Record<ValuationProfile, { primary: string[]; crossCheck: string[] }> = {
  operating: { primary: ["DCF"], crossCheck: ["EV/EBITDA"] },
  financial: { primary: ["P/B"], crossCheck: ["P/E"] },
  regulated: { primary: ["EV/EBITDA"], crossCheck: ["DCF"] }, // EV/RAB once the dataset has the RAB (09g)
  holding: { primary: ["NAV", "SOTP"], crossCheck: ["P/B"] },
};

/** Dividends over earnings, averaged on the last three fiscal years that allow the ratio.
 *  Per year: DPS / EPS; without EPS, DPS × shares / net income; without earnings, on free
 *  cash flow. Shares are the row's, else `sharesFallback` (the web update's fact). null when
 *  no year allows it; 0 for a company that paid nothing. */
export function payoutRatio(dataset: GroundedFinancials, sharesFallback: number | null = null): number | null {
  const ratios: number[] = [];
  for (const f of dataset.financials.slice(-PAYOUT_YEARS)) {
    const dps = f.dividendsPerShare;
    if (dps == null) continue;
    const shares = f.sharesDiluted ?? sharesFallback;
    if (f.eps != null && f.eps > 0) ratios.push(dps / f.eps);
    else if (shares && f.netIncome != null && f.netIncome > 0) ratios.push((dps * shares) / f.netIncome);
    else if (shares && f.freeCashFlow != null && f.freeCashFlow > 0) ratios.push((dps * shares) / f.freeCashFlow);
  }
  return ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : null;
}

export type RequiredMethods = { profile: ValuationProfile; primary: string[]; crossCheck: string[]; payout: number | null };

/** The pair of methods the valuation must use: the profile's own, with the DDM as the
 *  cross-check whenever the company distributes at least half of what it earns (D-181). */
export function requiredMethods(dataset: GroundedFinancials, sharesFallback: number | null = null): RequiredMethods {
  const profile = dataset.meta.profile;
  const payout = payoutRatio(dataset, sharesFallback);
  const base = METHODS_BY_PROFILE[profile];
  const crossCheck = payout != null && payout >= DDM_CROSS_CHECK_MIN_PAYOUT ? ["DDM"] : base.crossCheck;
  return { profile, primary: base.primary, crossCheck, payout };
}

/** The DDM the prompt's convention describes: three explicit years, then Gordon growth,
 *  end-of-year discounting at the cost of equity. null when the rate is at or below growth. */
export function recomputeDdm(dps: [number, number, number], longTermGrowthPp: number, costOfEquityPp: number): number | null {
  const ke = costOfEquityPp / 100;
  const g = longTermGrowthPp / 100;
  if (ke <= g) return null;
  const explicit = dps.reduce((sum, d, i) => sum + d / (1 + ke) ** (i + 1), 0);
  return explicit + (dps[2] * (1 + g)) / (ke - g) / (1 + ke) ** 3;
}

/** What the price implies: next year's dividend over the price, plus its long-term growth. */
export function impliedReturnPp(nextDps: number, price: number, longTermGrowthPp: number): number | null {
  return price > 0 ? (nextDps / price) * 100 + longTermGrowthPp : null;
}
```

### 4.4 I prompt, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

**(a) Valutazione, Step 1**, per intero (sostituisce l'elenco per settore):

````text
## Step 1 — The method is set by the company's profile
The user message carries METHOD RULE: the company's valuation profile and the two methods you must use — the primary one, which gives the bull/base/bear values, and the cross-check. The rule is computed by the tool from the dataset; you do not choose the methods.

| Profile | Primary method | Cross-check |
|---|---|---|
| operating | DCF on the flows you declare in "dcf" | EV/EBITDA on the company's own history (leverBasis is for the primary method only) |
| financial | P/B, justified: (ROE − g) / (cost of equity − g), leverBasis.kind "formula" | P/E on the company's own history |
| regulated | EV/EBITDA on the company's own history (EV/RAB when the dataset has the regulated asset base) | DCF on declared flows |
| holding | NAV or SOTP: the sum of the assets or stakes, each at its own value | P/B on the company's own history |

Whatever the profile, when the company has paid out at least half of its earnings over the last three years, the cross-check is a DDM: METHOD RULE says so, with the payout it measured.
Still identify the sector in "sector": it describes the company, it no longer selects the method.
If the method the rule asks for cannot be applied to this company, use the nearest one, say why in your rationale, and expect the method check to fail: an explained failure is right, a silent substitution is not.
````

**(b) Step 3, i metodi**: le righe «**DDM**: 2-stage — 10 explicit dividend years…» e «**P/B**: Fair value = Book Value per Share × target P/B multiple.» diventano:

````text
**DDM (as the cross-check).** Three explicit years — your BASE dividend path — then Gordon growth at "dividends.longTermGrowth", each dividend discounted at the end of its year at costOfCapital.costOfEquity: value = Σ DPS_t / (1 + Ke)^t + [DPS_3 × (1 + g) / (Ke − g)] / (1 + Ke)^3. The code redoes this sum from your JSON.
**P/B (financial profile).** Fair value = book value per share × the justified multiple (ROE − g) / (Ke − g). The ROE is the return you expect the company to earn through the cycle, not last year's; say where it comes from in leverBasis.note.
````

**(c) Il paragrafo «Dividend path»**, per intero:

````text
**Dividend path (mandatory when the company pays a dividend).** State the latest complete fiscal year's total ordinary DPS (interim + final, specials excluded) and the company's stated payout policy, then project the annual ORDINARY DPS for the next three fiscal years under each scenario, on the same basis. Each scenario's dividend must be payable by THAT scenario: beside every year give "cover", the earnings per share of that scenario and year — or its free cash flow per share when the company pays out of cash flow rather than earnings (say which in "coverKind"). A bear case that keeps the base case's dividend while its earnings fall is not a bear case. Give "longTermGrowth", the growth of the dividend after the third year, in percentage points: it cannot exceed the terminal growth of your valuation. Report it all in the JSON "dividends" field; emit "dividends": null for a non-payer.
````

**(d) JSON, `dividends`**, per intero:

````text
  "dividends": null | { "policy": "<one sentence>", "lastDps": <total ordinary DPS of the latest complete fiscal year>, "longTermGrowth": <pp, growth of the dividend after the third year>, "coverKind": "eps" | "fcf", "path": [ { "year": <next FY end year>, "bull": <DPS>, "base": <DPS>, "bear": <DPS>, "cover": { "bull": <EPS or FCF per share of that scenario>, "base": <…>, "bear": <…> } }, { "year": <+1> ... }, { "year": <+2> ... } ] } — every "path" DPS is the annual ORDINARY DPS, on the same basis as lastDps (interim + final, specials excluded)
````

**(e) Messaggio utente della valutazione**: dopo `FIXED INPUTS`, il blocco che `formatMethodRuleForPrompt(requiredMethods(extract, facts?.sharesOutstanding?.value ?? null))` scrive:

````text
METHOD RULE (computed by the tool from the dataset)
- Profile: regulated
- Primary method: EV/EBITDA
- Cross-check: DDM — the company paid out 131% of its earnings on average over the last three fiscal years (the threshold is 50%)
````

Sotto soglia la terza riga è «- Cross-check: DCF — payout 37% over the last three fiscal years, under the 50% threshold»; senza dato «— payout not computable from the dataset».

**(f) Controllo di rigore 17** (il secondo metodo) tiene il suo testo sul riconciliare i due valori; la frase che lasciava la scelta al modello («a second method, structurally different…») diventa «the cross-check METHOD RULE names». La riga `"method"` di `crossCheck` nel JSON: «"method": "<the cross-check METHOD RULE names>"». Le lenti tengono la frase di oggi: scelgono il loro metodo.

### 4.5 Tipi e sanificatore

`components/report/types.ts`: `DividendPath.longTermGrowth?: number`, `DividendPath.coverKind?: "eps" | "fcf"`, `DividendPathYear.cover?: { bull: number; base: number; bear: number }`. `sanitizeDividends` li tiene quando sono ben formati; un `cover` malformato è tolto da quell'anno (il sentiero resta), `coverKind` fuori lista è tolto. Nessuna riparazione.

### 4.6 I gate (`lib/grounding/postcheck.ts`)

`GateCode` + `"method_by_profile" | "implied_return" | "dividend_payable"`; in coda ai quattro della 09b, prima di `kill_price`. I gate diventano 24. `checkValuationBridges` riceve un settimo argomento opzionale `opts?: { isLens?: boolean }`.

```ts
const PAYABLE_TOLERANCE = 0.01;
const IMPLIED_RETURN_GAP_PP = 0.5; // T-98
const DDM_TOLERANCE = 0.02;

const norm = (m: string) => m.trim().toUpperCase();
const among = (method: string, allowed: string[]) => allowed.some((a) => norm(method).startsWith(norm(a)));

function checkMethodByProfile(result: ParsedAnalystResult, required: RequiredMethods | null, isLens: boolean): Gate {
  const code = "method_by_profile" as const;
  if (isLens) return { code, status: "unavailable", detail: "a lens chooses its own method" };
  if (!required) return unavailableNoDataset(code);
  const primaryOk = among(result.method, required.primary);
  const crossOk = result.crossCheck ? among(result.crossCheck.method, required.crossCheck) : false;
  const payout = required.payout == null ? "payout n/a" : `payout ${(required.payout * 100).toFixed(0)}%`;
  const detail = `${required.profile} · ${payout} · primary ${result.method} (rule: ${required.primary.join(" or ")}) · cross-check ${result.crossCheck?.method ?? "none"} (rule: ${required.crossCheck.join(" or ")})`;
  return { code, status: primaryOk && crossOk ? "pass" : "fail", detail };
}

function checkDividendPayable(result: ParsedAnalystResult): Gate {
  const code = "dividend_payable" as const;
  if (result.dividends === null) return { code, status: "pass", detail: "no dividend" };
  const path = result.dividends?.path;
  if (!path || path.some((y) => !y.cover)) return { code, status: "unavailable", detail: "no cover declared for the path" };
  const short: string[] = [];
  for (const y of path) for (const s of ["bear", "base", "bull"] as const) {
    if (y[s] > y.cover![s] * (1 + PAYABLE_TOLERANCE)) short.push(`${s} ${y.year}: DPS ${y[s].toFixed(2)} > ${result.dividends!.coverKind ?? "cover"} ${y.cover![s].toFixed(2)}`);
  }
  return short.length
    ? { code, status: "fail", detail: short.slice(0, 3).join(" · ") + (short.length > 3 ? ` · +${short.length - 3}` : "") }
    : { code, status: "pass", detail: `every scenario's dividend is within its ${result.dividends!.coverKind ?? "cover"}` };
}

function checkImpliedReturn(result: ParsedAnalystResult, required: RequiredMethods | null, price: number, isPriceComparable: boolean, baseIntrinsic: number | null): Gate {
  const code = "implied_return" as const;
  if (!required || required.payout == null || required.payout < DDM_CROSS_CHECK_MIN_PAYOUT) return { code, status: "unavailable", detail: "under the payout threshold" };
  if (!isPriceComparable) return { code, status: "unavailable", detail: CURRENCY_MISMATCH };
  const d = result.dividends;
  const ke = result.costOfCapital?.costOfEquity;
  if (!d || d.longTermGrowth == null || ke == null || baseIntrinsic == null) return { code, status: "unavailable", detail: "path growth, cost of equity or base value missing" };
  const implied = impliedReturnPp(d.path[0].base, price, d.longTermGrowth);
  if (implied == null) return { code, status: "unavailable", detail: "no price" };
  const returnGap = implied - ke;              // > 0: the price pays more than the cost of capital
  const valueGap = baseIntrinsic - price;      // > 0: the valuation says the stock is cheap
  const opposite = Math.sign(returnGap) !== Math.sign(valueGap) && Math.abs(returnGap) > IMPLIED_RETURN_GAP_PP;
  const detail = `implied ${implied.toFixed(1)}% (yield ${((d.path[0].base / price) * 100).toFixed(1)}% + growth ${d.longTermGrowth.toFixed(1)}%) vs cost of equity ${ke.toFixed(1)}% · base ${baseIntrinsic.toFixed(2)} vs price ${price.toFixed(2)}`;
  return { code, status: opposite ? "fail" : "pass", detail };
}
```

`cross_check_basis` guadagna un ramo: quando `crossCheck.method` è un DDM e ci sono sentiero base, `longTermGrowth` e `costOfEquity`, il valore dichiarato deve stare entro il 2 % da `recomputeDdm`; il dettaglio mostra i due valori. Senza quei pezzi su una run del contratto nuovo (`facts` presenti) è rosso «DDM non ricalcolabile».

`dividend_coverage` resta com'è: guarda la storia; `dividend_payable` guarda gli scenari.

### 4.7 Pagine

- **Card dei dividendi** (`components/report/dividend-outlook.tsx`): una riga «Rendimento implicito 7,4 % (rendimento 5,4 % + crescita 2,0 %) · costo del capitale 8,4 %», col prezzo che la pagina ha già (gotcha #34) e solo se confrontabile; nella tabella del sentiero, sotto ogni dividendo, la copertura dello scenario in grigio («utile 0,41»).
- **Card dei controlli**: tre righe nuove con etichetta e spiegazione EN/IT.
- **Anteprima del dataset**: il profilo (§ 4.2). Badge del metodo sul report: accanto a metodo e settore, il profilo.
- **Seed e2e**: `e2e_ds_fnct` riceve `profile: "regulated"`; la sua analisi i campi nuovi dei dividendi.

Nessuna DDL.

## 5. Vincoli e trappole

- **Position-blind** (regola 9): `METHOD RULE` dipende da dataset e fatti della nota; il rendimento implicito usa il prezzo di mercato della run, mai un prezzo di carico. Il rendimento sul costo dell'utente resta dov'è (card dei dividendi, fuori dai prompt).
- **Una valuta sola** (regola 13): `implied_return` divide un dividendo nella valuta dell'analisi per un prezzo nella valuta della quotazione: solo con `sameCurrency`; altrimenti «non calcolabile · currency mismatch». La distribuzione è un rapporto dentro il dataset: nessuna conversione.
- **Golden** (regola 8): si rigenerano (1)–(6); nasce il caso **(9)**: profilo regolato sopra la soglia (dataset di fantasia con distribuzione 70 %), che fissa `METHOD RULE` con «Cross-check: DDM». Il diff atteso: Step 1, le due righe dei metodi, il paragrafo e il JSON dei dividendi, il blocco nel messaggio utente, la frase del controllo 17.
- **I 240 s** (regola 16): il decisore è una chiamata Haiku di circa un secondo dentro la parte `statements` della ricerca, la cui durata massima misurata è 126 s. Il JSON della valutazione guadagna nove numeri. **Leva dichiarata**: se la parte `statements` si avvicina ai 240 s, il decisore passa in una richiesta sua prima della ricerca (il client la chiama e poi parte).
- **Il modello dichiara, il codice verifica**: il profilo lo dichiara un modello e l'utente lo conferma nell'anteprima; la coppia di metodi la calcola il codice; il gate la verifica. La copertura (`cover`) è una dichiarazione: il codice verifica che il dividendo ci stia dentro, non che l'utile dello scenario sia giusto.
- **`among` e i nomi dei metodi**: `METHOD_LIST` è chiuso; «DCF» copre «DCF (FCFF)». «EV/EBITDA» non deve combaciare con «EV/RAB»: il test lo fissa.
- **Campioni** (09c): con la regola i cinque campioni dovrebbero avere lo stesso metodo; se differiscono, `methods_differ` abbassa l'affidabilità (09d) e `method_by_profile` è rosso sul campione scelto solo se è lui a deviare.
- **ENAV.MI paga più dell'utile netto** (131,4 %): con `coverKind: "eps"` il sentiero è rosso, con `"fcf"` può essere verde. È il caso per cui esistono i due tipi di copertura, e la run di confronto lo guarda.
- **Dataset salvati**: `operating` per difetto anche per una banca già in archivio. L'anteprima mostra il profilo a ogni riuso: l'utente lo corregge lì. La produzione non ha dati reali (D-98).
- **Chiave API**: senza `ANTHROPIC_API_KEY` il decisore rende `operating` senza lanciare; gli e2e (chiavi vuote) non cambiano.

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit regola | distribuzione: DPS 0,50 / EPS 1,00, 0,60 / 1,00, 0,70 / 1,00 → 0,60 | media su tutti gli esercizi |
| Unit regola | senza EPS: DPS 0,30 × 500 azioni / utile 100 → 1,50; senza azioni nella riga usa `sharesFallback`; senza nulla → `null`; DPS 0 → 0 | ordine dei ripieghi invertito |
| Unit regola | regolato a 0,60 → primario EV/EBITDA, controllo DDM; a 0,49 → controllo DCF; a 0,50 esatto → DDM | `>` al posto di `>=` |
| Unit regola | `recomputeDdm([1,00; 1,05; 1,10], 2, 8)` → 0,9259 + 0,9002 + 0,8732 + 14,8446 = 17,54 | esponente del valore finale a 2 |
| Unit regola | `impliedReturnPp(0,54; 10; 2)` → 7,4 | crescita non sommata |
| Unit decisore | client finto: tool con `profile: "regulated"` → deciso; profilo fuori lista, nessun tool, errore di rete → `operating`, `decided: false`, nessuna eccezione | `throw` nel `catch` |
| Unit decisore | la richiesta ha `tool_choice` sul tool e nessun `thinking` | `thinking` aggiunto |
| Schema | dataset senza `profile` → `operating`; `profile: "bank"` → errore di parse | default tolto |
| Gate | finanziario: metodo P/B e controllo P/E → verde; controllo DDM sotto soglia → rosso; «EV/RAB» non vale per «EV/EBITDA»; lente → non calcolabile | `among` con `includes` |
| Gate | sentiero: ribassista 0,50 con copertura 0,40 → rosso con l'anno; tutti dentro → verde; senza `cover` → non calcolabile; non pagatore → verde | controllo sul solo base |
| Gate | rendimento implicito 7,4 contro costo 8,4 e base 12 sopra il prezzo 10 → rosso (segni opposti, scarto 1,0); scarto 0,3 → verde; sotto soglia → non calcolabile; valute diverse → non calcolabile | segni uguali letti come rosso |
| Gate | DDM di controllo dichiarato 17,50 contro 17,54 rifatto → verde; 19,00 → rosso | tolleranza al 20 % |
| Rotte | ricerca, parte `statements`: il record ha `profile`; `PATCH /api/datasets/[id]` cambia il profilo del proprio dataset, 404 su uno altrui con riga invariata; valore fuori lista → 400 | controllo di proprietà tolto |
| Contratto prompt | Step 1 con la tabella; il messaggio utente contiene `METHOD RULE` e il profilo del dataset; il prompt di una lente non contiene `METHOD RULE` | — |
| Golden | (1)–(6) rigenerati; (9) nuovo | — |
| Componenti | anteprima con il `select`; card dei dividendi con la riga del rendimento implicito e senza quando la valuta non combacia | — |
| e2e | l'anteprima di `FNCT.MI` mostra «regolato»; la pagina dell'analisi mostra i 24 controlli | — |

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; schermate rigenerate | verde |
| B | seed nuovo: il dataset regolato e la sua analisi | letti dal DB |
| C | script (headed): anteprima col profilo; cambio a «finanziario» → il DB ha `meta.profile: "financial"` e la regola mostrata cambia; la card dei dividendi con rendimento implicito; i tre controlli nuovi coi dettagli del seed | come dichiarato |
| D | sotto la UI: col server finto, la parte `statements` chiama prima il decisore (modello Haiku nella richiesta ricevuta) e poi la ricerca; con il decisore che risponde male il dataset ha `operating` e l'avviso `profile_undecided` | come dichiarato |
| E | `PATCH` sul dataset di un altro utente → 404, riga invariata; la stessa chiamata sul proprio → 200 (la coppia) | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: l'anteprima di ENAV.MI col profilo; la pagina col metodo, il controllo e la card dei dividendi; CE.MI col controllo P/E; phone | — |
| G | ripristino | — |

**La run di confronto (regola 17), in due parti.**

1. **Il decisore sui cinque ticker** (cinque chiamate Haiku, meno di 0,01 $): atteso CE.MI e G.MI `financial`, ENAV.MI `regulated`, RACE.MI `operating`, ZEST.MI `holding`. Un errore su cinque si scrive e si corregge nel prompt del decisore prima di proseguire.
2. **Due analisi reali**, ENAV.MI e CE.MI (dataset di `<TICKER>-run1.json` importato col profilo messo dal decisore; cinque campioni; senza lenti; ticker e OK dell'owner). Costo stimato **4,0–5,6 $**. Export in `<TICKER>-09f.json`; gli script nella cartella del giro.

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Metodo primario di ENAV.MI | EV/EBITDA ×4, DCF ×1 | EV/EBITDA in 5 campioni su 5 |
| Metodo di controllo di ENAV.MI | DDM ×4, EV/EBITDA ×1 | DDM in 5 su 5 (distribuzione 131 %) |
| Metodo di controllo di CE.MI | P/E ×2, DDM ×3 | P/E in 5 su 5 (distribuzione 36,5 %) |
| Gate `cross_check` rosso su CE.MI | 3 su 5, le tre run col DDM | 0 campioni su 5 |
| `method_by_profile` | non esiste | verde sui due campioni scelti |
| Rendimento implicito nel report | 0 run su 20 | calcolato dal codice su ENAV.MI; «non calcolabile» su CE.MI (sotto soglia) |
| Sentiero legato all'utile dello scenario | 8 su 20 | `cover` dichiarato in 10 campioni su 10; `dividend_payable` calcolato. Su ENAV.MI si annota il tipo di copertura scelto e l'esito |
| Dispersione dei cinque campioni di ENAV.MI | 9,6 % su cinque run (due metodi) | non sopra il 9,6 %: un solo metodo |

Una cifra che non si muove come dichiarato è un rilievo da scrivere, non una run da rifare.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile nuova (la chiave Anthropic c'è già). Ogni ricerca costa una chiamata Haiku in più. I dataset in archivio si leggono `operating` finché l'utente non li corregge nell'anteprima.

## 9. Documentazione

- `doc/guide/valutazione.md`: § 1 (il metodo per profilo: la tabella di quattro righe e la soglia), § 5 (il profilo nel dataset, il decisore), § 5.1 (i tre gate, il ramo DDM di `cross_check_basis`: 21 → 24), § 5.4 (rendimento implicito, copertura), § 6 (chi gira su Haiku 5.5). Saldo righe ≤ +8, togliendo l'elenco per settore.
- `AGENTS.md § AI Integration`: il decisore a tool forzato (il primo del repo) e che non segue il modello dell'utente; `§ API Route Pattern`: `PATCH /api/datasets/[id]`. Saldo zero.
- `CLAUDE.md`: «Last Updated»; Tech Stack (Haiku 5.5 per il decisore); la riga dei controlli (24); «Not yet present»: l'EV/RAB come primario dei regolati (erede 09g).
- `SETUP.md` se elenca i modelli usati.
- Indice: stato, T di § 3 (T-97 corretta), C-33 «in codice dal …» con le firme di `payoutRatio` e `requiredMethods` aggiornate; D-120 segnata ribaltata in parte.

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Le righe del dataset per banche e assicurazioni, il P/TBV giustificato, il capitale in eccesso | 09g |
| La RAB nel dataset e l'EV/RAB come primario dei regolati | 09g |
| I gate che per un profilo non hanno senso (non mostrati) | 09g (`GATES_BY_PROFILE`) |
| Un DDM primario | nessuno: D-181 lo esclude per regola |
| La storia dei dividendi di Borsa Italiana per ISIN | `CLAUDE.md § Not yet present` (spec 06) |
| Il rendimento sul costo nel segnale d'uscita | `CLAUDE.md § Next Priorities`, voce 2 |
| Un selettore del modello per il decisore | nessuno: è una costante |

## 11. Prompt per implementarla

> Modello: Claude Opus 5.5, effort `medium` (contratto condiviso C-33, un modello nuovo a tool forzato, prompt e gate; ogni criterio è chiuso da un test o dalla run di confronto). Taglia: L. Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09f-metodo-per-profilo-dividendi.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-120, D-181,
  D-182, T-95…T-98, C-29, C-33 e le regole 8, 9, 13, 16 e 17 di § 7; del documento
  doc/evoluzioni/09-revisione-del-modello.md i paragrafi 2.3 e 2.4
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 1, § 5,
  § 5.1, § 5.2, § 5.4, § 6) e doc/guide/collaudo.md (§ 6)
- Tocca la UI (il profilo nell'anteprima, una riga nella card dei dividendi, tre controlli):
  leggi DESIGN.md e PRODUCT.md prima di disegnare
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue
- Carica la skill claude-api prima di scrivere la chiamata del decisore (tool forzato su
  Haiku 5.5): la forma della richiesta si verifica lì, non a memoria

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
il branch di sessione da lì (feature/method-by-profile da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): costOfCapital e parseUpdateFacts (09b),
pickMedianSample (09c), groundingMetaSchema, mergeDatasets, research-to-dataset,
ResearchPartRecord, sanitizeDividends, checkDividendCoverage, checkCrossCheckBridge,
buildValuationUserPrompt, METHOD_LIST, DividendOutlook.

Ordine: (1) baseline e schermate; (2) method-rule coi test e le mutazioni, una alla volta;
(3) il profilo nello schema e nei tipi; (4) il decisore col client finto, poi le due rotte che
lo chiamano e il PATCH; (5) prompt e golden (1)-(6) più il caso (9): il diff lo leggi a mano
e me lo riassumi; (6) sanificatore e gate; (7) anteprima, card dei dividendi, card dei
controlli; (8) seed ed e2e; (9) collaudo § 7 una fase per messaggio; la run di confronto:
prima il decisore sui cinque ticker, poi mi chiedi l'OK per ENAV.MI e per CE.MI; gli script
stanno nella cartella del giro, mai nel repo; (10) npm run ci:local; (11) documenti di § 9
misurati (valutazione.md sotto 400 righe); (12) SESSION_NOTES nelle destinazioni, riassunto
del diff e delle cifre contro le attese, poi il mio OK per il commit
"feat: method by company profile, DDM cross-check, payable dividends".
Mai la produzione.
```
