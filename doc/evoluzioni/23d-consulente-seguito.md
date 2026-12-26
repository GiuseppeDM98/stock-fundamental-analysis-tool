# 23d — Il consulente segue: «valuta una vendita», gli avvisi importanti, il prossimo passo completo

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 23c unita (la strategia in vigore, `eligibleTitles`, il capitale), 22 unita (`loadDividends`: il rendimento sul costo), 21 unita (i valori e i guadagni in euro), 19b unita (`notify`, la campanella, il digest con gli avvisi), 10 unita (gli script del comando). **La usano**: 24, 08b3.

Una strategia messa in vigore e poi dimenticata non è un consulente che segue. L'owner vuole che si faccia vivo quando conta (punto 1): un titolo ha raggiunto il suo valore, un'analisi nuova ha cambiato il quadro, il mercato ha spostato un peso oltre il limite, un titolo seguito è entrato in zona d'acquisto.

## 1. Il problema oggi

1. **L'unico segnale di vendita è il prezzo sopra il valore stimato**: `getExitSignal` (`lib/report/latest-analysis.ts:66-78`), mostrato solo su `/portfolio` (`components/portfolio-list.tsx:121`, `:243`). Non sa di un'analisi nuova che abbassa il valore, di un peso cresciuto troppo, di un'alternativa migliore.
2. **Niente confronta due analisi dello stesso titolo per dire «il valore è sceso»**: `computeEvolution` (`lib/report/evolution.ts:47`) dà lo scarto fra due valori base e lo mostra `/analyses`; nessuno ne trae un avviso.
3. **Dopo la 23c esiste una strategia** (`Strategy`: limiti e pesi) e niente la confronta col portafoglio di oggi.
4. **Il prossimo passo** (23b, 23c) si ferma ad «applica»: non sa che cosa fare dopo.
5. **Il comando finisce con «Aperta su `/analyses/<id>`»** (spec 10, § 4.4 punto 3): non dice il passo seguente (D-268).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| Q1 | Per ogni titolo posseduto il codice calcola i quattro casi in cui dire «valuta una vendita»: prezzo al valore stimato; valore sceso di almeno il 20 % con un'analisi nuova, o «non so valutarla»; peso oltre il massimo più un quarto; un'alternativa migliore di almeno 30 punti mentre a questo resta meno del 10 %, tolta la tassa stimata | `__tests__/sale-cases.test.ts` |
| Q2 | Se l'analisi del titolo è superata il consulente dice «prima rifai l'analisi», non «valuta una vendita» | stesso file |
| Q3 | Accanto a un caso di vendita compare il rendimento sul costo del titolo, quando c'è | componente |
| Q4 | Tre avvisi nuovi, ciascuno una volta sola, in app e per email: un titolo posseduto entra in un caso di vendita; un titolo della strategia o della watchlist entra in zona d'acquisto con un'analisi non superata, che quando è nata non diceva già «compra»; un peso supera il massimo della strategia senza essere già un caso di vendita | `__tests__/notification-rules.test.ts`, test del cron |
| Q5 | Il consulente ha una terza scheda, «Seguito», con ciò che è cambiato dall'ultima strategia e che cosa fare di ciascuna cosa; «Domande libere» riceve strategia e casi nel contesto | componente; `__tests__/advisor-route-summaries.test.ts` |
| Q6 | Il prossimo passo copre tutto il giro, nello stesso ordine in home, nel consulente e nella riga finale del comando; un caso di vendita già visto non lo tiene fermo | `__tests__/next-step.test.ts`; test dello script |
| Q7 | Nessun testo dice «vendi» o «compra»: decide e vende l'owner | `__tests__/advisor-wording.test.ts` (parole intere, sulle chiavi nuove) |
| Q8 | Il peso si misura sul capitale destinato alle azioni, che dalla scheda «Seguito» si cambia in ogni momento senza rifare il percorso; senza la cifra nessun caso «pesa troppo» e nessun avviso sul peso, e la scheda lo dice col campo per scriverla; la cifra non va a nessun modello | `__tests__/sale-cases.test.ts`, `advisor-follow-up-route.test.ts`, `advisor-route-summaries.test.ts`; componente |

## 3. Decisioni

- **Dell'owner**: D-266 (i quattro casi, calcolati dal codice; con l'analisi superata «prima rifai l'analisi»; decide e vende l'owner), D-267 (si fa vivo in app e per email solo per le cose importanti, senza doppioni col digest e senza riepiloghi fissi), D-268 (il prossimo passo in home e nel consulente; il comando alla fine dice il passo successivo), **D-287** (il rendimento sul costo informa, non decide), **D-291** (quanto pesa oggi un titolo si misura sul capitale destinato alle azioni, che l'owner scrive e cambia quando vuole; senza, niente caso né avviso sul peso), D-255 («mi segue» vuol dire con memoria).
- **Adottate, ribaltabili**: T-229 (la lista: qui le voci (a), (b), (d)), T-238 (una funzione sola per home, consulente e comando: C-39).
- **Adottate qui, ribaltabili** (T-273):
  - **Il seguito non chiama l'AI**: i casi, gli avvisi e il passo sono calcolati; chi vuole ragionarci chiede in «Domande libere», che li riceve nel contesto.
  - **«Il valore è sceso»** confronta il valore base dell'ultima analisi coi valori con quello della precedente coi valori, nella stessa valuta.
  - **«Un'alternativa migliore»**: fra i titoli pesabili (23c) con affidabilità non bassa, quello col rialzo più alto; il confronto è `rialzo dell'altro − tassa − ciò che resta a questo ≥ 30 punti`, dove la tassa è quella stimata sulla plusvalenza del titolo posseduto, in punti sul suo valore di oggi. Il rialzo è `upsideToBasePct` della 23c per entrambi: in percentuale del prezzo.
  - **«Una volta sola»**: la chiave di un avviso porta il titolo, il caso e l'analisi (o la strategia) su cui è nato: lo stesso caso non si ripete finché non c'è un'analisi nuova o una strategia nuova.
  - **«Entra in zona d'acquisto»** si avvisa una volta per analisi: se il prezzo esce e rientra sotto la stessa analisi, non si ripete. Un titolo che era già in zona al prezzo della sua analisi non è «entrato»: niente avviso, nemmeno se poi esce e rientra sotto la stessa analisi.
  - **Un peso già oltre il limite più un quarto** è un caso di vendita: quel giorno l'avviso «sopra il limite» sullo stesso titolo si salta.
  - **Un caso di vendita è «visto»** quando i suoi avvisi sono letti; aprire «Seguito» li segna letti. Un caso visto resta elencato lì, non tiene fermo il prossimo passo e non parte più per email.
  - **Senza una strategia, o senza il capitale**, valgono i casi 1, 2 e 4; il 3 e l'avviso sul peso no.
  - **Il capitale si cambia in «Seguito»** con la route della 23c (`PUT /api/advisor/capital`): la strategia e la sua data restano, quindi le chiavi degli avvisi anche. Casi e pesi si ricalcolano subito; un avviso sul peso già dato sotto quella strategia non si ripete.
  - **Un titolo «fuori dai pesi»** (D-292) pesa come ogni altro posseduto: se passa il massimo più un quarto è un caso di vendita. La proposta non lo conta come violazione, il seguito lo dice.
  - **La riga finale del comando** si calcola solo con `--produzione` (lo stato del consulente vive lì); sul database isolato resta il collegamento all'analisi.

## 4. La soluzione

### 4.1 I casi (`lib/advisor/sale-cases.ts`, puro)

```ts
export const VALUE_CUT_PCT = 20;
export const OVER_WEIGHT_FACTOR = 1.25;      // the limit plus a quarter
export const BETTER_BY_POINTS = 30;
export const LITTLE_LEFT_PCT = 10;

export type HeldTitle = {
  ticker: string; companyName: string;
  read: LatestRead;                           // with `stale` (19a)
  previousBase: number | null;                // the base value of the valued analysis before the latest, same currency
  weightPct: number | null;                   // portfolioWeightPct (lib/advisor/holdings.ts, 23a and 23c), on the capital; null without it
  taxDragPct: number;                         // the estimated tax on the gain, as points of today's value; 0 on a loss or with no rate
  yieldOnCostPct: number | null;
};
export type SaleReason =
  | { kind: "reached_value"; price: number; base: number }
  | { kind: "value_cut"; fromBase: number; toBase: number; cutPct: number } | { kind: "value_cut"; unvaluable: true }
  | { kind: "over_weight"; weightPct: number; limitPct: number }
  | { kind: "better_elsewhere"; other: string; otherUpsidePct: number; leftPct: number; taxDragPct: number };
export type SaleCase = { ticker: string; companyName: string; reasons: SaleReason[]; redoFirst: StaleReason[]; yieldOnCostPct: number | null };

/** For each held title, why its owner may want to weigh a sale; empty when there is no reason. */
export function saleCases(held: HeldTitle[], alternatives: EligibleTitle[], constraints: StrategyConstraints | null): SaleCase[];

/** The watched or weighed titles whose price has come under the buy price since their analysis was made. */
export function enteredBuyZone(rows: { ticker: string; read: LatestRead; weightPct: number | null; targetPct: number | null }[]): { ticker: string; analysisId: string }[];
```

- `reached_value`: lettura valutata e `hasReachedValue(read)`. `hasReachedValue(read: ValuationRead): boolean` (`verdict` e `price` non nulli e `price >= intrinsic.base`) è una funzione nuova di `lib/report/latest-analysis.ts`, usata anche da `getExitSignal` (:66-78) al posto del suo confronto. `sale-cases.ts` importa da lì; `lib/report/` non importa mai da `lib/advisor/`.
- `value_cut`: `previousBase` noto e `(previousBase − base) / previousBase × 100 ≥ VALUE_CUT_PCT`; oppure l'ultima analisi finita è «non so valutarla» ed esiste una precedente coi valori.
- `over_weight`: `constraints` e `weightPct` non nulli e `weightPct > maxWeightPerTitle × OVER_WEIGHT_FACTOR`. Senza capitale `weightPct` è `null`: nessun caso.
- `better_elsewhere`: `leftPct` = `upsideToBasePct(prezzo, intrinsic.base)` (23c), mai `distanceToIntrinsicPct` cambiato di segno, `< LITTLE_LEFT_PCT`; fra le `alternatives` con `reliability !== "low"` e simbolo diverso, quella col rialzo più alto: `otherUpsidePct − taxDragPct − leftPct ≥ BETTER_BY_POINTS`.
- `redoFirst` = i motivi di `stale` della lettura: quando non è vuoto la pagina e l'avviso dicono «prima rifai l'analisi» e i motivi di vendita si mostrano sotto, attenuati.
- Un titolo senza analisi, o con analisi e quotazione in valute diverse, non ha casi (tranne `over_weight`, che è del solo peso).
- `enteredBuyZone` (le righe sono i titoli in watchlist o nella strategia, comprese le sue righe `heldOutside`, con `targetPct` nullo): lettura valutata, verdetto `buy`, `stale` vuoto; e `readValuation(a, { price: a.priceAtAnalysis, currency: a.priceCurrency })?.verdict !== "buy"`, cioè l'analisi non diceva già «compra» al suo prezzo (senza un prezzo salvato non lo diceva). Con `weightPct` e `targetPct` entrambi noti vuole anche `weightPct < targetPct`; senza strategia, senza peso obiettivo o senza peso di oggi questa condizione non si applica.

`lib/advisor/state.ts` guadagna `loadFollowUp(userId: string, known?: Map<string, QuoteInput>): Promise<FollowUp>`: i `HeldTitle` (lotti aperti, analisi, quotazioni, i valori e i guadagni in euro della 21, l'aliquota dei lotti con `estimateCapitalGainsTax`, `yieldOnCostPct` = `yieldOnCost[ticker]?.pct` di `loadDividends` (22)), i pesabili della 23c, la strategia. Il peso di oggi è `portfolioWeightPct(valore, totalEur, readCapital(userId))`, coi valori di `heldValues` (23c § 4.2). Le quotazioni in `known` non si rileggono (una chiave con `null` è una quotazione chiesta e non arrivata: nemmeno quella); una valuta presunta (`currencyAssumed`, 21) vale `null`, come nella 23a § 4.5, anche nella mappa che passa a `loadWeightsInput`; le altre si leggono in fila, con 150 ms fra l'una e l'altra come in `verifySymbols` (23b). Quota una volta sola ogni titolo e passa la stessa mappa a `loadWeightsInput(userId, known)` (23c § 4.4), che quota da sé solo ciò che manca.

```ts
export type FollowUp = {
  saleCases: SaleCase[];
  enteredBuyZone: { ticker: string; analysisId: string }[];
  overLimit: { ticker: string; weightPct: number; limitPct: number }[];   // weightPct > maxWeightPerTitle; empty without the capital
  stale: { ticker: string; reasons: StaleReason[] }[];
  strategy: { appliedAt: string; constraints: StrategyConstraints } | null;
  capital: { capitalEur: number | null; heldTotalEur: number };            // for the page only
  weights: { ticker: string; targetPct: number | null; currentPct: number | null }[]; // the strategy's titles and the held ones (targetPct null: outside the weights)
  latestAnalysisId: Record<string, string | null>;                        // what the notices' keys carry
};
```

`app/api/advisor/follow-up/route.ts`: `GET` → `FollowUp`; `POST` (senza corpo) → lo stesso `FollowUp`, e segna visti i casi: `notify` per ogni avviso di `saleCaseNotices` (idempotente), poi `markNotificationsRead(userId, { keys })`. La scheda «Seguito» chiama la `POST` all'apertura; il portafoglio e la pagina del titolo la `GET`. 401 senza sessione; le due entrano nell'elenco di `e2e/authorization.spec.ts`, la `GET` anche in `e2e/global-setup.ts`.

### 4.2 Gli avvisi (`lib/notification-rules.ts`, 19b)

`NOTIFICATION_TYPES` guadagna `"sale_case"`, `"entered_buy_zone"`, `"constraint_breached"`, tutti e tre anche in `EMAILED_TYPES`. `NotificationParams` guadagna `reason?: SaleReason["kind"]; pct?: number; limitPct?: number; leftPct?: number; other?: string; redo?: boolean`. `markNotificationsRead` (`lib/notifications.ts`) guadagna la forma `{ keys: string[] }` (le `uniqueKey`), solo lato server. Tre regole pure, ciascuna `→ NewNotification[]`:

```ts
export function saleCaseNotices(cases: SaleCase[], latestAnalysisId: Record<string, string | null>, strategyAt: string | null): NewNotification[];
export function buyZoneNotices(entered: { ticker: string; analysisId: string }[]): NewNotification[];
/** A title that already has an `over_weight` case is skipped: the same fact is not told twice. */
export function overLimitNotices(over: { ticker: string; weightPct: number; limitPct: number }[], strategyAt: string, cases: SaleCase[]): NewNotification[];
```

Le chiavi: `sale:<ticker>:<kind>:<analysisId>` (per `over_weight`: `sale:<ticker>:over_weight:<strategyAt>`; per `better_elsewhere` anche il simbolo dell'altro); `buyzone:<ticker>:<analysisId>`; `limit:<ticker>:<strategyAt>`. `params` porta `reason` e, secondo il caso, `pct` (il calo del valore, il peso, o i punti di rialzo in più), `limitPct`, `leftPct`, `other`; un `value_cut` senza `pct` è «non so valutarla»; quando `redoFirst` non è vuoto, `redo: true`.

Il cron del mattino (`lib/watchlist-analysis.ts`, dopo le regole della 19b, nello stesso `try/catch` per utente): `loadFollowUp(userId, known)`, con `known` = la `Map` delle quotazioni del primo giro della 19a (watchlist e lotti aperti, § 4.5 di quella spec), ogni voce come `QuoteInput` (`null` dove la quotazione non è arrivata; `currency: null` dove la valuta è presunta: `fetchQuote` rende anche `currencyAssumed`, 21), e le tre regole, poi `notify` per ciascuna. La campanella e `renderNoticesHtml` (`lib/email.ts`, 19b) guadagnano i tre testi di § 4.5 e i collegamenti: `sale_case` e `constraint_breached` → `/advisor?scheda=seguito`; `entered_buy_zone` → `/stocks/<T>`. Il clic su `entered_buy_zone` e `constraint_breached` manda `PATCH { ids: [id] }`, come `results_out` (19b § 4.4); quello su `sale_case` no: lo segna letto la `POST` di «Seguito» (§ 4.1).

### 4.3 Il prossimo passo completo (`lib/advisor/next-step.ts`)

`AdvisorState` guadagna `saleCases: { ticker: string; redoFirst: boolean; seen: boolean }[]`: `seen` è vero quando ogni avviso che `saleCaseNotices` darebbe per quel titolo esiste con `readAt` valorizzato; un caso il cui avviso non è ancora nato non è visto. `NextStep` guadagna `{ kind: "review_sale"; tickers: string[] }` e `{ kind: "follow" }` (al posto di `wait` quando c'è una strategia applicata: «niente da fare: ti avviso io»). L'ordine intero, il primo che vale:

1. `resume_run` · 2. `continue_path` / `start_path` · 3. `redo_analysis` (titoli posseduti o seguiti con l'analisi superata, compresi quelli con un caso di vendita e `redoFirst`) · 4. `review_sale` (solo i casi con `seen: false`) · 5. `analyze` · 6. `ask_weights` · 7. `apply` · 8. `ask_titles` · 9. `follow` / `wait`.

`describeNextStep(step, language): { sentence: string; command: string | null; href: string | null }` (puro): la frase e il gesto, usati dalla scheda della home, dal consulente e dal comando.

### 4.4 Il comando (`scripts/deep-value/`, `.claude/commands/deep-value.md`)

`scripts/deep-value/commands.ts` guadagna `prossimoPasso({ target, workDir }, tickers: string[]): Promise<{ righe: string[] }>`, che legge `<workDir>/<T>/run.json` di ogni titolo (`{ id, userId, runStartedAt }`, spec 10 § 4.2). Un titolo senza `run.json` si salta; se non ce n'è nessuno, `righe` è vuoto. L'utente è quello del primo `run.json` trovato. Con `target.kind === "produzione"` chiama `loadAdvisorState(userId)` e rende `describeNextStep(nextStep(state), "it")` (la frase e, se c'è, la riga da incollare); altrimenti una riga «Aperta su `/analyses/<id>`» per titolo. `cli.ts`: il comando `prossimo-passo <T…>`. Nel testo del comando (§ 4.4 punto 3 della spec 10) l'ultima riga del resoconto diventa l'uscita di `prossimo-passo`, a cui si passano solo i titoli la cui analisi è finita in questa corsa; se nessuna è finita non si chiama.

### 4.5 A schermo

- `components/advisor/advisor-follow.tsx`, la terza scheda (`?scheda=seguito`, i dati da `POST /api/advisor/follow-up`): in testa la strategia in vigore (la data, i limiti, i pesi obiettivo accanto ai pesi di oggi, «fuori dai pesi» dove un obiettivo non c'è) e il capitale destinato alle azioni con «Cambia» (il campo e i testi `capitalLabel`, `capitalWhy`, `capitalBelowHeld` della 23c; `PUT /api/advisor/capital`, poi la scheda richiama la sua `POST`); senza la cifra, `followNoCapital` e il campo già aperto, anche quando non c'è altro da dire. Senza una strategia questa testata non c'è: il capitale si scrive nel percorso (23c § 4.6, pagina 3). Poi, in quest'ordine e solo se non vuote: «Valuta una vendita» (una scheda per titolo: i motivi in parole, il rendimento sul costo con la frase della 22, e se `redoFirst` «Prima rifai l'analisi» coi motivi e il collegamento); «Sopra il limite»; «Entrati in zona d'acquisto» (col collegamento alla pagina del titolo e «Rifai i pesi»); «Analisi superate». Senza niente: «Niente è cambiato dall'ultima strategia.» Sotto ogni scheda di vendita: `t("saleOwnerDecides")`.
- `components/portfolio-list.tsx`: il segnale d'uscita (:312-327, :137-160) mostra i motivi di `saleCases` del titolo (non più il solo «ha raggiunto il valore stimato»), letti da `GET /api/advisor/follow-up`, e «prima rifai l'analisi» quando serve. Finché la risposta non arriva, o se fallisce, resta il segnale di `getExitSignal`.
- «Domande libere» (`app/api/ai/advisor/route.ts`): il blocco dei dati guadagna la strategia (limiti, pesi obiettivo, pesi di oggi in percentuale del capitale, «unknown» senza; il capitale stesso non entra mai, né `heldTotalEur`) e, per titolo, i casi di vendita in una riga; il sistema guadagna: «When SALE CASES lists a reason, explain it and what weighs against it; you never tell the investor to sell or to buy: they decide. When a title is marked "redo first", say that its analysis must be redone before acting on it.»
- La pagina del titolo (07b): con un lotto aperto il client legge `GET /api/advisor/follow-up` (la pagina non chiama Yahoo dal server); se il titolo ha un caso, una riga nell'intestazione col collegamento a «Seguito».

Chiavi nuove (EN / IT), fra le altre: `advisorTabFollow` «Follow-up» / «Seguito»; `saleTitle` «Weigh a sale» / «Valuta una vendita»; `saleReachedValue` «The price has reached the estimated value ({base}).» / «Il prezzo ha raggiunto il valore stimato ({base}).»; `saleValueCut` «A new analysis cut the estimated value by {pct}.» / «Una nuova analisi ha abbassato il valore stimato del {pct}.»; `saleUnvaluable` «The latest analysis could not value it.» / «L'ultima analisi non ha saputo valutarlo.»; `saleOverWeight` «It weighs {weight}, over the limit of {limit} plus a quarter.» / «Pesa il {weight}, oltre il limite del {limit} più un quarto.»; `saleBetterElsewhere` «{other} has {points} points more upside, after the tax you would pay selling this one; this one has {left} left.» / «{other} ha {points} punti di rialzo in più, tolta la tassa che pagheresti vendendo questo; a questo resta il {left}.»; `saleRedoFirst` «Redo the analysis first» / «Prima rifai l'analisi»; `saleOwnerDecides` «You decide: the app places no order.» / «Decidi tu: l'app non fa nessuna operazione.»; `followNothing` «Nothing has changed since the last strategy.» / «Niente è cambiato dall'ultima strategia.»; `followNoCapital` «Write the capital set aside for stocks, cash included: without it I cannot tell you whether a title weighs too much.» / «Scrivi il capitale destinato alle azioni, liquidità compresa: senza non posso dirti se un titolo pesa troppo.»; `followChangeCapital` «Change» / «Cambia»; `followOutside` «outside the weights» / «fuori dai pesi».

I testi degli avvisi (EN / IT; l'email usa l'italiano):

- `noticeSaleCase` «{ticker}: weigh a sale. {reason}» / «{ticker}: valuta una vendita. {reason}»; `{reason}` è una di: `noticeReasonReached` «The price has reached the estimated value.» / «Il prezzo ha raggiunto il valore stimato.»; `saleValueCut`; `saleUnvaluable`; `saleOverWeight`; `saleBetterElsewhere` (coi dati di `params`).
- `noticeSaleRedo` (con `redo: true`) «{ticker}: redo the analysis first; there may be a reason to sell.» / «{ticker}: prima rifai l'analisi; potrebbe esserci un motivo di vendita.»
- `noticeBuyZone` «{ticker} has come under its buy price.» / «{ticker} è sceso sotto il prezzo d'acquisto.»
- `noticeOverLimit` «{ticker} weighs {pct}, over your limit of {limit}.» / «{ticker} pesa il {pct}, oltre il tuo limite del {limit}.»

## 5. Vincoli e trappole

- **Position-blind** (regola 9). Qui vuol dire che: i casi di vendita leggono posizione, costo e strategia: stanno in `lib/advisor/`, fuori dai builder della valutazione (il test sugli import li copre); «Rifai l'analisi» passa il solo simbolo.
- **Il capitale non va a nessun modello** (D-291). Qui vuol dire che: «Domande libere» riceve pesi in percentuale; `FollowUp.capital` è per la pagina, e il costruttore del contesto non lo riceve. Limite dichiarato: in «Domande libere», che riceve già i lotti, un peso in percentuale permette di risalire alla cifra; D-291 ammette le percentuali, e negli stadi del percorso, dove i lotti non vanno, non succede. La cifra non entra nemmeno in un avviso o in un'email.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun modello decide un caso di vendita; «Domande libere» lo riceve già calcolato e lo spiega.
- **Non dice mai «vendi»**: i testi sono «valuta una vendita», «decidi tu»; il test dei testi cerca le parole vietate, a parola intera («vendita» è ammessa), nelle chiavi nuove delle due lingue.
- **Valute** (regola 13): `reached_value` e ciò che resta al titolo vogliono prezzo e valore nella stessa valuta; pesi, capitale, tassa e rendimento sul costo sono in euro (21, 22).
- **Nessuna AI nel cron**: `loadFollowUp` è letture e conti.
- **Senza doppioni col digest** (D-267): una scheda del digest dice già «il prezzo è sotto il prezzo d'acquisto»; l'avviso `entered_buy_zone` nasce una volta e sta nella sezione degli avvisi: la scheda del titolo, quel giorno, non ripete la nota verde (il modulo dell'email riceve i simboli avvisati).
- **Il costo del giro del mattino**: `loadFollowUp` riceve in `known` le quotazioni già lette dal primo giro della 19a, le passa a `loadWeightsInput`, e riusa le date; nessuna chiamata in più a Yahoo per i titoli già letti. A schermo, fino alla cache della 24, ogni lettura del seguito quota i titoli uno a uno: la pagina non aspetta la risposta per mostrarsi.
- **Nessun DDL.**

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/sale-cases.test.ts` | prezzo 100 su base 100 → `reached_value`, 99 no; base da 100 a 80 → `value_cut`, a 81 no; ultima «non so valutarla» con una precedente valutata → `value_cut`; peso 25,1 con limite 20 → `over_weight`, 25 no; senza strategia nessun `over_weight`; capitale 40.000, strategia 20 % A e 20 % B comprata esattamente (8.000 e 8.000) → nessun caso e nessun avviso; comprato solo A → nessun caso; senza capitale A al 100 % dei titoli → nessun `over_weight` e nessun «sopra il limite», gli altri casi restano; altro a +50, tassa 5, resta 8 → 37 ≥ 30 → `better_elsewhere`; altro a prezzo 66 su valore 100, tassa 5, resta 8 → 38,5: scatta; altro ad affidabilità bassa ignorato; resta 12 → niente; analisi superata → `redoFirst`; valute diverse → nessun caso di prezzo; `enteredBuyZone`: già `buy` al prezzo dell'analisi → niente; `buy` solo oggi → sì; posseduto a 12 con obiettivo 10 → niente, a 8 → sì, senza strategia → sì, fuori dai pesi (obiettivo nullo) → sì, senza capitale (peso nullo) → sì | contare un'alternativa ad affidabilità bassa; misurare il peso sui soli titoli posseduti |
| Puro | `__tests__/notification-rules.test.ts` | le tre regole e le loro chiavi; lo stesso caso sulla stessa analisi → stessa chiave; un'analisi nuova → chiave nuova; `redo` nei parametri; peso 26 con limite 20 → un avviso solo, il caso di vendita; peso 23 → il solo «sopra il limite» | una chiave senza l'analisi |
| Puro | `__tests__/next-step.test.ts` | l'ordine dei nove casi; `redo_analysis` prima di `review_sale`; caso visto → il passo va ad `analyze`; `follow` con una strategia applicata e niente da fare; `describeNextStep` nelle due lingue | — |
| Server | `__tests__/watchlist-digest-items.test.ts` | il cron scrive i tre avvisi; il titolo avvisato non ripete la nota verde nella sua scheda; un titolo già quotato nel primo giro non si quota di nuovo, nemmeno per i pesabili, e nemmeno se la sua quotazione non era arrivata; un candidato fuori da watchlist e lotti si quota una volta; una quotazione con `currencyAssumed` non dà un peso né un avviso sul peso; nessuna chiamata AI | passare la valuta presunta in `known` |
| Email | `__tests__/email-notices.test.ts` | i tre tipi nuovi col loro testo italiano e il collegamento; la variante `redo` | — |
| Route | `__tests__/advisor-follow-up-route.test.ts` | 401; `GET` non scrive niente; `POST` crea e segna letti gli avvisi dei casi, e una seconda volta non ne crea; dopo la `POST` il caso è `seen` e non è fra gli avvisi da inviare; dopo un `PUT /api/advisor/capital` che porta A dal 30 % al 15 % il caso `over_weight` sparisce e `strategy.appliedAt` è lo stesso; senza capitale `overLimit` è vuoto e `capital.capitalEur` è `null` | segnare visti i casi nella `GET` |
| Script | `__tests__/deep-value-cli.test.ts` (10) | `prossimo-passo` con `kind: "produzione"` (a finto) rende la frase del passo; sul database isolato un collegamento per titolo, con l'id di `run.json`; un titolo senza `run.json` non fa fallire gli altri; nessun `run.json` → `righe` vuoto | — |
| Route | `__tests__/advisor-route-summaries.test.ts` | la strategia e i casi nel blocco dei dati, in percentuali; con un capitale di 70.000 il testo mandato al modello non contiene `70000`, `70.000` né `70,000`; la regola nel sistema | aggiungere il capitale al contesto |
| Testi | `__tests__/advisor-wording.test.ts` | nessuna chiave nuova risponde a `/\b(vendi\|compra)\b/i` nel testo italiano né a `/\b(sell now\|buy now)\b/i` in quello inglese | — |
| Componente | `advisor-follow`, `portfolio-list`, `notification-bell` | i quattro gruppi; il capitale con «Cambia» che manda il `PUT` e rilegge; senza capitale la frase e il campo aperto, anche senza altro da dire; il clic su `entered_buy_zone` e `constraint_breached` manda `PATCH { ids }`, quello su `sale_case` no; «prima rifai l'analisi»; il rendimento sul costo accanto; con la route in errore il portafoglio tiene il segnale di `getExitSignal` | — |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts`, `e2e/authorization.spec.ts` | il seed dà all'utente B un titolo posseduto col prezzo al valore stimato e uno sopra il limite (il 23 % di un capitale di 40.000 €, con un massimo del 20 %), coi due avvisi già scritti. La route del seguito quota sul server: `e2e/support/test.ts` risponde a `GET` e `POST /api/advisor/follow-up` con una fixture coerente col seed, come fa per `/api/quote/*`, e la fixture di `GET /api/advisor/next-step` (23b) segue il seed nuovo. Si vedono la scheda «Seguito», la riga del portafoglio, la campanella con due avvisi; la route del seguito senza sessione → 401 | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie **prima** del consulente (le due schede), di `/portfolio`, della home, a 1280 e 390.
- **B–E**: il cron a mano sull'ambiente isolato due volte (gli avvisi nascono una volta); `prossimo-passo` dallo script sul database isolato; come utente A niente di B.
- **Dopo**: la scheda «Seguito» nei suoi stati (senza capitale, col capitale cambiato, senza niente da dire); la riga del portafoglio coi motivi; l'email con la sezione degli avvisi resa senza invio.
- **Nessuna corsa a pagamento**: questa spec non aggiunge una richiesta AI; «Domande libere» cambia il solo contesto, provato coi test a finti.
- **Impatto su chi usa l'app**: una terza scheda nel consulente; il segnale d'uscita del portafoglio dice perché; fino a tre tipi di avviso in più, ciascuno una volta; per sapere se un titolo pesa troppo l'owner scrive il capitale destinato alle azioni.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/advisor.md`: «The follow-up» (i quattro casi con le loro soglie, il peso misurato sul capitale e che cosa manca senza, dove si cambia, il limite di «Domande libere» scritto in § 5, «prima rifai l'analisi», che cosa non fa), il prossimo passo intero. `doc/guide/monitor.md`: i tre avvisi e le loro chiavi. `doc/guide/portafoglio.md`: il segnale d'uscita coi motivi.
- `.claude/commands/deep-value.md`: la riga finale. `CLAUDE.md`: «Last Updated». `AGENTS.md`: saldo zero.
- Indice: C-39 completo; C-37 coi tre tipi, i parametri e `{ keys }`; C-44 con `loadFollowUp(userId, known?)` e la route del seguito; riga B9.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Un riepilogo periodico del consulente | chiuso per scelta (D-267: nessun riepilogo fisso) |
| Vendere, o preparare un ordine | chiuso per scelta (D-266, T-237) |
| Un commento dell'AI su ogni caso, scritto dal cron | chiuso per regola (nessuna AI nel cron) |
| Un promemoria per aggiornare il capitale | chiuso per scelta (D-267): la cifra si cambia quando l'owner vuole |
| L'aspetto definitivo delle tre schede | 08b3 |

---

`/implementa doc/evoluzioni/23d-consulente-seguito.md` · Opus 5.6 · medium · L · un modulo puro coi quattro casi di vendita e le loro soglie, tre avvisi nel cron del mattino, il prossimo passo completo in home, consulente e comando, una scheda nuova.
