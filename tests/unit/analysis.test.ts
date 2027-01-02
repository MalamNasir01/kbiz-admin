import { describe, expect, it } from "vitest";
import { actionWords, describeChange } from "../../src/lib/activityWords";
import { busyHours, niceTicks, shortNaira, slices } from "../../src/lib/chart";
import { moveDay, periodQuery, periodWords, shopToday, startPeriod } from "../../src/lib/period";

describe("dates", () => {
  it("follows the shop's day, not the computer's", () => {
    expect(shopToday(new Date("2027-01-01T23:30:00Z"))).toBe("2027-01-02");
  });
  it("moves across months and leap days", () => {
    expect(moveDay("2027-01-01", -1)).toBe("2026-12-31");
    expect(moveDay("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("asks the server for exactly the days chosen", () => {
    expect(periodQuery(startPeriod("month"))).toEqual({ range: "month" });
    expect(periodQuery({ kind: "day", from: "2026-11-03", to: "2026-11-09" })).toEqual({
      range: "custom",
      from: "2026-11-03",
      to: "2026-11-03",
    });
    expect(periodQuery(startPeriod("dates", "2027-01-02"))).toEqual({
      range: "custom",
      from: "2026-12-27",
      to: "2027-01-02",
    });
    expect(periodWords({ kind: "day", from: "2026-11-03", to: "" })).toMatch(/Tue.*3 Nov.*2026/);
  });
});

describe("charts", () => {
  it("has round steps that cover every amount, and zero", () => {
    expect(niceTicks(0, 103_000)).toEqual([0, 50_000, 100_000, 150_000]);
    const both = niceTicks(-30, 70);
    expect(both[0]).toBeLessThanOrEqual(-30);
    expect(both[both.length - 1]).toBeGreaterThanOrEqual(70);
    expect(both).toContain(0);
    expect(niceTicks(0, 0)).toEqual([0]);
  });
  it("shortens naira", () => {
    expect(shortNaira(5_850_000)).toBe("₦58.5K");
    expect(shortNaira(-5_000_000)).toBe("-₦50K");
  });
  it("cuts a whole pie", () => {
    expect(slices([1, 1, 2]).map((s) => s.end)).toEqual([0.25, 0.5, 1]);
  });
  it("never hides an hour with a sale", () => {
    const day = Array.from({ length: 24 }, (_, h) => ({
      start: String(h),
      orders_count: h === 2 || h === 21 ? 1 : 0,
      sales_kobo: 0,
    }));
    const shown = busyHours(day).map((p) => p.start);
    expect([shown[0], shown[shown.length - 1]]).toEqual(["2", "21"]);
    expect(busyHours(day.map((p) => ({ ...p, orders_count: 0 })))).toHaveLength(11);
  });
});

describe("audit log words", () => {
  it("shows what a value was and what it is now", () => {
    expect(
      describeChange(
        { retail_price_kobo: 800_000, sku: "RED", image_url: "x" },
        { retail_price_kobo: 900_000, sku: "RED", image_url: "y", is_active: true },
      ),
    ).toEqual(["Retail price: ₦8,000.00 → ₦9,000.00", "Is active: yes"]);
    expect(describeChange(null, { max_discount_bps: 500 })).toEqual(["Max discount: 5%"]);
    expect(describeChange(null, null)).toEqual([]);
  });
  it("names the action plainly", () => {
    expect(actionWords("pos.shift_closed")).toBe("Shift closed");
    expect(actionWords("variant.price_updated")).toBe("Size price updated");
  });
});
