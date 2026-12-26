# 08c — Un tema: la stessa spec, una sessione per ciascuno degli altri otto

> **Stato**: da implementare (scritta il 2026-12-26). È una spec **che si ripete** (T-213, T-280): una sessione per tema, nell'ordine che l'owner ha scelto nella 08a2; vive finché l'ultimo tema non è unito. Riletta il 2026-12-26: 22 rilievi, 2 decisioni.
> **Dipende da**: 08b3 unita (ogni pagina sui token, le prove dei temi, l'accessibilità). **La usano**: 25.

Dopo le fondamenta un tema nuovo è un file di token, due caratteri, al più tre ornamenti e un movimento: se costa di più, le fondamenta hanno un buco.

L'elenco ordinato dei temi è in `doc/evoluzioni/08-ossatura.md` e nella riga C6 dell'indice; se il comando non porta un `<id>`, si prende il primo dell'elenco non ancora unito.

## 1. Il problema oggi

Dopo la 08b3 l'app ha un tema solo, quello di casa. Gli altri otto esistono come fogli di direzione e disegni (`.impeccable/themes/<id>.md`, `.impeccable/mocks/<id>/`, dalla 08a2), e l'owner li vuole tutti (D-281).

## 2. Obiettivo e criteri (per ogni sessione, sul tema `<id>`)

| # | Criterio | Prova |
|---|---|---|
| T1 | Il tema `<id>` è nel registro e si sceglie in `/settings`, in chiaro e in scuro | `__tests__/themes-contract.test.ts` (lo trova da solo); `__tests__/settings-client.test.tsx` (08b1), che cicla su `THEME_IDS`; a mano nel collaudo, il clic sulla scheda nuova, chiaro e scuro, e la ricarica |
| T2 | Passa, senza eccezioni scritte per lui, tutte le prove dei temi: ogni token del contratto nei due modi, i contrasti, gli stati nella famiglia riservata, i colori dei grafici distinguibili, il tema giusto al primo fotogramma | i test della 08b1 (contratto, contrasti, stati, categorie dei grafici, primo fotogramma), che ciclano sul registro, e il caso della 08b2 sugli scenari |
| T3 | Le tre pagine chiave (home, pagina del titolo, pagina dell'analisi), a 1280 e 390, somigliano ai sette disegni approvati: le tre pagine nel modo di nascita, più la home a 1280 nell'altro modo. Per le altre cinque schermate dell'altro modo la sessione rende le pagine di `.impeccable/mocks/_base/` col `tema.css` del tema e le mette accanto a quelle dell'app; la pagina del collaudo dice che l'owner le vede per la prima volta | visual, accanto ai sette disegni e alle cinque rese nella pagina del collaudo |
| T4 | Gli ornamenti stanno solo nei posti dell'ossatura; nessuno sotto un numero, in una tabella, in un grafico | la lista di controllo del foglio, ricompilata sull'app vera, su tutte le pagine di § 7 |
| T5 | Le tre pagine chiave passano lo strumento d'accessibilità nel tema, nei due modi | `e2e/a11y.spec.ts` (il ciclo sul registro c'è dalla 08b3) |
| T6 | La cerimonia del tema esiste, una sola per i tre momenti, si muove alla prima apertura e si ferma con «riduci animazioni» | `e2e/a11y.spec.ts` (lo stesso ciclo: il segno ha un'animazione, poi è fermo) |
| T7 | Stampa ed email identiche a quelle del tema di casa: stampando da questo tema il PDF ha i caratteri del tema di casa, non quelli di `<id>` (D-314) | `print-css.test.ts` (ogni token ridefinito) ed `email-theme.test.ts`, invariati; nel collaudo la coppia di stampe e il controllo dei caratteri di § 7 |
| T8 | Nessun componente è stato toccato per far stare il tema | `git status --short -uall` (anche i file nuovi) e `git diff --stat`: solo `app/themes/<id>.css`, la sua riga di `@import` in `app/globals.css`, `public/fonts/<id>/`, `public/themes/<id>/`, `lib/themes/registry.ts`, il dizionario, il foglio `.impeccable/themes/<id>.md` (la lista di controllo ricompilata) e i documenti di § 9; niente sotto `components/` e nessun test, tranne una coppia di colori aggiunta a `themes-contrast.test.ts` (§ 3); le fotografie non si committano. La sola eccezione è il token mancante, coi file elencati in § 3 |

## 3. Decisioni

- **Dell'owner**: D-273, D-274 (per «Officina»), D-275, D-278, D-279, D-281 (tutti, uno per sessione dopo le fondamenta), D-295 (2026-12-26: ogni sessione su Fable 5.2 a `high`; estende D-158 alla 08c), D-313 (2026-12-26: oro, ottone e giallo ammessi come colore di un tema, anche come accento, tranne in «Officina», dove l'accento è il rosso e il giallo vive negli ornamenti; le soglie non cambiano), D-314 (2026-12-26: il PDF di un'analisi esce coi caratteri del tema di casa, in ogni tema: la stampa li cita per nome e l'app li carica prima di stampare anche quando è attivo un altro tema; se un giorno cambia il tema di casa, il PDF resta con questi finché non si cambia quella riga; precisa D-275), l'ordine e i nomi scelti nella 08a2.
- **Adottate, ribaltabili**: T-240 (i nomi), T-241 (il meccanismo).
- **Adottate qui, ribaltabili** (T-280):
  - **La spec non si cancella a ogni tema**: a ogni sessione la riga C6 dell'indice e lo Stato in testa a questa spec guadagnano «`<id>` unito il <data>»; l'ultima sessione cancella la spec.
  - **Se al contratto manca un token**, e solo quello, si aggiunge nel commit unico della sessione a `lib/themes/contract.ts`, a ogni `app/themes/*.css` nei due modi, al blocco di `app/print.css`, a `app/globals.css` (la regola che lo legge e, quando il token vuole un'utility, la voce in `@theme inline`) e a C-45 nell'indice; negli altri temi prende il valore che lascia la resa di oggi, e le loro fotografie non cambiano. Se per leggerlo bisogna toccare un componente non è questo caso: vale la voce che segue.
  - **Se un tema chiede di toccare un componente** (2026-12-26, precisa T-280), è un buco delle fondamenta: la sessione si ferma senza unire il tema e dice all'owner quale componente e perché. La correzione è una sessione a sé, prima del tema: tocca solo le fondamenta, vale per ogni tema, e le fotografie dei temi già uniti non cambiano. La sessione che si ferma non fa commit: «`<id>` in attesa di: <che cosa>» entra nella riga C6, e nello Stato in testa a questa spec, col commit della sessione che corregge le fondamenta. Poi la sessione del tema riparte, e unendolo mette «`<id>` unito il <data>» al suo posto. La 25 aspetta comunque l'ultimo tema.
  - **Il disegno approvato comanda sul foglio, i test comandano sul disegno** (2026-12-26, precisa T-280). Dove disegno e foglio non coincidono vale ciò che l'owner ha visto. Un colore approvato che non passa un test si sposta del minimo che basta, nella chiarezza prima che nella tinta, nel file del tema e nel foglio, mai nella soglia; la pagina del collaudo lo mostra prima e dopo, accanto al disegno. Se lo ha trovato lo strumento d'accessibilità e la coppia di colori non era in `themes-contrast.test.ts`, vi si aggiunge, e deve passare in ogni tema.
  - **Se la coppia nuova fa cadere un tema già unito, la sessione si ferma** (2026-12-26, precisa T-280): è un buco delle fondamenta e segue la voce qui sopra sui componenti. La sessione che lo corregge aggiunge la coppia a `themes-contrast.test.ts` e sposta del minimo che basta il colore nel file del tema che non passava e nel suo foglio; di fotografie cambiano solo quelle di quel tema dove quel colore si vede, e l'owner le guarda prima e dopo.
  - **I caratteri del tema di casa valgono per ogni stampa** (2026-12-26), non solo per quella di un'analisi: anche `/portfolio`. Il codice che li carica (`lib/themes/print-fonts.ts`, `components/print-fonts.tsx`) è della 08b1 (§ 4.6) e qui non si tocca: se da questo tema il PDF esce con altri caratteri, è un buco delle fondamenta.
  - **La riga del tema nell'elenco dei temi uniti è la sola cosa di `DESIGN.md` che si aggiunge a mano** (2026-12-26, precisa T-280): l'elenco lo crea la 08b3, il resto del file è della skill.
  - **Un tema scartato dall'owner nella 08a2 non si fa.**

## 4. La soluzione (per il tema `<id>`)

1. **I caratteri**: i file da `.impeccable/mocks/<id>/fonts/` a `public/fonts/<id>/`, coi loro file di licenza accanto (`LICENSE.txt`, o `LICENSE-<famiglia>.txt` se le famiglie hanno licenze diverse); solo i pesi usati.
2. **Gli ornamenti**: gli SVG da `.impeccable/mocks/<id>/` a `public/themes/<id>/` (ottimizzati, senza metadati), citati dai token `--ornament-page`, `--ornament-header`, `--ornament-rule`. Le tre classi che li leggono ci sono dalla 08b1 (§ 4.2), ciascuna col suo token: `.ornament-page` sul `body`, `.ornament-header` sulle intestazioni, `.ornament-rule` sui separatori di sezione; un tema con meno di tre ornamenti mette `none` nel token che non usa. I colori sono scritti dentro l'SVG, che non legge i token della pagina. Se un ornamento non regge su tutti e due i fondi, i file sono due (`<nome>-light.svg`, `<nome>-dark.svg`) e il blocco di ciascun modo cita il suo. L'indirizzo è assoluto: `url("/themes/<id>/<nome>.svg")`.
3. **`app/themes/<id>.css`**: `@font-face` con `font-family` che comincia con l'id del tema (`"<id>-display"`, `"<id>-body"`), perché i file dei temi si caricano tutti; file `.woff2`, indirizzo assoluto `/fonts/<id>/…`, `font-display: swap`; `--font-display` e `--font-body` citano quei nomi con un carattere di sistema come ripiego. Poi `[data-theme="<id>"][data-mode="light"]` e `[data-mode="dark"]` con ogni token del contratto (C-45) e `color-scheme`; importato da `app/globals.css` accanto agli altri; i valori sono quelli di `.impeccable/mocks/<id>/tema.css`, salvo gli indirizzi degli ornamenti e dei caratteri e i nomi delle famiglie, che diventano quelli dei passi 2 e 3, un colore spostato perché un test passi (§ 3) e l'ombra assente: un tema senza ombra scrive `0 0 #0000` in `--shadow-card` e `--shadow-pop`, mai `none` (08b1 § 4.2; lo prova `themes-contract.test.ts`).
4. **Il registro** (`lib/themes/registry.ts`): l'id in `THEME_IDS`; `THEMES["<id>"] = { labelKey, bornIn, chrome }`; nel dizionario il nome nelle due lingue, quelli registrati in `08-ossatura.md` dalla 08a2.
5. **La cerimonia**: il token `--ceremony` (C-45: il valore della proprietà `animation`; in un tema non è mai `none`, perché T6 vuole che il segno si muova) e i suoi `@keyframes`, con l'id del tema nel nome, si scrivono nel file del tema; l'ultimo fotogramma è lo stato fermo. `components/ceremony.tsx` li applica già (08b2) e non si tocca.

Le fotografie e le prove trovano il tema da sole: `e2e/visual.spec.ts` e `e2e/a11y.spec.ts` ciclano sul registro dalla 08b3, `e2e/theme.boot.spec.ts` dalla 08b1.

Per il tema con id `officina`, qualunque nome gli abbia dato l'owner nella 08a2, in più: nessun nome, logo, forma o carattere che richiami un costruttore, nemmeno nei nomi dei file e nei commenti; l'accento rosso solo su superfici, ornamenti e segni (il sigillo della cerimonia, il contorno del fuoco), mai su un testo; `--accent-ink`, che è testo, non è rosso: è un neutro (croma sotto 0,04) o dista almeno 25° di tinta OKLCH da `--danger` e da `--warning`, nei due modi, misurato e scritto nel foglio; la prova `themes-state.test.ts` sulla distanza dell'accento (almeno 25° di tinta OKLCH da `--danger` e da `--success`, nei due modi) deve passare **senza** una soglia sua: se non passa, l'accento si sposta, non la soglia. D-274 non lo vuole confondibile nemmeno col colore di un avviso: solo per questo tema `--accent` dista 25° anche da `--warning`, nei due modi, misurato e scritto nella lista di controllo del foglio. Quindi si sposta verso il cremisi, o verso l'arancio solo se resta a 25° dall'ambra. La misura sui colori scritti negli SVG, che è nella lista di controllo del foglio, si rifà sui file portati in `public/themes/officina/`: il rosso degli ornamenti è quello di `--accent`, e nessun rosso con croma sopra 0,04 ha tinta OKLCH fra 10° e 35°; il giallo vive solo dentro gli SVG degli ornamenti (D-313), mai in un token di colore del tema (`--accent`, `--accent-ink`, `--ai-accent`, superfici, linee, testi) né su un testo, un bordo o un pulsante.

## 5. Vincoli e trappole

- **Il segnale comanda, l'ornamento serve** (D-279): la lista di controllo è un cancello.
- **Niente marchi** (D-274), in nessun tema.
- **I caratteri hanno una licenza aperta**, scritta accanto ai file; nessun carattere preso da un sito senza la sua licenza.
- **Il peso**: ornamenti e caratteri si scaricano solo dove una regola attiva li usa: quelli del tema attivo in tutta l'app; in `/settings`, in più, il carattere dei titoli di ogni tema, per l'anteprima della sua scheda (mai gli ornamenti). La sola eccezione sono i caratteri del tema di casa, coi quali si stampa in ogni tema: l'app ne carica tutti i pesi in ogni pagina, a caricamento finito (D-314; `<PrintFonts />`, 08b1 § 4.6). La pagina del collaudo dice quanti kB porta il tema e quanti ne scarica `/settings`.
- **Position-blind** e **il modello dichiara, il codice verifica**: niente da dire qui.
- **Le fotografie degli altri temi non devono cambiare**, tranne quelle di `/settings` nel tema di casa, che guadagna una scheda: ogni altra differenza vuol dire che la sessione ha toccato qualcosa di comune.

## 6. I test

Nessun test nuovo scritto a mano, tranne la coppia di colori che lo strumento d'accessibilità trovasse e che `themes-contrast.test.ts` non misura (§ 3): rendere un test più severo è ammesso, indebolirlo no. Quelli della 08b1, della 08b2 e della 08b3 ciclano sul registro e trovano il tema da soli (contratto, contrasti, stati, categorie dei grafici, scenari visti da un deuterànope, primo fotogramma, scheda in `/settings`, accessibilità, cerimonia che si muove e si ferma). I caratteri della stampa li tengono i test della 08b1 (`print-css.test.ts`, `print-fonts.test.tsx` e il caso di `e2e/pages.spec.ts`, con le loro mutazioni: stampare senza aspettare i file è una); qui si guardano dal tema nuovo, nel collaudo (§ 7). Se un colore non passa si sposta il colore (§ 3); se la coppia aggiunta fa cadere un tema già unito, la sessione si ferma (§ 3); se l'unico modo di far passare il tema è **indebolire** un test, la sessione si ferma.

## 7. Il collaudo

- **A**: `ci:local` verde; le fotografie dei temi già uniti non cambiano, tranne `/settings` del tema di casa, mostrata prima e dopo. Le fotografie seguono `WORKFLOW.md § 3` (`npm run e2e:visual:update` sul codice di partenza, poi `npm run e2e:visual` nello stesso giorno UTC). Al primo giro dopo la modifica sono rossi attesi solo `/settings` del tema di casa (una scheda in più) e le immagini del tema nuovo, che non hanno ancora una baseline e che Playwright scrive in quel giro; ogni altro rosso è un difetto.
- **Dopo**:
  - le tre pagine chiave nel tema, a 1280 e 390, in chiaro e in scuro, **accanto ai sette disegni approvati e alle cinque rese di `_base/`** (T3);
  - `/settings` con la scheda nuova: il clic sulla scheda, chiaro e scuro, e la ricarica (T1); la cerimonia;
  - ogni altra pagina dell'elenco dell'audit (08a1 § 4.1, una sezione ciascuna in `doc/evoluzioni/08-audit.md`) che si vede con una sessione, una volta nel tema, nel modo di nascita, a 1280 e a 390, con uno script di sessione che misura `scrollWidth − clientWidth` (atteso 0). I test restano sul ciclo della 08b3;
  - la stampa di `/analyses/e2e_an_panel` e di `/portfolio` nel tema nuovo, partendo dal modo scuro, accanto alla stessa stampa nel tema di casa, con lo stesso seed e lo stesso orologio: identiche (T7);
  - i caratteri della stampa (T7), con uno script di sessione, dal tema nuovo appena caricato. Su `/analyses/e2e_an_panel`: `window.print` sostituito con una funzione che, nel momento in cui è chiamata, registra le facce di `document.fonts` con `status` `loaded`; dopo il clic su «Download PDF» la funzione è chiamata entro 3 secondi e fra le facce registrate ci sono tutte quelle delle due famiglie di `PRINT_FONT_FAMILIES` (08b1 § 4.6). Poi, lì e su `/portfolio`, con `page.emulateMedia({ media: "print" })` e dopo `document.fonts.ready`: la `font-family` calcolata di un titolo e di un paragrafo (dentro `.print-report` nell'analisi) comincia con una di quelle due famiglie, mai con una di `<id>`, e le loro facce hanno `status` `loaded`. Non basta `document.fonts.check`, che risponde sì anche per una famiglia che non esiste;
  - la lista di controllo ricompilata su tutte queste pagine, non sulle sole tre chiave (T4); i kB del tema e quelli di `/settings`; ogni colore spostato rispetto al disegno, prima e dopo (§ 3).
- **Impatto su chi usa l'app**: un tema in più fra cui scegliere.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Niente (nessun DDL: il tema scelto è una stringa in una colonna che c'è già).

## 9. Documentazione

- `DESIGN.md`: una riga nell'elenco dei temi uniti (id, idea, modo di nascita), aggiunta a mano (§ 3); il resto resta della skill. `CLAUDE.md`: «Last Updated». `Draft Release Temp.md`: una voce sola per i temi, aggiornata a ogni sessione col nome del tema nuovo. A ogni sessione la riga C6 dell'indice e lo Stato in testa a questa spec dicono la stessa cosa: «in corso: `<id>` unito il <data>, …», e «`<id>` in attesa di: <che cosa>» quando lo scrive la sessione che corregge le fondamenta (§ 3) (regola 4 dell'indice).
- All'ultima sessione: la chiusura di § 8 dell'indice (tutti i posti della regola 4, coi suoi tre grep); questa spec si cancella; `doc/guide/shell.md § Themes` dice come si aggiunge un tema (i cinque passi di § 4).

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Un decimo tema | fuori dalla serie: i cinque passi di § 4 restano scritti in `shell.md` |
| Cambiare il tema di casa | una riga del registro (`HOME_THEME`), quando l'owner vuole; il PDF resta coi caratteri che `app/print.css` cita per nome finché non si cambiano anche le sue due righe `--font-display` e `--font-body` e `PRINT_FONT_FAMILIES` in `lib/themes/print-fonts.ts`, che un test tiene uguali (D-314; 08b1 § 4.6) |

---

`/implementa doc/evoluzioni/08c-un-tema.md <id>` · Fable 5.2 · high · M · un lavoro di gusto dentro un recinto stretto: riempire un contratto di token perché tre pagine somiglino a un disegno approvato, senza toccare un componente (`high` per ogni sessione del redesign: D-295).
