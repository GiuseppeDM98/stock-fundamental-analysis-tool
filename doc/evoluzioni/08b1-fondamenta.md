# 08b1 — Le fondamenta dei temi: i token, il meccanismo, la pagina delle impostazioni, il tema di casa

> **Stato**: da implementare (scritta il 2026-12-26; dalla divisione della 08b, T-242; il file di prima è in `git log -- doc/evoluzioni/08b-redesign-build.md`). Numeri di riga al commit `7a351fb`.
> **Dipende da**: 08a2 unita (il tema di casa scelto, il suo foglio `.impeccable/themes/<id>.md`, i file dei caratteri), 08a1 unita (il contratto dei token, C-45). **La usano**: 08b2, 08b3, 08c.
> **Il riferimento** per il meccanismo è net-worth-tracker (sola lettura): `doc/guide/temi.md`, il registro dei temi, lo script che applica il tema prima del primo disegno, `e2e/shellBoot.ts` (`expectThemeOnFirstFrame`, `expectCleanHydration`, `expectBrowserChromeFollowsTheme`), `__tests__/colorTheme*.test.ts`.

## 1. Il problema oggi

1. **Niente nel codice sa che cos'è un tema**: nessun attributo sul documento, nessun `color-scheme`, nessun blocco chiaro (`app/globals.css`); `app/layout.tsx` (59 righe) è sincrono, senza script, senza `cookies()`, con `<html lang="en">` fisso (:47) e `themeColor: "#0f172a"` (:29).
2. **I token non bastano e i componenti li scavalcano** (08a1 § 1): tredici variabili, 967 classi di tavolozza dirette.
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
| B3 | Tema, modo e lingua si scelgono in `/settings`, sono salvati sull'account e seguono l'owner su ogni dispositivo, anche su uno già entrato (si riallinea all'apertura); la pagina raccoglie anche AI e avvisi | route test; e2e a due contesti |
| B4 | In ogni tema e modo: contrasto del testo ≥ 4,5 e dell'interfaccia ≥ 3; i colori di stato nella famiglia riservata; i colori di categoria dei grafici distinguibili | `__tests__/themes-contrast.test.ts`, `themes-state.test.ts` |
| B5 | La stampa e l'email sono uguali in ogni tema | `__tests__/print-css.test.ts`, `email-theme.test.ts`; visual di stampa |
| B6 | Con «riduci animazioni» niente si muove | e2e con `reducedMotion: "reduce"` |
| B7 | La cornice dell'app (barra, intestazioni di pagina, schede, pulsanti, campi, accesso e registrazione, impostazioni, campanella) usa solo token | i due comandi sotto la tabella: vuoti |
| B8 | Nessun carattere viene da un host esterno | `git grep -n "fonts.googleapis" -- app components` vuoto |

I comandi di B7. Il primo (la seconda espressione trova gli alias vecchi di § 4.2):

```bash
git grep --untracked -nE -e "-(slate|gray|sky|violet|red|amber|emerald|rose|blue|fuchsia|indigo)-[0-9]|\[#[0-9a-fA-F]{3,8}" -e "(text|bg|border)-(muted|card)([^a-z-]|$)" -- \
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

- **Dell'owner**: D-273 (chiaro e scuro per ogni tema, un'impostazione che segue il sistema; il tema si sceglie in una pagina sua e segue l'owner su ogni dispositivo), D-275 (stampa ed email non cambiano col tema; il movimento rispetta «riduci animazioni»; lo tengono dei test), D-281 (quello di casa lo vede chi non ha scelto), D-282 (la pagina delle impostazioni raccoglie tutto: aspetto, AI, avvisi, lingua), D-54 (qui i token di stampa, § 4.6; i selettori per classe slate li toglie la 08b3 § 4.5), D-166 (la soglia degli scenari, qui sui valori di stampa), D-55, D-56, il tema di casa scelto nella 08a2.
- **Adottate, ribaltabili**: T-241 (attributo sul documento, registro tipizzato, script prima del primo disegno, le prove; un cookie letto dal server; tre colonne su `User`), T-242 (questa è la prima delle tre parti della build).
- **Adottate qui, ribaltabili** (T-277):
  - **Una colonna vuota vuol dire «non ha scelto»**: chi non ha scelto vede il tema di casa e il modo del sistema. Così cambiare il tema di casa non chiede una migrazione.
  - **L'account vince sul dispositivo**: all'accesso e a ogni apertura con una sessione i cookie si riscrivono da ciò che è salvato; una scelta fatta in `/settings` scrive account e cookie insieme. Chi non è entrato vede il tema di casa e può cambiare solo la lingua: l'uscita toglie i cookie di tema e modo (una sessione scaduta da sé li lascia fino al prossimo accesso: accettato). La lingua fa eccezione quando l'account non ne ha una: vale quella del dispositivo, che si salva sull'account.
  - **Una richiesta d'aspetto per volta**: lettura e salvataggi dell'aspetto passano da una coda sola nel browser, così l'ultimo `Set-Cookie` è sempre quello dell'ultima scelta.
  - **Le pagine non ancora portate restano scure in ogni modo**, dentro un contenitore proprio (§ 4.5), fino alla spec che le porta: le loro classi chiare non si leggerebbero su una superficie chiara.
  - **Le soglie dei colori sono numeri** (§ 6, `themes-contrast.test.ts` e `themes-state.test.ts`), le stesse della lista di controllo della 08a2 § 4.3.
  - **Nessuna libreria nuova per i temi**: lo script è nostro, di poche righe.
  - **I caratteri sono file del repo** (`public/fonts/<tema>/`, dalla 08a2, con la licenza accanto), dichiarati con `@font-face` nel file del tema: il browser scarica solo quelli del tema attivo.
  - **L'email resta in italiano** e con una tavolozza sua, fissa.
  - **In stampa tutta la pagina è chiara e neutra**, non solo il report.
  - **Quali avvisi ricevere per email non si sceglie tipo per tipo**: resta l'interruttore unico di oggi (D-267 dice già quali partono).

## 4. La soluzione

### 4.1 Lo schema

`User` guadagna `theme String?`, `colorMode String?`, `language String?`. `npx prisma migrate dev --name user_appearance` (tre `ADD COLUMN`).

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

(`<casa>` è l'id scelto dall'owner nella 08a2.) `lib/themes/contract.ts`: `THEME_TOKENS`, l'elenco dei nomi di C-45, da cui i test leggono.

`app/themes/<id>.css`: `@font-face` dei suoi caratteri; `[data-theme="<id>"][data-mode="light"] { … }` e `[data-theme="<id>"][data-mode="dark"] { … }` con **ogni** token del contratto e `color-scheme`; `--ceremony` è il valore di `animation` della cerimonia del foglio del tema, coi `@keyframes` nello stesso file (il loro nome comincia con l'id del tema, perché i file dei temi si caricano tutti; l'ultimo fotogramma è lo stato fermo). `app/globals.css`: via l'`@import` di Google (:1), il gradiente del `body` (:152-155) e l'ombra cablata di `.card` (:165) diventano token; `@theme inline` (:22-34) mappa i token nuovi sulle utility (`--color-surface: var(--surface)` e così via: `bg-surface`, `text-ink-muted`, `border-line`); `rounded-sm`, `rounded-md` e `rounded-lg` leggono già `var(--radius-*)` di Tailwind 4, che il file del tema ridefinisce fuori dai layer: cambia anche l'angolo delle pagine non portate (atteso); `--font-display` e `--font-body` restano nel blocco `@theme` non in linea (:38-56: le utility li citano come variabili, quindi il file del tema li ridefinisce); le tinte coi modificatori (`bg-success/15`).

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

- `app/layout.tsx` diventa asincrono: `const jar = await cookies()`; `resolveAppearance(jar.get("sfa_theme")?.value, jar.get("sfa_mode")?.value)`; la lingua da `sfa_language` (`en` se manca). `<html lang={language} data-theme={theme} data-mode={mode} suppressHydrationWarning>`. Nel `<head>`, quindi prima del `<body>` e di ogni disegno, uno script in linea (una stringa costante, `lib/themes/boot-script.ts`): se `data-mode` è `system` lo sostituisce con `dark` o `light` secondo `matchMedia("(prefers-color-scheme: dark)")` e tiene la scelta in `data-mode-choice="system"`; ascolta il cambio del sistema e agisce solo finché quell'attributo c'è. L'ordine fra lo script e i fogli di stile lo decide Next e non conta. **La prima cosa da provare**: `npm run build`, poi l'HTML servito di `/login`; lo script deve stare prima di `<body`. Se Next lo mette dopo, diventa il primo figlio del `<body>`, prima di `NavBar`: anche lì gira prima che qualcosa si disegni.
- **Il colore della cornice del browser**: `export const viewport` (`app/layout.tsx:28-31`) diventa `export async function generateViewport()`, che legge gli stessi cookie e tiene `viewportFit: "cover"`. Il `themeColor` sono sempre due voci, con `media` chiaro e scuro: ciascuna col suo `chrome` se il modo è `system`, tutte e due col `chrome` del modo scelto se è `light` o `dark` (il `media` segue il sistema, non la scelta). Così al cambio basta aggiornare il `content` dei due meta. `app/manifest.ts` prende `THEMES[HOME_THEME].chrome[THEMES[HOME_THEME].bornIn]` per `background_color` e `theme_color`.
- **I provider**: in `app/layout.tsx:49-54` `SessionProvider` passa all'esterno di `LanguageProvider` (oggi è dentro, e `useSession()` lì fallirebbe); `components/session-provider.tsx` non legge la lingua. `ThemeSync` sta dentro tutti e due.
- `components/appearance-client.ts` (solo browser), l'unico che parla con la route dell'aspetto; una coda sola, una richiesta per volta:

```ts
export type Appearance = { theme: ThemeId | null; mode: ColorMode | null; language: Language | null };
/** Attributes on <html> and the content of the two theme-color metas; `system` resolves as the boot script does. */
export function applyAppearance(theme: ThemeId, mode: ColorMode): void;
/** One GET per page load, shared by whoever asks. The fields chosen since it left are dropped from the answer; {} on an error. */
export function loadAppearance(): Promise<Partial<Appearance>>;
/** Writes the cookies at once, then queues the PATCH behind whatever is in flight. False when it was not saved. */
export function saveAppearance(patch: Partial<Appearance>): Promise<boolean>;
/** Drops sfa_theme and sfa_mode (Max-Age=0); the language stays. */
export function clearAppearanceCookies(): void;
```

- `LanguageProvider({ initialLanguage })` (`context/language-context.tsx`): parte dalla lingua del server; `setLanguage` scrive in ogni caso il cookie e, se `useSession().status` non è `"unauthenticated"`, chiama `saveAppearance({ language })` (mentre lo stato è ancora `"loading"` un 401 si ignora); il contesto guadagna `applyLanguage(lang)`, che cambia la lingua senza salvarla. La chiave `sfa:language` di `localStorage` si legge una volta sola, in un effetto, se il cookie manca: diventa il cookie e la lingua della pagina, e poi si toglie.
- I cookie: `sfa_theme`, `sfa_mode`, `sfa_language`; un anno, `SameSite=Lax`, `Path=/`, non `HttpOnly` (li scrive e li toglie anche il browser).
- `components/login-form.tsx:24-37`: dopo `signIn` riuscito e **prima** di `window.location.href`, `await loadAppearance()`: la risposta riscrive i cookie dall'account. Così la pagina che si ricarica nasce già giusta. Un errore di quella lettura non ferma l'accesso.
- **L'uscita**: i due `signOut` di `nav-bar.tsx` (:179, :275) passano da una funzione sola, che chiama prima `clearAppearanceCookies()`: chi è uscito rivede il tema di casa, nella sua lingua.
- `components/theme-sync.tsx` (client, nel layout): appena la sessione è `"authenticated"`, una volta per caricamento, `loadAppearance()`; se la risposta differisce da ciò che il documento porta, `applyAppearance` e `applyLanguage`. Serve a un dispositivo già entrato, che non ripassa dall'accesso. Se la risposta dice `language: null` e il dispositivo ne ha una (`sfa_language` c'è), la salva con `saveAppearance({ language })`: chi oggi ha l'italiano in `localStorage` non lo perde.
- Quando `/settings` cambia tema o modo: `applyAppearance` subito, poi `saveAppearance`; una scelta fatta mentre una lettura è in volo non viene sovrascritta dalla risposta vecchia, e il suo `PATCH` parte dopo la fine di quel `GET` (il riferimento ha una prova simile: `colorThemeSync.test.tsx`).
- `<MotionConfig reducedMotion="user">` attorno all'app; in `globals.css`: `@media (prefers-reduced-motion: reduce) { *, ::before, ::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }`.

### 4.4 Le impostazioni

- `app/api/settings/appearance/route.ts`: `GET` → `{ theme, mode, language }` dall'account (i vuoti restano `null`) e i `Set-Cookie`: una colonna piena scrive il suo cookie; una colonna `null` toglie `sfa_theme` o `sfa_mode` (`Max-Age=0`) e lascia `sfa_language` com'è. `PATCH` `{ theme?: ThemeId | null, mode?: ColorMode | null, language?: "en" | "it" }` → scrive le colonne date e i loro cookie, con la stessa regola per `null`. 401 senza sessione. La route entra nell'elenco dei 401 di `e2e/authorization.spec.ts` e in `WARM_UP_PATHS` di `e2e/global-setup.ts`.
- `app/settings/page.tsx` è un componente server: senza sessione `redirect("/login")`, come `app/watchlist/page.tsx`; legge `User` con un `select` (`theme`, `colorMode`, `language`, `watchlistEmail`, `watchlistEnabled`) e l'AI con `resolveAiSettings(userId, undefined, DEFAULT_AI_SETTINGS)` (`lib/ai/ai-preferences.ts:29`, che normalizza già modello ed effort), e passa tutto come prop: indirizzo e interruttore degli avvisi oggi si leggono solo da `GET /api/watchlist`, perché `/api/watchlist/settings` ha il solo `PATCH`. `/settings` entra nel ciclo delle pagine protette di `e2e/auth.spec.ts` e in `WARM_UP_PATHS`.
- `components/settings-client.tsx`, quattro sezioni:
  - **Aspetto**: una scheda per tema del registro (il nome, un'anteprima fatta coi suoi token: tre superfici, l'accento, un titolo nel suo carattere, un verdetto), con «tema di casa» su quello di default; sotto, chiaro, scuro, sistema.
  - **AI**: i due menu di `AiSettingsControl` (modello, effort), salvati con `PATCH /api/settings/ai`.
  - **Avvisi**: l'indirizzo e l'interruttore dell'email (oggi `watchlist-client.tsx:510-556`, `PATCH /api/watchlist/settings`); la frase che dice quali avvisi partono per email (19b, 23d).
  - **Lingua**: italiano, inglese.
- `nav-bar.tsx`: l'ingranaggio diventa un collegamento a `/settings` (con `aria-label` dal dizionario); la bandierina della lingua resta solo per chi non è entrato. `ai-preferences-modal.tsx` si cancella. Il pannello delle impostazioni di `/watchlist` si toglie e lascia un collegamento; «Esegui ora» resta lì. `isNavActive` non cambia.

### 4.5 La cornice sui token

`app/layout.tsx:48` (`text-slate-100`, che diventa `text-ink`), `components/nav-bar.tsx` (16 righe con classi di tavolozza; `bg-[#070d19]` a :119 e :240), `page-header.tsx`, `disclaimer-banner.tsx`, `ticker-search.tsx`, `login-form.tsx`, `register-form.tsx`, `ai-settings-control.tsx`, `notification-bell.tsx` (19b), `next-step-card.tsx` (23b), le utility di `globals.css` (`.card`, `.tap`, `.rtable` anche nel suo `var(--muted)` a :242, i pulsanti e i campi), `tailwind.config.ts` (`reportColors` e `PROSE_GRAY_V3` sui token). In questi file anche `text-muted` e `bg-card` diventano `text-ink-muted` e `bg-surface`. Le emoji di questi file diventano icone SVG in linea `aria-hidden` (D-53). Il resto delle pagine si porta nella 08b2 e nella 08b3: fino ad allora convivono token e classi vecchie, e `app/tailwind-v3-palette.css` resta.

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

- `app/print.css`: un blocco di token solo, `@media print { :root[data-theme][data-mode], :root [data-theme][data-mode], .print-report { <ogni token del contratto con un valore chiaro e neutro, fisso>; color-scheme: light } }`, più le regole d'impaginazione di oggi (:95-135). Il selettore con gli attributi serve: `:root` da solo vale meno di `[data-theme][data-mode]` del file del tema e perderebbe; il secondo copre il contenitore di § 4.5. `.print-report` non ridefinisce più `--chart-1..4` (:32-34): lo fanno gli alias di § 4.2. I colori di stato, da cui vengono gli scenari: `--success` `#047857`, `--danger` `#b91c1c`, `--warning` `#b45309` (quelli di oggi), `--neutral` `#475569`. Così ribassista, base e rialzista, visti da un deuterànope, distano almeno 8,4 a coppie: sopra il 7,4 di D-166, che la 08b2 § 6 prova anche in stampa.
- Via il blocco a parte di `.prose-report` (:68-87), che legge i token. **I selettori per classe (:39-59, :89-93) restano**, senza il prefisso `.print-report`, finché un componente porta classi slate: sono ciò che scurisce il testo chiaro sulla carta, nel report e nelle pagine di monitor. Li toglie la 08b3. Fuori dal report la pagina ora è bianca, quindi anche i fondi scuri che la lista non ha diventano bianchi: `:is([class*="bg-slate-7"], [class*="bg-slate-8"], [class*="bg-slate-9"]):not(.print-report, .print-report *)`, con le stesse dichiarazioni del primo gruppo. Fuori dal report i testi con una tinta cablata (`text-emerald-400`, `text-red-400`…) restano nella tinta di oggi finché la 08b2 e la 08b3 non portano la pagina sui token.
- `lib/email-theme.ts`: `export const EMAIL_THEME = { bg, card, border, text, muted, soft, faint, accent, success, successBg, warning, danger, verdict: { buy: { bg, fg }, watch: { bg, fg }, over: { bg, fg } } } as const;` coi valori di oggi di `lib/email.ts:27-31` e `:89-99`. I nomi che là non ci sono: `success` = `#10b981` (oggi `emerald`), `danger` = `#f43f5e` (oggi `rose`), `warning` = `#fcd34d` (il testo di WATCH, :29), `soft` = `#94a3b8` (:181, :202-204), `successBg` = `rgba(16,185,129,0.12)` (:240). `email.ts` li legge tutti da lì e non ha più colori suoi.

## 5. Vincoli e trappole

- **Position-blind** e **il modello dichiara, il codice verifica**: nessun prompt e nessun controllo si toccano. La lingua salvata sull'account non cambia la lingua di un report già scritto.
- **`cookies()` nel layout rende dinamica ogni pagina**: oggi `/analyze`, `/login`, `/register` sono statiche. Atteso e accettato; `npm run build` prima e dopo, e l'elenco delle route nella pagina del collaudo.
- **`lib/auth.ts:20-22` e `app/api/auth/register/route.ts:36`, `:46` leggono e creano `User` senza `select`**: col codice nuovo su un database senza le tre colonne l'accesso fallisce («no such column»). La migrazione va su Turso prima del codice (regola 12); in produzione gira `main`, che non le legge.
- **Lo script in linea** è una stringa costante, senza dati dell'utente dentro; `next.config.ts` non ha una politica dei contenuti che lo blocchi.
- **`suppressHydrationWarning` solo su `<html>`**: lo script cambia `data-mode` prima dell'idratazione; ogni altro avviso d'idratazione resta un errore (la prova `expectCleanHydration` ascolta `console` e `pageerror`).
- **Le fotografie della suite visuale cambiano tutte**: i caratteri ora arrivano da casa e si vedono. Lo dichiara la pagina del collaudo.
- **`vitest.setup.ts:5-13` sostituisce globalmente `@/context/language-context`**: i test del provider lo importano dal vero.
- **Niente marchi** (D-274) in nomi, file, commenti.
- **Migrazioni** (regola 12): additiva; su Turso a fine sessione col sì.

## 6. I test

| Livello | File | Che cosa prova | La mutazione che lo rende rosso |
|---|---|---|---|
| Puro | `__tests__/themes-contract.test.ts` | ogni file di tema definisce ogni token del contratto nei due modi e nessun altro; `resolveAppearance` sui valori ignoti | un token mancante nel modo chiaro |
| Puro | `__tests__/themes-contrast.test.ts` | per tema e modo: `--ink`, `--ink-muted`, `--ink-faint`, `--accent-ink`, i quattro stati, i verdetti e gli scenari su `--bg`, `--surface`, `--surface-raised` ≥ 4,5 (sono tutti testo, anche a 12 px); stati e verdetti ≥ 4,5 anche sulla propria tinta al 15% stesa su `--surface`; `--ink-on-accent` su `--accent` e `--chart-axis` (le scritte degli assi) su `--surface` ≥ 4,5; `--line-strong`, `--accent`, le lenti e i segni dei grafici (`--chart-cat-*`, `--chart-pos`, `--chart-neg`, `--chart-neutral`, `--chart-cost`, `--chart-event-*`) su `--surface` ≥ 3; `--line`, `--chart-grid` e `--chart-seq-*` non hanno soglia | un grigio troppo chiaro; uno stato a 3:1 |
| Puro | `__tests__/themes-state.test.ts` | per tema e modo, in OKLCH: i token riservati nella loro famiglia (rosso 10–35°, ambra 45–95°, verde 135–170°, neutro con croma ≤ 0,05), anche coi valori di stampa di `print.css`; l'accento ad almeno 25° di tinta da `--danger` e da `--success` (esente con croma < 0,04); i sei colori di categoria a distanza OKLab ≥ 0,10 a coppie. Nessuna soglia per un tema solo | un tema che usa il verde come accento |
| Puro | `__tests__/print-css.test.ts`, `email-theme.test.ts` | `print.css` ridefinisce ogni token, col selettore `:root[data-theme][data-mode], :root [data-theme][data-mode], .print-report`, e i selettori slate non hanno il prefisso `.print-report`; i colori del verdetto nell'email vengono da `EMAIL_THEME`, e `lib/email.ts` non contiene colori esadecimali né `rgba(` | tornare a `:root` da solo |
| Puro | `__tests__/tailwind-prose-config.test.ts` (esiste) | il secondo caso («keeps the Tailwind 3 gray palette…») si riscrive: ogni valore `--tw-prose-*` di `DEFAULT` e di `report` cita un token del contratto, e nessuno è un colore scritto a mano | un esadecimale rimasto |
| Route | `__tests__/settings-appearance-route.test.ts` | 401; `GET` scrive un cookie per ogni colonna piena; una colonna `null` toglie `sfa_theme` e `sfa_mode` e non tocca `sfa_language`; `PATCH` scrive colonne e cookie; un tema ignoto → 400; `null` azzera | un `null` che azzera la lingua |
| Componente | `__tests__/language-provider.test.tsx`, `theme-sync.test.tsx`, `settings-client.test.tsx` (sostituiscono `next-auth/react`) | parte dalla lingua del server; senza sessione nessun `PATCH`; la chiave vecchia di `localStorage` diventa il cookie; la scelta fatta durante una lettura in volo resta e il suo `PATCH` parte dopo; un account senza lingua riceve quella del dispositivo; le quattro sezioni salvano | la risposta vecchia che sovrascrive |
| e2e | `e2e/theme.boot.spec.ts` | col cookie di un tema e modo scuro, su un sistema chiaro: l'attributo c'è prima del `body`, ogni fotogramma ha quel tema, nessun errore d'idratazione, il `theme-color` attivo è quello scuro; dopo l'accesso su un contesto nuovo la prima pagina nasce col tema dell'account; con due contesti già entrati, la scelta fatta nel primo arriva al secondo alla prima apertura; dopo l'uscita `/` e `/login` sono nel tema di casa e la lingua resta | scrivere il cookie dopo la navigazione |
| e2e | `e2e/pages.spec.ts`, `e2e/visual.spec.ts` | `/settings`; con `reducedMotion: "reduce"` il collegamento a `/settings` nella barra, che ha la classe `transition`, ha `transition-duration` calcolata sotto 0,001 s (senza riduzione è sopra 0,1 s) e nessuna animazione è attiva; le pagine della cornice nei due modi; `/watchlist` nel modo chiaro resta scura dentro il contenitore, e così la finestra di una posizione in `/portfolio`; `/settings` in stampa nel modo scuro è chiara e neutra | togliere `UnportedDark` da `/watchlist`; il blocco di stampa su `:root` da solo; togliere la regola `prefers-reduced-motion` |

`playwright.config.ts:77`: il progetto `e2e` prende i file da un'espressione chiusa, che diventa `testMatch: /(auth|authorization|pages|theme\.boot)\.spec\.ts$/` (e il commento a :16), o il file nuovo non gira mai.

## 7. Il collaudo

- **A**: `ci:local` verde, e la pagina dice quanti test ha eseguito `theme.boot.spec.ts` (zero è un difetto); `npm run build` e l'elenco delle route statiche e dinamiche; fotografie **prima** di ogni pagina (dalla 08a1).
- **Dopo**: la cornice nel tema di casa, chiaro e scuro, a 1280 e 390; `/settings` nelle quattro sezioni; l'accesso da un contesto nuovo; la stampa di un'analisi e l'email resa senza invio, identiche a prima nella struttura e neutre; la stampa di `/settings` e di `/portfolio` dal modo scuro, chiare.
- **Atteso**: le pagine non ancora portate (home, analisi, monitor, consulente) restano scure anche nel modo chiaro, finestre comprese, e leggibili, anche se non ancora belle; la cornice segue il modo. Ogni punto dove un testo non si legge è un difetto di questa sessione. Eccezione: in stampa, fuori dal report, i testi con una tinta cablata restano nella tinta di oggi, chiara sul bianco (§ 4.6).
- **Impatto su chi usa l'app**: l'aspetto cambia; compaiono chiaro, scuro e sistema; le impostazioni hanno una pagina; la lingua non «salta» più all'apertura.
- **Passo dell'elenco chiuso dell'obbligo 4**: la migrazione su Turso, col suo sì.

## 8. Messa in esercizio

1. La migrazione `…_user_appearance` (tre colonne: additiva), **prima** del codice. 2. `PRAGMA table_info("User")`.

## 9. Documentazione

- `doc/guide/shell.md`: «Themes» (il registro, i file, il primo disegno, i cookie, chi vince, la pagina delle impostazioni, stampa ed email neutre, le prove; e, finché ci sono, gli alias vecchi e `UnportedDark`). `AGENTS.md § Design System`: i token di ruolo al posto delle classi; § Internationalisation: la lingua dal server; le chiavi di `localStorage`; saldo zero. `DESIGN.md` **non** si tocca (08b3).
- `CLAUDE.md`: `/settings` in «Architecture»; § Known Issues (il pavimento dei browser: resta); «Last Updated». `SETUP.md`: niente.
- Indice: C-46 nasce qui (C-22 è superata nei punti che riscrive); riga C3.

## 10. Fuori ambito

| Che cosa | Erede |
|---|---|
| Le pagine dell'analisi sui token | 08b2 |
| Le pagine di monitor e consulente, l'accessibilità con gli strumenti, `DESIGN.md` | 08b3 |
| Gli altri otto temi | 08c |
| L'email in inglese; gli avvisi scelti tipo per tipo | chiusi per scelta (§ 3) |

---

`/implementa doc/evoluzioni/08b1-fondamenta.md` · Fable 5.2 · medium · L · le fondamenta visive di tutta l'app: un contratto di token, un meccanismo che attraversa layout, cookie e account, una pagina nuova e un tema intero da costruire dal suo foglio.
