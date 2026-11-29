# 09e — Le lenti come seconde opinioni: fuori dal numero, coi gate sui propri numeri

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.6, proposta 5); riletta in modo adversariale il 2026-11-29: 40 rilievi, 10 decisioni (D-193, D-205, T-100, T-112, T-113, T-114, T-118, T-134, T-135, T-136).
> **Branch**: `feature/lenses-beside-the-number` da `develop`. **Dipende da**: 09a (C-28 `readValuation`, `verdictLabels`), 09b (`costOfCapital`, i fatti della nota web, `contract`, `LensRow.updateNotesMd`, `scripts/comparison-run.ts`), 09c (i campioni), 09d1 (le lenti dichiarano `intrinsicValue`; il loro JSON salvato ha `fairValue` = prezzo d'acquisto), 09d2 (l'affidabilità col segnale `lens_outside`, `formatEstimate`, il digest e la riga dell'Advisor). **La leggono**: 09f (`opts.isLens`, `LENS_UNDECLARED_GATES`), 09g (le lenti sul profilo finanziario), 07b, 08b.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-98, D-180, D-184, D-186, D-193, D-205; scelte T-16 e C-2 (ribaltate), T-92, T-94, T-100, T-101, T-112, T-113, T-114, T-118, T-134, T-135, T-136; contratto C-32 (e C-2, C-12, C-28, C-29, che qui cambiano); regole § 7: 1, 8, 9, 16, 17.

## 1. Il problema oggi (prove, commit `0590986`; cifre da `confronto.json`, `revisione.json`, `letture.json`)

| Che cosa si misura | Cifra | Rilievo |
|---|---|---|
| Lenti con un metodo diverso da quello del report | 10 su 15 | § 2.6 |
| Consenso (media di report e lenti) contro la mediana delle cinque run | da −4,3 % a +7,7 % su quattro ticker; **+38,7 % su RACE.MI** | R-17 |
| Lenti dentro l'intervallo delle cinque run | 11 su 15 | § 2.6 |
| L'Ottimista sopra lo Scettico | 4 ticker su 5 (su ZEST.MI sta sotto) | R-16 |
| Lo Scettico sotto il report | 2 ticker su 5 | § 2.6 |
| Il prezzo di soglia dello Scettico coincide col suo ribassista | 3 su 5 | R-18 |
| Punti delle critiche (135 letti): fatto nuovo · leva riaperta · metodo · dataset · accordo | 27 · 53 · 28 · 5 · 22 | `letture.json` |
| Gate dell'orizzonte rosso sui numeri di una lente, e mai riparato | rilevato | R-15 |
| Costo delle tre lenti | 2,07–3,14 $ | `confronto.json` |

Nel codice:

- Il verdetto preferisce il consenso quando una lente ha girato: dalla 09a dentro `readValuation` (`storedBuyBase = consensus ? consensus.base : a.fairValueBase`), e il consenso è una media semplice (`meanTriple`, `lib/report/consensus.ts`). Con dieci lenti su quindici su un altro metodo, è una media di metodi diversi.
- I gate che la lente riceve sono quelli **del report**: «it was computed in code from the report's own declared numbers» (controllo strutturale 6, `lib/ai/deep-value-prompts.ts:632`; `formatGatesForPrompt` in `lib/grounding/prompt-format.ts:385`). Sui propri numeri della prima fase la lente non riceve nulla: un suo conto sbagliato arriva fino al numero finale.
- `checkKillPrice(killPrice, killPriceNote)` (`lib/grounding/postcheck.ts:613`, chiamata dentro `buildGates` alla riga 844) controlla solo che un numero ci sia.
- Le lenti cercano da sé tasso e beta nella fase cieca: due lenti sullo stesso titolo possono partire da due costi del capitale diversi, e la differenza si legge come disaccordo sulla tesi.

Le lenti si muovono poco dopo aver letto il report (R-14): è l'effetto voluto della regola contro l'ancoraggio, e non si tocca.

## 2. Obiettivo e criteri di accettazione

Il verdetto si misura sulla valutazione mediana e basta. Le lenti restano come critica e come intervallo mostrato accanto; ricevono i fatti fissi del costo del capitale e, nella terza richiesta, i gate di conto calcolati sui loro numeri.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `readValuation`: `source` sempre `"analysis"`, base e terna della valutazione, per ogni riga; `lensRange` da `lib/report/consensus.ts` | `valuation-read.test.ts` |
| 2 | `consensusTriple`, `consensusIntrinsicBase`, `meanTriple`, `baseTriple` non esistono più; nessuna superficie mostra un consenso | `git grep -n -E "consensusTriple\|consensusIntrinsicBase\|meanTriple\|baseTriple\|consensusLabel\|ConsensusPhrase\|consensusB(ear\|ase\|ull)" -- lib components app __tests__ e2e scripts` vuoto; test dei componenti |
| 3 | L'intervallo delle lenti («lenti 95,0–120 · 3») sta accanto al numero su `/analyses`, watchlist, pagina dell'analisi, digest e riga dell'Advisor; l'hub non lo mostra (T-112) | test per superficie; e2e |
| 4 | Il JSON delle lenti dichiara `costOfCapital`; il loro messaggio cieco porta sempre `FIXED INPUTS`; i gate `cost_of_capital` e `fixed_inputs` si calcolano sulle lenti e compaiono sulle loro card | `deep-value-prompts-contract.test.ts`; golden (3) ×3, (4) e (6) rigenerati; `verify-route.test.ts`; `analyst-panel.test.tsx` |
| 5 | La terza richiesta della lente porta i gate **di conto** falliti sui suoi numeri della prima (D-193); `revisions` ammette il motivo «gate: <code>» | `verify-route.test.ts` |
| 6 | `kill_price` è rosso quando il prezzo di soglia coincide col ribassista intrinseco della lente entro l'1 % | `grounding-postcheck.test.ts` |
| 7 | L'evoluzione fra due analisi non ha più la voce del consenso | `evolution.test.ts` |
| 8 | **Run di confronto** (§ 7): il pannello ripetuto due volte su CE.MI e RACE.MI | `misure-09e.md` e gli export nella cartella del giro |

## 3. Decisioni

Già prese: D-180 (ribalta T-16 e C-2), D-98 (la produzione non ha dati reali fino a fine serie: nessuna lettura di riserva per le righe vecchie), T-92, T-94. Dalla lettura adversariale del 2026-11-29:

- **D-193** (precisa T-94): nella terza richiesta la lente riceve **solo i gate di conto**, da un elenco esplicito (`LENS_REPAIRABLE_GATES`). Mai un gate che confronta col prezzo o col mercato (`bear_breaks_price`, `multiple_vs_market`, `trailing_forward`, `roic_vs_wacc`, `netdebt_trajectory`), né un giudizio (`cross_check`, `method_distinct`): dirli «da riparare» spingerebbe la lente verso il prezzo.
- **D-205**: nel digest l'intervallo delle lenti è una riga di testo sotto la tabella; la riga «Consenso» e la parola «(consenso)» spariscono.
- **T-100**: `checkValuationBridges` guadagna qui il settimo argomento `opts?: { isLens?: boolean }` (la 09f lo estende). Con `isLens: true`, `lever_basis` e `dcf_recompute` rendono `unavailable` con dettaglio «a lens declares no lever or flows». `LENS_REPAIRABLE_GATES` nasce qui, in `lib/grounding/postcheck.ts`.
- **T-112**: l'hub non mostra l'intervallo delle lenti: oggi non mostra nessun consenso, solo il badge del verdetto.
- **T-113**: un gate della prima fase è **riparato** quando, ricalcolato sul JSON finale, è verde. Una voce di `revisions` col motivo «gate: <code>» si scrive solo quando la riparazione cambia il valore di uno scenario; un prezzo di soglia o un costo del capitale corretti non chiedono una voce.
- **T-114**: il messaggio cieco della lente porta **sempre** `FIXED INPUTS`, anche con fatti nulli (ogni fatto «not found», il premio sempre), come la valutazione: il blocco del costo del capitale nel prompt di sistema resta vero.
- **T-134**: dalla 09e il server scrive `contract: VALUATION_CONTRACT` anche nel JSON cieco e finale di una lente. Una lente salvata prima non lo ha e i suoi quattro gate della 09b leggono «non calcolabile» (T-99); esiste solo nei DB di collaudo (D-98).
- **T-135**: il prezzo dei gate della terza richiesta è quello della fase 1 (`phase1Quote`); senza, il prezzo salvato con l'analisi; senza nemmeno quello il blocco dei gate non si manda.
- **T-136**: `ValuationRead.source` e `VerdictBasis.source` restano, col tipo letterale `"analysis"`: toglierli cambierebbe due contratti (C-2, C-28) che la 07b legge. Una lente sola si scrive «lente 120 · 1».
- **La regola vale per ogni riga**, vecchia e nuova: un'analisi salvata col consenso mostra ora il verdetto sul solo report. Nessun ramo «com'era prima».
- **Le lenti ricevono `FIXED INPUTS`** (tasso, beta, premio, debito netto e azioni più recenti): sono fatti di mercato e di bilancio, non le conclusioni del report; la fase resta cieca. Le note qualitative della nota web continuano a non arrivare alle lenti.
- **Il prezzo di soglia** non è il ribassista riscritto: è il prezzo di mercato a cui la tesi **base** è smentita, con la condizione osservabile che lo dice.
- **L'ordine fra le lenti non si impone**: l'Ottimista sotto lo Scettico (R-16) è un'informazione. Si mostra un intervallo, non una scala.

## 4. La soluzione

### 4.1 Lettura (`lib/report/consensus.ts`, `lib/report/valuation-read.ts`)

```ts
// lib/report/consensus.ts — what is left: the lens columns and their range.

/** The lenses' intrinsic bases, in ANALYST_ANGLES order; empty when no lens ran. */
export function lensBases(a: SavedAnalysis): number[] {
  const mos = (a.mosPercent ?? 0) / 100;
  return presentAnalysts(a).map(({ triple }) => grossUpToIntrinsic(triple.base, mos));
}

/** The lenses' intrinsic bases as a range; null when no lens ran. The lenses are second
 *  opinions shown beside the number: they never enter it (2026-11-29: a mean of different
 *  methods is not a valuation). */
export function lensRange(a: SavedAnalysis): { low: number; high: number; count: number } | null {
  const bases = lensBases(a);
  return bases.length ? { low: Math.min(...bases), high: Math.max(...bases), count: bases.length } : null;
}
```

In `readValuation`: `const storedBuyBase = a.fairValueBase!`; `source: "analysis"`; `lensRange: lensRange(a)`; `computeReliability` (09d2) riceve `lensBases: lensBases(a)`. `intrinsic.base` è ora la base del solo report, e `signal` si misura su quella. Il tipo di `ValuationRead.source` e di `VerdictBasis.source` diventa `"analysis"` (T-136); i commenti del tipo che nominano il consenso si riscrivono.

Spariscono, coi loro test:

- `consensusTriple`, `consensusIntrinsicBase`, `meanTriple`, `baseTriple` (`lib/report/consensus.ts`; il commento in testa al file si riscrive). `ANALYST_COLUMNS`, `analystTriple`, `presentAnalysts` restano.
- `EvolutionStep.consensus` e il suo calcolo (`lib/report/evolution.ts:59`).
- `TickerSummary.consensus`, che diventa `lensRange: { low: number; high: number; count: number } | null` (modifica C-12); `analysts` resta.
- `DigestItem.consensusBear/Base/Bull` (`lib/email.ts:41-44`), che diventano `lensRange` con lo stesso tipo; il calcolo in `lib/watchlist-analysis.ts:113-125`.
- Il rombo del consenso e la sua voce di legenda sul righello, e la colonna «consenso» della `ComparisonTable` (`components/report/valuation-ruler.tsx:83-84`, `:128`, `:139-140`, `:164-167`, `:214-243`).
- Le chiavi i18n `consensusLabel`, `belowBuyTargetConsensusPhrase`, `aboveBuyTargetConsensusPhrase`.

### 4.2 I prompt, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

**(a) Lente, JSON delle due fasi** (prima e terza). `declaredLeversJson()` (09b) si divide: `costOfCapitalJsonLine()` rende la riga `"costOfCapital": { … }` **senza** virgola finale; la valutazione la usa come `${costOfCapitalJsonLine()},` seguita da `leverBasis` e `dcf`. Nei due esempi JSON della lente (righe 710 e 727) `${assumptionsCrossCheckJson()}${killPriceLine}` diventa `${assumptionsCrossCheckJson()},\n${costOfCapitalJsonLine()}${killPriceLine}`. `leverBasis` e `dcf` restano solo alla valutazione. Un test prova che l'esempio, coi segnaposto sostituiti da numeri, è un JSON valido per i tre angoli.

**(b) Lente, prompt di sistema**: dopo `${DATASET_RULES_BLOCK}` entra `${COST_OF_CAPITAL_BLOCK}` della 09b, senza modifiche.

**(c) Controllo strutturale 6**, per intero:

````text
6. **Deterministic gates (when provided).** Two sections may reach you, both computed in code, never a judgment. "DETERMINISTIC GATES ON THE BASE REPORT" is about the report's own declared numbers: address every gate marked FAIL explicitly in your critique. "DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS" arrives with the last message and is about YOUR numbers: it lists only arithmetic and consistency checks — never a comparison with the market price — and a FAIL there is a defect of yours to repair in the final JSON.
````

**(d) Fase 3 nella sezione delle tre fasi**, per intero:

````text
**PHASE 3 — a last message asks for your numbers.** Emit the FINAL JSON and nothing else — same shape as Phase 1, plus a mandatory "revisions" array (empty if you revised nothing). Repair in the final JSON every FAILED gate the last message lists on your own Phase-1 numbers. A scenario's intrinsicValue may change for one of two reasons only: your Phase-2 critique argued it from a fact you did not have in Phase 1, or repairing a failed gate moves it (write "gate: <code>" as that revision's reason). A repair that moves no scenario — a corrected kill price, a corrected cost of capital — needs no entry in "revisions". No tool is available in this phase.
````

**(e) `buildAnalystFinalUserPrompt({ language, ownGatesText }: { language: string; ownGatesText?: string }): string`**, per intero (sulla forma che la 09d1 lascia, senza margine):

````text
PHASE 3 — emit the FINAL JSON now, and nothing else: same shape as Phase 1, plus the mandatory "revisions" array. Every scenario your critique did not argue to move keeps its Phase-1 number unchanged, unless repairing a failed gate below moves it; every revision cites the fact your critique gave for it, or "gate: <code>"; with no Phase-1 commitment, "revisions" is empty. Free-text fields in ${language}. No tool is available in this step.
````

seguito da `ownGatesText ? "\n\n" + ownGatesText : ""`, come `gatesText` negli altri builder. `ownGatesText` è `formatLensGatesForPrompt(gates)`:

````text
--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS (computed in code — NOT a judgment) ---
FAIL horizon_consistent — bull 2027 · base 2026 · bear 2026
FAIL cost_of_capital — Ke 3.45 + 0.90 × 5.50 + 0.00 = 8.40 (declared 8.90) · WACC 8.40 (declared 8.90)
5 checks passed, 2 could not be computed.
--- END GATES ---
````

Senza gate falliti il corpo è «No check failed on your Phase-1 numbers.» seguito dalla riga dei conteggi. Senza impegno della prima fase (una lente degradata), o senza prezzo (T-135), `ownGatesText` è `undefined` e il messaggio finisce dopo la prima parte.

**(f) Scettico, prezzo di soglia.** Quattro punti, tutti in `ANGLE_CONFIG.skeptic` e in `killPriceLine`:

- `persona` (riga 578): «find the kill price below which it is dead» diventa «find the market price at which the base thesis is disproved».
- Punto 5 del `focus` (riga 584), per intero: «**Kill price & verdict** — at what market price is the base thesis disproved, and by which observable condition? State that kill price (or state plainly that no coherent adverse scenario breaks the current price), then by how much the base-case fair value must be revised and in which direction.»
- `valuationFraming` (riga 587): la frase «Construct a kill price: the specific price below which the thesis is dead, and the conditions that get there.» diventa:

````text
Construct a kill price: the market price at which the BASE thesis is disproved, and the observable condition that would take the stock there (a figure in the next results, a covenant, a lost contract, a regulatory decision). It is not your bear-case value restated: your bear case is what the company is worth if things go wrong; the kill price is where you stop believing the base case.
````

- `killPriceLine` (riga 693), la chiave `killPrice`: `"killPrice": <the market price at which the BASE thesis is disproved — not equal to your bear intrinsicValue; REQUIRED; null ONLY if your critique explicitly states you could not construct one>`. La chiave `killPriceNote` non cambia.

**(g) Messaggio della fase cieca** (`buildAnalystBlindUserPrompt`): riceve `facts: UpdateFacts | null` e mette `formatUpdateFactsForPrompt(facts, EQUITY_RISK_PREMIUM_PP)` fra il primo paragrafo e `formatGroundingForPrompt(grounding)`, con una riga vuota sopra e sotto. Sempre, anche con `facts` nulli (T-114).

Le altre persone e le altre `valuationFraming` non cambiano. La regola contro l'ancoraggio della seconda fase non cambia. Il commento alla riga 548 («averages … into a "consensus"») si riscrive.

### 4.3 I gate (`lib/grounding/postcheck.ts`, `lib/grounding/prompt-format.ts`)

```ts
// lib/grounding/postcheck.ts
const KILL_PRICE_IS_BEAR_TOLERANCE = 0.01;

/** The checks a lens is asked to repair in its last request: sums and consistency of its own
 *  JSON. Never a gate that compares with the price or the market, never a judgment: told to
 *  "repair" those, a lens would move toward the price (owner, 2026-11-29). A lens declares
 *  no sensitivity grid, lever basis or flows: their gates are not here. */
export const LENS_REPAIRABLE_GATES: GateCode[] = [
  "units_match", "scenario_order", "probabilities", "basis_same", "cross_check_basis",
  "horizon_consistent", "cost_of_capital", "fixed_inputs", "kill_price",
];

export function checkKillPrice(killPrice: number | null | undefined, killPriceNote?: string | null, bearIntrinsic?: number | null): Gate {
  if (isFiniteNumber(killPrice)) {
    if (isFiniteNumber(bearIntrinsic) && bearIntrinsic > 0 && Math.abs(killPrice - bearIntrinsic) / bearIntrinsic <= KILL_PRICE_IS_BEAR_TOLERANCE) {
      return { code: "kill_price", status: "fail", detail: `${killPrice.toFixed(2)} is the bear value restated` };
    }
    return { code: "kill_price", status: "pass", detail: killPrice.toFixed(2) };
  }
  // …the note branch and "not declared", unchanged
}
```

```ts
// lib/grounding/prompt-format.ts, beside formatGatesForPrompt
/** The failed checks on a lens's own Phase-1 numbers, for its last request. Only the
 *  repairable ones, and only the failures: a pass asks nothing of the lens. */
export function formatLensGatesForPrompt(gates: Gate[]): string {
  const own = gates.filter((g) => LENS_REPAIRABLE_GATES.includes(g.code));
  const failed = own.filter((g) => g.status === "fail");
  const passed = own.filter((g) => g.status === "pass").length;
  const unavailable = own.filter((g) => g.status === "unavailable").length;
  const body = failed.length
    ? failed.map((g) => `FAIL ${g.code} — ${g.detail}`).join("\n")
    : "No check failed on your Phase-1 numbers.";
  return `--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS (computed in code — NOT a judgment) ---\n${body}\n${passed} checks passed, ${unavailable} could not be computed.\n--- END GATES ---`;
}
```

- **`kill_price` dentro `buildGates`** (riga 844): `checkKillPrice(result.killPrice, result.killPriceNote, bearIntrinsic)`, con `bearIntrinsic = result.bear.intrinsic ?? grossUpToIntrinsic(result.bear.fairValue, mosPercent / 100)`. Nessuna chiamata in più nella rotta né nei componenti: il gate esteso arriva a ogni chiamante di `checkValuationBridges`, e il blocco ha un solo `kill_price`.
- **`checkValuationBridges(rawResult, mosPercent, price, quoteCurrency, extract, facts?, opts?: { isLens?: boolean })`** (T-100). Con `opts.isLens`, `checkLeverBasis` e `checkDcfRecompute` (09b) non si chiamano e i due gate sono `{ status: "unavailable", detail: "a lens declares no lever or flows" }`, qualunque siano `contract` e `facts`. `cost_of_capital` e `fixed_inputs` seguono `contract` come sul report.
- **`contract` sul JSON di una lente** (T-134). In `app/api/ai/deep-value/verify/route.ts`, `runBlindPhase` e `runFinalPhase` scrivono `contract: VALUATION_CONTRACT` nel risultato prima di `applyMarginOfSafety` (09d1) e del salvataggio. `parseBlindJson` rilegge `contract` dalla colonna, come `phase1Quote`. `components/analyst-panel.tsx:59` (`parseStoredResult`) legge i due JSON della lente con `readSavedResult` (09b) e tiene il controllo `hasFullTriple`.

**Chi chiama `checkValuationBridges` dopo questa spec** (le righe della 09b e della 09c che non compaiono restano come sono):

| Chiamante | Su che cosa | Argomenti nuovi | Effetto |
|---|---|---|---|
| `verify/route.ts`, terza richiesta (nuovo, in `runFinalPhase`) | il JSON cieco salvato (`storedBlind(lens)`, con `contract`) | `lens.row.mosPercent`, il prezzo di T-135, `extract`, `parseUpdateFacts(lens.row.updateNotesMd)`, `{ isLens: true }` | `ownGatesText = formatLensGatesForPrompt(gates)`; se la funzione rende `null`, `undefined` |
| `components/analyst-panel.tsx:310` e `:323` | il JSON cieco e quello finale della lente | `updateFacts` (prop nuova), `{ isLens: true }` | le card mostrano `cost_of_capital` e `fixed_inputs` |
| `verify/route.ts`, `buildBaseGatesText` | il report base | nessuno (i fatti li passa già dalla 09b) | invariato |

- **Il prezzo della terza richiesta** (T-135): `parseBlindJson(row.blindJson).phase1Quote` con la sua valuta; se è `null`, `row.priceAtAnalysis` con `row.priceCurrency`; se manca anche quello, nessun gate si calcola e `ownGatesText` è `undefined`. I gate dell'elenco non leggono il prezzo: serve solo perché la funzione lo chiede.
- **`components/analyst-panel.tsx`**: `PanelProps` e `SlotProps` guadagnano `updateFacts: UpdateFacts | null`, che `components/analysis-detail-body.tsx` passa da `parseUpdateFacts(updateNotesMd)` (la prop della 09b). `LENS_UNDECLARED_GATES` diventa `["sensitivity_center", "dividend_coverage", "lever_basis", "dcf_recompute"]`: `cost_of_capital` e `fixed_inputs` ne escono. `FINAL_CARD_GATES` guadagna `cost_of_capital` e `fixed_inputs`. `components/report/valuation-checks-card.tsx` non cambia: i gate di una lente li mostra solo il pannello.
- **L'etichetta di `kill_price`** (`groundingGateKillPrice`): EN «Kill price declared, not the bear value», IT «Kill price dichiarato, diverso dal ribassista». Il dettaglio del gate resta inglese come per ogni gate.

Nessuna chiamata AI in più: i gate sono codice. Una riprova della terza richiesta li ricalcola dallo stesso JSON cieco e dà lo stesso blocco.

### 4.4 Le superfici

| Superficie | Cambia così |
|---|---|
| `components/analyses-list.tsx` (card `TickerGroup`) | via `consensusT` (riga 350), il segno del consenso sul righello (righe 411-412), la colonna del consenso della tabella (righe 600-605), le frasi «(consensus)» (righe 541-544, restano `belowBuyTargetPhrase`/`aboveBuyTargetPhrase`). Sotto la `ComparisonTable`, quando `read.lensRange` c'è, una riga in testo muted con l'intervallo. I commenti alle righe 7, 63, 348, 360, 820, 993 si riscrivono |
| `components/analyses-list.tsx` (evoluzione) | la riga del consenso (righe 274-277) e la prop `consensusLabel` (righe 252-258, 623) spariscono |
| `components/watchlist-client.tsx` | via `meanTriple` e `consensusIntrinsic` (righe 26, 229-235), il segno sul righello (righe 275-276), `consensusBT` e la colonna della tabella (righe 292, 479-485), le frasi «(consensus)» (righe 429-432); la stessa riga dell'intervallo sotto la tabella. I commenti alle righe 11, 178, 709 si riscrivono |
| `components/report/valuation-ruler.tsx` | il righello perde il rombo e tiene i segni delle lenti; `ComparisonTable` perde la colonna del consenso. I commenti alle righe 4, 18, 54, 124, 206 si riscrivono |
| `components/report/report-shell.tsx`, `components/analysis-detail-body.tsx` | `verdictLabels` (09a) guadagna `lensRange: string \| null`, già formattato da chi lo passa; `ReportShell` lo mostra in testo muted dopo i badge del verdetto e dell'affidabilità. `below`/`above` vengono sempre da `belowBuyTargetPhrase`/`aboveBuyTargetPhrase`. La pagina dell'analisi non ha né righello né tabella di confronto: l'intervallo sta qui, e la ragione `lens_outside` nella card della 09d2 |
| `components/hub-client.tsx` | nessuna modifica (T-112) |
| `components/portfolio-list.tsx` | nessuna modifica al codice: il segnale d'uscita passa da `getExitSignal`, che ora misura sul solo report |
| `lib/watchlist-analysis.ts`, `lib/email.ts` (D-205) | via la riga «Consenso» della tabella (righe 228-229, 269) e ogni «(consenso)»/«(analisi)»: `priceVsTargetCell` scrive «N% sotto\|sopra il buy target» (riga 167), l'avviso «⚠ Il prezzo è sotto il buy target —» (riga 221), la riga finale «Buy target (base −N%):» (riga 276). Sotto la tabella, quando `item.lensRange` c'è, una riga di testo in grigio: «Lenti 95,0–120 (3): seconde opinioni, fuori dal prezzo d'acquisto»; con una lente «Lente 120 (1): seconda opinione, fuori dal prezzo d'acquisto». Le righe delle singole lenti nella tabella restano. I commenti alle righe 22-24, 154, 171, 192, 320 si riscrivono |
| `lib/stocks/ticker-summary.ts` | `formatTickerSummaryForPrompt`: `consensus base N (k lenses)` (riga 187) diventa `lenses 95.0–120 (3)` con `formatEstimateRange(low, high, "en")`, e `lens 120 (1)` con una lente; `verdict BUY (analysis)` perde la parentesi |
| `lib/ai/advisor-prompts.ts` | riga 98: «measured on the consensus of the analyst lenses when any ran, else on the analysis alone» diventa «measured on the analysis's own valuation. "lenses low–high (n)" is the range of the analyst lenses' intrinsic base values: second opinions shown beside the number, never part of the verdict»; riga 44: «consensus figures» diventa «lens ranges»; il commento alla riga 30 si riscrive |
| Commenti | `app/api/ai/deep-value/verify/route.ts:16-17`, `components/analyst-panel.tsx:11`, `prisma/schema.prisma:61-88`, `types/analysis.ts:7`: dove dicono che le lenti entrano in un consenso |

**Chiavi i18n** (T-118: i segnaposto si sostituiscono nel componente con `.replace`; `low`, `high` e `value` con `formatEstimate`):

| Chiave | EN | IT |
|---|---|---|
| `lensRangeLabel` | `lenses {low}–{high} · {count}` | `lenti {low}–{high} · {count}` |
| `lensRangeSingle` | `lens {value} · 1` | `lente {value} · 1` |
| `analystPanelDesc` (riscritta) | `Run up to three independent second opinions on this analysis. Each reads the report through a different lens and commits to its own numbers before reading it. They are shown beside the valuation; none enters the verdict.` | `Lancia fino a tre pareri indipendenti su questa analisi. Ciascuno legge il report con una lente diversa e si impegna sui propri numeri prima di leggerlo. Stanno accanto alla valutazione; nessuno entra nel verdetto.` |
| `watchlistRulerHint` (riscritta) | la frase di oggi senza «and the consensus diamond» | la frase di oggi senza il rombo del consenso |

Nessuna DDL.

## 5. Vincoli e trappole

- **Position-blind** (regola 9): `FIXED INPUTS` per le lenti è lo stesso blocco della valutazione: fatti di mercato. Nessun prezzo di carico, nessuna stima precedente, e **mai i campioni o la base della valutazione** nella fase cieca: la lente non deve vedere il numero che critica prima di impegnarsi.
- **Una valuta sola**: l'intervallo delle lenti è nella valuta dell'analisi; nessun confronto fra lenti di analisi diverse.
- **Golden** (regola 8): si rigenerano (3) ×3, (4) e (6); (5) resta (il messaggio della seconda fase non cambia qui). Il caso (4) passa `facts`: lo stesso `UpdateFacts` inventato del caso (1) della 09b (tasso 3,50, beta 0,90 `company`, debito netto 400, azioni 100). Il caso (6) passa l'`ownGatesText` dell'esempio di § 4.2 (e). Il diff atteso: la riga `costOfCapital` nei due JSON, il blocco del costo del capitale, il controllo 6, la fase 3, il messaggio finale, i quattro punti del prezzo di soglia nello Scettico, `FIXED INPUTS` nel messaggio cieco.
- **I 240 s** (regola 16): la lente scrive nove numeri in più per JSON; i gate sono calcolati dal codice prima della terza richiesta e aggiungono al messaggio poche righe. Durate attese su Opus 5.5 `high`: prima e seconda richiesta come nel giro (`doc/guide/valutazione.md § 2.9`, ognuna sotto 240 s), più pochi secondi; terza sotto 60 s. **Leve dichiarate**: `LENS_MAX_SEARCHES` da 5 a 4 se la prima o la seconda richiesta passa i 240 s; `LENS_PHASE_EFFORT_CEILING.final` a `medium` se li passa la terza. Su DeepSeek le durate restano stime.
- **Il modello dichiara, il codice verifica**: i gate di una lente sono quelli di `checkValuationBridges` sul suo JSON, 19 codici e 20 per lo Scettico con `kill_price` (`sections_present` non vale per le lenti). Una lente non può dichiarare «riparato»: lo dice il gate ricalcolato sul JSON finale, e la card finale mostra quello.
- **`revisions`**: il sanificatore accetta solo scenari `bull`/`base`/`bear` con `from` e `to` numerici e un motivo testuale. Il motivo «gate: <code>» è testo e passa; nessuna modifica al parser, un test lo fissa.
- **Analisi vecchie con lenti**: il verdetto cambia (dal consenso al solo report), e con lui il segnale d'uscita del portafoglio. È voluto (D-180) e la produzione non ha dati reali (D-98).
- **Affidabilità**: `lens_outside` (09d2) non cambia il calcolo; cambia che la lente non sposta più il numero che la misura. `signal` si misura sulla base del report.
- **Skill `/deep-value`**: genera analisi con le lenti e col consenso nel testo: da riallineare (D-76).

## 6. Test

Cifre inventate e tonde.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit lettura | analisi con report 100 e lenti 80, 120, 140 (intrinseci): base 100, `source: "analysis"`, `lensRange` 80–140 · 3 | base dalla media (110) |
| Unit lettura | prezzo 105 con report 100 e lenti alte: verdetto `over` (col consenso a 110 era `watch`) | `consensusTriple` rimesso |
| Unit | `lensRange` risale all'intrinseco col margine dell'analisi; nessuna lente → `null`; una lente → `low === high`, `count: 1` | risalita tolta |
| Unit gate | prezzo di soglia 64,64 con ribassista 64,0 (1,0 %) → rosso; 64,7 (1,09 %) → verde; 50 con ribassista 64 → verde; senza ribassista → come oggi | `<` al posto di `<=`; tolleranza 0,02 |
| Unit gate | lente con intrinseco ribassista 64 e `fairValue` 44,8 su un'analisi a margine 30, prezzo di soglia 64 → rosso (il confronto è con 64, non con 44,8) | ribassista letto da `fairValue` |
| Unit gate | `isLens: true`, metodo DCF senza `dcf`, `contract` 2 e fatti presenti → `dcf_recompute` e `lever_basis` `unavailable`; senza `isLens` → `fail` | `isLens` ignorato |
| Unit formato | gate: `horizon_consistent` e `cost_of_capital` falliti, cinque dell'elenco verdi, due non calcolabili, più `bear_breaks_price` e `multiple_vs_market` falliti → il blocco atteso riga per riga, senza i due gate di mercato e con «5 checks passed, 2 could not be computed.»; nessun fallito dell'elenco → «No check failed…» | filtro `LENS_REPAIRABLE_GATES` tolto |
| Rotta lenti | terza richiesta: il messaggio contiene il blocco coi gate del JSON cieco salvato e un solo `kill_price`; lente degradata (senza cieco) → nessun blocco; `phase1Quote` nullo → prezzo dell'analisi; nessun prezzo → nessun blocco | gate calcolati sul report |
| Rotta lenti | prima richiesta: il messaggio contiene `FIXED INPUTS` anche con fatti nulli e **non** contiene la base né i campioni della valutazione; i JSON salvati della lente hanno `contract` | `resultJson` passato al prompt cieco |
| Contratto prompt | il JSON della lente ha `"costOfCapital"` e non `"leverBasis"` né `"dcf"`, ed è un JSON valido per i tre angoli; la `valuationFraming` dello Scettico contiene «not your bear-case value restated»; nessun prompt dello Scettico contiene «below which» | — |
| Sanificatore | `revisions` con motivo «gate: horizon_consistent» tenuta | — |
| Pannello | `analyst-panel.test.tsx`: la card cieca e la finale mostrano `cost_of_capital` e `fixed_inputs`, non `lever_basis` né `dcf_recompute`; con `updateFacts` e beta dichiarato diverso → `fixed_inputs` fallito | `updateFacts` non passato |
| Evoluzione | `evolution.test.ts`: due analisi con lenti → nessuna voce `consensus`; i casi delle righe 61-102 riscritti | — |
| Riepilogo | `ticker-summary.test.ts` (righe 44-71 riscritte), `advisor-prompts.test.ts` (righe 61-62): `lenses 80.0–140 (3)`, `lens 120 (1)`, `verdict WATCH` senza parentesi, nessun `consensus`; il prompt contiene «never part of the verdict» | — |
| Digest | `email-digest-currency.test.ts`, `email-digest-link.test.ts` (fixture senza `consensus*`, con `lensRange`): la riga «Lenti 80,0–140 (3): seconde opinioni, fuori dal prezzo d'acquisto»; nessun «consenso» nell'HTML | — |
| Esistenti | `consensus.test.ts` (restano `presentAnalysts`, `analystTriple`; nuovi `lensBases`, `lensRange`), `latest-analysis.test.ts:82` (il caso «should use the consensus» diventa «ignores the lenses»), `analyses-list-positions.test.tsx:111` | — |
| Componenti | righello senza rombo; tabella senza colonna del consenso; watchlist e `/analyses` con «lenti …»; la pagina dell'analisi con l'intervallo accanto al verdetto; hub senza | — |
| Golden | (3) ×3, (4), (6) rigenerati, diff letto | — |
| e2e | `e2e/pages.spec.ts`: l'analisi `e2e_an_panel` (ORNT) mostra lo stesso intervallo su pagina, `/analyses` e watchlist, e il verdetto sul solo report; la riga 94 non attende più «Consensus»; i commenti alle righe 37 e 527 riscritti | una superficie che legge ancora la media |
| e2e | portafoglio: con lo stub di ORNT a 150 USD nessun segnale d'uscita (l'intrinseco del report è 180); con `page.route("**/api/quote/ORNT")` a 180 USD esattamente uno | `getExitSignal` sulla media (scatterebbe a 150) |

**Seed dopo la 09e** (`scripts/seed-e2e.ts`): nessun dato nuovo. Cambiano le attese su `e2e_an_panel`: base del verdetto 135 (prezzo d'acquisto) e 180 (intrinseco) al posto di 112,5 e 150; l'intervallo atteso è il minimo e il massimo delle tre colonne `*FairValueBase` del seed risalite a margine 25. Il commento alla riga 126 si riscrive. **Schermate**: cambiano `analyses`, `watchlist`, `analysis-panel` (e `-print`); si rigenerano con `npx playwright test e2e/visual.spec.ts --project=visual-desktop --project=visual-phone -g "analyses|watchlist|analysis-panel" --update-snapshots`, e il diff delle immagini si guarda prima di tenerle.

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; schermate rigenerate prima del cambio | verde |
| B | seed: l'analisi con tre lenti (ORNT) e una senza (FNCT.MI) | lette dal DB |
| C | script Playwright (headed): il verdetto di ORNT è quello del solo report su ogni superficie; l'intervallo è lo stesso su `/analyses`, watchlist e pagina; nessun «Consensus» né «Consenso» nel testo delle pagine (cercato in EN e IT) | come dichiarato |
| D | sotto la UI, col server finto della 09c (un server locale usa-e-getta su `ANTHROPIC_BASE_URL`, nello scratchpad, che risponde con SSE fissi e registra i corpi ricevuti; nessuna chiamata vera): una lente intera. La prima richiesta registrata contiene `FIXED INPUTS`; la terza contiene il blocco dei gate; con un JSON cieco che dichiara anni diversi fra scenari contiene `FAIL horizon_consistent` e non contiene `bear_breaks_price` | come dichiarato |
| E | la lente sull'analisi di un altro utente → 404, riga invariata | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: la card di `/analyses` di RACE.MI col righello senza rombo e l'intervallo; la pagina dell'analisi con l'intervallo accanto al verdetto; il pannello di una lente coi suoi gate; il digest in anteprima (script `tsx` che stampa `renderWatchlistDigestHtml`, il cron non si lancia); phone | — |
| G | ripristino; il server finto cancellato | — |

**La run di confronto (regola 17).** Su CE.MI e RACE.MI, con `scripts/comparison-run.ts` (09b): `import` del dataset di `<TICKER>-run1.json`, `run <ticker> <datasetId> --lenses` (un'analisi nuova con cinque campioni, poi il pannello), `export <analysisId> <TICKER>-09e-1.json`; poi il comando nuovo `lenses <analysisId>`, che rilancia le tre lenti sulla stessa analisi (la seconda volta sovrascrive le colonne), e `export … <TICKER>-09e-2.json`. Ticker e OK dell'owner prima di ogni analisi e di ogni pannello. Costo stimato: due analisi a 2,0–2,8 $ più quattro pannelli a 2,07–3,14 $ = **12,3–18,2 $** a listino. Le cifre misurate vanno in `misure-09e.md` nella cartella del giro (T-101).

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Base del verdetto contro la base della valutazione | il consenso: fino a +38,7 % (RACE.MI) | zero, per costruzione: si controlla che ogni superficie lo rispetti |
| Prezzo di soglia dello Scettico uguale al suo ribassista | 3 su 5 | 0 su 4 |
| Gate dell'elenco rossi sul JSON cieco di una lente | rilevato, mai riparato (R-15) | contati per lente; ognuno è verde ricalcolato sul JSON finale (T-113). Uno rimasto rosso è un rilievo |
| Premio di mercato nelle lenti | non dichiarato | 5,5 in 12 risultati su 12; `cost_of_capital` calcolato in 12 su 12 |
| Lenti dentro l'intervallo dei cinque campioni della **stessa** analisi | 11 su 15 sull'intervallo delle cinque run | almeno 9 su 12: con tasso e beta fissi ci si aspetta almeno la stessa quota |
| Distanza fra le due ripetizioni della stessa lente (base) | non misurata: una lente era un campione di uno (R-27) | misura nuova, per lente. Attesa: entro la dispersione dei cinque campioni della stessa analisi. Una lente che si muove di più lo si scrive: dice quanto vale il suo numero |

Una cifra che non si muove come dichiarato è un rilievo da scrivere in `misure-09e.md` e nella frase d'esito dell'indice, non una run da rifare.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile. Il costo di una lente non cambia in modo misurabile. Dopo il merge un'analisi con le lenti mostra il verdetto del solo report: l'owner lo sa (D-180).

## 9. Documentazione

Misure d'inizio: quelle lasciate dalla 09d2; si rimisurano a inizio sessione.

- `doc/guide/valutazione.md`: § 3 (il pannello: le lenti fuori dal numero, i fatti fissi, i gate di conto sui propri numeri, il prezzo di soglia), § 2.7 (via il consenso dal verdetto; l'intervallo delle lenti). Saldo ≤ +4: il testo sul consenso esce.
- `doc/guide/dataset.md § 5.1`: `kill_price` esteso; l'elenco dei gate che una lente ripara (saldo ≤ +2).
- `doc/guide/analisi-salvate.md`, `doc/guide/monitor.md`, `doc/guide/advisor.md`, `doc/guide/portafoglio.md`: l'intervallo al posto del consenso; il segnale d'uscita sul solo report (saldo 0 ciascuna).
- `AGENTS.md`: `§ AI Integration`: «le lenti non entrano nel numero»; `§ Directory Structure`, riga `report/`: `consensus.ts` = `lensRange`, `presentAnalysts`, `ANALYST_COLUMNS`. Saldo zero.
- `CLAUDE.md`, per sezione: «Last Updated» sostituita (≤ 1.100 caratteri, saldo ≈ 0); «Current Features», riga Analyst panel: invariata (0); «Not yet present»: la riga della 05e riscritta, «The web update's qualitative notes do not reach the lenses (its fixed facts do, spec 09e); reopened only by a measure (spec 05e, 2026-11-22)» (≈ +40); +1 riga, «A lens declares neither `leverBasis` nor `dcf`: its `lever_basis` and `dcf_recompute` gates are not computed (spec 09e)» (≈ +125). Saldo atteso ≈ +165.
- `README.md`: le righe sul consenso e su «Δ Analysis / Consensus».
- Indice: stato, C-32 «in codice dal …», T-16 e C-2 segnate come ribaltate, C-12, C-28 e C-29 aggiornati; la frase con l'esito della run di confronto (le cifre restano in `misure-09e.md`).

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Quanto costa il pannello rispetto a ciò che aggiunge (27 fatti nuovi su 135 punti) | richiesta alla pianificazione (revisione § 6) |
| Le note qualitative della nota web alle lenti | `CLAUDE.md § Not yet present` (05e): si riapre con una misura |
| Più campioni per lente | nessuno: la misura di questa run (la distanza fra le due ripetizioni) è il dato da cui ripartire |
| Le lenti che dichiarano `leverBasis` e `dcf` | `CLAUDE.md § Not yet present`: i loro due gate non si calcolano |
| Il blocco del profilo e la regola del metodo alle lenti su un profilo finanziario | 09g (D-199) |
| L'intervallo delle lenti sull'hub | nessuno (T-112) |
| L'intervallo delle lenti sulla pagina del titolo; togliere il campo `source` | 07b |
| Il riallineamento della skill `/deep-value` | D-76 |

## 11. Prompt per implementarla

> Modello: Claude Opus 5.5, effort `medium` (contratto condiviso C-32, prompt delle lenti, sei superfici; ogni criterio è chiuso da un test o dalla run di confronto). Taglia: L (circa 22 file di codice e 15 di test toccati). Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09e-lenti-fuori-dal-numero.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-98, D-180,
  D-184, D-186, D-193, D-205, T-92, T-94, T-100, T-101, T-112, T-113, T-114, T-118, T-134,
  T-135, T-136, C-2, C-12, C-28, C-29, C-30, C-31, C-32 e le regole 1, 8, 9, 16 e 17 di § 7;
  del documento doc/evoluzioni/09-revisione-del-modello.md il paragrafo 2.6; nella cartella
  del giro, misure-09c.md, misure-09d1.md e misure-09d2.md
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 2.7, § 2.9,
  § 3), doc/guide/dataset.md (§ 5.1), doc/guide/analisi-salvate.md, doc/guide/monitor.md,
  doc/guide/advisor.md, doc/guide/portafoglio.md, doc/guide/collaudo.md (§ 6)
- Tocca la UI (righello, tabella di confronto, liste, card delle lenti): leggi DESIGN.md e
  PRODUCT.md prima di disegnare
- Leggi COMMENTS.md e DEVELOPMENT_GUIDELINES.md: il codice che scrivi li segue

Prima di tutto: lancia `node ~/.claude/processi-collaudo.mjs` (conta gli script di collaudo e i servizi
che questo repo usa — il server Next — ancora accesi; la seconda riga dell'output
dice quali servizi ha cercato). Se trova qualcosa non è di
questa sessione, che è appena iniziata: quelli «di un'altra sessione aperta» non si toccano; quelli
«di nessuna sessione nota» me li nomini (cosa, da quanto) e li chiudi con `--chiudi --anche-ignote`
solo dopo il mio sì. Dimmelo in una riga: «processi: nessuno» oppure l'elenco.

Se il repo ha un lockfile: lancia l'audit del gestore di pacchetti e confrontalo con
doc/guide/dipendenze.md (regola 8 di WORKFLOW.md). Rispondimi in una riga: invariate dal
<data>, oppure gli avvisi nuovi; quelli nuovi li registriamo nella guida con una decisione,
non si aggiorna nulla in questa sessione. Se la guida manca, creala.

Prima della prima modifica: controlla il branch attivo (git branch --show-current) e crea
il branch di sessione da lì (feature/lenses-beside-the-number da develop). Mai modificare un
file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): readValuation e verdictLabels (09a),
COST_OF_CAPITAL_BLOCK, declaredLeversJson, formatUpdateFactsForPrompt, parseUpdateFacts,
readSavedResult, VALUATION_CONTRACT e scripts/comparison-run.ts (09b), run.samples (09c),
applyMarginOfSafety e hasDeclaredIntrinsic (09d1), computeReliability, formatEstimateRange
e ReliabilityBadge (09d2), consensusTriple, meanTriple, baseTriple, presentAnalysts,
checkKillPrice, buildGates, formatGatesForPrompt, buildAnalystFinalUserPrompt,
buildAnalystBlindUserPrompt, ANGLE_CONFIG, killPriceLine, readLensRow, LensRow,
parseBlindJson, storedBlind, LENS_UNDECLARED_GATES, FINAL_CARD_GATES, DigestItem,
formatTickerSummaryForPrompt, getExitSignal.

Ordine: (1) baseline e schermate; (2) lensBases, lensRange, readValuation e la rimozione
del consenso, coi test e le mutazioni, una alla volta; (3) checkKillPrice dentro buildGates,
opts.isLens, LENS_REPAIRABLE_GATES e formatLensGatesForPrompt; (4) prompt delle lenti e
golden (3), (4) e (6): il diff lo leggi a mano e me lo riassumi; (5) la rotta delle lenti
(fatti nella prima richiesta, contract nei JSON salvati, gate nella terza) e il pannello;
(6) le superfici di § 4.4, il digest, la riga e il prompt dell'Advisor; (7) seed, e2e e
schermate; (8) collaudo § 7 una fase per messaggio; per la run di confronto mi chiedi
ticker e OK prima di ogni analisi e di ogni pannello, usi scripts/comparison-run.ts, e gli
export e le cifre restano nella cartella del giro, mai nel repo; (9) npm run ci:local;
(10) documenti di § 9 misurati (valutazione.md sotto 400 righe, CLAUDE.md per sezione);
(11) SESSION_NOTES nelle destinazioni, riassunto del diff e delle cifre contro le attese,
poi il mio OK per il commit
"feat: lenses beside the number, with gates on their own figures".
Mai la produzione.
```
