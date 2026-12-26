# 23a — Il consulente al posto dell'Advisor: il percorso, il colloquio, il profilo, le «Domande libere»

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 25 rilievi, 1 decisione.
> **Dipende da**: 15 unita (Opus 5.6, `buildWebSearchTools(maxUses)`, `ADAPTIVE_THINKING`), 13a unita (`QuoteResponse.currencyAssumed`), 19a unita (la riga del riepilogo con `stale`), 19c unita (il test sugli import), 21 unita (`lotValueEur`, `getEurRates`, `quotedCurrency`). **La usano**: 23b, 23c, 23d.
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
| C2 | Il percorso è una domanda per schermata, con «Indietro» sempre e un riepilogo a righe cliccabili; la bozza si salva sul server a ogni risposta e si riapre da un altro dispositivo nel punto in cui era, anche mentre uno stadio gira. «Indietro» c'è anche nel colloquio: tornarci senza aver cambiato niente ritrova le domande e le risposte date; cambiare una risposta del percorso a colloquio iniziato lo fa ripartire da capo, dopo una conferma | `__tests__/advisor-draft.test.ts`, route test, componente, e2e |
| C3 | Dopo il riepilogo il consulente fa un colloquio: al più tre tornate, al più quattro domande per tornata, ciascuna col suo perché, con «Altro…» e «Preferisco non dire»; si può saltare | `__tests__/question-set.test.ts`, `__tests__/advisor-interview.test.ts` |
| C4 | Fra gli obiettivi dei titoli (dividendi, crescita, molto scontati: risposta multipla) il colloquio propone come dividere e dice quando due scelte si contraddicono | `__tests__/advisor-path-prompts.test.ts` (il contratto del prompt) |
| C5 | Il percorso finisce in un **profilo** salvato sull'account: le risposte, il colloquio, e un ritratto scritto dal consulente; rifare il percorso archivia il precedente col suo ritratto, che il consulente rilegge | route test; `__tests__/advisor-store.test.ts` |
| C6 | «Domande libere», nel modo «Portfolio», riceve il profilo nel contesto; l'undicesimo scambio funziona, e il cinquantunesimo si salva; le note sono nella lingua dell'interfaccia; un errore non si salva come risposta e si vede, con una frase scritta e mai il messaggio grezzo dell'SDK; «Ferma» interrompe anche la richiesta al modello | `__tests__/advisor-route-*.test.ts`, `__tests__/advisor-session-messages-route.test.ts`, componente |
| C7 | Niente del profilo entra in un prompt di Deep Value, lente o ricerca | `__tests__/position-blind-imports.test.ts` (19c) esteso |
| C8 | Ogni richiesta del percorso sta sotto i 240 s | la corsa vera, col sì |

## 3. Decisioni

- **Dell'owner**: D-254 (tutto il concetto del Consulente di net-worth-tracker; prende il posto dell'Advisor; la chat diventa «Domande libere»; «Scoperta» confluisce nella proposta di titoli), D-255 (con memoria: profilo salvato sull'account, mai nel repo), D-256 (l'obiettivo dei titoli a risposta multipla; poi orizzonte ed esclusioni), D-257 (contraddice), D-258 (percorso guidato più domande libere), **D-290** (i percorsi precedenti li rilegge solo il consulente), **D-308** (2026-12-26: cambiare una risposta del percorso quando ci sono già tornate di colloquio fa ripartire il colloquio da capo, dopo una conferma; tornare al colloquio senza aver cambiato niente ritrova le tornate. Precisa T-270: nel riferimento le tornate restano).
- **Adottate, ribaltabili**: T-235 (bozza e colloquio sul server; un percorso vivo per account più l'archivio; l'autore è Opus 5.6 a `medium`), T-246 (i quattro difetti si correggono qui).
- **Adottate qui, ribaltabili** (T-270):
  - **Preso com'è dal riferimento**: il riduttore puro della bozza (salvo `patch`, che con una risposta cambiata azzera il colloquio: D-308), il colloquio (forma delle domande, tetti, «Altro…», «Preferisco non dire», lettura tollerante), la scheda di una domanda, il cancello «si può chiedere un'altra tornata».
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
  - **La risposta sui titoli non quotati in euro può mancare** (2026-12-26, precisa T-270): `otherCurrencies` parte da `null`, cioè «non detto», sta nella schermata `mercati`, non blocca «Avanti», e così la legge il modello.
  - **Il server azzera le tornate solo se la pagina ha avuto la conferma** (2026-12-26): il `PUT` lo dice con `restartInterview: true`. Una pagina rimasta aperta su un altro dispositivo, che non sa delle tornate, riceve 409 e rilegge il percorso: non cancella domande già pagate senza averlo chiesto.
  - **Una risposta è cambiata quando cambia il suo valore letto dallo schema** (2026-12-26): uno spazio in coda a una nota, o gli stessi obiettivi scelti in un altro ordine, non fanno ripartire il colloquio (`sameAnswers`).
  - **Una risposta cambiata, confermata e rimessa com'era prima del salvataggio ritrova le tornate** (2026-12-26): il server le ha ancora, e la pagina le rilegge invece di pagarne un'altra (§ 4.6).
  - **La nota di taglio di «Domande libere» dice quanti messaggi il modello ha letto davvero** (2026-12-26), non il tetto di 30.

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
  error         String?   // why the last stage failed; null when it did not, or when the request was cut off
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  user          User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, status])
}
```

`User` guadagna le due relazioni inverse: `investorProfile InvestorProfile?` e `advisorPaths AdvisorPath[]`. `DATABASE_URL="file:./dev.db" npx prisma migrate dev --name advisor_path`. `status` non dice se uno stadio gira o è fallito: «in corso» è `stageStartedAt` più recente di 330 s, «fallito» è `error` non nullo. Uno stadio con `stageStartedAt` non nullo e più vecchio di 330 s vale fallito (la funzione è stata tagliata: chi finisce o fallisce azzera `stageStartedAt`): la pagina dice «La richiesta si è interrotta» (`stageInterrupted`) con «Riprova» e non riparte da sola. Un solo percorso non archiviato per utente: lo tiene il codice, non un vincolo (§ 4.4). `wipeFixtureUsers` del seed cancella le due tabelle.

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
  otherCurrencies: z.boolean().nullable(),                             // stocks not quoted in euro are fine; null: not said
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
export type NumberField = "horizonYears" | "maxTitles" | "maxWeightPerTitle" | "maxWeightPerSector";
/** Why a typed number cannot be saved, as a dictionary key; null when advisorAnswersSchema.shape[field] accepts it. */
export function describeNumberBlock(field: NumberField, value: number | null): keyof Translations | null;
export function initialAnswers(previous: AdvisorAnswers | null): AdvisorAnswers;
/** The saved answers, read with advisorAnswersSchema; null when the text cannot be read. */
export function readAnswers(json: string): AdvisorAnswers | null;
/** Do two sets of answers say the same thing? Compared field by field after advisorAnswersSchema (texts trimmed); goals and markets as sets. */
export function sameAnswers(a: AdvisorAnswers, b: AdvisorAnswers): boolean;
```

**Il colloquio e le risposte cambiate** (D-308). `patch` scrive le risposte; se quelle nuove sono diverse dalle vecchie (`sameAnswers` falso) toglie `interview` dalla bozza e porta `phase` a `path`; se sono uguali il colloquio non si tocca. `next`, `back`, `goto` e `phase: "path"` non toccano mai `interview`; `phase: "interview"` tiene le tornate e riporta `skipped` a falso. Nessun pulsante azzera il colloquio da solo: riparte da una risposta cambiata o da «Rifai il percorso». La conferma la chiede la pagina, prima di mandare il `patch` al riduttore (§ 4.6).

Schermate e campi: `ruolo` → `portfolioRole`, `coreNote`; `obiettivi` → `goals`; `orizzonte` → `horizonYears`; `tolleranza` → `lossTolerance`; `mercati` → `markets`, `otherCurrencies`; `esclusioni` → `avoid`; `limiti` → `maxTitles`, `maxWeightPerTitle`, `maxWeightPerSector`, `notes`. `otherCurrencies` a `null` vuol dire «non detto», e così lo scrive il messaggio al modello. `initialAnswers(null)`: ogni campo nullable `null`, testi ed elenchi vuoti; `initialAnswers(previous)`: le risposte di allora.

Le schermate usano lo **stesso schema** della route per i limiti dei campi (`maxLength` dai suoi tetti): nel riferimento non lo fanno, e una nota troppo lunga passa tutte le schermate per fermarsi alla corsa.

I campi numerici prendono `min` e `max` dallo schema (`step` 1 sugli interi, `any` sui pesi). `describeNumberBlock` dà la frase quando lo schema rifiuta il valore: `advisorBlockYears` per `horizonYears`, `advisorBlockTitles` per `maxTitles`, `advisorBlockWeight` per i due pesi. Il testo digitato resta nel campo; `patch` parte solo con un valore valido o vuoto (`null`), quindi un valore rifiutato non entra mai nel `PUT`; «Avanti» è fermo con la frase.

### 4.3 Il colloquio (`lib/question-set.ts`, `lib/advisor/interview.ts`: puri; `components/question-card.tsx`)

Portati dal riferimento coi loro tetti: `QUESTION_MAX_PER_ROUND = 4`, opzioni da 2 a 4, `ADVISOR_INTERVIEW_MAX_ROUNDS = 3`; `questionSchema = { id, kind: "single" | "multiple", text ≤ 240, why ≤ 240, options, allowOther }`; `QuestionAnswerValue = string | string[] | { other: string } | "__decline__"`; `parseQuestionsLenient` (toglie opzioni riservate o doppie, scarta le domande non valide o oltre la quarta); `questionAnswerSchema = { questionId, value }` (`value`: `QuestionAnswerValue`, col testo libero ≤ 500 e vuoto ammesso mentre si scrive), da cui `type QuestionAnswer`; `interviewRoundSchema = { note ≤ 600, satisfied, questions, answers: QuestionAnswer[] (al più 4) }`, la tornata come sta nella bozza e nel database; `interviewSchema = { rounds: interviewRoundSchema[] (al più 3), skipped: boolean }`, da cui `type Interview`; `interviewReducer` (`roundReceived`, `answer` solo sull'ultima tornata, `skip`, `reset`); `canRequestRound(interview)`.

`readInterview(json: string | null): Interview | null` (`lib/advisor/interview.ts`) legge il colloquio salvato con `interviewSchema`; `null` se manca o non è leggibile.

Queste funzioni cambiano rispetto al riferimento, che ha frasi italiane fisse mentre qui l'interfaccia è in due lingue e i prompt sono in inglese:

- `describeInterviewBlock(interview): { key: keyof Translations; question: string } | null`: la chiave della frase e il testo della prima domanda senza risposta, non la frase.
- `formatInterviewForPrompt(interview)`: `- {question} (why: {why}) → {answer | "no answer" | "declined"}`, e una risposta libera come `Other: {text}`.
- `parseInterviewRound(text): { round: { note: string; satisfied: boolean; questions: Question[] } | null; refused: string[] }` (`lib/advisor/interview.ts`): legge l'ultimo blocco ` ```json ` con `lastJsonFence` (`lib/report/parse-deep-value-json.ts:590`), poi come il riferimento (`allocationAdviceProposal.ts:122`): `round` è `null` se il blocco manca o non è JSON, se `note` è vuota o se `satisfied` non è un booleano; una nota oltre 600 caratteri si taglia; `allowOther` diventa vero su ogni domanda tenuta; `refused` dice, per il log, che cosa è stato scartato. `round` è `null` anche quando `satisfied` è falso, il modello ha scritto almeno una domanda (o `questions` non è un elenco) e nessuna è rimasta dopo la lettura tollerante: vale come un blocco illeggibile (502, «Riprova», tornata non contata). Un elenco vuoto scritto dal modello con `satisfied: false` è invece una tornata buona: la pagina mostra la nota e «Continua» porta al profilo. La tornata esce senza `answers`: lo stadio `interview` la salva con `answers: []`.
- `describeAnswer(question, answer)`: in inglese (`declined`, `Other: {text}`), serve solo al prompt e a riconoscere una risposta vuota (`null`), mai allo schermo.
- `withDeclineOption(question, label)`: riceve l'etichetta dal dizionario.
- `parseQuestionsLenient`: i motivi in `refused` sono in inglese (vanno solo nel log).

Non si portano `{ entity }` e le funzioni dell'Assistente (da `ASSISTANT_QUESTION_LANGUAGE` in giù).

`<QuestionCard question index total answer onAnswer />`: «Altro…» prima di «Preferisco non dire», nessun pulsante suo; le due etichette vengono dal dizionario.

### 4.4 Lo store e le route (`lib/advisor/store.ts`, `server-only`)

```ts
export async function livePath(userId: string): Promise<AdvisorPathRow | null>;                 // the newest one not archived
export async function saveDraft(userId: string, draft: AdvisorDraft, restartInterview?: boolean): Promise<AdvisorPathRow | "busy" | "not_draft" | "interview_started">; // creates the live path or updates it; restartInterview: the owner confirmed that changed answers drop the rounds
export async function claimPathStage(userId: string, pathId: string, stage: string, now?: Date): Promise<boolean>; // false: a request is already running it
export async function finishPathStage(userId: string, pathId: string, patch: Partial<AdvisorPathRow>): Promise<boolean>; // false: the row is gone or archived, nothing was written
export async function failPathStage(userId: string, pathId: string, message: string): Promise<void>;
export async function startNewPath(userId: string): Promise<AdvisorPathRow | "busy">;           // archives the live one, starts from the saved profile's answers
export async function previousPaths(userId: string, limit?: number): Promise<AdvisorPathRow[]>; // archived with a portrait, newest first, at most 6
export async function readProfile(userId: string): Promise<InvestorProfileRow | null>;
export async function saveProfile(userId: string, pathId: string, p: { answers: AdvisorAnswers; interview: Interview | null; portraitMd: string }): Promise<boolean>; // false: as finishPathStage
```

`AdvisorPathRow` e `InvestorProfileRow` sono le righe Prisma di `AdvisorPath` e `InvestorProfile`, coi campi `…Json` in testo. Li leggono le due funzioni pure `readAnswers` (§ 4.2) e `readInterview` (§ 4.3). Quando un testo salvato non è leggibile, chi le chiama scrive un log (`console.warn`) e prosegue con `initialAnswers(null)` e senza colloquio.

`claimPathStage` è un `updateMany` che scrive `stage` e `stageStartedAt` solo dove `status` è diverso da `archived` e `stageStartedAt` è vuoto o più vecchio di 330 s (lo stesso tempo di `RUN_RETRY_AFTER_MS`), e azzera `error`; `finishPathStage` azzera `stageStartedAt`; `failPathStage` scrive `error` e azzera `stageStartedAt`. Nessuna delle tre tocca `status`.

`livePath` ordina per `createdAt desc`. `saveDraft` rilegge il percorso vivo e, se manca, lo crea nella stessa transazione. `startNewPath` rende `"busy"` se uno stadio è in corso (`stageStartedAt` più recente di 330 s), controllato nella stessa transazione che archivia; altrimenti archivia con un `updateMany` tutti i percorsi non archiviati, poi crea quello nuovo. `saveProfile` è una transazione sola: l'upsert di `InvestorProfile`, `AdvisorPath.portraitMd`, `status: "ready"` e `stageStartedAt` azzerato. `finishPathStage` e `saveProfile` scrivono solo su una riga che esiste e non è archiviata: altrimenti rendono `false` senza scrivere niente (`saveProfile` non tocca `InvestorProfile`), e la route risponde 409.

- `GET /api/advisor/path` risponde coi campi già letti: `{ path: { id, status, step, phase, answers, interview, portraitMd, stage, stageStartedAt, error } | null, profile: { answers, interview, portraitMd, updatedAt } | null }`. `POST /api/advisor/path/new` → `startNewPath`; 409 se rende `"busy"`.
- `PUT /api/advisor/path` `{ draft, restartInterview?: true }` → `saveDraft`. Le risposte passano da `advisorAnswersSchema` (tollerante: campi vuoti ammessi), `draft.interview` da `interviewSchema`, `phase` coi suoi due valori e `step` come intero da 0 a 7 (400 altrimenti). 409 se uno stadio è in corso (`"busy"`) o se il percorso vivo non è una bozza (`"not_draft"`). Del colloquio il server prende solo `skipped` e le risposte all'ultima tornata salvata, e queste solo se il numero di tornate mandate è quello salvato: le tornate le scrive solo lo stadio `interview`. Un `draft` senza `interview`, con le risposte uguali a quelle salvate, lascia il colloquio com'è.
- **Risposte diverse da quelle salvate quando ci sono tornate salvate** (D-308; `sameAnswers` falso, confrontate dentro la transazione di `saveDraft`): con `restartInterview: true` il server scrive le risposte nuove, azzera `interviewJson`, `stage`, `stageStartedAt` ed `error`, riporta `phase` a `path` qualunque sia quella mandata, e del colloquio mandato non prende niente; senza `restartInterview` non scrive niente e risponde 409 (`"interview_started"`). Con le risposte uguali `restartInterview` non ha effetto e le tornate restano intatte: la pagina le rimette nella bozza (§ 4.6).
- `POST /api/ai/advisor/path` (`maxDuration = 300`) `{ stage: "interview" | "profile", language }`: legge il percorso vivo (409 se non è una bozza); valida le risposte con `strictAnswersSchema` (400 col campo); controlla il colloquio; `claimPathStage` (409 se occupato). Prima di `claimPathStage`, lo stadio `interview` risponde 400 se `canRequestRound(interview)` è falso (quarta tornata, colloquio saltato, `satisfied`) e 409 se `describeInterviewBlock(interview)` non è nullo; `profile` risponde 409 solo a colloquio non saltato, in due casi: non c'è nessuna tornata, o l'ultima ha una domanda senza risposta (`describeInterviewBlock` non nullo). In tutti questi casi il modello non si chiama. A colloquio saltato `profile` parte sempre, anche con domande senza risposta.
  - `interview`: `buildInterviewPrompt`; Opus 5.6 a `medium`, senza strumenti, `max_tokens` 16000, uscita in un blocco ` ```json ` letto da `parseInterviewRound`; salva la tornata in `interviewJson` con `answers: []` e scrive `phase: "interview"`, così il percorso si riapre sulla tornata; risponde la tornata.
  - `profile`: `buildProfilePrompt`; stessa configurazione; il testo è il ritratto (tagliato a 250 parole); `saveProfile`.
  - Un blocco illeggibile, un ritratto vuoto, un `refusal` o un `max_tokens` → `failPathStage` con una frase e 502; un errore dell'API → `failPathStage` e lo stato di `routeErrorStatus`. La tornata fallita non si salva e non conta fra le tre; la pagina mostra `error` e «Riprova».
  - **Nessun messaggio grezzo dell'SDK arriva a schermo o in `AdvisorPath.error`**: va solo nel log del server. La frase di `failPathStage`, la stessa nel corpo della risposta, viene da `runErrorMessage(err, language)` (`lib/ai/error-status.ts`), col `language` della richiesta. Per un esito che non lancia si passa `{ kind: "failed", reason }`: `max_tokens` per un testo tagliato, `empty` per un blocco illeggibile o un ritratto vuoto. Un `refusal` dei due stadi, che hanno il modello fisso, non usa la frase di `runErrorMessage` («Retry with another model») ma una sua, costante della route: «The model declined this request. Change an answer and retry.» / «Il modello ha rifiutato questa richiesta. Cambia una risposta e riprova.»
- **A ogni 409 il client rilegge `GET /api/advisor/path`** e mostra il punto salvato, o l'attesa se uno stadio è in corso (§ 4.6). Dopo un 409 `"interview_started"` mostra anche `advisorRestartConfirm` come avviso, senza pulsanti: dice perché la risposta è tornata quella salvata. Il corpo del 409 di `PUT` porta il motivo in `reason`: `"busy"`, `"not_draft"` o `"interview_started"`.
- Tutte le route nuove negli elenchi di `e2e/authorization.spec.ts` e `e2e/global-setup.ts`.

### 4.5 I prompt (`lib/ai/advisor-path-prompts.ts`, puro)

`buildInterviewPrompt({ answers, interview, previous, holdings, language, currentDate })` e `buildProfilePrompt({ answers, interview, previous, language })`. Il contratto del colloquio (sistema), sul modello di `INTERVIEW_CONTRACT` del riferimento:

```
You are the adviser of a private investor who picks single stocks. In this step you do not propose or advise: you ask.
Ask ONLY what the answers leave in doubt and that would change which stocks suit this investor or how much of each. At most ${QUESTION_MAX_PER_ROUND} questions, each with 2 to 4 options and a "why": the answer or the figure that made you ask, quoted.
The investor chose the goals of their single stocks among dividends, growth and deeply discounted, and may have chosen more than one. When more than one is chosen, ask how to split the portfolio among them and propose a split in the options; when two answers contradict each other (a short horizon with deeply discounted stocks, a low tolerance for losses with growth, dividends with no patience for cyclical payers), say so in the note and ask which one gives way.
If the investor left blank what to leave out, ask it once, unless an earlier round already asked it.
If there are EARLIER PATHS, a change the answers do not explain is a question.
You never ask for an amount of money, an account, a broker or anything that identifies the person.
Set "satisfied" to true when nothing that matters is left in doubt: then "questions" is empty.
Each question is { "id": short, unique in the round, at most 40 characters, "kind": "single" | "multiple", "text": at most 240 characters, "why": at most 240 characters, "options": 2 to 4 of { "value": short, unique in the question, at most 40 characters, "label": at most 80 characters }, "allowOther": true }. Write "note", "text", "why" and every "label" in ${language}. Do not put "Other" or "I'd rather not say" among the options: the app adds both to every question.
Return ONLY a ```json block holding ONE object with three fields, in this order: "note" (at most 600 characters, in ${language}: what you understood and what you still doubt), "satisfied", "questions".
```

Il messaggio: le risposte in chiaro; i titoli posseduti (`holdings`) come elenco di simboli con la loro quota percentuale sul valore dei titoli posseduti, sotto l'intestazione «share of the titles held today, cash not counted» (mai importi, mai costi); i ritratti dei percorsi precedenti (al più sei); le tornate già fatte con `formatInterviewForPrompt`; il numero della tornata. Il prompt del profilo chiede il ritratto: che tipo di investitore è, che cosa ne segue per la scelta dei titoli (che cosa cercare, che cosa evitare), dove le sue risposte si contraddicono e quale ha prevalso; niente consigli su titoli.

`lib/advisor/holdings.ts` (puro): `type HoldingWeight = { ticker: string; weightPct: number | null }`, `holdingWeights(openLots: ({ ticker: string } & Parameters<typeof lotValueEur>[0])[], quotes: Map<string, QuoteInput>, rates: Record<string, number>): HoldingWeight[]` (`QuoteInput` da `lib/report/valuation-read.ts`). Una voce assente o `null`, senza un prezzo positivo o senza valuta, dà peso `null`. Il valore di un titolo è la somma di `lotValueEur` (21) dei suoi lotti aperti; il peso è `portfolioWeightPct(valueEur: number | null, heldTotalEur: number): number | null`, esportata dallo stesso file: quel valore sul totale dei titoli che ne hanno uno, `null` senza valore o con un totale non positivo. Se la quotazione manca, o la sua valuta è presunta (`currencyAssumed`, 13a: la route passa come `currency` il risultato di `quotedCurrency(quote)`, `lib/grounding/currency.ts`, 21, che in quel caso è `null`), o un lotto del titolo non ha un valore (valuta diversa, cambio assente), il peso è `null` e il messaggio dice `weight unknown`. La route legge i lotti aperti dell'utente, le quotazioni (`Promise.allSettled` di `getQuote`, come la chat: `app/api/ai/advisor/route.ts:131`) e i cambi: `rates` è `{ EUR: 1, ...(await getEurRates(currencies, "latest"))?.rates }`.

`lib/advisor/context.ts` (puro, salvo il `console.warn` del § 4.4 quando le risposte o il colloquio salvati non sono leggibili): `investorContextForPrompt(profile: InvestorProfileRow | null): string` (il blocco «INVESTOR PROFILE»: le risposte, lette con `readAnswers` e `readInterview`, con la tolleranza in cifre da `LOSS_TOLERANCE_PCT`, «stops at −15%»; il colloquio, il ritratto; «No profile yet: the investor has not done the path» senza). Lo importano solo i moduli del consulente.

### 4.6 A schermo (`components/advisor/`)

- `advisor-shell.tsx`: le due schede (`?scheda=percorso|domande`; senza parametro la scheda è `percorso`), il titolo «Consulente». `nav-bar.tsx:31`: la chiave `navAdvisor` resta, il testo diventa «Consulente» / «Adviser»; `PageHeader` coi testi di `advisorPageTitle` e `advisorPageDesc` qui sotto. Il nome vecchio sparisce anche da: `metadata.title` di `app/advisor/page.tsx:6` («Adviser – Stock Analysis»); `hubPrimaryCta` («Start with the Adviser →» / «Inizia dal consulente →»); `hubStepDiscoverDesc` («Ask the adviser for value ideas that fit your criteria.» / «Chiedi al consulente idee value su misura per i tuoi criteri.»); la frase fissa di `components/ai-preferences-modal.tsx`, che dalla 15 finisce con «…the Analyst panel and the Advisor» e diventa: «Default model and effort used across Deep Value, the Analyst panel and the Adviser's free questions. Individual panels can override this per run.» (gli stadi del percorso hanno il modello fisso).
- `advisor-wizard.tsx`: una schermata per passo (`ADVISOR_STEPS`, coi campi del § 4.2), «Indietro» e «Avanti» (fermo con la frase della chiave di `describeStepBlock` o di `describeNumberBlock`), il riepilogo con una riga per risposta che riporta a quella schermata. Il pulsante del riepilogo è «Continua» (`advisorContinue`), fermo finché `strictAnswersSchema` rifiuta le risposte, con la frase della prima che manca (`advisorBlockRole`, `advisorBlockGoals`, `advisorBlockHorizon`, `advisorBlockTolerance`, `advisorBlockMarkets`): porta al colloquio; senza tornate chiede la prima, con le tornate già fatte le mostra e non chiede niente al modello. **Una risposta cambiata a colloquio iniziato** (D-308): se la bozza ha almeno una tornata e il `patch` cambierebbe le risposte (`sameAnswers` falso), la pagina chiede prima la conferma, con `advisorRestartConfirm` e i pulsanti `advisorContinue` e `cancelBtn`. «Annulla» lascia la risposta e le tornate com'erano, e il campo torna al valore salvato; «Continua» manda il `patch`, e da lì la bozza della pagina non ha più tornate: la conferma non si ripete a ogni tasto. I `PUT` seguenti portano `restartInterview: true`; dopo ciascuno che riesce la pagina rilegge `GET /api/advisor/path`. Se il percorso salvato non ha tornate, il colloquio è ripartito e i `PUT` smettono di portare `restartInterview`. Se le ha ancora, le risposte erano tornate uguali a quelle salvate prima che un `PUT` riuscisse: quando anche le risposte della bozza sono uguali a quelle rilette (`sameAnswers` vero) la pagina rimette nella bozza il solo colloquio salvato, senza toccare schermata e risposte, e smette di portare `restartInterview`; quando nel frattempo sono cambiate di nuovo, lo porta anche il `PUT` seguente. Ogni cambio chiama `PUT /api/advisor/path` (con un ritardo di 500 ms). Un `PUT` automatico fallito per un motivo diverso da un 409 mostra accanto ai pulsanti `advisorNotSaved`; il cambio seguente riprova e, riuscito, la toglie. Un 409 segue la regola del § 4.4: si rilegge il percorso, senza `advisorNotSaved`. `otherCurrencies` ha due scelte, «Sì» e «No», nessuna accesa finché è `null`. Prima di ogni `POST` (tornata, profilo) il client annulla il ritardo, manda il `PUT` pendente e lo attende, con la rilettura che segue un `PUT` con `restartInterview`; se uno dei due fallisce, il `POST` non parte e la pagina mostra l'errore. Se la rilettura ha rimesso le tornate nella bozza, «Continua» le mostra e il `POST` non parte. Una rilettura fallita si ripete al `PUT` seguente, che porta ancora `restartInterview`, o al «Continua» seguente. Sulla schermata `tolleranza`, accanto a ciascuna scelta, che cosa vuol dire in percentuale (`LOSS_TOLERANCE_PCT`: «Basso: su questo portafoglio di azioni mi fermo a −15 %»), e in euro quando il portafoglio ha un valore (letto da `/api/portfolio/snapshots`, mai inviato al modello).
- `advisor-interview.tsx`: la nota del consulente, le `QuestionCard` della tornata, «Continua» (fermo con la frase di `describeInterviewBlock`; chiede la tornata seguente se `canRequestRound`, altrimenti il profilo), «Salta le domande», «Indietro» (`advisorBack`), che riporta al riepilogo (`phase: "path"` e `goto` sull'ultima schermata) senza toccare le tornate: tornare al colloquio senza aver cambiato niente le ritrova, con le risposte date. A stadio in corso «Indietro» è spento come gli altri.
- **Uno stadio in corso.** Con `stageStartedAt` più recente di 330 s (letto dal `GET`, o dopo un 409) la pagina mostra `advisorStageRunning`, tiene spenti campi e pulsanti e rilegge `GET /api/advisor/path` ogni 5 s finché lo stadio non è libero; poi mostra la tornata, il profilo, o `error` con «Riprova». Passati i 330 s smette di rileggere e mostra `stageInterrupted` con «Riprova», che richiede lo stadio scritto in `stage`; lo stesso quando il percorso si apre già così. Nessuna richiesta riparte da sola. La stessa frase si vede nella scheda che ha fatto la richiesta. Se a prendere il 409 è stato un pulsante o un salvataggio di questa scheda, sopra c'è anche `advisorStageBusy`.
- `advisor-profile.tsx`: il ritratto, le risposte in sintesi, «Rifai il percorso» (con conferma, `advisorRedoConfirm` e gli stessi due pulsanti: archivia questo) e, dalla 23b, il passo seguente.
- `advisor-free-questions.tsx`: `advisor-client.tsx` spostato qui, con:
  - lo schema dei messaggi senza il tetto di 20: la route manda al modello al più gli ultimi 30 messaggi, togliendo in testa quelli `assistant` finché il primo è `user`, e lo dice quando taglia con una nota in coda alla risposta, scritta dalla route come le altre: «_[Only the last {n} messages were read.]_» / «_[Letti solo gli ultimi {n} messaggi.]_», dove `{n}` è il numero di messaggi mandati al modello: 30, o meno se in testa se ne sono tolti (con trentuno messaggi alternati sono 29). In `app/api/advisor/sessions/[id]/messages/route.ts`, che riceve l'intera conversazione, il tetto passa da 100 a 1.000;
  - `language` confrontata con `APP_TO_AI_LANGUAGE`;
  - **l'errore a flusso aperto**: oggi è testo in una risposta 200 (`route.ts:254-258`). La route chiude un flusso fallito con la riga finale `\n\u001eADVISOR_ERROR:<messaggio>`; `lib/advisor/stream-error.ts` (puro) tiene la costante `ADVISOR_ERROR_MARK` e `splitAdvisorError(text): { text: string; error: string | null }`. Il messaggio dopo `ADVISOR_ERROR_MARK` e l'`error` del catch esterno della route (:270-273) vengono da `runErrorMessage(err, language)`, mai dal testo dell'SDK, che va solo nel log (§ 4.4). Il client cerca il marcatore sul testo accumulato, non sul singolo pezzo. Con un errore (del flusso, o una risposta non `ok`, di cui legge `error`) toglie la bolla dell'assistente, mostra il messaggio e salva la sola domanda;
  - **«Ferma»** mentre arriva la risposta chiama `abort`: senza testo arrivato la bolla si toglie e si salva la sola domanda; con del testo si salvano la domanda e la parte arrivata. Nessun messaggio vuoto resta nella conversazione. La route crea un `AbortController`, ne passa il `signal` nel quinto argomento di `runStreamWithToolLoop` (`{ signal }`; il quarto, `maxIterations`, resta il predefinito) e lo interrompe nel `cancel()` del `ReadableStream`. Dopo l'interruzione non scrive e non chiude più il flusso: né marcatore d'errore, né note, né `close()`;
  - **la nota di una domanda senza risposta** si ricava a schermo, senza una colonna: sotto un messaggio `user` che non ha un `assistant` subito dopo, e nessuna risposta in arrivo, `advisorAnswerFailed` se l'errore è di questa sessione aperta, altrimenti `advisorNoAnswer` (dopo «Ferma» e alla riapertura);
  - `res.ok` controllato su ogni scrittura; i testi inglesi fissi (:157, :179, :224, :640) passano dal dizionario.
- `lib/ai/advisor-prompts.ts`: `AdvisorContext` guadagna `investorProfile: string`, che `buildAdvisorSystemPrompt` stampa subito prima di «USER'S PORTFOLIO». `app/api/ai/advisor/route.ts`, nel solo ramo `portfolio`, lo riempie con `investorContextForPrompt(await readProfile(userId))`. Il modo `discovery` resta com'è fino alla 23b: non riceve il profilo e non legge il database (il test di `advisor-route-summaries.test.ts` che lo fissa resta verde).

Chiavi nuove (EN / IT), le schermate. Lo schema dei nomi è uno: `advisorStep<Schermata>Title` il titolo, `advisorStep<Schermata>Option<Scelta>` una scelta, `advisorStep<Schermata>Field<Campo>` l'etichetta di un campo, `advisorStep<Schermata>Hint<…>` una frase accanto; `<Schermata>` è, nell'ordine di `ADVISOR_STEPS`, `Role`, `Goals`, `Horizon`, `Tolerance`, `Markets`, `Avoid`, `Limits`, `Summary`. Un campo unico della schermata (`horizonYears`, `avoid`) ha per etichetta il titolo.

- Titoli: `advisorStepRoleTitle` «What this portfolio is» / «Che cos'è questo portafoglio»; `advisorStepGoalsTitle` «What you want from stocks» / «Che cosa cerchi nelle azioni»; `advisorStepHorizonTitle` «For how many years» / «Per quanti anni»; `advisorStepToleranceTitle` «How much loss you can bear» / «Quanta perdita sopporti»; `advisorStepMarketsTitle` «Where you invest» / «Dove investi»; `advisorStepAvoidTitle` «What to leave out» / «Che cosa lasciare fuori»; `advisorStepLimitsTitle` «Limits, if you have any» / «Limiti, se li hai»; `advisorStepSummaryTitle` «Summary» / «Riepilogo».
- Ruolo: `advisorStepRoleOptionSatellite` «A part, beside a core» / «Una parte, accanto a un nucleo»; `advisorStepRoleOptionWhole` «All my equity» / «Tutte le mie azioni»; `advisorStepRoleFieldCore` (`coreNote`) «How the core is made» / «Com'è fatto il nucleo».
- Obiettivi: `advisorStepGoalsOptionDividends` «Dividends» / «Dividendi»; `advisorStepGoalsOptionGrowth` «Growth» / «Crescita»; `advisorStepGoalsOptionDeepValue` «Deeply discounted» / «Molto scontati».
- Tolleranza: `advisorStepToleranceOptionLow` «Low: on this stock portfolio I stop at −{pct}%» / «Basso: su questo portafoglio di azioni mi fermo a −{pct} %»; `advisorStepToleranceOptionMedium` «Medium: on this stock portfolio I stop at −{pct}%» / «Medio: su questo portafoglio di azioni mi fermo a −{pct} %»; `advisorStepToleranceOptionHigh` «High: on this stock portfolio I stop at −{pct}%» / «Alto: su questo portafoglio di azioni mi fermo a −{pct} %»; in euro `advisorStepToleranceHintAmount` «about {amount} today» / «circa {amount} oggi».
- Mercati: `advisorStepMarketsOptionItaly` «Italy» / «Italia»; `advisorStepMarketsOptionEurope` «Europe» / «Europa»; `advisorStepMarketsOptionUsa` «United States» / «Stati Uniti»; `advisorStepMarketsOptionOther` «Other» / «Altri»; `advisorStepMarketsFieldCurrencies` (`otherCurrencies`) «Stocks not quoted in euro are fine» / «Vanno bene anche titoli non quotati in euro», con `advisorStepMarketsOptionCurrenciesYes` «Yes» / «Sì» e `advisorStepMarketsOptionCurrenciesNo` «No» / «No».
- Limiti: `advisorStepLimitsFieldTitles` «Most titles» / «Numero massimo di titoli»; `advisorStepLimitsFieldTitleWeight` «Most per title (%)» / «Peso massimo per titolo (%)»; `advisorStepLimitsFieldSectorWeight` «Most per sector (%)» / «Peso massimo per settore (%)», con `advisorStepLimitsHintEmpty` «Empty: the adviser suggests it» / «Vuoto: lo suggerisce il consulente»; `advisorStepLimitsFieldNotes` (`notes`) «Anything else» / «Altro da sapere».

Testi cambiati: `advisorPageTitle` «Adviser» / «Consulente»; `advisorPageDesc` «It gets to know you, then helps you choose.» / «Ti conosce, poi ti aiuta a scegliere.». «Riprova» è la chiave `analysisRetry` e «Annulla» la chiave `cancelBtn`, che ci sono già.

Le altre chiavi nuove: `advisorTabPath` «Path» / «Percorso»; `advisorTabQuestions` «Free questions» / «Domande libere»; `advisorBack` «Back» / «Indietro»; `advisorNext` «Next» / «Avanti»; `advisorContinue` «Continue» / «Continua»; `advisorSkipQuestions` «Skip the questions» / «Salta le domande»; `advisorAsks` «The adviser asks · {i} of {n}» / «Il consulente chiede · {i} di {n}»; `advisorOther` «Other…» / «Altro…»; `advisorDecline` «I'd rather not say» / «Preferisco non dire»; `advisorPortraitTitle` «How I see you as an investor» / «Come ti vedo come investitore»; `advisorRedoPath` «Redo the path» / «Rifai il percorso»; `advisorRedoConfirm` «This profile is archived and the interview starts over. Your answers stay.» / «Questo profilo viene archiviato e il colloquio riparte da capo. Le risposte restano.»; `advisorRestartConfirm` «Changing an answer restarts the questions.» / «Se cambi una risposta, le domande ripartono da capo.»; `advisorStageRunning` «The adviser is reading your answers…» / «Il consulente sta leggendo le tue risposte…»; `advisorStageBusy` «The adviser is already working on this path. Wait for it to finish.» / «Il consulente sta già lavorando su questo percorso. Aspetta che finisca.»; `stageInterrupted` «The request was cut off.» / «La richiesta si è interrotta.»; `advisorNotSaved` «Not saved: {error}» / «Non salvato: {error}»; `advisorStop` «Stop» / «Ferma»; `advisorAnswerFailed` «The answer stopped with an error.» / «La risposta si è interrotta per un errore.»; `advisorNoAnswer` «No answer.» / «Nessuna risposta.»; le cinque frasi di `describeStepBlock`: `advisorBlockRole` «Choose what this portfolio is.» / «Scegli che cos'è questo portafoglio.», `advisorBlockGoals` «Choose at least one goal.» / «Scegli almeno un obiettivo.», `advisorBlockHorizon` «Write the horizon in years.» / «Scrivi l'orizzonte in anni.», `advisorBlockTolerance` «Choose how much loss you can bear.» / «Scegli quanta perdita sopporti.», `advisorBlockMarkets` «Choose at least one market.» / «Scegli almeno un mercato.»; le tre di `describeNumberBlock`: `advisorBlockYears` «Write a whole number of years between 1 and 40.» / «Scrivi un numero intero di anni fra 1 e 40.», `advisorBlockTitles` «Write a whole number between 1 and 40.» / «Scrivi un numero intero fra 1 e 40.», `advisorBlockWeight` «Write a percentage between 1 and 100.» / «Scrivi una percentuale fra 1 e 100.»; `advisorBlockQuestion` «Answer “{question}”, or choose “I'd rather not say”.» / «Rispondi a «{question}», o scegli «Preferisco non dire».».

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: il consulente è uno dei due soli posti che conoscono l'investitore. `lib/advisor/**`, `types/advisor.ts`, `lib/question-set.ts` e `lib/ai/advisor-path-prompts.ts` non sono raggiunti, nemmeno attraverso un modulo intermedio, dai punti di partenza del test della 19c (`__tests__/position-blind-imports.test.ts`): questa spec li aggiunge alla costante dei moduli vietati. Negli stadi del percorso vanno i simboli posseduti e i pesi, mai importi né costi; «Domande libere» continua a ricevere i lotti come oggi (`formatPosition` in `lib/ai/advisor-prompts.ts`, `holdingPart` in `lib/stocks/ticker-summary.ts`).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: la forma e i tetti del colloquio li impone il codice (`parseQuestionsLenient`); il modello non decide quante tornate fare oltre la terza.
- **Nessun dato dell'owner nel repo**: fixture e seed usano risposte inventate.
- **Sui 5.6 lo strumento forzato è un 400**: le domande escono in un blocco JSON letto con tolleranza, non da uno strumento.
- **Sotto i 240 s** (regola 16): tornata attesa 20–40 s, profilo 30–60 s. Leva: l'effort da `medium` a `low`, sul colloquio e sul profilo.
- **Una richiesta alla volta per percorso**: `claimPathStage`; la seconda riceve 409 e la pagina dice che sta girando (§ 4.6). Anche il `PUT` della bozza e «Rifai il percorso» ricevono 409 in quel tempo: un salvataggio in ritardo non deve cancellare la tornata appena pagata, e uno stadio che finisce su un percorso archiviato non deve sovrascrivere il profilo.
- **Il servizio esterno, che cosa provare per primo**: niente di nuovo (Opus 5.6 è provato dalla 15).
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/advisor-draft.test.ts` | `next` e `back` sulle otto schermate; `goto` dal riepilogo; `describeStepBlock` ferma, con la sua chiave, senza ruolo, obiettivi, orizzonte, tolleranza, mercati, e lascia passare i tre limiti vuoti; `strictAnswersSchema` rifiuta gli stessi cinque; `patch` non perde gli altri campi; `initialAnswers(null)` passa `advisorAnswersSchema` e ha `otherCurrencies` nullo; `describeNumberBlock` ferma, con la sua chiave, 45 anni, 2,5 anni e 0 titoli, e accetta un peso di 12,5 e un campo vuoto; `readAnswers` su un testo illeggibile → `null`; con una tornata nella bozza, un `patch` con una risposta diversa toglie `interview` e porta `phase` a `path`, uno con lo stesso valore la lascia; `phase` a `path`, `goto` e di nuovo `interview` ritrovano la tornata con le sue risposte; `sameAnswers` è vero con uno spazio in coda alla nota e con gli obiettivi in un altro ordine, falso con un anno in più | togliere `markets` da uno dei due; far rendere sempre `null` a `describeNumberBlock`; lasciare `interview` su un `patch` che cambia una risposta; toglierlo su ogni `patch`, o su `phase` |
| Puro | `__tests__/question-set.test.ts`, `advisor-interview.test.ts` | i tetti; opzioni riservate tolte; quinta domanda scartata; `canRequestRound` falso alla terza tornata, con `satisfied`, con colloquio saltato; `answer` solo sull'ultima tornata; `parseInterviewRound` su un blocco buono, assente, malformato, senza `note`; con `satisfied` falso e le domande tutte scartate → `round` nullo, con un elenco vuoto scritto dal modello → tornata buona; `readInterview` rilegge una tornata con le sue risposte e dà `null` su un testo illeggibile; `formatInterviewForPrompt` in inglese («why», «no answer», «declined») | permettere una quarta tornata; rendere la tornata con le domande tutte scartate |
| Puro | `__tests__/advisor-path-prompts.test.ts` | il messaggio porta risposte, simboli e pesi, con l'intestazione «cash not counted»; non contiene importi, costi né parole dei lotti; il contratto nomina i tre obiettivi, la divisione e le contraddizioni, ogni chiave di `questionSchema` e di un'opzione, e contiene «```json»; la tolleranza in cifre; `otherCurrencies` nullo esce come non detto | passare i lotti interi; togliere `kind` dal contratto; togliere «```json» |
| Puro | `__tests__/advisor-holdings.test.ts` | due lotti dello stesso titolo sommati; due valute; senza quotazione, con la voce `null`, senza cambio o con la valuta della quotazione nulla → `null`, e gli altri pesi fanno cento | contare come zero un titolo senza valore |
| Server | `__tests__/advisor-store.test.ts` | un solo percorso vivo; `startNewPath` archivia ogni percorso non archiviato; `claimPathStage` rifiuta entro 330 s e azzera `error`; `failPathStage` non tocca `status`; ogni query porta `userId`; al più sei precedenti; due percorsi finiti e uno abbandonato → due ritratti; un `saveProfile` arrivato dopo l'archiviazione rende `false` e lascia intatti profilo e stato; `claimPathStage` su un percorso archiviato → `false`; `startNewPath` a stadio in corso → `"busy"`, niente archiviato | leggere il ritratto da `InvestorProfile`; togliere la condizione su `archived` |
| Route | `__tests__/advisor-path-route.test.ts` | 401; bozza salvata e riletta, `phase` compresa; `PUT` a stadio in corso → 409; `PUT` su un percorso `ready` → 409; `step` 8 → 400; `path/new` a stadio in corso → 409; un `PUT` con le tornate cambiate non tocca quelle salvate; con una tornata salvata, un `PUT` con risposte uguali (con o senza `restartInterview`, con o senza `interview`) lascia le tornate intatte, uno con una risposta diversa e `restartInterview` azzera `interviewJson`, `stage` ed `error` e porta `phase` a `path`, uno con una risposta diversa senza `restartInterview` → 409 e niente scritto; la tornata riuscita scrive `phase: "interview"`; risposte non valide → 400 col campo; quarta tornata, colloquio saltato o `satisfied` → 400, `interview` con una domanda dell'ultima tornata senza risposta → 409, `profile` senza tornate e non saltato → 409, `profile` con una domanda senza risposta e il colloquio non saltato → 409, tutti senza chiamare il modello; con la stessa domanda e il colloquio saltato → il modello si chiama e il profilo si salva; 409 a stadio occupato; blocco illeggibile, `refusal` e `max_tokens` → 502, `error` scritto, tornata non contata; un errore dell'SDK il cui messaggio contiene un `request_id` non compare né nel corpo né in `error`; un `refusal` ha la sua frase, senza «another model»; modello, effort e assenza di strumenti nel secondo argomento del ciclo; un titolo posseduto la cui quotazione ha `currencyAssumed` esce come `weight unknown` nel messaggio al modello; il profilo salvato | scrivere `interviewJson` dal corpo del `PUT`; tenere `interviewJson` quando le risposte cambiano; azzerarlo senza guardare `sameAnswers`, o senza `restartInterview`; passare la valuta della quotazione senza `quotedCurrency`; togliere il controllo su `describeInterviewBlock`; guardare `describeInterviewBlock` senza guardare `skipped`; scrivere `err.message` |
| Route | `__tests__/advisor-route-positions.test.ts`, `advisor-route-summaries.test.ts` | ventuno e trentuno messaggi accettati; con trentuno, nel secondo argomento del ciclo `messages[0].role` è `user`, i messaggi sono 29 e la nota in coda dice 29; con ventuno nessuna nota di taglio; il ciclo lancia → il corpo finisce con `ADVISOR_ERROR_MARK` e il messaggio; un errore dell'SDK il cui messaggio contiene un `request_id` non compare nel corpo, né nel flusso né nella risposta del catch esterno; annullare il corpo della risposta → il `signal` ricevuto dal ciclo è `aborted` e niente lancia; il profilo nel sistema nel modo `portfolio`, e in `discovery` nessuna lettura del database; la lingua italiana | il tetto di 20; il solo `slice(-30)`; scrivere 30 fisso nella nota; scrivere `err.message`; togliere `cancel` |
| Route | `__tests__/advisor-session-messages-route.test.ts` | 102 messaggi → 204; 1.001 → 400 | il tetto di 100 |
| Componente | `advisor-wizard`, `advisor-interview`, `advisor-free-questions` | il salvataggio a ogni risposta; rispondere e premere subito «Continua»: il `PUT` finisce prima del `POST`, e se fallisce il `POST` non parte; un `PUT` automatico fallito con un 500 mostra `advisorNotSaved`, e quello seguente riuscito la toglie; con un 409 il percorso si rilegge e `advisorNotSaved` non compare; un numero fuori dai limiti ferma «Avanti» e non entra nel `PUT`; un percorso aperto a stadio in corso, poi libero: la tornata compare senza ricaricare; un percorso aperto con `stageStartedAt` di 331 s fa e `error` nullo: `stageInterrupted` e «Riprova», e nessun `POST` parte da solo; «Indietro» dal colloquio porta al riepilogo, è spento a stadio in corso, e «Continua» ritrova la tornata con le risposte date senza nessun `POST`; con una tornata nella bozza, cambiare una risposta mostra `advisorRestartConfirm`: «Annulla» lascia risposta e tornata e non manda nessun `PUT`, «Continua» manda il `PUT` con `restartInterview` e un secondo cambio non richiede la conferma; con una tornata salvata, cambiare una risposta, confermare e rimettere il valore di prima entro il ritardo, o dopo un `PUT` fallito: riuscito il `PUT` il percorso si rilegge, la tornata è di nuovo nella bozza con le sue risposte e «Continua» la mostra senza nessun `POST`; con la rilettura che fallisce, «Continua» mostra l'errore e nessun `POST` parte; senza tornate nessuna conferma; un 409 con `reason: "interview_started"` rilegge il percorso e mostra l'avviso; il riepilogo con una risposta obbligatoria mancante tiene fermo «Continua» con la sua frase; «Ferma» chiama `abort`; fermare a testo vuoto e mandare un'altra domanda: nessun messaggio vuoto nel corpo; l'errore del server a schermo, anche col marcatore spezzato fra due pezzi; dopo un errore si salva la sola domanda, e alla riapertura sotto c'è `advisorNoAnswer` | mandare il `POST` senza attendere il `PUT`; cercare il marcatore sul singolo pezzo e non sul testo accumulato; salvare la bolla vuota dopo «Ferma»; non rileggere il percorso a stadio in corso; mostrare `advisorNotSaved` anche su un 409; trattare come libero uno stadio di 331 s fa; mandare il `patch` senza la conferma; non rileggere il percorso dopo un `PUT` con `restartInterview`; chiedere una tornata a ogni ritorno al colloquio |
| Struttura | `__tests__/position-blind-imports.test.ts` | i moduli del consulente (§ 5), aggiunti alla costante dei moduli vietati, non si raggiungono da nessun punto di partenza del test della 19c, seguendo gli import in modo ricorsivo | importare `investorContextForPrompt` in `lens-requests.ts`, o in un modulo intermedio che `deep-value-prompts.ts` importa |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | il seed dà all'utente A una bozza con `step: 3` (la schermata `tolleranza`), coi primi tre passi risposti (ruolo, obiettivi, orizzonte), e all'utente B un profilo: la pagina riapre la bozza lì; le due schede; l'utente A non vede il profilo di B. I tre test che oggi aprono la chat su `/advisor` (`pages.spec.ts:318` e `:1016`, `visual.spec.ts:40`) passano a `/advisor?scheda=domande`; `visual.spec.ts` guadagna una voce `advisor-path` su `/advisor`, pronta col titolo della schermata `tolleranza` | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima**, a 1280 e 390: `/advisor` (vuoto, con una sessione, il cassetto delle conversazioni a 390), la home, la barra di navigazione (a 390 il suo cassetto), la finestra delle preferenze AI, `/analyses` senza analisi.
- **La corsa vera** (regola 7), col sì e il costo detto al lancio (stima: 0,30–0,80 $ per il percorso, più la domanda, al costo misurato dalla 15 per l'Advisor): un percorso intero con risposte inventate, due tornate, il profilo; più una domanda in «Domande libere», col profilo nel contesto e una verifica sul web: durata e costo. Prima della corsa, uno script usa e getta mette sul database isolato, a un utente della prova senza altri lotti, tre lotti aperti di titoli veri e molto scambiati (uno in euro, uno in dollari, uno in pence, `GBp`) e un percorso archiviato con un ritratto inventato. Atteso nel messaggio al modello, letto nella prova e non nell'app: tre quote che fanno cento (a meno dell'arrotondamento), nessun «weight unknown», nessun importo; il ritratto precedente presente. Si misurano durata e costo di ogni richiesta. Atteso: domande pertinenti alle risposte, ciascuna col suo perché; con due obiettivi scelti, una domanda sulla divisione; con orizzonte breve e «molto scontati», la contraddizione detta. Dopo la prima tornata, prima di chiedere la seconda, senza altre chiamate al modello: «Indietro» al riepilogo e «Continua», e la tornata è ancora lì con le risposte date; poi «Indietro», una risposta cambiata, la conferma letta e «Annulla», e la tornata resta. La conferma accettata si prova fuori dalla corsa, senza chiamare il modello: lo stesso script mette a un secondo utente della prova una bozza con una tornata inventata; atteso, dopo «Continua» e un ricaricamento, la risposta nuova e il riepilogo senza tornate.
- **Dopo**, a 1280 e 390: le stesse, più ogni schermata del percorso, il colloquio, la conferma del colloquio che riparte, il profilo, «Domande libere» (con «Ferma»).
- **Impatto su chi usa l'app**: la voce «AI Advisor» diventa «Consulente»; la chat è nella seconda scheda, con le conversazioni di prima.
- **Passo dell'elenco chiuso dell'obbligo 4**: la corsa a pagamento e la migrazione su Turso, ciascuna col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_advisor_path` (due tabelle: additiva).
2. Rilettura: `PRAGMA table_info("AdvisorPath")`, `PRAGMA table_info("InvestorProfile")`.

## 9. Documentazione

- `doc/guide/advisor.md`: riscritta sul consulente (le schede, il percorso, la bozza sul server, il colloquio e quando riparte da capo (D-308), il profilo, che cosa va al modello e che cosa no, i quattro difetti chiusi); per ogni pezzo del riferimento: preso, adattato, lasciato.
- `doc/guide/valutazione.md` § 2.6: il consulente come posto dichiarato che conosce l'investitore («the Advisor» diventa «the adviser»), saldo zero in righe.
- `doc/guide/modelli.md` § 6 (dove la 15 ha spostato «chi gira che cosa»): i due stadi del percorso (Opus 5.6, `medium`, `max_tokens` 16000, senza strumenti, modello fisso), circa +2 righe.
- `doc/guide/shell.md`: il pulsante della home e l'ordine della barra («Adviser»), saldo zero.
- `doc/guide/collaudo.md`, inventario del seed: la bozza dell'utente A e il profilo dell'utente B.
- `CLAUDE.md`: la riga «AI Portfolio Advisor» di «Current Features» diventa «Adviser»; i due modelli in «Architecture»; § Hard invariants: «hold/exit → the Advisor» diventa «hold/exit → the adviser»; circa +150 caratteri in tutto. «Last Updated» sostituita, entro 1.100 caratteri.
- `AGENTS.md`: la riga di `advisor.md` in § Guides; `lib/advisor/`, `components/advisor/` sulle righe dei loro gruppi; i tre endpoint nuovi nell'elenco; `advisor-client.tsx` → `components/advisor/advisor-free-questions.tsx` dove è citato; la chiave `sfa:advisor-mode` resta fino alla 23b; saldo zero in righe.
- `README.md`, `Draft Release Temp.md`.
- Indice: C-44 nasce qui; riga B6.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| La proposta di titoli, lo screening di una lista o di uno screenshot, il «prossimo passo» | 23b |
| Il capitale destinato alle azioni e il peso di oggi su quel capitale (D-291), i pesi, i vincoli suggeriti, il supervisore, «Applica», il report sfogliabile | 23c |
| I candidati e la proposta di pesi nel contesto di «Domande libere» (D-258) | 23b i candidati, 23c la proposta |
| I casi di vendita, gli avvisi, il seguito | 23d |
| Una pagina che elenca i percorsi precedenti | chiuso per scelta (D-290) |

---

`/implementa doc/evoluzioni/23a-consulente-profilo.md` · Fable 5.2 · medium · L · decide la forma del consulente in questo repo (schermate, bozza sul server, colloquio, profilo) portando un concetto da un altro progetto, e riscrive la pagina dell'Advisor.
