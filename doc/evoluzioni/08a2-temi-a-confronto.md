# 08a2 — I nove temi a confronto: disegnati sulle stesse tre pagine, per scegliere quello di casa

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08a, T-239). Riletta il 2026-12-26: 21 rilievi, 2 decisioni.
> **Dipende da**: 08a1 unita (`doc/evoluzioni/08-ossatura.md` col contratto dei token, C-45; `PRODUCT.md` nuovo). **La usano**: 08b1 (costruisce il tema di casa), 08c (gli altri otto, nell'ordine scelto qui).

L'owner vuole temi che facciano dire «wow» (punto 7), e ha detto che li vuole tutti (D-281). Quale si vede per primo, e in che ordine arrivano gli altri, si decide davanti ai disegni, non a parole.

## 1. Il problema oggi

1. **Nessun tema esiste**: un solo aspetto scuro, senza nome (`DESIGN.md:91`: i neutri scuri «are not a theme, they are the absence of a theme»). Nella cartella `.impeccable/` ci sono solo `config.json`, `design.json`, `hook.cache.json`.
2. **Le nove direzioni sono nomi e una riga** (D-280, D-274): Certificato azionario, Assemblea dei soci, Caveau, Zecca, Cantiere dell'impresa, Raccolto, Atlante, Osservatorio, e il tema ispirato alle auto da corsa, che la pianificazione ha chiamato «Officina» (T-240).
3. **Un carattere per tema oggi non si potrebbe nemmeno fotografare**: i caratteri arrivano da un `@import` di Google Fonts (`app/globals.css:1`) e la suite visuale blocca ogni host esterno (`e2e/support/test.ts:84-92`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| E1 | Per ciascuno dei nove temi, un foglio di direzione: l'idea in tre righe, la tavolozza chiara e scura sui token del contratto, la forma (raggi e ombre), i due caratteri (titoli e testo) con la loro licenza, gli ornamenti (disegnati, mai fotografati) e dove stanno, la cerimonia (un movimento solo), ciò che il tema non fa | `.impeccable/themes/<id>.md`, nove file |
| E2 | Ogni tema disegnato sulle stesse tre pagine (home, pagina del titolo, pagina dell'analisi), coi dati del seed, a 1280 e 390, nel suo modo «di nascita», più la home nell'altro modo | `.impeccable/mocks/<id>/`: sette immagini per tema |
| E3 | Una pagina di confronto che mette i nove uno accanto all'altro, pagina per pagina | la pagina del collaudo (privata) |
| E4 | Nei disegni di ogni tema (non per forza in ogni immagine) verdetto, guadagno e perdita, ribassista/base/rialzista sono riconoscibili e uguali di famiglia di tinta; l'affidabilità è riconoscibile e sempre a contorno neutro; nessun ornamento sta sotto un numero, in una tabella o in un grafico | la lista di controllo di § 4.3, compilata per tema |
| E5 | Il tema «Officina» non porta nome, logo, carattere o simbolo di un marchio, e il suo rosso non si confonde col rosso di una perdita né col colore di un avviso; il giallo vive solo nei suoi ornamenti. Negli altri otto temi oro, ottone e giallo sono ammessi anche come accento | la stessa lista (§ 4.3, la voce su oro, ottone e giallo e le tre della sola «Officina»); la distanza dell'accento da `--danger` e da `--warning` misurata, almeno 25° ciascuna; la tinta di `--accent-ink` e quella dei rossi scritti negli SVG misurate (§ 4.3) |
| E6 | L'owner sceglie il tema di casa e l'ordine degli altri otto; i nomi di lavoro sono confermati o cambiati, in italiano e in inglese | le decisioni nell'indice (§ 3); l'elenco in `08-ossatura.md` |
| E7 | Nessun file dell'app toccato: cambiano solo `.impeccable/themes/`, `.impeccable/mocks/`, `doc/evoluzioni/` e `CLAUDE.md` | `git status --short --untracked-files=all`, prima del commit: nessuna riga fuori da quei percorsi |

## 3. Decisioni

- **Dell'owner**: D-52 (i disegni li produce impeccable, in `.impeccable/mocks/`), D-273 (i temi cambiano anche carattere e ornamenti; chiaro e scuro per ciascuno), D-274 (il tema delle auto da corsa: rosso, giallo, meccanica, velocità, officina, senza cavallino, logo, carattere o nome di un marchio, nemmeno nel nome), D-275 (gli stati riconoscibili in ogni tema), D-278, D-279, D-280 (le direzioni), D-281 (tutti e nove alla prima uscita; quello di casa si decide davanti ai disegni), D-160 (l'asticella: il miglior design che l'app possa avere, non una pulizia), D-166 (la soglia da battere per gli scenari visti da un deuterànope: 7,4), D-158 e D-295 (2026-12-26: ogni sessione del redesign gira su Fable 5.2 a `high`), D-313 (2026-12-26; oro, ottone e giallo ammessi come colore di un tema anche su pulsanti e collegamenti, cioè come accento, tranne in «Officina», dove l'accento è il rosso e il giallo vive solo negli ornamenti; i colori di stato restano riservati e riconoscibili; le soglie non cambiano).
- **Adottate, ribaltabili**: T-239 (nove temi su tre pagine vere a 1280 e 390), T-240 («Officina»; gli altri nomi sono di lavoro finché questa sessione non li conferma).
- **Adottate qui, ribaltabili** (T-276):
  - **I disegni sono pagine vere**, non illustrazioni: tre pagine HTML statiche costruite una volta sull'ossatura coi dati del seed, e nove fogli di tema che riempiono i token del contratto. Cambia solo il tema: così il confronto è onesto, e ciò che si approva si può costruire.
  - **I caratteri sono file con licenza aperta** (SIL Open Font License o equivalente), scaricati in questa sessione: `woff2` in `.impeccable/mocks/<id>/fonts/`, solo i pesi usati, col testo integrale della licenza accanto (`LICENSE.txt`; uno per famiglia, `LICENSE-<famiglia>.txt`, se sono diverse); il foglio ne dà nome, fonte e tipo di licenza. La 08b1 (tema di casa) e la 08c (gli altri) li copiano in `public/fonts/<id>/`. Nessun carattere che imiti quello di un marchio.
  - **Sette immagini per tema**: le tre pagine alle due larghezze nel modo di nascita, più la home a 1280 nell'altro modo.
  - **Le scelte dell'owner in questa sessione sono tre**: il tema di casa; l'ordine degli altri otto; i nomi. Diventano decisioni numerate in fondo all'ultima tabella delle decisioni dell'indice (il 2026-12-26 è quella di § 3.25), coi numeri che seguono l'ultimo usato quel giorno (il 2026-12-26 è D-315); D-58…D-69 restano non usati.
  - **Il nome inglese si decide insieme all'italiano** (2026-12-26; precisa T-240): la sessione propone un nome inglese accanto a ogni nome italiano, nella stessa pagina di confronto, e l'owner li conferma insieme. L'id non cambia mai.
  - **Le tre pagine dei disegni sono in italiano, i fogli in inglese** (2026-12-26): § 4.1 e § 4.2.
  - **Le soglie della lista di controllo sono numeri** (contrasti, 25° fra accento e rosso o verde, per «Officina» anche l'ambra, `--accent-ink` e il rosso degli ornamenti, intervalli di tinta delle famiglie, distanza fra le categorie, fra le lenti e dagli scenari, fra `--chart-neutral` e `--scenario-base`, e fra gli scenari visti da un deuterànope), gli stessi dei test della 08b1 e del caso che la 08b2 vi aggiunge (la terna degli scenari vista da un deuterànope), dove un test c'è; non lo hanno le tre regole della sola «Officina» e il testo sopra un ornamento: lì la misura sta nel foglio.
  - **I pulsanti pieni sono tutti `--accent` con `--ink-on-accent`** (2026-12-26), anche quello che lancia l'AI; un pulsante che cancella non è pieno (bordo e testo `--danger`, fondo al 15% della sua tinta). Il contratto non ha altri colori per il testo su un pieno.
  - **Il giallo di «Officina» sta fuori da superfici, linee, testi e token del tema** (2026-12-26, precisa D-313): i colori che portano un dato (stati, verdetti, scenari, lenti, grafici) seguono le regole loro, uguali per ogni tema.
  - **Un ornamento che non si carica è un difetto, come un carattere** (2026-12-26): lo script che fa le immagini lo controlla (§ 4.2).
  - **La cerimonia è un movimento solo per i tre momenti**, applicato a un sigillo uguale in ogni tema (disegnato qui in `_base/cerimonia.html`, portato nel codice dalla 08b2): dal tema vengono il movimento e il colore.
  - **Un tema che non passa la lista di controllo si ridisegna prima di mostrarlo**; uno che l'owner scarta esce dall'elenco e la 08c lo salta (D-281 li voleva tutti: toglierne uno è una decisione sua, registrata).

## 4. La soluzione

### 4.1 Le tre pagine di base (`.impeccable/mocks/_base/`)

`home.html`, `titolo.html`, `analisi.html`: HTML e CSS statici, senza script, che seguono `08-ossatura.md` (gerarchia, griglia, componenti) e usano **solo** i token del contratto (C-45) per colori, raggi, ombre, caratteri, ornamenti. I contenuti sono quelli del seed (società inventate, cifre tonde), divisi così:

- `home.html`: un guadagno e una perdita (importo e percentuale), una riga per ciascun verdetto (compra, osserva, sopra il valore) e una «non so valutarla», ognuna con l'affidabilità dove c'è, la scheda del prossimo passo.
- `titolo.html`: un titolo da comprare con l'affidabilità accanto, l'avviso «superata», il righello, lo storico del prezzo, un grafico a più categorie, una tabella.
- `analisi.html`: il verdetto con l'affidabilità, i tre scenari, le tre lenti, il righello con le tacche delle lenti, un messaggio d'errore, una tabella.

Ogni token di stato, verdetto, scenario e lente compare in almeno una pagina. Le tre pagine sono in italiano, coi testi del dizionario dell'app (`lib/i18n/`): è la lingua in cui l'owner le legge, e i testi più lunghi provano i 390 px.

Una quarta pagina piccola, `_base/cerimonia.html` (fuori dalle sette immagini): un sigillo in SVG in linea, `currentColor` sul token `--accent`, uguale per i nove temi, con `animation: var(--ceremony)`, e accanto lo stesso sigillo senza animazione. La 08b2 riprende quel disegno in `components/icons.tsx`.

`_base/tema.css`, vuoto come modello: l'elenco dei token da riempire (la tabella di 08a1 § 4.3), per `[data-mode="light"]` e `[data-mode="dark"]`. Le quattro pagine lo collegano come `./tema.css`.

### 4.2 I nove fogli (`.impeccable/themes/<id>.md`) e i loro disegni

Gli id: `certificato`, `assemblea`, `caveau`, `zecca`, `cantiere`, `raccolto`, `atlante`, `osservatorio`, `officina`. I fogli `.impeccable/themes/*.md` e i commenti dei CSS sono in inglese (`WORKFLOW.md` § 1 regola 4); nella pagina del collaudo il foglio in breve è in italiano.

La direzione di ogni tema è fissata dall'owner (D-280; D-274 per «Officina») e il seme della skill `impeccable` non la sostituisce. `concept-seed` si tira una volta per tema, solo per arricchire materiali, caratteri, ornamenti e movimento dentro quella direzione; la composizione resta quella di `08-ossatura.md`. Gli sfidanti si scartano, nessuna pagina di decisione della skill si apre (l'owner sceglie una volta sola, § 4.4) e non si generano altri disegni. `DESIGN.md` e `PRODUCT.md` non si toccano. Il riferimento del seme si scrive nel foglio; se lo script non parte si procede senza, e il foglio lo dice (`seed: none (unavailable)`).

Il foglio, scritto come contratto di direzione, per ciascun tema:

1. **L'idea**: che cosa evoca del possedere un'impresa, in tre righe, e il modo di nascita (chiaro o scuro).
2. **La tavolozza e la forma** sui token, nei due modi: i colori (anche `--ai-accent`), i raggi e le ombre, con una riga di perché; i colori di stato presi dalla famiglia riservata e regolati per il contrasto. Un tema senza ombra scrive `0 0 #0000`, mai `none` (08b1 § 4.2). I valori stanno in `mocks/<id>/tema.css`, che ne ha uno per **ogni** token di C-45 (la tabella di 08a1 § 4.3) nei due modi: è da lì che la 08b1 e la 08c li prendono.
3. **I caratteri**, col nome, la fonte e la licenza: `--font-display` (titoli) e `--font-body` (testo) sono i due caratteri del tema; `--font-mono` (i ticker e i codici) è la pila di sistema `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`, uguale in ogni tema e senza file. Il carattere del testo ha le cifre tabellari (`tnum`) e i segni €, £, $, %, −, à è é ì ò ù.
4. **Gli ornamenti**: al più tre, disegnati in SVG (filigrane, rosoni, sigilli, timbri, cedole, righe di registro, piante, metallo: D-278), ciascuno col posto che l'ossatura gli dà.
5. **La cerimonia**: un solo movimento, lo stesso per i tre momenti (un'analisi finita, un dividendo incassato, un anno da azionista: cambia solo la frase accanto), applicato a un sigillo uguale in ogni tema, descritto in due righe; il suo ultimo fotogramma è lo stato fermo, quello che si vede con «riduci animazioni»; in `tema.css` è il token `--ceremony` (il valore di `animation`) coi suoi `@keyframes`.
6. **Che cosa non fa**: tre divieti propri del tema.

Poi in `mocks/<id>/`: `tema.css`; i caratteri in `fonts/` con la loro licenza (§ 3); gli ornamenti come file `<nome>.svg`, citati da `tema.css` con `url("../<id>/<nome>.svg")` (un indirizzo che vale sia da `<id>/` sia da `_base/`, dove il token è usato) e coi colori scritti dentro il file, perché un'immagine non legge i token della pagina (se un ornamento non regge su tutti e due i fondi i file sono due, `<nome>-light.svg` e `<nome>-dark.svg`, e il blocco di ciascun modo cita il suo; conta come un ornamento solo); e le sette immagini, con uno script di sessione (Playwright, fuori dal repo) che serve `.impeccable/mocks/` da un server statico locale, così gli indirizzi relativi, i caratteri e gli ornamenti si caricano come in un sito. Lo script apre `_base/<pagina>.html`, mette `data-mode` su `<html>`, cambia l'`href` del foglio in `../<id>/tema.css` (collegato, mai iniettato come testo: gli `url()` relativi si romperebbero), aspetta il caricamento del foglio e `document.fonts.ready`, e salva a pagina intera `mocks/<id>/{home,titolo,analisi}-{1280,390}.png` nel modo di nascita e `home-1280-<altro modo>.png`. Prima di salvare controlla che i caratteri del tema risultino caricati in `document.fonts`: un ripiego silenzioso è un difetto. Lo stesso per gli ornamenti: nessuna richiesta di un SVG del tema fallisce o risponde 404, e ognuno risulta richiesto in almeno una delle sette immagini.
«Officina»: `--accent` è il rosso; il giallo vive solo dentro gli SVG degli ornamenti, mai in un token di colore del tema (`--accent`, `--accent-ink`, `--ai-accent`, superfici, linee, testi) né su un testo, un bordo o un pulsante; superfici di metallo e gomma, strumenti di misura, numeri di gara come ornamento, linee di velocità ai margini. Niente cavallino, niente scudo, niente carattere o nome che richiami un costruttore; il rosso dell'accento sta su superfici, ornamenti e segni (il sigillo della cerimonia, il contorno del fuoco), mai su un testo né su un numero.

### 4.3 La lista di controllo, per tema (nel foglio, compilata)

Le soglie sono quelle dei test della 08b1 (§ 6, `themes-contrast.test.ts` e `themes-state.test.ts`) e del caso che la 08b2 § 6 vi aggiunge (la terna degli scenari): un colore approvato qui non deve cadere là. Le voci senza un test (§ 3) si misurano solo qui.

- Contrasto, misurato sui token nei due modi. Almeno 4,5 su `--bg`, `--surface` e `--surface-raised` per tutto ciò che è testo: `--ink`, `--ink-muted`, `--ink-faint`, `--accent-ink`, `--ai-accent`, i quattro stati, i verdetti, gli scenari; stati e verdetti almeno 4,5 anche sulla propria tinta al 15% stesa su `--surface`; `--ink-on-accent` su `--accent` e `--chart-axis` su `--surface` almeno 4,5. Almeno 3 su `--surface` per `--line-strong`, `--accent`, le lenti e i segni dei grafici (`--chart-cat-*`, `--chart-pos`, `--chart-neg`, `--chart-neutral`, `--chart-cost`, `--chart-event-*`). `--line`, `--scrim`, `--chart-grid` e `--chart-seq-*` non hanno soglia (come in 08b1 § 6).
- Dove un testo (un titolo, una frase) passa sopra un ornamento, a 1280 o a 390, il contrasto si misura sul punto peggiore dell'ornamento sotto quel testo, almeno 4,5; se non passa, l'ornamento si schiarisce, si sposta entro i posti dell'ossatura o a quella larghezza si toglie.
- I quattro colori di stato distinguibili fra loro anche senza colore (hanno testo e forma) e della famiglia riservata, in tinta OKLCH: rosso 10–35°, ambra 45–95°, verde 135–170°, neutro con croma al più 0,05. Nelle stesse famiglie anche `--chart-pos` (verde) e `--chart-neg` (rosso).
- L'affidabilità e «non so valutarla» sono un contorno (`--line-strong`, testo `--ink-muted`), uguale per ogni livello, mai un colore di stato; il verdetto è pieno, al 15% della sua tinta, con testo e segno; «superata» è `--warning` al 15% (come 08b2 § 4.2).
- Ribassista, base, rialzista: rosso, neutro, verde; a coppie, visti da un deuterànope (matrice di Machado 2009, severità 1, su RGB lineare), a distanza OKLab per 100 sopra 7,4, in ciascun modo (D-166; il test lo aggiunge la 08b2 § 6).
- L'accento del tema dista almeno 25° di tinta OKLCH da `--danger` e da `--success`, in ciascun modo, senza alternativa (un accento con croma sotto 0,04 è un grigio ed è esente). Solo per «Officina» l'accento dista almeno 25° anche da `--warning`, nei due modi (D-274: il suo rosso non si confonde nemmeno col colore di un avviso; la stessa regola è in 08c § 4).
- Oro, ottone e giallo sono ammessi come colore di un tema (per esempio in Zecca, Caveau, Certificato), anche in `--accent`, tranne in «Officina» (D-313). Un accento d'oro passa le stesse soglie di ogni altro: la sua distanza da `--warning` non si misura, perché quella vale solo per «Officina»; «osserva» e gli avvisi restano riconoscibili per testo e segno, col loro colore riservato.
- Solo per «Officina»: `--accent-ink`, che è testo, non è rosso: è un neutro (croma sotto 0,04) o dista almeno 25° di tinta OKLCH da `--danger` e da `--warning`, nei due modi, misurato e scritto nel foglio.
- Solo per «Officina»: il rosso degli ornamenti è quello di `--accent`; il giallo vive solo dentro gli SVG degli ornamenti (D-313), mai in un token di colore del tema (`--accent`, `--accent-ink`, `--ai-accent`, superfici, linee, testi) né su un testo, un bordo o un pulsante. Nessun rosso scritto negli SVG con croma sopra 0,04 ha tinta OKLCH fra 10° e 35°; si misura sui file e si scrive nel foglio.
- I sei colori di categoria dei grafici a distanza OKLab di almeno 0,10 a coppie, in ciascun modo.
- I tre colori delle lenti a distanza OKLab di almeno 0,10 fra loro e da ciascuno dei tre `--scenario-*`, in ciascun modo.
- `--chart-neutral` a distanza OKLab di almeno 0,10 da `--scenario-base`, in ciascun modo (stanno nello stesso grafico, quello dei dividendi).
- Nessun ornamento sotto un numero, in una tabella, in un grafico.
- L'ultimo fotogramma della cerimonia è uguale al sigillo senza animazione.
- A 390 nessuno scorrimento orizzontale; i tocchi di 44 px.
- La stampa e l'email non dipendono dal tema (non si disegnano qui: sono della 08b1).
- Nessun nome, logo, carattere o simbolo di un marchio.

### 4.4 La scelta

La pagina del collaudo mette i nove in colonna per ciascuna delle tre pagine, a 1280, poi a 390, e dà un ordine consigliato dei nove, col perché in una riga per tema. Le domande della sessione sono tre:

1. **Il tema di casa**: i tre consigliati come opzioni, il primo per primo, e risposta libera per un altro.
2. **Gli altri otto**: l'ordine consigliato, oppure l'elenco scritto dall'owner, che può anche scartarne uno.
3. **I nomi**: tutti confermati, oppure quali cambiano e come. Ogni tema si mostra col nome italiano e con quello inglese proposto dalla sessione; l'owner conferma o cambia l'uno e l'altro. L'id non cambia mai, anche se cambia il nome: è interno (cartelle, file, cookie, colonna) e nessuno lo vede.

Se l'owner chiede un cambio, il tema si ridisegna nella stessa sessione, ripassa la lista di controllo, le sue sette immagini si rifanno e la domanda si ripete solo per lui. Se nessuno gli va come tema di casa, si chiede che cosa manca al più vicino e si ridisegna quello. La sessione si chiude quando c'è il tema di casa e ognuno degli altri è approvato o scartato: la 08c costruisce solo disegni approvati.

Le risposte entrano nell'indice come decisioni (§ 3). `08-ossatura.md` registra, in ordine: id, nome italiano, nome inglese, modo di nascita, e quale è il tema di casa.

## 5. Vincoli e trappole

- **L'asticella** (D-160) e «la meraviglia batte la calma» (D-273): un tema che è una tinta diversa dello stesso aspetto si rifà. I temi devono essere mondi diversi sulla stessa ossatura.
- **Il segnale comanda, l'ornamento serve** (D-279): la lista di controllo è un cancello, non un consiglio.
- **Il repo è pubblico**: nei disegni solo dati del seed; nessuna immagine di terzi; ogni carattere col testo della sua licenza accanto ai file.
- **Niente marchi** (D-274), in nessun file: nemmeno nei commenti, nei nomi dei file, nelle descrizioni.
- **I disegni non sono codice dell'app**: `.impeccable/mocks/` non è importato da niente; ciò che si porta nell'app lo scrivono la 08b1 e la 08c, dal foglio e dai valori di `mocks/<id>/tema.css`.
- **Position-blind** e **il modello dichiara, il codice verifica**: niente da dire qui.

## 6. I test

Nessun test nuovo: non cambia codice. `ci:local` verde come ultimo passo prima dell'OK al commit.

## 7. Il collaudo

Ordine: i disegni e i fogli; la pagina; le tre scelte dell'owner; i documenti di § 9; `ci:local`; l'esito aggiunto alla pagina; l'OK al commit.

- **A**: `ci:local` verde.
- **La pagina che l'owner guarda**: i nove temi sulle tre pagine, alle due larghezze, la home nei due modi; per ogni tema la cerimonia in movimento, con un pulsante che la ripete; sotto ciascuno il suo nome nelle due lingue, il suo foglio in breve e la lista di controllo; l'ordine consigliato (§ 4.4).
- **Impatto su chi usa l'app**: nessuno.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno. Le tre scelte di § 4.4 sono decisioni dell'owner (`WORKFLOW.md` § 1 regola 5), chieste con le domande della sessione dopo che ha aperto la pagina.

## 8. Messa in esercizio

Niente.

## 9. Documentazione

- `.impeccable/themes/*.md`, `.impeccable/mocks/**` (tracciati: sono il riferimento della 08b1 e della 08c). Ogni immagine al più 500 kB (PNG compresso). I fogli non citano `doc/evoluzioni/` né numeri di decisione: restano dopo la serie. `.impeccable/mocks/` serve fino all'ultima 08c e lo cancella la 25.
- `doc/evoluzioni/08-ossatura.md`: l'elenco ordinato dei temi (id, nome italiano, nome inglese, modo di nascita) e quello di casa.
- `CLAUDE.md`: «Last Updated» sostituita (al più 1.100 caratteri, D-21) e la 08a2 tolta da «Live:» in § Next Priorities; nessun'altra sezione, saldo atteso intorno a zero.
- Indice: le decisioni dell'owner; T-240 confermata o corretta; riga C2; la riga C6 (08c) con l'ordine.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Il tema di casa nell'app, il meccanismo, la pagina delle impostazioni | 08b1 |
| Gli altri otto temi nell'app | 08c, uno per sessione, nell'ordine scelto |
| Stampa ed email | 08b1 (neutre, uguali per ogni tema) |
| Via `.impeccable/mocks/` (i fogli di `.impeccable/themes/` restano) | 25 |

---

`/implementa doc/evoluzioni/08a2-temi-a-confronto.md` · Fable 5.2 · high · L · un lavoro di gusto che decide la direzione: nove mondi visivi diversi sulla stessa ossatura (`high` per la qualità dei disegni, che è tutto ciò che questa sessione consegna: D-158, D-295).
