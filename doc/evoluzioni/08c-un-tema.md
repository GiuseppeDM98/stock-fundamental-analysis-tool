# 08c — Un tema: la stessa spec, una sessione per ciascuno degli altri otto

> **Stato**: da implementare (scritta il 2026-12-26). È una spec **che si ripete** (T-213, T-280): una sessione per tema, nell'ordine che l'owner ha scelto nella 08a2; vive finché l'ultimo tema non è unito.
> **Dipende da**: 08b3 unita (ogni pagina sui token, le prove dei temi, l'accessibilità). **La usano**: 25.

Dopo le fondamenta un tema nuovo è un file di token, due caratteri, tre ornamenti e un movimento: se costa di più, le fondamenta hanno un buco.

## 1. Il problema oggi

Dopo la 08b3 l'app ha un tema solo, quello di casa. Gli altri otto esistono come fogli di direzione e disegni (`.impeccable/themes/<id>.md`, `.impeccable/mocks/<id>/`, dalla 08a2), e l'owner li vuole tutti (D-281).

## 2. Obiettivo e criteri (per ogni sessione, sul tema `<id>`)

| # | Criterio | Prova |
|---|---|---|
| T1 | Il tema `<id>` è nel registro e si sceglie in `/settings`, in chiaro e in scuro | `__tests__/themes-contract.test.ts` (lo trova da solo); e2e |
| T2 | Passa, senza eccezioni scritte per lui, tutte le prove dei temi: ogni token del contratto nei due modi, i contrasti, gli stati nella famiglia riservata, i colori dei grafici distinguibili, il tema giusto al primo fotogramma | i test della 08b1 e della 08b2, che ciclano sul registro |
| T3 | Le tre pagine chiave (home, pagina del titolo, pagina dell'analisi), a 1280 e 390, nei due modi, somigliano ai disegni approvati | visual, accanto ai disegni nella pagina del collaudo |
| T4 | Gli ornamenti stanno solo nei posti dell'ossatura; nessuno sotto un numero, in una tabella, in un grafico | la lista di controllo del foglio, ricompilata sull'app vera |
| T5 | Le tre pagine chiave passano lo strumento d'accessibilità nel tema, nei due modi | `e2e/a11y.spec.ts` (il ciclo sul registro c'è dalla 08b3) |
| T6 | La cerimonia del tema esiste, una sola per i tre momenti, si muove alla prima apertura e si ferma con «riduci animazioni» | `e2e/a11y.spec.ts` (lo stesso ciclo: il segno ha un'animazione, poi è fermo) |
| T7 | Stampa ed email identiche a quelle del tema di casa | visual di stampa; `email-theme.test.ts` invariato |
| T8 | Nessun componente è stato toccato per far stare il tema | `git diff --stat`: solo `app/themes/<id>.css`, la sua riga di `@import` in `app/globals.css`, `public/fonts/<id>/`, `public/themes/<id>/`, `lib/themes/registry.ts`, il dizionario, il foglio `.impeccable/themes/<id>.md` (la lista di controllo ricompilata) e i documenti di § 9; niente sotto `components/` e nessun test (le fotografie non si committano). La sola eccezione è il token mancante di § 3 |

## 3. Decisioni

- **Dell'owner**: D-273, D-274 (per «Officina»), D-275, D-278, D-279, D-281 (tutti, uno per sessione dopo le fondamenta), l'ordine e i nomi scelti nella 08a2.
- **Adottate, ribaltabili**: T-240 (i nomi), T-241 (il meccanismo).
- **Adottate qui, ribaltabili** (T-280):
  - **La spec non si cancella a ogni tema**: a ogni sessione la riga C6 dell'indice guadagna «`<id>` unito il <data>»; l'ultima sessione la cancella.
  - **Se un tema chiede di toccare un componente**, la sessione si ferma: è un buco delle fondamenta, e si corregge lì (in un commit della stessa sessione solo se è un token mancante nel contratto, che allora si aggiunge a **tutti** i temi; altrimenti si dice all'owner).
  - **Il disegno approvato comanda sul foglio**: dove i due non coincidono vale ciò che l'owner ha visto.
  - **Un tema scartato dall'owner nella 08a2 non si fa.**

## 4. La soluzione (per il tema `<id>`)

1. **I caratteri**: i file da `.impeccable/mocks/<id>/` a `public/fonts/<id>/`, con `LICENSE.txt` accanto; solo i pesi usati.
2. **Gli ornamenti**: gli SVG a `public/themes/<id>/` (ottimizzati, senza metadati), citati dai token `--ornament-page`, `--ornament-header`, `--ornament-rule`.
3. **`app/themes/<id>.css`**: `@font-face`; `[data-theme="<id>"][data-mode="light"]` e `[data-mode="dark"]` con ogni token del contratto (C-45) e `color-scheme`; importato da `app/globals.css` accanto agli altri.
4. **Il registro** (`lib/themes/registry.ts`): l'id in `THEME_IDS`; `THEMES["<id>"] = { labelKey, bornIn, chrome }`; nel dizionario il nome nelle due lingue.
5. **La cerimonia**: il token `--ceremony` (C-45: il valore della proprietà `animation`; in un tema non è mai `none`, perché T6 vuole che il segno si muova) e i suoi `@keyframes`, con l'id del tema nel nome, si scrivono nel file del tema; l'ultimo fotogramma è lo stato fermo. `components/ceremony.tsx` li applica già (08b2) e non si tocca.

Le fotografie e le prove trovano il tema da sole: `e2e/visual.spec.ts` e `e2e/a11y.spec.ts` ciclano sul registro dalla 08b3.

Per **«Officina»**, in più: nessun nome, logo, forma o carattere che richiami un costruttore, nemmeno nei nomi dei file e nei commenti; l'accento rosso solo su superfici e ornamenti; la prova `themes-state.test.ts` sulla distanza dell'accento (almeno 25° di tinta OKLCH da `--danger` e da `--success`, nei due modi) deve passare **senza** una soglia sua: se non passa, l'accento si sposta, non la soglia. D-274 non lo vuole confondibile nemmeno col colore di un avviso: solo per questo tema `--accent` dista 25° anche da `--warning`, nei due modi, misurato e scritto nella lista di controllo del foglio. Quindi si sposta verso il cremisi, o verso l'arancio solo se resta a 25° dall'ambra.

## 5. Vincoli e trappole

- **Il segnale comanda, l'ornamento serve** (D-279): la lista di controllo è un cancello.
- **Niente marchi** (D-274), in nessun tema.
- **I caratteri hanno una licenza aperta**, scritta accanto ai file; nessun carattere preso da un sito senza la sua licenza.
- **Il peso**: ornamenti e caratteri si scaricano solo col tema attivo (i `@font-face` non scaricano finché nessuna regola attiva li usa; gli ornamenti sono `url()` dentro i token del tema). La pagina del collaudo dice quanti kB porta il tema.
- **Position-blind** e **il modello dichiara, il codice verifica**: niente da dire qui.
- **Le fotografie degli altri temi non devono cambiare**: se cambiano, la sessione ha toccato qualcosa di comune.

## 6. I test

Nessun test nuovo scritto a mano: quelli della 08b1, della 08b2 e della 08b3 ciclano sul registro e trovano il tema da soli (contratto, contrasti, stati, scenari visti da un deuterànope, primo fotogramma, accessibilità, cerimonia che si muove e si ferma). Se un test va **indebolito** per far passare il tema, la sessione si ferma.

## 7. Il collaudo

- **A**: `ci:local` verde; le fotografie dei temi già uniti (non devono cambiare).
- **Dopo**: le tre pagine chiave nel tema, a 1280 e 390, in chiaro e in scuro, **accanto ai disegni approvati**; `/settings` con la scheda nuova; la cerimonia; la lista di controllo ricompilata; i kB del tema.
- **Impatto su chi usa l'app**: un tema in più fra cui scegliere.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Niente (nessun DDL: il tema scelto è una stringa in una colonna che c'è già).

## 9. Documentazione

- `DESIGN.md`: una riga nell'elenco dei temi (aggiunta a mano è ammessa solo per l'elenco; il resto resta della skill). `CLAUDE.md`: «Last Updated». L'indice: la riga C6.
- All'ultima sessione: questa spec si cancella; `doc/guide/shell.md § Themes` dice come si aggiunge un tema (i cinque passi di § 4).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Un decimo tema | fuori dalla serie: i cinque passi di § 4 restano scritti in `shell.md` |
| Cambiare il tema di casa | una riga del registro (`HOME_THEME`), quando l'owner vuole |

---

`/implementa doc/evoluzioni/08c-un-tema.md <id>` · Fable 5.2 · medium · M · un lavoro di gusto dentro un recinto stretto: riempire un contratto di token perché tre pagine somiglino a un disegno approvato, senza toccare un componente.
