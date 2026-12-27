# 18 — La cache fra le fasi: il dataset in testa al prompt

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 15 rilievi, nessuna decisione.
> **Dipende da**: le correzioni della 17 unite (i prompt sono nella forma che il giro ha lasciato) e `17-limiti-noti` unita, se è nata, 15 unita (`PROMPT_CACHE`, un solo fornitore), 12b unita (le lenti di default). **La usano**: le sei run di riscontro che chiudono la 17 (misurano il costo per fase).

Ogni fase di un'analisi rimanda al modello lo stesso dataset e lo ripaga per intero, perché sta in fondo a un prompt che comincia in modo diverso in ogni fase.

## 1. Il problema oggi

1. **Il dataset sta in coda al messaggio dell'utente**, dopo il sistema proprio della fase: valutazione (`buildValuationUserPrompt`, `lib/ai/deep-value-prompts.ts:578`), report (`buildReportUserPrompt`, :660), lente cieca (`buildAnalystBlindUserPrompt`, :1006). I sistemi sono diversi fin dalla prima frase (:446, :593, :876) e la cache legge solo un prefisso identico byte per byte, nell'ordine `tools` → `system` → `messages` (documentazione di Anthropic, «Prompt caching», letta il 2026-12-26).
2. **Che cosa si legge dalla cache oggi** (`doc/guide/valutazione.md:203-209`, `:260`): i campioni 2–5 della valutazione leggono il primo; `report2` legge `report1`; la riconciliazione di una lente legge la sua cieca. **Non si legge**: il dataset del report (lo riscrive, circa 10.000 token su un titolo vero: stima), il dataset di ogni lente (tre scritture in parallelo), e tutta la fase finale di ogni lente: circa 33.000 token non in cache, 0,15–0,18 $ a richiesta, tre volte a pannello (`valutazione.md:205`), perché è l'unica senza `tools` (`app/api/ai/deep-value/verify/route.ts:362-364`).
3. **Il marcatore di cache è uno solo, automatico, in fondo alla richiesta** (`buildPromptCacheParam`, `lib/ai/tool-loop.ts:61`; quattro chiamanti): scrive alla fine del messaggio, dopo la parte propria della fase. Nessun marcatore di blocco in `lib` o `app`.
4. **Il log non dice di chi è una riga**: `[tool-loop] round 1 usage: …` porta un'etichetta solo nella valutazione (`lib/ai/deep-value-phases.ts:276`); con tre lenti in parallelo le righe sono indistinguibili.
5. **Un commento e la guida dicono il falso**: «the price is in the system prompt» (`verify/route.ts:237-238`, `valutazione.md:260`), mentre `buildAnalystSystemPrompt` non riceve il prezzo (:786-800) e il dato implicito dal mercato sta nel messaggio (:1006).
6. `CLAUDE.md § Not yet present` elenca la voce: «No prompt caching of the dataset across the Deep Value's web update, valuation and report, nor across the report and its three lenses».

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| K1 | In valutazione, report e lenti il dataset è il **primo blocco del sistema**, identico byte per byte fra le fasi che possono condividerlo, con un marcatore di cache suo | `__tests__/deep-value-phases.test.ts`, `__tests__/verify-route.test.ts`: uguaglianza del primo blocco fra le fasi |
| K2 | Ciò che dipende dal prezzo o dal giorno (il dato implicito dal mercato o la riga che dice perché manca, col cambio; le aspettative implicite; l'avviso di valuta) resta nel messaggio, fuori dal blocco condiviso | `__tests__/grounding-prompt-format.test.ts` |
| K3 | La fase finale di una lente dichiara gli stessi strumenti delle prime due e legge la loro cache | `__tests__/verify-route.test.ts` (:447-448 si rovesciano) |
| K4 | Lanciate insieme, le lenti partono sfalsate: la seconda e la terza all'evento `started` della prima (la risposta del modello è cominciata), mai al suo `stage`; o quando la prima finisce o fallisce; o dopo 15 s. Nell'attesa ciascuna dice che parte fra qualche secondo | `__tests__/verify-route.test.ts` (quando esce `started`), `__tests__/use-lens-run.test.tsx` (`onStarted`), `__tests__/analyst-panel.test.tsx` (la partenza e la riga d'attesa) |
| K5 | Ogni riga `[tool-loop] … usage:` di un'analisi o di una lente dice fase e, per una lente, l'angolo | `__tests__/deep-value-phases.test.ts` e `__tests__/verify-route.test.ts` (l'etichetta di ogni richiesta), `__tests__/tool-loop.test.ts` (la riga) |
| K6 | Nella run di confronto: `report1` legge dalla cache il blocco del dataset, e il suo `cache_read` ne è la misura in token (non ha strumenti); la cieca della seconda e della terza lente, lanciate insieme dall'app, non lo riscrive: la sua `cache_creation` è più bassa di quella della prima di circa quel blocco, a parità di ricerche (§ 7: un `cache_read` maggiore di zero lì non prova niente); ogni fase finale legge almeno 20.000 token e paga meno di 5.000 in ingresso pieno; nessuna ricerca nella fase finale. Il risparmio si calcola dai token (§ 7) e si scrive: è una misura, non una soglia | la run (col sì), `misure-18.md` fuori dal repo |
| K7 | I numeri si confrontano con la run della 15: sui due titoli il valore base è atteso nell'intervallo dei suoi campioni, o fuori per meno del 15 %. Lo scarto si riporta e non si attribuisce; oltre il 15 % la sessione si ferma solo se nessuna correzione della 17 lo spiega (§ 7) | stessa run; il piccolo controllo col comando |

## 3. Decisioni

- **Dell'owner**: D-244 (la cache del dataset fra le fasi si fa, in una spec sua, dopo il giro e prima delle run di riscontro, con la sua run di confronto).
- **Adottate qui, ribaltabili** (T-261):
  - **I gruppi di cache sono due**, non uno: (A) valutazione, `report1`, `report2`: stesso modello, nessuno strumento; (B) le tre lenti nelle loro tre fasi: stesso modello, la ricerca web dichiarata. La documentazione dice che accendere la ricerca web cambia il sistema: A e B non possono condividere niente, comunque si sposti il dataset.
  - **La nota web resta fuori**: gira su un altro modello e per scelta non vede una cifra del dataset (`deep-value-prompts.ts:389-391`).
  - **Il dataset passa dal messaggio al primo blocco del sistema.** È l'unico modo di averlo in testa a un prefisso comune senza spostare le istruzioni della fase nel messaggio. Le istruzioni restano nel sistema, dopo di lui.
  - **La fase finale delle lenti dichiara gli stessi strumenti** e una riga che vieta di cercare. È dove sta quasi tutto il risparmio.
  - **Risparmio atteso, detto prima**: gruppo A circa 0,05 $ a run (il dataset del report letto invece che scritto); gruppo B circa 0,45–0,50 $ a pannello (due dataset e tre fasi finali lette). Su una run intera con le lenti (4–5 $) è circa il 10 %: una stima. Il risparmio è una misura e non decide l'unione: la guida scrive la cifra trovata, anche se è più bassa di questa.
  - **Il marcatore automatico in fondo alla richiesta resta**: serve ai campioni 2–5 e a `report2`. Con quello del blocco sono due su un massimo di quattro.
  - **Lo sfalsamento si regge su un evento nuovo**, `started`: il primo evento di una lente è `stage`, che parte prima della chiamata al modello, quando la cache non c'è ancora.
  - **Mentre le altre lenti aspettano, «Lancia le lenti da fare» è spento**: un secondo clic le farebbe partire subito, senza cache.
  - **Il comando stampa i file da leggere e l'agente si ferma se uno manca**: una valutazione senza dataset non deve poter nascere in silenzio.
  - **Il termine di K7 resta l'export `-15`** (2026-12-26): misura insieme lo spostamento del dataset, le correzioni della 17 e la nota web nuova, quindi lo scarto si riporta senza attribuirlo. La sessione si ferma solo oltre il 15 % e se nessuna correzione della 17 lo spiega. Una seconda coppia di run sui prompt di prima costerebbe altri 3,6–5,4 $.
  - **Una lente in attesa lo dice** (2026-12-26): «parte fra qualche secondo» / «starts in a few seconds» al posto della descrizione. Il suo pulsante resta attivo: chi lo preme la fa partire subito, senza la cache della prima.

## 4. La soluzione

### 4.1 Il blocco condiviso (`lib/grounding/prompt-format.ts`)

`formatGroundingForPrompt(ctx)` (:382) si divide in due funzioni, e non esiste più da sola:

```ts
/** The part of the dataset every step of an analysis reads the same: the first block of the
 *  system prompt, cached once and read by the steps that follow. Nothing in it depends on the
 *  price or on the day. */
export function formatGroundingShared(ctx: GroundingPromptContext): string;

/** What moves with the price or the day: the market-implied read (or why it is missing, with
 *  the exchange rate), the implied expectations and the currency warning. It stays in the
 *  user message of the step. */
export function formatGroundingPriced(ctx: GroundingPromptContext): string | null;
```

`formatGroundingShared` comincia con la riga fissa `FINANCIAL DATASET — the figures every step of this analysis stands on. The instructions follow it.` e porta, nell'ordine di oggi (:383-390): i blocchi incollati, l'estratto con le note di ricerca, le fonti delle righe, gli ancoraggi **senza** le ultime due voci (:342-343) e con la griglia nella sua etichetta di valuta (`formatGrid(ctx.grid, ctx.fx)`, 13a: nomina solo `fx.from`), gli avvisi **senza** `currency_mismatch` (:470-479). `formatGroundingPriced` porta quelle due voci e quell'avviso, sotto `--- AT TODAY'S PRICE ---`; `null` se non c'è niente da dire.

### 4.2 I testi di una richiesta (`lib/ai/deep-value-requests.ts`, `lib/ai/lens-requests.ts`: C-35)

```ts
export type RequestText = {
  shared: string | null; // the dataset block: the first block of the system, or null (the web update)
  system: string;        // the step's own instructions
  messages: { role: "user" | "assistant"; content: string }[];
};

/** The `system` parameter of a request: the shared block with its cache marker, then the step's own. */
export function systemBlocks(text: RequestText): Anthropic.TextBlockParam[] {
  return [
    ...(text.shared ? [{ type: "text" as const, text: text.shared, cache_control: { type: "ephemeral" as const } }] : []),
    { type: "text" as const, text: text.system },
  ];
}
```

`RequestText` e `systemBlocks` stanno in `lib/ai/deep-value-requests.ts`; `lens-requests.ts` li importa.

- `updateRequest`: `shared: null` (niente cambia: `runUpdatePhase` continua a passare `system` come stringa, `text.system`).
- `valuationRequest`, `reportRequest(run, 1 | 2)`: `shared = formatGroundingShared(ctx)` con lo **stesso** `ctx` (lo costruiscono dagli stessi otto argomenti di `buildGroundingPromptContext`: fra questi prezzo e valuta della riga, profilo della run e, dalla 13a, il cambio `fx` dei fatti della nota web; nel blocco condiviso la griglia nomina solo la valuta del bilancio, il cambio e la sua data stanno in `formatGroundingPriced`); il messaggio perde il blocco del dataset e guadagna, dove era, `formatGroundingPriced(ctx)`.
- `lensBlindRequest`, `lensReconcileRequest`, `lensFinalRequest`: `shared = formatGroundingShared(lens.groundingContext)`; le lenti non hanno blocchi incollati (`verify/route.ts:264`), quindi il loro blocco è lo stesso per i tre angoli; il cambio `fx` del contesto viene dalle note della riga, come per valutazione e report, quindi anche la griglia è la stessa in ogni fase. Il prezzo della lente (quotazione viva in cieca, `phase1Quote` dopo) resta nel messaggio: `formatGroundingPriced` e la riga dell'istruzione.
- I chiamanti (`runValuationPhase`, `runReportPart`, `modelParams` di `verify/route.ts:355-374`) passano `system: systemBlocks(text)` e, come oggi, `...PROMPT_CACHE`.
- Il comando: `prompt <analysisId> <fase>` scrive anche `phases/<nome della fase>.shared.md` quando `shared` non è `null` (nel nome del file `:` diventa `-`, come per gli altri due: `phases/lens-blind-skeptic.shared.md`; su Windows i due punti nasconderebbero il file). Stampa `{ files: [...] }`, l'elenco **ordinato** dei file da leggere: `.shared.md` se c'è, poi `.system.md`, poi `.messages.json`. Se per valutazione, report o lenti `shared` è `null` o vuoto esce con 1 senza scrivere niente.
- `.claude/commands/deep-value.md`: l'orchestratore passa all'agente della fase l'elenco stampato da `prompt`; per l'agente del profilo, che non passa da `prompt`, l'elenco è `research/profile.system.md`, `research/profile.user.md`. `.claude/agents/deep-value-testo.md` e `deep-value-lente.md`: «Leggi tutti i file dell'elenco che ricevi, nell'ordine; se uno dell'elenco manca, fermati e dillo, senza rispondere. Il tuo prompt di sistema è `.shared.md`, se è nell'elenco, seguito da `.system.md`; la conversazione è `.messages.json` oppure, se l'elenco porta quello, `.user.md`». `deep-value-nota.md` non cambia: la nota web non ha blocco condiviso.

### 4.3 I prompt (`lib/ai/deep-value-prompts.ts`)

- I builder dei messaggi (`buildValuationUserPrompt`, `buildReportUserPrompt`, `buildAnalystBlindUserPrompt`, `buildAnalystUserPrompt`) non ricevono più il testo del dataset: ricevono `pricedText: string | null`, che sta dove stava il dataset. Con `null` il messaggio non porta né la sezione né righe vuote al suo posto.
- Le frasi che dicono dove sta il dataset si riscrivono su «at the top of this prompt, under FINANCIAL DATASET»:
  - :51 («The BASIS RECONCILIATION block below»);
  - in `DATASET_RULES_BLOCK` :102 («The financial dataset below», «both are in the user message»), :105, :108, :110, :111, e in :109 la sola frase sugli ancoraggi;
  - :444, :568 («the authoritative data below»), :837, :1002;
  - in `ANALYST_BASIS_CHECK` :764 («the BASIS RECONCILIATION section of the user message»).
- Le due frasi sul dato implicito dal prezzo, che resta nel messaggio, dicono quello:
  - :66 «The deterministic anchors give you this number — use it.» diventa «When the user message has it, under AT TODAY'S PRICE, that number is computed for you: use it.»;
  - :109, la frase sul dato implicito, diventa «The market-implied read, in the user message under AT TODAY'S PRICE, is a CONTROL that reports the GAP versus your independently-anchored lever — never the source of it (rigor item 10 above).»
- :449 (le note sotto WEB UPDATE) e :878 (il report) restano come sono: parlano di ciò che resta nel messaggio. Il commento :96-98 («appended to the USER prompt via formatGroundingForPrompt») si riscrive al vero. Si riscrivono al vero anche i commenti che mettono il dataset nel messaggio: in `lib/ai/deep-value-prompts.ts` quelli di `buildValuationSystemPrompt` (:422-423), `buildValuationUserPrompt` (:539-541), `buildReportUserPrompt` (:617-619) e `buildAnalystSystemPrompt` (:796-798); in `lib/grounding/prompt-format.ts` la testa del file (:1-5), il commento di `GroundingPromptContext` (:19-24) e quello della funzione divisa (:364-381), ripartito fra le due nuove. Alla fine `git grep -n formatGroundingForPrompt -- lib app __tests__ doc/guide` non trova niente, e `git grep -n "user prompt" -- lib` trova solo le righe della ricerca (`research-prompt.ts`).
- Il sistema del report (:593), che oggi non dice dove sta il dataset, guadagna una riga: «The dataset is at the top of this prompt; the fixed valuation you report is in the user message.» Alla :612, il divieto di scrivere i nomi interni, «a block of the user message» diventa «a block of this prompt or of the user message», e nella parentesi (già allungata dalla 12a) entrano FINANCIAL DATASET, STRUCTURED EXTRACT, DETERMINISTIC ANCHORS e AT TODAY'S PRICE.
- La fase finale di una lente (`buildAnalystFinalUserPrompt`, :1052) guadagna in testa: «The search tool is declared in this step only so that it shares the earlier steps' prompt cache: do not search.» Le due frasi che direbbero il contrario cambiano: nel sistema della lente (:855) «No tool is available in this phase.» diventa «Do not search in this phase.»; nel messaggio finale (:1054) «No tool is available in this step.» si toglie, la sostituisce la riga in testa.

### 4.4 Le lenti (`app/api/ai/deep-value/verify/route.ts`, il client)

- `modelParams` (:355-374): la fase finale porta gli stessi `tools` (`buildWebSearchTools(LENS_MAX_SEARCHES)`) e `PROMPT_CACHE` delle altre due; resta a un giro solo (:585-588). I commenti che diventano falsi si riscrivono al vero: :10-11 (la cieca manda anche `started`), :16-18 («no tools»), :78-81 (i tre tetti si muovono insieme, o la fase abbassata perde la cache), :237-238, :362-364, :572-574 («this request has no cache»), :584 («no search») e :587 («No tool, so one round»: ora un giro solo perché lì non si deve cercare).
- **L'evento `started`** (`types/ai-run.ts`): `AiRunEvent` guadagna `{ type: "started" }`, con la sua riga nel commento: «`started`: the model's answer has begun, so another request can read the prompt cache this one writes». Lo manda solo `runBlindPhase` (:385-398), passando a `runStreamWithToolLoop` le opzioni `{ onFirstEvent: () => ch.send({ type: "started" }), logLabel }` (`onFirstEvent` c'è già, `tool-loop.ts:122`). `stage` parte prima della chiamata al modello (:337-342): non fa partire niente. Un client che non conosce `started` lo ignora.
- **Il client.** `LensRunOptions` (`components/use-lens-run.ts:35`) guadagna `onStarted?: () => void`, chiamata quando arriva `started`; `AnalystSlot` la riporta al padre. `AnalystPanel.runAll()` (12b § 4.1), che serve sia la partenza di default sia il pulsante «Lancia le lenti da fare»:
  - lancia subito il primo slot `idle`, qualunque angolo sia;
  - lancia gli altri slot al primo fra: `onStarted` del primo, stato `failed` o `done` del primo (da `onStateChange`), `LENS_STAGGER_MS = 15_000` (lo stesso tempo di `FIRST_EVENT_WAIT_MS`, `deep-value-phases.ts:76`), una costante esportata di `components/analyst-panel.tsx`;
  - ogni lancio passa da `runIfIdle()`: uno slot avviato a mano nell'attesa non riparte;
  - durante l'attesa il pulsante «Lancia le lenti da fare» è spento;
  - nell'attesa ogni slot che deve partire (prop `startsSoon: boolean` di `AnalystSlot`, letta solo da `idle`) mostra, al posto della descrizione e con la stessa classe, `t("analystStartsSoon")` («starts in a few seconds» / «parte fra qualche secondo», chiave nuova in `lib/i18n/translations.ts`); il suo pulsante di partenza resta attivo;
  - allo smontaggio il timer si cancella e nessuna delle lenti in attesa parte.

  Una lente lanciata da sola non aspetta nessuno.

### 4.5 Il log

`ToolLoopOptions.logLabel` (c'è già, `tool-loop.ts:125`, `:221`) lo passano tutte le fasi dell'analisi e delle lenti: `update`, `report1`, `report2`, `lens <angolo> blind|reconcile|final`; la valutazione resta `sample <n>`. Ricerca, estrazione, Advisor e date restano senza etichetta. Subito dopo `cache_creation=<n>` la riga stampa ` (5m=<n> 1h=<n>)` (`ephemeral_5m_input_tokens` ed `ephemeral_1h_input_tokens` di `usage.cache_creation`), solo quando `usage.cache_creation != null`; il `Pick` di `logRoundUsage` (`tool-loop.ts:83-87`) guadagna `cache_creation`.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: il blocco condiviso è il dataset e niente altro; non entra il prezzo, non entra una posizione. Un test prova che `formatGroundingShared` dà lo stesso testo con due prezzi diversi.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: si sposta un testo, non un controllo; i controlli leggono il risultato come prima.
- **Byte per byte.** Una data, un prezzo o un ordine di chiavi diverso nel blocco condiviso azzera la cache senza un errore: lo dicono solo il log (`cache_read=0` dove la richiesta non cerca, `cache_creation` alta dove cerca) e il test di uguaglianza. Il blocco non contiene la data di oggi (la lente usa quella di oggi, la run `createdAt`: restano nel sistema proprio).
- **Che cosa invalida** (dalla documentazione): cambiare gli strumenti invalida tutto; accendere o spegnere la ricerca web invalida sistema e messaggi; cambiare effort o thinking invalida i messaggi e, secondo il modello, anche il sistema. Dentro un gruppo effort, thinking e strumenti sono uguali per costruzione (`phaseModelSettings`, il tetto `high` delle lenti in tutte e tre le fasi, `verify/route.ts:82`); una lente lanciata a mano con un altro modello o effort scrive una cache sua.
- **Cinque minuti**: una lettura rinnova la cache. Dal primo campione della valutazione alla fine di `report2` passano 4–7 minuti, ma ogni fase legge e rinnova. Una ripresa dopo più di cinque minuti riscrive: costa come oggi, non di più.
- **Sui 5.6 una storia modificata è un 400** quando si rimandano blocchi di thinking: il blocco condiviso è lo stesso a ogni giro della stessa richiesta.
- **La fase finale ora può cercare**: se il modello cerca nonostante la riga, la ricerca gira sul server dentro la stessa richiesta. La run conta `searches=` nella fase finale: atteso 0. **Leva**: se cerca, la fase finale torna senza strumenti (e senza lettura), e la guida lo scrive.
- **Sotto i 240 s** (regola 16): nessuna richiesta fa più lavoro; le lenti 2 e 3 partono fino a 15 s dopo. Le leve di ogni fase restano quelle di oggi. Quella della fase finale, `LENS_PHASE_EFFORT_CEILING.final`, ora costa anche la lettura della cache delle prime due fasi (al più circa 0,15 $ a lente): si usa solo se la fase passa i 240 s, e chi la usa lo scrive.
- **Il golden**: cambiano i casi (1), (2), (9), (10), (3) per i tre angoli, (4), (6), le prime due istantanee di (8), il report «non so valutarla» della 11, il caso «due valute» della 13a, il caso immobiliare della 14 e ogni caso con un dataset aggiunto dalle correzioni della 17. Restano identici byte per byte il (5) (la riconciliazione), la terza istantanea di (8) (la continuazione del report) e il (7) (la nota web): se uno si muove è una regressione. Nasce l'istantanea del blocco condiviso. Il diff letto a mano deve mostrare solo: il blocco spostato, le frasi di § 4.3, `--- AT TODAY'S PRICE ---`.
- **Nessuna etichetta della serie nel codice** (regola 1).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/grounding-prompt-format.test.ts` | `formatGroundingShared` identico con prezzo 10 e con prezzo 20 e, su un dataset in un'altra valuta, con due `fx` della stessa coppia di valute ma con cambio e data diversi, e senza `currency_mismatch`; `formatGroundingPriced` cambia e porta il cambio; le due insieme contengono tutte le sezioni di prima. I casi di oggi leggono `formatGroundingShared`; quelli sul dato implicito dal mercato e sull'avviso di valuta (:103-108, :220-224, :246-249, :253-255) leggono `formatGroundingPriced` | lasciare il dato implicito dal mercato nel blocco condiviso |
| Puro | `__tests__/deep-value-prompts-grounding.test.ts` (:11, :248-284), `__tests__/gates-by-profile.test.ts` (:8, :419-421) | gli stessi esiti di oggi, letti da `formatGroundingShared` al posto di `formatGroundingForPrompt` | — |
| Puro | `__tests__/deep-value-prompts-grounding.test.ts`, `__tests__/deep-value-prompts-contract.test.ts`, `__tests__/prices-under-one.test.tsx` | i messaggi portano ciò che dipende dal prezzo e non il dataset; il blocco condiviso porta il dataset (l'elenco delle asserzioni è sotto la tabella) | rimettere il dataset nel messaggio della valutazione |
| Puro | `__tests__/deep-value-prompts-contract.test.ts` (:468, :524-525) | il messaggio finale dice «do not search» e non dice più «No tool is available»; senza controlli propri finisce con «Free-text fields in English.», e coi controlli questi vengono subito dopo; il sistema della lente dice «Do not search in this phase.» | lasciare una delle due frasi vecchie |
| Puro | `__tests__/deep-value-prompts-contract.test.ts` | la regola 10 nomina AT TODAY'S PRICE e non dice più che il numero lo danno gli ancoraggi | lasciare la frase di oggi alla :66 |
| Puro | `__tests__/deep-value-prompts-contract.test.ts` | il divieto del sistema del report dice «a block of this prompt or of the user message» e nomina FINANCIAL DATASET, STRUCTURED EXTRACT, DETERMINISTIC ANCHORS e AT TODAY'S PRICE | lasciare la parentesi della 12a |
| Puro | `__tests__/tool-loop.test.ts` | con `logLabel: "lens skeptic blind"` la riga comincia con `[tool-loop] lens skeptic blind round 1 usage:`; con `cache_creation_input_tokens: 100` e `cache_creation: { ephemeral_5m_input_tokens: 100, ephemeral_1h_input_tokens: 0 }` contiene `cache_creation=100 (5m=100 1h=0) searches=`; senza `cache_creation` le righe attese oggi restano identiche | stampare la parentesi sempre |
| Puro | `__tests__/deep-value-requests.test.ts` | `valuationRequest(...).shared === reportRequest(..., 1).shared === reportRequest(..., 2).shared`, su una fixture con note di ricerca non vuote; `systemBlocks` mette il marcatore sul primo blocco soltanto; `updateRequest.shared` è `null` | costruire il blocco del report da un contesto con `researchNotes: null` |
| Puro | `__tests__/lens-requests.test.ts` (nuovo) | il blocco condiviso è lo stesso per i tre angoli e per le tre fasi; il messaggio cieco porta il prezzo e non il dataset | rimettere il dataset nel messaggio cieco |
| Route | `__tests__/verify-route.test.ts` | le tre fasi mandano gli stessi `tools` e lo stesso primo blocco di sistema; la finale porta gli strumenti e `cache_control` (:447-448 rovesciati) e la riga «do not search»; ogni richiesta ha il suo `logLabel` | togliere gli strumenti dalla finale |
| Route | `__tests__/verify-route.test.ts` | nella fase cieca `started` esce dopo `stage` e solo quando il finto del ciclo chiama `onFirstEvent`; le altre due fasi non lo mandano | mandare `started` prima della chiamata al modello |
| Route | `__tests__/deep-value-route.test.ts`, `deep-value-phases.test.ts` | in valutazione e report `system` è un elenco di due blocchi, il primo col marcatore; nella nota web resta una stringa (`deep-value-route.test.ts:246` e `deep-value-phases.test.ts:205` non cambiano esito); `cache_control` di primo livello resta (:261, :310, :342); ogni richiesta ha un `logLabel` | passare `system` come stringa in `report1` |
| Hook | `__tests__/use-lens-run.test.tsx` | `onStarted` è chiamata all'evento `started` e non a `stage` | chiamarla a `stage` |
| Componente | `__tests__/analyst-panel.test.tsx` (orologio finto) | `runAll` lancia un solo slot; gli altri partono a `started`, oppure dopo 15 s senza evento, oppure subito se la prima fallisce con un 409; nell'attesa il pulsante è spento, ogni slot che deve partire mostra `analystStartsSoon` al posto della descrizione e ha il suo pulsante attivo, e uno slot avviato a mano non riparte; partite le lenti, la riga non c'è più; smontato il pannello nell'attesa, nessun'altra richiesta | lanciarle insieme; non cancellare il timer; lasciare la descrizione sugli slot in attesa |
| Componente | `__tests__/deep-value-panel.test.tsx` | il caso della 12b «tre richieste `blind` dopo `done`» si adegua: una subito, le altre due dopo `started` della prima | — |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | § 5 | — |
| Script | `__tests__/deep-value-cli.test.ts` (10) | `prompt … lens-blind:skeptic` crea `lens-blind-skeptic.shared.md` (letto con `readdir`) e stampa i tre file nell'ordine; `prompt … update` ne stampa due; con `formatGroundingShared` finto che rende una stringa vuota, `prompt … valuation` esce con 1 e `phases/` resta vuota | lasciare `.shared.md` fuori dall'elenco; togliere il controllo sul blocco vuoto |

**Le asserzioni che ci sono già e leggono il prompt.** Un aiuto di test `systemText(params)`, in `__tests__/request-test-helpers.ts` (nuovo), unisce i blocchi di `system` (o rende la stringa).
- Lo usano `verify-route.test.ts:219`, `:767-769`, `deep-value-phases.test.ts:525`, `:532` e `deep-value-route.test.ts:246`.
- A `verify-route.test.ts:287`, `:314`, `:331` `toBe` diventa `toEqual`: due elenchi uguali non sono lo stesso oggetto.
- I tipi `system: string` (`verify-route.test.ts:76`, `deep-value-route.test.ts:94`, `deep-value-phases.test.ts:266`) accettano anche i blocchi.
- Le asserzioni che cercano il **dataset nel messaggio** lo cercano in `systemText`: `verify-route.test.ts:215-217` («RAW PASTE» deve mancare da tutti e due), `:227`, `:419`, `:770`; `deep-value-route.test.ts:293-299` (`promptOf` restituisce `systemText`).
- I test che chiamano i builder dei messaggi passano `pricedText: formatGroundingPriced(ctx)` al posto di `grounding`; i builder dei sistemi non cambiano. Ciò che cercavano del dataset nel messaggio lo cercano in `formatGroundingShared(ctx)`:
  - `deep-value-prompts-grounding.test.ts:79-80`, `:97-99`, `:151`;
  - `deep-value-prompts-contract.test.ts:154-159`: il profilo non compare né nel blocco condiviso né nel messaggio;
  - `prices-under-one.test.tsx:86-88`: la griglia.
- In `deep-value-prompts-contract.test.ts` la fixture `GROUNDING` non ha multipli, quindi `formatGroundingPriced` rende `null`. I casi `:125-126` e `:373-388`, che provano dove sta METHOD RULE, passano un testo fisso: `pricedText: "--- AT TODAY'S PRICE ---\nMarket-implied: 4.00x"`. Le loro asserzioni non cambiano.
- I confronti di posizione di `deep-value-prompts-grounding.test.ts:81` e `:134` si tolgono: il messaggio non contiene più «AUTHORITATIVE FINANCIAL DATA», e il test lo prova.
- Le frasi attese di `deep-value-prompts-grounding.test.ts:40`, `:63`, `:72` e di `deep-value-prompts-contract.test.ts:435` e `:577` (il divieto dei nomi interni) diventano quelle di § 4.3.

## 7. Il collaudo

- **A**: `ci:local` verde; nessuna pagina ferma cambia: la riga «parte fra qualche secondo» si vede solo mentre le lenti partono, ed è coperta da `analyst-panel.test.tsx`.
- **Col comando** (regola 18; prima del lancio la sessione dice all'owner quanti titoli sono e il consumo atteso sull'abbonamento, dalla misura per titolo in `consumi.jsonl`): `/deep-value ENI.MI CE.MI --riusa-dataset` sul database isolato e `confronta`: metodo uguale, valore base nell'intervallo dei campioni dell'analisi precedente dello stesso titolo. Il dataset è lo stesso; nota web e quotazione sono nuove, quindi uno scarto si riporta e non si attribuisce da solo allo spostamento. Il comando non misura la cache.
- **La run di confronto** (regola 17), col sì e il costo detto al lancio: circa 6–8,3 $ a listino più un terzo (due run da 1,8–2,7 $ e un pannello di lenti da 2,5–2,8 $, misure di `valutazione.md` § 2.9 su Opus 5.5; al lancio la cifra si rifà coi costi misurati dalla 15; la stima di D-244 era 5–7 $). `scripts/comparison-run.ts run` **senza** `--lenses` sul database isolato, coi dataset esportati di CE.MI e RACE.MI (gli stessi della 15: `import CE.MI-09g-ter.json` e `import RACE.MI-09e-3.json --profile operating`; il suo export `-15` è il termine di K7, non del costo, perché quella run non ha lenti). Poi, su uno dei due, le tre lenti si lanciano **dall'app** sullo stesso ambiente isolato (porta 3200), dalla pagina dell'analisi salvata, col pulsante «Lancia le lenti da fare (3)» della 12b e col modello e l'effort della run: lo script le manda in fila, e una lente in fila legge la cache della precedente anche con lo sfalsamento rotto. **Dichiarato prima**: K6 e K7. Token e durate si leggono nel log del server (`[tool-loop]` con l'etichetta, `[ai-run] verify`).
  **Che cosa prova la lettura.** La misura del blocco condiviso in token è il `cache_read` di `report1`, che non ha strumenti. Per la cieca della seconda e della terza lente un `cache_read` maggiore di zero non è una prova: con ricerche web conta anche le riletture interne della richiesta (`modelli.md` § 6.1). La prova è `cache_creation`: nella prima lente comprende il blocco condiviso, nella seconda e nella terza no, quindi lì è più bassa di circa quel blocco a parità di ricerche. Se le ricerche rendono il confronto non netto, la pagina scrive «non misurabile» per quella lente e il risparmio non la conta.

  **Il risparmio** si calcola dai token delle sole richieste che cambiano, ai prezzi di listino del modello, contro ciò che si paga oggi:
  - `report1` e la cieca della seconda e della terza lente: token del blocco condiviso, misurati su `report1` (mai il `cache_read` grezzo di una cieca) × (prezzo di scrittura − prezzo di lettura);
  - ogni fase finale: `cache_read` × (prezzo d'ingresso − prezzo di lettura) − `cache_creation` × (prezzo di scrittura − prezzo d'ingresso).

  Atteso: gruppo A circa 0,05 $ a run, gruppo B circa 0,45–0,50 $ a pannello. È una misura, non una soglia.

  **I numeri (K7).** Lo scarto dalla `-15` misura insieme lo spostamento del dataset, le correzioni della 17 e la nota web nuova: si riporta, non si attribuisce. Se un valore è fuori dall'intervallo oltre il 15 %, la sessione guarda prima se una correzione della 17 tocca quel titolo o quel metodo, e la pagina lo dice; solo se nessuna lo spiega si ferma e chiede all'owner. Le cifre in `misure-18.md` nella cartella del giro; nel repo la frase con l'esito.
- **Impatto su chi usa l'app**: per qualche secondo (al più 15) dopo la prima lente le altre non sono ancora partite, lo dicono («parte fra qualche secondo») e il pulsante «Lancia le lenti da fare» è spento; chi lascia la pagina in quel momento le ritrova da lanciare, con la pill «lenti da fare» e il pulsante della 12b. Una run con le lenti costa circa un decimo in meno.
- **Passo dell'elenco chiuso dell'obbligo 4**: la run a pagamento, col suo sì.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/modelli.md` § 6.1 (il testo che al commit `7a351fb` sta in `valutazione.md:307` e che la 15 sposta lì): via «evaluated and rejected» nella forma di oggi; i due gruppi, il blocco condiviso, che cosa invalida, le misure.
- `doc/guide/valutazione.md`: § 2.1 (:93: il dataset è nel sistema, nel messaggio resta ciò che dipende dal prezzo); § 2.9 «Events» (:179) guadagna `started`, mandato dalla sola fase cieca; § 2.9 (:203-209: che cosa si legge dalla cache per fase; :217: la leva della fase finale costa la cache delle prime due); § 3.2 (:252-260: la fase finale con gli strumenti; la frase sul prezzo corretta; :256 «but the stage event» diventa «but the `stage` and `started` events»).
- Saldo atteso delle due guide: circa zero righe ciascuna (le frasi si riscrivono, non si aggiungono); `wc -l` a inizio sessione, tetto 400.
- `doc/guide/dataset.md` (:17, «Injection split»): il sistema porta il dataset condiviso (`formatGroundingShared`) e poi le regole; il messaggio porta solo ciò che dipende dal prezzo (`formatGroundingPriced`).
- `.claude/commands/deep-value.md`, `.claude/agents/deep-value-testo.md`, `.claude/agents/deep-value-lente.md`: § 4.2.
- `CLAUDE.md § Not yet present`: si toglie «No prompt caching of the dataset across…» (D-224), circa −300 caratteri; la voce «Last Updated»; la 18 esce da «Live». `AGENTS.md`: saldo zero.
- Indice: C-35 (`RequestText` guadagna `shared`; `prompt` stampa in `files` l'elenco ordinato, accanto a `risposta`; `:` → `-` nei nomi dei file); C-23 (`AiRunEvent` guadagna `{ type: "started" }`, mandato dalla sola fase cieca); T-61 superata; riga A11 di § 5 «unita il …»; regola 8 (i casi del golden che cambiano e i tre che restano identici, § 5).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| La cache a un'ora | chiuso per scelta: ogni fase rinnova i cinque minuti, e una run non dura un'ora |
| Condividere la cache fra valutazione e lenti | impossibile per come funziona la cache (la ricerca web cambia il sistema): scritto in `modelli.md` § 6.1 |
| Scaldare la cache con una richiesta a zero token | chiuso per scelta: il primo campione della valutazione fa già da scrittore |
| Il parere «È ancora valida?» (19c) e il consulente (23a–23d) sullo stesso blocco | chiuso per scelta: nessuno dei due manda il dataset al modello (il parere manda le ipotesi dell'analisi, il consulente una tabella di titoli) |

---

`/implementa doc/evoluzioni/18-cache-fra-le-fasi.md` · Opus 5.6 · medium · L · sposta il dataset in ogni prompt di valutazione, report e lenti, cambia un contratto condiviso col comando, rigenera quasi tutto il golden e si chiude con una run a pagamento.
