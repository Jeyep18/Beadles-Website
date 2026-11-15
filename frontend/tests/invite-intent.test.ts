import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  captureInviteIntent,
  clearInviteIntent,
  readInviteIntent,
} from "@/features/classes/invite-intent";

beforeEach(() => {
  sessionStorage.clear();
  vi.useRealTimers();
});
describe("short-lived private join intent", () => {
  const token = "a".repeat(64);
  it("scrubs a fragment before storing and preserves intent across OAuth return", () => {
    const scrub = vi.fn(() => expect(readInviteIntent()).toBeNull());
    captureInviteIntent(
      new URL(`https://synthetic.invalid/#join=${token}`),
      scrub,
    );
    expect(scrub).toHaveBeenCalledOnce();
    expect(readInviteIntent()).toBe(token);
    captureInviteIntent(
      new URL("https://synthetic.invalid/auth/callback?code=SYNTHETIC"),
      vi.fn(),
    );
    expect(readInviteIntent()).toBe(token);
  });
  it("expires after 30 minutes and can be explicitly cleared", () => {
    vi.useFakeTimers();
    captureInviteIntent(
      new URL(`https://synthetic.invalid/#join=${token}`),
      vi.fn(),
    );
    vi.advanceTimersByTime(30 * 60 * 1000);
    expect(readInviteIntent()).toBeNull();
    captureInviteIntent(
      new URL(`https://synthetic.invalid/#join=${token}`),
      vi.fn(),
    );
    clearInviteIntent();
    expect(readInviteIntent()).toBeNull();
    vi.useRealTimers();
  });
  it("scrubs invalid fragments without storing them or accepting query tokens", () => {
    const scrub = vi.fn();
    captureInviteIntent(
      new URL("https://synthetic.invalid/#join=INVALID"),
      scrub,
    );
    expect(scrub).toHaveBeenCalledOnce();
    expect(readInviteIntent()).toBeNull();
    captureInviteIntent(
      new URL(`https://synthetic.invalid/?join=${token}`),
      vi.fn(),
    );
    expect(readInviteIntent()).toBeNull();
  });
  it("fails safely when session storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("Unavailable");
    });
    expect(() =>
      captureInviteIntent(
        new URL(`https://synthetic.invalid/#join=${token}`),
        vi.fn(),
      ),
    ).not.toThrow();
    expect(readInviteIntent()).toBeNull();
  });
});
