# 09d1 — Il margine di sicurezza calcolato dal codice: conto, prompt, server, lettura

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.5, proposta 4) come prima metà della 09d, divisa in 09d1 e 09d2 alla lettura adversariale (D-189); riletta in modo adversariale il 2026-11-29: 31 rilievi sulla 09d intera, 12 decisioni (D-189, D-192, T-118, T-120…T-128).
> **Branch**: `feature/computed-margin` da `develop`. **Dipende da**: 09a (C-28 `readValuation`, `grossUpTriple`), 09b (`readSavedResult`, `contract`, i gate di conto, `scripts/comparison-run.ts`), 09c (i campioni, `run`, `pickMedianSample`, `samplesSpread`). **La leggono**: 09d2 (la card del margine, l'affidabilità), 09e (le lenti sulla scala intrinseca), 09f, 07b.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-177, D-178, D-185, D-189, D-192; scelte T-89, T-90, T-91, T-93, T-101, T-118, T-120, T-121, T-122, T-123…T-128; contratto C-31 (e C-12, C-26, C-28, C-30, che qui cambiano); regole § 7: 1, 8, 9 (position-blind), 13 (valute), 16, 17.

## 1. Il problema oggi (prove, commit `0590986`; cifre da `revisione.json`, `revisione2.json`)

| Che cosa si misura | Cifra | Fonte |
|---|---|---|
| Il margine del 25 % porta il prezzo d'acquisto base **sotto** il valore ribassista | 13 run su 25 | revisione § 2.5 |
| Caduta dal base al ribassista, mediana per ticker | CE.MI 22,2 % · G.MI 26,1 % · ENAV.MI 19,7 % · RACE.MI 23,8 % · ZEST.MI 49,1 % | revisione § 2.5 |

Nel codice:

- Il margine è un numero dell'utente. Lo slider di `/analyze` (`components/analyze-client.tsx:63`, chiave `sfa:mosPercent` in localStorage) lo manda nel corpo (`newRunSchema.mosPercent`, `app/api/ai/deep-value/route.ts:49`), la riga lo salva alla partenza (`startAnalysisRun`, `lib/analyses-store.ts:88`) e ogni prompt lo riceve: «Apply a **margin of safety of ${mosPercent}%**» (`lib/ai/deep-value-prompts.ts:377`), `scenarioJsonLine` chiede `"fairValue": <buy target after ${mosPercent}% MoS>` (riga 137). Il modello fa la moltiplicazione.
- Il controllo di rigore 11 (riga 63) chiede al modello di giudicare se il margine basta e gli vieta di cambiarlo; la sezione 10 del report (riga 254) ripete il giudizio. Il giudizio resta prosa.
- La watchlist ha un secondo margine per riga (`WatchlistItem.mosPercent`, una frazione: gotcha #33 di `AGENTS.md`, `lib/watchlist-mos.ts`), quindi lo stesso titolo ha due prezzi d'acquisto. Lo leggono `lib/watchlist-analysis.ts:132-134` e `:157`, `lib/email.ts:47` e `:276`, `app/api/ai/advisor/route.ts:98` e `:160`, `lib/stocks/ticker-summary.ts:44`, `:138` e `:197`, `components/watchlist-client.tsx`, `components/deep-value-panel.tsx:249`, `types/watchlist.ts`.
- Lo stesso 25 % è largo su ENAV.MI (caduta al ribassista 19,7 %) e stretto su ZEST.MI (49,1 %).

## 2. Obiettivo e criteri di accettazione

Il modello dichiara il valore intrinseco e due giudizi a livelli chiusi. Il codice calcola il margine da misure sue, scrive il prezzo d'acquisto e lo salva. Nessun utente e nessun modello scelgono più il margine.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `computeMarginOfSafety` (D-185) in `lib/report/margin-of-safety.ts`, puro | `__tests__/margin-of-safety.test.ts` |
| 2 | Il testo scritto dai builder della valutazione e delle lenti non contiene un margine né chiede un prezzo d'acquisto; il modello dichiara `intrinsicValue` e, la valutazione, `judgments` | `deep-value-prompts-contract.test.ts`; golden (1)–(6) e (8) rigenerati, diff letto a mano |
| 3 | A fine fase `valuation` il server scrive `judgments` (maggioranza), `marginOfSafety`, `intrinsic` e `fairValue` di ogni scenario, le colonne `fairValue*` e `mosPercent`; `run.failedGates` è calcolato col margine appena scritto | `deep-value-phases.test.ts`, `analyses-store.test.ts` |
| 4 | Il JSON salvato di una lente (cieco e finale) ha `intrinsic` dichiarato e `fairValue = intrinsic × (1 − margine dell'analisi)`; le colonne della lente sono quel `fairValue` (T-93, T-121) | `verify-route.test.ts`, `analyst-panel.test.tsx` |
| 5 | `readValuation(a, quote)` rende `mosSource` e `marginOfSafety`; `ReadOptions` non esiste più | `valuation-read.test.ts` |
| 6 | Lo slider di `/analyze` e il margine per riga della watchlist non esistono più; `POST /api/ai/deep-value`, `POST /api/watchlist` e `PATCH /api/watchlist/[id]` ignorano un `mosPercent` nel corpo | test delle rotte e dei componenti; `grep -rn "toWatchlistMosFraction\|sfa:mosPercent" app components lib` vuoto |
| 7 | Un'analisi salvata prima tiene il suo margine e le sue colonne; `mosSource` vale `"user"` | fixture del formato vecchio |
| 8 | **Run di confronto** (§ 7): la regola rifatta sulle 25 run esportate rende, run per run, `revisione2.json.mosDeciso`; una run reale su ZEST.MI dà un margine fra 30 e 40 | `misure-09d1.md` e l'export nella cartella del giro |

## 3. Decisioni

Già prese: D-177, D-178, D-185 (i numeri della regola), T-89 (maggioranza dei giudizi), T-90 (la soglia di capitalizzazione senza conversione), T-91 (la colonna della watchlist resta, non letta), T-93 (le lenti prendono il margine dell'analisi). Dalla lettura adversariale del 2026-11-29:

- **D-189**: la 09d è divisa. Questa spec porta il conto, i prompt, il server, la lettura e toglie slider e margine della watchlist. La 09d2 porta la card del margine coi fattori, l'affidabilità, le tre cifre significative. Fra le due, le pagine mostrano il margine calcolato come numero, dove già mostrano un margine (T-128).
- **D-192**: su DeepSeek la valutazione ha un campione solo (09c). Il margine si calcola lo stesso: il fattore `samples_spread` non dà punti (`samplesSpread` rende `null` sotto due campioni) e i giudizi sono quelli dell'unico campione.
- **T-120**: `sanitizeDeepValueResult` non copia mai `marginOfSafety` dal testo del modello, come `run` e `contract`. Lo rilegge `readSavedResult` dalla colonna.
- **T-121**: il JSON salvato di una lente ha `fairValue` = prezzo d'acquisto, come quello dell'analisi: il server applica `applyMarginOfSafety` col margine dell'analisi prima di `saveLensBlind` e di `saveLensResult`. Così i gate lato client, che risalgono da `fairValue` col margine dell'analisi, restano giusti.
- **T-122**: `pickMedianSample(candidates, minValid?)` e `intrinsicTriple(result)` perdono `mosFraction`: i campioni dichiarano il solo intrinseco.
- **T-123** (il contratto dello scenario): il JSON **del modello** ha `intrinsicValue` al posto di `fairValue`. Il JSON **salvato** ha `intrinsic` (dichiarato) e `fairValue` (scritto dal server): chi legge `fairValue` continua a leggere un prezzo d'acquisto, come nelle righe vecchie. Un campione della valutazione, o un blocco di una lente, senza `intrinsicValue` in tutti e tre gli scenari non è valido.
- **T-124** (le lenti): `pickBlindCommitment` cerca `intrinsicValue`; `buildBlindAssistantTurn` ricostruisce il turno nella forma del modello (`intrinsicValue`, senza `fairValue` né `intrinsic`); `revisions[].from` e `.to` sono sulla scala intrinseca; la card del confronto cieco/finale mostra `intrinsic ?? fairValue`.
- **T-125** (modifica C-12): `TickerSummaryInput.watchlistItem` diventa `onWatchlist: boolean` e `TickerSummary.watchlistBuyTarget` diventa `onWatchlist: boolean`. La riga dell'Advisor scrive ` · on watchlist` al posto di `watchlist target N`: l'Advisor continua a sapere che il titolo è seguito.
- **T-126**: la capitalizzazione è `prezzo della run × azioni del ponte base × scala di units`, solo se prezzo e analisi sono nella stessa valuta; è `null` se manca il ponte, o `units`, o se il prodotto non è finito. Con `null` il fattore `small_cap` vale zero punti. `UNIT_SCALE` passa in `lib/report/units.ts` (nuovo, puro, esportato); `lib/datasets/merge-sources.ts` lo importa da lì.
- **T-127**: la parte senza richieste della run di confronto è un comando di `scripts/comparison-run.ts` (`margin <cartella>`), non uno script nella cartella del giro: il codice del repo si importa dal repo.
- **T-128**: fra 09d1 e 09d2 nessuna pagina elenca i fattori del margine: li dice la sezione 10 del report. Una riga di `CLAUDE.md § Not yet present`, che la 09d2 toglie.
- **T-118**: `t()` non interpola. Questa spec aggiunge una sola chiave senza numeri (`marginComputedHint`).

## 4. La soluzione

### 4.1 `lib/report/margin-of-safety.ts` (C-31, puro)

```ts
import type { AnalystResult } from "@/components/report/types";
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
// In the analysis's own currency, never converted: 300 million pounds and 300 million
// euros pass the same threshold (owner, 2026-11-29).
const SMALL_CAP = 300_000_000;

export type MosInput = {
  intrinsic: Triple;
  crossCheckIntrinsic: number | null;
  samples: ValuationSample[];
  /** Price × shares, in the analysis's currency; null when it cannot be computed. */
  marketCap: number | null;
  judgments: ValuationJudgments | null;
};

/** The margin of safety of an analysis: 15, plus points for what makes the estimate less
 *  sure, capped at 40 (owner, 2026-11-29). It reads the valuation and the company — never
 *  the user: no position, no cost basis, no preferred margin. */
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
  // Sorted most prudent first, and the sort is stable: on a tie the more prudent level wins.
  return [...prudentFirst].sort((a, b) => count(b) - count(a))[0];
}

/** The two judgments by majority across the samples that declared them; null when none did.
 *  @param note the sentence shown with them: the chosen sample's. */
export function majorityJudgments(all: (ValuationJudgments | undefined)[], note: string): ValuationJudgments | null {
  const declared = all.filter((j): j is ValuationJudgments => j != null);
  const cyclicality = majority(declared.map((j) => j.cyclicality), PRUDENT_CYCLICALITY);
  const predictability = majority(declared.map((j) => j.predictability), PRUDENT_PREDICTABILITY);
  return cyclicality && predictability ? { cyclicality, predictability, note } : null;
}

/** Writes each scenario's buy price from its declared intrinsic value, unrounded. A
 *  scenario without a finite `intrinsic` is a caller's error: it throws. */
export function applyMarginOfSafety<T extends AnalystResult>(result: T, percent: number): T {
  const priced = (s: T["base"]): T["base"] => {
    if (s.intrinsic == null || !Number.isFinite(s.intrinsic)) throw new Error("applyMarginOfSafety: scenario without an intrinsic value");
    return { ...s, fairValue: s.intrinsic * (1 - percent / 100) };
  };
  return { ...result, bull: priced(result.bull), base: priced(result.base), bear: priced(result.bear) };
}
```

Nessuna etichetta della serie nei commenti (regola 1): il perché sta scritto con la data.

### 4.2 I prompt, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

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

Le chiavi del ponte restano quelle che la 09b lascia: cambia la sola prima riga e la descrizione di `intrinsicPerShare`.

**(b) Valutazione, Step 3** (righe 376-378), l'elenco «For each scenario compute» diventa:

````text
Apply the chosen method with three scenario sets. For each scenario compute:
- Intrinsic fair value per share
- Upside/downside of the intrinsic value vs current price (%)
You do not apply a margin of safety and you do not compute a buy price. The tool computes the margin itself — from the width of your scenarios, the distance of your cross-check, the spread of five independent valuations of this company, its size, and the two judgments below — and writes the buy price from your intrinsic values.
````

**(c) `ANALYTICAL_RIGOR_BLOCK`, controllo 11**, per intero (sostituisce «Margin-of-safety adequacy»):

````text
11. **Cyclicality and predictability — two judgments, closed levels.** Declare both in the JSON "judgments", each as "low", "medium" or "high", with one sentence each in "note". They are judgments about the BUSINESS, from the dataset's history and WEB UPDATE — never about the price, the investor or the size of the upside.
- cyclicality — "high": revenue or operating profit fell by more than a fifth from a peak to the next trough in the dataset's history, or the company sells a commodity, a capital good or a discretionary durable whose volumes follow the cycle. "low": demand is regulated, contracted or a staple, and the history shows no such fall. "medium": everything else.
- predictability — "high": most of the next three years' revenue is regulated, contracted or recurring, and the company has met its own guidance. "low": revenue rests on a few contracts, products or customers, or the company is early-stage, in a turnaround, or has missed its guidance by a wide margin. "medium": everything else.
When the evidence is split between two levels, choose the more prudent one (higher cyclicality, lower predictability).
````

**(d) `ANALYTICAL_RIGOR_BLOCK`, controllo 18** (riga 82): «the price is below the buy target in all scenarios» diventa «the price is below the intrinsic value in all scenarios». Il resto del controllo non cambia.

**(e) Valutazione, JSON**: dopo `"dcf"` (09b) e prima di `"sensitivity"`:

````text
  "judgments": { "cyclicality": "low" | "medium" | "high", "predictability": "low" | "medium" | "high", "note": "<one sentence for each judgment>" },
````

**(f) `priceClauses(currentDate)`** rende la sola `dateClause`. `buildValuationUserPrompt` (riga 452) non ha più `mosClause`. `buildReportUserPrompt` (riga 523) la sostituisce con una frase sua:

````text
 The margin of safety is ${mosPercent}%, computed by the tool (FIXED VALUATION, "marginOfSafety" lists its factors): each scenario's "fairValue" is the buy price after it.
````

**(g) Report, prompt di sistema**. La riga 477 diventa:

````text
Each scenario's "fairValue" is the buy target, after the ${mosPercent}% margin of safety the tool computed; its intrinsic value is that scenario's "intrinsic". In a scenario heading, Intrinsic Value is "intrinsic" and Buy Target is "fairValue": never apply the margin of safety again.
````

Le intestazioni delle sezioni 5, 6 e 7 («Buy Target (−${mosPercent}% MoS)») restano. **Sezione 10**, per intero:

````text
## 10. Investment Summary
A concise synthesis: is this stock attractively valued at the current price? Summarize the moat rating, the base case intrinsic value, and the buy target after the ${mosPercent}% margin of safety. State clearly whether the current price is above or below the buy target. Then explain the margin of safety in one short paragraph: it was computed by the tool, and FIXED VALUATION's "marginOfSafety.factors" lists what it is made of (the starting 15 points and each addition with its measure). Name the factors that added points and what each one means for this company. Do NOT judge whether the margin is adequate and do NOT propose another figure: it is not an input of yours.
````

Il report riceve `marginOfSafety` dentro FIXED VALUATION: `resultJsonForPrompt` (09c) toglie il solo `run`.

**(h) Lenti**:

- `buildAnalystSystemPrompt` usa `scenarioJsonLine(name)`. Nella riga di `revisions` «your Phase-1 fairValue» e «your Phase-3 fairValue» diventano «your Phase-1 intrinsicValue» e «your Phase-3 intrinsicValue». L'ultima riga della sezione del JSON (riga 734) diventa: «Each \`intrinsicValue\` is your intrinsic estimate, before any margin of safety. The tool applies the analysis's own margin to every opinion, so they stay directly comparable.»
- Il controllo strutturale 5 (riga 631) diventa: «5. **Anchoring.** Is the target multiple anchored (the company's own 3–5y distribution + closest peers with a justified discount) or hand-picked?» La lente non riceve i giudizi e non decide il margine: la domanda sul margine sparisce.
- `buildAnalystBlindUserPrompt` (riga 847) e `buildAnalystFinalUserPrompt` (riga 897) perdono `mosClause` e il parametro.
- `buildAnalystReconcileUserPrompt` (riga 888): «your own bull/base/bear buy targets were» diventa «your own bull/base/bear intrinsic values were»; il commento del parametro `blind` dice «intrinsic scale». La terna che riceve è intrinseca (§ 4.6).
- Nessun prompt di lente riceve il JSON dell'analisi: riceve il report, le cui intestazioni nominano già le due scale. Nessuna riga in più.

Nessun parametro `mosPercent` resta nelle firme dei builder della valutazione e delle lenti (`buildValuationSystemPrompt`, `buildValuationUserPrompt`, `buildAnalystSystemPrompt`, `buildAnalystUserPrompt`, `buildAnalystBlindUserPrompt`, `buildAnalystFinalUserPrompt`); resta in `buildReportSystemPrompt` e `buildReportUserPrompt`. `npm run typecheck` trova ogni chiamante rimasto.

### 4.3 Tipi, sanificatore, `readSavedResult`

- `components/report/types.ts`: `Scenario` + `intrinsic?: number`; `DeepValueResult` + `judgments?: ValuationJudgments` e `marginOfSafety?: MarginOfSafety`.
- `sanitizeScenario` (`lib/report/parse-deep-value-json.ts:139`), nell'ordine: (1) `intrinsicValue` numero finito → `intrinsic = intrinsicValue` e `fairValue = intrinsicValue` (provvisorio: il margine non è ancora scritto); un `fairValue` scritto accanto è ignorato. (2) Altrimenti `fairValue` numero finito è obbligatorio, e `intrinsic` si conserva quando la riga lo porta come numero finito (una riga salvata da questa spec in poi, riletta). (3) Né l'uno né l'altro → lo scenario è scartato, come oggi. Così una riga nuova riletta tiene `intrinsic` e `fairValue` distinti, e una riga vecchia o un blocco della skill `/deep-value` restano col solo `fairValue`.
- `sanitizeJudgments(raw)`: un oggetto coi due livelli nell'elenco chiuso e `note` stringa (troncata a 400 caratteri); un livello fuori elenco → scartato intero. `sanitizeDeepValueResult` lo copia in `judgments`.
- `sanitizeDeepValueResult` non copia mai `marginOfSafety` (T-120).
- `readSavedResult(resultJson)` (09b; rilegge già `contract` e, dalla 09c, `run`) rilegge anche `marginOfSafety` quando è ben formato: `percent` numero fra 0 e 40, `factors` array di voci con `code` nell'elenco di `MosFactorCode`, `points` numero finito e `value` numero finito, livello o `null`. Malformato in un punto → scartato intero.
- `hasDeclaredIntrinsic(result)`, esportata dallo stesso modulo: vero quando `bull`, `base` e `bear` hanno `intrinsic` numero finito.

### 4.4 La fase `valuation` (`lib/ai/deep-value-phases.ts`)

Sui passi della 09c § 4.2:

- **Campione valido** (in `runOneSample`): alle condizioni della 09c si aggiunge `hasDeclaredIntrinsic(result)`. Un campione che scrive il solo `fairValue` (il contratto vecchio) è perso con motivo `no_valuation`.
- **Passo 7**: `pickMedianSample(group, minValid)`. In `lib/report/valuation-samples.ts`, `intrinsicTriple(result: AnalystResult): Triple` legge `s.intrinsic ?? s.fairValue` di ogni scenario (nella fase i due coincidono) e `pickMedianSample` perde `mosFraction` (T-122). `claimed.mosPercent` non si legge più in nessun punto della fase `valuation`.
- **Passo 8**, riscritto. Sul campione scelto, nell'ordine:
  1. `judgments = majorityJudgments(group.map((c) => c.result.judgments), note)`, dove `group` sono i campioni validi del gruppo di valuta e `note` è la nota del campione scelto se ha dichiarato i giudizi, altrimenti quella del campione di indice più basso che li ha dichiarati. `null` se nessuno li ha dichiarati.
  2. `marketCap` (T-126): `null` se `!sameCurrency(ctx.currency, chosen.result.currency)`, o se mancano `chosen.result.base.bridge` o `chosen.result.units`; altrimenti `ctx.currentPrice × base.bridge.shares × UNIT_SCALE[units]`, e `null` se il prodotto non è un numero finito e positivo.
  3. `marginOfSafety = computeMarginOfSafety({ intrinsic: intrinsicTriple(chosen.result), crossCheckIntrinsic: chosen.result.crossCheck?.intrinsicPerShare ?? null, samples, marketCap, judgments })`.
  4. `result = applyMarginOfSafety({ ...chosen.result, judgments (la chiave manca quando è null), marginOfSafety, contract: VALUATION_CONTRACT }, marginOfSafety.percent)`.
  5. `failedGates`: i codici `fail` di `checkValuationBridges(result, marginOfSafety.percent, ctx.currentPrice, ctx.currency, ctx.grounding.extract, parseUpdateFacts(claimed.updateNotesMd))`. Il margine passato è quello appena calcolato: con `fairValue` già scontato e un margine diverso, il controllo B (`mosOk`, `postcheck.ts:333`) risalirebbe a un intrinseco sbagliato. Dopo questa spec il controllo B verifica che `intrinsicValue` e `bridge.intrinsicPerShare` dichiarati coincidano entro l'1 %.
  6. `result.run = { samples, failedGates }`.
- **Passo 9**: `finishValuationPhase(claimed, { result, memo, mosPercent: marginOfSafety.percent })`. In `lib/analyses-store.ts:235` la funzione scrive anche la colonna `mosPercent` (modifica C-26); le colonne `fairValue*` continuano a venire da `result.<scenario>.fairValue`, che ora è il prezzo d'acquisto scritto dal server.
- Le fasi del report leggono `claimed.mosPercent`, che a quel punto è quello calcolato (`deep-value-phases.ts:263` e `:285`).

Una ripartenza oltre l'ora rifà la valutazione e riscrive `mosPercent`: il valore rimasto sulla riga dalla run precedente non entra in nessun conto.

### 4.5 La partenza della run e le rotte

- `app/api/ai/deep-value/route.ts`: `newRunSchema` perde `mosPercent`. Zod scarta le chiavi ignote: un corpo che lo manda è accettato e il campo ignorato. L'oggetto `input` (riga 105) non lo porta. `scripts/comparison-run.ts` (09b) toglie `mosPercent: 25` dal corpo del suo comando `run`.
- `lib/analyses-store.ts`: `NewRunInput` e `ResumeInputs` perdono `mosPercent`; `startAnalysisRun` scrive `mosPercent: 0`. Una run in corso non è un'analisi (`isDone`): nessun lettore pesa quello zero.
- `app/api/watchlist/route.ts` e `app/api/watchlist/[id]/route.ts`: `mosPercent` esce dai due schemi Zod (righe 15 e 11), dal `create` (riga 76), dall'`update` (riga 54) e dalla risposta della `GET` (riga 42). La colonna `WatchlistItem.mosPercent` resta nello schema Prisma col suo default e non è letta (T-91). Il commento in testa alla rotta `[id]` dice «update notes».
- `types/watchlist.ts`: `mosPercent` esce dai tre tipi (righe 5, 23, 28).
- `lib/watchlist-mos.ts` e `__tests__/watchlist-mos.test.ts` sono cancellati.

Nessuna DDL.

### 4.6 Le lenti (`app/api/ai/deep-value/verify/route.ts`, `lib/ai/blind-commitment.ts`)

- `pickBlindCommitment`: `hasAllFairValues` diventa `hasAllIntrinsicValues` e cerca `intrinsicValue` numerico nei tre scenari del JSON grezzo. Un blocco col solo `fairValue` non è un impegno: la Fase 2 degrada come oggi.
- `runBlindPhase` (riga 360): `blind = hasFullTriple(clean) && hasDeclaredIntrinsic(clean) ? applyMarginOfSafety(clean, lens.row.mosPercent) : null`. È questo `blind` che va a `saveLensBlind` e nell'evento `done`.
- `runFinalPhase` (riga 533): `parsed` deve passare anche `hasDeclaredIntrinsic`; altrimenti l'errore «I numeri finali non sono arrivati: riprova.», riprovabile. Poi `saveLensResult(…, applyMarginOfSafety(parsed, lens.row.mosPercent))`. `saveLensResult` (`lib/analyses-store.ts:332`) non cambia: scrive nelle colonne `result.<scenario>.fairValue`, che ora è `intrinsic × (1 − margine dell'analisi / 100)`. `saveLensBlind` non scrive colonne di valore e non cambia.
- `buildBlindAssistantTurn(blind, rationale, mosFraction)` ricostruisce il turno nella forma del modello: per ogni scenario `{ intrinsicValue: s.intrinsic ?? grossUpToIntrinsic(s.fairValue, mosFraction), probability, bridge }`, senza `fairValue` né `intrinsic`; il resto del JSON come oggi. Il chiamante passa `lens.row.mosPercent / 100`. Il secondo ramo copre un impegno cieco salvato prima di questa spec, la cui Fase 2 parte dopo.
- `reconcileMessages` (riga 411): la terna `blind` passata a `buildAnalystReconcileUserPrompt` è la stessa, `s.intrinsic ?? grossUpToIntrinsic(s.fairValue, lens.row.mosPercent / 100)` per scenario.
- `components/report/analyst-blind-card.tsx` (righe 89-104): `blindValue` e `finalValue` leggono `intrinsic ?? fairValue` dello scenario (il componente riceve oggi la terna finale come numeri: `components/analyst-panel.tsx:295` passa `finalResult.<s>.intrinsic ?? finalResult.<s>.fairValue`). Su una lente nuova la tabella e `revisions` sono sulla scala intrinseca; su una lente salvata prima restano tutte e due sul prezzo d'acquisto. Lo scarto percentuale non dipende dalla scala.
- `components/analyst-panel.tsx:310` e `:323`: nessuna modifica. I gate ricevono il JSON salvato (con `fairValue` = prezzo d'acquisto) e `mosPercent` dell'analisi.

Una lente lanciata su un'analisi salvata prima di questa spec dichiara l'intrinseco e riceve il margine di quella analisi, scelto allora dall'utente: le sue colonne restano confrontabili con le colonne dell'analisi.

### 4.7 La lettura

- **`readValuation(a, quote)`** (`lib/report/valuation-read.ts`, C-28): `ReadOptions` e il terzo argomento spariscono, anche da `readLatestValuation`. La funzione legge il risultato una volta, `const result = readSavedResult(a.resultJson)`. `mosSource = result?.marginOfSafety ? "analysis" : "user"`. Campo nuovo `marginOfSafety: MarginOfSafety | null` (`result?.marginOfSafety ?? null`). `mosPercent` resta `a.mosPercent ?? 0`. `reliability` resta `null` (09d2).
- **`lib/report/latest-analysis.ts`**: `watchlistBuyTarget(a)` e `digestPriceRead(price, currency, a)` perdono l'argomento del margine.
- **`lib/watchlist-analysis.ts`**: le righe 132-134 chiamano le due funzioni senza `item.mosPercent`; `mosPercent` del `DigestItem` (riga 157) è `(analysis.mosPercent ?? 0) / 100`, il margine dell'analisi come frazione; il commento alle righe 98-100 e quello alle righe 128-131 si riscrivono («the buy target is the analysis's own»).
- **`lib/email.ts`**: il commento del campo `mosPercent` (riga 47) dice «the analysis's margin, a fraction». La riga 276, «Buy target (consenso|analisi base −N%)», non cambia testo: N è ora il margine dell'analisi.
- **`lib/stocks/ticker-summary.ts`** (T-125): `TickerSummaryInput.watchlistItem` → `onWatchlist: boolean`; `TickerSummary.watchlistBuyTarget` → `onWatchlist: boolean`; la riga 197 diventa `if (s.onWatchlist) parts.push("on watchlist")`; il commento in testa (riga 9) perde `watchlistBuyTarget`. `app/api/ai/advisor/route.ts:98` seleziona `{ ticker: true }` e la riga 160 passa `onWatchlist`. `components/hub-client.tsx:167` passa `onWatchlist: false`. In `lib/ai/advisor-prompts.ts:98` la frase «"watchlist target" is the user's own entry price for that ticker.» diventa «"on watchlist" marks a ticker the user is watching for an entry.»

### 4.8 Le pagine, il minimo

| Superficie | Cambia così |
|---|---|
| `components/analyze-client.tsx` | via lo stato `mosPercent`, `mosRef`, la lettura e la scrittura di `sfa:mosPercent` (righe 63, 76, 94, 113-118), lo slider (righe 208-215) e la prop passata al pannello (riga 232). Al posto dello slider una riga di testo, chiave nuova `marginComputedHint`. La chiave `marginOfSafety` è cancellata |
| `components/deep-value-panel.tsx` | la prop `mosPercent` sparisce (righe 47, 94); `runInputs` e il corpo della run non la portano (righe 157, 207, 212); `handleAddToWatchlist` (riga 249) manda `{ ticker, companyName }`; `ReportShell` e `ValuationChecksCard` ricevono `row?.mosPercent ?? 0` (righe 420, 445): il pannello mostra le cifre solo a run finita, quando `row` è la riga riletta |
| `components/use-deep-value-run.ts:37`, `lib/report/deep-value-run.ts:15` | il campo `mosPercent` sparisce dal tipo degli input della run |
| `components/watchlist-client.tsx` | via il campo del margine nel modulo d'aggiunta (riga 119) e in quello di modifica (riga 503) e lo stato che li regge; `readValuation(analysis, { price: currentPrice, currency: priceCurrency })` senza override; l'etichetta «MoS −N%» (riga 337) legge `read.mosPercent`. La chiave `watchlistMosPercent` è cancellata |
| Ogni altra pagina | legge `a.mosPercent`, che su un'analisi nuova è il margine calcolato: nessuna modifica |

`marginComputedHint`: EN «The margin of safety is computed by the analysis: from the width of its scenarios, its cross-check, the spread of its valuations, the company's size and how cyclical and predictable the business is.» IT «Il margine di sicurezza lo calcola l'analisi: dall'ampiezza degli scenari, dal metodo di controllo, dalla dispersione delle valutazioni, dalla dimensione della società e da quanto il business è ciclico e prevedibile.»

## 5. Vincoli e trappole

- **Position-blind** (regola 9): `MosInput` non ha, e non deve mai avere, un campo che venga dall'utente: né posizione, né prezzo di carico, né un margine preferito. Un test di tipo tiene chiuso l'elenco delle chiavi. I due giudizi riguardano l'azienda: il prompt lo dice e vieta il prezzo come motivo.
- **Una valuta sola** (regola 13): la soglia dei 300 milioni si legge nella valuta dell'analisi, senza conversione (T-90); con valute diverse fra prezzo e analisi il fattore non si applica.
- **Golden** (regola 8): si rigenerano (1), (2), (3) ×3, (4), (5), (6) e (8); (7) resta. Il diff atteso: la scomparsa di ogni «margin of safety of N%» e di ogni «buy target» dai prompt di valutazione e lenti, lo scenario con `intrinsicValue`, i controlli 11 e 18, `judgments`, il controllo 5 delle lenti, la riga di `revisions`, «intrinsic values were» nel caso (5), la riga 477 e la sezione 10 nel caso (8). Il golden non passa più `mosPercent` ai builder della valutazione e delle lenti. Trappola CRLF: `AGENTS.md` gotcha #31g.
- **I 240 s** (regola 16): il JSON guadagna `judgments` (tre campi brevi) e il controllo 11 si allunga di circa 150 parole: nessun effetto misurabile. La sola leva resta `VALUATION_DEADLINE_MS` della 09c.
- **Il modello dichiara, il codice verifica**: i due giudizi sono dichiarazioni a livelli chiusi. Il codice non li verifica: li conta a maggioranza sui campioni e li mostra col loro punteggio. È il solo punto del margine che resta un giudizio.
- **Compatibilità**: le colonne `fairValue*` restano prezzi d'acquisto; `grossUpToIntrinsic(fairValue, mosPercent)` continua a dare l'intrinseco per le righe vecchie e nuove.
- **Specchio dei campi** (invariante): nessuna colonna nuova; `judgments`, `marginOfSafety` e `intrinsic` vivono in `resultJson`. Il seed e2e li riceve (§ 6).
- **Watchlist**: le righe esistenti hanno un margine salvato che non si legge più. La produzione è vuota di dati reali fino a fine serie.
- **Skill `/deep-value`**: scrive ancora `fairValue` e un margine dell'utente; il sanificatore la legge col ramo (2) e `mosSource` vale `"user"`. Riallineamento: D-76.
- **Mai a metà**: lo slider tolto dal server e ancora sulla pagina non va in `develop`. La spec si chiude in una sessione (regola 15): l'ordine di § 11 mette server e pagine nello stesso commit.

## 6. Test

Cifre inventate e tonde.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit margine | intrinseco 80/100/130 (ampiezza 0,50), controllo 110, campioni con dispersione 0,10, capitalizzazione 2 miliardi, giudizi medi → 15 | soglia `>=` sull'ampiezza |
| Unit margine | 60/100/145 (0,85), controllo 130, dispersione 0,20, 120 milioni, ciclicità alta, prevedibilità bassa → 50 → **40** | tetto tolto |
| Unit margine | ampiezza 0,80 esatta → +5, non +10; controllo a 0,25 esatto → 0 | soglie invertite |
| Unit margine | capitalizzazione `null` → fattore a 0 punti con `value: null`; un campione solo → `samples_spread` a 0 punti con `value: null` | `null` letto come 0 |
| Unit margine | ciclicità alta/alta/media/media/bassa → `high` (parità: il più prudente); prevedibilità bassa/bassa/alta/alta/media → `low`; nessun giudizio dichiarato → `null` | ordine di prudenza invertito |
| Tipo | `expectTypeOf<keyof MosInput>().toEqualTypeOf<"intrinsic" \| "crossCheckIntrinsic" \| "samples" \| "marketCap" \| "judgments">()`, controllato da `npm run typecheck` | campo `position` aggiunto al tipo |
| Unit margine | `applyMarginOfSafety` a 30 su intrinseco 0,2 → `toBeCloseTo(0.14)`; uno scenario senza `intrinsic` → lancia | arrotondamento a due decimali |
| Sanificatore | `intrinsicValue: 100, fairValue: 70` → `intrinsic` 100, `fairValue` 100; `fairValue: 70, intrinsic: 100` (riga salvata) → tutti e due tenuti; solo `fairValue: 70` → senza `intrinsic`; `marginOfSafety` nel testo del modello → assente | ramo (2) che perde `intrinsic` |
| `readSavedResult` | rilegge `marginOfSafety` ben formato; `percent: 55` o un `code` ignoto → scartato intero | validazione tolta |
| Fase | cinque campioni con giudizi diversi → il risultato salvato ha `judgments` a maggioranza, `marginOfSafety`, `fairValue = intrinsic × (1 − m / 100)`, colonna `mosPercent = m`; `finishValuationPhase` asserito sui suoi argomenti | margine calcolato sul primo campione |
| Fase | un campione col solo `fairValue` è perso (`no_valuation`) e non entra nella mediana | condizione `hasDeclaredIntrinsic` tolta |
| Fase | `checkValuationBridges` riceve `marginOfSafety.percent`; con `mosPercent: 30` già sulla riga (ripartenza) gli stessi `failedGates` | `claimed.mosPercent` passato ai gate |
| Fase | ponte base senza `shares` o `units` assente → `small_cap` 0 punti, `value: null` | `NaN` passato al conto |
| Rotte | `__tests__/deep-value-route.test.ts`: `POST` con `mosPercent: 50` → `startAnalysisRun` senza quel campo. Nuovo `__tests__/watchlist-route.test.ts` (`// @vitest-environment node`, `db` simulato): `POST` con `mosPercent: 0.5` → `create` senza `mosPercent`; `PATCH [id]` con `mosPercent` → 200 e `update` senza `mosPercent`; riga di un altro utente → 404 | schema che lo accetta |
| Lenti | `verify-route.test.ts`: lente con intrinseco base 120 su analisi a margine 30 → `saveLensResult` riceve `base.fairValue` 84 e `base.intrinsic` 120; `saveLensBlind` riceve lo stesso; un blocco finale col solo `fairValue` → errore riprovabile | margine non applicato al JSON |
| Lenti | `buildBlindAssistantTurn` su un impegno salvato (`fairValue` 84, `intrinsic` 120) → il turno ha `"intrinsicValue": 120` e nessun `fairValue`; su uno vecchio (`fairValue` 75, margine 25) → `"intrinsicValue": 100` | forma salvata rimandata al modello |
| Lenti | `analyst-panel.test.tsx`: su una lente con margine 30 il controllo B dei gate lato client è vero | `fairValue` = intrinseco nel JSON salvato |
| Lettura | `valuation-read.test.ts`: analisi con `marginOfSafety` → `mosSource: "analysis"` e il campo valorizzato; analisi vecchia → `"user"`, `null`. I test della 09a sull'override del margine sono cancellati | `mosSource` fisso |
| Riepilogo | `ticker-summary.test.ts`, `advisor-route-summaries.test.ts`: `onWatchlist: true` → la riga contiene `on watchlist` e non `watchlist target` | — |
| Digest | `email-digest-currency.test.ts`: la riga «Buy target» porta il margine dell'analisi (30), non quello della riga della watchlist | `item.mosPercent` letto |
| Contratto prompt | il testo dei builder della valutazione e delle lenti, costruito con report, dataset e note vuoti, non contiene «margin of safety of» né «buy target» (senza distinzione di maiuscole); il report contiene «computed by the tool» | — |
| Golden | (1), (2), (3) ×3, (4), (5), (6), (8) rigenerati, diff letto | — |
| Componenti | `/analyze` senza slider e con `marginComputedHint`; watchlist senza campo del margine; `deep-value-panel-watchlist.test.tsx`: il corpo della `POST` non ha `mosPercent` | — |
| e2e | il flusso della watchlist aggiunge e modifica una riga senza margine; le pagine esistenti restano verdi | — |

**Seed dopo la 09d1** (`scripts/seed-e2e.ts`): `IDS.analysisGrounded` (FNCT.MI) diventa un'analisi nuova. `resultJson`: ogni scenario con `intrinsic` e `fairValue = intrinsic × 0,80` (base: `intrinsic` 12,9, `fairValue` 10,32); `judgments: { cyclicality: "medium", predictability: "medium", note: "…" }`; `marginOfSafety: { percent: 20, factors: [base 15, scenario_width 5 con la sua ampiezza, gli altri cinque a 0] }`; la terna si sceglie con ampiezza fra 0,5 e 0,8; colonna `mosPercent: 20`, colonne `fairValue*` uguali ai `fairValue` del JSON; `run` della 09c invariato. L'analisi del panel (ORNT) resta nel formato vecchio, margine 25 dell'utente: è la fixture del criterio 7. Le righe della watchlist del seed di FNCT.MI e di ORNT prendono `mosPercent: 0.1` nella colonna, che non è più letta: un lettore rimasto sulla colonna mostrerebbe 10 al posto di 20 e di 25, e l'e2e della watchlist lo asserisce. **Schermate**: cambiano `analysis-grounded` (e `-print`), la watchlist e `/analyze`; si rigenerano con `npx playwright test e2e/visual.spec.ts --project=visual-desktop --project=visual-phone -g "analysis-grounded|watchlist|analyze" --update-snapshots`, e il diff delle immagini si guarda prima di tenerle.

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; schermate rigenerate prima del cambio | verde |
| B | seed nuovo: l'analisi nuova (FNCT.MI) e la vecchia (ORNT) sullo stesso utente | lette dal DB: `mosPercent` 20 e 25 |
| C | script Playwright (headed): `/analyze` non ha lo slider e mostra la riga d'aiuto; la watchlist non ha il campo del margine e mostra «MoS −20%» su FNCT.MI e «MoS −25%» su ORNT (il margine delle analisi, non lo 0,1 della colonna); la pagina dell'analisi nuova mostra «Buy Target (−20% MoS)» coi valori del seed | come dichiarato |
| D | sotto la UI: le tre rotte ignorano `mosPercent` (riga letta dal DB dopo la chiamata); col server finto della 09c una run intera scrive `mosPercent` calcolato, `marginOfSafety` e le colonne `fairValue*` uguali a `intrinsic × (1 − m / 100)`; una lente sul server finto scrive colonne col margine dell'analisi | come dichiarato |
| E | la watchlist di un altro utente non si modifica (404, riga invariata) | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: `/analyze` senza slider; la watchlist senza margine; la sezione 10 del report di ZEST.MI che nomina i fattori; il digest in anteprima (script `tsx` che stampa `renderWatchlistDigestHtml`, il cron non si lancia); phone | — |
| G | ripristino | — |

**La run di confronto (regola 17), in due parti.** Le cifre misurate vanno in `misure-09d1.md` nella cartella del giro (T-101), mai nel repo.

1. **Senza richieste nuove** (T-127). `scripts/comparison-run.ts` guadagna il comando `margin <cartella>`: legge ogni `<TICKER>-run<N>.json` della cartella, raggruppa per ticker e, per ogni run, stampa in JSON il margine e i fattori di `computeMarginOfSafety` con: `intrinsic` = `derived.result.<scenario>.bridge.intrinsicPerShare`; `crossCheckIntrinsic` = `derived.result.crossCheck.intrinsicPerShare`; `samples` = le terne intrinseche delle cinque run del ticker; `marketCap` = `derived.price × derived.result.base.bridge.shares × UNIT_SCALE[derived.result.units]`; `judgments: null`. Stampa anche il verdetto di `getVerdict(prezzo, base × (1 − m / 100), base)` a margine 25 e al margine nuovo. Nessun database, nessuna rete, nessuna cifra nel file. L'esito deve essere uguale, run per run, a `revisione2.json.mosDeciso[ticker].mos` (CE.MI 20–25, G.MI 20–25, ENAV.MI 15–20, RACE.MI 25–30, ZEST.MI 30) e a `verdettiCambiati: 0` su 25. Una differenza è un errore di implementazione della regola, non una misura nuova: si corregge il codice.
2. **Una run reale su ZEST.MI** con `scripts/comparison-run.ts`: `import` del dataset di `ZEST.MI-run1.json`, `run ZEST.MI <datasetId>` (cinque campioni, senza lenti), `export <analysisId> ZEST.MI-09d1.json`. Ticker e OK dell'owner prima della run; costo stimato **2,0–2,8 $** a listino.

| Cifra | Nel giro (margine 25 %) | Atteso, dichiarato prima |
|---|---|---|
| Margine di ZEST.MI | 25, scelto dall'utente | 30–40: 30 dalle misure (ampiezza 0,84–1,12 del base nelle cinque run, capitalizzazione sotto 300 milioni), fino a +10 dai due giudizi. Sotto 30 o sopra 40 è un rilievo |
| Prezzo d'acquisto base di ZEST.MI | 0,0909 (0,1212 × 0,75) | fra 0,0727 e 0,0848 a parità di intrinseco |
| Prezzo d'acquisto base contro il ribassista | sotto il ribassista in 13 run su 25 | sulla run di ZEST.MI: annotato, col rapporto fra i due |
| I due giudizi nei cinque campioni | non esistono | annotati: quanti campioni concordano su ognuno. Una divisione 3 a 2 è la misura che i livelli del prompt non sono abbastanza chiusi: si scrive in `misure-09d1.md` e nella frase d'esito dell'indice |

## 8. Messa in esercizio

Nessuna migrazione. Le analisi salvate tengono il loro margine. Le righe della watchlist perdono l'effetto del loro margine dal primo deploy: l'owner lo sa (D-178). La prima analisi nuova è il controllo: `SELECT mosPercent, json_extract(resultJson, '$.marginOfSafety.percent') FROM Analysis ORDER BY createdAt DESC LIMIT 1;` rende due numeri uguali, fra 15 e 40.

## 9. Documentazione

Misure d'inizio: quelle lasciate dalla 09c; si rimisurano a inizio sessione.

- `doc/guide/valutazione.md`: § 1.2 (il blocco JSON: `intrinsicValue` dal modello, `intrinsic` e `fairValue` salvati, `judgments`, `marginOfSafety`), § 2.4 (chi scrive il prezzo d'acquisto; la regola del margine in una tabella di sette righe), § 2.6 (position-blind: il margine dipende solo dal titolo), § 3 (le lenti dichiarano l'intrinseco e prendono il margine dell'analisi), § 4 (il controllo 11 riscritto). Saldo ≤ +8, togliendo il testo sullo slider e sul margine per riga.
- `doc/guide/monitor.md`: la watchlist senza margine; il digest col margine dell'analisi (saldo ≤ 0). `doc/guide/advisor.md`: `on watchlist` nella riga del riepilogo (saldo 0). `doc/guide/shell.md § Deep Dive`: via lo slider (saldo ≤ 0).
- `AGENTS.md`: il gotcha #33 (il margine della watchlist è una frazione) è ritirato e la sua riga dice che il margine è del codice; `§ AI Integration`, riga Position-blind: `MosInput` non ha campi dell'utente; `§ Directory Structure`: `margin-of-safety.ts`, `units.ts` nella riga `report/`. Saldo zero.
- `CLAUDE.md`, per sezione: «Last Updated» sostituita (≤ 1.100 caratteri, saldo ≈ 0); «Not yet present»: +1 riga, «No list of the margin of safety's factors on any page: the report's section 10 names them; spec 09d2 adds the card (spec 09d1)» (≈ +135), +1 riga, «`WatchlistItem.mosPercent` is still a column, no longer read (spec 09d1)» (≈ +75). «Hard invariants»: nessuna modifica. Saldo atteso ≈ +210.
- `README.md`, `PRODUCT.md`: dove nominano lo slider del margine.
- Indice: stato, C-31 «in codice dal …» per la parte di questa spec, C-12, C-26, C-28 e C-30 aggiornati; la frase con l'esito della run di confronto.

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| La card del margine coi fattori, «scelto dall'utente» sulle analisi vecchie | 09d2 |
| L'affidabilità, le tre cifre significative, l'intervallo dei campioni | 09d2 |
| Le lenti fuori dalla base del verdetto | 09e |
| Togliere la colonna `WatchlistItem.mosPercent` | `CLAUDE.md § Not yet present` (T-91) |
| Verificare in codice i due giudizi (caduta picco–minimo dal dataset) | nessuno: restano dichiarati e contati a maggioranza; la run di confronto misura quanto concordano |
| Le probabilità nel margine | nessuno: non entrano in nessuna decisione (revisione, R-11) |

## 11. Prompt per implementarla

> Modello: Claude Opus 5.5, effort `medium` (attraversa prompt, sanificatore, fase, store e lenti; il contratto e i numeri della regola sono decisi, ogni criterio è chiuso da un test o dalla run di confronto). Taglia: L (circa 30 file di codice e 25 di test toccati, 3 file nuovi, 2 cancellati). Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09d1-margine-calcolato.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-177, D-178,
  D-185, D-189, D-192, T-89, T-90, T-91, T-93, T-101, T-118, T-120…T-128, C-12, C-26, C-28,
  C-30, C-31 e le regole 1, 8, 9, 13, 16 e 17 di § 7; del documento
  doc/evoluzioni/09-revisione-del-modello.md il paragrafo 2.5; nella cartella del giro,
  misure-09c.md (l'esito della run di confronto della 09c)
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 1.2,
  § 2.4, § 2.6, § 3, § 4), doc/guide/monitor.md, doc/guide/advisor.md, doc/guide/shell.md,
  doc/guide/collaudo.md (§ 6)
- Tocca la UI (lo slider e un campo tolti, una riga d'aiuto): leggi DESIGN.md e PRODUCT.md
  prima di disegnare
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
il branch di sessione da lì (feature/computed-margin da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): readValuation e grossUpTriple (09a),
readSavedResult, VALUATION_CONTRACT e scripts/comparison-run.ts (09b), pickMedianSample,
intrinsicTriple, samplesSpread e runOneSample (09c), scenarioJsonLine, priceClauses,
ANALYTICAL_RIGOR_BLOCK, sanitizeScenario, finishValuationPhase, startAnalysisRun,
newRunSchema, saveLensBlind, saveLensResult, pickBlindCommitment, buildBlindAssistantTurn,
reconcileMessages, checkValuationBridges, UNIT_SCALE, watchlistBuyTarget, digestPriceRead,
toWatchlistMosFraction, formatTickerSummaryForPrompt, TickerSummaryInput.

Ordine: (1) baseline e schermate; (2) margin-of-safety e units coi test e le mutazioni, una
alla volta; (3) tipi, sanificatore, readSavedResult, hasDeclaredIntrinsic; (4) prompt,
contratto e golden (1)-(6) e (8): il diff lo leggi a mano e me lo riassumi; (5) la fase
valuation, la partenza della run, lo store; (6) le lenti: rotta, blind-commitment, card;
(7) le rotte della watchlist e i tipi; (8) readValuation, latest-analysis, il digest, il
riepilogo per ticker e la rotta dell'Advisor; (9) le pagine di § 4.8; (10) seed, e2e e
schermate; (11) collaudo § 7 una fase per messaggio; la run di confronto: prima il comando
margin sulle 25 run, poi mi chiedi l'OK per la run su ZEST.MI; le cifre vanno in
misure-09d1.md nella cartella del giro, mai nel repo; (12) npm run ci:local; (13) documenti
di § 9 misurati (valutazione.md sotto 400 righe, CLAUDE.md per sezione); (14) SESSION_NOTES
nelle destinazioni, riassunto del diff e delle cifre contro le attese, poi il mio OK per il
commit "feat: margin of safety computed by code, no user margin".
Mai la produzione.
```
