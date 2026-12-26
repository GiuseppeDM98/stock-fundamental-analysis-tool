# 23c — Il consulente dà i pesi: i limiti, il supervisore, il report da sfogliare, «Applica»

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 23a unita (`lib/advisor/holdings.ts`), 23b unita (i candidati, il prossimo passo, C-39), 21 unita (`lotValueEur`: i pesi di oggi in euro), 19a unita (`stale`), 11 unita (`readLatest`). **La usano**: 23d (la strategia in vigore).
> **Il riferimento**: net-worth-tracker, `doc/guide/consulente-supervisore.md`, `consulente-libro.md`, `lib/utils/adviceSupervisor*.ts`, `lib/utils/allocationAdviceApply.ts`.

Sui titoli che l'analisi dice sottovalutati l'owner vuole una mano a decidere quanto di ciascuno (punto 1): una proposta con dei limiti ragionati, riletta da un secondo modello prima che lui la veda, che può correggere e poi mettere in vigore.

## 1. Il problema oggi

1. **Nessun peso esiste nell'app.** Il portafoglio ha lotti e valori (`Position`); la riga del consulente porta la posizione e il verdetto per titolo (`lib/stocks/ticker-summary.ts:164`), mai quanto il titolo pesa o dovrebbe pesare. Non esiste una strategia salvata.
2. **Quali titoli sono «comprabili» lo sa solo chi legge le liste**: il verdetto, la distanza, l'affidabilità, «superata» e «non so valutarla» stanno nella lettura unica (`readLatest`, `readValuation` con `stale`), una riga per volta.
3. **Il margine di sicurezza è già del codice** (`computeMarginOfSafety`, `lib/report/margin-of-safety.ts`): l'owner non lo imposta e il consulente non deve reinventarlo (D-263).
4. **Nel riferimento** la proposta si corregge solo a parole (l'unico campo è una `Textarea`), «Applica» fa più scritture dal browser, non atomiche, e una revisione i cui numeri non reggono lascia il testo nuovo sopra i numeri vecchi (`reportFromReview`). Qui tre scelte dell'owner e del pianificatore cambiano questi punti (D-289, T-237, § 3).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| W1 | I titoli che si possono pesare li sceglie il codice: un'analisi finita coi valori, non superata, col prezzo sotto il prezzo d'acquisto, nella stessa valuta; gli altri sono elencati col motivo | `__tests__/advisor-weights.test.ts` (`eligibleTitles`) |
| W2 | Il consulente propone i limiti (numero massimo di titoli, peso massimo per titolo e per settore) col perché, e un peso per ogni titolo pesabile; ciò che non investe resta liquido; se niente è pesabile dice di aspettare, senza chiamare il modello | route test; `__tests__/advisor-path-prompts.test.ts` |
| W3 | Il codice fa rispettare i limiti: pesi, titoli «già in portafoglio, fuori dai pesi» e liquidità fanno 100, liquidità mai negativa, nessun titolo fuori elenco, tetto per titolo e per settore, numero massimo; un'analisi con affidabilità bassa pesa al più metà del massimo per titolo | `__tests__/advisor-weights.test.ts` (`checkWeights`) |
| W4 | Un secondo modello (Fable 5.2 a `high`) rilegge la proposta prima che l'owner la veda; se trova un punto non lieve, una correzione automatica, una volta sola; finché la rilettura è in corso la pagina non mostra i pesi né «Applica»; poi l'owner vede la proposta corretta, i punti e il loro esito | `__tests__/advisor-supervisor.test.ts`, route test |
| W5 | Se la rilettura non riesce la proposta si vede con «non riletta», si può riprovare, e «Applica» resta disponibile | route test; componente |
| W6 | L'owner corregge a mano un peso o un limite: il codice ricalcola la liquidità e i tetti senza chiamare il modello, e non lascia applicare finché i vincoli non tornano; la pagina dice che i pesi ritoccati non sono stati riletti; può anche chiedere una modifica a parole | route test; componente |
| W7 | «Applica» è una scrittura sola sul server: salva la strategia in vigore e aggiunge alla watchlist le voci spuntate. Nessun ordine, nessuna operazione | `__tests__/advisor-apply-route.test.ts` |
| W8 | La proposta si legge come un report a pagine, con l'indirizzo della pagina, e si stampa | componente; e2e |
| W9 | Ogni richiesta sta sotto i 240 s | la corsa vera, col sì |
| W10 | Quanto pesa oggi un titolo si misura sul capitale destinato alle azioni, in euro, liquidità compresa, che l'owner scrive e cambia quando vuole; senza la cifra nessun peso di oggi è noto e la pagina lo dice, col campo per scriverla; la cifra non sta in nessun messaggio a un modello | `__tests__/advisor-holdings.test.ts`, `advisor-capital-route.test.ts`, `advisor-path-route.test.ts` |
| W11 | I titoli posseduti che oggi non si possono pesare sono righe «già in portafoglio, fuori dai pesi»: contano nella somma, nel tetto di settore e nel numero di titoli, da sole non sono una violazione, e né il modello né l'owner le cambiano nella proposta | `__tests__/advisor-weights.test.ts`, route test |

## 3. Decisioni

- **Dell'owner**: D-260 (solo analisi non superate e prezzo sotto il prezzo d'acquisto, verificato dal codice; se niente è scontato dice di aspettare; il non investito resta liquido; non spinge mai a comprare), D-261 (i limiti li suggerisce lui col perché, l'owner li conferma o li cambia, il codice li fa rispettare), D-262 (affidabilità bassa: al più metà del massimo per titolo, col motivo in vista), D-263 (nessun margine più severo: resta quello del codice), D-264 (il supervisore è Fable 5.2 a `high`; guarda il ragionamento, le somme restano al codice), D-265 (una correzione automatica, una volta sola), **D-288** (rilettura fallita: «non riletta», riprova, «Applica» disponibile), **D-289** (i pesi anche a mano), **D-291** (il peso di oggi si misura sul capitale destinato alle azioni, in euro, liquidità compresa, che l'owner scrive e può cambiare in ogni momento; resta nel database, mai a un modello), **D-292** (i titoli posseduti che oggi non si possono pesare sono righe fuori dai pesi, che contano nella somma, nel settore e nel numero), D-257.
- **Adottate, ribaltabili**: T-237 («Applica» è una scrittura sola lato server), T-235.
- **Adottate qui, ribaltabili** (T-272):
  - **I pesi sono percentuali del capitale destinato alle azioni** (titoli più liquidità), non importi: al modello non va un euro.
  - **Il peso di oggi** di un titolo posseduto è il suo valore in euro sul maggiore fra il capitale e il valore dei titoli posseduti: lo calcola una funzione sola (`portfolioWeightPct`, `lib/advisor/holdings.ts`, nata nella 23a), la stessa per la proposta e per il seguito (23d), e al modello si dice che cos'è. Senza capitale non c'è.
  - **Un capitale più basso del valore dei titoli** (il mercato è salito, o la cifra è vecchia) non si rifiuta: si misura sul valore dei titoli e la pagina lo dice.
  - **Il capitale è una cifra sola per utente**: sta sul percorso finché non c'è una strategia, «Applica» lo copia sulla strategia, e da lì una sola scrittura (`PUT /api/advisor/capital`) aggiorna la strategia e il percorso vivo insieme, così la cifra vecchia non torna al prossimo «Applica». Un percorso nuovo parte da quella cifra. È facoltativo: senza, i pesi si chiedono lo stesso.
  - **Cambiare il capitale non fa invecchiare** la proposta né la strategia: i pesi sono percentuali. Cambiano, alla lettura seguente, i pesi di oggi, i casi e gli avvisi.
  - **I titoli fuori dai pesi sono una fotografia** presa quando la proposta si calcola, coi pesi troncati a un decimale. Una riga di peso sconosciuto (senza capitale, senza quotazione, senza cambio) conta nel numero di titoli e vale 0 nella somma e nel settore: la pagina dice che la liquidità la comprende.
  - **Il settore** è quello che l'analisi ha salvato (`Analysis.sector`), confrontato senza maiuscole; due nomi diversi dello stesso settore contano come due settori: limite dichiarato.
  - **Se la proposta del modello viola un vincolo**: un secondo tentativo con le violazioni scritte; se viola ancora, il codice la ripara nell'ordine fisso di § 4.2 (fuori elenco, numero di titoli, tetto per titolo, tetto per settore, somma) e lo dice in una frase. Oltre il numero massimo si azzerano i pesi più piccoli.
  - **Il secondo tentativo si salta** se quotazioni e prima chiamata hanno superato 110 secondi: si passa alla riparazione.
  - **Un limite diverso da quello scritto dall'owner** è un suggerimento ammesso (D-261), ma il codice lo segnala: la pagina mostra accanto il suo e «Rimetti il tuo».
  - **Una revisione o una correzione i cui numeri non reggono lascia la proposta di prima**, con l'errore: mai un testo nuovo sopra numeri vecchi.
  - **La correzione automatica è una per percorso**, conta quando atterra (una fallita non consuma il tentativo, ma si riprova solo col pulsante), e non parte su una proposta ritoccata a mano.
  - **Uno stadio fallito della coda non si ripete da solo**: ogni nuova chiamata a pagamento dopo un errore vuole un clic.
  - **Una modifica a mano cancella la rilettura**: la pagina dice «non riletta dopo la tua modifica» e «Fai rileggere» la chiede; da sola non parte.
  - **Una strategia applicata resta in vigore** finché non se ne applica un'altra: rifare, rivedere o ritoccare la proposta riporta il percorso da `applied` a `ready` e non tocca `Strategy`. Su un percorso applicato la coda non parte.
  - **La richiesta dell'owner viaggia con la proposta** (`ownerRequest`): il supervisore giudica se le conseguenze sono dette, non annulla la modifica.
  - **Il supervisore è una richiesta sola**; la leva sopra i 240 s è dividerla in due (i fatti; le scelte), come nel riferimento.
  - **Il report ha sei pagine fisse**, costruite dai dati salvati, non dal testo del modello spezzato per titoli.
  - **Una proposta invecchia**: se dopo la sua data è stata salvata un'analisi di un titolo pesato, un titolo pesato non è più pesabile, o è diventato pesabile un titolo che non era nell'elenco su cui è stata calcolata (vale anche per «aspetta»), o i titoli posseduti fuori dai pesi non sono più gli stessi, la pagina lo dice e propone di rifarla. Su una strategia già applicata un titolo pesato uscito solo perché il prezzo è salito, o perché oggi manca la quotazione, non la fa invecchiare, e nemmeno un cambio fra i titoli fuori dai pesi.

## 4. La soluzione

### 4.1 Lo schema

```prisma
model Strategy {
  userId          String   @id
  pathId          String
  constraintsJson String   // StrategyConstraints
  weightsJson     String   // { weights: { ticker, weightPct }[]; heldOutside: HeldOutside[]; cashPct }
  capitalEur      Float?   // what the owner sets aside for stocks, cash included; never sent to a model
  appliedAt       DateTime @default(now())
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

`AdvisorPath` guadagna `proposalJson String?`, `supervisorJson String?`, `correctionLandedAt DateTime?` (quando la correzione automatica è atterrata; nessuno la azzera), `appliedAt DateTime?`, `capitalEur Float?` (il capitale destinato alle azioni, liquidità compresa); `status` ammette anche `"applied"`. `User` guadagna `strategy Strategy?` (Prisma vuole la relazione inversa). `npx prisma migrate dev --name advisor_strategy`. `wipeFixtureUsers` (`scripts/seed-e2e.ts`) cancella anche `Strategy`: cancella ogni figlia a mano.

### 4.2 I pesi (`lib/advisor/weights.ts`, puro)

Il peso di oggi viene da `lib/advisor/holdings.ts` (23a § 4.5): `weights.ts` non lo ricalcola. Quel file cambia così:

```ts
/** What the held titles are worth today, in euro: null for a title with a lot whose value is unknown; the total counts the known ones. */
export function heldValues(openLots: ({ ticker: string } & Parameters<typeof lotValueEur>[0])[], quotes: Map<string, { price: number; currency: string | null }>, rates: Record<string, number>): { byTicker: Map<string, number | null>; totalEur: number };
/** What a held title weighs, in percent of max(capital, value of the held titles). The only definition. Null without a value or without the capital. */
export function portfolioWeightPct(valueEur: number | null, heldTotalEur: number, capitalEur: number | null): number | null;
```

`heldValues` è la somma che oggi sta dentro `holdingWeights`, che da qui la chiama. `portfolioWeightPct` guadagna il terzo parametro; è `null` anche con un divisore non positivo. `holdingWeights` (gli stadi `interview` e `titles`) tiene firma e risultato: passa `totalEur` anche come capitale, cioè la quota fra i titoli posseduti, e i suoi test non cambiano.

```ts
export const LOW_RELIABILITY_CAP_FACTOR = 0.5;
export const WEIGHT_SUM_TOLERANCE = 0.1;      // percentage points

/** The same bounds as the owner's own answers (advisorAnswersSchema, 23a). */
export const strategyConstraintsSchema = z.object({
  maxTitles: z.number().int().min(1).max(40),
  maxWeightPerTitle: z.number().min(1).max(100),
  maxWeightPerSector: z.number().min(1).max(100),
});
export type StrategyConstraints = z.infer<typeof strategyConstraintsSchema>;
/** The limits the proposal sets differently from what the owner wrote; a limit the owner left empty never counts. */
export function changedLimits(c: StrategyConstraints, answers: Pick<AdvisorAnswers, keyof StrategyConstraints>): (keyof StrategyConstraints)[];

/** The upside to the base intrinsic value, in percent of the PRICE: (base − price) / price × 100. */
export function upsideToBasePct(price: number, base: number): number;

export type ExclusionReason = "no_analysis" | "unvaluable" | "not_buy" | "stale" | "no_price" | "currency_mismatch";
export type EligibleTitle = {
  ticker: string; companyName: string; sector: string | null;
  reliability: ReliabilityLevel | null;
  underBuyPct: number;            // how far under the buy price, percent
  upsidePct: number | null;       // upsideToBasePct
  marginOfSafetyPct: number;      // the code's own
  held: boolean;
  currentWeightPct: number | null; // portfolioWeightPct (lib/advisor/holdings.ts); null when not held or not known
};
export type Excluded = {
  ticker: string; companyName: string; sector: string | null; reason: ExclusionReason; stale?: StaleReason[];
  held: boolean;
  currentWeightPct: number | null; // as above
};
/** A held title that cannot be weighed today: it takes room in the portfolio, and nobody changes it in a proposal. */
export type HeldOutside = { ticker: string; companyName: string; sector: string | null; weightPct: number | null; reason: ExclusionReason };
/** The held ones among the excluded, their weight cut to one decimal. */
export function heldOutsideOf(excluded: Excluded[]): HeldOutside[];

/** The stocks a strategy may weigh, and why the others may not: computed, never chosen by a model. */
export function eligibleTitles(rows: { ticker: string; companyName: string; sector: string | null; read: LatestRead; held: boolean; currentWeightPct: number | null }[]): { eligible: EligibleTitle[]; excluded: Excluded[] };
/** The most one title may weigh: the limit, or half of it on a low-reliability analysis. */
export function titleCap(t: Pick<EligibleTitle, "reliability">, c: StrategyConstraints): number;

export type ProposedWeight = { ticker: string; weightPct: number; why: string };
export type WeightsProposal = {
  summary: string;
  constraints: StrategyConstraints | null; constraintsWhy: string; // null only when no title was eligible and the owner had not written all three
  weights: ProposedWeight[]; cashPct: number; risks: string[];
  heldOutside: HeldOutside[];      // written by the code, never by the model or by hand
  basedOn: string;                 // ISO instant: the eligible list it was computed on
  eligibleTickers: string[];       // that list, with the titles left at zero
  repairedNote: string | null;     // what the code had to change, in words
  editedByHand: boolean;
  ownerRequest: string | null;     // the change the owner asked for in words
};
/** What the code can check and repair: a proposal with its limits. */
export type CheckedProposal = WeightsProposal & { constraints: StrategyConstraints };
export type WeightIssue =
  | { kind: "not_eligible"; ticker: string } | { kind: "over_title_cap"; ticker: string; limit: number; value: number }
  | { kind: "over_sector_cap"; sector: string; limit: number; value: number }
  | { kind: "too_many"; limit: number; value: number } | { kind: "sum"; value: number } | { kind: "negative"; ticker: string }
  | { kind: "negative_cash"; value: number };

export function checkWeights(p: Pick<CheckedProposal, "constraints" | "weights" | "cashPct" | "heldOutside">, eligible: EligibleTitle[]): WeightIssue[];
/** The proposal made valid by the code alone: what is not eligible goes, what is over a cap comes down, the rest is cash. */
export function repairWeights(p: CheckedProposal, eligible: EligibleTitle[]): CheckedProposal;
/** Null on a text without a readable block, or with a limit missing or out of strategyConstraintsSchema. */
export function parseWeightsLenient(text: string): Omit<CheckedProposal, "heldOutside" | "basedOn" | "eligibleTickers" | "repairedNote" | "editedByHand" | "ownerRequest"> | null;
/** `applied`: the path's status is "applied". */
export function isProposalOutdated(p: WeightsProposal, eligible: EligibleTitle[], excluded: Excluded[], latestAnalysisAt: Record<string, string>, opts: { applied: boolean }): boolean;
```

`eligibleTitles`: `read.kind === "none"` → `no_analysis`; `unvaluable` → `unvaluable`; valutata con `stale` non vuoto → `stale` (coi motivi); senza prezzo → `no_price`; `currencyMismatch` → `currency_mismatch`; verdetto diverso da `buy` → `not_buy`; altrimenti pesabile. `upsidePct` = `upsideToBasePct(prezzo, intrinsic.base)`, mai `distanceToIntrinsicPct` cambiato di segno: quello è una percentuale del valore (`lib/report/valuation-read.ts:134-135`), questo del prezzo.

`checkWeights`: `sum` è pesi + `heldOutside` + liquidità, che devono fare 100. I titoli con peso zero non contano nel numero; ogni riga di `heldOutside` sì. Il peso di `heldOutside` entra nel totale del suo settore. Una riga di peso `null` vale 0 nella somma e nel settore. Da sole quelle righe non sono una violazione: `too_many` esce solo se almeno un titolo ha un peso proposto maggiore di zero, `over_sector_cap` solo se ne ha uno in quel settore; `over_title_cap` non le guarda mai. Il settore di un titolo senza settore è il titolo stesso; `negative_cash` quando `cashPct < −WEIGHT_SUM_TOLERANCE`, sulla proposta del modello come su una modifica a mano (lì la liquidità è ricalcolata, quindi `sum` non scatta mai). Ogni confronto con un tetto passa da `withoutFloatNoise` (`lib/report/valuation.ts:12`): 1,1 + 2,2 non supera un tetto di 3,3.

`repairWeights`, in quest'ordine:

1. i titoli fuori elenco e i pesi negativi vanno a 0;
2. oltre `maxTitles − heldOutside.length` (mai sotto zero) si azzerano i pesi più piccoli; a parità quello col rialzo minore, poi l'ultimo in ordine alfabetico;
3. ogni titolo scende al suo `titleCap` (la metà del massimo ad affidabilità bassa);
4. un settore oltre il tetto si riduce in proporzione fra i suoi titoli pesati, fino al tetto meno il peso di `heldOutside` in quel settore (mai sotto zero);
5. se la somma dei pesi supera 100 − Σ `heldOutside`, tutti i pesi si riducono in proporzione fino a lì;
6. i pesi si troncano a un decimale e la liquidità è 100 − Σ `heldOutside` − la loro somma.

`heldOutside` esce da `repairWeights` com'era entrata.

`isProposalOutdated` è vera quando vale una di queste:

- un titolo pesato (peso maggiore di zero) ha un'analisi più recente di `basedOn`;
- un titolo pesato non è più fra i pesabili; con `applied` si ignora se è fra gli esclusi per `not_buy` o `no_price`;
- fra i pesabili di oggi ce n'è uno che non è in `eligibleTickers`;
- senza `applied`, i simboli di `heldOutside` non sono quelli degli esclusi posseduti di oggi (uno venduto, uno comprato). I loro pesi non contano: il prezzo e il capitale non fanno invecchiare niente.

### 4.3 Il supervisore (`lib/advisor/supervisor.ts`, puro)

```ts
export const SUPERVISOR_MODEL = "claude-fable-5-2";
export const SUPERVISOR_MAX_FINDINGS = 6;
export type FindingSeverity = "minor" | "medium" | "serious";
export type SupervisorFinding = { id: string; what: string; why: string; verify: string; severity: FindingSeverity; outcome?: "fixed" | "open"; outcomeNote?: string };
export type SupervisorState = {
  status: "running" | "ready" | "failed"; error: string | null; summary: string | null;
  findings: SupervisorFinding[]; readAt: string | null;
  correction: { status: "running" | "ready" | "failed"; error: string | null; before: WeightsProposal | null } | null; // before: what the correction replaced, for the second reading
  recheck: { status: "running" | "ready" | "failed"; error: string | null } | null;
};
export type TailPath = { status: string; stageStartedAt: string | null; correctionLandedAt: string | null };
export function parseFindingsLenient(text: string): { summary: string; findings: SupervisorFinding[] } | null; // ids given here; texts cut at 700
export function correctionPoints(s: SupervisorState): SupervisorFinding[];                                     // not minor
/** The second reading's block: one outcome per known id, an unknown id dropped, a missing one absent. */
export function parseRecheckLenient(text: string, ids: string[]): { id: string; outcome: "fixed" | "open"; note: string }[] | null;
/** Whether a request of the path is still going: claimed less than RUN_RETRY_AFTER_MS ago (330 s, lib/report/run-status.ts). */
export function stageInProgress(path: Pick<TailPath, "stageStartedAt">, nowMs: number): boolean;
/** Whether the one automatic correction may run: the path is not applied, none has landed on it, and the owner has not edited the proposal by hand. */
export function canAutoCorrect(path: Pick<TailPath, "status" | "correctionLandedAt">, proposal: WeightsProposal): boolean;
/** The next stage the client asks BY ITSELF, or null: supervisor → (correction → recheck) → done. */
export function nextTailStage(proposal: WeightsProposal | null, s: SupervisorState | null, path: TailPath, nowMs: number): "supervisor" | "correction" | "recheck" | null;
```

`nextTailStage`, il primo caso che vale:

| Stato | Esito |
|---|---|
| nessuna proposta, una proposta senza pesi maggiori di zero («aspetta»), o percorso `applied` | `null` |
| `stageInProgress` | `null` |
| `s` nullo | `"supervisor"`; con `editedByHand` `null` |
| `failed` nella rilettura, nella correzione o nella seconda lettura; `running` in una delle tre (la richiesta è scaduta: vale `failed`) | `null`: si riprova solo col pulsante |
| rilettura `ready`, `correction` nulla, `correctionPoints` non vuoto e `canAutoCorrect` | `"correction"` |
| `correction` `ready` e `recheck` nullo | `"recheck"` |
| ogni altro caso | `null` |

### 4.4 Gli stadi (`POST /api/ai/advisor/path`)

Lo stadio guadagna `"weights" | "supervisor" | "correction" | "recheck" | "revise"`; il corpo, per `revise`, `request: string` (al più 1.000 caratteri). Ognuno con `claimPathStage`. I tre stadi della coda scrivono `running` nel loro posto di `supervisorJson` subito dopo il claim, e `ready` o `failed` alla fine: così una funzione tagliata a metà lascia una traccia e non si richiede da sola. Il loro errore sta lì, non in `AdvisorPath.error`. Ogni stadio che salva una proposta (`weights`, `correction`, `revise`) scrive `basedOn`, `eligibleTickers` e `heldOutside` (`heldOutsideOf`) dall'elenco che ha letto: ciò che il modello dicesse di quelle righe si ignora. `weights` e `revise` riusciti azzerano `supervisorJson` e riportano `status` da `applied` a `ready`.

- **`weights`**: `loadWeightsInput(userId: string, known?: Map<string, QuoteInput>)` (in `lib/advisor/state.ts`: per ogni titolo posseduto, in watchlist o fra i candidati, le analisi finite, la quotazione, `readLatest` con `stale`, se è posseduto, il peso di oggi da `heldValues`, `readCapital` e `portfolioWeightPct`; una valuta presunta vale `null`, come nella 23a § 4.5). Le quotazioni in `known` non si rileggono; una chiave con `null` è una quotazione chiesta e non arrivata, e non si richiede. Nessun titolo pesabile → nessuna chiamata: `proposalJson` = «aspetta» (pesi vuoti, `heldOutside`, liquidità 100 − Σ `heldOutside`, i limiti dalle risposte dell'owner se li ha scritti tutti e tre, altrimenti `constraints: null`, il riassunto da un testo fisso che elenca gli esclusi coi motivi). Altrimenti Opus 5.6 a `medium`, senza strumenti, `max_tokens` 16000, `buildWeightsPrompt`; `parseWeightsLenient` → `checkWeights`; con violazioni, una seconda chiamata che aggiunge al messaggio le violazioni in parole; ancora violazioni, o testo illeggibile al secondo giro → `repairWeights` (se illeggibile due volte: stadio fallito). Se quotazioni e prima chiamata hanno superato `SECOND_TRY_BEFORE_MS = 110_000` dall'inizio della richiesta, la seconda chiamata si salta: con violazioni si passa a `repairWeights`, con un testo illeggibile lo stadio è fallito. Salva `proposalJson` con `ownerRequest: null` ed `editedByHand: false`.
- **`supervisor`**: Fable 5.2 a `high`, senza strumenti, `max_tokens` 32000, `buildSupervisorPrompt` (legge: profilo, elenco dei pesabili e degli esclusi, la proposta con `heldOutside`, `ownerRequest` ed `editedByHand`; **non** legge i report delle analisi). `parseFindingsLenient`; illeggibile o errore → `status: "failed"` con la frase (D-288).
- **`correction`** (409 se `canAutoCorrect` è falso o `correctionPoints` è vuoto): Opus 5.6 a `medium`, `buildCorrectionPrompt` (la proposta e i punti non lievi); la proposta nuova passa da `checkWeights`: se non regge o non si legge, la proposta di prima resta, `correction.status` è `"failed"` con la frase e ogni punto è `open` con la nota. Se regge, in una sola `finishPathStage`: `proposalJson` nuovo (tiene `ownerRequest`), la proposta di prima in `correction.before`, `correction.status: "ready"`, `correctionLandedAt`.
- **`recheck`** (409 se `correction` non è `ready`): Fable 5.2 a `high`, senza strumenti, `max_tokens` 16000, `buildRecheckPrompt` (`correction.before`, la proposta corretta, i punti coi loro id); `parseRecheckLenient`: per ogni punto corretto, `fixed` o `open` con una nota; senza risposta su un punto → `open`; testo illeggibile → `recheck.status: "failed"`.
- **`revise`**: Opus 5.6 a `medium`, `buildRevisionPrompt` (la proposta e la richiesta dell'owner); stessa regola dei numeri; riuscito, salva `ownerRequest` con la richiesta ed `editedByHand: false` (la coda riparte dalla rilettura, senza correzione automatica se è già atterrata).

Il client (`components/advisor/use-advisor-run.ts`) concatena: `weights`, poi `nextTailStage` sul percorso riletto dopo ogni stadio, finché non è `null`; una richiesta per stadio; riprende da dove il percorso salvato dice. La coda non fa mai fallire la proposta: un errore del supervisore è uno stato suo.

- `GET /api/advisor/weights` → `{ capital: { capitalEur: number | null; heldTotalEur: number }; eligible: EligibleTitle[]; excluded: Excluded[]; proposal: WeightsProposal | null; supervisor: SupervisorState | null; strategy: { constraints: StrategyConstraints; weights: { ticker: string; weightPct: number }[]; heldOutside: HeldOutside[]; cashPct: number; appliedAt: string } | null; outdated: boolean }`: ciò che le pagine 3–6 mostrano, da `loadWeightsInput`; `outdated` è falso senza una proposta.
- `PUT /api/advisor/path/proposal` `{ weights: { ticker, weightPct }[], constraints }` (D-289): `constraints` passa da `strategyConstraintsSchema` (400 fuori dagli estremi); il server ricalcola `cashPct = 100 − Σ pesi − Σ heldOutside`, `checkWeights`, salva con `editedByHand: true`, azzera `supervisorJson`, riporta `status` da `applied` a `ready` e risponde `{ proposal, issues }`. `basedOn`, `eligibleTickers`, `heldOutside` e `ownerRequest` restano quelli salvati; il corpo non ha un campo per `heldOutside`. Nessuna chiamata AI.
- `POST /api/advisor/path/apply` `{ watchlist: string[] }`: 409 se uno stadio è in corso (`stageInProgress`), se la proposta manca, non ha un peso maggiore di zero, è superata dai dati (`isProposalOutdated`) o ha violazioni; in una transazione: `Strategy` (upsert, con `heldOutside` in `weightsJson` e `capitalEur` copiato dal percorso), le voci di watchlist spuntate che mancano, `AdvisorPath.status = "applied"`, `appliedAt`.
- `PUT /api/advisor/capital` `{ capitalEur: number | null }`: il corpo passa da `capitalSchema` (`types/advisor.ts`: `z.object({ capitalEur: z.number().positive().max(1_000_000_000).nullable() })`; 400 fuori), `null` toglie la cifra. Chiama `saveCapital(userId, capitalEur): Promise<boolean>` (`lib/advisor/store.ts`): in una transazione sola, `updateMany` su `Strategy` e sul percorso non archiviato dell'utente; `false` se non ha toccato nessuna riga → 409 («finisci prima il percorso»). Risponde `{ capitalEur }`. Non guarda gli stadi in corso, non tocca `status`, `proposalJson` né `supervisorJson`, non scrive la cifra nei log, nessuna chiamata AI.
- `readCapital(userId): Promise<number | null>` (`lib/advisor/store.ts`): la cifra della strategia se c'è una strategia, altrimenti quella del percorso vivo. `startNewPath` (23a) crea il percorso nuovo con `capitalEur` = `readCapital`, letto prima di archiviare.
- Le quattro route entrano negli elenchi di `e2e/authorization.spec.ts` (401) e, la `GET`, di `e2e/global-setup.ts`.

### 4.5 I prompt (`lib/ai/advisor-path-prompts.ts`)

Il contratto dei pesi:

```
You are the adviser of a private investor who picks single stocks. INVESTOR PROFILE says who they are.
ELIGIBLE TITLES lists the only stocks you may weigh: each has a full valuation that is not superseded and trades under its buy price. The code computed that list and every figure in it: you do not add a title and you do not move a figure. The margin of safety of each is the valuation's own: you do not ask for a wider one.
First set the limits of the portfolio, each with its reason from the profile: the largest number of titles, the largest weight of one title, the largest weight of one sector (percent of the capital set aside for stocks, cash included). When the investor gave a limit (INVESTOR'S OWN LIMITS), keep it unless you say why another serves them better.
Then give each eligible title a weight; 0 is allowed, and you say why you leave it out. A title marked LOW RELIABILITY may weigh at most half of the largest weight of one title: say so next to it.
HELD OUTSIDE lists the titles the investor already holds that cannot be weighed today, with what each weighs. You do not change them and you do not give them a weight; they count in the number of titles, in the weight of their sector and in the sum. An unknown weight counts as 0.
What you do not invest stays in cash. Never fill the portfolio for the sake of filling it: say what you are waiting for. You never tell the investor to buy: you say how much of the portfolio each title would deserve IF they buy. Say plainly when one of their titles (HELD OUTSIDE and NOT ELIGIBLE list them, with the reason) does not deserve a place, and why.
Weights, HELD OUTSIDE and cash sum to 100.
Return ONLY a ```json block: { "summary": "<in ${language}>", "constraints": { "maxTitles": n, "maxWeightPerTitle": pct, "maxWeightPerSector": pct, "why": "…" }, "weights": [{ "ticker": "…", "weightPct": n, "why": "…" }], "cashPct": n, "risks": ["<at most 6>"] }
```

Il messaggio: il profilo; i pesabili come tabella (simbolo, nome, settore, affidabilità, quanto sotto il prezzo d'acquisto, quanto al valore stimato, margine di sicurezza, e il peso di oggi con l'intestazione «weight today, percent of the capital set aside for stocks, cash included»); HELD OUTSIDE, la tabella di `heldOutside` (simbolo, nome, settore, peso, motivo); NOT ELIGIBLE, gli altri esclusi col motivo e il settore; i limiti dell'owner. Un titolo posseduto di peso `null` è «unknown». Nessun importo, nessun costo, nessun prezzo: `buildWeightsPrompt` e gli altri quattro costruttori non ricevono il capitale né `heldTotalEur`.

Il contratto del supervisore (`buildSupervisorPrompt`):

```
You reread another model's proposal before the investor sees it. The code has already checked the sums and the limits: you look at the reasoning.
Does each weight follow from the profile and from the figures given? Is a limit set against what the investor said, without a reason? Is a risk left out? Is anything stated that the figures do not support?
When THE INVESTOR'S REQUEST is given, the investor asked for this change: judge whether its consequences are stated, do not undo it. When the proposal is marked EDITED BY HAND, the weights and the limits are the investor's own: judge what follows from them, and say so.
HELD OUTSIDE is written by the code: never ask to change it.
At most ${SUPERVISOR_MAX_FINDINGS} points; for each: what, why, how to verify it, and a severity. No overall grade. No point is a valid answer: then "findings" is empty.
Return ONLY a ```json block: { "summary": "<in ${language}>", "findings": [{ "what": "<in ${language}>", "why": "<in ${language}>", "verify": "<in ${language}>", "severity": "minor" | "medium" | "serious" }] }
```

`buildCorrectionPrompt` e `buildRevisionPrompt` usano lo stesso sistema dei pesi, con la stessa forma JSON di uscita, e lo stesso messaggio con in coda THE PROPOSAL. Il sistema guadagna in fondo, prima della riga «Return ONLY»:

- correzione (nel messaggio anche POINTS, i punti non lievi, e THE INVESTOR'S REQUEST quando c'è): «THE PROPOSAL is yours and a second model has reread it. Change only what POINTS asks; keep the rest as it is; when you disagree with a point keep your choice and say why. When THE INVESTOR'S REQUEST is given, the investor asked for that change: state its consequences, do not undo it.»
- revisione (nel messaggio anche THE INVESTOR'S REQUEST): «Apply THE INVESTOR'S REQUEST to THE PROPOSAL inside the limits; keep the rest as it is; say plainly what the change costs.»

La seconda lettura (`buildRecheckPrompt`; il messaggio porta THE PROPOSAL BEFORE, THE PROPOSAL AFTER, POINTS con gli id e THE INVESTOR'S REQUEST quando c'è):

```
You raised POINTS on a proposal, and its author has corrected it. For each point say whether THE PROPOSAL AFTER answers it: "fixed" when it changed what the point asked, or gave a reason that holds for keeping it; "open" otherwise. One sentence of note for each.
When THE INVESTOR'S REQUEST is given, the investor asked for that change: do not ask to undo it.
Raise no new point. Return ONLY a ```json block: { "points": [{ "id": "<the id given>", "outcome": "fixed" | "open", "note": "<in ${language}>" }] }
```

### 4.6 A schermo (`components/advisor/advisor-book.tsx`)

Sei pagine, con `?pagina=` nell'indirizzo, «Indietro» e «Avanti», l'indice in alto. I dati delle pagine 3–6 vengono da `GET /api/advisor/weights`, riletto dopo ogni stadio. Finché uno stadio gira o `nextTailStage` non è `null`, le pagine 4 e 6 mostrano «Un secondo modello sta rileggendo la proposta» (durante `weights` e `revise` «Il consulente sta preparando i pesi»), senza pesi e senza «Applica»; a coda finita o fallita si vedono (D-288).

1. **Chi sei**: il ritratto del profilo.
2. **I titoli**: i candidati per gruppo, col perché (23b).
3. **Che cosa è scontato oggi**: i pesabili (verdetto, quanto sotto il prezzo d'acquisto, affidabilità col suo badge, «entra con peso ridotto» dove vale) e gli esclusi, ciascuno col suo motivo in parole e il collegamento alla sua pagina. In testa il campo `capitalLabel` con `capitalWhy` sotto, sempre modificabile (`PUT /api/advisor/capital`, poi la pagina rilegge i pesi): vuoto, con dei titoli posseduti, propone il loro valore di oggi arrotondato all'euro, che si salva solo se l'owner conferma; senza una cifra salvata, `capitalMissing`; con una cifra sotto `heldTotalEur`, `capitalBelowHeld`. In fondo «Chiedi i pesi» (finché non c'è una proposta), che parte anche senza capitale.
4. **I pesi**: i tre limiti col perché, modificabili, e accanto a ognuno di `changedLimits` «Tu avevi scritto {X}» con «Rimetti il tuo» (ripassa da `PUT`); senza nessun titolo pesabile, il solo riassunto al posto dei campi e di «Chiedi una modifica»; una riga per titolo col peso in un campo e il suo perché; sotto, `heldOutsideTitle` con le righe di `heldOutside` in sola lettura (peso o `weightUnknown`, e il motivo), anche quando nessun titolo è pesabile; la liquidità calcolata, e `cashIncludesUnknown` se una riga non ha un peso; se quella riga ora un peso ce l'ha (il capitale è stato scritto dopo), «Rifai i pesi»; senza capitale, `capitalMissing` col collegamento alla pagina 3; poi le violazioni in rosso (testo e icona) e `repairedNote`; «Chiedi una modifica» (un campo di testo, al più 1.000 caratteri).
5. **La rilettura**: lo stato («riletta da un secondo modello», «in corso», «non riletta» con «Riprova la rilettura», «non riletta dopo la tua modifica» con «Fai rileggere» su una proposta con `editedByHand` e nessuna rilettura); quando è fallito quel passo, «Riprova la correzione» (solo se `canAutoCorrect`) o «Riprova la seconda lettura»; il riassunto, i punti con la gravità e, dopo la correzione, l'esito di ciascuno; i rischi.
6. **Che cosa fare ora**: se la proposta è superata dai dati, lo dice e offre «Rifai i pesi»; altrimenti le spunte della watchlist e «Applica» (spento con la frase del motivo finché ci sono violazioni; assente senza un peso maggiore di zero); applicata: la data, e il prossimo passo; rifatta o ritoccata dopo «Applica»: «in vigore resta la strategia del {data}, finché non applichi questa».

Chiavi nuove (EN / IT), fra le altre: `capitalLabel` «Capital set aside for stocks, cash included (€)» / «Capitale destinato alle azioni, liquidità compresa (€)»; `capitalWhy` «This figure stays in the app: no model receives it. Change it whenever it changes.» / «Questa cifra resta nell'app: nessun modello la riceve. Cambiala quando cambia.»; `capitalMissing` «Without the capital set aside for stocks I cannot say how much a title weighs today, nor whether it weighs too much.» / «Senza il capitale destinato alle azioni non posso dire quanto pesa oggi un titolo, né se pesa troppo.»; `capitalBelowHeld` «Your stocks are worth more than this figure: the weights are measured on their value.» / «I tuoi titoli valgono più di questa cifra: i pesi si misurano sul loro valore.»; `heldOutsideTitle` «Already in the portfolio, outside the weights» / «Già in portafoglio, fuori dai pesi»; `weightUnknown` «weight unknown» / «peso sconosciuto»; `cashIncludesUnknown` «The cash shown includes the titles whose weight is unknown.» / «La liquidità mostrata comprende i titoli di peso sconosciuto.».

L'accento dell'AI solo su ciò che scrive il modello (DESIGN.md § AI surfaces). In stampa tutte le pagine tranne la sesta. Il prossimo passo (`lib/advisor/next-step.ts`): `NextStep` guadagna `| { kind: "ask_weights" } | { kind: "apply" }`, dopo `analyze`; `AdvisorState` guadagna

```ts
eligible: string[];
proposal: { hasWeights: boolean; outdated: boolean; applied: boolean } | null; // hasWeights: at least one weight above zero
strategy: { appliedAt: string } | null;
```

`ask_weights` vale con almeno un pesabile e nessuna proposta, o una superata; `apply` con `hasWeights && !outdated && !applied`: «aspetta» non lo dà mai.

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: pesi e strategia vivono nel consulente; niente di loro entra in un prompt di Deep Value, lente o ricerca. Al modello vanno percentuali, mai importi: il capitale (D-291) sta su `AdvisorPath` e `Strategy`, si legge solo nel codice, e un test sul testo dei messaggi lo prova.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: quali titoli si pesano, i tetti, la somma, la metà per l'affidabilità bassa sono del codice; il modello propone dentro quel recinto e il codice lo rifà. Il supervisore giudica il ragionamento, non rifà i conti.
- **Non spinge mai a comprare**: lo vietano i due contratti; la pagina dice «se compri» e «Applica» non compra niente.
- **Valute** (regola 13): un titolo con analisi e quotazione in valute diverse non ha un verdetto, quindi non è pesabile; i pesi di oggi sono in euro coi cambi della 21, e il capitale è in euro.
- **Fable 5.2**: il thinking non si spegne e uno strumento forzato è un 400 (come sui 5.6); chiede la conservazione dei dati a 30 giorni sull'organizzazione. **Prima del codice**, col sì: una richiesta da una riga a `claude-fable-5-2`; un 400 per la conservazione ferma la sessione (l'impostazione è dell'owner, nella Console).
- **Sotto i 240 s** (regola 16): `weights` 40–90 s, fino a 180 s col secondo tentativo, più le quotazioni di posseduti, seguiti e candidati (senza cache fino alla 24: circa dieci secondi ogni trenta); oltre 110 s il secondo tentativo si salta (§ 4.4); `supervisor` 60–150 s; `correction` 40–90 s; `recheck` 30–60 s. Leve: il supervisore diviso in due richieste; l'effort dell'autore da `medium` a `low`.
- **Due schede aperte**: `claimPathStage` rifiuta la seconda richiesta; `PUT …/proposal` e `POST …/apply` durante uno stadio in corso rispondono 409: la correzione può star riscrivendo la proposta che si sta applicando.
- **Migrazioni** (regola 12): additiva.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/advisor-holdings.test.ts` (23a) | `portfolioWeightPct`: 8.000 su titoli per 16.000 e capitale 40.000 → 20; capitale 10.000 sotto i 16.000 dei titoli → 50; senza capitale, senza valore → `null`; `heldValues` con un lotto senza cambio → `null` per quel titolo, il totale conta gli altri; i casi di `holdingWeights` della 23a restano verdi | dividere per i soli titoli posseduti quando il capitale c'è |
| Puro | `__tests__/advisor-weights.test.ts` | i sei motivi d'esclusione; `titleCap` 20 → 10 su affidabilità bassa; `checkWeights`: somma 99,95 buona, 98 no; titolo fuori elenco; sopra il tetto del titolo e del settore; sette titoli con limite sei (uno a zero non conta); otto titoli di otto settori al 20 % con liquidità −60 → `negative_cash`; 1,1 + 2,2 nello stesso settore con tetto 3,3 → nessuna violazione; `repairWeights` rende zero violazioni e dice che cosa ha cambiato: sette titoli al 18 % con massimo sei → sei al 16,6 e liquidità 0,4; un titolo ad affidabilità bassa scende alla metà del massimo; `upsideToBasePct(66, 100)` dà circa 51,5, non 34; `parseWeightsLenient` rifiuta un limite di 0 titoli o del 250 %; `changedLimits` col limite dell'owner vuoto e diverso; `heldOutside`: 40 + pesi 50 + liquidità 10 → nessuna violazione, con liquidità 50 → `sum`; un titolo fuori dai pesi al 45 % con tetto di settore 30 e nessun peso proposto in quel settore → nessuna violazione; fuori 20 e proposto 15 nello stesso settore con tetto 30 → `over_sector_cap`, e la riparazione lo porta a 10; quattro fuori e tre pesati con massimo sei → `too_many`, e la riparazione ne lascia due; sette fuori, massimo sei e nessun peso → nessuna violazione; una riga di peso `null` conta nel numero e non nella somma; `repairWeights` non tocca `heldOutside`; `isProposalOutdated`: un titolo fuori dai pesi venduto → vera sulla proposta, falsa sulla strategia applicata; lo stesso titolo con un altro peso → falsa; «aspetta» e poi un titolo entra → vera; titolo pesato salito sopra il prezzo d'acquisto → vera sulla proposta, falsa sulla strategia applicata; analisi nuova → vera in entrambe | pesare un titolo «osserva»; non guardare `eligibleTickers`; lasciare `heldOutside` fuori dalla somma |
| Puro | `__tests__/advisor-supervisor.test.ts` | lettura tollerante (gravità ignota scartata, testi tagliati, al più sei); `correctionPoints` senza i lievi; `parseRecheckLenient` (id ignoto scartato, testo senza blocco → `null`); `canAutoCorrect` falso dopo una correzione atterrata, su proposta ritoccata a mano e su percorso applicato; `nextTailStage` su ogni riga della tabella di § 4.3, e in più: correzione fallita → `null`; `running` con `stageStartedAt` di 331 s fa → `null`; dopo una revisione con `correctionLandedAt` scritto e un punto serio → `null` | correggere due volte; richiedere uno stadio fallito |
| Puro | `__tests__/advisor-path-prompts.test.ts` | il messaggio dei pesi senza importi né prezzi, con la tabella HELD OUTSIDE e «unknown» dove il peso manca; il contratto dice che quelle righe non si cambiano e che la somma le comprende; il contratto vieta di aggiungere titoli, di chiedere un margine più largo, di dire «compra»; il supervisore non riceve i report; i quattro contratti nominano la forma JSON e la lingua; `ownerRequest` arriva a supervisore, correzione e seconda lettura | — |
| Puro | `__tests__/next-step.test.ts` (23b) | «aspetta» non superata → né `ask_weights` né `apply`; superata → `ask_weights`; pesi pronti → `apply`; applicata → nessuno dei due | — |
| Route | `__tests__/advisor-path-route.test.ts` | con `capitalEur` 70.000 sul percorso e sulla strategia, il testo mandato al modello (secondo argomento del ciclo: sistema e messaggi) nei cinque stadi non contiene `70000`, `70.000` né `70,000`; un blocco del modello che riscrive `heldOutside` → restano le righe del codice; `POST /api/advisor/path/new` → il percorso nuovo ha il capitale della strategia; nessun pesabile → nessuna chiamata e proposta «aspetta», con la liquidità al netto di `heldOutside`; violazione → una seconda chiamata, poi la riparazione; prima chiamata oltre 110 s (orologio finto) → nessuna seconda chiamata e la riparazione, o stadio fallito se il testo era illeggibile; supervisore su `claude-fable-5-2` a `high`; errore → `failed` e proposta intatta; correzione che non regge → proposta di prima, `correction` `failed`, punti aperti e `correctionLandedAt` nullo; correzione atterrata → `correctionLandedAt` scritto, `before` salvato, e resta dopo `weights` e `revise`; `revise` con numeri rotti → proposta di prima; `revise` e `weights` su un percorso applicato → `ready`, `Strategy` intatta | salvare il testo nuovo coi numeri vecchi; aggiungere il capitale al messaggio |
| Route | `__tests__/advisor-weights-route.test.ts` | 401; pesabili, esclusi, proposta, rilettura, strategia, capitale e `outdated` del solo utente; senza capitale ogni `currentWeightPct` è `null`; con `known` un titolo già quotato non si richiede; dopo un cambio di capitale `outdated` resta falso e i pesi di oggi cambiano | far invecchiare la proposta col capitale |
| Route | `__tests__/advisor-capital-route.test.ts` | 401; zero, un negativo e un testo → 400; `null` toglie la cifra; senza percorso né strategia → 409; con una strategia applicata scrive sulla strategia e sul percorso vivo, solo dell'utente, e lascia intatti `status`, proposta e rilettura | scrivere solo sulla strategia |
| Route | `__tests__/advisor-proposal-route.test.ts`, `advisor-apply-route.test.ts` | la modifica a mano ricalcola la liquidità al netto di `heldOutside`, che resta quella salvata anche se il corpo ne porta una, risponde le violazioni, azzera la rilettura e riporta `applied` a `ready`; un limite fuori dagli estremi → 400; otto titoli al 20 % → `negative_cash`, e `apply` risponde 409; `apply` con violazioni, durante uno stadio in corso o su «aspetta» → 409; riuscito: una transazione con strategia (capitale e `heldOutside` compresi), watchlist e stato; solo dell'utente | applicare con violazioni |
| Componente | `advisor-book` | le sei pagine; il campo del capitale vuoto propone il valore dei titoli e non lo salva da solo; senza capitale la frase; le righe fuori dai pesi senza un campo; «non riletta» con «Riprova» e «Applica» acceso; durante la rilettura né pesi né «Applica»; «non riletta dopo la tua modifica» con «Fai rileggere», e nessuna richiesta parte da sola; «Tu avevi scritto {X}» con «Rimetti il tuo»; il campo del peso; «Applica» spento con la frase | — |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts`, `e2e/authorization.spec.ts` | il seed dà all'utente B una proposta con tre pesi e un titolo fuori dai pesi, un capitale di 40.000 €, la rilettura con due punti (uno corretto) e una strategia applicata: le sei pagine, la stampa. `GET /api/advisor/weights` quota sul server: `e2e/support/test.ts` le risponde con una fixture fissa, come fa per `/api/quote/*`, e la fixture di `GET /api/advisor/next-step` (23b) segue il seed nuovo; le quattro route nuove senza sessione → 401 | — |

## 7. Il collaudo

- **Prima del codice**: la richiesta di prova a Fable 5.2, col sì.
- **A**: `ci:local` verde; fotografie **prima** della scheda «Percorso» coi candidati.
- **La corsa vera** (regola 7), col sì e il costo detto al lancio (stima: 1,50–3,50 $): sull'ambiente isolato, col profilo inventato e tre o quattro titoli del seed resi pesabili, uno posseduto e non pesabile, un capitale inventato di 40.000 €; `weights`, `supervisor` e, quando il supervisore chiede una correzione, `correction` e `recheck`; poi una modifica a parole. Si misurano durata e costo di ogni stadio. Atteso: i limiti col perché; nessun titolo fuori elenco; un titolo ad affidabilità bassa al più a metà del massimo; il titolo fuori dai pesi intatto e contato nella somma; la liquidità dichiarata; almeno un punto del supervisore sul ragionamento e non sulle somme.
- **Dopo**: le sei pagine nei loro stati (in corso, riletta, non riletta, non riletta dopo una modifica a mano, corretta, applicata, senza capitale, con un titolo fuori dai pesi), a 1280 e 390, e la stampa.
- **Impatto su chi usa l'app**: nel consulente compaiono i pesi, la strategia in vigore e il campo del capitale destinato alle azioni; niente cambia nel portafoglio.
- **Passo dell'elenco chiuso dell'obbligo 4**: le richieste a pagamento e la migrazione su Turso, ciascuna col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_advisor_strategy` (una tabella, cinque colonne su `AdvisorPath`: additiva). 2. `PRAGMA table_info("Strategy")`, `PRAGMA table_info("AdvisorPath")`.

## 9. Documentazione

- `doc/guide/advisor.md`: i pesi (chi è pesabile, i limiti, la riparazione), su che cosa si misura il peso di oggi (il capitale: dove sta, chi lo cambia, che non va a nessun modello, che cosa manca senza), i titoli fuori dai pesi, il supervisore (che cosa legge e che cosa no, la correzione una volta, «non riletta», che cosa riparte da solo e che cosa vuole un clic), quando una proposta invecchia, la modifica a mano e a parole, «Applica», il report a pagine; il costo e la durata misurati.
- `doc/guide/valutazione.md` § 6: Fable 5.2 fra i modelli, usato solo qui. `SETUP.md`: la conservazione dei dati chiesta da Opus 5.6 e Fable 5.2.
- `CLAUDE.md`: `Strategy` in «Architecture»; § Tech Stack (Fable 5.2 per il supervisore); «Last Updated». `AGENTS.md`: saldo zero.
- Indice: C-44 guadagna pesi, supervisore, strategia, capitale e le quattro route; C-39 i tre campi dello stato e i due passi; riga B8.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| I quattro casi di «valuta una vendita», gli avvisi, il peso che supera il massimo col mercato | 23d |
| Trasformare i pesi in importi o in ordini | chiuso per scelta (T-237): nessun ordine, nessuna operazione |
| Il campo del capitale nella scheda «Seguito» | 23d (usa la stessa route) |
| Ricavare il capitale o la liquidità dai lotti o da un estratto conto | chiuso per scelta (D-291): lo scrive l'owner |
| Un margine di sicurezza più severo per profilo | chiuso per scelta (D-263) |
| Riconoscere due nomi dello stesso settore | limite dichiarato in `advisor.md` |

---

`/implementa doc/evoluzioni/23c-consulente-pesi.md` · Fable 5.2 · medium · L · cinque stadi con due modelli, un modulo puro che decide chi si pesa e fa rispettare i limiti, la modifica a mano, una scrittura atomica e un report a sei pagine.
