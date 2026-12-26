# 19c — «È ancora valida?»: un parere dell'AI su un'analisi salvata, a richiesta

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 19, T-264). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 19a unita (`lastResultsDate`, l'avviso «superata»), 15 unita (`buildWebSearchTools(maxUses)`, Sonnet 5.6), 12a unita (la scheda «che cosa bisogna credere», che dà le leve da rileggere). **La usano**: 23d (la riga del consulente può dire che un parere c'è).

Il codice sa dire che un'analisi è superata; non sa dire **perché** il mercato abbia cambiato idea. Prima di rifare tutta la strada (ricerca, analisi, lenti) l'owner vuole poter chiedere: le ipotesi di questa analisi reggono ancora, davanti a ciò che è uscito dopo?

## 1. Il problema oggi

1. **Nessuna richiesta legge un'analisi salvata.** I prompt di Deep Value e delle lenti non vedono mai una stima precedente, per regola (`doc/guide/valutazione.md` § 2.6, :129-136, che racconta anche di un «Review Position (AI)» tolto); l'Advisor legge una riga di riepilogo per titolo, non le ipotesi (`lib/stocks/ticker-summary.ts:164`).
2. **Le ipotesi sono salvate e strutturate**: `resultJson` porta metodo, scenari con valore, probabilità e ponte (`bridge`: il driver, la sua cifra, l'anno, il multiplo), `assumptions`, le leve dichiarate (`costOfCapital`, `leverBasis`, `dcf`), i giudizi (`components/report/types.ts`), e si rileggono con `readSavedResult` (`lib/report/parse-deep-value-json.ts`).
3. **Il modello più vicino da cui partire** è la ricerca delle date (`app/api/earnings/route.ts`): una richiesta sola non in streaming, con la ricerca web, un blocco JSON in fondo, uno `safeParse`, una scrittura. Dalla 15 gira fissa su Sonnet 5.6 con un tetto di ricerche.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| V1 | Sulla pagina di un'analisi finita coi valori c'è il pulsante «È ancora valida?»: lancia una richiesta con ricerca web e risponde «regge» o «da rifare», coi motivi e i fatti nuovi con fonte e data | `__tests__/validity-route.test.ts`, componente |
| V2 | Il parere resta salvato accanto all'analisi con la data; riaprendo la pagina si rilegge senza spesa; se sono usciti risultati dopo che è stato chiesto, lo dice | `__tests__/validity-card.test.tsx` |
| V3 | Non cambia il verdetto, non parte da solo, non entra nel prompt di una nuova analisi, di una lente o di una ricerca | test sul grafo degli import e sulle select delle fasi |
| V4 | Il prompt riceve le ipotesi dell'analisi e fatti di mercato pubblici; non riceve posizione, costo, pesi, né il prezzo d'acquisto | `__tests__/validity-prompt.test.ts` |
| V5 | La richiesta sta sotto i 240 s e il suo costo è misurato alla prima corsa vera | la run (col sì), la guida |
| V6 | Su un'analisi non finita, «non so valutarla» o di un altro utente la route risponde 409 o 404 e non chiama il modello | route test |

## 3. Decisioni

- **Dell'owner**: D-247 (il pulsante; ricerca web; legge le ipotesi e ciò che è uscito dopo; «regge» o «da rifare» coi motivi; salvato accanto all'analisi; non cambia il verdetto, non parte da solo, non entra nel prompt di una nuova analisi).
- **Adottate, ribaltabili**: T-231 (Sonnet 5.6 a `high`, al più 8 ricerche dirette, sotto i 120 s; leva: il tetto delle ricerche da 8 a 5; una colonna dell'analisi con la data; il costo misurato alla prima run).
- **Adottate qui, ribaltabili** (T-266):
  - **Solo su un'analisi coi valori**: una «non so valutarla» non ha ipotesi di prezzo da rileggere; lì la strada è rifarla.
  - **Il parere non scade da solo**: resta, con la data; se la 19a conosce risultati usciti dopo, la scheda aggiunge «chiesto prima degli ultimi risultati».
  - **Un parere per analisi**: richiederlo sostituisce il precedente.
  - **Nessun avviso** (19b) quando arriva: lo aspetta chi l'ha chiesto, sulla pagina.
  - **Il prezzo di oggi e quello dell'analisi entrano nel prompt** come fatti di mercato; il prezzo d'acquisto e il verdetto no (direbbero al modello che cosa conviene concludere).

## 4. La soluzione

### 4.1 Lo schema e il mirror

`Analysis` guadagna `validityJson String?`. `npx prisma migrate dev --name analysis_validity`. Il mirror (CLAUDE.md § Hard invariants): `types/analysis.ts` (`SavedAnalysis.validityJson?: string | null`); `ANALYSIS_LIST_SELECT` (`lib/analyses-select.ts:13`: `true`) e `ANALYSIS_SUMMARY_SELECT` (:74: `false`, è testo che le liste non leggono); `__tests__/analyses-contract.test.ts` (`EXPECTED_KEYS`, :7-54; `BLOBS`, :56-68, e il titolo «exactly the eleven text blobs», :77, che diventano dodici); la riga ricostruita a mano dalla pagina (`app/analyses/[id]/page.tsx:105-130`); il seed. `CLEARED_FROM` non cambia: una corsa non riparte su una riga finita.

### 4.2 Il tipo e la lettura (`lib/report/validity.ts`, puro)

```ts
export type ValidityOpinion = {
  verdict: "holds" | "redo";
  reasons: string[];                                             // at most 5 sentences, in the user's language
  changes: { fact: string; source: string | null; date: string | null }[];
  askedAt: string;                                               // ISO instant
  model: string;
};

/** The saved opinion, or null when the column is empty or does not parse. */
export function parseValidityOpinion(json: string | null | undefined): ValidityOpinion | null;
/** Whether results came out after the opinion was asked: it then says less than it did. */
export function isOpinionBeforeResults(opinion: ValidityOpinion, lastResultsDate: string | null): boolean;
```

`isOpinionBeforeResults` è la regola della 19a, con la stessa funzione: `isBeforeResults(opinion.askedAt, lastResultsDate)` (`lib/report/staleness.ts`). Vera quando il giorno di `lastResultsDate` è successivo al giorno UTC di `askedAt`, entrambi ridotti a `YYYY-MM-DD`; lo stesso giorno no.

### 4.3 Il prompt (`lib/ai/validity-prompt.ts`, puro)

```ts
export const VALIDITY_MAX_SEARCHES = 8;
export const VALIDITY_MAX_TOKENS = 16000; // not streamed: under the non-streaming ceiling (AGENTS.md § AI Integration)

export type ValidityInput = {
  ticker: string; companyName: string; language: string; currentDate: string;
  analysisDate: string; method: string; currency: string;
  units: string | null;            // result.units: the scale of driverValue
  scenarios: { name: "bear" | "base" | "bull"; intrinsic: number; probability: number | null; driver: string | null; driverValue: number | null; driverYear: number | null; multiple: number | null }[];
  assumptions: unknown;            // result.assumptions as saved
  levers: unknown;                 // costOfCapital, leverBasis and the DCF's growth and rate: the declared levers
  judgments: unknown;              // cyclicality, predictability, with their note
  priceAtAnalysis: number | null; priceToday: number | null; priceCurrency: string | null;
  lastResultsDate: string | null;
};

export function buildValiditySystemPrompt(i: Pick<ValidityInput, "currentDate" | "language">): string;
export function buildValidityUserPrompt(i: ValidityInput): string;
export function validityInputOf(a: SavedAnalysis, result: DeepValueResult, quote: QuoteInput, ctx: { currentDate: string; lastResultsDate: string | null; language: string }): ValidityInput;
```

`validityInputOf` prende `intrinsic` da `readValuation(a, null)!.intrinsic[name]` (la route ha già risposto 409 dove è nullo) e il resto di ogni scenario, campo per campo, da `result[name].probability` e `result[name].bridge` (`null` dove manca). Non copia mai lo `Scenario` intero: porta `fairValue`, che è il prezzo d'acquisto.

Il sistema:

```
You check whether a saved valuation of a listed company still stands on what has happened since it was made. Today is ${currentDate}.
You do NOT value the company again. You give no price, no target, no fair value, and no advice to buy, hold or sell.
The user message gives the assumptions the valuation declared on its date. Search the web for what the company has published and what has happened to it AFTER that date: results, a change of guidance, a capital operation (buyback, capital increase, merger, disposal), a change of dividend policy, a regulatory or legal event, a change of control or of management. You have at most ${VALIDITY_MAX_SEARCHES} searches.
For each declared assumption that a new fact contradicts, name the fact, with its source and its date. A move of the share price alone is not a fact about the company: say what explains it, or that you found nothing that does.
Never use analyst target prices or ratings. A fact you cannot source is not a fact.
Answer "redo" when at least one declared assumption no longer holds, or when published results replace a year the valuation was projecting. Answer "holds" otherwise, and say what you checked.
Write the sentences in ${language}.
OUTPUT — return ONLY this JSON block:
```json
{ "verdict": "holds" | "redo", "reasons": ["<one sentence each, at most 5>"], "changes": [{ "fact": "<what happened>", "source": "<url or null>", "date": "<YYYY-MM-DD or null>" }] }
```
```

Il messaggio: simbolo e nome; la data dell'analisi; il metodo; i tre scenari col valore stimato, la probabilità e il driver del ponte (la cifra con la sua unità, l'anno, il multiplo); `assumptions`, le leve e i giudizi come JSON; il prezzo di allora e quello di oggi con la valuta; l'ultima data dei risultati se nota («Results came out on …» oppure «No results date on file»). **Non** entrano: `fairValue*` (il prezzo d'acquisto), il margine, il verdetto, l'affidabilità, il report, le critiche delle lenti, niente dei lotti.

### 4.4 La route (`app/api/ai/validity/route.ts`)

`export const maxDuration = 300`. `POST { analysisId: string, language: string }`:

1. `auth()` → 401. La riga con `findFirst({ where: { id, userId } })` → 404.
2. `readValuation(a, null)` nullo (non finita, o senza valori) → 409 `{ error: "This analysis has no valuation to check." }`. `readSavedResult(a.resultJson)` nullo → 409.
3. La quotazione (`getQuote`, senza far fallire la richiesta se manca) e `lastResultsDate` dalla riga `EarningsEstimate` del titolo.
4. `runCreateWithToolLoop(getAiClient(), { model: "claude-sonnet-5-6", max_tokens: VALIDITY_MAX_TOKENS, thinking: ADAPTIVE_THINKING, output_config: buildEffortConfig("high"), system, tools: buildWebSearchTools(VALIDITY_MAX_SEARCHES), messages })` (le impostazioni sono una costante, `VALIDITY_AI_SETTINGS`: non seguono il default dell'utente).
5. `hitIterationCap` o `stopReason === "refusal"` → 502 con la frase di `lib/ai/error-status.ts`. Il blocco ` ```json ` dell'ultimo testo, uno schema zod (`verdict`, `reasons` 1–5, `changes` 0–10 con `source` che deve essere un indirizzo http o `null`) → non valido 502.
6. La scrittura: `db.analysis.updateMany({ where: { id, userId }, data: { validityJson } })` con `askedAt` e `model` aggiunti dal server. Risposta: l'opinione.

Il client: `requestValidity(analysisId, language)` in `lib/analyses.ts`.

### 4.5 A schermo (`components/report/validity-card.tsx`)

Sulla pagina dell'analisi, sotto la scheda dei controlli; sul pannello dal vivo no. `<ValidityCard analysisId opinion lastResultsDate stale />` (`lastResultsDate` è la prop che la 19a ha dato ad `AnalysisDetailBody`, letta dalla pagina; `stale` viene dalla sua lettura):

- senza parere: una riga che spiega che cos'è («Una richiesta AI con ricerca web rilegge le ipotesi di questa analisi davanti a ciò che è uscito dopo. Non cambia il verdetto.») e il pulsante `t("validityAsk")`, col costo stimato accanto (`VALIDITY_COST_HINT`, una costante che la sessione fissa sulla misura di § 7);
- in corso: il pulsante spento e «circa un minuto»; l'errore con «Riprova»;
- col parere: «Regge» o «Da rifare» (testo e icona, non un colore di verdetto), i motivi, i fatti con la fonte come collegamento e la data, «chiesto il {data}», e la riga `t("validityBeforeResults")` quando `isOpinionBeforeResults`; il pulsante «Chiedi di nuovo».
- L'avviso «superata» della 19a, sulla pagina dell'analisi, guadagna accanto a «Rifai l'analisi» il collegamento «oppure chiedi se è ancora valida» (ancora alla scheda).
- In stampa la scheda col parere si stampa; senza parere no.

Chiavi nuove (EN / IT): `validityTitle` «Is it still valid?» / «È ancora valida?»; `validityAsk` «Ask the AI» / «Chiedi all'AI»; `validityAskAgain` «Ask again» / «Chiedi di nuovo»; `validityExplain` (la frase sopra, nelle due lingue); `validityHolds` «It holds» / «Regge»; `validityRedo` «Redo it» / «Da rifare»; `validityAskedOn` «asked on {date}» / «chiesto il {date}»; `validityBeforeResults` «Asked before the latest results came out.» / «Chiesto prima che uscissero gli ultimi risultati.»; `validityChanges` «What happened since» / «Che cosa è successo dopo»; `staleOrAsk` «or ask whether it still holds» / «oppure chiedi se è ancora valida».

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: questo è uno dei due soli posti che leggono un'analisi salvata dentro un prompt, e lo fa **fuori** dalla valutazione: il suo testo non torna mai in un prompt di Deep Value, lente o ricerca. Lo tengono due test: nessun file di `lib/ai/deep-value-requests.ts`, `lens-requests.ts`, `research-prompt.ts`, `deep-value-phases.ts` importa `validity-prompt` o `lib/report/validity`; nessuna `select` di una fase legge `validityJson`. E nel prompt del parere non entra niente dell'investitore.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: il parere è un giudizio dichiarato, mostrato come tale; il verdetto, il margine e «superata» restano del codice e non lo leggono.
- **Nessun consiglio**: il sistema vieta prezzo, obiettivo e «compra/vendi»; la scheda mostra due parole, «regge» o «da rifare».
- **Non in streaming**: `max_tokens` sotto il tetto delle richieste non in streaming (`__tests__/earnings-max-tokens.test.ts` è il modello del test).
- **Sotto i 240 s** (regola 16): attesa 60–120 s. Leva: `VALIDITY_MAX_SEARCHES` da 8 a 5.
- **Il tetto delle ricerche porta `allowed_callers: ["direct"]`** (15): senza, si riarma a ogni ripresa.
- **Le fonti sono del modello**: un indirizzo che non è `http(s)` diventa `null`; la scheda lo mostra come testo, non come collegamento.
- **L'e2e rifiuta `/api/ai/**`**: la scheda si prova coi test di componente e con un parere nel seed.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/validity-prompt.test.ts` | il messaggio porta metodo, scenari (valore, probabilità, driver), ipotesi, i due prezzi; la riga di prova ha valori sentinella, che non compaiono altrove, in `fairValueBear`/`Base`/`Bull`, `mosPercent`, `marginOfSafety` e nei `fairValue` del risultato: nessuno compare nel messaggio, e nemmeno le chiavi `"fairValue"`, `"marginOfSafety"`, `"mosPercent"`; `Object.keys(validityInputOf(…))` è esattamente l'elenco di `ValidityInput` (nessun campo dei lotti; le parole no: `costOfCapital` contiene «cost»); un ponte assente dà `null`; il sistema nomina il tetto delle ricerche e vieta prezzi e consigli | passare la riga intera al builder |
| Puro | `__tests__/validity.test.ts` | `parseValidityOpinion` su JSON buono, vuoto, malformato; `isOpinionBeforeResults`: risultati lo stesso giorno → no, il giorno dopo → sì, `null` → no, ISO intero dello stesso giorno → no | `>=` al posto di `>` sul giorno |
| Route | `__tests__/validity-route.test.ts` | 401; 404 sull'analisi di un altro (la query porta `userId`); 409 su non finita e su «non so valutarla», senza chiamare il modello; modello, effort, strumenti e tetto nel secondo argomento del ciclo; rifiuto → 502; JSON non valido → 502 e nessuna scrittura; successo → `updateMany` con `askedAt` | seguire il default dell'utente |
| Struttura | `__tests__/position-blind-imports.test.ts` | i quattro file della valutazione non importano i moduli del parere; `validityJson` non compare nelle `select` di `lib/analyses-store.ts` usate dalle fasi | importare `validity` da un builder |
| Contratto | `__tests__/analyses-contract.test.ts` | la colonna nuova fra le chiavi e fra i testi esclusi dal riepilogo | — |
| Componente | `__tests__/validity-card.test.tsx` | i quattro stati; la fonte non http come testo; «chiesto prima degli ultimi risultati» | — |
| e2e | `e2e/pages.spec.ts` | un'analisi del seed con un parere salvato lo mostra; nessuna chiamata a `/api/ai/validity` all'apertura della pagina | lanciare il parere da un effetto |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** della pagina dell'analisi di `ORNT`, a 1280 e 390.
- **La run vera** (regola 7), col sì dell'owner e il titolo scelto da lui fra quelli analizzati sull'ambiente isolato (stima: 0,10–0,40 $): un parere su un'analisi vera. Si misurano durata, ricerche, token e costo; `VALIDITY_COST_HINT` prende la misura arrotondata. Atteso: sotto i 120 s; un JSON valido; ogni fatto con una fonte.
- **Dopo**: la pagina senza parere, col parere «regge», col parere «da rifare» (dal seed), a 1280 e 390, e la stampa.
- **Impatto su chi usa l'app**: una scheda in più sulla pagina dell'analisi, che non fa niente finché non si preme il pulsante.
- **Passo dell'elenco chiuso dell'obbligo 4**: la run a pagamento e la migrazione su Turso, ciascuna col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_analysis_validity` (una colonna, additiva).
2. Rilettura: `PRAGMA table_info("Analysis")` con `validityJson`.

## 9. Documentazione

- `doc/guide/valutazione.md` § 2.6: il parere come posto dichiarato, fuori dalla valutazione (che cosa legge, che cosa non legge, che cosa non tocca); § 6: modello, effort, tetto, durata e costo misurati.
- `doc/guide/analisi-salvate.md`: la scheda. `CLAUDE.md`: una riga in «Current Features»; «Last Updated». `AGENTS.md`: i file nuovi sulle righe dei loro gruppi; saldo zero.
- Indice: riga B2c; regola 9 è già scritta su questo posto.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Il parere chiesto dal consulente per conto dell'owner | chiuso per scelta: non parte da solo (D-247); il consulente può dire che un parere esiste (23d) |
| Il parere su una «non so valutarla» | chiuso per scelta (§ 3) |
| La lettura di un documento intero (un bilancio) dentro il parere | chiuso per scelta: usa la ricerca web; chi lo vorrà importa `createDocumentReader` (16a) |

---

`/implementa doc/evoluzioni/19c-parere-ancora-valida.md` · Opus 5.6 · medium · M · una route AI nuova con la sua colonna e la sua scheda, e i due test che tengono il parere fuori dai prompt della valutazione.
