import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Position } from "@/types/portfolio";

const fetchSnapshotsMock = vi.fn();
const fetchAnalysesMock = vi.fn(async (): Promise<unknown[]> => []);

vi.mock("@/lib/portfolio", () => ({
  fetchPositions: vi.fn(async (): Promise<Position[]> => [
    {
      id: "p1",
      ticker: "ORNT",
      companyName: "Orient Co",
      purchasePrice: 100,
      shares: 10,
      currency: "EUR",
      purchasedAt: "2025-06-15T00:00:00.000Z",
      createdAt: "2025-06-15T10:00:00.000Z",
    },
  ]),
  // The history chart owns the snapshot request; the list must not depend on it.
  fetchSnapshots: () => fetchSnapshotsMock(),
  fetchDividendTotals: vi.fn(async () => ({ totalEur: 0, byTicker: {} })),
  createPosition: vi.fn(),
  deletePosition: vi.fn(),
  closePosition: vi.fn(),
}));
vi.mock("@/lib/analyses", () => ({ fetchAnalyses: () => fetchAnalysesMock() }));
vi.mock("@/lib/earnings-client", () => ({
  fetchEarnings: vi.fn(async () => []),
  refreshEarnings: vi.fn(),
}));

import PortfolioList from "@/components/portfolio-list";
import { createPosition } from "@/lib/portfolio";
import { notValuable } from "./unvaluable-test-helpers";

describe("PortfolioList — initial load", () => {
  beforeEach(() => {
    fetchSnapshotsMock.mockRejectedValue(new Error("Failed to load portfolio history"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ regularMarketPrice: 110, regularMarketChange: 1, regularMarketChangePercent: 0.9 }),
      }))
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the positions even when the snapshot route fails", async () => {
    render(<PortfolioList />);
    expect((await screen.findAllByText("ORNT")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Failed to load portfolio history")).not.toBeInTheDocument();
  });
});

describe("PortfolioList — the exit signal weighs only a quote in the analysis's currency", () => {
  // MoS 0: the intrinsic base is the stored base, 100; the quote is 110, past it.
  const analysis = {
    id: "an1",
    ticker: "ORNT",
    companyName: "Orient Co",
    reportMd: "",
    mosPercent: 0,
    priceAtAnalysis: 90,
    fairValueBull: 130,
    fairValueBase: 100,
    fairValueBear: 70,
    valuationMethod: "DCF",
    currency: "EUR",
    createdAt: "2026-10-01T00:00:00.000Z",
  };
  const quote = (currency: string) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ regularMarketPrice: 110, regularMarketChange: 1, regularMarketChangePercent: 0.9, currency }),
      }))
    );
  beforeEach(() => {
    fetchSnapshotsMock.mockRejectedValue(new Error("Failed to load portfolio history"));
    fetchAnalysesMock.mockResolvedValue([analysis]);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchAnalysesMock.mockResolvedValue([]);
  });

  it("a quote in another currency: no At Fair Value pill, and a note", async () => {
    quote("USD");
    render(<PortfolioList />);
    expect(await screen.findByText("No verdict: quote and analysis in different currencies")).toBeInTheDocument();
    expect(screen.queryByText(/At Fair Value/)).not.toBeInTheDocument();
  });

  it("the same quote in the analysis's currency fires the pill (positive control)", async () => {
    quote("EUR");
    render(<PortfolioList />);
    expect(await screen.findByText(/At Fair Value/)).toBeInTheDocument();
    expect(screen.queryByText(/No verdict/)).not.toBeInTheDocument();
    // The value it reached is an estimate: three figures.
    fireEvent.click(screen.getByText(/1 saved analysis/));
    expect(screen.getByText("(100)")).toBeInTheDocument();
  });
});

describe("PortfolioList — the list of a ticker's saved analyses names the currency of its figures", () => {
  const analysis = {
    id: "an1",
    ticker: "ORNT",
    companyName: "Orient Co",
    reportMd: "",
    mosPercent: 0,
    priceAtAnalysis: 90,
    fairValueBull: 130,
    fairValueBase: 100,
    fairValueBear: 70,
    valuationMethod: "DCF",
    currency: "EUR",
    createdAt: "2026-10-01T00:00:00.000Z",
  };
  beforeEach(() => {
    fetchSnapshotsMock.mockRejectedValue(new Error("Failed to load portfolio history"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ regularMarketPrice: 90, regularMarketChange: 1, regularMarketChangePercent: 0.9, currency: "EUR" }),
      }))
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchAnalysesMock.mockResolvedValue([]);
  });

  const openList = async (count: string) => fireEvent.click(await screen.findByText(new RegExp(count)));

  it("with a margin: the buy target and the fair value, each with the analysis's currency", async () => {
    // Buy target 75 at a 25% margin is worth 100.
    fetchAnalysesMock.mockResolvedValue([{ ...analysis, mosPercent: 25, fairValueBull: 93.75, fairValueBase: 75, fairValueBear: 52.5 }]);
    render(<PortfolioList />);
    await openList("1 saved analysis");
    const line = await screen.findByText(/MoS 25% · Buy Target EUR 75\.0 · FV EUR 100$/);
    // A non-breaking space: the currency never wraps away from its number on a phone.
    expect(line.textContent).toContain("EUR\u00a075.0");
  });

  it("opens on the verdict of the newest valued analysis, with its reliability when it has one", async () => {
    // Worth 100, bought at 75: a quote of 60 is a buy.
    const scenario = (intrinsic: number) => ({ fairValue: intrinsic * 0.75, intrinsic });
    const resultJson = JSON.stringify({
      method: "DCF", sector: "Test", currency: "EUR", bear: scenario(70), base: scenario(100), bull: scenario(125),
      run: { samples: [80, 100, 120].map((base) => ({ method: "DCF", bear: base - 10, base, bull: base + 10 })), failedGates: [] },
    });
    const valued = { ...analysis, mosPercent: 25, fairValueBull: 93.75, fairValueBase: 75, fairValueBear: 52.5 };
    const quote = (currency: string) =>
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: 60, regularMarketChange: 0, regularMarketChangePercent: 0, currency }) })));

    quote("EUR");
    fetchAnalysesMock.mockResolvedValue([{ ...valued, resultJson }]);
    const first = render(<PortfolioList />);
    expect(screen.queryByText("BUY")).not.toBeInTheDocument();
    await openList("1 saved analysis");
    expect((await screen.findByText("BUY")).parentElement).toContainElement(screen.getByText("medium reliability"));
    first.unmount();

    // Saved before the measure existed: the verdict alone.
    fetchAnalysesMock.mockResolvedValue([valued]);
    const second = render(<PortfolioList />);
    await openList("1 saved analysis");
    expect(await screen.findByText("BUY")).toBeInTheDocument();
    expect(screen.queryByText(/reliability/)).not.toBeInTheDocument();
    second.unmount();

    // A quote in another currency weighs nothing: neither of the two.
    quote("USD");
    fetchAnalysesMock.mockResolvedValue([{ ...valued, resultJson }]);
    render(<PortfolioList />);
    await openList("1 saved analysis");
    await screen.findByText(/MoS 25%/);
    expect(screen.queryByText(/^(BUY|WATCH|OVER FV)$|reliability/)).not.toBeInTheDocument();
  });

  it("without a margin: the base fair value alone, with its currency", async () => {
    fetchAnalysesMock.mockResolvedValue([analysis]);
    render(<PortfolioList />);
    await openList("1 saved analysis");
    expect(await screen.findByText(/MoS 0% · FV base EUR 100$/)).toBeInTheDocument();
  });

  it("an analysis without a currency keeps its figures bare", async () => {
    fetchAnalysesMock.mockResolvedValue([{ ...analysis, currency: null }]);
    render(<PortfolioList />);
    await openList("1 saved analysis");
    expect(await screen.findByText(/MoS 0% · FV base 100$/)).toBeInTheDocument();
  });
});

describe("PortfolioList — closing a lot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function openCloseModal(): Promise<HTMLInputElement> {
    render(<PortfolioList />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Close" }))[0]);
    const label = await screen.findByText(/^Sell Price/);
    return label.parentElement!.querySelector("input")!;
  }

  it("proposes the live price as the sell price", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: 110, regularMarketChange: 1, regularMarketChangePercent: 0.9, currency: "EUR" }) })));
    render(<PortfolioList />);
    await screen.findAllByText(/110[.,]00/);
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]);
    const label = await screen.findByText(/^Sell Price/);
    expect(label.parentElement!.querySelector("input")!.value).toBe("110");
  });

  it("leaves the sell price empty without a quote: never the purchase price, a sale at cost on one click", async () => {
    // The quote route answers 400 for a ticker with no price.
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: "No price available on Yahoo Finance for this ticker." }) })));
    const input = await openCloseModal();
    expect(input.value).toBe("");
  });

  it("keeps a price below 1 as typed, key by key, and saves it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: "no quote" }) })));
    const { closePosition } = await import("@/lib/portfolio");
    vi.mocked(closePosition).mockReset().mockResolvedValue([]);
    const input = await openCloseModal();

    // An empty price does not save.
    fireEvent.submit(input.closest("form")!);
    expect(closePosition).not.toHaveBeenCalled();

    // "0" stays in the field: a number in state rendered it as "", and "0.05" ended as 5.
    for (const typed of ["0", "0.0", "0.05"]) {
      fireEvent.change(input, { target: { value: typed } });
      expect(input.value).toBe(typed);
    }
    fireEvent.submit(input.closest("form")!);
    await vi.waitFor(() => expect(closePosition).toHaveBeenCalledTimes(1));
    expect(vi.mocked(closePosition).mock.calls[0]).toEqual(expect.arrayContaining([expect.objectContaining({ sellPrice: 0.05 })]));
  });
});

describe("PortfolioList — adding a purchase", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps a price and a number of shares below 0.1 as typed, key by key, and saves them", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: 110, regularMarketChange: 1, regularMarketChangePercent: 0.9, currency: "EUR" }) })));
    const { createPosition } = await import("@/lib/portfolio");
    vi.mocked(createPosition).mockReset().mockImplementation(async (req) => ({ ...req, id: "new", createdAt: "2026-01-01T00:00:00.000Z" }) as Position);
    render(<PortfolioList />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Add Position" }));
    fireEvent.change(screen.getByPlaceholderText("ENI.MI"), { target: { value: "lmra" } });
    fireEvent.change(screen.getByPlaceholderText("ENI S.p.A."), { target: { value: "Lemure Test Co" } });
    const price = screen.getByPlaceholderText("22.5850") as HTMLInputElement;
    const shares = screen.getByPlaceholderText("100") as HTMLInputElement;

    // Empty amounts do not save.
    fireEvent.submit(price.closest("form")!);
    expect(createPosition).not.toHaveBeenCalled();

    // "0" stays in each field: a number in state rendered it as "", and "0.05" ended as 5.
    for (const typed of ["0", "0.0", "0.05"]) {
      fireEvent.change(price, { target: { value: typed } });
      expect(price.value).toBe(typed);
      fireEvent.change(shares, { target: { value: typed } });
      expect(shares.value).toBe(typed);
    }
    fireEvent.submit(price.closest("form")!);
    await vi.waitFor(() => expect(createPosition).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createPosition).mock.calls[0][0]).toMatchObject({ ticker: "LMRA", purchasePrice: 0.05, shares: 0.05 });
  });
});

describe("PortfolioList — a holding without a quote", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("says «Price n/a» on the row once the quotes have answered", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: "no quote" }) })));
    render(<PortfolioList />);
    expect(await screen.findByText("Price n/a")).toBeInTheDocument();
  });

  it("says it in the per-purchase view too", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: "no quote" }) })));
    render(<PortfolioList />);
    await screen.findByText("Price n/a");
    fireEvent.click(screen.getByRole("button", { name: "Per Purchase" }));
    expect(await screen.findByText("Price n/a")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Per Purchase" })).toBeInTheDocument();
  });

  // An open lot and a sold one: the realized result draws the summary bar with no quote at all.
  const openLot: Position = {
    id: "p1", ticker: "ORNT", companyName: "Orient Co", purchasePrice: 100, shares: 10, currency: "EUR",
    purchasedAt: "2025-06-15T00:00:00.000Z", createdAt: "2025-06-15T10:00:00.000Z",
  };
  const soldLot: Position = { ...openLot, id: "p2", ticker: "LMRA", closedAt: "2026-01-10T00:00:00.000Z", sellPrice: 120 };

  it("says nothing while the quotes are still on their way", async () => {
    const { fetchPositions } = await import("@/lib/portfolio");
    vi.mocked(fetchPositions).mockResolvedValueOnce([openLot, soldLot]);
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<PortfolioList />);
    expect(await screen.findByText("Realized P&L")).toBeInTheDocument();
    expect(screen.queryByText("Price n/a")).not.toBeInTheDocument();
    expect(screen.queryByText(/Not in these totals/)).not.toBeInTheDocument();
  });

  it("names the holding under totals that read 0 because no quote came at all (the bar is there for a realized result)", async () => {
    const { fetchPositions } = await import("@/lib/portfolio");
    vi.mocked(fetchPositions).mockResolvedValueOnce([openLot, soldLot]);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 429, json: async () => ({ error: "rate limit" }) })));
    render(<PortfolioList />);
    expect(await screen.findByText("Not in these totals, no quote today: ORNT")).toBeInTheDocument();
  });

  it("names under the totals the holding they leave out, and only that one", async () => {
    const { fetchPositions } = await import("@/lib/portfolio");
    const lot = (id: string, ticker: string): Position => ({
      id, ticker, companyName: ticker + " Co", purchasePrice: 100, shares: 10, currency: "EUR",
      purchasedAt: "2025-06-15T00:00:00.000Z", createdAt: "2025-06-15T10:00:00.000Z",
    });
    vi.mocked(fetchPositions).mockResolvedValueOnce([lot("p1", "ORNT"), lot("p2", "FNCT")]);
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      String(url).endsWith("FNCT")
        ? { ok: false, status: 400, json: async () => ({ error: "no quote" }) }
        : { ok: true, json: async () => ({ regularMarketPrice: 110, regularMarketChange: 1, regularMarketChangePercent: 0.9, currency: "EUR" }) }));
    render(<PortfolioList />);
    expect(await screen.findByText("Not in these totals, no quote today: FNCT")).toBeInTheDocument();
    // The total cost is the priced lot's alone: 10 × 100.
    expect(screen.getByText(/1[.,]?000[.,]00/)).toBeInTheDocument();
  });

  it("shows no «Price n/a» on a priced holding", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: 110, regularMarketChange: 1, regularMarketChangePercent: 0.9, currency: "EUR" }) })));
    render(<PortfolioList />);
    await screen.findAllByText(/110[.,]00/);
    expect(screen.queryByText("Price n/a")).not.toBeInTheDocument();
    expect(screen.queryByText(/Not in these totals/)).not.toBeInTheDocument();
  });
});

describe("PortfolioList — a holding whose newest analysis could not value it", () => {
  // The older one is worth 100, under the price of 110: alone it would fire the exit signal.
  const older = { id: "an1", ticker: "ORNT", companyName: "Orient Co", reportMd: "", mosPercent: 0, fairValueBull: 130, fairValueBase: 100, fairValueBear: 70, valuationMethod: "DCF", currency: "EUR", createdAt: "2026-09-01T00:00:00.000Z" };
  beforeEach(() => {
    fetchSnapshotsMock.mockRejectedValue(new Error("no history"));
    fetchAnalysesMock.mockResolvedValue([notValuable({ ticker: "ORNT" }), older]);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ regularMarketPrice: 110, regularMarketChange: 1, regularMarketChangePercent: 0.9, currency: "EUR" }) })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchAnalysesMock.mockResolvedValue([]);
  });

  it("has no exit signal, and the badge in place of the verdict and of its «MoS 0%»", async () => {
    render(<PortfolioList />);
    fireEvent.click(await screen.findByText(/2 saved analyses/));
    await screen.findAllByText(/110[.,]00/);
    // Once where the verdict stands, once on its own line of the history.
    expect(screen.getAllByText("NOT VALUABLE")).toHaveLength(2);
    expect(screen.getByText("the valuations are more than 50% apart")).toBeInTheDocument();
    expect(screen.queryByText(/At Fair Value/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^(BUY|WATCH|OVER FV)$/)).not.toBeInTheDocument();
    const [line, olderLine] = screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/analyses/"));
    expect(line).not.toHaveTextContent("MoS");
    expect(olderLine).toHaveTextContent("MoS 0% · FV base EUR 100");
  });

  it("the form cannot be cancelled while the lot is being saved: it would be created all the same", async () => {
    vi.mocked(createPosition).mockReturnValueOnce(new Promise(() => {}));
    render(<PortfolioList />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Add Position" }));
    const form = document.querySelector("form")!;
    const inputs = form.querySelectorAll("input");
    [[0, "ORNX"], [2, "Orice Test"], [3, "25"], [4, "10"]].forEach(([i, value]) => fireEvent.change(inputs[i as number], { target: { value } }));
    const cancel = within(form).getByRole("button", { name: "Cancel" });
    expect(cancel).toBeEnabled();
    fireEvent.submit(form);
    await waitFor(() => expect(cancel).toBeDisabled());
  });

  it("the form says in words that a fund cannot be held", async () => {
    vi.mocked(createPosition).mockRejectedValueOnce(new Error("not a share"));
    render(<PortfolioList />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Add Position" }));
    const form = document.querySelector("form")!;
    const inputs = form.querySelectorAll("input");
    [[0, "ETFX"], [2, "Fondo Inventato"], [3, "25"], [4, "10"]].forEach(([i, value]) => fireEvent.change(inputs[i as number], { target: { value } }));
    fireEvent.submit(form);
    expect(await screen.findByText("This instrument is not a company's share: the app does not value it, so it was not added.")).toBeInTheDocument();
  });
});
