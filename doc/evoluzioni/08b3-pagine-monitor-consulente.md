# 08b3 — Le pagine di monitor e del consulente, l'accessibilità, `DESIGN.md` rigenerato

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08b, T-242). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 17 rilievi, 1 decisione.
> **Dipende da**: 08b2 unita (`status-style.ts`, le icone, i token dei grafici, `components/ceremony.tsx`). Usa anche la 21 (`execute` di `e2e/support/db.ts`), la 22 (C-42: `ReceivedDividend`, `components/dividend-panel.tsx`; `DividendKind` di `types/dividends.ts`), la 07b (`components/stock/stock-header.tsx`) e la 23a…23d (`components/advisor/`), unite prima nell'ordine. **La usano**: 08c (ogni tema nuovo passa le stesse prove), 25.

Ultima delle tre parti: dopo di lei nessun componente porta più un colore suo, ogni pagina è provata con uno strumento d'accessibilità, e il documento del design descrive l'app com'è.

## 1. Il problema oggi

1. **Le pagine di monitor e del consulente portano ancora le classi di prima**: `portfolio-list.tsx` 84 righe, `watchlist-client.tsx` 36, `advisor-client.tsx` 38 (e ciò che la 23a…23d ne hanno fatto in `components/advisor/`), `hub-client.tsx` 14, `portfolio-history-chart.tsx` 7.
2. **Il grafico del portafoglio ha i colori cablati** (`portfolio-history-chart.tsx:87-99`, `:205-214`, `:223-299`: `#38bdf8`, `#64748b`, `#f59e0b`, `#22c55e`, `#a78bfa`), nessun `role="img"`, nessuna tabella per lettori di schermo. `.impeccable/config.json` ha una sola eccezione registrata, il viola del segno «venduto».
3. **Nessuno strumento prova l'accessibilità**: `git grep -nEi "axe-core|a11y" -- e2e __tests__ package.json` non trova niente; `focus-visible:` non compare in `components/`; l'unica prova di scorrimento orizzontale a 390 è su una pagina (`e2e/pages.spec.ts:300-326`).
4. **`DESIGN.md` descrive un'app che non c'è più**: 314 righe sul solo aspetto scuro, con «The One Voice Rule» sull'azzurro (:122) e i neutri scuri come «assenza di un tema» (:91). `PRODUCT.md` è già nuovo (08a1).
5. **`app/tailwind-v3-palette.css`** (276 righe) tiene fissa la tavolozza di Tailwind 3 per le classi dirette: senza classi dirette servono ancora solo due letture in `app/globals.css`: il bordo di default di ogni elemento (:75, `--color-gray-200`) e il colore dei segnaposto (:80, `--color-gray-400`), che un grep delle classi non vede.
6. **Il contorno del fuoco è spento in sedici punti**: `outline-hidden` (la forma di Tailwind 4 di `outline-none`) in undici componenti, da `ticker-search.tsx:32` a `watchlist-client.tsx:429`.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| M1 | `/`, `/portfolio`, `/watchlist`, `/advisor` (le tre schede e il report a pagine), la campanella e ogni loro componente seguono l'ossatura e usano solo token | `__tests__/status-tokens.test.ts` su tutto `app`, `components`, `lib`: nessuna classe di tavolozza, nessun colore letterale (fuori dalle tre eccezioni di § 4.5), nessun bianco o nero scritto a mano, nessun `text-accent` come testo, nessuna classe di verdetto, scenario o lente scritta a mano, nessun alias vecchio, nessun raggio fuori dai tre del contratto, nessun `ink-on-` diverso da `ink-on-accent` e nessun fondo pieno `bg-danger`; `UnportedDark` non esiste più; i due comandi sotto la tabella: vuoti |
| M2 | Il grafico del portafoglio usa i token dei grafici, ha il ruolo, la tabella per lettori di schermo, le animazioni ferme | `__tests__/portfolio-history-chart.test.tsx` |
| M3 | Ogni pagina, nel tema di casa, chiaro e scuro, passa lo strumento d'accessibilità senza violazioni gravi o critiche; ogni controllo si raggiunge da tastiera e mostra il fuoco; ogni sovrapposizione tiene dentro il fuoco, si chiude con Esc e lo restituisce a chi l'ha aperta; a 390 nessuna pagina scorre in orizzontale | `e2e/a11y.spec.ts`; `__tests__/use-focus-trap.test.tsx`; `__tests__/settings-client.test.tsx` (l'interruttore delle email) |
| M4 | I momenti di cerimonia di queste pagine (un dividendo incassato, un anno da azionista) esistono, si muovono una volta sola e si fermano con «riduci animazioni» | `__tests__/ceremony.test.ts`; `__tests__/portfolio-list-ceremony.test.tsx`; `__tests__/stock-header.test.tsx`; `e2e/a11y.spec.ts` (l'anniversario, che si muove e che sta fermo) |
| M5 | `DESIGN.md` è rigenerato dalla skill sul codice com'è: i token di ruolo, i temi come sistema, gli stati riservati, l'ossatura, l'ornamento e la cerimonia | il file; la lista di § 4.5 |
| M6 | `app/tailwind-v3-palette.css` non esiste più, e niente cambia di resa, tranne i bordi di default e i segnaposto, che ora seguono il tema | i due comandi di § 4.5 vuoti; `npm run e2e:visual` senza differenze quando si toglie il file (l'ordine è in § 4.5) |
| M7 | L'audit rifatto su tutte le pagine non ha più i rilievi gravi (P0 e P1) della 08a1 | `doc/evoluzioni/08-audit.md`, la colonna «chiuso» |

I due comandi di M1: il primo trova gli alias vecchi, anche nei `.css`, il bianco e il nero; il secondo l'accento usato come testo, fuori dal sigillo di `components/ceremony.tsx`:

```bash
git grep --untracked -nE -e "(text|bg|border)-(muted|card)([^a-z-]|$)|var\(--(muted|card)\)|UnportedDark" \
  -e "(text|bg|border|ring|fill|stroke)-(white|black)([^a-z-]|$)" -- app components lib
git grep --untracked -nE "text-accent([^a-z-]|$)" -- app components lib ":!components/ceremony.tsx"
```

## 3. Decisioni

- **Dell'owner**: D-275, D-277 (celebra un dividendo incassato e un anno da azionista; mai un guadagno), D-278, D-279, D-51 (`DESIGN.md` sostituito), D-160, D-158 e D-295 (2026-12-26: tutte le sessioni del redesign, questa compresa, girano su Fable 5.2 a `high`).
- **Adottate, ribaltabili**: T-242 (la terza parte).
- **Adottate qui, ribaltabili** (T-279):
  - **Lo strumento è `@axe-core/playwright`**, come dipendenza di sviluppo; la soglia è: nessuna violazione `serious` o `critical`; le `moderate` si elencano nella pagina del collaudo.
  - **Le prove dei temi ciclano su `THEME_IDS`**: ogni pagina per il tema di casa (`HOME_THEME`), le tre pagine chiave (home, pagina del titolo, pagina dell'analisi) per ogni altro. Oggi gli altri sono zero; un tema della 08c entra nel ciclo da solo.
  - **«Un anno da azionista»** si calcola dal lotto aperto più vecchio del titolo, e vale dal giorno dell'anniversario al settimo dopo; un acquisto del 29 febbraio compie l'anno il 28 febbraio negli anni non bisestili. La cerimonia **si muove una volta**, sulla prima superficie che l'owner apre fra la pagina del titolo e la riga del portafoglio (una chiave in `localStorage`, per titolo e data dell'anniversario); sull'altra, e riaprendo la prima, fino al settimo giorno resta il segno fermo.
  - **«Un dividendo incassato»**: nel pannello «Dividendi» del titolo in portafoglio (`components/dividend-panel.tsx`, 22: c'è anche con un solo lotto), sull'incasso più recente non ancora visto fra quelli degli ultimi sette giorni (lo stesso modo di ricordare). Lo storico di prima, un dividendo in arrivo e uno solo proposto non si celebrano. Un ordinario e uno straordinario con lo stesso stacco sono due incassi (2026-12-26): la chiave porta anche il tipo del dividendo, e ciascuno ha la sua cerimonia, una per apertura del pannello.
  - **Nessun pulsante che cancella è pieno** (2026-12-26): `border border-danger bg-danger/15 text-danger`, col passaggio del mouse `hover:bg-danger/25`. Il contratto non ha un token per il testo sul rosso pieno, e il velo è `bg-scrim` senza eccezioni.
  - **L'interruttore delle email** in `/settings` (2026-12-26): pallino `bg-surface-raised` su una pista `bg-accent` (acceso) o `bg-line-strong` (spento); è un pulsante vero, che si raggiunge da tastiera.
  - **Il viola del «venduto»** diventa `--chart-event-sold`: l'eccezione di `.impeccable/config.json` si toglie.
  - **`DESIGN.md` si riscrive senza domande all'owner** (2026-12-26; precisa T-279): la sostituzione è già decisa (D-51), e metafora, voce e nomi dei colori vengono da ciò che l'owner ha già approvato, il foglio del tema di casa e `PRODUCT.md`. Si vedono nella pagina del collaudo, dove l'owner può cambiarli.

## 4. La soluzione

### 4.1 I file

`components/hub-client.tsx`, `portfolio-list.tsx`, `portfolio-history-chart.tsx`, `dividend-panel.tsx` (22), `watchlist-client.tsx`, tutto `components/advisor/`, `question-card.tsx`, le pagine `app/page.tsx`, `app/portfolio`, `app/watchlist`, `app/advisor`. Per ciascuno: l'ossatura, le classi `.ornament-*` nei posti dell'ossatura, i token, `status-style.ts` per ogni stato (il verdetto con `<VerdictBadge>`, `components/report/verdict-badge.tsx`, 08b2), le icone di `components/icons.tsx`, le emoji vietate tolte (l'elenco di 08b2 § 4.5; per esempio `portfolio-list.tsx:315`).

- Schede e pannelli usano il raggio `--radius-lg`, pulsanti e campi `--radius-md`, etichette `--radius-sm`: non restano `rounded-xl`, `rounded-2xl` né raggi scritti a mano.
- I separatori di sezione che `08-ossatura.md` indica prendono la utility `.ornament-rule` (08b1 § 4.2).
- `text-accent` non resta su un testo: i ticker, i collegamenti e i numeri dei passi di `hub-client.tsx` (:111) diventano `text-accent-ink`.

Gli altri file si toccano solo per ciò che segue:

- già sui token dalla 08b1, qui solo il fuoco e i rilievi dell'audit: `next-step-card.tsx`, `notification-bell.tsx`, `nav-bar.tsx`;
- `settings-client.tsx`, come i tre sopra e in più l'interruttore delle email, che la 08b1 vi ha portato da `watchlist-client.tsx:538-551`: il `<div onClick>` diventa `<button type="button" role="switch" aria-checked={enabled} aria-label={t("watchlistEnabled")}>`, con la pista `bg-accent` se acceso e `bg-line-strong` se spento, e il pallino `bg-surface-raised`;
- la sola classe che spegne il fuoco (§ 4.3): `ticker-search.tsx`, `login-form.tsx`, `register-form.tsx`, `analyses-list.tsx`, `deep-value-panel.tsx`, `report/dataset-profile.tsx`;
- il fuoco e il menu dei blocchi (§ 4.3): `grounding-input.tsx`;
- la sola cerimonia (§ 4.4): `components/stock/stock-header.tsx`.

I testi inglesi fissi rimasti (`advisor-client.tsx:157`, `:179`, `:224`, `:640` se la 23a ne ha lasciati) passano dal dizionario.

### 4.2 Il grafico del portafoglio

`portfolio-history-chart.tsx` nella forma di `report/dividend-chart.tsx`: `<figure>`, `role="img"` con una frase, la tabella `sr-only` (una riga per fotografia: data, valore, costo, eventi), le animazioni ferme (`isAnimationActive={false}` c'è già dalla 08b1 e resta); valore `--chart-cat-1`, costo `--chart-cost`, capitale investito `--chart-event-capital`, dividendo `--chart-event-dividend`, venduto `--chart-event-sold`, griglia e assi dai loro token; la legenda e il tooltip dagli stessi. La tabella è sorella del `role="img"`, non figlia. Il caricamento e la frase che c'è con meno di due fotografie restano come oggi, senza figura né tabella.

Chiavi nuove (EN / IT): `portfolioChartAria` «Portfolio value and cost over time, with purchases, dividends and sales» / «Valore e costo del portafoglio nel tempo, con acquisti, dividendi e vendite» (`aria-label` del grafico e `<caption>` della tabella); `portfolioChartEvents` «Events» / «Eventi». Le altre intestazioni riusano `fieldDate`, `valueLabel`, `costLabel`. La cella degli eventi elenca quelli del giorno con le etichette e gli importi che il grafico ha già (`capitalDeployedMarkerLabel`, `dividendMarkerLabel`, `soldMarkerLabel`), vuota se non ce ne sono.

### 4.3 L'accessibilità

- **`playwright.config.ts`**: il `testMatch` del progetto `e2e` (:77) deve prendere il file nuovo, altrimenti `npm run e2e` e `ci:local` restano verdi senza eseguirlo: diventa `/(auth|authorization|pages|theme\.boot|a11y)\.spec\.ts$/`, e il commento di testa (:16) nomina i file.
- **Il primo passo**: `e2e/a11y.spec.ts` si scrive e si lancia (`npx playwright test --project=e2e a11y`) prima di toccare i componenti; le violazioni, raggruppate per regola, sono l'elenco di lavoro. Un `color-contrast` che nasce dal valore di un token si corregge nel file del tema, e la coppia di colori che è sfuggita si aggiunge a `themes-contrast.test.ts`; ogni altra violazione si corregge nel componente. Nessuna regola si spegne.
- `e2e/a11y.spec.ts`, un ciclo su `THEME_IDS` e sui due modi. Tema e modo si scrivono sull'account di **tutti e due** gli utenti di prova con un `PATCH /api/settings/appearance`, ciascuno mandato da una richiesta che ha la sua sessione (`playwright.request.newContext({ baseURL: E2E_BASE_URL, storageState: STORAGE_STATE.userA })`, e lo stesso con `userB`; mai con `page.request`, 08b1 § 6), e gli stessi valori si mettono nei cookie `sfa_theme` e `sfa_mode` del contesto della pagina, così il primo disegno è già giusto. In un `afterAll` le stesse due richieste rimettono `theme` e `mode` a `null` e controllano che la risposta sia 200. Coi soli cookie l'account li riscriverebbe all'apertura (08b1 § 4.3). `/login` e `/register`, senza sessione, prendono i cookie del contesto. Per ogni pagina dell'elenco dell'audit (08a1 § 4.1) nel tema di casa, per le tre pagine chiave negli altri: `new AxeBuilder({ page }).analyze()`, nessuna violazione `serious` o `critical`; la navigazione da tastiera delle azioni principali di ogni pagina (Tab fino al controllo, che mostra il fuoco; Invio dove si può, come sotto; Esc chiude ciò che si apre e il fuoco torna); ogni sovrapposizione dell'ultimo punto, aperta da tastiera, col fuoco che resta dentro e `analyze()` ripetuto mentre è aperta (§ 6); a 390 `scrollWidth − clientWidth === 0` su ogni pagina.
- **Con quale utente**: le pagine del consulente (percorso col risultato, report nelle sei pagine, «Seguito») e la campanella coi due avvisi si aprono con `STORAGE_STATE.userB`; tutte le altre, la bozza al passo 3 e la cerimonia con `STORAGE_STATE.userA`. Ogni voce dell'elenco ha, come `ready` in `visual.spec.ts`, un testo che esiste solo se il dato c'è, da attendere prima di `analyze()`: su una pagina vuota lo strumento passerebbe senza aver provato niente.
- **`a11y.spec.ts` è il primo file della suite e non lascia dati cambiati.** La pagina di un'analisi segna letti dal server i suoi avvisi (19b § 4.4): in un `afterAll` i due avvisi non letti che il seed dà all'utente A (19b § 6) tornano non letti (`readAt` a null), con una funzione nuova di `e2e/support/db.ts`, `restoreUnreadNotice(id)`, chiamata una volta per avviso. Scrive con `execute` di quel file (21), sotto la stessa guardia `assertIsolatedDatabaseUrl`; il commento di testa la nomina. `PATCH /api/notifications` si intercetta con `page.route`. Invio si preme solo sui controlli che aprono, chiudono o navigano (barra, campanella, finestre, pannelli, schede, selettori); mai su salva, elimina, «segna tutti», «Avanti» del percorso, né su un'azione che lancia l'AI o un'email: per quelli basta che il fuoco ci arrivi e si veda.
- `e2e/visual.spec.ts` fa lo stesso ciclo, con lo stesso utente per pagina, la stessa scrittura di tema e modo e lo stesso ripristino: ogni pagina nei due modi per il tema di casa, le tre pagine chiave nei due modi per gli altri (`<pagina>-<tema>-<modo>.png`).
- Il fuoco: una regola sola in `globals.css`, **fuori da ogni `@layer`** (dentro `@layer base` la batterebbero le utility): `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`. Tutti gli `outline-hidden` e `outline-none` si tolgono: `git grep -nE "outline-(none|hidden)" -- app components` vuoto.
- **Ogni sovrapposizione**: barra a 390, sessioni del consulente, campanella, le due finestre di `portfolio-list.tsx`, il dialogo della valuta (21), il menu dei blocchi di `grounding-input.tsx` e ogni altro `createPortal` o `fixed inset-0` che `git grep` trova in `components`. Una funzione sola, `components/use-focus-trap.ts` (`useFocusTrap(ref, open, onClose)`), estratta da `nav-bar.tsx:69-90`: il fuoco entra all'apertura, Tab gira in cerchio, Esc chiude, il fuoco torna a chi ha aperto. L'elenco dei controlli di `nav-bar.tsx` (collegamenti, pulsanti, `tabindex`) guadagna `input`, `select` e `textarea` non disabilitati: le finestre sono moduli. Le finestre prendono `role="dialog"`, `aria-modal="true"` e un nome dal dizionario; il menu dei blocchi e la campanella non sono finestre, e il pulsante che li apre porta `aria-expanded`.

### 4.4 Le due cerimonie

`lib/ceremony.ts` (puro; `today` è il giorno del browser, `YYYY-MM-DD`):

- `shareholderAnniversary(lotsOfOneTicker, today): { years: number; on: string } | null`: dal più vecchio dei lotti aperti (`closedAt` vuoto) **di un titolo solo**; `on` (`YYYY-MM-DD`) è l'ultimo anniversario compiuto a `today`, anche se cade nell'anno solare prima (lotto del 28 dicembre, oggi 2 gennaio: non nullo); non nullo dal giorno dell'anniversario al settimo dopo, con `years ≥ 1`.
- `firstUnseenDividend(received, seenKeys, today): ReceivedDividend | null`: fra i dividendi di quel titolo (22) guarda solo quelli con `status === "received"`, `isProposed === false` e `paymentDate ?? exDate` negli ultimi sette giorni; rende il più recente la cui chiave non è fra `seenKeys` (a parità di giorno, il primo nell'ordine di `received`). `receivedDividends` dà tutto lo storico e anche gli «in arrivo»: senza questi filtri il primo uso celebrerebbe cedole di anni fa.
- `ceremonyKey`, con due firme, così il compilatore chiede il tipo del dividendo (`DividendKind`, `types/dividends.ts`, 22):
  - `ceremonyKey(kind: "anniversary", ticker: string, when: string): string` → `sfa:ceremony:anniversary:<titolo>:<YYYY-MM-DD>`, con `when` uguale a `on`;
  - `ceremonyKey(kind: "dividend", ticker: string, when: string, dividendKind: DividendKind): string` → `sfa:ceremony:dividend:<titolo>:<YYYY-MM-DD>:<ordinary|extraordinary|other>`, con `when` uguale alla data di stacco. Senza il tipo, un ordinario e uno straordinario con lo stesso stacco avrebbero una cerimonia sola.

`components/ceremony.tsx` (08b2) si estende coi tipi `dividend` e `anniversary` e con la prop `still`: il segno e il movimento sono gli stessi dell'analisi finita, cambia solo la frase accanto (`ceremonyDividend` «Dividend received» / «Dividendo incassato»; `ceremonyAnniversaryOne` «A shareholder for one year» / «Azionista da un anno»; `ceremonyAnniversaryMany` «A shareholder for {n} years» / «Azionista da {n} anni»). Firma: `type CeremonyProps = { still?: boolean } & ({ kind: "analysis" | "dividend" } | { kind: "anniversary"; years: number })`; con `years === 1` la frase è `ceremonyAnniversaryOne`, altrimenti `ceremonyAnniversaryMany` con `{n}` sostituito da `years`. Chi la monta legge la chiave una volta per montaggio, in un effetto, tiene la risposta in un `ref` e poi scrive la chiave: in sviluppo React esegue gli effetti due volte, e senza il `ref` la seconda lettura troverebbe la chiave appena scritta e il segno nascerebbe fermo. Se c'era già, l'anniversario si mostra con `still` (`animation: none`) e il dividendo non si mostra. La montano `dividend-panel.tsx` (il dividendo, quando il pannello si apre), `portfolio-list.tsx` (l'anniversario, nella riga del titolo) e `stock/stock-header.tsx` (l'anniversario). Mai su un guadagno, mai su un prezzo.

### 4.5 `DESIGN.md` e la chiusura della tavolozza

- **`DESIGN.md` rigenerato** con la skill `impeccable` (il suo documentatore), **dal codice**.
  - Al documentatore si passano già: la scelta **overwrite** (D-51: `DESIGN.md` sostituito); come contratto di direzione il foglio del tema di casa `.impeccable/themes/<HOME_THEME>.md`; `PRODUCT.md`; `doc/evoluzioni/08-ossatura.md`. Le domande qualitative della skill (metafora, voce, nomi dei colori, carattere dei componenti) non si fanno all'owner: le risposte si prendono da ciò che l'owner ha già approvato: metafora, voce e nomi dei colori dal foglio del tema di casa e da `PRODUCT.md`; il carattere dei componenti dal foglio e da `08-ossatura.md`. La pagina del collaudo mostra la metafora e le regole col nome, che l'owner può cambiare.
  - Le sezioni sono le otto della skill, coi loro nomi esatti (Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Components, Do's and Don'ts); il contenuto della serie vi entra come sottosezioni `###`, senza sezioni aggiunte: i temi come sistema (registro, file, modi), con un elenco dei temi uniti, una riga ciascuno (id, idea, modo di nascita: oggi il solo tema di casa), e le regole che ogni tema rispetta in Overview; i token di ruolo e chi li riempie, gli stati riservati, la stampa e l'email neutre in Colors; l'ossatura per pagina (assorbe `doc/evoluzioni/08-ossatura.md`) e le regole a 390 e del tocco in Layout; l'ornamento e i suoi posti in Shapes; i grafici, le cerimonie e il movimento in Components; i divieti in Do's and Don'ts.
  - L'intestazione YAML porta i valori del tema di casa nel suo modo di nascita (`THEMES[HOME_THEME].bornIn`), e Colors lo dice; gli altri valori restano in `app/themes/*.css`.
  - La skill rigenera anche `.impeccable/design.json` (oggi fermo al 2026-05-10): si committa insieme.
  - La lista di controllo: ogni sezione di oggi (§ 1…§ 8) ha un'erede o una riga, nella pagina del collaudo, che dice perché non c'è più.
- **`app/tailwind-v3-palette.css` e il suo `@import` (`globals.css:9`) si tolgono.** Ordine, nello stesso giorno UTC (le immagini di base valgono quel giorno):
  1. il ciclo nuovo di `visual.spec.ts` si scrive prima di toccare un componente, e `npm run e2e:visual:update` fa le immagini sulla 08b2: si copiano nello scratchpad e sono il «prima» del collaudo;
  2. si portano le pagine;
  3. `globals.css:75` passa a `var(--line)` e `:80` a `var(--ink-faint)`: i soli bordi di default e i segnaposto cambiano qui, e si guardano a occhio;
  4. coi due comandi qui sotto vuoti (il file della tavolozza escluso), di nuovo `npm run e2e:visual:update`;
  5. si tolgono `tailwind-v3-palette.css` e il suo `@import`, e nient'altro: `npm run e2e:visual` deve passare senza differenze.

  La prova, tolto il file: vuoti tutti e due i comandi, il primo sulle classi e il secondo sulle variabili, con le 22 tinte di `tailwind-v3-palette.css` (il `-e` del primo serve: il modello comincia con un trattino).

  ```bash
  git grep --untracked -nE -e "-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}" -- app components lib tailwind.config.ts
  git grep --untracked -nE "color-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]" -- app components lib tailwind.config.ts
  ```

  `CLAUDE.md § Known Issues` perde la frase sulla tavolozza fissata; `AGENTS.md` gotcha 32 si riscrive.
- `__tests__/status-tokens.test.ts` (08b2) allarga la sua lettura a tutti i `.ts` e `.tsx` di `app`, `components`, `lib`, e cerca nove cose: le classi di tavolozza, i colori letterali (`#rrggbb`, `rgb(`, `rgba(`), il bianco e il nero (`(text|bg|border|ring|fill|stroke)-(white|black)`, con o senza opacità), l'accento come testo (`text-accent` non seguito da `-ink`), le classi `(text|bg|border)-(verdict|scenario|lens)-` scritte a mano, gli alias vecchi (`(text|bg|border)-(muted|card)`, `var(--card)`, `var(--muted)`), i raggi fuori dal contratto (`rounded(-[a-z]{1,2})?-([0-9]?xl|\[)`; `rounded-full` resta per punti, tracce e pillole) ogni `ink-on-` seguito da altro che `accent` e il fondo pieno `bg-danger` (non seguito da `/`, da una lettera o da un trattino); per le ultime cinque valgono le espressioni della 08b2 § 6. L'eccezione della 08b2 per `watchlist-client.tsx`, `portfolio-list.tsx` e `hub-client.tsx` cade. Per il bianco e il nero nessuna eccezione: il velo dietro una finestra o un cassetto (`portfolio-list.tsx:504`, `:719`; `advisor-client.tsx:624`, che dalla 23a è `components/advisor/advisor-free-questions.tsx`; ogni altro `bg-black/` di `components`) passa da `bg-black/60` a `bg-scrim`, senza modificatore, come nella barra (08b1 § 4.5). Per `text-accent` la sola eccezione è il sigillo di `components/ceremony.tsx`, che è un segno; ogni altro diventa `text-accent-ink`. Le classi di verdetto, scenario e lente sono ammesse solo in `lib/report/status-style.ts`. Su un pulsante pieno d'accento `text-white` e `border-white` diventano `text-ink-on-accent` e `border-ink-on-accent`, anche nei componenti della 08b1 e della 08b2 dove il test ne trova ancora. Un pulsante che cancella non è pieno (08a1 § 4.3): `border border-danger bg-danger/15 text-danger transition hover:bg-danger/25`. Lo prendono quello rosso pieno di oggi (`watchlist-client.tsx:470`) e quelli che cancellano al clic in `portfolio-list.tsx` (`:386`, `:413`, `:889`, `:1483`), in `dividend-panel.tsx` e in `components/advisor/`. Quello che chiede soltanto la conferma (`watchlist-client.tsx:484`) resta a contorno neutro: `border-line text-ink-muted hover:border-danger/50 hover:text-danger`. Per i colori letterali tre eccezioni, esplicite e commentate nel test: `lib/email-theme.ts` (i colori fissi dell'email), `app/icon.tsx`, `lib/themes/registry.ts` (i `chrome`). `lib/email.ts` e `app/manifest.ts` non lo sono: dalla 08b1 leggono i colori da `EMAIL_THEME` (§ 4.6) e dal registro (§ 4.3).
- **Ciò che la 08b1 ha lasciato per le pagine non portate se ne va**: `components/unported-dark.tsx` e i suoi usi (pagine e finestre), gli alias `--card` e `--muted` con le loro voci in `@theme inline` (`text-muted` e `bg-card` diventano `text-ink-muted` e `bg-surface`; `var(--card)` e `var(--muted)`, anche dentro una classe come `bg-[var(--card)]` di `hub-client.tsx:92`, diventano `var(--surface)` e `var(--ink-muted)`), i selettori per classe slate di `app/print.css`, compreso quello su `[class*="bg-slate-…"]` della 08b1 § 4.6 (`__tests__/print-css.test.ts` lo tiene). Della prima regola (:39-48) si tolgono solo i quattro selettori slate: resta `.card` con le sue quattro dichiarazioni, perché la sfocatura di `.card` non è un token e tornerebbe in stampa; `background` e `border-color` leggono `var(--surface)` e `var(--line)`.
- `__tests__/no-emoji-icons.test.ts` (08b2) allarga la sua lettura a tutto `components` e `app`.

## 5. Vincoli e trappole

- **Position-blind**: le pagine del consulente mostrano profilo, pesi e casi di vendita; il lavoro è di aspetto e nessun dato cambia strada.
- **Il modello dichiara, il codice verifica**: niente da dire qui.
- **`DESIGN.md` non si scrive a mano né a memoria** (CLAUDE.md § Hard invariants): lo produce la skill, e la sessione lo rilegge per intero contro il codice (la sola eccezione è la riga che la 08c aggiunge all'elenco dei temi uniti per ogni tema).
- **Non festeggia un guadagno** (D-277): le due cerimonie partono da un fatto (un incasso, un anniversario), con lo stesso segno qualunque sia l'andamento del titolo.
- **`localStorage` per «già visto»**: una chiave per cerimonia; su un altro dispositivo la cerimonia può ripetersi una volta. Dichiarato.
- **Togliere la tavolozza fissata** cambia la resa di una classe diretta rimasta: per questo si toglie da sola, dopo che i due comandi di § 4.5 sono vuoti (le classi e le variabili `--color-*`), contro immagini rifatte subito prima: la suite visuale lo conferma passando senza differenze.
- **Dipendenze**: `@axe-core/playwright` in `devDependencies` e in `doc/guide/dipendenze.md`.
- **Niente marchi** (D-274).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/status-tokens.test.ts` | nessuna classe di tavolozza, nessun colore letterale (fuori dalle tre eccezioni), nessun bianco o nero, con o senza opacità, nessun `text-accent` come testo (fuori da `components/ceremony.tsx`), nessuna classe di verdetto, scenario o lente scritta a mano (fuori da `lib/report/status-style.ts`), nessun alias vecchio, nessun raggio fuori dal contratto, nessun `ink-on-` diverso da `ink-on-accent`, nessun fondo pieno `bg-danger`, in tutto `app`, `components`, `lib` | una classe rimasta; un `#38bdf8` in un componente; un `text-white` su un pulsante; un `bg-white/10`; un `bg-black/60` rimasto dietro una finestra; un `text-accent` sul ticker di `portfolio-list.tsx`; un `text-verdict-buy` scritto in `watchlist-client.tsx`; un `text-muted` rimasto; un `rounded-xl` rimasto in `portfolio-list.tsx`; un `text-ink-on-danger` sul pulsante che cancella di `watchlist-client.tsx`; un `bg-danger` pieno sullo stesso pulsante |
| Puro | `__tests__/print-css.test.ts` (08b1) | `print.css` non ha più selettori di classi di tavolozza: il caso della 08b1 sul prefisso dei selettori slate si sostituisce con questo; il blocco dei token resta, e così la regola di `.card` con `backdrop-filter: none` | un `.text-slate-300` rimasto; togliere la regola intera |
| Puro | `__tests__/no-emoji-icons.test.ts` | nessun carattere vietato (08b2 § 4.5) in tutto `components` e `app` | il ⚠ di `portfolio-list.tsx` |
| Componente | `__tests__/portfolio-history-chart.test.tsx` (08b1: c'è già il caso su `isAnimationActive`, che resta), casi in più | il ruolo e il suo nome, la tabella con le quattro intestazioni e gli eventi del giorno nella loro cella, i token dei grafici, nessun esadecimale nel file | la tabella messa dentro il `role="img"`; un `#38bdf8` rimasto |
| Puro | `__tests__/ceremony.test.ts` | l'anniversario dal giorno al settimo dopo, non prima e non l'ottavo; il primo anno e i successivi; il 29 febbraio; un lotto venduto non conta; il cambio d'anno: con un lotto del 28 dicembre, il 28 dicembre e il 2 gennaio danno lo stesso `years` e la stessa chiave, il 4 gennaio non è nullo, il 5 sì. Il dividendo: storico lungo al primo uso → nessuna cerimonia; `upcoming` e proposto → nessuna; due negli ultimi sette giorni → il più recente non visto; un ordinario e uno straordinario con lo stesso stacco: due chiavi diverse, e visto il primo si rende l'altro; tutti visti → nessuna | togliere il limite dei sette giorni; usare l'anno di `today`; togliere il tipo del dividendo dalla chiave |
| Componente | `__tests__/portfolio-list-ceremony.test.tsx` | un incasso di ieri: aprendo il pannello «Dividendi» c'è `data-ceremony="dividend"`, col segno non fermo, e la chiave è scritta, anche dentro `<StrictMode>`; con la chiave già scritta non c'è. L'anniversario: con la chiave già scritta c'è, con `animation: none` | non scrivere la chiave; togliere il `ref` |
| Componente | `__tests__/stock-header.test.tsx` (07b), casi in più | con un lotto aperto che compie un anno c'è `data-ceremony="anniversary"`, non fermo, con la frase di un anno solo, e la chiave è scritta; con due anni la frase porta il numero; con la chiave già scritta dalla riga del portafoglio (la stessa `ceremonyKey`) il segno c'è, con `animation: none`; coi soli lotti chiusi non c'è | non montarla; una chiave diversa per superficie |
| Componente | `__tests__/watchlist-client-currency.test.tsx`, un caso in più | chiesta la conferma, il pulsante che cancella ha le classi `border-danger`, `bg-danger/15`, `text-danger` e `hover:bg-danger/25`, e non `bg-danger` | rimetterlo pieno (`bg-danger`) |
| Componente | `__tests__/settings-client.test.tsx` (08b1), un caso in più | l'interruttore delle email si trova con `getByRole("switch", { name })`, `aria-checked` cambia al clic, la pista passa da `bg-line-strong` a `bg-accent` e il pallino è `bg-surface-raised` | rimettere il `<div onClick>` |
| Componente | `__tests__/use-focus-trap.test.tsx` | una finestra con un campo e due pulsanti: all'apertura il fuoco è dentro; Tab dall'ultimo controllo torna al primo e Maiusc+Tab dal primo va all'ultimo; Esc chiama `onClose`; alla chiusura il fuoco è sul pulsante che ha aperto | togliere `input` dall'elenco dei controlli; non restituire il fuoco |
| e2e | `e2e/a11y.spec.ts` | § 4.3; alla fine i due avvisi del seed dell'utente A hanno `readAt` a null e i due account non hanno tema né modo. Ogni sovrapposizione di § 4.3, aperta da tastiera: dopo un giro intero di Tab e uno di Maiusc+Tab il fuoco è ancora dentro, Esc la chiude e il fuoco è sul controllo che l'ha aperta; le finestre si trovano con `getByRole("dialog", { name })`, e `analyze()` si ripete a sovrapposizione aperta. In più, nello stesso ciclo dei temi, la cerimonia: `/portfolio` con l'orologio del browser fisso al 12 marzo 2026 (il lotto aperto più vecchio di `TICKERS.grounded` nel seed è del 10 marzo 2025): `[data-ceremony="anniversary"]` c'è; senza riduzione, alla prima apertura, il segno ha `animation-name` diverso da `none`; ricaricando la pagina il segno c'è ancora, con `animation-name: none`; in un contesto nuovo (chiave non scritta) con `reducedMotion: "reduce"` nessuna sua animazione è in corso | un pulsante senza nome accessibile; togliere `useFocusTrap` o `role="dialog"` dalla finestra che chiude una posizione; montare la cerimonia sempre con `still`; mandare il ripristino di tema e modo da una richiesta senza sessione (401) |
| e2e | `e2e/visual.spec.ts`, `e2e/pages.spec.ts` | ogni pagina nei due modi alle due larghezze; `pages.spec.ts:882`, `:891`, `:892` si riscrivono col testo senza ⚠; il caso della 08b1 «`/watchlist` nel modo chiaro resta scura, e così la finestra di una posizione in `/portfolio`» si rovescia: pagina e finestra seguono il modo scelto | lasciare `UnportedDark` attorno a `/watchlist` |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | identico | — |

## 7. Il collaudo

- **A**: `ci:local` verde; il «prima» sono le immagini fatte sulla 08b2 col ciclo nuovo di `visual.spec.ts` (§ 4.5, passo 1).
- **Dopo**: ogni pagina di § 4.1 nei due modi, a 1280 e 390; l'interruttore delle email acceso e spento in `/settings`; il pulsante che cancella nella watchlist, a riposo e sotto il mouse; l'anniversario in movimento (prima apertura) e fermo (pagina ricaricata), con l'orologio del browser al 12 marzo 2026 come in § 6; il dividendo in movimento, fermo (contesto nuovo con «riduci animazioni») e assente (pannello riaperto), con l'orologio del browser al giorno dopo il pagamento (o lo stacco, se il pagamento manca) più recente fra le righe incassate del seed (22 § 6); la metafora di `DESIGN.md` e le sue regole col nome, che l'owner può cambiare; il resoconto dello strumento d'accessibilità per pagina, con quanti test ha eseguito `a11y.spec.ts` (zero è un difetto).
- **L'audit rifatto** su tutte le pagine (lo stesso comando della 08a1): `doc/evoluzioni/08-audit.md` guadagna la colonna «chiuso» accanto a ogni rilievo; un rilievo grave (P0 o P1) rimasto aperto ferma la sessione.
- **Impatto su chi usa l'app**: il resto dell'app cambia aspetto; due piccoli momenti nuovi (un dividendo, un anniversario).
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Niente.

## 9. Documentazione

- `DESIGN.md` e `.impeccable/design.json` (rigenerati).
- `AGENTS.md`: § «Chart event-marker colors — literal, not tokens» si riscrive (i segni degli eventi leggono `--chart-event-*`: nessun colore scritto a mano, nessuna eccezione in `.impeccable/config.json`); § Design System rimanda a `DESIGN.md`; via `tailwind-v3-palette.css` dall'albero (:52); `sfa:ceremony:anniversary:<titolo>:<data>` e `sfa:ceremony:dividend:<titolo>:<data>:<tipo del dividendo>` nell'elenco delle chiavi di `localStorage` (:84); gotcha 32 (via la tavolozza, il numero di fotografie nuovo); saldo zero.
- `WORKFLOW.md § 3`: fra le scritture di `e2e/support/db.ts` (dalla 21 c'è `execute`, che rimette una riga del seed) si nomina `restoreUnreadNotice`.
- `Draft Release Temp.md`: si aggiorna la voce della 08b1.
- `doc/guide/shell.md`: l'accessibilità (lo strumento, la soglia, il fuoco, `useFocusTrap`); via le righe sugli alias vecchi e su `UnportedDark`. `doc/guide/dipendenze.md`. `doc/guide/portafoglio.md`: il grafico e le due cerimonie.
- `CLAUDE.md`: § Known Issues (via la tavolozza fissata); § Hard invariants (la riga del design resta); nella riga «Interactive UI» di § Current Features, «DESIGN.md § 8» diventa «DESIGN.md § Layout»; «Last Updated».
- Indice: C-42 (ultima colonna: 23d, 08b3); C-46 (`shareholderAnniversary(lotsOfOneTicker, today): { years: number; on: string } | null`; le due firme di `ceremonyKey`, con `dividendKind` per il dividendo; i tipi `dividend` e `anniversary` (con `years`) e la prop `still` di `<Ceremony>`; `components/use-focus-trap.ts` `useFocusTrap(ref, open, onClose)`); riga C5.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Gli altri otto temi | 08c |
| La prova d'accessibilità su ogni tema e ogni pagina | 08c (tre pagine chiave per tema) |
| Via `doc/evoluzioni/08-audit.md` e `08-ossatura.md` | 25 (con la cartella) |

---

`/implementa doc/evoluzioni/08b3-pagine-monitor-consulente.md` · Fable 5.2 · high (D-158, D-295) · L · l'ultima parte del redesign: le pagine rimaste, una prova d'accessibilità su tutta l'app e il documento del design rigenerato dal codice.
