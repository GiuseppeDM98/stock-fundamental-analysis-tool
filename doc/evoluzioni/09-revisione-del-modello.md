# 09 — Revisione del modello di valutazione

> **Stato**: documento di revisione, scritto il 2026-11-29 (branch `docs/model-review`). Non è una spec: non si implementa. Le sue proposte vivono nelle spec `09a`…`09g` (otto dalla lettura adversariale del 2026-11-29: la 09d è divisa in `09d1` e `09d2`, D-189); la sessione che implementa l'ultima, la 09g, porta nelle guide ciò che di questo documento deve restare e lo cancella nel suo commit (dal 2026-12-17).

Questo documento risponde alle nove domande dell'owner sul modello, dalla prima chiamata all'ultimo numero a video, con le prove del giro dei ticker del 2026-11-28 (indice § 3.20). Separa ciò che i dati provano dalle ipotesi. Le decisioni che ne escono sono in `00-INDICE.md` § 3.21 (D-177…D-188), le scelte adottate in § 4 (T-80…T-98), i contratti in § 6 (C-28…C-34).

## 1. Le prove e dove stanno

Le cifre delle run non stanno nel repo. Stanno in `Documents\stock-analysis-runs\giro-2026-11-28\`:

| File | Che cosa contiene |
|---|---|
| `<TICKER>-run<N>.json` (25) e `<TICKER>-research.json` (5) | le righe esportate, la telemetria per richiesta, gate e verdetto ricalcolati col codice dell'app |
| `confronto.mjs` → `confronto.json`, `confronto.md` | il confronto fra le cinque run di ogni ticker |
| `rilievi.md` | i 30 rilievi del giro, R-1…R-30 |
| `revisione.mjs` → `revisione.json` | le misure di questa revisione: leve una alla volta, P/B giustificato, scenari, mediana di k run, lenti, dividendi, costi, note web |
| `revisione2.mjs` → `revisione2.json` | ribasso da base a ribassista, regola del margine simulata, ordine delle lenti, token per fase |
| `lettura-<TICKER>.json` (5), `letture.mjs` → `letture.json` | la lettura a schema fisso dei 25 report e delle 15 critiche, e i suoi conteggi |

Ogni cifra di questo documento esce da uno di quegli script. I testi sono stati letti da cinque lettori a schema fisso; ciò che ne deriva è contato da `letture.mjs`. Dove un numero viene da una lettura e non da un conto, è scritto.

I cinque ticker: CE.MI (banca), G.MI (assicurazione), ENAV.MI (concessione regolata), RACE.MI (industriale di qualità), ZEST.MI (holding micro-cap). Cinque run Deep Value per ticker su un solo dataset, le tre lenti sulla prima run, Opus 5.5 a `high`, margine di sicurezza 25 %.

## 2. Le nove risposte

### 2.1 Da dove viene la varianza (R-4, R-9, R-10, R-11, R-12, R-25)

**Fatti.**

- Il valore intrinseco base si muove fra le cinque run del 19,0 % (CE.MI), 17,7 % (G.MI), 9,6 % (ENAV.MI), 29,4 % (RACE.MI), 12,4 % (ZEST.MI). Il verdetto cambia in una run su cinque su CE.MI e su G.MI.
- Muovendo una leva alla volta attorno alla mediana, sulle run col metodo più frequente:

| Ticker | Leva che pesa | Le altre |
|---|---|---|
| CE.MI | multiplo P/B 19,3 % | patrimonio 0,2 %, azioni 0,4 % |
| G.MI | multiplo P/B 27,9 % | patrimonio 8,4 % (una run toglie le minoranze dal patrimonio) |
| ENAV.MI | multiplo EV/EBITDA 6,5 % (quattro run) | debito netto 2,8 %; la quinta run cambia metodo (DCF) |
| RACE.MI | valore d'impresa del DCF 30,2 % | debito netto 3,3 % |
| ZEST.MI | NAV 12,4 % | debito netto 2,2 % |

- Su CE.MI il multiplo è la formula (ROE − g)/(Ke − g) coi numeri scritti nel testo, in 4 run su 5. Variando solo il Ke il multiplo si muove del 15,1 %, solo il ROE del 13,7 %, solo g dell'1,5 %.
- Su RACE.MI il WACC (7,5 %) e la crescita finale (3 %) sono identici nelle cinque run. Cambia la crescita iniziale dei flussi, dal 6 al 10 %, e ordina i valori d'impresa da 43,5 a 52,1 mld. Cambia anche la base del flusso: consolidato, industriale, FCFF.
- Su ZEST.MI cambiano lo sconto sul portafoglio (20, 25, 30 %) e il modo di contare i costi di struttura (da 3,0 a 8,3 mln, un metodo diverso in ogni run).
- Il debito netto del ponte e il numero di azioni pesano al più il 3,3 %.
- Le probabilità sono 25/50/25 in 21 run su 25 (ZEST.MI 20/50/30 in quattro) e sono motivate nel testo in 6 run su 25. Il valore atteso sta entro il ±4 % dal base, tranne ZEST.MI (fino a −9,9 %).

**Ipotesi.** Una parte del beta viene dalla nota web, che ogni run rifà (R-25): quanta varianza venga dalla nota e quanta dalla valutazione i dati non lo dicono. La chiude la run di confronto della 09c, dove cinque valutazioni leggono la stessa nota.

### 2.2 Costo del capitale e multipli (R-8, R-9, R-28)

**Fatti.**

- Il testo scrive tasso privo di rischio, premio di mercato e beta come numeri in 22 run su 25 (ZEST.MI 2 su 5). Il JSON porta solo `assumptions.wacc`, `roic`, `terminalGrowth`: nessun gate può rifare il conto.
- `assumptions.wacc` è vuoto in 3 run su 25 (G.MI due, ZEST.MI una) e sui finanziari contiene il Ke.
- Il tasso privo di rischio è il BTP a 4,32–4,34 ovunque. Il premio di mercato è 5,5 in 16 run su 22; su RACE.MI è 4,5–5,0.
- Il beta cambia: G.MI 0,66–0,85, RACE.MI 0,66–0,78, ZEST.MI 1,0–1,5.
- Su RACE.MI il WACC è 7,5 in cinque run su cinque con beta e premio diversi: i pezzi si compensano.
- Su G.MI la formula del P/B giustificato ridà il multiplo usato in 2 run su 5 (in una dà 2,13 contro 1,68 usato; una run non scrive la formula).
- Su ENAV.MI il multiplo è la mediana storica propria (9,4x) in quattro run e 10,0x in una.

**Ipotesi.** Fissare tasso e premio nel codice e il beta nella nota web toglie una parte della dispersione del Ke; il ROE normalizzato e la crescita dei flussi restano giudizi del modello.

### 2.3 Scelta del metodo (R-4, R-5, R-6, R-7)

**Fatti.**

- Il prompt sceglie il metodo per settore, da un elenco (`lib/ai/deep-value-prompts.ts`, «Step 1»).
- Il metodo primario è lo stesso nelle cinque run su 4 ticker. Su ENAV.MI è un DCF in una run e EV/EBITDA in quattro; quattro run scrivono che il metodo naturale sarebbe EV/RAB e che la RAB manca nel dataset.
- Il metodo di controllo cambia su CE.MI (P/E in 2 run, DDM in 3) e su G.MI (DDM in 4, Residual Income in 1). Su CE.MI il gate `cross_check` è verde col P/E e rosso col DDM (−35, −38, −42 %): cambia col metodo, non col titolo.
- Su RACE.MI il DCF e il suo controllo a multipli distano del 36–82 % in cinque run su cinque. Il prezzo (376,65) e le tre lenti (356,70–401,50) stanno dalla parte del controllo.
- Nessun report di RACE.MI scrive i flussi anno per anno né il peso del valore finale: il valore d'impresa di un DCF oggi è un numero dichiarato, che il codice non può rifare.

**Ipotesi.** Quale dei due metodi abbia ragione su RACE.MI i dati non lo provano. Provano che il modello preferisce sempre il primario, che il gate rosso non ha conseguenze e che il lettore non lo vede nel verdetto.

### 2.4 Dividendi (R-5, R-13)

**Fatti.**

- Dove il DDM è stato il metodo di controllo: CE.MI −35…−42 % dal P/B (distribuisce il 41 % dell'utile), G.MI −12…+19 % (53–60 %), ENAV.MI +4…+18 % (paga 157 mln contro un flusso di cassa di 60, 199, 264 mln negli ultimi tre esercizi).
- Un Gordon su CE.MI, col Ke e la crescita dichiarati, dà 11,40–16,26 contro 16,93–20,52 del P/B.
- Il rendimento implicito dal prezzo (rendimento atteso più crescita) non è calcolato in nessuna delle 20 run di titoli che pagano. Con la crescita a tre anni del sentiero: G.MI 12,0–13,1 % contro un Ke di 8,5–9,0; RACE.MI 7,7–11,4 contro 7,5; CE.MI 7,0–8,9 contro 9,3–10,5; ENAV.MI 5,5–8,7 contro 7,0–7,7.
- Il sentiero del dividendo è legato agli utili dello scenario in 8 run su 20 (RACE.MI 5 su 5, gli altri 1 su 5).
- La copertura dal flusso di cassa non si calcola su 3 ticker: al dataset manca il dato.

**Ipotesi.** Una crescita a tre anni non è una crescita perpetua: il confronto col Ke è leggibile solo se il modello dichiara la crescita di lungo periodo del dividendo.

### 2.5 Margine di sicurezza e scenari (R-11, R-12)

**Fatti.**

- Col 25 % fisso il prezzo d'acquisto base sta sotto il valore intrinseco ribassista in 13 run su 25 (CE.MI 4, G.MI 2, ENAV.MI 4, RACE.MI 3, ZEST.MI 0).
- Il ribasso da base a ribassista è, di mediana, 22,2 % (CE.MI), 26,1 % (G.MI), 19,7 % (ENAV.MI), 23,8 % (RACE.MI), 49,1 % (ZEST.MI).
- L'ampiezza degli scenari, (bull − bear)/base, va da 24 a 64 % sui quattro titoli maggiori e da 84 a 112 % su ZEST.MI.
- I report giudicano il 25 % «non cosmetico» su quattro ticker e insufficiente o al limite su ZEST.MI in 3–4 run su 5. Mai troppo alto.
- La distanza fra la run più bassa e la più alta va da −8,9 % (ENAV.MI) a −25,2 % (RACE.MI).
- Nessun gate entra nel verdetto, nel consenso o nel segnale (nessun file di `lib/report/` o `lib/stocks/` importa `postcheck`).
- Cinque punti di margine spostano il prezzo d'acquisto del 6,7 %.

**La regola decisa (D-177, D-185), simulata sulle 25 run** con le sole misure del codice (`revisione2.mjs`, blocco «Regola del margine decisa»): CE.MI 20–25, G.MI 20–25, ENAV.MI 15–20, RACE.MI 25–30, ZEST.MI 30. Nessun verdetto cambia rispetto al 25 fisso, in 25 run su 25. Sulla run mediana di ogni ticker: CE.MI 25 (base 18,84, prezzo d'acquisto 14,1), G.MI 20 (40,5 → 32,4), ENAV.MI 15 (4,74 → 4,03), RACE.MI 30 (248 → 174), ZEST.MI 30 (0,1212 → 0,0848). I due giudizi dichiarati dal modello possono aggiungere fino a 10 punti: nella simulazione non ci sono.

### 2.6 Le tre lenti (R-14…R-18, R-27)

**Fatti.**

- **Personaggio.** Lo Scettico sta sotto il report in 2 casi su 5 (ENAV.MI, ZEST.MI). L'Ottimista sta sopra lo Scettico in 4 su 5 (non su ZEST.MI). Il prezzo di soglia dello Scettico coincide col suo ribassista in 3 casi su 5.
- **Indipendenza.** Il metodo della lente è diverso da quello del report in 10 casi su 15. 11 lenti su 15 cadono dentro l'intervallo delle cinque run: si comportano come altre estrazioni dello stesso modello.
- **Revisioni.** 13 lenti su 15 restano entro lo 0,6 % dopo aver letto il report; 6 su 15 dichiarano revisioni. È l'effetto voluto della regola contro l'ancoraggio (un numero cambia solo citando un fatto o un errore di conto che la lente non aveva).
- **Critica.** Dei 135 punti delle 15 critiche, 27 portano un fatto nuovo, 53 riaprono una leva, 28 discutono il metodo, 22 sono accordo, 5 toccano il dataset.
- **Fatti nuovi.** Ogni lente porta da 1 a 10 fatti assenti dal report (letti, non contati da script): su G.MI il buyback chiuso e il voto MPS, su CE.MI l'offerta su BdM, su ENAV.MI il rientro del balance 2027.
- **Gate.** L'orizzonte è rosso su 5 terne di lenti e nessuna lo ripara: la lente non vede i gate sui propri numeri.
- **RACE.MI.** Le lenti usano i multipli (21,8–24x) e danno 356,70–401,50; il loro DCF di controllo dà 294,90–300; il report 216–289. Il consenso sta al +38,7 % dalla mediana delle cinque run.
- **Centro.** Il consenso dista dalla mediana a cinque da −4,3 a +7,7 % sugli altri quattro ticker; la media di altre quattro run dista da −0,4 a +1,6 %.
- **Costo.** Tre lenti costano 2,07–3,14 $ contro 1,06–1,42 $ dell'analisi; confronto e finale costano 0,40–0,54 $ a lente.

**Ipotesi.** Quanto cambi una lente rifatta sullo stesso report non è misurato (R-27): una lente per ticker. Chiuso dalla run di confronto della 09e (2026-12-25): fra lo 0,1 e il 7,8 %, entro la dispersione dei campioni.

### 2.7 Ricerca e dataset (R-10, R-19, R-20, R-24)

**Fatti.**

- I gate non calcolabili sono 7 su 17 su CE.MI e G.MI, 6 su ZEST.MI, 4–6 su ENAV.MI, 4 su RACE.MI.
- Per una banca il codice deriva un EBITDA (`ebit + D&A`, `lib/ai/research-to-dataset.ts`) che non ha senso; per un'assicurazione entrano EV/EBITDA e rendimento del flusso di cassa del provider. Nessuna run li usa come argomento (0 volte su CE.MI e G.MI), ma occupano le righe e i gate.
- Il dataset di ZEST.MI porta la media ponderata delle azioni (160,5 mln); tutte e cinque le run usano 198,1 mln, le azioni di fine 2025 dopo l'aumento di capitale.
- Il debito netto del ponte si scosta dal dato più recente: su ENAV.MI 10, 75, 5, 25, 76 contro 54,3 mln al 30 settembre, che sta nelle note web di 3 run su 5; su RACE.MI una run usa il perimetro industriale (cassa netta di 200) e quattro il consolidato (1.100–1.200).
- Al dataset di ENAV.MI manca la RAB.

**Ipotesi.** Un secondo dataset dello stesso ticker può cambiare il risultato quanto una seconda run (R-24): non è misurato, un dataset per ticker.

### 2.8 La mediana di più run (D-121; R-12, R-23, R-29)

**Fatti.** Dispersione della mediana di k valutazioni, su tutte le combinazioni delle cinque run:

| k | CE.MI | G.MI | ENAV.MI | RACE.MI | ZEST.MI | Verdetti diversi dalla mediana a cinque |
|---|---|---|---|---|---|---|
| 1 | 19,0 % | 17,7 % | 9,6 % | 29,4 % | 12,4 % | CE.MI 1/5, G.MI 1/5 |
| 2 | 12,2 % | 13,1 % | 9,0 % | 17,0 % | 9,8 % | nessuno |
| 3 | 5,4 % | 8,4 % | 8,5 % | 4,6 % | 7,2 % | nessuno |
| 4 | 2,7 % | 4,2 % | 4,2 % | 2,3 % | 3,6 % | nessuno |

- Una valutazione costa 0,24–0,35 $ e dura 81–129 s di mediana (177 s il massimo, su RACE.MI). È una richiesta sua.
- La prima metà del report arriva a 14.581 token d'uscita su 16.000 (sopra 13.000 in 8 run su 25); la seconda metà non supera 11.374.
- Costi e durate sono a listino e da localhost (R-29).

**La decisione (D-179).** Cinque valutazioni sulla stessa nota web, vale la run mediana: 0,96–1,40 $ in più per analisi.

### 2.9 Che cosa vede l'investitore (R-6, R-17, R-21, R-22)

**Fatti.**

- La pagina dell'analisi salvata e il pannello live non mostrano verdetto, consenso o segnale: solo la distanza dal prezzo d'acquisto del report.
- Il riepilogo per ticker (`buildTickerSummary`) lo usano solo l'Advisor e l'hub. `/analyses`, la watchlist e il digest ricompongono a mano la stessa lettura; la lista del portafoglio calcola in linea, sul solo report e senza il controllo della valuta.
- La risalita all'intrinseco è riscritta in linea in quattro file. La distanza dal prezzo d'acquisto ha due definizioni. Il filtro «sotto il valore» usa `<` dove il verdetto usa `<=`.
- Tutti i valori per azione sono a due decimali, su stime che si muovono del 9,6–29,4 % fra una run e l'altra.
- Il testo del report coincide col JSON in 25 run su 25, con le sezioni in ordine: lì non c'è nulla da curare.

## 3. L'esito di ogni rilievo

| Rilievo | Che cosa dice | Esito |
|---|---|---|
| R-1 | `basis_unverifiable` nominava l'input sbagliato | chiuso nel giro (D-176) |
| R-2 | un DCF che dichiara l'EV come driver era letto come ponte su EBITDA | chiuso nel giro (D-176); il contratto del DCF va alla 09b |
| R-3 | `processi-collaudo.mjs` cadeva su una freccia | chiuso nel giro, in `claude-config` |
| R-4 | il metodo primario cambia su ENAV.MI | 09f (metodo per profilo); la RAB nel dataset alla 09g |
| R-5 | il metodo di controllo cambia, e con lui il gate | 09f (controllo per regola, DDM sopra soglia) |
| R-6 | su RACE.MI DCF e controllo distano del 36–82 % | 09b (i flussi dichiarati), 09d1 (alza il margine), 09d2 (abbassa l'affidabilità) |
| R-7 | un DCF dichiara l'EV, non ciò che lo genera | 09b (`dcf` nel JSON, gate `dcf_recompute`) |
| R-8 | il costo del capitale dichiarato oscilla o manca | 09b (`costOfCapital`, gate `cost_of_capital`) |
| R-9 | dove il metodo è un multiplo, la dispersione è nel multiplo | 09b (`leverBasis`, gate `lever_basis`), 09c (mediana) |
| R-10 | debito netto e azioni del ponte cambiano fra le run | 09b (fatti strutturati della nota web), 09g (azioni di fine periodo) |
| R-11 | probabilità quasi costanti | nessuna cura: il valore atteso sta entro il ±4 % dal base su quattro ticker e non entra in nessuna decisione; la 09d1 le toglie dai fattori del margine |
| R-12 | il base si muove del 9,6–29,4 %, il verdetto cambia | 09c (cinque valutazioni, mediana) |
| R-13 | sentiero del dividendo stabile, copertura non calcolabile su 3 ticker | 09f (sentiero pagabile per scenario), 09g (righe dei finanziari) |
| R-14 | le lenti si muovono poco dopo il report | nessuna cura: è l'effetto della regola contro l'ancoraggio; la 09e le toglie dal numero |
| R-15 | il gate dell'orizzonte rosso sulle lenti, mai riparato | 09e (la lente riceve i gate sui propri numeri) |
| R-16 | l'Ottimista sotto lo Scettico su ZEST.MI | 09e (le lenti sono un intervallo, non un ordine) |
| R-17 | lenti vicine fra loro, lontane dal report su RACE.MI | 09e (fuori dal numero, abbassano l'affidabilità) |
| R-18 | il prezzo di soglia dello Scettico è il suo ribassista | 09e (gate `kill_price` esteso) |
| R-19 | la copertura del dataset decide quanti gate si calcolano | 09g (gate per profilo, righe dei finanziari, RAB) |
| R-20 | dati del provider senza senso per il settore | 09g |
| R-21 | due decimali su cifre che si muovono di decine di punti | 09d2 (tre cifre significative, l'intervallo) |
| R-22 | il testo del report coincide col JSON | nessuna cura: funziona |
| R-23 | la prima metà del report al 91 % del tetto | 09c (la sezione 5 passa alla seconda metà) |
| R-24 | un dataset per ticker | limite dichiarato; diventa una richiesta alla pianificazione (§ 6) |
| R-25 | le cinque run non hanno lo stesso input | la run di confronto della 09c (cinque valutazioni, una nota) |
| R-26 | un modello, un giorno | limite dichiarato: nessuna misura prevista |
| R-27 | le lenti sono un campione di uno | la run di confronto della 09e |
| R-28 | ciò che il JSON non dichiara non si misura | 09b |
| R-29 | costi a listino, durate da localhost | limite dichiarato; Vercel si misura a fine serie (D-123) |
| R-30 | i gate di due run ricalcolati dopo una correzione | chiuso nel giro |

## 4. Le proposte, in ordine di valore

Ogni proposta dice il problema misurato, come si verifica e quanto costa per analisi. Dove due proposte curano la stessa dispersione, si prova prima quella che costa meno e rende la dispersione attribuibile: i pezzi dichiarati (09b) prima della mediana (09c).

| # | Proposta | Problema misurato | Come si verifica | Costo per analisi | Spec |
|---|---|---|---|---|---|
| 1 | Un solo punto di lettura per verdetto, prezzo d'acquisto, intervallo delle lenti e affidabilità | cinque superfici ricompongono a mano; due definizioni di distanza; `<` contro `<=`; la pagina dell'analisi senza verdetto (§ 2.9) | test: ogni superficie mostra lo stesso verdetto dello stesso seed; nessuna run AI | nessuno | 09a |
| 2 | Costo del capitale, leva e flussi del DCF dichiarati nel JSON; il codice rifà il conto; tasso, premio e beta fissati | R-7, R-8, R-9, R-10, R-28: i pezzi stanno nel testo in 22 run su 25 e mai nel JSON; su RACE.MI il WACC è 7,5 con pezzi diversi | run di confronto su CE.MI e RACE.MI col dataset esportato: `costOfCapital` completo, i tre gate nuovi calcolati; su RACE.MI il premio passa da 4,5–5,0 a 5,5 | nessuna richiesta in più | 09b |
| 3 | Cinque valutazioni sulla stessa nota web, vale la run mediana | R-12: 9,6–29,4 % di dispersione, il verdetto cambia in 1 run su 5 su due ticker | run di confronto su CE.MI e RACE.MI: la dispersione dei cinque campioni contro 19,0 e 29,4 % del giro (chiude R-25) | +0,96–1,40 $; nessun secondo in più | 09c |
| 4 | Il margine di sicurezza calcolato dal codice, l'affidabilità accanto al verdetto, tre cifre significative | § 2.5: il 25 % copre il ribassista in 13 run su 25 ed è insufficiente su ZEST.MI; nessun gate entra nel verdetto; R-21 | run di confronto sui cinque ticker senza richieste nuove dove basta il JSON esportato; una run reale su ZEST.MI: margine atteso 30–40 | nessuno | 09d1, 09d2 |
| 5 | Le lenti fuori dal numero, coi gate sui propri numeri | R-15…R-18: consenso al +38,7 % su RACE.MI; orizzonte rosso mai riparato | pannello ripetuto su CE.MI e RACE.MI (chiude R-27) | nessuno in più per analisi | 09e |
| 6 | Il metodo per profilo; il controllo per regola; rendimento implicito e sentiero pagabile | R-4, R-5, R-13: il metodo cambia su ENAV.MI, il controllo su CE.MI e G.MI | run di confronto su ENAV.MI e CE.MI: stesso metodo primario e stesso controllo nei cinque campioni | nessuna richiesta in più | 09f |
| 7 | Il profilo finanziario e le righe del dataset che mancano | R-19, R-20, R-10: 7 gate su 17 non calcolabili sui finanziari; azioni di ZEST.MI; RAB di ENAV.MI | ricerca rifatta su CE.MI e ENAV.MI: righe nuove presenti, gate non calcolabili in calo | una ricerca per ticker, come oggi | 09g |

## 5. I limiti che restano

- Un modello (Opus 5.5 a `high`), un giorno, un sabato a Borsa chiusa (R-26).
- Un dataset per ticker (R-24).
- Cinque ticker di Borsa Italiana: nessun titolo in un'altra valuta, nessun ciclico delle materie prime.
- Le soglie della regola del margine e dell'affidabilità sono scelte dell'owner (D-185, T-89), simulate sulle 25 run: non sono misure.
- Costi a listino, durate da localhost (R-29).

## 6. Richieste alla sessione di pianificazione

Non sono decise qui: sono domande che questa revisione apre e che toccano il prodotto, non il modello.

1. **Che cosa fa l'Advisor di un verdetto poco affidabile** (R-6, R-17). Dalla 09d2 il riepilogo per ticker porta l'affidabilità: il prompt dell'Advisor può ignorarla, citarla, o non consigliare su un verdetto ad affidabilità bassa. **Decisa il 2026-11-29 (D-196)**: la cita, e non consiglia un acquisto su un verdetto ad affidabilità bassa senza dirlo.
2. **Lo storico dei dataset per ticker** (R-24). Oggi una ricerca nuova rifà tutto e un dataset salvato si riusa per 7 giorni. Per sapere quanto un dataset sposta il risultato servono due dataset dello stesso ticker confrontabili.
3. **Quando un'analisi è superata** (R-12, R-25). Con cinque valutazioni un'analisi costa di più: serve una regola che dica quando rifarla (nuovi risultati, prezzo fuori dall'intervallo, età).
4. **Il costo del pannello delle lenti** (§ 2.6). Fuori dal numero, le tre lenti costano 2,07–3,14 $ per una critica e un intervallo: quante lenti, e se di default.
5. **Il tasso privo di rischio di un gruppo globale quotato a Milano** (R-6). Le tre lenti di RACE.MI indicano BTP contro Bund come leva principale; la regola di oggi è il Paese della società. **Decisa il 2026-11-29 (D-202)**: il decennale del Paese della borsa e della valuta di quotazione.
6. **Un secondo modello** (R-26). Se la dispersione misurata è del modello o del metodo si vede solo rifacendo un ticker su un altro modello.
7. **Un profilo per immobiliari e fondi** (09g § 10). I profili sono quattro e una società immobiliare o un fondo quotato cade oggi in `holding` (NAV). Se un ticker dell'owner lo chiede, serve dire se basta o se ne nasce un quinto, con le sue righe del dataset.
