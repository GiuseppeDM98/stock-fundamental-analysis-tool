# 10 — `/deep-value` sul codice dell'app

> **Stato**: da implementare (scritta il 2026-12-26). Prima spec della serie due (D-221, che ribalta D-76). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 30 rilievi, 1 decisione.
> **Dipende da**: niente. **La usano**: 11…14 (le prove col comando, regola 18), 15 (gli id dei modelli negli script), 16a (la definizione dell'agente della ricerca), 17 (il giro), 18 (il blocco condiviso nei file di prompt), 19c (`deep-value-requests.ts` e `lens-requests.ts` nel test sugli import; `prepara`), 07b (`RunRow` con `aiModel` in `components/analysis-run-status.tsx`, `runResumeWithCommand`), 21 (`useTarget`, `assertWritable`, il tsconfig degli script), 23d (la riga finale).

## 1. Il problema oggi

`.claude/commands/deep-value.md` (132 righe) è sospeso dal 2026-10-29 e descrive un'app che non c'è più.

1. **Non arriva in fondo.** Al passo 2 chiama `buildDeepValueSystemPrompt` e `buildDeepValueUserPrompt`: fra le esportazioni di `lib/ai/deep-value-prompts.ts` non esistono (oggi i builder sono sette, da `buildUpdateSystemPrompt` :346 a `buildReportContinuationPrompt` :666). Al passo 1b passa a `buildResearchTools` e a `buildResearchSystemPrompt` argomenti che non bastano più (`lib/ai/client.ts:105` vuole `budget`, `lib/ai/research-prompt.ts:227` vuole `part` e `profile`); `RESEARCH_MAX_FETCHES` e `stripAnalystStreamArtifacts` sono spariti.
2. **Dove non si rompe sbaglia in silenzio.** Gli script girano con `tsx`, che toglie i tipi senza controllarli: un `profile` non passato a `buildGroundingPromptContext` (`lib/grounding/prompt-format.ts:460`) diventa `"operating"`, un `facts` non passato diventa «non trovato».
3. **Copia regole che l'app ha cambiato.** Margine fisso al 20 % (oggi lo calcola `computeMarginOfSafety`, fra 15 e 40); il JSON «come primissima cosa» con `fairValue` scritto dal modello (oggi il modello dichiara `intrinsic` e il prezzo d'acquisto lo scrive il server); un agente solo che cerca, valuta e scrive (oggi quattro richieste, cinque valutazioni con la mediana, tre fasi per lente); il «consenso» (oggi `lensRange`, le lenti sono fuori dal numero).
4. **Salverebbe in produzione righe che l'app non sa leggere.** `db.analysis.create` con poche colonne: senza `resultJson`, `currency`, `priceCurrency`, `updateNotesMd` e senza il blocco `run`. Su una riga così `readValuation` (`lib/report/valuation-read.ts:103`) non dà verdetto (`sameCurrency(x, null)` è falso) né affidabilità (`run` nullo).
5. **La ricerca del passo 1b chiama l'API a pagamento** (`getAiClient` → `new Anthropic({ apiKey })`, `lib/ai/client.ts:12`): 1,07–1,66 $ a titolo, contro la decisione di fare il giro sull'abbonamento (D-225).
6. **La logica che chiude una valutazione non si può chiamare da fuori**: sta in funzioni non esportate di `lib/ai/deep-value-phases.ts`, un modulo `server-only` che parla con l'API (`largestCurrencyGroup` :341, `judgmentsOf` :371, `marketCapOf` :384, `pricedValuation` :394, `failedGatesOf` :411, `methodRuleText` :234); lo stesso per le lenti nella route (`buildBaseGatesText` :112, `buildOwnGatesText` :142, `asSaved` :379, `reconcileMessages` :428 di `app/api/ai/deep-value/verify/route.ts`).
7. **L'unica misura del consumo** è del contratto vecchio (riga 23 del comando: 16 agenti, circa 2,85 milioni di token, 53 minuti).

## 2. Obiettivo e criteri

Il comando produce un'analisi **indistinguibile nei numeri e nella forma** da una dell'app, perché i prompt, i controlli, la mediana, il margine e le scritture sono le funzioni dell'app; di suo ha solo chi scrive il testo (agenti della sessione al posto dell'API).

| # | Criterio | Prova |
|---|---|---|
| A1 | La chiusura di una valutazione è una funzione pura sola, `closeValuation`, usata dall'app e dal comando | `__tests__/valuation-close.test.ts`; `git grep -n "pricedValuation\|largestCurrencyGroup" lib/ai/deep-value-phases.ts` → nessun esito |
| A2 | I testi scritti nei file di prompt sono byte per byte quelli dell'app | `__tests__/deep-value-requests.test.ts`: per ogni fase, `system` e `messages` della sua funzione (`updateRequest`, `valuationRequest`, `reportRequest` parte 1 e 2, `lensBlindRequest`, `lensReconcileRequest`, `lensFinalRequest`) sono uguali a quelli che l'app manda al modello; il golden `__tests__/deep-value-prompts-golden.test.ts` resta verde **senza rigenerarlo** |
| A3 | Una riga scritta dal comando si legge come una dell'app: verdetto, affidabilità, scheda del margine, controlli, intervallo delle lenti | `__tests__/deep-value-cli.test.ts` (su un database `file:` temporaneo): dopo `chiudi` delle quattro fasi (`update`, `valuation`, `report1`, `report2`) `readValuation` ha `verdict`, `reliability` e `marginOfSafety` non nulli; nel collaudo, la pagina |
| A4 | Senza `--produzione` nessuna scrittura lascia un database `file:` | `__tests__/deep-value-target.test.ts`: un URL non `file:` senza il flag lancia prima di aprire la connessione |
| A5 | Una fonte è «verificata» solo se il suo indirizzo è nel registro dei file scaricati | `__tests__/deep-value-cli.test.ts`: una fonte citata e non scaricata esce `verified: false` con l'avviso `source_unverified` |
| A6 | Il comando non chiama l'API | `git grep --untracked -n "getAiClient\|anthropicClient\|decideProfile(\|profile-decider\|tool-loop" scripts/deep-value` → nessun esito (il prompt del profilo sta in un modulo puro, § 4.1); per gli import di rimbalzo, `__tests__/deep-value-cli.test.ts` sostituisce `@/lib/ai/client`, `@/lib/ai/tool-loop` e `@/lib/ai/profile-decider` con moduli che lanciano all'import, e tutti i suoi casi restano verdi |
| A7 | Ogni titolo finito resta salvato; `--riprendi` riparte dalla prima fase che manca di una corsa interrotta partita da non più di un'ora; senza, il comando fa sempre un'analisi nuova | `stato` su una riga a metà nomina la fase; nel collaudo, il comando interrotto dopo la valutazione riprende dal report |
| A8 | Il comando misura il proprio consumo per titolo | `~/Documents/stock-analysis-runs/prove/consumi.jsonl` ha una riga per titolo (token, minuti, agenti) |
| A9 | La pagina dice chi ha prodotto l'analisi | sulla pagina dell'analisi un chip «Claude Code» quando `aiModel` comincia con `claude-code:`; `__tests__/produced-by.test.ts` (la funzione) e `__tests__/analysis-detail-body.test.tsx` (il chip) |
| A10 | Il testo del comando non contiene più una regola del modello | `git grep -n -i "mos\b\|20%\|consenso\|primissima" .claude/commands/deep-value.md` → nessun esito |
| A11 | Una ricerca senza i multipli storici o senza le stime non butta i bilanci: la sola parte fallita si richiede una volta a un agente nuovo, poi il comando prosegue senza, con l'avviso `research_part_skipped` sul dataset e la parte nominata nel resoconto; senza i bilanci il titolo si ferma (D-296) | `__tests__/deep-value-cli.test.ts`: `ricerca-chiudi` senza una parte esce con 1 e non salva, con `--salta <parte>` salva con l'avviso, con `--salta statements` esce con 1; nel collaudo, il passo «La parte saltata» |
| A12 | In un lotto nessun dataset nato prima del suo inizio si riusa: `--riusa-dataset` insieme a `--lotto` ferma il comando prima di ogni lavoro, con un messaggio che lo dice | `__tests__/deep-value-cli.test.ts`: `stato --lotto 1 --riusa-dataset` esce con 1 e `lotti.json` resta identico |

## 3. Decisioni

- **Dell'owner**: D-221 (prima spec, ribalta D-76); D-222 (database isolato; produzione solo con `--produzione` e un sì); D-225 (il giro si fa col comando; ogni titolo finito si salva; si parte da uno per misurare); D-268 (il comando alla fine dice il passo successivo: qui la riga minima, la 23d la completa); D-296 (2026-12-26, precisa D-132 per il comando: se la ricerca trova i bilanci ma non i multipli storici o le stime, la sola parte fallita si richiede una volta a un agente nuovo; se fallisce ancora il comando prosegue senza, con l'avviso `research_part_skipped` sul dataset e nel resoconto; vale nei lotti e a mano; i bilanci restano obbligatori).
- **Adottate, ribaltabili**: T-216 (cinque agenti sullo stesso prompt; mediana, margine, controlli e scritture del codice; `aiModel` = `claude-code:<modello>`); T-217 (ricerca con agenti; verificata = nel registro dei file scaricati); T-218 (database isolato in `~/Documents/stock-analysis-runs/prove/prove.db`); T-244 (il piccolo controllo: due titoli fissi, ENI.MI e CE.MI).
- **Adottate qui**:
  - Il profilo lo decide un agente con lo stesso prompt del classificatore dell'app (`profileSource: "decider"`), non una chiamata a Haiku: zero API.
  - `ResearchMeta.model` resta l'id del catalogo che l'app userebbe (`RESEARCH_AI_SETTINGS.model`), perché il lettore dei dataset salvati valida quel campo; chi ha risposto sta in `servedBy` = `claude-code:<modello>`.
  - Le cartelle di lavoro stanno in `out/deep-value/<TICKER>/` (`out` è ignorata da git); i documenti scaricati in `out/deep-value/<TICKER>/docs/`, una cartella nata vuota (precisa T-217). I file di una corsa precedente passano in `out/deep-value/<TICKER>/precedenti/<aaaammgg-hhmmss>/` (2026-12-26).
  - In produzione l'utente è quello di `DEEP_VALUE_USER_EMAIL` (in `.env.local`, mai nel repo) o, se manca, l'unico utente della tabella; con più utenti e senza la variabile lo script si ferma.
  - Che cosa resta da fare in un lotto lo calcola `stato --lotto <N>`, una funzione di `commands.ts` provata da un test, non la procedura del comando.
  - Gli script li lancia la sessione principale; ogni agente scrive da sé il file della propria risposta, e la sessione passa i percorsi senza ricopiarla (2026-12-26).
  - `avvia` rifiuta una quotazione più vecchia di 30 minuti; `scarica` ha un tempo massimo di 60 secondi (2026-12-26).
  - `--riprendi` vale un'ora dall'avvio della corsa, come il «Riprova» dell'app (`RUN_RESUME_WINDOW_MS`); oltre si fa un'analisi nuova (2026-12-26).
  - Il sì per `--produzione` lo chiede la procedura del comando, non lo script: `prepara --produzione` mostra l'host senza collegarsi, `--confermato` si lancia dopo il sì (2026-12-26).
  - `--riusa-dataset` e `--lotto` non stanno insieme: il comando esce con 1 e lo dice. In un lotto decide `stato --lotto`, che riusa solo un dataset nato dopo `iniziati[N]` (2026-12-26).
  - Ricerche, letture e durata della ricerca si registrano per parte, una voce ciascuna, scritta dagli script e mai da un agente: le letture dal registro dei file scaricati, ricerche e durata col comando `misura`, dal riepilogo dell'agente. Un numero che il riepilogo non dà vale 0, non si stima (2026-12-26).
  - L'isolamento di un agente da CLAUDE.md e dalla memoria è l'istruzione nella sua definizione (§ 4.3), e nient'altro (2026-12-26).

## 4. La soluzione

### 4.1 Moduli puri nuovi (nessun `server-only`)

**`lib/report/valuation-close.ts`** — la chiusura, spostata com'è da `lib/ai/deep-value-phases.ts` (la logica non cambia di una riga: cambia solo che legge da un contesto esplicito invece che da `PhaseContext`).

```ts
import type { AnalystResult } from "@/components/report/types";
import type { GroundedFinancials, ValuationProfile } from "@/types/grounding";

export type ValuationCandidate = { index: number; result: AnalystResult; memo: string; stopReason: string | null };

export type CandidateFailure = "refusal" | "max_tokens" | "no_valuation";

/** What one valuation answer is worth: the checks runOneSample made after the model's turn. */
export function candidateFromText(text: string, stopReason: string | null, index: number): ValuationCandidate | CandidateFailure {
  const result = parseDeepValueJson(text);
  const full = hasFullTriple(result);
  const end = classifyValuationEnd({ stopReason, hasTriple: full });
  if (end.kind === "failed") return end.reason === "refusal" || end.reason === "max_tokens" ? end.reason : "no_valuation";
  if (!full || !result.currency.trim() || !hasDeclaredIntrinsic(result)) return "no_valuation";
  return { index, result, memo: stripJsonBlock(text).trim(), stopReason };
}

export type CloseContext = {
  extract: GroundedFinancials;
  currentPrice: number;
  currency: string;
  /** The web update's notes of the row: the facts the gates read. */
  updateNotesMd: string | null;
  profile: ValuationProfile;
};

export type ClosedValuation = { result: AnalystResult; memo: string; mosPercent: number; chosenIndex: number };

/** The run's valuation from its samples: the largest group in one currency, the median one, the
 *  margin the code computes, the failed gates. Null with fewer than `minValid` usable samples. */
export function closeValuation(candidates: ValuationCandidate[], ctx: CloseContext, minValid: number): ClosedValuation | null {
  const group = largestCurrencyGroup(candidates);
  const picked = pickMedianSample(group, minValid);
  if (!picked) return null;
  const { chosen, samples } = picked;
  const priced = pricedValuation(ctx, chosen, group, samples);
  const failedGates = failedGatesOf(ctx, priced.result, priced.percent);
  return {
    result: { ...priced.result, run: { samples, failedGates, profile: ctx.profile } },
    memo: chosen.memo,
    mosPercent: priced.percent,
    chosenIndex: chosen.index,
  };
}
```

`largestCurrencyGroup`, `judgmentsOf`, `marketCapOf`, `pricedValuation`, `failedGatesOf` si spostano qui, private, con `ctx.extract` al posto di `ctx.grounding.extract`, `ctx.updateNotesMd` al posto di `ctx.claimed.updateNotesMd`, `ctx.profile` al posto dell'argomento. `runValuationPhase` (`deep-value-phases.ts:419`) diventa: raccoglie gli `outcomes` come oggi, poi `closeValuation(candidates, { extract: ctx.grounding.extract, currentPrice: ctx.currentPrice, currency: ctx.currency, updateNotesMd: claimed.updateNotesMd, profile }, Math.min(count, MIN_VALID_SAMPLES))`; se è `null` → `failedValuation(outcomes)` come oggi; altrimenti `finishValuationPhase(claimed, closed)`. `runOneSample` chiama `candidateFromText` dopo il turno e tiene per sé il log, la scadenza e il `catch`. La riga di log di un campione resta quella di oggi, col JSON anche quando il campione è scartato: `runOneSample` chiama `parseDeepValueJson` per quella sola riga. `runValuationPhase` tiene l'avviso sul memo troncato, leggendo `closed.memo.length`, e rende lo stop reason del campione scelto: `candidates.find((c) => c.index === closed.chosenIndex)?.stopReason ?? "unknown"`.

**`lib/ai/deep-value-requests.ts`** — che cosa si manda al modello in ogni fase, senza il client. È il punto dove l'app e il comando leggono lo stesso testo.

```ts
export type RequestText = { system: string; messages: { role: "user" | "assistant"; content: string }[] };

export type RunTexts = {
  ticker: string;
  companyName: string;
  language: string;
  currentDate: string;       // come phaseContext: claimed.createdAt in en-US lungo
  currentPrice: number;
  currency: string;
  grounding: GroundingPromptContext;
  updateNotesMd: string | null;
  resultJson: string | null;
  valuationMemo: string | null;
  reportMd: string;
  mosPercent: number;
};

export function methodRuleText(grounding: GroundingPromptContext, profile: ValuationProfile, updateNotes: string): string;
export function updateRequest(run: RunTexts): RequestText;
export function valuationRequest(run: RunTexts, profile: ValuationProfile): RequestText;
/** `part` 1: the first half; 2: the continuation, with the first half as the assistant turn. */
export function reportRequest(run: RunTexts, part: 1 | 2): RequestText;
```

I corpi sono le chiamate ai builder che oggi stanno dentro `runUpdatePhase` (:166), `valuationParams` (:241) e `runReportPart` (:452), con gli stessi argomenti; le tre fasi dell'app costruiscono `system` e `messages` chiamando queste funzioni e aggiungono ciò che è solo dell'API (`modelBase`, `max_tokens`, `tools`, `buildPromptCacheParam`).

**`lib/ai/lens-requests.ts`** — lo stesso per le lenti: `buildBaseGatesText`, `buildOwnGatesText`, `asSaved`, `reconcileMessages`, `storedBlind(lens: LensContext): StoredBlind | null` e `type StoredBlind` escono dalla route `verify` e diventano esportate, con il tipo `LensContext` accanto. `LensContext` (esportato) = i campi di oggi meno `id`, `userId`, `phase` e `aiSettings`; la route tiene per sé `type LensRun = LensContext & { id: string; userId: string; phase: LensPhase; aiSettings: AiSettings }`, che usano le sue tre fasi. Ci passa anche la nota che `runReconcilePhase` accoda quando la Fase 1 non ha dato un impegno, `degradedBlindNote(isItalian: boolean): string` (il testo di oggi nelle due lingue), che la route importa. In più:

```ts
export function lensBlindRequest(lens: LensContext): RequestText;
export function lensReconcileRequest(lens: LensContext, blind: StoredBlind | null): RequestText;
export function lensFinalRequest(lens: LensContext, blind: StoredBlind | null, critiqueMd: string): RequestText;
```

In più `buildLensContext(input: { row: LensRow; angle: AnalystAngle; language: string; grounding: { extract; warnings; researchNotes }; quote: Phase1Quote; currentDate: string }): LensContext | null`: è il corpo di `prepareLens` (:211-330) dopo le letture, con profilo, `methodRuleText`, `baseGatesText` e i prompt. Risponde `null` solo quando `buildGroundingPromptContext` lancia (lo stesso `try/catch` di oggi, attorno a quella sola chiamata): la route risponde il 400 di oggi, il comando esce con 1. Con `quote` nullo il prezzo è `undefined` e la valuta `""`; il ticker dei prompt è `row.ticker`. La route la importa e tiene per sé letture, quotazione e impostazioni; i suoi test (`__tests__/verify-route.test.ts`) restano verdi senza modifiche agli esiti attesi.

**`lib/ai/profile-prompt.ts`** (puro, nuovo: `lib/ai/profile-decider.ts` importa `anthropicClient` e il comando non deve portarselo dietro): `profileDeciderPrompt(input: { ticker: string; companyName: string }): { system: string; user: string }` (il testo che oggi sta dentro `decideProfile`) e `profileFromAnswer(raw: unknown): ProfileFields` (ciò che oggi `decideProfile` fa della risposta dello strumento `set_profile`: `known`, `profile`, `reason` tagliata da `clipReason`; `known: false`, un profilo fuori lista o una forma sbagliata danno `UNDECIDED`, cioè `profileSource: "default"`). `decideProfile` le usa entrambe; il comando aggiunge al messaggio dell'agente la riga «Answer with one JSON object and nothing else: { "known": true|false, "profile": "${VALUATION_PROFILES.join("|")}", "reason": "<one sentence>" }», con l'elenco dei profili costruito da `VALUATION_PROFILES` (`types/grounding.ts`) e mai scritto a mano, e passa la risposta a `profileFromAnswer`. Se la risposta del classificatore dà `profileSource: "default"`, `ricerca-prompt <T> statements` esce con 1 e lo dice: la procedura prende il profilo da `"profili"` del lotto o lo chiede all'owner, lancia `profilo <T> <profilo>` e riprova. Su un dataset riusato con `profileSource: "default"` fa lo stesso con `--dataset` prima di `avvia` (dalla 11 `avvia` si ferma anche da sé).

**`lib/report/produced-by.ts`**

```ts
const COMMAND_PREFIX = "claude-code:";
/** The model a `/deep-value` session ran on, or null for an analysis the app's own API calls made. */
export function producedByCommand(aiModel: string | null | undefined): string | null {
  return aiModel?.startsWith(COMMAND_PREFIX) ? aiModel.slice(COMMAND_PREFIX.length) || "?" : null;
}
export const commandModelId = (sessionModel: string) => `${COMMAND_PREFIX}${sessionModel}`;
```

### 4.2 Gli script: `scripts/deep-value/`

Si lanciano dalla radice con `npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/deep-value/cli.ts <comando> …`. `scripts/tsconfig.scripts.json` (nuovo, tracciato) estende `../tsconfig.json` e **riscrive `paths` per intero** (in un tsconfig che estende, `paths` sostituisce quello del padre, e i percorsi sono relativi al file): `"paths": { "@/*": ["../*"], "server-only": ["../vitest.server-only-stub.ts"] }` (la ricetta di `doc/guide/collaudo.md` § 6, finora da riscrivere a mano ogni volta).

`scripts/deep-value/target.ts` — **il solo posto che decide dove si scrive**. Va chiamato PRIMA di importare `lib/db.ts`, che legge `TURSO_DATABASE_URL` all'import (`lib/db.ts:5-8`); per questo `cli.ts` importa i moduli dell'app con `await import()` dopo `useTarget`.

```ts
export type Target = { kind: "prove" | "produzione"; url: string; proveDir: string };

export type TargetOptions = {
  /** Where the isolated database and the exports live. Default: DEEP_VALUE_PROVE_DIR, else ~/Documents/stock-analysis-runs/prove. */
  proveDir?: string;
  /** The folder whose .env and .env.local name production. Default: the repo root. A test passes an empty one. */
  envDir?: string;
};

export function defaultProveDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.DEEP_VALUE_PROVE_DIR ?? path.join(os.homedir(), "Documents", "stock-analysis-runs", "prove");
}

/** Fixes the database for this process. Without `--produzione` it is always the isolated file;
 *  with it, the URL the env names, and never a local file passed off as production. */
export function useTarget(argv: string[], env: NodeJS.ProcessEnv = process.env, options: TargetOptions = {}): Target {
  const proveDir = options.proveDir ?? defaultProveDir(env);
  if (!argv.includes("--produzione")) {
    const url = `file:${path.join(proveDir, "prove.db")}`;
    env.TURSO_DATABASE_URL = url;
    env.TURSO_AUTH_TOKEN = "";
    env.DATABASE_URL = url;
    return { kind: "prove", url, proveDir };
  }
  // Precedence: the process environment, then .env.local, then .env, as in Next.js.
  // Every variable missing from `env` is filled in; the scripts use TURSO_* and DEEP_VALUE_USER_EMAIL.
  loadEnvFiles(env, options.envDir);
  const url = env.TURSO_DATABASE_URL;
  if (!url || url.startsWith("file:")) throw new Error("--produzione: TURSO_DATABASE_URL manca o è un file locale");
  return { kind: "produzione", url, proveDir };
}

/** Every write goes through here: an URL that is not a file needs the flag. */
export function assertWritable(target: Target, argv: string[]): void {
  if (!target.url.startsWith("file:") && !argv.includes("--produzione")) {
    throw new Error("scrittura rifiutata: il database non è un file locale e manca --produzione");
  }
}
```

`loadEnvFiles(env, envDir = radice del repo)` legge `.env`, poi `.env.local` che ne sostituisce i valori, e scrive in `env` solo le variabili che lì non ci sono.

Ogni comando è una funzione esportata da `scripts/deep-value/commands.ts` che riceve `{ target, workDir }` (`workDir` = `out/deep-value` di default) e i suoi argomenti; `cli.ts` legge `argv`, chiama `useTarget` e la funzione, stampa il JSON su stdout e niente altro (gli errori su stderr con uscita 1). I test chiamano le funzioni con una cartella temporanea: nessun test tocca la cartella vera delle prove.

`resolveUserId(target): Promise<string>` in `commands.ts` è il solo posto che dice di chi sono le righe: sul database isolato `prove@example.test`, in produzione la regola di § 3; se l'utente manca, lancia («lancia prima `prepara`»). La chiama ogni comando che legge o scrive righe; `prompt`, `chiudi`, `esporta` cercano l'analisi per id e per quell'utente, e se non c'è escono con 1.

**La regola di ogni `chiudi`: prima si legge e si valida tutto, poi si scrive.** Un file che manca, un marcatore assente, meno di tre campioni validi escono con 1 **senza toccare la riga**, che resta ripetibile.

Per `update`, `report1`, `report2` e `lens-reconcile` il testo che si valida e si salva è quello dopo il marcatore della fase (`NOTES_START_MARKER`, `REPORT_START_MARKER`, `CRITIQUE_START_MARKER`), ottenuto con `createStreamGate(marker).push(testo)` (`lib/ai/stream-gate.ts`, puro), come fa l'app: il marcatore e ciò che lo precede non arrivano alla riga. Un marcatore assente o un testo vuoto dopo il marcatore escono con 1.

| Comando | Che cosa fa | Funzioni dell'app |
|---|---|---|
| `prepara` | Senza `--produzione`: crea `proveDir`, applica `prisma migrate deploy` con `DATABASE_URL` sul file (come `e2e/prepare-db.ts`, senza cancellare né seminare), crea l'utente `prove@example.test` se manca (password generata, scritta in `proveDir/accesso.txt`) e stampa `{ target, userId }`. Con `--produzione`: stampa `{ target, host }` ed esce senza aprire connessioni. Con `--produzione --confermato`, che il comando lancia solo dopo il sì: per prima cosa controlla che il database abbia lo schema di questo codice, con `checkSchema(db)` di `commands.ts`: per ogni modello del client Prisma (`Prisma.ModelName`) un `findFirst()` senza `select`, in sola lettura. Se una lettura fallisce perché manca una colonna o una tabella (codici Prisma `P2022` e `P2021`) esce con 1 e dice: «Il database di produzione è indietro rispetto a questo codice: manca {colonna o tabella}. Applica prima la migrazione (AGENTS.md § Prisma 7 + Turso).» Una colonna in più nel database non è un errore. Poi risolve l'utente e stampa `{ target, host, userId }` | — |
| `quotazione <T>` | Scrive solo `out/deep-value/<T>/quote.json`, con `fetchedAt` (istante ISO), e non sposta niente. Si lancia in testa a ogni ricerca e sempre prima di `avvia` | `getQuote` |
| `scarica <T> <url> [--parte <parte>]` | Scarica in `docs/<n>-<sha8>.<ext>` (solo `http(s)`, al più 80 MB, tempo massimo 60 s, i rinvii si seguono), aggiunge una riga a `docs/registro.jsonl` `{ part, url, finalUrl, file, sha256, bytes, contentType, fetchedAt }` (`part`: `statements`, `market` o `estimates`, `null` senza `--parte`; `url` chiesto, `finalUrl` d'arrivo), stampa il percorso. Una parte che non è una delle tre esce con 1 prima di scaricare. Uno stato fuori da 2xx, un corpo vuoto, il tempo scaduto o più di 80 MB escono con 1 e non lasciano né file né riga nel registro | — |
| `ricerca-prompt <T> <parte>` | Scrive `research/<parte>.system.md` e `.user.md`. **`profile`**, il primo passo di ogni ricerca nuova: sposta `docs/` e `research/` in `precedenti/<aaaammgg-hhmmss>/` e ne crea due vuote; poi legge `userChosenProfile`: se c'è, scrive `research/profile.json` da quello, stampa `{ agente: false }` e l'agente non serve; altrimenti scrive il prompt del classificatore. **`statements`** risolve il profilo: `research/profile.json` se c'è già, altrimenti `profileFromAnswer` sulla risposta dell'agente (`research/profile.answer.json`; un JSON che non si legge vale come non deciso), che scrive in `profile.json` come `ProfileFields` (`{ profile, profileSource, profileReason }`); esce con 1 se mancano entrambi i file, o se il profilo esce non deciso (`profileSource: "default"`), senza scrivere `profile.json`; passa `profile` a `buildResearchSystemPrompt`. **`market`** ed **`estimates`** leggono i bilanci da `research/statements.md` come `ricerca-chiudi` | `buildResearchSystemPrompt`, `buildResearchUserPrompt`, `buildResearchPartUserPrompt`, `userChosenProfile`, `profileDeciderPrompt`, `profileFromAnswer` |
| `profilo <T> <profilo> [--dataset <id>]` | Scrive il profilo scelto dall'owner. Senza `--dataset`, prima dei bilanci: `research/profile.json` = `{ profile, profileSource: "user", profileReason: null }`, che `ricerca-chiudi` salva nel dataset. Con `--dataset`, su un dataset riusato: `assertWritable`, poi `setDatasetProfile`; esce con 1 se risponde `false`. Un profilo fuori da `VALUATION_PROFILES` esce con 1 | `setDatasetProfile` |
| `misura <T> <parte> --ms <n> [--ricerche <n>]` | Scrive in `research/stats.json` la voce della parte, `{ "<parte>": { searches, durationMs } }`, lasciando le altre due; un secondo lancio sulla stessa parte la sostituisce. La sessione lo lancia quando l'agente della parte ha finito, coi numeri del suo riepilogo: `--ms` la durata, `--ricerche` le chiamate a `WebSearch`, omesso quando il riepilogo non le conta a parte (la voce porta 0). Una parte che non è una delle tre, un numero negativo o non intero escono con 1 | — |
| `ricerca-chiudi <T> --modello <m> [--salta <parte>]…` | Senza `--modello` esce con 1, come `avvia`; `--salta statements` e una parte sconosciuta escono con 1. Una parte in `--salta` (`market`, `estimates` o tutte e due) ha il record `{ status: "skipped" }` e il suo file non si legge. Delle altre legge `research/<parte>.md`, e poi `research/profile.json` già risolto (ne mette i tre campi nel record dei bilanci, senza ripassarlo da `profileFromAnswer`) e `research/stats.json`; per ogni parte letta `lastJsonFence` → `JSON.parse` → `preprocessResearchOutput` → (bilanci) `hasNoFinancialRows` → `RESEARCH_PART_SCHEMAS[parte].safeParse`, come `runPart` della route; un file che manca, un recinto assente, un JSON non valido o rifiutato dallo schema escono con 1, senza scrivere niente, dopo aver provato tutte le parti lette: il messaggio nomina ogni parte fallita col suo motivo. Una parte valida ma vuota è riuscita, come nell'app. Di ogni riga del registro ricontrolla che il file esista e che `sha256` e `bytes` tornino: una riga che non torna non entra in `seenUrls` ed è nominata nell'uscita (`scartate`). Costruisce i record delle parti lette (`ResearchPartRecord`, `status: "done"`) con `seenUrls` = `url` e `finalUrl` di **tutte** le righe buone del registro, qualunque sia la loro parte, **passati da `normalizeUrl`** (`lib/ai/research-to-dataset.ts:46`, la stessa che usa il confronto): `combineResearchParts` li unisce comunque, e una fonte scaricata per una parte poi saltata resta verificata; `fetches` = il numero delle righe buone con quella `part` (una riga con `part` nullo vale per le fonti ma non si conta in nessuna parte); `searches` e `durationMs` dalla voce della parte in `stats.json` (0 se la voce o il file manca); `servedBy` = `commandModelId(m)`. Così `researchPartsSummary` scrive in `ResearchMeta` una riga per parte e la loro somma, come per una ricerca dell'app. Poi come `closeRun` della route: `combineResearchParts` → per ogni parte in `skipped` l'avviso `{ code: "research_part_skipped", severity: "info", fiscalYear: null, detail: <parte> }`, che nell'app aggiunge `closeRun` e non la funzione condivisa → `fillSharesFromQuote` → `saveFinancialDataset` (solo i codici di `DATASET_WARNING_CODES`) → rilettura → `computeDatasetAnchors`. Stampa `{ datasetId, warnings, unverified, scartate, saltate }` (`saltate`: le parti saltate) | quelle nominate, `researchPartsSummary` |
| `avvia <T> <datasetId> --modello <m>` | Esce con 1 se `quote.json` manca o se `fetchedAt` ha più di 30 minuti. Sposta `phases/` in `precedenti/<aaaammgg-hhmmss>/` e ne crea una vuota (una ripresa non chiama `avvia` e la ritrova). `startAnalysisRun` con `aiModel: commandModelId(m)`, `aiEffort: "high"`, `aiThinking: true`, prezzo e valuta di `quote.json`, lingua «Italiano». Scrive `out/deep-value/<T>/run.json` con l'handle `{ id, userId, runStartedAt }` e stampa `{ analysisId }` | `startAnalysisRun` |
| `prompt <analysisId> <fase>` | Scrive `phases/<fase>.system.md` e `.messages.json`. Fasi: `update`, `valuation`, `report1`, `report2`, `lens-blind:<angolo>`, `lens-reconcile:<angolo>`, `lens-final:<angolo>`. Nel nome dei file `:` diventa `-` (`phases/lens-blind-skeptic.system.md`: su Windows i due punti nasconderebbero il file); l'argomento del comando resta coi due punti. Per `lens-blind` legge la quotazione e la salva in `phases/lens-<angolo>.quote.json`: è quella che l'agente legge e che `chiudi` scrive come `phase1Quote` | `updateRequest`, `valuationRequest`, `reportRequest(run, 1 \| 2)`, `buildLensContext` + `lens*Request`; `buildGroundingPromptContext` con gli stessi sette argomenti di `phaseContext` (route `deep-value` :177) |
| `chiudi <analysisId> <fase> <file…>` | **update**: controlla il marcatore `<!--notes-->` e `parseUpdateFacts`, poi `finishUpdatePhase` **con l'handle di `run.json`** (nessun claim: `startAnalysisRun` lascia la richiesta in corso, e un claim subito dopo risponderebbe «run still in progress»). **valuation**: un file per campione, `candidateFromText` ciascuno, `closeValuation(…, MIN_VALID_SAMPLES)`; se è `null` esce con 1; altrimenti `claimRunPhase(userId, id, "valuation")` e `finishValuationPhase`. **report1**: `claimRunPhase(…, "report1")`, `finishReportPart({ reportMd, last: false })`. **report2**: `claimRunPhase(…, "report2")`, unisce le due metà come `runReportPart` (`${riga.reportMd}\n\n${seconda}`), `withResultFence`, `finishReportPart({ last: true })`. **lens-…**: nessun claim (le lenti girano su un'analisi `done`): `readLensRow`, controllo `runStatus === "done"`, poi per fase. **lens-blind**: `pickBlindCommitment` → `sanitizeDeepValueResult` → `hasFullTriple && hasDeclaredIntrinsic` → `asSaved` → `saveLensBlind` (con `rationale` e la quotazione salvata da `prompt`); un impegno senza terna completa o senza `intrinsic` non è un errore: si salva `null`, come `runBlindPhase`, e lo stdout dice `degraded: true`; esce con 1 solo se il file manca o è vuoto. **lens-reconcile**: se il testo dopo il marcatore, passato da `stripJsonBlock`, è vuoto esce con 1 senza scrivere; se l'impegno sulla riga è `null` si accoda `degradedBlindNote(isItalian)`; poi `saveLensCritique(…, stripJsonBlock(testo), blindJson letto)`. **lens-final**: `parseDeepValueJson` → `hasFullTriple && hasDeclaredIntrinsic` (se no esce con 1 senza scrivere, come l'app) → `saveLensResult(…, asSaved(…), valuta dell'analisi)`. Dopo un impegno `null` il prezzo di `lens-reconcile` e `lens-final` si legge da `phases/lens-<angolo>.quote.json`. Stampa che cosa ha scritto (per la valutazione: campione scelto, margine, controlli falliti) | quelle nominate |
| `stato [<T>…] [--lotto <N>] [--riusa-dataset]` | Con `--lotto` e `--riusa-dataset` insieme esce con 1 prima di leggere o scrivere qualunque cosa e dice: «`--riusa-dataset` non vale in un lotto: un dataset nato prima dell'inizio del lotto non si riusa». Senza `--lotto`, `--riusa-dataset` non cambia l'uscita. Per ogni titolo: dataset più recente (col suo `profileSource` e con `saltate`, le parti dei suoi avvisi `research_part_skipped`), ultima analisi, lenti fatte e `da`, che cosa fare con `--riprendi`: la fase (`runPhase`) dell'ultima corsa non finita se è partita da non più di un'ora (`retryPlanOf`, sul `createdAt` della riga), oltre `"analisi"` se c'è un dataset di meno di sette giorni e `"ricerca"` se no; lo stesso per un titolo senza nessuna analisi (`"analisi"` con un dataset di meno di sette giorni, altrimenti `"ricerca"`); `null` se l'ultima analisi è finita. Con `--lotto` i titoli sono quelli di `proveDir/lotti.json`: scrive `iniziati[N]` se manca e stampa `{ daFare, fatti, fermati }` con le regole di § 4.4 punto 1 (`daFare`: `{ ticker, da, analysisId?, datasetId?, lenti?, profilo? }`, con `profilo` preso da `"profili"` del file e `da` = `"ricerca"`, `"analisi"` (c'è un `datasetId` nato dopo `iniziati[N]` e di meno di sette giorni; un dataset nato prima non conta, nemmeno di un'ora), la fase da riprendere di `analysisId`, o `"lenti"` con gli angoli che mancano; `fatti`: i ticker; `fermati`: `{ ticker, rilievo }`) | `latestFinancialDataset`, `retryPlanOf`, `lensProgressOf` |
| `esporta <analysisId>` | Solo sul database isolato (con `--produzione` il comando la salta e lo dice): scrive `proveDir/<T>-<aaaammgg>-<id>.json`. `exportAnalysis` di `scripts/comparison-run.ts` (:340) rifiuta ogni URL che non sia `file:` e scrive una nota sull'utente di prova: se ne estrae `exportRow(db, analysisId, { atPrice?, note, requests? }): Promise<object>` in `scripts/export-row.ts` (nuovo, con `lensesOf`; nessun import da `e2e/` né da `lib/ai/profile-decider.ts`): riceve il client già aperto, la nota e i record delle richieste (`[]` se mancano), e restituisce il contenuto; il file lo scrive chi chiama. `exportRow` aggiunge a `derived` `reliability: read?.reliability ?? null` (`null` su «non so valutarla»). La usano `exportAnalysis` di `comparison-run.ts`, che passa `readRecords(analysisId)`, e `commands.ts`, che non importa `comparison-run.ts` | `exportRow` |
| `confronta <T>` | Le ultime due analisi finite del titolo (`runStatus` `done`; le altre si saltano), una colonna ciascuna: metodo, ribassista/base/rialzista, margine, verdetto al prezzo salvato, affidabilità coi motivi, controlli falliti. Con una sola stampa quella e `precedente: null`; con nessuna esce con 1 | `readValuation` |
| `consumo <T> <json>` | Aggiunge a `proveDir/consumi.jsonl` `{ ticker, at, tokens, minutes, agents, phases }`, dal riepilogo di ciascun agente (token, durata), sommati dalla sessione, compresi gli agenti rilanciati | — |

Ogni comando che scrive chiama `assertWritable`. Nessun file di `scripts/deep-value` importa, nemmeno di rimbalzo, `lib/ai/client.ts`, `lib/ai/tool-loop.ts` o `lib/ai/profile-decider.ts`.

**Una riga del comando non si riprende dall'app.** Una corsa del comando interrotta resta `running` o `failed` con `aiModel` `claude-code:…`; il «Riprova» dell'app farebbe partire chiamate a pagamento sul modello salvato dell'utente lasciando il chip «Claude Code». Quindi: la route `deep-value`, su una continuazione (`{ analysisId }`) di una riga con `producedByCommand(aiModel)` non nullo, risponde 409 `{ error: "this run belongs to /deep-value: resume it there" }`. Il controllo sta nella route, in testa a `prepareContinuation`, PRIMA di `claimRunPhase`, che scrive (passata un'ora azzera note, valutazione, report e prezzo): legge `{ aiModel }` della riga dell'utente; una riga assente o di un altro utente prosegue e dà il 404 di oggi. Non sta dentro `claimRunPhase`, che usa anche il comando. `components/analysis-run-status.tsx` (il cui tipo `RunRow` guadagna `aiModel`) su quella riga non offre «Riprova» e mostra `t("runResumeWithCommand")` («Started by /deep-value: resume it with `/deep-value <ticker> --riprendi`» / «Avviata da /deep-value: riprendila con `/deep-value <ticker> --riprendi`»), con «Elimina» come oggi. `components/deep-value-panel.tsx`: se la riga di `?resume=` ha `producedByCommand(aiModel)` non nullo, nel riquadro della corsa interrotta al posto del pulsante di ripresa c'è `t("runResumeWithCommand")`.

### 4.3 Gli agenti: `.claude/agents/`

Quattro definizioni nuove, con gli strumenti chiusi nell'intestazione (un agente della valutazione che potesse cercare sul web non sarebbe più la valutazione dell'app, che non ha strumenti):

| File | Strumenti | Compito |
|---|---|---|
| `deep-value-ricerca.md` | `Read`, `Write`, `Bash`, `WebSearch`, `WebFetch` | Legge i due file di prompt della sua parte come contratto. Cerca i documenti primari, li scarica solo con `cli.ts scarica <T> <url> --parte <parte>` (la parte che la consegna gli dà), li legge a pagine con `Read` (indice, poi i prospetti: mai il documento intero), scrive la risposta intera, diario e blocco JSON, in `research/<parte>.md`. `Bash` gli serve solo per lanciare `cli.ts scarica`, e `docs/registro.jsonl` lo scrive solo quello script. Cita solo indirizzi che ha scaricato. `WebFetch` serve solo a trovare i documenti, mai a prenderne una cifra. Una pagina che non si scarica, o che scaricata è una pagina d'errore, non si cita: la cifra si cerca altrove o resta null, e lo si scrive in `notes` |
| `deep-value-nota.md` | `Read`, `Write`, `WebSearch`, `WebFetch` | Legge `phases/update.*`; al più 8 ricerche (`UPDATE_MAX_SEARCHES`); risponde col testo che il prompt chiede |
| `deep-value-testo.md` | `Read`, `Write` | Legge i file di prompt di una fase senza strumenti (il profilo, la valutazione, le due metà del report, i numeri finali di una lente) e risponde **solo** con ciò che il prompt chiede |
| `deep-value-lente.md` | `Read`, `Write`, `WebSearch` | La fase cieca e la riconciliazione di una lente, che ne scrive la critica: al più 5 ricerche per fase (`LENS_MAX_SEARCHES`) |

Il corpo di ogni definizione dice: «il file `.system.md` è il tuo prompt di sistema, `.messages.json` (per la ricerca e il profilo `.user.md`) la conversazione: rispondi all'ultimo messaggio dell'utente esattamente come lì è scritto; non aggiungere premesse né commenti». E ancora: «Leggi solo i file nominati nella consegna (l'agente della ricerca anche quelli che ha scaricato in `docs/`). CLAUDE.md, la memoria e ogni altro file del repo o di `out/` non fanno parte del prompt: non usarli e non citarli. Scrivi la risposta intera nel file indicato nella consegna e chiudi col solo percorso di quel file».

Tutti e quattro gli agenti hanno `Write` per scrivere un solo file: la propria risposta intera, al percorso che la sessione indica (`research/<parte>.md` per la ricerca, `research/profile.answer.json` per il profilo, `phases/<fase>.answer.md` per le fasi, coi due punti che diventano `-`, e `phases/valuation.<n>.answer.md` per la valutazione); il messaggio finale dell'agente è solo quel percorso. La sessione non ricopia mai una risposta: passa i percorsi a `chiudi`.

### 4.4 Il comando: `.claude/commands/deep-value.md`, riscritto

Argomenti: `TICKER [TICKER…] [--produzione] [--senza-lenti] [--riusa-dataset] [--riprendi] [--lotto N]`. `--riusa-dataset` e `--lotto` non stanno insieme. Il testo è una procedura, senza regole del modello:

1. `prepara`, poi `stato` dei titoli, a cui la procedura passa `--lotto` e `--riusa-dataset` come li ha ricevuti: se esce con 1 il comando riporta il messaggio e si ferma. Con `--produzione`: `prepara --produzione`, si mostra l'host e che cosa si scriverà, si chiede un sì; dopo il sì `prepara --produzione --confermato`, poi `stato`. Senza quel sì nessun altro script parte.
   - **Di norma il comando fa un'analisi nuova per ogni titolo, anche se ne esiste una finita** (è ciò che serve al piccolo controllo e alle prove delle spec seguenti).
   - Con `--riprendi` riparte dalla fase che manca dell'ultima corsa non finita del titolo se è partita da non più di un'ora (il campo `da` di `stato`); oltre, prezzo e nota web sono vecchi: lo dice e fa un'analisi nuova, riusando un dataset di meno di sette giorni. Un titolo senza nessuna analisi ne fa una nuova allo stesso modo. Non fa niente se l'ultima è finita.
   - Con `--lotto N` chiama `stato --lotto N`, che legge `proveDir/lotti.json` (`{ "lotti": { "<N>": ["<TICKER>", …] }, "iniziati": { "<N>": "<istante ISO>" }, "fermati": { "<TICKER>": "G-<n>" }, "profili": { "<TICKER>": "<profilo>" } }`; `N` è una stringa: `0`…`5`, `5b`, `c1`, `c2`; il file lo scrive la 17), scrive `iniziati[N]` la prima volta e salta i titoli **fatti**: quelli la cui ultima analisi nata dopo `iniziati[N]` è finita con le tre lenti o, dalla 11, è «non so valutarla»; salta anche i titoli in `fermati` e li nomina nel resoconto col numero del rilievo; a una finita con lenti mancanti fa le sole lenti che mancano; non riprende una corsa interrotta da più di un'ora (ne fa una nuova); una corsa nuova riusa il dataset solo se è nato dopo `iniziati[N]` e ha meno di sette giorni (`da: "analisi"`), altrimenti rifà la ricerca (`da: "ricerca"`); se il classificatore non conosce la società prende il profilo da `"profili"` (il campo `profilo` della voce di `daFare`) e lo salva come scelto dall'utente col comando `profilo`; se lì non c'è, lo chiede all'owner.
2. Per ogni titolo, i tre passi che seguono. La sessione principale lancia ogni comando di `cli.ts`; nessun workflow copre più di un passo. Gli agenti di uno stesso passo (i cinque della valutazione, i tre angoli di una fase delle lenti, `market` ed `estimates`) partono insieme, con lo strumento degli agenti o con un workflow di quel solo passo; portano il modello della sessione, effort `high`. A `ricerca-chiudi` e ad `avvia` la procedura passa lo stesso `--modello`, l'id del modello della sessione.
   - **ricerca** (saltata con `--riusa-dataset` se `stato` trova un dataset, e in un lotto o con `--riprendi` quando `da` è `"analisi"`): `quotazione`; `ricerca-prompt <T> profile` → agente del profilo (`deep-value-testo`), la cui risposta va in `research/profile.answer.json` (nessun agente se il comando stampa `{ agente: false }`); solo dopo `ricerca-prompt <T> statements` → agente dei bilanci (se esce con 1 per un profilo non deciso: `profilo <T> <profilo>`, § 4.1, e si riprova); poi `market` ed `estimates` in parallelo, coi prompt costruiti sui bilanci; dopo ciascun agente dei tre, `misura <T> <parte>`; `ricerca-chiudi`. Se i bilanci mancano, non hanno righe o lo schema li rifiuta: il titolo si ferma col motivo, come la route. Se `ricerca-chiudi` nomina `market` o `estimates` (il file manca o non è valido), la sola parte fallita si richiede una volta: `ricerca-prompt <T> <parte>` → un agente nuovo → `misura` → `ricerca-chiudi`; se quella parte fallisce ancora si prosegue senza, con `ricerca-chiudi <T> --salta <parte>` (una volta per ciascuna parte fallita due volte). Vale allo stesso modo in un lotto e su un titolo lanciato a mano: il comando non chiede niente.
   - **analisi**: `quotazione` (sempre: dopo una ricerca, con `--riusa-dataset` e quando `da` è `"analisi"`, perché l'app prende la quotazione all'avvio della valutazione); su un dataset riusato con `profileSource: "default"`, `profilo <T> <profilo> --dataset <id>`; poi `avvia`; `prompt update` → agente della nota → `chiudi update`; `prompt valuation` → **cinque** agenti `deep-value-testo` in parallelo sullo stesso prompt → `chiudi valuation` coi cinque file (con meno di tre campioni validi si ferma, come l'app); `prompt report1` → un agente → `chiudi report1`; `prompt report2` (porta la prima metà come turno dell'assistente, come nell'app) → un agente → `chiudi report2`.
   - **lenti** (saltate con `--senza-lenti`): in parallelo fra angoli e in fila fra fasi: `prompt lens-blind` → `deep-value-lente` → `chiudi`; `prompt lens-reconcile` → `deep-value-lente` → `chiudi`; `prompt lens-final` → `deep-value-testo` → `chiudi`.
   - `esporta`; `consumo` coi token e i minuti, dal riepilogo di ciascun agente (token, durata), sommati dalla sessione.
3. Il resoconto: per titolo, la tabella di `confronta` (metodo, tre valori, margine, verdetto al prezzo salvato, affidabilità coi motivi, controlli falliti), le fonti non verificate, le parti della ricerca saltate (`saltate` di `ricerca-chiudi`, col motivo dell'ultimo fallimento, o di `stato` su un dataset riusato: «multipli storici e concorrenti non raccolti», «stime non raccolte»), ciò che gli agenti della ricerca hanno scritto in `notes` (cifre non trovate, pagine non scaricate), letto da `research/<parte>.md` quando la corsa ha fatto la ricerca. In coda, la riga del passo successivo: «Aperta su `/analyses/<id>`» (la 23d la sostituisce col «prossimo passo» calcolato).
4. Il piccolo controllo (T-244): `/deep-value ENI.MI CE.MI` seguito da `confronta` dei due.

Nel testo restano le «trappole già pagate» ancora vere (gli script in `out/`, `tsx` che non carica `.env*`, controllare il minimo e non solo la chiusura prima di dare torto a un agente); escono quelle che parlavano del contratto vecchio.

### 4.5 La pagina

`producedByCommand(analysis.aiModel)` non nullo → un chip neutro «Claude Code» (stessa forma del chip del profilo in `components/report/method-badges.tsx`), col modello nel `title`, sulla pagina dell'analisi salvata. `ReportShell` e `MethodBadges` guadagnano `producedBy?: string | null`; lo passa solo `components/analysis-detail-body.tsx`, con `producedByCommand(analysis.aiModel)`; il pannello dal vivo non lo passa. Due chiavi i18n: `producedByCommand` («Claude Code» in entrambe le lingue), `producedByCommandTitle` («Analysis written by a Claude Code session on {model}» / «Analisi scritta da una sessione di Claude Code su {model}»).

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: `prompt` costruisce i testi dalla sola riga dell'analisi e dal dataset; nessuno script legge `Position`, `WatchlistItem` o un'analisi precedente dello stesso titolo per metterla in un file di prompt. `confronta` legge due analisi ma scrive solo sul terminale. Differenza residua dall'app: un agente della sessione ha in contesto CLAUDE.md e la memoria del progetto; la definizione gli dice di non usarli e di non citarli (§ 4.3), e nessuna posizione deve starci scritta.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun numero scritto da un agente arriva a una colonna senza passare da `candidateFromText`, `closeValuation`, `finishValuationPhase`; il margine, `fairValue`, `run`, `contract` li scrive il codice, mai un file di un agente. Un agente che scrive `fairValue` o `marginOfSafety` nel suo JSON viene ignorato in quei campi (lo fa già `sanitizeDeepValueResult`).
- **`lib/db.ts` legge l'URL all'import**: un `import` statico di uno store in cima a `cli.ts` aprirebbe la connessione di `.env` prima di `useTarget`. Tutti gli import dell'app in `cli.ts` sono dinamici e stanno dopo.
- **`tsx` non controlla i tipi**: `npm run typecheck` copre già `scripts/` (CLAUDE.md § Development Commands); un argomento mancante a un builder deve rompere lì, non a runtime. Nessun `as any` negli script.
- **I file scaricati sono dati non fidati**: una cartella nuova e vuota per titolo, gli script altrove, nessun programma lanciato da dentro `docs/`.
- **`out` è ignorata, la cartella delle prove è fuori dal repo**: a fine corsa `git status` deve essere vuoto. Nessuna cifra di un titolo vero in un file tracciato (regola 19): i test usano dataset inventati.
- **Il golden non si rigenera**: questa spec sposta codice e non cambia un carattere di un prompt. Se `__tests__/deep-value-prompts-golden.test.ts` diventa rosso, è un errore dello spostamento.
- **Le funzioni `finish*` scrivono solo sulla riga che ha lo stesso `runStartedAt`** (`attemptWhere`, `lib/analyses-store.ts:209`): per `update` l'handle è quello che `avvia` ha salvato; per `valuation`, `report1`, `report2` `chiudi` chiama `claimRunPhase` subito prima, nello stesso processo, e solo dopo aver validato tutto. `claimRunPhase` su una riga `done` lancia: per questo le lenti non lo chiamano. Un claim della fase `update` azzera prezzo e valuta (`CLEARED_FROM.update`): il comando non lo fa mai.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/valuation-close.test.ts` | cinque campioni in EUR → la mediana, il margine, `run.samples` di cinque; due valute → vince il gruppo più numeroso; due campioni validi → `null`; `candidateFromText` rifiuta senza valuta, senza terna, senza `intrinsic` | togliere `largestCurrencyGroup` (passare `candidates` a `pickMedianSample`); `minValid` ignorato |
| Puro | `__tests__/deep-value-requests.test.ts` | `valuationRequest`/`updateRequest`/`reportRequest` danno gli stessi `system` e `messages` che le fasi dell'app passano a `runStreamWithToolLoop` (mock del loop, come `__tests__/deep-value-route.test.ts`), e i tre `lens*Request` danno gli stessi testi che la route `verify` passa al loop, la riconciliazione e i numeri finali con e senza impegno cieco | far costruire alla fase un prompt per conto suo |
| Puro | `__tests__/produced-by.test.ts` | prefisso riconosciuto, id del catalogo → `null`, `null` → `null` | confronto con `includes` |
| Script | `__tests__/deep-value-target.test.ts` | senza flag l'ambiente punta al file dentro `proveDir`; con il flag, una cartella dei file vuota e un `TURSO_DATABASE_URL` `file:` nell'ambiente lancia; una variabile già nell'ambiente vince sui file; con due file che nominano URL remoti diversi vince quello di `.env.local`; `assertWritable` lancia su un URL remoto senza flag | togliere il controllo `startsWith("file:")`; far vincere i file; invertire l'ordine dei due file |
| Script: la ricerca | `__tests__/deep-value-cli.test.ts` (ambiente node, database `file:` in una cartella temporanea, schema applicato come in `e2e/prepare-db.ts`; `@/lib/ai/client`, `@/lib/ai/tool-loop` e `@/lib/ai/profile-decider` sostituiti da moduli che lanciano all'import) | `ricerca-chiudi` su uscite inventate, col diario davanti al recinto: una fonte nel registro è verificata anche se citata con una query in coda, una fuori registro no; una riga del registro col file cambiato finisce fra le `scartate` e la sua fonte non è verificata; con tre `misura` (bilanci 7 ricerche e 300.000 ms, multipli 3 e 200.000, stime 2 e 100.000) e cinque righe buone nel registro (due dei bilanci, una ciascuna delle altre parti, una senza parte), il `ResearchMeta` salvato porta 12, 600.000 e 4, e in `parts` i numeri di ciascuna parte; `misura` senza `--ricerche` scrive 0 e su una parte sconosciuta esce con 1; senza `--modello` `ricerca-chiudi` esce con 1. Senza `estimates.md`, o con un `estimates.md` rifiutato dallo schema, esce con 1 nominando `estimates` e non scrive niente; con `market.md` ed `estimates.md` mancanti le nomina tutte e due; con `--salta estimates` il dataset si salva coi bilanci e i multipli, l'avviso `research_part_skipped` con `detail: "estimates"`, `saltate: ["estimates"]` e la riga `skipped` in `parts`, e una fonte dei bilanci scaricata con `--parte estimates` resta verificata; con un `market.md` rifiutato `--salta estimates` esce con 1; `--salta statements` esce con 1 e non scrive. `scarica` contro un server HTTP locale: un 403 esce con 1 e non entra nel registro; dopo un rinvio la fonte è verificata sia con l'indirizzo chiesto sia con quello d'arrivo. Con `profile.json` `financial`, `statements.system.md` chiede le righe di una banca, e un profilo `user` resta `user` nel dataset; una risposta con `known: false` fa uscire `ricerca-prompt … statements` con 1, e dopo `profilo <T> financial` riesce; `profilo … --dataset` scrive `profileSource: "user"` sul dataset, e un profilo fuori lista esce con 1. Con uno `statements.md` di una corsa precedente, dopo `ricerca-prompt <T> profile` e senza un file nuovo, `ricerca-chiudi` esce con 1 e non scrive; due ricerche di seguito nello stesso giorno lasciano due cartelle distinte in `precedenti/` | `seenUrls` presi dalle fonti citate; non ricontrollare `sha256`; mettere i totali in tutti e tre i record; contare fra le letture di una parte anche le righe delle altre; far riscrivere a `misura` l'intero `stats.json`; trattare da saltata una parte che manca senza `--salta`; fermarsi alla prima parte fallita; non aggiungere l'avviso `research_part_skipped`; accettare `--salta statements`; dare a ogni record i soli indirizzi della sua parte; registrare solo `url`; `JSON.parse` sul file intero; passare `"operating"` ai bilanci; lasciar proseguire `ricerca-prompt … statements` con `profileSource: "default"`; ignorare `--dataset` in `profilo`; non controllare `VALUATION_PROFILES`; non spostare `research/`; importare `lib/ai/profile-decider.ts` da `commands.ts` |
| Script: la corsa | lo stesso file | `avvia` + i quattro `chiudi` → `readValuation` con verdetto, affidabilità e margine, e un report con dieci sezioni, e il file di `esporta` ha in `derived.reliability` la stessa affidabilità; `avvia` con un `quote.json` di due ore esce con 1 e non crea righe; con due campioni validi `chiudi valuation` esce con 1 e la riga è intatta (stesso `runStartedAt`, fase `valuation`), e un secondo `chiudi valuation` con cinque campioni riesce; un file con una premessa prima di `<!--report-->` salva un `reportMd` uguale al testo dopo il marcatore, e il turno dell'assistente di `prompt report2` contiene il marcatore una volta sola; le tre fasi di una lente si salvano senza claim; una terna incompleta in `lens-blind` lascia la colonna cieca `null` e la critica con la nota; una critica vuota esce con 1 e la riga è intatta; `prompt … lens-blind:skeptic` crea `lens-blind-skeptic.system.md` e `lens-blind-skeptic.messages.json`, letti con `readdir` | scrivere `fairValue*` dal file dell'agente; togliere `reliability` da `exportRow`; non guardare `fetchedAt`; salvare il file intero, marcatore compreso; uscire con 1 su un impegno senza terna; lasciare `:` nel nome del file |
| Script: `prepara`, `stato`, `confronta` | lo stesso file | `prepara` in produzione senza `--confermato` stampa l'host e non importa `lib/db.ts`; su un database `file:` a cui manca una colonna `checkSchema` esce con 1, la nomina e non scrive niente; `stato <T>` su una riga ferma a `report1` da 59 minuti dà `da: "report1"`, da 61 minuti `da: "analisi"` col dataset recente; su un titolo senza nessuna analisi dà `da: "analisi"` con un dataset di tre giorni e `da: "ricerca"` senza dataset; su un dataset con l'avviso `research_part_skipped` di `market` dà `saltate: ["market"]`; `stato --lotto 1 --riusa-dataset` esce con 1, lo dice e lascia `lotti.json` com'era, senza `iniziati["1"]`; `stato --lotto 1` scrive `iniziati["1"]` una volta sola, mette fra i `fatti` un titolo finito con le tre lenti dopo quell'istante e non uno finito prima, tiene un titolo di `fermati` fuori da `daFare`, nominandolo col suo rilievo, porta in `profilo` la voce di `"profili"`, a uno finito con due lenti dà `da: "lenti"` con l'angolo che manca, con `iniziati["1"]` piantato a dieci giorni fa, a uno interrotto da due ore `da: "analisi"` col dataset di tre giorni e `da: "ricerca"` con uno di otto; con `iniziati["1"]` piantato a un'ora fa, `da: "ricerca"` con un dataset di un giorno; `confronta` con zero analisi finite esce con 1, con una dà `precedente: null`, con due le mette accanto, e una corsa interrotta non compare | risolvere l'utente subito; togliere il controllo dello schema; ignorare `createdAt`; dare `da: null` a un titolo senza analisi; non leggere gli avvisi del dataset; ignorare `--riusa-dataset` insieme a `--lotto`; fare quel controllo dopo aver scritto `iniziati[N]`; non guardare `fermati`; non leggere `"profili"`; riprendere una corsa di due ore; non confrontare la data del dataset con `iniziati[N]`; far entrare in `confronta` le corse non finite |
| Route | `__tests__/deep-value-route.test.ts`, `__tests__/verify-route.test.ts` | restano verdi senza cambiare gli esiti attesi; in più: una continuazione su una riga `claude-code:`, con o senza `phase`, risponde 409, non chiama il modello e non scrive (`updateMany` mai chiamato) | lasciar passare la continuazione; spostare il controllo dopo il claim |
| Componente | `__tests__/analysis-run-status.test.tsx` (nuovo) | su una riga del comando non c'è «Riprova», c'è la frase | togliere la condizione su `producedByCommand` |
| Componente | `__tests__/deep-value-panel.test.tsx` | con `?resume=` su una riga del comando interrotta non c'è il pulsante di ripresa, c'è la frase | guardare solo lo stato della corsa |
| Componente | `__tests__/analysis-detail-body.test.tsx` | il chip c'è con `claude-code:x` (il modello nel `title`) e manca con un id del catalogo | non passare `producedBy` |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | verde senza `-u` | — |

## 7. Il collaudo

Fasi di `WORKFLOW.md § 2`, tutte della sessione.

- **A (prima)**: `npm run ci:local` verde; fotografia della pagina di un'analisi del seed a 1280 e 390 (per il chip).
- **La corsa vera, sull'abbonamento, detta all'owner prima del lancio** (quanti titoli e quanto consumano), sul database isolato: `/deep-value ENI.MI` da solo, si legge la sua riga in `consumi.jsonl`, poi `/deep-value CE.MI` (D-225: si parte da un titolo solo). Attesi: due dataset `web` con fonti verificate dal registro; due analisi `done` con cinque campioni in `run.samples`; tre lenti ciascuna; `consumi.jsonl` con due righe. Stima da confermare con questa misura: circa 1–1,5 milioni di token e 25–40 minuti a titolo con le lenti (2–3 milioni di token e 50–80 minuti per i due, uno dopo l'altro; nessun costo API). Su CE.MI la tabella di `confronta` va messa accanto all'export dell'API del 2026-12-26 nella cartella del giro: lo scarto fra i due si scrive nella pagina del collaudo come **misura**, non come esito atteso.
- **La ripresa**: il comando fermato dopo `chiudi valuation` su un titolo e rilanciato con `--riprendi` entro l'ora riparte dal report.
- **La parte saltata**, senza agenti e senza toccare il database delle prove: finita l'analisi di ENI.MI, con `DEEP_VALUE_PROVE_DIR` su una cartella temporanea e dopo il suo `prepara`, si rinomina `out/deep-value/ENI.MI/research/estimates.md`. `ricerca-chiudi ENI.MI --modello <m>` esce con 1 e nomina `estimates`; con `--salta estimates` salva e stampa l'avviso `research_part_skipped` e `saltate: ["estimates"]`; `stato ENI.MI` lo ripete. Poi il file riprende il suo nome e la cartella temporanea si cancella.
- **Gli argomenti che non stanno insieme**: `/deep-value --lotto 0 --riusa-dataset` si ferma col messaggio di § 4.2, senza lanciare agenti e senza scrivere `lotti.json`.
- **`--produzione`**: nessuna scrittura vera. Con un `TURSO_DATABASE_URL` finto, `prepara --produzione` stampa l'host ed esce con 0 (nessuna connessione), e il comando si ferma alla domanda: al no, nessun altro script è stato lanciato.
- **Le schermate** (app avviata su il file delle prove, porta 3200): `/analyses` e la pagina di una delle due analisi, a 1280 e 390. Deve esserci: verdetto, affidabilità coi motivi, scheda del margine coi fattori, scheda dei controlli, riga dei cinque campioni, intervallo delle lenti, il chip «Claude Code». Non deve cambiare nient'altro rispetto a un'analisi del seed.
- **Impatto su chi usa l'app**: nessuno finché non lancia il comando; un'analisi dell'app non cambia in niente.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno (la corsa consuma l'abbonamento, non è una chiamata a pagamento).

## 8. Messa in esercizio

Nessun DDL, nessuna migrazione, nessuna variabile nuova obbligatoria (`DEEP_VALUE_USER_EMAIL` è facoltativa e sta solo in `.env.local`).

## 9. Documentazione

- `.claude/commands/deep-value.md`: riscritto (§ 4.4); via la riga «Sospeso».
- `doc/guide/collaudo.md` § 6: la ricetta del tsconfig diventa «`scripts/tsconfig.scripts.json`»; una riga sul database delle prove e su come guardarlo.
- `doc/guide/valutazione.md` § 2.9: una frase, «la chiusura di una valutazione è `closeValuation` (`lib/report/valuation-close.ts`), la stessa per l'app e per `/deep-value`». Il file è a 339 righe su 400.
- `AGENTS.md`: nella riga `ai/ (prompts)` entrano `deep-value-requests.ts`, `lens-requests.ts` e `profile-prompt.ts`; in `report/` `valuation-close.ts` e `produced-by.ts`; in `scripts/` `deep-value/` (i comandi di `/deep-value`, coi suoi agenti in `.claude/agents/`), `export-row.ts` e `tsconfig.scripts.json`; saldo zero di righe.
- `CLAUDE.md`: «Last Updated» (≤ 1.100 caratteri); in § Next Priorities «Live:» perde la 10. Saldo atteso: sotto +200 caratteri.
- `WORKFLOW.md § 3`: una riga, «le prove col comando: `/deep-value` senza `--produzione`, database in `~/Documents/stock-analysis-runs/prove/`».
- `README.md` (:422) e `SETUP.md` (:211): la frase sulla sospensione del comando (in `SETUP.md` la voce intera, compreso «it would save analyses in the old format») diventa «The `/deep-value` command runs the app's own code from Claude Code, with no function limit; it writes to an isolated database unless `--produzione` is given.»; saldo zero di righe.
- Indice: riga A1 di § 5 «unita il …»; C-35 esiste nel codice con quei nomi.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| L'esito «non so valutarla» nel comando | 11 (lo scrive `closeValuation`, quindi il comando lo salva senza toccarlo; la 11 lo fa riconoscere a `stato` e ferma le lenti) |
| Il «prossimo passo» calcolato nella riga finale | 23d |
| I lotti del giro e la mappa dei casi (`--lotto`) | 17: qui `--lotto N` è accettato e legge l'elenco da `proveDir/lotti.json` nella forma scritta in § 4.4, che la 17 scrive |
| La ricerca dell'app a pagine | 16a |
| Le misure di durata e costo sull'API | 17 (le sei run di riscontro) |

---

`/implementa doc/evoluzioni/10-deep-value-sul-codice.md` · Fable 5.2 · medium · L · sposta la chiusura della valutazione e i prompt in moduli che app e comando condividono: attraversa `lib/ai`, `lib/report`, le route e gli script.
