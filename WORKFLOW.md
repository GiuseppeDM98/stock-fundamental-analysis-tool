# Workflow — standing instructions

> **Standing instructions for any AI agent working on this repo.** They are not suggestions and not
> per-session: they hold until this file says otherwise.
>
> **They live in the repo, not in agent memory**: memory is per machine and per install, so the
> rules drift apart; a tracked file travels with the clone. An agent with persistent memory saves
> one pointer to this file, not the rules. If the owner states a new rule, it is added *here*, in that session's commit: to section 3 if it holds
> for this repo only; if it holds for every repo, ask the owner, because it enters the standard
> first (`claude-config/prompts/WORKFLOW_STANDARD.md`) and reaches the repos from there.
>
> Sections 1-2 are the portable standard, identical across every repo that adopts it. Section 3 is
> the only project-specific part: it says what "automate it yourself" and "show the
> before and the after" concretely mean *here*.

---

## 1. Session and collaboration rules

1. **Never commit without explicit approval.** Do not run `git commit` (nor `--amend`) until the
   owner gives the OK for that session's work. Finish it, show the artifact of section 2 (or, for a
   change of documents alone, summarise the diff), then ask. Branches and edits need no approval.
   **That one OK closes the session** (2026-12-17): commit, push, pull request, merge into the
   integration branch, session branch deleted, as far as section 3 goes. «Ok, solo commit» stops
   at the commit. Production is not part of it: it starts only on a yes of the owner that names it
   (2026-12-23), also given beforehand or by naming the production branch. The session then does it,
   following section 3: it waits for the deploy, looks at the live site and records it in the
   documents with a docs-only commit of its own, as is a fix asked or found after the OK: rule 3
   holds up to the OK. Only the steps that need a secret of the owner, or that the machine's
   permissions reserve to the owner, stay the owner's.

2. **One branch per session.** Before starting implementation work, create a new branch from the
   branch that is active at the start of the session, or from the integration branch (section 3) if that
   one belongs to an earlier session. Check which one it is; never assume `master`/`main`.

3. **One commit per session.** Everything from a session is squashed into a single commit.

4. **Always answer in Italian** when working on this repo. This applies to the conversational
   channel; code, identifiers and comments stay in English. **Every tracked document is written in
   the repo's documentation language** (2026-11-01): English in the open repos, Italian where the
   repo's documentation is Italian (its WORKFLOW.md says which). In an English-language repo, Italian
   is reserved for the UI text a document quotes, page and feature names and the owner's own words, quoted as such. A guide still in the
   other language is rewritten when a session rewrites it anyway, never in a session of its own.

5. **Questions and proposals are asked interactively** (2026-09-11). A decision that is the owner's —
   which layers to build, on which surfaces, a wording — goes through the agent's interactive
   question tool, in groups of four, one topic at a time, multi-select where the options are not
   exclusive, the recommended option first; never a numbered list of questions in prose. Each option
   says what it entails: a step left to the owner, a cost, what will be seen.

6. **Figures in tests are invented and round, never the owner's** (2026-10-12). A unit-test
   fixture, an E2E decoy or a seed carries amounts like 2500, 1120, 50: the owner's real data never
   enters the repo, not even as an expected value. A copy of real data that § 3 provides for the
   captures serves them only, and phase G removes it.
   **Nothing of the owner's real data in a tracked file or a commit message** (2026-09-20, 2026-10-15; code comments
   too since 2026-11-15): a draft, comment, critique, screenshot, fixture or example sentence takes
   invented figures and generic names, never an amount, holding, account, start date or family
   detail from the real data. A public repo has no exception; a private one may waive or narrow it
   only in § 3, with the owner's decision and its date. Public data that is not the owner's (a
   listed company's published accounts) is not the owner's data.

7. **After an audit or an analysis, stop and wait for the owner's go-ahead** (2026-10-19). An audit,
   a review or an analysis ends with the findings; no file changes until the owner has chosen which
   fixes to apply and in what order (through rule 5). The independent reading of section 2 is not
   such an audit: its fixes belong to the session.

8. **Dependencies: compare at session start, upgrade in a session of their own** (2026-10-26). If
   the repo has a lockfile, a session first installs from it with every server stopped (`npm ci`,
   `pnpm install --frozen-lockfile`; 2026-11-17: the audit reads the lock),
   then runs the package manager's audit and compares it with
   `doc/guide/dipendenze.md`, which records the date of the last audit, the framework version and
   every open advisory with the owner's decision. The answer is one line: «dipendenze: invariate
   dal <data>» or «N avvisi nuovi: …». A new advisory is written into the guide with its decision,
   asked through rule 5; nothing is upgraded in that session. An upgrade is a session on its own
   branch with its own verification; never `audit fix --force` or the command an advisory suggests:
   the version is chosen and installed by hand, preferring a release at least a few days old. A
   missing guide is created by the session that notices it (`TEMPLATES.md`). A repo without a
   lockfile skips this rule.

9. **`SESSION_NOTES.md` is the session's temporary container** (2026-10-26). A working file in the
   repo root, created at the start of the session and never committed. Before the documents step it
   ends with one block per thing learned: *Cosa* (what was done), *Perché* (the decision behind
   it), *Nota* (traps and measurements, dated), *Dove va a fine sessione* (`AGENTS.md`
   if it holds for the whole repo · `doc/guide/<tema>.md` if a domain lesson · `WORKFLOW.md` if a
   session rule · `CLAUDE.md` if project state · a comment at the right line if it is the why of one
   line). The documents step, which comes before the gates, writes every entry into its
   destination and deletes the file; a note that names no destination is lost. A `SESSION_NOTES.md` still on the
   remote means a session was not closed.

10. **The commit's «Model: … · effort …» line is never asked** (2026-11-18, 2026-12-17). A session
    that implements a spec writes its own model and the effort the spec names; without a spec it writes its
    own model, and the effort only if it knows it. The owner says so if they changed either.

---

## 2. Verification (*collaudo*)

The session that writes a change verifies it whole, before its single commit (2026-12-17). **Every
phase, A to G, is the agent's.** The owner reads one artifact at the end and answers: OK, or what to
change. This section says what must be true; the `collaudo` skill (`~/.claude/skills/collaudo/`)
holds the scripts and the page. Where the skill is missing (a cloud session), say so and follow this
section by hand.

### Five obligations

1. **You prepare the test data.** A throwaway script, never tracked, plants **decoy words** that
   exist nowhere else in the data (*fenicottero*, *ornitorinco*). Where a list changes: zero, one
   and many rows.

2. **Run the phases in a row**, without waiting for a go between them. Stop only for a step of the
   closed list in obligation 4: one step per message, with the exact command or page and its
   expected outcome.

3. **State the expected outcome before running, not after**: otherwise the reading bends to fit what
   happened.

4. **Automate every check.** Drive a real browser with a test identity, and verify against the
   database or the HTTP response, never the look of the page alone. See a new check fail once before
   you trust it. A guard takes the pair: one's own resource accepted, someone else's refused, same
   shape. **Only these steps are the owner's**: the yes to production, and those of its steps that
   need a secret of the owner · a real login (OAuth, MFA, a protected preview) · a real phone or
   device · a call to a paid model or service · paper · hardware or secrets. A spec names the step
   and its reason. A text that asks more of the owner is out of date: this list wins, and the
   session corrects it in the files it edits anyway.

5. **Show the before and the after in one artifact, then ask for the OK.** Before the first
   edit, capture on the starting code every screen that will change. At the end, capture them again
   with the same script, data, clock and widths. Use the copy of real data § 3 names, or fixtures
   when that copy lacks the state to show. With nothing visible, the pair is a measure or an answer,
   before and after. Captures of real data live only in the scratchpad and in the private artifact,
   never in a tracked file.

### The phases

| | Phase | What it establishes |
| --- | --- | --- |
| **A** | Invarianza | What worked before still works |
| **B** | Cambio di contesto | The new role or state is really active |
| **C** | Comportamento nuovo | It does what it must, and not what it must not |
| **D** | Sotto la UI | The same rules hold when the route is called directly |
| **E** | Casi negativi | Someone without rights is refused, with the right error |
| **F** | Prima e dopo | It looks, answers and reads right to the person who uses it |
| **G** | Ripristino | Configuration restored, fixtures and scripts removed |

Skip a phase that has no object, and say so. What a phase finds becomes a test. Phase F is three
checks:
- **Look**: open every pair yourself, beside probes for overflow, widths and console errors.
- **Use**: real clicks and keys on every control that changed. It answers, or says beside itself why
  it is off; a field keeps a long and a decimal value; the page holds still while content arrives;
  the time from click to answer is compared with the before.
- **Read**: list every new word, label and figure with what it counts. Recalculate each new figure
  from the raw data, not with the app's code. An agent that has not read the spec says what it
  understands. A rule of the owner's that the spec does not state becomes a question in the artifact,
  with the figure beside it: two at most.

**An anomaly blocks the commit**, even seen once: a wrong figure, a lost write, a control that does
not answer. Explain it and fix it, or put it at the top of the artifact for the owner to decide.
Never file it as a blind spot.

### The independent reading

After the last change to the code, read-only agents that have not seen the conversation compare the
diff with every criterion, decision and shared contract of the spec, and look for who else reads the
data it changes. Another agent tries to refute each finding. Fix what stands, with its test, and have
the fixes read again, until a round finds no runtime defect; after three rounds, what is left goes to
the owner. The same commit moves what is still true into the guides and deletes the spec: no later
session retires it. A step left to production stays in the series index until it is done.

### The suite and every long run

**Documents first, suite last** (2026-11-22). Finish every edit, documents included, before the
gates. Change nothing in the repo while the suite runs; if a file changes after, run it again.
**One launcher, one waiter** (2026-12-17): the skill's `corsa.mjs` runs it in view in the Terminal
panel, output not redirected; its wait, in the background, ends when the run ends, dies, goes silent
or loses a service. Write no other wait. Reds that follow a dead service are not results.
**A browser suite on a shared backend gives each worker its own data** (2026-11-26): a database,
project or tenant picked by the worker's index and seeded alike. Specs name no backend or session by
literal (one helper does), read nothing another file wrote, wait on conditions and not on time; the
trace is kept only on a retry; the whole run uses a production build. The worker count is measured,
and a test green only at its retry is read like a red. § 3 carries the line `Browser tests: workers <N> ·
isolation <mechanism> · whole run <wall> on <date> (<tests> tests)`; `workers 1` gives its reason.
Nothing else runs on the machine while the suite is measured or gated.

### The artifact

One private page in plain words, checked at 1280 and 390 before it is shown, its link in the last
message. In this order: what is asked of the owner and what could go wrong · what changes, for whom
and from when · what needs the owner's eye (words, figures, look) · the pairs, most important first,
identical ones counted in one line · the defects found · the phases · **what was not covered, and who
covers it** · the steps left to the owner. If the owner asks for a change, capture again the pairs it
touches and update the same page: the capture and seeding scripts stay in the scratchpad until the commit.

### Closing

`node ~/.claude/processi-collaudo.mjs` is the first gate (2026-11-09): zero, or none starts. Close
only what this session started; another session's processes are never touched, unknown ones only on
the owner's yes. The outcome is one line in `CLAUDE.md`; the signals, with one line on the defects
found and by whom, go in the commit message. *A verification that was not recorded counts as not
done.*

---

## 3. What this means in THIS repo

The rules above are the standard. This section is the local translation of obligations 4 and 5: the only part to rewrite when the tooling changes. The why, the history and the measurements behind each line are in `doc/guide/collaudo.md` («the guide»).

### The commands that exist (read from `package.json`)

| Purpose | Command |
| --- | --- |
| Collaudo count (first gate) | `node ~/.claude/processi-collaudo.mjs` — zero collaudo trees and forgotten services (the Next `dev`/`start` server), or the gates do not start (§ 2) |
| Unit/component tests (Vitest, jsdom; `e2e/` is excluded) | `npm run test` (`npm run test:watch` to iterate) |
| Type-check everything (app, `__tests__/`, `e2e/`, `scripts/`) | `npm run typecheck` (= `tsc --noEmit -p .`) |
| Type-check + production build | `npm run build` (= `prisma generate && next build`) |
| End-to-end suite (Playwright, Chromium, no AI, no Yahoo) | `npm run e2e` · one spec: `npx playwright test --project=e2e e2e/pages.spec.ts` |
| Visual screenshots, desktop 1280×800 + phone 390×844 | `npm run e2e:visual` · regenerate baselines: `npm run e2e:visual:update` |
| Isolated database | create: `npx tsx e2e/prepare-db.ts` · re-seed, idempotent: `npm run seed:e2e` |
| All the gates | `npm run ci:local` |
| Dev server | `npm run dev` (port 3000, **reads `.env`: see the warning below**) |

`npm run lint` is `next lint`: deprecated and interactive here, do not use it.

### The gates (`npm run ci:local`)

There is **no remote CI**: `.github/` only holds issue templates and the owner chose to run the gates locally. With the documents done and the count at zero, `scripts/ci-local.sh` runs, fail-fast:

1. `npm run test`
2. `npm run typecheck`
3. `npm run build`, through `e2e/run-isolated.ts` on a freshly seeded `.e2e/e2e.db`, so the build can never reach the Turso database named in `.env`
4. `npm run e2e` against that production build (`E2E_SERVER=start`, i.e. `next start -p 3200`)

It goes through `corsa.mjs` (§ 2), like a whole Vitest or e2e run by itself; no `--porte`: the suite starts and stops its own server. Lint, `npm audit` and the visual screenshots are not stages. After `npm ci` or on a fresh checkout run `npx prisma generate` once, or stage 2 fails (the guide, § 1.1).

**On Windows** (§ 1.2 there): `npx playwright install chromium` once before stage 4; from Git Bash `$(pwd -W)` for `$PWD` and a full URL for a page; a leftover `next dev` holds port 3200 until `taskkill /PID <pid> /T /F` on the `npx` root.

### The end-to-end suite (Playwright)

Browser tests: workers 1 (one SQLite file, mutated in file order) · isolation one SQLite file per run · whole run 22 s on 2026-11-28 (43 tests)

`npm run e2e` recreates and seeds `.e2e/e2e.db`, starts `next dev -p 3200` on it, signs in the fixture users (storageState in `.e2e/state/`) and runs the specs.

- **Never production.** Every child process is forced onto `.e2e/e2e.db` with empty keys (`e2e/support/env.ts`); any non-`file:` URL aborts the run.
- **Never paid or remote calls.** Quotes, the price history and FX are stubbed, off-localhost requests blocked, and an AI, earnings or watchlist-run call fails the test (`e2e/support/test.ts`).
- **Assertions pair visible decoy text with DB rows** (`e2e/support/db.ts`). Phase E's pair is `authorization.spec.ts`: the app has no roles, data belongs to a user, a foreign id answers 404 and the row is unchanged.
- **Never beside another `next dev` / `next build` of the same checkout** (shared `.next`); port 3200 free; no source edits while it or a manual server runs.
- **Artifacts** (`.e2e/`, `playwright-report/`, `test-results/`) are gitignored; a failure's trace: `npx playwright show-trace test-results/<test>/trace.zip`.
- **Visual baselines**, per session, gitignored, valid for the UTC day, are the net under the pages a change must NOT move: `npm run e2e:visual:update` before it, `npm run e2e:visual` after it.

### The isolated environment: NEVER production data

**`.env` (or `.env.local`) points `TURSO_DATABASE_URL` at the hosted Turso database (`libsql://…`)**, so a plain `npm run dev` reads and writes production data. Anything run by hand overrides the variables in the shell, which win over both files:

```bash
npx tsx e2e/prepare-db.ts   # a new .e2e/e2e.db: schema and fixtures (npm run seed:e2e needs one that exists)
DATABASE_URL="file:$PWD/.e2e/e2e.db" TURSO_DATABASE_URL="file:$PWD/.e2e/e2e.db" TURSO_AUTH_TOKEN="" \
  NEXTAUTH_URL=http://localhost:3200 npx next dev -p 3200
```

Started with `run_in_background`, checked with a `curl` on `http://localhost:3200/login`, stopped by PID in phase G, with `.e2e/` deleted. Add `ANTHROPIC_API_KEY="" DEEPSEEK_API_KEY=""` unless the step is a paid run: the research route then answers 503, and a Deep Value or lens phase ends in an `error` event, without spending. After a schema change restart it (AGENTS.md, gotcha #7).

- **A**: `e2e-a@example.test`, password `e2e-password-123`: the analyses, positions, watchlist, snapshots and advisor session. **B**: `e2e-b@example.test`, same password: one analysis, one position, one dataset. Inventory: the guide, § 4; ids, decoys and stub prices: `e2e/support/fixtures.ts`.
- **A throwaway user**: `POST /api/auth/register` with `{ "email": "e2e+<tag>@example.test", "password": "<8+ chars>" }` (201 unless `DISABLE_REGISTRATION` is `true`), then the sign-in over HTTP of the guide, § 4.
- **Reading the state**: `sqlite3 .e2e/e2e.db "SELECT …"` (where installed), the read-only helper in `e2e/support/db.ts`, or `DATABASE_URL="file:$PWD/.e2e/e2e.db" npx prisma studio`.
- **Proofs with the command**: `/deep-value` without `--produzione`, on `~/Documents/stock-analysis-runs/prove/` (guide § 6).
- **Production**, read-only `SELECT`s and never a write during a collaudo: `turso db shell stock-analysis`, after the owner's login (`! turso auth login` in the prompt: the CLI session expires). The Windows checkout has no `turso` CLI (2026-11-22): install it there first. Check that a throwaway user is **absent** there when a manual run is the first one after a change to the env handling.

### Obligation 5: how to photograph the before and the after

- **The server** is the one above, on `http://localhost:3200`, a fresh seed on each side, the AI keys empty; with the fake server, `ANTHROPIC_API_KEY=dummy` and `ANTHROPIC_BASE_URL` on it. A comparison run's page is captured after the after-side seed and the run, before any new seed. No copy of real data here.
- **Getting in**: email and password, no OAuth, no MFA. `accesso` is the form: `{ "url": "/login", "passi": [["aspetta", 3000], ["scrivi", "css=#email", "e2e-a@example.test"], ["scrivi", "css=#password", "e2e-password-123"], ["clic", "Sign in"]] }`. The wait comes first: a click before hydration sets no session (2026-11-09). `.e2e/state/` opens only the suite's own server.
- **So the screen is not empty**: the seeded tickers are invented and quotes are live in this mode, so prices and verdicts are missing and `/analyze` stops at an error (2026-10-29). The plan's `prepara` installs the suite's own guards, and `cattura.mjs` runs with `npx tsx`: the guide, § 5.
- **`orologio`**: midday UTC of the seed's day, as in `e2e/visual.spec.ts`; both sides on the same UTC day.
- **The pages that count**, at 1280 and 390: `/` · `/analyze?ticker=FNCT.MI` (a dataset to reuse) and `?ticker=OKPI` (none) · `/analyses` · `/analyses/e2e_an_grounded`, `e2e_an_panel` (three lenses), `e2e_an_legacy` (old format) · `/portfolio` · `/watchlist` · `/advisor` · `/login`. One theme, dark. English first; Italian is the «Select language» button.
- **Not a page**: the PDF is the page under `page.emulateMedia({ media: "print" })`; the email digest is `renderWatchlistDigestHtml` written to a file by a `tsx` script, never the cron; a model's answer comes from a fake server on `ANTHROPIC_BASE_URL`, or from a paid run (below).
- **A window for the owner, only if they ask to see something live**: the guide, § 5.

### Obligation 4: automate it here

- **Not covered by the suite**: the AI paths (`/api/ai/*`, the earnings lookup, the analyst panel's Run button), the cron routes and the email digest, the `/analyze` search, the add/close-position and watchlist add/edit modals, sending an advisor chat, the IT language toggle, PDF export. A change in one of these needs a purpose-written spec or a script of yours.
- **The owner's steps here, and no others**: the yes for each paid AI run · the yes to production, a Turso migration, Vercel's logs · the login of the `turso` CLI · a real phone, for the installed PWA.
- **Paid runs** (the owner's rule, 2026-10-29): Anthropic cost is not a constraint, so run every real check the collaudo needs; DeepSeek credit is low, so ask before any DeepSeek run. The ticker or paste, unless the spec fixes it, and the OK for the runs come from the owner, asked once with the list and the estimated cost. The costs go in the commit message; measured ones: the guide, § 6.
- **Around a real run** (§ 6 there): a throwaway proxy on `ANTHROPIC_BASE_URL` shows what the model got; a driver waits for the phase's end event, not for the button, and calls a long route with `node:http`, not `fetch` (300 s, 2026-11-22); its rows are exported to the scratchpad before any gate, because `npm run e2e` and `ci:local` recreate `.e2e/e2e.db` (2026-11-20).

### Where things are recorded

- **Branches**: `main` is the default, `develop` the integration branch. A session branch is `feature/`, `fix/`, `refactor/` or `chore/` + a short slug, from the branch that is active at the start (normally `develop`); one Conventional Commit (`DEVELOPMENT_GUIDELINES.md`), then a PR **into `develop`, never into `main`**.
- **The owner's «ok» goes as far as `develop`** (2026-12-17): commit, push, PR, merge commit, session branch deleted. That merge publishes nothing: Vercel's production is `main`. `develop` → `main` is production: the session does it on a yes that names it (2026-12-23), once, at the end of the series (D-159 in `doc/evoluzioni/00-INDICE.md`). A Turso migration is production too: a step of its own in the page (command, order, read-back; AGENTS.md § Prisma 7 + Turso), done only on a yes given for it, otherwise it waits in the index.
- **The session that implements a spec deletes it**, in the same commit (2026-12-17); how, in this series: 00-INDICE § 8. **The last spec takes the whole folder.**
- **`SESSION_NOTES.md`** (git-ignored, rule 9) also names the actions after the merge and the user impact, or "no perceptible user impact". Beyond rule 9: an error that cost more than 30 minutes → `AGENTS.md`; user or setup documentation → `README.md` / `SETUP.md`; a user-facing change → `Draft Release Temp.md`.
- **`Draft Release Temp.md`**: GitHub Release format; an entry on the same page is brought to its final state, not added twice; in its sections: `## ✨ New Features` · `## 🐛 Bug Fixes` · `## 🔧 Improvements` · `## 🔒 Security` · `## 📚 Documentation`.
- **`CLAUDE.md`**: the session's "Last Updated" entry (English) replaces the previous one, and a section the session changed is updated in place (a spec declares the balance in its § 9: T-22 of 00-INDICE). Hard limit 40,000 characters, CR excluded, never counted with `wc -c` (00-INDICE rule 3).
- **Conventions live elsewhere**: `CLAUDE.md` (project state, hard invariants such as the position-blind Deep Value), `AGENTS.md` (patterns and numbered gotchas: read the section of the domain you touch), `COMMENTS.md` and `DEVELOPMENT_GUIDELINES.md` (both before writing code, every session). Touching `lib/ai/deep-value-prompts.ts` keeps the golden `__tests__/deep-value-prompts-golden.test.ts` green; it is regenerated only when a spec declares it.
- **Rule 6 here** (the owner's decision, 2026-10-19): the fixtures built on a listed company's published accounts (the Iren case in `__tests__/grounding-basis.test.ts`, Iren and Webuild in the `grounding-postcheck`, `-anchors`, `-reconcile` and `-prompt-format` tests) are public data and stay; a figure of the owner's own portfolio, positions or analyses never enters a test.
