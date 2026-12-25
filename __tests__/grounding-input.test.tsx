import { describe, it, expect, vi, beforeEach } from "vitest";
import { createElement } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { GroundingInput } from "@/components/grounding-input";
import type { GroundingExtractResponse } from "@/lib/grounding-client";
import type { BlockExtractResult } from "@/lib/grounding/merge";
import { computeBasisReconciliation } from "@/lib/grounding/basis";
import { blockFailureWarning } from "@/lib/grounding-warnings";
import type { GroundingBlock } from "@/types/grounding";
import { makeExtract, makeFinancialsRow } from "./grounding-test-helpers";

const extractMock = vi.fn();
const createDatasetMock = vi.fn();
const setProfileMock = vi.fn();
vi.mock("@/lib/grounding-client", () => ({ extractGrounding: (...args: unknown[]) => extractMock(...args) }));
vi.mock("@/lib/dataset-client", () => ({ createPasteDataset: (...args: unknown[]) => createDatasetMock(...args), setDatasetProfile: (...args: unknown[]) => setProfileMock(...args) }));

const TICKER = "AAA.MI";
const DRAFT: GroundingBlock[] = [
  { id: "b1", kind: "income_statement", text: "Revenue 1000" },
  { id: "b2", kind: "balance_sheet", text: "garbled" },
  { id: "b3", kind: "cash_flow", text: "CFO 150" },
];
// A block result carries no sources: only the merge writes them.
const { sources: _sources, ...UNSOURCED_ROW } = makeFinancialsRow({ fiscalYear: 2025, revenue: 1000 });
const result = (blockId: string, kind: BlockExtractResult["kind"]): BlockExtractResult => ({ kind, blockId, financials: [UNSOURCED_ROW] });
const R1 = result("b1", "income_statement");
const R2 = result("b2", "balance_sheet");
const R3 = result("b3", "cash_flow");

function response(blockResults: BlockExtractResult[], failedBlockIds: string[]): GroundingExtractResponse {
  const extract = makeExtract({ financials: [makeFinancialsRow({ fiscalYear: 2025, revenue: 1000 })] });
  return {
    blockResults,
    failedBlockIds,
    extract,
    basis: computeBasisReconciliation(extract),
    stats: [],
    grid: null,
    marketImplied: null,
    impliedExpectations: null,
    warnings: failedBlockIds.map(() => ({ code: "block_extract_failed" as const, severity: "warn" as const, fiscalYear: null, detail: "balance_sheet #2" })),
  };
}

function renderEditor(props: Partial<Parameters<typeof GroundingInput>[0]> = {}) {
  return render(
    createElement(GroundingInput, { ticker: TICKER, valueId: null, onConfirm: vi.fn(), onInvalidate: vi.fn(), ...props })
  );
}

/** Prepare with block 2 failing, then back to the editor. */
async function prepareWithFailedBlockTwo() {
  extractMock.mockResolvedValueOnce(response([R1, R3], ["b2"]));
  fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
  await screen.findByRole("button", { name: /Retry this block #2/ });
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
}

beforeEach(() => {
  extractMock.mockReset();
  createDatasetMock.mockReset();
  setProfileMock.mockReset();
  window.localStorage.setItem(`sfa:grounding:${TICKER}`, JSON.stringify(DRAFT));
});

describe("GroundingInput — retry of one block", () => {
  it("sends only the retried block, with its current text, plus the prior results and the block order", async () => {
    renderEditor();
    await prepareWithFailedBlockTwo();

    // The user fixes the paste of block 2, then retries it from the editor.
    fireEvent.click(screen.getAllByRole("button", { name: "Edit block" })[1]);
    fireEvent.change(screen.getByDisplayValue("garbled"), { target: { value: "Total debt 400" } });
    extractMock.mockResolvedValueOnce(response([R1, R2, R3], []));
    fireEvent.click(screen.getByRole("button", { name: "Retry this block" }));

    await waitFor(() => expect(extractMock).toHaveBeenCalledTimes(2));
    const [ticker, blocks, blockOrder, opts] = extractMock.mock.calls[1];
    expect(ticker).toBe(TICKER);
    expect(blocks).toEqual([{ id: "b2", kind: "balance_sheet", text: "Total debt 400" }]);
    expect(blockOrder).toEqual(["b1", "b2", "b3"]);
    expect(opts.priorResults.map((r: BlockExtractResult) => r.blockId)).toEqual(["b1", "b3"]);
    // Every block extracted: no retry left to offer.
    await waitFor(() => expect(screen.queryByRole("button", { name: /Retry this block/ })).not.toBeInTheDocument());
  });

  it("sends again a block edited since the last extraction, together with the retried one", async () => {
    renderEditor();
    await prepareWithFailedBlockTwo();

    // Editing block 1 drops its result: the retry must extract it again, or the merge
    // would silently miss it.
    fireEvent.click(screen.getAllByRole("button", { name: "Edit block" })[0]);
    fireEvent.change(screen.getByDisplayValue("Revenue 1000"), { target: { value: "Revenue 1200" } });
    extractMock.mockResolvedValueOnce(response([R1, R2, R3], []));
    fireEvent.click(screen.getByRole("button", { name: "Retry this block" }));

    await waitFor(() => expect(extractMock).toHaveBeenCalledTimes(2));
    const [, blocks, blockOrder, opts] = extractMock.mock.calls[1];
    expect(blocks).toEqual([
      { id: "b1", kind: "income_statement", text: "Revenue 1200" },
      { id: "b2", kind: "balance_sheet", text: "garbled" },
    ]);
    expect(blockOrder).toEqual(["b1", "b2", "b3"]);
    expect(opts.priorResults.map((r: BlockExtractResult) => r.blockId)).toEqual(["b3"]);
  });

  it("keeps the warning of a failed block that the retry did not send", async () => {
    renderEditor();
    extractMock.mockResolvedValueOnce({
      ...response([R1], ["b2", "b3"]),
      warnings: [blockFailureWarning("balance_sheet", 2), blockFailureWarning("cash_flow", 3)],
    });
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    await screen.findByRole("button", { name: /Retry this block #2/ });

    // Block 2 now extracts; block 3 was not sent, so the route says nothing about it.
    extractMock.mockResolvedValueOnce(response([R1, R2], []));
    fireEvent.click(screen.getByRole("button", { name: /Retry this block #2/ }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Retry this block #2/ })).not.toBeInTheDocument());
    expect(extractMock.mock.calls[1][1].map((b: GroundingBlock) => b.id)).toEqual(["b2"]);
    expect(screen.getByRole("button", { name: /Retry this block #3/ })).toBeInTheDocument();
    expect(screen.getByText(/cash_flow #3/)).toBeInTheDocument();

    createDatasetMock.mockResolvedValueOnce({ id: "ds1" });
    fireEvent.click(screen.getByRole("button", { name: "Analyze with this data →" }));
    await waitFor(() => expect(createDatasetMock).toHaveBeenCalledTimes(1));
    expect(createDatasetMock.mock.calls[0][2]).toEqual([blockFailureWarning("cash_flow", 3)]);
  });

  it("drops a removed block's result from the next retry", async () => {
    renderEditor();
    await prepareWithFailedBlockTwo();

    fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    extractMock.mockResolvedValueOnce(response([R2, R3], []));
    fireEvent.click(screen.getByRole("button", { name: "Retry this block" }));

    await waitFor(() => expect(extractMock).toHaveBeenCalledTimes(2));
    const [, blocks, blockOrder, opts] = extractMock.mock.calls[1];
    expect(blocks.map((b: GroundingBlock) => b.id)).toEqual(["b2"]);
    expect(blockOrder).toEqual(["b2", "b3"]);
    expect(opts.priorResults.map((r: BlockExtractResult) => r.blockId)).toEqual(["b3"]);
  });
});

describe("GroundingInput — saving the dataset", () => {
  it("saves the extracted blocks and hands the new dataset up", async () => {
    const onConfirm = vi.fn();
    renderEditor({ onConfirm });
    extractMock.mockResolvedValueOnce(response([R1, R2, R3], []));
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    createDatasetMock.mockResolvedValueOnce({ id: "ds1" });
    fireEvent.click(await screen.findByRole("button", { name: "Analyze with this data →" }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ id: "ds1", extract: expect.objectContaining({ financials: expect.any(Array) }) }));
    const [ticker, payload] = createDatasetMock.mock.calls[0];
    expect(ticker).toBe(TICKER);
    expect(payload.blocks.map((b: GroundingBlock) => b.id)).toEqual(["b1", "b2", "b3"]);
  });

  it("shows a failed save and hands nothing up", async () => {
    const onConfirm = vi.fn();
    renderEditor({ onConfirm });
    extractMock.mockResolvedValueOnce(response([R1, R2, R3], []));
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    createDatasetMock.mockRejectedValueOnce(new Error("boom"));
    fireEvent.click(await screen.findByRole("button", { name: "Analyze with this data →" }));

    expect(await screen.findByText("Could not save the dataset: boom")).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe("GroundingInput — the company's valuation profile", () => {
  const DECIDED = { profile: "regulated" as const, profileSource: "decider" as const, profileReason: "A regulator sets its tariff." };
  const CHOSEN = { profile: "financial" as const, profileSource: "user" as const, profileReason: null };
  const decided = (failed: string[] = []) => {
    const answer = response([R1, R3], failed);
    return { ...answer, extract: { ...answer.extract, meta: { ...answer.extract.meta, ...DECIDED } } };
  };
  const prepareProfile = async () => fireEvent.change(await screen.findByRole("combobox", { name: "Profile" }), { target: { value: "financial" } });

  it("keeps the choice on a paste not saved yet and saves it with it", async () => {
    createDatasetMock.mockResolvedValue({ id: "ds1" });
    const onConfirm = vi.fn();
    renderEditor({ onConfirm });
    extractMock.mockResolvedValue(decided());
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    (await screen.findByRole("combobox", { name: "Profile" })).focus();
    await prepareProfile();
    expect(setProfileMock).not.toHaveBeenCalled();
    const analyze = screen.getByRole("button", { name: "Analyze with this data →" });
    analyze.focus();
    fireEvent.click(analyze);
    // While it saves the paste cannot be edited: the answer would confirm the text of before.
    expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    // The choice saved nothing, so it holds no claim on the focus of the button pressed next.
    expect(screen.getByRole("combobox", { name: "Profile" })).not.toHaveFocus();
    expect(createDatasetMock.mock.calls[0][1].extract.meta).toMatchObject(CHOSEN);
    expect(onConfirm.mock.calls[0][0].extract.meta).toMatchObject(CHOSEN);
  });

  it("sends the profile back on a retry, and a chosen one on a new extraction too", async () => {
    renderEditor();
    extractMock.mockResolvedValue(decided(["b2"]));
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    fireEvent.click(await screen.findByRole("button", { name: /Retry this block #2/ }));
    await waitFor(() => expect(extractMock).toHaveBeenCalledTimes(2));
    expect(extractMock.mock.calls[0][3].profile).toBeUndefined();
    expect(extractMock.mock.calls[1][3].profile).toEqual(DECIDED);

    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    await waitFor(() => expect(extractMock).toHaveBeenCalledTimes(3));
    expect(extractMock.mock.calls[2][3].profile).toBeUndefined();

    fireEvent.change(await screen.findByRole("combobox", { name: "Profile" }), { target: { value: "financial" } });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    await waitFor(() => expect(extractMock).toHaveBeenCalledTimes(4));
    expect(extractMock.mock.calls[3][3].profile).toEqual(CHOSEN);
  });

  it("withdraws the confirmed dataset when the same paste is extracted again", async () => {
    createDatasetMock.mockResolvedValue({ id: "ds1" });
    const onInvalidate = vi.fn();
    const props = { ticker: TICKER, onConfirm: vi.fn(), onInvalidate };
    const { rerender } = render(createElement(GroundingInput, { ...props, valueId: null }));
    extractMock.mockResolvedValue(decided());
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    fireEvent.click(await screen.findByRole("button", { name: "Analyze with this data →" }));
    await waitFor(() => expect(props.onConfirm).toHaveBeenCalledTimes(1));
    rerender(createElement(GroundingInput, { ...props, valueId: "ds1" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(onInvalidate).not.toHaveBeenCalled();
    // The classifier can answer otherwise this time: the row the run holds is the first one.
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    await waitFor(() => expect(onInvalidate).toHaveBeenCalledTimes(1));
  });

  it("leaves the page alone when the extraction answers after the editor is gone", async () => {
    createDatasetMock.mockResolvedValue({ id: "ds1" });
    const onInvalidate = vi.fn();
    const props = { ticker: TICKER, onConfirm: vi.fn(), onInvalidate };
    for (const again of ["Prepare data", /Retry this block #2/]) {
      const { rerender, unmount } = render(createElement(GroundingInput, { ...props, valueId: null }));
      extractMock.mockResolvedValueOnce(decided(["b2"]));
      fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
      fireEvent.click(await screen.findByRole("button", { name: "Analyze with this data →" }));
      await waitFor(() => expect(props.onConfirm).toHaveBeenCalled());
      rerender(createElement(GroundingInput, { ...props, valueId: "ds1" }));
      if (again === "Prepare data") fireEvent.click(screen.getByRole("button", { name: "Edit" }));
      let answer!: (value: ReturnType<typeof decided>) => void;
      extractMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      fireEvent.click(screen.getByRole("button", { name: again }));
      // The user has moved to another ticker, whose dataset the page now holds.
      unmount();
      await act(async () => answer(decided()));
      expect(onInvalidate).not.toHaveBeenCalled();
      props.onConfirm.mockClear();
    }
  });

  it("on the dataset the run holds, withdraws it until the stored row has the choice", async () => {
    createDatasetMock.mockResolvedValue({ id: "ds1" });
    const onConfirm = vi.fn();
    const onInvalidate = vi.fn();
    const props = { ticker: TICKER, onConfirm, onInvalidate };
    const { rerender } = render(createElement(GroundingInput, { ...props, valueId: null }));
    extractMock.mockResolvedValue(decided());
    fireEvent.click(screen.getByRole("button", { name: "Prepare data" }));
    fireEvent.click(await screen.findByRole("button", { name: "Analyze with this data →" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    rerender(createElement(GroundingInput, { ...props, valueId: "ds1" }));

    let answer!: () => void;
    setProfileMock.mockReturnValueOnce(new Promise<void>((resolve) => (answer = resolve)));
    fireEvent.change(screen.getByRole("combobox", { name: "Profile" }), { target: { value: "financial" } });
    expect(setProfileMock).toHaveBeenCalledWith("ds1", "financial");
    expect(onInvalidate).toHaveBeenCalled();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    answer();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
    expect(onConfirm.mock.calls[1][0]).toMatchObject({ id: "ds1", extract: { meta: CHOSEN } });

    // A save that fails gives the run its dataset back, on the profile the row still has.
    setProfileMock.mockRejectedValueOnce(new Error("offline"));
    fireEvent.change(screen.getByRole("combobox", { name: "Profile" }), { target: { value: "holding" } });
    expect(await screen.findByText("The profile could not be saved. Try again.")).toBeInTheDocument();
    expect(onConfirm.mock.calls[2][0]).toMatchObject({ id: "ds1", extract: { meta: CHOSEN } });
    expect(screen.getByRole("combobox", { name: "Profile" })).toHaveValue("financial");
  });
});
