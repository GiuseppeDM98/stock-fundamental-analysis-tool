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
vi.mock("@/components/dataset-section", () => ({ DatasetSection: () => null }));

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
