# Setup Guide

This guide walks you through running the Stock Fundamental Analysis Tool locally, from cloning the repo to a fully working development environment. For a feature overview, see [README.md](README.md).

---

## Prerequisites

- **Node.js** 22.22.2+ or 24.15+ (the test suite's jsdom asks for it; the app alone runs on 20.19+) and **npm** 11 to install (AGENTS.md gotcha #30)
- **Git**

External accounts you will need:

| Service | Required for | Free tier |
|---------|-------------|-----------|
| [Anthropic Console](https://console.anthropic.com) | AI Analysis and Deep Value Analysis | Yes (credits on signup) |
| [Turso](https://turso.tech) | Production database | Yes — not needed for local dev |

---

## Quick Setup (local SQLite, no cloud accounts)

The fastest path to a running app. Uses a local SQLite file for the database — no Turso account needed.

```bash
git clone https://github.com/GiuseppeDM98/stock-fundamental-analysis-tool.git
cd stock-fundamental-analysis-tool

npm install

cp .env.example .env
```

Edit `.env` and set these two values:

```bash
NEXTAUTH_SECRET="$(openssl rand -hex 32)"   # paste the output
ANTHROPIC_API_KEY="sk-ant-..."              # from console.anthropic.com
```

Leave everything else at the defaults in `.env.example`.

Run the database migrations and start the server:

```bash
npx prisma migrate dev
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Search for a ticker such as `AAPL` to verify the app is working.

---

## Environment Variables

Full reference for every variable in `.env`.

`.env` is the one env file this repo uses: Next.js reads it, and so does the Prisma CLI (`prisma.config.ts` loads it through `dotenv/config`), which ignores `.env.local`. Next.js also reads a `.env.local` and lets it win over `.env`; avoid keeping one, or the app and `npx prisma migrate dev` can end up on different values. A variable already set in the shell wins over both files (WORKFLOW.md §3 relies on this to keep a manual run off the production database).

| Variable | Required | Local default | How to get it |
|----------|----------|---------------|---------------|
| `DATABASE_URL` | Only for `prisma migrate dev` | `file:./dev.db` | No account needed |
| `TURSO_DATABASE_URL` | Yes (app runtime) | `file:./dev.db` | No account needed in local dev |
| `TURSO_AUTH_TOKEN` | Production only | leave empty — not needed for `file:./` | [turso.tech](https://turso.tech) |
| `NEXTAUTH_SECRET` | Yes | — | `openssl rand -hex 32` |
| `NEXTAUTH_URL` | Yes | `http://localhost:3000` | Fixed value in local dev |
| `ANTHROPIC_API_KEY` | Yes (for AI features) | — | [console.anthropic.com](https://console.anthropic.com) |
| `DEEPSEEK_API_KEY` | No (only for the DeepSeek models, with their web search and fetch) | — | [platform.deepseek.com](https://platform.deepseek.com) |
| `DISABLE_REGISTRATION` | No | `false` | Set to `"true"` to block new signups |
| `CRON_SECRET` | Production / cron testing (also set in the Vercel project settings) | — | `openssl rand -hex 32` |
| `RESEND_API_KEY` | Only for the watchlist email digest | — | [resend.com](https://resend.com) |
| `RESEND_FROM_EMAIL` | Only for the watchlist email digest | `onboarding@resend.dev` in dev | A sender on a domain verified in Resend, e.g. `watchlist@yourdomain.com` |

---

## Database Setup

### Option A — Local SQLite (recommended for development)

No external account. Both `DATABASE_URL` and `TURSO_DATABASE_URL` point to `file:./dev.db`, and `TURSO_AUTH_TOKEN` can be left empty — the libSQL adapter used at runtime accepts local file paths, so no Turso account or token is needed.

These are already the defaults in `.env.example`. Run migrations once:

```bash
npx prisma migrate dev
```

A `dev.db` file is created in the project root. Inspect it at any time with:

```bash
npx prisma studio          # web UI at localhost:5555
```

### Option B — Turso (required for production, optional for dev)

Use this option if you want to replicate the production setup or deploy to Vercel.

1. Create a free account at [turso.tech](https://turso.tech) and install the CLI:

   ```bash
   curl -sSfL https://get.tur.so/install.sh | bash
   ```

2. Create a database:

   ```bash
   turso auth login
   turso db create stock-analysis
   ```

3. Apply every migration, in name order (the folder names start with their timestamp):

   ```bash
   for f in prisma/migrations/*/migration.sql; do turso db shell stock-analysis < "$f"; done
   ```

   Without the `turso` CLI (Windows), apply each file as one `client.migrate()` batch of `@libsql/client`: AGENTS.md § Prisma 7 + Turso. Until 2026-10-30 this step listed only the first four of the 21 migrations.

4. Get the connection URL and auth token:

   ```bash
   turso db show stock-analysis --url   # → libsql://stock-analysis-<org>.turso.io
   turso db tokens create stock-analysis
   ```

5. Update `.env`:

   ```bash
   TURSO_DATABASE_URL="libsql://stock-analysis-<org>.turso.io"
   TURSO_AUTH_TOKEN="<token from step 4>"
   ```

> **Note:** `DATABASE_URL` still needs to be `file:./dev.db` because the Prisma CLI (used for `prisma migrate dev`) does not support libSQL directly. Only `TURSO_DATABASE_URL` is used at app runtime.

---

## Running the App

```bash
npm run dev      # development server on :3000 with hot reload
npm run test     # run the Vitest test suite once
npm run build    # type-check + production build (use instead of npm run lint)
npm run e2e      # Playwright end-to-end suite on an isolated local database
npm run ci:local # tests + type-check + isolated build + e2e (the gate before a PR)
```

### Verify your setup

After `npm run dev`, check each feature:

- [ ] [localhost:3000](http://localhost:3000) loads the dashboard
- [ ] Searching `AAPL` shows the current price and DCF scenario
- [ ] Register a new user account at `/register`
- [ ] "Generate AI Analysis" streams a report (requires a valid `ANTHROPIC_API_KEY`)
- [ ] Adding a position at `/portfolio` shows live P&L

---

## Testing the Cron Job Locally

The portfolio snapshot cron runs automatically on Vercel every weekday at 20:00 UTC. To trigger it manually in local dev:

1. Set `CRON_SECRET` in `.env`:

   ```bash
   CRON_SECRET="dev-cron-secret-local"
   ```

2. With the dev server running, call the endpoint:

   ```bash
   curl http://localhost:3000/api/cron/portfolio-snapshot \
     -H "Authorization: Bearer dev-cron-secret-local"
   ```

A `PortfolioSnapshot` row is written for each user with an open position that can be valued, a sale it can record or a dividend it can convert that day (`processed` in the answer counts the users read, not the rows written).

---

## Production Deployment (Vercel)

1. Fork this repository and connect it to a [Vercel](https://vercel.com) project.
2. Set all environment variables in the Vercel project settings:
   - `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` (Option B above)
   - `NEXTAUTH_SECRET` (new random value — not the same as local)
   - `NEXTAUTH_URL` set to your public domain (e.g. `https://your-app.vercel.app`)
   - `ANTHROPIC_API_KEY`
   - `CRON_SECRET` (new random value)
   - `DISABLE_REGISTRATION="true"` if you want to lock signups after setup
3. Deploy. Vercel reads `vercel.json` and registers the cron job automatically.

> **Note:** Do not reuse secrets between local and production environments.

### ⚠️ Vercel Hobby plan: long AI runs stop at 300 seconds

The AI routes call the model with a high reasoning effort plus web search. A Deep Value run (`/api/ai/deep-value`) or an analyst lens (`/api/ai/deep-value/verify`, one request per phase: blind, critique, final numbers) takes minutes, split since 2026-11-22 into requests that fit the ceiling (per phase, at `high`, the highest effort since: the Deep Value's four 41-187 s, a lens's three 8-151 s; the guide, § 2.9); the Advisor and the earnings lookup usually fit. On Vercel every API route is a function whose `maxDuration` is capped by the plan (Fluid Compute, Vercel's default — checked against Vercel's docs on 2026-10-20):

| Plan | Default | Max `maxDuration` |
|---|---|---|
| Hobby | 300s | 300s |
| Pro | 300s | 800s (1800s in beta) |
| Enterprise | 300s | 800s (1800s in beta) |

**A run that goes past 300s on Hobby is killed** and the report stops mid-stream: streaming doesn't help, since Vercel counts total execution time, not whether the response is still being written. Both `/api/ai/deep-value` and `/api/ai/deep-value/verify` export `maxDuration = 300`, the Hobby ceiling, so the limit is declared in the code rather than left to the platform default. So does the research stage, `/api/ai/research`, one request per part since 2026-11-22 (statements, market, estimates, each answering with JSON at its end): 12–126 s each on Claude Sonnet 5.5, where it was 245-668 s as one request; on DeepSeek V4 Pro a part can still pass 300 s (405-796 s as one request, 2026-10-30), so a DeepSeek research runs from localhost.

**Fluid compute must be ON** (Project → Settings → Functions): without it the ceiling is 60 s and every phase is cut.

Every AI phase is one request ≤ 300 s, persisted by the server and retried from its phase (2026-10-27): a cut run leaves its row, and «Retry» on `/analyses` resumes it. What can still exceed the ceiling is one phase (a single request with all its search rounds): see the measured durations in `doc/guide/valutazione.md` § 2.9; localhost remains for that case:

- **The app on localhost**, which has no function-duration limit. Mind the database: `.env` points at the production Turso database, so a plain `npm run dev` writes there — which is what you want for a real analysis, never for a test (WORKFLOW.md § 3).
- The `/deep-value` Claude Code command (`.claude/commands/deep-value.md`) is suspended until its realignment pass (D-76): it would save analyses in the old format.

Upgrading to Pro lifts the ceiling to 800s by raising `maxDuration` to 800 in the three long routes (deep-value, verify, research). A queue+polling architecture, or Vercel Workflows (no duration limit), would remove it on Hobby too, at the cost of a new data model and of live streaming — evaluated and not planned for a personal tool.

**Measured after the split** (2026-11-22, Opus 4.8 `high`, localhost, ENAV.MI): every lens request and every Deep Value request under 240 s (the Deep Value took 338 s as one request); the research, 245-496 s that day as one request and 668 s on CE.MI on 2026-11-20, is three requests since the same day: CE.MI took 207 s in all, its longest part 126 s. **Measured on Opus 5.5 `high`** (2026-11-28, the default since that day; 25 runs and 15 lenses on five tickers, localhost): no request past 240 s, the longest a 177 s valuation; per phase in `doc/guide/valutazione.md` § 2.9. On Claude no phase measured from localhost passes 300 s; Vercel itself is read at the end of the series.

---

## Troubleshooting

**429 errors from Yahoo Finance**
Yahoo Finance rate-limits rapid requests. Wait 30 seconds and search again. The app retries twice with backoff automatically.

**Prisma error: table not found**
You have not run the migrations yet. Run `npx prisma migrate dev` and restart the dev server.

**`NEXTAUTH_SECRET` missing or invalid**
Generate a new value with `openssl rand -hex 32` and add it to `.env`.

**AI Analysis returns an error**
Verify that `ANTHROPIC_API_KEY` in `.env` is a valid key from [console.anthropic.com](https://console.anthropic.com) and that your account has available credits.

**`prisma generate` errors after pulling changes**
Run `npx prisma generate` to regenerate the Prisma client after any schema changes pulled from the repo.
