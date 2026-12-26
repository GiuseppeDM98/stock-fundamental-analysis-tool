# 08a1 — L'audit di tutte le pagine, l'ossatura comune a ogni tema, `PRODUCT.md` con le quattro regole nuove

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08a, T-239; il file di prima è in `git log -- doc/evoluzioni/08a-redesign-direzione.md`). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 19 rilievi, 2 decisioni.
> **Dipende da**: tutto il blocco B unito (ogni pagina esiste: pagina del titolo, consulente, campanella). **La usano**: 08a2 (disegna i temi su questa ossatura), 08b1 (il contratto dei token), 08b2 e 08b3 (l'ossatura pagina per pagina; i rilievi gravi dell'audit da chiudere), 08c (il contratto e i posti dell'ornamento).

Nove temi che cambiano anche carattere e ornamenti (D-273) reggono solo se sotto c'è una cosa che non cambia mai: dove sta ogni cosa in una pagina, e con quali nomi il codice chiama i colori.

## 1. Il problema oggi

1. **L'app ha un solo aspetto, scuro, e lo ha scritto dappertutto**: 945 classi di tavolozza dirette in `app`, `components`, `lib` al commit `7a351fb`, esclusa `app/tailwind-v3-palette.css` (slate 673, sky 91, violet 63, red 44, amber 42, emerald 26, rose 3, blue, fuchsia e indigo 1 ciascuna); righe con almeno una, per file (`git grep -cE`): `portfolio-list` 82, `analyses-list` 57, `advisor-client` 37, `watchlist-client` 35…, colori esadecimali in tre componenti (`advisor-client.tsx`, `nav-bar.tsx:119`, `:240`, `portfolio-history-chart.tsx`), nel gradiente del `body` (`app/globals.css:152-155`), nell'ombra di `.card` (:165). I token sono tredici (`:root`, :128-146): due sole superfici (`--bg`, `--card`), nessuno di raggio o di ombra; i caratteri stanno a parte, in `@theme` (:38-43).
2. **Gli stessi stati hanno colori diversi da pagina a pagina**: ribassista, base, rialzista sono rosso, grigio, verde in `analyses-list.tsx:186-188`, verde, grigio, **rosa** nella tabella di confronto (`components/report/valuation-ruler.tsx:237-239`), verde, **azzurro**, rosso, con tre tratteggi, nel grafico dei dividendi (`components/report/dividend-chart.tsx:36-40`); le tre schede del valore hanno lo stesso bordo (`fair-value-cards.tsx:46`) contro ciò che `DESIGN.md:193` dice.
3. **`PRODUCT.md` vieta ciò che l'owner ora chiede.** «Precise. Analytical. Calm.» (:32); «It does not hype, celebrate, or gamify» (:34); «Signal over decoration» (:46); «Avoid compounding visual complexity with ornament» (:50). E parla ancora di quattro stadi con «Screen» e «Compare» e di «price alerts and bi-monthly re-analysis» (:18, :20-26, :51).
4. **Nessun audit è mai stato fatto su tutte le pagine insieme**, e da quando la spec vecchia è stata scritta le pagine sono cresciute: la pagina del titolo (07b, 07b2, 20), il consulente a tre schede col report a pagine (23a…23d), la campanella (19b), la pagina delle impostazioni che ancora non c'è.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| D1 | Un audit (`impeccable audit`) di ogni pagina e di ogni stato di § 4.1, sul server isolato col seed e le guardie della suite, a 1280 e 390: i rilievi numerati, con la gravità, ordinati per pagina, in un file tracciato | `doc/evoluzioni/08-audit.md` |
| D2 | L'ossatura: per ogni pagina e ogni stato di § 4.1 (e per `/settings`, che nasce con la 08b1) la gerarchia (che cosa si legge per primo, secondo, terzo), la griglia alle due larghezze, i componenti e il loro ruolo; per finestre, menu e cassetti una sola forma comune; identica in ogni tema | `doc/evoluzioni/08-ossatura.md` |
| D3 | Il contratto dei token: i nomi con cui il codice chiamerà superfici, testo, linee, stato, scenari, lenti, grafici, forma e carattere, quali sono riservati e che cosa resta libero al tema (oro, ottone e giallo compresi: D-313), e le regole del velo e dei pulsanti | lo stesso file, § «Token»; C-45 nell'indice |
| D4 | `PRODUCT.md` porta le quattro regole nuove dell'owner e non parla più di ciò che l'app non è | il diff di `PRODUCT.md` |
| D5 | Nessun file dell'app toccato | `git diff --stat`: niente sotto `app/`, `components/`, `lib/` |

## 3. Decisioni

- **Dell'owner**: D-51 (redesign completo; la North Star può cambiare), D-160 (l'asticella: il miglior design che l'app possa avere, non una pulizia), D-273 («nell'aspetto la meraviglia batte la calma»), D-276 (il tono), D-277 (celebrare), D-278 (movimento e immagini), D-279 (ornamento e colore), D-158 e D-295 (2026-12-26: ogni sessione del redesign gira su Fable 5.2 a `high`), D-313 (2026-12-26: oro, ottone e giallo ammessi come colore di un tema anche su pulsanti e collegamenti, tranne in «Officina», dove l'accento è il rosso e il giallo vive solo negli ornamenti; i colori di stato restano riservati e riconoscibili, le soglie non cambiano).
- **Adottate, ribaltabili**: T-239 (la 08a divisa: questa è audit e ossatura).
- **Adottate qui, ribaltabili** (T-275):
  - **I colori di stato hanno la stessa famiglia di tinta in ogni tema** (verde per «compra» e guadagno, ambra per «osserva» e avviso, rosso per perdita ed errore, neutro per «sopra il valore»): un tema ne regola chiarezza e saturazione per il contrasto, non la famiglia di tinta, e non usa i token di stato per decorare. Nella propria tavolozza può però avere un oro, un ottone o un giallo, cioè la famiglia dell'ambra, anche come `--accent`; non «Officina», il cui `--accent` è il rosso e il cui giallo vive solo negli ornamenti (D-313). Accanto a un verdetto o a un avviso l'ambra dello stato resta distinguibile: la tengono le soglie di contrasto di 08a2 § 4.3 e il testo e la forma che ogni stato porta oltre al colore (§ 4.2). La distanza di tinta dell'accento è quella di 08a2 § 4.3: almeno 25° da `--danger` e da `--success` in ogni tema, anche da `--warning` solo in «Officina».
  - **Ribassista, base, rialzista sono tre token**, uguali su ogni superficie: rosso, neutro, verde.
  - **Le classi di tavolozza si sostituiscono con token di ruolo**, non rimappando la scala dei grigi: un tema chiaro la capovolgerebbe.
  - **Il contratto non tiene token senza un uso** (2026-12-26): i pulsanti pieni sono tutti del colore dell'accento, anche quelli che lanciano l'AI, e il pulsante che cancella non è pieno; il solo testo su un fondo pieno è quindi `--ink-on-accent` (§ 4.3).
  - **L'ossatura non sceglie caratteri, tinte né ornamenti**: dice dove un ornamento può stare (i margini della pagina, la fascia del titolo di pagina, i separatori di sezione) e dove mai (sotto un numero, dentro una tabella o un grafico).
  - **I due file tracciati vivono nella cartella della serie** e li porta via la 25, dopo che `DESIGN.md` li ha assorbiti (08b3).

## 4. La soluzione

Ordine: 1) `PRODUCT.md` (§ 4.4), perché la skill lo legge come contesto e le quattro regole sono già decise (D-276…D-279); 2) l'audit (§ 4.1); 3) l'ossatura (§ 4.2); 4) il contratto dei token (§ 4.3), già fissato in C-45. `DESIGN.md` descrive ancora l'aspetto di oggi, che questo blocco sostituisce: uno scostamento da `DESIGN.md` non è un rilievo.

### 4.1 L'audit

Sul server isolato (`WORKFLOW.md § 3`, porta 3200) col seed, con le guardie della suite nel browser (`installNetworkGuards` di `e2e/support/test.ts`) e l'orologio a mezzogiorno UTC del giorno del seed, come dicono `WORKFLOW.md § 3` e `doc/guide/collaudo.md § 5`: vale per le fotografie e anche per l'audit, che giudica l'aspetto su quelle fotografie o su un browser con le stesse guardie, mai su una pagina aperta senza. Una pagina senza prezzo o verdetto per colpa dell'ambiente non si audita.

**L'elenco delle pagine**, come utente B (ha profilo, proposta, strategia, avvisi) e come utente A, a 1280 e 390: `/`, `/analyze` (vuota; con un dataset; una corsa finita con `?resume=`), `/analyses`, tre pagine d'analisi (con le lenti; «non so valutarla»; superata), `/stocks/` di sette titoli (`ORNT`, operativo, con lenti e lotto; `AIRN.MI`, banca; `FNCT.MI`, regolato, con dividendi; `RETE`, regolato con la base regolata, senza analisi; `IMMO`, immobiliare; `NVAL`, «non so valutarla»; `STOR`, storico dei dati), `/portfolio`, `/watchlist`, `/advisor` nelle tre schede e il report nelle sei pagine, la campanella aperta, `/login`, `/register`; la stampa di un'analisi. Il seed non ha una holding: la sua pagina segue l'ossatura delle altre e non si audita.

**Gli stati**, che si guardano e hanno l'ossatura ma non fanno parte dell'elenco delle pagine (su quello cicla la 08b3 § 4.3): `/` senza sessione; `/`, `/analyses`, `/portfolio`, `/watchlist`, `/advisor` di un utente appena registrato (ricetta di `WORKFLOW.md § 3`); un'analisi interrotta, una in corso e una senza valori (`e2e_an_cut`, `e2e_an_live`, `e2e_an_legacy`); le finestre di `/portfolio` e il menu dei blocchi dell'incolla in `/analyze`; a 390 il cassetto della barra e quello delle sessioni del consulente. Le pagine si guardano in inglese; home, pagina del titolo e pagina dell'analisi anche in italiano a 390.

Per ogni pagina e per ogni stato la skill `impeccable` in modo `audit` e, a parte, tre domande a cui si risponde in una riga: che cosa si legge per primo? è la cosa giusta? che cosa ruba l'occhio senza portare un dato? `doc/evoluzioni/08-audit.md`: una sezione per pagina coi suoi stati, i rilievi con la gravità (quella della skill: P0 e P1 sono i «rilievi gravi» che la 08b2 e la 08b3 devono chiudere, P2 e P3 no), lo screenshot di riferimento per nome (le immagini restano fuori dal repo, nella pagina del collaudo). Ogni rilievo ha un numero stabile (`<pagina>-<n>`), la gravità, il file e la riga; ciò che si ripete su più pagine (colori cablati, fuoco spento) si scrive una volta, in una sezione «Comuni a tutte». La copia del resoconto che la skill salva da sé non si committa: vale `08-audit.md`.

### 4.2 L'ossatura (`doc/evoluzioni/08-ossatura.md`)

Per ogni pagina e ogni stato di § 4.1, tranne finestre, menu e cassetti: la gerarchia in tre livelli; la griglia a 1280 (colonne, larghezza massima del contenuto, dove va ciò che è secondario) e a 390 (l'ordine in colonna, che cosa si chiude in un pannello); i componenti con una riga di ruolo; i **posti dell'ornamento** (al più tre per pagina) e i **posti vietati**; i **momenti di cerimonia** (D-277, D-278): un'analisi finita, un dividendo incassato, un anno da azionista di un titolo; mai un prezzo, mai un guadagno. Per ogni pagina anche lo stato vuoto; per finestre, menu e cassetti una volta sola, la forma comune.

In più `/settings`, che non c'è ancora e quindi non ha audit: gerarchia, griglia alle due larghezze, componenti e posti dell'ornamento per le quattro sezioni di D-282 (aspetto, AI, avvisi, lingua; i controlli sono in 08b1 § 4.4). La costruisce la 08b1.

Regole comuni, scritte una volta: un numero che l'owner usa per decidere non sta mai sopra una texture o un'immagine; verdetto, affidabilità e «superata» hanno sempre testo e forma oltre al colore; una tabella di dati non cambia struttura col tema; i grafici usano i soli token del contratto: quelli dei grafici, e per uno scenario i suoi `--scenario-*` (§ 4.3); il marcatore di oggi è `--ink`; mai un colore scritto a mano; il tocco è di 44 px; a 390 nessuno scorrimento orizzontale; `--ornament-header` sta nella fascia del titolo di pagina, mai dietro una cifra: dove l'intestazione porta prezzo, verdetto o valore (pagina del titolo, pagina dell'analisi) l'ossatura gli disegna un'area propria, accanto o sopra, oppure dice che non c'è.

### 4.3 Il contratto dei token (C-45)

| Famiglia | Token | Riservati (uguale famiglia di tinta in ogni tema) |
|---|---|---|
| Superfici | `--bg`, `--surface`, `--surface-raised`, `--surface-sunken`, `--line`, `--line-strong`, `--scrim` (il velo dietro finestre e cassetti, già con la sua trasparenza) | no |
| Testo | `--ink`, `--ink-muted`, `--ink-faint`, `--ink-on-accent` (il testo su un pulsante pieno) | no |
| Tema | `--accent`, `--accent-ink`, `--ai-accent` | no: oro, ottone e giallo sono ammessi, tranne in «Officina» (D-313) |
| Stato | `--success`, `--warning`, `--danger`, `--neutral` | **sì** |
| Verdetto | `--verdict-buy` (= `--success`), `--verdict-watch` (= `--warning`), `--verdict-over` (= `--neutral`) | **sì** |
| Scenari | `--scenario-bear` (= `--danger`), `--scenario-base` (= `--neutral`), `--scenario-bull` (= `--success`) | **sì** |
| Lenti | `--lens-skeptic`, `--lens-optimist`, `--lens-quality` | no, ma a distanza OKLab di almeno 0,10 fra loro e da ciascuno dei tre scenari, in ciascun modo |
| Grafici | `--chart-cat-1..6`, `--chart-seq-1..5`, `--chart-pos`, `--chart-neg`, `--chart-neutral`, `--chart-grid`, `--chart-axis`, `--chart-cost`, `--chart-event-capital`, `--chart-event-dividend`, `--chart-event-sold`, `--chart-event-analysis` | `--chart-pos`, `--chart-neg` sì. `--chart-neutral` sta nello stesso grafico di `--scenario-base` (dividendi): distanza OKLab fra i due almeno 0,10, in ciascun modo; la forma del segno (barra o linea) resta diversa comunque |
| Forma | `--radius-sm`, `--radius-md`, `--radius-lg`, `--shadow-card`, `--shadow-pop` | no |
| Carattere | `--font-display`, `--font-body`, `--font-mono` | no |
| Ornamento | `--ornament-page`, `--ornament-header`, `--ornament-rule` (un'immagine o `none`) | no |
| Cerimonia | `--ceremony` (il valore di `animation`, coi `@keyframes` nello stesso file del tema; in un tema non è mai `none`) | no |

Dove la tabella scrive «=», il file del tema (e il blocco di stampa) scrive l'alias, per esempio `--verdict-buy: var(--success)`, mai un valore suo. `bg-black`, `bg-white`, `text-white` e `text-black` contano come classi di tavolozza, con o senza opacità, senza eccezioni: il velo dietro finestre e cassetti è `bg-scrim`, senza modificatore.

Ogni pulsante pieno è `bg-accent text-ink-on-accent`, anche quello che lancia l'AI: `--ai-accent` colora testi, bordi e fondi tenui, mai un fondo pieno sotto un testo. Il pulsante che cancella non è pieno: `border-danger bg-danger/15 text-danger`.

Dai token di oggi (i nomi vecchi non sono del contratto: restano come alias finché un componente li usa, 08b1 § 4.2): `--card` → `--surface`; `--muted` → `--ink-muted`; `--chart-1..4` → la famiglia nuova: `--chart-1` → `--chart-neutral`, `--chart-2` → `--scenario-bull`, `--chart-3` → `--scenario-base`, `--chart-4` → `--scenario-bear` (di D-56 resta che si migrano e si tolgono; la mappa che fissava la sostituisce questa, T-275, perché ora gli scenari hanno token propri); `--bg`, `--accent`, `--success`, `--warning`, `--danger`, `--chart-grid`, `--chart-axis` tengono il nome. Le tinte passano dai modificatori sui token (`bg-success/15`: D-55).

### 4.4 `PRODUCT.md`

- § tono (:32-34): «Preciso nei numeri, teatrale nella cornice: i numeri non mentono e non si agitano mai; tutto ciò che li circonda può stupire.» (D-276), e «Non spinge mai a comprare e non festeggia mai un prezzo né un guadagno: celebra i fatti dell'essere socio, cioè un'analisi finita, un dividendo incassato, un anno da azionista.» (D-277). L'onestà sui numeri resta la prima regola («When the data is bad, it says so plainly» resta). Di :34, «The tool projects quiet competence — serious enough…, approachable enough…» perde «projects quiet competence» e tiene il resto («The tool is serious enough to trust with real money decisions and approachable enough that a non-professional isn't intimidated»); «When the price is right, it says so without fanfare» resta (è D-277).
- Gli anti-riferimenti (:38-42) restano tutti e cinque, e restano vietati coriandoli, numeri che lampeggiano o salgono in verde, progressi a punti, foto d'archivio di soldi, sfumature da pagina pubblicitaria. Si aggiunge ciò che entra (D-278): il movimento come cerimonia (un sigillo che si imprime, una pagina che gira, un'incisione che si traccia), che si ferma con «riduci animazioni»; l'iconografia del possedere un'impresa, disegnata e mai fotografata (filigrane, rosoni incisi, sigilli, timbri, cedole, libro dei soci, piante di fabbrica, metallo).
- I principi (:46-50): «Signal over decoration» diventa «Il segnale comanda, l'ornamento serve» (D-279: un tema può portare ornamenti ai margini della pagina, mai sotto un numero né dentro una tabella o un grafico; i colori di stato sono riservati e riconoscibili in ogni tema, il resto della tavolozza è del tema), e il corpo di :46 si sostituisce per intero col testo di D-279 qui fra parentesi, tradotto: non restano né «Every visual element earns its place…» né «Ambient glow, motion, and color…»; «Confident sparsity» (:47) perde «Precision tools don't need visual reassurance» e tiene il resto (lo spazio bianco è voluto, la densità la guadagna la quantità dei dati: D-273); «Hierarchy through weight, not color» (:48) diventa: la gerarchia la portano scala e peso dei caratteri; i colori di stato sono riservati e mai decorativi, il resto della tavolozza è del tema (D-279); «Calm under complexity» perde «Avoid compounding visual complexity with ornament» e tiene «layout and whitespace are the primary stress-reducers» per le pagine dense.
- :14 («precision and calm, not reassurance and hype»), :18, :20-26, :51: riscritte sull'app di oggi (Scopri, Decidi, Segui; il consulente; nessun «Screen», nessun «Compare», gli avvisi come sono).
- § Accessibility (:55): «targeting WCAG AA for text» e «No specific WCAG level formally required» diventano «WCAG AA contrast is required in every theme and mode: 4.5:1 for text, 3:1 for interface marks»; tastiera, HTML semantico, fuoco visibile e la frase su «riduci animazioni» restano.
- Il file resta in inglese (i documenti del repo lo sono); le frasi dell'owner si traducono fedelmente.

## 5. Vincoli e trappole

- **Position-blind** e **il modello dichiara, il codice verifica**: qui non vuol dire niente di nuovo; nessun prompt e nessun controllo si toccano.
- **`DESIGN.md` non si tocca** e non si rigenera a memoria (CLAUDE.md § Hard invariants): lo sostituisce la 08b3 con la skill.
- **L'audit viene prima dell'ossatura**: nessuna riga dell'ossatura si scrive prima che la pagina sia stata guardata.
- **L'asticella** (D-160): un'ossatura che è la pagina di oggi con le classi cambiate si rifà.
- **Niente nome, logo, carattere o simbolo di un marchio** in nessun documento (D-274).
- **Il seed** deve avere di che riempire ogni pagina: se una pagina del blocco B esce vuota per l'utente B, è un difetto del seed, da correggere in questa sessione. Il seed è `scripts/seed-e2e.ts` con `e2e/support/fixtures.ts` (simboli, id, quotazioni finte) e le risposte finte di `e2e/support/test.ts`; se un dato nuovo muove un'asserzione dei test in `e2e/`, si aggiorna quella. Nient'altro.

## 6. I test

Nessun test nuovo: l'app non cambia. Se il seed cambia (§ 5), le asserzioni che quel dato muove si aggiornano. `npm run ci:local` verde prima della pagina.

## 7. Il collaudo

- **A**: `ci:local` verde; gli screenshot di ogni pagina dell'elenco e di ogni stato (§ 4.1), a 1280 e 390: illustrano l'audit e restano nella pagina del collaudo. Non sono il «prima» delle spec dopo: ognuna fotografa il codice di partenza il giorno in cui lavora (`WORKFLOW.md § 3`).
- **La pagina che l'owner guarda**: l'audit per pagina (i tre rilievi più gravi di ciascuna), l'ossatura di tre pagine chiave (home, pagina del titolo, pagina dell'analisi) come schema a blocchi alle due larghezze, il contratto dei token, il diff di `PRODUCT.md`.
- **Impatto su chi usa l'app**: nessuno.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Niente.

## 9. Documentazione

- `PRODUCT.md` (§ 4.4): circa pari alle 55 righe di oggi. `doc/evoluzioni/08-audit.md`, `doc/evoluzioni/08-ossatura.md` (nuovi, tracciati). `CLAUDE.md`: «Last Updated» sostituita (al più 1.100 caratteri), saldo circa zero.
- Indice: riga C1 e lo stato come vuole la regola 4 del § 7; C-45 esiste già e si aggiorna solo se l'ossatura ha cambiato un token di § 4.3 (nello stesso commit si allineano 08a2 e 08b1).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| I nove temi disegnati, quello di casa, l'ordine | 08a2 |
| I token nel codice, il meccanismo, la pagina delle impostazioni | 08b1 |
| `DESIGN.md` rigenerato, l'audit rifatto a fine lavori | 08b3 |

---

`/implementa doc/evoluzioni/08a1-audit-ossatura.md` · Fable 5.2 · high · M · un lavoro di gusto senza codice: guardare ogni pagina, decidere che cosa non cambia mai fra un tema e l'altro, e riscrivere quattro regole del prodotto (`high` per l'ossatura e i giudizi dell'audit, che danno la direzione a tutto il redesign: D-158, D-295).
