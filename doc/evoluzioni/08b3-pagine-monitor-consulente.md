# 08b3 — Le pagine di monitor e del consulente, l'accessibilità, `DESIGN.md` rigenerato

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08b, T-242). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 08b2 unita (`status-style.ts`, le icone, i token dei grafici, `components/ceremony.tsx`). **La usano**: 08c (ogni tema nuovo passa le stesse prove), 25.

Ultima delle tre parti: dopo di lei nessun componente porta più un colore suo, ogni pagina è provata con uno strumento d'accessibilità, e il documento del design descrive l'app com'è.

## 1. Il problema oggi

1. **Le pagine di monitor e del consulente portano ancora le classi di prima**: `portfolio-list.tsx` 84 righe, `watchlist-client.tsx` 36, `advisor-client.tsx` 38 (e ciò che la 23a…23d ne hanno fatto in `components/advisor/`), `hub-client.tsx` 14, `portfolio-history-chart.tsx` 7.
2. **Il grafico del portafoglio ha i colori cablati** (`portfolio-history-chart.tsx:87-99`, `:205-214`, `:223-299`: `#38bdf8`, `#64748b`, `#f59e0b`, `#22c55e`, `#a78bfa`), nessun `role="img"`, nessuna tabella per lettori di schermo, le animazioni accese. `.impeccable/config.json` ha una sola eccezione registrata, il viola del segno «venduto».
3. **Nessuno strumento prova l'accessibilità**: `git grep -Ei "axe|a11y" -- e2e __tests__ package.json` non trova niente; `focus-visible:` non compare in `components/`; l'unica prova di scorrimento orizzontale a 390 è su una pagina (`e2e/pages.spec.ts:300-326`).
4. **`DESIGN.md` descrive un'app che non c'è più**: 314 righe sul solo aspetto scuro, con «The One Voice Rule» sull'azzurro (:122) e i neutri scuri come «assenza di un tema» (:91). `PRODUCT.md` è già nuovo (08a1).
5. **`app/tailwind-v3-palette.css`** (276 righe) tiene fissa la tavolozza di Tailwind 3 per le classi dirette: senza classi dirette servono ancora solo due letture in `app/globals.css`: il bordo di default di ogni elemento (:75, `--color-gray-200`) e il colore dei segnaposto (:80, `--color-gray-400`), che un grep delle classi non vede.
6. **Il contorno del fuoco è spento in sedici punti**: `outline-hidden` (la forma di Tailwind 4 di `outline-none`) in undici componenti, da `ticker-search.tsx:32` a `watchlist-client.tsx:429`.

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| M1 | `/`, `/portfolio`, `/watchlist`, `/advisor` (le tre schede e il report a pagine), la campanella e ogni loro componente seguono l'ossatura e usano solo token | `__tests__/status-tokens.test.ts` su tutto `app`, `components`, `lib`: nessuna classe di tavolozza, nessun colore letterale (fuori dalle tre eccezioni di § 4.5) e nessun alias vecchio; `UnportedDark` non esiste più; il comando sotto la tabella: vuoto |
| M2 | Il grafico del portafoglio usa i token dei grafici, ha il ruolo, la tabella per lettori di schermo, le animazioni ferme | `__tests__/portfolio-history-chart.test.tsx` |
| M3 | Ogni pagina, nel tema di casa, chiaro e scuro, passa lo strumento d'accessibilità senza violazioni gravi o critiche; ogni controllo si raggiunge da tastiera e mostra il fuoco; a 390 nessuna pagina scorre in orizzontale | `e2e/a11y.spec.ts` |
| M4 | I momenti di cerimonia di queste pagine (un dividendo incassato, un anno da azionista) esistono, si muovono una volta sola e si fermano con «riduci animazioni» | `__tests__/ceremony.test.ts`; `__tests__/portfolio-list-ceremony.test.tsx`; `e2e/a11y.spec.ts` (l'anniversario, che si muove e che sta fermo) |
| M5 | `DESIGN.md` è rigenerato dalla skill sul codice com'è: i token di ruolo, i temi come sistema, gli stati riservati, l'ossatura, l'ornamento e la cerimonia | il file; la lista di § 4.5 |
| M6 | `app/tailwind-v3-palette.css` non esiste più, e niente cambia di resa, tranne i bordi di default e i segnaposto, che ora seguono il tema | i due grep di § 4.5 vuoti; visual |
| M7 | L'audit rifatto su tutte le pagine non ha più i rilievi gravi della 08a1 | `doc/evoluzioni/08-audit.md`, la colonna «chiuso» |

Il comando di M1 (gli alias vecchi, anche nei `.css`):

```bash
git grep --untracked -nE "(text|bg|border)-(muted|card)([^a-z-]|$)|var\(--(muted|card)\)|UnportedDark" -- app components lib
```

## 3. Decisioni

- **Dell'owner**: D-275, D-277 (celebra un dividendo incassato e un anno da azionista; mai un guadagno), D-278, D-279, D-51 (`DESIGN.md` sostituito), D-160.
- **Adottate, ribaltabili**: T-242 (la terza parte).
- **Adottate qui, ribaltabili** (T-279):
  - **Lo strumento è `@axe-core/playwright`**, come dipendenza di sviluppo; la soglia è: nessuna violazione `serious` o `critical`; le `moderate` si elencano nella pagina del collaudo.
  - **Le prove dei temi ciclano su `THEME_IDS`**: ogni pagina per il tema di casa (`HOME_THEME`), le tre pagine chiave (home, pagina del titolo, pagina dell'analisi) per ogni altro. Oggi gli altri sono zero; un tema della 08c entra nel ciclo da solo.
  - **«Un anno da azionista»** si calcola dal lotto aperto più vecchio del titolo, e vale dal giorno dell'anniversario al settimo dopo; un acquisto del 29 febbraio compie l'anno il 28 febbraio negli anni non bisestili. La cerimonia **si muove una volta**, sulla prima superficie che l'owner apre fra la pagina del titolo e la riga del portafoglio (una chiave in `localStorage`, per titolo e anno); sull'altra, e riaprendo la prima, fino al settimo giorno resta il segno fermo.
  - **«Un dividendo incassato»**: nel pannello «Dividendi» del titolo in portafoglio (`components/dividend-panel.tsx`, 22: c'è anche con un solo lotto), sull'incasso più recente non ancora visto fra quelli degli ultimi sette giorni (lo stesso modo di ricordare). Lo storico di prima, un dividendo in arrivo e uno solo proposto non si celebrano.
  - **Il viola del «venduto»** diventa `--chart-event-sold`: l'eccezione di `.impeccable/config.json` si toglie.

## 4. La soluzione

### 4.1 I file

`components/hub-client.tsx`, `portfolio-list.tsx`, `portfolio-history-chart.tsx`, `dividend-panel.tsx` (22), `watchlist-client.tsx`, tutto `components/advisor/`, `question-card.tsx`, le pagine `app/page.tsx`, `app/portfolio`, `app/watchlist`, `app/advisor`. Per ciascuno: l'ossatura, i token, `status-style.ts` per ogni stato, le icone di `components/icons.tsx`, le emoji vietate tolte (l'elenco di 08b2 § 4.5; per esempio `portfolio-list.tsx:315`).

Tre gruppi si toccano per una cosa sola:

- già sui token dalla 08b1, qui solo il fuoco e i rilievi dell'audit: `next-step-card.tsx`, `notification-bell.tsx`, `settings-client.tsx`, `nav-bar.tsx`;
- la sola classe che spegne il fuoco (§ 4.3): `ticker-search.tsx`, `login-form.tsx`, `register-form.tsx`, `analyses-list.tsx`, `deep-value-panel.tsx`, `grounding-input.tsx`, `report/dataset-profile.tsx`;
- la sola cerimonia (§ 4.4): `components/stock/stock-header.tsx`.

I testi inglesi fissi rimasti (`advisor-client.tsx:157`, `:179`, `:224`, `:640` se la 23a ne ha lasciati) passano dal dizionario.

### 4.2 Il grafico del portafoglio

`portfolio-history-chart.tsx` nella forma di `report/dividend-chart.tsx`: `<figure>`, `role="img"` con una frase, la tabella `sr-only` (una riga per fotografia: data, valore, costo, eventi), `isAnimationActive={false}`; valore `--chart-cat-1`, costo `--chart-cost`, capitale investito `--chart-event-capital`, dividendo `--chart-event-dividend`, venduto `--chart-event-sold`, griglia e assi dai loro token; la legenda e il tooltip dagli stessi.

### 4.3 L'accessibilità

- **`playwright.config.ts`**: il `testMatch` del progetto `e2e` (:77) deve prendere il file nuovo, altrimenti `npm run e2e` e `ci:local` restano verdi senza eseguirlo: diventa `/(auth|authorization|pages|theme\.boot|a11y)\.spec\.ts$/`, e il commento di testa (:16) nomina i file.
- **Il primo passo**: `e2e/a11y.spec.ts` si scrive e si lancia (`npx playwright test --project=e2e a11y`) prima di toccare i componenti; le violazioni, raggruppate per regola, sono l'elenco di lavoro. Un `color-contrast` che nasce dal valore di un token si corregge nel file del tema, e la coppia di colori che è sfuggita si aggiunge a `themes-contrast.test.ts`; ogni altra violazione si corregge nel componente. Nessuna regola si spegne.
- `e2e/a11y.spec.ts`, un ciclo su `THEME_IDS` e sui due modi. Tema e modo si scelgono sull'account dell'utente di prova (`page.request.patch("/api/settings/appearance", …)`, che scrive anche i cookie), e alla fine tornano `null`: coi soli cookie l'account li riscriverebbe all'apertura (08b1 § 4.3). `/login` e `/register`, senza sessione, prendono i cookie del contesto. Per ogni pagina dell'elenco dell'audit (08a1 § 4.1) nel tema di casa, per le tre pagine chiave negli altri: `new AxeBuilder({ page }).analyze()`, nessuna violazione `serious` o `critical`; la navigazione da tastiera delle azioni principali di ogni pagina (Tab fino al controllo, Invio, Esc chiude ciò che si apre e il fuoco torna); a 390 `scrollWidth − clientWidth === 0` su ogni pagina.
- `e2e/visual.spec.ts` fa lo stesso ciclo: ogni pagina nei due modi per il tema di casa, le tre pagine chiave nei due modi per gli altri (`<pagina>-<tema>-<modo>.png`).
- Il fuoco: una regola sola in `globals.css`, **fuori da ogni `@layer`** (dentro `@layer base` la batterebbero le utility): `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`. Tutti gli `outline-hidden` e `outline-none` si tolgono: `git grep -nE "outline-(none|hidden)" -- app components` vuoto.
- I cassetti e i pannelli (barra a 390, sessioni del consulente, campanella): il fuoco resta dentro mentre sono aperti.

### 4.4 Le due cerimonie

`lib/ceremony.ts` (puro; `today` è il giorno del browser, `YYYY-MM-DD`):

- `shareholderAnniversary(lotsOfOneTicker, today): { years: number } | null`: dal più vecchio dei lotti aperti (`closedAt` vuoto) **di un titolo solo**; non nullo dal giorno dell'anniversario al settimo dopo, con `years ≥ 1`.
- `firstUnseenDividend(received, seenKeys, today): ReceivedDividend | null`: fra i dividendi di quel titolo (22) guarda solo quelli con `status === "received"`, `isProposed === false` e `paymentDate ?? exDate` negli ultimi sette giorni; rende il più recente la cui chiave non è fra `seenKeys`. `receivedDividends` dà tutto lo storico e anche gli «in arrivo»: senza questi filtri il primo uso celebrerebbe cedole di anni fa.
- `ceremonyKey(kind, ticker, when)`: `sfa:ceremony:<tipo>:<titolo>:<anno o data di stacco>`.

`components/ceremony.tsx` (08b2) si estende coi tipi `dividend` e `anniversary` e con la prop `still`: il segno e il movimento sono gli stessi dell'analisi finita, cambia solo la frase accanto (`ceremonyDividend` «Dividend received» / «Dividendo incassato»; `ceremonyAnniversaryOne` «A shareholder for one year» / «Azionista da un anno»; `ceremonyAnniversaryMany` «A shareholder for {n} years» / «Azionista da {n} anni»). Chi la monta legge la chiave una volta per montaggio, in un effetto, tiene la risposta in un `ref` e poi scrive la chiave: in sviluppo React esegue gli effetti due volte, e senza il `ref` la seconda lettura troverebbe la chiave appena scritta e il segno nascerebbe fermo. Se c'era già, l'anniversario si mostra con `still` (`animation: none`) e il dividendo non si mostra. La montano `dividend-panel.tsx` (il dividendo, quando il pannello si apre), `portfolio-list.tsx` (l'anniversario, nella riga del titolo) e `stock/stock-header.tsx` (l'anniversario). Mai su un guadagno, mai su un prezzo.

### 4.5 `DESIGN.md` e la chiusura della tavolozza

- `DESIGN.md` rigenerato con la skill `impeccable` (il suo documentatore), **dal codice**: i token di ruolo e chi li riempie; i temi come sistema (registro, file, modi) e le regole che ogni tema rispetta; gli stati riservati; l'ossatura per pagina (assorbe `doc/evoluzioni/08-ossatura.md`); i posti dell'ornamento e i divieti; le cerimonie; i grafici; la stampa e l'email neutre; il movimento. La lista di controllo: ogni sezione di oggi (§ 1…§ 8) ha un'erede o una riga che dice perché non c'è più.
- `app/tailwind-v3-palette.css` e il suo `@import` (`globals.css:9`) si tolgono. **Prima**: `globals.css:75` passa a `var(--line)` e `:80` a `var(--ink-faint)`. La prova, tolto il file: vuoti sia il grep delle classi di tavolozza sia `git grep -nE "color-(slate|gray|zinc|sky|blue|indigo|violet|fuchsia|rose|red|amber|emerald|green)-[0-9]" -- app components lib`. `CLAUDE.md § Known Issues` perde la frase sulla tavolozza fissata; `AGENTS.md` gotcha 32 si riscrive.
- `__tests__/status-tokens.test.ts` (08b2) allarga la sua lettura a tutti i `.ts` e `.tsx` di `app`, `components`, `lib`, e cerca tre cose: le classi di tavolozza, i colori letterali (`#rrggbb`, `rgb(`, `rgba(`) e gli alias vecchi (`(text|bg|border)-(muted|card)`, `var(--card)`, `var(--muted)`, con la stessa espressione della 08b2 § 6). Per i colori letterali tre eccezioni, esplicite e commentate nel test: `lib/email-theme.ts` (i colori fissi dell'email), `app/icon.tsx`, `lib/themes/registry.ts` (i `chrome`). `lib/email.ts` e `app/manifest.ts` non lo sono: dalla 08b1 leggono i colori da `EMAIL_THEME` (§ 4.6) e dal registro (§ 4.3).
- **Ciò che la 08b1 ha lasciato per le pagine non portate se ne va**: `components/unported-dark.tsx` e i suoi usi (pagine e finestre), gli alias `--card` e `--muted` con le loro voci in `@theme inline` (`text-muted` e `bg-card` diventano `text-ink-muted` e `bg-surface`; `var(--card)` e `var(--muted)`, anche dentro una classe come `bg-[var(--card)]` di `hub-client.tsx:92`, diventano `var(--surface)` e `var(--ink-muted)`), i selettori per classe slate di `app/print.css`, compreso quello su `[class*="bg-slate-…"]` della 08b1 § 4.6 (`__tests__/print-css.test.ts` lo tiene).
- `__tests__/no-emoji-icons.test.ts` (08b2) allarga la sua lettura a tutto `components` e `app`.

## 5. Vincoli e trappole

- **Position-blind**: le pagine del consulente mostrano profilo, pesi e casi di vendita; il lavoro è di aspetto e nessun dato cambia strada.
- **Il modello dichiara, il codice verifica**: niente da dire qui.
- **`DESIGN.md` non si scrive a mano né a memoria** (CLAUDE.md § Hard invariants): lo produce la skill, e la sessione lo rilegge per intero contro il codice.
- **Non festeggia un guadagno** (D-277): le due cerimonie partono da un fatto (un incasso, un anniversario), con lo stesso segno qualunque sia l'andamento del titolo.
- **`localStorage` per «già visto»**: una chiave per cerimonia; su un altro dispositivo la cerimonia può ripetersi una volta. Dichiarato.
- **Togliere la tavolozza fissata** cambia la resa di una classe diretta rimasta: per questo si toglie dopo che i due grep di § 4.5 sono vuoti (le classi e le variabili `--color-*`), e la suite visuale lo conferma.
- **Dipendenze**: `@axe-core/playwright` in `devDependencies` e in `doc/guide/dipendenze.md`.
- **Niente marchi** (D-274).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/status-tokens.test.ts` | nessuna classe di tavolozza, nessun colore letterale (fuori dalle tre eccezioni) e nessun alias vecchio in tutto `app`, `components`, `lib` | una classe rimasta; un `#38bdf8` in un componente; un `text-muted` rimasto |
| Puro | `__tests__/print-css.test.ts` (08b1) | `print.css` non ha più selettori di classi di tavolozza: il caso della 08b1 sul prefisso dei selettori slate si sostituisce con questo; il blocco dei token resta | un `.text-slate-300` rimasto |
| Puro | `__tests__/no-emoji-icons.test.ts` | nessun carattere vietato (08b2 § 4.5) in tutto `components` e `app` | il ⚠ di `portfolio-list.tsx` |
| Componente | `__tests__/portfolio-history-chart.test.tsx` | il ruolo, la tabella, le animazioni ferme, nessun esadecimale nel file | la tabella messa dentro il `role="img"`; un `#38bdf8` rimasto |
| Puro | `__tests__/ceremony.test.ts` | l'anniversario dal giorno al settimo dopo, non prima e non l'ottavo; il primo anno e i successivi; il 29 febbraio; un lotto venduto non conta. Il dividendo: storico lungo al primo uso → nessuna cerimonia; `upcoming` e proposto → nessuna; due negli ultimi sette giorni → il più recente non visto; tutti visti → nessuna | togliere il limite dei sette giorni |
| Componente | `__tests__/portfolio-list-ceremony.test.tsx` | un incasso di ieri: aprendo il pannello «Dividendi» c'è `data-ceremony="dividend"`, col segno non fermo, e la chiave è scritta, anche dentro `<StrictMode>`; con la chiave già scritta non c'è. L'anniversario: con la chiave già scritta c'è, con `animation: none` | non scrivere la chiave; togliere il `ref` |
| e2e | `e2e/a11y.spec.ts` | § 4.3. In più, nello stesso ciclo dei temi, la cerimonia: `/portfolio` con l'orologio del browser fisso al 12 marzo 2026 (il lotto aperto più vecchio di `TICKERS.grounded` nel seed è del 10 marzo 2025): `[data-ceremony="anniversary"]` c'è; senza riduzione, alla prima apertura, il segno ha `animation-name` diverso da `none`; ricaricando la pagina il segno c'è ancora, con `animation-name: none`; in un contesto nuovo (chiave non scritta) con `reducedMotion: "reduce"` nessuna sua animazione è in corso | un pulsante senza nome accessibile; montare la cerimonia sempre con `still` |
| e2e | `e2e/visual.spec.ts`, `e2e/pages.spec.ts` | ogni pagina nei due modi alle due larghezze; `pages.spec.ts:882`, `:891`, `:892` si riscrivono col testo senza ⚠; il caso della 08b1 «`/watchlist` nel modo chiaro resta scura, e così la finestra di una posizione in `/portfolio`» si rovescia: pagina e finestra seguono il modo scelto | lasciare `UnportedDark` attorno a `/watchlist` |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | identico | — |

## 7. Il collaudo

- **A**: `ci:local` verde; il «prima» è ciò che la 08b2 ha lasciato.
- **Dopo**: ogni pagina di § 4.1 nei due modi, a 1280 e 390; le due cerimonie, ferme e in movimento; il resoconto dello strumento d'accessibilità per pagina, con quanti test ha eseguito `a11y.spec.ts` (zero è un difetto).
- **L'audit rifatto** su tutte le pagine (lo stesso comando della 08a1): `doc/evoluzioni/08-audit.md` guadagna la colonna «chiuso» accanto a ogni rilievo; un rilievo grave rimasto aperto ferma la sessione.
- **Impatto su chi usa l'app**: il resto dell'app cambia aspetto; due piccoli momenti nuovi (un dividendo, un anniversario).
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Niente.

## 9. Documentazione

- `DESIGN.md` (rigenerato). `AGENTS.md § Design System` (rimanda a `DESIGN.md`; gotcha 32), saldo zero. `doc/guide/shell.md`: l'accessibilità (lo strumento, la soglia, il fuoco); via le righe sugli alias vecchi e su `UnportedDark`. `doc/guide/dipendenze.md`. `doc/guide/portafoglio.md`: il grafico e le due cerimonie.
- `CLAUDE.md`: § Known Issues (via la tavolozza fissata); § Hard invariants (la riga del design resta); «Last Updated».
- Indice: riga C5.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Gli altri otto temi | 08c |
| La prova d'accessibilità su ogni tema e ogni pagina | 08c (tre pagine chiave per tema) |
| Via `doc/evoluzioni/08-audit.md` e `08-ossatura.md` | 25 (con la cartella) |

---

`/implementa doc/evoluzioni/08b3-pagine-monitor-consulente.md` · Fable 5.2 · medium · L · l'ultima parte del redesign: le pagine rimaste, una prova d'accessibilità su tutta l'app e il documento del design rigenerato dal codice.
