# 09e — Le lenti come seconde opinioni: fuori dal numero, coi gate sui propri numeri

> **Stato**: scritta il 2026-11-29 dalla revisione del modello ([09-revisione-del-modello.md](09-revisione-del-modello.md) § 2.6, proposta 5); lettura adversariale da fare (prossima sessione).
> **Branch**: `feature/lenses-beside-the-number` da `develop`. **Dipende da**: 09a (C-28), 09d (le lenti dichiarano l'intrinseco; l'affidabilità col segnale `lens_outside`), 09b (`costOfCapital`, i fatti della nota web), 09c (i campioni). **La leggono**: 07b, 08b.
> **Indice**: [00-INDICE.md](00-INDICE.md) — decisioni D-98, D-180, D-184, D-186; scelte T-16 e C-2 (ribaltate), T-92, T-94; contratto C-32; regole § 7: 8, 9, 16, 17.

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

- Il verdetto preferisce il consenso quando una lente ha girato: `verdictBasis` (dalla 09a dentro `readValuation`: `storedBuyBase = consensus ? consensus.base : a.fairValueBase`), e il consenso è una media semplice (`meanTriple`, `lib/report/consensus.ts`). Con dieci lenti su quindici su un altro metodo, è una media di metodi diversi.
- I gate che la lente riceve sono quelli **del report**: «it was computed in code from the report's own declared numbers» (controllo strutturale 6, `deep-value-prompts.ts:632`; `formatGatesForPrompt` in `lib/grounding/prompt-format.ts:385`). Sui propri numeri della prima fase la lente non riceve nulla: un suo conto sbagliato arriva fino al numero finale.
- `checkKillPrice(killPrice, killPriceNote)` (`lib/grounding/postcheck.ts:613`) controlla solo che un numero ci sia.
- Le lenti cercano da sé tasso e beta nella fase cieca: due lenti sullo stesso titolo possono partire da due costi del capitale diversi, e la differenza si legge come disaccordo sulla tesi.

Le lenti si muovono poco dopo aver letto il report (R-14): è l'effetto voluto della regola contro l'ancoraggio, e non si tocca.

## 2. Obiettivo e criteri di accettazione

Il verdetto si misura sulla valutazione mediana e basta. Le lenti restano come critica e come intervallo mostrato accanto; ricevono i fatti fissi del costo del capitale e, nella terza richiesta, i gate calcolati sui loro numeri.

| # | Criterio | Prova che lo chiude |
|---|---|---|
| 1 | `readValuation`: `source` sempre `"analysis"`, base e terna della valutazione, per ogni riga; `lensRange` da `lib/report/consensus.ts` | `valuation-read.test.ts` |
| 2 | `consensusTriple`, `consensusIntrinsicBase`, `meanTriple` non esistono più; nessuna superficie mostra un consenso | grep; test dei componenti |
| 3 | Ogni superficie mostra l'intervallo delle lenti («lenti 95–120 · 3») accanto al numero: `/analyses`, watchlist, hub, pagina dell'analisi, digest, riga dell'Advisor | test per superficie; e2e |
| 4 | Il JSON delle lenti dichiara `costOfCapital`; il loro messaggio porta `FIXED INPUTS`; i gate `cost_of_capital` e `fixed_inputs` si calcolano sulle lenti | `deep-value-prompts-contract.test.ts`; golden (3)–(6) rigenerati; test della rotta |
| 5 | La terza richiesta della lente porta i gate falliti sui suoi numeri della prima; `revisions` ammette il motivo «gate» | test della rotta col client finto |
| 6 | `kill_price` è rosso quando il prezzo di soglia coincide col ribassista intrinseco della lente entro l'1 % | `grounding-postcheck.test.ts` |
| 7 | L'evoluzione fra due analisi non ha più la voce del consenso | `evolution.test.ts` |
| 8 | **Run di confronto** (§ 7): il pannello ripetuto due volte su CE.MI e RACE.MI | export nella cartella del giro |

## 3. Decisioni

Già prese: D-180 (ribalta T-16 e C-2), D-98 (la produzione non ha dati reali fino a fine serie: nessuna lettura di riserva per le righe vecchie), T-92, T-94. Scelte di questa spec, da riportare in § 4 dell'indice al ritiro:

- **La regola vale per ogni riga**, vecchia e nuova: un'analisi salvata col consenso mostra ora il verdetto sul solo report. Nessun ramo «com'era prima».
- **Le lenti ricevono `FIXED INPUTS`** (tasso, beta, premio, debito netto e azioni più recenti): sono fatti di mercato e di bilancio, non le conclusioni del report; la fase resta cieca. Le note qualitative della nota web continuano a non arrivare alle lenti (`CLAUDE.md § Not yet present`, spec 05e).
- **Il prezzo di soglia** non è il ribassista riscritto: è il prezzo a cui la tesi **base** è smentita, con la condizione osservabile che lo dice.
- **L'ordine fra le lenti non si impone**: l'Ottimista sotto lo Scettico (R-16) è un'informazione. Si mostra un intervallo, non una scala.
- Un risultato di lente salvato fra la 09b e questa spec non ha `costOfCapital` e legge «non dichiarato» in rosso: esiste solo nei DB di collaudo (D-98).

## 4. La soluzione

### 4.1 Lettura (`lib/report/valuation-read.ts`, `lib/report/consensus.ts`)

```ts
// lib/report/consensus.ts — what is left: the lens columns and their range.
/** The lenses' intrinsic bases as a range; null when no lens ran. The lenses are second
 *  opinions shown beside the number: they never enter it (D-180). */
export function lensRange(a: SavedAnalysis): { low: number; high: number; count: number } | null {
  const mos = (a.mosPercent ?? 0) / 100;
  const bases = presentAnalysts(a).map(({ triple }) => grossUpToIntrinsic(triple.base, mos));
  return bases.length ? { low: Math.min(...bases), high: Math.max(...bases), count: bases.length } : null;
}
```

In `readValuation`: `const storedBuyBase = a.fairValueBase!`; `source: "analysis"`; `lensRange: lensRange(a)`. Il tipo tiene `source` (un solo valore) finché la 07b non lo legge; poi si toglie.

Spariscono: `consensusTriple`, `consensusIntrinsicBase`, `meanTriple`, `baseTriple` se resta senza chiamanti; `Evolution.consensus` e il suo calcolo (`lib/report/evolution.ts:59`); `TickerSummary.consensus` (diventa `lensRange`); il rombo del consenso sul righello e la riga «consenso» della tabella di confronto (`components/report/valuation-ruler.tsx`); il consenso ricalcolato in linea nella watchlist e nel digest (`components/watchlist-client.tsx`, `lib/watchlist-analysis.ts:113-117`, `lib/email.ts`). `ANALYST_COLUMNS`, `analystTriple`, `presentAnalysts` restano.

### 4.2 I prompt, per intero dove cambiano (`lib/ai/deep-value-prompts.ts`)

**(a) Lente, JSON delle due fasi** (prima e terza): dopo `${assumptionsCrossCheckJson()}` e prima di `${killPriceLine}` entra la riga `costOfCapital` della 09b, identica (stringa `costOfCapitalJsonLine()` estratta da `declaredLeversJson()`); `leverBasis` e `dcf` restano solo alla valutazione.

**(b) Lente, prompt di sistema**: dopo `${DATASET_RULES_BLOCK}` entra `${COST_OF_CAPITAL_BLOCK}` della 09b, senza modifiche.

**(c) Controllo strutturale 6**, per intero:

````text
6. **Deterministic gates (when provided).** Two sections may reach you, both computed in code, never a judgment. "DETERMINISTIC GATES ON THE BASE REPORT" is about the report's own declared numbers: address every gate marked FAIL explicitly in your critique. "DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS" arrives with the last message and is about YOUR numbers: a FAIL there is an arithmetic or consistency defect of yours, and repairing it is an admissible reason to revise a number.
````

**(d) Fase 3 nella sezione delle tre fasi**, per intero:

````text
**PHASE 3 — a last message asks for your numbers.** Emit the FINAL JSON and nothing else — same shape as Phase 1, plus a mandatory "revisions" array (empty if you revised nothing). A revision is admissible for one of two reasons only: your Phase-2 critique argued it from a fact you did not have in Phase 1, or the last message lists a FAILED gate on your own Phase-1 numbers and the revision repairs it (write "gate: <code>" as its reason). No tool is available in this phase.
````

**(e) `buildAnalystFinalUserPrompt({ language, ownGatesText })`**, per intero:

````text
PHASE 3 — emit the FINAL JSON now, and nothing else: same shape as Phase 1, plus the mandatory "revisions" array. Every scenario your critique did not argue to move keeps its Phase-1 number unchanged, unless a failed gate below requires its repair; every revision cites the fact your critique gave for it, or "gate: <code>"; with no Phase-1 commitment, "revisions" is empty. Free-text fields in ${language}. No tool is available in this step.

${ownGatesText}
````

con `ownGatesText` = `formatLensGatesForPrompt(gates)`:

````text
--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS (computed in code — NOT a judgment) ---
FAIL horizon_consistent — bull 2027 · base 2026 · bear 2026
FAIL cost_of_capital — Ke 3.45 + 0.90 × 5.50 + 0.00 = 8.40 (declared 8.90) · WACC 8.40 (declared 8.90)
12 gates passed, 5 could not be computed.
--- END GATES ---
````

Senza gate falliti il blocco dice «No gate failed on your Phase-1 numbers.» e le due righe dei conteggi. Senza impegno della prima fase (una lente degradata) il blocco non c'è.

**(f) Scettico, prezzo di soglia.** Nella `valuationFraming` dello Scettico la frase «Construct a kill price: the specific price below which the thesis is dead, and the conditions that get there.» diventa:

````text
Construct a kill price: the market price at which the BASE thesis is disproved, and the observable condition that would take the stock there (a figure in the next results, a covenant, a lost contract, a regulatory decision). It is not your bear-case value restated: your bear case is what the company is worth if things go wrong; the kill price is where you stop believing the base case.
````

e la riga del JSON del prezzo di soglia aggiunge: «— not equal to your bear intrinsicValue».

**(g) Messaggio della fase cieca** (`buildAnalystBlindUserPrompt`): riceve `facts` e aggiunge, dopo la riga del prezzo, `formatUpdateFactsForPrompt(facts, EQUITY_RISK_PREMIUM_PP)`. Con `facts` nulli (un'analisi senza blocco dei fatti) la sezione non c'è e il `COST_OF_CAPITAL_BLOCK` dice già che cosa fare quando un valore manca.

Le persone e le altre `valuationFraming` non cambiano. La regola contro l'ancoraggio della seconda fase non cambia.

### 4.3 I gate (`lib/grounding/postcheck.ts`, `lib/grounding/prompt-format.ts`)

```ts
const KILL_PRICE_IS_BEAR_TOLERANCE = 0.01;

export function checkKillPrice(killPrice: number | null | undefined, killPriceNote?: string | null, bearIntrinsic?: number | null): Gate {
  if (isFiniteNumber(killPrice)) {
    if (isFiniteNumber(bearIntrinsic) && bearIntrinsic > 0 && Math.abs(killPrice - bearIntrinsic) / bearIntrinsic <= KILL_PRICE_IS_BEAR_TOLERANCE) {
      return { code: "kill_price", status: "fail", detail: `${killPrice.toFixed(2)} is the bear value restated` };
    }
    return { code: "kill_price", status: "pass", detail: killPrice.toFixed(2) };
  }
  // …the note branch and "not declared", unchanged
}

/** The failed gates on a lens's own Phase-1 numbers, for its last request. Only failures
 *  are listed: a lens has ~700 words to spend and a pass asks nothing of it. */
export function formatLensGatesForPrompt(gates: Gate[]): string {
  const failed = gates.filter((g) => g.status === "fail");
  const passed = gates.filter((g) => g.status === "pass").length;
  const unavailable = gates.filter((g) => g.status === "unavailable").length;
  const body = failed.length
    ? failed.map((g) => `FAIL ${g.code} — ${g.detail}`).join("\n")
    : "No gate failed on your Phase-1 numbers.";
  return `--- DETERMINISTIC GATES ON YOUR OWN PHASE-1 NUMBERS (computed in code — NOT a judgment) ---\n${body}\n${passed} gates passed, ${unavailable} could not be computed.\n--- END GATES ---`;
}
```

`formatLensGatesForPrompt` sta accanto a `formatGatesForPrompt` in `lib/grounding/prompt-format.ts` (C-32 la dà in `postcheck.ts`: l'indice si corregge al ritiro, il posto giusto è quello del fratello).

Nella rotta delle lenti (`app/api/ai/deep-value/verify/route.ts`), terza richiesta: `checkValuationBridges(blind, mosPercent dell'analisi, prezzo, valuta, extract, parseUpdateFacts(updateNotesMd))` sul JSON cieco salvato (`*BlindJson`), più `checkKillPrice(blind.killPrice, blind.killPriceNote, ribassista intrinseco)` per lo Scettico; il testo va in `buildAnalystFinalUserPrompt`. Nessuna chiamata AI in più: è codice.

Chi mostra i gate di una lente (`AnalystPanel`, `ValuationChecksCard` in modalità lente) passa i fatti al sesto argomento e il ribassista a `checkKillPrice`.

### 4.4 Pagine

| Superficie | Cambia così |
|---|---|
| Pagina dell'analisi | il righello tiene i segni delle lenti e perde il rombo; la tabella di confronto perde la riga del consenso e guadagna, sotto, «intervallo delle lenti 95–120»; la card margine e affidabilità (09d) mostra la ragione «una lente fuori dall'intervallo delle valutazioni» quando c'è |
| `/analyses`, watchlist, hub | dove oggi c'è il consenso: «lenti 95–120 · 3» con `formatEstimate` |
| Digest | la colonna del consenso diventa l'intervallo |
| Advisor | `formatTickerSummaryForPrompt`: la parte `consensus x/y/z` diventa `lenses 95–120 (3)` |
| Pannello delle lenti | i gate di ogni lente con le righe nuove (`cost_of_capital`, `fixed_inputs`, `kill_price` esteso) |

Chiavi i18n EN/IT: «intervallo delle lenti», il dettaglio di `kill_price`; le chiavi del consenso si tolgono (il test `i18n-keys` tiene le due lingue allineate).

Nessuna DDL.

## 5. Vincoli e trappole

- **Position-blind** (regola 9): `FIXED INPUTS` per le lenti è lo stesso blocco della valutazione: fatti di mercato. Nessun prezzo di carico, nessuna stima precedente, e **mai i campioni o la base della valutazione** nella fase cieca: la lente non deve vedere il numero che critica prima di impegnarsi.
- **Una valuta sola**: l'intervallo delle lenti è nella valuta dell'analisi; nessun confronto fra lenti di analisi diverse.
- **Golden** (regola 8): si rigenerano (3)–(6); il diff atteso: la riga `costOfCapital` nei due JSON, il blocco del costo del capitale, il controllo 6, la fase 3, il messaggio finale, la frase del prezzo di soglia, `FIXED INPUTS` nel messaggio cieco.
- **I 240 s** (regola 16): la lente scrive nove numeri in più per JSON; i gate sono calcolati dal codice prima della terza richiesta e aggiungono al messaggio poche righe. Ogni richiesta di lente nel giro sta sotto i 240 s. **Leva dichiarata**: la terza richiesta non ha strumenti e scrive solo il JSON; se una prima richiesta passa i 240 s, il tetto delle ricerche della lente scende da 5 a 4.
- **Il modello dichiara, il codice verifica**: i gate sui numeri della lente sono gli stessi 21 della valutazione; una lente non può dichiarare «riparato» senza che il gate, ricalcolato sul JSON finale, lo dica: la pagina mostra i gate del JSON finale.
- **`revisions`**: il sanificatore oggi accetta solo scenari `bull`/`base`/`bear` e un motivo testuale: il motivo «gate: <code>» è testo e passa; nessuna modifica al parser, un test lo fissa.
- **Analisi vecchie con lenti**: il verdetto cambia (dal consenso al solo report). È voluto (D-180) e la produzione non ha dati reali (D-98); il seed e2e ha un'analisi con tre lenti: le sue attese si riscrivono.
- **Affidabilità**: `lens_outside` (09d) usa `lensRange`; qui non cambia il calcolo, cambia che la lente non sposta più il numero che la misura.
- **Schermate**: righello e tabella cambiano; `e2e:visual:update` prima, confronto a occhio dopo.
- **Skill `/deep-value`**: genera analisi con le lenti e col consenso nel testo: da riallineare (D-76).

## 6. Test

Cifre inventate.

| Livello | Test | Mutazione che lo deve far fallire |
|---|---|---|
| Unit lettura | analisi con report 100 e lenti 80, 120, 140 (intrinseci): base 100, `source: "analysis"`, `lensRange` 80–140 · 3 | base dalla media (110) |
| Unit lettura | prezzo 105 con report 100 e lenti alte: verdetto `over` (col consenso a 110 era `watch`) | `consensusTriple` rimesso |
| Unit | `lensRange` risale all'intrinseco col margine dell'analisi; nessuna lente → `null` | risalita tolta |
| Unit gate | prezzo di soglia 64,3 con ribassista 64,0 → rosso; 50 con ribassista 64 → verde; senza ribassista → come oggi | tolleranza a 0,5 |
| Unit formato | due gate falliti, dodici verdi, cinque non calcolabili → il blocco atteso riga per riga; nessun fallito → «No gate failed…» | elenco di tutti i gate |
| Rotta lenti | terza richiesta: il messaggio contiene il blocco coi gate del JSON cieco salvato; lente degradata (senza cieco) → nessun blocco | gate calcolati sul report |
| Rotta lenti | prima richiesta: il messaggio contiene `FIXED INPUTS` e **non** contiene la base né i campioni della valutazione | `resultJson` passato al prompt cieco |
| Contratto prompt | il JSON della lente ha `"costOfCapital"` e non `"leverBasis"` né `"dcf"`; la `valuationFraming` dello Scettico contiene «not your bear-case value restated» | — |
| Sanificatore | `revisions` con motivo «gate: horizon_consistent» tenuta | — |
| Evoluzione | due analisi con lenti: nessuna voce `consensus` | — |
| Riepilogo | `formatTickerSummaryForPrompt` scrive `lenses 80.0–140 (3)` e non `consensus` | — |
| Componenti | righello senza rombo; tabella senza riga del consenso e con l'intervallo; watchlist e `/analyses` con «lenti …» | — |
| Golden | (3)–(6) | — |
| e2e | l'analisi `e2e_an_panel` mostra lo stesso intervallo su pagina, `/analyses`, watchlist e hub, e il verdetto sul solo report | una superficie che legge ancora la media |

## 7. Collaudo guidato

DB isolato, mai la produzione.

| Fase | Che cosa | Esito atteso |
|---|---|---|
| A | baseline verde; schermate rigenerate | verde |
| B | seed: l'analisi con tre lenti e una senza | lette dal DB |
| C | script (headed): il verdetto dell'analisi con le lenti è quello del solo report su ogni superficie; l'intervallo è lo stesso ovunque; nessun «consenso» nella pagina (ricerca del testo in EN e IT) | come dichiarato |
| D | sotto la UI: col server finto, una lente intera: la terza richiesta ricevuta dal server finto contiene il blocco dei gate; con un JSON cieco manomesso (anni diversi fra scenari) contiene `FAIL horizon_consistent` | come dichiarato |
| E | la lente sull'analisi di un altro utente → 404, riga invariata | come dichiarato |
| **Run di confronto** | vedi sotto | vedi sotto |
| F | giro dell'owner: la pagina di RACE.MI col righello nuovo e l'intervallo; il pannello di una lente coi suoi gate; `/analyses`; il digest in anteprima; phone | — |
| G | ripristino | — |

**La run di confronto (regola 17).** Su CE.MI e RACE.MI: un'analisi nuova per ticker (dataset di `<TICKER>-run1.json`, cinque campioni), poi **il pannello delle tre lenti due volte** sulla stessa analisi, con l'export fra una volta e l'altra (la seconda sovrascrive le colonne). Ticker e OK dell'owner prima di ogni run. Costo stimato: due analisi a 2,0–2,8 $ più quattro pannelli a 2,07–3,14 $ = **12,3–18,2 $**. Export in `<TICKER>-09e-<n>.json`; gli script nella cartella del giro.

| Cifra | Nel giro | Atteso, dichiarato prima |
|---|---|---|
| Base del verdetto contro la base della valutazione | il consenso: fino a +38,7 % (RACE.MI) | zero, per costruzione: si controlla che ogni superficie lo rispetti |
| Prezzo di soglia dello Scettico uguale al suo ribassista | 3 su 5 | 0 su 4 |
| Gate rossi sui numeri finali di una lente che erano già rossi nella prima fase | rilevato, mai riparato (R-15) | ogni gate rosso della prima fase è riparato nel finale con una revisione «gate: …», oppure la lente dice perché no: contati |
| Premio di mercato nelle lenti | non dichiarato | 5,5 in 12 risultati su 12; `cost_of_capital` calcolato |
| Lenti dentro l'intervallo dei cinque campioni della **stessa** analisi | 11 su 15 sull'intervallo delle cinque run | contate; con tasso e beta fissi ci si aspetta almeno la stessa quota (9 su 12) |
| Distanza fra le due ripetizioni della stessa lente (base) | non misurata: una lente era un campione di uno (R-27) | misura nuova: annotata per lente e messa accanto alla dispersione dei cinque campioni. Se una lente si muove più della valutazione, lo si scrive: dice quanto vale il suo numero |

Una cifra che non si muove come dichiarato è un rilievo da scrivere, non una run da rifare.

## 8. Messa in esercizio

Nessuna migrazione, nessuna variabile. Il costo di una lente non cambia in modo misurabile. Dopo il merge un'analisi con le lenti mostra il verdetto del solo report: l'owner lo sa (D-180).

## 9. Documentazione

- `doc/guide/valutazione.md § 3` (il pannello: le lenti fuori dal numero, i fatti fissi, i gate sui propri numeri, il prezzo di soglia), § 2.7 (via il consenso dal verdetto), § 5.1 (`kill_price`). Saldo righe ≤ +4: il testo sul consenso esce.
- `doc/guide/analisi-salvate.md`, `doc/guide/monitor.md`, `doc/guide/advisor.md`: l'intervallo al posto del consenso.
- `AGENTS.md § AI Integration`: «le lenti non entrano nel numero»; saldo zero.
- `CLAUDE.md`: «Last Updated»; la riga «Analyst panel» della tabella delle funzioni; «Not yet present»: le note qualitative della nota web continuano a non arrivare alle lenti (la riga della 05e resta, corretta: i fatti fissi sì).
- `PRODUCT.md` dove parla di consenso.
- Indice: stato, T di § 3, C-32 «in codice dal …» col posto di `formatLensGatesForPrompt` corretto, T-16 e C-2 segnate come ribaltate; § 3.21 riceve le cifre della run.

## 10. Fuori ambito, dichiarato

| Che cosa | Erede |
|---|---|
| Quanto costa il pannello rispetto a ciò che aggiunge (27 fatti nuovi su 135 punti) | richiesta alla pianificazione (revisione § 6) |
| Le note qualitative della nota web alle lenti | `CLAUDE.md § Not yet present` (05e): si riapre con una misura |
| Più campioni per lente | nessuno finché la misura di questa run non dice che serve |
| Le lenti che dichiarano `leverBasis` e `dcf` | `CLAUDE.md § Not yet present`: i loro gate `lever_basis` e `dcf_recompute` restano «non calcolabile»; si riapre se la run di confronto mostra leve di lente non attribuibili |
| L'intervallo delle lenti sulla pagina del titolo | 07b |
| Il riallineamento della skill `/deep-value` | D-76 |

## 11. Prompt per implementarla

> Modello: Claude Opus 5.5, effort `medium` (contratto condiviso C-32, prompt delle lenti, sei superfici; ogni criterio è chiuso da un test o dalla run di confronto). Taglia: M. Una sessione, un branch, un commit.

```
Ciao, in questa sessione vorrei implementare la spec doc/evoluzioni/09e-lenti-fuori-dal-numero.md

Contesto, prima di toccare qualsiasi file (le regole del repo cambiano il modo di lavorare):
- Leggi WORKFLOW.md (regole di sessione e di collaudo; l'ultima sezione dice come si
  applicano in questo repo)
- Leggi AGENTS.md (pattern, convenzioni, gotcha)
- CLAUDE.md (l'indice: che cos'è e dove sta ogni cosa, lo stato corrente) è già nel
  contesto: usalo per trovare la guida giusta
- Leggi la spec INTERA e, nell'indice della serie doc/evoluzioni/00-INDICE.md, D-98, D-180,
  T-92, T-94, C-28, C-29, C-32 e le regole 8, 9, 16 e 17 di § 7; del documento
  doc/evoluzioni/09-revisione-del-modello.md il paragrafo 2.6
- Leggi PRIMA di scrivere codice le guide del dominio: doc/guide/valutazione.md (§ 2.7, § 3,
  § 5.1), doc/guide/analisi-salvate.md, doc/guide/monitor.md, doc/guide/advisor.md,
  doc/guide/collaudo.md (§ 6)
- Tocca la UI (righello, tabella di confronto, liste): leggi DESIGN.md e PRODUCT.md prima di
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
il branch di sessione da lì (feature/lenses-beside-the-number da develop). Mai modificare un
file sul branch di integrazione.

Crea SESSION_NOTES.md per tracciare il lavoro (non tracciato: a fine sessione si riversa
nei documenti e si cancella).

Ogni dubbio o scelta che spetta a me me la chiedi SUBITO con AskUserQuestion, una scelta
per domanda, a gruppi di quattro: mai un «da decidere» lasciato nel codice, nei documenti o
nel riassunto. Se serve un comando che solo io posso lanciare (produzione, un login
interattivo), dammelo una riga alla volta con l'esito atteso.

Grep di partenza (se uno manca, fermati e dimmelo): readValuation (09a), COST_OF_CAPITAL_BLOCK
e formatUpdateFactsForPrompt (09b), run.samples (09c), computeReliability e intrinsicValue (09d),
consensusTriple, meanTriple, presentAnalysts, checkKillPrice, formatGatesForPrompt,
buildAnalystFinalUserPrompt, buildAnalystBlindUserPrompt, ANGLE_CONFIG, saveLensResult.

Ordine: (1) baseline e schermate; (2) lensRange, readValuation e la rimozione del consenso,
coi test e le mutazioni, una alla volta; (3) checkKillPrice e formatLensGatesForPrompt;
(4) prompt delle lenti e golden (3)-(6): il diff lo leggi a mano e me lo riassumi; (5) la
rotta delle lenti (fatti nella prima richiesta, gate nella terza); (6) le pagine di § 4.4;
(7) seed ed e2e; (8) collaudo § 7 una fase per messaggio; per la run di confronto mi chiedi
ticker e OK prima di ogni analisi e di ogni pannello; gli script stanno nella cartella del
giro, mai nel repo; (9) npm run ci:local; (10) documenti di § 9 misurati (valutazione.md
sotto 400 righe); (11) SESSION_NOTES nelle destinazioni, riassunto del diff e delle cifre
contro le attese, poi il mio OK per il commit
"feat: lenses beside the number, with gates on their own figures".
Mai la produzione.
```
