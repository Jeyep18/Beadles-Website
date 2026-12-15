import { describe, expect, it } from "vitest";
import { isStaleChunkError } from "@/lib/stale-chunk";

describe("stale deploy chunk detection", () => {
  it("recognises Chrome, Safari and Firefox chunk load failures", () => {
    expect(isStaleChunkError(new TypeError("Failed to fetch dynamically imported module: /assets/x.js"))).toBe(true);
    expect(isStaleChunkError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isStaleChunkError(new TypeError("error loading dynamically imported module"))).toBe(true);
  });

  it("leaves ordinary errors to the generic recovery screen", () => {
    expect(isStaleChunkError(new Error("Network request failed"))).toBe(false);
    expect(isStaleChunkError(undefined)).toBe(false);
  });
});
