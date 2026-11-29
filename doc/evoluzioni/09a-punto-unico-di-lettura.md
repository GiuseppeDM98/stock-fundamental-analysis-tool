# 09a — Un solo punto di lettura: verdetto, prezzo d'acquisto, distanza, intervallo delle lenti, affidabilità

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.9, proposta 1); lettura adversariale da fare (prossima sessione).
> **Branch**: `refactor/valuation-read` da `develop`. **Dipende da**: 07a ritirata il 2026-11-28 (C-12 `buildTickerSummary`), 03 ritirata (C-2 `verdictBasis`, C-24 `comparablePrice`). **La leggono**: 09d, 09e, 07b.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-169, D-183, D-186, D-188; scelte T-80, T-81; contratto C-28.

## 1. Il problema oggi (prove, commit `0590986`, 2026-11-29)

La stessa lettura (quale analisi vale, qual è il prezzo d'acquisto, il prezzo è confrontabile, che verdetto esce, a che distanza) è ricomposta a mano in cinque posti, e le copie non coincidono.

| Dove | Che cosa fa | Prova |
|---|---|---|
| `/analyses`, la card | `latestAnalysisWithValues` + `verdictBasis` + `comparablePrice` + risalita in linea + `getVerdict` + distanza + `getSignalStrength` | `components/analyses-list.tsx:330-393` |
| `/analyses`, il filtro «sotto il valore» | scarta con `price >= basis.buyTargetBase`: a prezzo uguale al prezzo d'acquisto la card dice **buy** (`<=` in `getVerdict`) e il filtro la toglie | `components/analyses-list.tsx:826` contro `lib/report/verdict.ts` |
| Watchlist, la riga | la stessa sequenza, col margine della riga; il consenso ricalcolato in linea con `meanTriple` | `components/watchlist-client.tsx:194-259` |
| Digest | risalita in linea tre volte; `upside = (acquisto − prezzo) / prezzo`, mentre la mail mostra `(prezzo − acquisto) / acquisto` | `lib/watchlist-analysis.ts:102-134`, `lib/report/latest-analysis.ts:117`, `lib/email.ts:162` |
| Portafoglio, l'elenco delle analisi di un titolo | `a.fairValueBase / (1 - a.mosPercent / 100)` in linea, senza valuta accanto alle cifre | `components/portfolio-list.tsx:157-161` |
| Report (pagina salvata e pannello live) | `fairValue / (1 - mosPercent / 100)` in linea in due componenti; il prezzo confrontabile ricalcolato in linea; **nessun verdetto** | `components/report/fair-value-cards.tsx:45`, `recap-table.tsx:47`, `report-shell.tsx:58` |
| Riepilogo per ticker | l'unico punto già raccolto, usato solo da hub e Advisor | `lib/stocks/ticker-summary.ts:86-141` |

Due predicati dicono «run finita»: `isDone` (`lib/report/run-status.ts:29`) e il privato `isUnfinishedRun` (`lib/report/latest-analysis.ts:14`); oggi coincidono, ma sono due.

Perché adesso: le spec 09d (margine calcolato dal codice, affidabilità) e 09e (lenti fuori dal numero) cambiano la regola del verdetto. Con cinque copie, ogni cambio va rifatto cinque volte e una resta indietro. Rilievo: revisione § 2.9 (R-6, R-17, R-21 leggono tutti da qui).

## 2. Obiettivo e criteri di accettazione

Ogni superficie legge verdetto, prezzo d'acquisto, distanza, segnale, intervallo delle lenti e affidabilità da `readValuation` / `readLatestValuation` (C-28). Nessun numero mostrato cambia (T-80), salvo le quattro divergenze dichiarate al criterio 4.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | Esiste `lib/report/valuation-read.ts`, puro (nessun import da `app/`, `components/`, Prisma), con i tipi e le due funzioni di C-28 | `__tests__/valuation-read.test.ts` + grep degli import |
| 2 | **Parità**: sulla tabella di caratterizzazione (§ 6.1, scritta sul codice di `0590986` PRIMA del refactor) `readValuation` rende gli stessi valori che rendevano `verdictBasis`, `getVerdict`, `getSignalStrength`, `watchlistBuyTarget`, `getExitSignal` | test di caratterizzazione verde prima e dopo |
| 3 | `getVerdict` e `getSignalStrength` sono chiamati solo da `lib/report/valuation-read.ts`; la risalita all'intrinseco è scritta una volta sola (`grossUpToIntrinsic`), mai come divisione in linea | grep in § 6.4, riportato in SESSION_NOTES |
| 4 | Le quattro divergenze: (a) il filtro «sotto il valore» tiene il titolo a prezzo uguale al prezzo d'acquisto; (b) `DigestPriceRead.upside` è `(prezzo − acquisto) / acquisto` (T-81); (c) l'elenco delle analisi nel portafoglio mostra la valuta dell'analisi accanto alle cifre (che restano quelle del solo report: è uno storico per analisi, non un verdetto); (d) la pagina dell'analisi salvata mostra verdetto e distanza | un test per ciascuna, § 6.2 |
| 5 | `verdictBasis`, `watchlistBuyTarget`, `digestPriceRead`, `getExitSignal` tengono la firma e delegano; `buildTickerSummary` tiene i campi di C-12 e poggia su `readLatestValuation` | `latest-analysis.test.ts`, `ticker-summary.test.ts`, `watchlist-mos.test.ts` verdi senza modifiche alle attese (salvo `upside`) |
| 6 | Un solo predicato «run finita»: `isUnfinishedRun` sparisce, resta `isDone` | grep: zero occorrenze |
| 7 | `reliability` è nel tipo e vale sempre `null`; nessuna superficie la mostra | test del tipo e grep di `reliability` nei componenti: zero |
| 8 | Stesso seed, stesso verdetto su `/analyses`, watchlist, hub, pagina dell'analisi e riga dell'Advisor | e2e § 6.3 |

## 3. Decisioni

Già prese: D-169 (il segnale usa il cono dell'analisi attorno alla base del verdetto), D-186 (l'affidabilità si mostra accanto e non cambia il verdetto: qui nasce solo il campo), T-80, T-81. Nessuna domanda aperta. Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- Il verdetto sulla pagina dell'analisi salvata riguarda **quell'analisi**, non l'ultima del titolo: `readValuation(a, quote)`.
- Il pannello live di `/analyze` non riceve il verdetto: non ha una riga salvata finché la run non è finita. Erede: una riga di `CLAUDE.md § Not yet present`, come la card dei dividendi (spec 06).
- `mosSource` vale `"user"` per ogni analisi fino alla 09d.

## 4. La soluzione

### 4.1 `lib/report/valuation-read.ts` (C-28)

```ts
// One reading point for every surface that weighs a price against a saved valuation.
// Pure: no I/O, no formatting. A page formats; it never recomputes.
import type { SavedAnalysis } from "@/types/analysis";
import { sameCurrency } from "@/lib/grounding/currency";
import { consensusTriple, presentAnalysts } from "@/lib/report/consensus";
import { isDone } from "@/lib/report/run-status";
import { getSignalStrength, type SignalStrength } from "@/lib/report/signal";
import { grossUpToIntrinsic, type Triple } from "@/lib/report/valuation";
import { getVerdict, type Verdict } from "@/lib/report/verdict";

export type ReliabilityLevel = "high" | "medium" | "low";
export type ReliabilityReason =
  | "samples_spread" | "methods_differ" | "cross_check_far" | "lens_outside" | "gate_failed";
export type Reliability = { level: ReliabilityLevel; reasons: ReliabilityReason[] };

/** The live quote in its own currency; null when it could not be fetched. */
export type QuoteInput = { price: number | null | undefined; currency: string | null | undefined } | null;

export type ValuationRead = {
  analysis: SavedAnalysis;
  /** Before the margin of safety. Bear and bull are the analysis's own; base is the base
   *  the verdict is measured on (D-169). */
  intrinsic: Triple;
  /** After the margin of safety: the price to buy at, per scenario. */
  buyTarget: Triple;
  /** The margin applied, in percent (0–80). */
  mosPercent: number;
  mosSource: "user" | "analysis";
  /** Where the base comes from. "consensus" until the lenses leave the number (09e). */
  source: "analysis" | "consensus";
  /** The lenses' intrinsic bases, shown beside the number; null when no lens ran. */
  lensRange: { low: number; high: number; count: number } | null;
  /** The quote as given: shown even when it cannot be compared. */
  price: number | null;
  /** A price is there but in another currency: no verdict, distance or signal. */
  currencyMismatch: boolean;
  verdict: Verdict | null;
  /** (price − buy target) / buy target × 100: negative under the buy price (T-81). */
  distanceToBuyPct: number | null;
  distanceToIntrinsicPct: number | null;
  signal: SignalStrength | null;
  /** Always null until 09d. */
  reliability: Reliability | null;
};

export type ReadOptions = {
  /** A margin other than the analysis's own, as a FRACTION (the watchlist row, until 09d). */
  mosFractionOverride?: number;
};

function hasTriple(a: SavedAnalysis): boolean {
  return a.fairValueBear != null && a.fairValueBase != null && a.fairValueBull != null;
}

export function readValuation(a: SavedAnalysis, quote: QuoteInput, opts: ReadOptions = {}): ValuationRead | null {
  if (!isDone(a) || !hasTriple(a)) return null;

  const ownMos = (a.mosPercent ?? 0) / 100;
  const consensus = consensusTriple(a); // buy targets; null when no lens ran
  // The stored value (or the consensus mean) IS the buy target: never rebuilt through the
  // gross-up, so a list that showed 82.50 yesterday shows 82.50 today.
  const storedBuyBase = consensus ? consensus.base : a.fairValueBase!;
  const intrinsic: Triple = {
    bear: grossUpToIntrinsic(a.fairValueBear!, ownMos),
    base: grossUpToIntrinsic(storedBuyBase, ownMos),
    bull: grossUpToIntrinsic(a.fairValueBull!, ownMos),
  };

  const override = opts.mosFractionOverride;
  const buyTarget: Triple =
    override == null
      ? { bear: a.fairValueBear!, base: storedBuyBase, bull: a.fairValueBull! }
      : { bear: intrinsic.bear * (1 - override), base: intrinsic.base * (1 - override), bull: intrinsic.bull * (1 - override) };

  const lensBases = presentAnalysts(a).map(({ triple }) => grossUpToIntrinsic(triple.base, ownMos));
  const lensRange = lensBases.length
    ? { low: Math.min(...lensBases), high: Math.max(...lensBases), count: lensBases.length }
    : null;

  const given = quote?.price ?? null;
  const comparable = given != null && sameCurrency(quote?.currency, a.currency) ? given : null;

  return {
    analysis: a,
    intrinsic,
    buyTarget,
    mosPercent: (override ?? ownMos) * 100,
    mosSource: "user",
    source: consensus ? "consensus" : "analysis",
    lensRange,
    price: given,
    currencyMismatch: given != null && comparable == null,
    verdict: comparable == null ? null : getVerdict(comparable, buyTarget.base, intrinsic.base),
    distanceToBuyPct: comparable == null ? null : ((comparable - buyTarget.base) / buyTarget.base) * 100,
    distanceToIntrinsicPct: comparable == null ? null : ((comparable - intrinsic.base) / intrinsic.base) * 100,
    signal: comparable == null ? null : getSignalStrength(comparable, intrinsic),
    reliability: null,
  };
}

/** The newest finished analysis with a full triple, read against the quote. */
export function readLatestValuation(
  analysesNewestFirst: SavedAnalysis[],
  quote: QuoteInput,
  opts: ReadOptions = {}
): ValuationRead | null {
  for (const a of analysesNewestFirst) {
    const read = readValuation(a, quote, opts);
    if (read) return read;
  }
  return null;
}
```

### 4.2 Chi delega (`lib/report/latest-analysis.ts`)

Le quattro funzioni esportate tengono la firma e diventano una riga ciascuna sopra `readValuation`:

- `latestAnalysisWithValues(list)` → `readLatestValuation(list, null)?.analysis ?? null`.
- `verdictBasis(a)` → da `readValuation(a, null)`: `{ buyTargetBase: buyTarget.base, intrinsicBase: intrinsic.base, source }`.
- `watchlistBuyTarget(a, f)` → `readValuation(a, null, { mosFractionOverride: f })?.buyTarget.base ?? null`.
- `getExitSignal(price, currency, list)` → da `readLatestValuation`: `triggered = price confrontabile && price >= intrinsic.base`.
- `digestPriceRead(price, currency, a, f)` → `upside = distanceToBuyPct / 100` (T-81: il segno si inverte, sotto il prezzo d'acquisto è negativo); `status = verdict === "buy" ? "under" : "over"`, `"unknown"` senza prezzo confrontabile. Il commento del tipo si aggiorna.
- `comparablePrice` e `currencyMismatch` restano come sono (C-24: li usano il report e il banner della posizione).
- `isUnfinishedRun` è cancellato.

### 4.3 Le superfici

| Superficie | Cambia così |
|---|---|
| `components/analyses-list.tsx` (card) | un `const read = readLatestValuation(analyses, { price: currentPrice, currency: quoteCurrency })`; `ruler`, `verdict`, `buyTargetPct`, `weakSignal`, `isCurrencyMismatch` leggono da `read`. `presentAnalysts`/`consensusTriple` restano per la tabella di confronto. |
| `components/analyses-list.tsx` (filtro) | `if (underFvOnly && read?.verdict !== "buy") continue;` |
| `components/watchlist-client.tsx` (riga) | `readLatestValuation(group, quote, { mosFractionOverride: item.mosPercent })`; via `toBuyTarget`, `verdictBaseIntrinsic`, il `getVerdict` e il `getSignalStrength` in linea. Le terne mostrate nella tabella restano da `consensus.ts`. |
| `lib/watchlist-analysis.ts` | una chiamata a `readLatestValuation` per riga; `intrinsic`, `adjustedBase`, `upside`, `status`, `currencyMismatch` da lì; le tre risalite in linea spariscono (le terne delle lenti passano da un helper `grossUpTriple` esportato da `lib/report/valuation.ts`, che `ticker-summary.ts` oggi tiene privato). |
| `lib/email.ts` | `distanceCell` legge `item.upside * 100` invece di ricalcolare. |
| `components/portfolio-list.tsx:157-161` | l'elenco è uno storico per analisi e resta sui valori del solo report: `Buy Target <valuta> <fairValueBase>` e `FV <valuta> <grossUpToIntrinsic(fairValueBase, mos)>`; a margine zero resta la sola `FV base`. Nessun verdetto qui: quello sta nel segnale d'uscita, che passa da `getExitSignal`. |
| `components/report/fair-value-cards.tsx`, `recap-table.tsx` | la risalita passa da `grossUpToIntrinsic`. |
| `components/report/report-shell.tsx` | nuova prop opzionale `read?: ValuationRead \| null`. Con `read.verdict` mostra, accanto a `MethodBadges`, il badge del verdetto (`VERDICT_BADGE`, `VERDICT_TEXT`, etichette `verdictBuy`/`verdictWatch`/`verdictOver` già in `lib/i18n`) e la distanza dal prezzo d'acquisto a una cifra decimale. Nella stampa il badge resta, in grigio. |
| `components/analysis-detail-body.tsx` | calcola `readValuation(analysis, { price, currency })` col prezzo che la pagina ha già (gotcha #34: un prezzo per pagina salvata) e lo passa a `ReportShell`. Se la pagina oggi passa campi sciolti, aggiunge la prop `analysis: SavedAnalysis`. |
| `components/deep-value-panel.tsx` | non passa `read`. |
| `lib/stocks/ticker-summary.ts` | `buildTickerSummary` chiama `readLatestValuation(analyses, quote)` e ne ricava `latest`, `basis`, `intrinsic`, `verdict`, `distanceToBuyTargetPct`, `signal`, `currencyMismatch`; `watchlistBuyTarget` da una seconda lettura con l'override. `consensus` e `analysts` restano da `consensus.ts`. I campi di C-12 non cambiano nome né significato. |

Nessun prompt AI, nessuno schema JSON, nessuna DDL, nessuna chiave i18n nuova.

## 5. Vincoli e trappole

- **Una valuta sola** (invariante): il confronto passa da `sameCurrency` dentro `readValuation`; nessuna superficie rifà il controllo. Il prezzo si mostra anche quando non è confrontabile.
- **Position-blind**: questa spec non tocca nessun prompt. La riga dell'Advisor (`formatTickerSummaryForPrompt`) non cambia di un carattere: il test `advisor-route-summaries.test.ts` lo tiene.
- **Golden dei prompt**: non si rigenera (regola 8 dell'indice, dichiarazione del 2026-11-29). Se `deep-value-prompts-golden.test.ts` diventa rosso, qualcosa è stato toccato per errore.
- **Nessuna run AI, nessun limite dei 240 s in gioco.**
- **`isDone` contro righe senza stato**: `isDone` accetta `runStatus == null`; le fixture dei test esistenti non hanno la colonna. Non stringere il predicato.
- **Parità al centesimo**: senza override il prezzo d'acquisto base è il valore salvato (o la media del consenso), non `intrinseco × (1 − margine)`: il giro per la risalita cambierebbe l'ultima cifra.
- **Margine della watchlist**: è una frazione (gotcha #33); `mosPercent` del risultato è in percento.
- **Card header**: il badge sulla pagina dell'analisi non va dentro un toggle (gotcha #24).
- **Idratazione**: la distanza formattata con `Intl` sta dietro la guardia `mounted` come le altre cifre della pagina.
- **Screenshot**: la pagina dell'analisi cambia; `npm run e2e:visual:update` solo per quella schermata, con la differenza guardata a occhio prima di accettarla.

## 6. Test

Cifre inventate, ticker di fantasia.

### 6.1 Unit — `__tests__/valuation-read.test.ts`

Primo passo della sessione, prima di toccare il codice: la **tabella di caratterizzazione**. Una matrice di righe (nessuna lente / una lente / tre lenti × margine 0 / 25 × prezzo sotto, uguale, fra i due, sopra × valuta uguale / diversa × run finita / in corso × con e senza override) e, per ognuna, i valori che il codice di oggi rende, scritti come letterali. Dopo il refactor la stessa tabella deve passare su `readValuation`.

| Test | Mutazione che lo deve far fallire |
|---|---|
| base dal consenso quando una lente ha girato; `source` lo dice | `storedBuyBase = a.fairValueBase` |
| ribassista e rialzista restano dell'analisi anche col consenso (D-169) | `intrinsic.bear` dalla terna del consenso |
| prezzo uguale al prezzo d'acquisto → `buy`; uguale all'intrinseco → `watch` | `<` in `getVerdict` |
| valuta diversa: `price` valorizzato, `currencyMismatch` vero, verdetto, distanze e segnale `null` | tolto `sameCurrency` |
| override 0,10 su margine dell'analisi 25: `buyTarget.base = intrinseco × 0,90`, `mosPercent = 10` | override ignorato |
| senza override `buyTarget.base` è identico (`toBe`) al valore salvato | `intrinsic.base * (1 - ownMos)` |
| `lensRange` low/high/count sugli intrinseci delle lenti; `null` senza lenti | `Math.min` sui prezzi d'acquisto |
| run in corso o fallita con numeri → `null`; `readLatestValuation` salta alla precedente | tolto `isDone` |
| `reliability` è `null` | — (test del contratto) |

### 6.2 Le divergenze

| Test | File | Mutazione |
|---|---|---|
| «sotto il valore» tiene il titolo a prezzo = prezzo d'acquisto | `analyses-list-*.test.tsx` (nuovo caso) | `!== "buy"` → `price >= buyTarget` |
| `digestPriceRead`: acquisto 82,50, prezzo 95 → `upside = +0,1515` (prima −0,1316) | `latest-analysis.test.ts` | denominatore `comparable` |
| la mail mostra `+15,2 %` | `email-digest-currency.test.ts` | segno invertito |
| l'elenco del portafoglio mostra «EUR» accanto ai due valori | `portfolio-list-load.test.tsx` | valuta tolta |
| la pagina dell'analisi mostra il badge del verdetto e nessun badge con valuta diversa | `analysis-detail-body.test.tsx` | `read` non passato |

### 6.3 e2e — `e2e/pages.spec.ts`

Il seed `scripts/seed-e2e.ts` ha già un titolo con analisi e lenti: un test nuovo legge il testo del verdetto su `/analyses`, sulla watchlist, sull'hub e su `/analyses/[id]` con la stessa quote stubbata e li pretende uguali. Mutazione: una superficie che chiama ancora `getVerdict` con la base del solo report.

### 6.4 Grep di chiusura

```bash
grep -rn "getVerdict(\|getSignalStrength(" app components lib --include=*.ts --include=*.tsx | grep -v "lib/report/\(valuation-read\|verdict\|signal\)\.ts"   # atteso: vuoto
grep -rn "/ (1 - " components lib --include=*.ts --include=*.tsx | grep -i mos                                                                         # atteso: solo lib/report/valuation.ts
grep -rn "isUnfinishedRun" lib components app                                                                                                           # atteso: vuoto
```

## 7. Collaudo guidato

Sul DB isolato (`WORKFLOW.md § 3`), mai la produzione. Nessuna run AI: la regola 17 dell'indice (run di confronto) vale dalla 09b. Seed usa-e-getta con tre titoli di fantasia e parole civetta nei nomi:

- `QKKA` «Quokka Zaffiro»: margine 20, prezzo d'acquisto base 80,00 (intrinseco 100,00), nessuna lente, quote 80,00 EUR.
- `PNGL` «Pangolino Ambra»: margine 25, base del report 75,00, lenti 60,00 / 90,00 / 105,00 → consenso 82,50 (intrinseco 110,00), quote 95,00 EUR; riga in watchlist col margine 0,25.
- `ECHD.L` «Echidna Cobalto»: analisi in GBP, quote in GBp.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline: `npm run test`, `npm run typecheck`, tabella di caratterizzazione verde sul codice di oggi | verde |
| B | seed; il refactor è attivo: lo script chiama `/api/analyses` e controlla sul DB che le righe del seed ci siano | 3 titoli, 3 analisi, 3 lenti su `PNGL` |
| C | script: `QKKA` → **buy**, distanza 0,0 %, e resta con «sotto il valore» acceso; `PNGL` → **watch**, +15,2 % su `/analyses`, watchlist, hub e `/analyses/[id]`; `ECHD.L` → nessun verdetto e la nota di valuta; `/portfolio` (un lotto su `PNGL`) → «Buy Target EUR 75.00 · FV EUR 100.00» nell'elenco delle analisi | come dichiarato; le parole «Zaffiro», «Ambra», «Cobalto» non compaiono fuori dal loro titolo |
| D | sotto la UI: il cron del digest lanciato in locale (`SETUP.md`) con `RESEND_API_KEY` vuota e l'HTML letto dal log → `PNGL` «+15,2 %», stato «over»; `POST /api/ai/advisor` non si chiama (nessuna run AI): si legge `formatTickerSummaryForPrompt` da uno script e si confronta con la riga attesa | come dichiarato |
| E | senza sessione `/analyses/[id]` → redirect a `/login`; l'analisi di un altro utente → 404 | come dichiarato |
| F | giro dell'owner, al più cinque cose: la pagina di `PNGL` col badge; la stessa lettura su `/analyses` e watchlist; il filtro con `QKKA`; `ECHD.L`; la pagina su phone (390 px, nessuno scroll orizzontale) | — |
| G | ripristino: seed rimosso, script cancellato, `node ~/.claude/processi-collaudo.mjs` → nessuno | — |

Poi `npm run ci:local`.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile d'ambiente. Dopo il merge, il digest del giorno feriale successivo mostra la distanza con la definizione nuova: l'owner lo guarda una volta. Nessun dato salvato cambia.

## 9. Documentazione

- `doc/guide/valutazione.md § 2.7`: il punto unico (`readValuation`), le due cose che rende (intrinseco e prezzo d'acquisto), la definizione di distanza; saldo righe ≤ +4, riscrivendo il paragrafo che oggi elenca `verdictBasis` e `comparablePrice`.
- `doc/guide/analisi-salvate.md`: «l'implementazione di riferimento» non è più `/analyses` ma `lib/report/valuation-read.ts`; il filtro con `<=`.
- `doc/guide/monitor.md`: la distanza del digest. `doc/guide/portafoglio.md`: l'elenco delle analisi. `doc/guide/advisor.md`: il riepilogo poggia sul punto unico.
- `AGENTS.md`: `valuation-read.ts` dentro la riga esistente di `lib/report/` (saldo zero); il gotcha #34 nomina `readValuation`.
- `CLAUDE.md`: «Last Updated» (≤ 1.100 caratteri); gli invarianti nominano `readValuation` al posto di `comparablePrice … outside the gates`; una riga in «Not yet present»: nessun verdetto sul pannello live di `/analyze`.
- Indice: stato della spec, T di § 3 qui sopra, C-28 «in codice dal …».

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Mostrare l'affidabilità | 09d (il calcolo e ogni superficie) |
| Togliere il margine per riga della watchlist e lo slider | 09d (D-178) |
| La base dal solo report quando una lente ha girato | 09e (D-180) |
| Tre cifre significative | 09d (D-187) |
| Il verdetto sul pannello live | `CLAUDE.md § Not yet present` |
| La pagina del titolo | 07b, che nasce su `readLatestValuation` |

## 11. Prompt per implementarla

> Modello: Claude Fable 5.2, effort `medium` (refactor che attraversa sei aree; il contratto è già scritto e ogni criterio è chiuso da un test). Taglia: M. Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09a-punto-unico-di-lettura.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-169, D-183,
  D-186, T-80, T-81, C-28 e le regole di § 7
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 2.4, § 2.7),
  doc/guide/analisi-salvate.md, doc/guide/monitor.md, doc/guide/portafoglio.md,
  doc/guide/advisor.md
- Tocca la UI (un badge sulla pagina dell'analisi): leggi DESIGN.md e PRODUCT.md prima di
  disegnare
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — emulatori Firebase, server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì (refactor/valuation-read da develop). Mai modificare un file sul
branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): verdictBasis, watchlistBuyTarget,
digestPriceRead, getExitSignal, buildTickerSummary, comparablePrice, isDone, consensusTriple,
presentAnalysts, grossUpToIntrinsic.

Ordine: (1) baseline e tabella di caratterizzazione sul codice di oggi (§ 6.1), verde;
(2) lib/report/valuation-read.ts coi suoi test e le mutazioni dichiarate, una alla volta,
ripristinando dopo ognuna; (3) le deleghe di § 4.2; (4) le superfici di § 4.3, una per volta,
coi test di § 6.2; (5) e2e e la schermata rigenerata; (6) i grep di § 6.4; (7) collaudo § 7,
una fase per messaggio con l'esito atteso detto prima, il mio giro prima di smontare;
(8) npm run ci:local; (9) documenti di § 9 misurati; (10) SESSION_NOTES nelle destinazioni,
poi il riassunto del diff e il mio OK per il commit
"refactor: one reading point for verdict, buy price and distance".
Nessuna run AI in questa sessione. Mai la produzione.
```
