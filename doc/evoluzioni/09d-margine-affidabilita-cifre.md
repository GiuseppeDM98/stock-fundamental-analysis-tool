# 09d — Il margine di sicurezza calcolato dal codice, l'affidabilità accanto al verdetto, tre cifre significative

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.5, § 2.9, proposta 4); lettura adversariale da fare (prossima sessione).
> **Branch**: `feature/computed-margin` da `develop`. **Dipende da**: 09a (C-28 `readValuation`), 09b (metodo di controllo e gate di conto), 09c (i campioni, `run`). **La leggono**: 09e, 07b.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-177, D-178, D-185, D-186, D-187; scelte T-89…T-93; contratto C-31 (e C-28, che qui cambia); regole § 7: 8, 9 (position-blind), 13 (valute), 17.

## 1. Il problema oggi (prove, commit `0590986`; cifre da `revisione.json`, `revisione2.json`, `revisione3.json`)

| Che cosa si misura | Cifra | Fonte |
|---|---|---|
| Il margine del 25 % porta il prezzo d'acquisto base **sotto** il valore ribassista | 13 run su 25 | § 2.5 |
| Caduta dal base al ribassista, mediana per ticker | CE.MI 22,2 % · G.MI 26,1 % · ENAV.MI 19,7 % · RACE.MI 23,8 % · ZEST.MI 49,1 % | § 2.5 |
| Gate che entrano in verdetto, consenso o segnale | nessuno | codice |
| Gate falliti nelle 25 run | `cross_check` 8 (CE.MI 3, RACE.MI 5), `netdebt_trajectory` 1; nessun gate di conto | `revisione3.json` |
| Decimali mostrati su stime che si muovono del 9,6–29,4 % | due | R-21 |

Nel codice:

- Il margine è un numero dell'utente: lo slider di `/analyze` lo manda nel corpo (`newRunSchema.mosPercent`, `app/api/ai/deep-value/route.ts:49`), la riga lo salva alla partenza, e ogni prompt lo riceve: «Apply a **margin of safety of ${mosPercent}%**» (`deep-value-prompts.ts:377`), `scenarioJsonLine` chiede `"fairValue": <buy target after ${mosPercent}% MoS>` (riga 137). Il modello fa la moltiplicazione.
- Il controllo di rigore 11 chiede al modello di giudicare se il margine basta e gli vieta di cambiarlo: «Do NOT change the user's chosen MoS» (riga 63); la sezione 10 del report ripete il giudizio (riga 254). Il giudizio resta prosa.
- La watchlist ha un secondo margine per riga (`WatchlistItem.mosPercent`, una frazione: gotcha #33), quindi lo stesso titolo ha due prezzi d'acquisto.
- Lo stesso 25 % è largo su ENAV.MI (caduta al ribassista 19,7 %) e stretto su ZEST.MI (49,1 %).

## 2. Obiettivo e criteri di accettazione

Il modello dichiara il valore intrinseco e due giudizi a livelli chiusi; il codice calcola il margine da misure sue, scrive il prezzo d'acquisto, calcola l'affidabilità del verdetto e formatta le stime a tre cifre significative con l'intervallo dei campioni.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `computeMarginOfSafety` (D-185) in `lib/report/margin-of-safety.ts`, puro | `__tests__/margin-of-safety.test.ts` |
| 2 | Nessun prompt di valutazione o di lente contiene un margine o chiede un prezzo d'acquisto; il modello dichiara `intrinsicValue` e, la valutazione, `judgments` | `deep-value-prompts-contract.test.ts`; golden (1)–(6) e (8) rigenerati |
| 3 | A fine fase `valuation` il server scrive `judgments` (maggioranza), `marginOfSafety`, `fairValue` di ogni scenario, le colonne `fairValue*` e `mosPercent` | `deep-value-phases.test.ts`, `analyses-store.test.ts` |
| 4 | Le colonne delle lenti sono `intrinseco × (1 − margine dell'analisi)` (T-93) | test della rotta delle lenti |
| 5 | `computeReliability` (T-92) in `lib/report/reliability.ts`; `readValuation` la rende, con `mosSource`, `marginOfSafety` e `samplesRange` | `reliability.test.ts`, `valuation-read.test.ts` |
| 6 | Lo slider di `/analyze` e il margine per riga della watchlist non esistono più; `POST /api/ai/deep-value`, `POST` e `PATCH /api/watchlist` ignorano un `mosPercent` nel corpo | test delle rotte e dei componenti |
| 7 | Un'analisi salvata prima tiene il suo margine, mostrato come «scelto dall'utente», senza affidabilità | fixture del formato vecchio |
| 8 | L'affidabilità sta accanto al verdetto su `/analyses`, watchlist, hub, pagina dell'analisi, digest e riga dell'Advisor, e non cambia il verdetto | test per superficie; e2e |
| 9 | Le stime per azione passano da `formatEstimate` (tre cifre significative); i prezzi di mercato restano a due decimali; accanto alla base l'intervallo dei campioni | `format-estimate.test.ts`; grep di `toFixed(2)` nei componenti del report |
| 10 | **Run di confronto** (§ 7): la regola rifatta sui 25 JSON esportati dà gli intervalli di D-185; una run reale su ZEST.MI dà un margine fra 30 e 40 | export nella cartella del giro |

## 3. Decisioni

Già prese: D-177, D-178, D-185 (i numeri), D-186, D-187, T-89…T-93. Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- **Il JSON del modello** ha `intrinsicValue` per scenario al posto di `fairValue`. Il JSON **salvato** ha tutti e due: `intrinsic` (dichiarato) e `fairValue` (scritto dal server): chi legge `fairValue` continua a leggere un prezzo d'acquisto, come nelle righe vecchie.
- **I gate di conto** che abbassano l'affidabilità sono: `units_match`, `scenario_order`, `sensitivity_center`, `probabilities`, `basis_same`, `cross_check_basis`, `cost_of_capital`, `fixed_inputs`, `lever_basis`, `dcf_recompute`. Nelle 25 run del giro i primi sei non falliscono mai: il segnale è raro per costruzione.
- **La capitalizzazione** è prezzo della run × azioni del ponte base × scala di `units`, solo se prezzo e analisi sono nella stessa valuta; altrimenti il fattore vale zero punti e lo dice.
- **`ValuationRead` (C-28) cambia**: perde `ReadOptions.mosFractionOverride`, guadagna `marginOfSafety: MarginOfSafety | null` e `samplesRange: { low; high; count } | null`. `watchlistBuyTarget(a)` e `digestPriceRead(price, currency, a)` perdono l'argomento del margine.
- **Affidabilità non calcolabile** (`null`) quando il risultato non ha `run`: le analisi vecchie non mostrano un livello inventato.
- Il margine si mostra coi suoi fattori in una card sola, sulla pagina dell'analisi; le liste mostrano il numero e il livello.

## 4. La soluzione

### 4.1 `lib/report/margin-of-safety.ts` (C-31, puro)

```ts
import type { Triple } from "@/lib/report/valuation";
import { samplesSpread, type ValuationSample } from "@/lib/report/valuation-samples";

export type JudgmentLevel = "low" | "medium" | "high";
export type ValuationJudgments = { cyclicality: JudgmentLevel; predictability: JudgmentLevel; note: string };

export type MosFactorCode =
  | "base" | "scenario_width" | "cross_check_far" | "samples_spread" | "small_cap" | "cyclical" | "unpredictable";
/** `value` is the measure behind the points: a ratio, a market cap, a level; null when the
 *  measure could not be taken (the factor then gives no points). */
export type MosFactor = { code: MosFactorCode; points: number; value: number | JudgmentLevel | null };
export type MarginOfSafety = { percent: number; factors: MosFactor[] };

export const MOS_BASE = 15;
export const MOS_CAP = 40;
const WIDE = 0.5;          // (bull − bear) / base
const VERY_WIDE = 0.8;
const CROSS_CHECK_FAR = 0.25;   // the cross_check gate's own tolerance
const SPREAD_HIGH = 0.15;
const SMALL_CAP = 300_000_000;  // in the analysis's currency, never converted (T-90)

export type MosInput = {
  intrinsic: Triple;
  crossCheckIntrinsic: number | null;
  samples: ValuationSample[];
  /** Price × shares, in the analysis's currency; null when price and analysis differ in currency. */
  marketCap: number | null;
  judgments: ValuationJudgments | null;
};

/** The margin of safety of an analysis (D-185): 15, plus points for what makes the estimate
 *  less sure, capped at 40. It reads the valuation and the company — never the user. */
export function computeMarginOfSafety(input: MosInput): MarginOfSafety {
  const { intrinsic, crossCheckIntrinsic, samples, marketCap, judgments } = input;
  const width = intrinsic.base > 0 ? (intrinsic.bull - intrinsic.bear) / intrinsic.base : null;
  const cross = crossCheckIntrinsic != null && intrinsic.base > 0 ? Math.abs(crossCheckIntrinsic - intrinsic.base) / intrinsic.base : null;
  const spread = samplesSpread(samples);
  const factors: MosFactor[] = [
    { code: "base", points: MOS_BASE, value: null },
    { code: "scenario_width", points: width == null ? 0 : width > VERY_WIDE ? 10 : width > WIDE ? 5 : 0, value: width },
    { code: "cross_check_far", points: cross != null && cross > CROSS_CHECK_FAR ? 5 : 0, value: cross },
    { code: "samples_spread", points: spread != null && spread > SPREAD_HIGH ? 5 : 0, value: spread },
    { code: "small_cap", points: marketCap != null && marketCap < SMALL_CAP ? 5 : 0, value: marketCap },
    { code: "cyclical", points: judgments?.cyclicality === "high" ? 5 : 0, value: judgments?.cyclicality ?? null },
    { code: "unpredictable", points: judgments?.predictability === "low" ? 5 : 0, value: judgments?.predictability ?? null },
  ];
  const percent = Math.min(MOS_CAP, factors.reduce((sum, f) => sum + f.points, 0));
  return { percent, factors };
}

const PRUDENT_CYCLICALITY: JudgmentLevel[] = ["high", "medium", "low"];
const PRUDENT_PREDICTABILITY: JudgmentLevel[] = ["low", "medium", "high"];

function majority(levels: JudgmentLevel[], prudentFirst: JudgmentLevel[]): JudgmentLevel | null {
  if (levels.length === 0) return null;
  const count = (l: JudgmentLevel) => levels.filter((x) => x === l).length;
  // Sorted most prudent first: on a tie the first one wins (T-89).
  return [...prudentFirst].sort((a, b) => count(b) - count(a))[0];
}

/** The two judgments by majority across the valid samples; null when no sample declared them. */
export function majorityJudgments(all: (ValuationJudgments | undefined)[], chosenNote: string): ValuationJudgments | null {
  const declared = all.filter((j): j is ValuationJudgments => j != null);
  const cyclicality = majority(declared.map((j) => j.cyclicality), PRUDENT_CYCLICALITY);
  const predictability = majority(declared.map((j) => j.predictability), PRUDENT_PREDICTABILITY);
  return cyclicality && predictability ? { cyclicality, predictability, note: chosenNote } : null;
}
```

`Array.prototype.sort` è stabile: a parità di voti resta l'ordine «più prudente prima».

### 4.2 `lib/report/reliability.ts` (C-31, puro)

```ts
import type { GateCode } from "@/lib/grounding/postcheck";
import type { Reliability, ReliabilityReason } from "@/lib/report/valuation-read";
import { samplesSpread, type ValuationSample } from "@/lib/report/valuation-samples";

export const ARITHMETIC_GATES: GateCode[] = [
  "units_match", "scenario_order", "sensitivity_center", "probabilities", "basis_same", "cross_check_basis",
  "cost_of_capital", "fixed_inputs", "lever_basis", "dcf_recompute",
];

export type ReliabilityInput = {
  samples: ValuationSample[];
  baseIntrinsic: number;
  crossCheckIntrinsic: number | null;
  /** The lenses' intrinsic bases; empty when none ran. */
  lensBases: number[];
  failedGates: GateCode[];
};

/** How far the verdict can be trusted (T-92): five signals, none → high, one → medium, two
 *  or more → low. It never changes the verdict: the uncertainty is already in the price,
 *  through the margin (D-186). */
export function computeReliability(input: ReliabilityInput): Reliability {
  const { samples, baseIntrinsic, crossCheckIntrinsic, lensBases, failedGates } = input;
  const reasons: ReliabilityReason[] = [];
  const spread = samplesSpread(samples);
  if (spread != null && spread > 0.15) reasons.push("samples_spread");
  if (new Set(samples.map((s) => s.method)).size > 1) reasons.push("methods_differ");
  if (crossCheckIntrinsic != null && baseIntrinsic > 0 && Math.abs(crossCheckIntrinsic - baseIntrinsic) / baseIntrinsic > 0.25) reasons.push("cross_check_far");
  const low = Math.min(...samples.map((s) => s.base));
  const high = Math.max(...samples.map((s) => s.base));
  if (samples.length > 0 && lensBases.some((b) => b < low || b > high)) reasons.push("lens_outside");
  if (failedGates.some((g) => ARITHMETIC_GATES.includes(g))) reasons.push("gate_failed");
  return { level: reasons.length === 0 ? "high" : reasons.length === 1 ? "medium" : "low", reasons };
}
```

### 4.3 `lib/format-estimate.ts`

```ts
/** A per-share ESTIMATE, to three significant figures: 18.84 → 18.8, 248.3 → 248,
 *  0.1212 → 0.121, 1234.5 → 1,230. Market prices keep their two decimals: they are facts. */
export function formatEstimate(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumSignificantDigits: 3, maximumSignificantDigits: 3 }).format(value);
}
```

### 4.4 I prompt, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

**(a) `scenarioJsonLine(name)`** (perde `mosPercent`; condivisa da valutazione e lenti):

````text
  "bull": {
    "intrinsicValue": <intrinsic fair value per share — before any margin of safety>,
    "probability": <0..1 — bull+base+bear should sum to ≈1>,
    "bridge": {
      "driver": "<short label for the value driver, e.g. \"Normalized EBITDA 2026e\">",
      "driverValue": <driver's numeric value, SAME unit as the dataset's meta.units>,
      "driverYear": <the fiscal year driverValue refers to>,
      "multiple": <the multiple you applied to driverValue — OMIT this whole key for DCF/DDM/NAV/SOTP/EV-RAB/Residual Income>,
      "netDebt": <THIS scenario's net debt, SAME unit as the dataset's meta.units>,
      "minorities": <THIS scenario's minority interests, SAME unit as the dataset's meta.units>,
      "shares": <SAME unit as sharesDiluted>,
      "intrinsicPerShare": <the same number as "intrinsicValue" above>
    }
  }
````

**(b) Valutazione, Step 3**, l'elenco «For each scenario compute» diventa:

````text
Apply the chosen method with three scenario sets. For each scenario compute:
- Intrinsic fair value per share
- Upside/downside of the intrinsic value vs current price (%)
You do not apply a margin of safety and you do not compute a buy price. The tool computes the margin itself — from the width of your scenarios, the distance of your cross-check, the spread of five independent valuations of this company, its size, and the two judgments below — and writes the buy price from your intrinsic values.
````

**(c) Controllo di rigore 11**, per intero (sostituisce «Margin-of-safety adequacy»):

````text
11. **Cyclicality and predictability — two judgments, closed levels.** Declare both in the JSON "judgments", each as "low", "medium" or "high", with one sentence each in "note". They are judgments about the BUSINESS, from the dataset's history and WEB UPDATE — never about the price, the investor or the size of the upside.
- cyclicality — "high": revenue or operating profit fell by more than a fifth from a peak to the next trough in the dataset's history, or the company sells a commodity, a capital good or a discretionary durable whose volumes follow the cycle. "low": demand is regulated, contracted or a staple, and the history shows no such fall. "medium": everything else.
- predictability — "high": most of the next three years' revenue is regulated, contracted or recurring, and the company has met its own guidance. "low": revenue rests on a few contracts, products or customers, or the company is early-stage, in a turnaround, or has missed its guidance by a wide margin. "medium": everything else.
When the evidence is split between two levels, choose the more prudent one (higher cyclicality, lower predictability).
````

**(d) Valutazione, JSON**: dopo `"dcf"` e prima di `"sensitivity"`:

````text
  "judgments": { "cyclicality": "low" | "medium" | "high", "predictability": "low" | "medium" | "high", "note": "<one sentence for each judgment>" },
````

**(e) `priceClauses`**: la valutazione non riceve più `mosClause`. Il report riceve:

````text
 The margin of safety is ${mosPercent}%, computed by the tool (FIXED VALUATION, "marginOfSafety" lists its factors): each scenario's "fairValue" is the buy price after it.
````

**(f) Report, prompt di sistema**: la riga sui due valori diventa «Each scenario's "fairValue" is the buy target, after the ${mosPercent}% margin of safety the tool computed; its intrinsic value is that scenario's "intrinsic". In a scenario heading, Intrinsic Value is "intrinsic" and Buy Target is "fairValue": never apply the margin of safety again.» **Sezione 10**, per intero:

````text
## 10. Investment Summary
A concise synthesis: is this stock attractively valued at the current price? Summarize the moat rating, the base case intrinsic value, and the buy target after the ${mosPercent}% margin of safety. State clearly whether the current price is above or below the buy target. Then explain the margin of safety in one short paragraph: it was computed by the tool, and FIXED VALUATION's "marginOfSafety.factors" lists what it is made of (the starting 15 points and each addition with its measure). Name the factors that added points and what each one means for this company. Do NOT judge whether the margin is adequate and do NOT propose another figure: it is not an input of yours.
````

**(g) Lenti**: `buildAnalystSystemPrompt` usa `scenarioJsonLine(name)` senza margine; l'ultima riga della sezione della valutazione diventa «Each \`intrinsicValue\` is your intrinsic estimate, before any margin of safety. The tool applies the analysis's own margin to every opinion, so they stay directly comparable.»; il controllo strutturale 5 diventa «5. **Anchoring.** Is the target multiple anchored (the company's own 3–5y distribution + closest peers with a justified discount) or hand-picked? Are the declared cyclicality and predictability levels the ones the history supports?»; `buildAnalystBlindUserPrompt` e `buildAnalystFinalUserPrompt` perdono `mosClause`; in `buildAnalystReconcileUserPrompt` «your own bull/base/bear buy targets were» diventa «your own bull/base/bear intrinsic values were», e la terna `blind` che riceve è intrinseca; il prompt che porta alla lente il report mostra il JSON salvato, e quindi dice in una riga che `fairValue` è il prezzo d'acquisto scritto dal tool e `intrinsic` il valore dichiarato. Nessun parametro `mosPercent` resta nelle firme dei builder della valutazione e delle lenti; resta in quelli del report.

### 4.5 Tipi, sanificatore, server

- `components/report/types.ts`: `Scenario` + `intrinsic?: number`; `DeepValueResult` + `judgments?: ValuationJudgments` e `marginOfSafety?: MarginOfSafety` (scritto dal server).
- `sanitizeScenario`: accetta `intrinsicValue` (contratto nuovo) e mette `intrinsic = intrinsicValue`, `fairValue = intrinsicValue` (provvisorio: margine zero); accetta ancora `fairValue` da solo (righe salvate, skill esterna). `sanitizeJudgments`: livelli fuori lista → scartato intero. Un `marginOfSafety` scritto dal modello è cancellato dal server come `run`.
- **`applyMarginOfSafety(result, percent)`** in `lib/report/margin-of-safety.ts`: per ogni scenario `fairValue = intrinsic × (1 − percent / 100)`, senza arrotondare.
- **Fine della fase `valuation`** (dopo `pickMedianSample`, 09c): `judgments = majorityJudgments(validi, nota del campione scelto)`; `marketCap = sameCurrency(ctx.currency, result.currency) ? ctx.currentPrice × base.bridge.shares × scala(result.units) : null`; `marginOfSafety = computeMarginOfSafety({ intrinsic, crossCheckIntrinsic: result.crossCheck?.intrinsicPerShare ?? null, samples, marketCap, judgments })`; `applyMarginOfSafety`; `run.failedGates` si calcola **dopo**, sul risultato col margine scritto. `finishValuationPhase(claimed, { result, memo, mosPercent: marginOfSafety.percent })` scrive anche la colonna `mosPercent`.
- **Partenza della run**: `newRunSchema` perde `mosPercent` (un corpo che lo manda è accettato e il campo ignorato); `startAnalysisRun` scrive `mosPercent: 0` finché la valutazione non lo fissa. Le fasi del report leggono `claimed.mosPercent`, che a quel punto è quello calcolato.
- **Lenti**: `saveLensBlind` / `saveLensResult` scrivono nelle colonne `intrinsic × (1 − mosPercent dell'analisi / 100)` (T-93); il JSON cieco e quello finale tengono `intrinsic`.
- **Watchlist**: `POST` e `PATCH /api/watchlist` tolgono `mosPercent` dallo schema Zod; la colonna resta, non letta (T-91).
- **`readValuation`** (C-28): legge il risultato salvato una volta (`readSavedResult(a)`: il lettore di `resultJson` che le pagine usano già; se oggi è sparso, nasce in `lib/report/parse-deep-value-json.ts`). `mosSource = result?.marginOfSafety ? "analysis" : "user"`; `marginOfSafety`; `samplesRange` da `run.samples`; `reliability = run ? computeReliability({ samples: run.samples, baseIntrinsic: intrinsic.base, crossCheckIntrinsic, lensBases, failedGates: run.failedGates }) : null`.
- **`buildTickerSummary`**: `TickerSummary` + `reliability`; `formatTickerSummaryForPrompt` aggiunge alla riga, quando c'è, ` · reliability low (samples spread, cross-check far)`; `watchlistBuyTarget` esce dal riepilogo.

Nessuna DDL.

### 4.6 Pagine

| Superficie | Cambia così |
|---|---|
| `/analyze` | via lo slider del margine e il suo stato; il testo d'aiuto dice che il margine lo calcola l'analisi |
| Pagina dell'analisi | nuovo `components/report/margin-reliability-card.tsx`, sotto le card degli scenari: «Margine di sicurezza 30 %» con l'elenco dei fattori e dei punti («partenza 15 · scenari larghi (98 % del base) +10 · capitalizzazione sotto 300 milioni +5»), e «Affidabilità: media» con le ragioni. Analisi vecchia: «Margine 25 %, scelto dall'utente», senza affidabilità. La riga provvisoria «5 valutazioni» della 09c sparisce |
| Card degli scenari, tabella di riepilogo, righello, tabella di confronto | `formatEstimate`; accanto alla base: «18,8 (17,5–20,5 su 5 valutazioni)» |
| `/analyses`, hub | accanto al badge del verdetto un secondo badge, neutro: «affidabilità bassa»; nessun badge quando è `null` |
| Watchlist | via il campo del margine per riga e la sua modifica; il prezzo d'acquisto è quello dell'analisi; lo stesso badge |
| Digest (`lib/email.ts`) | accanto allo stato la parola dell'affidabilità; il prezzo d'acquisto dell'analisi |
| Advisor | solo la riga del riepilogo (§ 4.5) |

Chiavi i18n EN/IT: i sette fattori, i tre livelli, le cinque ragioni, «scelto dall'utente», «su N valutazioni».

## 5. Vincoli e trappole

- **Position-blind** (regola 9): `MosInput` non ha, e non deve mai avere, un campo che venga dall'utente: né posizione, né prezzo di carico, né un margine preferito. Un test lo tiene sul tipo (le chiavi di `MosInput` sono un elenco chiuso). I due giudizi riguardano l'azienda: il prompt lo dice e vieta il prezzo come motivo.
- **Una valuta sola** (regola 13): la soglia dei 300 milioni si legge nella valuta dell'analisi, senza conversione (T-90); con valute diverse fra prezzo e analisi il fattore non si applica. Una società che vale 300 milioni di sterline e una che ne vale 300 di euro passano la stessa soglia: è dichiarato.
- **Golden** (regola 8): si rigenerano (1)–(6) e (8); il diff atteso è la scomparsa di ogni «margin of safety of N%» dai prompt di valutazione e lenti, lo scenario con `intrinsicValue`, il controllo 11, `judgments`, la sezione 10.
- **I 240 s** (regola 16): il JSON perde tre numeri e guadagna tre campi brevi: nessun effetto misurabile. Leva: quella della 09c.
- **Il modello dichiara, il codice verifica**: i due giudizi sono dichiarazioni a livelli chiusi; il codice non li verifica, li conta a maggioranza su cinque campioni e li mostra col loro punteggio. È il solo punto del margine che resta un giudizio, ed è detto sulla pagina.
- **Compatibilità**: le colonne `fairValue*` restano prezzi d'acquisto; `grossUpToIntrinsic(fairValue, mosPercent)` continua a dare l'intrinseco per le righe vecchie e nuove. `mosPercent = 0` durante una run in corso non è letto da nessuno: una run in corso non è un'analisi (`isDone`).
- **Specchio dei campi** (invariante): nessuna colonna nuova; `judgments`, `marginOfSafety` vivono in `resultJson`. Il seed e2e li riceve.
- **Watchlist**: le righe esistenti hanno un margine salvato che non si legge più: il prezzo d'acquisto mostrato cambia per chi aveva un margine diverso da quello dell'analisi. La produzione è vuota di dati reali fino a fine serie.
- **Idratazione**: `formatEstimate` usa `Intl`; nei componenti client che ricevono numeri dal server sta dietro la guardia `mounted`.
- **Skill `/deep-value`**: scrive ancora `fairValue` e un margine dell'utente; il sanificatore la legge come «scelto dall'utente». Riallineamento: D-76.
- **Taglia**: è la spec più larga della serie. L'ordine di § 11 mette prima il calcolo e il server (criteri 1–5), poi le pagine: nessun commit a metà: se il contesto non basta, il lavoro resta sul branch con SESSION_NOTES aggiornato e la sessione dopo riprende da lì (lo slider tolto dal server e ancora sulla pagina non va mai in `develop`).

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit margine | intrinseco 80/100/130 (ampiezza 0,50), controllo 110, dispersione 0,10, capitalizzazione 2 miliardi, giudizi medi → 15 | soglia `>=` sull'ampiezza |
| Unit margine | 60/100/145 (0,85), controllo 130, dispersione 0,19, 120 milioni, ciclicità alta, prevedibilità bassa → 50 → **40** | tetto tolto |
| Unit margine | ampiezza 0,80 esatta → +5, non +10; controllo a 0,25 esatto → 0 | soglie invertite |
| Unit margine | capitalizzazione `null` → fattore a 0 punti con `value: null` | `null` letto come 0 |
| Unit margine | giudizi alta/alta/media/media/bassa sulla ciclicità → `high` (parità: il più prudente); prevedibilità bassa/bassa/alta/alta/media → `low` | ordine di prudenza invertito |
| Unit margine | `Object.keys` di un `MosInput` valido = l'elenco chiuso dei cinque campi | campo `position` aggiunto |
| Unit margine | `applyMarginOfSafety` a 30 su intrinseco 0,1212 → 0,08484 | arrotondamento a due decimali |
| Unit affidabilità | nessun segnale → `high`; sola dispersione → `medium`; dispersione e controllo lontano → `low`; lente a 130 con campioni 90–110 → `lens_outside`; `cross_check` fallito **non** è `gate_failed` | `cross_check` dentro `ARITHMETIC_GATES` |
| Unit formato | 18,84 → «18.8»; 248,3 → «248»; 0,1212 → «0.121»; 1234,5 → «1,230» (`en`) e «1.230» (`it`); 80 → «80.0» | `maximumFractionDigits: 2` |
| Fase | cinque campioni con giudizi diversi → il risultato salvato ha `judgments` a maggioranza, `marginOfSafety`, `fairValue = intrinsic × (1 − m)`, colonna `mosPercent = m` | margine calcolato prima della mediana |
| Fase | un campione che scrive `marginOfSafety` o `fairValue` → ignorati | `delete` tolto |
| Rotte | `POST /api/ai/deep-value` con `mosPercent: 50` → la riga parte a 0; `PATCH /api/watchlist/[id]` con `mosPercent` → 200 e colonna invariata | schema che lo accetta |
| Lenti | lente con intrinseco base 120 su analisi a margine 30 → colonna 84 | margine della lente |
| Lettura | `readValuation`: analisi nuova → `mosSource: "analysis"`, `reliability` valorizzata, `samplesRange`; analisi vecchia → `"user"`, `null`, `null` | `mosSource` fisso |
| Contratto prompt | nessun prompt di valutazione o lente contiene «margin of safety of» né «buy target»; il report contiene «computed by the tool» | — |
| Golden | (1)–(6), (8) | — |
| Componenti | la card del margine elenca i fattori coi punti; analisi vecchia → «scelto dall'utente»; `/analyze` senza slider; watchlist senza campo del margine; badge dell'affidabilità assente quando `null` | — |
| e2e | stesso seed: stesso livello di affidabilità su `/analyses`, watchlist, hub e pagina; la base mostrata a tre cifre con l'intervallo | — |

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; schermate rigenerate prima del cambio | verde |
| B | seed nuovo: un'analisi nuova (con `run`, `marginOfSafety`) e una vecchia (margine dell'utente) sullo stesso utente | lette dal DB |
| C | script (headed): la pagina dell'analisi nuova mostra margine, fattori e affidabilità attesi dal seed; la vecchia «scelto dall'utente»; `/analyze` non ha lo slider; la watchlist non ha il campo; ogni stima ha tre cifre significative e il prezzo due decimali | come dichiarato |
| D | sotto la UI: le tre rotte ignorano `mosPercent` (lette dal DB dopo la chiamata); col server finto della 09c una run intera scrive `mosPercent` calcolato e le colonne `fairValue*` coerenti | come dichiarato |
| E | la watchlist di un altro utente non si modifica (404, riga invariata) | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: la card del margine su ZEST.MI; l'affidabilità accanto al verdetto su `/analyses`; la watchlist senza margine; il digest in anteprima; phone | — |
| G | ripristino | — |

**La run di confronto (regola 17), in due parti.**

1. **Senza richieste nuove.** Uno script nella cartella del giro importa `computeMarginOfSafety` dal repo (via `tsx`) e lo applica alle 25 run esportate, con le cinque run del ticker come campioni e senza i due giudizi. Deve ridare `revisione2.json.mosDeciso`: CE.MI 20–25, G.MI 20–25, ENAV.MI 15–20, RACE.MI 25–30, ZEST.MI 30, e nessun verdetto cambiato su 25. Una differenza è un errore di implementazione della regola, non una misura nuova.
2. **Una run reale su ZEST.MI** (dataset di `ZEST.MI-run1.json`, cinque campioni, senza lenti; ticker e OK dell'owner; costo stimato **2,0–2,8 $**). Export in `ZEST.MI-09d.json`.

| Cifra | Nel giro (margine 25 %) | Atteso, dichiarato prima |
|---|---|---|
| Margine di ZEST.MI | 25, scelto dall'utente | 30–40: 30 dalle misure (ampiezza 0,84–1,12 del base nelle cinque run, capitalizzazione 21,7 milioni), fino a +10 dai due giudizi |
| Prezzo d'acquisto base di ZEST.MI (`spread.buyTargetBase.median`) | 0,0909 (0,1212 × 0,75) | fra 0,0727 e 0,0848 a parità di intrinseco: −6,7 % … −20 % |
| Prezzo d'acquisto base sotto il ribassista | 13 run su 25 | sulla run di ZEST.MI: annotato, col rapporto fra i due |
| Affidabilità | non esiste | calcolata; le ragioni annotate. Simulata sul giro coi due segnali leggibili: CE.MI media in 3 run su 5, RACE.MI media in 5 su 5, le altre alta |
| I due giudizi nei cinque campioni | non esistono | annotati: quanti campioni concordano (misura la stabilità del giudizio) |

Se i cinque campioni si dividono 3–2 su un giudizio, lo si scrive: è la misura che dice se i livelli del prompt sono abbastanza chiusi.

## 8. Messa in esercizio

Nessuna migrazione. Le analisi salvate tengono il loro margine. Le righe della watchlist perdono l'effetto del loro margine dal primo deploy: l'owner lo sa (D-178). La prima analisi nuova è il controllo: la pagina mostra il margine coi fattori.

## 9. Documentazione

- `doc/guide/valutazione.md`: § 2.4 e § 2.7 (chi scrive il prezzo d'acquisto; la regola del margine in una tabella di sette righe; l'affidabilità), § 2.6 (position-blind: il margine dipende solo dal titolo). Saldo righe ≤ +8, togliendo il testo sullo slider e sul margine per riga.
- `doc/guide/monitor.md`: la watchlist senza margine; il digest. `doc/guide/analisi-salvate.md`: il badge. `doc/guide/advisor.md`: la riga del riepilogo. `doc/guide/shell.md § Deep Dive`: via lo slider.
- `AGENTS.md`: il gotcha #33 (margine della watchlist) è ritirato e la sua riga riusata; `§ AI Integration`: il margine è del codice. Saldo zero.
- `CLAUDE.md`: «Last Updated»; invarianti (il margine è position-blind); «Not yet present»: la colonna `WatchlistItem.mosPercent` non letta (T-91).
- `README.md`, `PRODUCT.md` dove nominano lo slider.
- Indice: stato, T di § 3, C-31 «in codice dal …», C-28 aggiornato.

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Le lenti fuori dalla base del verdetto | 09e |
| Togliere la colonna `WatchlistItem.mosPercent` | `CLAUDE.md § Not yet present` (T-91) |
| Verificare in codice i due giudizi (caduta picco–minimo dal dataset) | `CLAUDE.md § Not yet present`: restano dichiarati e contati a maggioranza; si riapre se la run di confronto mostra giudizi divisi 3 a 2 |
| L'Advisor che ragiona su un verdetto poco affidabile | richiesta alla pianificazione (revisione § 6) |
| L'affidabilità sulla pagina del titolo | 07b |
| Le probabilità nel margine | nessuna: R-11, non entrano in nessuna decisione |

## 11. Prompt per implementarla

> Modello: Claude Fable 5.2, effort `medium` (attraversa prompt, server, store e sei superfici, e disegna una card nuova; il contratto e i numeri della regola sono già decisi). Taglia: L. Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09d-margine-affidabilita-cifre.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-177, D-178,
  D-185, D-186, D-187, T-89…T-93, C-28, C-31 e le regole 8, 9, 13 e 17 di § 7; del documento
  doc/evoluzioni/09-revisione-del-modello.md i paragrafi 2.5 e 2.9
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 2.4, § 2.6,
  § 2.7), doc/guide/monitor.md, doc/guide/analisi-salvate.md, doc/guide/advisor.md,
  doc/guide/shell.md, doc/guide/collaudo.md (§ 6)
- Tocca la UI (una card nuova, un badge, lo slider e un campo tolti): leggi DESIGN.md e
  PRODUCT.md prima di disegnare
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
il branch di sessione da lì (feature/computed-margin da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): readValuation (09a), parseUpdateFacts (09b),
pickMedianSample e samplesSpread (09c), scenarioJsonLine, priceClauses, sanitizeScenario,
finishValuationPhase, startAnalysisRun, saveLensResult, newRunSchema, formatTickerSummaryForPrompt,
watchlistBuyTarget, digestPriceRead.

Ordine: (1) baseline e schermate; (2) margin-of-safety, reliability e format-estimate coi test
e le mutazioni, una alla volta; (3) tipi, sanificatore, applyMarginOfSafety; (4) prompt e
golden (1)-(6) e (8): il diff lo leggi a mano e me lo riassumi; (5) fine della fase valuation,
partenza della run, store, lenti, rotte della watchlist; (6) readValuation e buildTickerSummary;
(7) le pagine di § 4.6, una per volta; (8) seed ed e2e; (9) collaudo § 7 una fase per
messaggio; la run di confronto: prima la parte senza richieste, poi mi chiedi l'OK per la run
su ZEST.MI; gli script stanno nella cartella del giro, mai nel repo; (10) npm run ci:local;
(11) documenti di § 9 misurati (valutazione.md sotto 400 righe); (12) SESSION_NOTES nelle
destinazioni, riassunto del diff e delle cifre contro le attese, poi il mio OK per il commit
"feat: margin of safety computed by code, verdict reliability, 3 figures".
Se il contesto non basta, fermati alla fine di un passo, lascia il branch e SESSION_NOTES
com'è e dimmelo: nessun commit a metà spec.
Mai la produzione.
```
