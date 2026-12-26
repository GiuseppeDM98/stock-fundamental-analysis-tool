# 21 — Le valute nel portafoglio: il cambio sui lotti, i pence, i totali in euro

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 13a unita (`lib/fx.ts`: `fetchFx`, `majorOf`, `crossRate`, C-38), 11 unita (`POST /api/positions` legge già la quotazione), 10 unita (`scripts/tsconfig.scripts.json`, `useTarget` e `assertWritable` di `scripts/deep-value/target.ts`, per lo script dei lotti). **La usano**: 22 (i dividendi in valuta), 23c (i pesi in euro), 23d.

L'app sa valutare un titolo quotato in dollari o in pence; non sa tenerlo in portafoglio (punto 5): un lotto in sterline su una quotazione in pence vale cento volte, e ogni totale in euro usa il cambio di oggi anche per ciò che è stato pagato due anni fa.

## 1. Il problema oggi

1. **`/portfolio` non guarda la valuta della quotazione.** La riga aggregata (`components/portfolio-list.tsx:235-242`), la vista per acquisto (:1382-1387), la barra dei totali (`SummaryBar`, :940-968) e il prezzo proposto alla vendita (:675, :1512) moltiplicano il prezzo per le azioni senza `sameCurrency`. Altrove il controllo c'è (banner, badge di `/analyses`, digest, riepilogo: `analysis-detail-body.tsx:302`, `analyses-list.tsx:125-132`, `lib/email.ts:222-225`, `lib/stocks/ticker-summary.ts:96-105`). `CLAUDE.md § Not yet present` lo elenca.
2. **La fotografia serale ha lo stesso difetto**: scarta la valuta della quotazione (`lib/portfolio-snapshots.ts:122-123`).
3. **Il costo in euro è al cambio di oggi**: `(p.purchasePrice * p.shares) / rate` con `rate` di oggi, nel browser (:953-968) e nella fotografia (:173-179). `Position` (`prisma/schema.prisma:223-254`) non ha un cambio, un totale in euro, né niente della vendita oltre `sellPrice` e `closedAt`.
4. **Un lotto in pence non si può salvare**: `currency: z.string().length(3).toUpperCase()` (`app/api/positions/route.ts:9-20`) trasforma `GBp` in `GBP` in silenzio; il menu ha dieci valute senza `GBp` (`portfolio-list.tsx:39`); la valuta la sceglie l'utente e nessuno la confronta con la quotazione né con gli altri lotti dello stesso titolo (`aggregateByTicker`, :71-93, somma costi di valute diverse).
5. **Il cambio si legge in due posti, uno nel browser**: `fetchFxRates` (`portfolio-snapshots.ts:15-26`) e `loadFxRates` (`portfolio-list.tsx:1226-1237`), entrambi su `api.frankfurter.app/latest`, senza tempo massimo, senza un secondo tentativo, solo il cambio di oggi. Un cambio che manca esclude il lotto dai totali senza dirlo.
6. **Una vendita non ancora fotografata aspetta il cambio della sera** (:219-234) e senza cambio resta non registrata.
7. **`Intl` legge `GBp` come sterline**: 350 pence escono «£350.00» (`doc/guide/yahoo.md`). Appena un lotto potrà essere in pence, banner, badge e digest, oggi muti, mostrerebbero cifre cento volte più grandi (`open-position-banner.tsx:46`, `analyses-list.tsx:46-52`, `lib/email.ts:113-118`). Lo stesso formato è nell'intestazione di `/analyze` (`price-summary.tsx:25`), nella watchlist (`watchlist-client.tsx:36-42`) e nel righello che la watchlist chiama con la valuta (`report/valuation-ruler.tsx:43-50`).
8. **La route non permette di modificare un lotto** (`app/api/positions/[id]/route.ts`: solo la vendita e la cancellazione): un lotto con la valuta sbagliata oggi si cancella e si reinserisce.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| X1 | La valuta di un lotto è quella della quotazione, fissata dal server all'inserimento; un secondo lotto dello stesso titolo ha la stessa valuta; `GBp` si salva com'è | `__tests__/positions-route.test.ts` |
| X2 | All'acquisto e alla vendita di un lotto non in euro si può scrivere il totale in euro dell'estratto: il cambio si ricava da lì, ed è rifiutato se dista oltre il 25 % dal cambio BCE di quel giorno; senza totale vale il cambio BCE di quel giorno | `__tests__/portfolio-fx.test.ts`, route test |
| X3 | Il costo in euro di un lotto resta al cambio dell'acquisto; il valore è al cambio di oggi; il realizzato al cambio della vendita. Vale nella barra dei totali e nella fotografia serale | `__tests__/portfolio-fx.test.ts`, `__tests__/portfolio-snapshots.test.ts` |
| X4 | I pence (e ogni unità minore di `majorOf`) si dividono per cento in ogni valore e guadagno; il prezzo per azione si scrive «350 GBp» in ogni pagina e nell'email, i totali nella valuta maggiore | `__tests__/format.test.ts`; componenti |
| X5 | Dove la valuta del lotto e quella della quotazione non coincidono: una nota, nessun valore, nessun guadagno, il lotto fuori dai totali **dichiarato**; e un gesto per correggere la valuta di tutti i lotti del titolo | componente; route test; e2e |
| X6 | Il browser non chiama più il servizio dei cambi: una route sola, `GET /api/fx/rate`, e un modulo solo | `git grep -n "frankfurter" -- components app lib` trova solo `lib/fx.ts` |
| X7 | Un cambio che manca non esclude in silenzio: la barra dice quali lotti sono fuori dal totale e perché | componente; e2e (un'asserzione sul totale in euro, che oggi manca) |
| X8 | I lotti già salvati ricevono il cambio BCE della loro data da uno script, lo stesso che la fotografia usa per riempire un cambio rimasto vuoto | `__tests__/lot-fx-fill.test.ts` |

## 3. Decisioni

- **Dell'owner**: D-251 (il totale in euro dell'estratto, il cambio ricavato, il rifiuto oltre il 25 %, il cambio BCE del giorno senza totale, il costo al cambio dell'acquisto), D-252 (la valuta della quotazione, i pence divisi per cento, la stessa valuta per i lotti di un titolo, la correzione, la nota senza valore), D-25 (nei confronti prezzo↔valore non si converte mai: resta).
- **Adottate, ribaltabili**: T-233 (un modulo solo per i cambi; la route; lo script per i lotti già salvati).
- **Adottate qui, ribaltabili** (T-268):
  - **Il totale dell'estratto è il costo in euro, commissioni comprese**: non nasce un campo per le commissioni; il cambio ricavato le assorbe e a schermo si chiama «cambio effettivo».
  - **Il prezzo di un titolo in pence si scrive in pence**, come la quotazione.
  - **La tassa stimata è sul guadagno in euro**, cambio compreso (costo al cambio dell'acquisto, ricavo al cambio della vendita): è la base su cui la tassa si paga davvero.
  - **Le righe restano nella valuta del titolo**, tranne la riga della tassa di un titolo non in euro, che è in euro come la sua base; i totali sono in euro e comprendono l'effetto del cambio: una riga sotto la barra lo dice.
  - **Un lotto entra nei totali solo se valore e costo in euro sono entrambi noti** (un lotto chiuso, ricavo e costo): uno solo dei due darebbe un guadagno falso.
  - **Se la BCE non risponde**: col totale dell'estratto il lotto si salva senza il controllo del 25 %; senza totale si salva col cambio vuoto, che la fotografia serale riempie. Un lotto col cambio vuoto sta fuori dai totali in euro, dichiarato.
  - **Vendita parziale**: il totale in euro dell'acquisto si divide in proporzione alle azioni.
  - **Le fotografie già salvate non si toccano** (lo schema dice «never recalculated retroactively»): il grafico non legge come «capitale investito» il salto del costo fra l'ultima fotografia di prima e la prima di dopo.
  - **Se Yahoo non dà la valuta** `getQuote` oggi scrive `USD`: quella valuta presunta non fissa un lotto (vale quella scelta nel modulo), non dà un valore e non propone una correzione.
  - **La correzione vale per tutti i lotti del titolo**, aperti e chiusi, in una scrittura, e tocca solo quelli che non hanno già la valuta della quotazione: ripeterla non cambia niente.
  - **Un prezzo riportato da una fotografia di prima di questa spec non vale per un lotto in `GBP`, `ZAR` o `ILS`**: potrebbe essere in pence. Un titolo in quelle valute che non ha più quotazione esce dai totali, dichiarato.

## 4. La soluzione

### 4.1 Lo schema

```prisma
model Position {
  // … as it is
  fxRateAtPurchase   Float?  // units of the lot's major currency for one euro, on the purchase day; null on a euro lot
  fxSourceAtPurchase String? // "statement" | "ecb"
  purchaseTotalEur   Float?  // the euro total of the statement, fees included, when the owner wrote it
  fxRateAtSale       Float?
  fxSourceAtSale     String?
  saleTotalEur       Float?
}
```

`npx prisma migrate dev --name position_fx` (sei `ADD COLUMN`). `types/portfolio.ts`: gli stessi campi su `Position`; `CreatePositionRequest` e `ClosePositionRequest` guadagnano `totalEur?: number`; `SnapshotEntry` guadagna `currencyMismatch?: true` e `SnapshotData` `costBasis?: "purchase_fx"`; `SnapshotPoint` (quello che il grafico riceve) guadagna lo stesso `costBasis?: "purchase_fx"`. `types/market.ts`: `QuoteResponse.currencyAssumed?: true`. `closePosition` (`lib/positions.ts:61-79`) e la mappa scritta a mano di `createSnapshotsForAllUsers` (`portfolio-snapshots.ts:298-312`, dove oggi manca anche `capitalGainsTaxRate`) copiano i campi nuovi.

### 4.2 I cambi (`lib/fx.ts`, allargato; `lib/fx-rates.ts`, `server-only`)

```ts
// lib/fx.ts
export type EurRates = { rates: Record<string, number>; date: string }; // major currency → units for one euro; the day the service declares for them
/** The ECB rates against the euro on a day, for the major currencies asked. A currency the ECB does not
 *  publish is missing from `rates`; null when the service is out. */
export async function fetchEurRates(majors: string[], dateIso: string | "latest", fetcher?: typeof fetch): Promise<EurRates | null>;
/** true for a major currency some shares are quoted in the minor unit of (GBP, ZAR, ILS). */
export function hasMinorUnit(major: string): boolean;

// lib/fx-rates.ts
/** The same, cached: a past day for a day, the latest and today's date for an hour; two requests in flight share one call. */
export async function getEurRates(currencies: string[], dateIso: string | "latest"): Promise<EurRates | null>;
```

`hasMinorUnit` legge la tabella `MINOR_UNITS` della 13a. `getEurRates` accetta anche codici minori (li passa da `majorOf`) e l'euro (non lo chiede); le chiavi di `rates` sono sempre le valute maggiori. `fetchEurRates` ha un tempo massimo di 10 s e un secondo tentativo, come `fetchFx` (13a); un `null` non resta in cache. `GET /api/fx/rate?from=USD,GBp&date=2026-03-10|latest` (`app/api/fx/rate/route.ts`, autenticata): `{ rates, date }` oppure 503 `{ error: "fx unavailable" }`; 400 su un codice che non è di tre lettere o una data malformata. `fetchFxRates` della fotografia e `loadFxRates` del browser spariscono; il client usa `fetchEurRatesClient(currencies: string[], date: string | "latest" = "latest"): Promise<EurRates | null>` in `lib/portfolio.ts` (`null` sul 503 e senza rete).

### 4.3 I conti di un lotto (`lib/portfolio-fx.ts`, puro)

```ts
export const FX_STATEMENT_TOLERANCE = 0.25;

type LotFx = Pick<Position, "currency" | "purchasePrice" | "shares" | "fxRateAtPurchase" | "purchaseTotalEur" | "sellPrice" | "fxRateAtSale" | "saleTotalEur">;

/** A per-share price times the shares, in the major currency: 350 GBp × 100 = 350 GBP. */
export function nativeTotal(price: number, shares: number, currency: string): number;
/** The effective rate a statement implies, or why it is refused. `ecb` null: accepted unchecked. */
export function rateFromStatement(totalEur: number, native: number, ecb: number | null): { rate: number } | { error: "fx_too_far"; ecb: number };
/** What the lot cost in euro, at the purchase's rate; null on a foreign lot with neither total nor rate. */
export function lotCostEur(lot: LotFx): number | null;
/** What the lot is worth in euro today; null when the quote is in another currency or the rate is missing. */
export function lotValueEur(lot: LotFx, price: number, quoteCurrency: string | null, today: Record<string, number>): number | null;
/** What a closed lot brought in, in euro, at the sale's rate. */
export function lotProceedsEur(lot: LotFx): number | null;
export type ExcludedLot = {
  ticker: string;
  reason: "no_price" | "quote_currency_unknown" | "currency_mismatch" | "no_fx" | "fx_unsupported";
};
```

`rateFromStatement`: `rate = native / totalEur`; con `ecb` noto e `|rate / ecb − 1| > 0,25` → `fx_too_far`. `lotCostEur`: euro → `purchasePrice × shares`; altrimenti `purchaseTotalEur ?? nativeTotal(…) / fxRateAtPurchase`. `lotValueEur`: `sameCurrency(lot.currency, quoteCurrency)` falso → `null`; poi `nativeTotal(price, shares, currency) / today[major]` (euro → 1). `lotProceedsEur`: euro → `sellPrice × shares`; altrimenti `saleTotalEur ?? nativeTotal(sellPrice, shares, currency) / fxRateAtSale`; `null` senza prezzo di vendita o senza nessuno dei due.

**Un lotto entra nei totali solo se valore e costo sono entrambi noti**, nella barra e nella fotografia; un lotto chiuso entra nel realizzato solo con ricavo e costo entrambi noti. Il motivo di un'esclusione: `fx_unsupported` quando la risposta di `"latest"` è arrivata senza la valuta del lotto (la BCE non la pubblica), `no_fx` quando il servizio non ha risposto o il cambio dell'acquisto è ancora vuoto.

### 4.4 Le route dei lotti

- `POST /api/positions` (`app/api/positions/route.ts`): `currency: z.string().regex(/^[A-Za-z]{3}$/)` (senza `toUpperCase`), `totalEur: z.number().positive().optional()`. La valuta salvata: quella della quotazione (la 11 la legge già), salvo che sia presunta (`QuoteResponse.currencyAssumed`, nuovo, vero quando Yahoo non l'ha data: `lib/yahoo-client.ts:160`) o che la quotazione manchi: allora quella del corpo. Se il titolo ha già lotti in un'altra valuta → 409 `{ error: "currency_differs", existing }`. Lotto non in euro: `getEurRates([currency], purchasedAt)`; con `totalEur` → `rateFromStatement` (`fx_too_far` → 400 `{ error: "fx_too_far", ecb }`), `fxSourceAtPurchase: "statement"`, `purchaseTotalEur`; senza → il cambio BCE (`"ecb"`), o vuoto se il servizio non risponde.
- `PATCH /api/positions/[id]` (la vendita): `closeSchema` guadagna `totalEur`; la stessa regola alla data di vendita scrive `fxRateAtSale`, `fxSourceAtSale`, `saleTotalEur`. Nella vendita parziale `purchaseTotalEur` si divide fra le due righe in proporzione alle azioni; `saleTotalEur` è della riga venduta.
- `PATCH /api/positions/currency` (nuova): `{ ticker, currency, priceMultiplier: 1 | 100 | 0.01 }`, `currency` con la stessa espressione del `POST`. Prima di scrivere controlla:
  - 404 se l'utente non ha lotti su quel titolo.
  - `currency` è quella di `getQuote`, non presunta (D-252): altrimenti 409 `{ error: "currency_not_quote" }`; se la quotazione non arriva, 503 `{ error: "quote unavailable" }`.
  - Tocca solo i lotti con `currency !== nuova`. Se non ce ne sono risponde 200 `{ updated: 0 }`: due clic, o due finestre, moltiplicano i prezzi una volta sola.
  - `priceMultiplier` diverso da 1 è ammesso solo se, per ogni lotto toccato, `majorOf` della valuta vecchia e della nuova dà la stessa maggiore e il numero è `majorOf(nuova).perMajor / majorOf(vecchia).perMajor` (da sterline a pence 100, da pence a sterline 0,01): altrimenti 400.

  Poi legge i cambi BCE che servono, **prima** della transazione (se il servizio non risponde restano vuoti e li riempie la sera), e in una transazione scrive su ogni lotto toccato: la valuta nuova, `purchasePrice` e `sellPrice` moltiplicati, i cambi. Il cambio di un lotto da estratto (`fxSource… === "statement"`) si ricava di nuovo dal totale: `nativeTotal(nuovo prezzo, azioni, nuova valuta) / totale in euro` (acquisto e vendita, ciascuno col suo); gli altri prendono il cambio BCE della loro data. Se la valuta nuova è l'euro le sei colonne tornano vuote. Risponde `{ updated: n }`.
- `lib/lot-fx-fill.ts` (`server-only`): `fillMissingLotFx(userId?): Promise<{ filled: number; serviceDown: boolean }>`: per ogni lotto non in euro a cui manca `fxRateAtPurchase`, oppure, se è chiuso, `fxRateAtSale` (basta uno dei due), chiede il cambio BCE della data che manca e lo scrive con fonte `"ecb"`. Una valuta che la risposta non porta (la BCE non la pubblica) lascia il lotto vuoto e si passa al seguente. Alla prima risposta `null` (servizio fuori) si ferma con `serviceDown: true`: i lotti rimasti restano vuoti fino alla sera dopo. La chiamano il giro della fotografia serale (§ 4.6) e `scripts/backfill-lot-fx.ts`.
- `scripts/backfill-lot-fx.ts`, dalla radice: `npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/backfill-lot-fx.ts [--produzione]` (il `tsconfig` della 10 risolve `server-only`, che non è un pacchetto installato). Il database lo sceglie `useTarget(process.argv)` della 10, chiamato **prima** di importare i moduli dell'app con `await import()` (`lib/db.ts` legge l'indirizzo all'import); prima di scrivere chiama `assertWritable(target, process.argv)`. Senza `--produzione` gira su `prove.db` della cartella delle prove. In fondo stampa quanti cambi ha scritto e, con `serviceDown`, che il servizio è fuori e lo script va rilanciato.

### 4.5 A schermo (`components/portfolio-list.tsx`, i moduli, gli altri lettori)

- `lib/format.ts`: `formatQuotedPrice(value, currency, locale?, digits = priceDigits(value))` (un'unità minore si scrive `350 GBp`, senza decimali superflui; il resto col formato di valuta) e `formatHoldingAmount(value, currency, locale?)` (un totale: l'unità minore passa alla maggiore). Li usano `formatAmount` e `formatPrice` del portafoglio (:43, :52), `open-position-banner.tsx`, `analyses-list.tsx:46-52`, `lib/email.ts:113-118`, `price-summary.tsx:25`, `watchlist-client.tsx:36-42` e il ramo con la valuta di `report/valuation-ruler.tsx:43-50`. Ognuno tiene la lingua e i decimali di oggi: `priceDigits` ovunque, da due a quattro su `/portfolio` e nel banner. `formatSharePrice`, che aveva solo `price-summary.tsx`, sparisce. Il banner calcola il guadagno con `nativeTotal`.
- **Una quotazione con `currencyAssumed`** vale come una quotazione di valuta ignota: in `loadPrices` (:1168-1198) `quoteCurrencies` non prende il codice e il titolo si segna come `quote_currency_unknown`. Nessun valore, nessun guadagno, la nota `t("excludedQuoteCurrency")` e **nessun** pulsante «Correggi la valuta».
- Riga aggregata e vista per acquisto: valore e guadagno solo con `sameCurrency(lotto, quotazione)`, con `nativeTotal`; con una valuta della quotazione nota e diversa, la nota `t("lotCurrencyMismatch")` e il pulsante «Correggi la valuta», che apre un dialogo: «La quotazione è in {Q}. I prezzi che hai scritto sono in: {Q} / {maggiore o minore}» (la seconda scelta c'è solo fra un'unità e la sua minore) e chiama `PATCH /api/positions/currency`. Una risposta d'errore (409, 503 o un'altra) si legge nel dialogo con `t("lotCurrencyFixFailed")` e i lotti restano com'erano; dopo un 200 si rileggono le posizioni e, se la valuta nuova non ha ancora il cambio di oggi nella pagina, anche quello.
- **La riga della tassa di un titolo non in euro è in euro** (aggregata :240 e il blocco `hasTax`, archivio :849, vista per acquisto :1446): la somma lotto per lotto di `estimateCapitalGainsTax(lotValueEur − lotCostEur, aliquota del lotto)`, nell'archivio `lotProceedsEur − lotCostEur`, col guadagno netto in euro. Compare, come nella barra, solo se il guadagno in euro della riga è positivo; se a un lotto della riga manca un cambio non compare. I titoli in euro restano come oggi.
- `SummaryBar`: costo con `lotCostEur`, valore con `lotValueEur`, realizzato con `lotProceedsEur − lotCostEur`; tassa stimata su quel guadagno in euro. I lotti esclusi si elencano per motivo (`ExcludedLot`): «senza quotazione», «la quotazione non dice la valuta», «valuta diversa dalla quotazione», «ancora senza cambio», «la BCE non pubblica questa valuta». Sotto: `t("totalsIncludeFx")`. I commenti che nominano frankfurter (:5, :960, :1130) si riscrivono.
- `AddPositionModal` (:437-655): legge la quotazione del titolo e mostra la valuta come testo («dalla quotazione»); il menu resta senza quotazione o con una valuta presunta, ed è fermo quando il titolo ha già lotti (`handleAddPurchase`, :1250-1259). Per un lotto non in euro, il campo facoltativo «Totale in euro dell'estratto» e, sotto, il cambio effettivo ricavato accanto a quello BCE del giorno (`fetchEurRatesClient` con la data scritta); gli errori `fx_too_far` e `currency_differs` in parole (`fxTooFar`, `lotCurrencyDiffers`), non col codice della route. Per questo `createPosition` e `closePosition` (`lib/portfolio.ts`) lanciano un errore che porta, oltre a `message` (il codice, come oggi), anche `existing` ed `ecb` della risposta.
- `ClosePositionModal` (:669-810): il prezzo proposto solo a valute uguali; lo stesso campo del totale; l'anteprima del realizzato in euro.
- `GET /api/portfolio/snapshots` copia `costBasis` da `data` nel punto (lo costruisce a mano, campo per campo). `portfolio-history-chart.tsx:184-190`: il salto del costo non conta come capitale investito fra una fotografia senza `costBasis` e la prima che lo porta.

Chiavi nuove (EN / IT): `lotCurrencyMismatch` «The lot is in {lot}, the quote in {quote}: no value shown.» / «Il lotto è in {lot}, la quotazione in {quote}: nessun valore.»; `lotFixCurrency` «Fix the currency» / «Correggi la valuta»; `lotCurrencyFromQuote` «from the quote» / «dalla quotazione»; `statementTotalEur` «Statement total in euro (optional)» / «Totale in euro dell'estratto (facoltativo)»; `effectiveFx` «effective rate {rate} · ECB {ecb}» / «cambio effettivo {rate} · BCE {ecb}»; `fxTooFar` «This total implies a rate more than 25% from the ECB's on that day: check it.» / «Questo totale implica un cambio lontano oltre il 25 % da quello BCE di quel giorno: controllalo.»; `totalsIncludeFx` «Euro totals include the currency effect; rows are in each stock's currency.» / «I totali in euro comprendono l'effetto del cambio; le righe sono nella valuta di ciascun titolo.»; `excludedNoFx` «no exchange rate yet» / «ancora senza cambio»; `excludedMismatch` «currency differs from the quote» / «valuta diversa dalla quotazione»; `excludedQuoteCurrency` «the quote does not say its currency» / «la quotazione non dice la valuta»; `excludedFxUnsupported` «the ECB does not publish this currency» / «la BCE non pubblica questa valuta»; `lotCurrencyDiffers` «You already hold this stock in {existing}: fix its currency first.» / «Hai già questo titolo in {existing}: correggi prima la sua valuta.»; `lotCurrencyFixFailed` «The quote's currency could not be confirmed: nothing changed. Try again later.» / «La valuta della quotazione non si è potuta confermare: non è cambiato niente. Riprova più tardi.». Cambia testo `convertedToEur` (`lib/i18n/translations.ts:856`, `:1640`): «converted to EUR · ECB rates» / «convertito in euro · cambi BCE».

### 4.6 La fotografia serale (`lib/portfolio-snapshots.ts`)

`createSnapshotsForAllUsers` chiama `fillMissingLotFx(userId)` subito **prima** di `db.position.findMany` (:292), in un `try` suo: un errore si logga e non ferma la fotografia. Se per un utente torna `serviceDown: true`, quella sera il riempimento non si richiama per gli utenti seguenti: a servizio fuori il riempimento aspetta una volta sola in tutta la corsa. Resta, per ogni utente con lotti in valuta, la richiesta del cambio di oggi, che al più dura i due tentativi di § 4.2 e poi usa il cambio riportato. (Dentro `createSnapshotForUser` arriverebbe tardi: i lotti gli sono passati già letti.)

Poi, per lotto: la valuta della quotazione si tiene; senza `sameCurrency` il lotto entra con `currencyMismatch: true`, `currentPrice: null` e senza valore; una quotazione con `currencyAssumed` conta come una quotazione che manca (vale il prezzo riportato, se c'è). `valueEur` e `costEur` da `lib/portfolio-fx.ts`, scritti e sommati solo se entrambi noti, altrimenti `null` tutti e due; `fxRate` dell'istantanea resta il cambio di oggi (unità della valuta maggiore per un euro).

**Il riporto** (`lastKnown`, :47-61, usato a :165-168) cambia in tre punti:
- i cambi riportati hanno per chiave `majorOf(valuta).major`, come quelli di oggi;
- da una fotografia senza `costBasis` non si riportano i prezzi dei lotti in una valuta che ha un'unità minore (`hasMinorUnit(lot.currency)`): un 350 salvato come `GBP` potrebbe essere pence. Gli altri si riportano come oggi;
- con un prezzo riportato `lotValueEur` riceve `quoteCurrency = lot.currency` (la chiave del riporto è già titolo e valuta).

Le vendite: `realizedEur = lotProceedsEur − lotCostEur` (non aspettano più il cambio della sera; senza cambio di vendita restano non registrate e lo riempie il giro dopo). `data.costBasis = "purchase_fx"`.

## 5. Vincoli e trappole

- **Valute** (regola 13). Qui vuol dire che: questo è il secondo e ultimo posto dove un cambio entra (il controvalore in euro del portafoglio); verdetto, distanze e confronti prezzo↔valore restano su `sameCurrency`, senza conversioni.
- **Position-blind.** Qui vuol dire che: niente di un lotto entra in un prompt; la riga del consulente continua a ricevere la posizione già calcolata.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: nessun modello tocca un cambio del portafoglio.
- **La rete dal server nell'e2e**: oggi i cambi sono finti solo nel browser (`e2e/support/test.ts:88`). Con la route nostra: lo stub passa a `**/api/fx/rate*`; e il server, in e2e, non deve uscire in rete: `lib/fx-rates.ts` legge `FX_STUB_RATES` (un JSON di cambi, impostato solo da `e2e/support/env.ts`) prima di chiamare il servizio; la risposta finta porta come `date` il giorno chiesto, oggi per `"latest"`. `/api/fx/rate` entra nell'elenco dei 401 di `authorization.spec.ts` e in `WARM_UP_PATHS` (`e2e/global-setup.ts`).
- **Il servizio esterno, che cosa provare per primo** (senza spesa, tre richieste): che cosa risponde `api.frankfurter.dev/v1/<data>?base=EUR&symbols=USD,XXX` con un codice ignoto, con una data futura, con una di sabato. Da lì si conferma la distinzione di C-38 (servizio che risponde senza la valuta, servizio che non risponde); se il servizio rifiuta l'intera richiesta per un codice ignoto, `fetchEurRates` chiede una valuta alla volta, e quella rifiutata resta fuori da `rates` (non pubblicata), mentre un errore di rete o un 5xx dà `null`.
- **Un lotto in pence salvato oggi come `GBP`** resta sbagliato finché l'owner non lo corregge: la pagina lo mostra con la nota e il pulsante.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì; poi lo script, col suo sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/portfolio-fx.test.ts` | `nativeTotal` in pence; estratto 1.000 € per 1.080 $ → 1,08; contro BCE 1,08 accettato, contro 0,80 rifiutato, senza BCE accettato; costo al cambio dell'acquisto anche se oggi è un altro; valore `null` con valute diverse o senza cambio; ricavo al cambio della vendita, o il totale dell'estratto quando c'è; lotto in euro senza cambi | usare il cambio di oggi per il costo |
| Puro | `__tests__/format.test.ts` | `formatQuotedPrice(350, "GBp")` → «350 GBp»; `formatHoldingAmount(35000, "GBp")` → 350 sterline; dollari invariati | il formato di valuta su `GBp` |
| Route | `__tests__/positions-route.test.ts` | la valuta della quotazione vince su quella del corpo; `GBp` resta `GBp`; valuta presunta ignorata; secondo lotto in un'altra valuta → 409; `fx_too_far` → 400; BCE fuori servizio: con totale 201 senza controllo, senza totale 201 col cambio vuoto; vendita parziale divide il totale; la correzione moltiplica i prezzi e tocca i soli lotti dell'utente; due correzioni di fila moltiplicano una volta sola; un lotto già nella valuta giusta non cambia; `currency_not_quote` → 409, quotazione assente → 503, 100 fra dollari e sterline → 400; su un lotto da estratto il cambio si ricava di nuovo dal totale | `toUpperCase` sulla valuta |
| Route | `__tests__/fx-rate-route.test.ts` | 401; 400; 503; due richieste insieme una chiamata; una valuta non pubblicata manca da `rates` con 200; un primo tentativo fallito e un secondo riuscito → 200; dopo un 503 la richiesta seguente richiama il servizio | tenere in cache il `null` |
| Route | `__tests__/portfolio-snapshots-route.test.ts` | `costBasis` arriva nel punto quando `data` lo porta, e manca sulle fotografie di prima | non copiarlo da `data` |
| Server | `__tests__/portfolio-snapshots.test.ts`, `lot-fx-fill.test.ts` | le quotazioni finte prendono `currency`; la fotografia esclude un lotto a valute diverse, lo marca e lo salva con `currentPrice` nullo; un lotto con valore ma senza cambio d'acquisto non entra né nel valore né nel costo; il riempimento corre prima della lettura dei lotti, e un suo errore non ferma la fotografia; un prezzo `GBP` di una fotografia senza `costBasis` non si riporta, uno in euro sì; un cambio salvato sotto `GBp` si ritrova sotto `GBP`; col prezzo riportato il lotto ha valore; una quotazione dalla valuta presunta non dà valore; costo al cambio dell'acquisto; realizzato al cambio della vendita (i casi di :166-212 cambiano); il riempimento scrive solo dove è vuoto e mai sopra un estratto; servizio fuori con tre lotti vuoti: una chiamata sola e `serviceDown` vero; una valuta non pubblicata non ferma il lotto seguente; con due utenti e il servizio fuori il riempimento si chiama una volta e le fotografie sono due; cambio d'acquisto presente e vendita vuota su un lotto chiuso: si riempie la sola vendita | riportare ogni prezzo; chiedere che manchino tutti e due i cambi |
| Componente | `portfolio-list`, `open-position-banner`, `portfolio-history-chart`, `watchlist-client-currency` | la nota e il pulsante; con la valuta presunta la nota senza pulsante; i lotti esclusi nominati col motivo; guadagno in dollari e perdita in euro → nessuna riga della tassa; il 409 si legge in parole; un 503 della correzione si legge nel dialogo e i lotti non cambiano; il banner in pence; il salto del costo non marcato; la watchlist con analisi e quotazione in pence scrive «7,000 GBp», non sterline | — |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | il seed guadagna un lotto in dollari col cambio d'acquisto, uno in pence su un titolo quotato in pence, uno in sterline sullo stesso tipo di titolo (la nota): il totale in euro della barra è quello calcolato a mano dal seed | — |

## 7. Il collaudo

- **Prima del codice**: le tre richieste di § 5 al servizio dei cambi.
- **A**: `ci:local` verde; fotografie **prima** di `/portfolio` (righe, barra, i due moduli), della pagina di un'analisi col banner, di `/analyses`, a 1280 e 390.
- **B–E**: inserire un lotto in dollari con e senza totale; con un totale assurdo (rifiuto); vendere in parte; correggere il lotto in sterline; come utente B i lotti di A non si toccano; il cron della fotografia a mano due volte.
- **Dopo**: le stesse pagine; atteso: i lotti in euro identici a prima al centesimo; il lotto in dollari col costo al cambio d'acquisto; il lotto in pence con valore e guadagno in sterline; la nota sul lotto sbagliato.
- **Lo script** sul database isolato: a server e2e spento si copia `.e2e/e2e.db` in una cartella temporanea col nome `prove.db`, si svuota lì `fxRateAtPurchase` (e la sua fonte) di un lotto in dollari e si lancia il comando di § 4.4 con `DEEP_VALUE_PROVE_DIR` su quella cartella, senza `--produzione`: il lotto riceve il cambio; rilanciato, non cambia niente.
- **Impatto su chi usa l'app**: i totali in euro di chi ha lotti esteri cambiano (il costo non segue più il cambio di oggi); un lotto in pence salvato come sterline mostra una nota finché non si corregge.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione e lo script su Turso, ciascuno col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_position_fx` (additiva).
2. Rilettura: `PRAGMA table_info("Position")` con le sei colonne.
3. `npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/backfill-lot-fx.ts --produzione`: mostra quanti lotti toccherà e chiede il sì; poi `SELECT COUNT(*) FROM "Position" WHERE "currency" <> 'EUR' AND ("fxRateAtPurchase" IS NULL OR ("closedAt" IS NOT NULL AND "fxRateAtSale" IS NULL))` → 0 (o i soli lotti di una valuta che la BCE non pubblica, elencati).

## 9. Documentazione

- `doc/guide/portafoglio.md`: la valuta di un lotto, il cambio all'acquisto e alla vendita, i pence, i totali in euro e che cosa comprendono, i lotti esclusi, la correzione, le fotografie di prima. `doc/guide/yahoo.md`: il difetto dei pence è chiuso (un formato solo, `formatQuotedPrice`, in tutte le pagine e nell'email). `doc/guide/valutazione.md:155`: `formatQuotedPrice` al posto di `formatSharePrice` (e in `AGENTS.md:48`). `doc/guide/collaudo.md:20` e `WORKFLOW.md § 3`: i cambi finti sono della route e del server.
- `CLAUDE.md`: da § Not yet present si toglie «`/portfolio`'s own value and P&L assume the quote in the lot's currency…» (D-224); § Known Issues: via il rimando a «`/portfolio`'s currency assumption»; § Hard invariants, «One currency rule»: una frase sul solo posto dove si converte (i totali in euro del portafoglio, coi cambi salvati sul lotto); «Last Updated». `SETUP.md`: il servizio dei cambi e `FX_STUB_RATES` (solo prove). `AGENTS.md`: i moduli nuovi; saldo zero.
- Indice: C-38 guadagna la parte di questa spec; riga B4.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| I dividendi in valuta e il loro cambio | 22 |
| I pesi dei titoli: la quota fra i posseduti, poi sul capitale destinato alle azioni (D-291) | 23a la prima, 23c la seconda (usano `lotValueEur`) |
| Un campo per le commissioni | chiuso per scelta (§ 3) |
| Ricalcolare le fotografie passate | chiuso per regola (lo schema) |
| Convertire un valore stimato o un prezzo d'acquisto | chiuso per regola (D-25) |

---

`/implementa doc/evoluzioni/21-valute.md` · Opus 5.6 · medium · L · sei colonne su `Position`, un modulo puro dei conti in euro che sostituisce due calcoli duplicati, tre route dei lotti, la fotografia serale e uno script di riempimento.
