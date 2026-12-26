# 10 — `/deep-value` sul codice dell'app

> **Stato**: da implementare (scritta il 2026-12-26). Prima spec della serie due (D-221, che ribalta D-76). Numeri di riga al commit `7a351fb`.
> **Dipende da**: niente. **La usano**: 11…14 (le prove col comando, regola 18), 17 (il giro), 23d (la riga finale).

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
| A2 | I prompt del comando sono byte per byte quelli dell'app | `__tests__/deep-value-requests.test.ts`: per ogni fase, il testo di `phaseRequest` è uguale a quello che la fase dell'app manda; il golden `__tests__/deep-value-prompts-golden.test.ts` resta verde **senza rigenerarlo** |
| A3 | Una riga scritta dal comando si legge come una dell'app: verdetto, affidabilità, scheda del margine, controlli, intervallo delle lenti | `__tests__/deep-value-cli.test.ts` (su un database `file:` temporaneo): dopo `chiudi` delle quattro fasi (`update`, `valuation`, `report1`, `report2`) `readValuation` ha `verdict`, `reliability` e `marginOfSafety` non nulli; nel collaudo, la pagina |
| A4 | Senza `--produzione` nessuna scrittura lascia un database `file:` | `__tests__/deep-value-target.test.ts`: un URL non `file:` senza il flag lancia prima di aprire la connessione |
| A5 | Una fonte è «verificata» solo se il suo indirizzo è nel registro dei file scaricati | `__tests__/deep-value-cli.test.ts`: una fonte citata e non scaricata esce `verified: false` con l'avviso `source_unverified` |
| A6 | Il comando non chiama l'API | `git grep -n "getAiClient\|anthropicClient\|decideProfile(\|profile-decider\|tool-loop" scripts/deep-value` → nessun esito (il prompt del profilo sta in un modulo puro, § 4.1) |
| A7 | Ogni titolo finito resta salvato; `--riprendi` riparte dalla prima fase che manca di una corsa interrotta; senza, il comando fa sempre un'analisi nuova | `stato` su una riga a metà nomina la fase; nel collaudo, il comando interrotto dopo la valutazione riprende dal report |
| A8 | Il comando misura il proprio consumo per titolo | `~/Documents/stock-analysis-runs/prove/consumi.jsonl` ha una riga per titolo (token, minuti, agenti) |
| A9 | La pagina dice chi ha prodotto l'analisi | sulla pagina dell'analisi un chip «Claude Code» quando `aiModel` comincia con `claude-code:`; `__tests__/produced-by.test.ts` |
| A10 | Il testo del comando non contiene più una regola del modello | `git grep -n -i "mos\b\|20%\|consenso\|primissima" .claude/commands/deep-value.md` → nessun esito |

## 3. Decisioni

- **Dell'owner**: D-221 (prima spec, ribalta D-76); D-222 (database isolato; produzione solo con `--produzione` e un sì); D-225 (il giro si fa col comando; ogni titolo finito si salva; si parte da uno per misurare); D-268 (il comando alla fine dice il passo successivo: qui la riga minima, la 23d la completa).
- **Adottate, ribaltabili**: T-216 (cinque agenti sullo stesso prompt; mediana, margine, controlli e scritture del codice; `aiModel` = `claude-code:<modello>`); T-217 (ricerca con agenti; verificata = nel registro dei file scaricati); T-218 (database isolato in `~/Documents/stock-analysis-runs/prove/prove.db`); T-244 (il piccolo controllo: due titoli fissi, ENI.MI e CE.MI).
- **Adottate qui**:
  - Il profilo lo decide un agente con lo stesso prompt del classificatore dell'app (`profileSource: "decider"`), non una chiamata a Haiku: zero API.
  - `ResearchMeta.model` resta l'id del catalogo che l'app userebbe (`RESEARCH_AI_SETTINGS.model`), perché il lettore dei dataset salvati valida quel campo; chi ha risposto sta in `servedBy` = `claude-code:<modello>`.
  - Le cartelle di lavoro stanno in `out/deep-value/<TICKER>/` (`out` è ignorata da git); i documenti scaricati in `out/deep-value/<TICKER>/docs/`, una cartella nata vuota.
  - In produzione l'utente è quello di `DEEP_VALUE_USER_EMAIL` (in `.env.local`, mai nel repo) o, se manca, l'unico utente della tabella; con più utenti e senza la variabile lo script si ferma.
  - Che cosa resta da fare in un lotto lo calcola `stato --lotto <N>`, una funzione di `commands.ts` provata da un test, non la procedura del comando.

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

`largestCurrencyGroup`, `judgmentsOf`, `marketCapOf`, `pricedValuation`, `failedGatesOf` si spostano qui, private, con `ctx.extract` al posto di `ctx.grounding.extract`, `ctx.updateNotesMd` al posto di `ctx.claimed.updateNotesMd`, `ctx.profile` al posto dell'argomento. `runValuationPhase` (`deep-value-phases.ts:419`) diventa: raccoglie gli `outcomes` come oggi, poi `closeValuation(candidates, { extract: ctx.grounding.extract, currentPrice: ctx.currentPrice, currency: ctx.currency, updateNotesMd: claimed.updateNotesMd, profile }, Math.min(count, MIN_VALID_SAMPLES))`; se è `null` → `failedValuation(outcomes)` come oggi; altrimenti `finishValuationPhase(claimed, closed)`. `runOneSample` chiama `candidateFromText` dopo il turno e tiene per sé il log, la scadenza e il `catch`.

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

**`lib/ai/lens-requests.ts`** — lo stesso per le lenti: `buildBaseGatesText`, `buildOwnGatesText`, `asSaved`, `reconcileMessages` escono dalla route `verify` e diventano esportate, con il tipo `LensContext` accanto; in più:

```ts
export function lensBlindRequest(lens: LensContext): RequestText;
export function lensReconcileRequest(lens: LensContext, blind: StoredBlind | null): RequestText;
export function lensFinalRequest(lens: LensContext, blind: StoredBlind | null, critiqueMd: string): RequestText;
```

In più `buildLensContext(input: { row: LensRow; angle: AnalystAngle; language: string; grounding: { extract; warnings; researchNotes }; quote: Phase1Quote; currentDate: string }): LensContext` (senza `aiSettings`, che resta alla route): è il corpo di `prepareLens` (:211-330) dopo le letture, con profilo, `methodRuleText`, `baseGatesText` e i prompt. La route la importa e tiene per sé letture, quotazione e impostazioni; i suoi test (`__tests__/verify-route.test.ts`) restano verdi senza modifiche agli esiti attesi.

**`lib/ai/profile-prompt.ts`** (puro, nuovo: `lib/ai/profile-decider.ts` importa `anthropicClient` e il comando non deve portarselo dietro): `profileDeciderPrompt(input: { ticker: string; companyName: string }): { system: string; user: string }` (il testo che oggi sta dentro `decideProfile`) e `profileFromAnswer(raw: unknown): ProfileFields` (ciò che oggi `decideProfile` fa della risposta dello strumento `set_profile`: `known`, `profile`, `reason` tagliata da `clipReason`; `known: false`, un profilo fuori lista o una forma sbagliata danno `UNDECIDED`, cioè `profileSource: "default"`). `decideProfile` le usa entrambe; il comando aggiunge al messaggio dell'agente la riga «Answer with one JSON object and nothing else: { "known": true|false, "profile": "operating|financial|regulated|holding", "reason": "<one sentence>" }» e passa la risposta a `profileFromAnswer`. Un profilo `default` ferma `avvia` (11): il comando lo dice e chiede all'owner quale profilo, poi lo scrive con `setDatasetProfile`.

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
  // A variable already set wins over the files, as in Next.js (and as e2e/support/env.ts does):
  // only TURSO_* and DEEP_VALUE_USER_EMAIL are read, .env first, then .env.local.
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

Ogni comando è una funzione esportata da `scripts/deep-value/commands.ts` che riceve `{ target, workDir }` (`workDir` = `out/deep-value` di default) e i suoi argomenti; `cli.ts` legge `argv`, chiama `useTarget` e la funzione, stampa il JSON su stdout e niente altro (gli errori su stderr con uscita 1). I test chiamano le funzioni con una cartella temporanea: nessun test tocca la cartella vera delle prove.

**La regola di ogni `chiudi`: prima si legge e si valida tutto, poi si scrive.** Un file che manca, un marcatore assente, meno di tre campioni validi escono con 1 **senza toccare la riga**, che resta ripetibile.

| Comando | Che cosa fa | Funzioni dell'app |
|---|---|---|
| `prepara` | Senza `--produzione`: crea `proveDir`, applica `prisma migrate deploy` con `DATABASE_URL` sul file (come `e2e/prepare-db.ts`, senza cancellare né seminare), crea l'utente `prove@example.test` se manca (password generata, scritta in `proveDir/accesso.txt`). Con `--produzione`: risolve l'utente. Stampa `{ target, userId }` | — |
| `quotazione <T>` | Scrive `out/deep-value/<T>/quote.json` | `getQuote` |
| `scarica <T> <url>` | Scarica in `docs/<n>-<sha8>.<ext>` (solo `http(s)`, al più 80 MB), aggiunge una riga a `docs/registro.jsonl` `{ url, file, sha256, bytes, contentType, fetchedAt }`, stampa il percorso. Ogni ricerca nuova di un titolo parte da una cartella `docs/` e un registro nuovi (`quotazione` sposta quelli vecchi in `docs.<data>/`) | — |
| `ricerca-prompt <T> <parte>` | Scrive `research/<parte>.system.md` e `.user.md`; per `profile` il prompt del classificatore | `buildResearchSystemPrompt`, `buildResearchUserPrompt`, `buildResearchPartUserPrompt`, `profileDeciderPrompt` |
| `ricerca-chiudi <T>` | Legge `research/{statements,market,estimates}.json`, `profile.json` e `research/stats.json` (`{ searches, durationMs }` che l'orchestratore scrive dal workflow) ; per ogni parte `preprocessResearchOutput` → (bilanci) `hasNoFinancialRows` → `RESEARCH_PART_SCHEMAS[parte].safeParse`; costruisce i record con `seenUrls` = gli indirizzi del registro **passati da `normalizeUrl`** (`lib/ai/research-to-dataset.ts:46`, la stessa che usa il confronto), `fetches` = le righe del registro, `searches` e `durationMs` da `stats.json` (0 se manca), `servedBy` = `claude-code:<modello>`; poi come `closeRun` della route: `combineResearchParts` → `fillSharesFromQuote` → `saveFinancialDataset` (solo i codici di `DATASET_WARNING_CODES`) → rilettura → `computeDatasetAnchors`. Stampa `{ datasetId, warnings, unverified }` | quelle nominate; `userChosenProfile` prima del profilo dell'agente; `profileFromAnswer` |
| `avvia <T> <datasetId> --modello <m>` | `startAnalysisRun` con `aiModel: commandModelId(m)`, `aiEffort: "high"`, `aiThinking: true`, prezzo e valuta di `quote.json`, lingua «Italiano». Scrive `out/deep-value/<T>/run.json` con l'handle `{ id, userId, runStartedAt }` e stampa `{ analysisId }` | `startAnalysisRun` |
| `prompt <analysisId> <fase>` | Scrive `phases/<fase>.system.md` e `.messages.json`. Fasi: `update`, `valuation`, `report1`, `report2`, `lens-blind:<angolo>`, `lens-reconcile:<angolo>`, `lens-final:<angolo>`. Nel nome dei file `:` diventa `-` (`phases/lens-blind-skeptic.system.md`: su Windows i due punti nasconderebbero il file); l'argomento del comando resta coi due punti. Per `lens-blind` legge la quotazione e la salva in `phases/lens-<angolo>.quote.json`: è quella che l'agente legge e che `chiudi` scrive come `phase1Quote` | `updateRequest`, `valuationRequest`, `reportRequest(run, 1 \| 2)`, `buildLensContext` + `lens*Request`; `buildGroundingPromptContext` con gli stessi sette argomenti di `phaseContext` (route `deep-value` :177) |
| `chiudi <analysisId> <fase> <file…>` | **update**: controlla il marcatore `<!--notes-->` e `parseUpdateFacts`, poi `finishUpdatePhase` **con l'handle di `run.json`** (nessun claim: `startAnalysisRun` lascia la richiesta in corso, e un claim subito dopo risponderebbe «run still in progress»). **valuation**: un file per campione, `candidateFromText` ciascuno, `closeValuation(…, MIN_VALID_SAMPLES)`; se è `null` esce con 1; altrimenti `claimRunPhase(userId, id, "valuation")` e `finishValuationPhase`. **report1**: `claimRunPhase(…, "report1")`, `finishReportPart({ reportMd, last: false })`. **report2**: `claimRunPhase(…, "report2")`, unisce le due metà come `runReportPart` (`${riga.reportMd}\n\n${seconda}`), `withResultFence`, `finishReportPart({ last: true })`. **lens-…**: nessun claim (le lenti girano su un'analisi `done`): `readLensRow`, controllo `runStatus === "done"`, poi `pickBlindCommitment` → `sanitizeDeepValueResult` → `hasFullTriple && hasDeclaredIntrinsic` → `asSaved` → `saveLensBlind` (con `rationale` e la quotazione salvata da `prompt`); `saveLensCritique(…, stripJsonBlock(testo), blindJson letto)`; `parseDeepValueJson` → `saveLensResult(…, asSaved(…), valuta dell'analisi)`. Stampa che cosa ha scritto (per la valutazione: campione scelto, margine, controlli falliti) | quelle nominate |
| `stato [<T>…] [--lotto <N>]` | Per ogni titolo: dataset più recente, ultima analisi, fase da fare (`runPhase`), lenti fatte. Con `--lotto` i titoli sono quelli di `proveDir/lotti.json`: scrive `iniziati[N]` se manca e stampa `{ daFare, fatti, fermati }` con le regole di § 4.4 punto 1 (`daFare`: `{ ticker, da, analysisId?, datasetId?, lenti? }`, con `da` = `"ricerca"`, `"analisi"` (c'è un `datasetId` di meno di sette giorni), la fase da riprendere di `analysisId`, o `"lenti"` con gli angoli che mancano; `fatti`: i ticker; `fermati`: `{ ticker, rilievo }`) | `latestFinancialDataset`, `lensProgressOf` |
| `esporta <analysisId>` | Solo sul database isolato (con `--produzione` il comando la salta e lo dice): scrive `proveDir/<T>-<aaaammgg>-<id>.json`. `exportAnalysis` di `scripts/comparison-run.ts` (:340) rifiuta ogni URL che non sia `file:` e scrive una nota sull'utente di prova: se ne estrae `exportRow(db, analysisId, { atPrice?, note })`, che riceve il client già aperto e la nota, usata da entrambi | `exportRow` |
| `confronta <T>` | Mette accanto le ultime due analisi del titolo nel database: metodo, ribassista/base/rialzista, margine, controlli falliti, affidabilità | `readValuation` |
| `consumo <T> <json>` | Aggiunge a `proveDir/consumi.jsonl` `{ ticker, at, tokens, minutes, agents, phases }` | — |

Ogni comando che scrive chiama `assertWritable`. Nessun file di `scripts/deep-value` importa, nemmeno di rimbalzo, `lib/ai/client.ts`, `lib/ai/tool-loop.ts` o `lib/ai/profile-decider.ts`.

**Una riga del comando non si riprende dall'app.** Una corsa del comando interrotta resta `running` o `failed` con `aiModel` `claude-code:…`; il «Riprova» dell'app farebbe partire chiamate a pagamento sul modello salvato dell'utente lasciando il chip «Claude Code». Quindi: la route `deep-value`, su una continuazione (`{ analysisId }`) di una riga con `producedByCommand(aiModel)` non nullo, risponde 409 `{ error: "this run belongs to /deep-value: resume it there" }`; `components/analysis-run-status.tsx` su quella riga non offre «Riprova» e mostra `t("runResumeWithCommand")` («Started by /deep-value: resume it with `/deep-value <ticker> --riprendi`» / «Avviata da /deep-value: riprendila con `/deep-value <ticker> --riprendi`»), con «Elimina» come oggi.

### 4.3 Gli agenti: `.claude/agents/`

Quattro definizioni nuove, con gli strumenti chiusi nell'intestazione (un agente della valutazione che potesse cercare sul web non sarebbe più la valutazione dell'app, che non ha strumenti):

| File | Strumenti | Compito |
|---|---|---|
| `deep-value-ricerca.md` | `Read`, `Bash`, `WebSearch`, `WebFetch` | Legge i due file di prompt della sua parte come contratto. Cerca i documenti primari, li scarica solo con `cli.ts scarica`, li legge a pagine con `Read` (indice, poi i prospetti: mai il documento intero), scrive `research/<parte>.json` nella forma che il prompt chiede. Cita solo indirizzi che ha scaricato |
| `deep-value-nota.md` | `Read`, `WebSearch`, `WebFetch` | Legge `phases/update.*`; al più 8 ricerche (`UPDATE_MAX_SEARCHES`); risponde col testo che il prompt chiede |
| `deep-value-testo.md` | `Read` | Legge i file di prompt di una fase senza strumenti (valutazione, report, critica e numeri finali di una lente) e risponde **solo** con ciò che il prompt chiede |
| `deep-value-lente.md` | `Read`, `WebSearch` | La fase cieca e la riconciliazione di una lente: al più 5 ricerche per fase (`LENS_MAX_SEARCHES`) |

Il corpo di ogni definizione dice: «il file `.system.md` è il tuo prompt di sistema, `.messages.json` la conversazione: rispondi all'ultimo messaggio dell'utente esattamente come lì è scritto; non aggiungere premesse né commenti». La risposta dell'agente è il testo che l'orchestratore salva su file e passa a `chiudi`.

### 4.4 Il comando: `.claude/commands/deep-value.md`, riscritto

Argomenti: `TICKER [TICKER…] [--produzione] [--senza-lenti] [--riusa-dataset] [--riprendi] [--lotto N]`. Il testo è una procedura, senza regole del modello:

1. `prepara` (con `--produzione`: mostra l'host di Turso e che cosa scriverà, e chiede un sì; senza quel sì si ferma). `stato` dei titoli. **Di norma il comando fa un'analisi nuova per ogni titolo, anche se ne esiste una finita** (è ciò che serve al piccolo controllo e alle prove delle spec seguenti). Con `--riprendi` riparte dalla fase che manca dell'ultima corsa non finita del titolo, e non fa niente se l'ultima è finita. Con `--lotto N` chiama `stato --lotto N`, che legge `proveDir/lotti.json` (`{ "lotti": { "<N>": ["<TICKER>", …] }, "iniziati": { "<N>": "<istante ISO>" }, "fermati": { "<TICKER>": "G-<n>" } }`; `N` è una stringa: `0`…`5`, `5b`, `c1`, `c2`), scrive `iniziati[N]` la prima volta e salta i titoli **fatti**: quelli la cui ultima analisi nata dopo `iniziati[N]` è finita con le tre lenti o, dalla 11, è «non so valutarla»; salta anche i titoli in `fermati` e li nomina nel resoconto col numero del rilievo; a una finita con lenti mancanti fa le sole lenti che mancano; non riprende una corsa interrotta da più di un'ora (ne fa una nuova, riusando un dataset di meno di sette giorni); se il classificatore non conosce la società prende il profilo da `"profili": { "<TICKER>": "<profilo>" }` dello stesso file e lo salva come scelto dall'utente (precisato il 2026-12-26 dalla scrittura della 17, che scrive il file).
2. Per ogni titolo, un workflow (gli agenti portano il modello della sessione, effort `high`):
   - **ricerca** (saltata con `--riusa-dataset` se `stato` trova un dataset): `quotazione`; `ricerca-prompt` per `profile` e `statements`; agente del profilo (`deep-value-testo`) e agente dei bilanci; poi `market` ed `estimates` in parallelo, coi prompt costruiti sui bilanci; `ricerca-chiudi`. Se i bilanci non hanno righe o lo schema li rifiuta: il titolo si ferma col motivo, come la route.
   - **analisi**: `avvia`; `prompt update` → agente della nota → `chiudi update`; `prompt valuation` → **cinque** agenti `deep-value-testo` in parallelo sullo stesso prompt → `chiudi valuation` coi cinque file (con meno di tre campioni validi si ferma, come l'app); `prompt report1` → un agente → `chiudi report1`; `prompt report2` (porta la prima metà come turno dell'assistente, come nell'app) → un agente → `chiudi report2`.
   - **lenti** (saltate con `--senza-lenti`): per ogni angolo, in parallelo fra angoli e in fila fra fasi: `prompt lens-blind` → agente → `chiudi`; `prompt lens-reconcile` → agente → `chiudi`; `prompt lens-final` → agente → `chiudi`.
   - `esporta`; `consumo` coi token e i minuti che il workflow riporta.
3. Il resoconto: per titolo, la tabella di `confronta` o dell'ultima analisi (metodo, tre valori, margine, verdetto al prezzo salvato, affidabilità coi motivi, controlli falliti), le fonti non verificate, ciò che ogni agente dichiara di non aver potuto verificare. In coda, la riga del passo successivo: «Aperta su `/analyses/<id>`» (la 23d la sostituisce col «prossimo passo» calcolato).
4. Il piccolo controllo (T-244): `/deep-value ENI.MI CE.MI` seguito da `confronta` dei due.

Nel testo restano le «trappole già pagate» ancora vere (gli script in `out/`, `tsx` che non carica `.env*`, controllare il minimo e non solo la chiusura prima di dare torto a un agente); escono quelle che parlavano del contratto vecchio.

### 4.5 La pagina

`producedByCommand(analysis.aiModel)` non nullo → un chip neutro «Claude Code» (stessa forma del chip del profilo in `components/report/method-badges.tsx`), col modello nel `title`, sulla pagina dell'analisi salvata. Due chiavi i18n: `producedByCommand` («Claude Code» in entrambe le lingue), `producedByCommandTitle` («Analysis written by a Claude Code session on {model}» / «Analisi scritta da una sessione di Claude Code su {model}»).

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: `prompt` costruisce i testi dalla sola riga dell'analisi e dal dataset; nessuno script legge `Position`, `WatchlistItem` o un'analisi precedente dello stesso titolo per metterla in un file di prompt. `confronta` legge due analisi ma scrive solo sul terminale.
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
| Puro | `__tests__/deep-value-requests.test.ts` | `valuationRequest`/`updateRequest`/`reportRequest` danno gli stessi `system` e `messages` che le fasi dell'app passano a `runStreamWithToolLoop` (mock del loop, come `__tests__/deep-value-route.test.ts`) | far costruire alla fase un prompt per conto suo |
| Puro | `__tests__/produced-by.test.ts` | prefisso riconosciuto, id del catalogo → `null`, `null` → `null` | confronto con `includes` |
| Script | `__tests__/deep-value-target.test.ts` | senza flag l'ambiente punta al file dentro `proveDir`; con il flag, una cartella dei file vuota e un `TURSO_DATABASE_URL` `file:` nell'ambiente lancia; una variabile già nell'ambiente vince sui file; `assertWritable` lancia su un URL remoto senza flag | togliere il controllo `startsWith("file:")`; far vincere i file |
| Script | `__tests__/deep-value-cli.test.ts` (ambiente node, database `file:` in una cartella temporanea, schema applicato come in `e2e/prepare-db.ts`) | `ricerca-chiudi` su uscite inventate: una fonte nel registro è verificata anche se citata con una query in coda, una fuori registro no; `avvia` + i quattro `chiudi` → `readValuation` con verdetto, affidabilità e margine, e un report con dieci sezioni; con due campioni validi `chiudi valuation` esce con 1 e la riga è intatta (stesso `runStartedAt`, fase `valuation`), e un secondo `chiudi valuation` con cinque campioni riesce; le tre fasi di una lente si salvano senza claim; `stato` nomina la fase; `prompt … lens-blind:skeptic` crea `lens-blind-skeptic.system.md` e `lens-blind-skeptic.messages.json`, letti con `readdir`; `stato --lotto 1` scrive `iniziati["1"]` una volta sola, mette fra i `fatti` un titolo finito con le tre lenti dopo quell'istante e non uno finito prima, tiene un titolo di `fermati` fuori da `daFare`, nominandolo col suo rilievo, a uno finito con due lenti dà `da: "lenti"` con l'angolo che manca, a uno interrotto da due ore `da: "analisi"` col dataset di tre giorni e `da: "ricerca"` con uno di otto | scrivere `fairValue*` dal file dell'agente; `seenUrls` presi dalle fonti citate; lasciare `:` nel nome del file; non guardare `fermati`; riprendere una corsa di due ore |
| Route | `__tests__/deep-value-route.test.ts`, `__tests__/verify-route.test.ts` | restano verdi senza cambiare gli esiti attesi; in più: una continuazione su una riga `claude-code:` risponde 409 e non chiama il modello | lasciar passare la continuazione |
| Componente | `__tests__/analysis-run-status.test.tsx` | su una riga del comando non c'è «Riprova», c'è la frase | — |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | verde senza `-u` | — |

## 7. Il collaudo

Fasi di `WORKFLOW.md § 2`, tutte della sessione.

- **A (prima)**: `npm run ci:local` verde; fotografia della pagina di un'analisi del seed a 1280 e 390 (per il chip).
- **La corsa vera, sull'abbonamento, col sì dell'owner per il consumo**: `/deep-value ENI.MI CE.MI` sul database isolato. Attesi: due dataset `web` con fonti verificate dal registro; due analisi `done` con cinque campioni in `run.samples`; tre lenti ciascuna; `consumi.jsonl` con due righe. Stima da confermare con questa misura: circa 1–1,5 milioni di token e 25–40 minuti a titolo con le lenti. Su CE.MI la tabella di `confronta` va messa accanto all'export dell'API del 2026-12-26 nella cartella del giro: lo scarto fra i due si scrive nella pagina del collaudo come **misura**, non come esito atteso.
- **La ripresa**: il comando fermato dopo `chiudi valuation` su un titolo e rilanciato riparte dal report.
- **`--produzione`**: non si prova. Si prova che senza il sì il comando si ferma prima di ogni scrittura (con un `TURSO_DATABASE_URL` finto in un ambiente di prova).
- **Le schermate** (app avviata su il file delle prove, porta 3200): `/analyses` e la pagina di una delle due analisi, a 1280 e 390. Deve esserci: verdetto, affidabilità coi motivi, scheda del margine coi fattori, scheda dei controlli, riga dei cinque campioni, intervallo delle lenti, il chip «Claude Code». Non deve cambiare nient'altro rispetto a un'analisi del seed.
- **Impatto su chi usa l'app**: nessuno finché non lancia il comando; un'analisi dell'app non cambia in niente.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL, nessuna migrazione, nessuna variabile nuova obbligatoria (`DEEP_VALUE_USER_EMAIL` è facoltativa e sta solo in `.env.local`).

## 9. Documentazione

- `.claude/commands/deep-value.md`: riscritto (§ 4.4); via la riga «Sospeso».
- `doc/guide/collaudo.md` § 6: la ricetta del tsconfig diventa «`scripts/tsconfig.scripts.json`»; una riga sul database delle prove e su come guardarlo.
- `doc/guide/valutazione.md` § 2.9: una frase, «la chiusura di una valutazione è `closeValuation` (`lib/report/valuation-close.ts`), la stessa per l'app e per `/deep-value`». Il file è a 339 righe su 400.
- `AGENTS.md`: nella riga `ai/ (prompts)` entrano `deep-value-requests.ts` e `lens-requests.ts`, in `report/` `valuation-close.ts` e `produced-by.ts`, in `scripts/` `deep-value/`; saldo zero di righe.
- `CLAUDE.md`: «Last Updated» (≤ 1.100 caratteri); in § Next Priorities «Live:» perde la 10. Saldo atteso: sotto +200 caratteri.
- `WORKFLOW.md § 3`: una riga, «le prove col comando: `/deep-value` senza `--produzione`, database in `~/Documents/stock-analysis-runs/prove/`».
- Indice: riga A1 di § 5 «unita il …»; C-35 esiste nel codice con quei nomi.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| L'esito «non so valutarla» nel comando | 11 (lo scrive `closeValuation`, quindi il comando lo salva senza toccarlo; la 11 lo fa riconoscere a `stato` e ferma le lenti) |
| Il «prossimo passo» calcolato nella riga finale | 23d |
| I lotti del giro e la mappa dei casi (`--lotto`) | 17: qui `--lotto N` è accettato e legge l'elenco da `proveDir/lotti.json` nella forma scritta in § 4.4, che la 17 scrive |
| La ricerca dell'app a pagine | 16 |
| Le misure di durata e costo sull'API | 17 (le sei run di riscontro) |

---

`/implementa doc/evoluzioni/10-deep-value-sul-codice.md` · Fable 5.2 · medium · L · sposta la chiusura della valutazione e i prompt in moduli che app e comando condividono: attraversa `lib/ai`, `lib/report`, le route e gli script.
