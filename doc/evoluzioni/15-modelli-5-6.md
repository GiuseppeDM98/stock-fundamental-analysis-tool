# 15 — I modelli 5.6, DeepSeek fuori dall'app, un tetto alle ricerche

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 13 rilievi, 1 decisione.
> **Dipende da**: 14 unita (l'ultimo golden del blocco: qui non si tocca un prompt di valutazione, report, lenti, nota web o ricerca; cambiano solo quelli dell'Advisor e delle date, con la riga del tetto); 12b (`MEASURED_COST_SETTINGS`, `isCostMeasured` e i testi del costo). **La usano**: 16a, 16b (la ricerca nasce su un solo fornitore), 17 (le sei run di riscontro; la voce `lenses` di `MEASURED_COST_SETTINGS`), 18, 19c (il parere su Sonnet 5.6), 23a…23d.

L'app gira su una serie di modelli che non è più la corrente e porta un secondo fornitore che nessuno usa: ogni ramo «se è DeepSeek» è codice da leggere, provare e tenere vivo per niente.

## 1. Il problema oggi

1. **Nessun modello del catalogo è un modello corrente.** `AI_MODEL_IDS` (`types/ai-settings.ts:3-10`) elenca `claude-opus-5-5`, `claude-opus-4-8`, `claude-sonnet-5`, `claude-sonnet-5-5` e due DeepSeek; il default è `claude-opus-5-5` nel codice (`DEFAULT_AI_SETTINGS`, :107) e nella colonna (`prisma/schema.prisma:36`). Gli id sono ripetuti come ripiego in sette punti: `app/api/ai/deep-value/route.ts:38`, `app/api/ai/deep-value/verify/route.ts:76`, `app/api/ai/advisor/route.ts:23`, `app/api/ai/grounding/extract/route.ts:56`, `app/api/earnings/route.ts:22`, `lib/ai/ai-preferences.ts:72` e `:77`.
2. **Aggiungere gli id al catalogo non basta.** `buildThinkingParam` (`lib/ai/client.ts:34-41`) confronta per id esatto: col toggle spento un id 5.6 riceverebbe `{ type: "disabled" }`, che su Opus 5.6 e Sonnet 5.6 è un 400 (documentazione letta il 2026-12-26: il thinking non si spegne su nessuno dei due, e `between_tools` su Sonnet 5.6 non esiste più). `usesServerSideFallback` (:68-70) nomina solo i due 5.5.
3. **DeepSeek è nominato in quindici file di `app`, `lib`, `components` e `types`**, più `.env.example` e due file di `e2e/support`; `lib/report/valuation-samples.ts` ha un ramo sul fornitore senza nominarlo. I punti che contano: il tipo `AiProvider` e il campo `provider` del catalogo; `getAiClient` (`client.ts:19-28`); `buildWebSearchTools` (:83-89) e `buildResearchTools` (:105); gli esecutori delle sue API di ricerca e lettura (`lib/ai/web-search-tool.ts`, per intero); `buildPromptCacheParam` (`lib/ai/tool-loop.ts:61`); `valuationSampleCount` (`lib/report/valuation-samples.ts:15`: un campione solo fuori da Claude); `updatePhaseSettings` e `researchAiSettings` (`ai-preferences.ts:70-92`); la chiave mancante nella ricerca (`app/api/ai/research/route.ts:92-95`); il badge delle tariffe (`lib/ai/deepseek-pricing.ts`, `components/ai-settings-control.tsx:21-28`, `:70-77`); `.env.example:33-40`; `e2e/support/env.ts:80`.
4. **L'Advisor e la ricerca delle date non hanno un tetto alle ricerche web**: `tools: buildWebSearchTools(aiSettings.model)` senza `maxUses` (`advisor/route.ts:219`, `earnings/route.ts:116`); una lente ne ha 5, la nota web 8.
5. **Lo stop `schema_enforcement_failed`, nuovo sui 5.6, non è letto da nessuno** (`git grep schema_enforcement_failed -- app lib`: niente). L'unico punto con un formato JSON imposto è l'estrazione dell'incolla (`extractBlock`, `grounding/extract/route.ts:204`), che inoltre fa `JSON.parse` di tutto il testo accumulato e non dell'ultimo blocco di testo.
6. **Il toggle del thinking è inerte** su Opus 5.5 e lo sarebbe su tutti e due i 5.6 (`ai-settings-control.tsx:62-68`).
7. **Le cifre di costo e durata accanto a «Generate»** (12b) sono misurate su Opus 5.5 a `high`, il modello di `MEASURED_COST_SETTINGS`, che qui esce dal catalogo: con Opus 5.6 non è misurata nessuna delle tre.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| M1 | Il catalogo ha due modelli: `claude-opus-5-6` (default) e `claude-sonnet-5-6`; ogni id tolto è un alias verso il successore, nel corpo di una richiesta, nel default salvato e su una corsa da riprendere | `__tests__/ai-settings-alias.test.ts`, `__tests__/ai-preferences.test.ts`, `__tests__/deep-value-route.test.ts`, `__tests__/analyses-store.test.ts` |
| M2 | Valutazione, report e lenti girano su Opus 5.6; ricerca, nota web, estrazione, ricerca delle date su Sonnet 5.6; il classificatore su Haiku 5.5, fuori dal catalogo | test delle route (il modello nel secondo argomento del ciclo); `__tests__/profile-decider.test.ts` |
| M3 | Ogni richiesta manda il thinking adattivo; il toggle non c'è più, né a schermo né nei corpi né nelle preferenze | `__tests__/ai-client.test.ts`; test dei componenti; `e2e` sul pannello |
| M4 | Nel codice, nei test e nei documenti non resta DeepSeek: `git grep -il deepseek -- . ":!doc/evoluzioni" ":!prisma/migrations" ":!Draft Release Temp.md"` trova solo `types/ai-settings.ts` (gli alias) e i test che li provano (le note di rilascio già scritte restano come storia) | il grep, nel collaudo |
| M5 | Advisor al più 8 ricerche per richiesta, ricerca delle date al più 3 e su Sonnet 5.6, con `allowed_callers: ["direct"]`; il numero è anche nel prompt | `__tests__/advisor-prompts.test.ts`, `__tests__/advisor-route-positions.test.ts`, `advisor-route-summaries.test.ts`, `__tests__/earnings-route.test.ts` (nuovo) |
| M6 | Un blocco dell'incolla che si chiude su `schema_enforcement_failed` si ritenta una volta, se dall'inizio della richiesta sono passati meno di 120 s, e poi fallisce con una frase sua; il JSON si legge dall'ultimo blocco di testo e, se da solo non è JSON, da tutti i blocchi di testo dell'ultimo messaggio | `__tests__/grounding-extract-route.test.ts` |
| M7 | La valutazione fa sempre cinque chiamate | `__tests__/deep-value-phases.test.ts` |
| M8 | Sui due titoli della run di confronto, ogni fase misurata su 5.6 sta sotto i 240 s; la mediana e il suo scarto dall'intervallo del «prima» (§ 7) sono scritti in `misure-15.md` | la run di confronto (col sì), `misure-15.md` fuori dal repo |
| M9 | Il default della colonna `User.aiModel` è `claude-opus-5-6` e nessuna riga `User` resta su un id tolto | la migrazione; il conteggio prima e dopo |
| M10 | Accanto a «Generate», a casella delle lenti spenta e su Opus 5.6 a `high`, si leggono il costo e i minuti misurati dalla run di confronto; con ogni altro modello o effort, e per tutto ciò che comprende le lenti (la casella accesa, «Lancia le lenti da fare (3)»), si legge «costo e durata non misurati con queste impostazioni» | `__tests__/ai-settings-effort.test.ts`, `__tests__/deep-value-panel.test.tsx`, `__tests__/analyst-panel.test.tsx`; le fotografie |

## 3. Decisioni

- **Dell'owner**: D-236 (la serie 5.6 in una spec sua, prima delle run di riscontro; modifica D-74, supera D-172 nel punto del default), D-237 (DeepSeek fuori del tutto; ribalta D-70, D-71, T-35; decadono D-135, D-142, D-173, D-192), D-243 (la richiesta «un secondo modello» la ereditano questa run e il giro), D-269 (niente selettore del modello per la ricerca: chiusa per scelta), D-117 (nessuna richiesta sopra `high`: resta), D-300 (2026-12-26: le cifre di costo e durata accanto a «Generate», e quelle di `analystRunAllCost`, compaiono solo quando modello ed effort scelti sono quelli su cui sono misurate; con ogni altra scelta il testo è «costo e durata non misurati con queste impostazioni» / «cost and time not measured with these settings»; questa spec porta il modello misurato a Opus 5.6).
- **Adottate, ribaltabili**: T-226 (il catalogo, gli alias, Haiku fuori dal menu, Fable non selezionabile).
- **Adottate qui, ribaltabili** (T-257):
  - **Il thinking esce dalle impostazioni**: `AiSettings` è `{ model, effort }`. Le colonne `User.aiThinkingEnabled` e `Analysis.aiThinking` restano nello schema, non più lette né scritte, e le toglie la migrazione della 24 insieme alle altre due.
  - **I tetti**: `ADVISOR_MAX_SEARCHES = 8` (come la nota web: il suo prompt chiede una verifica per ogni titolo proposto), `EARNINGS_MAX_SEARCHES = 3` (una data si trova sul calendario della società o del mercato). Il tetto sta anche nel prompt.
  - **La ricerca delle date gira su Sonnet 5.6 a `medium`, fissa**: oggi segue il default dell'utente, quindi Opus.
  - **Il meccanismo degli strumenti eseguiti dal ciclo resta, generico**, senza DeepSeek (T-227): fino alla 16a non ha chiamanti nell'app, ed è coperto dai suoi test.
  - **Gli effort non cambiano**: `high` per valutazione, report, lenti, ricerca e nota web, `medium` per estrazione e date. Le leve sopra i 240 s sono quelle già decise; per le richieste della run di confronto nessuna è sull'effort: nota web → `UPDATE_MAX_SEARCHES` da 8 a 5 (D-153; solo in quel caso si rigenera il caso (7) del golden, nella sola riga del numero); valutazione → `VALUATION_DEADLINE_MS` da 200 a 160 s (la leva è di T-108, il valore d'arrivo è fissato il 2026-12-26, uguale nella 25: i campioni che non arrivano in tempo si perdono, e sotto i tre validi la fase fallisce, come oggi); se una metà del report passa i 240 s la sessione si ferma e lo dice (D-152); per le altre richieste valgono quelle della tabella di § 5.
  - **Il secondo tentativo dell'estrazione** parte solo nei primi 120 s della richiesta (`EXTRACT_RETRY_WINDOW_MS`): i blocchi stanno in una richiesta sola da 300 s, e un secondo tentativo lungo farebbe perdere anche quelli riusciti. I 120 s sono una scelta, non una misura.
  - **Il JSON dell'estrazione** si legge dall'ultimo blocco di testo e, in seconda battuta, da tutti i blocchi dell'ultimo messaggio in fila: dopo un ripiego a metà uscita il modello di ripiego può ricominciare o continuare, e così si leggono tutti e due i casi.
  - **Le costanti dei tetti stanno accanto al prompt che le stampa**, non in `lib/ai/client.ts` (`server-only`), come `UPDATE_MAX_SEARCHES`.
  - **Il corpo della ricerca non porta più il modello**: `POST /api/ai/research` riceve `{ ticker }`; un corpo con `aiSettings` è un 400 (lo schema è stretto).
  - **Un'analisi salvata tiene il suo `aiModel` com'è** (è storia: chi l'ha prodotta); una corsa interrotta su un modello tolto riprende sul successore e la riga prende il suo id.
  - **La run di confronto** è su due titoli del giro del 2026-11-28, CE.MI (finanziario) e RACE.MI (operativo), sul dataset dell'ultima run di ciascuno nella cartella del giro (`CE.MI-09g-ter.json`, `RACE.MI-09e-3.json`; eccezione dichiarata al `<TICKER>-run1.json` della regola 17: quello di CE.MI non ha patrimonio né azioni, e dalla 11 finirebbe «non so valutarla»): nota web, valutazione, report; senza ricerca e senza lenti.
  - **Le cifre misurate si dichiarano una per una** (2026-12-26): `MEASURED_COST_SETTINGS` diventa una mappa con due voci, `alone` (l'analisi senza lenti, misurata qui) e `lenses` (tutto ciò che comprende le lenti, `null` finché non lo misurano le sei run della 17). Una costante sola darebbe per misurate su Opus 5.6 anche le cifre delle lenti, che sono di Opus 5.5.
  - **Le cifre nuove sostituiscono le vecchie, non le allargano** (2026-12-26): il minimo e il massimo sono quelli delle due run su Opus 5.6; una misura su Opus 5.5 non entra in una forchetta mostrata per Opus 5.6.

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
- `buildWebSearchTools(maxUses: number): Anthropic.ToolUnion[]`: sempre `[{ type: "web_search_20260209", name: "web_search", max_uses: maxUses, allowed_callers: ["direct"] }]`; non esiste più la variante senza tetto. I due tetti nuovi stanno nel file del loro prompt, che li stampa e che non è `server-only`: `export const ADVISOR_MAX_SEARCHES = 8;` in `lib/ai/advisor-prompts.ts`, `export const EARNINGS_MAX_SEARCHES = 3;` in `lib/ai/earnings-prompt.ts` (come `UPDATE_MAX_SEARCHES`, `deep-value-prompts.ts:281`); le route li importano da lì. Con `allowed_callers: ["direct"]` Advisor e date passano dalla ricerca filtrata dal codice del modello a quella diretta: i token letti possono cambiare, e la pagina del collaudo riporta quelli delle due richieste di § 7.
- **Il tetto sta anche nel prompt**, come nella nota web (`deep-value-prompts.ts:361`): in `lib/ai/advisor-prompts.ts` la frase entra una volta sola, come ultima riga di `GROUNDING_RULES_BLOCK`, che i due builder condividono: «- You have at most ${ADVISOR_MAX_SEARCHES} web searches in this answer. Spend them first on the tickers the user asks about, then on verifying the ones you propose; propose no ticker you could not verify, and say so when the searches ran out.» `ADVISOR_MAX_SEARCHES` si dichiara sopra `GROUNDING_RULES_BLOCK`, che la legge al caricamento del modulo. In `lib/ai/earnings-prompt.ts:38` la riga diventa «- Use web search to find the date (at most ${EARNINGS_MAX_SEARCHES} searches). Do NOT answer from memory — your training data is stale and results dates are frequently revised.»; a ricerche finite vale la regola che c'è già («If you cannot verify a future date, return null»), quindi non si aggiunge altro. I builder usano la costante del proprio file: nessun argomento nuovo.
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
- Si cancellano: `lib/ai/web-search-tool.ts`, `lib/ai/deepseek-pricing.ts`, `__tests__/web-search-tool.test.ts`, `__tests__/deepseek-pricing.test.ts`. `FETCH_FAILED_PREFIX` e la lettura delle fonti da un `tool_result` (`lib/ai/transcript-urls.ts`) restano: la 16a li usa. I commenti che nominano DeepSeek in `tool-loop.ts`, `transcript-urls.ts`, `deep-value-phases.ts`, `error-status.ts`, `research-prompt.ts` si riscrivono al presente.

### 4.4 Le preferenze (`lib/ai/ai-preferences.ts`)

- `AiSettingsOverride = { model?: string; effort?: AiEffort }`; `resolveAiSettings` legge `aiModel` e `aiEffort` (non più `aiThinkingEnabled`); la scorciatoia iniziale vale con modello ed effort.
- `updatePhaseSettings(runModel)` diventa `export const UPDATE_PHASE_SETTINGS: AiSettings = { model: "claude-sonnet-5-6", effort: "high" };` (lo legge `phaseModelSettings`, `deep-value-phases.ts:104-109`).
- `RESEARCH_AI_SETTINGS = { model: "claude-sonnet-5-6", effort: "high" }`; `researchAiSettings` sparisce: la route usa la costante.
- `app/api/settings/ai/route.ts`: lo schema perde `thinking` (oggi a :17 è **obbligatorio**: un client che non lo manda prende 400); `GET` e `PATCH` rispondono `{ model, effort }`; `PATCH` non scrive `aiThinkingEnabled`. Un utente con `aiThinkingEnabled = false` salvato non ha più effetto: la colonna non si legge.

### 4.5 Le route

| Route | Ripiego | Che altro cambia |
|---|---|---|
| `ai/deep-value/route.ts` | `{ model: "claude-opus-5-6", effort: "high" }` | lo schema del corpo perde `thinking`; `thinkingRecorded` (:85-89) sparisce e `aiThinking` non si scrive più; alla ripresa (:165-171) la condizione perde `claimed.aiThinking != null` (la colonna non è più scritta: senza questo taglio ogni ripresa cadrebbe in silenzio sul default dell'utente) e il modello passa da `normalizeAiModelId(claimed.aiModel)`: se è un alias, `claimRunPhase` scrive l'id nuovo sulla riga e lo restituisce in `ClaimedPhase.aiModel`, alla ripresa di una fase come alla ripartenza, come già fa con l'effort (`lib/analyses-store.ts:171-174`; oggi a :194 restituisce `row.aiModel` com'è, e l'analisi direbbe 5.5 girando su 5.6). Lo scrive solo quando `LEGACY_AI_MODEL_IDS[row.aiModel]` esiste; ogni altro valore, `null` e `claude-code:<modello>` compresi, resta com'è: `chiudi` del comando (10) passa di qui, e la colonna è l'unico segno di una corsa sua |
| `ai/deep-value/verify/route.ts` | lo stesso | lo schema perde `thinking` |
| `ai/advisor/route.ts` | `{ model: "claude-sonnet-5-6", effort: "high" }` | `tools: buildWebSearchTools(ADVISOR_MAX_SEARCHES)`; lo schema perde `thinking` |
| `earnings/route.ts` | `EARNINGS_AI_SETTINGS = { model: "claude-sonnet-5-6", effort: "medium" }`, **fisso**: non passa più da `resolveAiSettings` (:95), che oggi la fa girare sul default dell'utente, cioè su Opus | `tools: buildWebSearchTools(EARNINGS_MAX_SEARCHES)`; il tetto dei giri torna quello di default (`DEEP_RESEARCH_MAX_TOOL_ITERATIONS`, `tool-loop.ts:30`, era nato per DeepSeek e resta senza chiamanti: si toglie); l'errore sul rifiuto (:139) diventa «The model declined this lookup. Try again later.», perché il default dell'utente non la governa più; si riscrivono i commenti che dicono «default model» (:2, :98-107, :133-136, e in `lib/ai/earnings-prompt.ts` :2 e :16-23) |
| `ai/grounding/extract/route.ts` | `EXTRACT_AI_SETTINGS = { model: "claude-sonnet-5-6", effort: "medium" }` | § 4.6 |
| `ai/research/route.ts` | `RESEARCH_AI_SETTINGS` | il corpo d'avvio è `{ ticker }` (`startSchema`, :56-69, resta `.strict()`: chi manda ancora `aiSettings` riceve 400); `missingKeyError` guarda la sola `ANTHROPIC_API_KEY`; `maxIterations` e `fetchBudget` come oggi |

Lato client: `startResearch(ticker)` (`lib/dataset-client.ts`) perde `aiSettings`; `components/advisor-client.tsx:408`, `deep-value-panel.tsx:214`, `use-lens-run.ts:91`, `use-deep-value-run.ts:42`, `lib/ai-settings-client.ts` non mandano più `thinking`.

Il mirror di `Analysis.aiThinking` si toglie da dove è elencato: `NewRunInput` e la riga letta (`lib/analyses-store.ts:40`, `:53`, `:94`, `:133`, `:196`), `lib/analyses-select.ts:52`, `types/analysis.ts:74`, il seed, e `scripts/deep-value/commands.ts` (`avvia`, che dalla 10 passa `aiThinking: true`).

### 4.6 L'estrazione dell'incolla

In `extractBlock` (`grounding/extract/route.ts`): il JSON si legge dall'ultimo blocco `text` dell'ultimo messaggio dell'assistente (`StreamLoopResult.messages`), non dal testo accumulato; se quel blocco da solo non è JSON, si prova una volta con tutti i blocchi `text` dello stesso messaggio uniti senza separatore (dopo un ripiego a metà uscita il testo di prima del confine resta, e il modello di ripiego può averlo continuato). Se non è JSON nemmeno così, valgono gli errori di oggi (:227-233). Se `stopReason === "schema_enforcement_failed"` (confrontato come stringa: il tipo `StopReason` dell'SDK 0.133.0 non lo elenca) il blocco si ritenta **una volta**, e solo se dall'inizio della richiesta sono passati meno di `EXTRACT_RETRY_WINDOW_MS = 120_000` (costante della route, la leva di questa richiesta; l'istante d'inizio lo prende `POST` con `Date.now()` prima di lanciare i blocchi e lo passa a `extractBlock`). Al secondo esito uguale, o fuori da quella finestra, lancia `Block ${block.id}: the model could not fit its answer to the expected shape.`, che finisce fra i blocchi falliti come ogni altro errore del blocco.

### 4.7 A schermo

- `components/ai-settings-control.tsx`: via l'effetto e lo stato del badge (:21-28), via il badge (:70-77), via la casella `thinking` (:62-68); restano i due menu. `components/ai-preferences-modal.tsx:45-48`: «Default model and effort used across Deep Value, the Analyst panel and the Advisor. Individual panels can override this per run.»
- **Il costo e la durata scritti nell'app** (D-300). In `types/ai-settings.ts` la costante e la funzione della 12b diventano:

```ts
/** What a cost written in the app covers: the analysis alone, or anything with the lenses in it. */
export type CostFigure = "alone" | "lenses";

/** The settings each cost and duration written in the app was measured on (doc/guide/valutazione.md
 *  § 2.9). A figure is shown only for a run on these: any other choice reads "not measured", and
 *  so does a figure nobody has measured yet (null). */
export const MEASURED_COST_SETTINGS: Record<CostFigure, AiSettings | null> = {
  alone: { model: "claude-opus-5-6", effort: "high" },
  lenses: null,
};

export function isCostMeasured(settings: AiSettings, figure: CostFigure): boolean {
  const measured = MEASURED_COST_SETTINGS[figure];
  return measured !== null && settings.model === measured.model && settings.effort === measured.effort;
}
```

  `components/deep-value-panel.tsx` chiede `isCostMeasured(aiSettings, withLenses ? "lenses" : "alone")`; `components/analyst-panel.tsx` chiede `isCostMeasured(aiSettings, "lenses")` per `analystRunAllCost`. Quando la risposta è no il testo è `t("deepValueCostUnmeasured")`, che nasce nella 12b e non cambia. `deepValueWithLensesCost` e `analystRunAllCost` restano nel dizionario con le cifre di oggi, che nessuna scelta mostra finché `lenses` è `null`: le riscrive la 17.
- **Le cifre di `deepValueAloneCost`** si scrivono dopo la run di confronto (§ 7), in inglese e in italiano, nella stessa forma («about $X–Y and M–N minutes» / «circa X–Y $ e M–N minuti»): il minimo e il massimo delle due run su Opus 5.6, sommando nota web, valutazione e le due metà del report, in dollari a listino e in minuti; il minimo si arrotonda per difetto e il massimo per eccesso, al decimo di dollaro e al minuto intero. Senza ricerca e senza i tentativi falliti; di una fase rimisurata dopo una leva conta la seconda misura. Fino a quel momento anche `alone` è `null`: il codice nasce così, e l'id, le cifre e i casi di test che le aspettano (§ 6) entrano insieme, nella stessa modifica. Senza il sì dell'owner alla run `alone` resta `null`, l'app dice «non misurati» con ogni scelta e quei casi aspettano `deepValueCostUnmeasured`.
- Nessuna etichetta nuova nel dizionario; le chiavi rimaste senza lettori si tolgono (le due delle lenti hanno ancora il loro lettore).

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

- **Il primo passo della sessione**: `scripts/comparison-run.ts` guadagna `probe <model-id>` (intestazione, `USAGE` e `main`). Usa l'SDK Anthropic direttamente (`new Anthropic()`, la chiave dall'ambiente), non `lib/ai/client.ts`, che è `server-only`; l'id è una stringa libera, non del catalogo, che in quel momento non lo conosce ancora. Manda una richiesta con la forma di quelle dell'app: `client.beta.messages.create` con `betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`, thinking adattivo, `output_config: { effort: "high" }`, `cache_control: { type: "ephemeral" }`, lo strumento `web_search_20260209` con `max_uses: 1` e `allowed_callers: ["direct"]`, `max_tokens` 1024 e un messaggio di una riga che non chiede di cercare. Stampa il modello, lo `stop_reason` e l'uso, oppure lo stato e il messaggio dell'errore. Non apre un database e non chiede un server.
- Il comando (dalla 10): `ResearchMeta.model` scritto da `ricerca-chiudi` è l'id del catalogo che l'app userebbe, quindi `RESEARCH_AI_SETTINGS.model`; ogni id scritto a mano in `.claude/commands/deep-value.md` e in `scripts/deep-value/` si legge dalle costanti.
- La prosa che nomina «5.5» o DeepSeek nel codice si riscrive al presente: `lib/earnings-client.ts:15`, `lib/grounding-client.ts:25`, `lib/ai/grounding-extract-prompt.ts:2`, `lib/ai/earnings-prompt.ts:17-18`, `types/earnings.ts:4`, `types/dataset.ts:145`, `components/earnings-badge.tsx:11`, `prisma/schema.prisma:257`, `lib/ai/deep-value-phases.ts:8`, `:81-82`, `:102`, `:178`, `lib/ai/tool-loop.ts:197`, `lib/ai/profile-decider.ts:12-13`, `e2e/support/test.ts:14`. `scripts/seed-e2e.ts:354` è tipato `ResearchMeta` e lo ereditano altre ricerche del seed (:459): `npm run typecheck` resta rosso finché non cambia. L'elenco non è completo. Chiude il passo `git grep -nE "(Opus|Sonnet) 5\.5|claude-(opus|sonnet)-5-5" -- app lib components types scripts prisma/schema.prisma .claude`, che deve trovare solo le etichette e gli alias di `types/ai-settings.ts` e i fatti datati (una misura o un errore visto su un modello, con la sua data); ogni altra riga si riscrive al presente.
- `.env.example`: via il blocco DeepSeek (:33-40). `e2e/support/env.ts:80`: via la riga. In produzione la variabile `DEEPSEEK_API_KEY` su Vercel resta fino all'analisi di produzione della 25: la legge ancora il codice del deploy precedente, a cui fino ad allora si può dover tornare; quello di questa spec no.

### 4.11 Il servizio esterno: che cosa provare per primo

Opus 5.6 chiede la conservazione dei dati a 30 giorni sull'organizzazione (Opus 5.5 no): con un'organizzazione a conservazione zero che non lo copre ogni richiesta dà 400. **Dopo il solo comando `probe` (§ 4.10) e prima del resto del codice**, col sì dell'owner (pochi centesimi): `npx tsx --env-file=.env.local scripts/comparison-run.ts probe claude-opus-5-6`, poi lo stesso con `claude-sonnet-5-6` (`--env-file=.env` dove le variabili stanno lì: `tsx` da solo non legge nessuno dei due file). Se Opus risponde 400 per la conservazione, la sessione si ferma e lo dice: l'impostazione è nella Console di Anthropic ed è dell'owner. Un 400 di altra natura (un parametro che la 5.6 non accetta) si legge nel messaggio e si corregge qui.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: niente cambia in ciò che un prompt riceve; i prompt di valutazione, report, lenti, nota web e ricerca non sono toccati, e quelli dell'Advisor e delle date guadagnano solo la riga del tetto.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: cambiare modello non sposta un controllo; la run di confronto dice se sposta i numeri.
- **Il golden non cambia**: questa spec non tocca un carattere dei prompt nel golden (nota web, valutazione, report, lenti) né di quelli della ricerca; cambiano solo i prompt dell'Advisor e delle date, che nel golden non ci sono. Un'istantanea che si muove è un errore, salvo la leva della nota web (§ 3), che muove la sola riga del numero nel caso (7).
- **Sui 5.6 una storia modificata è un 400**: se si rimanda un blocco di thinking, `system`, `tools` e i messaggi precedenti devono essere identici. Dentro un giro il ciclo rimanda gli stessi parametri; fra una fase e l'altra i turni dell'assistente sono ricostruiti come solo testo (`reconcileMessages`, `buildCritiqueAssistantTurn`, la seconda metà del report): resta così. Dopo un ripiego a metà uscita `prepareTurnForReplay` (`lib/ai/fallback.ts:43`) toglie i blocchi di thinking prima del blocco `fallback`: letto, non provato; lo prova la run di confronto se capita, e un 400 lì si riporta nella pagina col testo dell'errore.
- **Lo strumento forzato è un 400 su Opus e Sonnet 5.6**: nell'app lo usa solo il classificatore, su Haiku. Chi sposta il classificatore a un modello più grande deve cambiare la chiamata (non è di questa spec).
- **L'effort di default di Sonnet 5.6 è `medium`**: ogni richiesta dell'app lo dichiara (`buildEffortConfig`), quindi non agisce. Una chiamata nuova che non lo dichiara erediterebbe `medium`.
- **Un alias non riscrive la storia di un'analisi**: `normalizeAiModelId` serve a ciò che deve ancora girare (default, corpo, ripresa) e, sola eccezione, alla lettura di `ResearchMeta.model` (§ 4.1), tipato sul catalogo: un dataset vecchio riletto, l'export e un dataset fuso da esso dicono il successore. Nessuna pagina mostra quel campo, e il modello vero resta nel `researchJson` della riga originale. `Analysis.aiModel` di un'analisi finita non si riscrive.
- **Sotto i 240 s** (regola 16): cambia il modello di ogni richiesta. Le attese sono le durate misurate sui 5.5 (`doc/guide/valutazione.md` § 2.9), perché prompt ed effort restano:

| Richiesta | Attesa | Leva | Chi la misura |
|---|---|---|---|
| nota web | 36–60 s | `UPDATE_MAX_SEARCHES` da 8 a 5 | la run di confronto (§ 7) |
| valutazione | 49–187 s | `VALUATION_DEADLINE_MS` da 200 a 160 s | la run di confronto |
| report, prima e seconda metà | 94–129 s, 69–105 s | nessuna: ci si ferma (D-152) | la run di confronto |
| parti della ricerca | al più 126 s | `PROFILE_ROWS_YEARS`, poi `RESEARCH_PART_BUDGET` | la 16a e le sei run della 17 (§ 4.7) |
| lenti: cieca, riconciliazione, finale | 33–88 s, 51–168 s, 7–23 s | `LENS_MAX_SEARCHES`, `LENS_CRITIQUE_MAX_WORDS`, `LENS_PHASE_EFFORT_CEILING.final` | le sei run della 17 |
| Advisor, date | mai misurate | `ADVISOR_MAX_SEARCHES` da 8 a 5, `EARNINGS_MAX_SEARCHES` da 3 a 2 | questa spec (§ 7) |
| estrazione | mai misurata | `EXTRACT_RETRY_WINDOW_MS` | nessuno (D-99): lo si dichiara nella pagina |

- **Migrazioni** (regola 12): la ricostruzione di `User` va in un colpo solo con le chiavi esterne spente (`AGENTS.md § Prisma 7 + Turso`), con dump fuori dal repo e conteggi di tutte le tabelle prima e dopo. In produzione gira ancora il codice di `main`, che per un id che non conosce ripiega sul default della route: applicarla prima della promozione non rompe niente. Il suo file ha l'elenco fisso delle colonne di `User` di oggi: applicato dopo una migrazione che ne aggiunge (19b, 08b1) le cancellerebbe coi loro valori (§ 8, punto 2).
- **Nessuna etichetta della serie nel codice** (regola 1).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/ai-settings-alias.test.ts`, `ai-settings-effort.test.ts` | i sei alias; un id ignoto è `null`; gli effort dei due modelli | un alias mancante |
| Puro | `__tests__/ai-client.test.ts` | `ADAPTIVE_THINKING`; `usesServerSideFallback` vero sui due 5.6 e falso su Haiku; `buildWebSearchTools(5)` porta `max_uses: 5` e `allowed_callers`; `buildResearchTools` senza modello | togliere `allowed_callers` |
| Puro | `__tests__/tool-loop.test.ts` | uno strumento finto in `clientTools` riceve la chiamata e il ciclo prosegue; oltre il bilancio risponde il testo del bilancio; senza `clientTools` una `tool_use` chiude il giro come oggi; due strumenti col bilancio partono uno dopo l'altro, due senza insieme; la riga di log conta dal solo `server_tool_use` | rispondere a uno strumento non registrato |
| Server | `__tests__/ai-preferences.test.ts`, `settings-ai-patch.test.ts` | default salvato su un id tolto → successore; il corpo con `thinking` di una scheda vecchia è accettato e ignorato; `PATCH` non scrive `aiThinkingEnabled` | leggere ancora la colonna |
| Server | `__tests__/analyses-store.test.ts` | una riga con `aiModel: "claude-opus-5-5"`: il `data` di `updateMany` porta `aiModel: "claude-opus-5-6"` e `ClaimedPhase.aiModel` è lo stesso id, sia alla ripresa di una fase sia alla ripartenza oltre l'ora; un id del catalogo, `null` e uno che gli alias non risolvono (`claude-code:claude-opus-5-6`, scritto dal comando) restano com'è | togliere `aiModel` dal `data` di `claimRunPhase`; scrivere `normalizeAiModelId(row.aiModel)` senza guardare se è un alias |
| Route | `__tests__/deep-value-route.test.ts`, `verify-route.test.ts`, `research-route.test.ts` | il modello e il thinking nel secondo argomento del ciclo; una riga `claude-opus-5-5` restituita dallo store finto manda `claude-opus-5-6` al ciclo; nella ricerca un corpo con `aiSettings` risponde 400 e non chiama il modello (al posto dei due casi DeepSeek, `research-route.test.ts:492` e `:517`) | usare `claimed.aiModel` com'è; togliere `.strict()` da `startSchema` |
| Puro | `__tests__/advisor-prompts.test.ts` | la frase col numero sta sia in `buildAdvisorSystemPrompt` sia in `buildDiscoverySystemPrompt` | toglierla dal blocco condiviso |
| Route | `__tests__/advisor-route-positions.test.ts`, `advisor-route-summaries.test.ts` | `tools` col tetto di 8 e `allowed_callers`; il prompt nomina il numero | togliere il numero dal prompt |
| Route | `__tests__/earnings-route.test.ts` (**nuovo**: ambiente node, regola 14 con `runCreateWithToolLoop` al posto di `runStreamWithToolLoop`, mock di `auth` e `db`) | con un default salvato su Opus: modello `claude-sonnet-5-6`, effort `medium`, `max_uses: 3` con `allowed_callers`, il 3 nel sistema; un rifiuto risponde 502 con la frase nuova. `earnings-max-tokens.test.ts` cambia solo nel commento (:8-11) | far passare le date da `resolveAiSettings` |
| Route | `__tests__/grounding-extract-route.test.ts` | `schema_enforcement_failed` due volte → blocco fallito con la frase; una volta e poi `end_turn` → riuscito; una volta oltre i 120 s (orologio finto) → fallito senza una seconda chiamata; due blocchi di testo, il secondo JSON intero → si legge l'ultimo; un JSON spezzato in due blocchi → si legge l'unione | leggere il testo accumulato; togliere la finestra |
| Puro | `__tests__/valuation-samples.test.ts`, `deep-value-phases.test.ts` | con le impostazioni su ciascuno dei due modelli del catalogo `runStreamWithToolLoop` è chiamato cinque volte, ogni volta con `cache_control` e `signal`. In `valuation-samples.test.ts` si toglie il caso «is five on Claude and one on DeepSeek» e resta quello sul minimo oltre la metà. Dei quattro casi con `deepseek-v4-pro` in `deep-value-phases.test.ts`, due si tolgono perché provano il campione solo, che non esiste più («asks DeepSeek for one, with no cache, deadline or count» e «on DeepSeek takes the margin of its one valuation, with no points for the spread»); due si riscrivono con cinque campioni perché provano regole che restano («accepts no valuation without a currency, even alone»: cinque senza valuta; «takes the model's scale on a dataset that states none…»: cinque con le stesse `units`). Il caso sulla scadenza, che attende `VALUATION_DEADLINE_MS` a `200_000` e `"200000ms"` nel log, resta com'è; solo se la leva della valutazione scatta (§ 3) i due valori diventano `160_000` e `"160000ms"` | passare `1` a `runSamples` al posto di `VALUATION_SAMPLES`; a leva scattata, lasciare la costante a `200_000` |
| Puro | `__tests__/datasets-parse.test.ts`, `__tests__/ai-fallback.test.ts` | un dataset salvato con `research.model: "claude-sonnet-5-5"` si rilegge con `research` non nullo e il modello successore; la nota di ripiego nomina «Claude Sonnet 5» e non l'id grezzo (:70-71, :76-79) | lasciare `z.enum(AI_MODEL_IDS)` |
| Componente | `__tests__/ai-settings-control.test.tsx` (**nuovo**: oggi i pannelli lo sostituiscono con un finto) | due modelli nel menu, nessuna casella, nessun badge | lasciare la casella |
| Puro | `__tests__/ai-settings-effort.test.ts` | `isCostMeasured` (il caso della 12b, riscritto): `alone` vero su Opus 5.6 a `high`, falso su Opus 5.6 a `medium` e su Sonnet 5.6 a `high`; `lenses` falso su Opus 5.6 a `high` | dare a `lenses` le impostazioni di `alone`; confrontare solo il modello |
| Componente | `__tests__/deep-value-panel.test.tsx` | sul default di Opus 5.6 a `high`: a casella spenta `deepValueAloneCost`, a casella accesa `deepValueCostUnmeasured`; con `fetchAiSettings` che risponde Sonnet 5.6 a `high`, o Opus 5.6 a `medium`, `deepValueCostUnmeasured` a casella accesa e spenta, e nessuna cifra | chiedere sempre `"alone"` |
| Componente | `__tests__/analyst-panel.test.tsx` | tre lenti da lanciare su Opus 5.6 a `high`: `deepValueCostUnmeasured` e non `analystRunAllCost`; con una sola lente nessuno dei due | chiedere `"alone"` invece di `"lenses"` |
| Script | `__tests__/deep-value-cli.test.ts` | il `ResearchMeta` salvato da `ricerca-chiudi` porta `model: "claude-sonnet-5-6"` | un id scritto a mano in `scripts/deep-value/` |
| e2e | `e2e/pages.spec.ts` | su `/analyze?ticker=${TICKERS.grounded}` il pannello mostra un menu «AI model» con due opzioni e zero `checkbox` di nome «thinking»; poi si apre la finestra dal pulsante «AI preferences», si aspetta che i menu «AI model» siano due (la finestra ha finito di caricare), e solo allora si verifica che anche il secondo ha due opzioni e che le caselle «thinking» sono ancora zero | lasciare la casella in `AiSettingsControl` |

I test da aggiornare li trovano `npm run typecheck` e `git grep -lE "claude-(opus-5-5|opus-4-8|sonnet-5)|deepseek|aiThinking|anthropicClient|buildThinkingParam|thinking: (true|false)" -- __tests__ e2e scripts` (ventisette file il 2026-12-26, più `__tests__/transcript-urls.test.ts`, `e2e/support/env.ts` e `e2e/support/test.ts`, che scrivono DeepSeek con le maiuscole): è il lavoro più lungo della sessione. Quattro casi che i nomi non dicono: in `tool-loop.test.ts` si toglie quello che conta nel log le chiamate del client (:116-127); `profile-decider.test.ts:6` finge `anthropicClient` e deve fingere `getAiClient`; `analyses-contract.test.ts:42` perde `aiThinking`; in `grounding-extract-route.test.ts` `answerWithJson` (:47) deve ritornare anche `messages`, col blocco di testo, perché § 4.6 legge da lì.

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie del pannello di `/analyze`, del pannello degli analisti, dell'Advisor e della finestra delle preferenze, a 1280 e 390: prima con casella e (su DeepSeek) badge, dopo senza. Del pannello di `/analyze`, dopo la run di confronto, tre fotografie del costo accanto a «Generate»: Opus 5.6 a `high` con la casella delle lenti spenta (le cifre nuove) e accesa («costo e durata non misurati con queste impostazioni»), Sonnet 5.6 con la casella spenta (non misurati). Le cifre nuove toccano il codice: l'ultimo `ci:local` si lancia dopo averle scritte, con le analisi della run già esportate e il server fermo, perché ricrea `.e2e/e2e.db`.
- **Il grep di M4** e quello di § 4.10 sui nomi dei modelli 5.5, con l'esito atteso di ciascuno scritto nella pagina.
- **La richiesta di prova** di § 4.11, col sì.
- **La run di confronto** (regola 17), col sì dell'owner e il costo detto al lancio (stima: 3,6–5,4 $ a listino, due run da 1,8–2,7 $ come misurate su Opus 5.5 in `doc/guide/valutazione.md` § 2.9, più un terzo per i tentativi falliti): `scripts/comparison-run.ts` sul database isolato, `import CE.MI-09g-ter.json` (porta già il profilo `financial` del classificatore, il patrimonio e le azioni che la 11 chiede; il `run1` del 2026-11-28 non li ha) e `import RACE.MI-09e-3.json --profile operating` (lo stesso dataset del 2026-11-28, che non porta un profilo: senza, dalla 11 la valutazione non parte); fasi `update`, `valuation`, `report1`, `report2` sui modelli nuovi; export nella cartella del giro col suffisso `-15`. Di ogni run si scrivono in `misure-15.md` il costo a listino, coi token delle righe `[tool-loop]` del log del server, e i minuti, fase per fase: da lì escono le cifre di `deepValueAloneCost` (§ 4.7). **Il «prima»** sono quegli stessi due file, su Opus 5.5. **Dichiarato prima**: ogni fase sta sotto i 240 s (è il criterio, M8); la mediana del valore base di ciascun titolo è attesa dentro l'intervallo dei cinque campioni del «prima», o fuori per meno del 15 %. Lo scarto misura insieme il modello e i prompt cambiati dopo quelle run (dalla 11 alla 14, e per RACE.MI anche i metodi per profilo delle 09f e 09g): si riporta, non si attribuisce al modello. Fuori dall'attesa la sessione non si ferma: lo scrive nella pagina e in `misure-15.md`, perché è un dato che il giro deve conoscere. Oltre i 240 s scatta la leva di quella fase (§ 3) e si rimisura una volta; per una metà del report la sessione si ferma e lo dice.
- **Le due richieste mai misurate**, col sì e il costo detto al lancio: una ricerca della data dei risultati su un titolo vero e una domanda all'Advisor col portafoglio del seed che chieda una verifica sul web. Si scrivono durata, ricerche, token letti e costo; attese sotto i 240 s; leve `EARNINGS_MAX_SEARCHES` da 3 a 2 e `ADVISOR_MAX_SEARCHES` da 8 a 5. L'estrazione da un incolla resta coi soli test a finti (D-99).
- **Col comando** (regola 18): `/deep-value ENI.MI CE.MI --riusa-dataset` sul database isolato, seguito da `confronta`, per provare che il comando gira ancora sul catalogo nuovo: nessun numero deve muoversi per effetto di questa spec, oltre la varianza dei campioni (il modello del comando è quello della sessione). Il dataset è lo stesso dell'analisi precedente; nota web e quotazione sono nuove, quindi uno scarto si riporta e non si attribuisce da solo alla spec. La ricerca del comando non si rifà: l'id che scrive lo prova `__tests__/deep-value-cli.test.ts`. Non si lancia fra l'avvio di un lotto della 17 che contiene ENI.MI o CE.MI e la fine della sua lettura (17 § 5).
- **Impatto su chi usa l'app**: nel menu restano due modelli; chi aveva scelto un modello tolto si ritrova sul successore; la casella del thinking sparisce; l'Advisor fa al più otto ricerche per risposta; accanto a «Generate» le cifre di costo e durata si leggono solo su Opus 5.6 a `high` e senza lenti, e con le lenti (la casella accesa di default) si legge «costo e durata non misurati con queste impostazioni» fino alle sei run di riscontro della 17.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso (produzione) e le richieste a pagamento (la prova di § 4.11, la run di confronto, le due mai misurate), ciascuna col suo sì.

## 8. Messa in esercizio

1. Dump di Turso fuori dal repo e conteggi di tutte le tabelle.
2. La migrazione `…_default_model_opus_5_6`, in un colpo solo con le chiavi esterne spente. Se il passo è rimandato e la 19b o la 08b1 sono già su Turso, questo file non si applica com'è: vale 25 § 4.2.
3. Rilettura in sola `SELECT`: `SELECT "aiModel", COUNT(*) FROM "User" GROUP BY 1` (attese solo righe sui due id nuovi); `PRAGMA table_info("User")` (il default); i conteggi uguali a prima.
4. Su Vercel, nella 25, dopo l'analisi di produzione (non prima: il codice del deploy precedente, a cui si può dover tornare, la legge ancora), l'owner può togliere `DEEPSEEK_API_KEY`: non è un passo di questa sessione.

Senza il sì il passo resta scritto nella riga di § 5 dell'indice.

## 9. Documentazione

- `doc/guide/valutazione.md` § 6 (chi gira che cosa, effort, tetti, cache) passa, già riscritta, in un file nuovo, `doc/guide/modelli.md`, coi numeri § 6, § 6.1 e § 6.2 invariati. In `valutazione.md` resta il titolo § 6 con una riga di rimando. Si aggiornano i rimandi di `CLAUDE.md`, di `AGENTS.md` (§ Guides guadagna la riga del file, coperta dal saldo sotto zero), delle altre guide (`advisor.md` :3, :11, :15; `dataset.md` :13, :99; `shell.md` :15) e delle spec vive: dalla 18 in poi «valutazione.md § 6…» si legge in `modelli.md`. Cambiano anche i rimandi senza nome di file: in `valutazione.md` quelli a § 6.1 e § 6.2 (:91, :239) diventano «modelli.md § 6…»; nel testo spostato quelli a § 2.1, § 2.9, § 3.1 e § 3.2 diventano «valutazione.md § …».
- Che cosa cambia in quel testo e nel resto di `doc/guide/valutazione.md`: § 6 (chi gira che cosa, effort e tetti: riscritto sui tre modelli; via DeepSeek; le righe 62, 66, 96 (la route scrive solo `aiModel` e `aiEffort`: via `aiThinking` e `buildThinkingParam`), 153, 177-181, 203, 217-219 e i gotcha di § 7 che lo nominano; :311, dove la ricerca delle date non è più fra le scelte dell'utente), § 2.9 (le durate misurate sui 5.6 di nota web, valutazione e report, della ricerca delle date e della domanda all'Advisor; il costo delle due run; la frase sulle leve oltre i 240 s, dove `VALUATION_DEADLINE_MS` guadagna «from 200 to 160 s» e una leva scattata in questa sessione è detta già scattata, con la data; la frase della 12b sulle cifre scritte nell'app diventa: `deepValueAloneCost` viene da questa misura e compare solo su `MEASURED_COST_SETTINGS.alone`, le cifre con le lenti non si mostrano finché `lenses` è `null`). Una riga nuova in § 6: il modello della ricerca è fisso perché costi e durate sono misurati su quello (D-269).
- `doc/guide/dataset.md` (:14, l'estrazione su Sonnet 5.6; :70-99: la ricerca su DeepSeek; la tabella dei costi, coi prezzi di oggi), `doc/guide/collaudo.md` (:31, :69; § 6, :71: il comando `probe`), `doc/guide/advisor.md` (il tetto; :15, il modello di ripiego), `doc/guide/monitor.md` (:70: la ricerca delle date gira fissa su Sonnet 5.6 a `medium`, non sul default dell'utente, con al più 3 ricerche).
- `CLAUDE.md`: § Tech Stack (la riga dei modelli), § Current Features (la riga diventa «**AI model selection** | Which model and effort run each AI call? | modelli.md § 6.2»), § Required ENV Vars (via `DEEPSEEK_API_KEY`), § Known Issues (via la frase su DeepSeek), § Not yet present: si tolgono quattro voci (il selettore della ricerca, le ricerche DeepSeek in serie, la nota accanto al toggle, il tetto di Advisor e trimestrali); «Last Updated».
- `AGENTS.md` (:11, :41, dove le date non girano più sul «default model» e l'estrazione è su Sonnet 5.6, :42, :43, via `valuationSampleCount`, :307, dove `ADAPTIVE_THINKING` prende il posto di `buildThinkingParam` e `getAiClient` quello di `anthropicClient`, :107 e :237, dove la ricerca delle date gira fissa su Sonnet 5.6 a `medium` con al più 3 ricerche e non sul default dell'utente, :231-232, :470; l'albero perde due file): saldo sotto zero. `README.md` (:45, :73, :418-420), `SETUP.md` (:68, :204, :215), `WORKFLOW.md` (:259, :280), `.env.example`, `Draft Release Temp.md` (una voce per chi usa l'app, che dice anche che i modelli DeepSeek non ci sono più; le voci già scritte non si toccano).
- Saldi attesi sulla misura d'inizio sessione: `CLAUDE.md` in negativo (§ Not yet present perde quattro voci, § Known Issues la frase su DeepSeek, § Required ENV Vars una variabile; le righe dei modelli in § Tech Stack e § Current Features si accorciano; «Last Updated» alla pari); `AGENTS.md` sotto zero; `doc/guide/valutazione.md` in negativo (§ 6 passa in `modelli.md` e via le righe su DeepSeek; dentro la riga di rimando e le durate sui 5.6); `doc/guide/modelli.md`, nuovo, non sopra le righe che § 6 aveva (via DeepSeek, dentro la riga sul modello fisso della ricerca); `doc/guide/dataset.md` in negativo; `advisor.md`, `monitor.md` e `collaudo.md` al più due righe in più ciascuna.
- Indice: C-40 nasce qui (con `CostFigure`, `MEASURED_COST_SETTINGS` a due voci e `isCostMeasured(settings, figure)`, che modificano il contratto della 12b); regola 10 è già scritta al presente dalla 15 in poi; § 5 riga A8 con la frase della run.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Lo strumento unico di lettura dei documenti eseguito dal ciclo | 16a (usa `clientTools`) |
| Le cifre di costo e durata con le lenti su Opus 5.6 (`deepValueWithLensesCost`, `analystRunAllCost`) | 17 (le sei run di riscontro: scrive le cifre e porta la voce `lenses` a Opus 5.6 `high`) |
| Togliere le colonne `User.aiThinkingEnabled` e `Analysis.aiThinking` | 24 (la migrazione distruttiva), applicata dalla 25 |
| Le versioni `_20260318` degli strumenti web | chiuso per scelta: le `_20260209` restano disponibili e i tetti sono misurati su quelle |
| Fable 5.2 nel menu | chiuso per scelta (T-226): lo usa solo il supervisore del consulente (23c) |
| Il confronto fra le valutazioni del comando e quelle dell'API sui cinque titoli | 17 (lotto 5, D-243) |
| La pagina delle impostazioni che raccoglie modello, lingua, avvisi | 08b1 |

---

`/implementa doc/evoluzioni/15-modelli-5-6.md` · Opus 5.6 · medium · L · un catalogo e un tipo che cambiano in una quarantina di file, una migrazione che ricostruisce `User`, e una run a pagamento da leggere.
