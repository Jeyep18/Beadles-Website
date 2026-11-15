import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createInviteToken, reviewRoster } from "@/features/classes/policy";
import { createClassesGateway } from "@/features/classes/gateway";

describe("synthetic roster review", () => {
  it("preserves duplicate surnames, accents and separate identical names", () => {
    const result = reviewRoster(
      " Amihan Cruz\r\nTomas Cruz\nPeña, Lira\nÑolasco, Mira\nAmihan Cruz\n",
    );
    expect(result.names).toEqual([
      "Amihan Cruz",
      "Tomas Cruz",
      "Peña, Lira",
      "Ñolasco, Mira",
      "Amihan Cruz",
    ]);
    expect(result.duplicates).toEqual(["Amihan Cruz"]);
    expect(result.error).toBeNull();
  });
  it("bounds empty, oversized and control-character input", () => {
    expect(reviewRoster(" \n ").error).toBeTruthy();
    expect(
      reviewRoster(
        Array.from({ length: 101 }, () => "Synthetic person").join("\n"),
      ).error,
    ).toBeTruthy();
    expect(reviewRoster("a".repeat(121)).error).toBeTruthy();
    expect(reviewRoster("Synthetic\tPerson").error).toBeTruthy();
  });
  it("generates 256-bit lowercase hex invitation secrets", () => {
    const one = createInviteToken();
    expect(one).toMatch(/^[a-f0-9]{64}$/);
    expect(createInviteToken()).not.toBe(one);
  });
});

describe("classes gateway with mocked transport, not database permission proof", () => {
  it("uses the fixed command contract and an explicit operation ID", async () => {
    const rpc = vi.fn(async () => ({
      data: { id: "synthetic-result" },
      error: null,
    }));
    const gateway = createClassesGateway({ rpc } as unknown as SupabaseClient);
    expect(
      await gateway.command(
        "request_join",
        { token: "synthetic-secret", roster_name: "Synthetic Name" },
        "synthetic-operation",
      ),
    ).toEqual({ id: "synthetic-result" });
    expect(rpc).toHaveBeenCalledWith("m2_command", {
      p_action: "request_join",
      p_input: {
        token: "synthetic-secret",
        roster_name: "Synthetic Name",
        operation_id: "synthetic-operation",
      },
    });
  });
  it("maps only a known invitation error to safe expiry/revocation guidance", async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: {
        message: "Invitation unavailable. Ask the main beadle for a new link.",
      },
    }));
    const gateway = createClassesGateway({ rpc } as unknown as SupabaseClient);
    await expect(
      gateway.command(
        "request_join",
        { token: "synthetic-secret" },
        "synthetic-operation",
      ),
    ).rejects.toThrow("This invitation is invalid, expired or revoked.");
  });
  it("never reflects transport diagnostics or tokens in errors", async () => {
    const rpc = vi.fn(async () => ({
      data: null,
      error: { message: "PRIVATE_TOKEN_AND_DIAGNOSTIC" },
    }));
    const gateway = createClassesGateway({ rpc } as unknown as SupabaseClient);
    await expect(
      gateway.command(
        "request_join",
        { token: "PRIVATE_TOKEN_AND_DIAGNOSTIC" },
        "synthetic-operation",
      ),
    ).rejects.toThrow("The action was not confirmed.");
  });
});
