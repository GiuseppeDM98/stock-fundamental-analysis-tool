# 12b — Le lenti: di default, con le note web, con le leve dichiarate

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 11 unita (su «non so valutarla» le lenti non partono), 12a unita (il golden del report è già rigenerato). **La usano**: 13a, 17.

## 1. Il problema oggi

1. **Le lenti partono solo a mano, una per pulsante, e solo dalla pagina salvata.** `components/analyst-panel.tsx:14-15`: «Each analyst is on-demand (its own button) — never auto-run». `AnalystPanel` è montato in un solo punto, `components/analysis-detail-body.tsx:264`; il pannello dal vivo (`components/deep-value-panel.tsx:141`, `:423`) dice «The analyst panel … runs on the SAVED-analysis detail page, not here». `useDeepValueRun` non espone un «finito» a cui agganciarsi (`components/use-deep-value-run.ts:303`). L'owner ha deciso che le tre partono di default (D-229).
2. **Una lente non legge le notizie uscite dopo il bilancio.** Riceve i quattro fatti fissi (`formatUpdateFactsForPrompt`, `lib/ai/deep-value-prompts.ts:1001`) e le note della ricerca del dataset, ma non la prosa dell'aggiornamento web che la valutazione ha letto (`--- WEB UPDATE ---`, :570-572): una critica fatta senza sapere dei risultati appena usciti.
3. **Una lente non dichiara le leve dei suoi numeri.** Nel suo JSON c'è `costOfCapital` e, solo sul profilo finanziario, `leverBasis` (`leversJson`, :832); mai `dcf`. `lensUndeclaredGates` (`lib/grounding/postcheck.ts:670`) toglie `dcf_recompute` sempre e `lever_basis` fuori dai finanziari; `checkDeclaredLevers` (:1013-1027) risponde `unavailable` («a lens declares no DCF flows», «a lens declares no basis for its multiple»). Nel giro del 2026-11-28, su un titolo valutato a DCF, tutte e sei le lenti l'hanno prezzato a EV/EBITDA e nessun controllo ha potuto dire da dove venisse quel multiplo.
4. **Il sanitizer è già pronto**: `sanitizeDeepValueResult` conserva `leverBasis` e `dcf` da qualunque blocco (`lib/report/parse-deep-value-json.ts:446-449`); manca solo che il prompt li chieda e che i controlli li leggano.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| A1 | Finita un'analisi dal vivo, le tre lenti partono da sole, in parallelo fra loro e in fila nelle loro fasi, senza un secondo clic | `__tests__/deep-value-panel.test.tsx`: dopo `done` partono tre richieste `blind`, una per angolo |
| A2 | La partenza nasce dal clic su «Generate», non da un effetto: aprire o rimontare una pagina su un'analisi già finita non lancia niente | stesso file: una riga `?resume=` già `done`, e un pannello rimontato su una riga `done`, danno zero richieste |
| A3 | Si può dire di no prima di partire; su un'analisi «non so valutarla» o senza valori non partono; senza le lenti la pagina dice che mancano e le fa lanciare tutte con un clic; partono col modello, l'effort e la lingua scelti per quella corsa | test del pannello e di `analyst-panel` |
| A4 | Una lente che fallisce non tocca l'analisi né le altre due | `__tests__/analyst-panel.test.tsx`: una `failed`, due `done` |
| A5 | Le lenti ricevono la prosa dell'aggiornamento web, la stessa che ha letto la valutazione, e niente della sua conclusione | `__tests__/verify-route.test.ts`: il messaggio cieco contiene il blocco; non contiene `valuationMemo` né un valore del risultato |
| A6 | Ogni lente dichiara `leverBasis` e, su un DCF, `dcf`; i controlli `lever_basis` e `dcf_recompute` sui suoi numeri sono calcolati | `__tests__/grounding-postcheck.test.ts`, `__tests__/verify-route.test.ts` |
| A7 | Una lente salvata prima legge «salvata prima di questo controllo», mai rosso | `__tests__/grounding-postcheck.test.ts` |
| A8 | Il prefisso fra la fase cieca e la riconciliazione resta identico (la cache della seconda legge la prima) | `__tests__/verify-route.test.ts`: «keeps the prefix identical» resta verde |

## 3. Decisioni

- **Dell'owner**: D-229 (tre lenti, di default; fuori dal numero come da D-180), D-230 (note web e leve dichiarate).
- **Adottata, ribaltabile**: T-222, **precisata qui**: le tre lenti partono in parallelo fra loro (ogni lente scrive le sue colonne: `prisma/schema.prisma`, «one flat column per lens … the panel can run all three lenses in parallel»), le fasi di ciascuna in fila.
- **Adottate qui**:
  - Una casella «anche le tre lenti», accesa di default, accanto a «Generate»: non è una preferenza salvata, vale per quella corsa.
  - Chi chiude la scheda prima della fine del report non ha le lenti (la catena è del client, come le fasi): la pagina salvata e la lista lo dicono e offrono «Lancia le tre lenti». Nessuna lente parte all'apertura di una pagina.
  - Il contratto del risultato passa da 4 a 5: le lenti salvate prima non hanno le leve e i loro due controlli leggono «salvata prima».
  - Le durate delle fasi cambiate qui si misurano nelle sei run di riscontro della 17 (regola 17 della serie due): il comando non misura durate.

## 4. La soluzione

### 4.1 La partenza di default

`components/use-deep-value-run.ts`: l'hook accetta `onDone?: (row: SavedAnalysis) => void`. `finish` (:173) ha tre chiamanti: la fine della catena (:224) e lo stream perso dopo che `report2` è stato scritto (:246) **la chiamano**; il 409 su una riga che un'altra scheda ha già finito (:208) **no** (due schede pagherebbero le stesse lenti). Si chiama solo con la riga riletta (`read` non nullo). Poiché `finish` gira in una continuazione asincrona, i suoi `setState` sono raggruppati e il pannello delle lenti non sarebbe ancora montato quando `onDone` parte: gli stati di `finish` si applicano dentro `flushSync` (`react-dom`) **prima** di chiamare `onDone`, così il `ref` del pannello esiste. Una riga `?resume=` già finita non passa da `finish`: la mostra il pannello e niente parte.

`components/deep-value-panel.tsx`:
- stato `withLenses` (default `true`) e la casella `t("deepValueWithLenses")` sotto il selettore del modello; il testo del costo `t("deepValueWithLensesCost")` («with the three lenses: about $4.3–5.5 and 7–11 minutes» / «con le tre lenti: circa 4,3–5,5 $ e 7–11 minuti»; senza: `t("deepValueAloneCost")`, «about $1.8–2.7 and 5–8 minutes» / «circa 1,8–2,7 $ e 5–8 minuti»). Le cifre sono le misure di `doc/guide/valutazione.md` § 2.9 (:209-213): la corsa a cinque valutazioni, il pannello, e le tre lenti in parallelo dalle durate delle loro fasi.
- a corsa finita (`view === "done"`), se il risultato ha la terna completa (`hasFullTriple`) e l'analisi non è «non so valutarla», monta `<AnalystPanel …>` sotto la scheda dei controlli, con un `ref`. Le prop: quelle di `analysis-detail-body.tsx:264-286`, lette da uno stato nuovo `lensRow` (parte dalla riga dell'hook; `onRow={setLensRow}`), con `currentPrice` = il prezzo della corsa e `priceSource="analysis"`; `groundingExtract` = l'estratto di `runInputs.dataset` o, quando è nullo (corsa riaperta con `?resume=` e finita con «Riprova»), quello letto con `fetchDataset(row.datasetId)` (`lib/dataset-client.ts`, finora senza chiamanti) prima di montare; `initialAiSettings` e `language` = modello, effort, thinking e lingua **della corsa**, congelati al clic. `ReportShell` e `MarginReliabilityCard` leggono `lensRow`: quando una lente finisce si aggiornano l'intervallo delle lenti e l'affidabilità, come sulla pagina salvata (cade il `lensRange: null` fisso di :423);
- `onDone` = `(row) => { if (withLenses) panelRef.current?.runAll(); }` (se il pannello non è montato per le due condizioni sopra, il `ref` è nullo e niente parte).

`components/analyst-panel.tsx`:
- nuove prop `initialAiSettings?: AiSettings` e `language?: string`: quando ci sono, lo stato delle impostazioni parte da lì e la lettura del default dell'utente al montaggio (:144-150) non le sovrascrive;
- lo stato e `run` vivono dentro `AnalystSlot` (:257-337, :400): ogni slot diventa `forwardRef` ed espone `runIfIdle(): boolean` (lancia `run("blind")` solo da `idle`), e avvisa il padre con `onStateChange(angle, kind)`; `AnalystPanel` tiene i tre `ref` e la mappa degli stati, diventa `forwardRef` ed espone `runAll(): void`, che chiama `runIfIdle()` dei tre;
- in testa al pannello, quando `hasDataset` e almeno uno slot è `idle`, il pulsante `t("analystRunAll")` con `{n}` = quanti ne lancerà («Run the lenses to do ({n})» / «Lancia le lenti da fare ({n})»); il costo `t("analystRunAllCost")` («about $2.5–2.8 and 2–3 minutes for the three» / «circa 2,5–2,8 $ e 2–3 minuti per le tre») compare solo quando sono tre;
- il commento di testa (:14-15) si riscrive: le lenti partono di default alla fine di un'analisi lanciata da quella pagina, e mai all'apertura di una pagina.

`components/analyses-list.tsx`: accanto alla pill «Fase 3 da fare» che c'è già, una pill `t("lensesToDo")` («lenses to run» / «lenti da fare») su un'analisi `done`, con valori, non «non so valutarla», **con un dataset** (`datasetId` non nullo: senza, le lenti rispondono 400), in cui `lensNextPhase(row, angle)` (`lib/report/lens-progress.ts:36`) non è `null` per almeno un angolo (anche una lente lasciata a metà, non solo tre mai partite). Chi lascia la pagina mentre le lenti girano (il link «apri l'analisi salvata» è una navigazione piena) interrompe le tre catene: sulla pagina salvata gli slot riaprono `resumable` col loro «Riprova fase N» e la pill lo dice in lista.

### 4.2 Le note web alle lenti

`lib/ai/deep-value-prompts.ts`:
- `buildAnalystBlindUserPrompt` (:978) e `buildAnalystUserPrompt` (:911) guadagnano `updateNotes: string` e `notesDate: string`; dopo `formatUpdateFactsForPrompt(…)` e prima di `methodRuleText` entra, **solo se `updateNotes` non è vuota**:

```
--- WEB UPDATE (researched ${notesDate}) ---
${updateNotes}
--- END WEB UPDATE ---
```

- nel system prompt della lente (`buildAnalystSystemPrompt`, :786), nell'elenco «Rules», una riga in più (testo esatto):

```
- WEB UPDATE in the first message is what the valuation read about the months after the dataset's last period: dated facts, each with its source. Use them as facts. Search the web for what it does not cover, or to check a claim you doubt; do not repeat its searches.
```

`lib/ai/lens-requests.ts` (C-35): `LensContext` guadagna `updateNotes` (= `stripUpdateFacts(row.updateNotesMd ?? "")`) e `notesDate` (= la data di `row.createdAt` nel formato lungo en-US che usa `phaseContext`); `lensBlindRequest` le passa. Il messaggio cieco è lo stesso nella fase cieca e nella riconciliazione (`reconcileMessages` manda `lens.blindUserPrompt`), quindi il prefisso resta identico.

Non entra **mai**: `valuationMemo`, il `resultJson` dell'analisi, il report (che arriva nella seconda fase come oggi).

### 4.3 Le leve dichiarate dalle lenti

`lib/ai/deep-value-prompts.ts`:
- `leversJson` (:832) diventa per ogni lente `declaredLeversJson({ isFinancial })` (:250, la stessa funzione della valutazione: `costOfCapital`, `leverBasis`, `dcf`), sia nel JSON della fase 1 sia in quello della fase 3. `declaredLeversJson` oggi finisce con una virgola («…not a DCF,», :256) mentre il modello della lente aggiunge `killPriceLine`, che comincia con una virgola (:821), e in fase 3 un'altra (:849, :867): la virgola finale si toglie dalla funzione e si mette nella riga della valutazione che la chiama (:517), il cui testo resta identico byte per byte (lo dice il golden);
- il commento sopra `declaredLeversJson` (:250-252, «the valuation's JSON only. A lens judges the report's number, it does not redo it…») si riscrive: dal 2026-12 anche una lente dichiara da dove viene il suo multiplo e i flussi del suo DCF, perché il suo intervallo sta accanto al verdetto;
- `LEVER_AND_DCF_BLOCK` (:224-236) entra nel system prompt della lente dopo `COST_OF_CAPITAL_BLOCK`;
- la frase della fase 3 (:855) non si tocca: se `lever_basis` fallisce, l'ultimo messaggio dice già di lasciar muovere il valore (`lib/grounding/prompt-format.ts:429-431`), e una base «riscritta senza muovere il multiplo» aprirebbe una scappatoia (da `history` a `judgment` il rosso diventerebbe «non calcolabile»).

`lib/ai/valuation-constants.ts`: `VALUATION_CONTRACT = 5`. `lib/grounding/postcheck.ts`: nuova costante `LENS_LEVERS_CONTRACT = 5`.

`lib/grounding/postcheck.ts`:

```ts
export function lensUndeclaredGates(profile: ValuationProfile | null | undefined): GateCode[] {
  const always: GateCode[] = ["sensitivity_center", "dividend_coverage", "implied_return", "dividend_payable"];
  return profile === "financial" ? always : [...always, "method_by_profile"];
}
```

e nel ramo `isLens` di `checkDeclaredLevers` (:1013-1027):

```ts
if (isLens) {
  const before: Gate["status"] = "unavailable";
  const lever: Gate = contract < LENS_LEVERS_CONTRACT && profile !== "financial"
    ? { code: "lever_basis", status: before, detail: SAVED_BEFORE }
    : contract < FINANCIAL_LENS_CONTRACT
      ? { code: "lever_basis", status: before, detail: SAVED_BEFORE }
      : checkLever(result, ctx, contract);
  const dcf: Gate = contract < LENS_LEVERS_CONTRACT
    ? { code: "dcf_recompute", status: before, detail: SAVED_BEFORE }
    : checkDcf(result, ctx, contract);   // the call the report's branch makes
  return [...costGates, lever, dcf];
}
```

(`checkDcf` qui sta per la chiamata a `checkDcfRecompute` che il ramo del report fa già con gli stessi argomenti: chi implementa la riusa, non la riscrive.) Le costanti `LENS_DECLARES_NO_LEVER` e `LENS_DECLARES_NO_FLOWS` (:1005-1006) si tolgono. `LENS_REPAIRABLE_GATES` (:654) guadagna `"dcf_recompute"` (undici voci). Su una holding una lente tiene tutti i controlli come oggi (:1170).

`components/analyst-panel.tsx`: `FINAL_CARD_GATES` (:47-60) guadagna `dcf_recompute`.

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: alla lente arrivano in più solo le note web dell'analisi che sta rileggendo, che sono fatti datati con la fonte, raccolti prima della valutazione; non una posizione, non un'analisi precedente dello stesso titolo, non il perché della valutazione (`valuationMemo`). Il test «gives Phase 1 the fixed inputs and nothing of the valuation's own conclusion» resta e si allarga alle note.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: ciò che la lente dichiara in più (`leverBasis`, `dcf`) esiste per essere rifatto; la lente resta fuori dal numero (D-180) e i suoi controlli falliti non entrano nell'affidabilità dell'analisi (che legge `run.failedGates` dell'analisi), ma si vedono sulla sua card.
- **«Not an effect»** (`components/use-lens-run.ts:11-12`): la partenza di default non può stare in un `useEffect` che guarda lo stato `done`, perché sotto StrictMode partirebbe due volte e una corsa costa. Sta nella continuazione asincrona del clic.
- **e2e** (`e2e/support/test.ts:81-118`): ogni chiamata a `/api/ai/**` fa fallire il test; nessun test e2e porta a fine una corsa, quindi la partenza di default si prova solo in Vitest coi mock.
- **Il golden**: cambiano i casi delle lenti (system, messaggio cieco, messaggio a fase unica) e nessun altro; le valutazioni e il report restano identici.
- **Test esistenti che cambiano esito, e come** (non sono regressioni): `__tests__/grounding-postcheck.test.ts` :984-985 e :1005-1006 (`toHaveLength(10)` → 11, `dcf_recompute` ora fra i riparabili; i dettagli «a lens declares no…» spariscono); `__tests__/deep-value-prompts-contract.test.ts:428-430` (il prompt di una lente operativa ora chiede `leverBasis` e `dcf`); `__tests__/gates-by-profile.test.ts` :388, :394 (`lensUndeclaredGates` senza `dcf_recompute` e `lever_basis`); `__tests__/verify-route.test.ts` (`includes('"leverBasis"')).toBe(isBound)` → sempre vero; :794, `lever_basis` può comparire in fase 3). Il contratto stampato, oggi scritto a mano come 4, si confronta con `VALUATION_CONTRACT` in ogni punto che lo legge: `__tests__/verify-route.test.ts` :709 e :717, `__tests__/deep-value-phases.test.ts:221`, `__tests__/deep-value-route.test.ts:278`, `e2e/pages.spec.ts` :159 e :226 (il seed scrive già la costante; nell'e2e si importa da `../lib/ai/valuation-constants`). Così la 13a e la 13b, che lo alzano ancora, non li rompono.
- **Sotto i 240 s** (regola 16). Attese: cieca sotto 120 s (oggi 42–77 s; il messaggio cresce di circa 600 parole di note e la risposta dei flussi del DCF), riconciliazione e finale invariate. Le leve restano quelle scritte in `doc/guide/valutazione.md` § 2.9 (`LENS_MAX_SEARCHES` da 5 a 2 per la cieca).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Hook | `__tests__/use-deep-value-run.test.tsx` | `onDone` chiamata una volta con la riga a fine catena (:224) e dopo lo stream perso (:246); non chiamata sul 409 di una riga finita altrove (:208) né quando la riga non si rilegge; quando parte, lo stato `done` è già applicato | chiamarla anche dal ramo del 409 |
| Componente | `__tests__/deep-value-panel.test.tsx` | tre richieste `blind` dopo `done`, col modello, l'effort e la lingua della corsa; nessuna con la casella spenta, su «non so valutarla», sul JSON incompleto; zero richieste aprendo una riga `?resume=` già finita o rimontando il pannello su una riga `done`; dopo `?resume=` e «Riprova» il dataset si legge dalla riga e le tre partono; finita una lente, intervallo e affidabilità si aggiornano | `runAll` in un `useEffect` di montaggio (ne partirebbero tre alla sola apertura) |
| Componente | `__tests__/analyst-panel.test.tsx` | `runAll` lancia solo gli slot `idle`; una lente fallita lascia le altre due `done`; il pulsante conta gli slot da lanciare e sparisce quando nessuno è `idle`; `initialAiSettings` non è sovrascritta dalla lettura del default | lanciare anche i `resumable` |
| Route | `__tests__/verify-route.test.ts` | il blocco WEB UPDATE nel messaggio cieco, assente con note vuote; niente `valuationMemo`; prefisso identico fra cieca e riconciliazione; i due controlli nuovi nominati nella fase 3 quando falliscono | passare `updateNotesMd` coi fatti dentro (senza `stripUpdateFacts`) |
| Puro | `__tests__/grounding-postcheck.test.ts`, `__tests__/gates-by-profile.test.ts` | lente con `dcf` dichiarato: `dcf_recompute` verde e rosso; con multiplo e `leverBasis.history`: `lever_basis` calcolato; contratto 4 → «saved before»; elenco dei riparabili a undici | lasciare `dcf_recompute` in `lensUndeclaredGates` |
| Prompt | `__tests__/deep-value-prompts-contract.test.ts` | il JSON della lente chiede `leverBasis` e `dcf` in fase 1 e 3 | — |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | cambiano i casi delle lenti, col diff letto a mano | — |
| Lista | `__tests__/analyses-list*.test.tsx` | la pill «lenti da fare» | — |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie del pannello dal vivo a corsa finita (stato del seed più vicino: la pagina dell'analisi `GROUNDED`) e di `/analyses`, a 1280 e 390.
- **Col comando, senza spesa** (regola 18): `/deep-value ENI.MI CE.MI --riusa-dataset`. Atteso: le sei lenti dichiarano `leverBasis` quando applicano un multiplo e `dcf` quando valutano a DCF; su ciascuna è calcolato **il solo controllo del suo metodo** (`dcf_recompute` su un DCF, `lever_basis` su un multiplo con base `history` o `formula`; `peers` e `judgment` restano «non ricalcolabili»; sulla banca `dcf_recompute` non compare, tolto dal profilo); le critiche citano almeno un fatto delle note web. La pagina del collaudo riporta, per ciascuna lente, metodo, base, i due controlli e se la base è cambiata rispetto alla corsa della 12a (misura, non esito atteso).
- **Nell'app, senza spesa**: coi mock del test e, a mano sull'ambiente isolato, fino al punto in cui partirebbe la prima richiesta (le chiavi AI vuote: la partenza si vede dall'errore «chiave mancante» su tre lenti e non su una).
- **Dopo**: la casella e i costi accanto a «Generate»; la pill «lenti da fare»; il pulsante «Lancia le lenti da fare»; sulle card delle lenti del seed i due controlli nuovi letti «salvata prima».
- **Impatto su chi usa l'app**: ogni analisi costa e dura di più, a meno di spegnere la casella; il costo è scritto prima del clic.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/valutazione.md` § 3 (le lenti): di default, le note web, le leve; via le frasi «On demand only … never auto-run» e «the notes' prose still does not reach the lenses»; § 2.9 le attese di durata. Saldo atteso intorno a zero.
- `doc/guide/dataset.md` § 5.1: nella tabella dei controlli, `lever_basis` e `dcf_recompute` valgono anche per una lente dal contratto 5; l'elenco dei riparabili.
- `CLAUDE.md § Not yet present`: si tolgono «The web update's qualitative notes do not reach the lenses» e «A lens declares no `dcf`…» (D-224); «Last Updated».
- `AGENTS.md`: nessuna riga nuova.
- Indice: regola 8, «la 12b rigenera i casi delle lenti»; T-222 con la precisazione.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Il dataset in testa a un prefisso comune fra report e lenti | 18 |
| Le durate e i costi veri del pannello con le leve | 17 (le sei run di riscontro) |
| Più campioni per lente | chiusa dalla 09e (T-112): la lente resta un campione |
| L'avviso «lenti da fare» nel prossimo passo | 23d |

---

`/implementa doc/evoluzioni/12b-lenti.md` · Opus 5.6 · medium · L · cambia il contratto del risultato (da 4 a 5), i prompt delle lenti e la catena del pannello dal vivo.
