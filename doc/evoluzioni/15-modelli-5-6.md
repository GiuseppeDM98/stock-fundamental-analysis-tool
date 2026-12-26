# 15 — I modelli 5.6, DeepSeek fuori dall'app, un tetto alle ricerche

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 14 unita (l'ultimo golden del blocco: qui non si tocca un prompt di valutazione, report, lenti, nota web o ricerca; cambiano solo quelli dell'Advisor e delle date, col numero del tetto). **La usano**: 16 (la ricerca nasce su un solo fornitore), 17 (le sei run di riscontro), 18, 19 (il parere su Sonnet 5.6), 23a…23d.

L'app gira su una serie di modelli che non è più la corrente e porta un secondo fornitore che nessuno usa: ogni ramo «se è DeepSeek» è codice da leggere, provare e tenere vivo per niente.

## 1. Il problema oggi

1. **Nessun modello del catalogo è un modello corrente.** `AI_MODEL_IDS` (`types/ai-settings.ts:3-10`) elenca `claude-opus-5-5`, `claude-opus-4-8`, `claude-sonnet-5`, `claude-sonnet-5-5` e due DeepSeek; il default è `claude-opus-5-5` nel codice (`DEFAULT_AI_SETTINGS`, :107) e nella colonna (`prisma/schema.prisma:36`). Gli id sono ripetuti come ripiego in sei punti: `app/api/ai/deep-value/route.ts:38`, `app/api/ai/deep-value/verify/route.ts:76`, `app/api/ai/advisor/route.ts:23`, `app/api/ai/grounding/extract/route.ts:56`, `app/api/earnings/route.ts:22`, `lib/ai/ai-preferences.ts:72` e `:77`.
2. **Aggiungere gli id al catalogo non basta.** `buildThinkingParam` (`lib/ai/client.ts:34-41`) confronta per id esatto: col toggle spento un id 5.6 riceverebbe `{ type: "disabled" }`, che su Opus 5.6 e Sonnet 5.6 è un 400 (documentazione letta il 2026-12-26: il thinking non si spegne su nessuno dei due, e `between_tools` su Sonnet 5.6 non esiste più). `usesServerSideFallback` (:68-70) nomina solo i due 5.5.
3. **DeepSeek è in dodici file di codice**: il tipo `AiProvider` e il campo `provider` del catalogo; `getAiClient` (`client.ts:19-28`); `buildWebSearchTools` (:83-89) e `buildResearchTools` (:105); gli esecutori delle sue API di ricerca e lettura (`lib/ai/web-search-tool.ts`, per intero); `buildPromptCacheParam` (`lib/ai/tool-loop.ts:61`); `valuationSampleCount` (`lib/report/valuation-samples.ts:15`: un campione solo fuori da Claude); `updatePhaseSettings` e `researchAiSettings` (`ai-preferences.ts:70-92`); la chiave mancante nella ricerca (`app/api/ai/research/route.ts:92-95`); il badge delle tariffe (`lib/ai/deepseek-pricing.ts`, `components/ai-settings-control.tsx:21-28`, `:70-77`); `.env.example:33-40`; `e2e/support/env.ts:80`.
4. **L'Advisor e la ricerca delle date non hanno un tetto alle ricerche web**: `tools: buildWebSearchTools(aiSettings.model)` senza `maxUses` (`advisor/route.ts:219`, `earnings/route.ts:116`); una lente ne ha 5, la nota web 8.
5. **Lo stop `schema_enforcement_failed`, nuovo sui 5.6, non è letto da nessuno** (`git grep schema_enforcement_failed -- app lib`: niente). L'unico punto con un formato JSON imposto è l'estrazione dell'incolla (`extractBlock`, `grounding/extract/route.ts:204`), che inoltre fa `JSON.parse` di tutto il testo accumulato e non dell'ultimo blocco di testo.
6. **Il toggle del thinking è inerte** su Opus 5.5 e lo sarebbe su tutti e due i 5.6 (`ai-settings-control.tsx:62-68`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| M1 | Il catalogo ha due modelli: `claude-opus-5-6` (default) e `claude-sonnet-5-6`; ogni id tolto è un alias verso il successore, nel corpo di una richiesta, nel default salvato e su una corsa da riprendere | `__tests__/ai-settings-alias.test.ts`, `__tests__/ai-preferences.test.ts`, `__tests__/deep-value-route.test.ts` |
| M2 | Valutazione, report e lenti girano su Opus 5.6; ricerca, nota web, estrazione, ricerca delle date su Sonnet 5.6; il classificatore su Haiku 5.5, fuori dal catalogo | test delle route (il modello nel secondo argomento del ciclo); `__tests__/profile-decider.test.ts` |
| M3 | Ogni richiesta manda il thinking adattivo; il toggle non c'è più, né a schermo né nei corpi né nelle preferenze | `__tests__/ai-client.test.ts`; test dei componenti; `e2e` sul pannello |
| M4 | Nel codice, nei test e nei documenti non resta DeepSeek: `git grep -il deepseek -- . ":!doc/evoluzioni" ":!prisma/migrations" ":!Draft Release Temp.md"` trova solo `types/ai-settings.ts` (gli alias) e i test che li provano (le note di rilascio già scritte restano come storia) | il grep, nel collaudo |
| M5 | Advisor al più 8 ricerche per richiesta, ricerca delle date al più 3 e su Sonnet 5.6, con `allowed_callers: ["direct"]`; il numero è anche nel prompt | `__tests__/advisor-route-positions.test.ts`, `advisor-route-summaries.test.ts`, `__tests__/earnings-route.test.ts` (nuovo) |
| M6 | Un blocco dell'incolla che si chiude su `schema_enforcement_failed` si ritenta una volta, se dall'inizio della richiesta sono passati meno di 120 s, e poi fallisce con una frase sua; il JSON si legge dall'ultimo blocco di testo e, se da solo non è JSON, da tutti i blocchi di testo dell'ultimo messaggio | `__tests__/grounding-extract-route.test.ts` |
| M7 | La valutazione fa sempre cinque chiamate | `__tests__/valuation-samples.test.ts`, `__tests__/deep-value-phases.test.ts` |
| M8 | Sui due titoli della run di confronto, ogni fase misurata su 5.6 sta sotto i 240 s; la mediana e il suo scarto dall'intervallo del «prima» (§ 7) sono scritti in `misure-15.md` | la run di confronto (col sì), `misure-15.md` fuori dal repo |
| M9 | Il default della colonna `User.aiModel` è `claude-opus-5-6` e nessuna riga `User` resta su un id tolto | la migrazione; il conteggio prima e dopo |

## 3. Decisioni

- **Dell'owner**: D-236 (la serie 5.6 in una spec sua, prima delle run di riscontro; modifica D-74, supera D-172 nel punto del default), D-237 (DeepSeek fuori del tutto; ribalta D-70, D-71, T-35; decadono D-135, D-142, D-173, D-192), D-243 (la richiesta «un secondo modello» la ereditano questa run e il giro), D-269 (niente selettore del modello per la ricerca: chiusa per scelta), D-117 (nessuna richiesta sopra `high`: resta).
- **Adottate, ribaltabili**: T-226 (il catalogo, gli alias, Haiku fuori dal menu, Fable non selezionabile).
- **Adottate qui, ribaltabili** (T-257):
  - **Il thinking esce dalle impostazioni**: `AiSettings` è `{ model, effort }`. Le colonne `User.aiThinkingEnabled` e `Analysis.aiThinking` restano nello schema, non più lette né scritte, e le toglie la migrazione della 24 insieme alle altre due.
  - **I tetti**: `ADVISOR_MAX_SEARCHES = 8` (come la nota web: il suo prompt chiede una verifica per ogni titolo proposto), `EARNINGS_MAX_SEARCHES = 3` (una data si trova sul calendario della società o del mercato). Il tetto sta anche nel prompt.
  - **La ricerca delle date gira su Sonnet 5.6 a `medium`, fissa**: oggi segue il default dell'utente, quindi Opus.
  - **Il meccanismo degli strumenti eseguiti dal ciclo resta, generico**, senza DeepSeek (T-227): fino alla 16 non ha chiamanti nell'app, ed è coperto dai suoi test.
  - **Gli effort non cambiano**: `high` per valutazione, report, lenti, ricerca e nota web, `medium` per estrazione e date. Le leve sopra i 240 s sono quelle già decise; per le richieste della run di confronto nessuna è sull'effort: nota web → `UPDATE_MAX_SEARCHES` da 8 a 5 (D-153; solo in quel caso si rigenera il caso (7) del golden, nella sola riga del numero); valutazione → `VALUATION_DEADLINE_MS` (T-108); se una metà del report passa i 240 s la sessione si ferma e lo dice (D-152); per le altre richieste valgono quelle della tabella di § 5.
  - **Il secondo tentativo dell'estrazione** parte solo nei primi 120 s della richiesta (`EXTRACT_RETRY_WINDOW_MS`): i blocchi stanno in una richiesta sola da 300 s, e un secondo tentativo lungo farebbe perdere anche quelli riusciti. I 120 s sono una scelta, non una misura.
  - **Il JSON dell'estrazione** si legge dall'ultimo blocco di testo e, in seconda battuta, da tutti i blocchi dell'ultimo messaggio in fila: dopo un ripiego a metà uscita il modello di ripiego può ricominciare o continuare, e così si leggono tutti e due i casi.
  - **Le costanti dei tetti stanno accanto al prompt che le stampa**, non in `lib/ai/client.ts` (`server-only`), come `UPDATE_MAX_SEARCHES`.
  - **Il corpo della ricerca non porta più il modello**: `POST /api/ai/research` riceve `{ ticker }`; un corpo con `aiSettings` è un 400 (lo schema è stretto).
  - **Un'analisi salvata tiene il suo `aiModel` com'è** (è storia: chi l'ha prodotta); una corsa interrotta su un modello tolto riprende sul successore e la riga prende il suo id.
  - **La run di confronto** è su due titoli del giro del 2026-11-28, CE.MI (finanziario) e RACE.MI (operativo), sul dataset dell'ultima run di ciascuno nella cartella del giro (`CE.MI-09g-ter.json`, `RACE.MI-09e-3.json`; eccezione dichiarata al `<TICKER>-run1.json` della regola 17: quello di CE.MI non ha patrimonio né azioni, e dalla 11 finirebbe «non so valutarla»): nota web, valutazione, report; senza ricerca e senza lenti.

## 4. La soluzione

### 4.1 Il catalogo (`types/ai-settings.ts`)

```ts
export const AI_MODEL_IDS = ["claude-opus-5-6", "claude-sonnet-5-6"] as const;
export type AiModelId = (typeof AI_MODEL_IDS)[number];

export interface AiSettings { model: AiModelId; effort: AiEffort }
export interface AiModelInfo { label: string; efforts: readonly AiEffort[] }

// Every model the menu or a fallback note may name, offered in the menu or not.
export const MODEL_LABELS: Record<string, string> = {
  "claude-opus-5-6": "Claude Opus 5.6", "claude-sonnet-5-6": "Claude Sonnet 5.6",
  "claude-opus-5-5": "Claude Opus 5.5", "claude-sonnet-5-5": "Claude Sonnet 5.5",
  "claude-opus-5": "Claude Opus 5", "claude-opus-4-8": "Claude Opus 4.8", "claude-sonnet-5": "Claude Sonnet 5",
  "claude-haiku-5-5": "Claude Haiku 5.5",
};

export const AI_MODEL_CATALOG: Record<AiModelId, AiModelInfo> = {
  "claude-opus-5-6": { label: MODEL_LABELS["claude-opus-5-6"], efforts: CLAUDE_EFFORTS },
  "claude-sonnet-5-6": { label: MODEL_LABELS["claude-sonnet-5-6"], efforts: CLAUDE_EFFORTS },
};

// Ids the catalog no longer offers (2026-12): a stored default, an old tab's request and a run
// to resume keep resolving, each to the model that took its place.
export const LEGACY_AI_MODEL_IDS: Record<string, AiModelId> = {
  "claude-opus-5-5": "claude-opus-5-6",
  "claude-opus-4-8": "claude-opus-5-6",
  "claude-sonnet-5-5": "claude-sonnet-5-6",
  "claude-sonnet-5": "claude-sonnet-5-6",
  "deepseek-v4-pro": "claude-opus-5-6",
  "deepseek-flash": "claude-sonnet-5-6",
};

export const DEFAULT_AI_SETTINGS: AiSettings = { model: "claude-opus-5-6", effort: "high" };
```

`AiProvider`, `AiModelInfo.provider`, `supportsWebSearch` e `DEEPSEEK_EFFORTS` spariscono. `AI_EFFORT_LEVELS`, `callSiteDefaultEffort`, `capEffort`, `normalizeAiModelId`, `isAiModelId` restano come sono.

Le etichette si separano dal menu (`MODEL_LABELS`), perché servono anche a chi nel menu non c'è: i modelli di ripiego sul rifiuto. `modelLabel` (`lib/ai/fallback.ts:28`) legge da qui e ripiega sull'id grezzo; il catalogo prende le sue due etichette dalla stessa mappa, quindi nessuna è scritta due volte.

**Chi legge il catalogo senza passare dagli alias** (se resta com'è, perde dati in silenzio): `lib/datasets/parse.ts:52`, `researchMetaSchema = z.object({ model: z.enum(AI_MODEL_IDS), … })`: un dataset salvato con `claude-sonnet-5-5` si leggerebbe con `research: null`, e con lui sparirebbero le note di ricerca dai prompt (`lib/ai/deep-value-phases.ts:190`, `app/api/ai/deep-value/route.ts:192`, `lib/datasets/store.ts:144`), le righe attese per profilo e gli indirizzi non verificati (`components/dataset-section.tsx:412`, `:467`, `:471-475`). Diventa `model: z.string().transform(normalizeAiModelId).refine((id): id is AiModelId => id !== null)` (`parse.ts` è puro: importa da `types/`, non da `ai-preferences.ts`). `lib/datasets/research-run-store.ts:81` passa già da `aiModelIdSchema`: una ricerca a metà prosegue sul successore.

### 4.2 Il client (`lib/ai/client.ts`)

- `getAiClient()` perde l'argomento e ritorna l'unico client Anthropic; `anthropicClient` confluisce in lui (lo chiama anche `lib/ai/profile-decider.ts`). I test di route continuano a sostituire `getAiClient` (regola 14).
- `buildThinkingParam` sparisce; al suo posto `export const ADAPTIVE_THINKING: Anthropic.ThinkingConfigParam = { type: "adaptive" };`, usata dai sei chiamanti (`advisor/route.ts:216`, `deep-value/verify/route.ts:358`, `grounding/extract/route.ts:203`, `research/route.ts:136`, `earnings/route.ts:113`, `lib/ai/deep-value-phases.ts:118`). Il classificatore resta senza thinking (Haiku con lo strumento forzato lo salta).
- `usesServerSideFallback(model)`: `model === "claude-sonnet-5-6" || model === "claude-opus-5-6"`.
- `buildWebSearchTools(maxUses: number): Anthropic.ToolUnion[]`: sempre `[{ type: "web_search_20260209", name: "web_search", max_uses: maxUses, allowed_callers: ["direct"] }]`; non esiste più la variante senza tetto. I due tetti nuovi stanno nel file del loro prompt, che li stampa e che non è `server-only`: `export const ADVISOR_MAX_SEARCHES = 8;` in `lib/ai/advisor-prompts.ts`, `export const EARNINGS_MAX_SEARCHES = 3;` in `lib/ai/earnings-prompt.ts` (come `UPDATE_MAX_SEARCHES`, `deep-value-prompts.ts:281`); le route li importano da lì. Con `allowed_callers: ["direct"]` Advisor e date passano dalla ricerca filtrata dal codice del modello a quella diretta: i token letti possono cambiare, e la pagina del collaudo lo dice se una prova a mano lo mostra.
- **Il tetto sta anche nel prompt**, come nella nota web (`deep-value-prompts.ts:361`): `lib/ai/advisor-prompts.ts` (:105, :109, :132-133, dove chiede una verifica per ogni titolo proposto) guadagna «You have at most ${ADVISOR_MAX_SEARCHES} web searches in this answer: spend them on the tickers you propose, and say which ones you could not verify.»; `lib/ai/earnings-prompt.ts:38` «at most ${EARNINGS_MAX_SEARCHES} searches». I builder usano la costante del proprio file: nessun argomento nuovo.
- `buildResearchTools(budget: { searches: number; fetches: number })`: senza il modello, sempre i due strumenti nativi.

### 4.3 Il ciclo (`lib/ai/tool-loop.ts`) e ciò che si cancella

- `buildPromptCacheParam(model)` diventa `export const PROMPT_CACHE = { cache_control: { type: "ephemeral" } } as const;` (chiamanti: `verify/route.ts:372`, `research/route.ts:143`, `deep-value-phases.ts:248`, `:499`).
- Gli strumenti eseguiti dal ciclo diventano un'opzione, senza nomi cablati:

```ts
/** A tool the loop itself runs: the model calls it by name, the loop answers with its text. */
export type ClientTool = { run: (input: unknown) => Promise<string>; countsAgainstBudget?: boolean };

export interface ToolLoopOptions {
  clientTools?: Record<string, ClientTool>;
  fetchBudget?: number; // calls left to the tools that count against it
  signal?: AbortSignal;
  onFirstEvent?: () => void;
  logLabel?: string;
}
```

  `answerClientToolCalls(message, tools, budget)` risponde alle `tool_use` il cui nome è in `tools` (le altre non le vede: senza `clientTools` ritorna `null`, come oggi su Claude); una chiamata a uno strumento con `countsAgainstBudget` oltre il bilancio riceve `fetchBudgetText`, come oggi `web_fetch`. Gli strumenti con `countsAgainstBudget` si eseguono uno alla volta, nell'ordine delle chiamate, come oggi le letture; gli altri in parallelo, come oggi le ricerche; i risultati tornano nell'ordine delle chiamate. `clientToolCalls` (:68) si toglie: `logRoundUsage` perde il terzo argomento e stampa `searches=` e `fetches=` dal solo `server_tool_use` (0 se manca); il conto delle chiamate del client lo aggiunge la 16a, che ne ha uno da stampare. Nessun chiamante passa `clientTools` fino alla 16a.
- Si cancellano: `lib/ai/web-search-tool.ts`, `lib/ai/deepseek-pricing.ts`, `__tests__/web-search-tool.test.ts`, `__tests__/deepseek-pricing.test.ts`. `FETCH_FAILED_PREFIX` e la lettura delle fonti da un `tool_result` (`lib/ai/transcript-urls.ts`) restano: la 16 li usa. I commenti che nominano DeepSeek in `tool-loop.ts`, `transcript-urls.ts`, `deep-value-phases.ts`, `error-status.ts`, `research-prompt.ts` si riscrivono al presente.

### 4.4 Le preferenze (`lib/ai/ai-preferences.ts`)

- `AiSettingsOverride = { model?: string; effort?: AiEffort }`; `resolveAiSettings` legge `aiModel` e `aiEffort` (non più `aiThinkingEnabled`); la scorciatoia iniziale vale con modello ed effort.
- `updatePhaseSettings(runModel)` diventa `export const UPDATE_PHASE_SETTINGS: AiSettings = { model: "claude-sonnet-5-6", effort: "high" };` (lo legge `phaseModelSettings`, `deep-value-phases.ts:104-109`).
- `RESEARCH_AI_SETTINGS = { model: "claude-sonnet-5-6", effort: "high" }`; `researchAiSettings` sparisce: la route usa la costante.
- `app/api/settings/ai/route.ts`: lo schema perde `thinking` (oggi a :17 è **obbligatorio**: un client che non lo manda prende 400); `GET` e `PATCH` rispondono `{ model, effort }`; `PATCH` non scrive `aiThinkingEnabled`. Un utente con `aiThinkingEnabled = false` salvato non ha più effetto: la colonna non si legge.

### 4.5 Le route

| Route | Ripiego | Che altro cambia |
|---|---|---|
| `ai/deep-value/route.ts` | `{ model: "claude-opus-5-6", effort: "high" }` | lo schema del corpo perde `thinking`; `thinkingRecorded` (:85-89) sparisce e `aiThinking` non si scrive più; alla ripresa (:165-171) la condizione perde `claimed.aiThinking != null` (la colonna non è più scritta: senza questo taglio ogni ripresa cadrebbe in silenzio sul default dell'utente) e il modello passa da `normalizeAiModelId(claimed.aiModel)`: se è un alias, `claimRunPhase` scrive l'id nuovo sulla riga, come già fa con l'effort (`lib/analyses-store.ts:171-174`; oggi a :194 restituisce `row.aiModel` com'è, e l'analisi direbbe 5.5 girando su 5.6) |
| `ai/deep-value/verify/route.ts` | lo stesso | lo schema perde `thinking` |
| `ai/advisor/route.ts` | `{ model: "claude-sonnet-5-6", effort: "high" }` | `tools: buildWebSearchTools(ADVISOR_MAX_SEARCHES)`; lo schema perde `thinking` |
| `earnings/route.ts` | `EARNINGS_AI_SETTINGS = { model: "claude-sonnet-5-6", effort: "medium" }`, **fisso**: non passa più da `resolveAiSettings` (:95), che oggi la fa girare sul default dell'utente, cioè su Opus | `tools: buildWebSearchTools(EARNINGS_MAX_SEARCHES)`; il tetto dei giri torna quello di default (`DEEP_RESEARCH_MAX_TOOL_ITERATIONS`, `tool-loop.ts:30`, era nato per DeepSeek e resta senza chiamanti: si toglie); l'errore sul rifiuto (:139) diventa «The model declined this lookup. Try again later.», perché il default dell'utente non la governa più; si riscrivono i commenti che dicono «default model» (:2, :98-107, :133-136, e in `lib/ai/earnings-prompt.ts` :2 e :16-23) |
| `ai/grounding/extract/route.ts` | `EXTRACT_AI_SETTINGS = { model: "claude-sonnet-5-6", effort: "medium" }` | § 4.6 |
| `ai/research/route.ts` | `RESEARCH_AI_SETTINGS` | il corpo d'avvio è `{ ticker }` (`startSchema`, :56-69, resta `.strict()`: chi manda ancora `aiSettings` riceve 400); `missingKeyError` guarda la sola `ANTHROPIC_API_KEY`; `maxIterations` e `fetchBudget` come oggi |

Lato client: `startResearch(ticker)` (`lib/dataset-client.ts`) perde `aiSettings`; `components/advisor-client.tsx:408`, `deep-value-panel.tsx:214`, `use-lens-run.ts:91`, `use-deep-value-run.ts:42`, `lib/ai-settings-client.ts` non mandano più `thinking`.

Il mirror di `Analysis.aiThinking` si toglie da dove è elencato: `NewRunInput` e la riga letta (`lib/analyses-store.ts:40`, `:53`, `:94`, `:133`, `:196`), `lib/analyses-select.ts:52`, `types/analysis.ts:74`, il seed.

### 4.6 L'estrazione dell'incolla

In `extractBlock` (`grounding/extract/route.ts`): il JSON si legge dall'ultimo blocco `text` dell'ultimo messaggio dell'assistente (`StreamLoopResult.messages`), non dal testo accumulato; se quel blocco da solo non è JSON, si prova una volta con tutti i blocchi `text` dello stesso messaggio uniti senza separatore (dopo un ripiego a metà uscita il testo di prima del confine resta, e il modello di ripiego può averlo continuato). Se non è JSON nemmeno così, valgono gli errori di oggi (:227-233). Se `stopReason === "schema_enforcement_failed"` (confrontato come stringa: il tipo `StopReason` dell'SDK 0.133.0 non lo elenca) il blocco si ritenta **una volta**, e solo se dall'inizio della richiesta sono passati meno di `EXTRACT_RETRY_WINDOW_MS = 120_000` (costante della route, la leva di questa richiesta; l'istante d'inizio lo prende `POST` con `Date.now()` prima di lanciare i blocchi e lo passa a `extractBlock`). Al secondo esito uguale, o fuori da quella finestra, lancia `Block ${block.id}: the model could not fit its answer to the expected shape.`, che finisce fra i blocchi falliti come ogni altro errore del blocco.

### 4.7 A schermo

- `components/ai-settings-control.tsx`: via l'effetto e lo stato del badge (:21-28), via il badge (:70-77), via la casella `thinking` (:62-68); restano i due menu. `components/ai-preferences-modal.tsx:45-48`: «Default model and effort used across Deep Value, the Analyst panel and the Advisor. Individual panels can override this per run.»
- Nessuna etichetta nuova nel dizionario; le chiavi rimaste senza lettori si tolgono.

### 4.8 I campioni

`valuationSampleCount` sparisce da `lib/report/valuation-samples.ts`; `runValuationPhase` (`deep-value-phases.ts:427-432`) lancia sempre `runSamples` con `VALUATION_SAMPLES` e chiude con `MIN_VALID_SAMPLES` (dalla 10 attraverso `closeValuation`, C-35).

### 4.9 Lo schema e la migrazione

`prisma/schema.prisma:36`: `aiModel String @default("claude-opus-5-6")`; il commento di `aiModel` (:35) resta vero, quello sopra (:33-34) diventa «Global AI preferences — the model and effort default of deep-value, verify and advisor, unless overridden per-request.» `DATABASE_URL="file:./dev.db" npx prisma migrate dev --create-only --name default_model_opus_5_6` scrive il file senza applicarlo: ricostruisce `User` come ha fatto `20261128174103_default_model_opus_5_5` (SQLite non cambia un default in loco). In fondo, prima di `PRAGMA foreign_keys=ON`, si aggiungono a mano i due `UPDATE` qui sotto, e solo allora `DATABASE_URL="file:./dev.db" npx prisma migrate dev` la applica (senza `--create-only` il file si applicherebbe prima degli `UPDATE`, e modificarlo dopo ne cambierebbe l'impronta):

```sql
-- Rows on a model the catalog no longer offers move to the one that took its place.
UPDATE "User" SET "aiModel" = 'claude-opus-5-6' WHERE "aiModel" IN ('claude-opus-5-5', 'claude-opus-4-8', 'deepseek-v4-pro');
UPDATE "User" SET "aiModel" = 'claude-sonnet-5-6' WHERE "aiModel" IN ('claude-sonnet-5-5', 'claude-sonnet-5', 'deepseek-flash');
```

Le righe `Analysis` e `ResearchRun` non si toccano. Il seed: `scripts/seed-e2e.ts:354` `model: "claude-sonnet-5-6"`; le due analisi (:870, :899) restano una su un id tolto (`claude-opus-4-8`, com'è: la storia non si riscrive) e una su `claude-opus-5-6`.

### 4.10 Il comando e l'ambiente

- **Il primo passo della sessione**: `scripts/comparison-run.ts` guadagna `probe <model-id>` (intestazione, `USAGE` e `main`). Usa l'SDK Anthropic direttamente (`new Anthropic()`, la chiave dall'ambiente), non `lib/ai/client.ts`, che è `server-only`; l'id è una stringa libera, non del catalogo, che in quel momento non lo conosce ancora. Manda un messaggio di una riga con `max_tokens` 64, thinking adattivo, effort `low`; stampa il modello e lo `stop_reason`, oppure lo stato e il messaggio dell'errore. Non apre un database e non chiede un server.
- Il comando (dalla 10): `ResearchMeta.model` scritto da `ricerca-chiudi` è l'id del catalogo che l'app userebbe, quindi `RESEARCH_AI_SETTINGS.model`; ogni id scritto a mano in `.claude/commands/deep-value.md` e in `scripts/deep-value/` si legge dalle costanti.
- La prosa che nomina «5.5» o DeepSeek nel codice si riscrive al presente: `lib/earnings-client.ts:15`, `lib/grounding-client.ts:25`, `lib/ai/grounding-extract-prompt.ts:2`, `lib/ai/earnings-prompt.ts:17-18`, `types/earnings.ts:4`, `types/dataset.ts:145`, `components/earnings-badge.tsx:11`, `prisma/schema.prisma:257`, `lib/ai/deep-value-phases.ts:8`, `:81-82`, `:102`, `:178`, `lib/ai/tool-loop.ts:197`, `lib/ai/profile-decider.ts:12-13`, `e2e/support/test.ts:14`. `scripts/seed-e2e.ts:354` è tipato `ResearchMeta` e lo ereditano altre ricerche del seed (:459): `npm run typecheck` resta rosso finché non cambia.
- `.env.example`: via il blocco DeepSeek (:33-40). `e2e/support/env.ts:80`: via la riga. In produzione la variabile `DEEPSEEK_API_KEY` su Vercel resta fino alla promozione della 25: il codice di `main` la legge ancora, quello di questa spec no.

### 4.11 Il servizio esterno: che cosa provare per primo

Opus 5.6 chiede la conservazione dei dati a 30 giorni sull'organizzazione (Opus 5.5 no): con un'organizzazione a conservazione zero che non lo copre ogni richiesta dà 400. **Dopo il solo comando `probe` (§ 4.10) e prima del resto del codice**, col sì dell'owner (pochi centesimi): `npx tsx --env-file=.env.local scripts/comparison-run.ts probe claude-opus-5-6`, poi lo stesso con `claude-sonnet-5-6` (`--env-file=.env` dove le variabili stanno lì: `tsx` da solo non legge nessuno dei due file). Se Opus risponde 400 per la conservazione, la sessione si ferma e lo dice: l'impostazione è nella Console di Anthropic ed è dell'owner. Un 400 di altra natura (un parametro che la 5.6 non accetta) si legge nel messaggio e si corregge qui.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: niente cambia in ciò che un prompt riceve; i prompt di valutazione, report, lenti, nota web e ricerca non sono toccati, e quelli dell'Advisor e delle date guadagnano solo il numero del tetto.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: cambiare modello non sposta un controllo; la run di confronto dice se sposta i numeri.
- **Il golden non cambia**: questa spec non tocca un carattere dei prompt nel golden (nota web, valutazione, report, lenti) né di quelli della ricerca; cambiano solo i prompt dell'Advisor e delle date, che nel golden non ci sono. Un'istantanea che si muove è un errore, salvo la leva della nota web (§ 3), che muove la sola riga del numero nel caso (7).
- **Sui 5.6 una storia modificata è un 400**: se si rimanda un blocco di thinking, `system`, `tools` e i messaggi precedenti devono essere identici. Dentro un giro il ciclo rimanda gli stessi parametri; fra una fase e l'altra i turni dell'assistente sono ricostruiti come solo testo (`reconcileMessages`, `buildCritiqueAssistantTurn`, la seconda metà del report): resta così. Dopo un ripiego a metà uscita `prepareTurnForReplay` (`lib/ai/fallback.ts:43`) toglie i blocchi di thinking prima del blocco `fallback`: letto, non provato; lo prova la run di confronto se capita, e un 400 lì si riporta nella pagina col testo dell'errore.
- **Lo strumento forzato è un 400 su Opus e Sonnet 5.6**: nell'app lo usa solo il classificatore, su Haiku. Chi sposta il classificatore a un modello più grande deve cambiare la chiamata (non è di questa spec).
- **L'effort di default di Sonnet 5.6 è `medium`**: ogni richiesta dell'app lo dichiara (`buildEffortConfig`), quindi non agisce. Una chiamata nuova che non lo dichiara erediterebbe `medium`.
- **Un alias non riscrive la storia**: `normalizeAiModelId` serve solo a ciò che deve ancora girare (default, corpo, ripresa); `Analysis.aiModel` di un'analisi finita non si riscrive.
- **Sotto i 240 s** (regola 16): cambia il modello di ogni richiesta. Le attese sono le durate misurate sui 5.5 (`doc/guide/valutazione.md` § 2.9), perché prompt ed effort restano:

| Richiesta | Attesa | Leva | Chi la misura |
|---|---|---|---|
| nota web | 36–60 s | `UPDATE_MAX_SEARCHES` da 8 a 5 | la run di confronto (§ 7) |
| valutazione | 49–187 s | `VALUATION_DEADLINE_MS` | la run di confronto |
| report, prima e seconda metà | 94–129 s, 69–105 s | nessuna: ci si ferma (D-152) | la run di confronto |
| parti della ricerca | al più 126 s | `PROFILE_ROWS_YEARS`, poi `RESEARCH_PART_BUDGET` | la 16a e le sei run della 17 (§ 4.7) |
| lenti: cieca, riconciliazione, finale | 33–88 s, 51–168 s, 7–23 s | `LENS_MAX_SEARCHES`, `LENS_CRITIQUE_MAX_WORDS`, `LENS_PHASE_EFFORT_CEILING.final` | le sei run della 17 |
| estrazione, Advisor, date | mai misurate | `EXTRACT_RETRY_WINDOW_MS`, `ADVISOR_MAX_SEARCHES`, `EARNINGS_MAX_SEARCHES` | nessuno in questa serie: lo si dichiara nella pagina |

- **Migrazioni** (regola 12): la ricostruzione di `User` va in un colpo solo con le chiavi esterne spente (`AGENTS.md § Prisma 7 + Turso`), con dump fuori dal repo e conteggi di tutte le tabelle prima e dopo. In produzione gira ancora il codice di `main`, che per un id che non conosce ripiega sul default della route: applicarla prima della promozione non rompe niente. Il suo file ha l'elenco fisso delle colonne di `User` di oggi: applicato dopo una migrazione che ne aggiunge (19b, 08b1) le cancellerebbe coi loro valori (§ 8, punto 2).
- **Nessuna etichetta della serie nel codice** (regola 1).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/ai-settings-alias.test.ts`, `ai-settings-effort.test.ts` | i sei alias; un id ignoto è `null`; gli effort dei due modelli | un alias mancante |
| Puro | `__tests__/ai-client.test.ts` | `ADAPTIVE_THINKING`; `usesServerSideFallback` vero sui due 5.6 e falso su Haiku; `buildWebSearchTools(5)` porta `max_uses: 5` e `allowed_callers`; `buildResearchTools` senza modello | togliere `allowed_callers` |
| Puro | `__tests__/tool-loop.test.ts` | uno strumento finto in `clientTools` riceve la chiamata e il ciclo prosegue; oltre il bilancio risponde il testo del bilancio; senza `clientTools` una `tool_use` chiude il giro come oggi; due strumenti col bilancio partono uno dopo l'altro, due senza insieme; la riga di log conta dal solo `server_tool_use` | rispondere a uno strumento non registrato |
| Server | `__tests__/ai-preferences.test.ts`, `settings-ai-patch.test.ts` | default salvato su un id tolto → successore; il corpo con `thinking` di una scheda vecchia è accettato e ignorato; `PATCH` non scrive `aiThinkingEnabled` | leggere ancora la colonna |
| Route | `__tests__/deep-value-route.test.ts`, `verify-route.test.ts`, `research-route.test.ts` | il modello e il thinking nel secondo argomento del ciclo; una riga `claude-opus-5-5` ripresa gira su `claude-opus-5-6` e la query di `claimRunPhase` scrive l'id nuovo; nella ricerca un corpo con `aiSettings` risponde 400 e non chiama il modello (al posto dei due casi DeepSeek, `research-route.test.ts:492` e `:517`) | usare `claimed.aiModel` com'è; togliere `.strict()` da `startSchema` |
| Route | `__tests__/advisor-route-positions.test.ts`, `advisor-route-summaries.test.ts` | `tools` col tetto di 8 e `allowed_callers`; il prompt nomina il numero | togliere il numero dal prompt |
| Route | `__tests__/earnings-route.test.ts` (**nuovo**: ambiente node, regola 14 con `runCreateWithToolLoop` al posto di `runStreamWithToolLoop`, mock di `auth` e `db`) | con un default salvato su Opus: modello `claude-sonnet-5-6`, effort `medium`, `max_uses: 3` con `allowed_callers`, il 3 nel sistema; un rifiuto risponde 502 con la frase nuova. `earnings-max-tokens.test.ts` cambia solo nel commento (:8-11) | far passare le date da `resolveAiSettings` |
| Route | `__tests__/grounding-extract-route.test.ts` | `schema_enforcement_failed` due volte → blocco fallito con la frase; una volta e poi `end_turn` → riuscito; una volta oltre i 120 s (orologio finto) → fallito senza una seconda chiamata; due blocchi di testo, il secondo JSON intero → si legge l'ultimo; un JSON spezzato in due blocchi → si legge l'unione | leggere il testo accumulato; togliere la finestra |
| Puro | `__tests__/valuation-samples.test.ts`, `deep-value-phases.test.ts` | sempre cinque chiamate; i casi che usavano `deepseek-v4-pro` per avere un campione solo (:583, :594, :735, :744) si riscrivono con cinque: valuta mancante (:594) e scala del dataset (:735) provano regole che restano | — |
| Puro | `__tests__/datasets-parse.test.ts`, `__tests__/ai-fallback.test.ts` | un dataset salvato con `research.model: "claude-sonnet-5-5"` si rilegge con `research` non nullo e il modello successore; la nota di ripiego nomina «Claude Sonnet 5» e non l'id grezzo (:70-71, :76-79) | lasciare `z.enum(AI_MODEL_IDS)` |
| Componente | `__tests__/ai-settings-control.test.tsx` (**nuovo**: oggi i pannelli lo sostituiscono con un finto) | due modelli nel menu, nessuna casella, nessun badge | lasciare la casella |
| e2e | `e2e/pages.spec.ts` | il pannello di `/analyze` e la finestra delle preferenze senza toggle | — |

I test da aggiornare li trovano `npm run typecheck` e `git grep -lE "claude-(opus-5-5|opus-4-8|sonnet-5)|deepseek|aiThinking|anthropicClient|buildThinkingParam|thinking: (true|false)" -- __tests__ e2e scripts` (ventisette file il 2026-12-26, più `__tests__/transcript-urls.test.ts`, `e2e/support/env.ts` e `e2e/support/test.ts`, che scrivono DeepSeek con le maiuscole): è il lavoro più lungo della sessione. Quattro casi che i nomi non dicono: in `tool-loop.test.ts` si toglie quello che conta nel log le chiamate del client (:116-127); `profile-decider.test.ts:6` finge `anthropicClient` e deve fingere `getAiClient`; `analyses-contract.test.ts:42` perde `aiThinking`; in `grounding-extract-route.test.ts` `answerWithJson` (:47) deve ritornare anche `messages`, col blocco di testo, perché § 4.6 legge da lì.

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie del pannello di `/analyze`, del pannello degli analisti, dell'Advisor e della finestra delle preferenze, a 1280 e 390: prima con casella e (su DeepSeek) badge, dopo senza.
- **Il grep di M4**, con l'esito atteso scritto nella pagina.
- **La richiesta di prova** di § 4.11, col sì.
- **La run di confronto** (regola 17), col sì dell'owner e il costo detto al lancio (stima: 6–8 $ a listino più un terzo per i tentativi falliti): `scripts/comparison-run.ts` sul database isolato, `import CE.MI-09g-ter.json` (porta già il profilo `financial` del classificatore, il patrimonio e le azioni che la 11 chiede; il `run1` del 2026-11-28 non li ha) e `import RACE.MI-09e-3.json --profile operating` (lo stesso dataset del 2026-11-28, che non porta un profilo: senza, dalla 11 la valutazione non parte); fasi `update`, `valuation`, `report1`, `report2` sui modelli nuovi; export nella cartella del giro col suffisso `-15`. **Il «prima»** sono quegli stessi due file, su Opus 5.5. **Dichiarato prima**: ogni fase sta sotto i 240 s (è il criterio, M8); la mediana del valore base di ciascun titolo è attesa dentro l'intervallo dei cinque campioni del «prima», o fuori per meno del 15 %. Lo scarto misura insieme il modello e i prompt cambiati dopo quelle run (dalla 11 alla 14, e per RACE.MI anche i metodi per profilo delle 09f e 09g): si riporta, non si attribuisce al modello. Fuori dall'attesa la sessione non si ferma: lo scrive nella pagina e in `misure-15.md`, perché è un dato che il giro deve conoscere. Oltre i 240 s scatta la leva di quella fase (§ 3) e si rimisura una volta; per una metà del report la sessione si ferma e lo dice.
- **Col comando** (regola 18): `/deep-value ENI.MI CE.MI` sul database isolato, per provare che il comando gira ancora sul catalogo nuovo; nessun numero atteso in movimento (il modello del comando è quello della sessione).
- **Impatto su chi usa l'app**: nel menu restano due modelli; chi aveva scelto un modello tolto si ritrova sul successore; la casella del thinking sparisce; l'Advisor fa al più otto ricerche per risposta.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso (produzione) e le due richieste a pagamento, ciascuna col suo sì.

## 8. Messa in esercizio

1. Dump di Turso fuori dal repo e conteggi di tutte le tabelle.
2. La migrazione `…_default_model_opus_5_6`, in un colpo solo con le chiavi esterne spente. Se il passo è rimandato e la 19b o la 08b1 sono già su Turso, questo file non si applica com'è: vale 25 § 4.2.
3. Rilettura in sola `SELECT`: `SELECT "aiModel", COUNT(*) FROM "User" GROUP BY 1` (attese solo righe sui due id nuovi); `PRAGMA table_info("User")` (il default); i conteggi uguali a prima.
4. Su Vercel, dopo la promozione della 25 (non prima: il codice di `main` la legge ancora), l'owner può togliere `DEEPSEEK_API_KEY`: non è un passo di questa sessione.

Senza il sì il passo resta scritto nella riga di § 5 dell'indice.

## 9. Documentazione

- `doc/guide/valutazione.md` § 6 (chi gira che cosa, effort e tetti: riscritto sui tre modelli; via DeepSeek; le righe 62, 66, 96 (la route scrive solo `aiModel` e `aiEffort`: via `aiThinking` e `buildThinkingParam`), 153, 177-181, 203, 217-219 e i gotcha di § 7 che lo nominano; :311, dove la ricerca delle date non è più fra le scelte dell'utente), § 2.9 (le durate misurate sui 5.6 di nota web, valutazione e report). Una riga nuova: il modello della ricerca è fisso perché costi e durate sono misurati su quello (D-269).
- `doc/guide/dataset.md` (:14, l'estrazione su Sonnet 5.6; :70-99: la ricerca su DeepSeek; la tabella dei costi, coi prezzi di oggi), `doc/guide/collaudo.md` (:31, :69; § 6, :71: il comando `probe`), `doc/guide/advisor.md` (il tetto; :15, il modello di ripiego), `doc/guide/monitor.md` (:70: la ricerca delle date gira fissa su Sonnet 5.6 a `medium`, non sul default dell'utente, con al più 3 ricerche).
- `CLAUDE.md`: § Tech Stack (la riga dei modelli), § Required ENV Vars (via `DEEPSEEK_API_KEY`), § Known Issues (via la frase su DeepSeek), § Not yet present: si tolgono quattro voci (il selettore della ricerca, le ricerche DeepSeek in serie, la nota accanto al toggle, il tetto di Advisor e trimestrali); «Last Updated».
- `AGENTS.md` (:11, :41, dove le date non girano più sul «default model» e l'estrazione è su Sonnet 5.6, :42, :43, via `valuationSampleCount`, :307, dove `ADAPTIVE_THINKING` prende il posto di `buildThinkingParam` e `getAiClient` quello di `anthropicClient`, :107 e :237, dove la ricerca delle date gira fissa su Sonnet 5.6 a `medium` con al più 3 ricerche e non sul default dell'utente, :231-232, :470; l'albero perde due file): saldo sotto zero. `README.md` (:45, :73, :418-420), `SETUP.md` (:68, :204, :215), `WORKFLOW.md` (:259, :280), `.env.example`, `Draft Release Temp.md` (una voce per chi usa l'app, che dice anche che i modelli DeepSeek non ci sono più; le voci già scritte non si toccano).
- Indice: C-40 nasce qui; regola 10 è già scritta al presente dalla 15 in poi; § 5 riga A8 con la frase della run.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Lo strumento unico di lettura dei documenti eseguito dal ciclo | 16 (usa `clientTools`) |
| Togliere le colonne `User.aiThinkingEnabled` e `Analysis.aiThinking` | 24 (la migrazione distruttiva), applicata dalla 25 |
| Le versioni `_20260318` degli strumenti web | chiuso per scelta: le `_20260209` restano disponibili e i tetti sono misurati su quelle |
| Fable 5.2 nel menu | chiuso per scelta (T-226): lo usa solo il supervisore del consulente (23c) |
| Il confronto fra le valutazioni del comando e quelle dell'API sui cinque titoli | 17 (lotto 5, D-243) |
| La pagina delle impostazioni che raccoglie modello, lingua, avvisi | 08b1 |

---

`/implementa doc/evoluzioni/15-modelli-5-6.md` · Opus 5.6 · medium · L · un catalogo e un tipo che cambiano in una quarantina di file, una migrazione che ricostruisce `User`, e una run a pagamento da leggere.
