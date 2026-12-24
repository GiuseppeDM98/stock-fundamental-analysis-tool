import { describe, expect, it, vi } from "vitest";

const getQuoteMock = vi.fn();
vi.mock("@/lib/yahoo-client", () => ({ getQuote: (...args: unknown[]) => getQuoteMock(...args) }));

import { GET } from "@/app/api/quote/[ticker]/route";

const call = (ticker: string) => GET(new Request(`http://localhost/api/quote/${ticker}`), { params: Promise.resolve({ ticker }) });

describe("GET /api/quote/[ticker]", () => {
  it("answers the quote as getQuote gives it", async () => {
    getQuoteMock.mockResolvedValueOnce({ ticker: "ORNT", regularMarketPrice: 12.5, currency: "EUR" });
    const res = await call("ORNT");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ticker: "ORNT", regularMarketPrice: 12.5, currency: "EUR" });
  });

  it("answers 400 with getQuote's message for a ticker with no price", async () => {
    getQuoteMock.mockRejectedValueOnce(new Error("No price available on Yahoo Finance for this ticker."));
    const res = await call("SUSP");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "No price available on Yahoo Finance for this ticker." });
  });

  it("answers 503 on a rate limit, the one failure a client may retry", async () => {
    getQuoteMock.mockRejectedValueOnce(new Error("Yahoo Finance rate limit reached. Retry in 30-60 seconds."));
    expect((await call("ORNT")).status).toBe(503);
  });
});
