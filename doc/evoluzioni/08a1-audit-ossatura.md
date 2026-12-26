# 08a1 — L'audit di tutte le pagine, l'ossatura comune a ogni tema, `PRODUCT.md` con le quattro regole nuove

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08a, T-239; il file di prima è in `git log -- doc/evoluzioni/08a-redesign-direzione.md`). Numeri di riga al commit `7a351fb`.
> **Dipende da**: tutto il blocco B unito (ogni pagina esiste: pagina del titolo, consulente, campanella). **La usano**: 08a2 (disegna i temi su questa ossatura), 08b1 (il contratto dei token).

Nove temi che cambiano anche carattere e ornamenti (D-273) reggono solo se sotto c'è una cosa che non cambia mai: dove sta ogni cosa in una pagina, e con quali nomi il codice chiama i colori.

## 1. Il problema oggi

1. **L'app ha un solo aspetto, scuro, e lo ha scritto dappertutto**: 967 classi di tavolozza dirette in `app`, `components`, `lib` (slate 674, sky 92, violet 63, red 44, amber 42, emerald 26; `git grep -cE` per file: `portfolio-list` 84, `analyses-list` 57, `advisor-client` 38, `watchlist-client` 36…), colori esadecimali in tre componenti (`advisor-client.tsx`, `nav-bar.tsx:119`, `:240`, `portfolio-history-chart.tsx`), nel gradiente del `body` (`app/globals.css:152-155`), nell'ombra di `.card` (:165). I token sono tredici (`:root`, :128-146) e nessuno è di raggio, di ombra o di superficie.
2. **Gli stessi stati hanno colori diversi da pagina a pagina**: ribassista, base, rialzista sono rosso, grigio, verde in `analyses-list.tsx:186-188`, verde, grigio, **rosa** nella tabella di confronto (`components/report/valuation-ruler.tsx:237-239`), tre tratteggi nel grafico dei dividendi; le tre schede del valore hanno lo stesso bordo (`fair-value-cards.tsx:46`) contro ciò che `DESIGN.md:193` dice.
3. **`PRODUCT.md` vieta ciò che l'owner ora chiede.** «Precise. Analytical. Calm.» (:32); «It does not hype, celebrate, or gamify» (:34); «Signal over decoration» (:46); «Avoid compounding visual complexity with ornament» (:50). E parla ancora di quattro stadi con «Screen» e «Compare» e di «price alerts and bi-monthly re-analysis» (:18, :20-26, :51).
4. **Nessun audit è mai stato fatto su tutte le pagine insieme**, e da quando la spec vecchia è stata scritta le pagine sono cresciute: la pagina del titolo (07b, 07b2, 20), il consulente a tre schede col report a pagine (23a…23d), la campanella (19b), la pagina delle impostazioni che ancora non c'è.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| D1 | Un audit (`impeccable audit`) di ogni pagina, sul server isolato col seed, a 1280 e 390: i rilievi ordinati per pagina, in un file tracciato | `doc/evoluzioni/08-audit.md` |
| D2 | L'ossatura: per ogni pagina la gerarchia (che cosa si legge per primo, secondo, terzo), la griglia alle due larghezze, i componenti e il loro ruolo; identica in ogni tema | `doc/evoluzioni/08-ossatura.md` |
| D3 | Il contratto dei token: i nomi con cui il codice chiamerà superfici, testo, linee, stato, scenari, lenti, grafici, forma e carattere, e quali sono riservati | lo stesso file, § «Token»; C-45 nell'indice |
| D4 | `PRODUCT.md` porta le quattro regole nuove dell'owner e non parla più di ciò che l'app non è | il diff di `PRODUCT.md` |
| D5 | Nessun file di codice toccato | `git diff --stat`: niente sotto `app/`, `components/`, `lib/` |

## 3. Decisioni

- **Dell'owner**: D-51 (redesign completo; la North Star può cambiare), D-160 (l'asticella: il miglior design che l'app possa avere, non una pulizia), D-273 («nell'aspetto la meraviglia batte la calma»), D-276 (il tono), D-277 (celebrare), D-278 (movimento e immagini), D-279 (ornamento e colore).
- **Adottate, ribaltabili**: T-239 (la 08a divisa: questa è audit e ossatura).
- **Adottate qui, ribaltabili** (T-275):
  - **I colori di stato hanno la stessa famiglia di tinta in ogni tema** (verde per «compra» e guadagno, ambra per «osserva» e avviso, rosso per perdita ed errore, neutro per «sopra il valore»): un tema ne regola chiarezza e saturazione per il contrasto, non la tinta, e non usa quelle tinte per decorare.
  - **Ribassista, base, rialzista sono tre token**, uguali su ogni superficie: rosso, neutro, verde.
  - **Le classi di tavolozza si sostituiscono con token di ruolo**, non rimappando la scala dei grigi: un tema chiaro la capovolgerebbe.
  - **L'ossatura non sceglie caratteri, tinte né ornamenti**: dice dove un ornamento può stare (i margini della pagina, l'intestazione, i separatori di sezione) e dove mai (sotto un numero, dentro una tabella o un grafico).
  - **I due file tracciati vivono nella cartella della serie** e li porta via la 25, dopo che `DESIGN.md` li ha assorbiti (08b3).

## 4. La soluzione

### 4.1 L'audit

Sul server isolato (`WORKFLOW.md § 3`, porta 3200) col seed, come utente B (ha profilo, proposta, strategia, avvisi) e come utente A, a 1280 e 390: `/`, `/analyze` (vuota; con un dataset; una corsa finita con `?resume=`), `/analyses`, tre pagine d'analisi (con le lenti; «non so valutarla»; superata), `/stocks/` di cinque titoli (uno per profilo che il seed ha), `/portfolio`, `/watchlist`, `/advisor` nelle tre schede e il report nelle sei pagine, la campanella aperta, `/login`, `/register`; la stampa di un'analisi. Per ogni pagina la skill `impeccable` in modo `audit` e, a parte, tre domande a cui si risponde in una riga: che cosa si legge per primo? è la cosa giusta? che cosa ruba l'occhio senza portare un dato? `doc/evoluzioni/08-audit.md`: una sezione per pagina, i rilievi con la gravità, lo screenshot di riferimento per nome (le immagini restano fuori dal repo, nella pagina del collaudo).

### 4.2 L'ossatura (`doc/evoluzioni/08-ossatura.md`)

Per ogni pagina dell'elenco sopra: la gerarchia in tre livelli; la griglia a 1280 (colonne, larghezza massima del contenuto, dove va ciò che è secondario) e a 390 (l'ordine in colonna, che cosa si chiude in un pannello); i componenti con una riga di ruolo; i **posti dell'ornamento** (al più tre per pagina) e i **posti vietati**; i **momenti di cerimonia** (D-277, D-278): un'analisi finita, un dividendo incassato, un anno da azionista di un titolo; mai un prezzo, mai un guadagno.

Regole comuni, scritte una volta: un numero che l'owner usa per decidere non sta mai sopra una texture o un'immagine; verdetto, affidabilità e «superata» hanno sempre testo e forma oltre al colore; una tabella di dati non cambia struttura col tema; i grafici usano i soli token dei grafici; il tocco è di 44 px; a 390 nessuno scorrimento orizzontale.

### 4.3 Il contratto dei token (C-45)

| Famiglia | Token | Riservati (uguale famiglia di tinta in ogni tema) |
|---|---|---|
| Superfici | `--bg`, `--surface`, `--surface-raised`, `--surface-sunken`, `--line`, `--line-strong` | no |
| Testo | `--ink`, `--ink-muted`, `--ink-faint`, `--ink-on-accent` | no |
| Tema | `--accent`, `--accent-ink`, `--ai-accent` | no |
| Stato | `--success`, `--warning`, `--danger`, `--neutral` | **sì** |
| Verdetto | `--verdict-buy` (= `--success`), `--verdict-watch` (= `--warning`), `--verdict-over` (= `--neutral`) | **sì** |
| Scenari | `--scenario-bear` (= `--danger`), `--scenario-base` (= `--neutral`), `--scenario-bull` (= `--success`) | **sì** |
| Lenti | `--lens-skeptic`, `--lens-optimist`, `--lens-quality` | no, ma distinguibili fra loro e dagli scenari |
| Grafici | `--chart-cat-1..6`, `--chart-seq-1..5`, `--chart-pos`, `--chart-neg`, `--chart-neutral`, `--chart-grid`, `--chart-axis`, `--chart-cost`, `--chart-event-capital`, `--chart-event-dividend`, `--chart-event-sold`, `--chart-event-analysis` | `--chart-pos`, `--chart-neg` sì |
| Forma | `--radius-sm`, `--radius-md`, `--radius-lg`, `--shadow-card`, `--shadow-pop` | no |
| Carattere | `--font-display`, `--font-body`, `--font-mono` | no |
| Ornamento | `--ornament-page`, `--ornament-header`, `--ornament-rule` (un'immagine o `none`) | no |
| Cerimonia | `--ceremony` (il valore di `animation`, coi `@keyframes` nello stesso file del tema; in un tema non è mai `none`) | no |

Dai token di oggi (i nomi vecchi non sono del contratto: restano come alias finché un componente li usa, 08b1 § 4.2): `--card` → `--surface`; `--muted` → `--ink-muted`; `--chart-1..4` → la famiglia nuova (D-56: `--chart-1` → `--chart-neutral`, `--chart-2` → `--scenario-bull`, `--chart-3` → `--scenario-base`, `--chart-4` → `--scenario-bear`); `--bg`, `--accent`, `--success`, `--warning`, `--danger`, `--chart-grid`, `--chart-axis` tengono il nome. Le tinte passano dai modificatori sui token (`bg-success/15`: D-55).

### 4.4 `PRODUCT.md`

- § tono (:32-34): «Preciso nei numeri, teatrale nella cornice: i numeri non mentono e non si agitano mai; tutto ciò che li circonda può stupire.» (D-276), e «Non spinge mai a comprare e non festeggia mai un prezzo né un guadagno: celebra i fatti dell'essere socio, cioè un'analisi finita, un dividendo incassato, un anno da azionista.» (D-277). L'onestà sui numeri resta la prima regola («When the data is bad, it says so plainly» resta).
- Gli anti-riferimenti (:38-41) restano: coriandoli, numeri che lampeggiano o salgono in verde, progressi a punti, foto d'archivio di soldi, sfumature da pagina pubblicitaria. Si aggiunge ciò che entra (D-278): il movimento come cerimonia (un sigillo che si imprime, una pagina che gira, un'incisione che si traccia), che si ferma con «riduci animazioni»; l'iconografia del possedere un'impresa, disegnata e mai fotografata (filigrane, rosoni incisi, sigilli, timbri, cedole, libro dei soci, piante di fabbrica, metallo).
- I principi (:46-50): «Signal over decoration» diventa «Il segnale comanda, l'ornamento serve» (D-279: un tema può portare ornamenti ai margini della pagina, mai sotto un numero né dentro una tabella o un grafico; i colori di stato sono riservati e riconoscibili in ogni tema, il resto della tavolozza è del tema); «Confident sparsity» (:47) perde «Precision tools don't need visual reassurance» e tiene il resto (lo spazio bianco è voluto, la densità la guadagna la quantità dei dati: D-273); «Hierarchy through weight, not color» (:48) diventa: la gerarchia la portano scala e peso dei caratteri; i colori di stato sono riservati e mai decorativi, il resto della tavolozza è del tema (D-279); «Calm under complexity» perde «Avoid compounding visual complexity with ornament» e tiene «layout and whitespace are the primary stress-reducers» per le pagine dense.
- :14 («precision and calm, not reassurance and hype»), :18, :20-26, :51: riscritte sull'app di oggi (Scopri, Decidi, Segui; il consulente; nessun «Screen», nessun «Compare», gli avvisi come sono).
- Il file resta in inglese (i documenti del repo lo sono); le frasi dell'owner si traducono fedelmente.

## 5. Vincoli e trappole

- **Position-blind** e **il modello dichiara, il codice verifica**: qui non vuol dire niente di nuovo; nessun prompt e nessun controllo si toccano.
- **`DESIGN.md` non si tocca** e non si rigenera a memoria (CLAUDE.md § Hard invariants): lo sostituisce la 08b3 con la skill.
- **L'audit viene prima di ogni scelta**: nessuna riga dell'ossatura si scrive prima che la pagina sia stata guardata.
- **L'asticella** (D-160): un'ossatura che è la pagina di oggi con le classi cambiate si rifà.
- **Niente nome, logo, carattere o simbolo di un marchio** in nessun documento (D-274).
- **Il seed** deve avere di che riempire ogni pagina: se una pagina del blocco B esce vuota per l'utente B, è un difetto del seed da correggere in questa sessione (l'unico file sotto `scripts/` che si può toccare).

## 6. I test

Nessun test nuovo: non cambia codice. `npm run ci:local` verde prima della pagina.

## 7. Il collaudo

- **A**: `ci:local` verde; gli screenshot di ogni pagina dell'elenco, a 1280 e 390: sono il «prima» di tutto il blocco C e restano nella pagina del collaudo.
- **La pagina che l'owner guarda**: l'audit per pagina (i tre rilievi più gravi di ciascuna), l'ossatura di tre pagine chiave (home, pagina del titolo, pagina dell'analisi) come schema a blocchi alle due larghezze, il contratto dei token, il diff di `PRODUCT.md`.
- **Impatto su chi usa l'app**: nessuno.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Niente.

## 9. Documentazione

- `PRODUCT.md` (§ 4.4). `doc/evoluzioni/08-audit.md`, `doc/evoluzioni/08-ossatura.md` (nuovi, tracciati). `CLAUDE.md`: «Last Updated».
- Indice: C-45 (il contratto dei token) sostituisce la parte dei token di C-22; riga C1.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| I nove temi disegnati, quello di casa, l'ordine | 08a2 |
| I token nel codice, il meccanismo, la pagina delle impostazioni | 08b1 |
| `DESIGN.md` rigenerato, l'audit rifatto a fine lavori | 08b3 |

---

`/implementa doc/evoluzioni/08a1-audit-ossatura.md` · Fable 5.2 · medium · M · un lavoro di gusto senza codice: guardare ogni pagina, decidere che cosa non cambia mai fra un tema e l'altro, e riscrivere quattro regole del prodotto.
