# 19b — Gli avvisi: in app, nel digest, una volta sola

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 19, T-264). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 19a unita (`lastResultsDate`, la scrittura del cron, `lib/cron-hour.ts`), 16b unita (`ResearchRun.partStartedAt`, la ripresa di una ricerca), 10 unita (`producedByCommand`). **La usano**: 23d (aggiunge i suoi tre tipi di avviso), 08b1 (la pagina delle impostazioni).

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
| N2 | Sette giorni dopo l'uscita dei risultati di un titolo in portafoglio o in watchlist, se la sua ultima analisi è di prima, nasce un avviso «sono usciti i risultati: rifai l'analisi» | `__tests__/notification-rules.test.ts`, test del cron |
| N3 | Una corsa lanciata nell'app che finisce o fallisce scrive un avviso; resta non letto solo se nessuno la stava guardando; ogni nuovo fallimento della stessa corsa avvisa di nuovo, e una corsa ripresa e finita lascia non letto il solo «è pronta»; una corsa rimasta `running` da più di 20 minuti ne riceve uno dal cron, anche se il suo utente non ha né watchlist né lotti; una corsa del comando non ne riceve | route test; test delle regole; test del cron |
| N4 | Una ricerca rimasta a metà riceve un avviso finché si può riprendere, e non oltre: non ne riceve una sostituita da un dataset `web` più recente dello stesso titolo, e una ricerca finita, o cancellata perché serve quella intera, segna letto il suo | test delle regole; route test |
| N5 | La barra mostra la campanella col numero dei non letti e l'elenco; aprire la cosa a cui l'avviso punta lo segna letto, tranne una corsa da riprendere («si è fermata», «è rimasta a…»): il clic non basta, la segna letta la fine della corsa ripresa o l'apertura della pagina dell'analisi | componente; e2e |
| N6 | Gli avvisi importanti stanno nel digest del giorno come prima sezione; se quel giorno il digest non ha schede, parte un'email di soli avvisi; ogni avviso va per email una volta sola, e solo se l'invio è riuscito; con le email spente restano in app | `__tests__/watchlist-digest-items.test.ts`, `__tests__/email-notices.test.ts` |
| N7 | Il cron: un errore su un utente non ferma gli altri; due chiamate nello stesso giorno mandano un'email sola; senza `CRON_SECRET` risponde 401; fuori dalle 8 di Roma risponde `skipped` | `__tests__/watchlist-cron-route.test.ts`, `__tests__/watchlist-digest-items.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-249 (l'avviso dei risultati: sette giorni dopo, una volta sola, in app e nel digest, portafoglio e watchlist; nessuna AI nel cron), D-267 (solo le cose importanti, senza doppioni col digest e senza riepiloghi fissi), D-224 (la voce «nessun avviso a corsa finita» si chiude).
- **Adottate, ribaltabili**: T-229 (la lista; qui le voci (c) ed (e); (a), (b), (d) sono della 23d), T-230 (la tabella e la funzione: C-37).
- **Adottate qui, ribaltabili** (T-265):
  - **Un avviso salva il tipo e i suoi parametri, non un testo**: il testo lo scrive l'interfaccia nella lingua di chi legge, e l'email in italiano.
  - **Chi scrive l'avviso di fine corsa è la fase dell'app** (`lib/ai/deep-value-phases.ts`), non `finishReportPart`: così il comando, che usa le stesse funzioni di chiusura, non ne eredita.
  - **«Visto» si deduce**: il pannello **a schermo** che riceve la fine della corsa segna letto l'avviso; aprire la pagina dell'analisi lo segna letto; il clic nella campanella segna letti risultati usciti, ricerca interrotta e corsa finita. Non serve sapere se la scheda era aperta.
  - **Rifare l'analisi segna letto «sono usciti i risultati»** di quel titolo: la cosa chiesta è fatta.
  - **La ricerca interrotta si cerca anche quando si apre la campanella**, non solo nel cron: il cron gira una volta al giorno, dal lunedì al venerdì, e una ricerca si riprende per 24 ore.
  - **Una ricerca più vecchia dell'ultimo dataset `web` del titolo non avvisa**: è stata sostituita, e la 16b non la propone. Niente si cancella.
  - **Una ricerca finita, o cancellata perché serve quella intera (`needsFull`, 16b), segna letto «ricerca interrotta»** di quel titolo, come rifare l'analisi fa coi risultati usciti.
  - **L'invio a mano non consuma il digest del giorno** (non legge e non scrive `digestSentOn`); se fallisce, il suo limite di 24 ore torna com'era.
  - **Per email vanno tre tipi**: risultati usciti, corsa interrotta, ricerca interrotta. Una corsa finita bene resta in app.
  - **Il digest va anche a chi ha solo lotti**, se ha le email accese: senza schede riceve l'email dei soli avvisi, e solo quando ce ne sono.
  - **Un'email al giorno**: `User.digestSentOn` segna l'invio riuscito; l'invio a mano («Esegui ora») ha il suo limite di 24 ore e porta anche lui gli avvisi.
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
  paramsJson String?   // the few values the text needs (a date, a phase, a run id)
  uniqueKey  String
  createdAt  DateTime  @default(now())
  readAt     DateTime?
  emailedAt  DateTime?
  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, uniqueKey])
  @@index([userId, readAt])
}
```

`User` guadagna `notifications Notification[]` e `digestSentOn DateTime?`. `npx prisma migrate dev --name notifications`. `wipeFixtureUsers` (`scripts/seed-e2e.ts:692-710`) cancella anche questa tabella (cancella ogni figlia a mano).

### 4.2 Le regole (`lib/notification-rules.ts`, puro)

```ts
export const NOTIFICATION_TYPES = ["results_out", "run_finished", "run_failed", "run_interrupted", "research_interrupted"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
export const EMAILED_TYPES: readonly NotificationType[] = ["results_out", "run_interrupted", "research_interrupted"];
export const RESULTS_NOTICE_AFTER_DAYS = 7;
export const RESEARCH_RESUME_MS = 24 * 60 * 60 * 1000; // how long a research can be resumed (16b)

export type NotificationParams = { date?: string; phase?: string; runId?: string };
export type NewNotification = { type: NotificationType; ticker: string | null; analysisId?: string | null; params?: NotificationParams; key: string };

/** Results came out a week ago and the latest analysis is older than them. */
export function resultsNotice(i: { ticker: string; lastResultsDate: string | null; latestAnalysisDay: string | null; today: string }): NewNotification | null;
/** A run of the app left running: its tab was closed between two requests, or its function was cut. */
export function interruptedRunNotice(row: { id: string; ticker: string; runStatus: string; runStartedAt: Date | null; createdAt: Date; runPhase: string | null; aiModel: string | null }, nowMs: number): NewNotification | null;
/** A research with its statements done and no web dataset saved since it started, still within the day it can be resumed in. */
export function interruptedResearchNotice(row: { id: string; ticker: string; createdAt: Date; partStartedAt: Date | null; hasStatements: boolean; latestWebDatasetAt: Date | null }, nowMs: number): NewNotification | null;
/** A research_interrupted whose research (`params.date`) can no longer be resumed: not listed, not counted, not emailed. */
export function isExpiredResearchNotice(n: { type: string; params: NotificationParams }, nowMs: number): boolean;
```

- `resultsNotice`: non nullo quando `lastResultsDate + 7 giorni ≤ today` e `latestAnalysisDay` c'è ed è `< lastResultsDate` (senza un'analisi non c'è niente da rifare). Chiave `results:<ticker>:<lastResultsDate>`. Se il settimo giorno cade in un fine settimana nasce al primo giro seguente: la regola è «≥ 7», non «= 7».
- `interruptedRunNotice`: `runStatus === "running"`, `(runStartedAt ?? createdAt)` più vecchio di `RUN_STALE_AFTER_MS` (20 minuti, `lib/report/run-status.ts:18`), `createdAt` da meno di 7 giorni, e `producedByCommand(aiModel) === null` (C-35). `params.phase` = la fase da fare (`runPhase`, o `"update"` quando manca). Chiave `run:<id>:interrupted:<fase>:<(runStartedAt ?? createdAt) in ms>`: una riga si riprende con lo stesso `id` (`claimRunPhase`, `lib/analyses-store.ts`), e fra due fasi `runStartedAt` è nullo (`run-status.ts:12-14`), quindi servono la fase e l'istante perché una seconda interruzione avvisi di nuovo.
- `interruptedResearchNotice`: `hasStatements`, `createdAt` fra 20 minuti e `RESEARCH_RESUME_MS` fa, `partStartedAt` nullo o più vecchio di `RUN_RETRY_AFTER_MS` (330 s, `lib/report/run-status.ts:23`: lo stesso tempo di `RESEARCH_PART_RETRY_AFTER_MS` della 16b, che sta in un modulo `server-only` e da qui non si importa, perché la campanella importa questo file), e `latestWebDatasetAt` (il `createdAt` dell'ultimo dataset `web` del titolo) nullo o precedente a `createdAt` (la stessa regola sul dataset della `GET /api/ai/research?ticker=` della 16b). Chiave `research:<id>`; `params.date` = `createdAt` della ricerca, ISO.
- `isExpiredResearchNotice`: vera per un `research_interrupted` con `params.date` più vecchia di `RESEARCH_RESUME_MS`; falsa per ogni altro tipo.

### 4.3 La scrittura e la lettura (`lib/notifications.ts`, `server-only`: C-37)

```ts
export type AppNotification = { id: string; type: NotificationType; ticker: string | null; analysisId: string | null; params: NotificationParams; createdAt: string; readAt: string | null };

/** Writes a notice once: a second call with the same key writes nothing. @returns whether it was created. */
export async function notify(userId: string, n: NewNotification): Promise<boolean>;
export async function listNotifications(userId: string, nowMs: number, limit?: number): Promise<{ items: AppNotification[]; unread: number }>; // unread first, then newest; expired researches in neither
/** `{ ticker, type }` is for the server alone: the route does not accept it. */
export async function markNotificationsRead(userId: string, which: { ids: string[] } | { analysisId: string } | { ticker: string; type: NotificationType } | "all"): Promise<number>;
export async function unsentNotices(userId: string, nowMs: number): Promise<AppNotification[]>; // unread, never emailed, of EMAILED_TYPES, no expired research
export async function markNotificationsEmailed(userId: string, ids: string[]): Promise<void>;
export async function deleteNotificationsOfAnalysis(userId: string, analysisId: string): Promise<void>;
/** Writes the notice of every interrupted research of the user (the morning job and the GET). Never throws. */
export async function notifyInterruptedResearches(userId: string, nowMs: number): Promise<void>;
```

`notify`: una `create`; l'errore di chiave unica (Prisma `P2002`) vuol dire «c'era già» e torna `false`; ogni altro errore si registra e torna `false` (un avviso non deve mai far fallire ciò che lo scrive). `listNotifications` conta i non letti dopo aver tolto quelli per cui `isExpiredResearchNotice` è vera (`paramsJson` si legge in codice, non nella query).

`notifyInterruptedResearches`: legge le `ResearchRun` dell'utente create nelle ultime 24 ore (`hasStatements` = `statementsJson !== null`); se ce ne sono, con una query sola le date dei dataset `web` di quei simboli (`db.financialDataset.findMany({ where: { userId, origin: "web", ticker: { in: … } }, orderBy: { createdAt: "desc" }, select: { ticker: true, createdAt: true } })`, la prima riga di ogni simbolo); poi `interruptedResearchNotice` e `notify` per ciascuna. Un errore si registra e non esce: la campanella si apre lo stesso.

### 4.4 Chi scrive

- **Fine e fallimento di una corsa**: in `lib/ai/deep-value-phases.ts`, dopo `finishReportPart(…, last: true)` (:515) e dopo ogni `failAnalysisRun` (:125; `app/api/ai/deep-value/route.ts:152`, `:159`, `:260`), **solo se la scrittura ha toccato una riga** e **fra la scrittura e l'invio dell'evento** (`await notify(…)` prima di `ch.send({ type: "done" })`, :516, prima di `ch.send({ type: "error" })`, :126 e `route.ts:264`, e prima della risposta JSON a `route.ts:153` e `:160`): se arrivasse dopo, il `PATCH` del pannello troverebbe la riga non ancora scritta e l'avviso resterebbe non letto.
  - Fine: prima `markNotificationsRead(userId, { analysisId })` (gli avvisi di fallimento e d'interruzione di quella corsa non servono più) e `markNotificationsRead(userId, { ticker, type: "results_out" })`; poi `notify(userId, { type: "run_finished", ticker, analysisId, key: "run:<id>:done" })` (una riga finita non riparte: la chiave è una).
  - Fallimento: `notify(userId, { type: "run_failed", ticker, analysisId, key: "run:<id>:failed:<runStartedAt della richiesta in ms>" })`, da `claimed.runStartedAt`: la ripresa tiene l'`id` e cambia l'istante, quindi un secondo fallimento avvisa di nuovo.
- **Il cron del mattino** (`runWatchlistAnalysisForUserInternal`), dopo le date della 19a: `resultsNotice` per ogni titolo in portafoglio o in watchlist, sull'ultima analisi finita (la query delle analisi, oggi sui soli titoli in watchlist, `lib/watchlist-analysis.ts:73-78`, copre i simboli di watchlist ∪ lotti aperti; le schede del digest restano quelle della watchlist); `interruptedRunNotice` sulle analisi `running` dell'utente; `notifyInterruptedResearches(userId, nowMs)`.
- **`GET /api/notifications`**, prima di leggere l'elenco: `notifyInterruptedResearches(userId, nowMs)` (`notify` è idempotente). Così una ricerca fermata il venerdì mattina o nel fine settimana avvisa prima di scadere.
- **Chi segna letto**:
  - `app/analyses/[id]/page.tsx`, al caricamento: `markNotificationsRead(userId, { analysisId })`;
  - il pannello dal vivo: un `useEffect` di `components/deep-value-panel.tsx` sullo stato del hook (`run.state` a `done` o `error`, con `run.analysisId`) manda `PATCH /api/notifications` con `{ analysisId }`. **Mai** da `finish()` o da `runChain` (`components/use-deep-value-run.ts:175-259`), che proseguono anche a pannello smontato (§ 1.2): segnerebbero letto proprio l'avviso di chi se n'è andato;
  - la campanella: il clic su una riga `results_out`, `research_interrupted` o `run_finished` manda `PATCH { ids: [id] }` con `keepalive: true` prima di navigare, e «segna tutti»; il clic su `run_failed` e `run_interrupted` non segna niente, e aprire `/analyze?ticker=…&resume=<id>` nemmeno (lo farà la fine della corsa ripresa);
  - la fine di una ricerca: la route (`app/api/ai/research/route.ts`), subito dopo ogni `deleteResearchRun` (in `closeRun`, :226, a dataset salvato, e nell'uscita `needsFull` della 16b, che cancella la run), chiama `markNotificationsRead(userId, { ticker: run.ticker, type: "research_interrupted" })`, in un `try/catch` che registra l'errore: la risposta non deve fallire per un avviso.
- `DELETE /api/analyses/[id]`: anche `deleteNotificationsOfAnalysis`.

### 4.5 La route e la campanella

- `app/api/notifications/route.ts`: `GET` → `{ items, unread }` (gli ultimi 20); `PATCH` con `z.union([{ ids: string[] }, { analysisId: string }, { all: true }])` → `{ updated }`. 401 senza sessione; ogni query porta `userId`. Entra nell'elenco di `e2e/authorization.spec.ts:44-59` (401 e la coppia proprio/altrui) e in `e2e/global-setup.ts`.
- `components/notification-bell.tsx`, montata da `nav-bar.tsx` per chi è entrato: legge al montaggio e a ogni cambio di percorso (nessun polling); un punto col numero dei non letti; aperta, l'elenco: una riga per avviso col testo del suo tipo, la data, e il collegamento: `results_out` → `/stocks/<T>`; `run_finished` → `/analyses/<id>`; `run_failed` e `run_interrupted` → `/analyze?ticker=<T>&resume=<id>` (con `<a>`); `research_interrupted` → `/analyze?ticker=<T>`. In fondo «Segna tutti come letti». Tastiera: si apre con Invio, si chiude con Esc, il fuoco torna al pulsante.

Chiavi nuove (EN / IT): `noticesTitle` «Notices» / «Avvisi»; `noticesEmpty` «Nothing new» / «Niente di nuovo»; `noticesMarkAll` «Mark all as read» / «Segna tutti come letti»; `noticeResultsOut` «{ticker}: results came out on {date}. Redo the analysis.» / «{ticker}: sono usciti i risultati il {date}. Rifai l'analisi.»; `noticeRunFinished` «{ticker}: the analysis is ready.» / «{ticker}: l'analisi è pronta.»; `noticeRunFailed` «{ticker}: the analysis stopped with an error. Resume it.» / «{ticker}: l'analisi si è fermata con un errore. Riprendila.»; `noticeRunInterrupted` «{ticker}: the analysis was left at {phase}. Resume it.» / «{ticker}: l'analisi è rimasta a {phase}. Riprendila.»; `noticeResearchInterrupted` «{ticker}: the data research was left halfway. Resume it by {time}.» / «{ticker}: la ricerca dei dati è rimasta a metà. Riprendila entro le {time}.», con `{time}` = `params.date` + 24 ore, come ora e minuti di `Europe/Rome` nella campanella e nell'email (la scadenza cade sempre entro le 24 ore seguenti: l'ora basta).

### 4.6 L'email e il cron

- `lib/email.ts` (`AppNotification` con `import type`: `lib/notifications.ts` è `server-only`; lo stesso fa la campanella):

```ts
export function renderNoticesHtml(notices: AppNotification[]): string;
export function renderWatchlistDigestHtml(params: { runDate: string; items: DigestItem[]; notices?: AppNotification[]; now?: Date }): string;
export async function sendWatchlistDigest(params: { to: string; runDate: string; items: DigestItem[]; notices?: AppNotification[] }): Promise<boolean>;
export async function sendNoticesEmail(params: { to: string; runDate: string; notices: AppNotification[] }): Promise<boolean>;
```

  Le due che inviano leggono `{ error }` di Resend e ritornano se l'invio è riuscito. `notices` è facoltativo (vuoto): i test del digest di oggi (`email-digest-link`, `email-digest-reliability`, `email-digest-currency`) non lo passano. `renderNoticesHtml`: la sezione «Avvisi», una riga per avviso in italiano, coi colori piatti di `C` e ogni testo dall'utente o dal modello dentro `escapeHtml`; `renderWatchlistDigestHtml` la mette **prima** delle schede. Oggetto: `Watchlist — N titoli, M avvisi (data)`; per l'email dei soli avvisi `Avvisi — M (data)`.
- `lib/watchlist-analysis.ts`: gli utenti del giro sono quelli della 19a (una voce di watchlist o un lotto aperto) più quelli con un'analisi `running` o una `ResearchRun` delle ultime 24 ore; date e schede solo per chi ha simboli. L'uscita della 19a dopo le date cambia: si scrivono prima gli avvisi, poi si esce solo con le email spente; una watchlist vuota non fa più uscire (dà zero schede, e con avvisi non inviati parte l'email dei soli avvisi). Per ciascuno, dentro un `try/catch` suo: le date (19a), gli avvisi (§ 4.4), poi, se `watchlistEnabled` e `digestSentOn` non è di oggi (giorno di Roma): con schede → il digest con gli avvisi non ancora inviati; senza schede ma con avvisi → l'email dei soli avvisi; a invio riuscito `markNotificationsEmailed` e `digestSentOn = now`. A invio fallito non si segna niente: riparte il giorno dopo.
- L'invio a mano (`POST /api/watchlist/run`): `runWatchlistAnalysisForUser(userId): Promise<"sent" | "nothing" | "failed">` chiama la funzione interna con `{ manual: true }`: non legge e non scrive `digestSentOn`; passa gli avvisi non inviati e, a invio riuscito, li segna con `markNotificationsEmailed`. `"nothing"` quando non c'è né una scheda né un avviso; `"failed"` quando l'invio torna `false` o qualcosa lancia. La route (`app/api/watchlist/run/route.ts`) scrive `lastManualWatchlistRun` prima, come oggi (:36-40); su `"failed"` rimette il valore precedente e risponde 502 `{ error: "digest not sent" }`; negli altri casi `{ ok: true }`. `components/watchlist-client.tsx` (`handleManualRun`, :772-794), che oggi tace su una risposta diversa da 429 e 2xx, mostra `t("watchlistRunFailed")` («The email could not be sent. Try again.» / «L'email non è partita. Riprova.») in uno stato suo accanto al pulsante: non in `cooldownMsg`, che lo spegnerebbe (:585).
- `app/api/cron/watchlist-analysis/route.ts`: `if (!cronSecret || header !== …) → 401` come l'altra; `export const maxDuration = 300`. Il controllo dell'ora resta quello della 19a (`isEightAmInRome`, `lib/cron-hour.ts`).

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: un avviso porta un simbolo e una data; nessun avviso entra in un prompt.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun avviso nasce da un modello; le regole sono funzioni pure sullo stato salvato.
- **Nessuna AI nel cron.**
- **Idempotenza** (`AGENTS.md:251`): la chiave unica protegge l'avviso; `digestSentOn` protegge l'email; `emailedAt` si scrive solo dopo un invio riuscito.
- **Le date nel cron sono `Date`**, sul filo sono stringhe: le regole ricevono `Date` e millisecondi, e i giorni come `YYYY-MM-DD` calcolati una volta.
- **Un avviso può puntare a qualcosa che non c'è più** (un'analisi cancellata, una ricerca scaduta): l'analisi cancella i suoi; per la ricerca, la pagina di `/analyze` che non trova la run mostra lo stato normale, e la regola è una sola: un `research_interrupted` la cui ricerca (`params.date`, non la data dell'avviso) ha più di 24 ore è escluso da `items`, da `unread` e da `unsentNotices` (`isExpiredResearchNotice`).
- **Una ricerca finita non ha più la sua `ResearchRun`** (`deleteResearchRun`, a dataset salvato): il suo avviso, se c'era, lo segna letto la chiusura (§ 4.4), così non parte nemmeno per email. Una ricerca abbandonata e sostituita da un'altra finita resta invece nel database fino al prossimo avvio dopo le 24 ore: la tiene fuori `latestWebDatasetAt`.
- **L'e2e rifiuta `/api/ai/**`**: questa route sta fuori da lì e va aggiunta a mano agli elenchi dell'autorizzazione.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/notification-rules.test.ts` | risultati di 6 giorni fa → niente, di 7 → avviso, di 9 → avviso con la stessa chiave; analisi più recente dei risultati → niente; nessuna analisi → niente; corsa `running` da 19 minuti → niente, da 21 → avviso; corsa del comando → niente; due interruzioni della stessa riga in fasi diverse, con `runStartedAt` nullo → due chiavi; ricerca senza bilanci → niente, oltre le 24 ore → niente, con `params.date` = il suo `createdAt`; ricerca a metà con un dataset `web` più recente → niente, con uno più vecchio → avviso; `isExpiredResearchNotice` a 23 e a 25 ore, e falsa per un altro tipo | `=== 7` al posto di `>= 7`; la chiave senza la fase; ignorare `latestWebDatasetAt` |
| Server | `__tests__/notifications.test.ts` (`db` finto) | `notify` due volte con la stessa chiave: una riga, `true` poi `false`; un errore del database non lancia; ogni query porta `userId`; `markNotificationsRead` per analisi e per simbolo e tipo; un avviso di ricerca scaduta non sta in `items`, in `unread` né in `unsentNotices`; `notifyInterruptedResearches` guarda solo i dataset `web` (un incolla più recente non toglie l'avviso) e un errore della lettura non lancia | propagare l'errore; togliere `origin: "web"` |
| Route | `__tests__/deep-value-phases.test.ts`, `deep-value-route.test.ts` | fine dell'ultima fase con una riga toccata → `run_finished`; con zero righe → niente; fallimento → `run_failed`; `notify` è chiamata **prima** dell'evento `done` o `error`; due fallimenti della stessa riga (due `runStartedAt`) → due avvisi; ripresa e finita → i precedenti di quell'analisi e i `results_out` del simbolo letti, solo `run_finished` non letto | scrivere dentro `finishReportPart`; spostare `notify` dopo `ch.send` |
| Route | `__tests__/research-route.test.ts` | la chiusura di una ricerca segna letto `research_interrupted` del suo simbolo, e così un 409 `needsFull` che cancella la run; se quella scrittura lancia, la risposta resta 200 col dataset | togliere il `try/catch`; segnare letto solo in `closeRun` |
| Route | `__tests__/notifications-route.test.ts` | 401; `GET` dei soli propri; `GET` con una ricerca a metà di due ore fa → l'avviso nasce, e una seconda `GET` non lo duplica; `PATCH` nei tre modi; `{ ticker, type }` nel corpo → 400; un id altrui non si tocca | — |
| Route | `__tests__/watchlist-run-route.test.ts` (nuovo) | `"failed"` → 502 e `lastManualWatchlistRun` al valore di prima; `"sent"` e `"nothing"` → `{ ok: true }` | non rimettere il valore |
| Server | `__tests__/watchlist-digest-items.test.ts` | un utente che lancia non ferma il seguente; con `digestSentOn` di oggi nessun invio; invio fallito (`{ error }`) → `emailedAt` e `digestSentOn` restano nulli; utente con soli lotti e un avviso → email dei soli avvisi; con le email spente → nessun invio e avvisi non letti in app; un titolo col solo lotto e l'ultima analisi di prima dei risultati → `results_out`; un utente con la sola corsa `running` → `run_interrupted`; l'invio a mano parte anche con `digestSentOn` di oggi, non lo riscrive e segna gli avvisi inviati | segnare inviato prima di leggere `error`; leggere le analisi dei soli titoli in watchlist |
| Route | `__tests__/watchlist-cron-route.test.ts` (nuovo) | senza `CRON_SECRET` → 401 anche con `Bearer undefined`; con un segreto sbagliato → 401; alle 8 di Roma (orologio finto) chiama `runWatchlistAnalysisForAllUsers`, a un'altra ora risponde `skipped` senza chiamarla | togliere `!cronSecret` |
| Email | `__tests__/email-notices.test.ts` | la sezione prima delle schede; i testi passano da `escapeHtml`; l'oggetto conta gli avvisi | — |
| Componente | `__tests__/notification-bell.test.tsx` | il numero; l'elenco coi collegamenti giusti per tipo; il clic su `results_out` manda `PATCH { ids }`, quello su `run_failed` no; «segna tutti» azzera | — |
| Componente | `__tests__/deep-value-panel.test.tsx` | pannello montato alla fine della corsa → un `PATCH` con l'`analysisId`; smontato a metà corsa → nessuno | mandarlo da `finish()` |
| Componente | `__tests__/watchlist-client-currency.test.tsx` | una risposta 502 all'invio a mano mostra `watchlistRunFailed` e il pulsante resta attivo | — |
| e2e | `e2e/pages.spec.ts`, `authorization.spec.ts` | il seed guadagna un avviso non letto per l'utente A: la campanella mostra 1; aprire l'analisi lo porta a 0; l'utente B non lo vede | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** della barra (1280 e 390) e dell'HTML del digest.
- **Dopo**: la barra con la campanella (chiusa, aperta, vuota), a 1280 e 390; il digest con la sezione degli avvisi; l'email dei soli avvisi.
- **Il giro del cron a mano** sull'ambiente isolato, con lo script di sessione della 19a (`runWatchlistAnalysisForAllUsers`: la route risponde `skipped` fuori dalle 8 di Roma), due volte di seguito: la prima scrive gli avvisi attesi per il seed e (con Resend non configurato) non segna niente come inviato; la seconda non duplica.
- **Una corsa vera non serve**: la fine di una corsa è provata coi test a finti; nessuna spesa.
- **Impatto su chi usa l'app**: una campanella nella barra; un'email in più solo nei giorni con un avviso e senza digest; chi ha solo lotti può ricevere l'email degli avvisi.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso, col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_notifications` (una tabella, una colonna su `User`: additiva).
2. Rilettura: `PRAGMA table_info("Notification")`; `SELECT COUNT(*) FROM "Notification"` → 0.

## 9. Documentazione

- `doc/guide/monitor.md`: «Notices» (i tipi, chi li scrive, quando si segnano letti, quali vanno per email, l'idempotenza del cron, chi riceve il digest). `doc/guide/shell.md § NavBar`: la campanella.
- `CLAUDE.md`: `Notification` fra i modelli di «Architecture»; una riga «Notices» in «Current Features»; da § Not yet present si toglie «No notification (email) when a run ends…» (D-224); «Last Updated». `AGENTS.md`: i file nuovi (`notification-rules.ts`, `notifications.ts`, `notification-bell.tsx`) sulle righe dei loro gruppi; saldo zero. `SETUP.md`: il cron manda anche gli avvisi.
- Indice: C-37 con queste firme; riga B2b.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Gli avvisi del consulente: un caso di vendita, l'ingresso in zona d'acquisto, un vincolo violato | 23d (aggiunge i tipi a `NOTIFICATION_TYPES` e a `EMAILED_TYPES`) |
| Scegliere quali avvisi ricevere | 08b1 (la pagina delle impostazioni: «avvisi») |
| Le notifiche del sistema operativo (push) | chiuso per scelta: l'app avvisa in pagina e per email |

---

`/implementa doc/evoluzioni/19b-avvisi.md` · Opus 5.6 · medium · L · una tabella nuova con la sua funzione idempotente, il cron del mattino reso isolato e ripetibile, l'email che legge l'esito dell'invio, una campanella nella barra.
