# 09c — Cinque valutazioni sulla stessa nota web, vale la run mediana; il report in 1–4 e 5–10

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.1, § 2.8, proposta 3); riletta in modo adversariale il 2026-11-29: 30 rilievi, 8 decisioni (D-192, D-203, T-107…T-111, T-122).
> **Branch**: `feature/valuation-samples` da `develop`. **Dipende da**: 09b (il JSON dei campioni è quello nuovo; `parseUpdateFacts`, `readSavedResult`, `contract`, i gate di conto, `scripts/comparison-run.ts`). **La leggono**: 09d1 (`pickMedianSample`, i giudizi a maggioranza), 09d2 (dispersione, intervallo dei campioni, affidabilità), 09e, 09f (`run.profile`).
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-121 (chiusa), D-137, D-179, D-184, D-192, D-203; scelte T-1, T-85, T-86, T-87, T-88, T-101, T-107, T-108, T-109, T-110, T-111, T-118, T-120, T-122; contratto C-30; regole § 7: 8, 16, 17.

## 1. Il problema oggi (prove, commit `0590986`; cifre da `confronto.json`, `revisione.json`, `revisione3.json`)

| Che cosa si misura | CE.MI | G.MI | ENAV.MI | RACE.MI | ZEST.MI | Rilievo |
|---|---|---|---|---|---|---|
| Dispersione della base intrinseca su 5 run, `(max − min) / mediana` | 19,0 % | 17,7 % | 9,6 % | 29,4 % | 12,4 % | R-12 |
| Dispersione della mediana di 3 run (tutte le terne) | 5,4 % | 8,4 % | 8,5 % | 4,6 % | 7,2 % | § 2.8 |
| Dispersione della mediana di 4 run | 2,7 % | 4,2 % | 4,2 % | 2,3 % | 3,6 % | § 2.8 |

Il verdetto cambia in una run su cinque su due ticker; con la mediana di tre o più non cambia mai. Le cinque run del giro non avevano lo stesso input (ognuna la sua nota web: R-25), quindi quanta dispersione sia del modello e quanta della nota non è misurato.

Nel codice una valutazione è una chiamata sola: `runValuationPhase` (`lib/ai/deep-value-phases.ts:198-245`) chiama `runStreamWithToolLoop` una volta, senza `cache_control`, e salva ciò che arriva. Costo e durata misurati di quella chiamata: 0,24–0,35 $, mediana 81–129 s, massimo 177 s su 25 run.

Secondo problema, stessa sessione perché tocca le stesse fasi: la prima metà del report (sezioni 1–5) usa 10.783–14.581 token di output su 16.000 (91 % nel caso peggiore, R-23); la seconda 7.789–11.374. Le sezioni 1–5 sono il 51–60 % del testo (mediana 56 %); le sezioni 1–4 il 44–54 % (mediana 49 %); la sezione 5 da sola il 6–9 %.

## 2. Obiettivo e criteri di accettazione

Su un modello Claude la fase `valuation` fa cinque valutazioni in parallelo sullo stesso prompt e tiene per intero (JSON e razionale) quella con la base intrinseca mediana; il riassunto delle cinque resta nel risultato. Su DeepSeek resta una valutazione sola (D-192). Il report si divide in 1–4 e 5–10.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `pickMedianSample`, `samplesSpread`, `intrinsicTriple` e `valuationSampleCount` in `lib/report/valuation-samples.ts`, puri | `__tests__/valuation-samples.test.ts` |
| 2 | Su Claude la fase lancia 5 chiamate: la prima da sola, le altre quattro al suo primo evento (o alla sua fine, se cade prima); tutte con lo stesso prompt e `cache_control` | `deep-value-phases.test.ts` col client finto |
| 3 | Vale il campione mediano; pari → il più basso dei due centrali; meno di 3 validi → fase fallita | stesso file |
| 4 | A 200 s dall'inizio della fase le chiamate ancora aperte sono interrotte, anche sullo stream beta di Opus 5.5, e si decide coi campioni arrivati | stesso file, timer finti; `tool-loop.test.ts` |
| 5 | `resultJson.run = { samples, failedGates }` è scritto dal server; un `run` scritto dal modello (valutazione o lente) non arriva mai al risultato; lo rilegge solo `readSavedResult` | `deep-value-phases.test.ts`, `parse-deep-value-json.test.ts` |
| 6 | Il client riceve `{ type: "sample", done, total }` e il pannello mostra «valutazione 3 di 5» | `use-deep-value-run.test.tsx`, `deep-value-panel.test.tsx` |
| 7 | Ogni riga di consumo nel log porta l'indice del campione; ogni campione, arrivato o perso, scrive una riga `[valuation-sample]` | `deep-value-phases.test.ts`, `tool-loop.test.ts` |
| 8 | Il report: prima risposta sezioni 1–4, seconda 5–10, nelle tre stringhe che lo dicono; il prompt del report non riceve `run` (D-203) | `deep-value-prompts-contract.test.ts`; golden (8) rigenerato |
| 9 | Una riga salvata prima (senza `run`) si legge come oggi | `valuation-checks-card.test.tsx` con una fixture senza `run` |
| 10 | Su DeepSeek una chiamata sola, senza scadenza, `run.samples` di un elemento | `deep-value-phases.test.ts` |
| 11 | **Run di confronto** (§ 7): dispersione dei cinque campioni e distanza fra due mediane, contro le cifre del giro; nessuna fase oltre 240 s; `cache_read` > 0 sui campioni 2–5 | export nella cartella del giro |

## 3. Decisioni

Già prese: D-179 (cinque, la mediana; costo accettato), T-85 (cinque chiamate dentro la sola richiesta `valuation`; scadenza a 200 s), T-86, T-87 (solo il riassunto nel risultato; nessuna colonna), T-88. Dalla lettura adversariale del 2026-11-29:

- **D-192**: su DeepSeek la valutazione fa **un solo campione**, come oggi: nessuna scadenza, `run.samples` di un elemento, nessuna mediana né dispersione. La durata di una valutazione DeepSeek non è misurata e il credito è poco: nessuna run DeepSeek nel collaudo.
- **D-203**: il prompt del report riceve solo la valutazione scelta: il `FIXED VALUATION` esce senza la chiave `run`.
- **T-107** (valute discordi fra i campioni): si ordinano solo campioni con la stessa `currency`. Vale il gruppo più numeroso, se ha almeno `MIN_VALID_SAMPLES` campioni. Due gruppi pari in testa, o un gruppo più numeroso sotto il minimo: la fase fallisce, riprovabile. Un campione senza `currency` non è valido.
- **T-108**: la sola leva dei 240 s è la scadenza. Meno di quattro campioni su cinque entro la scadenza nella run di confronto è un rilievo scritto, non una leva sull'effort.
- **T-109**: un 429 su un campione non cambia nulla nel codice: il campione è perso e il log lo dice. Un 429 nella run di confronto è un rilievo scritto.
- **T-110**: `RunFacts` resta `{ samples, failedGates }`: non registra i campioni tentati né perché uno è caduto (lo dice il log).
- **T-111**: nella run di confronto il verdetto delle due analisi di un ticker si ricalcola su **un solo prezzo**, il `priceAtAnalysis` della prima: due run in ore diverse non confondono la mediana col prezzo.
- **T-122**: `pickMedianSample(candidates, mosFraction, minValid?)` prende qui il margine; la 09d1, dove i campioni dichiarano il solo intrinseco, toglie `mosFraction`.

Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- **Campione valido** = JSON letto, terna completa, `currency` dichiarata, fine normale del turno (`classifyValuationEnd`). I gate non decidono la validità: un conto che non torna abbassa l'affidabilità (09d2), non scarta il campione. Un campione servito dal modello di riserva resta valido, come oggi la valutazione unica.
- **Si ordina per base intrinseca** (`base.bridge.intrinsicPerShare`, o la risalita dal `fairValue` se manca): è la cifra su cui si misura il verdetto. I candidati entrano in ordine di indice (1…5): a basi uguali vince l'indice più basso.
- **Un ritentativo rifà tutte e cinque**: nessun campione parziale è salvato.
- **Tutti i campioni persi per lo stesso motivo** (tutti rifiutati, o tutti tagliati da `max_tokens`): la fase fallisce con quel motivo, e un rifiuto resta non riprovabile come oggi. Motivi misti: `no_valuation`, riprovabile.
- La riga «5 valutazioni» sulla card dei controlli è provvisoria: la 09d2 la sostituisce con l'intervallo accanto alle cifre (D-187).
- Un client col JavaScript di prima che riceve l'evento `sample` lo legge come errore finché non arriva `done`, che lo sovrascrive (`use-deep-value-run.ts:135-137`): accettato, la produzione si aggiorna una volta a fine serie (D-159).

## 4. La soluzione

### 4.1 `lib/report/valuation-samples.ts` (C-30, puro)

```ts
import type { AnalystResult } from "@/components/report/types";
import { grossUpToIntrinsic, type Triple } from "@/lib/report/valuation";
import { AI_MODEL_CATALOG, type AiModelId } from "@/types/ai-settings";

export const VALUATION_SAMPLES = 5;
export const MIN_VALID_SAMPLES = 3;

/** How many valuations a run makes: five on Claude, one on any other provider, whose
 *  valuation has never been timed and has no prompt cache to share. */
export function valuationSampleCount(model: AiModelId): number {
  return AI_MODEL_CATALOG[model].provider === "anthropic" ? VALUATION_SAMPLES : 1;
}

/** One valuation of the run, as the row keeps it: the method and the INTRINSIC triple. */
export type ValuationSample = { method: string; bear: number; base: number; bull: number };

/** A scenario's intrinsic value: the bridge's own figure, or the buy target grossed up. */
export function intrinsicTriple(result: AnalystResult, mosFraction: number): Triple {
  const of = (s: AnalystResult["base"]) => s.bridge?.intrinsicPerShare ?? grossUpToIntrinsic(s.fairValue, mosFraction);
  return { bear: of(result.bear), base: of(result.base), bull: of(result.bull) };
}

/** The candidate whose base is the median of the valid ones, with every sample's summary
 *  sorted by base. With an even count the LOWER of the two central ones: the prudent side.
 *  On equal bases the earlier candidate comes first (the sort is stable and the caller
 *  passes the candidates by index). null under `minValid`. */
export function pickMedianSample<T extends { result: AnalystResult }>(
  candidates: T[],
  mosFraction: number,
  minValid: number = MIN_VALID_SAMPLES
): { chosen: T; samples: ValuationSample[] } | null {
  if (candidates.length < minValid || candidates.length === 0) return null;
  const sorted = candidates
    .map((c) => ({ c, t: intrinsicTriple(c.result, mosFraction) }))
    .sort((a, b) => a.t.base - b.t.base);
  const chosen = sorted[Math.floor((sorted.length - 1) / 2)].c;
  return { chosen, samples: sorted.map(({ c, t }) => ({ method: c.result.method, ...t })) };
}

/** (max − min) / |median| of the samples' bases: the definition of the 2026-11-28 measure
 *  (confronto.mjs), so the two are comparable. null under two samples or on a zero median. */
export function samplesSpread(samples: ValuationSample[]): number | null {
  if (samples.length < 2) return null;
  const bases = samples.map((s) => s.base).sort((a, b) => a - b);
  const mid = bases.length / 2;
  const median = bases.length % 2 ? bases[Math.floor(mid)] : (bases[mid - 1] + bases[mid]) / 2;
  return median === 0 ? null : (bases[bases.length - 1] - bases[0]) / Math.abs(median);
}
```

In `components/report/types.ts`: `export type RunFacts = { samples: ValuationSample[]; failedGates: GateCode[] }` e `run?: RunFacts` su `DeepValueResult`.

**Chi scrive e chi legge `run`** (T-120, come `contract` nella 09b):

- Lo scrive solo `runValuationPhase` (§ 4.2, passo 8).
- `sanitizeDeepValueResult` **non lo copia mai**: un blocco del modello che scrive `"run"`, in una valutazione o in una lente, non lo porta nel risultato. Nessun `delete` nella fase: `parseDeepValueJson` lo ha già lasciato fuori.
- `readSavedResult` (09b) lo rilegge dalla colonna quando è ben formato: `samples` è un array da 1 a 5 voci, ognuna con `method` stringa e `bear`, `base`, `bull` numeri finiti; `failedGates` è un array di soli codici di `GateCode`. Un `run` malformato in un punto solo è scartato intero.

### 4.2 La fase (`lib/ai/deep-value-phases.ts`)

```ts
export const VALUATION_DEADLINE_MS = 200_000;

type Candidate = { index: number; result: AnalystResult; memo: string; stopReason: string | null; servedBy: string | null };
type SampleOutcome =
  | { ok: true; candidate: Candidate }
  | { ok: false; index: number; reason: "refusal" | "max_tokens" | "no_valuation" | "deadline" | "error" };

async function runOneSample(
  ctx: PhaseContext,
  params: StreamParams,
  index: number,
  signal: AbortSignal | undefined,
  onFirstEvent?: () => void
): Promise<SampleOutcome> {
  const started = Date.now();
  try {
    const turn = await runStreamWithToolLoop(getAiClient(params.model as AiModelId), params, () => {}, 1, {
      signal, onFirstEvent, logLabel: `sample ${index}`,
    });
    const result = parseDeepValueJson(turn.text);
    const full = hasFullTriple(result);
    const end = classifyValuationEnd({ stopReason: turn.stopReason, hasTriple: full });
    console.info("[valuation-sample]", ctx.claimed.id, index, `${Date.now() - started}ms`, turn.stopReason, turn.servedBy ?? "-", JSON.stringify(result));
    if (end.kind === "failed") return { ok: false, index, reason: end.reason };
    if (!full || !result.currency) return { ok: false, index, reason: "no_valuation" };
    return { ok: true, candidate: { index, result, memo: stripJsonBlock(turn.text).trim(), stopReason: turn.stopReason, servedBy: turn.servedBy } };
  } catch (err) {
    const reason = signal?.aborted ? "deadline" : "error";
    console.warn("[valuation-sample]", ctx.claimed.id, index, "lost", `${Date.now() - started}ms`, reason, reason === "error" ? err : "");
    return { ok: false, index, reason };
  }
}
```

`runValuationPhase` diventa:

1. Costruisce **una volta** `params` (sistema, messaggio utente, `max_tokens: 32000`, `...buildPromptCacheParam(settings.model)`): byte per byte uguali per ogni campione. `const count = valuationSampleCount(settings.model)`.
2. **Con `count === 1`** (DeepSeek, D-192): un solo `runOneSample(ctx, params, 1, undefined)`, nessuna scadenza, nessun evento `sample`; poi dal passo 6 con `minValid = 1`.
3. **Con `count === 5`**: la scadenza è `const deadline = new AbortController(); const timer = setTimeout(() => deadline.abort(), VALUATION_DEADLINE_MS)`, con `clearTimeout(timer)` in un `finally` a fine fase (non `AbortSignal.timeout`: i timer finti di Vitest non lo governano). I campioni ricevono `deadline.signal`.
4. Lancia il campione 1 con `onFirstEvent` che risolve una promessa `firstStarted`. Aspetta `Promise.race([firstStarted, la promessa del campione 1])`: la cache del prompt è leggibile solo dopo l'inizio della prima risposta, e quattro chiamate partite insieme la scriverebbero quattro volte. Se il campione 1 cade prima di qualsiasi evento (un 429, un 529), la gara la vince la sua fine e i campioni 2–5 partono lo stesso.
5. Lancia i campioni 2–5. A ogni campione concluso (valido o no) manda `ch.send({ type: "sample", done, total: count })`. Poi `await Promise.all(...)`: ognuno finisce da sé o è interrotto dalla scadenza.
6. **Il gruppo di valuta** (T-107): i candidati validi, in ordine di indice, si raggruppano per `currency` con `sameCurrency` (`lib/grounding/currency.ts`). Vale il gruppo più numeroso. Se due gruppi sono pari in testa, o se il gruppo ha meno di `minValid` campioni, la fase fallisce (passo 7).
7. `pickMedianSample(group, claimed.mosPercent / 100, minValid)`. `null`, o il fallimento del passo 6 → la fase fallisce: se **tutti** i campioni lanciati sono persi con lo stesso motivo `refusal` o `max_tokens`, con quel motivo e la sua riprovabilità (`classifyValuationEnd`: il rifiuto non è riprovabile); altrimenti `{ kind: "failed", reason: "no_valuation", retryable: true }`.
8. Sul risultato scelto: `contract: VALUATION_CONTRACT` (09b) e `run = { samples, failedGates }`. `failedGates` sono i codici con stato `fail` di `checkValuationBridges({ ...chosen.result, contract: VALUATION_CONTRACT }, claimed.mosPercent, ctx.currentPrice, ctx.currency, ctx.grounding.extract, parseUpdateFacts(claimed.updateNotesMd))`; se la funzione rende `null`, `failedGates` è `[]`. È il quarto chiamante di `checkValuationBridges` (tabella della 09b § 4.5), il solo sul server.
9. `finishValuationPhase(claimed, { result, memo })` come oggi, poi `done`. `runValuationPhase` rende lo `stopReason` del campione scelto, o il motivo del fallimento (va nella riga `[ai-run]`).

`lib/ai/tool-loop.ts`:

- esporta `type StreamParams` (oggi locale alla riga 47): `runOneSample` lo importa.
- `ToolLoopOptions` guadagna tre campi opzionali. `signal?: AbortSignal`: arriva a `openStream`, che lo passa come opzione di richiesta a **entrambi** i rami, `client.messages.stream(params, { signal })` e `client.beta.messages.stream({ … }, { signal })` (Opus 5.5 e Sonnet 5.5, i modelli col fallback lato server, passano dal secondo: senza, la scadenza non interromperebbe il modello di default). `onFirstEvent?: () => void`: chiamato una volta, al primo evento dello stream del primo giro. `logLabel?: string`: le righe diventano `[tool-loop] sample 3 round 1 usage: …` e `[tool-loop] sample 3 round 1: … declined, served by …` (`logRoundUsage` e `logFallback`); senza etichetta restano come sono, e i lettori del log esistenti non cambiano.

`types/ai-run.ts`: `AiRunEvent` + `{ type: "sample"; done: number; total: number }`.

### 4.3 Il client

- `components/use-deep-value-run.ts`: l'evento `sample` aggiorna uno stato `samples: { done, total } | null`, azzerato all'apertura di ogni fase. `DEEP_VALUE_PHASE_TYPICAL_SECONDS.valuation` (oggi 210) prende la mediana misurata nella run di confronto; `deep-value-panel.test.tsx:91`, che asserisce i minuti di quella costante, segue.
- `components/deep-value-panel.tsx`: nella riga della fase `valuation` in corso, accanto ai secondi trascorsi (`${elapsed} s`), «valutazione 3 di 5» / «valuation 3 of 5». Chiave nuova `valuationSampleProgress` in EN e IT, coi segnaposto `{done}` e `{total}` sostituiti nel componente con `.replace`, come `runPhaseTypical` (T-118). Con `total` 1 non si mostra nulla. Nessun testo trasmesso: la valutazione non trasmette nulla, come oggi.
- `components/report/valuation-checks-card.tsx`: in testa, quando `result.run` ha almeno due campioni, una riga resa da `runSamplesLine(run: RunFacts, template: string): string` (stesso file, esportata per il test). Chiave nuova `runSamplesLine`: «{count} valuations · intrinsic base {low} to {high} (spread {pct}) · {methods}» / «{count} valutazioni · base intrinseca da {low} a {high} (scarto {pct}) · {methods}». `count` è `run.samples.length`; `low` e `high` la base minima e massima con due decimali (`toFixed(2)`; la 09d2 le porta a tre cifre significative); `pct` è `samplesSpread` in percento a una cifra decimale, «—» quando è `null`; `methods` elenca i metodi per conteggio decrescente, «P/B ×3 · P/E ×2». Esempio: «5 valutazioni · base intrinseca da 40.00 a 52.00 (scarto 26.1%) · EV/EBITDA ×5». La riga compare dovunque c'è la card: pagina salvata e pannello live. Su phone va a capo (nessun `whitespace-nowrap`); nella stampa resta.

### 4.4 Il report in 1–4 e 5–10 (T-88)

Le stringhe che dicono dove si divide il report sono **tre**, più due commenti.

`buildReportSystemPrompt`, sezione «Two answers» (riga 481), per intero:

````text
## Two answers
You write sections 1–4 in your first answer and sections 5–10 in your second. Start each answer with the exact line:
<!--report-->
Anything before it is discarded. Then write that answer's sections straight through, each under its numbered heading (## 1. … ## 10.), and nothing else: no JSON block.
````

`buildReportUserPrompt`, ultima riga (riga 535):

````text
Write sections 1 to 4 now, in ${language}.
````

`buildReportContinuationPrompt` (riga 540), per intero:

````text
Continue with sections 5 to 10, in ${language}, then the disclaimer. Do not repeat or revise sections 1–4.
````

Il docstring di `buildReportSystemPrompt` (riga 465, «sections 1-5 in the first answer») e i commenti di `runReportPart` («sections 1-5», «Five sections of a report») si aggiornano; `max_tokens` resta 16.000 per metà. `checkReportStructure` non cambia: conta le dieci sezioni sul report intero. I tre scenari (5, 6, 7) finiscono nella stessa risposta.

**Il report non riceve `run`** (D-203). `runReportPart` passa a `buildReportUserPrompt` `resultJson: resultJsonForPrompt(claimed.resultJson)`, la stessa stringa nelle due metà. `resultJsonForPrompt(resultJson: string): string` (nuova, `lib/report/parse-deep-value-json.ts`) rilegge il JSON, toglie la chiave `run` e lo riscrive; un JSON che non si legge torna com'è. `withResultFence` tiene il risultato intero: è la colonna, non il prompt.

Nessuna DDL.

## 5. Vincoli e trappole

- **I 240 s** (regola 16): le cinque chiamate sono in parallelo, quindi la fase dura quanto la più lenta più l'attesa del primo evento. **Leva dichiarata, la sola**: `VALUATION_DEADLINE_MS = 200_000` (T-108). `maxDuration` resta 300. Su DeepSeek una chiamata sola senza scadenza, come oggi: la sua durata resta una stima (D-135).
- **Limiti di frequenza**: cinque chiamate Opus insieme con 5.000–19.000 token di output ciascuna. Un 429 che l'SDK non recupera è un campione perso, non una fase fallita; il log lo dice (T-109).
- **Cache del prompt**: funziona solo se i cinque prompt sono identici byte per byte. Nessuna data «adesso», nessun indice del campione nel prompt.
- **Position-blind**: i prompt della valutazione non cambiano. Quelli del report cambiano nelle tre stringhe di § 4.4 e non ricevono `run`. Nessun campione vede gli altri.
- **Una valuta sola**: la mediana confronta cifre della stessa analisi, nella stessa valuta; i campioni di un'altra valuta rispetto al gruppo più numeroso sono scartati (T-107), col confronto di `sameCurrency` (`GBp` non è `GBP`). Nessuna conversione.
- **Il modello dichiara, il codice verifica**: `run` lo scrive solo il server. La mediana è una scelta fra campioni interi, mai una media di cifre: il JSON salvato è quello di una valutazione vera, coi suoi ponti che tornano.
- **Golden** (regola 8): si rigenera solo il caso (8), che fissa `buildReportSystemPrompt` e `buildReportUserPrompt`; il diff atteso sono le stringhe di § 4.4. Il `RESULT_JSON` del golden non ha `run`: il golden non vede D-203, lo copre il test di contratto.
- **Test esistenti scritti per una chiamata sola**: `deep-value-route.test.ts:240-254` («valuation: … no cache») asserisce `cache_control` assente e la prima chiamata del mock; i test di `runValuationPhase` in `deep-value-phases.test.ts:143-181` contano una chiamata. Si riscrivono (§ 6).
- **Telemetria** (collaudo.md § 6): le righe di consumo non avevano un id e i driver mandavano le richieste in fila; con cinque chiamate insieme serve l'etichetta `sample N`. Un campione interrotto non arriva a `finalMessage()` e non scrive la sua riga di consumo: lascia la riga `[valuation-sample] … lost` con la durata, e il suo costo si legge dalla console di Anthropic.
- **Client che perde lo stream**: la fase finisce sul server e scrive la riga, come oggi; l'evento `sample` è solo progresso e la sua perdita non cambia nulla.
- **Righe vecchie**: `run` assente → nessuna riga «5 valutazioni», nessun errore.
- **Nessuna cifra del giro in un test** (regola 17, WORKFLOW.md): le cifre di § 6 e l'esempio della card sono inventate e tonde.

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit | basi 10, 14, 11, 20, 12 → scelto 12; `samples` ordinati 10, 11, 12, 14, 20 | ordinamento tolto (vale l'ordine d'arrivo) |
| Unit | quattro campioni 10, 11, 14, 20 → scelto 11 (il più basso dei due centrali) | indice `sorted.length / 2` |
| Unit | due campioni → `null`; un campione con `minValid` 1 → scelto lui, `samples` di una voce | soglia a 2; `minValid` ignorato |
| Unit | tre campioni con basi 12, 12, 15 passati in ordine di indice → scelto il secondo (indice 2) | ordinamento instabile simulato con un `sort` che inverte i pari |
| Unit | `samplesSpread` di 40, 44, 46, 48, 52 → (52 − 40) / 46 = 0,2609; un campione → `null`; mediana zero → `null` | divisione per la media |
| Unit | `intrinsicTriple` usa `bridge.intrinsicPerShare` e, se manca, la risalita | sempre la risalita |
| Unit | `valuationSampleCount`: un modello Claude → 5, un modello DeepSeek → 1 | sempre 5 |
| Unit sanificatore | un blocco del modello con `"run": {…}` → il risultato non ha `run`; `readSavedResult` su una colonna con un `run` di cinque campioni e codici noti → lo porta; con un campione senza base numerica, o un codice di gate ignoto → nessun `run` | `run` copiato dal sanificatore; `run` tenuto sempre |
| Unit | `resultJsonForPrompt` toglie `run` e lascia il resto identico | `run` lasciato |
| Fase | col client finto: 5 chiamate, la seconda parte solo dopo `onFirstEvent` della prima | lancio di tutte insieme |
| Fase | il primo campione rifiuta la promessa prima di qualsiasi evento → i campioni 2–5 partono subito | attesa del solo `onFirstEvent` |
| Fase | tutte ricevono lo stesso `system` e lo stesso messaggio, con `cache_control: { type: "ephemeral" }` | indice nel prompt |
| Fase | due campioni senza JSON, tre validi → fase riuscita con la mediana dei tre; tre senza JSON → fallita, `retryable: true`, riga `failed` | soglia a 2 |
| Fase | cinque campioni con `stop_reason: "refusal"` → fallita con `reason: "refusal"`, `retryable: false`; quattro rifiuti e un errore → `no_valuation`, riprovabile | motivo sempre `no_valuation` |
| Fase | timer finti: a 200 s due chiamate ancora aperte ricevono l'abort; restano tre validi → riuscita; il timer è cancellato a fine fase | scadenza non collegata al segnale |
| Fase | un campione che scrive `"run": {…}` → il `run` salvato ha i campioni del server (cinque voci ordinate) | passo 8 che scrive `run` solo se assente |
| Fase | `run.failedGates` contiene `cost_of_capital` quando il campione scelto ha il conto sbagliato; con `checkValuationBridges` che rende `null` → `[]` | gate calcolati su un altro campione |
| Fase | valute: quattro campioni in EUR e uno in USD → la mediana fra i quattro in EUR; 3 EUR + 2 USD → la mediana fra i tre in EUR; 2 USD + 2 GBP + 1 EUR → fallita, riprovabile; 2 EUR + 2 USD (un campione perso) → fallita; un campione senza `currency` → non valido | controllo della valuta tolto; pareggio risolto col primo gruppo |
| Fase | eventi: con quattro campioni validi e uno senza JSON → 5 eventi `sample` con `done` 1…5 e `total` 5, poi `done` | evento mandato solo ai validi |
| Fase | log: una riga `[valuation-sample]` per campione, col JSON per quelli arrivati e «lost», la durata e il motivo per quelli persi | riga solo per i validi |
| Fase | un modello DeepSeek: una chiamata, nessun `cache_control`, nessuna scadenza, nessun evento `sample`, `run.samples` di una voce | `count` sempre 5 |
| Loop | `tool-loop.test.ts`: `signal` arriva come opzione di richiesta su un modello col fallback lato server (`claude-opus-5-5`, ramo beta) e su uno senza; `logLabel` nella riga di consumo e in quella del fallback; senza etichetta le righe sono quelle di oggi | `signal` passato al solo ramo non beta; etichetta sempre presente |
| Rotta | `deep-value-route.test.ts`, il caso `valuation`: 5 chiamate, `cache_control` su ognuna, un solo `finishValuationPhase` | — (riscrittura del test esistente) |
| Hook e pannello | «valutazione 3 di 5» dopo tre eventi; azzerato alla fase dopo; con `total` 1 nessun testo | stato non azzerato |
| Card | con un `run` di cinque campioni → la riga coi conteggi e i metodi; con metodi misti → «P/B ×3 · P/E ×2»; senza `run`, o con un campione solo → nessuna riga | riga sempre resa |
| Contratto prompt | «sections 1–4 in your first answer», «Write sections 1 to 4 now, in English.» (e non più «1 to 5»), «Continue with sections 5 to 10»; con un `resultJson` che ha `run`, il messaggio del report non contiene «samples» | `run` non tolto |
| Golden | caso (8) | — |
| e2e | il seed (qui sotto): la pagina di `e2e_an_grounded` mostra la riga delle cinque valutazioni | — |

**Il seed e2e dopo questa spec.** `IDS.analysisGrounded` (già con `contract`, `costOfCapital`, `leverBasis` e fatti dalla 09b; base intrinseca 12,9) guadagna `run: { samples: [cinque campioni EV/EBITDA con basi intrinseche 12,1 · 12,5 · 12,9 · 13,3 · 13,7 e le loro terne], failedGates: [] }`. `IDS.analysisPanel` resta senza `run`: è la riga del formato vecchio. Le schermate `analysis-grounded` e `analysis-grounded-print`, desktop e phone, si rigenerano col comando della 09a § 5 (`-g "analysis-grounded"`), guardando la differenza; le altre restano verdi.

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; l'analisi del seed senza `run` si legge come prima | verde |
| B | seed nuovo: la riga col `run` è nel DB | 5 campioni |
| C | script (headed): la pagina mostra la riga delle cinque valutazioni con le cifre del seed («base intrinseca da 12.10 a 13.70»); con un server finto locale al posto dell'API (`ANTHROPIC_BASE_URL`), il pannello di `/analyze` conta 1…5 e salva la mediana dichiarata | come dichiarato |
| D | sotto la UI: lo stesso server finto fa scadere due chiamate → la riga è `done` con tre campioni; ne fa scadere tre → la riga è `failed`, riprovabile, e il ritentativo rifà cinque chiamate | come dichiarato, letto dal DB |
| E | la fase di un'analisi altrui → 404 | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: il pannello durante una run reale; la pagina di RACE.MI con la riga delle cinque valutazioni; il report con le sezioni nell'ordine giusto; phone | — |
| G | ripristino; server finto, proxy e script usa-e-getta cancellati | — |

**Il server finto** delle fasi C e D risponde in SSE a `/v1/messages`, anche con `?beta=true` (Opus 5.5 e Sonnet 5.5 passano dall'endpoint beta), per tutte e quattro le fasi che `/analyze` attraversa: la nota web col marcatore `<!--notes-->` e il blocco dei fatti, cinque valutazioni con ritardi diversi e basi diverse, le due metà del report col marcatore `<!--report-->`. Per far scadere una chiamata nella fase D il server finto tiene aperta la risposta oltre i 200 s: la costante `VALUATION_DEADLINE_MS` non si tocca, e ognuno dei due casi della fase D dura quindi poco più di tre minuti.

**La run di confronto (regola 17).** Quattro analisi reali: **due su CE.MI e due su RACE.MI**, senza lenti, sul dataset di `giro-2026-11-28/<TICKER>-run1.json` importato nel DB isolato con `scripts/comparison-run.ts import`, lanciate con `run` ed esportate con `export` (09b). Ognuna fa la sua nota web e cinque valutazioni su quella. Ticker e OK dell'owner prima di ogni run. Costo stimato per analisi: 1,06–1,42 $ (la run del giro) più 0,96–1,40 $ (quattro valutazioni in più, senza contare lo sconto della cache) = 2,0–2,8 $; **in tutto 8,1–11,3 $**. Export in `<TICKER>-09c-<n>.json`; le cifre lette in `misure-09c.md` nella cartella del giro (T-101). Lo script di export guadagna in questa spec i campioni (`run.samples`, lo scarto) e, col flag `--price <n>`, il verdetto ricalcolato su quel prezzo (T-111).

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Dispersione dei cinque campioni **sulla stessa nota** (`samplesSpread`) | CE.MI 19,0 %, RACE.MI 29,4 % su cinque note diverse | sotto 19,0 % su CE.MI e sotto 29,4 % su RACE.MI, in tutte e quattro le analisi. La differenza si attribuisce alla nota solo come limite superiore: la 09b ha già fissato tasso, premio e beta. Uguale o sopra: la nota non pesa, ed è un rilievo scritto per la 09d2 (l'affidabilità conta la dispersione) |
| Distanza fra le due basi mediane dello stesso ticker, `|a − b| / media(a, b)` | mediana di 3: CE.MI 5,4 %, RACE.MI 4,6 % | sotto 5,4 % su CE.MI e sotto 4,6 % su RACE.MI |
| Verdetto delle due analisi dello stesso ticker, ricalcolato sul `priceAtAnalysis` della prima (T-111) | cambia in 1 run su 5 | uguale |
| Durata della fase `valuation` | una chiamata: massimo 177 s | sotto 240 s; campioni arrivati entro la scadenza ≥ 4 su 5 (meno: rilievo scritto, T-108) |
| `cache_read` sui campioni 2–5 | — | maggiore di zero |
| Token di output delle due metà del report | 10.783–14.581 e 7.789–11.374 | prima metà sotto il massimo del giro (il testo cala di circa il 13 %); seconda sotto 14.000 (il testo cresce di circa il 17 %) |
| Peso del valore finale su RACE.MI (dettaglio di `dcf_recompute`) | non misurato | annotato sui dieci campioni (T-84) |
| Errori 429 | — | nessuno; uno o più: rilievo scritto (T-109) |

Una cifra che non si muove come dichiarato è un rilievo da scrivere, non una run da rifare.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile. Ogni analisi nuova su Claude costa 0,96–1,40 $ in più (D-179, accettato). Su Vercel la durata della fase non è misurata: il controllo è la prima analisi in produzione dopo la promozione di fine serie (D-123, D-159), col log della funzione letto dall'owner; se la fase passa i 240 s la leva è la scadenza di § 5.

## 9. Documentazione

Misure d'inizio: quelle lasciate dalla 09b; si rimisurano a inizio sessione.

- `doc/guide/valutazione.md`: § 1.1 (le due metà: 1–4 e 5–10), § 1.2 (la riga `run`: scritto dal server, riletto da `readSavedResult`), § 2.1 (il costo; la continuazione chiede 5–10), § 2.2 (i minuti tipici per fase), § 2.9 (la fase `valuation`: cinque campioni, la mediana, la scadenza come sola leva, DeepSeek a un campione; la tabella delle durate misurate). Saldo ≤ +6.
- `doc/guide/collaudo.md § 6`: le righe di consumo con l'etichetta del campione; la riga `[valuation-sample]` (saldo ≤ +1).
- `AGENTS.md § AI Integration`: `run` è scritto dal server, riscrivendo una riga esistente; `§ Directory Structure`: `valuation-samples.ts` nella riga `report/`. Saldo zero.
- `CLAUDE.md`, per sezione: «Last Updated» sostituita (≤ 1.100 caratteri, saldo ≈ 0); «Known Issues», la riga dei 300 s: cinque valutazioni in parallelo con la scadenza a 200 s (≈ +80); «Not yet present»: nessuna riga tolta né aggiunta. Saldo atteso ≈ +80.
- Indice: stato, le scelte di § 3 in § 4, C-30 «in codice dal …»; la frase con l'esito della run di confronto (le cifre restano in `misure-09c.md`).

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| L'intervallo dei campioni accanto a ogni cifra, tre cifre significative | 09d2 |
| La dispersione dentro il margine | 09d1 |
| L'affidabilità | 09d2 |
| I giudizi a maggioranza fra i campioni | 09d1 (T-89) |
| Campioni che devono avere lo stesso metodo | 09f (metodo per profilo) |
| Salvare il JSON intero di ogni campione | nessuno: T-87 lo lascia nel log |
| Registrare nel `run` i campioni tentati e il motivo di quelli persi | nessuno: T-110 |
| Cinque campioni su DeepSeek | nessuno: D-192 |
| La durata su Vercel | fine serie (D-123) |
| Un secondo modello fra i campioni | richiesta alla pianificazione (revisione § 6) |

## 11. Prompt per implementarla

> Modello: Claude Opus 5.5, effort `medium` (contratto condiviso C-30, concorrenza e prestazioni dentro una richiesta; ogni criterio è chiuso da un test o dalla run di confronto). Taglia: L. Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09c-cinque-valutazioni-mediana.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-137, D-179,
  D-192, D-203, T-85…T-88, T-101, T-107…T-111, T-118, T-120, T-122, C-29, C-30 e le regole
  8, 16 e 17 di § 7; del documento doc/evoluzioni/09-revisione-del-modello.md i paragrafi
  2.1 e 2.8; nella cartella del giro, misure-09b.md (l'esito della run di confronto della 09b)
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 1, § 2,
  § 2.9, § 6) e doc/guide/collaudo.md (§ 6, le run AI reali)
- Tocca la UI (il conteggio nel pannello, una riga nella card dei controlli): leggi DESIGN.md
  e PRODUCT.md prima di disegnare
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
il branch di sessione da lì (feature/valuation-samples da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): parseUpdateFacts, readSavedResult,
VALUATION_CONTRACT e checkCostOfCapital (09b), runValuationPhase, runStreamWithToolLoop,
ToolLoopOptions, StreamParams, openStream, buildPromptCacheParam, classifyValuationEnd,
finishValuationPhase, buildReportUserPrompt, buildReportContinuationPrompt,
sanitizeDeepValueResult, AiRunEvent, checkValuationBridges, logRoundUsage, logFallback,
DEEP_VALUE_PHASE_TYPICAL_SECONDS, sameCurrency.

Ordine: (1) baseline; (2) valuation-samples coi test e le mutazioni, una alla volta; (3) le
tre opzioni del tool loop e l'export di StreamParams; (4) la fase, col client finto e i timer
finti, e i test esistenti della valutazione riscritti; (5) evento, hook e pannello; (6) le
tre stringhe del report (sistema, primo messaggio, continuazione), resultJsonForPrompt e il
golden (8), diff letto a mano; (7) seed, e2e e le schermate della pagina grounded rigenerate;
(8) collaudo § 7 una fase per messaggio, col server finto locale per C e D; per la run di
confronto mi chiedi ticker e OK prima di ogni analisi, usi scripts/comparison-run.ts, e
l'export e le cifre restano nella cartella del giro, mai nel repo; (9) npm run ci:local;
(10) documenti di § 9 misurati; (11) SESSION_NOTES nelle destinazioni, riassunto del diff e
dell'esito della run di confronto contro le attese, poi il mio OK per il commit
"feat: five valuations per run, the median one is kept".
Mai la produzione.
```
