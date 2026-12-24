import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parseDividendTable } from "@/lib/dividends";

// An invented page in the shape of Borsa Italiana's dividend table: nothing else in the
// suite reads through the HTML parser, so a parser upgrade is checked here.
const page = (rows: string) => `
<html><body>
  <table><thead><tr><th>Altro</th></tr></thead><tbody><tr><td>22/07/26</td></tr></tbody></table>
  <table class="m-table">
    <thead>
      <tr><th>Div. Cda</th><th>Div. Ass.</th><th>Divisa</th><th>Stacco</th><th>Pagamento</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body></html>`;

describe("parseDividendTable", () => {
  it("reads the assembly dividend paid on the target date, with its currency", () => {
    const html = page(`
      <tr><td>0,2500</td><td>0,2800</td><td>EURO</td><td>20/07/26</td><td> 22/07/26 </td></tr>
      <tr><td>0,1000</td><td>0,1200</td><td>EURO</td><td>20/07/25</td><td>22/07/25</td></tr>`);

    expect(parseDividendTable(html, "22/07/26", "IT0000000001")).toEqual({ amount: 0.28, currency: "EUR" });
  });

  it("reads the currency from its cell, not from the fallback", () => {
    const html = page(`<tr><td>0,2500</td><td>0,2800</td><td>STERLINA</td><td>20/07/26</td><td>22/07/26</td></tr>`);

    expect(parseDividendTable(html, "22/07/26", "IT0000000001")).toEqual({ amount: 0.28, currency: "GBP" });
  });

  it("falls back to the board's proposal when the assembly cell is empty", () => {
    const html = page(`<tr><td>0,2500</td><td></td><td>EURO</td><td>20/07/26</td><td>22/07/26</td></tr>`);

    expect(parseDividendTable(html, "22/07/26", "IT0000000001")?.amount).toBe(0.25);
  });

  it("is null when nothing was paid on the target date, and on a page without the table", () => {
    const html = page(`<tr><td>0,2500</td><td>0,2800</td><td>EURO</td><td>20/07/26</td><td>22/07/26</td></tr>`);

    expect(parseDividendTable(html, "23/07/26", "IT0000000001")).toBeNull();
    expect(parseDividendTable("<html><body><p>Nessun dato</p></body></html>", "22/07/26", "IT0000000001")).toBeNull();
  });
});
