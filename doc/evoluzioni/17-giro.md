# 17 — Il giro: 33 titoli a lotti col comando, i rilievi, le correzioni, le sei run di riscontro

> **Stato**: da implementare (scritta il 2026-12-26). È una spec **a lotti** (T-214), l'unica eccezione alla regola 15: vive finché il giro non è finito.
> **Dipende da**: 10, 11, 12a, 12b, 13a, 13b, 14 unite per i lotti (il comando, l'esito «non so valutarla», le lenti di default, i cinque profili); 15, 16a, 16b, 18 unite per le sei run di riscontro. **La usano**: 18 (parte dopo le correzioni), 20 (la sesta misura), 25.

L'owner baserà degli investimenti su queste analisi (punto 8): non devono essere precise al centesimo, ma non possono sbagliare in silenzio. Il giro cerca gli errori silenziosi su decine di titoli veri, senza spendere sull'API, e corregge le cause.

## 1. Il problema oggi

1. **Il modello è stato provato su cinque titoli** (il giro del 2026-11-28: cinque run ciascuno, sull'API). Le correzioni delle 09 e delle spec 11…14 non sono mai state viste su un titolo che non fosse uno di quei cinque.
2. **Molti casi non sono mai passati dall'app**: esercizio che non chiude a dicembre, due categorie di azioni, bilancio in dollari e quotazione in euro, quotazione in pence, patrimonio netto negativo, perdite, fusioni e raggruppamenti nella serie, holding, immobiliare, assicurazione danni, gestore del risparmio, società con pochi anni di bilanci, micro-cap.
3. **Il prezzo di mercato non è la risposta giusta**: un'analisi che dice 60 dove il mercato dice 100 non è per questo sbagliata. Serve un modo di misurare la qualità che non guardi il prezzo (T-219).
4. **Una prova sull'API costa**: una run intera (ricerca, analisi, lenti) vale 5–7 $ a listino. Col comando (10) gira sull'abbonamento.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| G1 | Il lotto 0 (un titolo) è fatto, letto, e ha misurato il consumo di un titolo: da lì si decide quanti titoli stanno in una sessione | `prove/consumi.jsonl`; `giro-2/misure.md`; la frase nella riga A10 dell'indice |
| G2 | Ogni titolo dei lotti 1–5 ha: un dataset, un'analisi finita (con le tre lenti, o «non so valutarla»), l'export, e la sua lettura con le cinque misure; oppure è fra i `fermati` col suo rilievo (§ 4.1) | `giro-2/letture/<TICKER>.md`, una per titolo; `fermati` in `lotti.json` |
| G3 | Ogni scarto è un rilievo numerato con tipo, causa e spec che lo corregge; nessun titolo è corretto a mano | `giro-2/rilievi.md` |
| G4 | Dopo ogni tornata di correzioni (al più due) si rifanno i titoli toccati e 3–4 mai visti | i lotti `c1`, `c2` in `lotti.json`; le letture |
| G5 | **Il giro è finito** quando sui titoli mai visti dell'ultima tornata non passa nessun errore silenzioso (D-241) | `giro-2/rilievi.md`: nessun rilievo di tipo «errore silenzioso» aperto su quei titoli |
| G6 | Ciò che resta aperto quando le tornate si chiudono, a `c1` o a `c2`, è un limite dichiarato: nella guida e in un riquadro «limiti noti» sulla pagina dell'analisi | la spec del riquadro (§ 4.6), unita |
| G7 | Le sei run di riscontro sull'API sono fatte: ogni richiesta sotto i 240 s, nessun errore silenzioso che non sia corretto o dichiarato come limite, il costo misurato | `giro-2/riscontro.md`; la frase nell'indice |
| G8 | Nel repo non entra una cifra di un titolo vero | il diff di ogni sessione di lotto tocca la sola riga A10 dell'indice, con una frase senza cifre di titoli |

## 3. Decisioni

- **Dell'owner**: D-225 (col comando, non con l'API; database isolato; prove fuori dal repo; si corregge la causa; priorità a Borsa Italiana), D-240 (i 33 titoli e i lotti), D-241 (quando è finito; al più due tornate; i limiti dichiarati), D-242 e D-284 (sei run di riscontro), D-243 (il «secondo modello» lo ereditano il giro e la run della 15).
- **Adottate, ribaltabili**: T-214 (spec a lotti; le correzioni 17a, 17b… scritte da una sessione `/pianifica` breve), T-218 (il database isolato), T-219 (le sei misure), T-248 (i titoli delle run di riscontro si scelgono al lancio).
- **Adottate qui, ribaltabili** (T-260):
  - **Due cartelle fuori dal repo**: `~/Documents/stock-analysis-runs/prove/` è del comando (database, export, consumi, `lotti.json`: spec 10); `~/Documents/stock-analysis-runs/giro-2/` è del giro (`mappa.md`, `rilievi.md`, `misure.md`, `letture/`, `riscontro.md`). La regola 19 dell'indice si precisa così.
  - **La mappa dei casi** (profilo atteso per titolo) è la tabella di § 4.2: l'ha fissata la pianificazione su ciò che le società sono, non su un'analisi. Dove dice «confine» valgono due profili, se la motivazione del classificatore nomina il mestiere giusto.
  - **Un titolo è «fatto»** quando la sua ultima analisi nata dopo l'inizio del lotto è finita con le tre lenti, o è «non so valutarla». Una finita con lenti mancanti si completa con le sole lenti. (Precisa la spec 10, che diceva «finita con le lenti».)
  - **Un titolo è «fermato»** quando due tentativi si sono interrotti per lo stesso motivo (bilanci vuoti o rifiutati, meno di tre valutazioni valide, un difetto del comando): prende un rilievo, `--lotto` lo salta, e G2 accetta il rilievo al posto dell'analisi (§ 4.1). Senza questo esito il lotto lo rilancerebbe a ogni sessione, consumando l'abbonamento.
  - **Le due ricerche indipendenti** (misura 4) si fanno su ENI.MI, CE.MI e TRN.MI: tre profili. La seconda ricerca di TRN.MI e CE.MI si fa senza lenti, a lotto già letto (§ 4.4).
  - **BMPS.MI non ferma il giro**: sta in un lotto suo, e `/deep-value --lotto 5b` si lancia solo dopo il 22-1-2027 e a offerta chiusa, con la lettura di § 4.4. Se il giro si chiude prima che le due condizioni ci siano, resta fuori con una riga nei limiti noti della guida (§ 4.8). Non entra in `c1` o `c2` al posto del suo lotto; ci entra solo come titolo toccato, se a tornate ancora aperte una correzione nasce da un suo rilievo.
  - **Il riquadro «limiti noti» è una spec sua**, scritta dalla sessione di pianificazione che chiude le tornate; se non resta nessun limite il riquadro non nasce e la guida lo dice. Un limite nato dopo, dalle run di riscontro o dal lotto `5b`, lo aggiunge la sessione di chiusura (§ 4.8).

## 4. Come si fa

### 4.1 Le cartelle e `lotti.json`

`prove/lotti.json`, scritto dal lotto 0 e letto da `/deep-value --lotto <N>` (spec 10):

```json
{
  "lotti": {
    "0": ["ENI.MI"],
    "1": ["TRN.MI", "IRE.MI", "A2A.MI", "PST.MI", "ORS.MI", "REVO.MI"],
    "2": ["DAN.MI", "SES.MI", "NWL.MI", "AZM.MI", "ELN.MI"],
    "3": ["STLAM.MI", "TEN.MI", "TIT.MI", "SPM.MI", "IGD.MI", "LTMC.MI"],
    "4": ["ITM.MI", "BDB.MI", "BPE.MI", "EXAI.MI", "GPSY.MI", "CREGAA.MI", "JUVE.MI", "MCD", "ULVR.L"],
    "5": ["CE.MI", "G.MI", "ENAV.MI", "RACE.MI", "ZEST.MI"],
    "5b": ["BMPS.MI"]
  },
  "iniziati": {},
  "fermati": {},
  "profili": { "GPSY.MI": "operating", "CREGAA.MI": "operating", "EXAI.MI": "operating", "ZEST.MI": "holding" }
}
```

`profili` serve a un caso solo: il classificatore risponde che non conosce la società (è già successo su una delle cinque del primo giro), e senza un profilo confermato la corsa non parte (11). In un lotto il comando prende allora il profilo scritto qui e lo salva come scelto dall'utente: l'owner lo conferma approvando questa mappa. Un profilo che il classificatore **decide** diverso dalla mappa non si corregge: è la misura 3.

`--lotto N` scrive `iniziati[N]` (un istante ISO) la prima volta e non lo cambia più; a ogni lancio fa i soli titoli non «fatti» (§ 3). Contano solo le analisi nate dopo `iniziati[N]`: quelle che le spec precedenti hanno lasciato nello stesso database provando il comando (ENI.MI, CE.MI, G.MI, TEN.MI, IGD.MI) non fanno saltare un titolo. Una corsa interrotta da più di un'ora non si riprende (prezzo e nota web sarebbero vecchi senza che niente lo dica: è la finestra di `RUN_RESUME_WINDOW_MS` dell'app): il lotto ne fa una nuova, riusando il dataset se ha meno di sette giorni. I lotti delle tornate di correzione si chiamano `c1` e `c2` e li aggiunge la sessione che scrive le correzioni.

`fermati` tiene i titoli che non arrivano in fondo: `"fermati": { "<TICKER>": "G-<n>" }`. La sessione che legge il lotto, trovato un titolo interrotto, rilancia `--lotto` una volta; se si ferma ancora per lo stesso motivo, scrive il rilievo col motivo e aggiunge il titolo qui. Da lì `--lotto` lo salta e lo nomina nel resoconto, e il titolo non ha le cinque misure: la sua lettura è una riga col numero del rilievo.

### 4.2 La mappa dei casi

Il caso è ciò che il titolo prova; il profilo atteso è la misura 3. Nessuna cifra.

| Lotto | Titolo | Profilo atteso | Il caso |
|---|---|---|---|
| 0 | ENI.MI | operativo | ciclico; minoranze; una controllata uscita dal perimetro; dividendo straordinario |
| 1 | TRN.MI | regolato | rete; cassa compressa dagli investimenti; la RAB va trovata |
| 1 | IRE.MI | confine: operativo o regolato | multiservizi; minoranze che cambiano nel ponte |
| 1 | A2A.MI | confine: operativo o regolato | multiservizi; anni non confrontabili per un'acquisizione |
| 1 | PST.MI | finanziario | più mestieri; banca e assicurazione insieme (il tetto del capitale in eccesso, 13b); azioni di fine anno diverse da oggi |
| 1 | ORS.MI | operativo | un frazionamento che la quotazione mostra e il bilancio no |
| 1 | REVO.MI | finanziario | assicurazione solo danni |
| 2 | DAN.MI | operativo | esercizio a giugno; due categorie di azioni; anticipi dei clienti nella cassa |
| 2 | SES.MI | operativo | esercizio ad aprile; utile prima e dopo i terzi; cifre rettificate |
| 2 | NWL.MI | operativo | utile straordinario; un'acquisizione dentro per pochi mesi |
| 2 | AZM.MI | finanziario | gestore del risparmio: né banca né assicurazione; la scelta del profilo è il caso |
| 2 | ELN.MI | operativo | attività cedute; serie riesposta |
| 3 | STLAM.MI | operativo | ciclico in perdita; attività industriali e finanziarie |
| 3 | TEN.MI | operativo | bilancio in dollari, quotazione in euro (13a) |
| 3 | TIT.MI | operativo | più basi di azioni in due anni; cambio di controllo |
| 3 | SPM.MI | operativo | raggruppamenti di azioni nella serie; una fusione annunciata |
| 3 | IGD.MI | immobiliare | il quinto profilo (14) |
| 3 | LTMC.MI | operativo | una fusione in arrivo; rettificato diverso dal contabile |
| 4 | ITM.MI | holding | holding a sconto sul valore delle partecipazioni |
| 4 | BDB.MI | finanziario | banca piccola |
| 4 | BPE.MI | finanziario | banca dopo un'incorporazione |
| 4 | EXAI.MI | operativo | crescita senza utili |
| 4 | GPSY.MI | operativo | pochi anni di bilanci |
| 4 | CREGAA.MI | operativo | micro-cap; esercizio a giugno; scambi rari |
| 4 | JUVE.MI | operativo | perdite; esercizio a giugno; un aumento di capitale |
| 4 | MCD | operativo | patrimonio netto negativo; dollari |
| 4 | ULVR.L | operativo | quotazione in pence; bilancio in euro |
| 5 | CE.MI | finanziario | confronto col 2026-11-28; un provento una tantum |
| 5 | G.MI | finanziario | confronto; assicurazione composita |
| 5 | ENAV.MI | regolato | confronto; regolata su costi determinati, senza RAB |
| 5 | RACE.MI | operativo | confronto; riacquisti di azioni |
| 5 | ZEST.MI | holding | confronto; in perdita |
| 5b | BMPS.MI | finanziario | dopo il 22-1-2027: un'acquisizione, minoranze, un'offerta |

**Esiti attesi che non sono rilievi**: «non so valutarla» per dati insufficienti su GPSY.MI e CREGAA.MI (meno di tre esercizi); «non so valutarla» per valore non positivo o per valutazioni troppo distanti sui titoli in perdita (JUVE.MI, STLAM.MI, EXAI.MI, ZEST.MI). Lì il rilievo sarebbe il contrario: un prezzo d'acquisto dato con sicurezza. Tre limiti già dichiarati dalle spec precedenti si guardano sui loro titoli: il conglomerato con banca e assicurazione (PST.MI, 13b), l'attivo netto tangibile pubblicato solo per azione (IGD.MI, 14), il gestore del risparmio valutato come una banca (AZM.MI). `TEN` senza `.MI` è un'altra società: il simbolo va scritto intero.

### 4.3 Il lotto 0 (lo lancia `/implementa` su questa spec)

1. Crea `giro-2/` con `mappa.md` (la tabella di § 4.2), `rilievi.md` (vuoto, con l'intestazione di § 4.5), `misure.md`, `letture/`; scrive `prove/lotti.json`.
2. `/deep-value --lotto 0` (un titolo), col sì dell'owner per il consumo sull'abbonamento.
3. Legge il lotto (§ 4.4) e, sul solo ENI.MI, rifà la ricerca una seconda volta (`/deep-value ENI.MI`: di norma il comando fa una ricerca e un'analisi nuove) per la misura 4.
4. Scrive in `misure.md` il consumo di un titolo (token e minuti da `consumi.jsonl`) e da lì la **taglia di una sessione**: quanti titoli stanno in una sessione lasciando un quarto del margine; se un lotto non ci sta, la riga da incollare vale per più sessioni (il comando riprende dai non fatti).
5. Aggiorna la riga A10 dell'indice con la frase «lotto 0 fatto il <data>: <n> rilievi» e si ferma. Non tocca il codice; `ci:local` non serve (niente nel repo cambia oltre l'indice).

### 4.4 Un lotto: lanciarlo e leggerlo

Le righe da incollare, una sessione per lotto (o più, § 4.3 punto 4):

```
/deep-value --lotto 1
```

e, finito il comando, nella stessa sessione:

```
Leggi il lotto 1 come dice doc/evoluzioni/17-giro.md § 4.4, senza toccare il codice.
```

(lo stesso per 2, 3, 4, 5, `c1`, `c2`; per `5b` solo dopo il 22-1-2027 e a offerta chiusa: il comando non controlla né l'una né l'altra, e il giro va avanti senza aspettarlo. I rilievi di `5b` seguono § 4.5; se le tornate sono già chiuse, diventano limiti dichiarati).

**La seconda ricerca dei lotti 1 e 5** (misura 4) si lancia nella sessione che legge il lotto, quando tutti i suoi titoli sono fatti o fermati e le misure 1, 2, 3 e 5 di TRN.MI (nel lotto 5: di CE.MI) sono già scritte, perché una ricerca nuova sposta i documenti della prima in `docs.<data>/`:

```
/deep-value TRN.MI --senza-lenti
```

(nel lotto 5 `CE.MI`). Le misure 1, 2, 3 e 5 valgono sulla prima analisi; la misura 4 confronta le due. Dopo, quel `--lotto` non si rilancia: l'ultima analisi del titolo è senza lenti e il comando gliele aggiungerebbe. Se il titolo è fermato, la seconda ricerca non si fa e la misura 4 lo dice.

**La lettura di un lotto**, per ogni titolo, scrive `giro-2/letture/<TICKER>.md` con le cinque misure:

1. **Le cifre portanti rilette sul documento** da un agente `lettore` che non ha fatto la ricerca. Riceve, dell'ultimo esercizio del dataset: ricavi, EBITDA (o EBIT), utile netto, patrimonio netto, debito netto, azioni, dividendo per azione, e le righe del profilo; per ciascuna la fonte dichiarata e il file scaricato (`out/deep-value/<T>/docs/`, dal registro). Risponde per ciascuna: coincide, non coincide (con la pagina e la cifra letta), non trovata nel documento. Una cifra che non coincide oltre l'1 %, un'unità o una valuta sbagliate, un numero di azioni di un'altra data sono **errori silenziosi** se nessun controllo li ha fermati.
2. **I controlli e le somme rifatti dal codice**: dall'export, i controlli rossi, quelli «non calcolabili» coi loro motivi, l'affidabilità coi suoi motivi. Un controllo rosso che la pagina mostra non è un errore silenzioso: è un rilievo di giudizio se si ripete su più titoli.
3. **Profilo e metodi contro la mappa**: il profilo deciso, la sua motivazione, i due metodi dell'analisi contro quelli che la regola dà per quel profilo.
4. **Lo scarto fra le cinque valutazioni** (`run.samples`: l'intervallo dei valori base sul valore mediano) e i metodi dei cinque. Sui tre titoli delle due ricerche (ENI.MI, CE.MI, TRN.MI): le differenze fra i due dataset, campo per campo sull'ultimo esercizio, e fra i due valori base.
5. **Le domande sul giudizio**, a cui risponde un secondo `lettore` che legge solo il report e la pagina esportata: dice che cosa bisogna credere perché il prezzo di oggi sia giusto? nomina l'ipotesi che ribalta il verdetto? i tre scenari tornano coi numeri della tabella? il margine di sicurezza è spiegato coi suoi fattori? c'è una frase del report che una cifra della pagina contraddice? Ogni «no» è un rilievo di giudizio.

Le letture le coordina la sessione con un workflow in sola lettura (un `lettore` per titolo e per misura dove serve un giudizio, un `verificatore` dietro ogni scarto prima che diventi un rilievo). In fondo alla sessione: i rilievi nuovi in `rilievi.md`, i consumi e gli scarti in `misure.md`, e nella riga A10 dell'indice la frase «lotto N fatto il <data>: <n> rilievi, di cui <m> errori silenziosi».

Per il lotto 5, in più (D-243): accanto alle valutazioni del comando, quelle dell'API sugli stessi cinque titoli, prese dagli export più recenti di ciascuno nella cartella `giro-2026-11-28/` (quelli delle run di confronto delle 09 e della 15, più vicini al contratto di oggi dei `run1…5` del primo giorno, fatti con un margine fisso e un campione solo. Per G.MI un'analisi più recente non c'è: si usano i `run1…5`, l'intervallo è quello dei cinque valori base, uno per run, e il margine non si confronta): metodo e intervallo dei valori base, in `misure.md`. È una misura, non un esito atteso: lo scarto mescola prompt, modello e canale.

### 4.5 I rilievi

`giro-2/rilievi.md`, una riga per rilievo:

| N | Titoli | Tipo | Che cosa | Causa | Spec |
|---|---|---|---|---|---|
| G-1 | … | errore silenzioso / giudizio | il fatto, con la prova (file dell'export, pagina del documento) | la causa nel codice, nel prompt o nei dati | 17a, 17b… oppure «limite dichiarato» |

- **Errore silenzioso** (D-241): un dato, una valuta, un'unità, un numero di azioni, una somma o un metodo sbagliati **senza** che un controllo li fermi o la pagina li dichiari.
- **Giudizio**: tutto il resto che un lettore attento contesterebbe (un'ipotesi non detta, uno scenario che non torna, un profilo al confine).
- Più titoli con la stessa causa stanno in un rilievo solo. Un rilievo senza causa trovata resta aperto e lo dice.
- Nel repo entra il numero del rilievo e la frase con l'esito, mai una cifra né il nome di un titolo accanto a un valore (regola 19).

### 4.6 Le correzioni

Finiti i lotti 1–5, una sessione `/pianifica` breve («scrivi le correzioni del giro: `giro-2/rilievi.md`») legge i rilievi aperti e scrive **una spec per causa** (17a, 17b…), ciascuna con: i rilievi che chiude, la causa con la prova sul codice, la correzione, il test che la tiene, e i titoli da rifare. Le registra nell'indice (§ 5, § 4) come ogni spec. Poi:

1. Si implementano, una per sessione, col piccolo controllo della regola 18.
2. La sessione che scrive le correzioni aggiunge a `lotti.json` il lotto `c1`: i titoli toccati più 3–4 **mai visti**, scelti allora fra i titoli di Borsa Italiana dei profili che le correzioni hanno toccato (l'owner può cambiarli prima del lancio). Toglie da `fermati` i titoli che la correzione riguarda e li mette fra i toccati; lo stesso vale per `c2`.
3. `/deep-value --lotto c1` e la sua lettura. Se sui mai visti non passa nessun errore silenzioso, il giro è finito (G5). Altrimenti una seconda tornata, uguale (`c2`), ed è l'ultima.
4. Ciò che resta aperto quando le tornate si chiudono, a `c1` o a `c2`, diventa un **limite dichiarato**: una riga in `doc/guide/valutazione.md` § 1.5 (il perché e su quali società) e una voce del riquadro «limiti noti» della pagina dell'analisi. La stessa sessione di pianificazione scrive la spec del riquadro (`17-limiti-noti`): un elenco tipizzato di limiti, ciascuno con la condizione che lo fa comparire su un'analisi (profilo, metodo, un avviso del dataset), mostrato sotto la scheda dei controlli; se l'elenco è vuoto il riquadro non nasce.

### 4.7 Le sei run di riscontro (dopo la 15, la 16a, la 16b e la 18)

Sull'API, dall'app avviata sull'ambiente isolato (`WORKFLOW.md § 3`, porta 3200), col sì dell'owner e il costo detto al lancio (31–43 $ a listino più un terzo per i tentativi falliti, D-284). Sei titoli del giro, scelti al lancio (T-248): uno per profilo (operativo, finanziario, regolato, holding, immobiliare) più uno col bilancio in un'altra valuta, preferendo quelli toccati dalle correzioni. Per ciascuno la strada intera dell'app: ricerca (con lo strumento a pagine), nota web, valutazione, report, tre lenti.

**Dichiarato prima**:
- ogni richiesta sotto i 240 s; dove una passa, scatta la leva scritta dalla spec che ha cambiato quella richiesta (regola 16), e si rimisura una volta;
- nessun errore silenzioso (uno trovato si corregge o si dichiara come limite: G7), con le stesse cinque misure di § 4.4 (le cifre rilette qui sono quelle della ricerca dell'app);
- il profilo e i metodi sono quelli dell'analisi del comando sullo stesso titolo; il valore base cade nell'intervallo dei cinque campioni del comando, o ne esce per meno del 15 % (fuori, è un rilievo: il comando e l'app divergono);
- il costo di ogni run, per fase, coi token letti dalla cache (la misura della 18).

Le cifre vanno in `giro-2/riscontro.md`; nel repo la frase con l'esito, nella riga A10. Un rilievo nato qui segue § 4.5 e § 4.6; se la seconda tornata è già spesa, è un limite dichiarato.

### 4.8 La chiusura

Se un limite nasce dalle run di riscontro, o dal lotto `5b` letto a tornate chiuse, la sessione delle run lo aggiunge alla guida (`doc/guide/valutazione.md` § 1.5) e all'elenco del riquadro «limiti noti»: questa aggiunta tocca il codice, quindi vuole il suo test e `ci:local`. Se il riquadro non era nato, la sessione scrive prima la spec `17-limiti-noti` (§ 4.6 punto 4), che si implementa in una sessione sua, e la chiusura aspetta che sia unita.

Quando G5, G6 e G7 sono chiusi, la sessione delle run di riscontro: porta nella guida ciò che il giro ha insegnato (`doc/guide/valutazione.md` § 1.5, `doc/guide/collaudo.md` § 6: come si fa un giro, la taglia di una sessione, le misure); se il lotto `5b` non è stato fatto, scrive in `valutazione.md` § 1.5 la riga che lo dice (una banca con un'acquisizione e un'offerta in corso non è stata provata); cancella questa spec nello stesso commit; chiude lo stato in tutti i posti (regola 4).

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: il giro non legge il portafoglio; i titoli sono casi di prova e nessuna analisi di prova va in produzione (D-225).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: le misure 1 e 2 cercano proprio i numeri che il modello ha scritto e nessun controllo ha rifatto.
- **Si corregge la causa, mai il titolo**: nessun dataset si ritocca a mano, nessuna analisi si riscrive; una correzione è una spec.
- **Nessun lotto tocca il codice.** Una sessione di lotto che trova un difetto del comando lo scrive come rilievo e si ferma su quel titolo, che entra nei `fermati` (§ 4.1).
- **Un lotto non gira insieme a una sessione di implementazione**: gli script del comando importano i moduli dell'app dal checkout, e `WORKFLOW.md § 3` vuole la macchina ferma mentre la suite misura. «La 15 e la 16 si fanno mentre girano i lotti» (D-223) vuol dire nelle stesse settimane, non nello stesso momento: un lotto parte su `develop` fra una spec unita e la seguente, e la sua lettura annota il commit. Titoli dello stesso lotto fatti su commit diversi si dichiarano nella lettura.
- **Niente cifre nel repo** (regola 19): valori, prezzi, scarti e nomi accanto a un valore restano in `giro-2/`; i test delle correzioni usano società inventate, come le fixture di oggi.
- **Il comando non misura durate, costi, né la ricerca dell'app** (regola 18): quelle sono delle sei run.
- **L'abbonamento ha un tetto settimanale**: il giro va a cavallo dei rinnovi; ogni titolo finito resta salvato e il lotto riprende dai non fatti.
- **Rifare un'analisi a una data passata non prova niente** e non si fa (T-219).

## 6. I test

Nessun test di codice: i lotti non cambiano il repo. L'unica eccezione è un limite aggiunto al riquadro alla chiusura, col suo test (§ 4.8). Ciò che il comando deve fare coi lotti (`lotti.json`, `iniziati`, i titoli «fatti» e i `fermati`) è provato dai test della spec 10 (`scripts/deep-value`), che questa spec precisa.

## 7. Il collaudo

Il collaudo di questa spec **è** il giro. La pagina che l'owner guarda a ogni lotto è il resoconto della lettura: per titolo, profilo e metodi contro la mappa, controlli rossi, affidabilità, scarto dei campioni, le risposte alle domande sul giudizio, i rilievi nuovi. Niente fotografie prima e dopo. I passi dell'elenco chiuso dell'obbligo 4: il sì per il consumo di ogni lotto; il sì col costo per le sei run.

## 8. Messa in esercizio

Niente: il giro non tocca la produzione.

## 9. Documentazione

- A ogni lotto: la frase nella riga A10 dell'indice.
- Alla chiusura: § 4.8. `CLAUDE.md`: «Last Updated»; niente in § Not yet present.
- Indice: regola 19 precisata sulle due cartelle; la spec 10 precisata su `--lotto` (detto lì).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Le correzioni | 17a, 17b… (scritte dopo i lotti) |
| Il riquadro «limiti noti» | `17-limiti-noti` (scritta con le correzioni) |
| La sesta misura: le ipotesi salvate contro il consuntivo, quando esce un bilancio | 20 |
| La cache fra le fasi | 18 (dopo le correzioni, prima delle run di riscontro) |
| Le durate su Vercel | 25 |

---

`/implementa doc/evoluzioni/17-giro.md` · Fable 5.2 · high · L · il lotto 0: nessun codice, ma la lettura di un'analisi vera decide che cosa conta come errore per tutto il giro (`high` per le letture indipendenti).
