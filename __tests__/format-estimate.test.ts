import { describe, it, expect } from "vitest";
import { formatBarePrice, priceDigits } from "@/lib/format";
import { formatEstimate, formatEstimateRange } from "@/lib/format-estimate";

describe("formatEstimate", () => {
  it.each([
    [12.34, "12.3", "12,3"],
    [456.7, "457", "457"],
    [0.4321, "0.432", "0,432"],
    [80, "80.0", "80,0"],
    [1234.5, "1,230", "1230"],
    [12345, "12,300", "12.300"],
    [0, "0.00", "0,00"],
    [-1.234, "-1.23", "-1,23"],
  ])("%d reads %s in English and %s in Italian", (value, en, it) => {
    expect(formatEstimate(value, "en-US")).toBe(en);
    expect(formatEstimate(value, "en")).toBe(en);
    expect(formatEstimate(value, "it-IT")).toBe(it);
    expect(formatEstimate(value, "it")).toBe(it);
  });

  it("writes a range with both ends to three figures", () => {
    expect(formatEstimateRange(17.5, 20.46, "it-IT")).toBe("17,5–20,5");
  });
});

describe("a share price beside an estimate", () => {
  it.each([[0.102, "0.102"], [0.1, "0.10"], [0.10456, "0.1046"], [0.99996, "1.00"], [1, "1.00"], [1.005, "1.00"], [11.4, "11.40"], [1234.5, "1234.50"], [0, "0.00"]])("%d reads %s", (price, text) => {
    expect(formatBarePrice(price)).toBe(text);
  });

  it("keeps two decimals from 1 up, and goes to four under it", () => {
    expect(priceDigits(0.999).maximumFractionDigits).toBe(4);
    expect(priceDigits(1).maximumFractionDigits).toBe(2);
  });

  it("does not read the price that asked for it as below its estimate", () => {
    // 0.102 against a bull case of 0.1014.
    expect(Number(formatBarePrice(0.102))).toBeGreaterThan(Number(formatEstimate(0.1014, "en-US")));
  });
});
