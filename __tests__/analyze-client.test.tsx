import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { translations } from "@/lib/i18n/translations";

const panelProps = vi.hoisted(() => ({ last: null as Record<string, unknown> | null }));
vi.mock("@/components/deep-value-panel", () => ({
  default: (props: Record<string, unknown>) => {
    panelProps.last = props;
    return <div data-testid="panel" />;
  },
}));
vi.mock("@/components/dataset-section", () => ({ DatasetSection: () => <div data-testid="dataset" /> }));

import { AnalyzeClient } from "@/components/analyze-client";

describe("AnalyzeClient — nobody picks the margin of safety", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows where the margin comes from instead of a slider, and hands the panel none", async () => {
    // What the slider left in a browser that used it.
    window.localStorage.setItem("sfa:mosPercent", "45");
    window.history.replaceState({}, "", "/analyze?ticker=QKKA");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ symbol: "QKKA", shortName: "Quokka Test Co", regularMarketPrice: 50, currency: "EUR" }) })));
    const { container } = render(<AnalyzeClient />);

    expect(await screen.findByText(translations.en.marginComputedHint)).toBeInTheDocument();
    expect(container.querySelector('input[type="range"]')).toBeNull();
    expect(screen.queryByText(/45%/)).not.toBeInTheDocument();
    expect(panelProps.last).not.toHaveProperty("mosPercent");
  });
});

describe("AnalyzeClient — shares only", () => {
  afterEach(() => vi.unstubAllGlobals());

  const open = async (quoteType: string | null) => {
    panelProps.last = null;
    window.history.replaceState({}, "", "/analyze?ticker=QKKA");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ ticker: "QKKA", shortName: "Quokka Test Co", regularMarketPrice: 50, currency: "EUR", quoteType }) })));
    render(<AnalyzeClient />);
    // The price stays, whatever the instrument is.
    expect(await screen.findByText("Quokka Test Co")).toBeInTheDocument();
  };

  it("on a fund shows its price and why it goes no further: no margin note, dataset or panel", async () => {
    await open("ETF");
    expect(screen.getByText(translations.en.notAShare)).toBeInTheDocument();
    expect(screen.getByText(/50\.00/)).toBeInTheDocument();
    expect(screen.queryByText(translations.en.marginComputedHint)).not.toBeInTheDocument();
    expect(screen.queryByTestId("dataset")).not.toBeInTheDocument();
    expect(screen.queryByTestId("panel")).not.toBeInTheDocument();
  });

  it("goes on when Yahoo gives no type", async () => {
    await open(null);
    expect(screen.queryByText(translations.en.notAShare)).not.toBeInTheDocument();
    expect(screen.getByText(translations.en.marginComputedHint)).toBeInTheDocument();
    expect(screen.getByTestId("dataset")).toBeInTheDocument();
    expect(screen.getByTestId("panel")).toBeInTheDocument();
    expect(panelProps.last).toMatchObject({ blockers: [] });
  });
});
