import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { supabaseGateway, AuthConnectionError } from "@/features/auth/gateway";
function setup() {
  const user = { id: "synthetic-user" } as User;
  const auth = {
    getSession: vi.fn(async () => ({
      data: { session: { user } },
      error: null,
    })),
    getUser: vi.fn(async () => ({ data: { user }, error: null })),
    signInWithOAuth: vi.fn(async () => ({ error: null })),
    exchangeCodeForSession: vi.fn(async () => ({ error: null })),
    signOut: vi.fn(async () => ({ error: null })),
    onAuthStateChange: vi.fn(),
  };
  const rpc = vi.fn(async () => ({ data: true, error: null }));
  const maybeSingle = vi.fn(async () => ({
    data: { id: user.id },
    error: null,
  }));
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const gateway = supabaseGateway(
    { auth, rpc, from } as unknown as SupabaseClient,
    "http://127.0.0.1:5173",
  );
  return { auth, rpc, from, select, eq, maybeSingle, gateway };
}
describe("official-client auth boundary with mocked transport", () => {
  it("distinguishes a temporary Auth outage from definitive authentication rejection", async () => {
    const f = setup();
    f.auth.getUser.mockResolvedValue({
      data: { user: null as unknown as User },
      error: { message: "unavailable", status: 503 } as never,
    });
    await expect(f.gateway.getUser()).rejects.toBeInstanceOf(
      AuthConnectionError,
    );
    f.auth.getUser.mockResolvedValue({
      data: { user: null as unknown as User },
      error: { message: "invalid", status: 401 } as never,
    });
    await expect(f.gateway.getUser()).rejects.not.toBeInstanceOf(
      AuthConnectionError,
    );
  });
  it("requests Google identity scopes and a fixed callback only", async () => {
    const f = setup();
    await f.gateway.beginSignIn();
    expect(f.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "http://127.0.0.1:5173/auth/callback",
        scopes: "openid email profile",
        queryParams: { hd: "adnu.edu.ph", prompt: "select_account" },
      },
    });
  });
  it("verifies restored sessions through Auth", async () => {
    const f = setup();
    await f.gateway.getUser();
    expect(f.auth.getUser).toHaveBeenCalledOnce();
  });
  it("does not treat an unverified cached session as signed in", async () => {
    const f = setup();
    f.auth.getUser.mockResolvedValue({
      data: { user: null as unknown as User },
      error: { message: "expired" } as never,
    });
    await expect(f.gateway.getUser()).rejects.toThrow("session expired");
  });
  it("requires backend eligibility before reading the own profile", async () => {
    const f = setup();
    f.rpc.mockResolvedValue({ data: false, error: null });
    expect(await f.gateway.eligibleProfile("synthetic-user")).toBe(false);
    expect(f.from).not.toHaveBeenCalled();
  });
  it("reads only minimal own profile fields", async () => {
    const f = setup();
    expect(await f.gateway.eligibleProfile("synthetic-user")).toBe(true);
    expect(f.select).toHaveBeenCalledWith("id");
    expect(f.eq).toHaveBeenCalledWith("id", "synthetic-user");
  });
  it("fails closed when eligibility RPC fails", async () => {
    const f = setup();
    f.rpc.mockResolvedValue({
      data: false,
      error: { message: "unavailable" } as never,
    });
    await expect(f.gateway.eligibleProfile("synthetic-user")).rejects.toThrow(
      "could not be checked",
    );
  });
  it("fails closed when profile is absent", async () => {
    const f = setup();
    f.maybeSingle.mockResolvedValue({
      data: null as unknown as { id: string },
      error: null,
    });
    await expect(f.gateway.eligibleProfile("synthetic-user")).rejects.toThrow(
      "profile is not ready",
    );
  });
  it("signs out the current device session explicitly", async () => {
    const f = setup();
    await f.gateway.signOut();
    expect(f.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
  it("propagates safe signout failure for a locked UI", async () => {
    const f = setup();
    f.auth.signOut.mockResolvedValue({
      error: { message: "private diagnostic" } as never,
    });
    await expect(f.gateway.signOut()).rejects.toThrow(
      "Private views are locked",
    );
  });
});
