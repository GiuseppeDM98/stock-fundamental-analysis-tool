// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const item = { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() };
vi.mock("@/lib/auth", () => ({ auth: vi.fn(async () => ({ user: { id: "u1" } })) }));
vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: vi.fn(async () => ({ watchlistEmail: null, watchlistEnabled: true })) },
    watchlistItem: {
      findUnique: (...args: unknown[]) => item.findUnique(...args),
      findMany: (...args: unknown[]) => item.findMany(...args),
      create: (...args: unknown[]) => item.create(...args),
      update: (...args: unknown[]) => item.update(...args),
    },
  },
}));

import { GET, POST } from "@/app/api/watchlist/route";
import { PATCH } from "@/app/api/watchlist/[id]/route";

const send = (method: string, body: unknown) => new Request("http://localhost/api/watchlist", { method, body: JSON.stringify(body) });
const context = { params: Promise.resolve({ id: "w1" }) };
const ROW = { id: "w1", userId: "u1", ticker: "QKKA", companyName: "Quokka Test Co", mosPercent: 0.1, notes: null, addedAt: new Date("2026-10-01") };

// A row has no margin since 2026-12-25: the column stays, unread, and a client that still
// sends one is answered, not refused.
describe("the watchlist routes carry no margin of safety", () => {
  beforeEach(() => {
    for (const mock of Object.values(item)) mock.mockReset().mockResolvedValue(ROW);
    item.findMany.mockResolvedValue([ROW]);
  });

  it("POST ignores a margin in the body", async () => {
    const res = await POST(send("POST", { ticker: "QKKA", companyName: "Quokka Test Co", mosPercent: 0.5 }));
    expect(res.status).toBe(201);
    expect(item.create.mock.calls[0][0].data).toEqual({ userId: "u1", ticker: "QKKA", companyName: "Quokka Test Co", notes: null });
  });

  it("PATCH updates the notes and ignores a margin", async () => {
    const res = await PATCH(send("PATCH", { mosPercent: 0.5, notes: "nota" }), context);
    expect(res.status).toBe(200);
    expect(item.update.mock.calls[0][0].data).toEqual({ notes: "nota" });
  });

  it("GET does not answer the margin an old row still holds", async () => {
    const { items } = await (await GET()).json();
    expect(items).toEqual([{ id: "w1", ticker: "QKKA", companyName: "Quokka Test Co", notes: null, addedAt: "2026-10-01T00:00:00.000Z" }]);
  });

  it("PATCH on another user's row is a 404 and writes nothing", async () => {
    item.findUnique.mockResolvedValue({ ...ROW, userId: "u2" });
    const res = await PATCH(send("PATCH", { notes: "nota" }), context);
    expect(res.status).toBe(404);
    expect(item.update).not.toHaveBeenCalled();
  });
});
