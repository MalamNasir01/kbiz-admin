import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../../src/api/client";
import { loadOrderBoard } from "../../src/lib/orderBoard";

type Query = { status: string; page: number; page_size: number; business_unit?: string };

function serve(totals: Record<string, number>) {
  const asked: Query[] = [];
  const answer = (_path: string, init: { params: { query: Query } }) => {
    const q = init.params.query;
    asked.push(q);
    const count = totals[q.status] ?? 0;
    const start = (q.page - 1) * q.page_size;
    const size = Math.max(0, Math.min(q.page_size, count - start));
    const results = Array.from({ length: size }, (_, i) => ({
      id: `${q.status}-${start + i}`,
      status: q.status,
    }));
    return Promise.resolve({
      data: { count, next: start + size < count ? "more" : null, previous: null, results },
    });
  };
  vi.spyOn(apiClient, "GET").mockImplementation(answer as never);
  return asked;
}

afterEach(() => vi.restoreAllMocks());

describe("loadOrderBoard", () => {
  it("keeps every waiting order however many counter sales there are", async () => {
    serve({ new: 201, packed: 1, delivered: 5000 });
    const board = await loadOrderBoard("all");
    const shown = (status: string) => board?.results.filter((o) => o.status === status).length;
    expect(shown("new")).toBe(201);
    expect(shown("packed")).toBe(1);
    expect(shown("delivered")).toBe(25);
    expect(board?.counts.delivered).toBe(5000);
  });

  it("asks only for the chosen business unit", async () => {
    const asked = serve({});
    await loadOrderBoard("unit-1");
    expect(asked.every((q) => q.business_unit === "unit-1")).toBe(true);
  });

  it("reports a failed load instead of an empty board", async () => {
    vi.spyOn(apiClient, "GET").mockResolvedValue({ error: {} } as never);
    expect(await loadOrderBoard("all")).toBeUndefined();
  });
});
