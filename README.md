# Stock Fundamental Analysis Tool

A Next.js web app for value investors: an AI-assisted pipeline from idea **Discovery** → side-by-side **Screening** → an AI **Deep Value** analysis → **Monitoring**. The home is an adaptive Hub; the deep dive — a source-tagged financial dataset first, then a valuation by the methods that fit the kind of company — lives at `/analyze`.

> **June 2026 refactor:** the classic Yahoo DCF/DDM/EV-EBITDA scenario engine (and its fundamentals charts, quality scorecard, historical multiples, reverse DCF) was removed — AI Deep Value is now the only analysis. Some deeper feature/API-reference sections below may still describe the old engine.

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-AGPL--3.0-green)
![Next.js](https://img.shields.io/badge/Next.js-15.5.29-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-blue)
![Vitest](https://img.shields.io/badge/Vitest-4.1.12-yellow)

---

## 📖 Overview

This tool helps investors and analysts perform fundamental stock valuation through:

- **AI Deep Value analysis** — Claude values the company by the two methods its profile sets (operating company, bank or insurer, regulated, holding: you can correct it), on a financial dataset researched from primary sources (or pasted), for any listed share worldwide (no funds or ETFs)
- **Streamed report, structured valuation** — the report streams as it is written and closes with the valuation block (bull/base/bear with their bridges, a sensitivity grid, the dividend outlook), saved with the analysis as structured data
- **Real-time market data** from Yahoo Finance (quotes, up to 10-year financials, ratios)
- **Interactive visualizations** comparing fair value vs. current price
- **Margin of safety** computed for each analysis (15-40%) from the width of its scenarios, its cross-check, the spread of its valuations when there are several, the company's size and how cyclical and predictable the business is; the analysis page lists each reason with its points
- **Client-side persistence** with localStorage for scenario configurations
- **Deep Value Analysis** — two stages: first a financial dataset, researched from primary documents on the web with a verified source per row (or pasted, and merged with the research), previewed before you run anything, with the kind of company it is; then Claude values it by the methods that profile sets, searching the web only for what is newer. Works for any listed share worldwide, not for funds or ETFs; when the data or the valuations do not hold, it says it cannot value the stock and why, instead of giving a price; includes MOAT analysis, quality metrics, and near-term catalysts. Reports render in a clean, equity-research style and can be exported as a **PDF** with one click.
- **Analyst Panel** — on a saved analysis, run up to three independent second-opinion passes through distinct lenses: **Skeptic** (adversarial by design — builds a **kill price**, the market price at which the base thesis is disproved, or says explicitly it can't), **Optimist** (constructive bull case), and **Quality** (moat/durability). No lens opens with praise; each spot-checks figures via web search and **proposes its own Bull/Base/Bear valuation**. Each lens first commits to its valuation on the analysis's financial dataset **before** it ever sees your report, then reconciles against it — a "blind vs. final" card shows the drift between the two, so you can see whether the opinion is genuinely independent. Results are saved with the analysis, shown in a distinct panel with a **✓ Reviewed** badge, and included in the PDF export. On the saved-analyses card every lens that ran sits beside the base analysis, with the range of their values: second opinions that never enter the verdict
- **User accounts** with saved reports — revisit your analyses anytime
- **Portfolio tracker** — track real purchases with live P&L, multi-currency FX conversion, DCA aggregation (Weighted Average Cost per ticker), and cross-links to saved analyses per ticker. A **"+ Purchase"** button on each holding pre-fills the ticker/name/currency for a quick additional buy on the same stock.
- **Dividend tracking** — add an ISIN to any portfolio position and dividends paid on Borsa Italiana are automatically recorded at each daily snapshot; cumulative total shown in the summary bar
- **Portfolio P&L history** — line chart showing portfolio value vs. cost basis over time, updated automatically every weekday after market close; dividend payment days marked with a green vertical line; days when new capital was invested marked with an amber line (hover to see the amount)
- **Close a position** — sell all or part of a holding; closed positions are archived with realized P&L, and the P&L history chart marks the sale date so it's distinguishable from a market drop
- **Daily price change** — each portfolio position shows today's % move vs. the previous close, inline next to the current price
- **Capital gains tax** — set an optional tax rate per position to see estimated taxes and net P&L alongside gross gains, on both open positions and realized (closed) sales; dividend totals also show gross and estimated net amounts. The estimate only appears when the relevant total (unrealized or realized) is itself a net gain
- **Analysis performance tracking** — see how the stock price moved since you saved each analysis vs. fair value
- **Next-earnings calendar (AI-sourced)** — a per-stock button on the analyses, watchlist, and portfolio pages looks up the next results-release date via AI web search and remembers it. The analyses page lists upcoming dates nearest-first and flags an analysis as stale ("New data since last analysis") once the company has reported since you last analysed it — so you know exactly when to re-run. Handles quarterly, half-year, and annual reporters
- **Watchlist + weekday email digest** — add tickers to a personal watchlist; each ticker is a compact card that expands into the same **valuation ruler** used on the saved-analyses page (buy/watch/rich zones, your fair value, one tick per analyst lens that ran) with a Fair value ↔ Buy target toggle. A **Monday–Friday** email digest (8am local, adjusts automatically for daylight saving; no weekend emails since markets are closed) breaks down Bear/Base/Bull by Analysis / each analyst lens that ran alongside price and gap vs. your buy target, plus a countdown to (or since) the next-earnings date when you've looked one up. If you already hold a position in a watched ticker, the digest shows your shares, average cost, and P&L instead of suggesting it as a fresh buying opportunity. Pause emails with a single toggle when you're not actively investing. Each card shows a **price proximity badge** (distance from your buy target) and an inline **Analyze** action button.
- **English / Italian UI** — switch the entire interface language from the navigation bar; preference is saved automatically
- **AI Portfolio Advisor** — conversational AI at `/advisor` in two modes: **Portfolio** (knows your holdings and saved analyses) and **Discovery** (idea generation — finds quality compounders, undervalued stocks, or sector opportunities with no portfolio context). In Portfolio mode it reads a summary of each stock computed by the app itself (latest valuation, the range of the analyst lenses, Buy/Watch/Over verdict and how reliable it is, whether it is on your watchlist) and grounds on the **real current price** of each stock you hold or analysed, and it verifies any cited news or reason for a price move via web search (flagging it as unconfirmed when it can't) rather than guessing. Recommended tickers appear as one-click chips that launch a Deep Value analysis. Conversations saved to your account.
- **Decision Panel** — after every Deep Value Analysis completes, an **Add to Watchlist** button appears (adds the ticker with one click). Every analysis ends with a deliberate next step, not a dead end.
- **Exit signal ("At Fair Value")** — when a position's current price reaches the **intrinsic base fair value** from your most recent saved analysis (i.e. the margin of safety is fully consumed), an amber ⚠ badge appears in the portfolio row (always visible). Its "Re-analyze →" button opens a fresh, **position-blind** Deep Value analysis on `/analyze`, which starts from the stock's financial dataset (no cost basis is ever fed to the AI, so the valuation stays independent); use the Advisor afterwards to decide hold / add / exit
- **Estimate-evolution history** — when a ticker has two or more saved analyses, its saved-analyses card traces the estimate's move at **every step across your full save history** (Δ base fair value per dated step). Pure arithmetic on your saved numbers — never sent to the AI
- **Verdict reliability** — next to every Buy/Watch/Over verdict (Saved Analyses, the analysis page, Watchlist, Portfolio, home, email digest) a high, medium or low reliability, computed from the run itself: how far apart its valuations are, whether they used different methods, how far the second method lands, whether an analyst lens falls outside, whether an arithmetic check failed, whether the price is too close to the estimate for scenarios that wide, and whether the data under it is weak. It never changes the verdict; the analysis page names the reasons. Estimates are written to three significant figures, with the range of the run's valuations beside the base case
- **Deterministic checks on every analysis** — under each report a card recomputes the model's own math in code, leaving out the checks that mean nothing for that kind of company (the two methods against the company's profile, valuation bridges and the intrinsic values they give, a dividend each scenario can pay, scenario order and horizon, a bear case below the price, the sensitivity centre, the second method, the cost of capital, the lever's origin, a bank's multiple against its own history and declared profit, and a DCF's flows, the report's sections; on the analysis's financial dataset (every analysis has one since November 2026) also dividend coverage and units, net debt on an enterprise-value bridge, and on an EV/EBITDA one the accounting basis, returns vs. cost of capital and price-anchoring), against one price per page, compared only when price and values share a currency. A check it cannot verify reads "unavailable", never "pass", and every analyst lens receives the base report's checks to answer
- **Dividend outlook on every saved analysis with a dividend** (a reported dividend above 0, or a path or a non-payer the model declared) — reported dividend per share year by year (growth, payout, cuts), the three-year Bull/Base/Bear path in a chart with its sources, free-cash-flow coverage (the same figure as the deterministic check) and the forward yield on the page's price (live, else the price at analysis) and on your average cost, shown only when price and dividend share a currency; new analyses add what pays each projected dividend and, from half of the earnings paid out, the return today's price implies
- **Choose your AI model** — pick which model powers each analysis (Claude Opus 5.5 — the default — or Opus 4.8, Claude Sonnet 5 / 5.5, or **DeepSeek V4 Pro / V4.1 Flash**), plus a reasoning-effort level (Low/Medium/High on Claude, Low/High on DeepSeek; nothing above High) and thinking on/off, as a global default (gear icon in the nav bar) with a per-run override on Deep Value, the Advisor, and the Analyst Panel. DeepSeek models also show a live peak/off-peak pricing indicator

### What Problem Does It Solve?

Traditional DCF models require manual data entry and Excel spreadsheets. This tool automates:
- Financial data fetching from Yahoo Finance
- NOPAT-based free cash flow calculations
- Multi-scenario sensitivity analysis
- Instant recalculation when changing assumptions

### Who Is It For?

- **Individual investors** performing due diligence
- **Financial analysts** running quick valuation scenarios
- **Students** learning DCF modeling
- **Developers** building on top of a clean TypeScript valuation engine

---

## ✨ Key Features

- 🎯 **AI Deep Value**: the company's profile sets the valuation methods on a source-tagged financial dataset — works for any listed share worldwide, ends in a buy / watch / pass decision or says why it cannot value the stock
- 🧠 **Smart Defaults**: Scenarios auto-populated from Yahoo Finance analyst estimates and historical data
- ⚡ **Real-Time Data**: Yahoo Finance integration for quotes and up to 10-year fundamentals
- 📊 **Interactive Charts**: Fair value comparison and historical financial metrics with formatted axes
- 🔒 **Input Validation**: Hard constraints prevent mathematically invalid scenarios (e.g., WACC must exceed terminal growth)
- 📈 **Live Risk-Free Rate**: US 10Y Treasury yield displayed next to WACC as a real-time reference
- 💾 **State Persistence**: LocalStorage saves ticker history and scenario overrides
- 🔍 **Deep Value Analysis**: AI valuation in two stages — a financial dataset researched on the web in three steps — statements, multiples and peers, estimates (≈ 2–4 minutes, about $1.05–1.65 on Sonnet 5.5) — and previewed, then the analysis on it in four requests — web update, valuation (five of the same prompt, the median one kept; one on DeepSeek), report sections 1–4 and 5–10 (≈ 5–8 minutes and about $1.80–2.75 at `high` on Opus 5.5, each request under 240 s); the company's profile sets the methods; includes MOAT analysis, quality metrics (ROIC, ROE, FCF conversion), and near-term catalysts; works for any listed share worldwide. Ends with a **Valuation Summary table** showing Bear / Base / Bull fair values and upside/downside vs. the current price at a glance.
- 📄 **PDF Export**: Download any Deep Value report — live or saved — as a clean, print-ready PDF with one click
- 👤 **User Accounts**: Reports are saved by the server when the run finishes; revisit them with email/password auth
- 📋 **Saved Analyses by Ticker**: Analyses page groups reports by stock as compact cards with a **Buy / Watch / Over-FV verdict** and live price; expand for a single **valuation ruler** (current price on the Bear→Bull range with buy/watch zones, your fair value, one tick per analyst lens that ran) plus a comparison table with the range of the lenses. The verdict, the zones and the percentage are always measured on the analysis itself; the lenses stand beside it. Search, filter (Under FV), and sort across all your saved research. The ticker on a card (and on the watchlist, the portfolio, the home page and in the email digest) links to that stock's own page, which arrives with the next release
- 💰 **Dividend Outlook**: On a saved analysis, the dividend history, the model's Bull/Base/Bear path in a chart with its sources, free-cash-flow coverage and forward yield (and yield on your cost when you hold it)
- 🧮 **Valuation Metrics**: P/E, P/FCF, FCF Yield, Earnings Yield cards with YoY trend and educational tooltips
- 💼 **Portfolio Tracker**: Track real purchases with live P&L per position + DCA aggregation (Weighted Average Cost per ticker) + multi-currency aggregate summary (EUR conversion via Frankfurter) + cross-links to saved analyses per ticker. A per-ticker **"+ Purchase"** button pre-fills ticker/name/currency/ISIN for a follow-on buy
- 🔖 **Close Position**: Sell all or part of a holding — closed positions archive with realized P&L, and a violet marker on the P&L chart flags the sale date
- 💸 **Dividend Tracking**: Add an ISIN to any position and dividends paid on Borsa Italiana are auto-recorded at each daily snapshot — cumulative total in the summary bar, payment days marked on the chart
- 📉 **Portfolio P&L History**: Line chart showing total portfolio value vs. cost basis over time — updated automatically every weekday after market close; amber markers on days new capital was invested, green markers on dividend days
- 📊 **Daily Price Change**: Each portfolio position shows today's % move vs. previous close (green/red), inline next to the current price
- 🧾 **Capital Gains Tax**: Set an optional tax rate per position to see estimated taxes and net P&L on both unrealized and realized (closed-position) gains; dividend totals show gross and estimated net
- 📈 **Analysis Performance**: See how price moved since saving vs. fair value — "Under FV" / "Above FV" badge per report
- 📅 **Next-Earnings Calendar**: A per-stock AI button (on analyses, watchlist, and portfolio) finds the next results-release date via web search and saves it; the analyses page lists upcoming dates nearest-first and nudges you to re-analyse once a company has reported since your last analysis — quarterly, half-year, or annual reporters alike
- 🌐 **EN / IT UI**: Switch the entire interface language from the navbar; preference saved automatically
- 🔬 **Analyst Panel**: On a saved analysis, run up to three independent second-opinion lenses — Skeptic (adversarial, builds a kill price), Optimist (bull case), Quality (moat/durability) — each spot-checks figures against the analysis's dataset and proposes its own Bull/Base/Bear valuation (shown beside the base analysis, never averaged into it). Each lens commits blind before seeing the report, then shows the drift on reconciliation (three requests: the blind valuation, the critique, the final numbers; each retried on its own if cut, and a lens stopped before its numbers shows a "Phase 3 pending" pill on the card); an older analysis without a dataset keeps its lenses readable but cannot run new ones. Saved with the analysis by the server and exported in the report PDF
- 📬 **Watchlist + Weekday AI Email Digest**: Add any share to your watchlist (no funds or ETFs) — a valuation-ruler card per ticker (same UI as saved analyses) plus a Mon–Fri email with Bear/Base/Bull broken down by Analysis/each analyst lens, current price, upside vs. your buy target, an earnings countdown, and status badges — pause with a toggle when not actively investing. The digest is portfolio-aware: if you already hold the ticker, it shows your shares/average cost/P&L and frames an under-target price as a "top up" rather than a fresh buy
- 📱 **Installable PWA**: Install the app on Android or iOS for a native-like experience — standalone mode, home screen icon, no browser chrome
- 💬 **AI Portfolio Advisor**: Conversational AI at `/advisor` that knows your portfolio and saved analyses — ask free-form questions, receive stock recommendations as one-click Deep Value chips, with full conversation history saved to your account
- ⚠️ **Exit Signal**: Amber "At Fair Value" badge appears in the portfolio row when price ≥ base fair value from the most recent saved analysis — signals when the margin of safety is consumed; one click opens a fresh, position-blind re-analysis on `/analyze`
- 📈 **Estimate-Evolution History**: When a ticker has ≥2 saved analyses, its card shows the Δ of the base fair value at every step across your full save history — deterministic, never sent to the AI
- 🚦 **Verdict Reliability**: Every Buy/Watch/Over verdict carries a high, medium or low reliability with its reasons, computed from the run's own valuations, cross-check, lenses and checks — it never changes the verdict
- 🧮 **Deterministic Checks**: Every report gets a card that recomputes the model's own valuation math in code — an unverifiable check reads "unavailable", never "pass"
- 📎 **Financial dataset**: every analysis starts from one — search the web for it (primary sources, a verified source per row, unverified ones flagged) or paste your own financial statements, historical multiples, forward estimates, and peer comps on `/analyze` (merged with the research when both exist) — a verifiable preview shows the data and historical multiple distribution before you run the analysis (now with a basis-reconciliation check that catches a historical multiple computed on a different EBITDA definition than your own statements), and the dataset then enables the dataset checks of the deterministic-checks card (accounting basis, net debt, returns vs. cost of capital, dividend coverage by free cash flow, units, price-anchoring) — plus a probability-weighted expected value. A confirmed dataset is saved for the stock, with a source per statement and year shown in its tables (preview, reuse view, saved report): for 7 days `/analyze` offers it again without a new research or paste, and a block that failed to transcribe is retried alone
- 🧪 **Fully Tested**: Vitest + Testing Library coverage for calculations and UI

---

## 🚀 Quick Start

```bash
# Clone the repository
git clone https://github.com/GiuseppeDM98/stock-fundamental-analysis-tool.git
cd stock-fundamental-analysis-tool

# Install dependencies
npm install

# Copy env template and fill in your values
cp .env.example .env
# (edit .env: add NEXTAUTH_SECRET, ANTHROPIC_API_KEY — SETUP.md explains why .env, not .env.local)

# Run database migrations
npx prisma migrate dev

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — the **Hub** home frames the pipeline. Start with the **Advisor** for ideas, or go to **`/analyze`** and enter a ticker (e.g., `AAPL`, `MSFT`, `TSLA`) to run a Deep Value analysis.

---

## 📋 Prerequisites

- **Node.js** 22.22.2+ or 24.15+ (the test suite's jsdom asks for it; the app alone runs on 20.19+) and npm 11 to install
- Modern browser with ES2022 support (Chrome 90+, Firefox 88+, Safari 14+)
- Internet connection for Yahoo Finance API calls

**No API key required** - Yahoo Finance data is accessed via the `yahoo-finance2` library.

---

## 🔧 Installation

### Standard Setup

```bash
# Install all dependencies
npm install

# Run tests to verify setup
npm run test

# Build for production (optional)
npm run build
```

### Docker (Optional)

```bash
# Build image
docker build -t stock-analysis-tool .

# Run container
docker run -p 3000:3000 stock-analysis-tool
```

---

## 💻 Usage

### Basic Workflow

1. **Enter ticker symbol** (e.g., `AAPL`)
2. **View current price** and market data
3. **Review default scenarios** (Bull/Base/Bear with conservative defaults)
4. **Adjust parameters**:
   - Revenue growth rates (years 1-5, 6-10)
   - Operating margin target
   - Tax rate
   - Reinvestment rate
   - WACC (Weighted Average Cost of Capital)
   - Terminal growth rate
5. **Recalculate** to see updated fair values

### Example: Valuing a Tech Stock

```typescript
// Default Bull scenario for high-growth tech:
{
  revenueGrowthYears1to5: 20%,    // Aggressive near-term growth
  revenueGrowthYears6to10: 10%,   // Decay to market average
  operatingMarginTarget: 30%,     // Tech margins
  taxRate: 21%,                   // US corporate rate
  reinvestmentRate: 40%,          // Growth requires reinvestment
  wacc: 10%,                      // Tech discount rate
  terminalGrowth: 3%              // Long-term GDP growth
}
```

### Margin of Safety

The analysis computes its own margin: 15%, plus 5 points for each thing that makes the estimate less sure (wide scenarios, which count 10 when very wide, a distant cross-check, valuations that disagree, a market cap under 300 million, a cyclical or unpredictable business), up to 40%. The report's last section names the points that apply.

```
Buy Target = Intrinsic Value × (1 - MOS%)
```

This accounts for model uncertainty and provides downside protection.

---

## 🏗️ Architecture

### High-Level Design

```
┌─────────────────┐
│  DashboardClient│  (React client component)
│  (State Manager)│
└────────┬────────┘
         │
    ┌────┴─────┬─────────┬──────────┐
    │          │         │          │
┌───▼────┐ ┌──▼───┐ ┌───▼────┐ ┌───▼────┐
│ Quote  │ │ Fund │ │Valuation│ │ Charts │
│  API   │ │ API  │ │  API    │ │   UI   │
└───┬────┘ └──┬───┘ └───┬────┘ └────────┘
    │         │         │
    └─────────┴─────────┘
              │
    ┌─────────▼─────────┐
    │  Yahoo Finance 2  │
    │  (Market Data)    │
    └───────────────────┘
```

### Tech Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Frontend** | React 19 + Next.js 15 | UI and client-side state |
| **API Routes** | Next.js App Router | Server-side data fetching |
| **Business Logic** | TypeScript (pure functions) | Deterministic valuation checks, verdict, portfolio math |
| **Data Source** | yahoo-finance2 | Market quotes & fundamentals |
| **Validation** | Zod | Request payload validation |
| **Styling** | Tailwind CSS 4 | Dark theme UI (needs Safari 16.4+, Chrome 111+, Firefox 128+) |
| **Charts** | Recharts | Data visualization |
| **Animation** | Framer Motion | Reveal animations |
| **Testing** | Vitest + Testing Library + Playwright | Unit, component and end-to-end tests |

---

## 📁 Project Structure

```
stock-fundamental-analysis-tool/
├── app/                   # Next.js App Router: Hub, /analyze, /analyses, /portfolio, /watchlist, /advisor, sign-in
│   └── api/               # API route handlers (quote, analyses, datasets, positions, watchlist, earnings, ai/*, cron/*)
├── components/            # React components (all client-side); report/ holds the shared report rendering
├── lib/                   # Business logic (pure TypeScript)
│   ├── ai/                # Prompt builders, provider client, the shared tool loop
│   ├── grounding/         # Dataset anchors and the deterministic valuation checks
│   ├── datasets/          # Financial dataset store, parsing and merge
│   ├── report/            # Verdict, lenses, estimate evolution, run status
│   └── yahoo-client.ts    # Yahoo Finance adapter
├── types/                 # Shared TypeScript types
├── prisma/                # Schema and migrations
├── __tests__/             # Vitest unit, component and route tests
├── e2e/                   # Playwright end-to-end suite (isolated database)
├── doc/guide/             # One guide per domain
├── CLAUDE.md              # Project state for AI agents
├── AGENTS.md              # Code patterns for AI agents (the file tree is in its Directory Structure section)
└── COMMENTS.md            # Commenting philosophy
```

---

## 🧪 Development

### Setup Local Environment

```bash
# Clone and install
git clone https://github.com/GiuseppeDM98/stock-fundamental-analysis-tool.git
cd stock-fundamental-analysis-tool
npm install

# Start dev server with hot-reload
npm run dev
```

### Common Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server on http://localhost:3000 |
| `npm run build` | Type-check and build for production |
| `npm run start` | Serve production build |
| `npm run test` | Run all tests once |
| `npm run test:watch` | Run tests in watch mode |
| `npm run typecheck` | Type-check the whole project (app, tests, e2e, scripts) |
| `npm run e2e` | End-to-end suite (Playwright) on an isolated local database, no AI or market-data calls |
| `npm run e2e:visual` | Visual screenshot comparison (baselines are generated per session with `npm run e2e:visual:update`) |
| `npm run seed:e2e` | Re-create the isolated e2e database with its fixtures |
| `npm run ci:local` | Local quality gate: unit tests, type-check, production build and the e2e suite |

### Running Tests

```bash
# All tests
npm run test

# Watch mode (auto-rerun on changes)
npm run test:watch

# Specific test file
npm run test evolution.test.ts

# End-to-end (Playwright) on an isolated local database, never production
npm run e2e

# Everything a PR needs: unit tests, type-check, production build, e2e
npm run ci:local
```

The e2e tooling forces its own SQLite file (`.e2e/e2e.db`), stubs market data and blocks every AI call, so it costs nothing and cannot touch your Turso database. Details in [WORKFLOW.md](WORKFLOW.md).

**Test Coverage:**
- ✅ Deterministic valuation logic (the checks on the model's own numbers, verdict, estimate evolution, portfolio math)
- ✅ Yahoo client utilities (data normalization, error handling)
- ✅ API routes with the AI calls mocked, and component behavior

---

## 🔍 API Reference

### GET /api/quote/[ticker]

Fetch the current market quote. With `GET /api/history/[ticker]?range=1y|5y` (daily closes, cached for an hour) it is one of the two routes that call Yahoo Finance; both answer 503 on a Yahoo rate limit and 400 on any other failure.

**Response:**
```json
{
  "ticker": "AAPL",
  "shortName": "Apple Inc.",
  "currency": "USD",
  "exchange": "NASDAQ",
  "region": "US",
  "regularMarketPrice": 182.45,
  "regularMarketChange": 2.21,
  "regularMarketChangePercent": 1.23,
  "marketCap": 2850000000000,
  "sharesOutstanding": 15634000000,
  "fetchedAt": "2026-11-21T09:30:00.000Z"
}
```

`regularMarketChangePercent` is already a percentage (1.23 means +1.23%); `marketCap` and `sharesOutstanding` are `null` when Yahoo does not report them. The price is in the stock's own currency.

### Other routes

Saved analyses, financial datasets, positions, watchlist, earnings, AI settings, the AI routes under `/api/ai/` and the two cron routes are listed with their methods in [AGENTS.md](AGENTS.md) (API Route Pattern).

---

## 🗄️ Database

The app uses **Turso** (libSQL/SQLite) in production and a local `prisma/dev.db` file in development.

### Inspect data — Turso web UI (easiest)

Go to [app.turso.tech](https://app.turso.tech), open your database, and use the built-in SQL editor to run queries directly from the browser:

```sql
SELECT id, email, createdAt FROM User;
SELECT ticker, companyName, createdAt FROM Analysis ORDER BY createdAt DESC;
```

### Inspect data — Turso CLI

```bash
turso db shell <your-db-name>
# then run any SQL query interactively
```

### Inspect data — local dev.db (development only)

```bash
# SQLite CLI
sqlite3 prisma/dev.db "SELECT email, createdAt FROM User;"

# Or Prisma Studio (browser UI on http://localhost:5555)
npx prisma studio
```

### Run migrations

```bash
# Apply pending migrations to local dev.db
npx prisma migrate dev

# After a schema change, create a new migration
npx prisma migrate dev --name <migration-name>

# Deploy migrations to production (Turso) via Turso shell
turso db shell <your-db-name> < prisma/migrations/<latest>/migration.sql
# A migration that rebuilds a table (e.g. add_financial_dataset): dump and count every table first — AGENTS.md § Prisma 7 + Turso
```

---

## 🐛 Known Issues

### Yahoo Finance Rate Limits

**Issue**: 429 errors during high traffic or rapid searches

**Workaround**: Retry logic with exponential backoff (2 retries)

**User Message**: "Rate limit reached. Retry in 30-60 seconds."

### Vercel Hobby Plan — 300 s per Function, One Request per AI Phase

> Since 2026-10-27 every AI phase is its own request, persisted by the server and retried from its phase. Since 2026-11-22 the effort stops at `high` and a lens is three requests: measured that day (Opus 4.8 `high`, ENAV.MI), every lens request took under 240 s, and so did every Deep Value request once it became four the same day (44–185 s); the research, 245–496 s that day and 668 s on CE.MI on 2026-11-20 as one request, is three since the same day (CE.MI: 207 s in all, its longest part 126 s). Measured again on 2026-11-28 on Opus 5.5 `high`, the default since that day (25 Deep Value runs and 15 lenses on five tickers): no request past 240 s, the longest a 177 s valuation; and on 2026-12-25 with five valuations at once (four runs): 187 s at most, with a 200 s deadline. On Claude no phase measured from localhost passes 300 s; Vercel itself is not measured yet, and on DeepSeek a phase can still pass it.

**Issue**: `/api/ai/deep-value` and `/api/ai/deep-value/verify` call the model at a high reasoning effort plus web search; a run takes several minutes and can go past the plan's ceiling (708 s measured on 2026-10-29 at `xhigh`, 338 s on 2026-11-22 at `high` as one request; four requests since, each under 240 s) (the Advisor and the earnings lookup usually fit). With Fluid Compute, Vercel's default, `maxDuration` is **300s on Hobby** (default and maximum), 800s on Pro and Enterprise (1800s in beta) — checked against Vercel's docs on 2026-10-20. Streaming does not help: Vercel counts total function execution time, not whether bytes are still being sent, so the function is killed mid-report. A Vercel Cron job doesn't bypass this either — it only triggers the route on a schedule, the invoked function is still subject to the same `maxDuration`. Both routes export `maxDuration = 300`, the Hobby ceiling, so the limit is declared in the code. The research stage, `/api/ai/research`, is one more long route with the same ceiling: one request per part since 2026-11-22 (statements, market, estimates: 12–126 s each on Claude Sonnet 5.5; on DeepSeek a part can pass 300 s).

**Until then**: a phase that does not fit runs from localhost (the app under `npm run dev`); a cut run keeps its row and «Retry» resumes it. The `/deep-value` command runs the app's own code from Claude Code, with no function limit; it writes to an isolated database unless `--produzione` is given. Fluid compute must be ON. Details in [SETUP.md](SETUP.md).

**Not planned**: Vercel Pro (800s, raising `maxDuration` in the three long routes: deep-value, verify, research), a queue+polling architecture or Vercel Workflows (no duration limit, at the cost of a new data model and of live token-by-token streaming). Evaluated and not planned for a personal tool.

---

## 🗺️ Roadmap

### Phase 1: User Experience (Next)
- [ ] Manual shares outstanding input UI
- [ ] Loading states with skeleton loaders
- [ ] Enhanced error messages with "Try Again" button

### Phase 2: Data & Calculations
- [x] **Financial dataset + deterministic multiple anchor** — every analysis on a dataset researched on the web (a source per row) or pasted from any source, a historical-multiple anchor computed in code, and a post-check that verifies the model's own valuation bridge and flags price-anchoring
- [ ] Deterministic quant cards (Piotroski / Altman Z / multiples percentile)
- [ ] Sensitivity analysis matrix (WACC vs growth)

### Phase 3: Features
- [x] AI Portfolio Advisor (conversational with portfolio context + Discovery mode)
- [x] Analyst Panel — three independent second-opinion lenses (Skeptic/Optimist/Quality) beside a Deep Value report
- [x] Investment pipeline connective tissue (Decision Panel, Watchlist quick-action, Advisor chip → Deep Value)
- [x] PDF export for valuation reports (Download PDF → browser print → Save as PDF)
- ~~Multi-ticker comparison (side-by-side)~~ — removed; superseded by Advisor → Deep Value
- [x] Mobile installable (PWA)

### Phase 4: Advanced
- [ ] Custom scenario presets with sharing
- [ ] Monte Carlo simulation for probabilistic fair values
- [ ] Community preset library

---

## 📄 License

This project is licensed under the **GNU Affero General Public License v3.0** (AGPL-3.0).

See [LICENSE.md](LICENSE.md) for details.

**Key Points:**
- ✅ Free to use, modify, and distribute
- ✅ Must disclose source code when running as a network service
- ✅ Derivative works must use AGPL-3.0
- ⚠️ No warranty provided

---

## 📞 Support

- 🐛 **Bug Reports**: [Open an issue](https://github.com/GiuseppeDM98/stock-fundamental-analysis-tool/issues/new?template=bug_report.md)
- 💡 **Feature Requests**: [Open an issue](https://github.com/GiuseppeDM98/stock-fundamental-analysis-tool/issues/new?template=feature_request.md)
- 📚 **Documentation**: See [CLAUDE.md](CLAUDE.md) (project state) and [AGENTS.md](AGENTS.md) (code patterns), with one guide per domain in [doc/guide/](doc/guide/) (Advisor, valuation, saved analyses, portfolio, monitor, Yahoo, app shell, dependencies)
- 💬 **Discussions**: [GitHub Discussions](https://github.com/GiuseppeDM98/stock-fundamental-analysis-tool/discussions)

---

## 🙏 Acknowledgments

- **Yahoo Finance** for providing free financial data via [yahoo-finance2](https://github.com/gadicc/node-yahoo-finance2)
- **Next.js team** for the excellent React framework
- **Recharts** for beautiful, declarative charts
- **Open-source community** for all the amazing tools used in this project

---

## ⚠️ Disclaimer

**This tool is for educational and research purposes only.**

- Not financial advice or investment recommendations
- DCF models depend on assumptions that may be incorrect
- Always perform your own due diligence before investing
- Past performance does not guarantee future results
- The authors assume no liability for investment decisions based on this tool

---

**Built with ❤️ using Next.js, TypeScript, and the power of open source.**
