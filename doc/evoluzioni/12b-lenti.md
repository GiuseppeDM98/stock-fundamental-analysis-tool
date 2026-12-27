# 12b — Le lenti: di default, con le note web, con le leve dichiarate

> **Stato**: da implementare (scritta il 2026-12-26). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 22 rilievi, 1 decisione.
> **Dipende da**: 11 unita (su «non so valutarla» le lenti non partono), 12a unita (il golden del report è già rigenerato). **La usano**: 13a, 15 (`MEASURED_COST_SETTINGS`, `isCostMeasured` e i testi del costo), 17 (le tre cifre di costo e durata), 18, 19a (la pill e il pulsante delle lenti da fare), 24.

## 1. Il problema oggi

1. **Le lenti partono solo a mano, una per pulsante, e solo dalla pagina salvata.** `components/analyst-panel.tsx:14-15`: «Each analyst is on-demand (its own button) — never auto-run». `AnalystPanel` è montato in un solo punto, `components/analysis-detail-body.tsx:264`; il pannello dal vivo (`components/deep-value-panel.tsx:141`, `:423`) dice «The analyst panel … runs on the SAVED-analysis detail page, not here». `useDeepValueRun` non espone un «finito» a cui agganciarsi (`components/use-deep-value-run.ts:303`). L'owner ha deciso che le tre partono di default (D-229).
2. **Una lente non legge le notizie uscite dopo il bilancio.** Riceve i quattro fatti fissi (`formatUpdateFactsForPrompt`, `lib/ai/deep-value-prompts.ts:1001`) e le note della ricerca del dataset, ma non la prosa dell'aggiornamento web che la valutazione ha letto (`--- WEB UPDATE ---`, :570-572): una critica fatta senza sapere dei risultati appena usciti.
3. **Una lente non dichiara le leve dei suoi numeri.** Nel suo JSON c'è `costOfCapital` e, solo sul profilo finanziario, `leverBasis` (`leversJson`, :832); mai `dcf`. `lensUndeclaredGates` (`lib/grounding/postcheck.ts:670`) toglie `dcf_recompute` sempre e `lever_basis` fuori dai finanziari; `checkDeclaredLevers` (:1013-1027) risponde `unavailable` («a lens declares no DCF flows», «a lens declares no basis for its multiple»). Nella misura del 2026-12-25 (due analisi, ciascuna col pannello rifatto due volte; `doc/guide/valutazione.md` § 2.9), sul titolo valutato a DCF tutte e sei le lenti l'hanno prezzato a EV/EBITDA e nessun controllo ha potuto dire da dove venisse quel multiplo.
4. **Il sanitizer è già pronto**: `sanitizeDeepValueResult` conserva `leverBasis` e `dcf` da qualunque blocco (`lib/report/parse-deep-value-json.ts:446-449`); manca solo che il prompt li chieda e che i controlli li leggano.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| A1 | Finita un'analisi dal vivo dalla catena di questa scheda (non dal 409 di una riga già finita, § 4.1), le tre lenti partono da sole, in parallelo fra loro e in fila nelle loro fasi, senza un secondo clic | `__tests__/deep-value-panel.test.tsx`: dopo `done` partono tre richieste `blind`, una per angolo |
| A2 | La partenza nasce dal clic su «Generate», non da un effetto: aprire o rimontare una pagina su un'analisi già finita non lancia niente | stesso file: una riga `?resume=` già `done`, e un pannello rimontato su una riga `done`, danno zero richieste AI; `e2e/pages.spec.ts` su `?resume=e2e_an_grounded` |
| A3 | Si può dire di no prima di partire; su un'analisi «non so valutarla» o senza valori non partono; senza le lenti la pagina dice che mancano e le fa lanciare tutte con un clic; partono col modello, l'effort e la lingua con cui la corsa ha girato, letti dalla riga finita | test del pannello e di `analyst-panel` |
| A4 | Una lente che fallisce non tocca l'analisi né le altre due | `__tests__/analyst-panel.test.tsx`: una `failed`, due `done` |
| A5 | Le lenti ricevono la prosa dell'aggiornamento web, la stessa che ha letto la valutazione, e niente della sua conclusione | `__tests__/verify-route.test.ts`: il messaggio cieco contiene il blocco; non contiene `valuationMemo` né un valore del risultato |
| A6 | Ogni lente dichiara `leverBasis` e, su un DCF, `dcf`; i controlli `lever_basis` e `dcf_recompute` sui suoi numeri sono calcolati | `__tests__/grounding-postcheck.test.ts`, `__tests__/verify-route.test.ts` |
| A7 | Una lente salvata prima legge «salvata prima di questo controllo», mai rosso | `__tests__/grounding-postcheck.test.ts` |
| A8 | Il prefisso fra la fase cieca e la riconciliazione resta identico (la cache della seconda legge la prima) | `__tests__/verify-route.test.ts`: «keeps the prefix identical» resta verde |
| A9 | Finché almeno una lente gira, accanto al link «Apri il report salvato» c'è scritto che aprirlo le interrompe | `__tests__/deep-value-panel.test.tsx` |
| A10 | Una seconda analisi lanciata mentre girano le lenti della prima mostra solo numeri suoi | `__tests__/deep-value-panel.test.tsx`: la riga della prima arriva dopo la fine della seconda |
| A11 | Le cifre di costo e durata, accanto a «Generate» e accanto a «Lancia le lenti da fare», compaiono solo quando modello ed effort scelti sono quelli su cui sono misurate; con ogni altra scelta c'è scritto «costo e durata non misurati con queste impostazioni» | `__tests__/ai-settings-effort.test.ts` (la regola), `__tests__/deep-value-panel.test.tsx` e `__tests__/analyst-panel.test.tsx` (i due testi) |

## 3. Decisioni

- **Dell'owner**: D-229 (tre lenti, di default; fuori dal numero come da D-180), D-230 (note web e leve dichiarate), D-300 (2026-12-26: le cifre di costo e durata accanto a «Genera», e quelle di `analystRunAllCost`, compaiono solo quando modello ed effort scelti sono quelli su cui sono misurate; con ogni altra scelta il testo è «costo e durata non misurati con queste impostazioni» / «cost and time not measured with these settings»; la 15 porta il modello misurato a Opus 5.6, la 17 aggiorna le cifre).
- **Adottata, ribaltabile**: T-222, **precisata qui**: le tre lenti partono in parallelo fra loro (ogni lente scrive le sue colonne: `prisma/schema.prisma`, «one flat column per lens … the panel can run all three lenses in parallel»), le fasi di ciascuna in fila.
- **Adottate qui**:
  - Una casella «anche le tre lenti», accesa di default, accanto a «Generate»: non è una preferenza salvata, vale per quella corsa, col valore che ha al clic.
  - Chi chiude la scheda prima della fine del report non ha le lenti (la catena è del client, come le fasi): la pagina salvata e la lista lo dicono e offrono «Lancia le lenti da fare». Nessuna lente parte all'apertura di una pagina.
  - (2026-12-26, precisa T-222) Una riga d'avviso accanto al link «Apri il report salvato» finché almeno una lente gira: il link è una navigazione piena e interrompe le lenti. L'avviso informa, non blocca e non chiede conferma.
  - (2026-12-26) Su una riga aperta con `?resume=` la scheda dei controlli resta assente come oggi (si mostra solo col dataset del clic): il pannello delle lenti sta nello stesso punto, senza di lei. Ce la porta la 24, che le fa leggere `lensExtract`.
  - (2026-12-26) Il testo del costo accanto a «Generate» segue il selettore del modello, che vale per una corsa nuova; «Riprova» gira col modello della riga e non ha una cifra sua.
  - Il contratto del risultato passa da 4 a 5: le lenti salvate prima non hanno le leve e i loro due controlli leggono «salvata prima».
  - Le durate delle fasi cambiate qui si misurano nelle sei run di riscontro della 17 (regola 17 della serie due): il comando non misura durate.

## 4. La soluzione

### 4.1 La partenza di default

`components/use-deep-value-run.ts`: l'hook accetta `onDone?: (row: SavedAnalysis) => void`. `finish` (:173) ha tre chiamanti: la fine della catena (:224) e lo stream perso dopo che `report2` è stato scritto (:246) **la chiamano**; il 409 su una riga che un'altra scheda ha già finito (:208) **no** (due schede pagherebbero le stesse lenti). Lo stesso ramo prende anche chi ha una scheda sola, perde la connessione durante `report2` e preme «Riprova» quando il server ha già finito: il client non distingue i due casi, quindi anche lì le lenti non partono da sole. Il pannello si monta e offre «Lancia le lenti da fare (3)». Accettato. **Dalla 10 `finish` ha un quarto chiamante, `showStopped`**, quando la riga riletta dopo un rifiuto, un taglio o un errore ritentabile risulta già finita: sono parenti del 409 (la corsa l'ha finita qualcun altro, o la risposta si è persa), e la regola è la stessa: `onDone` **non** parte. In positivo: `onDone` parte solo dalla fine della catena e dallo stream perso con `report2` scritto (i due rami di `runChain` che chiamano `finish` direttamente), mai da `showStopped` né dal 409. `onDone` si chiama solo con la riga riletta (`read` non nullo). Poiché `finish` gira in una continuazione asincrona, i suoi `setState` sono raggruppati e la riga finita non sarebbe ancora sullo schermo quando `onDone` parte: gli stati di `finish` si applicano dentro `flushSync` (`react-dom`) **prima** di chiamare `onDone`. L'hook usa l'`onDone` ricevuto al clic su «Generate» o «Riprova» e non lo aggiorna durante la corsa (nessun `ref` all'ultimo valore). Una riga `?resume=` già finita non passa da `finish`: la mostra il pannello e niente parte.

`components/deep-value-panel.tsx`:
- stato `withLenses` (default `true`) e la casella `t("deepValueWithLenses")` («with the three lenses» / «anche le tre lenti») sotto il selettore del modello. La casella è spenta mentre la corsa gira (`disabled={isStreaming}`, come la lingua) e di nuovo attiva su una corsa tagliata, prima di «Riprova»: vale il valore che ha al clic su «Generate» o «Riprova». Accanto, il testo del costo `t("deepValueWithLensesCost")` («with the three lenses: about $4.3–5.5 and 7–11 minutes» / «con le tre lenti: circa 4,3–5,5 $ e 7–11 minuti»; senza: `t("deepValueAloneCost")`, «about $1.8–2.7 and 5–8 minutes» / «circa 1,8–2,7 $ e 5–8 minuti»). Le cifre sono le misure di `doc/guide/valutazione.md` § 2.9 (:209-213): la corsa a cinque valutazioni, il pannello, e le tre lenti in parallelo dalle durate delle loro fasi. Sono misurate su Opus 5.5 a `high`: le due frasi compaiono solo se `isCostMeasured(aiSettings)` (sotto); con ogni altro modello o effort, a casella accesa o spenta, al loro posto c'è `t("deepValueCostUnmeasured")` («cost and time not measured with these settings» / «costo e durata non misurati con queste impostazioni»). Il testo cambia appena cambia il selettore;
- la riga mostrata: lo stato nuovo `lensRow` parte da `null` e non si copia in un effetto. `const shown = lensRow != null && lensRow.id === row?.id ? lensRow : row` è ciò che leggono `ReportShell`, `MarginReliabilityCard` e le prop del pannello delle lenti: quando una lente finisce si aggiornano l'intervallo delle lenti e l'affidabilità, come sulla pagina salvata (cade il `lensRange: null` fisso di :423). `currentIdRef.current = row?.id ?? null` si assegna a ogni render, e `onRow = (r) => { if (r.id === currentIdRef.current) setLensRow(r); }`. Se si lancia un'altra analisi mentre le lenti girano, quelle della precedente vanno avanti e si salvano sulla loro riga; sullo schermo non toccano la nuova;
- a corsa finita (`view === "done"`), se il risultato ha la terna completa (`hasFullTriple`), l'analisi non è «non so valutarla» e l'estratto del suo dataset è stato letto (`lensExtract?.id === row.id` con `extract` non nullo, sotto), monta `<AnalystPanel key={row.id} …>` sotto la scheda dei controlli, con un `ref` (`panelRef`). Le prop sono quelle di `analysis-detail-body.tsx:264-286`, lette da `shown`, con queste differenze:
  - `groundingExtract` = `lensExtract.extract`; `currentPrice` = il prezzo della corsa; `priceSource="analysis"`;
  - `currency={runCurrency ?? ""}`, come sulla scheda dei controlli accanto: una valuta della quotazione ignota resta ignota, mai quella del report (i confronti col prezzo leggono allora «non calcolabile»);
  - `initialAiSettings` e `language` si leggono sempre dalla riga finita, che porta ciò che il server ha usato: `row.aiModel`, `row.aiEffort`, `row.aiThinking`, `row.reportLanguage`. `initialAiSettings` si passa solo se `isAiModelId(row.aiModel)`, `isAiEffort(row.aiEffort)` (`types/ai-settings.ts`) e `aiThinking` non è nullo (non lo è una riga `claude-code:…`); altrimenti vale il default dell'utente. Senza `reportLanguage`, `language` non si passa;
  - `onRunningChange={(isRunning) => setLensesRunningOn(isRunning ? row.id : null)}` (`lensesRunningOn: string | null`, da `null`);
- due `ref` scritti al clic: `runDatasetRef` (il `dataset` in `handleGenerate`; in `handleRetry` vale il dataset della riga: `null` su `?resume=`, e `null` anche quando `runInputs` tiene quello di un «Genera» rifiutato sopra una riga di un altro dataset, come fa dalla 10 `handleRetry` con `runInputs` e `shownDataset` nel render) e `withLensesRef` (la casella in quel momento, in tutti e due). Dentro `onDone` non si legge `runInputs`: lì è quello del render del clic, che non ha ancora il dataset della corsa;
- l'estratto si legge una volta per riga (`GET /api/datasets/[id]` solo quando il dataset del clic non è quello della riga; `fetchDataset` di `lib/dataset-client.ts`, finora senza chiamanti):

```ts
const extractReadRef = useRef<{ id: string; extract: Promise<GroundedFinancials | null> } | null>(null);

/** The dataset of a finished row: the click's own, else read once by the id the row names. */
function readExtract(row: SavedAnalysis): Promise<GroundedFinancials | null> {
  if (extractReadRef.current?.id !== row.id) {
    const known = runDatasetRef.current;
    const extract =
      known && known.id === row.datasetId
        ? Promise.resolve(known.extract)
        : row.datasetId
          ? fetchDataset(row.datasetId).then((d) => d.dataset).catch(() => null)
          : Promise.resolve(null);
    extractReadRef.current = { id: row.id, extract };
  }
  return extractReadRef.current.extract;
}

// Passed to useDeepValueRun: the panel is mounted by this flushSync, then its lenses start.
const onDone = async (row: SavedAnalysis) => {
  const extract = await readExtract(row);
  if (currentIdRef.current !== row.id) return;
  flushSync(() => setLensExtract({ id: row.id, extract }));
  if (withLensesRef.current && extract) panelRef.current?.runAll();
};
```

- un effetto su `view === "done"` e `row?.id` chiama lo stesso `readExtract(row)` e scrive `setLensExtract` se la riga è ancora quella sullo schermo, **senza** `runAll`: serve alle righe finite che non passano da `onDone` (`?resume=` già finita, il ramo del 409). Al più una GET, nessuna lente;
- se la lettura fallisce il pannello non si monta e nessuna lente parte: resta il link alla pagina salvata, da cui si lanciano. Se il pannello non è montato per le condizioni sopra, `panelRef.current` è nullo e niente parte;
- accanto al link `t("deepValueOpenSaved")`, quando `lensesRunningOn === row.id`, la riga `t("deepValueLensesRunning")` («The lenses are still running: opening the saved report interrupts them.» / «Le lenti stanno ancora girando: aprire il report salvato le interrompe.»);
- si riscrivono al vero i tre commenti che dicono che le lenti girano solo sulla pagina salvata (:141, :423, :478).

`components/analyst-panel.tsx`:
- nuove prop `initialAiSettings?: AiSettings` e `language?: string`: con `initialAiSettings` lo stato delle impostazioni parte da lì e la lettura del default dell'utente al montaggio (:144-150) non lo sovrascrive; con `language` gli slot mandano quella al posto della lingua dell'app;
- nuova prop `onRunningChange?: (isRunning: boolean) => void`: chiamata in un effetto quando cambia «almeno uno slot è `running`»;
- lo stato e `run` vivono dentro `AnalystSlot` (:257-337, :400): ogni slot diventa `forwardRef` ed espone `runIfIdle(): boolean` (lancia `run("blind")` solo da `idle`), e avvisa il padre con `onStateChange(angle, kind)`; `AnalystPanel` tiene i tre `ref` e la mappa degli stati, diventa `forwardRef` ed espone `runAll(): void`, che chiama `runIfIdle()` dei tre;
- in testa al pannello, quando `hasDataset` e almeno uno slot è `idle`, il pulsante `t("analystRunAll")` con `{n}` = quanti ne lancerà («Run the lenses to do ({n})» / «Lancia le lenti da fare ({n})»); il costo `t("analystRunAllCost")` («about $2.5–2.8 and 2–3 minutes for the three» / «circa 2,5–2,8 $ e 2–3 minuti per le tre») compare solo quando sono tre e `isCostMeasured` è vero sulle impostazioni del pannello delle lenti (il suo selettore, non quello della corsa); quando sono tre e non lo è, al suo posto c'è `t("deepValueCostUnmeasured")`; con una o due lenti da lanciare non c'è nessuno dei due testi;
- il commento di testa (:14-15) si riscrive: le lenti partono di default alla fine di un'analisi lanciata da quella pagina, e mai all'apertura di una pagina.

`types/ai-settings.ts`, dopo `DEFAULT_AI_SETTINGS`: il modello e l'effort misurati stanno in un punto solo, letto dai due pannelli.

```ts
/** The settings the costs and minutes written in the app were measured on (doc/guide/valutazione.md
 *  § 2.9). A figure is shown only for a run on these: any other choice reads "not measured". */
export const MEASURED_COST_SETTINGS = { model: "claude-opus-5-5", effort: "high" } as const satisfies Pick<AiSettings, "model" | "effort">;

export function isCostMeasured(settings: Pick<AiSettings, "model" | "effort">): boolean {
  return settings.model === MEASURED_COST_SETTINGS.model && settings.effort === MEASURED_COST_SETTINGS.effort;
}
```

`thinking` non conta: su Opus 5.5 non si può spegnere. La 15 porta il modello misurato a Opus 5.6 e divide la costante in due voci, `alone` (misurata dalla sua run di confronto) e `lenses` (`null` finché non la misura la 17), e `isCostMeasured` prende anche la cifra chiesta (tolto `claude-opus-5-5` dal catalogo, `satisfies` rende rosso il typecheck finché la costante non cambia); la 17 scrive le cifre con le lenti e aggiorna quella senza, dopo le sei run di riscontro.

`components/analyses-list.tsx`: accanto alla pill «Fase 3 da fare» che c'è già, una pill `t("lensesToDo")` («lenses to run» / «lenti da fare») su un'analisi `done`, con valori, non «non so valutarla», **con un dataset** (`datasetId` non nullo: senza, le lenti rispondono 400), in cui `lensNextPhase(row, angle)` (`lib/report/lens-progress.ts:36`) è `blind` o `reconcile` per almeno un angolo (anche una lente lasciata a metà, non solo tre mai partite). Una lente ferma a `final` la dice già «Fase 3 da fare» (D-150), che non cambia: se manca solo quella fase compare la sola «Fase 3 da fare»; le due pill stanno insieme solo quando un'altra lente è più indietro, come su `GROUNDED` del seed.

Chi lascia la pagina mentre le lenti girano (il link «Apri il report salvato» è una navigazione piena) interrompe le tre catene, non la richiesta che il server sta già servendo. Sulla pagina salvata una lente uscita dalla fase 1 riapre `resumable` col suo «Riprova fase N»; una ancora nella fase 1 riapre `idle` ed è contata da «Lancia le lenti da fare», anche se il server sta finendo di scriverla: rilanciarla subito la paga due volte (vince l'ultima scrittura). In lista lo dicono la pill «lenti da fare» o, per una lente ferma alla fase 3, «Fase 3 da fare».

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
- When the first message carries a WEB UPDATE block, it is what the valuation read about the months after the dataset's last period: dated facts, each with its source. Use them as facts. For that material it stands in for the searches rule 2 of the dataset section asks for: search the web only for what it does not cover, or to check a claim you doubt. Without that block, rule 2 applies in full.
```

`lib/ai/lens-requests.ts` (C-35): `LensContext` guadagna `updateNotes` (= `stripUpdateFacts(row.updateNotesMd ?? "")`) e `notesDate` (= la data di `row.createdAt` nel formato lungo en-US che usa `phaseContext`); le ricevono il messaggio cieco e, quando la fase 1 è degradata, quello a fase unica che costruisce `reconcileMessages`. Il messaggio cieco è lo stesso nella fase cieca e nella riconciliazione (`reconcileMessages` manda `lens.blindUserPrompt`), quindi il prefisso resta identico.

Non entra **mai**: `valuationMemo`, il `resultJson` dell'analisi, il report (che arriva nella seconda fase come oggi).

### 4.3 Le leve dichiarate dalle lenti

`lib/ai/deep-value-prompts.ts`:
- `leversJson` (:832) diventa per ogni lente `declaredLeversJson({ isFinancial })` (:250, la stessa funzione della valutazione: `costOfCapital`, `leverBasis`, `dcf`), sia nel JSON della fase 1 sia in quello della fase 3. `declaredLeversJson` oggi finisce con una virgola («…not a DCF,», :256) mentre il modello della lente aggiunge `killPriceLine`, che comincia con una virgola (:821), e in fase 3 un'altra (:849, :867): la virgola finale si toglie dalla funzione e si mette nella riga della valutazione che la chiama (:517), il cui testo resta identico byte per byte (lo dice il golden);
- il commento sopra `declaredLeversJson` (:250-252, «the valuation's JSON only. A lens judges the report's number, it does not redo it…») si riscrive: dal 2026-12 anche una lente dichiara da dove viene il suo multiplo e i flussi del suo DCF, perché il suo intervallo sta accanto al verdetto;
- `LEVER_AND_DCF_BLOCK` (:224-236) entra nel system prompt della lente subito dopo `COST_OF_CAPITAL_BLOCK` e prima di `profileSection`: la riga :890 diventa `${COST_OF_CAPITAL_BLOCK}\n${LEVER_AND_DCF_BLOCK}\n${profileSection}` (una riga vuota prima e una dopo, su ogni profilo). L'ordine è diverso da quello della valutazione (:483, :494), ed è voluto: sul finanziario il blocco del profilo dice già di prevalere;
- la frase della fase 3 (:855) non si tocca: se `lever_basis` fallisce, l'ultimo messaggio dice già di lasciar muovere il valore (`lib/grounding/prompt-format.ts:429-431`), e una base «riscritta senza muovere il multiplo» aprirebbe una scappatoia (da `history` a `judgment` il rosso diventerebbe «non calcolabile»).

`lib/ai/valuation-constants.ts`: `VALUATION_CONTRACT = 5`. `lib/grounding/postcheck.ts`: nuova costante `LENS_LEVERS_CONTRACT = 5`.

`lib/grounding/postcheck.ts`:

```ts
export function lensUndeclaredGates(profile: ValuationProfile | null | undefined): GateCode[] {
  const always: GateCode[] = ["sensitivity_center", "dividend_coverage", "implied_return", "dividend_payable"];
  return profile === "financial" ? always : [...always, "method_by_profile"];
}
```

In `checkDeclaredLevers` (:1013-1027) le dichiarazioni di `bridges` (col suo commento) e `sameCurrencies` salgono sopra `if (isLens)`, e con loro `const lever = checkLever(result, ctx, contract);` e `const dcfGate = checkDcfRecompute(dcf, methodFamily(result.method) === "dcf", bridges, assumptions?.wacc, contract, sameCurrencies);`. Il resto diventa:

```ts
if (isLens) {
  const leverFrom = profile === "financial" ? FINANCIAL_LENS_CONTRACT : LENS_LEVERS_CONTRACT;
  const savedBefore = (code: GateCode): Gate => ({ code, status: "unavailable", detail: SAVED_BEFORE });
  return [
    ...costGates,
    contract < leverFrom ? savedBefore("lever_basis") : lever,
    contract < LENS_LEVERS_CONTRACT ? savedBefore("dcf_recompute") : dcfGate,
  ];
}
return [...costGates, lever, dcfGate];
```

Le costanti `LENS_DECLARES_NO_LEVER` e `LENS_DECLARES_NO_FLOWS` (:1005-1006) si tolgono. `LENS_REPAIRABLE_GATES` (:654) guadagna `"dcf_recompute"` (undici voci). Su una holding una lente tiene tutti i controlli come oggi (:1170).

`components/analyst-panel.tsx`: `FINAL_CARD_GATES` (:47-60) guadagna `dcf_recompute`.

Si riscrivono al vero anche questi commenti: `VALUATION_CONTRACT` in `valuation-constants.ts` (si aggiunge «5 = a lens declares where its multiple comes from and, on a DCF, its flows»); `LENS_REPAIRABLE_GATES`, `lensUndeclaredGates`, `checkDeclaredLevers` e `@param opts.isLens` in `postcheck.ts`; `leverBasisJsonLine` in `deep-value-prompts.ts`; le leve dichiarate in `components/report/types.ts` (:186).

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: alla lente arrivano in più solo le note web dell'analisi che sta rileggendo, che sono fatti datati con la fonte, raccolti prima della valutazione; non una posizione, non un'analisi precedente dello stesso titolo, non il perché della valutazione (`valuationMemo`). Il test «gives Phase 1 the fixed inputs and nothing of the valuation's own conclusion» resta e si allarga alle note.
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: ciò che la lente dichiara in più (`leverBasis`, `dcf`) esiste per essere rifatto; la lente resta fuori dal numero (D-180) e i suoi controlli falliti non entrano nell'affidabilità dell'analisi (che legge `run.failedGates` dell'analisi), ma si vedono sulla sua card.
- **«Not an effect»** (`components/use-lens-run.ts:11-12`): la partenza di default non può stare in un `useEffect` che guarda lo stato `done`, perché sotto StrictMode partirebbe due volte e una corsa costa. Sta nella continuazione asincrona del clic. L'effetto che legge il dataset di una riga finita (§ 4.1) non chiama mai `runAll`.
- **Un 400 non è sempre definitivo** (lasciato dalla 10, 2026-12-27). Oggi `components/use-lens-run.ts:99` tratta ogni 400 come definitivo, ma `app/api/ai/deep-value/verify/route.ts` risponde 400 in due casi diversi: quando ritentare non serve (la forma della richiesta, il dataset assente o illeggibile) e per un guasto del database o della rete (il suo `catch`, col testo grezzo dell'errore). La partenza di default di questa spec li distingue: il `catch` risponde con la frase fissa di `runErrorMessage` e con un segno che il guasto è ritentabile (uno stato 5xx, o un campo nella risposta), e la lente offre «Riprova» solo lì. Una lente fallita non scrive niente sulla riga e nessun rifiuto porta un id: la lente conosce già `analysisId` e rilegge la riga dopo un errore finale (`use-lens-run.ts:158-159`). La prova, da scrivere, in `__tests__/use-lens-run.test.tsx`: un guasto ritentabile lascia «Riprova», un dataset assente no.
- **e2e** (`e2e/support/test.ts:81-118`): ogni chiamata a `/api/ai/**` fa fallire il test; nessun test e2e porta a fine una corsa, quindi la partenza di default si prova solo in Vitest coi mock; negli e2e si prova che una riga `?resume=` già finita non lancia niente.
- **Il golden**: cambiano il caso (3) nei suoi tre angoli (il system delle lenti) e il (4) (il messaggio cieco, a cui il test passa `UPDATE_NOTES` e una `notesDate`), e nessun altro: (5) e (6) restano identici, come le valutazioni e il report. Il messaggio a fase unica non è nel golden: il suo blocco WEB UPDATE lo prova `__tests__/deep-value-prompts-contract.test.ts`.
- **Test esistenti che cambiano esito, e come** (non sono regressioni): `__tests__/grounding-postcheck.test.ts` :984-985 e :1005-1006 (`toHaveLength(10)` → 11, `dcf_recompute` ora fra i riparabili; i dettagli «a lens declares no…» spariscono); `__tests__/deep-value-prompts-contract.test.ts:428-430` (il prompt di una lente operativa ora chiede `leverBasis` e `dcf`); `__tests__/gates-by-profile.test.ts` :388, :394 (`lensUndeclaredGates` senza `dcf_recompute` e `lever_basis`); `__tests__/verify-route.test.ts` (`includes('"leverBasis"')).toBe(isBound)` → sempre vero; :794-798, su una lente operativa `lever_basis` c'è ed è FAIL, e `unavailable` passa da 2 a 3: si aggiunge `dcf_recompute`, «not a DCF»); `e2e/pages.spec.ts:186-189`: «Multiple traced to its origin» e «DCF redone from its flows» passano a 2 (la seconda volta sulla card dello Scettico, «— saved before this check») e il commento sopra si riscrive; `__tests__/analyst-panel.test.tsx`: `expectLensLeverGates` (:68-77) vuole presenti tutti e quattro i controlli, e il caso `operating` del profilo diventa `[false, true, false]`; `__tests__/deep-value-prompts-contract.test.ts:356-368`: la chiave `dcf` si toglie dal modello prima del parse e si asserisce a parte; `__tests__/deep-value-panel-watchlist.test.tsx` («reads the numbers from the finished row»): il finto `fetch` risponde per indirizzo e la chiamata a `/api/watchlist` si cerca per URL, non per posizione. In `__tests__/deep-value-panel.test.tsx` i casi con la terna completa che non provano le lenti spengono la casella, perché le loro richieste non consumino la coda dei mock. Le chiamate a `buildAnalystBlindUserPrompt` e `buildAnalystUserPrompt` in `__tests__/deep-value-prompts-contract.test.ts`, `deep-value-prompts-golden.test.ts`, `deep-value-prompts-grounding.test.ts` e `prices-under-one.test.tsx` passano `updateNotes` e `notesDate` (vuoti dove il blocco non è l'oggetto del test), o `npm run typecheck` è rosso. Il contratto stampato, oggi scritto a mano come 4, si confronta con `VALUATION_CONTRACT` in ogni punto che lo legge: `__tests__/verify-route.test.ts` :709 e :717, `__tests__/deep-value-phases.test.ts:221`, `__tests__/deep-value-route.test.ts:278`, `e2e/pages.spec.ts` :159 e :226 (il seed scrive già la costante; nell'e2e si importa da `../lib/ai/valuation-constants`). Così la 13a e la 13b, che lo alzano ancora, non li rompono.
- **Sotto i 240 s** (regola 16). Attese: cieca sotto 120 s (oggi 42–77 s; il messaggio cresce di circa 600 parole di note e la risposta dei flussi del DCF), riconciliazione e finale invariate. Le leve restano quelle scritte in `doc/guide/valutazione.md` § 2.9 (`LENS_MAX_SEARCHES` da 5 a 2 per la cieca).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Hook | `__tests__/use-deep-value-run.test.tsx` | `onDone` chiamata una volta con la riga a fine catena (:224) e dopo lo stream perso (:246); non chiamata sul 409 di una riga finita altrove (:208), né da `showStopped` quando la riga riletta è già finita, né quando la riga non si rilegge; quando parte, lo stato `done` è già applicato | chiamarla anche dal ramo del 409 |
| Componente | `__tests__/deep-value-panel.test.tsx` | tre richieste `blind` dopo `done`; nessuna con la casella spenta, su «non so valutarla», sul JSON incompleto; zero richieste AI aprendo una riga `?resume=` già finita o rimontando il pannello su una riga `done`: il dataset si legge con una GET e il pannello delle lenti c'è; dopo il 409 di una riga già finita zero lenti e il pulsante da 3; la casella è spenta mentre la corsa gira | `runAll` in un `useEffect` di montaggio (ne partirebbero tre alla sola apertura) |
| Componente | `__tests__/deep-value-panel.test.tsx` | dopo `?resume=` e «Riprova» il dataset si legge dalla riga e le tre partono; il corpo delle tre richieste porta modello, effort e lingua della riga, diversi da quelli del selettore; se la lettura del dataset fallisce il pannello non si monta, nessuna lente parte e il link resta | passare `aiSettings` del pannello; chiamare `runAll` prima di scrivere `lensExtract` |
| Componente | `__tests__/deep-value-panel.test.tsx` | finita una lente, intervallo e affidabilità si aggiornano; finita una seconda corsa, arriva la riga della prima: verdetto, intervallo e affidabilità restano quelli della seconda | `onRow={setLensRow}` e `shown = lensRow ?? row` |
| Componente | `__tests__/deep-value-panel.test.tsx` | `deepValueLensesRunning` accanto al link finché una lente gira, assente prima e quando sono tutte finite o fallite | mostrarla ogni volta che il pannello è montato |
| Componente | `__tests__/analyst-panel.test.tsx` | `runAll` lancia solo gli slot `idle`; una lente fallita lascia le altre due `done`; il pulsante conta gli slot da lanciare e sparisce quando nessuno è `idle`; `initialAiSettings` non è sovrascritta dalla lettura del default; `onRunningChange` dice vero alla prima lente partita e falso quando l'ultima si ferma | lanciare anche i `resumable` |
| Puro | `__tests__/ai-settings-effort.test.ts` | `isCostMeasured`: vero su `MEASURED_COST_SETTINGS`; falso sullo stesso modello a `medium` e su un altro modello a `high` | confrontare solo il modello |
| Componente | `__tests__/deep-value-panel.test.tsx` | col default di Opus 5.5 a `high` c'è `deepValueWithLensesCost`, e a casella spenta `deepValueAloneCost`; con `fetchAiSettings` che risponde Opus 4.8 a `high`, o Opus 5.5 a `medium`, c'è `deepValueCostUnmeasured` a casella accesa e spenta, e nessuna delle due cifre | mostrare le cifre senza `isCostMeasured` |
| Componente | `__tests__/analyst-panel.test.tsx` | tre lenti da lanciare: `analystRunAllCost` a Opus 5.5 `high`, `deepValueCostUnmeasured` con `initialAiSettings` di Opus 4.8; con una sola lente da lanciare nessuno dei due testi | mostrare `analystRunAllCost` ogni volta che sono tre |
| Route | `__tests__/verify-route.test.ts` | il blocco WEB UPDATE nel messaggio cieco, assente con note vuote; con note che finiscono col blocco JSON dei fatti (il fixture `NOTES`), il testo fra `--- WEB UPDATE` e `--- END WEB UPDATE ---` contiene la prosa e non contiene ```` ```json ```` né `"riskFree"`; con note fatte del solo blocco dei fatti il WEB UPDATE manca; niente `valuationMemo`; prefisso identico fra cieca e riconciliazione; i due controlli nuovi nominati nella fase 3 quando falliscono | passare `updateNotesMd` coi fatti dentro (senza `stripUpdateFacts`) |
| Puro | `__tests__/grounding-postcheck.test.ts`, `__tests__/gates-by-profile.test.ts` | lente con `dcf` dichiarato: `dcf_recompute` verde e rosso; con multiplo e `leverBasis.history`: `lever_basis` calcolato; contratto 4 → «saved before»; elenco dei riparabili a undici | lasciare `dcf_recompute` in `lensUndeclaredGates` |
| Prompt | `__tests__/deep-value-prompts-contract.test.ts` | il JSON della lente chiede `leverBasis` e `dcf` in fase 1 e 3; il blocco WEB UPDATE sta anche nel messaggio a fase unica (`buildAnalystUserPrompt`), dopo i fatti fissi, e manca con note vuote | lasciare la sola `costOfCapitalJsonLine()` nel JSON della fase 3; mettere il blocco nel solo messaggio cieco |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | cambiano (3) nei tre angoli e (4), col diff letto a mano; (5), (6) e ogni altro caso restano identici | — |
| Lista | `__tests__/analyses-list-lens-pending.test.tsx` | la pill «lenti da fare» c'è con tre lenti mai partite e con una sola a metà (`reconcile`); non c'è con tre complete, quando le sole lenti da finire sono a `final`, senza dataset, senza valori, su «non so valutarla» e su una riga non `done` | togliere la condizione su `datasetId`; la condizione `!== null` al posto di `blind` o `reconcile` |
| e2e | `e2e/pages.spec.ts` | `/analyze?ticker=FNCT.MI&resume=e2e_an_grounded` mostra il report finito e il pannello delle lenti, e `forbiddenCalls` resta vuoto (nessuna chiamata a `/api/ai/**`) | `runAll` in un effetto di montaggio |

## 7. Il collaudo

- **A**: `ci:local` verde; fotografie a 1280 e 390 di: `/analyze?ticker=FNCT.MI&resume=e2e_an_grounded` (il pannello dal vivo a corsa finita, col pannello delle lenti), `/analyze` con un dataset confermato (la casella accesa e spenta, coi due costi; poi con Opus 4.8 scelto nel selettore, dove al posto delle cifre c'è «costo e durata non misurati con queste impostazioni»), `/analyses/e2e_an_bank` (nessuna lente fatta: «Lancia le lenti da fare (3)» col costo), `/analyses` (la pill).
- **Col comando, senza spesa** (regola 18): `/deep-value ENI.MI CE.MI --riusa-dataset`. Atteso: le sei lenti dichiarano `leverBasis` quando applicano un multiplo e `dcf` quando valutano a DCF; su ciascuna è calcolato **il solo controllo del suo metodo** (`dcf_recompute` su un DCF, `lever_basis` su un multiplo con origine `history` o `formula`; `peers` e `judgment` restano «non ricalcolabili»; sulla banca `dcf_recompute` non compare, tolto dal profilo); le critiche citano almeno un fatto delle note web. La pagina del collaudo riporta, per ciascuna lente: il metodo, l'origine del multiplo (`leverBasis.kind`), i due controlli e di quanto si è mosso il valore base per azione rispetto alla corsa della 12a (misura, non esito atteso). L'origine del multiplo si confronta con la 12a solo su CE.MI: prima di questa spec una lente su ENI.MI non la dichiarava.
- **Nell'app, senza spesa**: la partenza di default si prova solo in Vitest, coi mock: a chiavi vuote la corsa si ferma alla prima fase e non arriva alla fine. A mano, sull'ambiente isolato con le chiavi AI vuote, si prova il pulsante: su `/analyses/e2e_an_bank` dice «Lancia le lenti da fare (3)» col costo, che con l'effort portato a `medium` diventa «costo e durata non misurati con queste impostazioni», e un clic dà un errore su ciascuna delle tre lenti; su `/analyses/e2e_an_grounded` dice (1), senza costo, e l'Ottimista resta su «Riprova fase 3».
- **Dopo**: la casella e i costi accanto a «Generate», coi due testi (misurato, non misurato); la pill «lenti da fare»; il pulsante «Lancia le lenti da fare»; sulle card delle lenti del seed i due controlli nuovi letti «salvata prima».
- **Impatto su chi usa l'app**: ogni analisi costa e dura di più, a meno di spegnere la casella; col modello e l'effort misurati, che sono quelli di default, il costo è scritto prima del clic; con ogni altra scelta è scritto che non è misurato.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Nessun DDL.

## 9. Documentazione

- `doc/guide/valutazione.md`, saldo atteso intorno a zero:
  - § 1: la riga `leverBasis` (ogni lente dal contratto 5), la riga `dcf` (anche da una lente), la riga `contract` («5 since a lens declares its levers»);
  - § 2.9: le attese di durata; una frase: le cifre scritte nell'app (`deepValueWithLensesCost`, `deepValueAloneCost`, `analystRunAllCost`) vengono da queste misure e compaiono solo su `MEASURED_COST_SETTINGS`;
  - § 3, l'apertura: le lenti partono alla fine dell'analisi, o dalla pagina salvata;
  - § 3.1: «A lens block has `units`, a `bridge` per scenario, `costOfCapital`, `leverBasis` when its method applies a multiple and `dcf` on a DCF; no `sensitivity`, no `dividends`»; via «it does not redo it», «On demand only … never auto-run» e «The live `/analyze` panel runs no review»; via «the notes' prose still does not reach the lenses», al suo posto le note web;
  - § 3.2: `FINAL_CARD_GATES` con la leva e il DCF su ogni profilo (metodi e `justified_ptbv` restano di banche e assicurazioni).
- `doc/guide/dataset.md` § 5.1, +0 righe: `lever_basis`, via «a lens outside a bank or an insurer», al suo posto «a lens saved before contract 5»; lo stesso su `dcf_recompute`; l'elenco dei riparabili.
- `doc/guide/analisi-salvate.md`, +0 righe: la pill «lenses to run» nella riga «Compact card».
- `README.md`, le due voci «Analyst Panel», +0 righe: le lenti partono di default alla fine dell'analisi, e si lanciano anche dalla pagina salvata.
- `CLAUDE.md` § Not yet present: si tolgono «The web update's qualitative notes do not reach the lenses» e «A lens declares no `dcf`…» (D-224), −2 righe, circa −325 caratteri; «Last Updated» riscritta, saldo intorno a zero.
- `AGENTS.md`: nessuna riga nuova.
- Indice: regola 8, «la 12b rigenera i casi (3) e (4), e lascia identici (5) e (6)»; T-222 con le precisazioni; C-35: `LensContext` guadagna `updateNotes: string` e `notesDate: string`; C-48 (**La partenza delle lenti**): `useDeepValueRun({ onDone?: (row: SavedAnalysis) => void })`; `AnalystPanel` è un `forwardRef` con `{ runAll(): void }` e le prop `initialAiSettings?: AiSettings`, `language?: string`, `onRunningChange?: (isRunning: boolean) => void`; `AnalystSlot` è un `forwardRef` con `{ runIfIdle(): boolean }` e la prop `onStateChange(angle, kind)`; `VALUATION_CONTRACT = 5`; `MEASURED_COST_SETTINGS` e `isCostMeasured(settings: Pick<AiSettings, "model" | "effort">): boolean` in `types/ai-settings.ts`. Nasce qui; la usano la 15 (`MEASURED_COST_SETTINGS`, che porta a Opus 5.6 e divide nelle voci `alone` e `lenses`; `isCostMeasured`, che prende anche la cifra chiesta; la cifra di `deepValueAloneCost`), la 17 (la voce `lenses` e le cifre di `deepValueWithLensesCost`, `deepValueAloneCost` e `analystRunAllCost`), la 18 (`runAll`, `runIfIdle`, `onStateChange`), la 19a (la pill `lensesToDo` e il pulsante `analystRunAll`, che su un'analisi superata non si mostrano), la 24 (il pannello montato dal vivo e il dataset letto con `fetchDataset`), la 13a (il contratto, che porta a 6).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Il dataset in testa a un prefisso comune fra report e lenti | 18 |
| Le durate e i costi veri del pannello con le leve, e le tre cifre scritte nell'app | 17 (le sei run di riscontro) |
| Il modello misurato portato a Opus 5.6 (`MEASURED_COST_SETTINGS`) | 15 per l'analisi senza lenti (`alone`), 17 per le cifre con le lenti (`lenses`) |
| La scheda dei controlli su una riga aperta con `?resume=` | 24 |
| Più campioni per lente | chiusa dalla 09e (T-112): la lente resta un campione |
| L'avviso «lenti da fare» nel prossimo passo | chiuso per scelta (23d): lo dicono già la pill «lenti da fare» su `/analyses` e il pulsante sulla pagina dell'analisi |

---

`/implementa doc/evoluzioni/12b-lenti.md` · Opus 5.6 · medium · L · cambia il contratto del risultato (da 4 a 5), i prompt delle lenti e la catena del pannello dal vivo.
