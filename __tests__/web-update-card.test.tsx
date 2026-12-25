import { describe, it, expect } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { translations } from "@/lib/i18n/translations";
import { WebUpdateCard } from "@/components/report/web-update-card";
import { NOTES_START_MARKER } from "@/lib/report/parse-deep-value-json";

const NOTES = `${NOTES_START_MARKER}\n## Results after the dataset\n- Revenue 1,000 in Q3 ([source](https://example.com/q3))`;

describe("WebUpdateCard", () => {
  it("opens on arrival, under its title, inside the print wrapper", () => {
    render(<WebUpdateCard notesMd={NOTES} />);
    const card = screen.getByTestId("web-update-card");
    expect(card.tagName).toBe("DETAILS");
    expect(card).toHaveAttribute("open");
    expect(card).toHaveClass("web-update");
    expect(card.closest(".print-report")).not.toBeNull();
    expect(screen.getByText(translations.en.webUpdateTitle).tagName).toBe("SUMMARY");
  });

  it("renders the notes without their start marker, with the sources as links", () => {
    const { container } = render(<WebUpdateCard notesMd={NOTES} />);
    expect(container.textContent).not.toContain(NOTES_START_MARKER);
    expect(container.innerHTML).not.toContain("&lt;!--notes--&gt;");
    expect(screen.getByText("Results after the dataset")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "source" })).toHaveAttribute("href", "https://example.com/q3");
  });

  it("lists the four facts of the closing block with value, date and the source's host, and says which was not found", () => {
    const block = {
      riskFree: { value: 3.45, asOf: "2026-11-02", source: "https://www.example.com/btp?x=1" },
      beta: { value: 1.2, kind: "sector", asOf: "2026-11-01", source: "ftp://files.example.com/beta" },
      netDebt: { value: -1250.5, perimeter: "leases included", asOf: "2026-06-30", source: "https://ir.example.com/h1" },
      sharesOutstanding: null,
    };
    const { container } = render(
      <WebUpdateCard notesMd={`${NOTES}\n\n\`\`\`json\n${JSON.stringify(block)}\n\`\`\``} datasetMeta={{ reportingCurrency: "EUR", units: "millions" }} />
    );
    const facts = screen.getByTestId("web-update-facts");
    const row = (label: string) => screen.getByText(label).parentElement!.textContent;
    expect(row(translations.en.webUpdateFactRiskFree)).toContain("3.45%2026-11-02 · example.com");
    expect(screen.getByRole("link", { name: "example.com" })).toHaveAttribute("href", "https://www.example.com/btp?x=1");
    // A sector's beta says so; a source that is not an http(s) address is text, not a link.
    expect(row(translations.en.webUpdateFactBetaSector)).toContain("1.2");
    expect(screen.queryByRole("link", { name: /ftp|files/ })).not.toBeInTheDocument();
    expect(row(translations.en.webUpdateFactNetDebt)).toContain("-1,250.5 EUR (millions)");
    expect(row(translations.en.webUpdateFactNetDebt)).toContain("leases included");
    expect(row(translations.en.webUpdateFactShares)).toContain(translations.en.webUpdateFactNotFound);
    expect(facts.closest("details")).not.toBeNull();
    expect(container.textContent).not.toContain("riskFree");
  });

  it("says of a beta no rate can stand on that it was not a fixed input, and nothing of a plausible one", () => {
    const beta = (value: number) => {
      const { container, unmount } = render(<WebUpdateCard notesMd={`${NOTES}\n\n\`\`\`json\n${JSON.stringify({ beta: { value, kind: "company" } })}\n\`\`\``} />);
      const text = container.textContent;
      unmount();
      return text;
    };
    expect(beta(0.149)).toContain("0.149outside 0.3–2.5: not a fixed input, the valuation chooses its own");
    expect(beta(0.9)).not.toContain("not a fixed input");
  });

  it("never shows a facts block a cut run left open, and keeps the digits of a small figure", () => {
    const { container, unmount } = render(<WebUpdateCard notesMd={`${NOTES}\n\n\`\`\`json\n{ "riskFree": { "value": 3.4`} />);
    expect(container.textContent).toContain("Results after the dataset");
    expect(container.textContent).not.toContain("riskFree");
    unmount();

    const block = { beta: null, sharesOutstanding: { value: 0.0453, asOf: "2026-06-30", source: null } };
    render(<WebUpdateCard notesMd={`${NOTES}\n\n\`\`\`json\n${JSON.stringify(block)}\n\`\`\``} datasetMeta={{ reportingCurrency: "EUR", units: "billions" }} />);
    expect(screen.getByText("0.0453 (billions)")).toBeInTheDocument();
    // A beta nobody found is neither the company's nor the sector's.
    expect(screen.getByText(translations.en.webUpdateFactBeta).parentElement!.textContent).toBe(`Beta${translations.en.webUpdateFactNotFound}`);
  });

  it("shows no facts under notes without the block", () => {
    render(<WebUpdateCard notesMd={NOTES} />);
    expect(screen.queryByTestId("web-update-facts")).not.toBeInTheDocument();
  });

  it("opens a closed card for printing and closes it again afterwards", () => {
    // A closed <details> prints only its summary (the owner's print preview, 2026-11-22).
    render(<WebUpdateCard notesMd={NOTES} />);
    const card = screen.getByTestId("web-update-card") as HTMLDetailsElement;
    card.open = false;
    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(card.open).toBe(true);
    act(() => {
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(card.open).toBe(false);
  });

  it("leaves an open card open after printing", () => {
    render(<WebUpdateCard notesMd={NOTES} />);
    const card = screen.getByTestId("web-update-card") as HTMLDetailsElement;
    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(card.open).toBe(true);
  });
});
