import { describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthController } from "@/features/auth/controller";
import type { AuthGateway } from "@/features/auth/gateway";
import { AuthConnectionError } from "@/features/auth/gateway";
import {
  hasUniversityEmail,
  isInAppBrowser,
  oauthCallbackMessage,
  safeReturnPath,
} from "@/features/auth/policy";
import { readConfig } from "@/lib/config";
import {
  captureInviteIntent,
  readInviteIntent,
} from "@/features/classes/invite-intent";

export function fixture() {
  const user = {
    id: "synthetic-user-a",
    email: "synthetic@adnu.edu.ph",
    app_metadata: { provider: "google" },
    is_anonymous: false,
  } as User;
  let change = () => {};
  const gateway: AuthGateway = {
    onChange: vi.fn((callback) => {
      change = callback;
      return vi.fn();
    }),
    getUser: vi.fn(async () => user),
    eligibleProfile: vi.fn(async () => true),
    beginSignIn: vi.fn(async () => {}),
    exchangeCode: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
  };
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    user,
    gateway,
    cache,
    controller: new AuthController(gateway, cache),
    event: () => change(),
  };
}
describe("sign-in recovery", () => {
  it.each(["[FBAN/MessengerForiOS;FBAV/456]", "[FB_IAB/MESSENGER;FBAV/1]", "Instagram 340.0", "Android 14; Pixel 7; wv)", "Line/14.0"])(
    "detects embedded browser %s", (ua) => expect(isInAppBrowser(ua)).toBe(true),
  );
  it.each(["iPhone AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1", "Android 14; Pixel 7) Chrome/132 Mobile Safari/537.36", "CriOS/132 Mobile Safari/604.1"])(
    "leaves standalone browser %s alone", (ua) => expect(isInAppBrowser(ua)).toBe(false),
  );
  it.each(["exchangeCode", "getUser", "eligibleProfile", "beginSignIn"] as const)(
    "expires stalled %s and ignores late results after retry", async (method) => {
      vi.useFakeTimers();
      const f = fixture();
      try {
        let finish!: () => void;
        const stalled = new Promise<void>((resolve) => { finish = resolve; });
        const original = f.gateway[method];
        if (method === "getUser") vi.mocked(f.gateway.getUser).mockReturnValueOnce(stalled.then(() => f.user));
        if (method === "eligibleProfile") vi.mocked(f.gateway.eligibleProfile).mockReturnValueOnce(stalled.then(() => true));
        if (method === "exchangeCode") vi.mocked(f.gateway.exchangeCode).mockReturnValueOnce(stalled);
        if (method === "beginSignIn") vi.mocked(f.gateway.beginSignIn).mockReturnValueOnce(
          stalled.then(() => { throw new Error("late failure"); }),
        );
        const attempt = method === "beginSignIn"
          ? f.controller.signIn()
          : f.controller.start(new URL("https://example.test/auth/callback?code=test"), vi.fn());
        await vi.advanceTimersByTimeAsync(29_999);
        expect(original).toHaveBeenCalledOnce();
        expect(f.controller.getSnapshot().status).toBe("loading");
        await vi.advanceTimersByTimeAsync(1);
        expect(f.controller.getSnapshot()).toMatchObject({ status: "error", timedOut: true });
        f.event();
        expect(f.controller.getSnapshot().status).toBe("error");
        await f.controller.signIn();
        finish();
        await attempt;
        expect(f.controller.getSnapshot().status).toBe("loading");
      } finally {
        f.controller.dispose();
        vi.useRealTimers();
      }
    },
  );
});
describe("exact domain and navigation", () => {
  it.each([
    "s@gmail.com",
    "s@adnu.edu.ph.attacker.test",
    "s@sub.adnu.edu.ph",
    "s@adnu-edu.ph",
    "s@@adnu.edu.ph",
    " s@adnu.edu.ph",
    "s@adnu.edu.ph ",
    "s@аdnu.edu.ph",
  ])("rejects %s", (email) => expect(hasUniversityEmail(email)).toBe(false));
  it("accepts the exact domain case-insensitively", () =>
    expect(hasUniversityEmail("synthetic@ADNU.EDU.PH")).toBe(true));
  it.each([
    "//attacker.test",
    "https://attacker.test",
    "/access?token=secret",
    "/class/1",
    undefined,
  ])("bounds return paths", (value) =>
    expect(safeReturnPath(value)).toBe("/access"),
  );
  it("does not reflect provider error descriptions", () =>
    expect(
      oauthCallbackMessage(
        new URLSearchParams("error=access_denied&error_description=PRIVATE"),
      ),
    ).not.toContain("PRIVATE"));
});
describe("public configuration", () => {
  const env = {
    VITE_SUPABASE_URL: "https://synthetic-project.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_aaaaaaaaaaaaaaaaaaaaaaaa",
    VITE_APP_ORIGIN: "http://127.0.0.1:5173",
  };
  it("accepts public configuration for the exact current origin", () =>
    expect(readConfig(env, env.VITE_APP_ORIGIN).ok).toBe(true));
  it.each([
    {},
    { ...env, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_do_not_use" },
    { ...env, VITE_SUPABASE_URL: "https://attacker.test" },
    { ...env, VITE_APP_ORIGIN: "http://127.0.0.1:5173/" },
    { ...env, VITE_SUPABASE_URL: "https://your-project.supabase.co" },
  ])("rejects missing, privileged or placeholder configuration", (config) =>
    expect(readConfig(config, env.VITE_APP_ORIGIN).ok).toBe(false),
  );
  it("rejects an origin mismatch", () =>
    expect(readConfig(env, "http://localhost:5173").ok).toBe(false));
});
describe("session boundary", () => {
  it("keeps the mounted same-account workspace and cache during token revalidation, then fails closed on denial", async () => {
    const f = fixture();
    await f.controller.start(new URL("http://localhost/"), vi.fn());
    f.cache.setQueryData(["private"], { draft: "confirmed" });
    const statuses: string[] = [];
    const stop = f.controller.subscribe(() =>
      statuses.push(f.controller.getSnapshot().status),
    );
    await f.controller.refresh(f.user.id);
    expect(statuses).not.toContain("loading");
    expect(f.cache.getQueryData(["private"])).toEqual({ draft: "confirmed" });
    vi.mocked(f.gateway.eligibleProfile).mockResolvedValue(false);
    await f.controller.refresh(f.user.id);
    expect(f.controller.getSnapshot().status).toBe("error");
    expect(f.cache.getQueryCache().getAll()).toHaveLength(0);
    stop();
  });
  it("retains but locks same-account state on a failed background recheck, and recovers without discarding cache", async () => {
    const f = fixture();
    await f.controller.start(new URL("http://localhost/"), vi.fn());
    f.cache.setQueryData(["private"], {
      draft: "synthetic unsaved in open page",
    });
    vi.mocked(f.gateway.getUser).mockRejectedValueOnce(
      new AuthConnectionError("Connection lost"),
    );
    await f.controller.refresh(f.user.id);
    expect(f.controller.getSnapshot()).toMatchObject({
      status: "pending-access",
      userId: f.user.id,
      email: f.user.email,
      verificationError: expect.stringContaining("draft remains"),
    });
    expect(f.cache.getQueryData(["private"])).toBeDefined();
    await f.controller.refresh(f.user.id);
    expect(f.controller.getSnapshot()).toEqual({
      status: "pending-access",
      userId: f.user.id,
      email: f.user.email,
    });
    vi.mocked(f.gateway.getUser).mockRejectedValueOnce(
      new Error("Session rejected"),
    );
    await f.controller.refresh(f.user.id);
    expect(f.controller.getSnapshot().status).toBe("error");
    expect(f.cache.getQueryData(["private"])).toBeUndefined();
  });
  it("restores verified eligibility to pending access only", async () => {
    const f = fixture();
    await f.controller.start(new URL("http://localhost/"), vi.fn());
    expect(f.controller.getSnapshot()).toEqual({
      status: "pending-access",
      userId: f.user.id,
      email: f.user.email,
    });
  });
  it("does not grant access when backend eligibility fails", async () => {
    const f = fixture();
    vi.mocked(f.gateway.eligibleProfile).mockResolvedValue(false);
    await f.controller.refresh();
    expect(f.controller.getSnapshot().status).toBe("error");
  });
  it.each(["email", "github"])(
    "rejects non-Google provider %s before profile access",
    async (provider) => {
      const f = fixture();
      f.user.app_metadata.provider = provider;
      await f.controller.refresh();
      expect(f.controller.getSnapshot().status).toBe("error");
      expect(f.gateway.eligibleProfile).not.toHaveBeenCalled();
    },
  );
  it("rejects wrong-domain sessions", async () => {
    const f = fixture();
    f.user.email = "synthetic@other.invalid";
    await f.controller.refresh();
    expect(f.controller.getSnapshot().status).toBe("error");
  });
  it("fails closed when session validation fails", async () => {
    const f = fixture();
    vi.mocked(f.gateway.getUser).mockRejectedValue(
      new Error("Session expired."),
    );
    await f.controller.refresh();
    expect(f.controller.getSnapshot()).toEqual({
      status: "error",
      message: "Session expired.",
    });
  });
  it("clears queries and mutations on logout and never restores a delayed user", async () => {
    const f = fixture();
    captureInviteIntent(
      new URL(`http://localhost/#join=${"a".repeat(64)}`),
      vi.fn(),
    );
    let release!: (u: User) => void;
    vi.mocked(f.gateway.getUser).mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    f.cache.setQueryData(["private"], "synthetic private value");
    f.cache.getMutationCache().build(f.cache, { mutationKey: ["private"] });
    const pending = f.controller.refresh();
    await f.controller.signOut();
    release(f.user);
    await pending;
    expect(f.cache.getQueryCache().getAll()).toHaveLength(0);
    expect(f.cache.getMutationCache().getAll()).toHaveLength(0);
    expect(f.controller.getSnapshot().status).toBe("signed-out");
    expect(readInviteIntent()).toBeNull();
  });
  it("clears private state before account-change verification finishes", async () => {
    const f = fixture();
    await f.controller.start(new URL("http://localhost/"), vi.fn());
    f.cache.setQueryData(["user-a"], "private");
    captureInviteIntent(
      new URL(`http://localhost/#join=${"a".repeat(64)}`),
      vi.fn(),
    );
    vi.mocked(f.gateway.getUser).mockImplementation(async () => ({
      ...f.user,
      id: "synthetic-user-b",
    }));
    f.event();
    expect(f.cache.getQueryCache().getAll()).toHaveLength(0);
    await vi.waitFor(() =>
      expect(f.controller.getSnapshot()).toEqual({
        status: "pending-access",
        userId: "synthetic-user-b",
        email: f.user.email,
      }),
    );
    expect(readInviteIntent()).toBeNull();
  });
  it("locks private state on failed sign-out and allows retry", async () => {
    const f = fixture();
    await f.controller.refresh();
    f.cache.setQueryData(["private"], "value");
    vi.mocked(f.gateway.signOut).mockRejectedValueOnce(
      new Error("Sign-out failed"),
    );
    await f.controller.signOut();
    expect(f.controller.getSnapshot().status).toBe("error");
    expect(f.cache.getQueryCache().getAll()).toHaveLength(0);
    f.event();
    expect(f.controller.getSnapshot().status).toBe("error");
    await f.controller.signOut();
    expect(f.controller.getSnapshot().status).toBe("signed-out");
  });
  it("shows sign-in startup failure", async () => {
    const f = fixture();
    vi.mocked(f.gateway.beginSignIn).mockRejectedValue(
      new Error("Cannot start sign-in."),
    );
    await f.controller.signIn();
    expect(f.controller.getSnapshot().status).toBe("error");
  });
  it("scrubs and exchanges a callback code exactly once", async () => {
    const f = fixture();
    const scrub = vi.fn();
    const url = new URL(
      "http://localhost/auth/callback?code=SYNTHETIC&next=https://attacker.test",
    );
    await Promise.all([
      f.controller.start(url, scrub),
      f.controller.start(url, scrub),
    ]);
    expect(scrub).toHaveBeenCalledOnce();
    expect(f.gateway.exchangeCode).toHaveBeenCalledExactlyOnceWith("SYNTHETIC");
    expect(f.controller.getSnapshot().status).toBe("pending-access");
  });
  it("restores the verified session after refreshing a clean callback URL", async () => {
    const f = fixture();
    let browserUrl = new URL("http://localhost/auth/callback?code=SYNTHETIC");
    await f.controller.start(browserUrl, () => {
      browserUrl = new URL("http://localhost/auth/callback");
    });
    expect(f.controller.getSnapshot().status).toBe("pending-access");
    f.controller.dispose();

    const reopened = new AuthController(f.gateway, new QueryClient());
    await reopened.start(browserUrl, vi.fn());

    expect(reopened.getSnapshot()).toEqual({
      status: "pending-access",
      userId: f.user.id,
      email: f.user.email,
    });
    expect(f.gateway.exchangeCode).toHaveBeenCalledExactlyOnceWith("SYNTHETIC");
  });
  it("shows normal sign-in when the clean callback has no saved session", async () => {
    const f = fixture();
    vi.mocked(f.gateway.getUser).mockResolvedValue(null);
    await f.controller.start(
      new URL("http://localhost/auth/callback"),
      vi.fn(),
    );
    expect(f.controller.getSnapshot()).toEqual({
      status: "signed-out",
    });
    expect(f.gateway.exchangeCode).not.toHaveBeenCalled();
  });
  it("stays signed out after callback sign-in, logout and refresh", async () => {
    const f = fixture();
    await f.controller.start(
      new URL("http://localhost/auth/callback?code=SYNTHETIC"),
      vi.fn(),
    );
    expect(f.controller.getSnapshot().status).toBe("pending-access");
    await f.controller.signOut();
    vi.mocked(f.gateway.getUser).mockResolvedValue(null);
    f.controller.dispose();
    const refreshed = new AuthController(f.gateway, new QueryClient());
    await refreshed.start(new URL("http://localhost/auth/callback"), vi.fn());
    expect(refreshed.getSnapshot()).toEqual({ status: "signed-out" });
    expect(f.gateway.exchangeCode).toHaveBeenCalledOnce();
    refreshed.dispose();
  });
  it("rechecks backend eligibility when reopening a clean callback", async () => {
    const f = fixture();
    vi.mocked(f.gateway.eligibleProfile).mockResolvedValue(false);
    await f.controller.start(
      new URL("http://localhost/auth/callback"),
      vi.fn(),
    );
    expect(f.gateway.eligibleProfile).toHaveBeenCalledWith(f.user.id);
    expect(f.controller.getSnapshot().status).toBe("error");
    expect(f.gateway.exchangeCode).not.toHaveBeenCalled();
  });
  it("preserves session-validation errors on a clean callback", async () => {
    const f = fixture();
    vi.mocked(f.gateway.getUser).mockRejectedValue(
      new Error("Session expired."),
    );
    await f.controller.start(
      new URL("http://localhost/auth/callback"),
      vi.fn(),
    );
    expect(f.controller.getSnapshot()).toEqual({
      status: "error",
      message: "Session expired.",
    });
  });
  it.each(["?error=access_denied", "#error=server_error"])(
    "fails safely on callback %s",
    async (suffix) => {
      const f = fixture();
      const scrub = vi.fn();
      await f.controller.start(
        new URL("http://localhost/auth/callback" + suffix),
        scrub,
      );
      expect(scrub).toHaveBeenCalledOnce();
      expect(f.gateway.exchangeCode).not.toHaveBeenCalled();
      expect(f.controller.getSnapshot().status).toBe("error");
    },
  );
  it.each(["?error=access_denied", "#error=access_denied"])(
    "clears private state and allows retry after cancellation %s",
    async (suffix) => {
      const f = fixture();
      f.cache.setQueryData(["private"], "synthetic private value");
      f.cache.getMutationCache().build(f.cache, { mutationKey: ["private"] });
      const scrub = vi.fn();
      await f.controller.start(
        new URL("http://localhost/auth/callback" + suffix),
        scrub,
      );
      expect(f.controller.getSnapshot()).toEqual({
        status: "error",
        message:
          "Google sign-in was cancelled or denied. Try again in your normal browser.",
      });
      expect(scrub).toHaveBeenCalledOnce();
      expect(f.gateway.exchangeCode).not.toHaveBeenCalled();
      expect(f.gateway.getUser).not.toHaveBeenCalled();
      expect(f.gateway.eligibleProfile).not.toHaveBeenCalled();
      expect(f.cache.getQueryCache().getAll()).toHaveLength(0);
      expect(f.cache.getMutationCache().getAll()).toHaveLength(0);
      await f.controller.signIn();
      expect(f.gateway.beginSignIn).toHaveBeenCalledOnce();
      expect(f.controller.getSnapshot().status).toBe("loading");
      f.controller.dispose();
    },
  );
  it("scrubs callbacks even without configuration", async () => {
    const controller = new AuthController(null, new QueryClient());
    const scrub = vi.fn();
    await controller.start(
      new URL("http://localhost/auth/callback?code=SYNTHETIC"),
      scrub,
    );
    expect(scrub).toHaveBeenCalledOnce();
    expect(controller.getSnapshot().status).toBe("unconfigured");
  });
  it("shows failed code exchange without restoring another session", async () => {
    const f = fixture();
    vi.mocked(f.gateway.exchangeCode).mockRejectedValue(
      new Error("Code expired."),
    );
    await f.controller.start(
      new URL("http://localhost/auth/callback?code=SYNTHETIC"),
      vi.fn(),
    );
    expect(f.controller.getSnapshot().status).toBe("error");
    expect(f.gateway.getUser).not.toHaveBeenCalled();
  });
});
