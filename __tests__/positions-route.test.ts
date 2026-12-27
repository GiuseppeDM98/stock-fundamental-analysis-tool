// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const createMock = vi.fn();
const getQuoteMock = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => ({ user: { id: "u1" } })) }));
vi.mock("@/lib/db", () => ({ db: { position: { create: (...args: unknown[]) => createMock(...args) } } }));
vi.mock("@/lib/yahoo-client", () => ({ getQuote: (...args: unknown[]) => getQuoteMock(...args) }));

import { POST } from "@/app/api/positions/route";

const LOT = { ticker: "QKKA", companyName: "Quokka Test Co", purchasePrice: 10, shares: 5, currency: "EUR", purchasedAt: "2026-10-01" };
const add = () => new Request("http://localhost/api/positions", { method: "POST", body: JSON.stringify(LOT) });

describe("POST /api/positions — shares only", () => {
  beforeEach(() => {
    createMock.mockReset().mockResolvedValue({ id: "p1", ...LOT });
    getQuoteMock.mockReset();
  });
  const quoteOf = (quoteType: string | null) => ({ regularMarketPrice: 10, currency: "EUR", quoteType });

  it("refuses what Yahoo says is not a share, and writes nothing", async () => {
    getQuoteMock.mockResolvedValue(quoteOf("ETF"));
    const res = await POST(add());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "not a share" });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("adds a share, one whose type is unknown, and one whose quote failed", async () => {
    for (const answer of [() => Promise.resolve(quoteOf("EQUITY")), () => Promise.resolve(quoteOf(null)), () => Promise.reject(new Error("429"))]) {
      getQuoteMock.mockImplementation(answer);
      expect((await POST(add())).status).toBe(201);
    }
    expect(createMock).toHaveBeenCalledTimes(3);
  });

  it("waits four seconds for a quote that never comes, then adds it", async () => {
    vi.useFakeTimers();
    try {
      getQuoteMock.mockReturnValue(new Promise(() => {}));
      let status: number | null = null;
      const answered = POST(add()).then((res) => (status = res.status));
      await vi.advanceTimersByTimeAsync(3900);
      expect(status).toBeNull();
      await vi.advanceTimersByTimeAsync(200);
      await answered;
      expect(status).toBe(201);
    } finally {
      vi.useRealTimers();
    }
  });
});
