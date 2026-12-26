# 23b — Il consulente propone e screma i titoli, e dice il prossimo passo

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 23a unita (il profilo, il percorso, `claimPathStage`, C-44), 11 unita (`isShare`, `readLatest`), 19a unita (`stale`), 10 unita (`producedByCommand`), 17 chiusa (il costo delle run di riscontro). **La usano**: 23c (pesa i titoli analizzati), 23d (il prossimo passo completo), 10 (la riga finale del comando, C-39).

Col profilo in mano il consulente può dire su quali titoli vale la pena spendere un'analisi intera, e dirlo anche di una lista che l'owner gli porta: scritta, o fotografata da uno schermo.

## 1. Il problema oggi

1. **Il modo «Scoperta» non conosce nessuno**: nessuna query, solo `buildDiscoverySystemPrompt({ currentDate, language })` (`app/api/ai/advisor/route.ts:69-70`); propone titoli come testo, con i simboli fra `[[…]]` che il client trasforma in pulsanti (`components/advisor-client.tsx:23-48`: un simbolo con `-`, `^` o `=` non lo diventa).
2. **Nessuno verifica un simbolo detto dal modello**: il pulsante porta a `/analyze?ticker=` e solo lì si scopre se esiste.
3. **Un titolo solo in watchlist non entra nel contesto** (`route.ts:129-144`), e la watchlist si riempie un titolo alla volta (`POST /api/watchlist`, `app/api/watchlist/route.ts:12-16`; 409 su un doppione, :81).
4. **Nessuna route riceve un'immagine**: ogni messaggio al modello è una stringa.
5. **Niente dice che cosa fare dopo**: la home mostra i tre titoli recenti, il guadagno e il conto della watchlist (`components/hub-client.tsx:122-260`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| U1 | Dal profilo, «Proponimi dei titoli»: al più dodici società, ciascuna con un giudizio (da analizzare, da seguire, non adatta) e il perché riferito al profilo | `__tests__/advisor-candidates.test.ts`, route test |
| U2 | «Screma una lista»: l'owner incolla un elenco o carica uno screenshot; il modello ne legge i simboli, il codice li verifica uno a uno sulla quotazione, e ogni titolo verificato riceve lo stesso giudizio | route test; `__tests__/advisor-symbols.test.ts` |
| U3 | Lo screenshot non si salva: non in tabella, non su disco, non nei log | route test (nessuna scrittura col contenuto) |
| U4 | Un simbolo che non esiste o che non è un'azione non entra fra i candidati: compare a parte, col motivo; uno che la quotazione non ha potuto controllare lo dice, e si può riprovare | `__tests__/verify-symbols.test.ts`, route test, componente |
| U5 | I titoli «da seguire» vanno in watchlist con una spunta per voce e un solo clic; quelli «da analizzare» mostrano le due strade: la riga `/deep-value … --produzione` da copiare (con dove incollarla) e il pulsante dell'app col costo stimato | componente; route test del salvataggio a gruppi |
| U6 | Un titolo già analizzato lo dice (verdetto, affidabilità, «superata», «non so valutarla») invece di chiedere un'analisi nuova, salvo che sia superata | `__tests__/advisor-candidates.test.ts` |
| U7 | Il «prossimo passo» è una funzione pura sullo stato vero, la stessa per la home e per il consulente; avanza da solo quando un'analisi è salvata | `__tests__/next-step.test.ts` |
| U8 | Il modo «Scoperta» non esiste più | `git grep -n -e '"discovery"' -e advisorDiscovery -e advisorModeDiscovery -e advisorModePortfolio -e DiscoveryContext -e buildDiscoverySystemPrompt -e advisor-mode -- app components lib` vuoto (`hubTagline`, «From discovery to decision», resta) |

## 3. Decisioni

- **Dell'owner**: D-254 («Scoperta» confluisce qui), D-257 (contraddice), D-259 (lo screening di una lista, anche da uno screenshot: quali analizzare, gli altri in watchlist), D-268 (il prossimo passo calcolato dal codice, in home e nel consulente; le due strade per un'analisi), D-222 (la riga da incollare porta `--produzione`), D-228 (solo azioni).
- **Adottate, ribaltabili**: T-235 (lo stadio che cerca sul web è Sonnet 5.6 a `high`), T-236 (lo screenshot non si salva; è il primo ingresso di un'immagine), T-238 (il prossimo passo è una funzione pura: C-39).
- **Adottate qui, ribaltabili** (T-271):
  - **Tre giudizi**: `analyze`, `watch`, `drop`. «Non adatta» resta a schermo col suo perché e non va da nessuna parte.
  - **Uno stadio solo per proporre e per scremare**, con lo stesso contratto: cambia solo se la lista la porta il modello o l'owner.
  - **Leggere i simboli è uno stadio suo**, senza ricerca web, a effort `low`: costa poco e separa «che cosa c'è scritto» da «che cosa ne penso».
  - **Tetti**: 12 candidati proposti, 30 titoli in una lista, 8 ricerche; l'immagine al più 3 MB, PNG, JPEG o WebP, ridotta dal browser prima dell'invio.
  - **Un titolo che il modello non ha potuto controllare sul web è al più «da seguire»**.
  - **Il costo stimato di un'analisi** accanto al pulsante è `ANALYSIS_COST_ESTIMATE_USD` (`lib/advisor/analysis-cost.ts`): la mediana del costo intero (ricerca, analisi, tre lenti) delle sei run di riscontro della 17, arrotondata al dollaro.
  - **I candidati stanno sul percorso** (`AdvisorPath.candidatesJson`): una proposta nuova si aggiunge alla precedente, un titolo già presente si aggiorna. I candidati di un percorso archiviato non si copiano: il profilo nuovo chiede una proposta nuova.
  - **Ciò che si sa già di un titolo non si salva**: si ricalcola a ogni lettura (`withKnown`).
  - **Una corsa interrotta si propone per sette giorni** (lo stesso limite della 19b), poi il prossimo passo la lascia perdere.

## 4. La soluzione

### 4.1 Lo schema

`AdvisorPath` guadagna `candidatesJson String?`. `npx prisma migrate dev --name advisor_candidates`.

### 4.2 I candidati (`lib/advisor/candidates.ts`, puro)

```ts
export const CANDIDATE_VERDICTS = ["analyze", "watch", "drop"] as const;
export type CandidateVerdict = (typeof CANDIDATE_VERDICTS)[number];
export const CANDIDATES_MAX = 12;
export const LIST_MAX = 30;

export type ProposedCandidate = { symbol: string; name: string; verdict: CandidateVerdict; why: string; goal: StockGoal | null; doubts: string | null };
export type Unverified = { symbol: string; reason: "not_found" | "not_a_share" | "not_checked" };
/** What candidatesJson holds: never what is already known of a title, which changes by itself. */
export type SavedCandidate = ProposedCandidate & {
  from: "adviser" | "owner";
  quote: { price: number; currency: string; exchange: string | null };
  addedAt: string;
};
export type Candidate = SavedCandidate & {
  known: { kind: "valued"; verdict: Verdict | null; reliability: ReliabilityLevel | null; stale: StaleReason[] } | { kind: "unvaluable"; stale: StaleReason[] } | null;
};
type CandidateSetOf<C> = { note: string; candidates: C[]; unverified: Unverified[]; unanswered: string[] }; // unanswered: symbols of the owner's list the model gave no verdict on
export type SavedCandidateSet = CandidateSetOf<SavedCandidate>;
export type CandidateSet = CandidateSetOf<Candidate>;

/** The model's block, read with tolerance: an entry without a symbol, a verdict or a reason is dropped; a missing name stays empty (the quote's takes its place), a longer one is cut at 100 characters. */
export function parseCandidatesLenient(text: string, max: number): { note: string; candidates: ProposedCandidate[] };
/** Symbols read from a list or a picture: upper-cased, de-duplicated, at most LIST_MAX. */
export function parseSymbolsLenient(text: string): { symbol: string; name: string | null }[];
/** A later proposal joins the earlier one: a symbol already there is replaced. The note, `unverified` and `unanswered` are the latest call's. */
export function mergeCandidates(previous: SavedCandidateSet | null, next: SavedCandidateSet): SavedCandidateSet;
/** What is known of each candidate today, from the finished analyses (newest first) and readLatest. */
export function withKnown(candidates: SavedCandidate[], analysesByTicker: Map<string, SavedAnalysis[]>, quotes: Map<string, QuoteInput>, lastResults: Map<string, string>, today: string): Candidate[];
/** What the page does with a candidate: an analysis already saved and not superseded needs no new one. */
export function candidateAction(c: Candidate): "analyze" | "redo" | "watch" | "none";
```

`candidateAction`: `drop` → `none`; `known` (valutata o «non so valutarla») con `stale` vuoto → `none`, la pagina mostra ciò che si sa; `known` con `stale` non vuoto → `redo`; senza `known` → il giudizio.

`withKnown` la usano la risposta di `titles`, `GET /api/advisor/path` (che guadagna `candidates: CandidateSet | null`) e `loadAdvisorState` (§ 4.5). Chi la chiama quota solo i candidati che hanno un'analisi finita; una quotazione che non arriva passa come `null`.

`lib/advisor/verify-symbols.ts` (`server-only`): `verifySymbols(symbols): Promise<{ verified: { symbol; name; quote }[]; unverified: Unverified[] }>`: una `getQuote` per simbolo, in fila con 150 ms fra l'una e l'altra. `not_found` per i due messaggi che un nuovo tentativo non cambia: «Ticker not found or unavailable on Yahoo Finance.», che `lib/yahoo-client.ts` (:114, :147) esporta come costante `TICKER_NOT_FOUND_MESSAGE`, e `NO_PRICE_MESSAGE` (:125); ogni altro errore (il limite di Yahoo, la rete) → `not_checked`; `!isShare(quote.quoteType)` → `not_a_share`.

### 4.3 Gli stadi (`POST /api/ai/advisor/path`, 23a)

Il corpo guadagna `stage: "symbols" | "titles"` e, con loro, `list?: { text?: string; image?: { mediaType: "image/png" | "image/jpeg" | "image/webp"; dataBase64: string } }` (solo con `symbols`) e `symbols?: string[]` (da 1 a 30, ciascuno con `tickerSchema`; solo con `titles`). Senza profilo, o col percorso vivo ancora in bozza → 409 («finisci prima il percorso»).

Un blocco illeggibile, un `refusal` o un `max_tokens` → `failPathStage` con una frase e 502, come nella 23a; i candidati di prima restano.

- **`symbols`** (solo con `list`): il testo incollato (al più 4.000 caratteri) o l'immagine (rifiutata oltre 3 MB decodificati: 413). Sonnet 5.6 a `low`, senza strumenti, `max_tokens` 4000; il contenuto del messaggio è `[{ type: "image", source: { type: "base64", media_type, data } }, { type: "text", text }]` (prima l'immagine); il sistema: «Read the names or symbols of listed companies in what the user gives you. Return ONLY a ```json block: { "symbols": [{ "symbol": "<the Yahoo symbol with its exchange suffix, e.g. ENI.MI>", "name": "<as written>" }] }. Do not judge them, do not add any that is not there.» Poi `parseSymbolsLenient` e `verifySymbols`. Risposta: `{ verified, unverified }`. **Niente si salva**: né l'immagine né il testo.
- **`titles`**: con `symbols` nel corpo (i verificati, che il client rimanda) è uno screening; senza è una proposta. Sonnet 5.6 a `high`, `buildWebSearchTools(TITLES_MAX_SEARCHES = 8)`, `max_tokens` 16000; il blocco ` ```json ` letto da `parseCandidatesLenient` (uno stadio con la ricerca web non può avere un formato strutturato: le citazioni lo rifiutano). `verifySymbols` gira sempre, e la `quote` di un candidato viene da lì; un candidato senza nome prende quello della quotazione (`shortName`, sempre presente: `lib/yahoo-client.ts:159`), tagliato a 100 caratteri. In una proposta gira sui simboli del modello, dopo la chiamata, e i non verificati finiscono in `unverified`; in uno screening gira sui simboli ricevuti, prima della chiamata, e al modello vanno solo i verificati. Se nessuno lo è, il modello non si chiama: `finishPathStage` con una patch vuota libera lo stadio, `candidatesJson` resta com'era, e la risposta è il `CandidateSet` salvato (o uno vuoto, con `note` vuota) con gli `unverified` di questa chiamata. In uno screening un titolo che il modello aggiunge fuori dalla lista si scarta; uno senza giudizio va in `unanswered`, mostrato a parte. `mergeCandidates` e `finishPathStage({ candidatesJson })`, senza `known`. Risposta: il `CandidateSet`, con `known` da `withKnown`.

Il contratto di `titles` (`lib/ai/advisor-path-prompts.ts`, `buildTitlesPrompt({ profile, holdings, watchlist, analysed, listed, language, currentDate })`):

```
You are the adviser of a private investor who picks single stocks. INVESTOR PROFILE says who they are.
Your job in this step: name listed companies worth a full valuation for THIS investor — or, when you are given THEIR LIST, say for each company on it whether it is.
You do not value them. You give no price, no target, no fair value and no advice to buy: a full valuation comes next and decides.
For each company choose one: "analyze" (it fits the profile and its accounts can be valued: say why in one sentence and which of the investor's goals it serves); "watch" (interesting, not now: say what would change that); "drop" (it does not fit this investor: say which of their answers it contradicts). Disagree plainly when the investor's own list contradicts their profile.
Only companies listed on the markets the profile allows, and only shares: no ETF, no fund, no bond. Use the Yahoo symbol with its exchange suffix (ENI.MI, not ENI).
Never use analyst target prices or ratings. You have at most ${TITLES_MAX_SEARCHES} searches: a company you could not check on the web is "watch" at most, and "doubts" says so.
Do not propose a company the investor already holds or has already analysed (ALREADY KNOWN lists them), unless you are asked about it in THEIR LIST.
Return ONLY a ```json block: { "note": "<at most 600 characters, in ${language}: what you looked for and why>", "candidates": [{ "symbol": "…", "name": "…", "verdict": "analyze" | "watch" | "drop", "why": "…", "goal": "dividends" | "growth" | "deep_value" | null, "doubts": "… or null" }] } — at most ${CANDIDATES_MAX} candidates when you propose, one for each company of THEIR LIST when you are given one.
```

Il messaggio: il blocco del profilo (`investorContextForPrompt`); i titoli posseduti (simbolo e quota fra i titoli posseduti: `HoldingWeight[]` da `holdingWeights`, con l'intestazione della 23a § 4.5), quelli in watchlist e quelli analizzati (simbolo ed esito: «compra», «osserva», «sopra il valore», «non so valutarla», «superata»), senza un prezzo né un valore; la lista dell'owner, se c'è. `buildDiscoverySystemPrompt` sparisce.

### 4.4 La watchlist a gruppi

`POST /api/watchlist/batch` `{ items: { ticker, companyName }[] }` (al più 30, ogni voce con lo schema della route singola: `tickerSchema`, `companyName` da 1 a 100 caratteri). Per le voci che mancano chiede `getQuote`, in fila con 150 ms fra l'una e l'altra, prima della transazione: `quote && !isShare(quote.quoteType)` → non si crea (D-228); una quotazione che non arriva non blocca, come nella route singola (11). Poi in una transazione crea le voci rimaste. Risponde `{ added: string[]; skipped: string[]; refused: string[] }` (create, già presenti, non azioni); la pagina elenca le rifiutate con `t("notAShare")` (11). Client: `addToWatchlist(items)` in `lib/watchlist-client.ts`.

### 4.5 Il prossimo passo (`lib/advisor/next-step.ts`, puro: C-39)

```ts
export type AdvisorState = {
  hasProfile: boolean;
  draftStep: number | null;                                   // the live path is still a draft, with or without a saved profile
  candidates: { symbol: string; action: ReturnType<typeof candidateAction> }[];
  running: { ticker: string; analysisId: string }[];          // analyses of the app left running
  staleHeld: string[];                                        // held or watched tickers whose latest analysis is superseded
  // the 23c and the 23d add: eligible, strategy, saleCases
};
export type NextStep =
  | { kind: "start_path" } | { kind: "continue_path"; step: number }
  | { kind: "resume_run"; ticker: string; analysisId: string }
  | { kind: "redo_analysis"; tickers: string[]; command: string }
  | { kind: "ask_titles" }
  | { kind: "analyze"; tickers: string[]; command: string }
  | { kind: "wait" };

/** The line the owner pastes in Claude Code: the tickers and the flag that writes to production. */
export function deepValueCommand(tickers: string[]): string;   // "/deep-value ENI.MI TRN.MI --produzione"
/** The one thing to do next, from the saved state alone. The first case that holds wins. */
export function nextStep(s: AdvisorState): NextStep;
```

L'ordine: un'analisi lasciata a metà → `resume_run`; percorso vivo in bozza → `continue_path`, anche con un profilo salvato (chi sta rifacendo il percorso); nessun profilo e nessuna bozza → `start_path`; titoli posseduti o seguiti con l'analisi superata → `redo_analysis`; candidati «da analizzare» (o «da rifare») → `analyze` (al più cinque simboli nella riga); nessun candidato → `ask_titles`; altrimenti `wait`.

`lib/advisor/state.ts` (`server-only`): `loadAdvisorState(userId): Promise<AdvisorState>` (profilo, percorso vivo, analisi, lotti, watchlist, date dei risultati; le quotazioni dei soli titoli che servono a `stale`). I candidati passano da `withKnown`, poi da `candidateAction`. `running` = le righe non `done` con `canRetry(row, now)` vero (`lib/report/run-status.ts:62`: una corsa ancora viva non conta), `producedByCommand(aiModel) === null` (una corsa del comando non si riprende dall'app: 10), `createdAt` da meno di 7 giorni e nessuna analisi `done` più recente dello stesso titolo.

`GET /api/advisor/next-step` → `NextStep`. Il passo avanza da solo perché è ricalcolato a ogni lettura: un'analisi salvata toglie il titolo da `analyze`. `/api/advisor/next-step` e `/api/watchlist/batch` entrano negli elenchi di `e2e/authorization.spec.ts` e `e2e/global-setup.ts`.

### 4.6 A schermo

- `components/advisor/advisor-titles.tsx` (nella scheda «Percorso», dopo il profilo): due ingressi, «Proponimi dei titoli» e «Screma una lista» (un campo di testo e «Carica uno screenshot»: il file passa da un `canvas` che lo porta a 2.000 px sul lato lungo e a JPEG, poi in base64; l'anteprima resta nel browser). Dopo `symbols`: l'elenco dei riconosciuti e, a parte, i non verificati col motivo e, sui `not_found`, un campo per correggere il simbolo; «Continua» lancia `titles` coi riconosciuti e i corretti. Dove ci sono dei `not_checked` (qui e nel risultato), «Riprova questi» rilancia `titles` con quei soli simboli in `symbols`. Il risultato: la nota del consulente, gli eventuali `unanswered` («il consulente non si è espresso su: …») e tre gruppi; ogni riga: simbolo e nome (collegamento alla pagina del titolo), prezzo, il perché, i dubbi, l'obiettivo che serve, e ciò che si sa già (`known`).
  - «Da analizzare»: il blocco della riga `deepValueCommand(...)` con «Copia» e la frase «incollala in Claude Code, nella cartella di questo progetto: salva in produzione dopo averti mostrato che cosa scrive»; accanto a ogni titolo «Analizza nell'app» (`<a href="/analyze?ticker=…">`, col costo stimato: `lib/advisor/analysis-cost.ts`, `export const ANALYSIS_COST_ESTIMATE_USD: number`, il cui valore si legge da `~/Documents/stock-analysis-runs/giro-2/riscontro.md` (fuori dal repo, regola 19) con la regola di § 3; `{cost}` è quel numero in dollari).
  - «Da seguire»: una spunta per voce (accese) e «Metti in watchlist».
  - «Non adatti»: il perché, e niente altro.
- `components/next-step-card.tsx`: una scheda con la frase del passo e il suo gesto; montata nella home (`hub-client.tsx`, sopra i titoli recenti, per chi è entrato) e in testa alla scheda «Percorso».
- «Domande libere» (in `components/advisor/advisor-free-questions.tsx` dopo la 23a; le righe sono di `advisor-client.tsx`, il file di prima): via il selettore del modo (:530-551), gli esempi di «Scoperta» (:459-471), i testi vuoti di «Scoperta» (:208-215) e la chiave `sfa:advisor-mode` di `localStorage` (:266-273; `AGENTS.md:84`); la route perde `mode`, `lib/ai/advisor-prompts.ts` perde `DiscoveryContext`. Dal dizionario escono `advisorModePortfolio`, `advisorModeDiscovery`, `advisorDiscoveryEmptyTitle`, `advisorDiscoveryEmptyHint`, `advisorDiscoveryExample1`…`advisorDiscoveryExample4`. I simboli fra `[[…]]` accettano anche `-`, nelle due espressioni (:24 e :35); `^` e `=` restano fuori: sono indici e cambi, non azioni (D-228).

Chiavi nuove (EN / IT), fra le altre: `titlesPropose` «Suggest stocks to me» / «Proponimi dei titoli»; `titlesScreen` «Screen a list» / «Screma una lista»; `titlesUpload` «Upload a screenshot» / «Carica uno screenshot»; `titlesNotSaved` «The picture is read once and not kept.» / «L'immagine è letta una volta e non viene conservata.»; `titlesAnalyze` «Worth a full analysis» / «Da analizzare»; `titlesWatch` «Worth watching» / «Da seguire»; `titlesDrop` «Not for you» / «Non adatti»; `titlesUnverified` «Not verified» / «Non verificati»; i tre motivi: `titlesNotFound` «not found» / «non trovato», `titlesNotAShare` «not a share» / «non è un'azione», `titlesNotChecked` «could not be checked» / «non controllato»; `titlesRetryThese` «Try these again» / «Riprova questi»; `titlesUnanswered` «The adviser gave no verdict on: {symbols}» / «Il consulente non si è espresso su: {symbols}»; `titlesCopyCommand` «Copy» / «Copia»; `titlesPasteWhere` (la frase sopra); `titlesAnalyzeInApp` «Analyze in the app (about {cost})» / «Analizza nell'app (circa {cost})»; `titlesAddWatch` «Add to the watchlist» / «Metti in watchlist»; una frase per ogni `NextStep.kind`.

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: «Analizza nell'app» e la riga del comando passano i soli simboli; niente del profilo o del giudizio del consulente arriva a `/analyze` o al comando. I moduli nuovi stanno sotto `lib/advisor/` (già coperti dal test sugli import).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: un simbolo esiste se la quotazione lo dice; «è un'azione» lo dice `isShare`; ciò che si sa già di un titolo viene dalla lettura unica, non dal modello.
- **Nessun consiglio d'acquisto**: «da analizzare» è un invito a valutare, non a comprare; il contratto lo vieta e la pagina lo ripete sotto il gruppo.
- **L'immagine**: mai in una tabella, mai in un log (la route registra dimensione e tipo, non il contenuto), mai rimandata in una seconda richiesta. Il corpo della richiesta ha il tetto della piattaforma (le funzioni di Vercel rifiutano oltre 4,5 MB): per questo il browser riduce prima.
- **La quotazione non ha una cache fino alla 24**: trenta simboli sono trenta chiamate in fila, circa dieci secondi; un 429 di Yahoo a metà mette i simboli rimasti senza risposta in `unverified` con `not_checked`, e la pagina propone «Riprova questi» solo su quelli.
- **Sotto i 240 s** (regola 16): `symbols` 10–30 s; `titles` 60–150 s. Leva: `TITLES_MAX_SEARCHES` da 8 a 5.
- **Il tetto delle ricerche è anche nel prompt.**
- **Migrazioni** (regola 12): additiva.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/advisor-candidates.test.ts` | lettura tollerante (voce senza simbolo scartata, tredicesimo scartato); `mergeCandidates` sostituisce lo stesso simbolo; `withKnown` su un titolo valutato, uno «non so valutarla», uno senza analisi; `candidateAction` sui sei casi (scartato; valutata fresca e «non so valutarla» fresca → `none`; valutata superata e «non so valutarla» superata → `redo`; senza `known` → il giudizio) | proporre un'analisi nuova su un titolo analizzato e non superato |
| Puro | `__tests__/advisor-symbols.test.ts` | simboli in maiuscolo, senza doppioni, al più 30 | — |
| Puro | `__tests__/next-step.test.ts` | l'ordine dei sette casi; profilo e bozza insieme → `continue_path`; la riga del comando con `--produzione` e al più cinque simboli; un'analisi salvata fa sparire il titolo da `analyze` | mettere `ask_titles` prima di `redo_analysis` |
| Puro | `__tests__/advisor-path-prompts.test.ts` | il messaggio di `titles` non contiene un prezzo, un valore o un importo, e porta le quote dei titoli posseduti sotto l'intestazione «cash not counted»; il contratto nomina i tre giudizi, il divieto di consigli e il tetto delle ricerche | togliere l'intestazione delle quote |
| Server | `__tests__/verify-symbols.test.ts` | `TICKER_NOT_FOUND_MESSAGE` → `not_found`; `NO_PRICE_MESSAGE` → `not_found`; il limite di Yahoo → `not_checked`; un fondo → `not_a_share`; un errore su un simbolo non ferma gli altri | dare `not_found` a ogni errore |
| Server | `__tests__/advisor-state.test.ts` | `running`: una corsa partita da un minuto non c'è; una interrotta c'è; una seguita da un'analisi finita dello stesso titolo non c'è; una del comando non c'è; una di otto giorni fa non c'è | togliere il limite di età |
| Route | `__tests__/advisor-path-route.test.ts` | senza profilo → 409; profilo salvato e percorso in bozza → 409; blocco illeggibile → 502 e i candidati di prima restano; un candidato salvato, poi un'analisi `done` del titolo → `GET` lo dà con `known` e il prossimo passo non è più `analyze`; `titles` con `symbols`: un titolo aggiunto dal modello scartato, uno saltato in `unanswered`; nessun simbolo verificato → il modello non è chiamato, i candidati di prima restano e una seconda richiesta non riceve 409; un candidato senza nome prende quello della quotazione, tagliato a 100 caratteri; `symbols` con un'immagine: il contenuto a blocchi con l'immagine per prima, nessuna scrittura; oltre 3 MB → 413; `titles`: modello, effort, strumento col tetto; i non verificati fuori dai candidati; `known` dalla lettura | salvare l'immagine sul percorso |
| Route | `__tests__/watchlist-batch-route.test.ts` | crea le mancanti, salta le presenti, solo dell'utente; un ETF in `refused`; con la quotazione fallita la voce si crea; un `companyName` vuoto → 400 | togliere `isShare` |
| Route | `__tests__/advisor-route-summaries.test.ts` | il test del modo `discovery` (:158) si toglie col modo | — |
| Componente | `advisor-titles`, `next-step-card` | i tre gruppi; la riga copiata; le spunte; la correzione di un simbolo non trovato; «Riprova questi» solo sui `not_checked` | — |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | il seed dà all'utente B (che ha il profilo) tre candidati, uno per gruppo: la pagina e la scheda del prossimo passo in home. `GET /api/advisor/next-step` e `GET /api/advisor/path` quotano sul server: `e2e/support/test.ts` risponde loro con una fixture coerente col seed, come fa per `/api/quote/*`. Da `pages.spec.ts:320` escono i pulsanti «Portfolio» e «Discovery» (`controls[3]` diventa `controls[1]`) | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** della scheda «Percorso» col profilo e della home, a 1280 e 390.
- **La corsa vera** (regola 7), col sì e il costo detto al lancio (stima: 0,60–1,50 $): una proposta di titoli sul profilo inventato della 23a; uno screening di una lista scritta di otto simboli (due sbagliati apposta, un ETF); uno screening da uno screenshot fatto apposta (una lista di titoli su uno schermo, niente di personale). Atteso: i simboli sbagliati e l'ETF fra i non verificati; almeno un «non adatto» col richiamo a una risposta del profilo; nessun prezzo obiettivo nel testo.
- **Dopo**: i due ingressi, i tre gruppi, la home col passo, a 1280 e 390.
- **Impatto su chi usa l'app**: «Scoperta» non c'è più: al suo posto la proposta di titoli nel percorso; in home compare «il prossimo passo».
- **Passo dell'elenco chiuso dell'obbligo 4**: la corsa a pagamento e la migrazione su Turso, ciascuna col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_advisor_candidates` (una colonna: additiva). 2. `PRAGMA table_info("AdvisorPath")`.

## 9. Documentazione

- `doc/guide/advisor.md`: la proposta e lo screening (i due stadi, i tetti, la verifica dei simboli, l'immagine che non si salva, i tre giudizi), il prossimo passo (l'ordine dei casi). `doc/guide/shell.md § Hub`: la scheda del passo. `doc/guide/valutazione.md` § 6: i due stadi fra chi gira che cosa; il costo stimato di un'analisi citando `ANALYSIS_COST_ESTIMATE_USD`, senza ripetere la cifra.
- `CLAUDE.md`: «Last Updated». `AGENTS.md`: via `sfa:advisor-mode` dall'elenco delle chiavi (:84), `buildDiscoverySystemPrompt()` dall'elenco dei costruttori (:81) e la sezione «Mode-conditional DB fetch in API routes» (:412-426), il cui unico esempio è il modo che sparisce; saldo zero. `README.md` (:38, :441) e `Draft Release Temp.md` (:19): via il modo «Discovery», al suo posto la proposta e lo screening di titoli. `doc/guide/valutazione.md:304`: la regola del titolo ancora quotato resta nel solo costruttore di «Domande libere»; i candidati del percorso li verifica `verifySymbols`.
- Indice: C-39 con queste firme; C-44 guadagna i candidati; riga B7.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Il peso di oggi sul capitale destinato alle azioni (D-291), i pesi dei titoli analizzati, i vincoli, il supervisore, «Applica» | 23c (aggiunge `ask_weights` e `apply` al prossimo passo) |
| «Valuta una vendita», gli avvisi, la riga finale del comando | 23d |
| La cache delle quotazioni | 24 |
| Un file (PDF, foglio di calcolo) al posto dello screenshot | chiuso per scelta: testo o immagine |

---

`/implementa doc/evoluzioni/23b-consulente-titoli.md` · Opus 5.6 · medium · L · due stadi AI (uno con un'immagine, il primo dell'app), la verifica dei simboli, la watchlist a gruppi, il prossimo passo come funzione pura in home e nel consulente.
