# 08b2 — Le pagine dell'analisi nell'aspetto nuovo

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08b, T-242). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 20 rilievi, 1 decisione.
> **Dipende da**: 08b1 unita (i token nel codice, il tema di casa, le prove dei temi), 13a unita (`majorOf` di `lib/fx.ts`), 21 unita (`formatQuotedPrice` nella legenda del righello). **La usano**: 08b3, 08c.

La cornice ha già il tema di casa; le pagine in cui l'owner decide (analizzare, leggere un'analisi, guardare un titolo) portano ancora le classi di prima sopra superfici nuove.

## 1. Il problema oggi

1. **Le classi di tavolozza delle pagine dell'analisi** (righe con almeno una, il 2026-12-26; cresceranno con le spec del blocco A e B): `analyses-list.tsx` 57, `deep-value-panel.tsx` 28, `report/valuation-ruler.tsx` 22, `report/analyst-blind-card.tsx` 19, `report/recap-table.tsx` 17, `report/valuation-checks-card.tsx` 15, `report/grounding-preview.tsx` 14, `dataset-section.tsx` 13, `analyst-panel.tsx` 12, `grounding-input.tsx` 12, `report/dividend-outlook.tsx` 12, `report/dataset-tables.tsx` 11, `report/report-shell.tsx` 10, `report/web-update-card.tsx` 8, `analysis-run-status.tsx` 7, `analysis-detail-chrome.tsx` 6, più i componenti minori di `components/report/`, `lib/report/verdict.ts` (6: `VERDICT_BADGE`, `VERDICT_TEXT`, :23-32) e tutto `components/stock/` (07b, 07b2, 20).
2. **Gli scenari hanno colori diversi per superficie** (08a1 § 1): la tabella di confronto usa il rosa per il ribassista (`valuation-ruler.tsx:237-239`), l'elenco il rosso (`analyses-list.tsx:186-188`), le tre schede del valore nessuno (`fair-value-cards.tsx:46`).
3. **Il righello non ha un ruolo per chi non vede**: nessun `role`, nessun testo alternativo (`valuation-ruler.tsx:113-193`); le tacche delle lenti sono fucsia e indaco cablati (:24-28).
4. **Le emoji fanno da icona** nei componenti del report (📋, 🌐 in `source-chip.tsx`; ⚠, 📅 altrove): D-53 le vuole SVG.
5. **I grafici della pagina del titolo** (07b2) usano `--chart-1` a tre opacità come ripiego dichiarato: la tavolozza vera è di questa serie di spec.
6. **La stampa del report** ha varianti `print:` scritte classe per classe (`report-shell.tsx:124-131`, `reliability-badge.tsx:22-33`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| A1 | `/analyze`, `/analyses`, `/analyses/[id]`, `/stocks/[ticker]` e ogni loro componente seguono l'ossatura (08a1) e usano solo token | `__tests__/status-tokens.test.ts` sui file di § 4.1: nessuna classe di tavolozza, nessun bianco o nero scritto a mano, nessun alias vecchio, nessun `text-accent` su un testo, nessun fondo pieno `bg-danger`, nessun raggio fuori dai tre del contratto (`rounded-full` resta per punti, tracce e pillole) |
| A2 | Verdetto, affidabilità, «superata», «non so valutarla», ribassista/base/rialzista hanno lo stesso colore di ruolo su ogni superficie, e sempre testo e forma oltre al colore | `__tests__/status-tokens.test.ts`; `__tests__/status-surfaces.test.tsx`; `__tests__/verdict-badge.test.tsx` |
| A3 | Il righello si legge anche senza vederlo: un ruolo e una frase che dice prezzo, prezzo d'acquisto, valore stimato e zona | `__tests__/valuation-ruler.test.tsx` |
| A4 | I grafici usano i token dei grafici del tema (categorie, sequenze, positivo, negativo, eventi) | `git grep --untracked -nE "chart-[1-4]([^0-9]\|$)" -- app components lib` vuoto; visual |
| A5 | Nessuna emoji dell'elenco di § 4.5 fa da icona nei componenti di § 4.1; i prompt e l'email non cambiano | `__tests__/no-emoji-icons.test.ts` (i file di § 4.1); il golden identico |
| A6 | Le pagine si leggono in chiaro e in scuro, a 1280 e 390, e in stampa con la stessa struttura, gli stessi testi e gli stessi numeri; differenze attese, e nessun'altra: il verdetto (con la sua icona accanto), i nomi degli scenari e i bordi delle tre schede del valore nei colori di stampa dei token, testi, bordi e contorni che avevano una tinta (viola, azzurro, verde, ambra, rosso) o un grigio scritto a mano nel valore di stampa del token che li sostituisce, il chip di una fonte non verificata nel colore d'avviso, l'avviso «superata» nel colore d'avviso (la 19a lo stampava in bianco e nero), le icone al posto delle emoji | visual (le pagine dell'analisi nei due modi; le due di stampa) |
| A7 | Alla fine vera di una corsa la cerimonia compare, uguale per ogni esito; su un'analisi già finita, riaperta con `?resume=`, non c'è; su una corsa tagliata, riaperta e finita da lì con «Riprova», c'è, anche quando la fine l'ha scritta un'altra scheda (409) | `__tests__/deep-value-panel.test.tsx` (la corsa finta fino a `done`; `resumeId` di una riga finita; `resumeId` di una riga tagliata, dopo «Riprova» e dopo un 409). Che si fermi con «riduci animazioni» lo dà la regola globale della 08b1 (§ 4.3), provata in e2e dalla 08b3 |

## 3. Decisioni

- **Dell'owner**: D-275, D-277 (celebra un'analisi finita, mai un prezzo), D-278, D-279, D-53, D-55, D-56 (i vecchi nomi dei token dei grafici si migrano e si tolgono; la mappa è quella della 08a1, T-275), D-158 e D-295 (la sessione gira su Fable 5.2 a `high`), D-160, D-166 (rialzista e ribassista distinguibili per un deuterànope: la soglia da battere è ΔE 7,4; la misura si aggiunge a `themes-state.test.ts`, § 6).
- **Adottate, ribaltabili**: T-242 (la seconda delle tre parti), T-30 (lo stato finito si guarda sul dettaglio salvato; gli stati vivi del pannello coi test di componente).
- **Adottate qui, ribaltabili** (T-278):
  - **I colori di ruolo passano da un modulo solo**: `lib/report/status-style.ts` dà le classi di verdetto, zone del righello, scenario, lenti, affidabilità, «superata», «non so valutarla»; nessun componente ne scrive di sue.
  - **Le tacche delle lenti** usano `--lens-skeptic`, `--lens-optimist`, `--lens-quality`.
  - **La cerimonia dell'analisi finita** è quella del foglio del tema (08a2), montata una volta, nel pannello dal vivo, quando l'ultima fase arriva: mai su un'analisi già finita e riaperta, mai legata al verdetto. Il segno che si muove è un sigillo di `components/icons.tsx`, lo stesso in ogni tema; dal tema vengono il movimento (`--ceremony`) e il colore (`--accent`).
  - **Spariscono solo le varianti `print:` che portano una tinta** (`print:text-<tinta>`, `print:border-<tinta>`, `print:bg-white`): in stampa i token sono già neutri (08b1). I selettori per classe slate di `print.css` restano fino alla 08b3. Restano `print:hidden`, quelle d'impaginazione, `print:border`, `print:border-0`, `print:bg-transparent` e `print:shadow-none`, che nessun token sostituisce. Dove il bordo esiste solo in stampa (il badge del verdetto, le pillole di `method-badges.tsx`) accanto a `print:border` si mette `border-line-strong`: a schermo non si vede, perché non c'è spessore, e in stampa prende il valore del token; senza, il bordo ricadrebbe sul grigio di default di `globals.css:75`.
  - **L'affidabilità e «non so valutarla» sono a contorno neutro**, uguali per ogni livello: non prendono mai un colore di stato.
  - **Il contratto non tiene token senza un uso** (2026-12-26): i pulsanti pieni sono tutti `bg-accent text-ink-on-accent`, anche quelli che lanciano l'AI, e un pulsante che cancella non è mai pieno: contorno e fondo tenue rossi, un po' più carico al passaggio del mouse (§ 4.1). Il solo colore di testo su un fondo pieno è `--ink-on-accent`.
  - **La frase del righello scrive il prezzo e le stime nello stesso modo** (2026-12-26): la cifra nella lingua della pagina, poi il codice della valuta. La legenda visibile resta com'è (§ 4.3). È un'eccezione alla regola della 21 § 4.5 (`formatQuotedPrice` per ogni prezzo scritto con la sua valuta): lì un euro prende il simbolo, qui il codice, come le stime accanto.
  - **Le fotografie «prima» si rifanno a inizio sessione, coi nomi nuovi** (2026-12-26): così la suite confronta da sola ogni pagina con se stessa nello stesso modo (§ 6, § 7).
  - **Nel menu della lingua del report le bandiere si tolgono**: dentro un `<option>` un'icona SVG non si può mettere.
  - **I segni tipografici restano testo** (l'elenco è in § 4.5), e resta com'è l'avvertenza in fondo al report (`reportDisclaimer` nel dizionario): è una frase, non un'icona.

## 4. La soluzione

### 4.1 I file

Pagine: `app/analyze`, `app/analyses`, `app/analyses/[id]`, `app/stocks/[ticker]`. Componenti: `analyze-client`, `dataset-section`, `grounding-input`, `deep-value-panel`, `analyst-panel`, `analyses-list`, `analysis-detail-body`, `analysis-detail-chrome`, `analysis-run-status`, `price-summary`, `earnings-badge`, `open-position-banner`, `download-pdf-button`, tutto `components/report/` e tutto `components/stock/`, e i due file che nascono qui, `components/icons.tsx` (§ 4.5) e `components/ceremony.tsx` (§ 4.6). `components/watchlist-client.tsx`, `components/portfolio-list.tsx` e `components/hub-client.tsx` si toccano solo per `VERDICT_STYLE` e `<VerdictBadge>` (§ 4.2), la prima anche per la prop del righello (§ 4.3): il resto è della 08b3, e le prove che leggono «i file di § 4.1» non leggono questi tre. Per ciascuno degli altri: la struttura dell'ossatura (gerarchia, griglia alle due larghezze), le classi di tavolozza sostituite coi token di ruolo (`text-white` su un pulsante d'accento diventa `text-ink-on-accent`), le tinte coi modificatori (`bg-success/15`), raggi e ombre dai token (sotto); `text-muted` e `bg-card` diventano `text-ink-muted` e `bg-surface`, e così `var(--card)` e `var(--muted)` scritti dentro una classe o uno stile (`report/dividend-chart.tsx:122-123`) diventano `var(--surface)` e `var(--ink-muted)`. Il contenitore `UnportedDark` (08b1 § 4.5) si toglie da queste quattro pagine e dalla finestra di `grounding-input.tsx`: da qui seguono il modo scelto.

Le tinte senza un ruolo di stato:

- azzurro → `--accent` (testo e collegamenti `text-accent-ink`);
- viola → `--ai-accent` per testi, bordi, fondi tenui e segni d'attesa di ciò che l'AI fa o ha scritto; la riga base del riepilogo segue § 4.2;
- il bordo del fuoco → `--accent`;
- i pulsanti pieni, anche quelli che lanciano l'AI, sono `bg-accent text-ink-on-accent`: `--ai-accent` non fa mai da fondo pieno sotto un testo (il suo contrasto come testo, ≥ 4,5 sulle tre superfici, lo prova già `themes-contrast.test.ts` della 08b1);
- un pulsante che cancella (`analyses-list.tsx:203`, `:604`; `analysis-run-status.tsx:116`; `grounding-input.tsx:479`) è `border border-danger bg-danger/15 text-danger transition hover:bg-danger/25` (08a1 § 4.3; lo stesso della 08b3 § 4.5), al posto del bordo, del testo e dell'`hover:` di oggi, mai un fondo pieno `bg-danger`;
- il velo dietro una finestra o un cassetto → `bg-scrim`, senza modificatore e senza eccezioni: oggi nei file di questa spec non ce n'è nessuno, e un `bg-black/60` portato qui dalle spec dei blocchi A e B lo diventa; quelli dei componenti fuori da questa sezione li porta la 08b3;
- `text-white` e `text-slate-950` su un fondo pieno → `text-ink-on-accent`, e `border-white` della rotella d'attesa dentro un pulsante pieno (`deep-value-panel.tsx:312`) → `border-ink-on-accent`.

**L'accento su un testo.** `text-accent` su una parola diventa `text-accent-ink` (ticker, collegamenti); il prezzo di `price-summary.tsx` diventa `text-ink`. `text-accent` resta solo sul sigillo di `components/ceremony.tsx` (§ 4.6).

**I raggi.** Schede e pannelli usano il raggio `--radius-lg`, pulsanti e campi `--radius-md`, etichette `--radius-sm`: non restano `rounded-xl`, `rounded-2xl` né raggi scritti a mano (`rounded-[…]`). `rounded-full` resta dov'è: punti, tracce, rotelle, pillole.

**Gli ornamenti**, nei posti che `08-ossatura.md` indica per queste pagine e in nessun altro: i separatori di sezione prendono la utility `.ornament-rule` (08b1 § 4.2); l'area che l'ossatura riserva all'ornamento in un'intestazione diversa da `page-header.tsx` prende la classe `.ornament-header`, come quella; `.ornament-page` sta già sul `body` (08b1 § 4.2).

### 4.2 Lo stile degli stati (`lib/report/status-style.ts`, puro)

```ts
export const VERDICT_STYLE: Record<Verdict, { badge: string; text: string; icon: "check" | "eye" | "arrow-up" }> = {
  buy: { badge: "bg-verdict-buy/15 text-verdict-buy", text: "text-verdict-buy", icon: "check" },
  watch: { badge: "bg-verdict-watch/15 text-verdict-watch", text: "text-verdict-watch", icon: "eye" },
  over: { badge: "bg-verdict-over/15 text-verdict-over", text: "text-verdict-over", icon: "arrow-up" },
};
/** The ruler's zones; past the estimated value the bare track shows. */
export const ZONE_STYLE: { buy: string; watch: string } = { buy: "bg-verdict-buy/25", watch: "bg-verdict-watch/20" };
/** An outline, the same for the three levels: how far a verdict is trusted is never a verdict's colour. */
export const RELIABILITY_STYLE = "border border-line-strong text-ink-muted";
/** `dash` is the chart line's strokeDasharray: bull and bear are never told apart by colour alone. */
export const SCENARIO_STYLE: Record<"bear" | "base" | "bull", { text: string; border: string; dash: string }> = {
  bear: { text: "text-scenario-bear", border: "border-scenario-bear", dash: "14 4 2 4" },
  base: { text: "text-scenario-base", border: "border-scenario-base", dash: "8 4" },
  bull: { text: "text-scenario-bull", border: "border-scenario-bull", dash: "2 4" },
};
export const LENS_STYLE: Record<AnalystAngle, { tick: string }> = {
  skeptic: { tick: "bg-lens-skeptic" },
  optimist: { tick: "bg-lens-optimist" },
  quality: { tick: "bg-lens-quality" },
};
export const NOTICE_STYLE: { stale: string; unvaluable: string; warning: string } = {
  stale: "bg-warning/15 text-warning",
  unvaluable: RELIABILITY_STYLE,
  warning: "bg-warning/15 text-warning",
};
```

I tratteggi sono quelli di oggi (`dividend-chart.tsx:36-40`), che ora li legge da qui. `reliability-badge.tsx` prende `RELIABILITY_STYLE`; `unvaluable-badge.tsx` (11) e `stale-notice.tsx` (19a) prendono `NOTICE_STYLE`.

`VERDICT_BADGE` e `VERDICT_TEXT` (`lib/report/verdict.ts:23-32`) spariscono: i loro lettori (`analyses-list.tsx:435`, `:500`; `watchlist-client.tsx:284`, `:352`; `portfolio-list.tsx:161`; `hub-client.tsx:200`; `report-shell.tsx:127`; `stock/stock-header.tsx`, 07b) leggono `VERDICT_STYLE` (quelli di monitor restano coi loro altri colori fino alla 08b3, ma il verdetto è già giusto). L'elenco vero è `git grep --untracked -nE "VERDICT_(BADGE|TEXT)"`, che alla fine è vuoto fuori da `doc/evoluzioni/`: ci sono anche due commenti, in `lib/email.ts:25` e in `__tests__/email-digest-currency.test.ts:156`, che nominano `VERDICT_STYLE`.

Il badge del verdetto è un componente solo, `components/report/verdict-badge.tsx`, `<VerdictBadge verdict={…}>{testo}</VerdictBadge>`: l'icona di `components/icons.tsx` secondo `VERDICT_STYLE[verdict].icon` (16 px, `aria-hidden`), poi il testo di oggi, distanza compresa; tiene `print:border` (con `border-line-strong`, § 3) e `print:bg-transparent`. Lo usano i sei badge: `analyses-list.tsx:435`, `watchlist-client.tsx:284`, `portfolio-list.tsx:161`, `hub-client.tsx:200`, `report-shell.tsx:127` e `stock/stock-header.tsx` (07b). La riga estesa (`analyses-list.tsx:500`, `watchlist-client.tsx:352`) usa la sola classe `text`, senza icona: lì il verdetto è già una parola.

Le tre schede del valore (`fair-value-cards.tsx`) prendono il bordo dello scenario, `SCENARIO_STYLE[s].border`, e il nome resta neutro. Altrove `SCENARIO_STYLE[s].text` colora il nome dello scenario, e solo il nome (la cifra resta in `text-ink` o `text-ink-muted`), dovunque compare in § 4.1: la tabella di confronto, l'elenco (`analyses-list.tsx:186-188`), `recap-table.tsx` (la riga base perde il viola e tiene l'anello, in `ring-line-strong`), `analyst-blind-card.tsx`, `dividend-path-table.tsx`, le pillole di `dividend-outlook.tsx`, `stock/assumptions-check.tsx`.

### 4.3 Il righello (`components/report/valuation-ruler.tsx`)

`role="img"` e `aria-label` stanno su un contenitore nuovo che avvolge **la sola traccia e lo strato delle tacche** (:147-174), e sulla radice della variante `compact` (:116). Gli estremi e la legenda coi valori restano fuori, leggibili: ARIA rende muti tutti i figli di un `role="img"` (lo dice già `dividend-chart.tsx:7-9`).

La frase viene da una funzione pura esportata dallo stesso file:

```ts
export function rulerDescription(
  v: { price?: number; buyTarget: number; intrinsic: number; verdict: Verdict | null; currency?: string },
  t: (key: keyof Translations) => string,
  locale: string
): string;
```

«Prezzo 8,40; prezzo d'acquisto 9,10; valore stimato 12,1; il prezzo è in zona d'acquisto.»: il prezzo con `priceDigits`, le due stime con `estimateText`, tutti nella `locale` passata; `currency`, se c'è, è il codice dopo ogni cifra, con lo spazio unificatore, come fa già `estimateText` («8,40 EUR»). Il prezzo si scrive con `Intl.NumberFormat(locale, priceDigits(price))`, non con `formatPrice` dello stesso file, che dalla 21 passa da `formatQuotedPrice` (simbolo per una valuta maggiore, codice per un'unità minore), segue la lingua del browser e resta alla legenda, che non cambia. Per un'unità minore (`majorOf(currency).perMajor !== 1`, `lib/fx.ts`) `minimumFractionDigits` è 0 anche nella frase: legenda e frase dicono tutte e due «350 GBp». Senza `price` la frase non dice il prezzo; con `verdict` nullo non dice la zona. Chiavi nuove (EN / IT):

- `rulerAriaPrice` «price {value}» / «prezzo {value}»;
- `rulerAriaBuy` «buy price {value}» / «prezzo d'acquisto {value}»;
- `rulerAriaValue` «estimated value {value}» / «valore stimato {value}»;
- `rulerAriaZoneBuy` «the price is in the buy zone» / «il prezzo è in zona d'acquisto»;
- `rulerAriaZoneWatch` «the price is between the buy price and the estimated value» / «il prezzo è fra il prezzo d'acquisto e il valore stimato»;
- `rulerAriaZoneOver` «the price is above the estimated value» / «il prezzo è sopra il valore stimato».

`{value}` è la cifra già formattata, con la valuta se c'è. I pezzi presenti si uniscono con «; », la prima lettera della frase diventa maiuscola, un punto la chiude.

`ValuationRuler` guadagna la prop **obbligatoria** `verdict: Verdict | null`, dalla stessa lettura che ha dato le zone (C-28); `buyTarget` e `intrinsic` della frase sono `buyTargetEdge` e `fvEdge`. I chiamanti che la passano: `components/report/valuation-section.tsx` (07b, `read.verdict`), la traccia compatta di `analyses-list.tsx` e quella di `watchlist-client.tsx`. Le zone da `ZONE_STYLE`, le tacche da `LENS_STYLE`: `markers.analysts[].key` di `ValuationRuler` diventa `AnalystAngle` (chi lo chiama passa già l'angolo di `presentAnalysts`), e `ANALYST_TICK_BG` col suo ripiego `bg-slate-400` sparisce; il punto del prezzo `bg-ink` con bordo `--surface`.

### 4.4 I grafici

Un grafico, i suoi token (non più un colore a tre opacità); griglia e assi `--chart-grid` e `--chart-axis` ovunque:

| Grafico | Token |
|---|---|
| Dividendi (`report/dividend-chart.tsx`) | storico `--chart-neutral` (T-275); scenari `--scenario-*`, col tratteggio di `SCENARIO_STYLE` che resta diverso per scenario (D-166) |
| Fondamentali (`stock/fundamentals-charts.tsx`) | barre `--chart-cat-1..3` e linee `--chart-cat-4..6`, nell'ordine della tabella dei grafici (07b2 § 4.1), ciascuna col tratto che ha dalla 07b2 § 3 (continua, `8 4`, `2 4`, `14 4 2 4`, fisso per posizione); l'obiettivo di capitale `--chart-axis`, col suo tratto `14 4 2 4`; una stima ha il colore della sua serie e il segno della 07b2 (contorno tratteggiato sulle barre, cerchio vuoto sulle linee) |
| Utile per azione (`stock/per-share-section.tsx`) | barre `--chart-cat-1` |
| Multipli (`stock/multiples-chart.tsx`) | linea `--chart-cat-1`, banda fra p25 e p75 `--chart-grid`, mediana `--chart-axis` tratteggiata, il marcatore di oggi `--ink` |
| Storico del prezzo (`stock/price-history-chart.tsx`) | linea `--chart-cat-1`, segno dell'analisi `--chart-event-analysis` |
| Storia delle stime (`stock/estimates-history-chart.tsx`) | valore base `--scenario-base` (punto), prezzo di allora `--chart-cat-1` (linea: lo stesso colore del prezzo nello storico), intervallo delle lenti `--chart-axis` (tratto verticale) |

I nomi `--chart-1..4`, che la 08b1 ha lasciato come alias, si tolgono da `globals.css` con le loro righe `--color-chart-1..4` in `@theme inline` (D-56).

### 4.5 Le icone

`components/icons.tsx`: le icone SVG in linea (`aria-hidden`, `currentColor`, 16 e 20 px) che servono a queste pagine: fonte incollata, fonte web, avviso, calendario, aggiorna, spunta (serve solo a `VERDICT_STYLE`), occhio, freccia, sigillo (§ 4.6; il disegno è quello di `.impeccable/mocks/_base/cerimonia.html`, dalla 08a2), più quelle della cornice, che la 08b1 ha scritto nei suoi file e che si spostano qui.

- **Vietati** nei componenti: i caratteri di `[\u{1F000}-\u{1FAFF}\u{2600}-\u{26FF}]` (fra cui 📋 🌐 📅 🔄 👁 💰 ⚠ e le bandiere). Quelli dei componenti di § 4.1 passano alle icone; il testo accanto resta uguale, senza l'emoji.
- **Ammessi**, perché segni tipografici, e restano testo: ✓ ✗ ✕ ○ ● ▾ ▶ ▲ ▼ ✎ e le frecce → ← ↗ ↻: ogni carattere fuori dall'intervallo vietato resta testo. L'icona «aggiorna» sostituisce solo 🔄 (`earnings-badge.tsx`). I ✓ e i ✗ dei controlli non si toccano, e non si toccano le asserzioni che li leggono.
- **Il menu della lingua del report** (`deep-value-panel.tsx:83-92`, dentro `<option>`): le bandiere si tolgono e resta il nome della lingua.

I builder dei prompt (`lib/ai/**`), `lib/grounding/prompt-format.ts` e `lib/email.ts` non si toccano; di `lib/email.ts` cambia il solo commento che nomina `VERDICT_BADGE` (§ 4.2).

### 4.6 La cerimonia (`components/ceremony.tsx`)

`<Ceremony kind="analysis" />`: il sigillo di `components/icons.tsx` (`aria-hidden`, `text-accent`) con `style={{ animation: "var(--ceremony)" }}`, e accanto la frase del dizionario `ceremonyAnalysis` («Analysis finished» / «Analisi finita»); il contenitore ha `data-ceremony="analysis"` ed è `print:hidden`: il PDF di un report non porta la cerimonia. Lo stato fermo è il sigillo senza animazione: è lo stesso dell'ultimo fotogramma dei `@keyframes`, che stanno nel file del tema (08b1), così con «riduci animazioni» si vede il segno compiuto. Il componente non sa niente del tema né dell'esito.

La monta `deep-value-panel.tsx` in un punto solo, subito prima del blocco di `<ReportShell>` e fuori dalla sua condizione sulla terna, quando `view === "done" && !fromResume` (:173-174): così c'è anche su «non so valutarla» e quando la terna manca. La 08b3 aggiunge gli altri due momenti allo stesso componente.

## 5. Vincoli e trappole

- **Position-blind** e **il modello dichiara, il codice verifica**: nessun prompt, nessun controllo, nessuna lettura cambia. Il golden deve restare identico: un'istantanea che si muove vuol dire che una sostituzione ha toccato un testo di prompt.
- **La lettura unica** (`AGENTS.md:322`): il lavoro è di aspetto; nessun componente comincia a calcolare un verdetto per colorarsi.
- **Un numero non sta mai sopra un ornamento** (D-279): i posti dell'ornamento sono quelli dell'ossatura.
- **Non festeggia un prezzo** (D-277): la cerimonia parte dalla fine della corsa, uguale per «compra», «osserva», «sopra il valore» e «non so valutarla».
- **Le fotografie della suite visuale cambiano tutte** per queste pagine; in quelle di monitor cambiano solo i componenti condivisi (verdetto, affidabilità, «superata», «non so valutarla», badge dei risultati, righello, tabella di confronto, riga delle lenti): ogni altra differenza è un difetto.
- **`.card` taglia i figli posizionati**: tooltip e menu si guardano a 390.
- **Stampa**: una scheda fuori da `<ReportShell>` stampa bene solo dentro `.print-report` (gotcha 27).

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/status-tokens.test.ts` | ogni stile di verdetto, zona e scenario, e `stale` e `warning` di `NOTICE_STYLE`, cita solo token riservati; `RELIABILITY_STYLE` e `unvaluable` solo `line-strong` e `ink-muted`; `LENS_STYLE` solo `--lens-*`; nei file di § 4.1, tranne `watchlist-client.tsx`, `portfolio-list.tsx` e `hub-client.tsx` (il test legge i file): nessuno nomina `UnportedDark`; nessuna classe `(text\|bg\|border)-(verdict\|scenario\|lens)-` scritta a mano (vengono solo da `status-style.ts`); nessuna classe di tavolozza, cioè `-(slate\|gray\|zinc\|neutral\|stone\|sky\|blue\|cyan\|teal\|indigo\|violet\|purple\|fuchsia\|pink\|rose\|red\|orange\|amber\|yellow\|lime\|emerald\|green)-[0-9]` oppure `(text\|bg\|border\|ring\|fill\|stroke)-(black\|white)`, con o senza opacità, senza eccezioni (il velo dietro cassetti e finestre è `bg-scrim`; quello dei componenti fuori da § 4.1 lo porta la 08b3); nessun raggio fuori dal contratto (`rounded(-[a-z]{1,2})?-([0-9]?xl\|\[)`); nessun `ink-on-` seguito da altro che `accent` (la classe non esiste, e il testo prenderebbe in silenzio il colore del genitore); nessun `bg-danger` pieno (non seguito da `/`, da una lettera o da un trattino); né `text-accent` non seguito da una lettera o un trattino (sola eccezione il sigillo di `components/ceremony.tsx`); né un alias vecchio (`(text\|bg\|border)-(muted\|card)` non seguito da una lettera o un trattino, `var(--card)`, `var(--muted)`): un alias tolto non dà errore, il testo prende in silenzio il colore del genitore | un `text-emerald-300` rimasto; un `text-white` rimasto; un `bg-black/60` dietro una finestra; un `rounded-xl` rimasto su una scheda; un `text-ink-on-ai-accent` sul pulsante che lancia l'analisi in `deep-value-panel.tsx`; un `bg-danger text-ink-on-accent` sul pulsante che cancella di `analyses-list.tsx`; un `text-accent` su una parola; un `text-muted` rimasto; un `text-scenario-bear` scritto in un componente; `UnportedDark` lasciato in `app/analyses/page.tsx` |
| Puro | `__tests__/themes-state.test.ts` (08b1), un caso in più | la terna `--scenario-*` a coppie, vista da un deuterànope (matrice di Machado 2009, severità 1, su RGB lineare; distanza OKLab per 100), sopra 7,4 in ogni tema e modo e coi valori di `print.css` (D-166). Un tema che non passa cambia la chiarezza dei suoi stati, non la soglia | rialzista `#22c55e` e ribassista `#ef4444`, i colori di prima: danno 7,36 (il 7,4 di D-166) |
| Componente | `__tests__/status-surfaces.test.tsx` | sui tre scenari le schede del valore portano `SCENARIO_STYLE[s].border`; la tabella di confronto, l'elenco e le altre superfici elencate in § 4.2 portano `SCENARIO_STYLE[s].text` sul nome e non sulla cifra; il badge del verdetto di `report-shell` e di `analyses-list` porta `VERDICT_STYLE[v].badge` nei tre verdetti; `<StaleNotice>` (forma piena e `compact`) porta `NOTICE_STYLE.stale` e `<UnvaluableBadge>` porta `NOTICE_STYLE.unvaluable` | `text-danger` al posto di `SCENARIO_STYLE.bear.text`; `bg-danger/15 text-danger` scritto in `stale-notice.tsx`; `text-warning` in `unvaluable-badge.tsx` |
| Componente | `__tests__/verdict-badge.test.tsx` | ogni verdetto ha la sua icona `aria-hidden` e il suo testo | togliere l'icona di `over` |
| Componente | `__tests__/valuation-ruler.test.tsx` | il ruolo e la frase nei tre verdetti, con `verdict` nullo e senza prezzo, nelle due lingue; con `currency` «8,40 EUR» in italiano e «8.40 EUR» in inglese, con `currency` `GBp` e prezzo 350 «350 GBp», e senza `currency` la sola cifra; estremi e legenda fuori dal `role="img"`; i valori del righello identici a prima | `role="img"` sulla radice; la frase scritta con `formatPrice`; `priceDigits` senza il minimo a 0 su `GBp` («350,00 GBp») |
| Componente | `__tests__/deep-value-panel.test.tsx` | con la corsa finta fino a `done` (`mockWholeRun`) la cerimonia c'è, uguale per ogni esito; con `resumeId` di una riga finita non c'è; con `resumeId` di una riga tagliata, dopo «Riprova» fino a `done`, c'è; con «Riprova» che riceve 409 su una riga già finita da un'altra scheda, c'è | togliere `!fromResume`; montarla da `onDone` (12b), che sul 409 non parte |
| Componente | `__tests__/margin-reliability-card.test.tsx` (:163) | il badge dell'affidabilità non porta colori di stato: il divieto diventa `/emerald\|amber\|rose\|red\|sky\|verdict\|success\|warning\|danger/` | l'affidabilità bassa in rosso |
| Componente | i test esistenti di `analyses-list`, `deep-value-panel`, `analyst-panel`, `report/*`, `stock/*` | passano senza cambiare un'asserzione sui dati; cambiano solo le righe con un'emoji vietata o con una classe che questa spec rinomina, elencate sotto | — |
| Puro | `__tests__/no-emoji-icons.test.ts` | nessun carattere vietato di § 4.5 nei file di § 4.1 (la 08b3 lo allarga a tutti i componenti e a `app`) | un ⚠ rimasto in un badge |
| Golden | `__tests__/deep-value-prompts-golden.test.ts` | identico | — |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts`, `e2e/theme.boot.spec.ts` | le pagine dell'analisi nei due modi alle due larghezze; la stampa | — |

Le asserzioni che oggi contengono un'emoji vietata si riscrivono col testo senza emoji, più l'icona `aria-hidden`: `__tests__/source-chip.test.tsx:23-30`, `source-legend.test.tsx:29-63`, `dataset-tables.test.tsx:110`, `:113`, `dividend-outlook.test.tsx:162`; `e2e/pages.spec.ts:218`, `:249`, `:389`, `:503`, `:507`, `:558`, `:571`. Quelle con ✓ e ✗ restano com'erano.

Cambia anche `__tests__/valuation-checks-card.test.tsx:226` (`text-muted` → `text-ink-muted`), e ogni asserzione uguale portata dalle spec dei blocchi A e B (`git grep -nE "text-muted|bg-card" -- __tests__ e2e`). Quelle su `text-danger` e `text-warning` restano: i due token tengono il nome.

In `e2e/visual.spec.ts` i due modi delle pagine dell'analisi si ottengono con `test.use({ colorScheme: "light" })` e `test.use({ colorScheme: "dark" })`: l'utente di prova non ha scelto, quindi è nel modo «sistema», che segue il browser (08b1 § 4.3). Non coi cookie: `ThemeSync` li riscriverebbe dall'account all'apertura. Ogni prova controlla prima `data-mode` su `<html>`. Le fotografie delle pagine dell'analisi si chiamano `<pagina>-<modo>.png` (la 08b3 vi aggiunge il tema). Le due di stampa tengono il nome di oggi (`analysis-grounded-print.png`, `analysis-panel-print.png`) e si fanno una volta sola, dal modo scuro: la stampa non cambia col modo, e da lì un fondo scuro rimasto si vede. Questo ciclo si scrive **prima** di toccare un componente: le immagini di partenza (§ 7) hanno già i nomi nuovi.

## 7. Il collaudo

- **A**: `ci:local` verde; le fotografie **prima** si fanno a inizio sessione sul codice della 08b1 (cornice nuova, pagine vecchie): scritto il ciclo dei due modi (§ 6), `npm run e2e:visual:update`, e una copia nello scratchpad; un'immagine di base vale solo nel giorno UTC in cui è nata. Nel «prima» le pagine sono scure in tutti e due i modi (`UnportedDark`): atteso.
- **Dopo**: ogni pagina di § 4.1 in chiaro e in scuro, a 1280 e 390; la stampa di due analisi (cambia solo ciò che dice A6); un'analisi riaperta con `?resume=`, senza cerimonia; il pannello a corsa finita, con la cerimonia, da una corsa finta sul server isolato, con le chiavi AI vuote (`WORKFLOW.md` § 3): la casella `deepValueWithLenses` (12b) si spegne prima del clic, o a fine corsa partono le tre lenti; `page.route` su `/api/ai/deep-value` (le quattro fasi) e sulla lettura finale di `/api/analyses/<id>`, e ogni altra richiesta a `/api/ai/deep-value/**` si blocca; nessuna spesa.
- **L'audit rifatto** (`impeccable audit`) sulle pagine di questa spec: i rilievi gravi (P0 e P1) dell'audit della 08a1 su queste pagine devono essere chiusi, uno per uno, nella pagina del collaudo.
- **Impatto su chi usa l'app**: le pagine dell'analisi cambiano aspetto; nessun numero, verdetto o testo cambia.
- **Passo dell'elenco chiuso dell'obbligo 4**: nessuno.

## 8. Messa in esercizio

Niente.

## 9. Documentazione

- `AGENTS.md § Design System`: lo stile degli stati da `status-style.ts`; le icone; § Recharts: i token dei grafici; saldo zero. `doc/guide/analisi-salvate.md`: il righello accessibile. `CLAUDE.md`: «Last Updated». `Draft Release Temp.md`: si aggiorna la voce della 08b1.
- `AGENTS.md § Directory Structure`: `verdict.ts` senza le mappe (`VERDICT_STYLE` al loro posto), più `status-style.ts`, `icons.tsx`, `ceremony.tsx` e `verdict-badge.tsx`; saldo zero.
- `doc/guide/valutazione.md` § 2.7 (:139, :141): `lib/report/status-style.ts` al posto di `VERDICT_BADGE` e `VERDICT_TEXT`, le zone dette per token, la prop `verdict` del righello e `rulerDescription`; saldo zero.
- `doc/guide/dataset.md:109`: il grafico dei dividendi su `--chart-neutral` e `--scenario-*`, coi tratteggi da `SCENARIO_STYLE`, e via la frase sulla tavolozza provvisoria; saldo zero.
- Indice: C-46 guadagna `status-style.ts` (anche `ZONE_STYLE`), `components/report/verdict-badge.tsx` e `components/ceremony.tsx`; riga C4.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Portafoglio, watchlist, home, consulente; il grafico del portafoglio | 08b3 |
| L'accessibilità provata con uno strumento su ogni pagina; `DESIGN.md` | 08b3 |
| Le cerimonie del dividendo e dell'anniversario | 08b3 |
| Gli altri temi | 08c |

---

`/implementa doc/evoluzioni/08b2-pagine-analisi.md` · Fable 5.2 · high (D-158, D-295) · L · un lavoro di gusto su una quarantina di componenti: portare le pagine dell'analisi all'ossatura e ai token senza muovere un dato.
