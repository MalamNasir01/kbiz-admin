import { describe, expect, it } from "vitest";
import { addOne, firstUnit, likelyCash, setQty } from "../../src/pos/cart";
import type { PosCatalogItem } from "../../src/pos/db";

const tin: PosCatalogItem = {
  id: "a",
  business_unit: "u",
  sku: "RED-4L",
  barcode: null,
  product_name: "Red Gloss",
  size_label: "4L",
  uom_code: "tin",
  retail_price_kobo: 800_000,
  wholesale_price_kobo: 700_000,
  min_wholesale_qty: 3,
};

describe("the sale on the POS", () => {
  it("adds one for each tap and moves to the bulk price at the right number", () => {
    let cart = addOne(addOne([], tin), tin);
    expect(cart).toHaveLength(1);
    expect(cart[0].line_total_kobo).toBe(1_600_000);
    cart = addOne(cart, tin);
    expect(cart[0].line_total_kobo).toBe(2_100_000);
    expect(setQty(cart, tin, 1)[0].line_total_kobo).toBe(800_000);
  });

  it("sells tins whole, loose goods in parts, and removes a line at zero", () => {
    expect(setQty([], tin, 2.7)[0].qty).toBe(2);
    expect(setQty([], { ...tin, uom_code: "kg" }, 2.7)[0].qty).toBe(2.7);
    expect(setQty(addOne([], tin), tin, 0)).toEqual([]);
    expect(setQty(addOne([], tin), tin, Number.NaN)).toEqual([]);
  });

  it("suggests the exact amount, then notes that cover it", () => {
    expect(likelyCash(850_000)).toEqual([850_000, 900_000, 1_000_000, 2_000_000]);
    expect(likelyCash(500_000)[0]).toBe(500_000);
  });

  it("opens on paint, unless a shift is open elsewhere", () => {
    const unit = (id: string, name: string) => ({ id, name, receipt_prefix: "X", max_discount_bps: 0 });
    const units = [unit("1", "Crop Farm"), unit("2", "Paint Shop")];
    expect(firstUnit(units, {})).toBe("2");
    expect(firstUnit(units, { "1": "shift" })).toBe("1");
  });
});
