import { afterEach, describe, expect, it, vi } from "vitest";
import { photoError, shrinkPhoto } from "../../src/lib/photo";

afterEach(() => vi.unstubAllGlobals());

describe("shrinkPhoto", () => {
  it("sends the file untouched when the browser cannot read it", async () => {
    vi.stubGlobal("createImageBitmap", () => Promise.reject(new Error("unsupported")));
    const file = new File(["x"], "a.heic");
    expect(await shrinkPhoto(file)).toBe(file);
  });
});

describe("photoError", () => {
  it("shows the server's reason, or a plain fallback", () => {
    expect(photoError({ photo: ["Use a JPEG, PNG or WebP photo."] })).toBe(
      "Use a JPEG, PNG or WebP photo.",
    );
    expect(photoError({ detail: "x" })).toContain("could not be saved");
    expect(photoError(undefined)).toContain("could not be saved");
  });
});
