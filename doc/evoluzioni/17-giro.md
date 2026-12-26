# 17 — Il giro: 33 titoli a lotti col comando, i rilievi, le correzioni, le sei run di riscontro

> **Stato**: da implementare (scritta il 2026-12-26). È una spec **a lotti** (T-214), una delle due eccezioni alla regola 15 (l'altra è la 08c, T-280): vive finché il giro non è finito. Riletta il 2026-12-26: 24 rilievi, 4 decisioni.
> **Dipende da**: 10, 11, 12a, 12b, 13a, 13b, 14 unite per i lotti (il comando, l'esito «non so valutarla», le lenti di default, i cinque profili); 15, 16a, 16b, 18 unite per le sei run di riscontro. **La usano**: 18 (parte dopo le correzioni), 20 (la sesta misura), 23b (il costo di un'analisi intera, da `riscontro.md`), 25.

L'owner baserà degli investimenti su queste analisi (punto 8): non devono essere precise al centesimo, ma non possono sbagliare in silenzio. Il giro cerca gli errori silenziosi su decine di titoli veri, senza spendere sull'API, e corregge le cause.

## 1. Il problema oggi

1. **Il modello è stato provato su cinque titoli** (il giro del 2026-11-28: cinque run ciascuno, sull'API). Le correzioni delle 09 sono state viste solo su quei cinque; quelle delle spec 11…14 su tre titoli in più (ENI.MI, TEN.MI, IGD.MI), col comando.
2. **Molti casi non sono mai stati provati, o una volta sola**: mai l'esercizio che non chiude a dicembre, due categorie di azioni, la quotazione in pence, il patrimonio netto negativo, le fusioni e i raggruppamenti nella serie, l'assicurazione danni, il gestore del risparmio, la società con pochi anni di bilanci; una volta sola il bilancio in dollari con quotazione in euro (13a) e l'immobiliare (14); su un titolo solo la holding, le perdite e la micro-cap (ZEST.MI).
3. **Il prezzo di mercato non è la risposta giusta**: un'analisi che dice 60 dove il mercato dice 100 non è per questo sbagliata. Serve un modo di misurare la qualità che non guardi il prezzo (T-219).
4. **Una prova sull'API costa**: una run intera (ricerca, analisi, lenti) vale 5–7 $ a listino. Col comando (10) gira sull'abbonamento.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| G1 | Il lotto 0 (un titolo) è fatto, letto, e ha misurato il consumo di un titolo: da lì si decide quanti titoli stanno in una sessione. Se ENI.MI si ferma il giro si sospende (G10) e il criterio si chiude alla ripresa; se resta fra i `fermati` per i suoi documenti, si chiude col consumo del primo titolo finito del lotto 1 (§ 5) | `prove/consumi.jsonl`; `giro-2/misure.md`; la frase nella riga A10 dell'indice e nello Stato di questa spec |
| G2 | Ogni titolo dei lotti 1–5 ha: un dataset, un'analisi finita (con le tre lenti, o «non so valutarla»), l'export, e la sua lettura con le cinque misure; oppure è fra i `fermati` col suo rilievo (§ 4.1) | `giro-2/letture/<TICKER>.md`, una per titolo; `fermati` in `lotti.json` |
| G3 | Ogni scarto è un rilievo numerato con tipo, causa e spec che lo corregge; nessun titolo è corretto a mano | `giro-2/rilievi.md` |
| G4 | Dopo ogni tornata di correzioni (al più due) si rifanno i titoli toccati e 3–4 mai visti (senza correzioni, `c1` porta i soli mai visti, § 4.6; una correzione che il comando non può riprovare si riprova sull'API, G11) | i lotti `c1`, `c2` in `lotti.json`; le letture |
| G5 | **Il giro è finito** quando sui titoli mai visti dell'ultima tornata non passa nessun errore silenzioso, **oppure** quando la seconda tornata è spesa e ogni errore silenzioso rimasto è un limite dichiarato (D-241, G6) | `giro-2/rilievi.md`: su quei titoli nessun rilievo di tipo «errore silenzioso» senza una spec unita o «limite dichiarato» nella colonna Spec |
| G6 | Ciò che resta aperto quando le tornate si chiudono, a `c1` o a `c2`, è un limite dichiarato: nella guida e in un riquadro «limiti noti» sulla pagina dell'analisi | la spec del riquadro (§ 4.6), unita |
| G7 | Le sei run di riscontro sull'API sono fatte: ogni richiesta sotto i 240 s, nessun errore silenzioso che non sia corretto o dichiarato come limite, il costo misurato | `giro-2/riscontro.md`; la frase nell'indice e nello Stato di questa spec; le tre frasi del costo nell'app (§ 4.7), che si leggono solo con Opus 5.6 a `high`: i test di § 6 |
| G8 | Nel repo non entra una cifra di un titolo vero | il diff di ogni sessione di lotto tocca la sola riga A10 dell'indice e lo Stato in testa a questa spec, con la stessa frase senza cifre di titoli |
| G9 | Ogni analisi del giro è fatta su Opus 5.6 a `high`; una fatta su un altro modello è dichiarata nella sua lettura | `aiModel` di ogni analisi, annotato in `giro-2/misure.md` (`claude-code:claude-opus-5-6`) |
| G10 | Se si ferma ENI.MI al lotto 0, o due titoli dello stesso lotto per lo stesso motivo, il giro si sospende, la causa si corregge subito e lo stesso lotto riprende; se la causa sta nei documenti di quelle società, i titoli restano `fermati` e il giro riprende dagli altri (§ 5) | `giro-2/rilievi.md`: il rilievo con la spec che lo corregge, unita; `lotti.json`: quei titoli fuori da `fermati`; le loro letture. Se la causa è nei documenti: il rilievo che lo dice, e quei titoli ancora in `fermati` |
| G11 | Un rilievo delle run di riscontro che il comando non può riprovare è riprovato con la sola run di quel titolo, rifatta sull'API, o è un limite dichiarato (§ 4.7) | `giro-2/riscontro-<TICKER>-2.json` e la sua riga in `giro-2/riscontro.md`; la voce nella guida |

## 3. Decisioni

- **Dell'owner**: D-225 (col comando, non con l'API; database isolato; prove fuori dal repo; si corregge la causa; priorità a Borsa Italiana), D-240 (i 33 titoli e i lotti), D-241 (quando è finito; al più due tornate; i limiti dichiarati), D-242 e D-284 (sei run di riscontro), D-243 (il «secondo modello» lo ereditano il giro e la run della 15). Del 2026-12-26:
  - **D-300**: le cifre di costo e durata accanto a «Genera», e quelle di `analystRunAllCost`, compaiono solo quando modello ed effort scelti sono quelli su cui sono misurate; con ogni altra scelta il testo è «costo e durata non misurati con queste impostazioni» / «cost and time not measured with these settings». La regola nasce nella 12b, la 15 porta il modello misurato a Opus 5.6 per l'analisi senza lenti, questa spec aggiorna le cifre dopo le run di riscontro e porta a Opus 5.6 anche quelle con le lenti (§ 4.7).
  - **D-303**: ogni sessione che lancia `/deep-value` per il giro (lotto 0, lotti 1–5, `5b`, `c1`, `c2` e le seconde ricerche) è aperta su Opus 5.6 a `high`: è il modello con cui l'app valuta dalla 15, e gli agenti del comando ereditano il modello della sessione (§ 4.4).
  - **D-304**, precisa D-241 e T-214: se un difetto del comando ferma ENI.MI al lotto 0, o due titoli dello stesso lotto per lo stesso motivo, il giro si sospende; una `/pianifica` breve scrive subito la correzione di quella causa (17a…), la si implementa, i titoli escono da `fermati` e lo stesso lotto riprende dai non fatti. Questa correzione non conta fra le due tornate, perché non corregge un errore di analisi (§ 5).
  - **D-305**, precisa D-284: un rilievo nato nelle sei run di riscontro che il comando non può riprovare (la ricerca dell'app, le durate, la cache) si riprova rifacendo sull'API la sola run del titolo che l'ha mostrato: 5–7 $ a listino più un terzo, con un sì a parte; le altre cinque non si ripetono. Gli altri si riprovano col comando. A seconda tornata già spesa è un limite dichiarato (§ 4.7).
- **Adottate, ribaltabili**: T-214 (spec a lotti; le correzioni 17a, 17b… scritte da una sessione `/pianifica` breve), T-218 (il database isolato), T-219 (le sei misure), T-248 (i titoli delle run di riscontro si scelgono al lancio).
- **Adottate qui, ribaltabili** (T-260):
  - **Due cartelle fuori dal repo**: `~/Documents/stock-analysis-runs/prove/` è del comando (database, export, consumi, `lotti.json`: spec 10); `~/Documents/stock-analysis-runs/giro-2/` è del giro (`mappa.md`, `rilievi.md`, `misure.md`, `letture/`, `riscontro.md`). La regola 19 dell'indice si precisa così.
  - **La mappa dei casi** (profilo atteso per titolo) è la tabella di § 4.2: l'ha fissata la pianificazione su ciò che le società sono, non su un'analisi. Dove dice «confine» valgono due profili, se la motivazione del classificatore nomina il mestiere giusto.
  - **Un titolo è «fatto»** quando la sua ultima analisi nata dopo l'inizio del lotto è finita con le tre lenti, o è «non so valutarla». Una finita con lenti mancanti si completa con le sole lenti. (Precisa la spec 10, che diceva «finita con le lenti».)
  - **Un titolo è «fermato»** quando due tentativi si sono interrotti per lo stesso motivo (bilanci vuoti o rifiutati, meno di tre valutazioni valide, un difetto del comando): prende un rilievo, `--lotto` lo salta, e G2 accetta il rilievo al posto dell'analisi (§ 4.1). Senza questo esito il lotto lo rilancerebbe a ogni sessione, consumando l'abbonamento.
  - **Le due ricerche indipendenti** (misura 4) si fanno su ENI.MI, CE.MI e TRN.MI: tre profili. La seconda ricerca di TRN.MI e CE.MI si fa senza lenti, a lotto già letto (§ 4.4).
  - **BMPS.MI non ferma il giro**: sta in un lotto suo, e `/deep-value --lotto 5b` si lancia solo dopo il 22-1-2027 e a offerta chiusa, con la lettura di § 4.4. Se il giro si chiude prima che le due condizioni ci siano, resta fuori con una riga nei limiti noti della guida (§ 4.8). Non entra in `c1` o `c2` al posto del suo lotto; ci entra solo come titolo toccato, se a tornate ancora aperte una correzione nasce da un suo rilievo.
  - **Il riquadro «limiti noti» è una spec sua**, scritta dalla sessione di pianificazione che chiude le tornate; se non resta nessun limite il riquadro non nasce e la guida lo dice. Un limite nato dopo, dalle run di riscontro o dal lotto `5b`, lo aggiunge la sessione di chiusura (§ 4.8).
  - **Senza correzioni i mai visti si provano lo stesso** (2026-12-26, precisa T-214): se nessun rilievo dei lotti 1–5 chiede una correzione, `c1` nasce con quattro titoli mai visti (§ 4.6).
  - **Una run di riscontro si fa anche dove il comando non ha dato un valore** (2026-12-26, precisa T-248), se il profilo non ha altri titoli: lì si confronta l'esito, non il valore base (§ 4.7).
  - **Il piccolo controllo durante una sospensione** (2026-12-26) non usa un titolo del lotto sospeso: al posto di ENI.MI prende NWL.MI, al posto di CE.MI prende BDB.MI (§ 5).
  - **La correzione dei rilievi delle run di riscontro è la seconda tornata** (2026-12-26), anche quando nessuno di essi si riprova col comando e `c2` non nasce. Una riprova che l'owner non autorizza, o che mostra un errore nuovo, dà un limite dichiarato: non ne nasce un'altra (§ 4.7).
  - **Nella tabella dei costi la run rifatta prende il posto della prima** (2026-12-26): una riga per titolo, e la run sostituita resta in una nota sotto la tabella, fuori da minimi, massimi e mediana (§ 4.7).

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
  "profili": {
    "ENI.MI": "operating",
    "TRN.MI": "regulated", "IRE.MI": "operating", "A2A.MI": "operating", "PST.MI": "financial", "ORS.MI": "operating", "REVO.MI": "financial",
    "DAN.MI": "operating", "SES.MI": "operating", "NWL.MI": "operating", "AZM.MI": "financial", "ELN.MI": "operating",
    "STLAM.MI": "operating", "TEN.MI": "operating", "TIT.MI": "operating", "SPM.MI": "operating", "IGD.MI": "real_estate", "LTMC.MI": "operating",
    "ITM.MI": "holding", "BDB.MI": "financial", "BPE.MI": "financial", "EXAI.MI": "operating", "GPSY.MI": "operating", "CREGAA.MI": "operating", "JUVE.MI": "operating", "MCD": "operating", "ULVR.L": "operating",
    "CE.MI": "financial", "G.MI": "financial", "ENAV.MI": "regulated", "RACE.MI": "operating", "ZEST.MI": "holding",
    "BMPS.MI": "financial"
  }
}
```

`profili` porta tutti i 33 titoli col profilo atteso di § 4.2, nei nomi del codice (`operating`, `financial`, `regulated`, `holding`, `real_estate`; IRE.MI e A2A.MI, «confine»: `operating`). Serve a un caso solo: il classificatore risponde che non conosce la società (è già successo su una delle cinque del primo giro), e senza un profilo confermato la corsa non parte (11). In un lotto il comando prende allora il profilo scritto qui e lo salva come scelto dall'utente: l'owner lo conferma approvando questa mappa. Dove il comando lo ha usato, la misura 3 scrive «profilo non deciso dal classificatore». Un profilo che il classificatore **decide** diverso dalla mappa non si corregge: è la misura 3.

`--lotto N` scrive `iniziati[N]` (un istante ISO) la prima volta e non lo cambia più; a ogni lancio fa i soli titoli non «fatti» (§ 3). Contano solo le analisi **e i dataset** nati dopo `iniziati[N]`: un dataset precedente non si riusa mai, nemmeno di un'ora. Quelli che le spec precedenti hanno lasciato nello stesso database provando il comando (ENI.MI, CE.MI, G.MI, TEN.MI, IGD.MI) non fanno saltare né un titolo né la sua ricerca, e in `c1` e `c2` una correzione della ricerca si prova su una ricerca nuova. Una corsa interrotta da più di un'ora non si riprende (prezzo e nota web sarebbero vecchi senza che niente lo dica: è la finestra di `RUN_RESUME_WINDOW_MS` dell'app): il lotto ne fa una nuova. Dentro lo stesso lotto una corsa nuova riusa un dataset nato dopo `iniziati[N]` e di meno di sette giorni, ma rilegge sempre la quotazione prima di `avvia`; i documenti del dataset riusato restano in `docs/`. Quel riuso lo decide `stato --lotto`: `--riusa-dataset` in un lotto non si usa, e il comando esce con 1 se i due argomenti stanno insieme (10). I lotti delle tornate di correzione si chiamano `c1` e `c2` e li aggiunge la sessione che scrive le correzioni.

`fermati` tiene i titoli che non arrivano in fondo: `"fermati": { "<TICKER>": "G-<n>" }`. La sessione che legge il lotto, trovato un titolo interrotto, rilancia `--lotto` una volta; se si ferma ancora per lo stesso motivo, scrive il rilievo col motivo e aggiunge il titolo qui. Da lì `--lotto` lo salta e lo nomina nel resoconto, e il titolo non ha le cinque misure: la sua lettura è una riga col numero del rilievo. Se il titolo è ENI.MI al lotto 0, o è il secondo dello stesso lotto fermo per lo stesso motivo, il giro si sospende (§ 5). Per non consumare su titoli che fallirebbero uguale, la sessione non lancia i titoli seguenti appena il secondo si interrompe per lo stesso motivo del primo: rilancia `--lotto` una volta, che riparte da quei due, e solo se almeno uno arriva in fondo prosegue con gli altri; se si fermano ancora tutti e due, sospende.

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

**Esiti attesi che non sono rilievi**: «non so valutarla» per dati insufficienti su GPSY.MI e CREGAA.MI (meno di tre esercizi); «non so valutarla» per valore non positivo o per valutazioni troppo distanti sui titoli in perdita (JUVE.MI, STLAM.MI, EXAI.MI, ZEST.MI); «non so valutarla» per metodi troppo distanti (`methods_far`) su IGD.MI, se il controllo è il NAV: un'immobiliare che rende poco e distribuisce meno di metà dell'FFO. Lì il rilievo sarebbe il contrario: un prezzo d'acquisto dato con sicurezza. Due limiti già dichiarati dalle spec precedenti si guardano sui loro titoli: il conglomerato con banca e assicurazione (PST.MI, 13b) e l'attivo netto tangibile pubblicato solo per azione (IGD.MI, 14). In più un dubbio che nessuna spec ha dichiarato: il classificatore mette il gestore del risparmio fra i finanziari, quindi AZM.MI è valutato coi metodi di una banca. Se la lettura lo contesta è un rilievo di giudizio (§ 4.5), non un limite già accettato. `TEN` senza `.MI` è un'altra società: il simbolo va scritto intero.

### 4.3 Il lotto 0 (lo lancia `/implementa` su questa spec)

La sessione è aperta su Opus 5.6 a `high` (§ 4.4). Se ENI.MI si ferma, il giro si sospende (§ 5); unita la correzione, il lotto riprende con lo stesso `/implementa` su questa spec, che trova già fatto il punto 1 e non riscrive né `giro-2/` né `lotti.json`. Se la causa sta nei documenti della società, ENI.MI resta `fermato` e si passa al lotto 1, che misura il consumo (§ 5).

1. Crea `giro-2/` con `mappa.md` (la tabella di § 4.2), `rilievi.md` (vuoto, con l'intestazione di § 4.5), `misure.md`, `letture/`; scrive `prove/lotti.json`.
2. `/deep-value --lotto 0` (un titolo), detto all'owner prima del lancio, col consumo misurato fin lì (le righe di `consumi.jsonl` delle spec precedenti).
3. Legge il lotto (§ 4.4) e scrive le misure 1, 2, 3 e 5 di ENI.MI; solo dopo, perché una ricerca nuova sposta i documenti della prima in `out/deep-value/<T>/precedenti/<aaaammgg-hhmmss>/docs/`, rifà ricerca e analisi con `/deep-value ENI.MI` (di norma il comando le fa nuove) per la misura 4.
4. Scrive in `misure.md` il consumo di un titolo (token e minuti da `consumi.jsonl`) e da lì la **taglia di una sessione**: quanti titoli stanno in una sessione lasciando un quarto del margine; se un lotto non ci sta, la riga da incollare vale per più sessioni (il comando riprende dai non fatti). Il consumo di un titolo è la prima riga ENI.MI di `consumi.jsonl` con `at` successivo a `iniziati["0"]`: non quelle lasciate dalle spec precedenti, né quella della seconda ricerca. Se la corsa si era interrotta e quella riga non copre ricerca, analisi e lenti (`phases`), vale la riga della seconda ricerca, che le copre tutte.
5. Aggiorna la riga A10 dell'indice e lo Stato in testa a questa spec con la stessa frase, «lotto 0 fatto il <data>: <n> rilievi», e si ferma. Non tocca il codice; `ci:local` non serve (nel repo cambiano solo l'indice e lo Stato di questa spec). La spec non si cancella: vive fino a § 4.8.

### 4.4 Un lotto: lanciarlo e leggerlo

**Il modello.** Ogni sessione che lancia `/deep-value` per il giro (lotto 0, 1–5, `5b`, `c1`, `c2` e le seconde ricerche) è aperta su Opus 5.6 a `high`, il modello con cui l'app valuta dalla 15: gli agenti del comando ereditano il modello della sessione. `misure.md` annota il modello scritto in `aiModel`; un titolo fatto su un altro modello si dichiara nella lettura, e in § 4.7 il suo scarto non è un rilievo sulla divergenza fra comando e app.

Le righe da incollare, una sessione per lotto (o più, § 4.3 punto 4):

```
/deep-value --lotto 1
```

e, finito il comando, nella stessa sessione:

```
Leggi il lotto 1 come dice doc/evoluzioni/17-giro.md § 4.4, senza toccare il codice.
```

(lo stesso per 2, 3, 4, 5, `c1`, `c2`; per `5b` solo dopo il 22-1-2027 e a offerta chiusa: il comando non controlla né l'una né l'altra, e il giro va avanti senza aspettarlo. I rilievi di `5b` seguono § 4.5; se le tornate sono già chiuse, diventano limiti dichiarati).

**La seconda ricerca dei lotti 1 e 5** (misura 4) si lancia nella sessione che legge il lotto, quando tutti i suoi titoli sono fatti o fermati e le misure 1, 2, 3 e 5 di TRN.MI (nel lotto 5: di CE.MI) sono già scritte, perché una ricerca nuova sposta i documenti della prima in `out/deep-value/<T>/precedenti/<aaaammgg-hhmmss>/docs/`:

```
/deep-value TRN.MI --senza-lenti
```

(nel lotto 5 `CE.MI`). Le misure 1, 2, 3 e 5 valgono sulla prima analisi; la misura 4 confronta le due. Dopo, quel `--lotto` non si rilancia: l'ultima analisi del titolo è senza lenti e il comando gliele aggiungerebbe. Se il titolo è fermato, la seconda ricerca non si fa e la misura 4 lo dice.

**La lettura di un lotto**, per ogni titolo, scrive `giro-2/letture/<TICKER>.md`: in testa l'id dell'analisi e quello del dataset letti, poi le cinque misure:

1. **Le cifre portanti rilette sul documento** da un agente `lettore` che non ha fatto la ricerca. Riceve, dell'ultimo esercizio del dataset: ricavi, EBITDA (o EBIT), utile netto, patrimonio netto, debito netto, azioni, dividendo per azione, e le righe del profilo; per ciascuna la fonte dichiarata e il file scaricato (`out/deep-value/<T>/docs/`, dal registro). Risponde per ciascuna: coincide, non coincide (con la pagina e la cifra letta), non trovata nel documento. Una cifra che non coincide oltre l'1 %, un'unità o una valuta sbagliate, un numero di azioni di un'altra data sono **errori silenziosi** se nessun controllo li ha fermati.
2. **I controlli e le somme rifatti dal codice**: dall'export (`derived.gates`, `derived.reliability`), i controlli rossi, quelli «non calcolabili» coi loro motivi, l'affidabilità coi suoi motivi; su un titolo «non so valutarla» `reliability` è nulla e si scrivono i motivi di `derived.result.run.unvaluable`. Un controllo rosso che la pagina mostra non è un errore silenzioso: è un rilievo di giudizio se si ripete su più titoli.
3. **Profilo e metodi contro la mappa**: il profilo deciso, la sua motivazione, i due metodi dell'analisi contro quelli che la regola dà per quel profilo.
4. **Lo scarto fra le cinque valutazioni** (`run.samples`: l'intervallo dei valori base sul valore mediano) e i metodi dei cinque. Sui tre titoli delle due ricerche (ENI.MI, CE.MI, TRN.MI): le differenze fra i due dataset, campo per campo sull'ultimo esercizio, e fra i due valori base.
5. **Le domande sul giudizio**, a cui risponde un secondo `lettore` che legge solo, dall'export, il report (`analysis.reportMd`) e il blocco `derived`, cioè le cifre che l'app ricalcola e mostra; «pagina», nelle domande, vuol dire quel blocco. Per leggere un lotto l'app non si avvia. Le domande: dice che cosa bisogna credere perché il prezzo di oggi sia giusto? nomina l'ipotesi che ribalta il verdetto? i tre scenari tornano coi numeri della tabella? il margine di sicurezza è spiegato coi suoi fattori? c'è una frase del report che una cifra della pagina contraddice? Ogni «no» è un rilievo di giudizio.

Le letture le coordina la sessione con un workflow in sola lettura (un `lettore` per titolo e per misura dove serve un giudizio, un `verificatore` dietro ogni scarto prima che diventi un rilievo). In fondo alla sessione: i rilievi nuovi in `rilievi.md`, i consumi, gli scarti e il modello di ogni analisi in `misure.md`, e nella riga A10 dell'indice e nello Stato in testa a questa spec la stessa frase, «lotto N fatto il <data>: <n> rilievi, di cui <m> errori silenziosi».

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

Finiti i lotti 1–5, una sessione `/pianifica` breve («scrivi le correzioni del giro: `giro-2/rilievi.md`») legge i rilievi aperti e scrive **una spec per causa** (17a, 17b…), ciascuna con: i rilievi che chiude, la causa con la prova sul codice, la correzione, il test che la tiene, e i titoli da rifare. Le registra nell'indice (§ 5, § 4) come ogni spec. La correzione di una sospensione (§ 5) ha la stessa forma ma nasce prima della fine dei lotti, non apre `c1` e non conta fra le due tornate; le lettere proseguono da quella. Poi:

1. Si implementano, una per sessione, col piccolo controllo della regola 18.
2. La sessione che scrive le correzioni aggiunge a `lotti.json` il lotto `c1`: i titoli toccati più 3–4 **mai visti**, scelti allora fra i titoli di Borsa Italiana dei profili che le correzioni hanno toccato (l'owner può cambiarli prima del lancio). Toglie da `fermati` i titoli che la correzione riguarda e li mette fra i toccati; lo stesso vale per `c2`. Aggiunge a `profili` il profilo atteso di ciascun mai visto, e a `giro-2/mappa.md` la sua riga col caso.

   Se nessun rilievo dei lotti 1–5 chiede una correzione, la stessa sessione scrive comunque `c1`, coi soli mai visti: quattro titoli di Borsa Italiana, uno operativo, uno finanziario, uno regolato e uno a scelta (l'owner può cambiarli prima del lancio). G5 si chiude su quelli; se lì passa un errore silenzioso si corregge e si riprova con `c2`, che resta l'ultimo lotto.
3. `/deep-value --lotto c1` e la sua lettura. Se sui mai visti non passa nessun errore silenzioso, il giro è finito (G5). Altrimenti una seconda tornata, uguale (`c2`), ed è l'ultima.
4. Ciò che resta aperto quando le tornate si chiudono, a `c1` o a `c2`, diventa un **limite dichiarato**: una riga in `doc/guide/valutazione.md` § 1.5 (il perché e su quali società) e una voce del riquadro «limiti noti» della pagina dell'analisi. La stessa sessione di pianificazione scrive la spec del riquadro (`17-limiti-noti`): un elenco tipizzato di limiti, ciascuno con la condizione che lo fa comparire su un'analisi (profilo, metodo, un avviso del dataset), mostrato sotto la scheda dei controlli; se l'elenco è vuoto il riquadro non nasce. Si implementa in una sessione sua, dopo l'ultima correzione e prima della 18, così le run di riscontro la trovano unita. La sessione che la scrive aggiunge la sua riga a § 5 dell'indice e la mette nell'«Ordine di implementazione», fra le correzioni e la 18.

### 4.7 Le sei run di riscontro (dopo la 15, la 16a, la 16b e la 18)

Sull'API, dall'app avviata sull'ambiente isolato (`WORKFLOW.md § 3`, porta 3200), col sì dell'owner e il costo detto al lancio (31–43 $ a listino più un terzo per i tentativi falliti, D-284). Sei titoli del giro, scelti al lancio (T-248): uno per profilo (operativo, finanziario, regolato, holding, immobiliare) più uno col bilancio in un'altra valuta, preferendo quelli toccati dalle correzioni. Prima ancora si preferisce un titolo la cui ultima analisi del comando letta con le misure 1, 2, 3 e 5 ha un valore e le tre lenti. Se in un profilo non ce n'è nessuno, la run si fa lo stesso e il terzo punto qui sotto diventa: l'app dà lo stesso esito. Se il comando dà un valore e l'app «non so valutarla», o il contrario, è un rilievo (comando e app divergono) e la run non si ripete.

Per ciascuno la strada intera dell'app: ricerca (con lo strumento a pagine), nota web, valutazione, report, tre lenti. Modello ed effort sono Opus 5.6 a `high`, il default dell'app dalla 15: le cifre scritte nell'app valgono per quelli.

**Come si lanciano e si salvano.** Il database è `.e2e/e2e.db`, preparato una volta sola prima della prima run (`npx tsx e2e/prepare-db.ts`), mai `prove.db`: lì la 16b troverebbe il dataset del comando e farebbe un aggiornamento, non una ricerca intera. I sei titoli si fanno in fila, mai due insieme, col log del server su file: durate, token, `cache_read`, `cache_creation` e ricerche si leggono dalle righe `[tool-loop]` (con l'etichetta della 18), `[ai-run]` e `[research]`. Finito ogni titolo, prima del seguente e prima di `npm run e2e` o `ci:local`, che ricreano quel database: `npx tsx scripts/comparison-run.ts export <analysisId> <cartella giro-2>/riscontro-<TICKER>.json`; alla fine il log si copia nella stessa cartella.

**Dichiarato prima**:
- ogni richiesta sotto i 240 s; dove una passa, scatta la leva scritta dalla spec che ha cambiato quella richiesta (regola 16; tabella in 15 § 5): è una costante nel codice, quindi vuole il suo test. Due leve cambiano anche un prompt e rigenerano il golden, nella sola cifra: quella della nota web (`UPDATE_MAX_SEARCHES`) il caso (7), quella della riconciliazione di una lente (`LENS_CRITIQUE_MAX_WORDS`) i casi delle lenti (`doc/guide/valutazione.md` § 2.9). Il codice si cambia col server fermo, che poi riparte sullo stesso database, senza rifare `prepare-db.ts`. Si va avanti coi titoli che restano; la durata si rimisura una volta, rifacendo la run del titolo che l'ha mostrata con un sì suo (sotto, «Un rilievo nato qui»), dopo aver esportato le sei analisi. `ci:local`, che ricrea il database e vuole libera la porta 3200, si lancia una volta sola, dopo l'ultima run esportata e a server fermo, con tutte le modifiche al codice della sessione già fatte. Se resta oltre, o se è una metà del report (nessuna leva, D-152), la sessione si ferma e lo dice all'owner: G7 resta aperto fino alla sua risposta;
- nessun errore silenzioso (uno trovato si corregge o si dichiara come limite: G7), con le stesse cinque misure di § 4.4 (le cifre rilette qui sono quelle della ricerca dell'app). Per la misura 1 l'app non salva i documenti che legge: la sessione lancia `cli.ts quotazione <T>` e `cli.ts ricerca-prompt <T> profile`, che sposta i documenti del comando in `out/deep-value/<T>/precedenti/<aaaammgg-hhmmss>/docs/` e apre `docs/` (col suo registro) e `research/` nuove, scarica con `cli.ts scarica <T> <url>` gli indirizzi delle fonti `verified` del dataset dell'app (campo `dataset` dell'export) e passa al `lettore` i percorsi. Un indirizzo che non si scarica più si scrive nella lettura come «non riletto». La misura 4 qui è il solo scarto fra i cinque campioni: nessuna seconda ricerca;
- il profilo e i metodi sono quelli dell'analisi del comando sullo stesso titolo; il valore base cade nell'intervallo dei cinque campioni del comando, o ne esce per meno del 15 % (fuori, è un rilievo: il comando e l'app divergono). Se l'analisi del comando è di un altro modello (§ 4.4), lo scarto si scrive e non è un rilievo;
- il costo di ogni run, per fase, coi token letti dalla cache (la misura della 18). In `riscontro.md` è una tabella, una riga per titolo: ricerca, analisi, tre lenti, totale in dollari a listino, e i minuti dell'analisi e delle tre lenti; i tentativi falliti in una colonna a parte, fuori dal totale. Una run rifatta prende il posto della prima nella riga del suo titolo; la prima resta in una nota sotto la tabella. Il costo di una run senza lenti si scrive a parte e non entra nella mediana del costo intero che la 23b usa.

**Il costo scritto nell'app.** La sessione che chiude (§ 4.8), finite le sei run e quelle rifatte, riscrive in inglese e in italiano `deepValueWithLensesCost`, `deepValueAloneCost` e `analystRunAllCost` (`lib/i18n/translations.ts`, nate nella 12b) col minimo e il massimo misurati qui, in dollari e in minuti; la ricerca non è compresa. La prima conta nota web, valutazione, report e tre lenti; la seconda le stesse fasi senza le lenti; la terza le sole tre lenti. I tentativi falliti restano fuori. L'arrotondamento è quello della 15 § 4.7: il minimo per difetto e il massimo per eccesso, al decimo di dollaro e al minuto intero. Nella stessa modifica le due voci di `MEASURED_COST_SETTINGS` (`types/ai-settings.ts`, 15 § 4.7) valgono entrambe `{ model: "claude-opus-5-6", effort: "high" }`: `lenses`, che la 15 lascia `null`, prende qui il suo valore, e da lì `deepValueWithLensesCost` e `analystRunAllCost` tornano a vedersi con quelle impostazioni (D-300). Con ogni altra scelta resta `deepValueCostUnmeasured`. Tocca il codice: la sessione lancia `ci:local`, una volta sola anche quando è scattata una leva, dopo l'ultima run esportata e a server fermo. La cifra accanto a «Analizza nell'app» del consulente (`ANALYSIS_COST_ESTIMATE_USD`) non è di questa sessione: la scrive la 23b da `riscontro.md`.

**Un rilievo nato qui** segue § 4.5 e § 4.6, dopo la 18 già unita:
- **Una tornata è ancora libera** (`c2` non è nato): la correzione è una spec sua, ed è la seconda tornata. La sessione delle run esporta, scrive i rilievi e la frase dello stato, e si ferma. Tutti i rilievi delle sei run stanno in quella sola tornata.
  - Ciò che il comando può riprovare si riprova con `c2` (§ 4.6), senza spesa.
  - Ciò che non può riprovare (la ricerca dell'app, le durate, la cache) si riprova rifacendo sull'API la sola run del titolo che l'ha mostrato, per intero: 5–7 $ a listino più un terzo, con un sì suo. Le altre cinque non si ripetono. Se tutti i rilievi sono di questa specie, `c2` non nasce.
- **La seconda tornata è già spesa**: è un limite dichiarato (§ 4.8).
- **Una richiesta oltre i 240 s** non aspetta una spec e non consuma una tornata: la leva è già scritta (sopra) e scatta nella stessa sessione, che chiede il sì per rifare la run di quel titolo.

Una run si rifà sul database preparato da capo (server fermo, `npx tsx e2e/prepare-db.ts`, sempre dopo aver esportato le analisi precedenti), perché sul dataset già salvato la 16b farebbe un aggiornamento e non una ricerca intera. Si esporta in `giro-2/riscontro-<TICKER>-2.json` e si legge con le stesse misure. Se l'owner non dà il sì, o se la run rifatta mostra un errore nuovo, è un limite dichiarato: una terza run di quel titolo non si fa. Per una durata senza il sì, il limite dice che la leva è scattata e non è stata rimisurata.

Le cifre vanno in `giro-2/riscontro.md`; nel repo la frase con l'esito, nella riga A10 e nello Stato in testa a questa spec.

### 4.8 La chiusura

**La sessione che chiude** è quella delle run di riscontro. Se un loro rilievo ha chiesto una spec di correzione (§ 4.7), è una sessione a sé, dopo l'ultima prova di quella correzione (la lettura di `c2`, la run rifatta).

Se un limite nasce dalle run di riscontro, o dal lotto `5b` letto a tornate chiuse, la sessione che chiude lo aggiunge alla guida (`doc/guide/valutazione.md` § 1.5) e all'elenco del riquadro «limiti noti»: questa aggiunta tocca il codice, quindi vuole il suo test e `ci:local`. Se il riquadro non era nato, la sessione scrive prima la spec `17-limiti-noti` (§ 4.6 punto 4), che si implementa in una sessione sua, e la chiusura aspetta che sia unita.

Quando G5, G6, G7 e G11 sono chiusi, la stessa sessione: riscrive le tre frasi del costo e porta `lenses` a Opus 5.6 (§ 4.7); porta nella guida ciò che il giro ha insegnato (`doc/guide/valutazione.md` § 1.5, `doc/guide/collaudo.md` § 6: come si fa un giro, la taglia di una sessione, le misure); se il lotto `5b` non è stato fatto, scrive in `valutazione.md` § 1.5 la riga che lo dice (una banca con un'acquisizione e un'offerta in corso non è stata provata); cancella questa spec nello stesso commit; chiude lo stato in tutti i posti (regola 4).

## 5. Vincoli e trappole

- **Position-blind.** Qui vuol dire che: il giro non legge il portafoglio; i titoli sono casi di prova e nessuna analisi di prova va in produzione (D-225).
- **Il modello dichiara, il codice verifica.** Qui vuol dire che: le misure 1 e 2 cercano proprio i numeri che il modello ha scritto e nessun controllo ha rifatto.
- **Si corregge la causa, mai il titolo**: nessun dataset si ritocca a mano, nessuna analisi si riscrive; una correzione è una spec.
- **Nessun lotto tocca il codice.** Una sessione di lotto che trova un difetto del comando lo scrive come rilievo e si ferma su quel titolo, che entra nei `fermati` (§ 4.1).
- **La sospensione** (D-304). Se si ferma ENI.MI al lotto 0, o se due titoli dello stesso lotto (`c1` e `c2` compresi) si fermano per lo stesso motivo, il giro si sospende: una `/pianifica` breve («scrivi la correzione della sospensione: `giro-2/rilievi.md`, G-<n>») scrive subito la correzione di quella causa (17a…), la si implementa, si tolgono quei titoli da `fermati` e lo stesso lotto riprende dai non fatti. Questa correzione non conta fra le due tornate di D-241.
  - Alla sospensione la frase della riga A10 e dello Stato è «lotto N sospeso il <data>: G-<n>»; nessun altro lotto parte finché la correzione non è unita.
  - Da `fermati` li toglie la sessione che rilancia il lotto, a correzione unita, non quella che la scrive. `iniziati[N]` non cambia: i titoli già fatti restano fatti, e la lettura annota i due commit.
  - Se la correzione tocca la ricerca, quei titoli si lanciano prima per nome, senza `--lotto` (`/deep-value <TICKER>`), che rifà la ricerca: il lotto riuserebbe il dataset nato col difetto. Poi si rilancia `--lotto N`, che li trova fatti.
  - Se la causa sta nei documenti di quelle società e non nel codice o in un prompt, non c'è niente da correggere: i titoli restano `fermati` e il lotto riprende dagli altri. Al lotto 0 il consumo si misura allora sul primo titolo finito del lotto 1, e la seconda ricerca di ENI.MI non si fa (la misura 4 lo dice).
- **Un lotto non gira insieme a una sessione di implementazione**: gli script del comando importano i moduli dell'app dal checkout, e `WORKFLOW.md § 3` vuole la macchina ferma mentre la suite misura. «La 15 e la 16 si fanno mentre girano i lotti» (D-223) vuol dire nelle stesse settimane, non nello stesso momento: un lotto parte su `develop` fra una spec unita e la seguente, e la sua lettura annota il commit. Titoli dello stesso lotto fatti su commit diversi si dichiarano nella lettura.
- **Il piccolo controllo di un'altra spec non cade dentro un lotto aperto.** La 15, la 16a e le correzioni rifanno ENI.MI o CE.MI sullo stesso database: una loro analisi nata dopo `iniziati[N]` passerebbe per quella del lotto, e una loro ricerca sposta i documenti che la misura 1 deve rileggere. Fra il lancio di un lotto che contiene uno dei due titoli (0, 5, e `c1` o `c2` quando ne contengono uno) e la fine della sua lettura non si lanciano. La correzione di una sospensione non può aspettare quella lettura: se il lotto sospeso contiene ENI.MI o CE.MI, il suo piccolo controllo prende al loro posto NWL.MI e BDB.MI, e la prova sui titoli fermati è la ripresa del lotto. Se in `c1` o `c2` c'è anche il sostituto, si prende un altro titolo del giro con lo stesso profilo, fuori da quel lotto.
- **Niente cifre nel repo** (regola 19): valori, prezzi, scarti e nomi accanto a un valore restano in `giro-2/`; i test delle correzioni usano società inventate, come le fixture di oggi.
- **Il comando non misura durate, costi, né la ricerca dell'app** (regola 18): quelle sono delle sei run.
- **L'abbonamento ha un tetto settimanale**: il giro va a cavallo dei rinnovi; ogni titolo finito resta salvato e il lotto riprende dai non fatti.
- **Rifare un'analisi a una data passata non prova niente** e non si fa (T-219).

## 6. I test

Nessun test di codice: i lotti non cambiano il repo. Le eccezioni con un test loro sono tre: un limite aggiunto al riquadro alla chiusura (§ 4.8), una leva scattata nelle run di riscontro (§ 4.7) e le frasi del costo con le lenti che tornano a vedersi alla chiusura (§ 4.7). Per queste ultime si riscrivono i casi della 15:

| Tipo | File | Che cosa prova | Mutazione che lo manda rosso |
|---|---|---|---|
| Puro | `__tests__/ai-settings-effort.test.ts` | `isCostMeasured`: `alone` e `lenses` veri su Opus 5.6 a `high`, falsi su Opus 5.6 a `medium` e su Sonnet 5.6 a `high` | lasciare `lenses` a `null`; confrontare solo il modello |
| Componente | `__tests__/deep-value-panel.test.tsx` | su Opus 5.6 a `high`: `deepValueWithLensesCost` a casella accesa, `deepValueAloneCost` a casella spenta; con Sonnet 5.6 a `high`, `deepValueCostUnmeasured` in entrambi i casi e nessuna cifra | lasciare `lenses` a `null`; mostrare le cifre senza `isCostMeasured` |
| Componente | `__tests__/analyst-panel.test.tsx` | tre lenti da lanciare: `analystRunAllCost` su Opus 5.6 a `high`, `deepValueCostUnmeasured` su Sonnet 5.6; con una sola lente nessuno dei due | lasciare `lenses` a `null`; mostrare `analystRunAllCost` ogni volta che sono tre |

Le cifre in sé non hanno un test: sono testo. Le correzioni di una sospensione e delle tornate portano i test nelle loro spec. Ciò che il comando deve fare coi lotti (`lotti.json`, `iniziati`, i titoli «fatti» e i `fermati`, quale dataset si riusa) è provato dai test della spec 10 (`scripts/deep-value`), che questa spec precisa.

## 7. Il collaudo

Il collaudo di questa spec **è** il giro. La pagina che l'owner guarda a ogni lotto è il resoconto della lettura: per titolo, profilo e metodi contro la mappa, controlli rossi, affidabilità, scarto dei campioni, le risposte alle domande sul giudizio, i rilievi nuovi. Niente fotografie prima e dopo. Prima di ogni lotto la sessione dice il consumo atteso, e non chiede un sì: il consumo dell'abbonamento non è un passo dell'elenco. Passi dell'elenco chiuso dell'obbligo 4: il sì col costo per le sei run di riscontro; un sì a parte per ogni run rifatta (§ 4.7), nominando il titolo, il rilievo e il costo: 5–7 $ a listino più un terzo per i tentativi falliti. Alla chiusura l'owner vede le tre frasi nuove del costo: accanto a «Genera», con la casella delle lenti accesa e spenta, e accanto a «Lancia le lenti da fare», con Opus 5.6 a `high`; con Sonnet 5.6 al loro posto c'è «costo e durata non misurati con queste impostazioni». Si guardano sull'ambiente isolato, senza spesa.

## 8. Messa in esercizio

Niente: il giro non tocca la produzione.

## 9. Documentazione

- A ogni lotto, il lotto 0 compreso: la riga A10 dell'indice e lo Stato in testa a questa spec dicono la stessa cosa (regola 4 dell'indice), con la sola frase del lotto, in un commit di soli documenti (ramo, «ok» e PR come ogni sessione, `WORKFLOW.md` §§ 1 e 3). **Eccezione dichiarata alla regola 11**: «Last Updated» di `CLAUDE.md` non si tocca a ogni lotto; lo aggiornano la sessione che scrive le correzioni e quella di chiusura.
- Alla chiusura (§ 4.8), coi limiti che la spec del riquadro ha già scritto (§ 4.6) contati nel saldo: `doc/guide/valutazione.md` § 1.5, un elenco «Known limits» in inglese, una riga per limite; saldo atteso sotto +10 righe. Se il file supererebbe le 400 righe, l'elenco va in `doc/guide/dataset.md` § 5.1 e in § 1.5 resta una riga di rimando. `doc/guide/valutazione.md` § 2.9: un capoverso con le durate per fase e i costi (minimo e massimo, senza nomi di titoli) delle run di riscontro, da cui vengono le tre frasi dell'app; la frase della 15 sulle cifre scritte nell'app si riscrive al presente: `deepValueWithLensesCost`, `deepValueAloneCost` e `analystRunAllCost` vengono da queste run e compaiono solo sulle impostazioni di `MEASURED_COST_SETTINGS` (Opus 5.6 a `high`, con e senza lenti); saldo sotto +3 righe. `doc/guide/collaudo.md` § 6: sotto +8 righe. `CLAUDE.md`: solo «Last Updated» (≤ 1.100 caratteri, sostituisce la precedente) e «Live:» senza la 17; saldo sotto +200 caratteri; niente in § Not yet present. `AGENTS.md`: saldo zero.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Le correzioni | 17a, 17b… (scritte dopo i lotti; quella di una sospensione, subito) |
| Il costo stimato di un'analisi nel consulente (`ANALYSIS_COST_ESTIMATE_USD`) | 23b (lo legge da `riscontro.md`) |
| Il riquadro «limiti noti» | `17-limiti-noti` (scritta con le correzioni, implementata prima della 18) |
| La sesta misura: le ipotesi salvate contro il consuntivo, quando esce un bilancio | 20 |
| La cache fra le fasi | 18 (dopo le correzioni, prima delle run di riscontro) |
| Le durate su Vercel | 25 |

---

`/implementa doc/evoluzioni/17-giro.md` · Opus 5.6 · high · L · il lotto 0: nessun codice; gli agenti del comando ereditano il modello della sessione, e Opus 5.6 a `high` è quello con cui l'app valuta dalla 15.
