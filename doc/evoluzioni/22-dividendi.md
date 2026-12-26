# 22 — I dividendi: la storia di Borsa Italiana, gli incassati, il rendimento sul costo

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 21 unita (`getEurRates`, `nativeTotal`, `lotCostEur`, i formati di valuta). **La usano**: 23d (la riga del consulente e i casi di vendita leggono incassati e rendimento sul costo).

Oggi un dividendo esiste per l'app solo se la fotografia serale passa il giorno esatto del pagamento e trova il lotto ancora aperto. Saltato quel giorno, è perso per sempre.

## 1. Il problema oggi

1. **Si legge un giorno solo.** `fetchDividendPaidToday(isin, date)` (`lib/dividends.ts:33`) scarica la pagina di Borsa Italiana e tiene la prima riga con la data di **pagamento** uguale a oggi (:100, :117, :130); stacco e tipo non si leggono; due dividendi pagati lo stesso giorno ne danno uno. Lo chiama solo la fotografia serale (`lib/portfolio-snapshots.ts:127-129`), che gira dal lunedì al venerdì e non recupera un giorno saltato.
2. **L'incasso usa i lotti aperti oggi**, non quelli che c'erano allo stacco (:178-196): chi ha venduto dopo lo stacco e prima del pagamento non incassa; chi ha comprato dopo lo stacco sì.
3. **Gli incassati sono la somma delle fotografie**: `loadDividendTotals` (`lib/portfolio-dividends.ts:12`) legge ogni `PortfolioSnapshot` e somma `entries[].dividendPaidEur` (`sumDividendsByTicker`, `lib/portfolio-math.ts:57`). Non si salvano importo per azione, valuta né date.
4. **Senza ISIN niente dividendi, e l'ISIN non si può aggiungere dopo**: è un campo facoltativo del lotto (`prisma/schema.prisma:227-229`), e la route dei lotti ha solo vendita e cancellazione (`app/api/positions/[id]/route.ts`). Un titolo estero non ha modo di registrare un dividendo.
5. **Il segnale d'uscita non sa niente dei dividendi**: `getExitSignal` (`lib/report/latest-analysis.ts:66-78`) scatta a prezzo ≥ valore stimato base; il testo dice «tieni (es. per i dividendi), aggiungi o esci» senza una cifra. È la priorità 2 di `CLAUDE.md § Next Priorities`.
6. **Il consulente non sa quanto è stato incassato**: la sua route passa `dividendsReceivedEur: null` (`app/api/ai/advisor/route.ts:169`), e `formatTickerSummaryForPrompt` (`lib/stocks/ticker-summary.ts:164`) non lo scriverebbe comunque.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| V1 | La storia dei dividendi di un titolo (stacco, pagamento, importo per azione, valuta, tipo) sta in una tabella sua, riempita dalla pagina di Borsa Italiana per ISIN; si aggiorna ogni sera e quando si salva un lotto con l'ISIN | `__tests__/dividends-history.test.ts` (pagina salvata come fixture), test del cron |
| V2 | Gli incassati si calcolano dalla storia e dai lotti: ha diritto chi possedeva il titolo la sera prima dello stacco; è incassato dal giorno del pagamento; prima è «in arrivo» | `__tests__/portfolio-dividends.test.ts` |
| V3 | Un dividendo si converte in euro al cambio BCE del giorno del pagamento, letto una volta e salvato sulla riga; uno in arrivo, o pagato oggi e non ancora col suo cambio, al cambio di oggi (indicativo) | stesso file; `__tests__/dividend-store.test.ts` |
| V4 | Per un titolo che Borsa Italiana non copre, l'owner scrive a mano la riga (per azione), e vale la stessa regola sui lotti; l'ISIN di un titolo si può aggiungere ai lotti già salvati; i due gesti si raggiungono anche con un solo lotto e nessuna analisi; la stessa cedola a mano e di Borsa Italiana conta una volta | route test; componente; e2e |
| V5 | Il rendimento sul costo è la somma in euro dei dividendi ordinari incassati negli ultimi dodici mesi dai lotti oggi aperti, sul costo in euro di quei lotti (D-287); compare accanto al segnale d'uscita, che scatta come prima | `__tests__/yield-on-cost.test.ts`; componente |
| V6 | La cella «Dividendi incassati» mostra lordo, netto e in arrivo dalla tabella; i segni sul grafico leggono la stessa fonte | componente; e2e (il totale del seed) |
| V7 | La fotografia serale non chiama più Borsa Italiana per il «pagato oggi» e non fallisce se la storia non si aggiorna, nemmeno con Borsa Italiana bloccata o col servizio dei cambi fuori | `__tests__/portfolio-snapshots.test.ts`, `__tests__/dividend-store.test.ts` |
| V8 | La riga del consulente dice quanti dividendi sono stati incassati sul titolo | `__tests__/ticker-summary.test.ts`, `__tests__/advisor-prompts.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-253 (la storia di Borsa Italiana, gli incassati ricostruiti da storia e lotti, il rendimento sul costo nel segnale d'uscita, i titoli esteri a mano), **D-287** (il rendimento sul costo informa il segnale, non lo cambia).
- **Adottate, ribaltabili**: T-234 (una tabella sua; gli incassati dalla storia e dai lotti aperti allo stacco, non più dalle fotografie).
- **Adottate qui, ribaltabili** (T-269):
  - **La storia di Borsa Italiana è comune a tutti gli utenti** (è un fatto di mercato, per ISIN); le righe scritte a mano sono dell'utente.
  - **Il diritto**: lotto comprato **prima** del giorno di stacco e non venduto prima di quel giorno (`purchasedAt < stacco` e `closedAt` vuoto o `≥ stacco`), sul giorno di calendario.
  - **L'importo** è quello approvato dall'assemblea, o quello proposto dal consiglio finché l'assemblea non ha deciso (come oggi); una proposta diventa definitiva alla lettura seguente.
  - **I tipi** sono tre: ordinario, straordinario, altro; un acconto, un saldo e una cella vuota sono ordinari. Nel rendimento sul costo entrano i soli ordinari; gli incassati li contano tutti.
  - **Il rendimento sul costo è lordo**: gli euro incassati (solo ordinari, ultimi 365 giorni) dai lotti oggi aperti, sul costo in euro di quei lotti: l'incassato davvero, non il dividendo per azione sul costo medio. Un acquisto recente, che non ha ancora incassato, lo abbassa. Se manca il cambio di uno di quei dividendi o il costo in euro di uno di quei lotti, la cifra non compare.
  - **Il cambio**: il dividendo si converte al cambio BCE del giorno del pagamento, solo per i totali in euro; uno in arrivo, o pagato oggi e non ancora col suo cambio, al cambio di oggi. Senza data di pagamento vale il giorno di stacco. Il cambio si salva sulla riga la sera stessa del pagamento, così il giorno dopo il dividendo resta nei totali. Se quel giorno la BCE non pubblica (un festivo, un fine settimana) o il suo servizio è fuori, dal giorno dopo la riga resta senza cambio fino al giro seguente, contata in `withoutRate`: limite scritto nella guida.
  - **Una riga di Borsa Italiana sostituisce quelle a mano dello stesso stacco**, qualunque tipo portino: restano nell'elenco, segnate, e non contano.
  - **Gli ISIN dei lotti di un simbolo valgono per tutti i suoi lotti**: il campo è del lotto e facoltativo.
  - **Il netto** usa l'aliquota scritta su ciascun lotto; un lotto senza aliquota conta solo nel lordo.
  - **I segni del grafico** si attaccano alla prima fotografia dal giorno del pagamento in poi; le fotografie già salvate tengono le loro cifre.
  - **Frazionamenti e raggruppamenti** non si correggono: se le azioni di un lotto sono state cambiate a mano dopo uno stacco, l'incasso di quello stacco usa le azioni di oggi. Limite scritto nella guida.
  - **Fondi ed ETF non si coprono**: sono bloccati ovunque (D-228).

## 4. La soluzione

### 4.1 Lo schema

```prisma
model DividendEvent {
  id          String    @id @default(cuid())
  ownerKey    String    // "BI" for Borsa Italiana's rows, shared by every user; a userId for a row its owner wrote
  securityKey String    // the ISIN, or the ticker for a hand-written row of a stock without one
  exDate      DateTime
  paymentDate DateTime?
  amount      Float     // gross, per share
  currency    String
  kind        String    // "ordinary" | "extraordinary" | "other"
  isProposed  Boolean   @default(false) // the board's figure, not yet the meeting's
  fxRate      Float?    // units of the major currency for one euro on the payment day; null on a euro row, or until read
  fetchedAt   DateTime  @default(now())

  @@unique([ownerKey, securityKey, exDate, kind])
  @@index([securityKey])
}
```

`npx prisma migrate dev --name dividend_events`. `wipeFixtureUsers` del seed cancella le righe con `ownerKey` di un utente di prova.

### 4.2 Leggere la storia (`lib/dividends.ts`)

```ts
export const DIVIDEND_KINDS = ["ordinary", "extraordinary", "other"] as const;
export type DividendKind = (typeof DIVIDEND_KINDS)[number];
export type DividendRow = { exDate: string; paymentDate: string | null; amount: number; currency: string; kind: DividendKind; isProposed: boolean };

/** Every row of Borsa Italiana's dividend page for an ISIN. Pure: the year only settles two-digit years. */
export function parseDividendHistory(html: string, currentYear?: number): DividendRow[];
/** On an error the caller keeps what it has; `down` is true when the site did not answer
 *  (network, timeout, any status but 404), so a round knows when to stop. */
export type DividendPage = { kind: "ok"; rows: DividendRow[] } | { kind: "error"; down: boolean };
export async function fetchDividendHistory(isin: string, mic?: string): Promise<DividendPage>;
```

`parseDividendHistory` riusa la ricerca delle colonne di oggi (:83-137: `pagamento`, `ass.`, `cda`, `divisa`) e aggiunge `stacco` e `tipo`; l'importo è `Div. Ass.` o, se vuoto, `Div. Cda` con `isProposed: true`; il tipo: il testo contiene «straord» → `extraordinary`; «ordinar», «acconto», «saldo» o cella vuota → `ordinary`; il resto → `other`, con un `console.warn` del testo (lo straordinario si prova **prima**: «ordinario» è dentro «straordinario»); una riga senza stacco o senza importo si salta. Un anno a due cifre è 20xx, salvo che cada oltre l'anno corrente più due: allora è 19xx. `fetchDividendPaidToday` e `parseDividendTable` spariscono.

`normalizeCurrency` (:71-75) riconosce per contenuto, senza badare alle maiuscole: «EURO» → `EUR`; «DOLLARO» o «DOLLAR» da solo, o con «USA», «STATI UNITI», «AMERICANO» → `USD`; «STERLIN» → `GBP`; «FRANC» con «SVIZZER» → `CHF`; un codice di tre lettere resta com'è; ogni altro testo (un dollaro canadese, per esempio) si salva com'è, con un `console.warn`. Una valuta che non è di tre lettere non si chiede mai al servizio dei cambi e il suo dividendo conta in `withoutRate`.

`lib/dividend-store.ts` (`server-only`):

- `refreshDividendHistory(isin: string, deadline?: number): Promise<{ kind: "ok"; rows: number } | { kind: "error"; down: boolean }>` (`deadline` in millisecondi, come `Date.now()`) legge la pagina e, in una transazione: fa l'`upsert` di ogni riga sulla chiave unica con `ownerKey: "BI"`, scrivendo `fetchedAt` **anche in aggiornamento** (una riga proposta che torna approvata si aggiorna; se cambiano la valuta o il giorno del pagamento `fxRate` torna vuoto); e, se la pagina aveva almeno una riga, cancella le righe `BI` di quell'ISIN con `isProposed: true` che la pagina non contiene più (lo stacco spostato, la proposta ritirata). Poi chiama `fillDividendRates([isin], deadline)`. La lettura con la sua transazione sta in una funzione interna del modulo, `storeHistory(isin)`: il giro della sera usa quella e chiede i cambi a parte.
- `fillDividendRates(securityKeys?: string[], deadline?: number): Promise<{ filled: number; serviceDown: boolean }>` scrive `fxRate` dove è vuoto, sulle righe non in euro (di Borsa Italiana e a mano) il cui giorno `paymentDate ?? exDate` è **oggi o prima** e dopo l'acquisto del lotto più vecchio di quel titolo: una chiamata a `getEurRates` per giorno, il valore sotto `majorOf(currency).major`. Per un pagamento di oggi il cambio si scrive solo se `EurRates.date` è oggi (alle 20 UTC la BCE l'ha già pubblicato); altrimenti la riga resta vuota. La scadenza si controlla prima di ogni chiamata. Alla prima risposta `null` di `getEurRates` (servizio fuori) si ferma con `serviceDown: true`: le righe rimaste restano vuote e ci riprova il giro della sera.
- `refreshStaleHistories(maxAgeHours = 20): Promise<void>`, il giro della sera. Comincia con `fillDividendRates(undefined, scadenza)`, perché un dividendo pagato oggi abbia il suo cambio anche se poi Borsa Italiana è lenta. Poi `storeHistory` per ogni ISIN presente in un lotto, di qualunque utente, la cui ultima lettura (il `fetchedAt` più recente delle sue righe `BI`) è più vecchia, dalla lettura più vecchia alla più nuova, gli ISIN senza righe per ultimi; uno alla volta, un errore non ferma il seguente. Si ferma a **60 secondi in tutto** o dopo **tre `down` di fila** (un 404 non conta): il resto alla sera dopo. In fondo ancora `fillDividendRates(undefined, scadenza)`, per le righe appena lette, salvo che la prima volta il servizio dei cambi fosse fuori: dopo un `null` il giro non chiede altri cambi quella sera. La scadenza dei 60 secondi è una sola per tutto il giro e si controlla prima di ogni chiamata in rete.
- `dividendEventsFor(userId, lots): Promise<DividendEvent[]>`: le righe `BI` degli ISIN dei lotti più le righe dell'utente per ISIN o simbolo.

Chi la chiama: la route del cron della fotografia (`app/api/cron/portfolio-snapshot/route.ts`), **prima** di `createSnapshotsForAllUsers`, in un `try` suo, e fuori da `createSnapshotForUser` (che esce presto in tre casi: nessun lotto, fotografia già fatta, niente da registrare); `POST /api/positions`, dopo aver salvato il lotto, quando porta un ISIN senza righe `BI` (`refreshDividendHistory` con la scadenza a 10 s da adesso; se non riesce il lotto resta salvato).

### 4.3 Gli incassati e il rendimento sul costo (`lib/portfolio-dividends.ts`, parte pura)

```ts
type LotForDividends = Pick<Position, "ticker" | "isin" | "shares" | "purchasePrice" | "currency" | "purchasedAt" | "closedAt" | "capitalGainsTaxRate" | "fxRateAtPurchase" | "purchaseTotalEur">;

/** The shares of ONE symbol's lots that were entitled to a dividend: held at the close of the day before the ex-date. */
export function sharesEntitled(lots: LotForDividends[], exDate: string): { shares: number; lots: LotForDividends[] };

export type ReceivedDividend = {
  id: string; byHand: boolean; // byHand: a row the user wrote, the only kind they can delete
  ticker: string; exDate: string; paymentDate: string | null; kind: DividendKind; isProposed: boolean;
  amountPerShare: number; currency: string; shares: number;
  grossEur: number | null; netEur: number | null;      // null: no exchange rate
  status: "received" | "upcoming" | "replaced";        // replaced: by hand, and Borsa Italiana has that ex-date
};
/** Every dividend the user's lots were entitled to, newest first. `latestRates`: today's, by major currency,
 *  only for a row without its own `fxRate` whose day is today or later. */
export function receivedDividends(events: DividendEvent[], lots: LotForDividends[], latestRates: Record<string, number>, today: string): ReceivedDividend[];

export type DividendTotals = { totalEur: number; netEur: number; upcomingEur: number; byTicker: Record<string, number>; withoutRate: number };
export function dividendTotals(received: ReceivedDividend[]): DividendTotals;
/** The gross euro received after one snapshot's day and up to another's; with no earlier snapshot, that day's only. */
export function dividendsBetween(received: ReceivedDividend[], afterDay: string | null, day: string): number;

export type YieldOnCost = { pct: number; receivedEur: number; costEur: number };
/** Ordinary dividends one ticker's open lots collected in the last twelve months, over what those lots cost, in euro. */
export function yieldOnCost(received: ReceivedDividend[], openLots: LotForDividends[], today: string): YieldOnCost | null;
```

- **Quali lotti**: si raggruppa per simbolo. Una riga `BI` vale per un simbolo se almeno uno dei suoi lotti porta quell'ISIN, e allora conta le azioni di **tutti** i lotti del simbolo; una riga a mano vale per il simbolo che porta, o per quello i cui lotti hanno quell'ISIN.
- `status`: `replaced` per una riga a mano se il titolo ha una riga `BI` con lo stesso giorno di stacco, qualunque tipo (la pagina è completa); altrimenti `received` se `(paymentDate ?? exDate) ≤ today`, o `upcoming`. Le tre somme (`dividendTotals`, `dividendsBetween`, `yieldOnCost`) saltano le `replaced`.
- `grossEur = nativeTotal(amountPerShare, shares, currency) / cambio` (21: i pence divisi per cento). Il cambio: euro → 1; `fxRate` della riga, se c'è; se manca e il giorno (`paymentDate ?? exDate`) è oggi o futuro → `latestRates[majorOf(currency).major]`, e la cifra in arrivo è indicativa; se manca, `null`. `netEur` somma lotto per lotto `lordo × (1 − aliquota / 100)` sui lotti con un'aliquota.
- `yieldOnCost`, per un titolo: `receivedEur` = la somma dei dividendi `ordinary` con stato `received` e giorno negli ultimi 365, ciascuno per la parte dei lotti **oggi aperti** (`grossEur × sharesEntitled(openLots, exDate).shares / shares`); `costEur` = `Σ lotCostEur` dei lotti aperti (21); `pct = receivedEur / costEur × 100`. `null` senza lotti aperti, senza dividendi, se a un lotto aperto manca il costo in euro o a uno di quei dividendi il cambio.
- La parte che legge: `loadDividends(userId): Promise<{ totals: DividendTotals; received: ReceivedDividend[]; yieldOnCost: Record<string, YieldOnCost> }>` prende i lotti dell'utente (aperti e chiusi), `dividendEventsFor` e, solo se c'è un dividendo non in euro, senza `fxRate`, con giorno oggi o futuro, `getEurRates(valute, "latest")`; poi le funzioni pure. Nessun'altra chiamata in rete: i cambi passati sono sulle righe. `loadDividendTotals(userId): Promise<DividendTotals>` ne restituisce i `totals` (per la pagina del titolo, 07b). Non leggono più le fotografie. `sumDividendsByTicker` e il `DividendTotals` di `lib/portfolio-math.ts` (:50-70) spariscono.
- Nel browser: `fetchDividendTotals` (`lib/portfolio.ts:61`) diventa `fetchDividends`, con la forma della route; i tipi si prendono con `import type` (il modulo è `server-only`). Il ripiego di `components/portfolio-list.tsx:1143` diventa `{ totals: { totalEur: 0, netEur: 0, upcomingEur: 0, byTicker: {}, withoutRate: 0 }, received: [], yieldOnCost: {} }`.

### 4.4 Le route

- `GET /api/portfolio/dividends`: ciò che restituisce `loadDividends`, `{ totals: DividendTotals, received: ReceivedDividend[], yieldOnCost: Record<string, YieldOnCost> }` (per simbolo).
- `POST /api/dividends` `{ ticker, exDate, paymentDate?, amount, currency, kind }`: una riga a mano (`ownerKey` = l'utente; `securityKey` = l'ISIN dei suoi lotti su quel simbolo, se c'è, altrimenti il simbolo). `currency`: `/^[A-Za-z]{3}$/`, **senza** `toUpperCase` (`GBp` resta pence). Il doppione si cerca sul simbolo **e** sugli ISIN dei suoi lotti: 409 se c'è già una riga a mano con lo stesso stacco e tipo, o una riga `BI` con lo stesso stacco. Salvata la riga, `fillDividendRates([securityKey])`. `DELETE /api/dividends/[id]`: solo una riga propria.
- `PATCH /api/positions/isin` `{ ticker, isin }`: scrive l'ISIN su tutti i lotti dell'utente per quel simbolo (stessa espressione regolare di oggi), riscrive con quell'ISIN il `securityKey` delle righe a mano dell'utente su quel simbolo, nella stessa transazione, poi chiama `refreshDividendHistory` con la scadenza a 10 s da adesso (se non riesce l'ISIN resta scritto).
- `GET /api/portfolio/snapshots`: `dividendsEur` di ogni punto si calcola dalla tabella (`dividendsBetween` fra la fotografia precedente e il punto) per le fotografie con `data.dividendsFrom === "events"`, e resta quello salvato per le altre. La route legge solo gli ultimi 90 giorni: legge anche l'ultima fotografia **prima** della finestra, solo come limite inferiore del primo punto, e non la restituisce.
- Le tre route nuove entrano negli elenchi di `e2e/authorization.spec.ts` e `e2e/global-setup.ts`.

### 4.5 La fotografia serale (`lib/portfolio-snapshots.ts`)

Via la lettura di Borsa Italiana (:112-114, :127-129) e il conto dell'incasso sui lotti di oggi (:178-196). `dividendsEur` della fotografia = la somma dei `grossEur` dei dividendi `received` con pagamento dopo la fotografia precedente e fino a oggi (`dividendsBetween`); senza una fotografia precedente contano solo i pagamenti di oggi, così chi inserisce lotti vecchi non vede anni di dividendi sul primo punto; `data.dividendsFrom = "events"`; `entries[].dividendPaidEur` non si scrive più. Il cambio «chiesto per il dividendo» che oggi serve anche lotti e vendite (:151-157) non esiste più: lotti e vendite hanno i loro (21). La condizione di scrittura (:239) tiene il caso «solo un dividendo».

### 4.6 A schermo (`components/portfolio-list.tsx`)

- Cella «Dividendi incassati» (:1032-1038): lordo, netto, e «in arrivo {importo}» quando non è zero; «{n} senza cambio» se `withoutRate > 0`. La chiave morta `dividendsAvgRate` si toglie.
- Un componente nuovo, `components/dividend-panel.tsx`: l'elenco dei dividendi del titolo (stacco, pagamento, per azione, azioni, lordo in euro, «proposto», «in arrivo», «sostituita da Borsa Italiana»; una riga a mano ha il pulsante per cancellarla), il pulsante «Aggiungi un dividendo» (per un titolo senza righe di Borsa Italiana) e, se i lotti non hanno un ISIN, «Aggiungi l'ISIN». Lo apre il pulsante `t("dividendsPanel")` della riga aggregata, **sempre presente**, anche con un solo lotto e senza analisi (la tendina degli acquisti c'è solo con almeno due lotti, :261 e :396; quella delle analisi solo se ce ne sono, :119). Nell'archivio (`ClosedPositionsSection`, :816) lo stesso pulsante c'è una volta per titolo senza lotti aperti, sulla sua vendita più recente. Nella vista per acquisto non c'è. Le colonne e i campi del modulo hanno le etichette dell'elenco qui sotto (la valuta `t("fieldCurrency")`, l'ISIN `t("fieldIsin")`); il 409 di `POST /api/dividends` si legge con `t("dividendDuplicate")`, un altro errore con `t("errorFailedSave")`; la cancellazione usa `t("deleteBtn")`.
- Accanto al segnale d'uscita, nella riga (:312-327) e nel banner (:137-160): `t("exitSignalYoc")` col rendimento sul costo, quando c'è. `getExitSignal` non cambia.
- Sulla pagina del titolo (07b) l'intestazione legge `dividendsReceivedEur` dal totale nuovo.
- **La riga del consulente.** `app/api/ai/advisor/route.ts:169` passa `byTicker[ticker] ?? null` di `loadDividendTotals(session.user.id)` (una lettura sola per tutti i titoli; un errore si logga e vale `null`). `formatTickerSummaryForPrompt` scrive `dividends received EUR 47.50` (due decimali) quando è maggiore di zero, in fondo alla riga, dopo la parte `held …` se c'è, anche nel ramo «no valuation». In `lib/ai/advisor-prompts.ts`, nella spiegazione della riga, prima di «A line without a verdict…»: `"dividends received" is the gross total in euro the user has collected on the ticker, sold lots included: context, never part of the verdict.` La home non cambia: del riepilogo usa solo verdetto e affidabilità.

Chiavi nuove (EN / IT): `dividendsPanel` «Dividends» / «Dividendi»; `dividendReplaced` «replaced by Borsa Italiana» / «sostituita da Borsa Italiana»; `dividendsUpcoming` «upcoming {amount}» / «in arrivo {amount}»; `dividendsWithoutRate` «{n} without an exchange rate» / «{n} senza cambio»; `dividendAdd` «Add a dividend» / «Aggiungi un dividendo»; `dividendAddIsin` «Add the ISIN» / «Aggiungi l'ISIN»; `dividendProposed` «proposed» / «proposto»; `dividendKindOrdinary` / `Extraordinary` / `Other` «ordinary, extraordinary, other» / «ordinario, straordinario, altro»; `dividendKindLabel` «Type» / «Tipo»; `dividendExDate` «Ex-date» / «Stacco»; `dividendPaymentDate` «Payment» / «Pagamento»; `dividendPerShare` «Per share» / «Per azione»; `dividendSharesHeld` «Shares» / «Azioni»; `dividendGrossEur` «Gross (EUR)» / «Lordo (EUR)»; `dividendDuplicate` «A dividend with this ex-date is already there.» / «C'è già un dividendo con questo stacco.»; `exitSignalYoc` «You collect {pct} a year on your cost (ordinary dividends of the last 12 months).» / «Incassi il {pct} l'anno sul tuo costo (dividendi ordinari degli ultimi 12 mesi).».

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: gli incassati sono del portafoglio e della riga del consulente, il rendimento sul costo del portafoglio; niente dei due entra in un prompt di valutazione o di lente; `lib/dividends/projection.ts` (la scheda dell'analisi) resta com'è e non li importa («dividends received never enter this module», :6-7).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun modello tocca un dividendo incassato; il rendimento sul costo è un conto del codice.
- **Il servizio esterno, che cosa provare per primo** (una richiesta, pubblica, senza spesa): la pagina `…/elenco-completo-dividendi.html?isin=<ISIN>&mic=MTAA&lang=it` di un titolo che paga da anni. Si guardano: i nomi delle colonne (stacco, pagamento, tipo), se la storia è tutta in una pagina e da che anno parte (gli anni hanno due cifre: la regola del secolo è in § 4.2), i testi veri della colonna del tipo e della divisa (un testo che le regole di § 4.2 non riconoscono si aggiunge lì, col suo test), come appare una proposta non ancora approvata. La pagina letta si salva come fixture del test (`__tests__/fixtures/`), senza cifre dell'owner (è un dato pubblico). Se la struttura è cambiata, la mappa delle colonne si adegua lì; se la pagina non si legge più dal server (blocco), la sessione si ferma e lo dice: la via di riserva è scrivere a mano ogni dividendo, che questa spec dà già.
- **In e2e il server non esce in rete**: con `BORSA_ITALIANA_DISABLED=1` (impostato da `e2e/support/env.ts`) `fetchDividendHistory` risponde `{ kind: "error", down: false }`; il seed scrive le righe della tabella direttamente.
- **Le date sono a mezzanotte UTC**: ogni confronto è sul giorno `YYYY-MM-DD`.
- **Mai in silenzio**: un dividendo senza cambio si conta in `withoutRate` e si dice; una storia che non si aggiorna lascia quella che c'è.
- **La fotografia viene prima della storia**: la funzione ha 300 s in tutto (`SETUP.md:200`) e una lettura di Borsa Italiana può durarne 10; senza il tetto di § 4.2 una trentina di ISIN bloccati, o una quindicina di giorni di cambi col servizio fuori, lascerebbe tutti senza fotografia.
- **Valute** (regola 13): il dividendo si converte in euro solo per i totali del portafoglio, al cambio del giorno del pagamento (§ 3); i pence passano da `nativeTotal`, la chiave di un cambio è sempre la valuta maggiore.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/dividends-history.test.ts` | la fixture della pagina: ogni riga con stacco, pagamento, importo, valuta; ordinario e straordinario nello stesso giorno sono due righe; «straordinario» non letto come ordinario; importo proposto marcato; riga senza stacco saltata; «Acconto», «Saldo» e cella vuota → ordinario, un testo ignoto → `other` con l'avviso; «Dollaro Usa» → `USD`, «Dollaro canadese» non è `USD`, «Franco svizzero» → `CHF`; nel 2026 «26» è 2026, «28» è 2028, «98» è 1998. Sostituisce `__tests__/dividends-parse.test.ts`, che si cancella | provare «ordinar» prima di «straord» |
| Puro | `__tests__/portfolio-dividends.test.ts` | comprato il giorno dello stacco → nessun diritto; il giorno prima → sì; venduto il giorno dello stacco → sì; venduto il giorno prima → no; pagamento domani → in arrivo; dollari al cambio salvato sulla riga; pagato ieri col cambio scritto ieri sera → resta nel totale; pagato oggi: col cambio sulla riga vale quello, senza vale quello di oggi; dollari con pagamento domani → `upcomingEur` pieno al cambio di oggi e `withoutRate` 0; senza data di pagamento vale lo stacco; 5 GBp × 100 azioni a 0,80 → 6,25 €; senza cambio → `grossEur` nullo e contato; netto lotto per lotto; due lotti, uno solo con l'ISIN → contano le azioni di tutti e due; la stessa cedola a mano e `BI`, anche di tipo diverso, conta una volta e quella a mano è `replaced`; `dividendsBetween` senza fotografia precedente conta solo quel giorno | usare i lotti aperti oggi |
| Puro | `__tests__/yield-on-cost.test.ts` | 100 azioni a 10 con 0,60 incassati negli ultimi 12 mesi → 6 %; altre 100 comprate dopo a 20 → 2 % (60 su 3.000); la parte incassata da un lotto venduto non entra; lo straordinario non entra; un pagamento di 13 mesi fa non entra; senza lotti aperti, o con un cambio mancante → `null` | dividere per il costo dei soli lotti che hanno incassato |
| Server | `__tests__/dividend-store.test.ts` | l'`upsert` non duplica e rinnova `fetchedAt`; una proposta diventa approvata; una proposta con lo stacco spostato lascia una riga sola; una pagina senza righe non cancella niente; il cambio si scrive per un pagamento passato e per uno di oggi se la data del cambio è oggi, non se è di ieri, né per un pagamento futuro o per uno prima del lotto più vecchio; servizio dei cambi fuori: una chiamata sola in tutto il giro, poi si ferma, e le storie si leggono lo stesso; scadenza passata: nessuna chiamata in rete; il giro riempie una riga a mano rimasta vuota; una valuta ignota non si chiede; un errore su un ISIN non ferma il seguente; tre `down` di fila fermano il giro, tre 404 no; le righe a mano di un altro utente non si leggono; `loadDividends` senza dividendi in arrivo non chiama `getEurRates` | non scrivere `fetchedAt` in aggiornamento |
| Route | `__tests__/dividends-route.test.ts`, `positions-route.test.ts` | 401; riga a mano e doppione, anche fra simbolo e ISIN e contro una riga `BI`; `GBp` resta `GBp`; cancellare solo la propria; `PATCH isin` sui soli lotti dell'utente, e riscrive la chiave delle sue righe a mano | — |
| Route | `__tests__/portfolio-snapshots-route.test.ts` (dalla 21) | il primo punto della finestra parte dalla fotografia prima, che non è nella risposta; una fotografia senza `dividendsFrom` tiene la sua cifra | partire dall'inizio della storia |
| Route | `__tests__/cron-portfolio-snapshot-route.test.ts` | la storia che fallisce, o si ferma dopo tre `down`, non impedisce `createSnapshotsForAllUsers` | — |
| Server | `__tests__/portfolio-snapshots.test.ts` | nessuna chiamata a Borsa Italiana; `dividendsEur` dalla tabella; la prima fotografia conta solo i pagamenti di oggi. Degli otto casi che usano `dividendMock` (:192, :214, :223, :234, :252, :264, :275, :289) resta, riscritto sulla tabella, «solo un dividendo» (:214); gli altri sette spariscono (la conversione si prova in `portfolio-dividends.test.ts`) | — |
| Puro | `__tests__/ticker-summary.test.ts`, `__tests__/advisor-prompts.test.ts` | la riga con `dividends received EUR 47.50` dopo `held …`, nel ramo «no valuation» e per un titolo tutto venduto; niente a zero o `null`; il prompt spiega la voce. Le prove della route del consulente (`advisor-route-summaries`, `advisor-route-positions`) prendono un finto `@/lib/portfolio-dividends` | — |
| Da togliere o adeguare | `__tests__/portfolio-math.test.ts`, `__tests__/portfolio-list-load.test.tsx` | nel primo via il `describe` di `sumDividendsByTicker` (:116) e il suo import; nel secondo il finto `fetchDividendTotals` (:23) diventa `fetchDividends` con la forma nuova | — |
| Componente | `portfolio-list`, `dividend-panel`, `portfolio-history-chart` | la cella coi tre numeri; il pulsante «Dividendi» e i due gesti con un solo lotto e zero analisi; nell'archivio una volta per titolo del tutto venduto; una riga sostituita si legge come tale; il 409 del doppione si legge in parole; il rendimento accanto al segnale; il segno sulla prima fotografia dopo il pagamento | — |
| e2e | `e2e/pages.spec.ts` | il seed dà a un titolo un ISIN e tre righe (una ordinaria incassata, una straordinaria incassata, una in arrivo): la cella e il pannello «Dividendi» mostrano le cifre calcolate a mano dal seed; l'asserzione di oggi sull'incassato (:872-873) passa alla cifra nuova | — |

## 7. Il collaudo

- **Prima del codice**: la richiesta di § 5 a Borsa Italiana, e l'esito nella pagina.
- **A**: `ci:local` verde; fotografie **prima** di `/portfolio` (barra, riga col segnale d'uscita, archivio) e del grafico, a 1280 e 390.
- **B–E**: aggiungere l'ISIN a un titolo; aggiungere a mano un dividendo a un titolo estero con un solo lotto e senza analisi; cancellarlo; una riga a mano in pence; come utente B non si vedono le righe a mano di A; il cron a mano: la storia si legge (dal vero, fuori dall'e2e, su un ISIN) e una seconda corsa non duplica.
- **Dopo**: le stesse pagine con lordo, netto, in arrivo; il rendimento sul costo accanto al segnale.
- **Impatto su chi usa l'app**: gli incassati possono cambiare (in più: i pagamenti che la fotografia aveva saltato; in meno: quelli contati su azioni comprate dopo lo stacco); un dividendo non si perde più se il cron salta un giorno.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso, col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_dividend_events` (una tabella: additiva).
2. Rilettura: `PRAGMA table_info("DividendEvent")`; dopo il primo cron, `SELECT "securityKey", COUNT(*) FROM "DividendEvent" WHERE "ownerKey" = 'BI' GROUP BY 1`.

## 9. Documentazione

- `doc/guide/portafoglio.md`: «Dividends» (la tabella, chi la riempie, il diritto, incassato e in arrivo, il cambio salvato sulla riga, le righe a mano e quando Borsa Italiana le sostituisce, il pannello, il rendimento sul costo e dove compare, i limiti: frazionamenti, importi proposti). `doc/guide/monitor.md § Portfolio snapshots`: la fotografia non legge più Borsa Italiana; il giro della storia prima di lei, coi suoi limiti (60 s, tre errori di fila, il servizio dei cambi chiesto una volta sola se è fuori). `doc/guide/advisor.md`: gli incassati nella riga del titolo. `doc/guide/dataset.md` § 5.4: una riga di rimando (la scheda dell'analisi non cambia).
- `CLAUDE.md`: `DividendEvent` in «Architecture»; da § Not yet present si toglie «No Borsa Italiana dividend history…» (D-224); da § Next Priorities la priorità 2; «Last Updated». `SETUP.md`: `BORSA_ITALIANA_DISABLED` (solo prove). `AGENTS.md`: saldo zero.
- Indice: C-42 nasce qui; riga B5.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Il rendimento sul costo dentro i casi di vendita del consulente | 23d (lo legge; D-266 resta com'è, D-287) |
| Correggere gli incassi dopo un frazionamento | limite dichiarato in `portafoglio.md` |
| Le ritenute estere e il credito d'imposta | chiuso per scelta: il netto usa l'aliquota del lotto |
| La scheda dei dividendi sul pannello dal vivo | 24 |
| Gli incassati nella home | chiuso per scelta: la striscia dei recenti mostra solo verdetto e affidabilità |

---

`/implementa doc/evoluzioni/22-dividendi.md` · Opus 5.6 · medium · L · una tabella nuova riempita da una pagina esterna, gli incassati ricostruiti da un modulo puro al posto delle fotografie, tre route e la fotografia serale alleggerita.
