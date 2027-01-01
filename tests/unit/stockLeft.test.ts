import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stockLeft, type PosCatalogItem, type PosPendingSale } from "../../src/pos/db";

const item = { id: "v1", available_qty: 10 } as PosCatalogItem;
const sale = (qty: number, synced: boolean) =>
  ({ synced, items: [{ variant_id: "v1", qty }, { variant_id: "v2", qty: 5 }] }) as PosPendingSale;

describe("stockLeft", () => {
  it("takes off only sales that have not synced yet", () => {
    expect(stockLeft(item, [sale(3, false), sale(4, true)])).toBe(7);
  });

  it("says nothing when an older cached catalog has no count", () => {
    expect(stockLeft({ id: "v1" } as PosCatalogItem, [])).toBeNull();
  });
});

describe("offline pictures", () => {
  it("caches every product picture, and only files that exist", () => {
    const sw = readFileSync("public/sw.js", "utf8");
    const cached = [...sw.matchAll(/"(\/images\/[^"]+)"/g)].map((m) => m[1]);
    expect(cached.filter((url) => !existsSync(`public${url}`))).toEqual([]);
    const pictures = readdirSync("public/images/products").map((f) => `/images/products/${f}`);
    expect(pictures.filter((url) => !cached.includes(url))).toEqual([]);
  });
});
