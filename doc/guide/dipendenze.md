# Dipendenze — audit e decisioni

> Regola 8 di `WORKFLOW.md`: la prima cosa che una sessione fa è `npm audit`, confrontato con
> questa guida. Un avviso nuovo entra qui con la decisione dell'owner (chiesta con lo strumento
> interattivo); nulla si aggiorna in quella sessione. Un aggiornamento è una sessione a sé, sul
> suo branch, con la versione scelta e installata a mano (mai `audit fix --force`, mai il comando
> suggerito da un avviso), preferendo una release vecchia di almeno qualche giorno.

**Ultimo audit**: 2026-12-24 · npm 11.19.1 (node 24.22.2) · Next.js 15.5.29 · `npm audit`: 3 avvisi, tutti la catena
`prisma` → `@prisma/config` → `effect`, accettati in attesa di Prisma 8 (l'unica correzione che npm propone è `prisma@8`, una major).

**Gli `overrides` di `package.json` sono quattro** e vanno tenuti (AGENTS.md, gotcha #30: `next > postcss`, `@prisma/config > deepmerge-ts`,
`mysql2`, `postcss-selector-parser`). Lockfile toccato per l'ultima volta il 2026-12-24.
Node: `jsdom` 31 chiede `^22.22.2 || ^24.15.0 || >=26` per lanciare i test (README e SETUP lo dicono dal 2026-12-24).

## Avvisi aperti

| Pacchetto | Versione | Diretto / transitivo | Solo dev | Gravità | Advisory | Prima versione corretta | Decisione | Data |
|---|---|---|---|---|---|---|---|---|
| `effect` (con `@prisma/config` e `prisma` che lo portano) | 3.20.0 (avviso fino alla 3.22.0) | transitivo: `prisma` (CLI) → `@prisma/config` → `effect` | sì (tooling del CLI Prisma; il bundle dell'app usa `@prisma/client` + `@prisma/adapter-libsql`) | high | GHSA-7589-6fvf-x4pw (ReDoS) | la versione di `effect` che Prisma adotterà | **Accettato, in attesa di Prisma** (owner): nessun override per `effect`: la versione corretta arriva solo con una major di Prisma; si ricontrolla a ogni audit. | 2026-11-20, confermato il 2026-12-24 |

## Storico

- 2026-12-24 — audit d'inizio sessione: 19 avvisi (2 critical, 9 high, 8 moderate) contro i 7 registrati. Aggiornati IN QUELLA sessione, deroga alla regola 8 scelta dall'owner gruppo per gruppo (come il 2026-11-20), con `npm install --before=2026-12-20` per avere release vecchie di qualche giorno: `node-html-parser` 7.1.0 → 9.0.22 (chiude `css-select`, `css-what`, `domutils`; lo usa solo `lib/dividends.ts`, da allora coperto da `__tests__/dividends-parse.test.ts`, su una pagina inventata: la lettura di una pagina vera di Borsa Italiana con la 9 non è provata), `vitest` e `@vitest/coverage-v8` 4.1.11 → 4.1.12 (con `vite` 8.4.4), `jsdom` 25 → 31.3.0 (con `parse5` 8.1.1), `ws` 8.23.4 e `semver` 7.8.6 con `npm update`, `fast-uri` 3.1.9 e `cross-spawn` 7.1.2 (critical, dentro il tooling del CLI Prisma) senza override: rientravano negli intervalli di `ajv` e di `foreground-child`, li teneva indietro solo il lockfile; override alzati `mysql2` ^3.27.0 e `postcss-selector-parser` ^7.1.8 (installato 7.2.1). Audit dopo: 3 avvisi (`effect`). Vite 8.4 stampa un avviso su `vitest.config.ts` (`configLoader: 'native'`): solo un avviso, da sistemare in una sessione sua.
- 2026-11-20 — audit d'inizio della 05c: 8 avvisi. Nuovi `effect` (high, accettato in attesa di Prisma) e `next` 15.5.28 moderate ×3 (GHSA-7qx7-33qx-rqx2, GHSA-f3mh-rxg3-f5g2, GHSA-pc58-hwjq-p385): `next` aggiornato a 15.5.29 (pubblicata 2026-11-03, la prima corretta per tutti e tre) IN QUESTA sessione, deroga alla regola 8 scelta dall'owner come per D-78; installato con npm 11, override `postcss` intatto (8.5.29 deduped). Audit dopo: 7 avvisi.
- 2026-10-29 — audit di fine sessione della 01: 4 avvisi (vitest, fast-uri, invariati); zod 3.25.76 → 4.6.7 il 2026-10-28 (high GHSA-mrhx-c7xc-m3w5 chiuso; installato con npm 11, unica rottura `err.errors` → `err.issues`; la riga è uscita dagli avvisi aperti il 2026-10-29).
- 2026-10-27 — audit: 5 avvisi nuovi (`vitest` ×3 e `fast-uri`, le cui righe sono uscite dalla tabella il 2026-12-24, e `zod`, chiuso il 2026-10-28). Nessun aggiornamento (sessione di analisi).
- 2026-10-23 — Next.js 15.5.20 → 15.5.28 per un advisory critico (tagliando).
- 2026-10-11 — audit a 0 con gli `overrides` di gotcha #30; vitest 4 installato con npm 11.
