import { describe, expect, it } from "vitest";
import { formatNairaFromKobo, nairaToKobo } from "../../src/lib/money";

describe("admin kobo money utilities", () => {
  it("converts and formats NGN amounts without floating-point drift", () => {
    expect(nairaToKobo("6,000.50")).toBe(600050);
    expect(nairaToKobo("₦1250")).toBe(125000);
    expect(formatNairaFromKobo(600050)).toBe("₦6,000.50");
  });
});
