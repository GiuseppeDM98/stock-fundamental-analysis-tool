import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import MethodBadges from "@/components/report/method-badges";

describe("MethodBadges", () => {
  it("adds the profile that set the methods, and nothing on an analysis saved before profiles", () => {
    const { container, rerender } = render(createElement(MethodBadges, { sector: "Banks", method: "P/B", profile: "financial" }));
    expect(screen.getByText("Bank or insurer")).toBeInTheDocument();
    rerender(createElement(MethodBadges, { sector: "Banks", method: "P/B" }));
    expect(container.querySelectorAll("span")).toHaveLength(2);
  });
});
