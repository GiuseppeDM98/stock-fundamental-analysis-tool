# 09c — Cinque valutazioni sulla stessa nota web, vale la run mediana; il report in 1–4 e 5–10

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.1, § 2.8, proposta 3); lettura adversariale da fare (prossima sessione).
> **Branch**: `feature/valuation-samples` da `develop`. **Dipende da**: 09b (il JSON dei campioni è quello nuovo; `parseUpdateFacts`, i gate di conto). **La leggono**: 09d (dispersione e giudizi a maggioranza), 09e (intervallo dei campioni), 09f.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-121 (chiusa), D-137, D-179, D-184; scelte T-1, T-85, T-86, T-87, T-88; contratto C-30; regole § 7: 8, 16, 17.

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

La fase `valuation` fa cinque valutazioni in parallelo sullo stesso prompt e tiene per intero (JSON e razionale) quella con la base intrinseca mediana; il riassunto delle cinque resta nel risultato. Il report si divide in 1–4 e 5–10.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `pickMedianSample` e `samplesSpread` in `lib/report/valuation-samples.ts`, puri | `__tests__/valuation-samples.test.ts` |
| 2 | La fase lancia 5 chiamate: la prima da sola, le altre quattro al suo primo evento; tutte con lo stesso prompt e `cache_control` | `deep-value-phases.test.ts` col client finto |
| 3 | Vale il campione mediano; pari → il più basso dei due centrali; meno di 3 validi → fase fallita e riprovabile | stesso file |
| 4 | A 200 s dall'inizio della fase le chiamate ancora aperte sono interrotte e si decide coi campioni arrivati | stesso file, timer finti |
| 5 | `resultJson.run = { samples, failedGates }` è scritto dal server; un `run` scritto dal modello è scartato | `deep-value-phases.test.ts`, `parse-deep-value-json.test.ts` |
| 6 | Il client riceve `{ type: "sample", done, total }` e il pannello mostra «valutazione 3 di 5» | `use-deep-value-run.test.tsx`, `deep-value-panel.test.tsx` |
| 7 | Ogni riga di consumo nel log porta l'indice del campione; il JSON intero di ogni campione è nel log | test sul formato della riga |
| 8 | Il report: prima risposta sezioni 1–4, seconda 5–10 | `deep-value-prompts-contract.test.ts`; golden (8) rigenerato |
| 9 | Una riga salvata prima (senza `run`) si legge come oggi | fixture del formato vecchio |
| 10 | **Run di confronto** (§ 7): dispersione dei cinque campioni e distanza fra due mediane, contro le cifre del giro; nessuna fase oltre 240 s; `cache_read` > 0 sui campioni 2–5 | export nella cartella del giro |

## 3. Decisioni

Già prese: D-179 (cinque, la mediana; costo accettato), T-85 (cinque chiamate dentro la sola richiesta `valuation`; scadenza a 200 s), T-86, T-87 (solo il riassunto nel risultato; nessuna colonna), T-88. Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- **Campione valido** = JSON letto, terna completa, fine normale del turno (`classifyValuationEnd`). Si ordinano solo campioni che dichiarano la stessa `currency`: se le valute sono più d'una vale il gruppo più numeroso (a parità quello della valuta della quotazione) e gli altri sono scartati. I gate non decidono la validità: un conto che non torna abbassa l'affidabilità (09d), non scarta il campione.
- **Si ordina per base intrinseca** (`base.bridge.intrinsicPerShare`, o la risalita dal `fairValue` se manca): è la cifra su cui si misura il verdetto.
- **Un ritentativo rifà tutte e cinque**: nessun campione parziale è salvato.
- **Cinque campioni anche su DeepSeek** (senza cache del prompt): una sola regola.
- La riga «5 valutazioni» sulla pagina dell'analisi è provvisoria: la 09d la sostituisce con l'intervallo accanto alle cifre (D-187).

## 4. La soluzione

### 4.1 `lib/report/valuation-samples.ts` (C-30, puro)

```ts
import type { AnalystResult } from "@/components/report/types";
import { grossUpToIntrinsic, type Triple } from "@/lib/report/valuation";

export const VALUATION_SAMPLES = 5;
export const MIN_VALID_SAMPLES = 3;

/** One valuation of the five, as the row keeps it: the method and the INTRINSIC triple. */
export type ValuationSample = { method: string; bear: number; base: number; bull: number };

/** A scenario's intrinsic value: the bridge's own figure, or the buy target grossed up. */
export function intrinsicTriple(result: AnalystResult, mosFraction: number): Triple {
  const of = (s: AnalystResult["base"]) => s.bridge?.intrinsicPerShare ?? grossUpToIntrinsic(s.fairValue, mosFraction);
  return { bear: of(result.bear), base: of(result.base), bull: of(result.bull) };
}

/** The candidate whose base is the median of the valid ones, with every sample's summary
 *  sorted by base. With an even count the LOWER of the two central ones: the prudent side.
 *  null under MIN_VALID_SAMPLES. */
export function pickMedianSample<T extends { result: AnalystResult }>(
  candidates: T[],
  mosFraction: number
): { chosen: T; samples: ValuationSample[] } | null {
  if (candidates.length < MIN_VALID_SAMPLES) return null;
  const sorted = candidates
    .map((c) => ({ c, t: intrinsicTriple(c.result, mosFraction) }))
    .sort((a, b) => a.t.base - b.t.base);
  const chosen = sorted[Math.floor((sorted.length - 1) / 2)].c;
  return { chosen, samples: sorted.map(({ c, t }) => ({ method: c.result.method, ...t })) };
}

/** (max − min) / |median| of the samples' bases: the definition of the 2026-11-28 measure
 *  (confronto.mjs), so the two are comparable. null under two samples. */
export function samplesSpread(samples: ValuationSample[]): number | null {
  if (samples.length < 2) return null;
  const bases = samples.map((s) => s.base).sort((a, b) => a - b);
  const mid = bases.length / 2;
  const median = bases.length % 2 ? bases[Math.floor(mid)] : (bases[mid - 1] + bases[mid]) / 2;
  return median === 0 ? null : (bases[bases.length - 1] - bases[0]) / Math.abs(median);
}
```

In `components/report/types.ts`: `export type RunFacts = { samples: ValuationSample[]; failedGates: GateCode[] }` e `run?: RunFacts` su `DeepValueResult` (scritto dal server). `sanitizeDeepValueResult` tiene un `run` ben formato (serve a chi legge una riga salvata); la fase lo **cancella** da ogni campione appena letto e poi scrive il suo.

### 4.2 La fase (`lib/ai/deep-value-phases.ts`)

```ts
export const VALUATION_DEADLINE_MS = 200_000;

type Candidate = { index: number; result: AnalystResult; memo: string; stopReason: string | null };

async function runOneSample(ctx: PhaseContext, params: StreamParams, index: number, signal: AbortSignal, onFirstEvent?: () => void): Promise<Candidate | null> {
  const started = Date.now();
  try {
    const turn = await runStreamWithToolLoop(getAiClient(params.model as AiModelId), params, () => {}, 1, {
      signal, onFirstEvent, logLabel: `sample ${index}`,
    });
    const result = parseDeepValueJson(turn.text);
    const full = hasFullTriple(result);
    const end = classifyValuationEnd({ stopReason: turn.stopReason, hasTriple: full });
    console.info("[valuation-sample]", ctx.claimed.id, index, `${Date.now() - started}ms`, turn.stopReason, JSON.stringify(result));
    if (end.kind === "failed" || !full) return null;
    delete (result as { run?: unknown }).run; // server-written only
    return { index, result, memo: stripJsonBlock(turn.text).trim(), stopReason: turn.stopReason };
  } catch (err) {
    console.warn("[valuation-sample]", ctx.claimed.id, index, "lost", signal.aborted ? "deadline" : err);
    return null;
  }
}
```

`runValuationPhase` diventa:

1. Costruisce **una volta** `params` (sistema, messaggio utente, `max_tokens: 32000`, `...buildPromptCacheParam(settings.model)`): byte per byte uguali per i cinque.
2. `const deadline = AbortSignal.timeout(VALUATION_DEADLINE_MS)`.
3. Lancia il campione 1 con `onFirstEvent` che risolve una promessa `firstStarted`. Aspetta `Promise.race([firstStarted, primo campione finito])`: la cache del prompt è leggibile solo dopo l'inizio della prima risposta, e quattro chiamate partite insieme la scriverebbero quattro volte.
4. Lancia i campioni 2–5. A ogni campione concluso (valido o no) manda `ch.send({ type: "sample", done, total: VALUATION_SAMPLES })`.
5. `await Promise.all(...)`: ognuna finisce da sé o è interrotta dalla scadenza.
6. `pickMedianSample(valid, claimed.mosPercent / 100)`. `null` → `failPhase(ctx, ch, runErrorMessage({ kind: "failed", reason: "no_valuation", retryable: true }, …), true)`.
7. Sul risultato scelto: `run = { samples, failedGates }`, dove `failedGates` sono i codici `fail` di `checkValuationBridges(chosen.result, claimed.mosPercent, ctx.currentPrice, ctx.currency, extract, parseUpdateFacts(claimed.updateNotesMd))`.
8. `finishValuationPhase(claimed, { result, memo })` come oggi, poi `done`.

`lib/ai/tool-loop.ts`, `ToolLoopOptions` guadagna tre campi opzionali: `signal?: AbortSignal` (passato a `client.messages.stream(params, { signal })`), `onFirstEvent?: () => void` (chiamato una volta, al primo evento dello stream del primo giro), `logLabel?: string` (la riga diventa `[tool-loop] sample 3 round 1 usage: …`; senza etichetta resta com'è, e i lettori del log esistenti non cambiano).

`types/ai-run.ts`: `AiRunEvent` + `{ type: "sample"; done: number; total: number }`.

### 4.3 Il client

- `components/use-deep-value-run.ts`: l'evento `sample` aggiorna uno stato `samples: { done, total } | null`, azzerato all'apertura di ogni fase.
- `components/deep-value-panel.tsx`: nella riga della fase `valuation`, accanto alla durata abituale, «valutazione 3 di 5» / «valuation 3 of 5» (`lib/i18n`: `valuationSampleProgress`). Nessun testo trasmesso: la valutazione non trasmette nulla, come oggi.
- `components/report/valuation-checks-card.tsx`: in testa, quando `result.run` c'è, una riga: «5 valutazioni · base da 16,93 a 20,52 (scarto 19,0 %) · P/B ×5» (`runSamplesLine`). I metodi sono contati dal riassunto.

### 4.4 Il report in 1–4 e 5–10 (T-88)

`buildReportSystemPrompt`, sezione «Two answers», per intero:

````text
## Two answers
You write sections 1–4 in your first answer and sections 5–10 in your second. Start each answer with the exact line:
<!--report-->
Anything before it is discarded. Then write that answer's sections straight through, each under its numbered heading (## 1. … ## 10.), and nothing else: no JSON block.
````

`buildReportContinuationPrompt`, per intero:

````text
Continue with sections 5 to 10, in ${language}, then the disclaimer. Do not repeat or revise sections 1–4.
````

I commenti di `runReportPart` («sections 1-5», «Five sections of a report») si aggiornano; `max_tokens` resta 16.000 per metà. `checkReportStructure` non cambia: conta le dieci sezioni sul report intero. I tre scenari (5, 6, 7) finiscono nella stessa risposta.

Nessuna DDL.

## 5. Vincoli e trappole

- **I 240 s** (regola 16): le cinque chiamate sono in parallelo, quindi la fase dura quanto la più lenta più l'attesa del primo evento. **Leva dichiarata**: `VALUATION_DEADLINE_MS = 200_000`, e dietro di lei `VALUATION_EFFORT_CEILING` (`high` → `medium`) se nella run di confronto meno di quattro campioni su cinque arrivano entro la scadenza. `maxDuration` resta 300.
- **Limiti di frequenza**: cinque chiamate Opus insieme con 5.000–19.000 token di output ciascuna. Un 429 che l'SDK non recupera è un campione perso, non una fase fallita; il log lo dice. Se nella run di confronto succede, la cura è lanciare 2–5 a coppie, e lo decide l'owner con la cifra davanti.
- **Cache del prompt**: funziona solo se i cinque prompt sono identici byte per byte. Nessuna data «adesso», nessun indice del campione nel prompt.
- **Position-blind**: nessun prompt cambia contenuto, salvo le due stringhe del report. Nessun campione vede gli altri.
- **Una valuta sola**: la mediana confronta cifre della stessa analisi, nella stessa valuta; un campione che dichiara un'altra `currency` rispetto alla maggioranza è scartato (§ 3): ordinare cifre in valute diverse falserebbe la mediana. Nessuna conversione.
- **Il modello dichiara, il codice verifica**: `run` lo scrive solo il server. La mediana è una scelta fra campioni interi, mai una media di cifre: il JSON salvato è quello di una valutazione vera, coi suoi ponti che tornano.
- **Golden** (regola 8): si rigenera solo il caso (8); il diff atteso sono le due stringhe di § 4.4.
- **Telemetria** (collaudo.md § 6): le righe di consumo non avevano un id e i driver mandavano le richieste in fila; con cinque chiamate insieme serve l'etichetta `sample N`. Il driver della run di confronto attribuisce per etichetta.
- **Client che perde lo stream**: la fase finisce sul server e scrive la riga, come oggi; l'evento `sample` è solo progresso e la sua perdita non cambia nulla.
- **Righe vecchie**: `run` assente → nessuna riga «5 valutazioni», nessun errore.
- **Durata abituale mostrata**: la costante per fase in `use-deep-value-run.ts` si aggiorna con la mediana misurata nella run di confronto.

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit | basi 10, 14, 11, 20, 12 → scelto 12; `samples` ordinati 10, 11, 12, 14, 20 | ordinamento tolto (vale l'ordine d'arrivo) |
| Unit | quattro campioni 10, 11, 14, 20 → scelto 11 (il più basso dei due centrali) | indice `sorted.length / 2` |
| Unit | due campioni → `null` | soglia a 2 |
| Unit | `samplesSpread` di 16,93 · 18,00 · 18,84 · 19,50 · 20,52 → 0,1906 | divisione per la media |
| Unit | `intrinsicTriple` usa `bridge.intrinsicPerShare` e, se manca, la risalita | sempre la risalita |
| Fase | col client finto: 5 chiamate, la seconda parte solo dopo `onFirstEvent` della prima | lancio di tutte insieme |
| Fase | tutte ricevono lo stesso `system` e lo stesso messaggio, con `cache_control` | indice nel prompt |
| Fase | due campioni senza JSON, tre validi → fase riuscita con la mediana dei tre; tre senza JSON → fallita, `retryable: true`, riga `failed` | soglia a 2 |
| Fase | timer finti: a 200 s due chiamate ancora aperte ricevono l'abort; restano tre validi → riuscita | scadenza non collegata al segnale |
| Fase | un campione che scrive `"run": {...}` → il `run` salvato è quello del server | `delete` tolto |
| Fase | `run.failedGates` contiene `cost_of_capital` quando il campione scelto ha il conto sbagliato | gate calcolati su un altro campione |
| Fase | quattro campioni in EUR e uno in USD → la mediana si prende fra i quattro in EUR | controllo della valuta tolto |
| Fase | eventi: 5 `sample` con `done` 1…5, poi `done` | evento mandato solo ai validi |
| Loop | `logLabel` nella riga di consumo; senza etichetta la riga è quella di oggi | etichetta sempre presente |
| Hook e pannello | «valutazione 3 di 5» dopo tre eventi; azzerato alla fase dopo | stato non azzerato |
| Contratto prompt | «sections 1–4 in your first answer», «Continue with sections 5 to 10» | — |
| Golden | caso (8) | — |
| e2e | il seed dà a `e2e_an_grounded` un `run` con cinque campioni: la pagina mostra la riga | — |

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; l'analisi del seed senza `run` si legge come prima | verde |
| B | seed nuovo: la riga col `run` è nel DB | 5 campioni |
| C | script (headed): la pagina mostra «5 valutazioni · base da … a … (scarto …)» con le cifre del seed; con un server finto locale al posto dell'API (`ANTHROPIC_BASE_URL`) che risponde a cinque chiamate con ritardi diversi, il pannello conta 1…5 e salva la mediana dichiarata | come dichiarato |
| D | sotto la UI: lo stesso server finto fa scadere due chiamate → la riga è `done` con tre campioni; ne fa scadere tre → la riga è `failed`, riprovabile, e il ritentativo rifà cinque chiamate | come dichiarato, letto dal DB |
| E | la fase di un'analisi altrui → 404 | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: il pannello durante una run reale; la pagina di RACE.MI con la riga delle cinque valutazioni; il report con le sezioni nell'ordine giusto; phone | — |
| G | ripristino; server finto, proxy e script cancellati | — |

**La run di confronto (regola 17).** Quattro analisi reali: **due su CE.MI e due su RACE.MI**, senza lenti, sul dataset di `giro-2026-11-28/<TICKER>-run1.json` importato nel DB isolato. Ognuna fa la sua nota web e cinque valutazioni su quella. Ticker e OK dell'owner prima di ogni run. Costo stimato per analisi: 1,06–1,42 $ (la run del giro) più 0,96–1,40 $ (quattro valutazioni in più, senza contare lo sconto della cache) = 2,0–2,8 $; **in tutto 8,1–11,3 $**. Export in `<TICKER>-09c-<n>.json`; gli script nella cartella del giro.

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Dispersione dei cinque campioni **sulla stessa nota** (`tickers[].spread.intrinsicBase.spreadPct` rifatto sui campioni) | CE.MI 19,0 %, RACE.MI 29,4 % su cinque note diverse | sotto quelle cifre: è la parte del modello, senza la nota (chiude R-25). Se è uguale, la nota non pesa e lo si scrive |
| Distanza fra le due basi mediane dello stesso ticker | mediana di 3: CE.MI 5,4 %, RACE.MI 4,6 % | sotto quelle cifre |
| Verdetto delle due analisi dello stesso ticker | cambia in 1 run su 5 | uguale |
| Durata della fase `valuation` | una chiamata: massimo 177 s | sotto 240 s; campioni arrivati entro la scadenza ≥ 4 su 5 |
| `cache_read` sui campioni 2–5 | — | maggiore di zero |
| Token di output delle due metà del report | 10.783–14.581 e 7.789–11.374 | prima metà sotto il massimo del giro (il testo cala di circa il 13 %); seconda sotto 14.000 (il testo cresce di circa il 17 %) |
| Peso del valore finale su RACE.MI (dettaglio di `dcf_recompute`) | non misurato | annotato sui dieci campioni (T-84) |

Una cifra che non si muove come dichiarato è un rilievo da scrivere, non una run da rifare.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile. Ogni analisi nuova costa 0,96–1,40 $ in più (D-179, accettato). Su Vercel la durata della fase non è misurata (D-123): la prima analisi in produzione dopo il merge è il controllo, col log della funzione letto dall'owner; se la fase passa i 240 s si usa la leva di § 5.

## 9. Documentazione

- `doc/guide/valutazione.md`: § 2 (la fase `valuation`: cinque campioni, la mediana, `run`), § 2.9 (le durate misurate, la scadenza, le due metà 1–4 e 5–10), § 2.1 (il costo). Saldo righe ≤ +6.
- `doc/guide/collaudo.md § 6`: le righe di consumo con l'etichetta del campione.
- `AGENTS.md § AI Integration`: `run` è scritto dal server; `§ Directory Structure`: `valuation-samples.ts` nella riga di `lib/report/`. Saldo zero.
- `CLAUDE.md`: «Last Updated»; «Known Issues» (le durate per fase); via da «Not yet present» nulla.
- Indice: stato, T di § 3, C-30 «in codice dal …»; § 3.21 riceve le cifre della run di confronto.

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| L'intervallo dei campioni accanto a ogni cifra, tre cifre significative | 09d |
| La dispersione dentro il margine e l'affidabilità | 09d |
| I giudizi a maggioranza fra i campioni | 09d (T-89) |
| Campioni che devono avere lo stesso metodo | 09f (metodo per profilo) |
| Salvare il JSON intero di ogni campione | nessuno: T-87 lo lascia nel log |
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
  T-85…T-88, C-30 e le regole 8, 16 e 17 di § 7; del documento
  doc/evoluzioni/09-revisione-del-modello.md i paragrafi 2.1 e 2.8
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 2, § 2.9,
  § 6) e doc/guide/collaudo.md (§ 6, le run AI reali)
- Tocca la UI (il conteggio nel pannello, una riga nella card dei controlli): leggi DESIGN.md
  e PRODUCT.md prima di disegnare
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
il branch di sessione da lì (feature/valuation-samples da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): parseUpdateFacts e checkCostOfCapital (09b),
runValuationPhase, runStreamWithToolLoop, ToolLoopOptions, buildPromptCacheParam,
classifyValuationEnd, finishValuationPhase, buildReportContinuationPrompt, AiRunEvent,
checkValuationBridges, logRoundUsage.

Ordine: (1) baseline; (2) valuation-samples coi test e le mutazioni, una alla volta; (3) le
tre opzioni del tool loop; (4) la fase, col client finto e i timer finti; (5) evento, hook e
pannello; (6) le due stringhe del report e il golden (8), diff letto a mano; (7) seed ed e2e;
(8) collaudo § 7 una fase per messaggio, col server finto locale per C e D; per la run di
confronto mi chiedi ticker e OK prima di ogni analisi, e gli script stanno nella cartella del
giro, mai nel repo; (9) npm run ci:local; (10) documenti di § 9 misurati (valutazione.md
sotto 400 righe); (11) SESSION_NOTES nelle destinazioni, riassunto del diff e delle cifre
della run di confronto contro le attese, poi il mio OK per il commit
"feat: five valuations per run, the median one is kept".
Mai la produzione.
```
