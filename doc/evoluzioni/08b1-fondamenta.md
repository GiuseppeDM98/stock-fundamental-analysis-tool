# 08b1 — Le fondamenta dei temi: i token, il meccanismo, la pagina delle impostazioni, il tema di casa

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08b, T-242; il file di prima è in `git log -- doc/evoluzioni/08b-redesign-build.md`). Numeri di riga al commit `7a351fb`. Riletta il 2026-12-26: 24 rilievi, 2 decisioni.
> **Dipende da**: 08a2 unita (il tema di casa scelto, il suo foglio `.impeccable/themes/<id>.md`, i file dei caratteri), 08a1 unita (il contratto dei token, C-45). **La usano**: 08b2, 08b3, 08c.
> **Il riferimento** per il meccanismo è net-worth-tracker (sola lettura): `doc/guide/temi.md`, il registro dei temi, lo script che applica il tema prima del primo disegno, `e2e/shellBoot.ts` (`expectThemeOnFirstFrame`, `expectCleanHydration`, `expectBrowserChromeFollowsTheme`), `__tests__/colorTheme*.test.ts`.

## 1. Il problema oggi

1. **Niente nel codice sa che cos'è un tema**: nessun attributo sul documento, nessun `color-scheme`, nessun blocco chiaro (`app/globals.css`); `app/layout.tsx` (59 righe) è sincrono, senza script, senza `cookies()`, con `<html lang="en">` fisso (:47) e `themeColor: "#0f172a"` (:29).
2. **I token non bastano e i componenti li scavalcano** (08a1 § 1): tredici variabili, 945 classi di tavolozza dirette.
3. **La lingua vive nel browser**: `localStorage` `sfa:language` (`context/language-context.tsx:23-24`), letta in un effetto dopo il primo disegno (:41-53): la pagina nasce in inglese e poi cambia. `User` non ha colonne per tema, modo o lingua.
4. **Le impostazioni sono in tre posti**: l'ingranaggio della barra apre una finestra coi testi in inglese fisso (`components/nav-bar.tsx:142-162`, `ai-preferences-modal.tsx`); gli avvisi stanno in un pannello di `/watchlist` (`watchlist-client.tsx:510-556`); la lingua è una bandierina nella barra (:132-139).
5. **La stampa dipende dalle classi**: `app/print.css:39-59` e `:89-93` hanno selettori per classe di grigio con `!important` (contro D-54), e fuori da `.print-report` la pagina stampa sul fondo scuro (:26-27). **L'email ha i colori scritti dentro** (`lib/email.ts:27-31`, :89-99).
6. **Il movimento non rispetta «riduci animazioni»** quasi da nessuna parte: `useReducedMotion` solo in due cassetti (`nav-bar.tsx`, `advisor-client.tsx`); `analyze-client.tsx:139`, `:177` e ogni `animate-pulse`, `animate-bounce`, `animate-spin` no.
7. **I caratteri arrivano da Google a ogni apertura** (`globals.css:1`).

## 2. Obiettivo e criteri

| # | Criterio | Prova |
|---|---|---|
| B1 | I token del contratto (C-45) esistono in `app/globals.css` e li riempie un file per tema, nei due modi; il tema di casa è completo | `__tests__/themes-contract.test.ts` |
| B2 | Il tema e il modo stanno su `<html>` (`data-theme`, `data-mode`) fin dal primo fotogramma, anche su un dispositivo nuovo subito dopo l'accesso; «sistema» segue il sistema | `e2e/theme.boot.spec.ts` |
| B3 | Tema, modo e lingua si scelgono in `/settings`, sono salvati sull'account e seguono l'owner su ogni dispositivo, anche su uno già entrato (si riallinea all'apertura); se un salvataggio non riesce la pagina lo dice; la pagina raccoglie anche AI e avvisi | route test; `settings-client.test.tsx`; e2e a due contesti |
| B4 | In ogni tema e modo: contrasto del testo ≥ 4,5 e dell'interfaccia ≥ 3; i colori di stato nella famiglia riservata; i colori di categoria dei grafici distinguibili, e così le lenti fra loro e dagli scenari | `__tests__/themes-contrast.test.ts`, `themes-state.test.ts` |
| B5 | La stampa e l'email sono uguali in ogni tema | `__tests__/print-css.test.ts`, `email-theme.test.ts`; visual di stampa |
| B6 | Con «riduci animazioni» niente si muove, nemmeno ciò che è mosso da JavaScript (lo scorrimento del consulente, il grafico del portafoglio) | e2e con `reducedMotion: "reduce"`; `advisor-scroll.test.tsx`, `portfolio-history-chart.test.tsx` |
| B7 | La cornice dell'app (barra, intestazioni di pagina, schede, pulsanti, campi, accesso e registrazione, impostazioni, campanella) usa solo token, anche per il velo (§ 4.5) | i due comandi sotto la tabella: vuoti |
| B8 | Nessun carattere viene da un host esterno | `git grep -n "fonts.googleapis" -- app components` vuoto |
| B9 | Ogni stampa (il PDF di un'analisi, `/portfolio`, ogni altra pagina) esce coi caratteri del tema di casa, qualunque tema sia attivo, e l'app li ha caricati prima di stampare | `__tests__/print-css.test.ts`, `__tests__/print-fonts.test.tsx`; `e2e/pages.spec.ts` (la stampa da una pagina coi caratteri di un altro tema) |

I comandi di B7. Il primo (la seconda espressione trova gli alias vecchi di § 4.2, la terza l'accento usato come testo, la quarta il bianco e il nero):

```bash
git grep --untracked -nE -e "-(slate|gray|sky|violet|red|amber|emerald|rose|blue|fuchsia|indigo)-[0-9]|\[#[0-9a-fA-F]{3,8}" -e "(text|bg|border)-(muted|card)([^a-z-]|$)" \
  -e "text-accent([^a-z-]|$)" -e "(bg|text|border)-(black|white)" -- \
  app/layout.tsx app/settings app/login app/register \
  components/nav-bar.tsx components/page-header.tsx components/disclaimer-banner.tsx components/ticker-search.tsx \
  components/login-form.tsx components/register-form.tsx components/ai-settings-control.tsx \
  components/notification-bell.tsx components/next-step-card.tsx components/settings-client.tsx
```

e, per le utility e la tipografia, vuoto anche (`gray-` non si cerca: il bordo e il segnaposto di base di `globals.css`, :75 e :80, restano fino alla 08b3):

```bash
git grep --untracked -nE "slate-[0-9]|rgba?\(|#[0-9a-fA-F]{3,8}" -- app/globals.css tailwind.config.ts
```

## 3. Decisioni

- **Dell'owner**: D-273 (chiaro e scuro per ogni tema, un'impostazione che segue il sistema; il tema si sceglie in una pagina sua e segue l'owner su ogni dispositivo), D-275 (stampa ed email non cambiano col tema; il movimento rispetta «riduci animazioni»; lo tengono dei test), D-281 (quello di casa lo vede chi non ha scelto), D-282 (la pagina delle impostazioni raccoglie tutto: aspetto, AI, avvisi, lingua), D-54 (qui i token di stampa, § 4.6; i selettori per classe slate li toglie la 08b3 § 4.5), D-166 (la soglia degli scenari, qui sui valori di stampa), D-55, D-56, D-158 e D-295 (2026-12-26: la sessione gira su Fable 5.2 a `high`, come tutte quelle del redesign), D-314 (2026-12-26, precisa D-275: il PDF esce coi caratteri del tema di casa, in ogni tema; la stampa li cita per nome e l'app li carica prima di stampare anche quando è attivo un altro tema; se un giorno cambia il tema di casa, il PDF resta con questi finché non si cambia quella riga; § 4.6), il tema di casa scelto nella 08a2.
- **Adottate, ribaltabili**: T-241 (attributo sul documento, registro tipizzato, script prima del primo disegno, le prove; un cookie letto dal server; tre colonne su `User`), T-242 (questa è la prima delle tre parti della build).
- **Adottate qui, ribaltabili** (T-277):
  - **Una colonna vuota vuol dire «non ha scelto»**: chi non ha scelto vede il tema di casa e il modo del sistema. Così cambiare il tema di casa non chiede una migrazione.
  - **L'account vince sul dispositivo**: all'accesso e a ogni apertura con una sessione i cookie si riscrivono da ciò che è salvato; una scelta fatta in `/settings` scrive account e cookie insieme. Chi non è entrato vede il tema di casa e può cambiare solo la lingua: l'uscita toglie i cookie di tema e modo (una sessione scaduta da sé li lascia fino al prossimo accesso: accettato). La lingua fa eccezione quando l'account non ne ha una: vale quella del dispositivo, che si salva sull'account.
  - **Una richiesta d'aspetto per volta**: lettura e salvataggi dell'aspetto passano da una coda sola nel browser, così l'ultimo `Set-Cookie` è sempre quello dell'ultima scelta. Solo quando la pagina si chiude le scelte in coda partono senza aspettare (§ 4.3).
  - **Le pagine non ancora portate restano scure in ogni modo**, dentro un contenitore proprio (§ 4.5), fino alla spec che le porta: le loro classi chiare non si leggerebbero su una superficie chiara.
  - **Le soglie dei colori sono numeri** (§ 6, `themes-contrast.test.ts` e `themes-state.test.ts`), le stesse della lista di controllo della 08a2 § 4.3.
  - **Nessuna libreria nuova per i temi**: lo script è nostro, di poche righe.
  - **I caratteri sono file del repo** (`public/fonts/<id>/`, copiati da `.impeccable/mocks/<id>/fonts/` della 08a2, coi file di licenza accanto), dichiarati con `@font-face` nel file del tema: il browser scarica solo quelli del tema attivo, quelli della stampa (§ 4.6) e, in `/settings`, quello dei titoli di ogni scheda.
  - **L'email resta in italiano** e con una tavolozza sua, fissa.
  - **In stampa tutta la pagina è chiara e neutra**, non solo il report.
  - **I caratteri del tema di casa valgono per ogni stampa**, non solo per l'analisi (2026-12-26). Si scaricano appena la pagina ha finito di caricarsi, in ogni tema: una stampa lanciata dal browser (Ctrl+P, l'unica su `/portfolio`) non si può far aspettare. I pulsanti di stampa aspettano al più 3 secondi, poi stampano col carattere di ripiego: un file che non arriva non toglie il PDF. Una stampa dal browser nei primi istanti, prima che i file siano arrivati, può uscire col ripiego (accettato).
  - **Il contratto non tiene token senza un uso** (2026-12-26): i pulsanti pieni sono tutti `bg-accent text-ink-on-accent`, anche quelli che lanciano l'AI (08b2 § 4.1), e il pulsante che cancella non è pieno (08b3 § 4.5); quindi l'unico token per un testo su un fondo pieno è `--ink-on-accent`.
  - **Anche il salvataggio dell'aspetto ha un tempo massimo**, gli stessi 3 secondi della lettura (2026-12-26): allo scadere vale come non riuscito e la coda va avanti.
  - **In stampa `--chart-neutral` resta `#64748b`**, il grigio che lo storico dei dividendi ha già oggi sulla carta (2026-12-26): dista 0,109 (OKLab) da `--scenario-base` di stampa, così i due restano distinguibili anche lì.
  - **Quali avvisi ricevere per email non si sceglie tipo per tipo**: resta l'interruttore unico di oggi (quali partono lo dicono la 19b § 3 e la 23d § 4, `EMAILED_TYPES`).
  - **I colori dell'interruttore delle email** (2026-12-26): pista `bg-accent` da acceso e `bg-line-strong` da spento, pallino `bg-surface-raised` (§ 4.4), gli stessi della 08b3 § 4.

## 4. La soluzione

### 4.1 Lo schema

`User` guadagna `theme String?`, `colorMode String?`, `language String?`. `DATABASE_URL="file:./dev.db" npx prisma migrate dev --name user_appearance` (tre `ADD COLUMN`).

### 4.2 Il registro e i file dei temi

```ts
// lib/themes/registry.ts (pure)
export const THEME_IDS = ["<casa>"] as const;            // the 08c adds one id per session
export type ThemeId = (typeof THEME_IDS)[number];
export const HOME_THEME: ThemeId = "<casa>";             // what someone who has not chosen sees
export const COLOR_MODES = ["light", "dark", "system"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
export type ThemeInfo = { labelKey: keyof Translations; bornIn: "light" | "dark"; chrome: { light: string; dark: string } }; // chrome: the browser's theme-color
export const THEMES: Record<ThemeId, ThemeInfo>;
export function isThemeId(v: unknown): v is ThemeId;
export function isColorMode(v: unknown): v is ColorMode;
/** What the document carries: an unknown or missing theme is the home one, a missing mode is the system's. */
export function resolveAppearance(theme: string | null | undefined, mode: string | null | undefined): { theme: ThemeId; mode: ColorMode };
```

(`<casa>` è l'id scelto dall'owner nella 08a2.) Il testo di `labelKey` nelle due lingue e `bornIn` sono quelli registrati in `08-ossatura.md` dalla 08a2. `lib/themes/contract.ts`: `export const THEME_TOKENS: readonly string[]`, l'elenco dei nomi di C-45, cioè la tabella di 08a1 § 4.3 per intero (`--scrim` compreso), col prefisso `--`, da cui i test leggono.

`app/themes/<id>.css`: `@font-face` dei suoi caratteri, con `font-family` che comincia con l'id del tema (`"<id>-display"`, `"<id>-body"`), perché i file dei temi si caricano tutti, file `.woff2`, indirizzo assoluto `/fonts/<id>/…` e `font-display: swap`; `--font-display` e `--font-body` citano quei nomi con un carattere di sistema come ripiego; `--font-mono` è la pila di sistema `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`, uguale in ogni tema e senza file (08a2 § 4.2); `[data-theme="<id>"][data-mode="light"] { … }` e `[data-theme="<id>"][data-mode="dark"] { … }` con **ogni** token del contratto e `color-scheme`; i sei token che 08a1 § 4.3 scrive con «=» (verdetti e scenari) sono l'alias scritto lì (`--verdict-buy: var(--success)`), mai un valore loro; `--ceremony` è il valore di `animation` della cerimonia del foglio del tema, coi `@keyframes` nello stesso file (il loro nome comincia con l'id del tema, perché i file dei temi si caricano tutti; l'ultimo fotogramma è lo stato fermo). `app/globals.css`: via l'`@import` di Google (:1), il gradiente del `body` (:152-155) lascia il posto a `--bg` e a un ornamento (sotto), l'ombra cablata di `.card` (:165) a `shadow-card`; `@theme inline` (:22-34) mappa i token nuovi sulle utility (`--color-surface: var(--surface)` e così via: `bg-surface`, `text-ink-muted`, `border-line`, `bg-scrim`); `rounded-sm`, `rounded-md` e `rounded-lg` leggono già `var(--radius-*)` di Tailwind 4, che il file del tema ridefinisce fuori dai layer: cambia anche l'angolo delle pagine non portate (atteso); `--font-display` e `--font-body` restano nel blocco `@theme` non in linea (:38-56: le utility li citano come variabili, quindi il file del tema li ridefinisce); le tinte coi modificatori (`bg-success/15`).

**Ombre e raggi.** Le ombre stanno in `@theme inline` col loro stesso nome (`--shadow-card: var(--shadow-card); --shadow-pop: var(--shadow-pop);`): Tailwind copia nell'utility `shadow-*` il valore scritto nel tema, quindi in un blocco `@theme` non in linea il file del tema non potrebbe più cambiarlo; il riferimento a se stesso è voluto, perché il valore vero lo dà il file del tema, fuori dai layer. Dopo `npm run build` si controlla che il CSS di `shadow-card` citi `var(--shadow-card)`. «Nessuna ombra» si scrive `0 0 #0000`, mai `none`, in un file di tema come in stampa: Tailwind mette il valore dentro un elenco di ombre, dove `none` non è CSS valido. Nella cornice `.card`, `.rtable tr` (oggi `0.75rem` fisso, :223) e i pannelli usano il raggio `--radius-lg`, pulsanti e campi `--radius-md`, etichette `--radius-sm`: nei file di B7 e in `globals.css` non restano `rounded-xl`, `rounded-2xl` né raggi scritti a mano.

**Il tema di casa, dai file della 08a2**: i caratteri da `.impeccable/mocks/<id>/fonts/` a `public/fonts/<id>/`, coi file di licenza accanto e i soli pesi usati; gli SVG degli ornamenti a `public/themes/<id>/`, senza metadati; i valori dei token e i `@keyframes` da `.impeccable/mocks/<id>/tema.css`, che ha un valore per ogni token di C-45 nei due modi. I colori di un ornamento sono scritti dentro l'SVG, che non legge i token della pagina. Se un ornamento non regge su tutti e due i fondi, i file sono due (`<nome>-light.svg`, `<nome>-dark.svg`) e il blocco di ciascun modo cita il suo. L'indirizzo è assoluto: `url("/themes/<id>/<nome>.svg")`. `app/globals.css` importa `app/themes/<id>.css` con un `@import` accanto a quello della tavolozza (:9).

**Chi usa gli ornamenti** (i posti sono quelli di `08-ossatura.md`): `globals.css` li applica con tre classi. `.ornament-page` (`background-image: var(--ornament-page)`) sta sul `body` in `app/layout.tsx`, al posto del gradiente, sopra `background-color: var(--bg)`; `.ornament-header` (`background-image: var(--ornament-header)`) sull'intestazione di pagina (`page-header.tsx`); `.ornament-rule` (`background-image: var(--ornament-rule)`) sul separatore di sezione, qui in `/settings`. Questa spec le mette nella cornice; la 08b2 e la 08b3 nei posti che l'ossatura dà a ogni pagina.

I nomi vecchi restano in `globals.css`, fuori dal contratto, come alias, perché le pagine non portate li usano ancora (`text-muted`, `bg-card`, `var(--chart-2)`):

```css
/* On every element that carries the tokens, not on :root: an alias resolves where it is declared. */
[data-theme][data-mode], .print-report {
  --card: var(--surface); --muted: var(--ink-muted);
  --chart-1: var(--chart-neutral); --chart-2: var(--scenario-bull); --chart-3: var(--scenario-base); --chart-4: var(--scenario-bear);
}
```

con le loro voci in `@theme inline` come oggi; il blocco `:root` dei valori (:128-146) sparisce. `--chart-1..4` li toglie la 08b2, `--card` e `--muted` la 08b3.

### 4.3 Il primo disegno

- `app/layout.tsx` diventa asincrono: `const jar = await cookies()`; `resolveAppearance(jar.get("sfa_theme")?.value, jar.get("sfa_mode")?.value)`; la lingua da `sfa_language` (`en` se manca). `<html lang={language} data-theme={theme} data-mode={mode} suppressHydrationWarning>`. Nel `<head>`, quindi prima del `<body>` e di ogni disegno, uno script in linea (una stringa costante, `lib/themes/boot-script.ts`: `export const THEME_BOOT_SCRIPT: string`): se `data-mode` è `system` lo sostituisce con `dark` o `light` secondo `matchMedia("(prefers-color-scheme: dark)")` e tiene la scelta in `data-mode-choice="system"`; ascolta il cambio del sistema e agisce solo finché quell'attributo c'è. L'ordine fra lo script e i fogli di stile lo decide Next e non conta. È un `<script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />` figlio diretto di `<head>`, senza `src` né `async`: React lo rende dove è scritto, quindi prima di `<body`. Si controlla subito dopo `npm run build` nell'HTML servito di `/login`, e lo tiene `e2e/theme.boot.spec.ts` (l'attributo c'è prima del `body`).
- **Dopo il primo disegno.** Il layout può essere ridisegnato più tardi (`router.refresh()`, 07b § 4), e React allora riscrive `data-mode` col valore del cookie, anche `system`, per cui non esiste nessun blocco di token. Perciò lo script osserva `data-mode` su `<html>` con un `MutationObserver`: se diventa `system` mette `data-mode-choice="system"` e lo risolve subito in `light` o `dark`; se diventa `light` o `dark` toglie `data-mode-choice`. Le scritture dello script stesso non contano: dopo ognuna chiama `takeRecords()`. L'osservatore gira prima del disegno.
- **Il colore della cornice del browser**: `export const viewport` (`app/layout.tsx:28-31`) diventa `export async function generateViewport()`, che legge gli stessi cookie e tiene `viewportFit: "cover"`. Il `themeColor` sono sempre due voci, con `media` chiaro e scuro: ciascuna col suo `chrome` se il modo è `system`, tutte e due col `chrome` del modo scelto se è `light` o `dark` (il `media` segue il sistema, non la scelta). Così al cambio basta aggiornare il `content` dei due meta. `app/manifest.ts` prende `THEMES[HOME_THEME].chrome[THEMES[HOME_THEME].bornIn]` per `background_color` e `theme_color`.
- **La barra di stato dell'app installata**: `appleWebApp.statusBarStyle` (`app/layout.tsx:15`) passa da `black-translucent` a `default`, come nel riferimento: con `black-translucent` ora e batteria sono sempre bianche e su un'intestazione chiara non si leggono.
- **I provider**: in `app/layout.tsx:49-54` `SessionProvider` passa all'esterno di `LanguageProvider` (oggi è dentro, e `useSession()` lì fallirebbe); `components/session-provider.tsx` non legge la lingua. `ThemeSync` sta dentro tutti e due.
- `components/appearance-client.ts` (solo browser), l'unico che parla con la route dell'aspetto; una coda sola, una richiesta per volta:

```ts
export type Appearance = { theme: ThemeId | null; mode: ColorMode | null; language: Language | null };
/** Attributes on <html> and the content of the two theme-color metas. data-mode gets the choice as it is, `system` included: the boot script's observer resolves it before paint. */
export function applyAppearance(theme: ThemeId, mode: ColorMode): void;
/** One GET per page load, shared by whoever asks. The fields chosen since it left are dropped from the answer; {} on an error or after 3 seconds. */
export function loadAppearance(): Promise<Partial<Appearance>>;
/** Writes the cookies at once, then queues the PATCH (keepalive) behind whatever is in flight. False when it was not saved, 3 seconds without an answer included. */
export function saveAppearance(patch: Partial<Appearance>): Promise<boolean>;
/** For the sign-out. Waits for the queue, 2 seconds at most; aborts what is still in flight and empties the queue;
 *  then drops sfa_theme and sfa_mode (Max-Age=0). The language stays. */
export function clearAppearanceCookies(): Promise<void>;
```

  Ogni richiesta ha il suo `AbortController`. Ogni lettura e ogni `PATCH` si interrompono da soli 3 secondi dopo la loro partenza (un `setTimeout` che chiama `abort()`), il che vale come un errore: la lettura dà `{}`, il salvataggio `false` (e `/settings` mostra `settingsNotSaved`, § 4.4), e in tutti e due i casi la coda va avanti. Il `PATCH` parte con `keepalive: true`. Su `pagehide` le scelte non ancora confermate, in volo o in coda, partono subito, tutte in un `PATCH` solo con `keepalive: true`, senza aspettare la coda: una scelta fatta un attimo prima di ricaricare o chiudere non si perde.

- `LanguageProvider({ initialLanguage })` (`context/language-context.tsx`): parte dalla lingua del server; `setLanguage` scrive in ogni caso il cookie e, se `useSession().status` non è `"unauthenticated"`, chiama `saveAppearance({ language })` (mentre lo stato è ancora `"loading"` un 401 si ignora); il contesto guadagna `applyLanguage(lang)`, che cambia la lingua senza salvarla. La chiave `sfa:language` di `localStorage` si legge una volta sola, in un effetto, se il cookie manca: diventa il cookie e la lingua della pagina, e poi si toglie.
- I cookie: `sfa_theme`, `sfa_mode`, `sfa_language`; un anno, `SameSite=Lax`, `Path=/`, non `HttpOnly` (li scrive e li toglie anche il browser).
- `components/login-form.tsx:24-37`: dopo `signIn` riuscito e **prima** di `window.location.href`, `await loadAppearance()`: la risposta riscrive i cookie dall'account. Così la pagina che si ricarica nasce già giusta. Un errore di quella lettura, o i 3 secondi passati senza risposta, non fermano l'accesso: si naviga lo stesso, e all'apertura della pagina ci pensa `ThemeSync`. `setLoading(false)` si chiama solo nel ramo dell'errore d'accesso (oggi subito dopo `signIn`): dopo un accesso riuscito il pulsante resta «in corso» fino alla navigazione.
- **L'uscita**: i due `signOut` di `nav-bar.tsx` (:179, :275) passano da una funzione sola, `await clearAppearanceCookies()` e poi `signOut`: una risposta tardiva non può riscrivere i cookie appena tolti, e chi è uscito rivede il tema di casa, nella sua lingua.
- `components/theme-sync.tsx` (client, nel layout): appena la sessione è `"authenticated"`, una volta per caricamento, `loadAppearance()`; se la risposta differisce da ciò che il documento porta (`data-theme`, e per il modo `data-mode-choice ?? data-mode`), `applyAppearance` e `applyLanguage`. Serve a un dispositivo già entrato, che non ripassa dall'accesso. Se la risposta dice `language: null` e il dispositivo ne ha una (`sfa_language` c'è), la salva con `saveAppearance({ language })`: chi oggi ha l'italiano in `localStorage` non lo perde.
- Quando `/settings` cambia tema o modo: `applyAppearance` subito, poi `saveAppearance`; una scelta fatta mentre una lettura è in volo non viene sovrascritta dalla risposta vecchia, e il suo `PATCH` parte dopo la fine di quel `GET` (il riferimento ha una prova simile: `colorThemeSync.test.tsx`).
- `<MotionConfig reducedMotion="user">` attorno all'app; in `globals.css`: `@media (prefers-reduced-motion: reduce) { *, ::before, ::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }`.
- **Ciò che si muove da JavaScript non sente quella regola** e si ferma nel suo punto. `advisor-client.tsx:313` passa `behavior: reduceMotion ? "auto" : "smooth"`, col `useReducedMotion` che il file usa già (:486), e così ogni altro punto di `git grep -n '"smooth"' -- components`. Le due `<Line>` di `portfolio-history-chart.tsx` prendono `isAnimationActive={false}`, come `report/dividend-chart.tsx`: vale per tutti, non solo col movimento ridotto.

### 4.4 Le impostazioni

- `app/api/settings/appearance/route.ts`: `GET` → `{ theme, mode, language }` dall'account (i vuoti restano `null`) e i `Set-Cookie`: una colonna piena scrive il suo cookie; una colonna `null` toglie `sfa_theme` o `sfa_mode` (`Max-Age=0`) e lascia `sfa_language` com'è. `PATCH` `{ theme?: ThemeId | null, mode?: ColorMode | null, language?: "en" | "it" }` → scrive le colonne date e i loro cookie, con la stessa regola per `null`. 401 senza sessione, e una risposta 401 non scrive cookie. La route entra nell'elenco dei 401 di `e2e/authorization.spec.ts` e in `WARM_UP_PATHS` di `e2e/global-setup.ts`.
- `app/settings/page.tsx` è un componente server: senza sessione `redirect("/login")`, come `app/watchlist/page.tsx`; legge `User` con un `select` (`theme`, `colorMode`, `language`, `watchlistEmail`, `watchlistEnabled`) e l'AI con `resolveAiSettings(userId, undefined, DEFAULT_AI_SETTINGS)` (`lib/ai/ai-preferences.ts:29`, che normalizza già modello ed effort), e passa tutto come prop: indirizzo e interruttore degli avvisi oggi si leggono solo da `GET /api/watchlist`, perché `/api/watchlist/settings` ha il solo `PATCH`. `/settings` entra nel ciclo delle pagine protette di `e2e/auth.spec.ts` e in `WARM_UP_PATHS`.
- `components/settings-client.tsx`, quattro sezioni. Gerarchia, griglia alle due larghezze e posti dell'ornamento sono in `08-ossatura.md` (08a1 § 4.2).
  - **Aspetto**: una scheda per tema del registro (il nome, un'anteprima fatta coi suoi token: tre superfici, l'accento, un titolo nel suo carattere, un verdetto), con «tema di casa» su quello di default; sotto, chiaro, scuro, sistema. L'anteprima è un contenitore con `data-theme={id}` e `data-mode={THEMES[id].bornIn}`: ogni tema si mostra nel suo modo di nascita, qualunque sia il modo scelto, così il server la rende senza sapere quello del sistema.
  - **AI**: i due menu di `AiSettingsControl` (modello, effort), salvati con `PATCH /api/settings/ai`.
  - **Avvisi**: l'indirizzo e l'interruttore dell'email (oggi `watchlist-client.tsx:510-556`, `PATCH /api/watchlist/settings`); la frase che dice quali avvisi partono per email (`settingsNoticesWhich`: i tipi della 19b e della 23d). L'interruttore ha la pista `bg-accent` (acceso) o `bg-line-strong` (spento) e il pallino `bg-surface-raised`; la 08b3 ne fa un `<button role="switch">`.
  - **Lingua**: italiano, inglese. Si cambia con `applyLanguage` più `saveAppearance({ language })`, non con `setLanguage`, che non dice l'esito.
- **Quando si salva.** Tema, modo, lingua, modello ed effort alla scelta. L'indirizzo e l'interruttore degli avvisi col pulsante di oggi (`watchlistSaveSettings`), con la conferma accanto (`settingsSaved`).
- **Se un salvataggio dell'aspetto o della lingua non riesce** (`saveAppearance` torna `false`: rete, 401, 5xx, nessuna risposta in 3 secondi), la scelta resta applicata in questa pagina e sotto la sezione compare `settingsNotSaved` con un pulsante `settingsRetry` che ripete il salvataggio; un salvataggio riuscito toglie la frase. Le sezioni AI e Avvisi mostrano il loro errore (`settingsSaveFailed`) nello stesso posto.
- **I valori al montaggio.** Le prop del server valgono per il primo disegno: tornando con «indietro» Next riusa la pagina già resa. Perciò al montaggio `settings-client.tsx` prende tema e modo dal documento (`data-theme`; `data-mode-choice`, o `data-mode` se manca), la lingua da `useLanguage()`, l'AI da `fetchAiSettings()` (`lib/ai-settings-client.ts`) e gli avvisi da `GET /api/watchlist` (campo `settings`), senza toccare un campo che l'utente ha già cambiato. Niente `router.refresh()`: rifarebbe anche il layout per valori che il documento ha già.
- **Le chiavi del dizionario** (il nome di un tema, `labelKey`, è quello registrato in `08-ossatura.md`):

| Chiave nuova | EN | IT |
|---|---|---|
| `settingsTitle` (titolo della pagina e `aria-label` dell'ingranaggio) | Settings | Impostazioni |
| `settingsDesc` | Appearance, AI, notices and language | Aspetto, AI, avvisi e lingua |
| `settingsAppearance` | Appearance | Aspetto |
| `settingsAi` | AI | AI |
| `settingsNotices` | Email notices | Avvisi per email |
| `settingsLanguage` | Language | Lingua |
| `modeLight` | Light | Chiaro |
| `modeDark` | Dark | Scuro |
| `modeSystem` | System | Sistema |
| `themeHome` | Home theme | Tema di casa |
| `settingsNoticesWhich` | By email, on weekdays: the watchlist digest; results out for a stock you hold or follow; an analysis or a research that was interrupted; a holding to reconsider; a stock entering its buy zone; a weight over your limit. A finished analysis is announced in the app only. | Per email, nei giorni feriali: il riepilogo della watchlist; i risultati usciti di un titolo che hai o segui; un'analisi o una ricerca interrotta; un titolo in portafoglio da rivedere; un titolo che entra in zona d'acquisto; un peso oltre il tuo limite. Un'analisi finita si annuncia solo nell'app. |
| `settingsEmailPlaceholder` (oggi inglese fisso) | Leave empty to use the account's email | Lascia vuoto per usare l'email dell'account |
| `settingsSaved` | Saved | Salvato |
| `settingsSaveFailed` | Not saved. Try again. | Non salvato. Riprova. |
| `settingsNotSaved` | Not saved to your account: it will be lost the next time you open the app. | Non salvato sul tuo account: alla prossima apertura andrà perso. |
| `settingsRetry` | Try again | Riprova |
| `watchlistNoticesLink` | Notice settings | Impostazioni degli avvisi |

  Cambiano testo: `watchlistEnabled` «Send me emails» / «Mandami le email»; `watchlistEnabledHint` «When off, no email is sent; notices still appear in the app.» / «Se spento non parte nessuna email; gli avvisi restano nell'app.». Si tolgono `watchlistSettingsTitle` e `watchlistDailyNote`.
- `nav-bar.tsx`: l'ingranaggio diventa un collegamento a `/settings` (con `aria-label` dal dizionario); la bandierina della lingua si mostra solo con `status === "unauthenticated"` (non con `!session`: a ogni caricamento lo stato parte da `loading`, e per chi è entrato la bandierina lampeggerebbe). `ai-preferences-modal.tsx` si cancella. Il pannello delle impostazioni di `/watchlist` si toglie e lascia un collegamento (`watchlistNoticesLink`); «Esegui ora» resta lì. `isNavActive` non cambia.

### 4.5 La cornice sui token

`app/layout.tsx:48` (`text-slate-100`, che diventa `text-ink`), `components/nav-bar.tsx` (16 righe con classi di tavolozza: 15 le trova la prima espressione di B7, la sedicesima, il velo `bg-black/60` a :232, la quarta; `bg-[#070d19]` a :119 e :240), `page-header.tsx`, `disclaimer-banner.tsx`, `ticker-search.tsx`, `login-form.tsx`, `register-form.tsx`, `ai-settings-control.tsx`, `notification-bell.tsx` (19b), `next-step-card.tsx` (23b), le utility di `globals.css` (`.card`, `.tap`, `.rtable` anche nel suo `var(--muted)` a :242, i pulsanti e i campi), `tailwind.config.ts` (`reportColors` e `PROSE_GRAY_V3` sui token). In questi file anche `text-muted` e `bg-card` diventano `text-ink-muted` e `bg-surface`. Le emoji di questi file diventano icone SVG in linea `aria-hidden` (D-53). Il resto delle pagine si porta nella 08b2 e nella 08b3: fino ad allora convivono token e classi vecchie, e `app/tailwind-v3-palette.css` resta.

- **L'accento come testo**: nella cornice `text-accent` diventa `text-accent-ink` (`nav-bar.tsx:125`): `--accent` ha la soglia dei segni (3), non quella del testo, e resta per fondi e bordi. Il marchio e i link dei file della cornice sono testo; nell'app `text-accent` resterà solo sul sigillo di `components/ceremony.tsx` (08b2), che non è testo. Le pagine non portate lo cambiano nella 08b2 e nella 08b3.
- **Il bianco e il nero**: `text-white` e `text-slate-950` sui pulsanti d'accento diventano `text-ink-on-accent` (`nav-bar.tsx:209`, `login-form.tsx:88`, `register-form.tsx:88`, `ticker-search.tsx:38`). Il velo dietro il cassetto della barra (`nav-bar.tsx:232`) passa da `bg-black/60` a `bg-scrim`, senza modificatore: `--scrim` porta già la sua trasparenza. Gli altri veli (`bg-black/60` dietro il cassetto del consulente e le finestre di `/portfolio`) diventano `bg-scrim` nella 08b3, con la pagina a cui appartengono.
- **La mappa di `--tw-prose-*`** (`tailwind.config.ts`). `DEFAULT`: `body`, `headings`, `bold`, `links`, `quotes`, `kbd`, `code`, `pre-code` → `var(--ink)`; `lead`, `captions`, `counters`, `bullets` → `var(--ink-muted)`; `hr`, `quote-borders`, `th-borders`, `td-borders` → `var(--line)`; `pre-bg` → `var(--surface-sunken)`; `kbd-shadows` → `color-mix(in oklab, var(--ink) 10%, transparent)`. Ogni voce `invert-` è uguale alla sua. Variante `report` (`reportColors`): `body`, `headings` → `var(--ink)`; `bold`, `links` → `var(--accent-ink)`; `hr`, `th-borders`, `td-borders` → `var(--line)`.

**Le pagine non portate restano scure.** Hanno testo chiaro cablato (`watchlist-client.tsx:532`, `analyses-list.tsx:187`), che su una superficie chiara non si legge. `components/unported-dark.tsx`, senza stato né `"use client"`:

```tsx
/** Keeps a page still on palette classes in the home theme's dark mode. Removed page by page by 08b2 and 08b3. */
export function UnportedDark({ children, overlay = false }: { children: React.ReactNode; overlay?: boolean }) {
  return (
    <div data-theme={HOME_THEME} data-mode="dark" className={overlay ? "text-ink" : "min-h-[calc(100dvh-4rem)] bg-bg text-ink print:min-h-0"}>
      {children}
    </div>
  );
}
```

- Nel `page.tsx` di `/`, `/analyze`, `/analyses`, `/analyses/[id]` (tutti e due i `<main>`), `/stocks/[ticker]`, `/portfolio`, `/watchlist`, `/advisor`, attorno a tutto ciò che la pagina rende. Il `<main>` da solo non basta: ha una larghezza massima. L'altezza è quella che `app/advisor/page.tsx:13` toglie già per la barra: su una pagina corta può restare in fondo una striscia sottile della cornice (atteso).
- Con `overlay`, attorno al contenuto dei portali su `document.body`, che escono dal contenitore della pagina: oggi `advisor-client.tsx:613`, `grounding-input.tsx:526`, `portfolio-list.tsx:654` e `:809`; più quelli che le spec dei blocchi A e B hanno aggiunto (`git grep -n "createPortal" -- components`, esclusi i file della cornice).
- I componenti della cornice usati dentro una pagina non portata (`page-header.tsx`, `next-step-card.tsx`…) leggono i token del contenitore e sono scuri anche loro.
- La 08b2 e la 08b3 lo tolgono dalle pagine che portano; la 08b3 cancella il file.

### 4.6 Stampa ed email

- `app/print.css`: un blocco di token solo, `@media print { :root[data-theme][data-mode], :root [data-theme][data-mode], .print-report { <ogni token del contratto con un valore fisso: colori chiari e neutri, caratteri del tema di casa>; color-scheme: light } }`, più le regole d'impaginazione di oggi (:95-135). Il selettore con gli attributi serve: `:root` da solo vale meno di `[data-theme][data-mode]` del file del tema e perderebbe; il secondo copre il contenitore di § 4.5. `.print-report` non ridefinisce più `--chart-1..4` (:32-34): lo fanno gli alias di § 4.2.
- **I valori di stampa.** Superfici: `--bg`, `--surface`, `--surface-raised` `#ffffff`; `--surface-sunken` `#f1f5f9`; `--line` `#cbd5e1`; `--line-strong` `#64748b`. Testo: `--ink` `#0f172a`, `--ink-muted` `#475569`, `--ink-faint` `#64748b`, `--ink-on-accent` `#ffffff`. Caratteri (D-314): `--font-display` `"<casa>-display"` e `--font-body` `"<casa>-body"`, scritti per nome, ciascuno col ripiego che ha nel file del tema di casa; `--font-mono` la pila di sistema di § 4.2. Velo: `--scrim` `transparent`. Tema: `--accent` e `--accent-ink` `#0369a1`; `--ai-accent` `#6d28d9`. Verdetti e scenari sono gli alias di 08a1 § 4.3, come nel file del tema (`--verdict-buy: var(--success)`); `--chart-pos` e `--chart-neg` hanno il numero di `--success` e di `--danger`; `--chart-neutral` `#64748b`; `--chart-axis` `#475569`; `--chart-grid` `#cbd5e1`. Raggi: `--radius-sm` `0.25rem`, `--radius-md` `0.375rem`, `--radius-lg` `0.5rem`. Ombre: `--shadow-card` e `--shadow-pop` `0 0 #0000` (§ 4.2). Ornamenti e `--ceremony`: `none`. Lenti, `--chart-cat-*`, `--chart-seq-*`, `--chart-cost` e `--chart-event-*`: i valori del modo chiaro del tema di casa, copiati come numeri, così non cambiano col tema. I colori di stato, da cui vengono gli scenari: `--success` `#047857`, `--danger` `#b91c1c`, `--warning` `#b45309` (quelli di oggi), `--neutral` `#475569`. Così ribassista, base e rialzista, visti da un deuterànope, distano almeno 8,4 a coppie: sopra il 7,4 di D-166, che la 08b2 § 6 prova anche in stampa.
- **I caratteri prima della stampa** (D-314). Le famiglie del tema di casa sono dichiarate in ogni tema, perché `globals.css` importa tutti i file di `app/themes/`; ma il browser scarica un carattere solo quando qualcosa lo usa, e a finestra di stampa aperta è tardi. `beforeprint`, che oggi serve a `report/web-update-card.tsx` per aprire la sua scheda, non può aspettare una promessa: resta com'è, e i caratteri si caricano prima. `lib/themes/print-fonts.ts` (solo browser):

```ts
/** The families app/print.css names. Written out, not read from HOME_THEME: a new home theme leaves the PDF as it is. */
export const PRINT_FONT_FAMILIES = ["<casa>-display", "<casa>-body"] as const;
/** Every @font-face entry of those families in document.fonts, all weights (family compared without its quotes); [] where document.fonts does not exist. */
export function printFontFaces(): FontFace[];
/** Calls load() on each of them; a file that fails does not reject. */
export function loadPrintFonts(): Promise<void>;
/** The only caller of window.print(): at once when every face is "loaded", else after loadPrintFonts() or 3 seconds, whichever comes first. */
export function printPage(): Promise<void>;
```

  `components/print-fonts.tsx` (`<PrintFonts />`, client, non rende niente, in `app/layout.tsx` accanto a `PwaRegister`) chiama `loadPrintFonts()` all'evento `load` della finestra, o subito se `document.readyState` è già `"complete"`: così anche una stampa dal menu del browser trova i file, su ogni pagina. I pulsanti chiamano `printPage()` al posto di `window.print()`: `download-pdf-button.tsx:10`, `deep-value-panel.tsx:483` e quello del consulente (23c); alla fine `git grep --untracked -n "window\.print()" -- app components lib` trova il codice del solo `lib/themes/print-fonts.ts`. Per cambiare i caratteri del PDF si cambiano le due righe `--font-*` di `print.css` e `PRINT_FONT_FAMILIES`, che un test tiene uguali.
- Via il blocco a parte di `.prose-report` (:68-87), che legge i token. **I selettori per classe (:39-59, :89-93) restano**, senza il prefisso `.print-report`, finché un componente porta classi slate: sono ciò che scurisce il testo chiaro sulla carta, nel report e nelle pagine di monitor. La 08b3 toglie i selettori slate; `.card` resta nella prima regola, perché la sua sfocatura non è un token. Fuori dal report la pagina ora è bianca, quindi anche i fondi scuri che la lista non ha diventano bianchi: `:is([class*="bg-slate-7"], [class*="bg-slate-8"], [class*="bg-slate-9"]):not(.print-report, .print-report *)`, con le stesse dichiarazioni del primo gruppo. Fuori dal report i testi con una tinta cablata (`text-emerald-400`, `text-red-400`…) restano nella tinta di oggi finché la 08b2 e la 08b3 non portano la pagina sui token.
- `lib/email-theme.ts`: `export const EMAIL_THEME = { bg, card, border, text, muted, soft, faint, accent, success, successBg, warning, warningBg, danger, verdict: { buy: { bg, fg }, watch: { bg, fg }, over: { bg, fg } } } as const;` coi valori di oggi di `lib/email.ts:27-31` e `:89-99`. I nomi che là non ci sono: `success` = `#10b981` (oggi `emerald`), `danger` = `#f43f5e` (oggi `rose`), `warning` = `#fcd34d` (il testo di WATCH, :29), `soft` = `#94a3b8` (:181, :202-204), `successBg` = `rgba(16,185,129,0.12)` (:240), `warningBg` = il colore ambra pieno che la 19a ha aggiunto a `C` per la riga «Analisi superata», col suo valore. L'elenco si completa su `lib/email.ts` di quel giorno: ogni altro colore aggiunto dalle spec precedenti (19a, 19b, 23d) passa in `EMAIL_THEME` col suo valore e un nome di ruolo. `email.ts` li legge tutti da lì e non ha più colori suoi.

## 5. Vincoli e trappole

- **Position-blind** e **il modello dichiara, il codice verifica**: nessun prompt e nessun controllo si toccano. La lingua salvata sull'account non cambia la lingua di un report già scritto.
- **`cookies()` nel layout rende dinamica ogni pagina**: oggi `/analyze`, `/login`, `/register` sono statiche. Atteso e accettato; `npm run build` prima e dopo, e l'elenco delle route nella pagina del collaudo.
- **`lib/auth.ts:20-22` e `app/api/auth/register/route.ts:36`, `:46` leggono e creano `User` senza `select`**: col codice nuovo su un database senza le tre colonne l'accesso fallisce («no such column»). La migrazione va su Turso prima del codice (regola 12); in produzione gira `main`, che non le legge.
- **Lo script in linea** è una stringa costante, senza dati dell'utente dentro; `next.config.ts` non ha una politica dei contenuti che lo blocchi.
- **`suppressHydrationWarning` solo su `<html>`**: lo script cambia `data-mode` prima dell'idratazione; ogni altro avviso d'idratazione resta un errore (la prova `expectCleanHydration` ascolta `console` e `pageerror`).
- **Le fotografie della suite visuale cambiano tutte**: i caratteri ora arrivano da casa e si vedono. Lo dichiara la pagina del collaudo.
- **`vitest.setup.ts:5-13` sostituisce globalmente `@/context/language-context`**: il finto guadagna `applyLanguage: vi.fn()`, perché nessun componente si rompa; `language-provider.test.tsx`, `theme-sync.test.tsx` e `settings-client.test.tsx` importano invece il contesto vero (`vi.unmock`), perché il finto crea una funzione nuova a ogni render, che non si può asserire, e conosce solo l'inglese.
- **`components/appearance-client.ts` tiene lettura e coda a livello di modulo**: i test che lo usano dal vero chiamano `vi.resetModules()` prima di ogni caso e importano con `await import(...)` il componente, il contesto e il client.
- **Niente marchi** (D-274) in nomi, file, commenti.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/themes-contract.test.ts` | ogni file di tema definisce ogni token del contratto nei due modi e nessun altro; i sei token con «=» in 08a1 § 4.3 (verdetti e scenari) sono l'alias scritto lì, nel file del tema e nel blocco di stampa; ciascuno dei tre token d'ornamento è letto da una regola di `globals.css`, e ciascuna delle tre classi (`.ornament-page`, `.ornament-header`, `.ornament-rule`) è usata da almeno un file di `app` o `components`; nessun `--shadow-*` vale `none`; `resolveAppearance` sui valori ignoti | un token mancante nel modo chiaro; un `--verdict-buy` con un valore suo; un `--shadow-card: none`; togliere `.ornament-header` da `page-header.tsx` |
| Puro | `__tests__/themes-contrast.test.ts` | per tema e modo: `--ink`, `--ink-muted`, `--ink-faint`, `--accent-ink`, `--ai-accent`, i quattro stati, i verdetti e gli scenari su `--bg`, `--surface`, `--surface-raised` ≥ 4,5 (sono tutti testo, anche a 12 px); stati e verdetti ≥ 4,5 anche sulla propria tinta al 15% stesa su `--surface`; `--ink-on-accent` su `--accent` e `--chart-axis` (le scritte degli assi) su `--surface` ≥ 4,5; `--line-strong`, `--accent`, le lenti e i segni dei grafici (`--chart-cat-*`, `--chart-pos`, `--chart-neg`, `--chart-neutral`, `--chart-cost`, `--chart-event-*`) su `--surface` ≥ 3; `--line`, `--scrim`, `--chart-grid` e `--chart-seq-*` non hanno soglia. Un `var(--…)` si risolve nello stesso blocco, qui e in `themes-state.test.ts`. Legge anche il blocco di stampa di `print.css`, con le stesse soglie sulle sue superfici bianche, tranne quella sulla tinta al 15%, che `--success` e `--warning` di stampa non raggiungono | un grigio troppo chiaro; uno stato a 3:1; un `--ai-accent` troppo chiaro; un `--ink-on-accent` scuro come `--accent` |
| Puro | `__tests__/themes-state.test.ts` | per tema e modo, in OKLCH: i token riservati nella loro famiglia (rosso 10–35°, ambra 45–95°, verde 135–170°, neutro con croma ≤ 0,05), anche coi valori di stampa di `print.css`; l'accento ad almeno 25° di tinta da `--danger` e da `--success` (esente con croma < 0,04); i sei colori di categoria a distanza OKLab ≥ 0,10 a coppie; le tre lenti a distanza OKLab ≥ 0,10 fra loro e da ciascuno dei tre scenari; `--chart-neutral` a distanza OKLab ≥ 0,10 da `--scenario-base`. Le distanze si misurano in ciascun modo di ogni tema; sui valori di stampa solo l'ultima. Nessuna soglia per un tema solo | un tema che usa il verde come accento; una lente col rosso del ribassista; un `--chart-neutral` uguale a `--neutral`, in un modo o in stampa |
| Puro | `__tests__/theme-boot-script.test.ts` (jsdom, `matchMedia` sostituito) | eseguito lo script con `data-mode="dark"`, scrivere `system` sull'attributo lo riporta a `light` o `dark` con `data-mode-choice="system"`, e un cambio del sistema dopo viene seguito; scrivere `dark` toglie `data-mode-choice` | togliere l'osservatore; togliere `takeRecords()` |
| Puro | `__tests__/print-css.test.ts`, `email-theme.test.ts` | `print.css` ridefinisce ogni token, col selettore `:root[data-theme][data-mode], :root [data-theme][data-mode], .print-report`, e i selettori slate non hanno il prefisso `.print-report`; `--font-display` e `--font-body` cominciano con le due famiglie di `PRINT_FONT_FAMILIES`, nell'ordine, e ciascuna ha un `@font-face` in un file di `app/themes/` che `globals.css` importa; `--shadow-card` e `--shadow-pop` valgono `0 0 #0000`; i colori del verdetto nell'email vengono da `EMAIL_THEME`, e `lib/email.ts` non contiene colori esadecimali né `rgba(` | tornare a `:root` da solo; un `--font-body` di stampa con la sola pila di sistema; una famiglia rinominata nel file del tema |
| Componente | `__tests__/print-fonts.test.tsx` (`document.fonts` e `window.print` sostituiti) | con due pesi del tema di casa non caricati e un carattere di un altro tema, `<PrintFonts />` chiama `load()` su tutti e due i pesi e non sull'altro, dopo l'evento `load`; il clic su `DownloadPdfButton` stampa solo quando i due pesi sono arrivati, subito se lo erano già, dopo 3 secondi se uno non risponde, e stampa anche se uno fallisce; senza `document.fonts` stampa subito; `window.print()` è chiamato solo in `lib/themes/print-fonts.ts` (il test legge i `.ts` e `.tsx` di `app`, `components`, `lib`) | chiamare `window.print()` senza aspettare; togliere a `<PrintFonts />` la chiamata a `loadPrintFonts()`; caricare solo il primo peso; togliere il limite dei 3 secondi; un `window.print()` rimasto in `deep-value-panel.tsx` |
| Puro | `__tests__/tailwind-prose-config.test.ts` (esiste) | il secondo caso («keeps the Tailwind 3 gray palette…») si riscrive: ogni valore `--tw-prose-*` di `DEFAULT` e di `report` cita un token del contratto, e nessuno è un colore scritto a mano | un esadecimale rimasto |
| Route | `__tests__/settings-appearance-route.test.ts` | 401 senza `Set-Cookie`; `GET` scrive un cookie per ogni colonna piena; una colonna `null` toglie `sfa_theme` e `sfa_mode` e non tocca `sfa_language`; `PATCH` scrive colonne e cookie; un tema ignoto → 400; `null` azzera | un `null` che azzera la lingua |
| Componente | `__tests__/language-provider.test.tsx`, `theme-sync.test.tsx`, `settings-client.test.tsx` (sostituiscono `next-auth/react`) | parte dalla lingua del server; senza sessione nessun `PATCH`; la chiave vecchia di `localStorage` diventa il cookie; la scelta fatta durante una lettura in volo resta e il suo `PATCH` parte dopo; un account senza lingua riceve quella del dispositivo; una lettura che non risponde dà `{}` dopo 3 secondi e la coda va avanti; un `PATCH` che non risponde dà `false` dopo 3 secondi, `settingsNotSaved` compare e il `PATCH` in coda dietro di lui parte; su `pagehide` con una scelta in coda parte un `PATCH` con `keepalive`; l'uscita con un `GET` in volo lo interrompe prima di togliere i cookie; le quattro sezioni salvano; l'interruttore delle email ha la pista `bg-accent` da acceso e `bg-line-strong` da spento, e il pallino `bg-surface-raised`; un ciclo su `THEME_IDS`: in `/settings`, resa con `LanguageProvider` in inglese e poi in italiano, una scheda per tema col suo nome in quella lingua, e il clic manda un `PATCH` con quell'id (`fetch` sostituito, `appearance-client` vero); con `PATCH` a 500 compare `settingsNotSaved` e «Riprova» ripete la richiesta | la risposta vecchia che sovrascrive; ignorare il `false` di `saveAppearance`; una scheda senza il nome del tema; togliere l'ascolto di `pagehide`; togliere il tempo massimo del `PATCH`; la stessa pista da acceso e da spento |
| Componente | `__tests__/advisor-scroll.test.tsx`, `__tests__/portfolio-history-chart.test.tsx` (Recharts sostituito) | col movimento ridotto il consulente chiama `scrollIntoView` con `behavior: "auto"`; nel grafico del portafoglio ogni `<Line>` riceve `isAnimationActive={false}` (`document.getAnimations()` non vede né l'uno né l'altro) | rimettere `"smooth"` fisso; togliere `isAnimationActive` |
| e2e | `e2e/theme.boot.spec.ts` | senza sessione, su `/login`, un ciclo su `THEME_IDS` e sui due modi, un test per coppia, coi cookie di quel tema e di quel modo e ogni volta su un sistema nel modo opposto (scuro su sistema chiaro, chiaro su sistema scuro): l'attributo c'è prima del `body`, ogni fotogramma ha quel tema e quel modo, nessun errore d'idratazione, il `theme-color` attivo è il `chrome` di quel tema in quel modo; il meta `apple-mobile-web-app-status-bar-style` vale `default`. Con l'account su `mode: "dark"` e il sistema chiaro (`colorScheme: "light"`): dopo l'accesso da un contesto nuovo `data-mode` è `dark` dal primo fotogramma; con due contesti già entrati, la scelta fatta nel primo arriva al secondo alla prima apertura; dopo l'uscita `/` e `/login` hanno `<html data-mode="light">`, i cookie `sfa_theme` e `sfa_mode` non ci sono più e `sfa_language` resta | scrivere il cookie dopo la navigazione; togliere lo script dal `<head>` e metterlo in fondo al `<body>` |
| e2e | `e2e/pages.spec.ts` (gira in `ci:local`), con `getComputedStyle` | `/settings` si apre e ha le quattro sezioni; nel modo chiaro il fondo del contenitore di `/watchlist` è il `--bg` scuro del tema di casa e quello della scheda nella finestra di una posizione in `/portfolio` è il suo `--surface` scuro, mentre la barra è chiara; `/settings` sotto `page.emulateMedia({ media: "print" })` dal modo scuro ha fondo bianco e testo a contrasto ≥ 4,5; su `/portfolio` e sull'analisi `e2e_an_panel`, con un foglio aggiunto dal test (`page.addStyleTag`, `[data-theme][data-mode] { --font-display: serif; --font-body: serif }`) che fa la parte di un altro tema, il titolo e il testo hanno `font-family` `serif` a schermo e in stampa quella del tema di casa, e in `document.fonts` tutti i pesi delle famiglie di `PRINT_FONT_FAMILIES` sono `"loaded"`; con `reducedMotion: "reduce"` il collegamento a `/settings` nella barra, che ha la classe `transition`, ha `transition-duration` calcolata sotto 0,001 s (senza riduzione è sopra 0,1 s) e nessuna animazione è attiva | togliere `UnportedDark` da `/watchlist`; il blocco di stampa su `:root` da solo; togliere `--font-body` dal blocco di stampa; togliere la regola `prefers-reduced-motion` |
| Fotografie | `e2e/visual.spec.ts` (non è un cancello) | solo le immagini: la cornice nei due modi, `/settings`, la sua stampa | nessuna |

**Il modo distingue, finché il tema è uno.** Il registro qui ha un tema solo e `data-theme` ha un solo valore possibile: le prove dell'accesso, dei due contesti e dell'uscita guardano il modo. La prova del primo fotogramma cicla su `THEME_IDS`; negli altri casi il tema si prende dal registro: quando ce n'è più d'uno, usano anche il primo diverso da `HOME_THEME`. Un tema nuovo non chiede di toccare il test (08c § 6).

**Come una prova e2e sceglie il modo.** La prova del primo fotogramma coi soli cookie si fa senza sessione (`test.use({ storageState: { cookies: [], origins: [] } })`, come `e2e/auth.spec.ts:9`) su `/login`: con una sessione `ThemeSync` rileggerebbe l'account vuoto e toglierebbe il cookie. Le prove e le fotografie della cornice, di `/watchlist`, di `/portfolio` e della stampa lasciano l'account vuoto e scelgono il modo del sistema (`page.emulateMedia({ colorScheme })`). Dove serve una scelta salvata (accesso da un contesto nuovo, due contesti già entrati, uscita) si scrive sull'account con un `PATCH /api/settings/appearance` mandato da una richiesta che ha una sessione sua (`playwright.request.newContext({ baseURL: E2E_BASE_URL, storageState: STORAGE_STATE.userA })`, come `e2e/authorization.spec.ts:34`), mai con `page.request`: dopo l'uscita la pagina non ha più la sessione e il ripristino darebbe 401. Un `afterEach` rimette `theme` e `mode` a `null` con la stessa richiesta, controlla che la risposta sia 200, e gira anche se il test fallisce: database e utenti sono comuni a tutta la suite.

`playwright.config.ts:77`: il progetto `e2e` prende i file da un'espressione chiusa, che diventa `testMatch: /(auth|authorization|pages|theme\.boot)\.spec\.ts$/` (e il commento a :16), o il file nuovo non gira mai.

## 7. Il collaudo

- **A**: `ci:local` verde, e la pagina dice quanti test ha eseguito `theme.boot.spec.ts` (zero è un difetto); `npm run build` e l'elenco delle route statiche e dinamiche; fotografie **prima** di ogni pagina dell'elenco della 08a1 § 4.1, rifatte a inizio sessione.
- **Dopo**: la cornice nel tema di casa, chiaro e scuro, a 1280 e 390; `/settings` nelle quattro sezioni; l'accesso da un contesto nuovo; la stampa di un'analisi e l'email resa senza invio, identiche a prima nella struttura e neutre; la stampa di `/settings` e di `/portfolio` dal modo scuro, chiare e coi caratteri del tema di casa.
- **Atteso**: le pagine non ancora portate (home, analisi, monitor, consulente) restano scure anche nel modo chiaro, finestre comprese, e leggibili, anche se non ancora belle; la cornice segue il modo. Ogni punto dove un testo non si legge è un difetto di questa sessione. Eccezione: in stampa, fuori dal report, i testi con una tinta cablata restano nella tinta di oggi, chiara sul bianco (§ 4.6). La pagina del collaudo dichiara due differenze attese del PDF di un'analisi: il carattere cambia, da Space Grotesk e Manrope a quelli del tema di casa (D-314); grassetti e link del report passano dal viola (`#6d28d9`) all'azzurro dell'accento di stampa (`#0369a1`).
- **Impatto su chi usa l'app**: l'aspetto cambia; compaiono chiaro, scuro e sistema; le impostazioni hanno una pagina; la lingua non «salta» più all'apertura; il PDF di un'analisi cambia carattere e il colore di grassetti e link.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso, col suo sì; e un telefono vero, con l'app installata: la barra di stato si legge nel modo chiaro e nel modo scuro, anche quando il modo scelto è l'opposto di quello del telefono.

## 8. Messa in esercizio

1. La migrazione `…_user_appearance` (tre colonne: additiva), **prima** del codice. 2. `PRAGMA table_info("User")`.

## 9. Documentazione

- `doc/guide/shell.md`: la sezione «Themes» (il registro, i file, il primo disegno, i cookie, chi vince, la pagina delle impostazioni, stampa ed email neutre, i caratteri della stampa, chi li carica e le righe da cambiare per averne altri, le prove; e, finché ci sono, gli alias vecchi e `UnportedDark`), circa +40 righe (tetto 400); :15 (l'ingranaggio porta a `/settings`) e :16 (la lingua: bandierina solo per chi non è entrato, cookie `sfa_language`, account).
- `AGENTS.md` (saldo zero): § Directory Structure, nelle righe dei gruppi (`app/settings/`, `app/themes/`, `lib/themes/`, `lib/email-theme.ts`, `public/fonts/`, `public/themes/`, i componenti nuovi; via `ai-preferences-modal`); § LocalStorage Keys (`sfa:language` si legge una volta sola e poi si toglie); § API Route Pattern (`/api/settings/appearance`, GET/PATCH); § Internationalisation: la lingua dal server; § Design System: i token di ruolo al posto delle classi; § Recharts Patterns (:402: i token di stampa li ridefinisce `print.css` su ogni elemento che porta il tema, non solo su `.print-report`); gotcha 27 (:472), che diventa: fuori da `.print-report` la pagina e le classi slate stampano chiare, ma le regole d'impaginazione no, e una tinta cablata resta com'è finché la pagina non è sui token.
- `doc/guide/valutazione.md`: :127 (la stampa: `printPage()` al posto di `window.print()`, i token di stampa su tutta la pagina, i caratteri del tema di casa, grassetti e link del report nell'accento), :321 (le preferenze AI stanno in `/settings`), § 7 gotcha 27 (:337, come in `AGENTS.md`). `WORKFLOW.md § 3`: `/settings` fra le pagine che contano; un tema, due modi; l'italiano da `/settings` o dal cookie `sfa_language` (la bandierina c'è solo per chi non è entrato). `README.md`:240 («Dark theme UI»). `DESIGN.md` **non** si tocca (08b3). `SETUP.md`: niente.
- `CLAUDE.md`: una riga in «Current Features», `| **Settings and themes** (`/settings`) | How does the app look, which AI runs, which notices arrive, in which language? | shell.md § Themes |` (circa +140 caratteri); `/settings` in «Architecture» › Frontend (circa +15); § Known Issues invariato (il pavimento dei browser resta); «Last Updated» sostituita, entro 1.100 caratteri. Saldo atteso circa +155 sulla misura d'inizio sessione, più o meno la differenza di «Last Updated».
- `Draft Release Temp.md`: la voce sui temi nasce qui; le spec dopo la aggiornano, non ne aggiungono un'altra.
- Indice: C-46 nasce qui (C-22 è superata nei punti che riscrive); riga C3.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Le pagine dell'analisi sui token | 08b2 |
| Le pagine di monitor e consulente, l'accessibilità con gli strumenti, `DESIGN.md` | 08b3 |
| Gli altri otto temi | 08c |
| L'email in inglese; gli avvisi scelti tipo per tipo | chiusi per scelta (§ 3) |

---

`/implementa doc/evoluzioni/08b1-fondamenta.md` · Fable 5.2 · high · L · (`high`: D-158, D-295) le fondamenta visive di tutta l'app: un contratto di token, un meccanismo che attraversa layout, cookie e account, una pagina nuova e un tema intero da costruire dal suo foglio.
