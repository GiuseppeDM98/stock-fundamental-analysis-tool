# 09f — Il metodo per profilo; il DDM di controllo sopra soglia; rendimento implicito e sentiero pagabile

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.3, § 2.4, proposta 6); riletta in modo adversariale il 2026-11-29: 43 rilievi, 20 decisioni (D-190, D-197, D-199, D-206, D-207, D-208, D-209, T-99, T-100, T-115, T-118, T-137…T-145).
> **Branch**: `feature/method-by-profile` da `develop`. **Dipende da**: 09b (`costOfCapital`, `leverBasis`, i fatti della nota web, `contract`, `readSavedResult`, `scripts/comparison-run.ts`), 09c (i campioni, `run`), 09d1 (`intrinsic`), 09d2 (`ARITHMETIC_GATES`), 09e (`opts.isLens`, `LENS_UNDECLARED_GATES`). **La leggono**: 09g (il profilo finanziario, le righe per profilo, le lenti sul profilo finanziario), 07b, 08b.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-120 (ribaltata solo su «dopo tutta la serie»), D-181, D-182, D-190, D-197, D-199, D-206…D-209; scelte T-95…T-98, T-99, T-100, T-101, T-115, T-118, T-137…T-145; contratto C-33 (e C-26, C-29, C-30, C-31, C-32, che qui cambiano); regole § 7: 1, 8, 9, 13, 14, 16, 17.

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

Nel codice il metodo è scelto dal modello su un elenco per **settore** (`lib/ai/deep-value-prompts.ts:342-350`: «**DCF**: Technology, Healthcare… **DDM**: Utilities… **P/B**: Banks, Insurance…»); il messaggio utente dice «Then choose the appropriate valuation method» (riga 454); il controllo di rigore 17 dice «Pick the method the asset's own economics suggest» (riga 80) e la riga `crossCheck` del JSON «a SECOND method, structurally different from the primary one» (riga 163), senza regola. Il dataset non dice che tipo di società è: `GroundingMeta` (`types/grounding.ts:122-127`) ha valuta, unità, periodo e chiusura.

## 2. Obiettivo e criteri di accettazione

Il dataset porta il profilo della società; il codice ne ricava la coppia di metodi e la scrive nel prompt; un gate verifica che sia stata usata. Sopra la soglia di distribuzione il controllo è un DDM che il codice rifà; il codice calcola il rendimento implicito e verifica che il sentiero di ogni scenario sia pagabile.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `meta.profile`, `meta.profileSource`, `meta.profileReason` nel dataset, con default; i dataset salvati si leggono senza migrazione | `grounding-schema.test.ts` |
| 2 | `decideProfile` (Haiku 5.5, tool forzato, tetto di 10 s) nella parte `statements` della ricerca e alla prima estrazione di un paste; un errore dà `operating` non deciso | `__tests__/profile-decider.test.ts`, test delle due rotte |
| 3 | L'anteprima del dataset mostra il profilo e lo lascia correggere, sempre (D-197) | `grounding-preview.test.tsx`, test della rotta `PATCH` |
| 4 | `payoutRatio`, `requiredMethods`, `recomputeDdm`, `impliedReturn`, `formatMethodRuleForPrompt` in `lib/grounding/method-rule.ts`, puri | `__tests__/method-rule.test.ts` |
| 5 | La valutazione riceve `METHOD RULE` e non sceglie più il metodo; il report la riceve e la spiega (D-207) | contratto dei prompt; golden (1), (2), (8) rigenerati, (9) aggiunto |
| 6 | La valutazione salva `run.profile` e `contract: 3`; gate e badge di un'analisi salvata leggono quello, mai il profilo corrente del dataset (D-197) | `deep-value-phases.test.ts`, `grounding-postcheck.test.ts` |
| 7 | Gate `method_by_profile`, `implied_return`, `dividend_payable`; `cross_check_basis` rifà un DDM di controllo | `grounding-postcheck.test.ts` |
| 8 | La card dei dividendi mostra rendimento implicito (solo sopra soglia, D-206) e copertura; i tre gate nella card dei controlli; il profilo fra i badge | test dei componenti; e2e |
| 9 | **Run di confronto** (§ 7): il decisore classifica i cinque ticker; su ENAV.MI e CE.MI stesso metodo primario e stesso controllo nei cinque campioni | `misure-09f.md` e gli export nella cartella del giro |

## 3. Decisioni

Già prese: D-181, D-182, T-95 (il profilo nel dataset, scelto dal decisore, correggibile), T-96 (le coppie), T-97 (soglia su tre esercizi), T-98 (`implied_return` a due segni). Dalla lettura adversariale del 2026-11-29:

- **D-190**: `dividend_payable` è un conto rifatto: fallito è **rosso** (`SEVERE_FAIL_GATES`) e conta nell'affidabilità (`ARITHMETIC_GATES`). `method_by_profile` e `implied_return` falliti sono ambra e non contano.
- **D-197**: il profilo di un dataset si può sempre correggere. La valutazione salva il profilo che ha usato (`run.profile`); gate e badge di un'analisi salvata leggono quello. La correzione vale per le analisi lanciate dopo.
- **D-199**: in questa spec le lenti scelgono il loro metodo su ogni profilo (`method_by_profile` «non calcolabile»). Sul profilo finanziario le vincola la 09g, col blocco del profilo.
- **D-206**: la card dei dividendi mostra il rendimento implicito solo sopra la soglia di distribuzione, dove il gate si calcola.
- **D-207**: il report riceve `METHOD RULE` e la sezione sul metodo dice profilo e coppia; il golden (8) si rigenera qui.
- **D-208** (modifica T-96): per una holding i primari ammessi sono NAV o SOTP.
- **D-209** (precisa D-181, T-97): la soglia è «almeno il 50 %» (`>=`).
- **T-99**: il server scrive `contract: 3` (`VALUATION_CONTRACT`). Sotto 3 una dichiarazione mancante dei gate nuovi è «non calcolabile · saved before this check»; da 3 è fallita.
- **T-100**: `opts` di `checkValuationBridges` guadagna `profile`: `{ isLens?: boolean; profile?: ValuationProfile | null }`.
- **T-115**: `implied_return` è rosso anche quando `longTermGrowth` supera `assumptions.terminalGrowth`: il limite non resta una frase del prompt.
- **T-137**: nel tipo `GroundingMeta` i tre campi del profilo sono opzionali; dopo il parse ci sono sempre (default dello schema). Un solo lettore, `datasetProfile(extract)`. Le fixture scritte a mano non cambiano.
- **T-138**: «profilo non deciso» è uno stato del meta (`profileSource: "default"`), non un avviso: `DATASET_WARNING_CODES` resta di dieci codici e C-9 non cambia. Un dataset salvato prima si legge «non deciso», e l'anteprima chiede la conferma a ogni riuso.
- **T-139**: nella distribuzione un esercizio con dividendo e senza utile, utile per azione o flusso positivi **si salta**; `METHOD RULE` e il gate dicono su quanti esercizi è la media («on 2 of 3 fiscal years»). `payoutRatio` rende `{ ratio, years } | null`. È il conto di `revisione3.mjs`, che dà le cinque cifre di § 1.
- **T-140**: i gate non leggono mai il profilo corrente del dataset: solo `opts.profile`. Senza (un'analisi sotto il contratto 3) `method_by_profile` e `implied_return` sono «non calcolabile · saved before this check».
- **T-141**: il metodo dichiarato si confronta con la regola per **famiglia** (`methodFamily`, che `method_distinct` usa già): «EV / EBITDA» vale EV/EBITDA, «Peer P/E» non vale P/E.
- **T-142**: il seed e2e resta sotto la soglia e rispetta la regola (regolato, controllo DCF): il ramo DDM e la riga del rendimento implicito li provano i test unitari e di componente.
- **T-143**: l'anteprima mostra il profilo, non la coppia di metodi: la coppia dipende dalle azioni dei fatti della nota web, che l'anteprima non ha.
- **T-144**: il decisore ha un tetto di 10 s e nessun nuovo tentativo: oltre, il profilo è `operating` non deciso. Nessuna leva sui 240 s.
- **T-145**: un DDM di controllo che il codice non può rifare su una run del contratto 3 è `cross_check_basis` rosso, e conta nell'affidabilità come ogni altro `cross_check_basis` rosso.
- **Distribuzione**: per ogni esercizio, nell'ordine: dividendo su utile per azione; se manca, dividendo × azioni su utile netto; se manca anche l'utile, su flusso di cassa libero. Le azioni sono quelle della riga o, se mancano, quelle dei fatti della nota web (`facts.sharesOutstanding.value`, nella stessa unità delle azioni del dataset: 09b). Sui dataset del giro: CE.MI 36,5 %, G.MI 57,1 %, ENAV.MI 131,4 %, RACE.MI 37,0 %, ZEST.MI 0 %.
- **Regolato senza RAB**: finché il dataset non ha la RAB (09g) il primario è EV/EBITDA sulla propria storia.
- **Il metodo della regola è obbligato**; se non è applicabile (patrimonio negativo) il modello usa il più vicino e lo dice: il gate è fallito e la pagina mostra perché. Nessuna eccezione silenziosa.
- **Convenzione del DDM di controllo**: tre anni espliciti (il sentiero base), poi Gordon alla crescita di lungo periodo dichiarata, sconto a fine anno al costo del capitale proprio dichiarato.

## 4. La soluzione

File toccati: circa 33 di codice e 13 di test (elenco nei paragrafi). Una sessione.

### 4.1 Il profilo nel dataset

`types/grounding.ts`, accanto a `GroundingMeta` che li usa:

```ts
export const VALUATION_PROFILES = ["operating", "financial", "regulated", "holding"] as const;
export type ValuationProfile = (typeof VALUATION_PROFILES)[number];
/** Who set the profile: the classifier, the user in the preview, or nobody (the default). */
export type ProfileSource = "decider" | "user" | "default";

export type GroundingMeta = {
  // …the four fields of today
  profile?: ValuationProfile;          // absent only in a hand-built object; a parsed dataset has it
  profileSource?: ProfileSource;
  profileReason?: string | null;       // the classifier's one sentence, null once the user chose
};
```

`lib/grounding/schema.ts`, `groundingMetaSchema`: `profile: z.enum(VALUATION_PROFILES).default("operating")`, `profileSource: z.enum(["decider", "user", "default"]).default("default")`, `profileReason: z.string().max(200).nullable().default(null)`. Un dataset salvato prima si legge `operating` · `default` (T-138).

`lib/grounding/method-rule.ts`: `datasetProfile(extract: GroundedFinancials | null): ValuationProfile` rende `extract?.meta.profile ?? "operating"`. È il solo lettore di `meta.profile` fuori dall'anteprima.

`lib/datasets/merge-sources.ts` (righe 301-306): il meta del dataset unito tiene i tre campi del primario, in tutti e due i rami. `lib/grounding/merge.ts` e `lib/ai/research-to-dataset.ts` non cambiano: i tre campi li scrive chi chiama il decisore (§ 4.2).

### 4.2 Il decisore — `lib/ai/profile-decider.ts` (server-only)

```ts
import "server-only";
import { anthropicClient } from "@/lib/ai/client";
import { VALUATION_PROFILES, type ProfileSource, type ValuationProfile } from "@/types/grounding";

export const PROFILE_DECIDER_MODEL = "claude-haiku-5-5";
const PROFILE_DECIDER_TIMEOUT_MS = 10_000;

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

/** The three meta fields a dataset stores about its profile. */
export type ProfileFields = { profile: ValuationProfile; profileSource: ProfileSource; profileReason: string | null };
const UNDECIDED: ProfileFields = { profile: "operating", profileSource: "default", profileReason: null };

/** One forced tool call, capped at ten seconds and never retried. Any failure (no key, an API
 *  error, a timeout, an answer outside the list) is the undecided default: the preview then
 *  asks the user to confirm the profile. Never throws. */
export async function decideProfile(input: { ticker: string; companyName: string }): Promise<ProfileFields> {
  try {
    const message = await anthropicClient().messages.create(
      {
        model: PROFILE_DECIDER_MODEL,
        max_tokens: 200,
        system: SYSTEM,
        tools: [TOOL],
        tool_choice: { type: "tool", name: TOOL.name },
        messages: [{ role: "user", content: `${input.companyName} (${input.ticker})` }],
      },
      { timeout: PROFILE_DECIDER_TIMEOUT_MS, maxRetries: 0 }
    );
    const call = message.content.find((b) => b.type === "tool_use");
    const raw = call && call.type === "tool_use" ? (call.input as { profile?: unknown; reason?: unknown }) : null;
    const profile = VALUATION_PROFILES.find((p) => p === raw?.profile);
    if (!profile) return UNDECIDED;
    return { profile, profileSource: "decider", profileReason: typeof raw?.reason === "string" ? raw.reason.slice(0, 200) : null };
  } catch (err) {
    console.warn("[profile-decider]", input.ticker, err);
    return UNDECIDED;
  }
}
```

`lib/ai/client.ts` esporta `anthropicClient(): Anthropic`, il singleton di oggi (`_anthropicClient ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })`); `getAiClient` lo usa per i modelli Anthropic. Il decisore non segue il modello dell'utente: gira su Claude anche quando la run è su DeepSeek. La richiesta non manda il campo `thinking`: su Haiku 5.5 il tool forzato è ammesso e una chiamata forzata non pensa (documentazione dell'API, letta il 2026-11-29; su Opus 5.5 e Sonnet 5.5 il tool forzato è rifiutato, ed è una ragione in più per il modello fisso). Il modello non entra in `AI_MODEL_CATALOG`: non è selezionabile.

Chi lo chiama e dove resta l'esito:

- **Ricerca** (`app/api/ai/research/route.ts`, `runPart` sulla parte `statements`): prima della chiamata di ricerca, `decideProfile({ ticker: run.ticker, companyName: run.companyName })`. I tre campi stanno nel record della parte: in `lib/ai/research-parts.ts` `Done<T>` guadagna `profile?: ValuationProfile; profileSource?: ProfileSource; profileReason?: string | null`, scritti solo dalla parte `statements`; `parseRecord` (`lib/datasets/research-run-store.ts:43-68`) li rilegge (un valore fuori lista è scartato, non invalida il record). `combineResearchParts` mette nel meta `{ ...a.extract.meta, profile: statements.profile ?? "operating", profileSource: statements.profileSource ?? "default", profileReason: statements.profileReason ?? null }`. Una parte `statements` rifatta dopo un taglio rifà il decisore.
- **Paste** (`app/api/ai/grounding/extract/route.ts`): il corpo guadagna `profile: z.object({ profile: z.enum(VALUATION_PROFILES), profileSource: z.enum(["decider", "user", "default"]), profileReason: z.string().max(200).nullable() }).optional()`. Senza quel campo (la prima estrazione) la rotta chiama `decideProfile({ ticker, companyName: quote?.shortName ?? ticker })` accanto alla lettura della quotazione (righe 264-273); con quel campo (il Riprova di un blocco: il client manda i tre campi dell'estratto che tiene) li copia e non chiama il decisore. In tutti e due i casi li scrive nel meta dell'estratto che risponde.
- **Correzione**: `PATCH /api/datasets/[id]` con `{ profile }` (Zod sull'elenco chiuso → 400; un dataset altrui o inesistente → 404, riga invariata). `lib/datasets/store.ts`: `setDatasetProfile(userId, id, profile): Promise<boolean>` legge la riga propria, riscrive `dataJson.meta` con `profile`, `profileSource: "user"`, `profileReason: null` (`updateMany` su `{ id, userId }`) e rende `false` se nessuna riga è toccata. La rotta risponde `{ profile }`. `lib/dataset-client.ts`: `setDatasetProfile(id, profile): Promise<void>`.
- **Anteprima** (`components/report/grounding-preview.tsx`, montata da `components/dataset-section.tsx`): sotto la riga della copertura, «Profilo» con un `select` dei quattro valori e, accanto, la frase del decisore (`profileReason`), oppure «scelto da te» (`profileSource: "user"`), oppure, in ambra, «Non deciso: conferma il profilo prima di lanciare» (`profileSource: "default"`). `GroundingPreview` guadagna `onProfileChange?: (profile: ValuationProfile) => void`; senza la prop il profilo è testo. `DatasetSection`: se il dataset ha un id chiama `setDatasetProfile` e aggiorna il meta che tiene; se è un paste non ancora salvato cambia il meta dell'estratto locale (`profileSource: "user"`, `profileReason: null`), che viaggia in `payload.extract.meta` di `POST /api/datasets` (lo schema del corpo è già `groundingMetaSchema`). Finché il `PATCH` è in corso il lancio è disabilitato (`busy`). Su telefono il `select` va a tutta larghezza sotto l'etichetta. L'anteprima non si stampa.

Chiavi i18n (T-118): `datasetProfileLabel` (Profile / Profilo), `profileOperating` (Operating company / Società operativa), `profileFinancial` (Bank or insurer / Banca o assicurazione), `profileRegulated` (Regulated / Regolata), `profileHolding` (Holding / Holding), `datasetProfileUserChosen` (chosen by you / scelto da te), `datasetProfileConfirm` (Not decided: confirm the profile before running. / Non deciso: conferma il profilo prima di lanciare.).

### 4.3 La regola — `lib/grounding/method-rule.ts` (puro)

```ts
import type { GroundedFinancials, ValuationProfile } from "@/types/grounding";

export const DDM_CROSS_CHECK_MIN_PAYOUT = 0.5;
const PAYOUT_YEARS = 3;

export const METHODS_BY_PROFILE: Record<ValuationProfile, { primary: string[]; crossCheck: string[] }> = {
  operating: { primary: ["DCF"], crossCheck: ["EV/EBITDA"] },
  financial: { primary: ["P/B"], crossCheck: ["P/E"] },
  regulated: { primary: ["EV/EBITDA"], crossCheck: ["DCF"] }, // no asset base in the dataset yet
  holding: { primary: ["NAV", "SOTP"], crossCheck: ["P/B"] },
};

export function datasetProfile(extract: GroundedFinancials | null): ValuationProfile {
  return extract?.meta.profile ?? "operating";
}

/** Dividends over earnings, averaged on the years among the last three rows that allow the
 *  ratio. Per year: DPS / EPS; without EPS, DPS × shares / net income; without earnings, on
 *  free cash flow. A year without DPS, or with no positive EPS, net income or free cash flow,
 *  is skipped, and `years` says how many were used. Shares are the row's, else
 *  `sharesFallback` (the web update's fact, in the dataset's share unit). null when no year
 *  allows it; ratio 0 for a company that paid nothing. */
export function payoutRatio(dataset: GroundedFinancials, sharesFallback: number | null = null): { ratio: number; years: number } | null {
  const ratios: number[] = [];
  for (const f of dataset.financials.slice(-PAYOUT_YEARS)) {
    const dps = f.dividendsPerShare;
    if (dps == null) continue;
    const shares = f.sharesDiluted ?? sharesFallback;
    if (f.eps != null && f.eps > 0) ratios.push(dps / f.eps);
    else if (shares && f.netIncome != null && f.netIncome > 0) ratios.push((dps * shares) / f.netIncome);
    else if (shares && f.freeCashFlow != null && f.freeCashFlow > 0) ratios.push((dps * shares) / f.freeCashFlow);
  }
  return ratios.length ? { ratio: ratios.reduce((a, b) => a + b, 0) / ratios.length, years: ratios.length } : null;
}

export type RequiredMethods = { profile: ValuationProfile; primary: string[]; crossCheck: string[]; payout: { ratio: number; years: number } | null };

/** The pair of methods the valuation must use: the profile's own, with the DDM as the
 *  cross-check whenever the company distributes at least half of what it earns. `profile` is
 *  the one the run uses: the dataset's at valuation time, the saved run's afterwards. */
export function requiredMethods(dataset: GroundedFinancials, profile: ValuationProfile, sharesFallback: number | null = null): RequiredMethods {
  const payout = payoutRatio(dataset, sharesFallback);
  const base = METHODS_BY_PROFILE[profile];
  const crossCheck = payout != null && payout.ratio >= DDM_CROSS_CHECK_MIN_PAYOUT ? ["DDM"] : base.crossCheck;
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

export type ImpliedReturn = { impliedPp: number; yieldPp: number; growthPp: number; costOfEquityPp: number };

/** What the price implies: next year's base dividend over the price, plus its long-term
 *  growth. null under the payout threshold, without the declared growth or cost of equity,
 *  or without a positive price. The gate and the dividend card read this one function. */
export function impliedReturn(
  required: RequiredMethods | null,
  dividends: { path: { base: number }[]; longTermGrowth?: number } | null | undefined,
  costOfEquityPp: number | null | undefined,
  price: number | null
): ImpliedReturn | null {
  if (!required?.payout || required.payout.ratio < DDM_CROSS_CHECK_MIN_PAYOUT) return null;
  if (!dividends?.path.length || dividends.longTermGrowth == null || costOfEquityPp == null || !price || price <= 0) return null;
  const yieldPp = (dividends.path[0].base / price) * 100;
  return { impliedPp: yieldPp + dividends.longTermGrowth, yieldPp, growthPp: dividends.longTermGrowth, costOfEquityPp };
}

const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;

/** The METHOD RULE block of the valuation and report messages. */
export function formatMethodRuleForPrompt(r: RequiredMethods): string {
  const payout = r.payout
    ? r.payout.ratio >= DDM_CROSS_CHECK_MIN_PAYOUT
      ? `the company paid out ${pct(r.payout.ratio)} of its earnings on average, on ${r.payout.years} of the last 3 fiscal years (the threshold is 50%)`
      : `payout ${pct(r.payout.ratio)} on ${r.payout.years} of the last 3 fiscal years, under the 50% threshold`
    : "payout not computable from the dataset";
  return `METHOD RULE (computed by the tool from the dataset)\n- Profile: ${r.profile}\n- Primary method: ${r.primary.join(" or ")}\n- Cross-check: ${r.crossCheck.join(" or ")} — ${payout}`;
}
```

### 4.4 I prompt, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

Sulla forma che 09b, 09d1 e 09e lasciano.

**(a) Valutazione, Step 1**, per intero (sostituisce l'elenco per settore, righe 342-350):

````text
## Step 1 — The method is set by the company's profile
The user message carries METHOD RULE: the company's valuation profile and the two methods you must use — the primary one, which gives the bull/base/bear values, and the cross-check. The rule is computed by the tool from the dataset; you do not choose the methods.

| Profile | Primary method | Cross-check |
|---|---|---|
| operating | DCF on the flows you declare in "dcf" | EV/EBITDA on the company's own history (leverBasis is for the primary method only) |
| financial | P/B, justified: (ROE − g) / (cost of equity − g), leverBasis.kind "formula" | P/E on the company's own history |
| regulated | EV/EBITDA on the company's own history | DCF on declared flows |
| holding | NAV or SOTP: the sum of the assets or stakes, each at its own value | P/B on the company's own history |

Whatever the profile, when the company has paid out at least half of its earnings over the last three years, the cross-check is a DDM: METHOD RULE says so, with the payout it measured.
Still identify the sector in "sector": it describes the company, it no longer selects the method.
If the method the rule asks for cannot be applied to this company, use the nearest one, say why in your rationale, and expect the method check to fail: an explained failure is right, a silent substitution is not.
````

**(b) Step 3**: la prima riga «Apply the chosen method with three scenario sets.» diventa «Apply the primary method METHOD RULE names with three scenario sets.». Le righe «**DDM**: 2-stage…» e «**P/B**: Fair value = Book Value per Share × target P/B multiple.» (381 e 383) diventano:

````text
**DDM (as the cross-check).** Three explicit years — your BASE dividend path — then Gordon growth at "dividends.longTermGrowth", each dividend discounted at the end of its year at costOfCapital.costOfEquity: value = Σ DPS_t / (1 + Ke)^t + [DPS_3 × (1 + g) / (Ke − g)] / (1 + Ke)^3. The code redoes this sum from your JSON.
**P/B (financial profile).** Fair value = book value per share × the justified multiple (ROE − g) / (Ke − g). The ROE is the return you expect the company to earn through the cycle, not last year's; say where it comes from in leverBasis.note.
````

**(c) Il paragrafo «Dividend path»** (riga 387), per intero:

````text
**Dividend path (mandatory when the company pays a dividend).** State the latest complete fiscal year's total ordinary DPS (interim + final, specials excluded) and the company's stated payout policy, then project the annual ORDINARY DPS for the next three fiscal years under each scenario, on the same basis. Each scenario's dividend must be payable by THAT scenario: beside every year give "cover", the earnings per share of that scenario and year — or its free cash flow per share when the company pays out of cash flow rather than earnings (say which in "coverKind"). A bear case that keeps the base case's dividend while its earnings fall is not a bear case. Give "longTermGrowth", the growth of the dividend after the third year, in percentage points: it cannot exceed assumptions.terminalGrowth, and the code checks it. Report it all in the JSON "dividends" field; emit "dividends": null for a non-payer.
````

**(d) JSON, `dividends`** (riga 411), per intero:

````text
  "dividends": null | { "policy": "<one sentence>", "lastDps": <total ordinary DPS of the latest complete fiscal year>, "longTermGrowth": <pp, growth of the dividend after the third year>, "coverKind": "eps" | "fcf", "path": [ { "year": <next FY end year>, "bull": <DPS>, "base": <DPS>, "bear": <DPS>, "cover": { "bull": <EPS or FCF per share of that scenario>, "base": <…>, "bear": <…> } }, { "year": <+1> ... }, { "year": <+2> ... } ] } — every "path" DPS is the annual ORDINARY DPS, on the same basis as lastDps (interim + final, specials excluded)
````

**(e) Messaggio utente della valutazione** (`buildValuationUserPrompt`, che guadagna `methodRuleText: string`): la frase «Then choose the appropriate valuation method and compute the fair values» diventa «Then apply the methods METHOD RULE names and compute the intrinsic values»; dopo `FIXED INPUTS` (09b), con una riga vuota sopra e sotto, il blocco di `formatMethodRuleForPrompt`:

````text
METHOD RULE (computed by the tool from the dataset)
- Profile: regulated
- Primary method: EV/EBITDA
- Cross-check: DDM — the company paid out 131% of its earnings on average, on 3 of the last 3 fiscal years (the threshold is 50%)
````

Sotto soglia la terza riga è «- Cross-check: DCF — payout 37% on 3 of the last 3 fiscal years, under the 50% threshold»; senza dato «- Cross-check: DCF — payout not computable from the dataset»; per una holding la seconda è «- Primary method: NAV or SOTP».

**(f) Controllo di rigore 17**, per intero:

````text
17. **Second method (mandatory).** Every valuation is cross-checked with the cross-check METHOD RULE names, and the delta reconciled explicitly. A section explaining WHY the primary method fits is not a cross-check: a cross-check produces a second number and reconciles it to the first.
````

**(g) La riga `crossCheck` del JSON.** `assumptionsCrossCheckJson({ methodRule }: { methodRule: boolean })`: con `true` (la valutazione) la riga `"method"` è `"method": "<the cross-check METHOD RULE names>"`; con `false` (le tre lenti, righe 710 e 727) resta quella di oggi. I prompt delle lenti non cambiano.

**(h) Report** (D-207). `reportSections`, sezione 3, per intero:

````text
## 3. Valuation Method — Why ${language === "Italiano" ? "questo metodo" : "this method"}?
State the company's valuation profile and the two methods METHOD RULE sets for it — the primary one and the cross-check — then explain in two or three sentences why that pair fits this company's economics. If FIXED VALUATION used another method, say which one and why.

### Cross-check (second method)
Present the cross-check METHOD RULE names — the second number of FIXED VALUATION, not an explanation of the primary method — and reconcile the delta against the primary base-case intrinsic value explicitly.
````

`buildReportUserPrompt` guadagna `methodRuleText: string` e lo mette, con una riga vuota sopra e sotto, fra la riga `--- END ---` e `formatGroundingForPrompt(grounding)`. Il prompt di continuazione non cambia.

### 4.5 La fase di valutazione, i tipi, il sanificatore

- `lib/ai/valuation-constants.ts`: `VALUATION_CONTRACT = 3`.
- Fase `valuation` (i passi della 09c): a inizio richiesta `const profile = datasetProfile(ctx.grounding.extract)` e `const required = requiredMethods(ctx.grounding.extract, profile, facts?.sharesOutstanding?.value ?? null)`; `methodRuleText = formatMethodRuleForPrompt(required)` va nel messaggio di ogni campione (uguale per tutti: il prefisso in cache non cambia). Al passo 8, `run = { samples, failedGates, profile }`, e `failedGates` viene da `checkValuationBridges(…, facts, { profile })`.
- Fase `report`: `methodRuleText` da `requiredMethods(extract, saved.run?.profile ?? datasetProfile(extract), facts?.sharesOutstanding?.value ?? null)`, con `saved = readSavedResult(claimed.resultJson)`: la regola del report è quella della valutazione, anche se il profilo del dataset è stato corretto fra le due richieste.
- `components/report/types.ts`: `RunFacts.profile?: ValuationProfile`; `DividendPath.longTermGrowth?: number`, `DividendPath.coverKind?: "eps" | "fcf"`, `DividendPathYear.cover?: { bull: number; base: number; bear: number }`.
- `lib/report/parse-deep-value-json.ts`: `sanitizeDividends` tiene `longTermGrowth` se è un numero finito, `coverKind` se è nell'elenco, e il `cover` di un anno se ha tre numeri finiti, **anche negativi** (un ribassista in perdita è legittimo); un `cover` malformato è tolto da quell'anno e il sentiero resta. Nessuna riparazione. `readSavedResult` rilegge `run.profile` (un valore fuori elenco è scartato).

### 4.6 I gate (`lib/grounding/postcheck.ts`)

`GateCode` + `"method_by_profile" | "implied_return" | "dividend_payable"`, in coda ai quattro della 09b, prima di `kill_price`: i codici diventano 24; `checkValuationBridges` ne rende 22 su un report (la pagina ne mostra 23 con `sections_present`), 22 su una lente e 23 sullo Scettico.

`checkValuationBridges(rawResult, mosPercent, price, quoteCurrency, extract, facts?, opts?: { isLens?: boolean; profile?: ValuationProfile | null })`. Dentro: `const required = extract && opts?.profile ? requiredMethods(extract, opts.profile, facts?.sharesOutstanding?.value ?? null) : null`, passato a `buildGates`. `contract` come nella 09b.

```ts
const PAYABLE_TOLERANCE = 0.01;
const IMPLIED_RETURN_GAP_PP = 0.5;
const DDM_TOLERANCE = 0.02;
const NEW_IN_CONTRACT_3 = 3;
const SAVED_BEFORE = "saved before this check";
const LENS_NO_DIVIDENDS = "a lens declares no dividend path";

const inFamilies = (method: string, allowed: string[]) => {
  const family = methodFamily(method);
  return family !== null && allowed.some((a) => methodFamily(a) === family);
};

function checkMethodByProfile(result: ParsedAnalystResult, required: RequiredMethods | null, contract: number, isLens: boolean): Gate {
  const code = "method_by_profile" as const;
  if (isLens) return { code, status: "unavailable", detail: "a lens chooses its own method" };
  if (contract < NEW_IN_CONTRACT_3) return { code, status: "unavailable", detail: SAVED_BEFORE };
  if (!required) return unavailableNoDataset(code);
  const primaryOk = inFamilies(result.method, required.primary);
  const crossOk = result.crossCheck ? inFamilies(result.crossCheck.method, required.crossCheck) : false;
  const payout = required.payout ? `payout ${Math.round(required.payout.ratio * 100)}% on ${required.payout.years}y` : "payout n/a";
  const detail = `${required.profile} · ${payout} · primary ${result.method} (rule: ${required.primary.join(" or ")}) · cross-check ${result.crossCheck?.method ?? "none"} (rule: ${required.crossCheck.join(" or ")})`;
  return { code, status: primaryOk && crossOk ? "pass" : "fail", detail };
}

function checkDividendPayable(result: ParsedAnalystResult, contract: number, isLens: boolean): Gate {
  const code = "dividend_payable" as const;
  if (isLens) return { code, status: "unavailable", detail: LENS_NO_DIVIDENDS };
  if (result.dividends === null) return { code, status: "pass", detail: "no dividend" };
  const path = result.dividends?.path;
  if (!path) return { code, status: "unavailable", detail: "no dividend path" };
  if (path.some((y) => !y.cover)) {
    return contract < NEW_IN_CONTRACT_3 ? { code, status: "unavailable", detail: SAVED_BEFORE } : { code, status: "fail", detail: "no cover declared for the path" };
  }
  const kind = result.dividends!.coverKind ?? "cover";
  const short: string[] = [];
  for (const y of path) for (const s of ["bear", "base", "bull"] as const) {
    // A zero dividend is always payable; a loss covers nothing.
    if (y[s] > 0 && y[s] > Math.max(0, y.cover![s]) * (1 + PAYABLE_TOLERANCE)) short.push(`${s} ${y.year}: DPS ${y[s].toFixed(2)} > ${kind} ${y.cover![s].toFixed(2)}`);
  }
  return short.length
    ? { code, status: "fail", detail: short.slice(0, 3).join(" · ") + (short.length > 3 ? ` · +${short.length - 3}` : "") }
    : { code, status: "pass", detail: `every scenario's dividend is within its ${kind}` };
}

function checkImpliedReturn(result: ParsedAnalystResult, required: RequiredMethods | null, price: number, isPriceComparable: boolean, baseIntrinsic: number | null, contract: number, isLens: boolean): Gate {
  const code = "implied_return" as const;
  if (isLens) return { code, status: "unavailable", detail: LENS_NO_DIVIDENDS };
  if (contract < NEW_IN_CONTRACT_3) return { code, status: "unavailable", detail: SAVED_BEFORE };
  if (!required) return unavailableNoDataset(code);
  if (!required.payout || required.payout.ratio < DDM_CROSS_CHECK_MIN_PAYOUT) return { code, status: "unavailable", detail: "under the payout threshold" };
  if (!isPriceComparable) return { code, status: "unavailable", detail: CURRENCY_MISMATCH };
  const d = result.dividends;
  const ke = result.costOfCapital?.costOfEquity;
  if (!d || d.longTermGrowth == null || ke == null) return { code, status: "fail", detail: "dividend growth or cost of equity not declared" };
  const terminal = result.assumptions?.terminalGrowth;
  if (terminal != null && d.longTermGrowth > terminal) return { code, status: "fail", detail: `dividend growth ${d.longTermGrowth.toFixed(1)}% above terminal growth ${terminal.toFixed(1)}%` };
  const implied = impliedReturn(required, d, ke, price);
  if (!implied || baseIntrinsic == null) return { code, status: "unavailable", detail: "no price or base value" };
  const returnGap = implied.impliedPp - ke;      // > 0: the price pays more than the cost of equity
  const valueGap = baseIntrinsic - price;        // > 0: the valuation says the stock is cheap
  const opposite = Math.sign(returnGap) !== Math.sign(valueGap) && Math.abs(returnGap) > IMPLIED_RETURN_GAP_PP;
  const detail = `implied ${implied.impliedPp.toFixed(1)}% (yield ${implied.yieldPp.toFixed(1)}% + growth ${implied.growthPp.toFixed(1)}%) vs cost of equity ${ke.toFixed(1)}% · base ${baseIntrinsic.toFixed(2)} vs price ${price.toFixed(2)}`;
  return { code, status: opposite ? "fail" : "pass", detail };
}
```

- `baseIntrinsic` è `result.base.intrinsic ?? grossUpToIntrinsic(result.base.fairValue, mosPercent / 100)` (09d1). Una base uguale al prezzo (`Math.sign` 0) con uno scarto di rendimento sopra 0,5 è fallita: la valutazione dice «al giusto prezzo», il rendimento no. Uno scarto di esattamente 0,5 è verde.
- **`cross_check_basis`, ramo DDM**, prima dei controlli sul dataset e sul ponte EV/EBITDA, senza chiedere il dataset. Quando `methodFamily(result.crossCheck.method) === "ddm"`: su una lente è «non calcolabile · a lens declares no dividend path»; sotto il contratto 3 vale il comportamento di oggi; dal contratto 3, se mancano il sentiero base di tre anni, `longTermGrowth` o `costOfCapital.costOfEquity`, è fallito «DDM not recomputable: <che cosa manca>» (T-145); con `recomputeDdm` nullo è fallito «cost of equity ≤ growth»; altrimenti il valore dichiarato deve stare entro il 2 % da quello rifatto, e il dettaglio è «declared 17.50 vs recomputed 17.54».
- `dividend_coverage` resta com'è: guarda la storia; `dividend_payable` guarda gli scenari.
- `components/report/valuation-checks-card.tsx`: `SEVERE_FAIL_GATES` guadagna `dividend_payable` (D-190); `GATE_LABEL_KEY` le tre chiavi. `lib/report/reliability.ts` (09d2): `ARITHMETIC_GATES` guadagna `dividend_payable` (dieci codici). `components/analyst-panel.tsx`: `LENS_UNDECLARED_GATES` guadagna `dividend_payable`, `implied_return`, `method_by_profile`. `LENS_REPAIRABLE_GATES` (09e) non cambia.

**Chi chiama `checkValuationBridges` dopo questa spec** (le righe che non compaiono restano come nella 09e):

| Chiamante | Argomento nuovo | Effetto |
|---|---|---|
| fase `valuation` (server, 09c) | `{ profile }`, quello di inizio richiesta | `run.failedGates` conta i tre gate nuovi |
| `components/report/valuation-checks-card.tsx` (pagina salvata, pannello live a run finita) | `{ profile: result.run?.profile ?? null }` | i tre gate sulla card; senza `run.profile` «saved before this check» |
| `verify/route.ts`, `buildBaseGatesText` | `{ profile: saved.run?.profile ?? null }` | la lente legge i gate del report coi tre nuovi |
| `components/analyst-panel.tsx` (due chiamate), `verify/route.ts` terza richiesta | `{ isLens: true }`, invariato | i tre gate e il ramo DDM «non calcolabile», nascosti sulle card |

Etichette dei gate (EN / IT): `groundingGateMethodByProfile` «Methods set by the company's profile» / «Metodi fissati dal profilo della società»; `groundingGateImpliedReturn` «Implied return agrees with the valuation» / «Rendimento implicito coerente con la valutazione»; `groundingGateDividendPayable` «Each scenario can pay its dividend» / «Ogni scenario può pagare il suo dividendo».

### 4.7 Pagine

- **Card dei dividendi** (`components/report/dividend-outlook.tsx`): prop nuova `required: RequiredMethods | null`, che `components/analysis-detail-body.tsx` calcola da `requiredMethods(extract, result.run.profile, parseUpdateFacts(updateNotesMd)?.sharesOutstanding?.value ?? null)` quando ci sono estratto e `run.profile`, altrimenti `null`. Quando `impliedReturn(required, result.dividends, result.costOfCapital?.costOfEquity, priceForYield)` non è nullo (sopra soglia, prezzo nella valuta del dividendo: D-206), una riga dalla chiave `impliedReturnLine`: «Implied return {implied}% (yield {yield}% + growth {growth}%) · cost of equity {ke}%» / «Rendimento implicito {implied} % (rendimento {yield} % + crescita {growth} %) · costo del capitale proprio {ke} %», numeri a un decimale nel formato della lingua. Nella tabella del sentiero, sotto ogni dividendo che ha un `cover`, la copertura in grigio nella stessa cella: `dividendCoverEps` «EPS {value}» / «utile {value}», `dividendCoverFcf` «FCF {value}» / «flusso {value}». La card si stampa come oggi, con le righe nuove.
- **Card dei controlli**: tre righe nuove.
- **Badge** (`components/report/method-badges.tsx`): `MethodBadges({ sector, method, profile }: { sector: string; method: string; profile?: ValuationProfile })`: una terza pillola neutra con l'etichetta del profilo (`profileOperating`…) quando `profile` c'è. `components/report/report-shell.tsx` passa `result.run?.profile`.
- **Anteprima del dataset**: § 4.2.

Nessuna DDL.

## 5. Vincoli e trappole

- **Position-blind** (regola 9): `METHOD RULE` dipende da dataset e fatti della nota; il rendimento implicito usa il prezzo di mercato, mai un prezzo di carico. Il rendimento sul costo dell'utente resta dov'è (card dei dividendi, fuori dai prompt).
- **Una valuta sola** (regola 13): `implied_return` divide un dividendo nella valuta dell'analisi per un prezzo nella valuta della quotazione: solo con `sameCurrency`; altrimenti «non calcolabile · currency mismatch». La distribuzione è un rapporto dentro il dataset: nessuna conversione.
- **Golden** (regola 8): si rigenerano **(1)** e **(2)** (Step 1, Step 3, il paragrafo e il JSON dei dividendi, il controllo 17, la riga `crossCheck`, il blocco nel messaggio utente) e **(8)** (la sezione 3 e il blocco nel primo messaggio del report); **(3)–(7)** restano identici: un diff lì è una regressione. Nasce **(9)**: valutazione su un profilo regolato sopra soglia, che fissa «Cross-check: DDM». I casi (1), (2) e (8) passano la regola calcolata dal fixture Fenicottero col profilo `operating`; il (9) lo stesso fixture con `meta.profile: "regulated"` e il dividendo degli ultimi tre esercizi posto al 70 % dell'utile per azione.
- **I 240 s** (regola 16): il decisore aggiunge al più 10 s (T-144) alla parte `statements`, la cui durata massima misurata è 126 s. Il JSON della valutazione guadagna dieci numeri e una stringa; il messaggio quattro righe. Nessuna leva.
- **Il modello dichiara, il codice verifica**: il profilo lo dichiara un modello e l'utente lo conferma nell'anteprima; la coppia di metodi la calcola il codice; il gate la verifica. La copertura (`cover`) è una dichiarazione: il codice verifica che il dividendo ci stia dentro, non che l'utile dello scenario sia giusto.
- **Campioni** (09c): con la regola i cinque campioni dovrebbero avere lo stesso metodo; se differiscono, `methods_differ` abbassa l'affidabilità (09d2) e `method_by_profile` è fallito sul campione scelto solo se è lui a deviare.
- **ENAV.MI paga più dell'utile netto** (131,4 %): con `coverKind: "eps"` il sentiero è rosso, con `"fcf"` può essere verde. È il caso per cui esistono i due tipi di copertura, e la run di confronto lo guarda.
- **Il profilo corretto dopo una run** (D-197): le analisi già salvate tengono il loro `run.profile`; una riprova della fase `valuation` rilegge il profilo del dataset; la fase `report` usa quello salvato dalla valutazione.
- **Analisi sotto il contratto 3**: i tre gate nuovi sono «saved before this check» e la card dei dividendi non ha la riga del rendimento implicito. Riga `running` o `failed`: i gate si calcolano solo su un risultato salvato. Dataset cancellato (`datasetId` nullo): `required` è nullo, `method_by_profile` e `implied_return` «no dataset».
- **Dataset salvati**: `operating` · `default` anche per una banca già in archivio: l'anteprima chiede la conferma a ogni riuso. La produzione non ha dati reali (D-98).
- **Chiave API**: senza `ANTHROPIC_API_KEY` il decisore rende il default senza lanciare; gli e2e (chiavi vuote) non cambiano.
- **Test delle rotte** (regola 14): il decisore non passa da `getAiClient`: `research-route.test.ts` e `grounding-extract-route.test.ts` fanno `vi.mock("@/lib/ai/profile-decider")`.
- **Skill `/deep-value`**: sceglie il metodo per settore: da riallineare (D-76).

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit regola | distribuzione su quattro esercizi, il più vecchio con DPS 2,00 / EPS 1,00, poi 0,50 / 1,00, 0,60 / 1,00, 0,70 / 1,00 → 0,60 su 3 | media su tutti gli esercizi |
| Unit regola | senza EPS: DPS 0,30 × 500 azioni / utile 100 → 1,50; senza azioni nella riga usa `sharesFallback`; un esercizio con DPS 0,30 e utile −10 si salta (`years` 2); senza nulla → `null`; DPS 0 → rapporto 0 | ordine dei ripieghi invertito |
| Unit regola | regolato a 0,60 → primario EV/EBITDA, controllo DDM; a 0,49 → controllo DCF; a 0,50 esatto → DDM; holding → primari NAV e SOTP | `>` al posto di `>=` |
| Unit regola | `recomputeDdm([1,00; 1,05; 1,10], 2, 8)` → 0,9259 + 0,9002 + 0,8732 + 14,8446 = 17,54; Ke 2 e g 2 → `null` | esponente del valore finale a 2 |
| Unit regola | `impliedReturn` a distribuzione 0,60, sentiero base 0,54, prezzo 10, crescita 2, Ke 8,4 → 7,4 (5,4 + 2,0); a 0,49 → `null`; prezzo nullo → `null` | crescita non sommata |
| Unit regola | `formatMethodRuleForPrompt`: le tre forme della terza riga e «NAV or SOTP», riga per riga | — |
| Unit decisore | client finto (`vi.mock("@/lib/ai/client")`): tool con `profile: "regulated"` → `decider` con la frase; profilo fuori lista, nessun tool, errore, timeout → `operating` · `default`, nessuna eccezione | `throw` nel `catch` |
| Unit decisore | la richiesta ha `tool_choice` sul tool, nessun `thinking`, `timeout` 10.000 e `maxRetries` 0 | `thinking` aggiunto |
| Schema | meta senza i tre campi → `operating`, `default`, `null`; `profile: "bank"` → errore di parse | default tolto |
| Gate metodo | finanziario: P/B e P/E → verde; controllo DDM sotto soglia → fallito; «EV / EBITDA» con gli spazi vale EV/EBITDA; «Peer P/E» non vale P/E; «EV/RAB» non vale EV/EBITDA; lente → non calcolabile; contratto 2 → «saved before this check»; `opts.profile` assente → «no dataset» | confronto sul testo con `startsWith` |
| Gate sentiero | ribassista 0,50 con copertura 0,40 → rosso con l'anno; tutti dentro → verde; dividendo 0 con copertura −0,20 → verde; dividendo 0,10 con copertura −0,20 → rosso; senza `cover` al contratto 3 → fallito, al 2 → non calcolabile; non pagatore → verde | controllo sul solo base |
| Gate rendimento | implicito 7,4 contro Ke 8,4 e base 12 sopra il prezzo 10 → fallito (scarto 1,0); scarto 0,5 esatto → verde; base uguale al prezzo e scarto 1,0 → fallito; `longTermGrowth` 2,5 con crescita finale 1,5 → fallito; sotto soglia, valute diverse → non calcolabile | segni uguali letti come fallito |
| Gate DDM | controllo «DDM» dichiarato 17,50 contro 17,54 rifatto → verde; 19,00 → rosso; senza `longTermGrowth` al contratto 3 → rosso «DDM not recomputable»; su una lente → non calcolabile | tolleranza al 20 % |
| Fase | `deep-value-phases.test.ts`: il messaggio di ogni campione contiene `METHOD RULE`; il risultato salvato ha `contract: 3` e `run.profile`; la fase `report` usa `run.profile` anche se il meta del dataset è cambiato | regola letta dal dataset nel report |
| Rotte | ricerca, parte `statements`: `decideProfile` chiamato con `{ ticker, companyName }` prima di `runStreamWithToolLoop`, mai sulle parti `market` ed `estimates`; il record e il dataset chiuso hanno i tre campi. Estrazione: senza `profile` nel corpo chiama il decisore, con `profile` no e lo copia | decisore chiamato a ogni parte |
| Rotte | `PATCH /api/datasets/[id]`: cambia il profilo del proprio dataset (`profileSource: "user"`, frase azzerata); 404 su uno altrui con riga invariata; valore fuori lista → 400 | controllo di proprietà tolto |
| Contratto prompt | Step 1 con la tabella; nessun prompt della valutazione contiene «choose the appropriate valuation method» né «Pick the method»; il prompt di una lente non contiene `METHOD RULE` e tiene «a SECOND method, structurally different» | — |
| Golden | (1), (2), (8) rigenerati; (9) nuovo; (3)–(7) identici | — |
| Affidabilità | `reliability.test.ts`: `failedGates: ["dividend_payable"]` → `gate_failed`; `["method_by_profile"]`, `["implied_return"]` → no | `method_by_profile` dentro `ARITHMETIC_GATES` |
| Componenti | anteprima: il `select`, la frase del decisore, «scelto da te», la nota ambra sul default; senza `onProfileChange` testo. Card dei dividendi: sopra soglia la riga del rendimento e le coperture; sotto soglia né riga né errore; valuta diversa → nessuna riga. Badge col profilo | — |
| e2e | l'anteprima di `FNCT.MI` mostra «Regulated»; la pagina dell'analisi mostra 23 controlli e il badge del profilo | — |

**Seed dopo la 09f** (`scripts/seed-e2e.ts`, T-142): `e2e_ds_fnct` riceve `profile: "regulated"`, `profileSource: "decider"`, `profileReason` di una frase. `GROUNDED_RESULT`: `contract: 3`, `run.profile: "regulated"`, `crossCheck: { method: "DCF", intrinsicPerShare: 12.2, reconciliation: "The DCF sits slightly below the multiple because it assumes no re-rating." }`, e in `dividends` `longTermGrowth: 1.5`, `coverKind: "eps"` e i `cover` 2026 `{ bull: 1.0, base: 0.95, bear: 0.8 }`, 2027 `{ bull: 1.08, base: 1.0, bear: 0.76 }`, 2028 `{ bull: 1.16, base: 1.05, bear: 0.72 }`. Esiti attesi: distribuzione 47 % su 3 (0,40 su 0,80, 0,85, 0,90); `method_by_profile` verde «regulated · payout 47% on 3y · primary EV/EBITDA (rule: EV/EBITDA) · cross-check DCF (rule: DCF)»; `implied_return` «under the payout threshold»; `dividend_payable` verde; `cross_check_basis` come prima della spec. **Schermate**: cambiano `analyze` (l'anteprima) e `analysis-grounded` (e `-print`); si rigenerano con `npx playwright test e2e/visual.spec.ts --project=visual-desktop --project=visual-phone -g "analyze|analysis-grounded" --update-snapshots`, e il diff delle immagini si guarda prima di tenerle.

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; schermate rigenerate prima del cambio | verde |
| B | seed nuovo: il dataset regolato e la sua analisi | letti dal DB |
| C | script Playwright (headed): anteprima di FNCT.MI col profilo «Regulated» e la frase; cambio a «Bank or insurer» → il DB ha `meta.profile: "financial"`, `profileSource: "user"`, e l'anteprima dice «chosen by you»; la pagina dell'analisi già salvata tiene il badge «Regulated» e i suoi gate (D-197); la card dei dividendi con le coperture e senza la riga del rendimento (sotto soglia); i tre controlli coi dettagli del seed | come dichiarato |
| D | sotto la UI, col server finto della 09c (che a una richiesta senza `stream` risponde con un messaggio JSON col `tool_use`): la parte `statements` chiama prima il decisore (modello `claude-haiku-5-5` nella richiesta registrata) e poi la ricerca; col decisore che risponde un profilo fuori lista il dataset ha `operating` · `default` e l'anteprima la nota ambra | come dichiarato |
| E | `PATCH` sul dataset di un altro utente → 404, riga invariata; la stessa chiamata sul proprio → 200 | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: l'anteprima di ENAV.MI col profilo; la pagina col metodo, il controllo, il badge e la card dei dividendi col rendimento implicito; CE.MI col controllo P/E; phone | — |
| G | ripristino; il server finto cancellato | — |

**La run di confronto (regola 17), in due parti**, con `scripts/comparison-run.ts` (09b), che guadagna il comando `profile <ticker> <nome della società>` (chiama `decideProfile` e stampa i tre campi) e l'opzione `--profile <valore>` di `import` (scrive `meta.profile` e `profileSource: "decider"` nel dataset importato). Il decisore è `server-only`: il comando si lancia con `npx tsx --conditions=react-server scripts/comparison-run.ts profile …`, e si prova su un ticker prima degli altri.

1. **Il decisore sui cinque ticker** (cinque chiamate Haiku, meno di 0,01 $): atteso CE.MI e G.MI `financial`, ENAV.MI `regulated`, RACE.MI `operating`, ZEST.MI `holding`. Un errore su cinque si scrive in `misure-09f.md` e si corregge nel prompt del decisore prima di proseguire.
2. **Due analisi reali**, ENAV.MI e CE.MI: `import` del dataset di `<TICKER>-run1.json` col profilo del decisore, `run <ticker> <datasetId>` (cinque campioni, senza lenti), `export <analysisId> <TICKER>-09f.json`. Ticker e OK dell'owner prima di ogni run. Costo stimato **4,0–5,6 $** a listino. Le cifre misurate vanno in `misure-09f.md` nella cartella del giro (T-101).

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Azioni nei fatti della nota web di ENAV.MI | il dataset non ha `sharesDiluted` | **precondizione**: `facts.sharesOutstanding` presente. Se manca, la distribuzione è nulla, `METHOD RULE` dice «payout not computable», il controllo atteso diventa DCF e lo si scrive come rilievo |
| Metodo primario di ENAV.MI | EV/EBITDA ×4, DCF ×1 | EV/EBITDA in 5 campioni su 5 |
| Metodo di controllo di ENAV.MI | DDM ×4, EV/EBITDA ×1 | DDM in 5 su 5 (distribuzione 131 %) |
| Metodo di controllo di CE.MI | P/E ×2, DDM ×3 | P/E in 5 su 5 (distribuzione 36,5 %) |
| Gate `cross_check` rosso su CE.MI | 3 su 5, le tre run col DDM | 0 campioni su 5 |
| `method_by_profile` | non esiste | verde sui due campioni scelti |
| Rendimento implicito | 0 run su 20 nel report | calcolato dal codice su ENAV.MI; «under the payout threshold» su CE.MI |
| Sentiero legato all'utile dello scenario | 8 su 20 | `cover` dichiarato in 10 campioni su 10; `dividend_payable` calcolato. Su ENAV.MI si annota il tipo di copertura scelto e l'esito |
| DDM di controllo di ENAV.MI rifatto dal codice | non esiste | entro il 2 % sul campione scelto |
| Dispersione dei cinque campioni di ENAV.MI | 9,6 % su cinque run (due metodi) | non sopra il 9,6 %: un solo metodo |

Una cifra che non si muove come dichiarato è un rilievo da scrivere in `misure-09f.md` e nella frase d'esito dell'indice, non una run da rifare.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile nuova (la chiave Anthropic c'è già). Diversamente dalla proposta 6 della revisione («nessuna richiesta in più»), ogni ricerca e ogni prima estrazione di un paste costano una chiamata Haiku, meno di 0,01 $. I dataset in archivio si leggono `operating` non deciso finché l'utente non conferma nell'anteprima.

## 9. Documentazione

Misure d'inizio: quelle lasciate dalla 09e; si rimisurano a inizio sessione.

- `doc/guide/valutazione.md`: § 1 (il metodo per profilo: la tabella di quattro righe e la soglia), § 6 (il decisore gira su Haiku 5.5 e non segue il modello dell'utente). Saldo ≤ +6.
- `doc/guide/dataset.md`: § 5 (il profilo nel dataset, chi lo decide, la correzione, `run.profile`), § 5.1 (i tre gate, il ramo DDM di `cross_check_basis`: 21 → 24 codici), § 5.4 (rendimento implicito, copertura). Saldo ≤ +10.
- `AGENTS.md`: `§ AI Integration`: il decisore a tool forzato (il primo del repo); `§ API Route Pattern`: `PATCH /api/datasets/[id]`; `§ Directory Structure`: `profile-decider.ts` nella riga di `lib/ai/`, `method-rule.ts` in quella di `lib/grounding/`. Saldo zero.
- `CLAUDE.md`, per sezione: «Last Updated» sostituita (≤ 1.100 caratteri, saldo ≈ 0); «Current Features», riga dei controlli: «21 gates» → «24 gates» (0); «Not yet present»: +1 riga, «No EV/RAB as the primary method of a regulated company: the dataset has no asset base (spec 09f; spec 09g adds it)» (≈ +125). «Tech Stack» non si tocca (regola 3): chi gira su quale modello sta in `valutazione.md § 6`. Saldo atteso ≈ +125.
- `SETUP.md` non cambia: non elenca i modelli.
- Indice: stato, C-33 «in codice dal …», D-120 segnata ribaltata in parte; la frase con l'esito della run di confronto.

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Le righe del dataset per banche e assicurazioni, il P/TBV giustificato, il capitale in eccesso | 09g |
| La RAB nel dataset e l'EV/RAB come primario dei regolati | 09g |
| I gate che per un profilo non hanno senso (non mostrati) | 09g (`GATES_BY_PROFILE`) |
| Le lenti vincolate alla regola del metodo sul profilo finanziario | 09g (D-199) |
| L'avviso «mancano le righe del profilo» quando il profilo si corregge dopo la ricerca | 09g (D-197) |
| La coppia di metodi nell'anteprima | nessuno (T-143) |
| Un DDM primario | nessuno: D-181 lo esclude per regola |
| La storia dei dividendi di Borsa Italiana per ISIN | `CLAUDE.md § Not yet present` (spec 06) |
| Il rendimento sul costo nel segnale d'uscita | `CLAUDE.md § Next Priorities`, voce 2 |
| Un selettore del modello per il decisore | nessuno: `PROFILE_DECIDER_MODEL` è una costante, e lo resta quando la 08b porta Haiku 5.5 nel catalogo |
| Il riallineamento della skill `/deep-value` | D-76 |

## 11. Prompt per implementarla

> Modello: Claude Opus 5.5, effort `medium` (contratto condiviso C-33, un modello nuovo a tool forzato, prompt e gate; ogni criterio è chiuso da un test o dalla run di confronto). Taglia: L (circa 33 file di codice e 13 di test toccati). Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09f-metodo-per-profilo-dividendi.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-120, D-181,
  D-182, D-190, D-197, D-199, D-206, D-207, D-208, D-209, T-95…T-101, T-115, T-118,
  T-137…T-145, C-9, C-26, C-29, C-30, C-31, C-32, C-33 e le regole 1, 8, 9, 13, 14, 16 e 17
  di § 7; del documento doc/evoluzioni/09-revisione-del-modello.md i paragrafi 2.3 e 2.4;
  nella cartella del giro, misure-09c.md e misure-09e.md
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 1, § 2.9,
  § 6), doc/guide/dataset.md (§ 5, § 5.1, § 5.2, § 5.4) e doc/guide/collaudo.md (§ 6)
- Tocca la UI (il profilo nell'anteprima, una riga e le coperture nella card dei dividendi,
  tre controlli, un badge): leggi DESIGN.md e PRODUCT.md prima di disegnare
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue
- Carica la skill claude-api prima di scrivere la chiamata del decisore (tool forzato su
  Haiku 5.5, opzioni timeout e maxRetries): la forma della richiesta si controlla lì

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
il branch di sessione da lì (feature/method-by-profile da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): costOfCapital, parseUpdateFacts,
readSavedResult, VALUATION_CONTRACT e scripts/comparison-run.ts (09b), pickMedianSample e
RunFacts (09c), intrinsic e grossUpToIntrinsic (09d1), ARITHMETIC_GATES (09d2), isLens,
LENS_UNDECLARED_GATES e LENS_REPAIRABLE_GATES (09e), GroundingMeta, groundingMetaSchema,
getAiClient, mergeDatasets, combineResearchParts, parseRecord, ResearchPartRecord,
mergeExtractedBlocks, sanitizeDividends, checkDividendCoverage, checkCrossCheckBridge,
methodFamily, buildValuationUserPrompt, buildReportUserPrompt, reportSections,
assumptionsCrossCheckJson, METHOD_LIST, GATE_LABEL_KEY, SEVERE_FAIL_GATES, DividendOutlook,
MethodBadges, GroundingPreview, DatasetSection.

Ordine: (1) baseline e schermate; (2) method-rule coi test e le mutazioni, una alla volta;
(3) il profilo nel tipo e nello schema; (4) il decisore col client finto, poi le due rotte
che lo chiamano, il record della parte e il PATCH; (5) prompt e golden (1), (2), (8) più il
caso (9): il diff lo leggi a mano e me lo riassumi; (3)-(7) devono restare identici;
(6) fase di valutazione e di report (contract 3, run.profile), sanificatore e gate;
(7) anteprima, card dei dividendi, card dei controlli, badge; (8) seed, e2e e schermate;
(9) collaudo § 7 una fase per messaggio; la run di confronto: prima il decisore sui cinque
ticker, poi mi chiedi l'OK per ENAV.MI e per CE.MI; usi scripts/comparison-run.ts, e gli
export e le cifre restano nella cartella del giro, mai nel repo; (10) npm run ci:local;
(11) documenti di § 9 misurati (guide sotto 400 righe, CLAUDE.md per sezione);
(12) SESSION_NOTES nelle destinazioni, riassunto del diff e delle cifre contro le attese,
poi il mio OK per il commit
"feat: method by company profile, DDM cross-check, payable dividends".
Mai la produzione.
```
