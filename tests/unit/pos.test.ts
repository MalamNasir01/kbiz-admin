import { describe, expect, it } from "vitest";
import { formatOfflineReceiptNumber } from "../../src/pos/db";

describe("offline POS receipt numbering", () => {
  it("generates unique device-prefixed receipt numbers that never clash across terminals", () => {
    expect(formatOfflineReceiptNumber("pos01", 1)).toBe("POS01-000001");
    expect(formatOfflineReceiptNumber("POS02", 42)).toBe("POS02-000042");
  });
});
