# 08a2 — I nove temi a confronto: disegnati sulle stesse tre pagine, per scegliere quello di casa

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08a, T-239). 
> **Dipende da**: 08a1 unita (`doc/evoluzioni/08-ossatura.md` col contratto dei token, C-45; `PRODUCT.md` nuovo). **La usano**: 08b1 (costruisce il tema di casa), 08c (gli altri otto, nell'ordine scelto qui).

L'owner vuole temi che facciano dire «wow» (punto 7), e ha detto che li vuole tutti (D-281). Quale si vede per primo, e in che ordine arrivano gli altri, si decide davanti ai disegni, non a parole.

## 1. Il problema oggi

1. **Nessun tema esiste**: un solo aspetto scuro, senza nome (`DESIGN.md:91`: i neutri scuri «are not a theme, they are the absence of a theme»). Nella cartella `.impeccable/` ci sono solo `config.json`, `design.json`, `hook.cache.json`.
2. **Le nove direzioni sono nomi e una riga** (D-280, D-274): Certificato azionario, Assemblea dei soci, Caveau, Zecca, Cantiere dell'impresa, Raccolto, Atlante, Osservatorio, e il tema ispirato alle auto da corsa, che la pianificazione ha chiamato «Officina» (T-240).
3. **Un carattere per tema oggi non si potrebbe nemmeno fotografare**: i caratteri arrivano da un `@import` di Google Fonts (`app/globals.css:1`) e la suite visuale blocca ogni host esterno (`e2e/support/test.ts:84-92`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| E1 | Per ciascuno dei nove temi, un foglio di direzione: l'idea in tre righe, la tavolozza chiara e scura sui token del contratto, i due caratteri con la loro licenza, gli ornamenti (disegnati, mai fotografati) e dove stanno, la cerimonia (un movimento solo), ciò che il tema non fa | `.impeccable/themes/<id>.md`, nove file |
| E2 | Ogni tema disegnato sulle stesse tre pagine (home, pagina del titolo, pagina dell'analisi), coi dati del seed, a 1280 e 390, nel suo modo «di nascita», più la home nell'altro modo | `.impeccable/mocks/<id>/`: sette immagini per tema |
| E3 | Una pagina di confronto che mette i nove uno accanto all'altro, pagina per pagina | la pagina del collaudo (privata) |
| E4 | In ogni disegno verdetto, affidabilità, guadagno e perdita, ribassista/base/rialzista sono riconoscibili e uguali di famiglia di tinta; nessun ornamento sta sotto un numero, in una tabella o in un grafico | la lista di controllo di § 4.3, compilata per tema |
| E5 | Il tema «Officina» non porta nome, logo, carattere o simbolo di un marchio, e il suo rosso non si confonde col rosso di una perdita né col colore di un avviso | la stessa lista; la distanza dell'accento da `--danger` e da `--warning` misurata, almeno 25° ciascuna |
| E6 | L'owner sceglie il tema di casa e l'ordine degli altri otto; i nomi di lavoro sono confermati o cambiati | le decisioni nell'indice (§ 3) |
| E7 | Nessun file di codice toccato | `git diff --stat` |

## 3. Decisioni

- **Dell'owner**: D-52 (i disegni li produce impeccable, in `.impeccable/mocks/`), D-273 (i temi cambiano anche carattere e ornamenti; chiaro e scuro per ciascuno), D-274 (il tema delle auto da corsa: rosso, giallo, meccanica, velocità, officina, senza cavallino, logo, carattere o nome di un marchio, nemmeno nel nome), D-275 (gli stati riconoscibili in ogni tema), D-278, D-279, D-280 (le direzioni), D-281 (tutti e nove alla prima uscita; quello di casa si decide davanti ai disegni).
- **Adottate, ribaltabili**: T-239 (nove temi su tre pagine vere a 1280 e 390), T-240 («Officina»; gli altri nomi sono di lavoro finché questa sessione non li conferma).
- **Adottate qui, ribaltabili** (T-276):
  - **I disegni sono pagine vere**, non illustrazioni: tre pagine HTML statiche costruite una volta sull'ossatura coi dati del seed, e nove fogli di tema che riempiono i token del contratto. Cambia solo il tema: così il confronto è onesto, e ciò che si approva si può costruire.
  - **I caratteri sono file con licenza aperta** (SIL Open Font License o equivalente), scaricati in questa sessione nella cartella dei disegni; la licenza è scritta nel foglio del tema. Nessun carattere che imiti quello di un marchio.
  - **Sette immagini per tema**: le tre pagine alle due larghezze nel modo di nascita, più la home a 1280 nell'altro modo.
  - **Le scelte dell'owner in questa sessione sono tre**, e sono il passo suo: il tema di casa; l'ordine degli altri otto; i nomi. Diventano decisioni numerate nell'indice (i primi numeri liberi quel giorno).
  - **Le soglie della lista di controllo sono numeri** (contrasti, 25° fra accento e rosso o verde, per «Officina» anche l'ambra, intervalli di tinta delle famiglie, distanza fra le categorie e fra gli scenari visti da un deuterànope), gli stessi dei test della 08b1 e del caso che la 08b2 vi aggiunge; l'ambra di «Officina» non ha un test: la misura sta nel foglio.
  - **La cerimonia è un movimento solo per i tre momenti**, applicato a un sigillo uguale in ogni tema (lo disegna la 08b2): dal tema vengono il movimento e il colore.
  - **Un tema che non passa la lista di controllo si ridisegna prima di mostrarlo**; uno che l'owner scarta esce dall'elenco e la 08c lo salta (D-281 li voleva tutti: toglierne uno è una decisione sua, registrata).

## 4. La soluzione

### 4.1 Le tre pagine di base (`.impeccable/mocks/_base/`)

`home.html`, `titolo.html`, `analisi.html`: HTML e CSS statici, senza script, che seguono `08-ossatura.md` (gerarchia, griglia, componenti) e usano **solo** i token del contratto (C-45) per colori, raggi, ombre, caratteri, ornamenti. I contenuti sono quelli del seed (società inventate, cifre tonde): un titolo «da comprare» con le lenti e l'affidabilità, il righello, i tre scenari, un grafico, una tabella, un avviso «superata», la scheda del prossimo passo. `tema.css` vuoto come modello: l'elenco dei token da riempire, per `[data-mode="light"]` e `[data-mode="dark"]`.

### 4.2 I nove fogli (`.impeccable/themes/<id>.md`) e i loro disegni

Gli id: `certificato`, `assemblea`, `caveau`, `zecca`, `cantiere`, `raccolto`, `atlante`, `osservatorio`, `officina`. Per ciascuno, con la skill `impeccable` (un seme di concetto tirato per tema, il foglio scritto come contratto di direzione):

1. **L'idea**: che cosa evoca del possedere un'impresa, in tre righe, e il modo di nascita (chiaro o scuro).
2. **La tavolozza** sui token, nei due modi; i colori di stato presi dalla famiglia riservata e regolati per il contrasto.
3. **I caratteri**: titoli e testo (e cifre tabellari per i numeri), col nome, la fonte e la licenza.
4. **Gli ornamenti**: al più tre, disegnati in SVG (filigrane, rosoni, sigilli, timbri, cedole, righe di registro, piante, metallo: D-278), ciascuno col posto che l'ossatura gli dà.
5. **La cerimonia**: un solo movimento, lo stesso per i tre momenti (un'analisi finita, un dividendo incassato, un anno da azionista: cambia solo la frase accanto), applicato a un sigillo uguale in ogni tema, descritto in due righe; il suo ultimo fotogramma è lo stato fermo, quello che si vede con «riduci animazioni»; in `tema.css` è il token `--ceremony` (il valore di `animation`) coi suoi `@keyframes`.
6. **Che cosa non fa**: tre divieti propri del tema.

Poi `mocks/<id>/tema.css` e, con uno script di sessione (Playwright sul file locale, fuori dal repo), le sette immagini.

«Officina»: rosso e giallo come accenti, superfici di metallo e gomma, strumenti di misura, numeri di gara come ornamento, linee di velocità ai margini. Niente cavallino, niente scudo, niente carattere o nome che richiami un costruttore; il rosso dell'accento sta su superfici e ornamenti, mai su un numero.

### 4.3 La lista di controllo, per tema (nel foglio, compilata)

Le soglie sono quelle dei test della 08b1 (§ 6, `themes-contrast.test.ts` e `themes-state.test.ts`) e del caso che la 08b2 § 6 vi aggiunge: un colore approvato qui non deve cadere là.

- Contrasto, misurato sui token nei due modi. Almeno 4,5 su `--bg`, `--surface` e `--surface-raised` per tutto ciò che è testo: `--ink`, `--ink-muted`, `--ink-faint`, `--accent-ink`, i quattro stati, i verdetti, gli scenari; stati e verdetti almeno 4,5 anche sulla propria tinta al 15% stesa su `--surface`; `--ink-on-accent` su `--accent` e `--chart-axis` su `--surface` almeno 4,5. Almeno 3 per `--line-strong`, `--accent`, le lenti e i segni dei grafici.
- I quattro colori di stato distinguibili fra loro anche senza colore (hanno testo e forma) e della famiglia riservata, in tinta OKLCH: rosso 10–35°, ambra 45–95°, verde 135–170°, neutro con croma al più 0,05.
- Ribassista, base, rialzista: rosso, neutro, verde; a coppie, visti da un deuterànope (matrice di Machado 2009, severità 1, su RGB lineare), a distanza OKLab per 100 sopra 7,4, in ciascun modo (D-166; il test lo aggiunge la 08b2 § 6).
- L'accento del tema dista almeno 25° di tinta OKLCH da `--danger` e da `--success`, in ciascun modo, senza alternativa (un accento con croma sotto 0,04 è un grigio ed è esente). Solo per «Officina» l'accento dista almeno 25° anche da `--warning`, nei due modi (D-274: il suo rosso non si confonde nemmeno col colore di un avviso; la stessa regola è in 08c § 4).
- I sei colori di categoria dei grafici a distanza OKLab di almeno 0,10 a coppie, in ciascun modo.
- Nessun ornamento sotto un numero, in una tabella, in un grafico.
- A 390 nessuno scorrimento orizzontale; i tocchi di 44 px.
- La stampa e l'email non dipendono dal tema (non si disegnano qui: sono della 08b1).
- Nessun nome, logo, carattere o simbolo di un marchio.

### 4.4 La scelta

La pagina del collaudo mette i nove in colonna per ciascuna delle tre pagine, a 1280, poi a 390. L'owner sceglie con le domande della sessione (una scelta per domanda): il tema di casa; l'ordine degli altri; per ogni nome di lavoro, «va bene» o il nome nuovo. Le risposte entrano nell'indice come decisioni, e in `08-ossatura.md` come elenco ordinato dei temi.

## 5. Vincoli e trappole

- **L'asticella** (D-160) e «la meraviglia batte la calma» (D-273): un tema che è una tinta diversa dello stesso aspetto si rifà. I temi devono essere mondi diversi sulla stessa ossatura.
- **Il segnale comanda, l'ornamento serve** (D-279): la lista di controllo è un cancello, non un consiglio.
- **Il repo è pubblico**: nei disegni solo dati del seed; nessuna immagine di terzi; ogni carattere con la sua licenza scritta.
- **Niente marchi** (D-274), in nessun file: nemmeno nei commenti, nei nomi dei file, nelle descrizioni.
- **I disegni non sono codice dell'app**: `.impeccable/mocks/` non è importato da niente; ciò che si porta nell'app lo scrivono la 08b1 e la 08c dai fogli.
- **Position-blind** e **il modello dichiara, il codice verifica**: niente da dire qui.

## 6. I test

Nessun test nuovo: non cambia codice. `ci:local` verde prima della pagina.

## 7. Il collaudo

- **A**: `ci:local` verde.
- **La pagina che l'owner guarda**: i nove temi sulle tre pagine, alle due larghezze, la home nei due modi; sotto ciascuno il suo foglio in breve e la lista di controllo.
- **Impatto su chi usa l'app**: nessuno.
- **Passo dell'elenco chiuso dell'obbligo 4**: le tre scelte dell'owner (§ 4.4).

## 8. Messa in esercizio

Niente.

## 9. Documentazione

- `.impeccable/themes/*.md`, `.impeccable/mocks/**` (tracciati: sono il riferimento della 08b1 e della 08c); `doc/evoluzioni/08-ossatura.md` (l'elenco ordinato dei temi e quello di casa). `CLAUDE.md`: «Last Updated».
- Indice: le decisioni dell'owner; T-240 confermata o corretta; riga C2; la riga C6 (08c) con l'ordine.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Il tema di casa nell'app, il meccanismo, la pagina delle impostazioni | 08b1 |
| Gli altri otto temi nell'app | 08c, uno per sessione, nell'ordine scelto |
| Stampa ed email | 08b1 (neutre, uguali per ogni tema) |

---

`/implementa doc/evoluzioni/08a2-temi-a-confronto.md` · Fable 5.2 · high · L · un lavoro di gusto che decide la direzione: nove mondi visivi diversi sulla stessa ossatura (`high` per la qualità dei disegni, che è tutto ciò che questa sessione consegna).
