# 23a — Il consulente al posto dell'Advisor: il percorso, il colloquio, il profilo, le «Domande libere»

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 15 unita (Opus 5.6, `buildWebSearchTools(maxUses)`, `ADAPTIVE_THINKING`), 19a unita (la riga del riepilogo con `stale`), 19c unita (il test sugli import), 21 unita (`lotValueEur`, `getEurRates`). **La usano**: 23b, 23c, 23d.
> **Il riferimento** è il «Consulente» di net-worth-tracker (cartella accanto, ramo `develop`, sola lettura): `doc/guide/consulente.md`, `components/allocation/consulente/`, `lib/utils/questionSet.ts`, `lib/utils/allocationAdvice{Draft,Interview}.ts`, `components/ui/question-card.tsx`.

L'Advisor di oggi è una chat: risponde a ciò che gli si chiede e ogni volta ricomincia da capo, senza sapere chi ha davanti. L'owner vuole un consulente che lo conosca (punto 1): che tipo di investitore è, a che cosa gli serve questo portafoglio, che cosa non vuole.

## 1. Il problema oggi

1. **Non esiste un profilo dell'investitore.** `User` porta solo le preferenze AI e della watchlist (`prisma/schema.prisma:13-40`); il contesto del modello sono posizioni, analisi, watchlist e date (`app/api/ai/advisor/route.ts:76-103`), mai chi è l'utente, il suo orizzonte, i suoi obiettivi.
2. **Due modi che non si parlano**: `portfolio` e `discovery` (`components/advisor-client.tsx:259`), il secondo senza nessun dato dell'utente (`route.ts:69-70`); il modo non è salvato con la sessione (`AdvisorSession`, `schema.prisma:277-290`).
3. **Quattro difetti della chat** (T-246): l'undicesimo scambio dà 400 (`messages: z.array(messageSchema).min(1).max(20)`, `route.ts:31`: venti messaggi sono dieci scambi); le note di sistema escono in inglese con l'interfaccia in italiano (il confronto è fra `"Italiano"` e `"Italian"`); un errore a metà risposta resta salvato come se fosse il testo dell'assistente; il pulsante per fermare non c'è (il campo è solo `disabled={isStreaming}`, `advisor-client.tsx:592`; l'`AbortController` esiste, :394-396, e nessun pulsante lo chiama). In più il client non legge mai l'errore del server (:413) e non controlla `res.ok` quando salva (:347-360, :376-392).
4. **Nel riferimento** il percorso a schermate e il colloquio vivono nel browser finché la corsa non parte (`allocation-advice-draft:<utente>` in `localStorage`): cambiare dispositivo li perde. Qui si salvano sul server (T-235).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| C1 | `/advisor` è il consulente, con due schede: «Percorso» e «Domande libere» (la chat di oggi). La voce di navigazione cambia nome | e2e; componente |
| C2 | Il percorso è una domanda per schermata, con «Indietro» sempre e un riepilogo a righe cliccabili; la bozza si salva sul server a ogni risposta e si riapre da un altro dispositivo nel punto in cui era | `__tests__/advisor-draft.test.ts`, route test, e2e |
| C3 | Dopo il riepilogo il consulente fa un colloquio: al più tre tornate, al più quattro domande per tornata, ciascuna col suo perché, con «Altro…» e «Preferisco non dire»; si può saltare | `__tests__/question-set.test.ts`, `__tests__/advisor-interview.test.ts` |
| C4 | Fra gli obiettivi dei titoli (dividendi, crescita, molto scontati: risposta multipla) il colloquio propone come dividere e dice quando due scelte si contraddicono | `__tests__/advisor-path-prompts.test.ts` (il contratto del prompt) |
| C5 | Il percorso finisce in un **profilo** salvato sull'account: le risposte, il colloquio, e un ritratto scritto dal consulente; rifare il percorso archivia il precedente col suo ritratto, che il consulente rilegge | route test; `__tests__/advisor-store.test.ts` |
| C6 | «Domande libere» riceve il profilo nel contesto; l'undicesimo scambio funziona, e il cinquantunesimo si salva; le note sono nella lingua dell'interfaccia; un errore non si salva come risposta e si vede; c'è «Ferma» | `__tests__/advisor-route-*.test.ts`, `__tests__/advisor-session-messages-route.test.ts`, componente |
| C7 | Niente del profilo entra in un prompt di Deep Value, lente o ricerca | `__tests__/position-blind-imports.test.ts` (19c) esteso |
| C8 | Ogni richiesta del percorso sta sotto i 240 s | la corsa vera, col sì |

## 3. Decisioni

- **Dell'owner**: D-254 (tutto il concetto del Consulente di net-worth-tracker; prende il posto dell'Advisor; la chat diventa «Domande libere»; «Scoperta» confluisce nella proposta di titoli), D-255 (con memoria: profilo salvato sull'account, mai nel repo), D-256 (l'obiettivo dei titoli a risposta multipla; poi orizzonte ed esclusioni), D-257 (contraddice), D-258 (percorso guidato più domande libere), **D-290** (i percorsi precedenti li rilegge solo il consulente).
- **Adottate, ribaltabili**: T-235 (bozza e colloquio sul server; un percorso vivo per account più l'archivio; l'autore è Opus 5.6 a `medium`), T-246 (i quattro difetti si correggono qui).
- **Adottate qui, ribaltabili** (T-270):
  - **Preso com'è dal riferimento**: il riduttore puro della bozza, il colloquio (forma delle domande, tetti, «Altro…», «Preferisco non dire», lettura tollerante), la scheda di una domanda, il cancello «si può chiedere un'altra tornata».
  - **Adattato**: le schermate (qui otto, sull'investire in singole azioni); dove vive la bozza (sul server); la fine del percorso (qui un profilo, non ancora una proposta: quella è della 23b e della 23c).
  - **Lasciato**: tutto ciò che riguarda classi di attivo, obiettivi con importo e data, ruoli degli strumenti, piano di accumulo.
  - **Il modo «Scoperta» sparisce da «Domande libere»**: resta fino alla 23b come pulsante dentro la scheda, poi diventa la proposta di titoli.
  - **Le sessioni di chat esistenti restano** e si leggono in «Domande libere».
  - **Il ritratto** è al più 250 parole, scritto dal modello a fine colloquio; l'owner lo legge e, se non si riconosce, rifà il percorso: le risposte restano scritte, il colloquio riparte da capo.
  - **Si rileggono al più sei percorsi precedenti**, solo quelli finiti: una bozza archiviata a metà non ha un ritratto e non conta.
  - **La tolleranza ha tre soglie scritte**: basso −15 %, medio −30 %, alto −50 % (`LOSS_TOLERANCE_PCT`), le stesse a schermo e nel messaggio al modello.
  - **Cinque risposte sono obbligatorie** per avviare il colloquio: ruolo, almeno un obiettivo, orizzonte, tolleranza, almeno un mercato. I tre limiti restano facoltativi (D-261).
  - **«Domande libere» continua a ricevere i lotti come oggi** (azioni e prezzo di carico: tenere o vendere si discute sul costo); negli stadi del percorso vanno solo simboli e pesi.
  - **Il peso che il colloquio riceve è la quota fra i titoli posseduti**, liquidità esclusa, e il messaggio lo dice. «Quanto pesa oggi» un titolo sul capitale destinato alle azioni (D-291) arriva con la 23c, che chiede quella cifra.
  - **La scheda che si apre senza parametro è «Percorso».**
  - **Una conversazione salvata tiene al più 1.000 messaggi** (oggi 100).

## 4. La soluzione

### 4.1 Lo schema

```prisma
model InvestorProfile {
  userId     String   @id
  answersJson String  // AdvisorAnswers
  interviewJson String? // Interview
  portraitMd String   // the adviser's own summary of the investor, at most 250 words
  pathId     String   // the path it came from
  updatedAt  DateTime @updatedAt
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model AdvisorPath {
  id            String    @id @default(cuid())
  userId        String
  status        String    @default("draft") // "draft" | "ready" | "archived"
  step          Int       @default(0)       // the screen the draft is on
  phase         String    @default("path")  // "path" | "interview": where the draft reopens
  answersJson   String
  interviewJson String?
  portraitMd    String?   // written with the profile; null on a path never finished
  stage         String?   // the last stage claimed
  stageStartedAt DateTime? // a request is running that stage while this is under 330 s old
  error         String?   // why the last stage failed; null when it did not
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  user          User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, status])
}
```

`User` guadagna le due relazioni inverse: `investorProfile InvestorProfile?` e `advisorPaths AdvisorPath[]`. `npx prisma migrate dev --name advisor_path`. `status` non dice se uno stadio gira o è fallito: «in corso» è `stageStartedAt` più recente di 330 s, «fallito» è `error` non nullo. Un solo percorso non archiviato per utente: lo tiene il codice, non un vincolo (§ 4.4). `wipeFixtureUsers` del seed cancella le due tabelle.

### 4.2 Le risposte e la bozza (`types/advisor.ts`, `lib/advisor/draft.ts`: puri)

```ts
export const ADVISOR_STEPS = ["ruolo", "obiettivi", "orizzonte", "tolleranza", "mercati", "esclusioni", "limiti", "riepilogo"] as const;
export type AdvisorStep = (typeof ADVISOR_STEPS)[number];
export const STOCK_GOALS = ["dividends", "growth", "deep_value"] as const;
export type StockGoal = (typeof STOCK_GOALS)[number];
/** The loss, in per cent of this stock portfolio, at which the investor stops. */
export const LOSS_TOLERANCE_PCT = { low: 15, medium: 30, high: 50 } as const;

export const advisorAnswersSchema = z.object({
  portfolioRole: z.enum(["satellite", "whole"]).nullable(),            // what this stock portfolio is: a satellite beside a core, or all the equity
  coreNote: z.string().trim().max(500),                                // how the core is made, in the owner's words
  goals: z.array(z.enum(STOCK_GOALS)).max(3),                          // multiple choice (D-256)
  horizonYears: z.number().int().min(1).max(40).nullable(),
  lossTolerance: z.enum(["low", "medium", "high"]).nullable(),         // on this stock portfolio as a whole
  markets: z.array(z.enum(["italy", "europe", "usa", "other"])).max(4),
  otherCurrencies: z.boolean(),                                        // stocks not quoted in euro are fine
  avoid: z.string().trim().max(500),                                   // sectors, companies, anything to leave out
  maxTitles: z.number().int().min(1).max(40).nullable(),               // null: "suggest it yourself" (D-261)
  maxWeightPerTitle: z.number().min(1).max(100).nullable(),
  maxWeightPerSector: z.number().min(1).max(100).nullable(),
  notes: z.string().trim().max(1000),
});
export type AdvisorAnswers = z.infer<typeof advisorAnswersSchema>;
/** What a stage needs before it runs: the five answers that cannot be missing. The three limits stay nullable (D-261). */
export const strictAnswersSchema = advisorAnswersSchema.extend({
  portfolioRole: z.enum(["satellite", "whole"]),
  goals: z.array(z.enum(STOCK_GOALS)).min(1).max(3),
  horizonYears: z.number().int().min(1).max(40),
  lossTolerance: z.enum(["low", "medium", "high"]),
  markets: z.array(z.enum(["italy", "europe", "usa", "other"])).min(1).max(4),
});

export type AdvisorDraft = { step: number; answers: AdvisorAnswers; phase: "path" | "interview"; interview?: Interview };
export type AdvisorDraftAction =
  | { type: "patch"; answers: Partial<AdvisorAnswers> } | { type: "next" } | { type: "back" }
  | { type: "goto"; step: number } | { type: "phase"; phase: AdvisorDraft["phase"] }
  | { type: "interview"; action: InterviewAction } | { type: "reset" };
export function advisorDraftReducer(draft: AdvisorDraft, action: AdvisorDraftAction): AdvisorDraft;
/** Why the screen cannot be left yet, as a dictionary key; null when it can. It stops on the five answers of strictAnswersSchema. */
export function describeStepBlock(draft: AdvisorDraft): keyof Translations | null;
export function initialAnswers(previous: AdvisorAnswers | null): AdvisorAnswers;
```

Le schermate usano lo **stesso schema** della route per i limiti dei campi (`maxLength` dai suoi tetti): nel riferimento non lo fanno, e una nota troppo lunga passa tutte le schermate per fermarsi alla corsa.

### 4.3 Il colloquio (`lib/question-set.ts`, `lib/advisor/interview.ts`: puri; `components/question-card.tsx`)

Portati dal riferimento coi loro tetti: `QUESTION_MAX_PER_ROUND = 4`, opzioni da 2 a 4, `ADVISOR_INTERVIEW_MAX_ROUNDS = 3`; `questionSchema = { id, kind: "single" | "multiple", text ≤ 240, why ≤ 240, options, allowOther }`; `QuestionAnswerValue = string | string[] | { other: string } | "__decline__"`; `parseQuestionsLenient` (toglie opzioni riservate o doppie, scarta le domande non valide o oltre la quarta); `interviewRoundSchema = { note ≤ 600, satisfied, questions }`; `Interview = { rounds, skipped }`; `interviewReducer` (`roundReceived`, `answer` solo sull'ultima tornata, `skip`, `reset`); `canRequestRound(interview)`.

Tre funzioni cambiano rispetto al riferimento, che ha frasi italiane fisse mentre qui l'interfaccia è in due lingue e i prompt sono in inglese:

- `describeInterviewBlock(interview): { key: keyof Translations; question: string } | null`: la chiave della frase e il testo della prima domanda senza risposta, non la frase.
- `formatInterviewForPrompt(interview)`: `- {question} (why: {why}) → {answer | "no answer" | "declined"}`, e una risposta libera come `Other: {text}`.
- `parseInterviewRound(text): { round: { note: string; satisfied: boolean; questions: Question[] } | null; refused: string[] }` (`lib/advisor/interview.ts`): legge l'ultimo blocco ` ```json ` con `lastJsonFence` (`lib/report/parse-deep-value-json.ts:590`), poi come il riferimento (`allocationAdviceProposal.ts:122`): `round` è `null` se il blocco manca o non è JSON, se `note` è vuota o se `satisfied` non è un booleano; una nota oltre 600 caratteri si taglia; `allowOther` diventa vero su ogni domanda tenuta; `refused` dice, per il log, che cosa è stato scartato.

`<QuestionCard question index total answer onAnswer />`: «Altro…» prima di «Preferisco non dire», nessun pulsante suo; le due etichette vengono dal dizionario.

### 4.4 Lo store e le route (`lib/advisor/store.ts`, `server-only`)

```ts
export async function livePath(userId: string): Promise<AdvisorPathRow | null>;                 // the newest one not archived
export async function saveDraft(userId: string, draft: AdvisorDraft): Promise<AdvisorPathRow | "busy" | "not_draft">; // creates the live path or updates it
export async function claimPathStage(userId: string, pathId: string, stage: string, now?: Date): Promise<boolean>; // false: a request is already running it
export async function finishPathStage(userId: string, pathId: string, patch: Partial<AdvisorPathRow>): Promise<boolean>;
export async function failPathStage(userId: string, pathId: string, message: string): Promise<void>;
export async function startNewPath(userId: string): Promise<AdvisorPathRow>;                    // archives the live one, starts from the saved profile's answers
export async function previousPaths(userId: string, limit?: number): Promise<AdvisorPathRow[]>; // archived with a portrait, newest first, at most 6
export async function readProfile(userId: string): Promise<InvestorProfileRow | null>;
export async function saveProfile(userId: string, pathId: string, p: { answers: AdvisorAnswers; interview: Interview | null; portraitMd: string }): Promise<void>;
```

`claimPathStage` è un `updateMany` che scrive `stage` e `stageStartedAt` solo dove `stageStartedAt` è vuoto o più vecchio di 330 s (lo stesso tempo di `RUN_RETRY_AFTER_MS`), e azzera `error`; `finishPathStage` azzera `stageStartedAt`; `failPathStage` scrive `error` e azzera `stageStartedAt`. Nessuna delle tre tocca `status`.

`livePath` ordina per `createdAt desc`. `saveDraft` rilegge il percorso vivo e, se manca, lo crea nella stessa transazione. `startNewPath` archivia con un `updateMany` tutti i percorsi non archiviati, poi crea quello nuovo. `saveProfile` è una transazione sola: l'upsert di `InvestorProfile`, `AdvisorPath.portraitMd`, `status: "ready"` e `stageStartedAt` azzerato.

- `GET /api/advisor/path` → `{ path, profile }`; `POST /api/advisor/path/new` → `startNewPath`.
- `PUT /api/advisor/path` `{ draft }` → `saveDraft`. Le risposte passano da `advisorAnswersSchema` (tollerante: campi vuoti ammessi). 409 se uno stadio è in corso (`"busy"`) o se il percorso vivo non è una bozza (`"not_draft"`). Del colloquio il server prende solo `skipped` e le risposte all'ultima tornata salvata, e queste solo se il numero di tornate mandate è quello salvato: le tornate le scrive solo lo stadio `interview`.
- `POST /api/ai/advisor/path` (`maxDuration = 300`) `{ stage: "interview" | "profile", language }`: legge il percorso vivo (409 se non è una bozza); valida le risposte con `strictAnswersSchema` (400 col campo); `claimPathStage` (409 se occupato).
  - `interview`: rifiuta una quarta tornata o un colloquio saltato prima di chiamare il modello; `buildInterviewPrompt`; Opus 5.6 a `medium`, senza strumenti, `max_tokens` 16000, uscita in un blocco ` ```json ` letto da `parseInterviewRound`; salva la tornata in `interviewJson`; risponde la tornata.
  - `profile`: `buildProfilePrompt`; stessa configurazione; il testo è il ritratto (tagliato a 250 parole); `saveProfile`.
  - Un blocco illeggibile, un ritratto vuoto, un `refusal` o un `max_tokens` → `failPathStage` con una frase e 502; un errore dell'API → `failPathStage` e lo stato di `routeErrorStatus`. La tornata fallita non si salva e non conta fra le tre; la pagina mostra `error` e «Riprova».
- Tutte le route nuove negli elenchi di `e2e/authorization.spec.ts` e `e2e/global-setup.ts`.

### 4.5 I prompt (`lib/ai/advisor-path-prompts.ts`, puro)

`buildInterviewPrompt({ answers, interview, previous, holdings, language, currentDate })` e `buildProfilePrompt({ answers, interview, previous, language })`. Il contratto del colloquio (sistema), sul modello di `INTERVIEW_CONTRACT` del riferimento:

```
You are the adviser of a private investor who picks single stocks. In this step you do not propose or advise: you ask.
Ask ONLY what the answers leave in doubt and that would change which stocks suit this investor or how much of each. At most ${QUESTION_MAX_PER_ROUND} questions, each with 2 to 4 options and a "why": the answer or the figure that made you ask, quoted.
The investor chose the goals of their single stocks among dividends, growth and deeply discounted, and may have chosen more than one. When more than one is chosen, ask how to split the portfolio among them and propose a split in the options; when two answers contradict each other (a short horizon with deeply discounted stocks, a low tolerance for losses with growth, dividends with no patience for cyclical payers), say so in the note and ask which one gives way.
Then ask, if not already answered: the horizon in years, what to leave out.
If there are EARLIER PATHS, a change the answers do not explain is a question.
You never ask for an amount of money, an account, a broker or anything that identifies the person.
Set "satisfied" to true when nothing that matters is left in doubt: then "questions" is empty.
Return ONE JSON object with three fields, in this order: "note" (at most 600 characters, in ${language}: what you understood and what you still doubt), "satisfied", "questions".
```

Il messaggio: le risposte in chiaro; i titoli posseduti (`holdings`) come elenco di simboli con la loro quota percentuale sul valore dei titoli posseduti, sotto l'intestazione «share of the titles held today, cash not counted» (mai importi, mai costi); i ritratti dei percorsi precedenti (al più sei); le tornate già fatte con `formatInterviewForPrompt`; il numero della tornata. Il prompt del profilo chiede il ritratto: che tipo di investitore è, che cosa ne segue per la scelta dei titoli (che cosa cercare, che cosa evitare), dove le sue risposte si contraddicono e quale ha prevalso; niente consigli su titoli.

`lib/advisor/holdings.ts` (puro): `type HoldingWeight = { ticker: string; weightPct: number | null }`, `holdingWeights(openLots: ({ ticker: string } & Parameters<typeof lotValueEur>[0])[], quotes: Map<string, { price: number; currency: string | null }>, rates: Record<string, number>): HoldingWeight[]`. Il valore di un titolo è la somma di `lotValueEur` (21) dei suoi lotti aperti; il peso è `portfolioWeightPct(valueEur: number | null, heldTotalEur: number): number | null`, esportata dallo stesso file: quel valore sul totale dei titoli che ne hanno uno, `null` senza valore o con un totale non positivo. Se la quotazione manca, o la sua valuta è presunta (`currencyAssumed`, 21: la route passa `currency: null`), o un lotto del titolo non ha un valore (valuta diversa, cambio assente), il peso è `null` e il messaggio dice `weight unknown`. La route legge i lotti aperti dell'utente, le quotazioni (`Promise.allSettled` di `getQuote`, come la chat: `app/api/ai/advisor/route.ts:131`) e i cambi: `rates` è `{ EUR: 1, ...(await getEurRates(currencies, "latest"))?.rates }`.

`lib/advisor/context.ts` (puro): `investorContextForPrompt(profile: InvestorProfileRow | null): string` (il blocco «INVESTOR PROFILE»: le risposte, con la tolleranza in cifre da `LOSS_TOLERANCE_PCT`, «stops at −15%»; il colloquio, il ritratto; «No profile yet: the investor has not done the path» senza). Lo importano solo i moduli del consulente.

### 4.6 A schermo (`components/advisor/`)

- `advisor-shell.tsx`: le due schede (`?scheda=percorso|domande`; senza parametro la scheda è `percorso`), il titolo «Consulente». `nav-bar.tsx:31`: la chiave `navAdvisor` resta, il testo diventa «Consulente» / «Adviser»; `PageHeader` con testi nuovi. Il nome vecchio sparisce anche da: `metadata.title` di `app/advisor/page.tsx:6` («Adviser – Stock Analysis»); `hubPrimaryCta` («Start with the Adviser →» / «Inizia dal consulente →»); `hubStepDiscoverDesc` («Ask the adviser for value ideas that fit your criteria.» / «Chiedi al consulente idee value su misura per i tuoi criteri.»); la frase fissa di `components/ai-preferences-modal.tsx:46-47` («the Adviser and the earnings lookup»).
- `advisor-wizard.tsx`: una schermata per passo (`ADVISOR_STEPS`), «Indietro» e «Avanti» (fermo con la frase della chiave di `describeStepBlock`), il riepilogo con una riga per risposta che riporta a quella schermata. Ogni cambio chiama `PUT /api/advisor/path` (con un ritardo di 500 ms). Prima di ogni `POST` (tornata, profilo) il client annulla il ritardo, manda il `PUT` pendente e lo attende; se fallisce, il `POST` non parte e la pagina mostra l'errore. Sulla schermata `tolleranza`, accanto a ciascuna scelta, che cosa vuol dire in percentuale (`LOSS_TOLERANCE_PCT`: «basso: su questo portafoglio di azioni mi fermo a −15 %»), e in euro quando il portafoglio ha un valore (letto da `/api/portfolio/snapshots`, mai inviato al modello).
- `advisor-interview.tsx`: la nota del consulente, le `QuestionCard` della tornata, «Continua» (fermo con la frase di `describeInterviewBlock`; chiede la tornata seguente se `canRequestRound`, altrimenti il profilo), «Salta le domande».
- `advisor-profile.tsx`: il ritratto, le risposte in sintesi, «Rifai il percorso» (con conferma: archivia questo) e, dalla 23b, il passo seguente.
- `advisor-free-questions.tsx`: `advisor-client.tsx` spostato qui, con:
  - lo schema dei messaggi senza il tetto di 20: la route manda al modello al più gli ultimi 30 messaggi, togliendo in testa quelli `assistant` finché il primo è `user`, e lo dice in una nota di sistema quando taglia. In `app/api/advisor/sessions/[id]/messages/route.ts`, che riceve l'intera conversazione, il tetto passa da 100 a 1.000;
  - `language` confrontata con `APP_TO_AI_LANGUAGE`;
  - **l'errore a flusso aperto**: oggi è testo in una risposta 200 (`route.ts:254-258`). La route chiude un flusso fallito con la riga finale `\n\u001eADVISOR_ERROR:<messaggio>`; `lib/advisor/stream-error.ts` (puro) tiene la costante `ADVISOR_ERROR_MARK` e `splitAdvisorError(text): { text: string; error: string | null }`. Il client la cerca sul testo accumulato, non sul singolo pezzo. Con un errore (del flusso, o una risposta non `ok`, di cui legge `error`) toglie la bolla dell'assistente, mostra il messaggio e salva la sola domanda;
  - **«Ferma»** mentre arriva la risposta chiama `abort`: senza testo arrivato la bolla si toglie e si salva la sola domanda; con del testo si salvano la domanda e la parte arrivata. Nessun messaggio vuoto resta nella conversazione;
  - **la nota di una domanda senza risposta** si ricava a schermo, senza una colonna: sotto un messaggio `user` che non ha un `assistant` subito dopo, e nessuna risposta in arrivo, `advisorAnswerFailed` se l'errore è di questa sessione aperta, altrimenti `advisorNoAnswer` (dopo «Ferma» e alla riapertura);
  - `res.ok` controllato su ogni scrittura; i testi inglesi fissi (:157, :179, :224, :640) passano dal dizionario.
- `app/api/ai/advisor/route.ts`: il sistema guadagna `investorContextForPrompt(profile)` in testa al blocco dei dati; il modo `discovery` resta fino alla 23b.

Chiavi nuove: i titoli delle otto schermate e le loro opzioni; `advisorTabPath` «Path» / «Percorso»; `advisorTabQuestions` «Free questions» / «Domande libere»; `advisorBack`, `advisorNext`; `advisorSkipQuestions` «Skip the questions» / «Salta le domande»; `advisorAsks` «The adviser asks · {i} of {n}» / «Il consulente chiede · {i} di {n}»; `advisorOther` «Other…» / «Altro…»; `advisorDecline` «I'd rather not say» / «Preferisco non dire»; `advisorPortraitTitle` «How I see you as an investor» / «Come ti vedo come investitore»; `advisorRedoPath` «Redo the path» / «Rifai il percorso»; `advisorStop` «Stop» / «Ferma»; `advisorAnswerFailed` «The answer stopped with an error.» / «La risposta si è interrotta per un errore.»; `advisorNoAnswer` «No answer.» / «Nessuna risposta.»; le cinque frasi di `describeStepBlock`: `advisorBlockRole` «Choose what this portfolio is.» / «Scegli che cos'è questo portafoglio.», `advisorBlockGoals` «Choose at least one goal.» / «Scegli almeno un obiettivo.», `advisorBlockHorizon` «Write the horizon in years.» / «Scrivi l'orizzonte in anni.», `advisorBlockTolerance` «Choose how much loss you can bear.» / «Scegli quanta perdita sopporti.», `advisorBlockMarkets` «Choose at least one market.» / «Scegli almeno un mercato.»; `advisorBlockQuestion` «Answer “{question}”, or choose “I'd rather not say”.» / «Rispondi a «{question}», o scegli «Preferisco non dire».».

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: il consulente è uno dei due soli posti che conoscono l'investitore. `lib/advisor/**` e `lib/ai/advisor-path-prompts.ts` non sono importati da `lib/ai/deep-value-requests.ts`, `lens-requests.ts`, `research-prompt.ts`, `deep-value-phases.ts`: il test sugli import (19c) lo prova. Negli stadi del percorso vanno i simboli posseduti e i pesi, mai importi né costi; «Domande libere» continua a ricevere i lotti come oggi (`formatPosition` in `lib/ai/advisor-prompts.ts`, `holdingPart` in `lib/stocks/ticker-summary.ts`).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: la forma e i tetti del colloquio li impone il codice (`parseQuestionsLenient`); il modello non decide quante tornate fare oltre la terza.
- **Nessun dato dell'owner nel repo**: fixture e seed usano risposte inventate.
- **Sui 5.6 lo strumento forzato è un 400**: le domande escono in un blocco JSON letto con tolleranza, non da uno strumento.
- **Sotto i 240 s** (regola 16): tornata attesa 20–40 s, profilo 30–60 s. Leva: l'effort da `medium` a `low` sul colloquio.
- **Una richiesta alla volta per percorso**: `claimPathStage`; la seconda riceve 409 e la pagina dice che sta girando. Anche il `PUT` della bozza riceve 409 in quel tempo: un salvataggio in ritardo non deve cancellare la tornata appena pagata.
- **Il servizio esterno, che cosa provare per primo**: niente di nuovo (Opus 5.6 è provato dalla 15).
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/advisor-draft.test.ts` | `next` e `back` sulle otto schermate; `goto` dal riepilogo; `describeStepBlock` ferma, con la sua chiave, senza ruolo, obiettivi, orizzonte, tolleranza, mercati, e lascia passare i tre limiti vuoti; `strictAnswersSchema` rifiuta gli stessi cinque; `patch` non perde gli altri campi | togliere `markets` da uno dei due |
| Puro | `__tests__/question-set.test.ts`, `advisor-interview.test.ts` | i tetti; opzioni riservate tolte; quinta domanda scartata; `canRequestRound` falso alla terza tornata, con `satisfied`, con colloquio saltato; `answer` solo sull'ultima tornata; `parseInterviewRound` su un blocco buono, assente, malformato, senza `note`; `formatInterviewForPrompt` in inglese («why», «no answer», «declined») | permettere una quarta tornata |
| Puro | `__tests__/advisor-path-prompts.test.ts` | il messaggio porta risposte, simboli e pesi, con l'intestazione «cash not counted»; non contiene importi, costi né parole dei lotti; il contratto nomina i tre obiettivi, la divisione e le contraddizioni; la tolleranza in cifre | passare i lotti interi |
| Puro | `__tests__/advisor-holdings.test.ts` | due lotti dello stesso titolo sommati; due valute; senza quotazione, senza cambio o con la valuta della quotazione nulla → `null`, e gli altri pesi fanno cento | contare come zero un titolo senza valore |
| Server | `__tests__/advisor-store.test.ts` | un solo percorso vivo; `startNewPath` archivia ogni percorso non archiviato; `claimPathStage` rifiuta entro 330 s e azzera `error`; `failPathStage` non tocca `status`; ogni query porta `userId`; al più sei precedenti; due percorsi finiti e uno abbandonato → due ritratti | leggere il ritratto da `InvestorProfile` |
| Route | `__tests__/advisor-path-route.test.ts` | 401; bozza salvata e riletta, `phase` compresa; `PUT` a stadio in corso → 409; `PUT` su un percorso `ready` → 409; un `PUT` con le tornate cambiate non tocca quelle salvate; risposte non valide → 400 col campo; quarta tornata → 400 senza chiamare il modello; 409 a stadio occupato; blocco illeggibile, `refusal` e `max_tokens` → 502, `error` scritto, tornata non contata; modello, effort e assenza di strumenti nel secondo argomento del ciclo; un titolo posseduto la cui quotazione ha `currencyAssumed` esce come `weight unknown` nel messaggio al modello; il profilo salvato | scrivere `interviewJson` dal corpo del `PUT`; passare la valuta della quotazione senza guardare `currencyAssumed` |
| Route | `__tests__/advisor-route-positions.test.ts`, `advisor-route-summaries.test.ts` | ventuno e trentuno messaggi accettati; con trentuno, nel secondo argomento del ciclo `messages[0].role` è `user` e i messaggi sono 29; il ciclo lancia → il corpo finisce con `ADVISOR_ERROR_MARK` e il messaggio; il profilo nel sistema; la lingua italiana | il tetto di 20; il solo `slice(-30)` |
| Route | `__tests__/advisor-session-messages-route.test.ts` | 102 messaggi → 204; 1.001 → 400 | il tetto di 100 |
| Componente | `advisor-wizard`, `advisor-interview`, `advisor-free-questions` | il salvataggio a ogni risposta; rispondere e premere subito «Continua»: il `PUT` finisce prima del `POST`, e se fallisce il `POST` non parte; «Ferma» chiama `abort`; fermare a testo vuoto e mandare un'altra domanda: nessun messaggio vuoto nel corpo; l'errore del server a schermo, anche col marcatore spezzato fra due pezzi; dopo un errore si salva la sola domanda, e alla riapertura sotto c'è `advisorNoAnswer` | — |
| Struttura | `__tests__/position-blind-imports.test.ts` | i moduli del consulente fuori dai builder della valutazione | — |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | il seed dà all'utente A una bozza al passo 3 e all'utente B un profilo: la pagina riapre la bozza lì; le due schede; l'utente A non vede il profilo di B. I tre test che oggi aprono la chat su `/advisor` (`pages.spec.ts:318` e `:1016`, `visual.spec.ts:40`) passano a `/advisor?scheda=domande`; `visual.spec.ts` guadagna una voce `advisor-path` su `/advisor`, pronta col titolo della schermata della bozza | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** di `/advisor` (vuoto, con una sessione, il drawer a 390), a 1280 e 390.
- **La corsa vera** (regola 7), col sì e il costo detto al lancio (stima: 0,30–0,80 $): un percorso intero con risposte inventate, due tornate, il profilo. Si misurano durata e costo di ogni richiesta. Atteso: domande pertinenti alle risposte, ciascuna col suo perché; con due obiettivi scelti, una domanda sulla divisione; con orizzonte breve e «molto scontati», la contraddizione detta.
- **Dopo**: ogni schermata, il colloquio, il profilo, «Domande libere» (con «Ferma»), a 1280 e 390.
- **Impatto su chi usa l'app**: la voce «AI Advisor» diventa «Consulente»; la chat è nella seconda scheda, con le conversazioni di prima.
- **Passo dell'elenco chiuso dell'obbligo 4**: la corsa a pagamento e la migrazione su Turso, ciascuna col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_advisor_path` (due tabelle: additiva).
2. Rilettura: `PRAGMA table_info("AdvisorPath")`, `PRAGMA table_info("InvestorProfile")`.

## 9. Documentazione

- `doc/guide/advisor.md`: riscritta sul consulente (le schede, il percorso, la bozza sul server, il colloquio, il profilo, che cosa va al modello e che cosa no, i quattro difetti chiusi); per ogni pezzo del riferimento: preso, adattato, lasciato.
- `doc/guide/valutazione.md` § 2.6: il consulente come posto dichiarato che conosce l'investitore.
- `CLAUDE.md`: la riga «AI Portfolio Advisor» di «Current Features» diventa «Adviser»; i due modelli in «Architecture»; «Last Updated». `AGENTS.md`: `lib/advisor/`, `components/advisor/` sulle righe dei loro gruppi; la chiave `sfa:advisor-mode` resta fino alla 23b; saldo zero. `README.md`, `Draft Release Temp.md`.
- Indice: C-44 nasce qui; riga B6.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| La proposta di titoli, lo screening di una lista o di uno screenshot, il «prossimo passo» | 23b |
| Il capitale destinato alle azioni e il peso di oggi su quel capitale (D-291), i pesi, i vincoli suggeriti, il supervisore, «Applica», il report sfogliabile | 23c |
| I casi di vendita, gli avvisi, il seguito | 23d |
| Una pagina che elenca i percorsi precedenti | chiuso per scelta (D-290) |

---

`/implementa doc/evoluzioni/23a-consulente-profilo.md` · Fable 5.2 · medium · L · decide la forma del consulente in questo repo (schermate, bozza sul server, colloquio, profilo) portando un concetto da un altro progetto, e riscrive la pagina dell'Advisor.
