# 19c — «È ancora valida?»: un parere dell'AI su un'analisi salvata, a richiesta

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 19, T-264). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 23 rilievi, nessuna decisione.
> **Dipende da**: 19a unita (`lastResultsDate`, `lastResultsOf`, `isBeforeResults`, `redoFrom`, l'avviso «superata» `StaleNotice`), 15 unita (`buildWebSearchTools(maxUses)`, `ADAPTIVE_THINKING`, Sonnet 5.6), 13a unita (`result.fx`: la valuta dei conti e quella dell'azione), 11 unita (una «non so valutarla» ha le colonne `fairValue*` nulle: è il 409 di V6), 10 unita (`lib/ai/deep-value-requests.ts` e `lens-requests.ts`, letti dal test sugli import; `prepara`, per la run vera). **La usano**: 23a (estende `position-blind-imports.test.ts`), 24 (la quotazione della route passa dalla cache).

Il codice sa dire che un'analisi è superata; non sa dire **perché** il mercato abbia cambiato idea. Prima di rifare tutta la strada (ricerca, analisi, lenti) l'owner vuole poter chiedere: le ipotesi di questa analisi reggono ancora, davanti a ciò che è uscito dopo?

## 1. Il problema oggi

1. **Nessuna richiesta legge un'analisi salvata.** I prompt di Deep Value e delle lenti non vedono mai una stima precedente, per regola (`doc/guide/valutazione.md` § 2.6, :129-136, che racconta anche di un «Review Position (AI)» tolto); l'Advisor legge una riga di riepilogo per titolo, non le ipotesi (`lib/stocks/ticker-summary.ts:164`).
2. **Le ipotesi sono salvate e strutturate**: `resultJson` porta metodo, scenari con valore, probabilità e ponte (`bridge`: il driver, la sua cifra, l'anno, il multiplo), `assumptions`, le leve dichiarate (`costOfCapital`, `leverBasis`, `dcf`), i giudizi (`components/report/types.ts`), e si rileggono con `readSavedResult` (`lib/report/parse-deep-value-json.ts`).
3. **Il modello più vicino da cui partire** è la ricerca delle date (`app/api/earnings/route.ts`): una richiesta sola non in streaming, con la ricerca web, un blocco JSON in fondo, uno `safeParse`, una scrittura. Dalla 15 gira fissa su Sonnet 5.6 con un tetto di ricerche.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| V1 | Sulla pagina di un'analisi finita coi valori e con un `resultJson` che porta i tre scenari c'è la scheda «È ancora valida?» col pulsante «Chiedi all'AI»: lancia una richiesta con ricerca web e risponde «regge» o «da rifare», coi motivi e i fatti nuovi con fonte e data | `__tests__/validity-route.test.ts`, componente |
| V2 | Il parere resta salvato accanto all'analisi con la data; riaprendo la pagina si rilegge senza spesa; se sono usciti risultati dopo che è stato chiesto, lo dice | `__tests__/validity-card.test.tsx` |
| V3 | Non cambia il verdetto, non parte da solo, non entra nel prompt di una nuova analisi, di una lente o di una ricerca | test ricorsivo sul grafo degli import e sulle select delle fasi |
| V4 | Il prompt riceve le ipotesi dell'analisi e fatti di mercato pubblici; non riceve posizione, costo, pesi, né il prezzo d'acquisto | `__tests__/validity-prompt.test.ts` |
| V5 | La richiesta sta sotto i 240 s e il suo costo è misurato alla prima corsa vera | la run (col sì), la guida |
| V6 | Su un'analisi non finita, «non so valutarla», senza i tre scenari in `resultJson` o di un altro utente la route risponde 409 o 404 e non chiama il modello | route test |
| V7 | Sulla pagina di un'analisi superata l'avviso porta il collegamento «oppure chiedi se è ancora valida», che scende alla scheda; dove la scheda non c'è, non c'è nemmeno il collegamento | `__tests__/stale-notice.test.tsx`, `__tests__/analysis-detail-body.test.tsx` |

## 3. Decisioni

- **Dell'owner**: D-247 (il pulsante; ricerca web; legge le ipotesi e ciò che è uscito dopo; «regge» o «da rifare» coi motivi; salvato accanto all'analisi; non cambia il verdetto, non parte da solo, non entra nel prompt di una nuova analisi); D-293 (2026-12-26: nei primi sette giorni dai risultati, quando sono il solo motivo, l'avviso «superata» dice «rifalla dal <data>, quando i conti saranno online» al posto del collegamento «Rifai l'analisi»; con un motivo di prezzo il collegamento c'è subito). La regola la scrive la 19a (`redoFrom`); qui decide solo che cosa sta accanto al collegamento al parere (§ 4.5).
- **Adottate, ribaltabili**: T-231 (Sonnet 5.6 a `high`, al più 8 ricerche dirette, sotto i 120 s; leva: il tetto delle ricerche da 8 a 5; una colonna dell'analisi con la data; il costo misurato alla prima run).
- **Adottate qui, ribaltabili** (T-266):
  - **Solo su un'analisi coi valori**: una «non so valutarla» non ha ipotesi di prezzo da rileggere; lì la strada è rifarla.
  - **Il parere non scade da solo**: resta, con la data; se la 19a conosce risultati usciti dopo, la scheda aggiunge «chiesto prima degli ultimi risultati».
  - **Un parere per analisi**: richiederlo sostituisce il precedente.
  - **La domanda è il titolo della scheda, il pulsante dice che cosa fa** (2026-12-26): «È ancora valida?» sta sopra anche quando il parere c'è già; il pulsante è «Chiedi all'AI», poi «Chiedi di nuovo».
  - **Nessun avviso** (19b) quando arriva: lo aspetta chi l'ha chiesto, sulla pagina.
  - **Il prezzo di oggi e quello dell'analisi entrano nel prompt** come fatti di mercato; il prezzo d'acquisto e il verdetto no (direbbero al modello che cosa conviene concludere).
  - **Il consulente non sa che un parere esiste** (2026-12-26): il parere resta solo sulla pagina dell'analisi, e la sua colonna è fuori da `ANALYSIS_SUMMARY_SELECT`, da cui il consulente legge le analisi.
  - **Il parere si può chiedere anche mentre l'avviso dice di aspettare** (2026-12-26): il collegamento al parere c'è con ogni motivo di «superata», anche nei giorni in cui `redoFrom` dà una data.

## 4. La soluzione

### 4.1 Lo schema e il mirror

`Analysis` guadagna `validityJson String?`. `DATABASE_URL="file:./dev.db" npx prisma migrate dev --name analysis_validity`. Il mirror (CLAUDE.md § Hard invariants): `types/analysis.ts` (`SavedAnalysis.validityJson?: string | null`); `ANALYSIS_LIST_SELECT` (`lib/analyses-select.ts:13`: `true`) e `ANALYSIS_SUMMARY_SELECT` (:74: `false`, è testo che le liste non leggono); `__tests__/analyses-contract.test.ts` (`EXPECTED_KEYS`, :7-54; `BLOBS`, :56-68, e il titolo «exactly the eleven text blobs», :77, che diventano dodici); la riga ricostruita a mano dalla pagina (`app/analyses/[id]/page.tsx:105-130`); il seed. `CLEARED_FROM` non cambia: una corsa non riparte su una riga finita.

Il seed (`scripts/seed-e2e.ts`): `IDS.analysisBank` guadagna `validityJson` con `verdict: "holds"` e `askedAt` successivo alla data dell'analisi; l'analisi del titolo con `lastResultsDate` aggiunto dalla 19a guadagna `validityJson` con `verdict: "redo"` e `askedAt` fra la data dell'analisi e un giorno prima di `lastResultsDate`, così mostra anche `validityBeforeResults`; se quella riga non ha un `resultJson` con la terna completa, lo si aggiunge qui, senza il blocco `run` (19a, § 5: con una `run` cambierebbero i conteggi dei badge di affidabilità di `e2e/pages.spec.ts`). `IDS.analysisGrounded` resta senza parere. Le analisi di `ORNT` non hanno `resultJson`: lì la scheda non compare.

### 4.2 Il tipo e la lettura (`lib/report/validity.ts`, puro)

```ts
export type ValidityOpinion = {
  verdict: "holds" | "redo";
  reasons: string[];                                             // at most 5 sentences, in the user's language
  changes: { fact: string; source: string | null; date: string | null }[];
  askedAt: string;                                               // ISO instant
  model: string;                                                 // the model that answered
};

/** What one opinion costs, in dollars: the figure shown beside the button, measured on a real run. */
export const VALIDITY_COST_HINT: number;

/** The saved opinion, or null when the column is empty or does not parse. */
export function parseValidityOpinion(json: string | null | undefined): ValidityOpinion | null;
/** Whether results came out after the opinion was asked: it then says less than it did. */
export function isOpinionBeforeResults(opinion: ValidityOpinion, lastResultsDate: string | null): boolean;
```

`isOpinionBeforeResults` è la regola della 19a, con la stessa funzione: `isBeforeResults(opinion.askedAt, lastResultsDate)` (`lib/report/staleness.ts`). Vera quando il giorno di `lastResultsDate` è successivo al giorno UTC di `askedAt`, entrambi ridotti a `YYYY-MM-DD`; lo stesso giorno no.

### 4.3 Il prompt (`lib/ai/validity-prompt.ts`, puro)

```ts
export const VALIDITY_MAX_SEARCHES = 8;
export const VALIDITY_MAX_TOKENS = 16000; // not streamed: under the non-streaming ceiling (AGENTS.md § AI Integration)

export type ValidityInput = {
  ticker: string; companyName: string; language: string;
  currentDate: string; analysisDate: string; // calendar days, YYYY-MM-DD (UTC)
  method: string; currency: string;
  fx: { from: string; to: string; rate: number } | null; // result.fx: the statements' currency and the share's
  units: string | null;            // result.units: the scale of driverValue
  scenarios: { name: "bear" | "base" | "bull"; intrinsic: number; probability: number | null; driver: string | null; driverValue: number | null; driverYear: number | null; multiple: number | null }[];
  assumptions: unknown;            // result.assumptions as saved
  levers: unknown;                 // costOfCapital, leverBasis and the DCF's growth and rate: the declared levers
  judgments: unknown;              // cyclicality, predictability, with their note
  priceAtAnalysis: number | null; priceAtAnalysisCurrency: string | null; // a.priceCurrency
  priceToday: number | null; priceTodayCurrency: string | null;           // quote.currency
  lastResultsDate: string | null;
};

export function buildValiditySystemPrompt(i: Pick<ValidityInput, "currentDate" | "language">): string;
export function buildValidityUserPrompt(i: ValidityInput): string;
export function validityInputOf(a: SavedAnalysis, result: DeepValueResult, quote: QuoteInput, ctx: { currentDate: string; lastResultsDate: string | null; language: string }): ValidityInput;
```

`validityInputOf` prende `intrinsic` da `readValuation(a, null)!.intrinsic[name]` (la route ha già risposto 409 dove è nullo) e il resto di ogni scenario, campo per campo, da `result[name].probability` e `result[name].bridge` (`null` dove manca). Non copia mai lo `Scenario` intero: porta `fairValue`, che è il prezzo d'acquisto.

Il sistema:

```
You check whether a saved valuation of a listed company still stands on what has happened since it was made. Today is ${currentDate}.
You do NOT value the company again. You give no price, no target, no fair value, and no advice to buy, hold or sell.
The user message gives the assumptions the valuation declared on its date. Search the web for what the company has published and what has happened to it AFTER that date: results, a change of guidance, a capital operation (buyback, capital increase, merger, disposal), a change of dividend policy, a regulatory or legal event, a change of control or of management. You have at most ${VALIDITY_MAX_SEARCHES} searches.
For each declared assumption that a new fact contradicts, name the fact, with its source and its date. A move of the share price alone is not a fact about the company: say what explains it, or that you found nothing that does.
Never use analyst target prices or ratings. A fact you cannot source is not a fact.
Answer "redo" when at least one declared assumption no longer holds, or when published results replace a year the valuation was projecting. Answer "holds" otherwise, and say what you checked.
Write the sentences in ${language}.
OUTPUT — return ONLY this JSON block, with at most 10 "changes", the most relevant first:
```json
{ "verdict": "holds" | "redo", "reasons": ["<one sentence each, at most 5>"], "changes": [{ "fact": "<what happened>", "source": "<url or null>", "date": "<YYYY-MM-DD or null>" }] }
```
```

Il messaggio: simbolo e nome; la data dell'analisi; il metodo; i tre scenari col valore stimato, la probabilità e il driver del ponte (la cifra con la sua unità, l'anno, il multiplo); `assumptions`, le leve e i giudizi come JSON; il prezzo di allora e quello di oggi, ciascuno con la sua valuta; l'ultima data dei risultati se nota («Results came out on …» oppure «No results date on file»). **Non** entrano: `fairValue*` (il prezzo d'acquisto), il margine, il verdetto, l'affidabilità, il report, le critiche delle lenti, niente dei lotti.

**Due valute** (`fx`, 13a): con `fx` ogni `driverValue` si stampa in `fx.from` e i valori per azione in `fx.to`, preceduti dalla riga «Statements in {from}, per-share values in {to}, converted at 1 {from} = {rate} {to}»; senza `fx` tutto è in `currency`.

**I due prezzi**: ciascuno si stampa con la sua valuta; valuta ignota → «currency unknown»; prezzo assente → «not available». Se `!sameCurrency(priceAtAnalysisCurrency, priceTodayCurrency)` si aggiunge «The two prices are not in the same known currency: do not compare them.». Mai una conversione.

### 4.4 La route (`app/api/ai/validity/route.ts`)

`export const maxDuration = 300`. `POST { analysisId: string, language: string }`:

1. `auth()` → 401. Il corpo passa da uno schema zod: `analysisId: z.string().min(1).max(64)`, `language: z.string().min(1).max(30).default("English")`; un corpo non valido o non JSON → 400. La riga con `findFirst({ where: { id, userId }, select: ANALYSIS_LIST_SELECT })` → 404; si converte come in `app/api/ai/advisor/route.ts` (`createdAt` e `runStartedAt` in ISO, poi `as unknown as SavedAnalysis`) prima di passarla a `readValuation` e `validityInputOf`.
2. `readValuation(a, null)` nullo (non finita, o senza valori) → 409 `{ error: "This analysis has no valuation to check." }`. `const result = readSavedResult(a.resultJson)`; se `!hasFullTriple(result)` → lo stesso 409 (copre anche il `null` e restringe il tipo). Fin qui il modello non è stato chiamato.
3. La quotazione (`getQuote`, senza far fallire la richiesta se manca) e `lastResultsDate` = `lastResultsOf(riga, today)` (19a, `lib/earnings.ts`): la riga è quella `EarningsEstimate` dell'utente e del titolo, con la `select` `{ nextEarningsDate: true, lastResultsDate: true, confidence: true }` e le `Date` portate a ISO; `today` è il giorno UTC del server, lo stesso di `currentDate`.
4. `runCreateWithToolLoop(getAiClient(), { model: "claude-sonnet-5-6", max_tokens: VALIDITY_MAX_TOKENS, thinking: ADAPTIVE_THINKING, output_config: buildEffortConfig("high"), system, tools: buildWebSearchTools(VALIDITY_MAX_SEARCHES), messages })` (le impostazioni sono una costante, `VALIDITY_AI_SETTINGS`: non seguono il default dell'utente).
5. La lettura della risposta. In ogni errore nessuna scrittura: il parere precedente resta.
   - `hitIterationCap` → 502 «The search ran out of rounds before an answer. Try again.» / «La ricerca si è fermata prima di una risposta. Riprova.»; `stopReason === "refusal"` → 502 «The model declined this check. Try again later.» / «Il modello ha rifiutato questa verifica. Riprova più tardi.». Le due frasi sono della route, nella lingua chiesta (italiano per «Italiano» e «Italian», come `runErrorMessage`): quella di `lib/ai/error-status.ts` consiglia un altro modello, che qui è fisso.
   - Si uniscono tutti i blocchi `text` di `message.content`, **senza separatore** (`AGENTS.md` gotcha 13; un a capo spezzerebbe una stringa JSON divisa fra due blocchi), e si legge l'ultimo blocco json con `lastJsonFence` (`lib/report/parse-deep-value-json.ts`). `JSON.parse` sta in un `try`.
   - Senza un blocco completo e con `stopReason === "max_tokens"` → 502 con `runErrorMessage({ kind: "failed", reason: "max_tokens" }, language)`; un blocco completo prima del taglio si legge lo stesso. Blocco assente per un'altra ragione, JSON che non si legge o schema non valido → 502 con `runErrorMessage({ kind: "failed", reason: "empty" }, language)`.
   - Lo schema zod: `verdict` uno dei due valori; `reasons` almeno una frase non vuota, si tengono le prime 5; `changes` si tengono i primi 10; una `source` che non comincia per `http://` o `https://` diventa `null` (`.catch(null)`); una `date` che non è un giorno valido `YYYY-MM-DD` diventa `null`. Un eccesso si taglia, non è un 502; restano non validi un `verdict` fuori dai due valori e `reasons` vuoto.
   - Un errore lanciato dal ciclo (429, 529, rete) → stato `routeErrorStatus(error)`, testo `runErrorMessage(error, language)`, mai il messaggio dell'SDK, che va nel log del server.
6. La scrittura: `db.analysis.updateMany({ where: { id, userId }, data: { validityJson } })`. `askedAt` (l'istante della scrittura, ISO) e `model` li aggiunge il server; `model` è chi ha risposto: `servedBy ?? VALIDITY_AI_SETTINGS.model` (`servedBy` è reso da `runCreateWithToolLoop` ed è nullo quando non c'è stato ripiego). Se `count` è 0 (l'analisi è stata eliminata nel frattempo) → 404 con `runErrorMessage(new AnalysisRunGone(), language)` e nessuna opinione nella risposta. Altrimenti la risposta è l'opinione.

Il client: `requestValidity(analysisId, language)` in `lib/analyses.ts`; la scheda le passa `APP_TO_AI_LANGUAGE[language]`.

### 4.5 A schermo (`components/report/validity-card.tsx`)

La scheda si monta in `ValuationBody` (`components/analysis-detail-body.tsx`) quando `read` non è nullo e `hasFullTriple(readSavedResult(analysis.resultJson))` è vero: la stessa condizione della route (§ 4.4 punto 2). Non dipende dal prezzo: sta dopo la scheda dei controlli o, senza quotazione, dopo la riga `valuationChecksNoPrice`. Sul pannello dal vivo no. `<ValidityCard analysisId opinion lastResultsDate />` (`lastResultsDate` è la prop che la 19a ha dato ad `AnalysisDetailBody`, letta dalla pagina); la radice della scheda ha `id="validity"`. Il titolo della scheda è `t("validityTitle")` («È ancora valida?», la domanda di D-247), in ogni stato; il pulsante sotto porta `t("validityAsk")` finché un parere non c'è, poi `t("validityAskAgain")`. Gli stati:

- senza parere: una riga che spiega che cos'è (`t("validityExplain")`) e il pulsante `t("validityAsk")`, col costo stimato accanto (`t("validityCost")` con `VALIDITY_COST_HINT`, in dollari, due decimali nella lingua dell'app: `LANGUAGE_LOCALE`; la sessione fissa la costante sulla misura di § 7);
- in corso: il pulsante spento e `t("validityRunning")`;
- in errore: la frase della route e il pulsante «Riprova» (la chiave esistente `analysisRetry`); un parere già salvato resta a schermo;
- col parere: «Regge» o «Da rifare» (testo e icona, non un colore di verdetto), i motivi, i fatti con la data e la fonte come collegamento (il testo è l'host, `sourceHost` di `types/dataset.ts`; un fatto con `source` nulla non ha collegamento e porta `t("validityNoSource")`), «chiesto il {data}», e la riga `t("validityBeforeResults")` quando `isOpinionBeforeResults`; il pulsante `t("validityAskAgain")`.

**Il collegamento dall'avviso «superata».** `StaleNotice` (19a, C-36) guadagna `askHref?: string`: quando c'è, e non in `compact` né in stampa, rende il collegamento `t("staleOrAsk")` accanto a «Rifai l'analisi» o, quando `redoFrom` (19a) dà una data (i risultati sono il solo motivo e sono usciti da meno di sette giorni: D-293), accanto alla frase «rifalla dal <data>, quando i conti saranno online» che ne prende il posto. La passa solo `AnalysisDetailBody` (attraverso `ReportShell`), col valore `"#validity"`, e solo quando monta `ValidityCard`: su una «non so valutarla» superata e su una riga senza `resultJson` il collegamento non c'è. Le altre superfici non la passano.

**In stampa.** La scheda sta in un contenitore `.print-report` (gotcha 27: un fratello di `<ReportShell>` altrimenti stampa scuro). Col parere si stampano verdetto, motivi, fatti e data; il pulsante, il costo stimato, lo stato in corso e l'errore sono `print:hidden`. Senza parere tutta la scheda è `print:hidden`.

Chiavi nuove (EN / IT): `validityTitle` «Is it still valid?» / «È ancora valida?»; `validityAsk` «Ask the AI» / «Chiedi all'AI»; `validityAskAgain` «Ask again» / «Chiedi di nuovo»; `validityExplain` «One AI request with web search re-reads this analysis's assumptions against what came out since. It does not change the verdict.» / «Una richiesta AI con ricerca web rilegge le ipotesi di questa analisi davanti a ciò che è uscito dopo. Non cambia il verdetto.»; `validityCost` «about ${cost}» / «circa {cost} $»; `validityRunning` «About a minute…» / «Circa un minuto…»; `validityHolds` «It holds» / «Regge»; `validityRedo` «Redo it» / «Da rifare»; `validityAskedOn` «asked on {date}» / «chiesto il {date}»; `validityBeforeResults` «Asked before the latest results came out.» / «Chiesto prima che uscissero gli ultimi risultati.»; `validityChanges` «What happened since» / «Che cosa è successo dopo»; `validityNoSource` «no source given» / «fonte non indicata»; `staleOrAsk` «or ask whether it still holds» / «oppure chiedi se è ancora valida».

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: questo è uno dei due soli posti che leggono un'analisi salvata dentro un prompt, e lo fa **fuori** dalla valutazione: il suo testo non torna mai in un prompt di Deep Value, lente o ricerca. Lo tengono due test. Il primo parte da `lib/ai/deep-value-requests.ts`, `lens-requests.ts`, `deep-value-prompts.ts`, `deep-value-phases.ts`, `research-prompt.ts`, `research-parts.ts` e dalle route `app/api/ai/deep-value/route.ts`, `deep-value/verify/route.ts`, `research/route.ts`; segue ricorsivamente gli import `@/` e relativi, compresi gli `import type`, e fallisce se raggiunge `lib/ai/validity-prompt.ts` o `lib/report/validity.ts` (l'elenco dei moduli vietati è una costante, che la 23a allunga). Il secondo: nessuna `select` di una fase legge `validityJson`. E nel prompt del parere non entra niente dell'investitore.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: il parere è un giudizio dichiarato, mostrato come tale; il verdetto, il margine e «superata» restano del codice e non lo leggono.
- **Nessun consiglio**: il sistema vieta prezzo, obiettivo e «compra/vendi»; la scheda mostra due parole, «regge» o «da rifare».
- **Non in streaming**: `max_tokens` sotto il tetto delle richieste non in streaming (`__tests__/validity-max-tokens.test.ts`): oltre, l'SDK rifiuta la richiesta prima di mandarla.
- **Sotto i 240 s** (regola 16): attesa 60–120 s. Leva: `VALIDITY_MAX_SEARCHES` da 8 a 5.
- **Il tetto delle ricerche porta `allowed_callers: ["direct"]`** (15): senza, si riarma a ogni ripresa.
- **Le fonti sono del modello**: un indirizzo che non è `http(s)` diventa `null` nella route; la scheda mostra il fatto senza collegamento, con `t("validityNoSource")`.
- **Chiudere la pagina non ferma la richiesta**: la route non ascolta il segnale del client, scrive il parere e lo si ritrova riaprendo. Due schede aperte fanno due richieste a pagamento e resta l'ultima scritta (accettato: un parere per analisi, § 3).
- **L'e2e rifiuta `/api/ai/**`**: la scheda si prova coi test di componente e con un parere nel seed.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/validity-prompt.test.ts` | il messaggio porta metodo, scenari (valore, probabilità, driver), ipotesi, i due prezzi; la riga di prova ha valori sentinella, che non compaiono altrove, in `fairValueBear`/`Base`/`Bull`, `mosPercent`, `marginOfSafety` e nei `fairValue` del risultato: nessuno compare nel messaggio, e nemmeno le chiavi `"fairValue"`, `"marginOfSafety"`, `"mosPercent"`; `Object.keys(validityInputOf(…))` è esattamente l'elenco di `ValidityInput` (nessun campo dei lotti; le parole no: `costOfCapital` contiene «cost»); un ponte assente dà `null`; un risultato con `fx` USD→EUR stampa il driver in USD, i valori per azione in EUR e la riga del cambio; i due prezzi in GBp e GBP, `priceCurrency` nulla e la quotazione assente: ogni prezzo con la sua valuta o «currency unknown» / «not available», e la riga che vieta il confronto; il sistema nomina il tetto delle ricerche e vieta prezzi e consigli | passare la riga intera al builder; stampare il driver con `currency`; una valuta sola per i due prezzi |
| Puro | `__tests__/validity.test.ts` | `parseValidityOpinion` su JSON buono, vuoto, malformato; `isOpinionBeforeResults`: risultati lo stesso giorno → no, il giorno dopo → sì, `null` → no, ISO intero dello stesso giorno → no | scambiare i due argomenti di `isBeforeResults` |
| Puro | `__tests__/validity-max-tokens.test.ts` (ambiente node, sul modello di `__tests__/earnings-max-tokens.test.ts`) | `new Anthropic({ apiKey: "test-key" }).calculateNonstreamingTimeout(VALIDITY_MAX_TOKENS)` non lancia; a 64000 lancia «Streaming is required» | portare `VALIDITY_MAX_TOKENS` a 64000 |
| Route | `__tests__/validity-route.test.ts` | 401; corpo senza `analysisId` → 400; 404 sull'analisi di un altro (la query porta `userId`); 409 su non finita, su «non so valutarla», con `resultJson` nullo o senza `bear`; in tutti questi casi il modello non è chiamato; modello, effort, strumenti e tetto nel secondo argomento del ciclo; rifiuto e giri esauriti → 502, ciascuno con la sua frase; un JSON spezzato in due blocchi `text`, anche a metà di una stringa, si legge; `max_tokens` senza blocco → 502 con la frase del taglio; un errore 429 → 503 con la frase fissa; JSON non valido → 502; in ogni errore `updateMany` non è chiamato; una fonte non http → salvata `null`, risposta 200; 11 fatti e 6 motivi → 200, salvati 10 e 5; `date` «March 2026» → `null`; successo → `updateMany` con `askedAt` e `model`: con `servedBy` valorizzato è quello, con `null` è `claude-sonnet-5-6`; `count: 0` → 404 senza opinione; una riga con la prossima data confermata di ieri e `lastResultsDate` nulla → il messaggio al modello porta la data di ieri come ultima uscita | leggere la sola colonna `lastResultsDate`; seguire il default dell'utente; leggere solo l'ultimo blocco; unire con un a capo; ignorare `count` |
| Struttura | `__tests__/position-blind-imports.test.ts` | dai punti di partenza di § 5 (sei moduli di `lib/ai` e tre route), seguendo gli import in modo ricorsivo, non si raggiunge nessun modulo del parere; `validityJson` non compare nelle `select` di `lib/analyses-store.ts` usate dalle fasi | importare `validity` da un modulo intermedio, per esempio `lib/ai/deep-value-prompts.ts` |
| Contratto | `__tests__/analyses-contract.test.ts` | la colonna nuova fra le chiavi e fra i testi esclusi dal riepilogo | togliere `validityJson: false` da `ANALYSIS_SUMMARY_SELECT` |
| Componente | `__tests__/validity-card.test.tsx` | i quattro stati, ciascuno col titolo «È ancora valida?»; senza parere il pulsante si chiama «Chiedi all'AI»; un fatto con `source` nulla non ha collegamento e porta la scritta; «chiesto prima degli ultimi risultati»; senza parere tutta la scheda è `print:hidden` | mostrare `validityBeforeResults` senza guardare `isOpinionBeforeResults`; rendere il titolo solo senza parere |
| Componente | `__tests__/analysis-detail-body.test.tsx`, `__tests__/stale-notice.test.tsx` | la scheda è assente su «non so valutarla» e su una riga senza `resultJson`, presente senza quotazione; il collegamento «oppure chiedi se è ancora valida» c'è con `askHref` e punta a `#validity`, sia accanto a «Rifai l'analisi» (risultati usciti da sette giorni, o da tre con anche `price_drop`) sia accanto a «rifalla dal <data>» (risultati usciti da tre giorni, solo motivo), manca senza la prop, in `compact` e sulla pagina di una «non so valutarla» superata | montare la scheda ogni volta che c'è un risultato; passare `askHref` sempre; rendere `staleOrAsk` solo insieme a «Rifai l'analisi» |
| e2e | `e2e/pages.spec.ts` | la pagina di `IDS.analysisBank` mostra il parere salvato; nessuna chiamata a `/api/ai/validity` all'apertura della pagina | lanciare il parere da un effetto |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** della pagina di `IDS.analysisGrounded` (`FNCT.MI`, che resta senza parere) e di `IDS.analysisBank`, a 1280 e 390.
- **La run vera** (regola 7), col sì dell'owner e il titolo scelto da lui fra quelli finiti con valori sul database delle prove (`~/Documents/stock-analysis-runs/prove/prove.db`, T-218): prima `prepara` della 10, senza `--produzione`, che applica lì la migrazione `analysis_validity`; poi l'app avviata su quel file (porta 3200) con la sola chiave Anthropic vera e l'accesso di `prove/accesso.txt`; si preme il pulsante sulla pagina dell'analisi (stima: 0,10–0,40 $). Si misurano durata, ricerche, token e costo; il ticker, il costo e l'esito vanno in `SESSION_NOTES.md`; `VALIDITY_COST_HINT` prende la misura arrotondata. Atteso: sotto i 120 s; un JSON valido; ogni fatto con una fonte.
- **Dopo**: la pagina senza parere (`IDS.analysisGrounded`), col parere «regge» (`IDS.analysisBank`), col parere «da rifare» (il titolo del seed con `lastResultsDate`, 19a), a 1280 e 390, e la stampa. Nella suite visuale `analysis-grounded` cambia a schermo della sola scheda nuova; `analysis-panel` (`ORNT`, senza `resultJson`), `analysis-grounded-print` e `analysis-panel-print` restano identiche.
- **Impatto su chi usa l'app**: una scheda in più sulla pagina dell'analisi, che non fa niente finché non si preme il pulsante.
- **Passo dell'elenco chiuso dell'obbligo 4**: la run a pagamento e la migrazione su Turso, ciascuna col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_analysis_validity` (una colonna, additiva).
2. Rilettura: `PRAGMA table_info("Analysis")` con `validityJson`.

## 9. Documentazione

- `doc/guide/valutazione.md`: § 2.6 il parere come posto dichiarato, fuori dalla valutazione (che cosa legge, che cosa non legge, che cosa non tocca); § 2.9 una riga con la durata misurata. `doc/guide/modelli.md` § 6 (dove la 15 ha portato la § 6 di `valutazione.md`): modello, effort, tetto e costo misurato; il numero delle route AI che usano il ciclo degli strumenti (al commit `7a351fb`: «the six AI routes» e «all six AI routes», `valutazione.md:303` e `:320`) conta anche questa. Saldo atteso delle due guide insieme: sotto +6 righe; se `valutazione.md` supera le 400, il paragrafo sul parere va in `analisi-salvate.md`.
- `doc/guide/analisi-salvate.md`: la scheda. `CLAUDE.md`: una riga in «Current Features»; «Last Updated». `AGENTS.md`: `/api/ai/validity` (POST) nella riga «Endpoints» e i file nuovi sulle righe dei loro gruppi; saldo zero.
- Indice: riga B2c; C-36 (`askHref` di `StaleNotice`); regola 9 è già scritta su questo posto.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Il parere chiesto dal consulente per conto dell'owner | chiuso per scelta: non parte da solo (D-247), e il consulente non lo legge (`validityJson` è fuori da `ANALYSIS_SUMMARY_SELECT`) |
| Il parere su una «non so valutarla» | chiuso per scelta (§ 3) |
| La lettura di un documento intero (un bilancio) dentro il parere | chiuso per scelta: usa la ricerca web; chi lo vorrà importa `createDocumentReader` (16a) |

---

`/implementa doc/evoluzioni/19c-parere-ancora-valida.md` · Opus 5.6 · medium · M · una route AI nuova con la sua colonna e la sua scheda, e i due test che tengono il parere fuori dai prompt della valutazione.
