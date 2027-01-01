import { describe, expect, it } from "vitest";
import { profitSteps, readableTable } from "../../src/lib/reportWords";
import {
  categoryPath,
  categoryTree,
  errorText,
  filledIn,
  pickUnit,
  type BusinessUnit,
  type Category,
} from "../../src/lib/shop";

const unit = (id: string, slug: string, is_active = true) => ({ id, slug, is_active }) as BusinessUnit;
const cat = (id: string, name: string, parent: string | null = null) =>
  ({ id, name, parent }) as Category;

describe("shop helpers", () => {
  it("opens on paint, or on the business chosen earlier", () => {
    const units = [unit("1", "poultry"), unit("2", "paint-shop"), unit("3", "old", false)];
    expect(pickUnit(units, null)).toBe("2");
    expect(pickUnit(units, "1")).toBe("1");
    expect(pickUnit(units, "3")).toBe("2");
    expect(pickUnit([], null)).toBe("all");
  });

  it("puts sub-categories under their main category", () => {
    const list = [cat("g", "Gloss", "i"), cat("o", "Outside"), cat("i", "Inside")];
    expect(categoryTree(list).map((t) => [t.main.name, t.subs.length])).toEqual([
      ["Inside", 1],
      ["Outside", 0],
    ]);
    expect(categoryPath("g", list)).toBe("Inside › Gloss");
  });

  it("never shows placeholders, and finds the sentence inside a server error", () => {
    expect(filledIn("[PLACEHOLDER: SHOP PHONE]")).toBe("");
    expect(filledIn(" 12 Main Road ")).toBe("12 Main Road");
    expect(errorText({ sizes: [{ price: ["Too low."] }] }, "x")).toBe("Too low.");
    expect(errorText(undefined, "x")).toBe("x");
  });

  it("writes report tables in plain words and naira", () => {
    const table = readableTable(["business_unit", "product", "on_hand", "wac_kobo"], [["P", "Red", "5.000", 100]]);
    expect(table.headings.map((h) => h.label)).toEqual(["Name", "In the shop", "Cost each"]);
    expect(table.rows).toEqual([["Red", "5", "₦1.00"]]);
  });

  it("adds up from sales to profit", () => {
    const steps = profitSteps({
      revenue_kobo: 900,
      refunds_kobo: 100,
      cogs_kobo: 400,
      expenses_kobo: 50,
      inventory_losses_kobo: 20,
      net_profit_kobo: 430,
    } as Parameters<typeof profitSteps>[0]);
    const before = steps.slice(0, -1).reduce((sum, [, kobo]) => sum + kobo, 0);
    expect(before).toBe(steps.at(-1)?.[1]);
  });
});
