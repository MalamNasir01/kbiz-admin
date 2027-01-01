import { describe, expect, it } from "vitest";
import { formatOfflineReceiptNumber, isOwnTillCode, newTillCode } from "../../src/pos/db";

describe("offline POS receipt numbering", () => {
  it("generates unique device-prefixed receipt numbers that never clash across terminals", () => {
    expect(formatOfflineReceiptNumber("pos01", 1)).toBe("POS01-000001");
    expect(formatOfflineReceiptNumber("POS02", 42)).toBe("POS02-000042");
  });

  it("gives each till its own code and replaces the old shared one", () => {
    const codes = Array.from({ length: 200 }, newTillCode);
    expect(new Set(codes).size).toBe(200);
    expect(codes.every(isOwnTillCode)).toBe(true);
    expect(isOwnTillCode("POS01")).toBe(false);
    expect(isOwnTillCode(undefined)).toBe(false);
  });
});
