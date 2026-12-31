import { describe, expect, it } from "vitest";
import { readCookie } from "../../src/api/client";

describe("readCookie", () => {
  it("reads the CSRF cookie value cleanly", () => {
    document.cookie = "kbiz_csrftoken=test-token-123";
    expect(readCookie("kbiz_csrftoken")).toBe("test-token-123");
    expect(readCookie("missing_cookie")).toBe("");
  });
});
