/**
 * Main pages, signed in as fixture user A. Each test pairs what is visible (seeded decoy
 * words, so the right record is proven on screen) with the database rows it must reflect.
 * Nothing here leaves the data changed (a test that adds a row removes it), and every AI action
 * button is left unclicked.
 */
import type { Page } from "@playwright/test";
import { test, expect, HISTORY_STUB_POINTS } from "./support/test";
import { count, queryAll, queryOne } from "./support/db";
import { DECOY, IDS, QUOTE_STUBS, TICKERS, USER_A, referenceDay } from "./support/fixtures";

/** The link to a ticker's page, as every surface writes it. */
const stockHref = (ticker: string) => `a[href="/stocks/${encodeURIComponent(ticker)}"]`;

/** The clock the seed dated the unfinished NSCA runs against (the visual's, too). */
const fixClock = (page: Page) => page.clock.setFixedTime(new Date(referenceDay().getTime() + 12 * 60 * 60 * 1000));

test("hub shows A's recently analysed tickers, last snapshot P&L and watchlist count from the database", async ({ page }) => {
  await fixClock(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pick up where you left off" })).toBeVisible();

  // One row per ticker, the three most recently analysed among the FINISHED rows: NSCA's two
  // runs are newer than all of them, and it takes no slot. Each links to the ticker's page.
  const recent = await queryAll<{ ticker: string }>(
    "SELECT ticker FROM Analysis WHERE userId = ? AND runStatus = 'done' GROUP BY ticker ORDER BY MAX(createdAt) DESC LIMIT 3",
    [USER_A.id]
  );
  expect(recent.length).toBe(3);
  const strip = page.locator(".card").filter({ hasText: "Recent analyses" });
  await expect(strip.locator('a[href^="/stocks/"]')).toHaveCount(3);
  for (const { ticker } of recent) {
    await expect(strip.locator(stockHref(ticker))).toContainText(ticker);
  }
  await expect(strip.locator(stockHref(TICKERS.cut))).toHaveCount(0);
  // The rows no longer link a single report.
  await expect(strip.locator('a[href^="/analyses/"]')).toHaveCount(0);
  // The panel ticker is quoted at 150, between its buy target (135) and its value (180): the
  // same WATCH the /analyses card gives it. The strip says nothing of its lenses.
  await expect(strip.locator(stockHref(TICKERS.panel))).toContainText("WATCH");
  await expect(strip.locator(stockHref(TICKERS.panel))).not.toContainText(/lens/i);

  const last = await queryOne<{ totalEur: number; costEur: number }>(
    "SELECT totalEur, costEur FROM PortfolioSnapshot WHERE userId = ? ORDER BY takenAt DESC LIMIT 1",
    [USER_A.id]
  );
  const pct = ((last!.totalEur - last!.costEur) / last!.costEur) * 100;
  await expect(page.locator('a[href="/portfolio"]').filter({ hasText: "as of" })).toContainText(`(+${pct.toFixed(1)}%)`);

  const watchCount = await count("SELECT COUNT(*) AS n FROM WatchlistItem WHERE userId = ?", [USER_A.id]);
  await expect(page.locator('a[href="/watchlist"]').filter({ hasText: "tracked" })).toContainText(`${watchCount}`);
});

test("analyses list groups by ticker, counts match the DB, and a group expands", async ({ page }) => {
  await fixClock(page);
  await page.goto("/analyses");

  // Every ticker has a group (NSCA's holds only its status lines); only finished rows count
  // as analyses.
  const tickers = await count("SELECT COUNT(DISTINCT ticker) AS n FROM Analysis WHERE userId = ?", [USER_A.id]);
  const analyses = await count("SELECT COUNT(*) AS n FROM Analysis WHERE userId = ? AND runStatus = 'done'", [USER_A.id]);
  await expect(page.getByText(`${tickers} tickers · ${analyses} analyses`)).toBeVisible();

  // B's analysis must never appear in A's list.
  await expect(page.getByText(DECOY.userBCompany)).toHaveCount(0);

  // Upcoming-earnings strip comes from the seeded EarningsEstimate.
  await expect(page.getByText("Upcoming earnings")).toBeVisible();

  // The analyst-panel ticker: two saves grouped into one card, reviewed badge, then expand.
  const card = page.locator(".card").filter({ hasText: DECOY.panelCompany });
  await expect(card).toHaveCount(1);
  await expect(card.getByText("✓ Reviewed")).toBeVisible();

  // The ticker links to the stock's page from OUTSIDE the header toggle: it can be clicked
  // (nothing covers it), and a click on it follows the link without expanding the card. The
  // navigation itself is held back here: the page it leads to is not built yet.
  const tickerLink = card.locator(stockHref(TICKERS.panel));
  await expect(tickerLink).toHaveText(TICKERS.panel);
  await tickerLink.click({ trial: true });
  await tickerLink.evaluate((el: HTMLElement) => {
    el.addEventListener("click", (e) => e.preventDefault(), { capture: true, once: true });
    el.click();
  });
  await expect(card.getByRole("button", { name: "Expand" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Collapse" })).toHaveCount(0);

  await card.getByRole("button", { name: "Expand" }).click();

  // The position badge counts only the open lot, never the sold one next to it.
  const openPanelLot = await queryOne<{ shares: number }>("SELECT shares FROM Position WHERE id = ?", [IDS.positionPanelOpen]);
  const closedPanelLot = await queryOne<{ shares: number }>("SELECT shares FROM Position WHERE id = ?", [IDS.positionPanelClosed]);
  await expect(card.getByText(`Position: ${openPanelLot!.shares} shares @`)).toBeVisible();
  await expect(card.getByText(`Position: ${openPanelLot!.shares + closedPanelLot!.shares} shares @`)).toHaveCount(0);

  for (const label of ["Skeptic", "Optimist", "Quality"]) {
    await expect(card.getByText(label, { exact: true }).first()).toBeVisible();
  }
  await expect(card.getByText("Estimate evolution (history)")).toBeVisible();

  const panelSaves = await count("SELECT COUNT(*) AS n FROM Analysis WHERE userId = ? AND ticker = ?", [USER_A.id, TICKERS.panel]);
  expect(panelSaves).toBe(2);
  await card.getByRole("button", { name: "1 older analysis" }).click();
  await expect(card.getByText("Jun 10, 2026").or(card.getByText("10 Jun 2026")).first()).toBeVisible();

  // "Open report" navigates to the newest save of that ticker.
  await card.getByRole("button", { name: "Open report →" }).click();
  await expect(page).toHaveURL(new RegExp(`/analyses/${IDS.analysisPanel}$`));
  await expect(page.getByText(DECOY.panelReport)).toBeVisible();
});

test("grounded analysis detail renders the report from its stored result and the deterministic checks card", async ({ page }) => {
  const row = await queryOne<{
    datasetId: string | null;
    groundingJson: string | null;
    reportMd: string;
    resultJson: string | null;
    reviewResultJson: string | null;
    reviewBlindJson: string | null;
    updateNotesMd: string | null;
  }>("SELECT datasetId, groundingJson, reportMd, resultJson, reviewResultJson, reviewBlindJson, updateNotesMd FROM Analysis WHERE id = ?", [IDS.analysisGrounded]);
  expect(row?.datasetId, "seeded grounded row reads its dataset").toBe(IDS.datasetGrounded);
  expect(row!.groundingJson).toBeNull();
  // Current format: a stored result, and a report whose JSON block is the very last thing.
  expect(JSON.parse(row!.resultJson!).sector).toBe("Regulated Utilities");
  expect(row!.reportMd.trimEnd().endsWith("```")).toBe(true);
  expect(row!.reportMd.lastIndexOf("```json\n")).toBeGreaterThan(row!.reportMd.indexOf("## 1. Overview"));
  expect(row!.reportMd).toContain('"sector": "Utilities"');
  expect(row!.updateNotesMd).toContain(DECOY.groundedWebUpdate);

  await page.goto(`/analyses/${IDS.analysisGrounded}`);
  await expect(page.getByRole("heading", { name: DECOY.groundedCompany })).toBeVisible();
  await expect(page.getByText(DECOY.groundedReport)).toBeVisible();
  // The web update's notes, in their own box above the report.
  const webUpdate = page.getByTestId("web-update-card");
  await expect(webUpdate.getByText("Web update")).toBeVisible();
  await expect(webUpdate.getByText(DECOY.groundedWebUpdate).first()).toBeVisible();
  // The summary comes from the resultJson column, not from the fence: the sector badge is
  // the column's, which the fence does not carry.
  await expect(page.getByText("Regulated Utilities", { exact: true })).toBeVisible();
  await expect(page.getByText("Utilities", { exact: true })).toHaveCount(0);
  // The profile the analysis was valued under, beside them: the run's own, on the column alone.
  expect(JSON.parse(row!.resultJson!).run.profile).toBe("regulated");
  await expect(page.getByText("Regulated", { exact: true })).toBeVisible();
  // Neither the closing JSON block nor the start marker is printed as text.
  await expect(page.getByText('"intrinsicPerShare"')).toHaveCount(0);
  await expect(page.getByText("<!--report-->")).toHaveCount(0);

  // The card needs the stubbed live price + currency; it appears once the quote resolves.
  await expect(page.getByRole("heading", { name: "Deterministic checks", exact: true })).toBeVisible();
  await expect(page.getByText("checks against the live price · 11.40 EUR")).toBeVisible();
  // sections_present reads the Markdown: the seeded report has sections 1, 2 and 8 only.
  await expect(page.getByText("— missing 3,4,5,6,7,9,10", { exact: true })).toBeVisible();
  await expect(page.getByText("Analyst Panel")).toBeVisible();

  // Twenty-three gates: the sixteen that read the bridges and the report, the four on the
  // declared levers and the three on the profile's methods and the dividends, judged here
  // because the stored result carries the server's contract.
  expect(JSON.parse(row!.resultJson!).contract).toBe(4);
  const checks = page.getByRole("heading", { name: "Deterministic checks", exact: true }).locator("xpath=../..");
  // The five valuations the run weighed: (13.7 − 12.1) / 12.9 = 12.4%.
  const margin = page.getByTestId("margin-reliability");
  await expect(margin.getByText("5 valuations, all by EV/EBITDA · base intrinsic value 12.1 to 13.7 EUR (spread 12.4%) · the base FV in the table is the median")).toBeVisible();
  // The margin and the points it is made of: 7 wide on a base of 12.9 is 54%.
  await expect(margin.getByRole("heading", { name: "Margin of safety 20%" })).toBeVisible();
  await expect(margin.getByText("starting point 15 · wide scenarios (54% of the base) +5", { exact: true })).toBeVisible();
  await expect(margin.getByText("Cyclicality: medium · Predictability: medium")).toBeVisible();
  // The range of those valuations beside the base's intrinsic value: its card and its row.
  await expect(page.getByText("FV EUR 12.9 (12.1–13.7)", { exact: true })).toBeVisible();
  await expect(page.getByText("FV 12.9 (12.1–13.7)", { exact: true })).toBeVisible();
  const gates = checks.getByText("Gates", { exact: true }).locator("xpath=following-sibling::div[1]/p");
  await expect(gates).toHaveCount(23);
  await expect(gates.filter({ hasText: "✓ Cost of capital adds up" })).toContainText("WACC 9.00 × 80% + 5.00 × (1 − 20%) × 20% = 8.00 (declared 8.00, used 8.00)");
  await expect(gates.filter({ hasText: "✓ Inputs match the web update and today's share count" })).toContainText("0.00% apart (threshold 2%) · not judged, distance from the latest published: net debt 0.0%");
  await expect(gates.filter({ hasText: "✓ Multiple traced to its origin" })).toContainText("anchor 7.8x");
  await expect(gates.filter({ hasText: "— DCF redone from its flows" })).toContainText("not a DCF");
  // 0.40 paid out of 0.80, 0.85 and 0.90 is 47%: the regulated company's own cross-check holds.
  await expect(gates.filter({ hasText: "✓ Methods set by the company's profile" })).toContainText(
    "regulated · payout 47% over the last 3 years · primary EV/EBITDA (rule: EV/EBITDA) · cross-check DCF (rule: DCF)"
  );
  await expect(gates.filter({ hasText: "— Implied return agrees with the valuation" })).toContainText("payout 47% over the last 3 years, under the 50% threshold");
  await expect(gates.filter({ hasText: "✓ Each scenario can pay its dividend" })).toContainText("within its EPS");
  // A regulated company valued on its EBITDA has no check left out.
  await expect(checks.getByText(/not relevant to this profile/)).toHaveCount(0);
  // A lens of this company declares its cost of capital and no other lever: the first two names are on the
  // Skeptic's card too (saved before the check, so not computed), the other two are not.
  await expect(page.getByText(/^— Cost of capital adds up — saved before this check$/)).toHaveCount(1);
  await expect(page.getByText(/^— Inputs match the web update and today's share count — saved before this check$/)).toHaveCount(1);
  await expect(page.getByText("Multiple traced to its origin")).toHaveCount(1);
  await expect(page.getByText("DCF redone from its flows")).toHaveCount(1);
  await expect(page.getByText("Methods set by the company's profile")).toHaveCount(1);

  // The facts those checks read, from the notes' closing block, which is never printed.
  const facts = webUpdate.getByTestId("web-update-facts");
  await expect(facts.locator("dt")).toHaveCount(4);
  await expect(facts).toContainText("3.5%");
  await expect(facts).toContainText("300 EUR (millions)");
  await expect(facts.getByRole("link", { name: "example.com" }).first()).toHaveAttribute("href", "https://example.com/yield");
  await expect(page.getByText('"riskFree"')).toHaveCount(0);

  // The Skeptic's FINAL JSON is read back from reviewResultJson: kill price and revision
  // reason on the blind card, the final kill_price gate under it.
  const final = JSON.parse(row!.reviewResultJson!) as { killPrice: number; revisions: Array<{ reason: string }> };
  expect(final.killPrice).toBe(7.9);
  expect(final.revisions[0].reason).toContain(DECOY.groundedRevisionReason);
  await expect(page.getByText(DECOY.groundedSkepticCritique)).toBeVisible();
  await expect(page.getByText(/^✓ Final · Kill price declared, not the bear value — 7\.90$/)).toBeVisible();
  // The blind commitment is read back from reviewBlindJson too, its own kill price apart
  // from the final one.
  expect((JSON.parse(row!.reviewBlindJson!) as { killPrice: number }).killPrice).toBe(8.1);
  await expect(page.getByText(/^✓ Kill price declared, not the bear value — 8\.10$/)).toBeVisible();
  await expect(page.getByText(new RegExp(DECOY.groundedRevisionReason))).toBeVisible();

  // The dataset's tables, each year with its source: the income statement from its paste
  // block (FY2025 revenue 1,000), the balance sheet with no source recorded.
  const income = page.getByTestId("dataset-table-income");
  await expect(income.getByRole("row").nth(2)).toContainText("1,000");
  await expect(income.getByRole("row").nth(1).getByText("📋 paste")).toHaveCount(5);
  await expect(page.getByTestId("dataset-table-balance").getByRole("row").nth(1).getByText("—")).toHaveCount(5);
});

test("a bank's analysis shows the checks and the rows of a bank, and what its excess capital weighs", async ({ page }) => {
  const row = await queryOne<{ datasetId: string; resultJson: string; mosPercent: number }>("SELECT datasetId, resultJson, mosPercent FROM Analysis WHERE id = ?", [IDS.analysisBank]);
  const result = JSON.parse(row!.resultJson);
  expect(row).toMatchObject({ datasetId: IDS.datasetBank, mosPercent: 15 });
  expect(result).toMatchObject({ contract: 4, run: { profile: "financial" } });
  // (1.5 × 1000 + 60) / 100, and 15% under it.
  expect(result.base).toMatchObject({ intrinsic: 15.6, fairValue: 13.26, bridge: { excessCapital: 60 } });

  await page.goto(`/analyses/${IDS.analysisBank}`);
  await expect(page.getByText(DECOY.bankReport)).toBeVisible();
  const checks = page.getByRole("heading", { name: "Deterministic checks", exact: true }).locator("xpath=../..");
  const gates = checks.getByText("Gates", { exact: true }).locator("xpath=following-sibling::div[1]/p");
  await expect(gates).toHaveCount(17);
  const hidden = checks.getByText("7 checks not relevant to this profile (Bank or insurer)", { exact: true });
  await expect(hidden).toHaveAttribute("title", /Same EBITDA basis.*Dividend covered by FCF.*DCF redone from its flows/);
  await expect(gates.filter({ hasText: "✓ Justified multiple against the reported RoTE and tangible book" })).toContainText(
    "RoTE assumed 12.0% (11.79% on the basis of the reported ones) · reported 9.0–13.0% over 3y · 12.0% × 1000 = 120 vs normalized net income 120 · the P/E cross-check's 125 · driver 1000 + excess 60.00 vs tangible book 1060 (2025)"
  );
  await expect(gates.filter({ hasText: "✓ Multiple traced to its origin" })).toContainText("(12.0 − 3.0) / (9.00 − 3.0) = 1.50x · applied 1.50x");
  await expect(gates.filter({ hasText: "✓ Methods set by the company's profile" })).toContainText("primary P/B (rule: P/B) · cross-check P/E (rule: P/E)");
  await expect(gates.filter({ hasText: "— Implied return agrees with the valuation" })).toContainText("payout 40% over the last 3 years, under the 50% threshold");
  // 60 over the 1,560 the base is worth.
  await expect(page.getByTestId("excess-capital")).toContainText("Base 60, 3.8% of the FV");

  const balance = page.getByTestId("dataset-table-balance");
  await expect(balance.getByRole("row", { name: /Tangible book value/ })).toContainText("1,060");
  await expect(balance.getByRole("row", { name: /CET1 ratio/ })).toContainText("15.20");
  await expect(balance.getByRole("row").nth(1).getByText("🌐 ir.bancaairone.example")).toHaveCount(3);
  await expect(page.getByTestId("dataset-table-income").getByRole("row", { name: /Cost of risk/ })).toContainText("0.45");
  await expect(page.getByText("EBITDA", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("dataset-table-cashFlow")).toHaveCount(0);
});

// The full page, and an analysis with no valuation block, whose report is the plain fallback.
for (const [name, id, ready] of [
  ["with its lenses", IDS.analysisGrounded, DECOY.groundedSkepticCritique],
  ["with no valuation block", IDS.analysisLegacy, DECOY.legacyReport],
]) test(`a printed report ${name} reads dark on white`, async ({ page }) => {
  await page.goto(`/analyses/${id}`);
  await expect(page.getByText(ready)).toBeVisible();
  if (id === IDS.analysisGrounded) await expect(page.getByRole("heading", { name: "Deterministic checks" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  // Every text left on the paper (a chart's labels are SVG fills, --chart-axis) against the first opaque background behind it: a white
  // heading on white passed unseen until 2026-12-24, and the checks card printed dark.
  const faint = await page.locator("main *:visible:not(svg *):not(.sr-only):not(.sr-only *)").evaluateAll((nodes) => {
    const rgba = (color: string) => {
      const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const luminance = ([r, g, b]: number[]) => {
      const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    const paper = (node: Element | null): number[] => {
      for (let el = node; el; el = el.parentElement) {
        const color = rgba(getComputedStyle(el).backgroundColor);
        if (color[3] === 255) return color;
      }
      return [255, 255, 255, 255];
    };
    return nodes
      .filter((node) => [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim()))
      .map((node) => {
        const [text, back] = [luminance(rgba(getComputedStyle(node).color)), luminance(paper(node))];
        return { text: node.textContent, back, ratio: (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05) };
      })
      .filter(({ ratio, back }) => ratio < 4.5 || back < 0.9);
  });
  expect(faint).toEqual([]);
});

test("on a phone a wide report table scrolls in its own box, a long address breaks and the page stays still", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/analyses/${IDS.analysisPanel}`);
  await expect(page.getByText(DECOY.panelReport)).toBeVisible();
  const box = page.locator(".report-table");
  const [inside, visible] = await box.evaluate((node) => [node.scrollWidth, node.clientWidth]);
  expect(inside).toBeGreaterThan(visible);
  // The box has the table's margins: the table's own would add up with them.
  expect(await box.locator("table").evaluate((node) => getComputedStyle(node).marginTop)).toBe("0px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  // The last column is reached by scrolling the box, not the page.
  await box.scrollIntoViewIfNeeded();
  await box.evaluate((node) => node.scrollTo({ left: node.scrollWidth }));
  await expect(box.getByRole("columnheader", { name: "Today (150.00)" })).toBeInViewport({ ratio: 1 });
});

/** The value under a statistic of the dividend card, by its label. */
const dividendTile = (page: Page, label: string) =>
  page.getByTestId("dividend-outlook").locator("dt", { hasText: label }).locator("xpath=following-sibling::dd[1]");

test.describe("on a touch phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the Advisor's controls stay apart and inside the screen, and a link's label sits in the middle of its button", async ({ page }) => {
    await page.goto("/advisor");
    const controls = [page.getByRole("button", { name: "Conversations" }), page.getByRole("button", { name: "Portfolio", exact: true }), page.getByRole("button", { name: "Discovery", exact: true }), page.getByTitle("AI model")];
    await expect(controls[3]).toBeVisible();
    const boxes = [];
    for (const control of controls) {
      const box = (await control.boundingBox())!;
      // Nothing of its label outside its own border, nor of the control outside the screen.
      expect(await control.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      boxes.push(box);
    }
    for (let i = 0; i < boxes.length; i++)
      for (const b of boxes.slice(i + 1)) {
        const a = boxes[i];
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      }

    // A 44px floor on a link: the words are as far from its top as from its bottom.
    const gaps = (link: ReturnType<typeof page.getByRole>) =>
      link.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const [box, words] = [el.getBoundingClientRect(), range.getBoundingClientRect()];
        return { height: box.height, off: Math.abs(words.top - box.top - (box.bottom - words.bottom)) };
      });
    for (const [url, name] of [["/portfolio", "Analyze"], ["/analyses", /^Retry from/]] as const) {
      await page.goto(url);
      const link = page.getByRole("link", { name }).first();
      await expect(link).toBeVisible();
      const { height, off } = await gaps(link);
      expect(height).toBeGreaterThanOrEqual(44);
      expect(off).toBeLessThanOrEqual(2);
    }
  });
});

test("the grounded detail shows the dividend outlook: history, forward yield, yield on cost and the gate's coverage", async ({ page }) => {
  // The inputs, from the database: the dataset's DPS history, the declared path, the open lots.
  const dataset = await queryOne<{ dataJson: string }>("SELECT dataJson FROM FinancialDataset WHERE id = ?", [IDS.datasetGrounded]);
  const financials = JSON.parse(dataset!.dataJson).financials as Array<{ dividendsPerShare: number | null }>;
  expect(financials.map((f) => f.dividendsPerShare)).toEqual([0.36, 0.38, 0.4, 0.4, 0.4]);
  const analysis = await queryOne<{ resultJson: string }>("SELECT resultJson FROM Analysis WHERE id = ?", [IDS.analysisGrounded]);
  const forwardBase = JSON.parse(analysis!.resultJson).dividends.path[0].base as number;
  expect(forwardBase).toBe(0.42);
  const lots = await queryAll<{ shares: number; purchasePrice: number; currency: string }>(
    "SELECT shares, purchasePrice, currency FROM Position WHERE userId = ? AND ticker = ? AND closedAt IS NULL",
    [USER_A.id, TICKERS.grounded]
  );
  expect(new Set(lots.map((l) => l.currency))).toEqual(new Set(["EUR"]));
  const wac = lots.reduce((s, l) => s + l.shares * l.purchasePrice, 0) / lots.reduce((s, l) => s + l.shares, 0);

  await page.goto(`/analyses/${IDS.analysisGrounded}`);
  // The margin computed for this analysis, on its buy prices.
  await expect(page.getByText("EUR Buy Target (-20%)", { exact: true })).toBeVisible();
  const card = page.getByTestId("dividend-outlook");
  await expect(card.getByRole("heading", { name: "Dividend outlook" })).toBeVisible();
  await expect(dividendTile(page, "Last DPS")).toHaveText("0.40");
  await expect(dividendTile(page, "Years without a cut")).toHaveText("4");
  // The stubbed quote is 11.40 EUR: 0.42 / 11.40 = 3.7%, and on the lots' cost 3.9%.
  await expect(card.getByText("Forward yield", { exact: true }).locator("..")).toContainText(`Base ${((forwardBase / 11.4) * 100).toFixed(1)}%`);
  await expect(card.getByText("Forward yield", { exact: true }).locator("..")).toContainText("Base 3.7%");
  await expect(card.getByText("Forward yield on cost", { exact: true }).locator("..")).toContainText(`Base ${((forwardBase / wac) * 100).toFixed(1)}%`);
  await expect(card.getByText("Forward yield on cost", { exact: true }).locator("..")).toContainText("Base 3.9%");
  // The coverage is the dividend_coverage gate's ratio, on the checks card above it.
  await expect(dividendTile(page, "FCF coverage")).toHaveText("0.42 ✓");
  await expect(page.getByText(/^✓ Dividend covered by FCF — .*ratio 0\.42$/)).toBeVisible();
  // The chart: labelled as an image, its data table beside it with every reported year and no
  // other: the projected ones are in the visible table under it.
  await expect(card.getByRole("img", { name: "Dividend per share, history and projected path" })).toBeAttached();
  await expect(card.locator("table.sr-only tbody tr")).toHaveCount(5);
  await expect(card.getByTestId("source-legend")).toContainText("📋 paste");
  // What pays each projected dividend, under it; no implied return under the payout threshold.
  await expect(card.getByTestId("dividend-path-table").getByRole("row").nth(3)).toHaveText("20280.340EPS 0.7200.460EPS 1.050.500EPS 1.16");
  await expect(card.getByText(/Implied return/)).toHaveCount(0);
  // Between the checks card and the dataset's tables.
  const order = await page.evaluate(() => {
    const at = (el: Element | null) => (el ? Array.from(document.querySelectorAll("*")).indexOf(el) : -1);
    return [
      at(Array.from(document.querySelectorAll("h3")).find((h) => h.textContent === "Deterministic checks") ?? null),
      at(document.querySelector('[data-testid="dividend-outlook"]')),
      at(document.querySelector('[data-testid="dataset-table-income"]')),
    ];
  });
  expect(order[0]).toBeGreaterThan(-1);
  expect(order[1]).toBeGreaterThan(order[0]);
  expect(order[2]).toBeGreaterThan(order[1]);
});

test("a report saved before the dividend path gets a trailing yield; one without dividends gets no card", async ({ page }) => {
  const legacy = await queryOne<{ reportMd: string; resultJson: string | null }>("SELECT reportMd, resultJson FROM Analysis WHERE id = ?", [IDS.analysisGroundingLegacy]);
  expect(legacy!.resultJson).toBeNull();
  expect(legacy!.reportMd).not.toContain('"dividends"');

  await page.goto(`/analyses/${IDS.analysisGroundingLegacy}`);
  const card = page.getByTestId("dividend-outlook");
  await expect(card.getByRole("heading", { name: "Dividend outlook" })).toBeVisible();
  // 0.40 / 11.40, once: a trailing DPS has no scenarios.
  await expect(card.getByText("Trailing yield", { exact: true }).locator("..")).toHaveText("Trailing yield3.5%");
  await expect(card.getByText("Forward yield", { exact: true })).toHaveCount(0);
  await expect(dividendTile(page, "FCF coverage")).toHaveText("0.40 (trailing)");

  // The panel ticker: a report without a dividends field, saved without a dataset.
  const panel = await queryOne<{ datasetId: string | null; groundingJson: string | null; reportMd: string }>(
    "SELECT datasetId, groundingJson, reportMd FROM Analysis WHERE id = ?",
    [IDS.analysisPanel]
  );
  expect(panel!.datasetId).toBeNull();
  expect(panel!.groundingJson).toBeNull();
  expect(panel!.reportMd).not.toContain('"dividends"');
  await page.goto(`/analyses/${IDS.analysisPanel}`);
  await expect(page.getByRole("heading", { name: "Deterministic checks", exact: true })).toBeVisible();
  await expect(page.getByTestId("dividend-outlook")).toHaveCount(0);
  await expect(page.getByText("Dividend outlook")).toHaveCount(0);
});

test("a lens stopped at its critique offers phase 3 on the page and a pill on /analyses", async ({ page }) => {
  const row = await queryOne<{ optimistCritiqueMd: string | null; optimistResultJson: string | null; optimistFairValueBase: number | null }>(
    "SELECT optimistCritiqueMd, optimistResultJson, optimistFairValueBase FROM Analysis WHERE id = ?",
    [IDS.analysisGrounded]
  );
  expect(row!.optimistCritiqueMd).toContain(DECOY.groundedOptimistCritique);
  expect(row!.optimistResultJson).toBeNull();
  expect(row!.optimistFairValueBase).toBeNull();

  await page.goto(`/analyses/${IDS.analysisGrounded}`);
  await expect(page.getByText(DECOY.groundedOptimistCritique)).toBeVisible();
  // Only the Optimist is halfway: one resume button, enabled, next to the three Run/Re-run.
  const resume = page.getByRole("button", { name: "Retry phase 3" });
  await expect(resume).toHaveCount(1);
  await expect(resume).toBeEnabled();

  await page.goto("/analyses");
  const card = page.locator(".card").filter({ hasText: DECOY.groundedCompany });
  await expect(card.getByText("Phase 3 pending", { exact: true })).toBeVisible();
  await expect(card.getByText(/Reviewed/)).toBeVisible();
  // The panel ticker's three lenses are complete (critique and numbers): no pill there.
  await expect(page.locator(".card").filter({ hasText: DECOY.panelCompany }).getByText("Phase 3 pending")).toHaveCount(0);
});

/** A saved analysis whose extract the page read: every lens can run, with its model selector
 *  and no hint (only the disabled case was covered until 2026-11-09). */
async function expectLensesRunnable(page: Page) {
  await expect(page.getByText("Re-run the analysis with a dataset to use the lenses", { exact: true })).toHaveCount(0);
  await expect(page.getByTitle("AI model")).toHaveCount(1);
  const run = page.getByRole("button", { name: /^(Run|Re-run)$/ });
  await expect(run).toHaveCount(3);
  for (const button of await run.all()) await expect(button).toBeEnabled();
}

test("an older grounded analysis still reads its extract from groundingJson", async ({ page }) => {
  const row = await queryOne<{ datasetId: string | null; groundingJson: string | null }>(
    "SELECT datasetId, groundingJson FROM Analysis WHERE id = ?",
    [IDS.analysisGroundingLegacy]
  );
  expect(row?.datasetId).toBeNull();
  // Saved before rows carried their sources.
  expect(JSON.parse(row!.groundingJson!).extract.financials[0].sources).toBeUndefined();

  await page.goto(`/analyses/${IDS.analysisGroundingLegacy}`);
  await expect(page.getByText(DECOY.groundingLegacyReport)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deterministic checks", exact: true })).toBeVisible();
  // The card has the extract: the gates that need it are not marked unavailable.
  await expect(page.getByText("No dataset: basis, market-implied and net-debt gates unavailable", { exact: true })).toHaveCount(0);
  const income = page.getByTestId("dataset-table-income");
  await expect(income.getByRole("row").nth(2)).toContainText("1,000");
  await expect(income.getByRole("row").nth(1).getByText("—")).toHaveCount(5);
  await expectLensesRunnable(page);
});

test("an analysis on a web dataset shows each row's web source by host, and the unverified one as such", async ({ page }) => {
  const dataset = await queryOne<{ origin: string; researchJson: string | null; warningsJson: string }>(
    "SELECT origin, researchJson, warningsJson FROM FinancialDataset WHERE id = ?",
    [IDS.datasetOrnt]
  );
  expect(dataset?.origin).toBe("web");
  expect(JSON.parse(dataset!.researchJson!).unverifiedSources).toEqual(["https://data.example/ORNT/multiples"]);
  expect(JSON.parse(dataset!.warningsJson).map((w: { code: string }) => w.code)).toEqual(["source_unverified"]);
  const analysis = await queryOne<{ datasetId: string | null }>("SELECT datasetId FROM Analysis WHERE id = ?", [IDS.analysisPanelOlder]);
  expect(analysis?.datasetId).toBe(IDS.datasetOrnt);

  await page.goto(`/analyses/${IDS.analysisPanelOlder}`);
  await expect(page.getByText(`Older ${DECOY.panelReport} save.`)).toBeVisible();
  // The statements come from the annual report the research opened: verified, by host.
  const income = page.getByTestId("dataset-table-income");
  await expect(income.getByRole("row").nth(1).getByText("🌐 ir.ornitorinco.example")).toHaveCount(4);
  await expect(income.getByRole("row").nth(1).getByText(/unverified/)).toHaveCount(0);
  // The multiples come from a page it only cited: the chip says unverified.
  const multiples = page.getByTestId("dataset-table-multiples");
  await expect(multiples.getByRole("row").nth(1).getByText("🌐 data.example")).toHaveCount(4);
  await expect(multiples.getByRole("row").nth(1).getByText("· unverified")).toHaveCount(4);
  await expectLensesRunnable(page);
});

test("/analyze opens on A's recent dataset for the ticker, and Use confirms it with no AI call", async ({ page, forbiddenCalls }) => {
  const row = await queryOne<{ ticker: string; origin: string }>("SELECT ticker, origin FROM FinancialDataset WHERE id = ?", [IDS.datasetGrounded]);
  expect(row).toEqual({ ticker: TICKERS.grounded, origin: "paste" });

  await page.goto(`/analyze?ticker=${TICKERS.grounded}`);
  const section = page.getByTestId("dataset-section");
  await expect(section.getByText(/^Dataset from .+ \(paste\)$/)).toBeVisible();
  // Compact: the three most recent years.
  await expect(section.getByTestId("dataset-table-income").getByRole("columnheader")).toHaveText(["", "2023", "2024", "2025"]);
  // The kind of company it is, with the classifier's reason.
  await expect(section.getByRole("combobox", { name: "Profile" })).toHaveValue("regulated");
  await expect(section.getByText("A gas and electricity network whose allowed return is set by the regulator.")).toBeVisible();
  await section.getByRole("button", { name: "Use this dataset" }).click();
  await expect(section.getByText("✓ Ready").first()).toBeVisible();
  expect(forbiddenCalls).toEqual([]);
});

test("/analyze says when the profile just chosen has no rows in the dataset, and offers a new research on a web one alone", async ({ page, forbiddenCalls }) => {
  const metaOf = async (id: string) => JSON.parse((await queryOne<{ dataJson: string }>("SELECT dataJson FROM FinancialDataset WHERE id = ?", [id]))!.dataJson).meta;
  for (const [ticker, id, hasButton] of [[TICKERS.panel, IDS.datasetOrnt, true], [TICKERS.grounded, IDS.datasetGrounded, false]] as const) {
    const before = await metaOf(id);
    await page.goto(`/analyze?ticker=${ticker}`);
    const profile = page.getByTestId("dataset-section").getByTestId("dataset-profile");
    const select = profile.getByRole("combobox", { name: "Profile" });
    await expect(select).toBeVisible();
    await expect(profile.getByText("This profile's rows are not in the dataset.")).toHaveCount(0);
    await select.selectOption({ label: "Bank or insurer" });
    await expect(profile.getByText("This profile's rows are not in the dataset.")).toBeVisible();
    await expect(profile.getByRole("button", { name: "Run the research again" })).toHaveCount(hasButton ? 1 : 0);
    await expect.poll(async () => (await metaOf(id)).profile).toBe("financial");
    // Back to what the seed planted, for the tests after this one: only the one who chose changes.
    await select.selectOption(before.profile ?? "operating");
    await expect.poll(async () => (await metaOf(id)).profile).toBe(before.profile ?? "operating");
    // The network's own rows were never asked for either, and now the user chose that profile.
    await expect(profile.getByText("This profile's rows are not in the dataset.")).toHaveCount(before.profile === "regulated" ? 1 : 0);
  }
  expect(forbiddenCalls).toEqual([]);
});

test("/analyze reuses A's recent web dataset for the ticker, with each row's web source", async ({ page, forbiddenCalls }) => {
  const row = await queryOne<{ ticker: string; origin: string }>("SELECT ticker, origin FROM FinancialDataset WHERE id = ?", [IDS.datasetOrnt]);
  expect(row).toEqual({ ticker: TICKERS.panel, origin: "web" });

  await page.goto(`/analyze?ticker=${TICKERS.panel}`);
  const section = page.getByTestId("dataset-section");
  await expect(section.getByText(/^Dataset from .+ \(web\)$/)).toBeVisible();
  await expect(section.getByTestId("dataset-table-income").getByRole("row").nth(1).getByText("🌐 ir.ornitorinco.example")).toHaveCount(3);
  await expect(section.getByRole("button", { name: "Add pasted data" })).toBeVisible();
  expect(forbiddenCalls).toEqual([]);
});

test("/analyze reuses a web dataset whose research skipped the estimates, saying the section was not collected", async ({ page, forbiddenCalls }) => {
  const row = await queryOne<{ warningsJson: string; researchJson: string }>("SELECT warningsJson, researchJson FROM FinancialDataset WHERE id = ?", [IDS.datasetSkipped]);
  expect(JSON.parse(row!.warningsJson)).toEqual([{ code: "research_part_skipped", severity: "info", fiscalYear: null, detail: "estimates" }]);
  expect(JSON.parse(row!.researchJson).parts.map((p: { status: string }) => p.status)).toEqual(["done", "done", "skipped"]);

  await page.goto(`/analyze?ticker=${TICKERS.skipped}`);
  const section = page.getByTestId("dataset-section");
  await expect(section.getByText(/^Dataset from .+ \(web\)$/)).toBeVisible();
  await expect(section.getByText("⚠ Section not collected: the research step was skipped — estimates")).toBeVisible();
  await expect(section.getByRole("button", { name: "Use this dataset" })).toBeEnabled();
  expect(forbiddenCalls).toEqual([]);
});

test("/analyze asks to confirm a profile nobody chose, and the choice is written on the dataset", async ({ page, forbiddenCalls }) => {
  const meta = async () => JSON.parse((await queryOne<{ dataJson: string }>("SELECT dataJson FROM FinancialDataset WHERE id = ?", [IDS.datasetSkipped]))!.dataJson).meta;

  await page.goto(`/analyze?ticker=${TICKERS.skipped}`);
  const section = page.getByTestId("dataset-section");
  await expect(section.getByText("Not decided: confirm the profile before running.")).toBeVisible();
  // Until then the dataset can be used and the analysis cannot start: the button says why.
  await section.getByRole("button", { name: "Use this dataset" }).click();
  const generate = page.getByRole("button", { name: "Deep Analysis (AI)" });
  const reason = page.getByText("Confirm the company's profile before valuing it");
  await expect(reason).toBeVisible();
  await expect(generate).toBeDisabled();
  // Confirmed as it is, then corrected.
  await section.getByRole("button", { name: "Confirm" }).click();
  await expect(section.getByText("chosen by you")).toBeVisible();
  await expect(reason).toHaveCount(0);
  await expect(generate).toBeEnabled();
  expect(await meta()).toMatchObject({ profile: "operating", profileSource: "user" });
  await section.getByRole("combobox", { name: "Profile" }).selectOption({ label: "Holding" });
  await expect(section.getByRole("combobox", { name: "Profile" })).toHaveValue("holding");
  expect(await meta()).toMatchObject({ profile: "holding", profileSource: "user", profileReason: null });

  await page.goto(`/analyze?ticker=${TICKERS.skipped}`);
  await expect(section.getByRole("combobox", { name: "Profile" })).toHaveValue("holding");
  expect(forbiddenCalls).toEqual([]);
});

test("/analyze without a dataset offers the web research and keeps Deep Value disabled", async ({ page, forbiddenCalls }) => {
  expect(await count("SELECT COUNT(*) AS n FROM FinancialDataset WHERE userId = ? AND ticker = ?", [USER_A.id, TICKERS.watchOnly])).toBe(0);

  await page.goto(`/analyze?ticker=${TICKERS.watchOnly}`);
  const section = page.getByTestId("dataset-section");
  // Never clicked: /api/ai/** is forbidden in the e2e.
  await expect(section.getByRole("button", { name: "Search the web for the data" })).toBeVisible();
  await expect(section.getByRole("button", { name: "Add pasted data" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Deep Analysis (AI)" })).toBeDisabled();
  await expect(page.getByText("Prepare or research a dataset first", { exact: true })).toBeVisible();
  expect(forbiddenCalls).toEqual([]);
});

test("an analysis saved without a dataset gets the checks card from its leading fence, and its lenses cannot run", async ({ page }) => {
  const row = await queryOne<{ datasetId: string | null; groundingJson: string | null; resultJson: string | null }>(
    "SELECT datasetId, groundingJson, resultJson FROM Analysis WHERE id = ? AND resultJson IS NULL",
    [IDS.analysisPanel]
  );
  expect(row, "the panel row has no resultJson column: the card is built from the fence").toBeTruthy();
  expect(row!.datasetId).toBeNull();
  expect(row!.groundingJson).toBeNull();

  await page.goto(`/analyses/${IDS.analysisPanel}`);
  await expect(page.getByRole("heading", { name: "Deterministic checks", exact: true })).toBeVisible();
  await expect(page.getByText("No dataset: basis, market-implied and net-debt gates unavailable", { exact: true })).toBeVisible();
  expect(await page.getByText(/— no dataset$/).count()).toBeGreaterThanOrEqual(6);
  // The gates that need only the JSON and the price still compute: bear 130 < live 150.
  await expect(page.getByText("— bear 130.00 · price 150.00", { exact: true })).toBeVisible();
  await expect(page.getByText("— bear 130.00 · base 180.00 · bull 220.00", { exact: true })).toBeVisible();
  await expect(page.getByText("— missing 2,3,4,5,6,7,9,10", { exact: true })).toBeVisible();

  // Every lens has a saved critique, still readable, and a disabled Re-run.
  await expect(page.getByText("Re-run the analysis with a dataset to use the lenses", { exact: true })).toBeVisible();
  const rerun = page.getByRole("button", { name: "Re-run" });
  await expect(rerun).toHaveCount(3);
  for (const button of await rerun.all()) await expect(button).toBeDisabled();
  // Nothing can run, so there is no model to pick (2026-11-09).
  await expect(page.getByTitle("AI model")).toHaveCount(0);
  await expect(page.getByText(DECOY.skepticCritique)).toBeVisible();
});

test("when the live quote fails, the saved page reads the price at analysis everywhere and says so", async ({ page }) => {
  const row = await queryOne<{ priceAtAnalysis: number }>("SELECT priceAtAnalysis FROM Analysis WHERE id = ?", [IDS.analysisPanel]);
  expect(row!.priceAtAnalysis).toBe(142);
  // A page route wins over the context's quote stub.
  await page.route(`**/api/quote/${TICKERS.panel}`, (route) => route.fulfill({ status: 503, json: { error: "unavailable" } }));

  await page.goto(`/analyses/${IDS.analysisPanel}`);
  await expect(page.getByText("checks against the price at analysis (live quote unavailable) · 142.00 USD")).toBeVisible();
  await expect(page.getByText("— bear 130.00 · price 142.00", { exact: true })).toBeVisible();
  // On the recap's price row and beside the verdict: 135 < 142 ≤ 180.
  await expect(page.getByText("Price at analysis", { exact: true })).toHaveCount(2);
  await expect(page.getByText("5.2% above buy target (analysis): USD 135")).toBeVisible();
  await expect(page.getByText("Current Price", { exact: true })).toHaveCount(0);
  // The banner keeps the shares and the cost, with no P&L made up from an old price.
  const banner = page.getByText("Open position:").locator("..");
  await expect(banner).toContainText("20 shares @");
  await expect(banner).not.toContainText("%");
  await expect(banner).not.toContainText("Loading P&L");
});

test("the panel ticker reads the same verdict, on the report alone, on every surface that shows one, with the same lens range", async ({ page }) => {
  await fixClock(page);
  // The range is the lowest and the highest of the three seeded columns, worth what they are
  // at the analysis's margin: computed here from the row, not with the app's code.
  const row = await queryOne<{ mosPercent: number; s: number; o: number; q: number }>(
    "SELECT mosPercent, reviewFairValueBase AS s, optimistFairValueBase AS o, qualityFairValueBase AS q FROM Analysis WHERE id = ?",
    [IDS.analysisPanel]
  );
  const worth = [row!.s, row!.o, row!.q].map((v) => v / (1 - row!.mosPercent / 100));
  // The report's own base is worth 180: all three are under it, and the line says so.
  const range = `lenses ${Math.min(...worth).toFixed(0)}–${Math.max(...worth).toFixed(0)} · 3, all below the valuation`;
  expect(range).toBe("lenses 120–160 · 3, all below the valuation");
  // 120 is under the report's buy target (135), so BUY; on the mean of the report and its
  // lenses (112.50, worth 150) it would read WATCH. At the suite's 150 both read WATCH and the
  // test would tell nothing apart.
  // A page route wins over the context's quote stub.
  await page.route(`**/api/quote/${TICKERS.panel}`, (route) =>
    route.fulfill({
      status: 200,
      json: {
        ticker: TICKERS.panel,
        shortName: TICKERS.panel,
        currency: "USD",
        exchange: "E2E",
        region: "US",
        regularMarketPrice: 120,
        regularMarketChange: 0,
        regularMarketChangePercent: 0,
        marketCap: null,
        sharesOutstanding: null,
        fetchedAt: "2026-01-01T00:00:00.000Z",
      },
    })
  );
  const verdictWord = /^(BUY|WATCH|OVER FV)/;

  await page.goto("/analyses");
  const analysesCard = page.locator(".card").filter({ hasText: DECOY.panelCompany });
  // (120 − 135) / 135 = −11.1%, printed without decimals on the lists.
  await expect(analysesCard.getByText(verdictWord)).toHaveText("BUY -11%");
  await analysesCard.getByRole("button", { name: "Expand" }).click();
  await expect(analysesCard.getByText(range, { exact: true })).toBeVisible();
  // On the buy prices the line follows the table above it.
  await analysesCard.getByRole("button", { name: "Buy Target", exact: true }).click();
  await expect(analysesCard.getByText("lenses 90.0–120 · 3, all below the valuation", { exact: true })).toBeVisible();
  await expect(page.getByText(/consensus/i)).toHaveCount(0);

  await page.goto("/watchlist");
  const watchlistCard = page.locator(".card").filter({ hasText: DECOY.panelCompany });
  await expect(watchlistCard.getByText(verdictWord)).toHaveText("BUY -11%");
  await watchlistCard.getByRole("button", { name: "Expand" }).click();
  await expect(watchlistCard.getByText(range, { exact: true })).toBeVisible();
  await expect(page.getByText(/consensus/i)).toHaveCount(0);

  await page.goto("/");
  const strip = page.locator(".card").filter({ hasText: "Recent analyses" });
  await expect(strip.locator(stockHref(TICKERS.panel)).getByText(verdictWord)).toHaveText("BUY");

  await page.goto(`/analyses/${IDS.analysisPanel}`);
  const report = page.locator(".print-report").first();
  await expect(report.getByText(verdictWord)).toHaveText("BUY");
  await expect(report.getByText("11.1% below buy target (analysis): USD 135")).toBeVisible();
  await expect(report.getByText(range, { exact: true })).toBeVisible();
  await expect(page.getByText(/consensus/i)).toHaveCount(0);
  // A live quote: nothing says the verdict is read on the price at analysis.
  await expect(report.getByText("Price at analysis", { exact: true })).toHaveCount(0);
});

test("the grounded ticker shows one reliability on every surface, the ones saved before show none", async ({ page }) => {
  await fixClock(page);
  const runOf = (id: string) =>
    queryOne<{ run: string | null }>("SELECT json_extract(resultJson, '$.run') AS run FROM Analysis WHERE id = ?", [id]);
  expect((await runOf(IDS.analysisGrounded))!.run).not.toBeNull();
  expect((await runOf(IDS.analysisPanel))!.run).toBeNull();

  /** The level on each surface, read where that surface writes its verdict. */
  const surfaces = async (level: string) => {
    const badge = `${level} reliability`;
    await page.goto(`/analyses/${IDS.analysisGrounded}`);
    await expect(page.locator(".print-report").filter({ has: page.getByRole("heading", { name: DECOY.groundedCompany }) }).getByText(badge, { exact: true })).toBeVisible();
    await expect(page.getByTestId("margin-reliability").getByRole("heading", { name: `Reliability: ${level}` })).toBeVisible();
    // The bank and the ticker with thin data carry a run too: their badges, on the list alone.
    for (const [url, count] of [["/analyses", 3], ["/watchlist", 1]] as const) {
      await page.goto(url);
      await expect(page.locator(".card").filter({ hasText: DECOY.groundedCompany }).getByText(badge, { exact: true })).toBeVisible();
      await expect(page.locator(".card").filter({ hasText: DECOY.panelCompany }).getByText(/^WATCH/)).toBeVisible();
      await expect(page.getByText(/reliability$/)).toHaveCount(count);
    }
    await page.goto("/");
    const strip = page.locator(".card").filter({ hasText: "Recent analyses" });
    await expect(strip.locator(stockHref(TICKERS.grounded))).toContainText(badge);
    await expect(strip.locator(stockHref(TICKERS.panel))).toContainText("WATCH");
    await expect(strip.locator(stockHref(TICKERS.panel))).not.toContainText("reliability");
    await page.goto("/portfolio");
    for (const [company, count] of [[DECOY.groundedCompany, 1], [DECOY.panelCompany, 0]] as const) {
      const card = page.locator("li.card").filter({ hasText: company });
      await card.getByRole("button", { name: /saved analyses/ }).click();
      await expect(card.getByText("WATCH", { exact: true })).toBeVisible();
      await expect(card.getByText(badge, { exact: true })).toHaveCount(count);
    }
  };

  await surfaces("high");
  // 12.60 on a value of 12.90: the edge is lost inside scenarios that go from 8.90 to 15.90.
  await page.route(`**/api/quote/${TICKERS.grounded}`, (route) =>
    route.fulfill({
      status: 200,
      json: { ticker: TICKERS.grounded, shortName: TICKERS.grounded, currency: "EUR", exchange: "E2E", region: "EU", regularMarketPrice: 12.6, regularMarketChange: 0, regularMarketChangePercent: 0, marketCap: null, sharesOutstanding: null, fetchedAt: "2026-01-01T00:00:00.000Z" },
    })
  );
  await surfaces("medium");
  await page.goto(`/analyses/${IDS.analysisGrounded}`);
  await expect(page.getByTestId("margin-reliability").getByText("the price is too close to the base for scenarios this wide", { exact: true })).toBeVisible();

  await page.goto(`/analyses/${IDS.analysisPanel}`);
  await expect(page.getByTestId("margin-reliability")).toHaveText("Margin of safety 25% — chosen by the user");
});

test("analysis with all three lenses shows every stored critique", async ({ page }) => {
  const row = await queryOne<{ reviewMd: string; optimistCritiqueMd: string; qualityCritiqueMd: string }>(
    "SELECT reviewMd, optimistCritiqueMd, qualityCritiqueMd FROM Analysis WHERE id = ?",
    [IDS.analysisPanel]
  );
  expect(row?.reviewMd).toContain(DECOY.skepticCritique);

  await page.goto(`/analyses/${IDS.analysisPanel}`);
  // Breadcrumb: Saved Analyses / the ticker, linked to its page / Report.
  await expect(page.locator(stockHref(TICKERS.panel))).toHaveText(TICKERS.panel);
  for (const decoy of [DECOY.skepticCritique, DECOY.optimistCritique, DECOY.qualityCritique]) {
    await expect(page.getByText(decoy)).toBeVisible();
  }
  await expect(page.getByText(DECOY.panelReport)).toBeVisible();
  // An older save (JSON block at the top, no resultJson) still gets its summary, from the fence.
  await expect(page.getByText("Industrials", { exact: true })).toBeVisible();

  // A holds this ticker, so the open-position banner is shown.
  await expect(page.getByText("Open position:")).toBeVisible();
});

test("open-position banner counts only open lots", async ({ page }) => {
  const open = await queryAll<{ shares: number }>(
    "SELECT shares FROM Position WHERE userId = ? AND ticker = ? AND closedAt IS NULL",
    [USER_A.id, TICKERS.panel]
  );
  const openShares = open.reduce((sum, l) => sum + l.shares, 0);
  expect(openShares).toBe(20);

  await page.goto(`/analyses/${IDS.analysisPanel}`);
  await expect(page.getByText(`${openShares} shares @`)).toBeVisible({ timeout: 5_000 });
});

test("an old-format analysis (no JSON block, no grounding) still opens", async ({ page }) => {
  const row = await queryOne<{ groundingJson: string | null; fairValueBase: number | null; reportMd: string }>(
    "SELECT groundingJson, fairValueBase, reportMd FROM Analysis WHERE id = ?",
    [IDS.analysisLegacy]
  );
  expect(row?.groundingJson).toBeNull();
  expect(row?.fairValueBase).toBeNull();
  expect(row?.reportMd).not.toContain("```json");

  const response = await page.goto(`/analyses/${IDS.analysisLegacy}`);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: DECOY.legacyCompany })).toBeVisible();
  await expect(page.getByText(DECOY.legacyReport)).toBeVisible();
  // No valuation summary and no analyst panel without a parseable JSON block.
  await expect(page.getByText("Analyst Panel")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Deterministic checks" })).toHaveCount(0);
});

test("someone else's analysis detail page is a 404 for A", async ({ page }) => {
  const response = await page.goto(`/analyses/${IDS.analysisUserB}`);
  expect(response?.status()).toBe(404);
  await expect(page.getByText(DECOY.userBCompany)).toHaveCount(0);
});

test("portfolio shows open positions, the closed-positions archive and the history chart", async ({ page }) => {
  await page.goto("/portfolio");

  const openTickers = await count("SELECT COUNT(DISTINCT ticker) AS n FROM Position WHERE userId = ? AND closedAt IS NULL", [USER_A.id]);
  const openLots = await count("SELECT COUNT(*) AS n FROM Position WHERE userId = ? AND closedAt IS NULL", [USER_A.id]);
  const closed = await count("SELECT COUNT(*) AS n FROM Position WHERE userId = ? AND closedAt IS NOT NULL", [USER_A.id]);
  expect(closed).toBe(2);

  await expect(page.getByText(`${openTickers} tickers, ${openLots} purchases`)).toBeVisible();
  await expect(page.getByText(DECOY.groundedCompany).first()).toBeVisible();
  // The ticker links to the stock's page in the aggregated view (one card per ticker)…
  await expect(page.locator(stockHref(TICKERS.panel))).toHaveCount(1);
  await expect(page.locator(stockHref(TICKERS.grounded))).toHaveCount(1);

  // Per-purchase view shows each lot's notes.
  await page.getByRole("button", { name: "Per Purchase" }).click();
  await expect(page.getByText(DECOY.positionNote)).toBeVisible();
  // …and in the per-purchase one, once per open lot (the grounded ticker has two).
  await expect(page.locator(stockHref(TICKERS.panel))).toHaveCount(1);
  await expect(page.locator(stockHref(TICKERS.grounded))).toHaveCount(2);

  // Closed positions archive, collapsed by default.
  const archiveToggle = page.getByRole("button", { name: `▼ Closed Positions (${closed})` });
  await archiveToggle.click();
  await expect(page.getByText(DECOY.closedPositionCompany)).toBeVisible();

  // History chart: >= 2 snapshots → the Recharts lines render, with the event legend.
  const snapshots = await count("SELECT COUNT(*) AS n FROM PortfolioSnapshot WHERE userId = ?", [USER_A.id]);
  expect(snapshots).toBeGreaterThanOrEqual(3);
  await expect(page.getByText("Portfolio value over time")).toBeVisible();
  await expect(page.locator(".recharts-line").first()).toBeVisible();
  await expect(page.getByText("Sold", { exact: true })).toBeVisible();
  await expect(page.getByText("Dividend", { exact: true })).toBeVisible();

  // Dividends received: every snapshot ever taken, not only the chart's 90 days — the seed
  // puts one dividend day outside that window. Summed here from the rows themselves.
  const rows = await queryAll<{ data: string }>("SELECT data FROM PortfolioSnapshot WHERE userId = ?", [USER_A.id]);
  const dividendsEur = rows.reduce((sum, r) => {
    const entries = (JSON.parse(r.data) as { entries?: { dividendPaidEur?: number }[] }).entries ?? [];
    return sum + entries.reduce((s, e) => s + (e.dividendPaidEur ?? 0), 0);
  }, 0);
  expect(dividendsEur).toBe(47.5);
  await expect(page.getByText("+€47.50")).toBeVisible();

  // The exit signal is measured on the same basis as the /analyses verdict: the panel ticker's
  // report is worth 180. At the stub's 150 no held ticker is at its value (the mean with its
  // lenses is worth 150 and would fire); at 180, in the analysis's own currency, exactly one is.
  // The open lot: the archive below holds a closed one of the same company.
  const panelCard = page.locator("li.card").filter({ hasText: DECOY.panelCompany }).first();
  await page.getByRole("button", { name: "Aggregated" }).click();
  await expect(panelCard).toContainText("$150.00");
  await expect(page.getByText("⚠ At Fair Value")).toHaveCount(0);
  await page.route(`**/api/quote/${TICKERS.panel}`, (route) =>
    route.fulfill({
      status: 200,
      json: { ticker: TICKERS.panel, shortName: TICKERS.panel, currency: "USD", exchange: "E2E", region: "US", regularMarketPrice: 180, regularMarketChange: 0, regularMarketChangePercent: 0, marketCap: null, sharesOutstanding: null, fetchedAt: "2026-01-01T00:00:00.000Z" },
    })
  );
  await page.reload();
  await page.getByRole("button", { name: "Aggregated" }).click();
  await expect(page.getByText("⚠ At Fair Value")).toHaveCount(1);
  await expect(panelCard.getByText("⚠ At Fair Value")).toBeVisible();
});

test("a ticker that could not be valued says so on every surface, and shows no value, verdict or lens", async ({ page }) => {
  await fixClock(page);
  const row = await queryOne<{ reasons: string; base: number | null }>("SELECT json_extract(resultJson, '$.run.unvaluable') AS reasons, fairValueBase AS base FROM Analysis WHERE id = ?", [IDS.analysisUnvaluable]);
  expect(JSON.parse(row!.reasons)).toEqual(["samples_disagree"]);
  expect(row!.base).toBeNull();

  for (const url of ["/analyses", "/watchlist"]) {
    await page.goto(url);
    const card = page.locator(".card").filter({ hasText: DECOY.unvaluableCompany });
    await expect(card.getByText("NOT VALUABLE", { exact: true })).toBeVisible();
    await expect(card.getByText(/^(BUY|WATCH|OVER FV)/)).toHaveCount(0);
    await expect(card.getByText("Not yet analyzed")).toHaveCount(0);
    await card.getByRole("button", { name: "Expand" }).click();
    await expect(card.getByText(/the valuations are more than 50% apart/)).toBeVisible();
  }

  await page.goto(`/analyses/${IDS.analysisUnvaluable}`);
  const card = page.getByTestId("unvaluable-card");
  await expect(card.getByRole("heading", { name: "I cannot value it" })).toBeVisible();
  await expect(card.getByText("the valuations are more than 50% apart · 83%")).toBeVisible();
  await expect(card.getByText("5 valuations, base EUR 4.00–9.00")).toBeVisible();
  await expect(page.getByText(DECOY.unvaluableReport)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deterministic checks" })).toBeVisible();
  for (const gone of ["Valuation Summary", "Analyst Panel", "Dividend outlook"]) await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("margin-reliability")).toHaveCount(0);
  await expect(page.getByText(/Buy target/i)).toHaveCount(0);
});

test("thin data alone brings a verdict's reliability to medium, and the page says which data", async ({ page }) => {
  await fixClock(page);
  const row = await queryOne<{ weak: string }>("SELECT json_extract(resultJson, '$.run.dataWeak') AS weak FROM Analysis WHERE id = ?", [IDS.analysisThinData]);
  expect(JSON.parse(row!.weak)).toEqual(["history_short"]);
  await page.goto(`/analyses/${IDS.analysisThinData}`);
  const card = page.getByTestId("margin-reliability");
  await expect(card.getByRole("heading", { name: "Reliability: medium" })).toBeVisible();
  // One reason, and under it the one way the data is thin.
  await expect(card.locator("ul").first().locator("> li")).toHaveCount(1);
  await expect(card.getByText("the data under the valuation is thin")).toBeVisible();
  await expect(card.getByText("the multiple's own history is under three years")).toBeVisible();
});

test("/analyze shows a fund's price and goes no further", async ({ page, forbiddenCalls }) => {
  await page.route("**/api/quote/ETFX", (route) =>
    route.fulfill({
      status: 200,
      json: { ticker: "ETFX", shortName: "Fondo Inventato", currency: "EUR", exchange: "MIL", region: "EU", regularMarketPrice: 25, regularMarketChange: 0, regularMarketChangePercent: 0, marketCap: null, sharesOutstanding: null, quoteType: "ETF", fetchedAt: "2026-01-01T00:00:00.000Z" },
    })
  );
  await page.goto("/analyze?ticker=ETFX");
  await expect(page.getByText("Fondo Inventato")).toBeVisible();
  await expect(page.getByText("This instrument is not a company's share: the app does not value it.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Deep Analysis (AI)" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Search the web for the data" })).toHaveCount(0);
  expect(forbiddenCalls).toEqual([]);
});

test("watchlist lists A's items and shows notes when expanded", async ({ page }) => {
  await fixClock(page);
  await page.goto("/watchlist");
  const items = await queryAll<{ companyName: string }>("SELECT companyName FROM WatchlistItem WHERE userId = ?", [USER_A.id]);
  expect(items.length).toBe(5);
  for (const item of items) {
    await expect(page.getByText(item.companyName, { exact: true })).toBeVisible();
  }

  // Every watched ticker links to its page, an item with no analysis included.
  const watched = await queryAll<{ ticker: string }>("SELECT ticker FROM WatchlistItem WHERE userId = ?", [USER_A.id]);
  for (const { ticker } of watched) {
    await expect(page.locator(stockHref(ticker))).toHaveText(ticker);
  }

  const card = page.locator(".card").filter({ hasText: DECOY.groundedCompany });
  await card.getByRole("button", { name: "Expand" }).click();
  await expect(card.getByText(DECOY.watchlistNote)).toBeVisible();

  // NSCA has only unfinished runs: listed, with no verdict.
  const nsca = page.locator(".card").filter({ hasText: DECOY.cutCompany });
  await expect(nsca).toHaveCount(1);
  await expect(nsca.getByText(/^(BUY|WATCH|OVER FV)/)).toHaveCount(0);
});

test("the watchlist shows each analysis's margin, never the one an old row still holds", async ({ page }) => {
  await fixClock(page);
  // The seed leaves 0.1 on both rows; the analyses say 20 (computed) and 25 (chosen by the user).
  const rows = await queryAll<{ ticker: string; stored: number; percent: number }>(
    `SELECT w.ticker, w.mosPercent AS stored, a.mosPercent AS percent FROM WatchlistItem w JOIN Analysis a ON a.ticker = w.ticker AND a.userId = w.userId
     WHERE a.id IN (?, ?) ORDER BY w.ticker`,
    [IDS.analysisGrounded, IDS.analysisPanel]
  );
  expect(rows).toEqual([
    { ticker: TICKERS.grounded, stored: 0.1, percent: 20 },
    { ticker: TICKERS.panel, stored: 0.1, percent: 25 },
  ]);

  await page.goto("/watchlist");
  const cardOf = (company: string) => page.locator(".card").filter({ hasText: company });
  await expect(cardOf(DECOY.groundedCompany).getByText(/^MoS/)).toHaveText("MoS −20%");
  await expect(cardOf(DECOY.panelCompany).getByText(/^MoS/)).toHaveText("MoS −25%");
  // 11.40 against 10.32: on the row's 10% it would be a buy.
  await expect(cardOf(DECOY.groundedCompany).getByText(/^(BUY|WATCH|OVER FV)/)).toHaveText("WATCH +10%");
  // Never analysed: no margin to show.
  await expect(cardOf(DECOY.watchlistOnlyCompany).getByText(/^MoS/)).toHaveCount(0);
});

test("the watchlist adds, edits and removes a row without asking for a margin", async ({ page }) => {
  await page.goto("/watchlist");
  await expect(page.getByText(DECOY.watchlistOnlyCompany)).toBeVisible();
  await expect(page.locator('input[type="range"]')).toHaveCount(0);

  await page.getByPlaceholder("AAPL").fill("BRTS");
  await page.getByPlaceholder("Apple Inc.").fill("Bertuccia Test Co");
  await page.getByRole("button", { name: "+ Add ticker" }).click();
  const card = page.locator(".card").filter({ hasText: "BRTS" });
  await expect(card.getByText("Bertuccia Test Co")).toBeVisible();

  await card.getByRole("button", { name: "Expand" }).click();
  await card.getByRole("button", { name: "Edit" }).click();
  await expect(card.locator('input[type="range"]')).toHaveCount(0);
  await card.getByPlaceholder("Notes").fill("nota-bertuccia");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("nota-bertuccia")).toBeVisible();
  const saved = await queryOne<{ notes: string }>("SELECT notes FROM WatchlistItem WHERE userId = ? AND ticker = 'BRTS'", [USER_A.id]);
  expect(saved?.notes).toBe("nota-bertuccia");

  // Leaves the rows as the seed planted them: other tests count them.
  await card.getByRole("button", { name: "Delete" }).click();
  await card.getByRole("button", { name: "Delete" }).click();
  await expect(card).toHaveCount(0);
  await expect.poll(() => count("SELECT COUNT(*) AS n FROM WatchlistItem WHERE userId = ?", [USER_A.id])).toBe(5);
});

test("/analyze has no margin to set, and says where it comes from", async ({ page }) => {
  await page.goto(`/analyze?ticker=${TICKERS.grounded}`);
  await expect(page.getByText("The margin of safety is computed by the analysis", { exact: false })).toBeVisible();
  await expect(page.locator('input[type="range"]')).toHaveCount(0);
});

test("/analyses shows NSCA's cut run with Retry and its live run without, above no card", async ({ page }) => {
  await fixClock(page);
  await page.goto("/analyses");

  const lines = page.getByTestId("analysis-run-status");
  await expect(lines).toHaveCount(2);
  // Each line names its phase: where the cut run stopped, and what Retry will do.
  const cut = lines.filter({ hasText: "Interrupted during: Valuation" });
  await expect(cut).toContainText("The valuation stopped before the end (e2e)");
  // Not clicked: the retry would start from the click on /analyze, and /api/ai/** is forbidden.
  await expect(cut.getByRole("link", { name: "Retry from: Valuation" })).toHaveAttribute("href", `/analyze?ticker=${TICKERS.cut}&resume=${IDS.analysisCut}`);
  await expect(cut.getByRole("button", { name: "Delete" })).toBeVisible();

  const live = lines.filter({ hasText: "Running: Web update" });
  await expect(live).toHaveCount(1);
  await expect(live.getByRole("link", { name: /Retry/ })).toHaveCount(0);
  // A ticker with only unfinished rows has no card.
  await expect(page.locator(".card").filter({ hasText: DECOY.cutCompany })).toHaveCount(0);
});

test("the detail page of a cut run shows its status, not a report, and no PDF", async ({ page }) => {
  await fixClock(page);
  await page.goto(`/analyses/${IDS.analysisCut}`);
  await expect(page.getByTestId("analysis-run-status")).toContainText("Interrupted during: Valuation");
  await expect(page.getByRole("button", { name: "Download PDF" })).toHaveCount(0);
  await expect(page.getByText("Analyst Panel")).toHaveCount(0);
});

test("/analyze?resume= prepares the cut run with Retry and starts nothing", async ({ page, forbiddenCalls }) => {
  await fixClock(page);
  await page.goto(`/analyze?ticker=${TICKERS.cut}&resume=${IDS.analysisCut}`);
  await expect(page.getByText("The run was cut before the end.", { exact: true })).toBeVisible();
  // The notes its web update wrote, and a Retry that resumes from the valuation.
  await expect(page.getByText(DECOY.cutWebUpdate)).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry from: Valuation" })).toBeEnabled();
  // The URL params are read once and cleared.
  await expect(page).toHaveURL(/\/analyze$/);
  expect(forbiddenCalls).toEqual([]);
});

test("advisor loads A's saved session and its messages without calling the AI", async ({ page }) => {
  const messages = await count("SELECT COUNT(*) AS n FROM AdvisorMessage WHERE sessionId = ?", [IDS.advisorSession]);
  expect(messages).toBe(2);

  await page.goto("/advisor");
  await expect(page.getByRole("button", { name: new RegExp(DECOY.advisorTitle) }).first()).toBeVisible();
  // The most recent session auto-loads: its stored assistant reply is on screen.
  await expect(page.getByText(DECOY.advisorReply)).toBeVisible();
});

test("the suite's price-history stub answers a browser request with a deterministic weekday series", async ({ page }) => {
  await page.goto("/");
  // Asked from the page: the stubs route the browser's requests, so Yahoo is never reached.
  const read = (path: string) =>
    page.evaluate(async (url) => {
      const res = await fetch(url);
      return { status: res.status, body: await res.json() };
    }, path);

  const oneYear = await read(`/api/history/${TICKERS.panel}?range=1y`);
  expect(oneYear.status).toBe(200);
  expect(oneYear.body.ticker).toBe(TICKERS.panel);
  expect(oneYear.body.currency).toBe(QUOTE_STUBS[TICKERS.panel].currency);
  const points = oneYear.body.points as { date: string; close: number }[];
  expect(points).toHaveLength(HISTORY_STUB_POINTS);
  expect(points[0].close).toBe(QUOTE_STUBS[TICKERS.panel].price);
  // Oldest first, no weekend day, the last one not after the reference day.
  expect(points.every((p, i) => i === 0 || p.date > points[i - 1].date)).toBe(true);
  expect(points.every((p) => ![0, 6].includes(new Date(`${p.date}T00:00:00Z`).getUTCDay()))).toBe(true);
  expect(points[points.length - 1].date <= referenceDay().toISOString().slice(0, 10)).toBe(true);

  const fiveYears = await read(`/api/history/${TICKERS.panel}?range=5y`);
  expect(fiveYears.body.points).toEqual(points);

  expect((await read("/api/history/NOSTUB")).status).toBe(400);
});
