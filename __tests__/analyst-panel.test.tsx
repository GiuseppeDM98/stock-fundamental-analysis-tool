import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { translations } from "@/lib/i18n/translations";
import type { AiRunEvent } from "@/types/ai-run";

vi.mock("@/lib/ai-settings-client", () => ({
  fetchAiSettings: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/lib/analyses", () => ({
  fetchAnalysis: vi.fn(),
}));
vi.mock("@/components/ai-settings-control", () => ({
  AiSettingsControl: () => "AI model selector",
}));
vi.mock("@/components/report/report-body", () => ({
  default: ({ markdown }: { markdown: string }) => <div data-testid="critique">{markdown}</div>,
}));

import AnalystPanel from "@/components/analyst-panel";
import { fetchAnalysis } from "@/lib/analyses";
import { makeExtract, makeMeta, makeFinancialsRow } from "./grounding-test-helpers";
import { checkValuationBridges } from "@/lib/grounding/postcheck";
import { sseOk } from "./sse-test-helpers";

const en = translations.en;

const OLD_BLIND = JSON.stringify({
  method: "EV/EBITDA",
  sector: "Utilities",
  currency: "EUR",
  bull: { fairValue: 99.11 },
  base: { fairValue: 88.22 },
  bear: { fairValue: 77.33 },
});

const NEW_BLIND = { method: "EV/EBITDA", sector: "Utilities", currency: "EUR", bull: { fairValue: 3.1 }, base: { fairValue: 2.6 }, bear: { fairValue: 1.9 } };
const NEW_FINAL = { method: "EV/EBITDA", sector: "U", currency: "EUR", bull: { fairValue: 3 }, base: { fairValue: 2.5 }, bear: { fairValue: 1.8 } };

/** A response whose SSE events the test sends one by one, so assertions can run mid-stream. */
function controllableSse() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  return {
    response: { ok: true, status: 200, body, headers: new Headers(), json: async () => ({}) },
    send: (event: AiRunEvent) => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`)),
    close: () => controller.close(),
  };
}

/** The row as GET /api/analyses/a1 returns it after a Skeptic run. */
const skepticRow = (overrides: Record<string, unknown> = {}) => ({
  id: "a1",
  reviewMd: "Critique.",
  reviewBlindJson: JSON.stringify({ ...NEW_BLIND, rationale: "Net debt." }),
  reviewResultJson: JSON.stringify(NEW_FINAL),
  reviewFairValueBull: 3,
  reviewFairValueBase: 2.5,
  reviewFairValueBear: 1.8,
  ...overrides,
});

const bodyOf = (fetchMock: ReturnType<typeof vi.fn>, call: number) => JSON.parse((fetchMock.mock.calls[call][1] as RequestInit).body as string);

/** A lens declares its cost of capital and no other lever: its cards list the first two gates
 *  and never the other two. */
function expectLensLeverGates() {
  for (const key of ["groundingGateCostOfCapital", "groundingGateFixedInputs"] as const) {
    expect(screen.getAllByText(en[key], { exact: false }).length).toBeGreaterThan(0);
  }
  for (const key of ["groundingGateLeverBasis", "groundingGateDcfRecompute"] as const) {
    expect(screen.queryByText(en[key], { exact: false })).not.toBeInTheDocument();
  }
}

const retryPhase = (phase: number) => en.lensRetryPhase.replace("{phase}", String(phase));
const finalDone = () => sseOk([{ type: "stage", stage: "final" }, { type: "done" }]);

function renderPanel(
  overrides: {
    initialResult?: string | null;
    currentPrice?: number | null;
    initialBlind?: string | null;
    initialCritique?: string | null;
    // null: a row whose lens has no final numbers yet.
    initialFinal?: { bull: number; base: number; bear: number } | null;
    hasDataset?: boolean;
    profile?: "financial" | "operating" | null;
    extract?: ReturnType<typeof makeExtract> | null;
  } = {}
) {
  const initialFinal = overrides.initialFinal === undefined ? { bull: 98, base: 87, bear: 76 } : overrides.initialFinal;
  return render(
    <AnalystPanel
      analysisId="a1"
      ticker="IRE.MI"
      mosPercent={0}
      initialCritiques={{ skeptic: overrides.initialCritique === undefined ? "old critique" : overrides.initialCritique }}
      initialBlind={{ skeptic: overrides.initialBlind === undefined ? OLD_BLIND : overrides.initialBlind }}
      initialFinal={initialFinal ? { skeptic: initialFinal } : {}}
      initialResult={{ skeptic: overrides.initialResult ?? null }}
      groundingExtract={overrides.extract ?? null}
      profile={overrides.profile ?? null}
      updateFacts={null}
      analysisCurrency="EUR"
      hasDataset={overrides.hasDataset ?? true}
      currentPrice={overrides.currentPrice ?? null}
      currency="EUR"
      priceSource="live"
    />
  );
}

describe("AnalystPanel — the profile's checks on a lens", () => {
  const extract = makeExtract({ meta: makeMeta({ reportingCurrency: "EUR", units: "millions" }), financials: [makeFinancialsRow({ fiscalYear: 2025, rote: 13, tangibleBookValue: 1000 })] });
  const scenario = (multiple: number) => ({ fairValue: multiple * 10, intrinsic: multiple * 10, bridge: { driver: "TBV", driverValue: 1000, driverYear: 2025, multiple, netDebt: 0, minorities: 0, shares: 100, intrinsicPerShare: multiple * 10 } });
  const lens = JSON.stringify({
    method: "P/B", sector: "Banks", currency: "EUR", units: "millions", contract: 4,
    bull: scenario(1.7), base: scenario(1.5), bear: scenario(1.2),
    crossCheck: { method: "P/E", intrinsicPerShare: 14, reconciliation: "" },
    costOfCapital: { riskFree: 3.5, equityRiskPremium: 5.5, beta: 1, extraPremium: 0, costOfEquity: 9, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: 9 },
    leverBasis: { kind: "formula", anchorValue: null, roe: 12, growth: 3, note: "" },
  });
  const KEYS = ["groundingGateMethodByProfile", "groundingGateLeverBasis", "groundingGateJustifiedPtbv"] as const;
  const shown = () => KEYS.map((key) => screen.queryAllByText(en[key], { exact: false }).length > 0);

  it.each([
    ["the blind card", lens, null],
    ["the final card, with no commitment", null, lens],
  ])("%s holds a lens on a bank to the rule, and shows none of it on another company", (_name, initialBlind, initialResult) => {
    const props = { initialBlind, initialResult, currentPrice: 14, extract };
    const { unmount } = renderPanel({ ...props, profile: "financial" });
    expect(shown()).toEqual([true, true, true]);
    expect(screen.queryByText(en.groundingGateBasisSame, { exact: false })).not.toBeInTheDocument();
    unmount();
    renderPanel({ ...props, profile: "operating" });
    expect(shown()).toEqual([false, false, false]);
  });
});

describe("AnalystPanel — a lens in three phases written by the server", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.mocked(fetchAnalysis).mockReset().mockResolvedValue(skepticRow() as never);
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("drops the previous card on re-run, shows the new one when Phase 1 ends, and reads the final numbers from the row", async () => {
    const blind = controllableSse();
    const reconcile = controllableSse();
    fetchMock.mockResolvedValueOnce(blind.response).mockResolvedValueOnce(reconcile.response).mockResolvedValueOnce(finalDone());
    renderPanel();
    expect(screen.getByText("88.2")).toBeInTheDocument();

    fireEvent.click(screen.getByText(en.analystReviewRerun));
    // The persisted card from the previous run is gone before the new run sends anything.
    await waitFor(() => expect(screen.queryByText("88.2")).not.toBeInTheDocument());

    await act(async () => {
      blind.send({ type: "stage", stage: "blind" });
    });
    // The phase label comes from the stage event.
    expect(screen.getByText(en.analystPhaseBlind)).toBeInTheDocument();

    await act(async () => {
      blind.send({ type: "done", blind: NEW_BLIND, degraded: false });
      blind.close();
    });
    // Phase 2 running: the new blind card is already on screen, its final column pending.
    await waitFor(() => expect(screen.getByText("2.60")).toBeInTheDocument());
    expect(screen.getAllByText("…")).toHaveLength(3);

    await act(async () => {
      reconcile.send({ type: "stage", stage: "reconcile" });
      reconcile.send({ type: "text", text: "Critique so far" });
    });
    expect(screen.getByText(en.analystPhaseReconcile)).toBeInTheDocument();
    expect(screen.getByTestId("critique").textContent).toContain("Critique so far");

    await act(async () => {
      reconcile.send({ type: "done" });
      reconcile.close();
    });
    // The numbers come from the row the server wrote, re-read once the run ended.
    await waitFor(() => expect(screen.getByText("2.50")).toBeInTheDocument());
    expect(fetchAnalysis).toHaveBeenCalledWith("a1");
    expect(screen.getByTestId("critique").textContent).toBe("Critique.");
    expect(screen.getByText(en.analystReviewRerun)).toBeInTheDocument();
  });

  it("sends phases blind, reconcile and final on the row, without the report, at high before the default loads", async () => {
    fetchMock
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: NEW_BLIND, degraded: false }]))
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "done" }]))
      .mockResolvedValueOnce(finalDone());
    renderPanel();
    fireEvent.click(screen.getByText(en.analystReviewRerun));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/ai/deep-value/verify");
    expect(bodyOf(fetchMock, 0)).toMatchObject({ analysisId: "a1", angle: "skeptic", phase: "blind", effort: "high" });
    expect(bodyOf(fetchMock, 1)).toMatchObject({ analysisId: "a1", phase: "reconcile" });
    expect(bodyOf(fetchMock, 2)).toMatchObject({ analysisId: "a1", phase: "final" });
    expect(bodyOf(fetchMock, 0)).not.toHaveProperty("reportMd");
  });

  it("evaluates the kill_price gate on the FINAL skeptic JSON and shows it with the blind gates", async () => {
    const extract = makeExtract({
      meta: makeMeta({ reportingCurrency: "EUR" }),
      financials: [makeFinancialsRow({ fiscalYear: 2025, ebitda: 1000, netDebt: 2000, minorityInterest: 100, sharesDiluted: 300 })],
    });
    vi.mocked(fetchAnalysis).mockResolvedValue(
      skepticRow({
        reviewBlindJson: JSON.stringify({ ...NEW_BLIND, killPrice: 1.5 }),
        // The final JSON drops the kill price without explaining why.
        reviewResultJson: JSON.stringify({ ...NEW_BLIND, killPrice: null, revisions: [] }),
      }) as never
    );
    fetchMock
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: { ...NEW_BLIND, killPrice: 1.5 }, degraded: false }]))
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "text", text: "Critique." }, { type: "done" }]))
      .mockResolvedValueOnce(finalDone());
    render(
      <AnalystPanel
        analysisId="a1"
        ticker="IRE.MI"
        mosPercent={0}
        initialCritiques={{}}
        initialBlind={{}}
        initialFinal={{}}
        initialResult={{}}
        groundingExtract={extract}
        profile={null}
        updateFacts={null}
        analysisCurrency="EUR"
        hasDataset
        currentPrice={2.2}
        currency="EUR"
        priceSource="live"
      />
    );
    // ANALYST_ANGLES order puts the Skeptic first.
    fireEvent.click(screen.getAllByText(en.analystRunButton)[0]);

    const finalGate = await screen.findByText(/Final · Kill price declared/);
    expect(finalGate.textContent).toContain("✗");
    // The blind commitment's own kill_price gate is still listed separately, and passes.
    expect(screen.getByText(/^✓ Kill price declared, not the bear value — 1\.50/)).toBeInTheDocument();
  });

  it("a row with a critique and no numbers opens on Retry phase 3, with the critique on screen", () => {
    renderPanel({ initialFinal: null });

    expect(screen.getByText(retryPhase(3))).toBeInTheDocument();
    expect(screen.getByTestId("critique").textContent).toBe("old critique");
    // The final column waits for Phase 3.
    expect(screen.getAllByText("…")).toHaveLength(3);
    expect(screen.queryByText(en.analystReviewRerun)).not.toBeInTheDocument();
  });

  it("a row saved before the result column (a critique and its three numbers) is done, with Re-run", () => {
    renderPanel({ initialResult: null });

    expect(screen.getByText(en.analystReviewRerun)).toBeInTheDocument();
    expect(screen.queryByText(retryPhase(3))).not.toBeInTheDocument();
  });

  it("Retry phase 3 from a reloaded row sends only final and keeps the critique and the blind card while it runs", async () => {
    const final = controllableSse();
    fetchMock.mockResolvedValueOnce(final.response);
    renderPanel({ initialFinal: null });

    fireEvent.click(screen.getByText(retryPhase(3)));
    await act(async () => {
      final.send({ type: "stage", stage: "final" });
    });
    expect(screen.getByText(en.analystPhaseFinal)).toBeInTheDocument();
    expect(screen.getByText("88.2")).toBeInTheDocument();
    expect(screen.getByTestId("critique").textContent).toBe("old critique");

    await act(async () => {
      final.send({ type: "done" });
      final.close();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(bodyOf(fetchMock, 0).phase).toBe("final");
    await waitFor(() => expect(screen.getByText("2.50")).toBeInTheDocument());
  });

  it("a final that fails offers Retry phase 3, which sends only final", async () => {
    fetchMock.mockResolvedValueOnce(sseOk([{ type: "stage", stage: "final" }, { type: "error", error: "The final numbers did not arrive: retry.", retryable: true }]));
    vi.mocked(fetchAnalysis).mockResolvedValue(skepticRow({ reviewResultJson: null, reviewFairValueBull: null, reviewFairValueBase: null, reviewFairValueBear: null }) as never);
    renderPanel({ initialFinal: null });

    fireEvent.click(screen.getByText(retryPhase(3)));
    expect(await screen.findByText("The final numbers did not arrive: retry.")).toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(finalDone());
    vi.mocked(fetchAnalysis).mockResolvedValue(skepticRow() as never);
    fireEvent.click(screen.getByText(retryPhase(3)));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(bodyOf(fetchMock, 1).phase).toBe("final");
    await waitFor(() => expect(screen.getByText("2.50")).toBeInTheDocument());
  });

  it("a commitment on the row with no critique offers Retry phase 2, which sends reconcile then final and keeps the card", async () => {
    fetchMock.mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "done" }])).mockResolvedValueOnce(finalDone());
    vi.mocked(fetchAnalysis).mockResolvedValue(skepticRow({ reviewBlindJson: OLD_BLIND }) as never);
    renderPanel({ initialCritique: null });

    expect(screen.getByText("88.2")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: en.analystRunButton }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText(retryPhase(2)));
    // The card stays while Phase 2 runs.
    expect(screen.getByText("88.2")).toBeInTheDocument();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect([bodyOf(fetchMock, 0).phase, bodyOf(fetchMock, 1).phase]).toEqual(["reconcile", "final"]);
    await waitFor(() => expect(screen.getByText(en.analystReviewRerun)).toBeInTheDocument());
  });

  it("a Phase 2 cut offers to retry Phase 2 alone", async () => {
    fetchMock
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: NEW_BLIND, degraded: false }]))
      // Stage, then the stream ends with no terminal event: the function was cut.
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "text", text: "Half a critique" }]));
    vi.mocked(fetchAnalysis).mockResolvedValue(skepticRow({ reviewMd: null, reviewResultJson: null }) as never);
    renderPanel();
    fireEvent.click(screen.getByText(en.analystReviewRerun));

    expect(await screen.findByText(en.lensCut.replace("{phase}", "2"))).toBeInTheDocument();
    expect(screen.getByText("2.60")).toBeInTheDocument();
    // What it had streamed stays: the row, read again, has no critique to put in its place.
    expect(screen.getByTestId("critique").textContent).toBe("Half a critique");

    fetchMock.mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "done" }])).mockResolvedValueOnce(finalDone());
    vi.mocked(fetchAnalysis).mockResolvedValue(skepticRow() as never);
    fireEvent.click(screen.getByText(retryPhase(2)));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect([bodyOf(fetchMock, 2).phase, bodyOf(fetchMock, 3).phase]).toEqual(["reconcile", "final"]);
    await waitFor(() => expect(screen.getByText("2.50")).toBeInTheDocument());
  });

  it("a Phase 2 cut offers Retry phase 2 even when the row cannot be read back", async () => {
    fetchMock
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: NEW_BLIND, degraded: false }]))
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "text", text: "Half a critique" }]));
    vi.mocked(fetchAnalysis).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPanel();
    fireEvent.click(screen.getByText(en.analystReviewRerun));

    // The row is tried twice, a second apart, before the phase is called cut.
    expect(await screen.findByText(en.lensCut.replace("{phase}", "2"), {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText(retryPhase(2))).toBeInTheDocument();
  });

  it("never shows the previous numbers as the new ones when the row cannot be read back", async () => {
    fetchMock.mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: NEW_BLIND, degraded: false }])).mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "done" }])).mockResolvedValueOnce(finalDone());
    vi.mocked(fetchAnalysis).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPanel();
    expect(screen.getByText("88.2")).toBeInTheDocument();
    fireEvent.click(screen.getByText(en.analystReviewRerun));

    expect(await screen.findByText(en.lensSavedUnread, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByText("88.2")).not.toBeInTheDocument();
    expect(screen.getByText("2.60")).toBeInTheDocument();
  });

  it("retries a cut phase, or starts over, on what this page last saw, never on the run before", async () => {
    const cut = () => sseOk([{ type: "stage", stage: "reconcile" }, { type: "text", text: "Half a critique" }]);
    fetchMock.mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: NEW_BLIND, degraded: false }])).mockResolvedValueOnce(cut());
    vi.mocked(fetchAnalysis).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPanel();
    fireEvent.click(screen.getByText(en.analystReviewRerun));
    await screen.findByText(retryPhase(2), {}, { timeout: 3000 });

    // Phase 2 again, and cut again: the card of the new commitment stays through both.
    const second = controllableSse();
    fetchMock.mockResolvedValueOnce(second.response);
    fireEvent.click(screen.getByText(retryPhase(2)));
    await act(async () => second.send({ type: "stage", stage: "reconcile" }));
    expect(screen.getByText("2.60")).toBeInTheDocument();
    expect(screen.queryByText("88.2")).not.toBeInTheDocument();
    await act(async () => second.close());
    await screen.findByText(retryPhase(2), {}, { timeout: 3000 });
    expect(screen.queryByText("88.2")).not.toBeInTheDocument();

    // From the start, with Phase 1 failing too: an empty slot with its error, not the old card.
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fireEvent.click(screen.getAllByText(en.analystRunButton)[0]);
    await screen.findByText(en.lensCut.replace("{phase}", "1"), {}, { timeout: 3000 });
    expect(screen.queryByText("88.2")).not.toBeInTheDocument();
    expect(screen.queryByTestId("critique")).not.toBeInTheDocument();

    // The row answers again: what it holds is shown, whatever phase failed.
    vi.mocked(fetchAnalysis).mockReset().mockResolvedValue(skepticRow({ reviewMd: null, reviewResultJson: null, reviewFairValueBull: null, reviewFairValueBase: null, reviewFairValueBear: null }) as never);
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fireEvent.click(screen.getByText(en.deepValueRetry));
    await screen.findByText("2.60");
  }, 15000);

  it("shows no critique under a commitment that is not its own: the lens was run again elsewhere", async () => {
    fetchMock
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: NEW_BLIND, degraded: false }]))
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "text", text: "Answers another commitment" }, { type: "error", error: "Run elsewhere.", retryable: false }]));
    vi.mocked(fetchAnalysis).mockResolvedValue(skepticRow({ reviewBlindJson: OLD_BLIND, reviewMd: null, reviewResultJson: null, reviewFairValueBull: null, reviewFairValueBase: null, reviewFairValueBear: null }) as never);
    renderPanel();
    fireEvent.click(screen.getByText(en.analystReviewRerun));
    await screen.findByText("Run elsewhere.");
    expect(screen.queryByTestId("critique")).not.toBeInTheDocument();
  });

  it("shows the row's whole critique while Phase 3 runs, when Phase 2 was cut on the wire", async () => {
    const third = controllableSse();
    fetchMock
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: NEW_BLIND, degraded: false }]))
      .mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "text", text: "Crit" }]))
      .mockResolvedValueOnce(third.response);
    vi.mocked(fetchAnalysis).mockResolvedValue(skepticRow({ reviewResultJson: null, reviewFairValueBull: null, reviewFairValueBase: null, reviewFairValueBear: null }) as never);
    renderPanel();
    fireEvent.click(screen.getByText(en.analystReviewRerun));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(screen.getByTestId("critique").textContent).toBe("Critique."));
    await act(async () => third.close());
  });

  it("keeps a critique the server saved when the phase after it and the reads fail", async () => {
    // Resumed at Phase 2 after a reload: `stored` has a commitment and no critique.
    fetchMock.mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "text", text: "New critique" }, { type: "done" }])).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    vi.mocked(fetchAnalysis).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPanel({ initialCritique: null, initialFinal: null });
    fireEvent.click(screen.getByText(retryPhase(2)));
    await screen.findByText(retryPhase(3), {}, { timeout: 3000 });
    expect(screen.getByTestId("critique").textContent).toBe("New critique");
  });

  it("nor when Phase 1 ended degraded, with no commitment to show", async () => {
    fetchMock.mockResolvedValueOnce(sseOk([{ type: "stage", stage: "blind" }, { type: "done", blind: null, degraded: true }])).mockResolvedValueOnce(sseOk([{ type: "stage", stage: "reconcile" }, { type: "text", text: "New critique" }, { type: "done" }])).mockResolvedValueOnce(finalDone());
    vi.mocked(fetchAnalysis).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPanel();
    fireEvent.click(screen.getByText(en.analystReviewRerun));

    expect(await screen.findByText(en.lensSavedUnread, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByText("88.2")).not.toBeInTheDocument();
    expect(screen.getByTestId("critique").textContent).toBe("New critique");
  });

  it("a re-run that fails before Phase 1 brings the persisted blind card and critique back", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    vi.mocked(fetchAnalysis).mockRejectedValue(new TypeError("Failed to fetch"));
    renderPanel();
    expect(screen.getByText("88.2")).toBeInTheDocument();

    fireEvent.click(screen.getByText(en.analystReviewRerun));

    expect(await screen.findByText(en.lensCut.replace("{phase}", "1"), {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText("88.2")).toBeInTheDocument();
    expect(screen.getByTestId("critique").textContent).toBe("old critique");
  });
});

describe("AnalystPanel — two lenses that end together", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("hands the page the read that started last, whichever answers first", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => finalDone()));
    const reads: ((row: unknown) => void)[] = [];
    vi.mocked(fetchAnalysis).mockReset().mockImplementation(() => new Promise((resolve) => reads.push(resolve as (row: unknown) => void)));
    const onRow = vi.fn();
    render(
      <AnalystPanel
        analysisId="a1" ticker="IRE.MI" mosPercent={0}
        initialCritiques={{ skeptic: "c", optimist: "c" }} initialBlind={{ skeptic: OLD_BLIND, optimist: OLD_BLIND }} initialFinal={{}} initialResult={{}}
        groundingExtract={null} profile={null}
        updateFacts={null} analysisCurrency="EUR" onRow={onRow} hasDataset currentPrice={null} currency="EUR" priceSource="live"
      />
    );
    for (const button of screen.getAllByText(retryPhase(3))) fireEvent.click(button);
    await waitFor(() => expect(reads).toHaveLength(2));

    const both = skepticRow({ optimistFairValueBase: 3 });
    await act(async () => reads[1](both));
    await act(async () => reads[0](skepticRow()));
    expect(onRow.mock.calls).toEqual([[both]]);
  });
});

describe("AnalystPanel after a reload reads the FINAL JSON from *ResultJson", () => {
  const FINAL = {
    method: "EV/EBITDA",
    sector: "Utilities",
    currency: "EUR",
    bull: { fairValue: 98 },
    base: { fairValue: 87 },
    bear: { fairValue: 76 },
    killPrice: 57.25,
    revisions: [{ scenario: "base", from: 88.22, to: 87.04, reason: "a pangolin-sized regulatory cut" }],
  };

  it("shows the final kill price, the revisions and the final kill_price gate on the blind card", () => {
    renderPanel({ initialResult: JSON.stringify(FINAL), currentPrice: 80 });

    expect(screen.getByText("88.2")).toBeInTheDocument(); // the blind column
    expect(screen.getByText("57.3")).toBeInTheDocument(); // the final kill price
    expect(screen.getByText(/88\.2 → 87\.0 — a pangolin-sized regulatory cut/)).toBeInTheDocument();
    expect(screen.getByText(/Final · Kill price declared, not the bear value — 57\.25/)).toBeInTheDocument();
    // Lenses declare no sensitivity grid nor dividend path: the blind gates leave both out.
    expect(screen.queryByText(en.groundingGateSensitivityCenter, { exact: false })).not.toBeInTheDocument();
    expect(screen.queryByText(en.groundingGateDividendCoverage, { exact: false })).not.toBeInTheDocument();
    expectLensLeverGates();
  });

  it("treats a stored blind commitment without a full triple as absent: no blind card, no crash", () => {
    const partial = JSON.stringify({ method: "EV/EBITDA", sector: "Utilities", currency: "EUR", base: { fairValue: 88.22 } });
    renderPanel({ initialBlind: partial, currentPrice: 80 });

    expect(screen.queryByText("88.2")).not.toBeInTheDocument();
    expect(screen.getByTestId("critique").textContent).toBe("old critique");
  });

  it("with no blind commitment (Quick), mounts AnalystFinalCard with the final JSON's gates", () => {
    render(
      <AnalystPanel
        analysisId="a1"
        ticker="IRE.MI"
        mosPercent={0}
        initialCritiques={{ skeptic: "old critique" }}
        initialBlind={{}}
        initialFinal={{ skeptic: { bull: 98, base: 87, bear: 76 } }}
        initialResult={{ skeptic: JSON.stringify(FINAL) }}
        groundingExtract={null}
        profile={null}
        updateFacts={null}
        analysisCurrency="EUR"
        hasDataset
        currentPrice={80}
        currency="EUR"
        priceSource="analysis"
      />
    );

    expect(screen.getByText(en.analystFinalCardTitle)).toBeInTheDocument();
    expect(screen.getByText(/✓ Kill price declared, not the bear value — 57\.25/)).toBeInTheDocument();
    // The reader sees the gate's name, never its code.
    expect(screen.queryByText(/kill_price|scenario_order|horizon_consistent/)).not.toBeInTheDocument();
    expect(screen.getByText(/Consistent scenario horizon/)).toBeInTheDocument();
    expect(screen.getByText(/a pangolin-sized regulatory cut/)).toBeInTheDocument();
    // Lenses declare no sensitivity grid nor dividend path: those gates are not listed (by
    // name: the card never prints a code, so a code would be absent anyway).
    expect(screen.queryByText(en.groundingGateSensitivityCenter, { exact: false })).not.toBeInTheDocument();
    expect(screen.queryByText(en.groundingGateDividendCoverage, { exact: false })).not.toBeInTheDocument();
    expectLensLeverGates();
    expect(screen.getByText(en.valuationChecksPriceAtAnalysis)).toBeInTheDocument();
  });

  it("without a dataset disables every Run, says why, keeps the saved lens readable and calls nothing", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderPanel({ hasDataset: false });

    expect(screen.getByText(en.analystNeedsDataset)).toBeInTheDocument();
    // Nothing can run, so there is no model to pick.
    expect(screen.queryByText("AI model selector")).not.toBeInTheDocument();
    // The Skeptic has a saved critique (Re-run), the other two lenses have none (Run).
    const buttons = [screen.getByRole("button", { name: en.analystReviewRerun }), ...screen.getAllByRole("button", { name: en.analystRunButton })];
    expect(buttons).toHaveLength(3);
    for (const button of buttons) {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("critique")).toHaveTextContent("old critique");
    vi.unstubAllGlobals();
  });
});

// Invented: an analysis at a 30% margin. The Skeptic is worth 130 blind and 120 after the report.
describe("AnalystPanel — a lens that declares intrinsic values", () => {
  const scenario = (intrinsic: number) => ({
    fairValue: intrinsic * 0.7,
    intrinsic,
    bridge: { driver: "Net income", driverValue: intrinsic, driverYear: 2026, multiple: 1, netDebt: 0, minorities: 0, shares: 1, intrinsicPerShare: intrinsic },
  });
  const lens = (base: number) => ({ method: "P/E", sector: "U", currency: "EUR", bull: scenario(150), base: scenario(base), bear: scenario(80) });
  const FINAL = { ...lens(120), revisions: [{ scenario: "base", from: 130, to: 120, reason: "a quokka-sized recall" }] };
  const renderAt30 = (blind: unknown, final: unknown) =>
    render(
      <AnalystPanel
        analysisId="a1"
        ticker="IRE.MI"
        mosPercent={30}
        initialCritiques={{ skeptic: "critique" }}
        initialBlind={{ skeptic: JSON.stringify(blind) }}
        initialFinal={{ skeptic: { bull: 105, base: 84, bear: 56 } }}
        initialResult={{ skeptic: JSON.stringify(final) }}
        groundingExtract={null}
        profile={null}
        updateFacts={null}
        analysisCurrency="EUR"
        hasDataset
        currentPrice={100}
        currency="EUR"
        priceSource="live"
      />
    );

  it("compares blind and final on the scale of its revisions, not on the buy prices", () => {
    renderAt30(lens(130), FINAL);
    expect(screen.getByText("130")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("-7.7%")).toBeInTheDocument();
    expect(screen.queryByText("84.0")).not.toBeInTheDocument();
    expect(screen.getByText(`· ${en.intrinsicBarLabel}`)).toBeInTheDocument();
  });

  it("passes the gates that gross its buy prices up by the analysis's margin", () => {
    // Bear worth 80 against a price of 100: on a buy price taken for the intrinsic value the
    // gross-up would read 114.29 and the gate would fail.
    renderAt30(lens(130), FINAL);
    expect(screen.getByText(/✓ Bear breaks current price — bear 80\.00/)).toBeInTheDocument();
    expect(checkValuationBridges(FINAL as never, 30, 100, "EUR", null)!.scenarios.map((s) => s.mosOk)).toEqual([true, true, true]);
  });

  it("answers an older commitment on one scale, so the margin never reads as drift", () => {
    // Saved with buy prices alone: 91 at 30% is the same 130.
    const older = { ...lens(130), bull: { fairValue: 105 }, base: { fairValue: 91 }, bear: { fairValue: 56 } };
    renderAt30(older, FINAL);
    expect(screen.getByText("130")).toBeInTheDocument();
    expect(screen.getByText("-7.7%")).toBeInTheDocument();
    expect(screen.queryByText("91.0")).not.toBeInTheDocument();
  });

  it("keeps a lens saved before on its buy prices, blind and final", () => {
    const old = (base: number) => ({ method: "P/E", sector: "U", currency: "EUR", bull: { fairValue: 105 }, base: { fairValue: base }, bear: { fairValue: 56 } });
    renderAt30(old(91), old(84));
    expect(screen.getByText("91.0")).toBeInTheDocument();
    expect(screen.getByText("84.0")).toBeInTheDocument();
    expect(screen.getByText("-7.7%")).toBeInTheDocument();
    expect(screen.getByText(`· ${en.buyTargetBarLabel}`)).toBeInTheDocument();
  });
});

// Invented: a lens saved by today's route, its cost of equity off by half a point in Phase 1 and
// right in the final JSON.
describe("AnalystPanel — the gates on a lens's own cost of capital", () => {
  const scenario = (intrinsic: number) => ({ fairValue: intrinsic, intrinsic });
  const capital = (costOfEquity: number, beta = 1) => ({ riskFree: 3.5, equityRiskPremium: 5.5, beta, extraPremium: 0, costOfEquity, costOfDebt: null, taxRate: null, debtWeight: 0, wacc: costOfEquity });
  const lens = (cost: ReturnType<typeof capital>, overrides: object = {}) =>
    JSON.stringify({ method: "P/E", sector: "U", currency: "EUR", bull: scenario(150), base: scenario(120), bear: scenario(80), assumptions: { wacc: cost.wacc }, costOfCapital: cost, contract: 2, killPrice: 60, ...overrides });
  const FACTS = { riskFree: { value: 3.5, asOf: null, source: null }, beta: { value: 1, kind: "company" as const, asOf: null, source: null }, netDebt: null, sharesOutstanding: null };
  const renderLens = (blind: string | null, final: string, analysisCurrency: string | null = "EUR") =>
    render(
      <AnalystPanel
        analysisId="a1" ticker="IRE.MI" mosPercent={0}
        initialCritiques={{ skeptic: "critique" }} initialBlind={{ skeptic: blind }} initialResult={{ skeptic: final }}
        initialFinal={{ skeptic: { bull: 150, base: 120, bear: 80 } }}
        groundingExtract={null} profile={null}
        updateFacts={FACTS} analysisCurrency={analysisCurrency}
        hasDataset currentPrice={100} currency="EUR" priceSource="live"
      />
    );
  const line = (text: string) => screen.queryAllByText((_, el) => el?.tagName === "P" && el.textContent!.startsWith(text));

  it("shows a check failed in Phase 1 beside its reading on the final numbers", () => {
    renderLens(lens(capital(9.5)), lens(capital(9), { revisions: [] }));
    expect(line(`✗ ${en.groundingGateCostOfCapital}`)).toHaveLength(1);
    expect(line(`✓ Final · ${en.groundingGateCostOfCapital}`)).toHaveLength(1);
    // Green in both: no line of its own for the final one.
    expect(line(`✓ ${en.groundingGateFixedInputs}`)).toHaveLength(1);
    expect(line(`✓ Final · ${en.groundingGateFixedInputs}`)).toHaveLength(0);
  });

  it("names the check a revision repaired, never its code", () => {
    const revisions = [
      { scenario: "bull", from: 160, to: 150, reason: "gate: horizon_consistent" },
      { scenario: "base", from: 125, to: 120, reason: "gate: a_pangolin" },
    ];
    renderLens(lens(capital(9)), lens(capital(9), { revisions }));
    expect(line("Bull: 160 → 150 — for the check: Consistent scenario horizon")).toHaveLength(1);
    renderLens(
      null,
      lens(capital(9), {
        revisions: [
          { scenario: "bull", from: 160, to: 150, reason: "Gate: <horizon_consistent> and `cost_of_capital`" },
          { scenario: "base", from: 125, to: 120, reason: "gate: probabilities and the lower margin" },
          { scenario: "bear", from: 90, to: 80, reason: "gate: units_match, then the 2027 tariff reset" },
        ],
      })
    );
    expect(line("Bull: 160 → 150 — for the check: Consistent scenario horizon, Cost of capital adds up")).toHaveLength(1);
    // The whole line: the words after the code are the lens's own, comma included.
    expect(line("Bear: 90.0 → 80.0 — for the check: Declared units match the dataset, then the 2027 tariff reset").map((el) => el.textContent)).toEqual([
      "Bear: 90.0 → 80.0 — for the check: Declared units match the dataset, then the 2027 tariff reset",
    ]);
    expect(line("Base: 125 → 120 — for the check: Scenario probabilities and the lower margin")).toHaveLength(1);
    // A code that begins like another is read whole; the Italian «e» and a slash join two.
    renderLens(null, lens(capital(9), { revisions: [{ scenario: "bull", from: 170, to: 150, reason: "gate: cross_check_basis e units_match / kill_price" }] }));
    expect(line(`Bull: 170 → 150 — for the check: ${en.groundingGateCrossCheckBasis}, ${en.groundingGateUnitsMatch}, ${en.groundingGateKillPrice}`)).toHaveLength(1);
    renderLens(null, lens(capital(9), { revisions: [{ scenario: "bull", from: 180, to: 150, reason: "gate: horizon_consistent, units_match, and kill_price" }] }));
    expect(line(`Bull: 180 → 150 — for the check: ${en.groundingGateHorizonConsistent}, ${en.groundingGateUnitsMatch}, ${en.groundingGateKillPrice}`)).toHaveLength(1);
    // Not a code of ours: left as the lens wrote it.
    expect(line("Base: 125 → 120 — gate: a_pangolin")).toHaveLength(1);
  });

  it("shows a check the final numbers broke", () => {
    renderLens(lens(capital(9)), lens(capital(9), { killPrice: 80, revisions: [] }));
    expect(line(`✓ ${en.groundingGateKillPrice}`)).toHaveLength(1);
    expect(line(`✗ Final · ${en.groundingGateKillPrice} — 80.00 is the bear value restated`)).toHaveLength(1);
  });

  it("compares the inputs with the web update's facts, on the final card too", () => {
    renderLens(null, lens(capital(11.2, 1.4)));
    expect(line(`✗ ${en.groundingGateFixedInputs}`)).toHaveLength(1);
    expect(line(`✓ ${en.groundingGateCostOfCapital}`)).toHaveLength(1);
  });

  it("fails a Skeptic that left the kill price out of both its answers", () => {
    const none = lens(capital(9), { killPrice: undefined, revisions: [] });
    renderLens(none, none);
    expect(line(`✗ ${en.groundingGateKillPrice} — not declared`)).toHaveLength(1);
    expect(line(`✗ Final · ${en.groundingGateKillPrice} — not declared`)).toHaveLength(1);
    // Only what is known: nothing here says the numbers did not move.
    expect(screen.getByText(en.analystBlindNoRevisions)).toBeInTheDocument();
    expect(en.analystBlindNoRevisions).not.toMatch(/exactly/);
  });

  it("says so when the lens answered in another currency than the analysis", () => {
    const { unmount } = renderLens(null, lens(capital(9), { currency: "GBp" }), "GBP");
    expect(screen.getByText("This lens answered in GBp, the analysis is in GBP: its values are left out of the comparison.")).toBeInTheDocument();
    unmount();
    renderLens(null, lens(capital(9)));
    expect(screen.queryByText(/left out of the comparison/)).not.toBeInTheDocument();
  });
});
