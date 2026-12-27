# CLAUDE.md

Current project state and context for AI assistants. Implementation patterns & gotchas live in [AGENTS.md](AGENTS.md), domain detail in `doc/guide/` (listed in AGENTS.md § Guides).

> **Before starting any work, read [WORKFLOW.md](WORKFLOW.md)**: the standing session rules (explicit approval before any commit, one branch and one commit per session, Italian replies, the verification every change goes through). They live in the repo, not in agent memory.

> **This file is an index** (since 2026-11-21): what exists and where it is documented, one line per feature. A behaviour detail goes to its guide, a repo-wide rule to AGENTS.md, a single page's blind spot to its guide, history to `git log`; nothing is described twice.

---

## Version & Status

**Version**: `1.0.0` · **Status**: Active Development

**Last Updated**: December 27, 2026 — **The `/deep-value` command runs the app's own code** (spec 10 of series two): a Claude Code session writes the research and the text with its agents, and the app's code does the rest (the prompts, the checks on the research, the median of five valuations, the margin, the gates, every write), on an isolated database or, with `--produzione`, on Turso after the owner's yes. The saved page names such an analysis with the chip «Claude Code», and the app never continues a run the command started. Documented in doc/guide/collaudo.md § 6 and valutazione.md § 2.9. Still open, at the first new analyses in production: the profile proposed, the margin and its JSON, the badge and the card, no internal name in the report, the facts, the checks, five samples, and Vercel's own durations (index § 5, rows 18, 19, 20a, 20b, 22). Next: spec 11 (`/implementa doc/evoluzioni/11-non-so-valutarla.md`).

---

## Tech Stack

- **Next.js** `15.5.29` (App Router) + **React** `19.2.4` + **TypeScript** `5.9.3`
- **yahoo-finance2** `3.13.2` + **Zod** `4.6.7`
- **Prisma** client `7.4.2` (CLI `7.10.0`) + **Turso** (libSQL) via `@prisma/adapter-libsql`
- **Auth.js** `next-auth@5.0.0-beta.32` + **bcryptjs**
- **Anthropic SDK** `0.133.0` — **Claude Opus 5.5** (the user's stored default since 2026-11-28, the default of the `User.aiModel` column; its thinking cannot be turned off; Opus 4.8 stays selectable), **Claude Sonnet 5.5** (pinned for the paste extraction and the research stage; route fallback for Advisor and earnings), **DeepSeek V4 Pro** / **V4.1 Flash** (same SDK via DeepSeek's Anthropic-compat endpoint); adaptive thinking and web search on every AI route; no effort above `high`, at most 5 searches per lens request. Who runs what, efforts and caps: doc/guide/valutazione.md § 6.
- **Tailwind** `4.3.3` (`@tailwindcss/postcss`) + typography `0.5.20` + **Framer Motion** `11.18.2` + **Recharts** `2.15.4` + react-markdown + remark-gfm + node-html-parser
- **Vitest** `4.1.12` + Testing Library `16.3.2` + **Playwright** `1.63.0` (e2e, isolated DB) + `tsx` (seed/e2e scripts). Tests live in `__tests__/` (Vitest) and `e2e/` (Playwright); how to run them: § Development Commands.

---

## Architecture

Next.js App Router with client-side interactivity and server-side API routes. Pipeline: **Discover (Advisor) → Decide (Deep Value) → Monitor (Watchlist/Portfolio)**.

- **Frontend**: Hub home (`/`) + `/analyze` (Deep Value) + auth (`/login`, `/register`) + `/analyses` (+ `/[id]`) + `/portfolio` + `/advisor` + `/watchlist`
- **API**: route handlers in `app/api/`; the list with methods: AGENTS.md § API Route Pattern. `/api/quote/[ticker]` and `/api/history/[ticker]` are the only Yahoo data routes.
- **Business logic**: pure TS in `lib/`, never in components or routes
- **DB**: SQLite via Prisma 7 + Turso — `User`, `Analysis`, `FinancialDataset`, `ResearchRun`, `Position`, `PortfolioSnapshot`, `WatchlistItem`, `EarningsEstimate`, `AdvisorSession`, `AdvisorMessage` (migrations: AGENTS.md § Prisma 7 + Turso)
- **Auth**: Auth.js v5 credentials provider, JWT sessions (no DB session table)
- **Types**: `types/`
- **Cron**: Vercel (`vercel.json`) — portfolio snapshot weekdays 20:00 UTC, watchlist digest weekdays 08:00 Europe/Rome: doc/guide/monitor.md

---

## Current Features

One line each: the page, the question it answers, where its detail lives (`doc/guide/<name>.md`).

| Feature | The question it answers | Detail |
|---|---|---|
| **Hub** (`/`) | Where am I in Discover → Decide → Monitor, and what did I do last? | shell.md § Hub |
| **Deep Dive** (`/analyze`) | From a ticker to a confirmed dataset to a Deep Value run: the one path | shell.md § Deep Dive |
| **Financial dataset** (web research or paste) | Which sourced figures does the valuation stand on? | dataset.md § 5, § 5.2, § 5.3 |
| **Deep Value Analysis** (AI-autonomous) | What is the stock worth (bull/base/bear), by the methods its profile sets, and at what price is it a buy? | valutazione.md § 1, § 2, § 4 |
| **`/deep-value` command** (Claude Code) | Can a Claude Code session write the same analysis, with the app's own code, no function limit and no API bill? | collaudo.md § 6; valutazione.md § 2.9 |
| **Analyst panel** (Skeptic, Optimist, Quality) | Does the valuation hold against three independent, blind-first second opinions? | valutazione.md § 3 |
| **Dividend outlook** (`/analyses/[id]`) | What has it paid, what will it pay per scenario, is it covered by FCF, what does it yield on the price and on my cost? | dataset.md § 5.4 |
| **Deterministic checks** (25 gates) | Does the model's own arithmetic hold, recomputed in code? | dataset.md § 5.1 |
| **Staged runs** | What happens to a run that takes minutes, or is cut at 300 s? | valutazione.md § 2.9 |
| **Saved analyses** (`/analyses`, `/analyses/[id]`) | What did I conclude on each ticker, how did the estimate move, is the price in the buy zone, and how far can the verdict be trusted? | analisi-salvate.md; valutazione.md § 2.4, § 2.7 |
| **Portfolio Tracker** (`/portfolio`) | What do I hold, what is it worth, has a holding reached fair value? | portafoglio.md |
| **Portfolio snapshots** (cron) | How did value and cost move over time? | monitor.md § Portfolio snapshots |
| **AI Portfolio Advisor** (`/advisor`) | What should I look at next, and should I hold, add or exit? | advisor.md |
| **Watchlist + email digest** (`/watchlist`) | Which watched stocks are under their buy target today? | monitor.md |
| **Next-earnings calendar** (AI-sourced) | When does a stock report next, so when do I re-run its analysis? | monitor.md § Next-earnings calendar |
| **AI model selection** (multi-provider) | Which model, effort and thinking run each AI call? | valutazione.md § 6.2 |
| **Accounts** | Whose data is this, and who may sign up? | shell.md § Accounts |
| **Interactive UI** (responsive, EN/IT, drawers) | How does it read on a phone and in Italian? | DESIGN.md § 8; AGENTS.md § Design System, § Internationalisation; shell.md § NavBar |
| **PWA** | Can I install it? | shell.md § PWA |

---

## Hard invariants

- **Position-blind (hard invariant)**: never a position or prior estimate in a Deep Value or lens prompt; hold/exit → the Advisor, evolution → deterministic diff on `/analyses`. valutazione.md § 2.6.
- **One currency rule (hard invariant)**: a price is weighed against saved values only in the same currency (`sameCurrency`, via `readValuation` in `lib/report/valuation-read.ts` outside the gates (`comparablePrice` for the report's own columns)), never converted — `GBp` is not `GBP`; a mismatch shows a note instead of a verdict, a distance or a P&L. valutazione.md § 2.7.
- **Mirror a new persisted field** across the store (`lib/analyses-store.ts`), `types/analysis.ts`, `ANALYSIS_LIST_SELECT` (`lib/analyses-select.ts`), `ANALYST_COLUMNS` and the e2e seed. valutazione.md § 2.3.
- **The model declares, the code verifies**: deterministic gates, not a prompt rule alone. AGENTS.md § AI Integration.
- **Design**: [DESIGN.md](DESIGN.md) is the full visual spec (read it before any UI change, never regenerate it from memory); [PRODUCT.md](PRODUCT.md) is the product brief.

---

## Known Issues

Cross-cutting only. A single area's blind spot lives in its guide: the Yahoo quote route (rate limits, no caching) in doc/guide/yahoo.md, the all-or-nothing Deep Value JSON parse in valutazione.md § 7 (gotcha 29), `/portfolio`'s currency assumption in portafoglio.md.
- **Vercel Hobby: 300 s per function** — every AI phase is its own request, persisted by the server and retried from there (2026-10-27; the valuation makes five calls at once, dropped at 200 s, 2026-12-25); on Claude no phase measured from localhost passes 300 s since 2026-11-22 (the research in three parts, 126 s its longest; every lens and Deep Value request under 240 s, on Opus 5.5 too, 2026-11-28). On DeepSeek a phase can (the web update, a research part): its durations are estimates. Vercel itself is read at the end of the series. Durations per phase: valutazione.md § 2.9. SETUP.md § Vercel Hobby.
- **Tailwind 4 browser floor** — Safari 16.4+, Chrome/Edge 111+, Firefox 128+; Tailwind 3's hex palette stays pinned in `app/tailwind-v3-palette.css`. AGENTS.md gotcha #32.

---

## Project Structure

The tree, one line per group of files: AGENTS.md § Directory Structure. Each guide opens with the files of its area.

```
types/           # shared types
lib/             # business logic: ai/ (prompts, client, tool loop), report/ (verdict, lenses, evolution, run status),
                 #   grounding/ + datasets/ (the dataset and the gates), stocks/ (the per-ticker summary), cache/, i18n/
components/      # client components; report/ = the shared report rendering
app/             # pages + api/ route handlers; manifest.ts, icon.tsx, print.css
context/language-context.tsx  public/sw.js  public/icons/
prisma/  generated/prisma/ (gitignored)  vercel.json  WORKFLOW.md
__tests__/       # Vitest          e2e/  # Playwright, isolated DB          scripts/  # seed-e2e.ts, ci-local.sh, deep-value/ (the /deep-value command)
doc/guide/       # domain guides   doc/evoluzioni/  # the spec series (the roadmap)
```

---

## Development Commands

```bash
npm run dev           # Dev server on :3000
npm run build         # prisma generate + next build (type-check + prod build)
npm run test          # Vitest once
npm run typecheck     # tsc --noEmit over app + __tests__ + e2e + scripts
npm run e2e           # Playwright on an isolated .e2e/e2e.db (never production) — see WORKFLOW.md §3
npm run ci:local      # test + typecheck + isolated build + e2e: the only gate before a PR (no remote CI)
```
DB schema changes (`prisma migrate dev`, then Turso): AGENTS.md § Prisma 7 + Turso. Triggering a cron locally: SETUP.md. **Note**: `npm run lint` is deprecated/interactive — use `npm run typecheck` / `npm run build`. **`.env` (or `.env.local`) points `TURSO_DATABASE_URL` at the production database**: never run a collaudo with a plain `npm run dev`; WORKFLOW.md §3 explains the isolated setup.

---

## Required ENV Vars

`DATABASE_URL` (Prisma CLI only), `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY` (optional), `DISABLE_REGISTRATION`, `CRON_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`. Template with comments: `.env.example`; what each is for and how to get it: SETUP.md § Environment Variables. The `/deep-value` command alone also reads `DEEP_VALUE_USER_EMAIL` (needed with `--produzione` when the database has more than one user) and `DEEP_VALUE_PROVE_DIR` (optional, from the shell): collaudo.md § 6.

---

## Not yet present
Things the series deliberately left out, one line each (added by the spec that left them out).
- No backfill of legacy `groundingJson` blobs into `FinancialDataset`: older analyses read theirs through `readAnalysisExtract` (spec 04, 2026-10-29).
- No cleanup of `FinancialDataset` rows: deleting an analysis keeps its dataset, and one saved for a run that then failed is still offered for reuse for 7 days (spec 04, accepted 2026-10-29).
- `/portfolio`'s own value and P&L assume the quote in the lot's currency (a `GBp` quote on a `GBP` lot reads a hundredfold); the banner, the lists, the exit signal and the digest check it (spec 03's retirement, 2026-10-29).
- A model selector of its own for the research stage on /analyze (it follows the global default; override only in the route body) (spec 05a, decided 2026-10-18).
- No serialization of DeepSeek's parallel web searches under the Search API's 5 requests per second: a 429 reaches the model as a tool_result and no log prints it; serialize once one is seen (spec 01, deferred again at spec 05a's retirement, 2026-10-30).
- No incremental refresh of a web dataset (only the latest fiscal year): a new research run redoes every year (spec 05a, 2026-10-30).
- No prompt caching of the dataset across the Deep Value's web update, valuation and report, nor across the report and its three lenses: their system prompts differ, so the dataset would first have to lead a shared prefix; only report2 reads report1's cache (spec 05b, 2026-11-09; spec 05e, 2026-11-22).
- The web update's qualitative notes do not reach the lenses (its fixed facts do, spec 09e); reopened only by a measure (spec 05e, 2026-11-22).
- A lens declares no `dcf`, and `leverBasis` only on a financial profile: its `dcf_recompute` gate is never computed, its `lever_basis` only there (spec 09e and 09g, 2026-12-25).
- No risk-weighted assets, non-performing loans, fee income or contractual service margin in the dataset, nor a bank's stated capital target: the excess capital a valuation declares is added and shown, not verified (spec 09g, 2026-12-25).
- The driver of an EV/RAB valuation is not checked against the dataset's asset base (spec 09g, 2026-12-25).
- No resume of a web research after its tab was closed: its `ResearchRun` is dropped after 24 hours, and a new research starts from the statements (spec 05f, 2026-11-22).
- No Borsa Italiana dividend history (ex-dates, payment dates) by ISIN: the dividend card reads the dataset's DPS and the model's path; only the cron reads «paid today» (spec 06, 2026-11-23).
- No dividend card on the live Deep Value panel of /analyze: only on the saved detail page (spec 06, 2026-11-23).
- `WatchlistItem.mosPercent` is still a column, no longer read (spec 09d1, 2026-12-25).
- No three-figure rule for the report's own prose: the model may write «12.90» beside a card that says 12.9 (spec 09d2, 2026-12-25).
- No note beside the thinking toggle on Opus 5.5, where it is inert (the model has no off): spec 15 takes the toggle out of the settings (2026-11-28; series two, 2026-12-26).
- No page at `/stocks/[ticker]`: every ticker link answers 404 until spec 07b, and no page reads `/api/history` yet (spec 07a, 2026-11-28).
- No notification (email) when a run ends after its tab was closed: the status line on /analyses is the only signal (spec 05c, 2026-10-27).
- No web-search cap on the Advisor or the earnings lookup (`buildWebSearchTools(model)` without `maxUses`): a lens request has one, 5 searches, and the Deep Value's web update 8; on DeepSeek a cap binds the loop's rounds, not the searches (spec 05d and 05e, 2026-11-22).

---

## Next Priorities
The roadmap is the «Evoluzioni» spec series in `doc/evoluzioni/` (one session per spec, in order); its index `00-INDICE.md` holds the series' state, when each spec was closed, the owner's decisions and, in § 8, how to close one. Live: 11, 12a, 12b, 13a, 13b, 14, 15, 16a, 16b, 17, 18, 07b, 07b2, 19a, 19b, 19c, 20, 21, 22, 23a, 23b, 23c, 23d, 24, 08a1, 08a2, 08b1, 08b2, 08b3, 08c, 25 (series two, all written 2026-12-26). Series two (index § 3.24, § 5) runs in three blocks: the quality of the analyses (10 to 18; spec 10, merged on 2026-12-27, realigned `/deep-value`, through which a round of 33 tickers is run), product (07b, 07b2, 19a to 24), redesign and themes (08a1 to 08c, then 25, which closes the series). At its end § Not yet present is empty.
1. Caching layer for `/api/quote` (`createTtlMap`, `lib/cache/ttl-map.ts`, is ready): spec 24.
2. Yield-on-cost in the portfolio exit signal from received dividends (forward YoC now on the analysis page): spec 22.

---

*For implementation patterns and conventions, see [AGENTS.md](AGENTS.md).*
