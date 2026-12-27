## ✨ New Features

- **Next-earnings calendar for your stocks** — know when a company next reports, so you know when to re-run its analysis. On the Saved Analyses, Watchlist, and Portfolio pages, each stock has a **"Find next earnings (AI)"** button that looks up the next results date via AI web search and remembers it (with the date it was fetched and a 🔄 to refresh). The Saved Analyses page lists all upcoming dates nearest-first in an "Upcoming earnings" strip, and shows an amber **"New data since last analysis"** nudge when a company has reported since you last analysed it — a clear signal it's time for a fresh look. Works for companies that report quarterly, half-yearly, or annually.

- **AI Deep Value analysis** — the core of the app. A single AI panel on `/analyze` produces a full equity-research report for any stock worldwide, including tickers where market data is incomplete. The kind of company sets the two valuation methods (a DCF for an operating company, price to tangible book for a bank or insurer, the regulated asset base for a network that publishes it, else EV/EBITDA, the value of its assets for a holding, each with its own cross-check, which is a dividend model when the company pays out at least half of its earnings); the AI works on the stock's financial dataset (below) and searches the web only for what is newer, and writes a structured report (Company Overview, Competitive Moat, Valuation Method, Key Financial Data & Quality Metrics, Bull/Base/Bear cases, Key Risks, Near-term Catalysts, Investment Summary) that you read as it is written, closed by the valuation: Bull / Base / Bear fair values, a 3×3 sensitivity grid and a three-year dividend outlook — saved with the analysis as structured data, so the saved page reads the valuation back without re-reading the report. On Claude the stock is valued **five times on the same facts and the median valuation is kept**, so the number depends less on a single run; the saved page shows the range of the five and the methods they used. Available in 8 languages (EN, IT, ES, FR, DE, PT, ZH, JA).

- Added **a financial dataset behind every analysis**: on `/analyze`, **"Search the web for the data"** gathers the statements from the company's own documents in three visible steps of a few minutes in all, asking a bank, an insurer or a regulated network for the figures that describe it (tangible book value, RoTE, CET1, combined ratio, regulated asset base) and taking today's share count from the stock's quote when the documents give none, and a bank or an insurer no longer for an EBITDA it does not have (statements, then multiples and peers, then estimates; a failed multiples or estimates step offers **Retry** for that step alone or **Continue without**, which leaves a note that the section was not collected), or you paste typed blocks (income statement, balance sheet, cash flow, multiples, estimates, a peer) from any source (special dividends are left out when the pasted text tells them apart) and the two are merged, then a preview shows the company's profile (proposed by the AI with its reason, yours to correct, and asked of you when it does not know the company; if you pick a kind whose figures were never searched for, it says so and, on data researched on the web, offers to run the research again), currency and units, a table per statement with each row's source (flagging the ones the research cited without opening), the historical multiples, peers and data-quality warnings, with a retry for any pasted block that failed to transcribe, a **"Refresh data"** button to research again and, once your paste is merged in, **"Edit the pasted data"**. Deep Value starts only once you confirm the dataset and searches the web only for anything newer; the saved report shows the same tables, and for the next 7 days `/analyze` reopens on the dataset with the same choices plus **"Use this dataset"**.

- **Analyst Panel — three independent second opinions** — on any saved analysis, run up to three independent AI passes, each through a distinct lens: **Skeptic** (red-teams the numbers and assumptions), **Optimist** (builds the constructive bull case), and **Quality** (stress-tests the moat and long-term durability). Each lens commits to its own Bull/Base/Bear valuation and a written critique, run on demand from the saved-analysis page. Every lens that has run is shown next to the base analysis on the valuation ruler and comparison table, with the range of their values, so you can see at a glance how much (and in which direction) independent reviewers disagree. They are second opinions: none of them moves the verdict. Results are saved with the analysis, shown in a distinct panel with a **✓ Reviewed** badge on the list card, regenerable anytime, and included in the PDF export. (Replaces the earlier single "Analyst Review" red-team pass — the Skeptic lens is that same review, now joined by two more perspectives.)

- Added **runs that survive a dropped connection**: the server saves each step as soon as it finishes, so nothing is lost if the connection drops, and a cut run offers **"Retry from: Valuation"** (or from whichever step it reached); after an hour it starts again with a fresh price. A Deep Value analysis runs in four visible steps (web update, valuation with its count, «valuation 3 of 5», report part 1, report part 2) and an analyst lens in three (the blind valuation, the critique, the final numbers; a lens stopped before its numbers shows a **Phase 3 pending** tag). Saved Analyses names the step a run is on, or where it was interrupted, with its **Retry** button.

- Added a **"Web update" card above every new Deep Value report**: what the analysis found online beyond your dataset (results published since, the cost of capital, recent news), each fact with its source. Under it, the four figures the valuation starts from (risk-free rate, beta, latest net debt, shares outstanding) with their date and source, or "not found". It opens on arrival, folds away with a click, and is always printed in the PDF.

- **Computed Margin of Safety & dual fair value** — you no longer pick a margin: each new analysis computes its own, between 15% and 40%, from how wide its scenarios are, how far the second method lands, how much its valuations disagree when there are several, the company's size, and how cyclical and predictable the business is; the analysis page lists each reason with its points, and the report's last section names them. Analyses you already saved keep the margin you chose. The report shows both the intrinsic fair value (what the stock is worth) and the MoS-discounted buy target, for each Bear/Base/Bull scenario. A valuation recap table at the end of every report lists current price vs. fair values with upside/downside.

- **Download reports as PDF** — a **Download PDF** button on both a completed analysis and any saved analysis opens a clean print layout (navigation and buttons hidden, upside/downside and accent colors preserved, paragraphs and tables never split across pages) — choose "Save as PDF" to export.

- **AI Portfolio Advisor** — a conversational `/advisor` page with two modes. **Portfolio mode** knows your holdings, weighted average costs, and a summary the app computes for every stock you hold or analysed (latest valuation, the range of the analyst lenses, Buy/Watch/Over verdict on the live price and how reliable it is, whether it is on your watchlist), so you can ask "which of my positions has the most upside left?" **Discovery mode** starts clean and is purpose-built for finding new ideas — ask for quality compounders, undervalued dividend growers, or sector opportunities and get 3–5 concrete tickers with a thesis, ROIC, valuation setup, and key risk each. When the AI names a stock, it appears as a clickable chip that launches a Deep Value analysis. Conversations are saved and listed in a sidebar. Your selected mode is remembered.

- **See how your estimate evolved** — when you have more than one saved analysis for a ticker, the saved-analyses card shows an evolution panel tracing the % change at **every step across your full save history** (not just the latest vs. the previous one). Each step is a dated block, under a caption naming the metric (base fair value). It's a plain, exact calculation from your saved numbers — so you can watch the thesis strengthen or weaken over time at a glance.

- Added a **reliability next to every verdict** — high, medium or low, computed from the analysis itself: how far apart its valuations are, whether they used different methods, how far the second method lands, whether an analyst lens falls outside, whether an arithmetic check failed, whether the price is too close to the estimate for scenarios that wide, and whether the data under it is weak. It appears wherever the Buy/Watch/Over verdict does (Saved Analyses, the analysis page, a run that has just finished, Watchlist, Portfolio, home, the email digest), never changes the verdict, and the analysis page names the reasons; analyses saved before this release have none.

- Improved **how estimates are written**: three significant figures instead of cents, with the range of the five valuations beside the base case. A share price under 1 now shows up to four decimals on Deep Dive, the report and its checks, Saved Analyses, the Watchlist and the email digest, and the AI reads it that way too.

- Added **"Not valuable" as an honest answer**: when a company's data is too thin, its value comes out at zero or less, or the valuations or the two methods land too far apart, the analysis says it cannot value the stock and why, with what was tried, instead of a price to buy at. Every page, the email digest and the Advisor show it in place of the verdict.

- Improved **what can be analysed**: the kind of company must be confirmed before a run starts, a dataset with gaps is announced under the button, and only company shares can be analysed, watched or added to the portfolio (funds, ETFs and currencies already there stay).

- **Adaptive Hub home** — the home page frames the full pipeline (Discover → Decide → Monitor) with a card per stage, a "Start with the Advisor" call-to-action, and a quick ticker box that jumps straight into an analysis. When logged in it surfaces a recent-activity strip: your three most recently analysed stocks, each with its Buy/Watch/Over verdict, portfolio P&L, and watchlist count.

- **Portfolio Tracker** — track real purchases with live P&L at `/portfolio`. Supports EUR, USD, GBP, CHF, JPY, CAD, AUD, SEK, NOK, DKK with automatic FX conversion to EUR (via [Frankfurter API](https://api.frankfurter.app)). Positions for the same ticker are grouped into a single Weighted Average Cost (DCA) row with an expandable per-purchase breakdown, toggleable to a flat per-purchase view.

- **Close a position (full or partial sale)** — sell all or part of a holding directly from the portfolio, recording the sale price and date. Closed positions move to an archived "Closed positions" section showing realized profit/loss, while the P&L history chart marks the sale date with a violet "Sold" marker — so a drop in value or cost basis reads as a tracked sale, not an unexplained market crash. Selling part of a position splits it cleanly: the remainder keeps tracking live P&L as before, and the sold portion is archived with its own realized result.

- **Portfolio summary, redesigned** — the top of `/portfolio` now leads with your current value and unrealized P&L, followed by a compact ledger row of cost basis, realized P&L, total, and dividends received. The P&L history chart gained a legend.

- **Daily price change in Portfolio** — each position shows today's % and absolute move vs. the previous close, in green or red, next to the current price.

- **Capital gains tax & net P&L** — set an optional tax rate (%) per position and the portfolio shows estimated taxes and net P&L alongside the gross gain, both per position and in the summary bar (useful for the Italian 26% rate or any jurisdiction). Taxes are applied only to gains, never to losses.

- **Net P&L on realized gains** — closed positions now show estimated capital-gains tax and net profit alongside the gross realized P&L, both on each closed position card and in the portfolio summary bar — matching the gross/net treatment already available for open positions.

- **Dividend tracking** — add an ISIN to a position and dividends paid on Borsa Italiana are recorded automatically. The summary bar shows a cumulative "Dividends Received" total over your whole history (gross and net when a tax rate is set), and the P&L history chart marks payment days with a green vertical line.

- **Portfolio P&L History chart** — a line chart of portfolio value vs. cost basis over time, captured automatically every weekday after market close. Amber vertical markers flag days you deployed new capital (new position or DCA); hover to see the amount.

- **Exit signal — "At Fair Value"** — when a holding's price reaches the intrinsic base fair value from your most recent saved analysis that has one, an amber ⚠ At Fair Value badge appears in the position row with a Re-analyze → shortcut that runs a fresh, independent Deep Value analysis. The threshold is the point where the margin of safety is fully consumed; use the Advisor afterwards to decide whether to hold, add, or exit.

- **Portfolio ↔ analyses cross-linking** — each position shows how many saved analyses exist for its ticker, expandable inline with date, MoS%, buy target and intrinsic value in the analysis's currency, and a link to the full report, under the current Buy/Watch/Over verdict. Each saved analysis conversely shows an open-position badge with shares, WAC, and live P&L.

- **Watchlist, redesigned with a daily digest** — the watchlist is now a compact card per ticker, matching the saved-analyses page: expand a card for the same **valuation ruler** (buy/watch/rich zones, your fair value, one tick per analyst lens that ran) and a Fair value ↔ Buy target toggle, plus a BUY/WATCH/OVER verdict at a glance. The email digest now arrives **daily**, with a richer per-ticker layout: price, gap vs. the buy target, a Bear/Base/Bull breakdown split into Analysis / each analyst lens that ran, the buy target, and the date of the underlying analysis. The buy target uses the margin of the stock's own analysis, the same as on Saved Analyses (the per-entry MoS% slider is gone). Each entry has a per-row **Analyze** button and a price-proximity badge. Pause the digest without deleting the list, or trigger an update on demand (rate-limited to once per 24h).

- **Saved analyses, redesigned** — reports are grouped by ticker as compact cards showing the live price and a **Buy / Watch / Over-FV verdict** at a glance. Expand a card for a single **valuation ruler** that places the current price on the Bear→Bull range with clear buy / watch zones, your fair value, and one tick per analyst lens that ran, all marked on one axis (with their values), plus a compact comparison table you can flip between fair value and buy target. Metadata (performance, open-position P&L) and actions live in the expanded view; older analyses stay in a collapsible history. Search by ticker/name, filter to "Under FV" (the stocks whose card reads BUY, one priced exactly at its buy target included), or sort by recent / ticker / performance. A performance badge shows `$priceAtSave → $priceNow ±X%`. The saved analysis page itself shows that analysis's verdict and how far the price is from its buy target, also when the live price is unavailable and the price at analysis stands in.

- **User accounts** — register with email and password to save reports, revisit them at `/analyses`, and re-run any analysis with one click (ticker pre-filled).

- **Language toggle (EN / IT)** — switch the entire interface, including number formatting, with one click. Your preference is remembered. AI report language defaults to your selection but can be overridden per report.

- **Installable app (PWA)** — install the app on your device. On Android, Chrome shows an "Install" banner; on iOS, use Share → Add to Home Screen. Once installed it opens in standalone mode with its own icon.

- **Choose your AI model** — a new settings menu (gear icon in the nav bar) lets you pick which AI model powers every analysis: Claude Opus 4.8, Claude Sonnet 5, or the new **DeepSeek V4 Pro** — plus a reasoning-effort level (Low, Medium or High; Low or High on DeepSeek) and thinking on/off, as your default across the app. Deep Value, the Advisor, and the Analyst Panel each also show an inline selector so you can override the default for a single run. DeepSeek is a lower-cost alternative; note it's noticeably slower than Claude on a full Deep Value analysis, since it takes many more research steps to gather the same data.

- **Earnings countdown in the watchlist digest** — if you've looked up a stock's next-earnings date (via the "Find next earnings (AI)" button on Saved Analyses, Watchlist, or Portfolio), the daily email now shows a countdown for it right on the ticker card: "results today," "N days until the next report," or, if you haven't refreshed it in a while, "N days since the expected date" — a nudge to update it.

- Added **deterministic checks on every analysis**: under each report a **"Deterministic checks"** card, with a probability-weighted expected value, recomputes the AI's own math — the valuation bridges and the intrinsic values they give, the scenario order and horizon, a bear case below today's price, the sensitivity grid's centre, the second valuation method, the methods against the company's profile, a dividend each scenario can pay, the cost of capital piece by piece, where the multiple comes from, a bank's multiple against the returns it has really earned and the profit the analysis itself declares, a DCF's yearly flows summed again, the shares used against today's count, and the report's sections — and, on its financial dataset, also dividend coverage and, on an EV/EBITDA-style valuation, the accounting basis, net debt, returns vs. cost of capital and whether the base-case multiple just echoes what today's price implies (on a P/E or dividend-discount valuation those checks say they don't apply instead of comparing unlike multiples; the ones that mean nothing for a bank, an insurer, a holding or a network valued on its asset base are left out, with a line saying how many). A check that cannot be verified reads "unavailable" instead of passing, values in different currencies (pence vs. pounds) are flagged rather than compared, and a saved analysis checks everything against one price: the live one, or the price at analysis, labeled, when the live quote is unavailable.

- Added a **"blind commitment vs. final" view on Analyst Panel reviews**: each reviewer (Skeptic, Optimist, Quality) commits to its own Bull/Base/Bear valuation **before it ever sees your saved report**, and a card, shown as soon as that blind take is ready, sets it beside the final one with the drift, the reason for each change and what the Skeptic's kill price means — so you can tell a genuinely independent second opinion from one that converged on the report's own number. Every reviewer also receives the report's deterministic checks, and its final kill price, reasons and own checks (named in plain words) stay with the saved review when you reopen the analysis; on an older analysis saved without a financial dataset the reviews stay readable but can't be run again, and the model selector is hidden.

- Added a **kill price to the Skeptic review**. Instead of only critiquing the report, the Skeptic now states the market price at which the base thesis is disproved, and what would take the stock there — or explicitly says it couldn't construct one, which is itself a meaningful signal.

- Added **DeepSeek V4.1 Flash** as a selectable AI model — a faster, lower-cost alternative to DeepSeek V4 Pro, available anywhere you can already choose DeepSeek.

- Added a **"Low" reasoning-effort option** for DeepSeek models, next to High, so simpler runs can trade some depth for speed and cost. Switching a run to DeepSeek turns an effort it doesn't offer into the nearest level below it (Medium becomes Low).

- Added **Claude Sonnet 5.5** as a selectable AI model. Pasted-data extraction now always runs on it at medium effort, whatever your default model.

- Added a **Dividend outlook** to every saved analysis with a dividend: the dividend per share reported year by year (growth, payout, years without a cut), the three-year Bull/Base/Bear path in a chart with its sources, its free-cash-flow coverage (the same figure as the deterministic check) and the forward yield on today's price and, if you hold the stock, on your average cost. New analyses also show, under each projected dividend, the earnings or cash flow that pay it and, for a company that pays out at least half of its earnings, the return today's price implies beside the cost of equity. A yield appears only when price and dividend share a currency, and when a company publishes no free cash flow the web research now computes it from operating cash flow and capex, flagged in the dataset, so the coverage can still be checked.

- Added the **`/deep-value` command for Claude Code**: it writes a full Deep Value analysis (the research, the valuation, the report and the three lenses) with the app's own prompts and checks, with no hosting time limit and no API cost. An analysis it saves to the app opens like any other, with a «Claude Code» label on its page.

- **An unfinished analysis says the truth while you wait**: a page left open notices by itself when the hour to resume a stopped run is over (on Saved Analyses, on the run's page and on Deep Value), and Retry, within the hour, keeps the saved notes and report on screen instead of blanking them. Generate, pressed again within a few minutes while the same analysis (same dataset, language and AI settings; not one already valued on a company profile you have since corrected) is still running, takes that analysis up and says so instead of starting, and billing, a second one; after a dropped connection the panel reads the run again by itself; an unexpected failure shows a plain sentence, not the database's text, on a Deep Value run, the research, the paste extraction and the earnings lookup (the lenses and the Advisor still show the error's own text); the Advisor's «N analyses loaded» counts finished analyses only.

- Added **ticker links**: the ticker on Saved Analyses, the watchlist, the portfolio, the home page and in the email digest now links to that stock's own page.

## 🐛 Bug Fixes

- Fixed a **stock with no price reading as a bargain**: a listing quoted at 0 (suspended, for instance) showed as a BUY at a 100% discount on the lists, in the digest and in the Advisor's summary, and a holding in it as a 100% loss. Such a stock now simply has no price: no verdict, no gain or loss, and the saved analysis page falls back to the price at analysis. A new analysis cannot be started on it until it has a price again, and closing such a holding asks you for the sell price instead of proposing one. On the Portfolio page its row says «Price n/a» and a line under the totals names the holdings they leave out; the value-over-time chart keeps the last known price for it, so the line no longer drops and no false «capital deployed» marker appears when the price comes back. A dividend paid in dollars or sterling on a stock you hold in another currency is now recorded too (it used to be dropped).
- Fixed **a price below 0.10 typed by hand losing its zero**: typing «0.05» as the purchase price (or as the number of shares) of a new position, or as the sell price when closing one, left 5 in the field and saved it. The fields now keep what you type.

- Fixed the **watchlist digest email breaking on special characters**: a company name containing «&» or «<» could break that stock's card. Names, tickers and methods now show exactly as typed.

- Fixed **prices compared with values in another currency**: a stock quoted in pence (GBp) against an analysis in pounds (GBP) used to read a hundred times off. The Buy/Watch/Over verdict on Saved Analyses and the Watchlist, the ruler's price dot, the "Under FV" filter, the portfolio's "At Fair Value" alert, a saved report's distance from the price, a position's P&L and the watchlist email now compare only within one currency, with a short note when they can't.

- Fixed **Add to Watchlist on a finished Deep Value analysis** failing whenever a Margin of Safety was set. It now adds the stock, and says so if an add ever fails.

- Fixed **lowercase or padded tickers** (" abc " instead of "ABC") being saved as a separate stock: tickers are now stored trimmed and uppercase, up to 20 characters.

- Fixed the **saved-analysis page staying partly in English** when the app is in Italian: the breadcrumb, Download PDF, Re-run, the disclaimer and the recap-table headers now follow the app language.

- Fixed a **Deep Value or analyst-lens run with an incomplete valuation block** saving half-finished fair values. The report still shows, with a note that its fair values were not saved.

- Fixed the **PDF export from the analysis page including an app "screenshot"** as the first page (the search box, disclaimer, market-data header, and Margin of Safety slider). The PDF now starts cleanly at the report, matching the saved-analysis export.

- Fixed **section headings missing from the PDF** when backgrounds are printed: headings, bold text and links of the report, the analysts' critiques and the deterministic checks now print dark on white.
- Fixed **reports sliding sideways on a phone**: a wide table now scrolls inside its own box and long web addresses wrap, so the page stays still.

- Fixed the **Analyst Review cutting off mid-sentence** on longer reviews — it now has far more room to work, and if it ever does reach the limit a clear "truncated" notice appears with a one-click **Re-run** to regenerate it.

- Fixed a **mislabeled bar on the saved analyses page** — the buy-target gradient bar read "Above/Under FV" when it actually represents your buy target. It now reads "Above/Under Buy Target" and is properly translated.

- Fixed **AI Advisor replies getting cut off mid-sentence** on longer answers — the length limit was too low for detailed Discovery responses. It has been raised substantially, and if a reply ever does hit the cap a clear "response truncated" notice now appears instead of the text simply stopping.

- Fixed **AI responses truncating during long streaming** — a service-worker issue could sever the connection on lengthy analyses (Advisor and Deep Value), cutting the response short. Streaming responses are now delivered reliably.

- Fixed the **Advisor suggesting stocks that are no longer traded** — it once recommended a company delisted years ago. The Advisor now verifies via web search that a ticker is currently listed and actively traded before recommending it.

- Fixed the **Advisor quoting a wrong, stale price** for a portfolio holding (e.g. showing ~2.28 for a stock actually trading at 2.16). The Advisor now receives the real current price of each of your holdings as authoritative ground truth, so its numbers match the live market.

- Fixed the **Advisor inventing reasons for a price move** — it would state a cause (a "vague guidance", a "fund rotation") as established fact without checking. It now must verify any cited cause, news, or event via a dated web search, or explicitly flag the driver as unconfirmed instead of guessing.

- Fixed the **Advisor sidebar labels** ("Conversations", "New chat") staying in English when the app is in Italian.

- Fixed **upside/downside percentages** in Deep Value being wildly understated (a base value 143% above price showed as "+1.4%") — they are now computed directly from fair value vs. the live price.

- Fixed the **Watchlist showing prices in dollars** for EUR-listed tickers that hadn't been analyzed yet — rows now use the live quote's actual currency.

- Fixed being **unable to delete a ticker's only or most recent saved analysis** — a delete button is now in each ticker's header, not only in the older-analyses history.

- Fixed the **analysis page always resetting to AAPL** instead of remembering the last ticker you viewed.

- Fixed the **recap table column header** showing "EUR Fair Value" when a Margin of Safety is set — it now correctly reads "EUR Buy Target (-X%)" since the values are MoS-adjusted (and stays "EUR Fair Value" at 0% MoS).

- Fixed the **Advisor confusing buy targets with intrinsic fair values** when discussing your saved analyses — it now receives both, clearly labeled, so its answers cite the right number.

- Fixed the portfolio summary showing "converted to EUR" **even when all positions are already in EUR** — the attribution now appears only when FX conversion actually happens.

- Fixed the **watchlist frequency label** always showing "Every 2 weeks" even when "Monthly" was selected.

- Fixed the **favicon** not appearing in browser tabs, including incognito mode.

- Fixed Deep Value reports showing intermediate "thinking" text before the actual report, and occasionally **anchoring to the wrong year** — reports now start cleanly and reflect the current date.

- Fixed the saved-analysis detail page and analyses previews not rendering markdown correctly (tables/headings, and a raw JSON block leaking into previews).

- Fixed a **crash on certain tickers** (some European stocks) that data providers return as unavailable — a clear error message is shown instead.

- Fixed the **home page's Portfolio P&L looking out of sync** with the live figure on `/portfolio` — the home value is a daily snapshot, so it's now labeled "as of &lt;date&gt;" to make that clear.

- Fixed the **estimated tax figure showing even when your overall unrealized P&L was a net loss** — a single profitable position no longer triggers a tax estimate that made no sense against a portfolio down overall.

- Fixed the **Portfolio page showing only an error when the value history could not load** — your positions and summary now appear regardless; only the history chart is affected.

- Fixed **sold lots being counted as holdings**, which inflated share counts and skewed the average cost: the open-position banner on a saved analysis, the position badge on Saved Analyses and the Advisor (its portfolio context and its position count) now count open lots only. With lots of one stock bought in different currencies the banner shows no P&L mixed across them, and says so ("the open lots are in different currencies").

- Fixed **AI reviews and analyses being cut off with a "too many search rounds" notice** when using the DeepSeek model — the research budget was raised and each web search now returns more, so DeepSeek runs complete far more often. (Analyses using Claude were never affected.)

- Fixed **report headings left in English** in a report written in another language: an Italian report now titles every section in Italian, numbers and order unchanged.

- Fixed **an occasional stray non-Latin character** (e.g. a Chinese character) slipping into a report or review written in another language.

- Fixed **Analyst Panel reviews occasionally returning a silently incomplete or empty result** after a long web-search session — a rare pausing behavior in the underlying search is now handled correctly instead of cutting the review short partway through.

- Fixed the **Analyst Panel showing a lens's private first-pass reasoning** above its final review, and its blind-valuation card appearing only after the run finished. The card now shows up as soon as the first pass is committed, and a re-run no longer leaves the previous card on screen.

- Fixed **pasted financial data occasionally failing to extract** on the "Prepare data" step, especially on longer or more complex pastes.

- Fixed a **pasted-data extraction issue** where net income and earnings-per-share could be read from two different reporting bases in the same year (e.g. "including" vs. "excluding" one-off items), occasionally triggering a false "EPS doesn't reconcile" warning.

- Fixed **empty pasted blocks making data preparation fail**; they are now skipped with a note.

- Fixed **editing a pasted block after generating a report** leaving the saved analysis and its analyst lenses without your data. A run now keeps the exact data it was generated with.

- Fixed the **"valuation anchored to today's price" warning staying silent** on pastes without an Enterprise Value column. It now fires whenever the model's multiple lands on the one the market implies.

- Fixed the **DeepSeek peak-pricing indicator** showing "peak pricing" on weekends — DeepSeek's peak-pricing hours only apply Monday–Friday, so the badge now correctly shows normal pricing on Saturdays and Sundays.

- Fixed a saved analysis occasionally showing as **raw, unformatted text with no fair-value data** on its detail page — the report now always displays with proper formatting, even on the rare run where the underlying valuation summary couldn't be fully reconstructed.

- Fixed **new saved analyses missing their price at analysis time**, which left the performance badge empty.

- Fixed the **next-earnings lookup returning an error** on some tickers — with DeepSeek it now gets more room to finish its research, and with Claude it no longer runs out of room for its reasoning before giving the date.

- Fixed **AI answers that ended empty or with a misleading error when the model declined a request.** When Claude's safety filters decline (this can happen with Claude Sonnet 5.5), the Advisor, Deep Value and the analyst lenses now end with a visible note saying so, and the next-earnings lookup and the pasted-data preparation say "the model declined" instead of "no parseable result" or "malformed data". A Deep Value report cut off by the length limit now says so too, instead of ending silently.

- Fixed **a busy or rate-limited AI provider being reported as a bad request**: the AI features now answer "try again later" in that case.
- Fixed two readings of the **deterministic checks**: a discounted-cash-flow valuation that declares its enterprise value as the driver is no longer checked as if it were an EV/EBITDA multiple (the card could show a meaningless "1.00x" implied multiple in green), and the "same basis could not be verified" warning of the dataset preview now names the input that is actually missing.

## 🔧 Improvements

- **Deep Value analyses are more rigorous** — reports now incorporate the latest quarterly results (not just annual figures), verify that any cited guidance or business plan is the current version, separate official guidance from estimates, use normalized (recurring) earnings for valuation multiples, differentiate the Bull/Base/Bear scenarios on real fundamentals, and benchmark against the closest comparable companies rather than only large global peers. These directly address blind spots a second opinion used to catch.

- **Valuations resist anchoring to the current share price** — the analysis now derives its valuation multiple from the company's own history and closest peers *independently of the price*, and treats "what the market is already pricing in" as a cross-check that reports the gap, rather than the answer. Reports also deduct minority stakes correctly and vary them across each Bull/Base/Bear scenario, keep the scenario numbers internally consistent (net debt, ROE, share count), compare peers on the same accounting basis, and now end with explicit **"what would prove this thesis wrong"** conditions to watch at the next results.

- **Analyst reviewers are sharper and stay in their lane** — every lens now runs the same structural checks (the valuation bridge, sum-of-the-parts double-counting, peer comparability) that independent reviewers used to catch, and no longer issues a trade instruction more aggressive than the report it's reviewing (e.g. "buy at €X" when the report says hold).

- **Every analyst lens trusts the app's live price** — none of them second-guess a correct current price using stale quotes from the web, so each "above or below fair value" verdict is reliable.

- **Deep Value reports read like professional research** — clearer section dividers, consistent spacing and colors, and the exact same layout whether streaming live or opened from your saved history. The recap table collapses to stacked cards on narrow screens.

- **Deep Value analyses dig deeper** — they run with far more room to work, sourcing up to 5 years of financial data, so reports are more thorough and less likely to be cut short on complex companies.

- **Every analysis is independent of your position** — a Deep Value analysis (and every analyst-panel lens) is never told what you paid or what a previous run estimated, so its fair values can't be unconsciously anchored to your cost basis or nudged to justify holding. Reaching fair value is a checkpoint, not an automatic sell — take the fresh, unbiased numbers to the Advisor, which knows your holdings and can weigh hold / add / exit (including dividend considerations) for you.

- **Cleaner P&L presentation** — performance and P&L deltas appear as colored pill badges with a tinted background, and positions display as `shares × buy price → current price` with an inline P&L badge.

- **Fully responsive** — the app is optimized for phones and tablets: the navigation and Advisor sidebar become slide-in drawers, dense tables collapse into cards, and touch targets are finger-sized.

- **Navigation highlights the current page**, and form inputs show a visible focus ring for clearer keyboard navigation.

- **Quicker follow-on purchases in the Portfolio** — a new **"+ Purchase"** button on each holding opens the Add Position form pre-filled with that stock's name, currency, and ISIN, so buying more of something you already own no longer means retyping it from scratch (and risking a typo that would otherwise split it into a separate line).

- **Watchlist digest now arrives at a consistent local time** — the daily email used to run on a fixed UTC schedule, so it landed an hour later (or earlier) in Italy depending on daylight saving time. It's now pinned to 8am Italian time year-round, ahead of market open, automatically adjusting across the seasonal clock change.

- **Watchlist digest now knows what you already own** — if a watched ticker's price drops below your buy target and you already hold a position in it, the email no longer suggests it as a fresh "buying opportunity." Instead it shows your existing holding (shares, average cost, current P&L%) and nudges you to consider adding to the position rather than treating it as a new buy.

- **Watchlist digest emails no longer arrive on weekends** — since markets are closed Saturday and Sunday, the daily digest now runs Monday through Friday only, so you won't get an email repeating Friday's numbers.

- **The verdict is the analysis's own, and the lenses stand beside it** — on Saved Analyses, the Watchlist, the email digest and the portfolio's "At Fair Value" signal, the Buy/Watch/Over verdict is measured on the analysis itself. Wherever the lenses' values appear (Saved Analyses, the analysis page, the Watchlist, the digest), their range stands beside it ("lenses 95.0–120 · 3"), and says when all of them are above or below the analysis. The email now uses the same verdict words and colours as the app in Italian. A beta that makes no sense for a company (outside 0.3–2.5) is no longer taken from the web: the analysis and each lens pick their own and say why. Every lens now starts from the same interest rate and beta found on the web as the analysis, and is told which of its own sums do not add up before it gives its final numbers.

- **The Analyst Panel works on the analysis's financial dataset** — the Skeptic, Optimist and Quality lenses each reason over the same historical data, anchors and research notes the report was built on instead of re-deriving everything from the finished report, so a lens's critique is checked against the same numbers, not guessed at from scratch.

- **Deep Value analyses now reconcile the dataset's historical multiples to the same accounting basis as its financials** before applying any multiple to them. Previously, a historical multiple computed on a different EBITDA definition than the income statement could silently inflate or deflate the fair value; the report and the deterministic post-check now detect this, show the basis difference, and use the corrected, apples-to-apples multiple, including when the provider's EV-to-equity bridge differs from your pasted statements.

- **Analyst reviews no longer open with praise.** Every review now leads with the errors found, the single most fragile assumption, and the one number that would flip the conclusion, rather than a compliment on the report's execution — a sharper, more useful second opinion.

- Improved the **dataset preview and the deterministic checks card**: they now show the basis-reconciliation result, the multiple the model used next to the one the market implies, and what today's price requires you to believe. Block editors have an edit button and grow as you type.

- Improved how **pasted data is merged**: currency, units and the coverage date now come only from your statements, never from peer comparables or forward estimates, and a currency or units conflict between your blocks raises a warning.

- **Claude Sonnet 5.5 now falls back to Claude Sonnet 5 when it declines** certain requests (cybersecurity-adjacent or AI-research topics) instead of giving up, within the same answer. When that happens, a note at the end names the model that actually wrote the answer, since your model selector still shows Sonnet 5.5.

- **DeepSeek web search now runs on DeepSeek's own Search API** — one key and one bill instead of a separate Tavily account, about 20× cheaper per search, and every result now carries its publication date so the Advisor can cite it. The `TAVILY_API_KEY` variable is no longer used.

- **DeepSeek V4 Flash is now DeepSeek V4.1 Flash** (`deepseek-flash`): the provider retired the old model and routes it to the new one.
- **Claude Opus 5.5 is now the default model** for the Deep Value analysis and the Analyst Panel. Accounts still on the previous default (Claude Opus 4.8) move to it automatically; Opus 4.8 stays in the model menu if you prefer it. On Opus 5.5 the model always reasons before answering, so the "thinking" switch has no effect there.

## 🔒 Security

- Registration can be disabled via the `DISABLE_REGISTRATION=true` environment variable — useful to lock down the app after initial setup.
- AI fair value targets are always computed server-side and cannot be manipulated by the client.
- Updated the app's dependencies to close their known vulnerabilities. It now needs Safari 16.4+, Chrome/Edge 111+ or Firefox 128+; older iPhones on iOS 16.3 or earlier will render it incorrectly.
- Updated Next.js to 15.5.29, which fixes a critical remote code execution advisory in image optimization (GHSA-2464-fhr4-w9xw), a denial of service in Server Actions (GHSA-p3m5-59mp-jv5r) and three moderate advisories (GHSA-7qx7-33qx-rqx2, GHSA-f3mh-rxg3-f5g2, GHSA-pc58-hwjq-p385). Self-hosted deployments should update.
- Updated the HTML parser behind the dividend lookup and the test and database tooling to close newly published advisories. What remains is one advisory inside the database command-line tool, used in development and at build time and never by the running app, waiting for that tool's next major release. Running the tests now needs Node.js 22.22.2+ or 24.15+.

## 📚 Documentation

- Added a database inspection guide to the README — how to browse users and saved analyses via the Turso web UI, Turso CLI, local SQLite, and Prisma Studio.
- Fixed the setup guide's database step, which applied only the first few migrations: a fresh database now gets every table.
