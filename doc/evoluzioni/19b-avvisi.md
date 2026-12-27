# 19b — Gli avvisi: in app, nel digest, una volta sola

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 19, T-264). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 22 rilievi, 1 decisione.
> **Dipende da**: 19a unita (`lastResultsDate`, `RESULTS_NOTICE_AFTER_DAYS`, la scrittura del cron, `lib/cron-hour.ts`), 16b unita (`ResearchRun.partStartedAt`, la ripresa di una ricerca), 10 unita (`producedByCommand`). **La usano**: 23b (`RUN_NOTICE_MAX_AGE_DAYS`), 23d (aggiunge i suoi tre tipi di avviso), 08b1 (la pagina delle impostazioni).

Oggi l'app non ha un modo di dire «guarda qui» a chi non sta già guardando: una corsa che finisce a scheda chiusa, i risultati usciti di un titolo posseduto, una ricerca rimasta a metà si scoprono solo passando dalla pagina giusta.

## 1. Il problema oggi

1. **Non esiste un avviso.** `git grep -n -E "Notification|notification" -- app lib components prisma types` trova solo l'indirizzo email della watchlist. La barra di navigazione ha collegamenti fissi e non legge niente (`components/nav-bar.tsx:30-36`).
2. **Una corsa finisce senza che nessuno lo veda.** Le quattro fasi le concatena il browser (`components/use-deep-value-run.ts:188-259`); con una navigazione interna il pannello si smonta e la catena prosegue fino a `done`; a scheda chiusa il server finisce la sola fase in volo (`lib/ai/sse.ts:27-34`) e la riga resta `running`. L'unico segno è la riga di stato su `/analyses` (`CLAUDE.md § Not yet present`: «No notification … when a run ends after its tab was closed»).
3. **Il digest non ha sezioni e parte solo per la watchlist**: utenti con `watchlistEnabled` e almeno una voce (`lib/watchlist-analysis.ts:192-201`); un titolo solo in portafoglio non c'entra; senza schede non parte niente (:158).
4. **L'invio non sa se è riuscito**: `sendWatchlistDigest` fa `await getResend().emails.send(…)` e ignora il risultato (`lib/email.ts:349`), mentre Resend risponde `{ data: null, error }` senza lanciare.
5. **Il cron del mattino non è isolato né ripetibile**: nessun `try/catch` per utente (`watchlist-analysis.ts:205-210`: un errore ferma tutti i seguenti), e una seconda chiamata nella stessa ora rimanda l'email (`AGENTS.md:251`: «Cron handlers must be idempotent»). La route non controlla un `CRON_SECRET` mancante (`app/api/cron/watchlist-analysis/route.ts:20`; l'altra sì, `portfolio-snapshot/route.ts:13`). Il controllo dell'ora di Roma lo ha già corretto la 19a.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| N1 | Esiste una tabella degli avvisi e una funzione sola che li scrive, idempotente sulla chiave: lo stesso avviso non nasce due volte | `__tests__/notifications.test.ts` |
| N2 | Sette giorni dopo l'uscita dei risultati di un titolo in portafoglio o in watchlist, e non prima, se la sua ultima analisi è di prima, nasce un avviso «sono usciti i risultati: rifai l'analisi»; un'analisi rifatta lo segna letto: subito se è dell'app, al giro del mattino seguente se è del comando | `__tests__/notification-rules.test.ts`, test del cron |
| N3 | Una corsa lanciata nell'app che finisce o fallisce scrive un avviso; resta non letto solo se nessuno la stava guardando; ogni nuovo fallimento della stessa corsa avvisa di nuovo, e una corsa ripresa e finita lascia non letto il solo «è pronta»; una corsa rimasta `running` da più di 20 minuti e creata da meno di 7 giorni ne riceve uno dal cron o alla prima lettura della campanella, anche se il suo utente non ha né watchlist né lotti, ma non se il titolo ha già un'analisi finita più recente; un avviso che non si riesce a scrivere o a segnare letto non rende mai fallita una corsa finita; una corsa del comando non ne riceve | route test; test delle regole; test del cron |
| N4 | Una ricerca rimasta a metà riceve un avviso finché si può riprendere, e non oltre: non ne riceve una sostituita da un dataset `web` più recente dello stesso titolo, di più ricerche dello stesso titolo avvisa solo quella che la pagina offre di riprendere, e l'avvio di una ricerca nuova, una ricerca finita o una cancellata perché serve quella intera segnano letto l'avviso del titolo | test delle regole; route test |
| N5 | La barra mostra la campanella col numero dei non letti, che si aggiorna anche senza cambiare pagina, e l'elenco; aprire la cosa a cui l'avviso punta lo segna letto, tranne una corsa da riprendere («si è fermata», «si è interrotta»): il clic non basta, la segna letta la fine della corsa ripresa o l'apertura della pagina dell'analisi | componente; e2e |
| N6 | Gli avvisi importanti stanno nel digest del giorno come prima sezione; se quel giorno il digest non ha schede, parte un'email di soli avvisi; ogni avviso va per email una volta sola, entro sette giorni dalla sua nascita, e si segna inviato solo se l'invio è riuscito; una corsa interrotta va per email solo se è ancora ferma 80 minuti dopo il suo avvio, quando non può più essere viva; la stessa email non dice due volte che sono usciti i risultati di un titolo; con le email spente restano in app | `__tests__/watchlist-digest-items.test.ts`, `__tests__/email-notices.test.ts`, `__tests__/notifications.test.ts` |
| N7 | Il cron: un errore su un utente non ferma gli altri; due chiamate nello stesso giorno, anche quasi insieme, mandano un'email sola; senza `CRON_SECRET` risponde 401; fuori dalle 8 di Roma risponde `skipped` | `__tests__/watchlist-cron-route.test.ts`, `__tests__/watchlist-digest-items.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-249 (l'avviso dei risultati: sette giorni dopo, una volta sola, in app e nel digest, portafoglio e watchlist; nessuna AI nel cron), D-293 (2026-12-26: l'invito a rifare l'analisi dopo i risultati parte al settimo giorno; prima, quando i risultati sono il solo motivo, l'app dice da quale giorno rifarla e qui non nasce nessun avviso. Precisa D-249; il numero dei giorni è uno solo, `RESULTS_NOTICE_AFTER_DAYS`, della 19a), D-267 (solo le cose importanti, senza doppioni col digest e senza riepiloghi fissi), D-224 (la voce «nessun avviso a corsa finita» si chiude).
- **Adottate, ribaltabili**: T-229 (la lista; qui le voci (c) ed (e); (a), (b), (d) sono della 23d), T-230 (la tabella e la funzione: C-37).
- **Adottate qui, ribaltabili** (T-265):
  - **Un avviso salva il tipo e i suoi parametri, non un testo**: il testo lo scrive l'interfaccia nella lingua di chi legge, e l'email in italiano.
  - **Chi scrive l'avviso di fine corsa è la fase dell'app** (`lib/ai/deep-value-phases.ts`), non `finishReportPart`: così il comando, che usa le stesse funzioni di chiusura, non ne eredita.
  - **«Visto» si deduce**: il pannello **a schermo** che riceve la fine della corsa segna letto l'avviso; aprire la pagina dell'analisi lo segna letto; il clic nella campanella segna letti risultati usciti, ricerca interrotta e corsa finita. Non serve sapere se la scheda era aperta.
  - **Rifare l'analisi segna letto «sono usciti i risultati»** di quel titolo, e gli avvisi delle sue corse fallite o interrotte: la cosa chiesta è fatta. Un'analisi del comando non passa dalle fasi dell'app: «sono usciti i risultati» lo segna letto il giro del mattino.
  - **Una corsa interrotta più vecchia dell'ultima analisi finita del titolo non avvisa**: è stata sostituita.
  - **La ricerca e la corsa interrotte si cercano anche quando la campanella legge gli avvisi**, non solo nel cron (2026-12-26): il cron gira una volta al giorno, dal lunedì al venerdì, mentre una ricerca si riprende per 24 ore e una corsa riprende dalla fase raggiunta solo entro un'ora. L'email resta quella del mattino.
  - **Una ricerca più vecchia dell'ultimo dataset `web` del titolo non avvisa**: è stata sostituita, e la 16b non la propone. Niente si cancella.
  - **Una ricerca nuova avviata, una finita, o una cancellata perché serve quella intera (`needsFull`, 16b), segna letto «ricerca interrotta»** di quel titolo, come rifare l'analisi fa coi risultati usciti.
  - **L'invio a mano non consuma il digest del giorno** (non legge e non scrive `digestSentOn`); se fallisce, il suo limite di 24 ore torna com'era.
  - **Per email vanno tre tipi**: risultati usciti, corsa interrotta, ricerca interrotta. Una corsa finita bene resta in app.
  - **Per email vanno solo gli avvisi nati negli ultimi sette giorni**: chi riaccende le email non riceve l'arretrato, che resta in app.
  - **Una corsa interrotta va per email solo dopo 80 minuti dal suo avvio, e solo se è ancora `running`** (2026-12-26): una corsa ripresa entro l'ora può essere viva fino ad allora, e fra due fasi sembra ferma. In app l'avviso c'è già dopo 20 minuti; una corsa partita dopo le 6:40 e interrotta prima delle 8 va nell'email del giro seguente.
  - **Se la funzione del cron è uccisa fra la prenotazione del giorno e l'invio, l'email di quel giorno si perde** (2026-12-26): meglio di un'email doppia. Gli avvisi restano non inviati e partono al giro seguente.
  - **Il digest va anche a chi ha solo lotti**, se ha le email accese: senza schede riceve l'email dei soli avvisi, e solo quando ce ne sono.
  - **Un'email al giorno**: `User.digestSentOn` segna l'invio riuscito, o in corso; l'invio a mano («Esegui ora») ha il suo limite di 24 ore e porta anche lui gli avvisi.
  - **Cancellare un'analisi cancella i suoi avvisi.**

## 4. La soluzione

### 4.1 Lo schema

```prisma
model Notification {
  id         String    @id @default(cuid())
  userId     String
  type       String    // NOTIFICATION_TYPES (lib/notification-rules.ts)
  ticker     String?
  analysisId String?   // no relation: deleting the analysis deletes its notices in code
  paramsJson String?   // the few values the text needs (a date, a phase)
  uniqueKey  String
  createdAt  DateTime  @default(now())
  readAt     DateTime?
  emailedAt  DateTime?
  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, uniqueKey])
  @@index([userId, readAt])
}
```

`User` guadagna `notifications Notification[]` e `digestSentOn DateTime?`. `DATABASE_URL="file:./dev.db" npx prisma migrate dev --name notifications`. `wipeFixtureUsers` (`scripts/seed-e2e.ts:692-710`) cancella anche questa tabella (cancella ogni figlia a mano).

### 4.2 Le regole (`lib/notification-rules.ts`, puro)

```ts
import { RESULTS_NOTICE_AFTER_DAYS } from "@/lib/report/staleness"; // 7 days, one number for the whole app (19a)
import { RUN_RESUME_WINDOW_MS, RUN_RETRY_AFTER_MS, RUN_STALE_AFTER_MS } from "@/lib/report/run-status";

export const NOTIFICATION_TYPES = ["results_out", "run_finished", "run_failed", "run_interrupted", "research_interrupted"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export const EMAILED_TYPES: readonly NotificationType[] = ["results_out", "run_interrupted", "research_interrupted"];
export const RESEARCH_RESUME_MS = 24 * 60 * 60 * 1000; // how long a research can be resumed (16b)
export const RUN_NOTICE_MAX_AGE_DAYS = 7; // an older run is not worth resuming
export const EMAIL_NOTICE_MAX_AGE_DAYS = 7; // an older notice stays in the app only
/** Past this a run cannot be alive: resumed at the last minute of its hour, its four phases take 20 minutes at most. */
export const RUN_OVER_AFTER_MS = RUN_RESUME_WINDOW_MS + RUN_STALE_AFTER_MS; // 80 minutes

export type NotificationParams = { date?: string; phase?: string };
export type NewNotification = { type: NotificationType; ticker: string | null; analysisId?: string | null; params?: NotificationParams; key: string };

/** Results came out a week ago and the latest analysis is older than them. */
export function resultsNotice(i: { ticker: string; lastResultsDate: string | null; latestAnalysisDay: string | null; today: string }): NewNotification | null;
/** A run of the app left running, with no finished analysis of the ticker after it: its tab was closed between two requests, or its function was cut. */
export function interruptedRunNotice(row: { id: string; ticker: string; runStatus: string; runStartedAt: Date | null; createdAt: Date; runPhase: string | null; aiModel: string | null; latestDoneAt: Date | null }, nowMs: number): NewNotification | null;
/** Whether an interrupted run may be said by email: still "running", and too old to be alive between two phases. */
export function isRunOver(row: { runStatus: string; createdAt: Date }, nowMs: number): boolean;
/** A research with its statements done and no web dataset saved since it started, still within the day it can be resumed in. */
export function interruptedResearchNotice(row: { id: string; ticker: string; createdAt: Date; partStartedAt: Date | null; hasStatements: boolean; latestWebDatasetAt: Date | null }, nowMs: number): NewNotification | null;
/** A research_interrupted whose research (`params.date`) can no longer be resumed: not listed, not counted, not emailed. */
export function isExpiredResearchNotice(n: { type: string; params: NotificationParams }, nowMs: number): boolean;
/** Where a notice leads, as a path of the app: the bell and the email use the same one. */
export function noticeHref(n: { type: NotificationType; ticker: string | null; analysisId: string | null }): string;
```

- `resultsNotice`: non nullo quando `lastResultsDate + RESULTS_NOTICE_AFTER_DAYS giorni ≤ today` (la costante è quella di `lib/report/staleness.ts`, 19a: qui non se ne dichiara un'altra) e `latestAnalysisDay` c'è ed è `< lastResultsDate` (senza un'analisi non c'è niente da rifare). Chiave `results:<ticker>:<lastResultsDate>`; `params.date` = `lastResultsDate` (`YYYY-MM-DD`). Se il settimo giorno cade in un fine settimana nasce al primo giro seguente: la regola è «≥ 7», non «= 7».
- `interruptedRunNotice`: `runStatus === "running"`, `(runStartedAt ?? createdAt)` più vecchio di `RUN_STALE_AFTER_MS` (20 minuti, `lib/report/run-status.ts:18`), `createdAt` da meno di `RUN_NOTICE_MAX_AGE_DAYS` giorni, e `producedByCommand(aiModel) === null` (C-35). Nessun avviso se `latestDoneAt` (il `createdAt` dell'ultima analisi finita dello stesso simbolo, anche del comando) è successivo al `createdAt` della riga: è stata sostituita. `params.phase` = la fase da fare (`runPhase`, o `"update"` quando manca). Chiave `run:<id>:interrupted:<fase>:<(runStartedAt ?? createdAt) in ms>`: una riga si riprende con lo stesso `id` (`claimRunPhase`, `lib/analyses-store.ts`), e fra due fasi `runStartedAt` è nullo (`run-status.ts:12-14`), quindi servono la fase e l'istante perché una seconda interruzione avvisi di nuovo.
- `isRunOver`: `runStatus === "running"` e `createdAt` più vecchio di `RUN_OVER_AFTER_MS`. Una ripresa entro l'ora tiene il `createdAt`, una ripartenza da capo lo riscrive (`claimRunPhase`): in tutti e due i casi una corsa viva resta fuori dall'email.
- `interruptedResearchNotice`: `hasStatements`, `createdAt` fra 20 minuti e `RESEARCH_RESUME_MS` fa, `partStartedAt` nullo o più vecchio di `RUN_RETRY_AFTER_MS` (330 s, `lib/report/run-status.ts:23`: lo stesso tempo di `RESEARCH_PART_RETRY_AFTER_MS` della 16b, che sta in un modulo `server-only` e da qui non si importa, perché la campanella importa questo file), e `latestWebDatasetAt` (il `createdAt` dell'ultimo dataset `web` del titolo) nullo o precedente a `createdAt` (la stessa regola sul dataset della `GET /api/ai/research?ticker=` della 16b). Chiave `research:<id>`; `params.date` = `createdAt` della ricerca, ISO.
- `isExpiredResearchNotice`: vera per un `research_interrupted` con `params.date` più vecchia di `RESEARCH_RESUME_MS`; falsa per ogni altro tipo.
- `noticeHref`: `results_out` → `/stocks/<T>`; `run_finished` → `/analyses/<id>`; `run_failed` e `run_interrupted` → `/analyze?ticker=<T>&resume=<id>`; `research_interrupted` → `/analyze?ticker=<T>`. Il simbolo passa da `encodeURIComponent`.

### 4.3 La scrittura e la lettura (`lib/notifications.ts`, `server-only`: C-37)

```ts
export type AppNotification = { id: string; type: NotificationType; ticker: string | null; analysisId: string | null; params: NotificationParams; createdAt: string; readAt: string | null };

/** Writes a notice once: a second call with the same key writes nothing. @returns whether it was created. */
export async function notify(userId: string, n: NewNotification): Promise<boolean>;
export async function listNotifications(userId: string, nowMs: number, limit?: number): Promise<{ items: AppNotification[]; unread: number }>; // unread first, then newest; expired researches in neither
/** `{ ticker, type }` is for the server alone: the route does not accept it. Never throws: 0 on an error. */
export async function markNotificationsRead(userId: string, which: { ids: string[] } | { analysisId: string } | { ticker: string; type: NotificationType } | "all"): Promise<number>;
export async function unsentNotices(userId: string, nowMs: number): Promise<AppNotification[]>; // unread, never emailed, of EMAILED_TYPES, younger than EMAIL_NOTICE_MAX_AGE_DAYS, no expired research, no run that may still be alive
export async function markNotificationsEmailed(userId: string, ids: string[]): Promise<void>;
/** Never throws. */
export async function deleteNotificationsOfAnalysis(userId: string, analysisId: string): Promise<void>;
/** Writes the notice of every interrupted run of the user (the morning job and the GET). Never throws. */
export async function notifyInterruptedRuns(userId: string, nowMs: number): Promise<void>;
/** Writes the notice of the user's interrupted researches, one per ticker (the morning job and the GET). Never throws. */
export async function notifyInterruptedResearches(userId: string, nowMs: number): Promise<void>;
```

`notify`: una `create`; l'errore di chiave unica (Prisma `P2002`) vuol dire «c'era già» e torna `false`; ogni altro errore si registra e torna `false` (un avviso non deve mai far fallire ciò che lo scrive). Anche `markNotificationsRead` e `deleteNotificationsOfAnalysis` non lanciano mai: un errore si registra, la prima torna 0 e la seconda finisce. Vale per ogni chiamante: fra `finishReportPart` e `done` un'eccezione arriverebbe al `catch` di `streamPhase`, e `failAnalysisRun` segnerebbe fallita una riga già finita (il suo `where` guarda solo `runStartedAt`, che resta). `listNotifications` conta i non letti dopo aver tolto quelli per cui `isExpiredResearchNotice` è vera (`paramsJson` si legge in codice, non nella query). `unsentNotices` prende solo gli avvisi creati negli ultimi `EMAIL_NOTICE_MAX_AGE_DAYS` giorni: chi riaccende le email non riceve l'arretrato, che resta in app; un invio fallito ha comunque una settimana per riprovare. Se fra questi c'è un `run_interrupted`, rilegge con una query sola le analisi a cui punta (`db.analysis.findMany({ where: { userId, id: { in: … } }, select: { id: true, runStatus: true, createdAt: true } })`) e tiene solo quelli per cui `isRunOver` è vera; un avviso la cui riga non c'è più resta fuori. Gli esclusi restano non letti e mai inviati: li prende il giro seguente, se la corsa nel frattempo non è finita (la sua fine li segna letti, § 4.4).

`notifyInterruptedRuns`: legge le analisi `running` dell'utente create negli ultimi `RUN_NOTICE_MAX_AGE_DAYS` giorni; se ce ne sono, con una query sola il `createdAt` dell'ultima analisi finita (`runStatus: "done"`) di ogni loro simbolo (`latestDoneAt`); poi `interruptedRunNotice` e `notify` per ciascuna. Un errore si registra e non esce.

`notifyInterruptedResearches`: legge le `ResearchRun` dell'utente create nelle ultime 24 ore (`hasStatements` = `statementsJson !== null`); di ogni simbolo si guarda una run sola, la più recente fra quelle con `statementsJson` non nullo o con una parte in corso (`partStartedAt` di meno di `RUN_RETRY_AFTER_MS`): la stessa che offre la `GET ?ticker=` della 16b, così una run morta prima dei bilanci non ne nasconde una precedente che si può riprendere; se ce ne sono, con una query sola le date dei dataset `web` di quei simboli (`db.financialDataset.findMany({ where: { userId, origin: "web", ticker: { in: … } }, orderBy: { createdAt: "desc" }, select: { ticker: true, createdAt: true } })`, la prima riga di ogni simbolo); poi `interruptedResearchNotice` e `notify` per la run di ogni simbolo. Un errore si registra e non esce: la campanella si apre lo stesso.

### 4.4 Chi scrive

- **Fine e fallimento di una corsa**: in `lib/ai/deep-value-phases.ts`, dopo `finishReportPart(…, last: true)` (in `runReportPart`) e dopo ogni `failAnalysisRun` (`failPhase` nello stesso file; in `app/api/ai/deep-value/route.ts`: `failBeforeStream`, dalla 10 il punto unico dei guasti fra la riga creata o presa e lo stream, il ramo «dataset no longer available» di `prepareContinuation`, e il `catch` di `streamPhase`; tutti e quattro oggi scartano il numero di righe che `failAnalysisRun` restituisce), **solo se la scrittura ha toccato una riga** e **fra la scrittura e l'invio dell'evento** (`await notify(…)` prima di `ch.send({ type: "done" })` in `runReportPart`, prima di `ch.send({ type: "error" })` in `failPhase` e in `streamPhase`, e prima delle due risposte JSON, di `failBeforeStream` e del ramo del dataset): se arrivasse dopo, il `PATCH` del pannello troverebbe la riga non ancora scritta e l'avviso resterebbe non letto.
  - Fine: prima `markNotificationsRead(userId, { analysisId })` (gli avvisi di fallimento e d'interruzione di quella corsa non servono più) e `markNotificationsRead(userId, { ticker, type })` per `results_out`, `run_failed` e `run_interrupted` (anche quelli di un'altra riga dello stesso titolo, che questa sostituisce); poi `notify(userId, { type: "run_finished", ticker, analysisId, key: "run:<id>:done" })` (una riga finita non riparte: la chiave è una).
  - Fallimento: `notify(userId, { type: "run_failed", ticker, analysisId, key: "run:<id>:failed:<runStartedAt della richiesta in ms>" })`, da `claimed.runStartedAt`: la ripresa tiene l'`id` e cambia l'istante, quindi un secondo fallimento avvisa di nuovo.
- **Il cron del mattino** (`runWatchlistAnalysisForUserInternal`), dopo le date della 19a: `resultsNotice` per ogni titolo in portafoglio o in watchlist, sull'ultima analisi finita (la query delle analisi, oggi sui soli titoli in watchlist, `lib/watchlist-analysis.ts:73-78`, copre i simboli di watchlist ∪ lotti aperti; le schede del digest restano quelle della watchlist); per ogni titolo la cui ultima analisi finita non è precedente a `lastResultsDate` (`latestAnalysisDay >= lastResultsDate`), `markNotificationsRead(userId, { ticker, type: "results_out" })`, così lo chiude anche un'analisi scritta dal comando, che non passa dalle fasi dell'app; `notifyInterruptedRuns(userId, nowMs)`; `notifyInterruptedResearches(userId, nowMs)`. Tutto questo viene prima di `unsentNotices`.
- **`GET /api/notifications`**, prima di leggere l'elenco: `notifyInterruptedRuns(userId, nowMs)` e `notifyInterruptedResearches(userId, nowMs)` (`notify` è idempotente). Così una corsa abbandonata avvisa dopo 20 minuti, alla prima pagina aperta, e una ricerca fermata il venerdì mattina o nel fine settimana avvisa prima di scadere.
- **Chi segna letto**:
  - `app/analyses/[id]/page.tsx`, al caricamento: `markNotificationsRead(userId, { analysisId })`;
  - il pannello dal vivo: un `useEffect` di `components/deep-value-panel.tsx` sullo stato del hook (`run.state` a `done` o `error`, oppure `cut` con `run.row?.runStatus === "failed"`: il flusso si è perso ma la riga riletta dice che la corsa è fallita; con `run.analysisId`) manda `PATCH /api/notifications` con `{ analysisId }`. La `PATCH` passa da `markNoticesReadClient(body: { ids: string[] } | { analysisId: string } | { all: true }): Promise<void>` in `lib/notifications-client.ts` (nuovo, lo usa anche la campanella), che manda la richiesta con `keepalive: true` e non lancia mai. **Mai** da `finish()` o da `runChain` (`components/use-deep-value-run.ts:175-259`), che proseguono anche a pannello smontato (§ 1.2): segnerebbero letto proprio l'avviso di chi se n'è andato;
  - la campanella: il clic su una riga `results_out`, `research_interrupted` o `run_finished` manda `PATCH { ids: [id] }` (`markNoticesReadClient`) prima di navigare, e «segna tutti»; il clic su `run_failed` e `run_interrupted` non segna niente, e aprire `/analyze?ticker=…&resume=<id>` nemmeno (lo farà la fine della corsa ripresa);
  - l'avvio di una ricerca: la route (`app/api/ai/research/route.ts`), subito dopo `startResearchRun` (:257), chiama `markNotificationsRead(userId, { ticker, type: "research_interrupted" })`: chi ricomincia ha già risposto all'avviso della ricerca vecchia;
  - la fine di una ricerca: la stessa route, subito dopo ogni `deleteResearchRun` (in `closeRun`, :226, a dataset salvato, e in ognuna delle uscite `needsFull` della 16b, che cancellano la run: la base illeggibile, il controllo dopo i bilanci, la chiusura), chiama `markNotificationsRead(userId, { ticker: run.ticker, type: "research_interrupted" })` (non lancia: § 4.3).
- `DELETE /api/analyses/[id]`: anche `deleteNotificationsOfAnalysis`.

### 4.5 La route e la campanella

- `app/api/notifications/route.ts`: `GET` → `{ items, unread }` (gli ultimi 20); `PATCH` con `z.union([{ ids: string[] }, { analysisId: string }, { all: true }])` → `{ updated }`. 401 senza sessione; ogni query porta `userId`. Entra nell'elenco di `e2e/authorization.spec.ts:44-59` (401 e la coppia proprio/altrui) e in `e2e/global-setup.ts`.
- `components/notification-bell.tsx`, montata da `nav-bar.tsx` per chi è entrato: legge al montaggio e a ogni cambio di percorso (nessun polling). Il clic su una riga che si segna letta (`results_out`, `research_interrupted`, `run_finished`: § 4.4) la toglie subito dai non letti nello stato della campanella, e la `GET` del cambio di percorso aspetta la `PATCH` in volo; il clic su `run_failed` e `run_interrupted` non cambia il numero. La campanella rilegge anche all'evento `sfa:notices-changed` su `window`: lo lanciano il pannello, quando la sua `PATCH` è finita, e `components/dataset-section.tsx`, quando lo stato della ricerca passa a `done` (dataset salvato) e quando passa a `failed` con `needsFull` non nullo (il 409 della 16b: il server ha cancellato la run e segnato letto l'avviso, § 4.4); un `failed` senza `needsFull` non lo lancia, perché la ricerca si può riprendere. Mostra un punto col numero dei non letti (`data-testid="notification-count"`); aperta, l'elenco: una riga per avviso col testo del suo tipo, la data, e il collegamento di `noticeHref` (§ 4.2; quello di `run_failed` e `run_interrupted` con `<a>`). In fondo «Segna tutti come letti». Tastiera: si apre con Invio, si chiude con Esc, il fuoco torna al pulsante.

Chiavi nuove (EN / IT): `noticesTitle` «Notices» / «Avvisi»; `noticesEmpty` «Nothing new» / «Niente di nuovo»; `noticesMarkAll` «Mark all as read» / «Segna tutti come letti»; `noticeResultsOut` «{ticker}: results came out on {date}. Redo the analysis.» / «{ticker}: sono usciti i risultati il {date}. Rifai l'analisi.»; `noticeRunFinished` «{ticker}: the analysis is ready.» / «{ticker}: l'analisi è pronta.»; `noticeRunFailed` «{ticker}: the analysis stopped with an error. Retry it.» / «{ticker}: l'analisi si è fermata con un errore. Riprovala.»; `noticeRunInterrupted` «{ticker}: the analysis was interrupted (phase: {phase}). Retry it.» / «{ticker}: l'analisi si è interrotta (fase: {phase}). Riprovala.»; `noticeResearchInterrupted` «{ticker}: the data research was left halfway. Resume it by {time}.» / «{ticker}: la ricerca dei dati è rimasta a metà. Riprendila entro {time}.», con `{time}` = `params.date` + 24 ore, come giorno della settimana e ora di `Europe/Rome`, nella campanella e nell'email: «Tue 07:30» / «martedì alle 07:30» (la sola ora, letta la mattina, sembrerebbe già passata).

Il testo di una corsa da riprovare non dice da dove riparte: entro un'ora dall'avvio riprende dalla fase raggiunta, dopo ricomincia da capo (`retryPlanOf`), e lo dice il pulsante del pannello (`retryPlanText`) quando si apre il collegamento.

`{phase}` è l'etichetta di `DEEP_VALUE_PHASE_LABEL` passata da `phaseInSentence`, mai il valore salvato. Le due si spostano da `components/analysis-run-status.tsx` in `lib/report/run-phase-label.ts` (puro; il componente e `deep-value-panel.tsx` le importano da lì), così `lib/email.ts` le usa con `translations.it`.

### 4.6 L'email e il cron

- `lib/email.ts` (`AppNotification` con `import type`: `lib/notifications.ts` è `server-only`; lo stesso fa la campanella):

```ts
export function renderNoticesHtml(notices: AppNotification[]): string;
export function renderWatchlistDigestHtml(params: { runDate: string; items: DigestItem[]; notices?: AppNotification[]; now?: Date }): string;
export async function sendWatchlistDigest(params: { to: string; runDate: string; items: DigestItem[]; notices?: AppNotification[] }): Promise<boolean>;
export async function sendNoticesEmail(params: { to: string; runDate: string; notices: AppNotification[] }): Promise<boolean>;
```

  Le due che inviano leggono `{ error }` di Resend e ritornano se l'invio è riuscito. `notices` è facoltativo (vuoto): i test del digest di oggi (`email-digest-link`, `email-digest-reliability`, `email-digest-currency`) non lo passano. `renderNoticesHtml`: la sezione «Avvisi», una riga per avviso in italiano, coi colori piatti di `C` e ogni testo dall'utente o dal modello dentro `escapeHtml`; ogni riga porta il collegamento di `noticeHref`, assoluto su `NEXTAUTH_URL` come `stockPageUrl`; i testi sono quelli di § 4.5, da `translations.it`. `renderWatchlistDigestHtml` mette la sezione **prima** delle schede. Quando fra i `notices` c'è un `results_out` di un titolo che ha anche la scheda, quel giorno la scheda tiene «Analisi superata: prima rifalla.» (19a) ma non ripete il motivo `results_after`; gli altri motivi restano (D-267: senza doppioni). Lo ricava dai `notices` che già riceve. Nei primi sette giorni dai risultati l'avviso non c'è ancora (D-293): la scheda dice ciò che le fa dire la 19a, motivo compreso. Oggetto del digest: senza avvisi quello di oggi, invariato; altrimenti `Watchlist — N titolo/titoli, 1 avviso (data)` o `…, M avvisi (data)`; per l'email dei soli avvisi `Avvisi — M (data)`.
- `lib/watchlist-analysis.ts`: gli utenti del giro sono quelli della 19a (una voce di watchlist o un lotto aperto) più quelli con un'analisi `running` o una `ResearchRun` delle ultime 24 ore; date e schede solo per chi ha simboli. L'uscita della 19a dopo le date cambia: si scrivono prima gli avvisi, poi si esce solo con le email spente; una watchlist vuota non fa più uscire (dà zero schede, e con avvisi non inviati parte l'email dei soli avvisi). Per ciascuno, dentro un `try/catch` suo: le date (19a), gli avvisi (§ 4.4), poi, se `watchlistEnabled` e `digestSentOn` non è di oggi (giorno di Roma): con schede → il digest con gli avvisi non ancora inviati; senza schede ma con avvisi → l'email dei soli avvisi. Subito prima dell'invio il cron prenota il giorno: `db.user.updateMany({ where: { id, digestSentOn: <il valore letto> }, data: { digestSentOn: now } })`; 0 righe → lo sta mandando un'altra chiamata, non si invia. A invio riuscito `markNotificationsEmailed`; se l'invio torna `false` o lancia, `digestSentOn` torna al valore letto (`where: { id, digestSentOn: now }`) e non si segna niente: riparte al giro seguente.
- L'invio a mano (`POST /api/watchlist/run`): `runWatchlistAnalysisForUser(userId): Promise<"sent" | "nothing" | "failed">` chiama la funzione interna con `{ manual: true }`: non legge e non scrive `digestSentOn`; passa gli avvisi non inviati e, a invio riuscito, li segna con `markNotificationsEmailed`. `"nothing"` quando non c'è né una scheda né un avviso; `"failed"` quando l'invio torna `false` o qualcosa lancia. La route (`app/api/watchlist/run/route.ts`) scrive `lastManualWatchlistRun` prima, come oggi (:36-40); su `"failed"` rimette il valore precedente e risponde 502 `{ error: "digest not sent" }`; negli altri casi `{ ok: true }`. `components/watchlist-client.tsx` (`handleManualRun`, :772-794), che oggi tace su una risposta diversa da 429 e 2xx, mostra `t("watchlistRunFailed")` («The email could not be sent. Try again.» / «L'email non è partita. Riprova.») in uno stato suo accanto al pulsante: non in `cooldownMsg`, che lo spegnerebbe (:585).
- `app/api/cron/watchlist-analysis/route.ts`: `if (!cronSecret || header !== …) → 401` come l'altra; `export const maxDuration = 300`. Il controllo dell'ora resta quello della 19a (`isEightAmInRome`, `lib/cron-hour.ts`).

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: un avviso porta un simbolo e una data; nessun avviso entra in un prompt.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun avviso nasce da un modello; le regole sono funzioni pure sullo stato salvato.
- **Nessuna AI nel cron.**
- **Idempotenza** (`AGENTS.md:251`): la chiave unica protegge l'avviso; `digestSentOn`, prenotato prima dell'invio, protegge l'email anche da due chiamate quasi insieme; `emailedAt` si scrive solo dopo un invio riuscito.
- **Limite accettato: un'email si può perdere.** Se la funzione è uccisa fra la prenotazione di `digestSentOn` e l'invio, nessuno rimette il valore di prima e l'email di quel giorno non parte. Gli avvisi hanno ancora `emailedAt` nullo e partono al giro seguente, quando `digestSentOn` non è più di oggi; le schede si ricalcolano a ogni giro.
- **Una corsa viva può ricevere «si è interrotta», ma solo in app**: fra due fasi `runStartedAt` è nullo e vale `createdAt`, quindi una corsa ripresa entro l'ora e partita da più di 20 minuti, letta in quell'istante, avvisa. La sua fine segna letto l'avviso (§ 4.4), e l'email non lo porta prima degli 80 minuti (`isRunOver`), quando la corsa è finita o è davvero ferma.
- **Le date nel cron sono `Date`**, sul filo sono stringhe: le regole ricevono `Date` e millisecondi, e i giorni come `YYYY-MM-DD` calcolati una volta.
- **Un avviso può puntare a qualcosa che non c'è più** (un'analisi cancellata, una ricerca scaduta): l'analisi cancella i suoi; per la ricerca, la pagina di `/analyze` che non trova la run mostra lo stato normale, e la regola è una sola: un `research_interrupted` la cui ricerca (`params.date`, non la data dell'avviso) ha più di 24 ore è escluso da `items`, da `unread` e da `unsentNotices` (`isExpiredResearchNotice`).
- **Una ricerca finita non ha più la sua `ResearchRun`** (`deleteResearchRun`, a dataset salvato): il suo avviso, se c'era, lo segna letto la chiusura (§ 4.4), così non parte nemmeno per email. Una ricerca abbandonata e sostituita da un'altra finita resta invece nel database fino al prossimo avvio dopo le 24 ore: la tiene fuori `latestWebDatasetAt`.
- **L'e2e rifiuta `/api/ai/**`**: questa route sta fuori da lì e va aggiunta a mano agli elenchi dell'autorizzazione.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/notification-rules.test.ts` | risultati di 6 giorni fa → niente, di 7 → avviso, di 9 → avviso con la stessa chiave; analisi più recente dei risultati → niente; nessuna analisi → niente; corsa `running` da 19 minuti → niente, da 21 → avviso, creata 8 giorni fa → niente; corsa interrotta con un'analisi finita più recente → niente, con una più vecchia → avviso; corsa del comando → niente; due interruzioni della stessa riga in fasi diverse, con `runStartedAt` nullo → due chiavi; ricerca senza bilanci → niente, oltre le 24 ore → niente, con `params.date` = il suo `createdAt`; ricerca a metà con un dataset `web` più recente → niente, con uno più vecchio → avviso; `isExpiredResearchNotice` a 23 e a 25 ore, e falsa per un altro tipo; `params.date` di `results_out` = `lastResultsDate`; `noticeHref` per ogni tipo, col simbolo codificato; `isRunOver`: `running` creata 79 minuti fa → falsa, 81 → vera, `done` o `failed` di 81 → falsa | `=== RESULTS_NOTICE_AFTER_DAYS` al posto di `>=`; `RUN_STALE_AFTER_MS` al posto di `RUN_OVER_AFTER_MS`; la chiave senza la fase; ignorare `latestWebDatasetAt`; ignorare `latestDoneAt`; togliere il limite di età della corsa |
| Server | `__tests__/notifications.test.ts` (`db` finto) | `notify` due volte con la stessa chiave: una riga, `true` poi `false`; un errore del database non lancia; ogni query porta `userId`; `markNotificationsRead` per analisi e per simbolo e tipo; un avviso di ricerca scaduta non sta in `items`, in `unread` né in `unsentNotices`; un avviso non letto e mai inviato di 8 giorni fa sta in `items` e non in `unsentNotices`; un `run_interrupted` di una corsa fra due fasi (`runStartedAt` nullo) creata 30 minuti fa sta in `items` e non in `unsentNotices`, creata 90 minuti fa sta in tutti e due; lo stesso avviso con la riga ripartita da capo (`createdAt` di 5 minuti fa), o con la riga cancellata → non in `unsentNotices`; un errore del database in `markNotificationsRead` torna 0, in `deleteNotificationsOfAnalysis` non esce; due run a metà dello stesso titolo → un avviso, della più recente; una run a metà e una successiva morta durante i bilanci (`statementsJson` nullo, `partStartedAt` di 25 minuti fa) → l'avviso della prima; `notifyInterruptedResearches` guarda solo i dataset `web` (un incolla più recente non toglie l'avviso) e un errore della lettura non lancia | propagare l'errore; togliere `origin: "web"`; `notify` per ciascuna run dello stesso titolo; scegliere la run col solo `partStartedAt` non nullo, senza guardarne l'età; togliere il limite d'età di `unsentNotices`; togliere `isRunOver` da `unsentNotices`; togliere `userId` dal `where` di `markNotificationsRead` con `ids` |
| Route | `__tests__/deep-value-phases.test.ts`, `deep-value-route.test.ts` | fine dell'ultima fase con una riga toccata → `run_finished`; con zero righe → niente; fallimento → `run_failed`; `notify` è chiamata **prima** dell'evento `done` o `error`; due fallimenti della stessa riga (due `runStartedAt`) → due avvisi; ripresa e finita → i precedenti di quell'analisi e i `results_out` del simbolo letti, solo `run_finished` non letto; la fine di una corsa segna letto anche il `run_failed` di un'altra riga dello stesso simbolo; se la scrittura del «letto» fallisce nel database, l'ultima fase manda comunque `done` e `failAnalysisRun` non è chiamata | scrivere dentro `finishReportPart`; spostare `notify` dopo `ch.send`; propagare l'errore di `markNotificationsRead` |
| Route | `__tests__/research-route.test.ts` | l'avvio di una ricerca segna letto il `research_interrupted` del suo simbolo; lo stesso fa la chiusura, a dataset salvato e con un 409 `needsFull` (`updateDataset` finto che risponde `needs_full`), e così un 409 `needsFull: "currency"` alla risposta dei bilanci e un 409 `needsFull: "base"` dato prima della parte dei multipli (tutti e due fuori da `closeRun`); se quella scrittura fallisce nel database, la risposta resta quella che sarebbe stata (200 col dataset, o il 409) | propagare l'errore di `markNotificationsRead`; segnare letto solo in `closeRun`; segnare letto solo a dataset salvato |
| Route | `__tests__/notifications-route.test.ts` | 401; `GET` dei soli propri; `GET` con una ricerca a metà di due ore fa → l'avviso nasce, e una seconda `GET` non lo duplica; lo stesso con una corsa `running` ferma da 25 minuti; `PATCH` nei tre modi; `{ ticker, type }` nel corpo → 400; un id altrui non si tocca | accettare `{ ticker, type }` nel corpo; togliere `notifyInterruptedResearches` dalla `GET`; chiamare `notifyInterruptedRuns` solo dal cron |
| Route | `__tests__/watchlist-run-route.test.ts` (nuovo) | `"failed"` → 502 e `lastManualWatchlistRun` al valore di prima; `"sent"` e `"nothing"` → `{ ok: true }` | non rimettere il valore |
| Server | `__tests__/watchlist-digest-items.test.ts` | un utente che lancia non ferma il seguente; con `digestSentOn` di oggi nessun invio; con `digestSentOn` di ieri e un avviso mai inviato (il giorno prenotato e mai spedito) l'email parte e lo porta; invio fallito (`{ error }`, o un'eccezione) → `emailedAt` resta nullo e `digestSentOn` torna al valore di prima; la prenotazione che tocca 0 righe → nessun invio; un `results_out` non letto e mai inviato, con un'analisi del comando più recente dei risultati → letto, e nessuna email; utente con soli lotti e un avviso → email dei soli avvisi; con le email spente → nessun invio e avvisi non letti in app; un titolo col solo lotto e l'ultima analisi di prima dei risultati → `results_out`; un utente con la sola corsa `running` → `run_interrupted`; l'invio a mano parte anche con `digestSentOn` di oggi, non lo riscrive e segna gli avvisi inviati | segnare inviato prima di leggere `error`; scrivere `digestSentOn` solo dopo l'invio; saltare l'invio con ogni `digestSentOn` non nullo; leggere le analisi dei soli titoli in watchlist |
| Route | `__tests__/watchlist-cron-route.test.ts` (nuovo) | senza `CRON_SECRET` → 401 anche con `Bearer undefined`; con un segreto sbagliato → 401; alle 8 di Roma (orologio finto) chiama `runWatchlistAnalysisForAllUsers`, a un'altra ora risponde `skipped` senza chiamarla | togliere `!cronSecret` |
| Email | `__tests__/email-notices.test.ts` | la sezione prima delle schede; i testi passano da `escapeHtml`; il collegamento assoluto di ogni tipo inviato; l'oggetto con 0, 1 e 2 avvisi; un `run_interrupted` con `phase: "report1"` dice «report, sezioni 1-4», non `report1`; un `research_interrupted` dice giorno e ora; con l'avviso `results_out` la data dei risultati compare una volta sola nell'email, un `price_drop` dello stesso titolo resta sulla scheda, e senza l'avviso la scheda dice il motivo | mettere la sezione dopo le schede; stampare sempre tutti i motivi |
| Componente | `__tests__/notification-bell.test.tsx` | il numero; l'elenco coi collegamenti giusti per tipo; il clic su `results_out` manda `PATCH { ids }` e il numero scende subito di uno, quello su `run_failed` non manda niente e il numero resta; «segna tutti» azzera; un `run_interrupted` con `phase: "report1"` mostra «report, sezioni 1-4», non `report1`; all'evento `sfa:notices-changed` rilegge e il numero cambia senza un cambio di percorso; dopo un clic la `GET` parte solo a `PATCH` conclusa | mandare il `PATCH` anche al clic su `run_failed`; togliere dai non letti ogni riga cliccata; non aspettare la `PATCH` |
| Componente | `__tests__/deep-value-panel.test.tsx`, `deep-value-panel-watchlist.test.tsx` | i due file sostituiscono `@/lib/notifications-client` con un finto: i conteggi di `fetch` di oggi (5 chiamate) restano; pannello montato alla fine della corsa → una chiamata al finto con l'`analysisId`; flusso perso e riga riletta `failed` → una chiamata, riga riletta ancora `running` → nessuna; smontato a metà corsa → nessuna; quando la chiamata al finto è conclusa il pannello lancia `sfa:notices-changed` su `window`, non prima | mandarlo da `finish()`; non lanciare l'evento; lanciarlo senza aspettare la chiamata |
| Componente | `__tests__/dataset-section.test.tsx` | alla fine di una ricerca parte `sfa:notices-changed` su `window`; parte anche dopo un 409 `needsFull`; non parte dopo una parte fallita senza `needsFull` | non lanciare l'evento; lanciarlo solo a dataset salvato |
| Componente | `__tests__/watchlist-client-currency.test.tsx` | una risposta 502 all'invio a mano mostra `watchlistRunFailed` e il pulsante resta attivo | scrivere il messaggio in `cooldownMsg` |
| e2e | `e2e/pages.spec.ts`, `authorization.spec.ts`, `visual.css` | il seed guadagna due avvisi `run_finished` non letti dell'utente A: uno su `IDS.analysisLegacy`, per `pages.spec.ts`, e uno su `IDS.analysisGrounded`, per `authorization.spec.ts` (la coppia proprio/altrui della `PATCH`). Il test della campanella è il primo di `pages.spec.ts`, prima di ogni test che apre quell'analisi; legge il numero mostrato, apre l'analisi e asserisce che il suo avviso ha `readAt` nel database e che il numero è sceso di uno, non che vale 1 e poi 0 (l'altro avviso, la ricerca a metà del seed della 16b passati 20 minuti, e la corsa `running` del seed dopo le 12:18 UTC possono contare anche loro). L'utente B non vede nessuno dei due. `visual.css` nasconde il solo numero (`[data-testid="notification-count"]`, `visibility: hidden`): dipende dall'ora | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** della barra (1280 e 390) e dell'HTML del digest.
- **Dopo**: la barra con la campanella (chiusa, aperta, vuota), a 1280 e 390; il digest con la sezione degli avvisi; l'email dei soli avvisi.
- **Il giro del cron a mano** sull'ambiente isolato, con lo script di sessione della 19a (`runWatchlistAnalysisForAllUsers`: la route risponde `skipped` fuori dalle 8 di Roma), ma con `watchlistEnabled` lasciato vero e `RESEND_API_KEY` vuota (`e2e/support/env.ts`), due volte di seguito. Prima della prima chiamata lo script prepara le righe dell'utente A nel database isolato, perché le date del seed dipendono dall'ora: `lastResultsDate` del titolo della 19a a 8 giorni fa (la sua ultima analisi finita dev'essere di prima); `runStartedAt` e `createdAt` della corsa `running` (`IDS.analysisLive`) a 25 minuti fa; `createdAt` della `ResearchRun` della 16b a 2 ore fa, con `partStartedAt` nullo; e toglie gli avvisi `run_interrupted` e `research_interrupted` che una lettura della campanella avesse già scritto. Atteso dopo la prima chiamata: tre avvisi nuovi per A, uno `results_out`, uno `run_interrupted`, uno `research_interrupted`, oltre ai due già nel seed; nessuno per B; l'invio fallisce (senza chiave Resend lancia), l'errore è nel log, `emailedAt` e `digestSentOn` restano nulli. Atteso dopo la seconda: gli stessi avvisi, nessuno doppio, `emailedAt` e `digestSentOn` ancora nulli.
- **Una corsa vera non serve**: la fine di una corsa è provata coi test a finti; nessuna spesa.
- **Impatto su chi usa l'app**: una campanella nella barra; un'email in più solo nei giorni con un avviso e senza digest; chi ha solo lotti può ricevere l'email degli avvisi.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso, col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_notifications` (una tabella, una colonna su `User`: additiva).
2. Rilettura: `PRAGMA table_info("Notification")`; `SELECT COUNT(*) FROM "Notification"` → 0.

## 9. Documentazione

- `doc/guide/monitor.md` (circa +25 righe): «Notices» (i tipi, chi li scrive, quando si segnano letti, quali vanno per email e per quanti giorni, gli 80 minuti di una corsa interrotta, l'idempotenza del cron e l'email che si può perdere, chi riceve il digest). `doc/guide/shell.md § NavBar` (circa +2 righe): la campanella e l'evento che la fa rileggere.
- `CLAUDE.md`: `Notification` fra i modelli di «Architecture» (circa +16 caratteri); una riga «Notices» in «Current Features» (circa +150); da § Not yet present si toglie «No notification (email) when a run ends…» (−140; D-224); «Last Updated» sostituita. Saldo atteso: sotto +100 caratteri, più la differenza di «Last Updated». `AGENTS.md`: i file nuovi (`notification-rules.ts`, `notifications.ts`, `notifications-client.ts`, `run-phase-label.ts`, `notification-bell.tsx`) sulle righe dei loro gruppi; § API Route Pattern › Endpoints guadagna, nella stessa riga, `/api/notifications` (GET, PATCH); saldo zero di righe. `SETUP.md`: il cron manda anche gli avvisi.
- Indice: C-37 con queste firme; riga B2b.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Gli avvisi del consulente: un caso di vendita, l'ingresso in zona d'acquisto, un vincolo violato | 23d (aggiunge i tipi a `NOTIFICATION_TYPES` e a `EMAILED_TYPES`, e i loro percorsi a `noticeHref`) |
| Scegliere quali avvisi ricevere, tipo per tipo | chiuso per scelta (08b1 § 3; quali partono lo dicono il § 3 di questa spec e la 23d § 4, `EMAILED_TYPES`): resta l'interruttore unico delle email, che la 08b1 sposta in `/settings` |
| Le notifiche del sistema operativo (push) | chiuso per scelta: l'app avvisa in pagina e per email |

**Da fare qui, lasciato dalla 10 (2026-12-27): le righe non rilette a pagina aperta.** Su `/analyses` e sulla pagina di una corsa (`DetailRunStatus`) la riga di stato rilegge l'orologio (`components/use-run-clock.ts`), non la riga: «in corso» o «interrotta» resta detto com'era all'apertura (`readAt`), e una corsa finita in un'altra scheda resta «in corso» finché non si ricarica. La campanella non lo risolve: legge al montaggio e a ogni cambio di percorso, senza polling (§ 4.5), e il suo evento vale nella stessa scheda. La via è una rilettura a tempo delle sole righe non finite, una per una (`GET /api/analyses/[id]`), mentre la scheda è visibile, che si ferma quando non ce ne sono più; mai l'elenco intero. Il criterio: con la pagina aperta, una corsa che finisce o fallisce altrove cambia la sua riga senza ricaricare; la prova, da scrivere, in `__tests__/analyses-list-run-status.test.tsx`. Lo stesso giro rilegge la riga che il riquadro di `/analyze` ha preso da una corsa già partita (`tookUp`), che oggi, una volta letta, non si rilegge più da sola. Vale come criterio N8 di questa spec (§ 2) e come riga della tabella dei test (§ 6), anche se è scritto qui.

---

`/implementa doc/evoluzioni/19b-avvisi.md` · Opus 5.6 · medium · L · una tabella nuova con la sua funzione idempotente, il cron del mattino reso isolato e ripetibile, l'email che legge l'esito dell'invio, una campanella nella barra.
