import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { supabaseGateway, AuthConnectionError } from "@/features/auth/gateway";
import {
  createClassesGateway,
  ClassCommandError,
} from "@/features/classes/gateway";
import {
  createAttendanceGateway,
  WRITE_BUDGET_MESSAGE,
  ERASED_RECEIPT_MESSAGE,
  AttendanceError,
} from "@/features/attendance/gateway";
function setup() {
  const user = { id: "synthetic-user" } as User;
  const auth = {
    getSession: vi.fn(async () => ({
      data: { session: { user } },
      error: null,
    })),
    getUser: vi.fn(async () => ({ data: { user }, error: null })),
    signInWithOAuth: vi.fn(async () => ({ data: { url: "https://synthetic.test/authorize" }, error: null })),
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
    expect(await f.gateway.beginSignIn()).toBe("https://synthetic.test/authorize");
    expect(f.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "http://127.0.0.1:5173/auth/callback",
        skipBrowserRedirect: true,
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

describe("V3 classes and attendance gateways with mocked transport", () => {
  it("loads patterns, summaries, contacts, and latest consentVersion", async () => {
    const tableRows: Record<string, unknown[]> = {
      pilot_beadles: [{ user_id: "u1", enabled: true }],
      classes: [
        {
          id: "c1",
          main_beadle_id: "u1",
          title: "Automata 1",
          code: "CSMC313",
          section: "ZC32Am",
          term: "First semester 2026-2027",
          semester: "first",
          school_year: "2026-2027",
          units: 3,
          timezone: "Asia/Manila",
          archived_at: null,
          revision: 1,
          roster_revision: 1,
        },
      ],
      enrollments: [
        {
          id: "e1",
          class_id: "c1",
          roster_name: "Cruz, Amihan",
          linked_user_id: null,
          eligible_from: "-infinity",
          eligible_until: null,
          removed_at: null,
        },
      ],
      join_requests: [],
      class_invites: [],
      class_schedule_patterns: [
        {
          id: "p1",
          class_id: "c1",
          weekdays: [1, 3],
          start_time: "09:00:00",
          end_time: "10:30:00",
          position: 0,
        },
      ],
      beadle_contacts: [
        {
          id: "bc1",
          kind: "messenger",
          value: "m.me/beadle1",
          visible: true,
          position: 0,
        },
      ],
      privacy_consents: [
        { notice_version: "2026-11-27", accepted_at: "2026-11-27T01:00:00Z" },
      ],
    };
    const rpc = vi.fn(async (name: string) => {
      if (name === "activate_pilot_permission") return { data: true, error: null };
      if (name === "class_summaries") {
        return {
          data: [
            {
              class_id: "c1",
              role: "manager",
              student_count: 1,
              pending_requests: 0,
              present: null,
              absent: null,
              late: null,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    const from = vi.fn((table: string) => {
      const response = Promise.resolve({
        data: tableRows[table] ?? [],
        error: null,
      });
      const chain = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        order: vi.fn(() => chain),
        limit: vi.fn(() => response),
        then: response.then.bind(response),
      };
      return chain;
    });

    const gateway = createClassesGateway({
      rpc,
      from,
    } as unknown as SupabaseClient);
    const data = await gateway.load("u1");
    expect(data.canCreate).toBe(true);
    expect(data.patterns).toEqual(tableRows.class_schedule_patterns);
    expect(data.contacts).toEqual(tableRows.beadle_contacts);
    expect(data.consentVersion).toBe("2026-11-27");
    expect(data.summaries).toEqual([
      {
        class_id: "c1",
        role: "manager",
        student_count: 1,
        pending_requests: 0,
        present: null,
        absent: null,
        late: null,
      },
    ]);
  });

  it("maps legacy and V3 class command errors without pilot phrasing", async () => {
    const rpc = vi.fn();
    const gateway = createClassesGateway({ rpc } as unknown as SupabaseClient);

    for (const [serverMsg, expected] of [
      [
        "Pilot write limit reached. Pause changes and contact the operator; use the existing attendance process.",
        "Write limit reached. Pause changes and contact the operator; use the existing attendance process.",
      ],
      [
        "Pilot invitation limit reached. Contact the operator; use the existing class channel.",
        "Invitation limit reached. Contact the operator; use the existing class channel.",
      ],
      [
        "Pilot roster limit is 100 entries.",
        "The roster limit is 100 enrollments per class.",
      ],
      [
        "Class limit reached.",
        "Class limit reached. Archive a finished class before creating another.",
      ],
      [WRITE_BUDGET_MESSAGE, WRITE_BUDGET_MESSAGE],
    ] as const) {
      rpc.mockResolvedValueOnce({ data: null, error: { message: serverMsg } });
      await expect(
        gateway.command("create_class", {}, "op-1"),
      ).rejects.toThrow(ClassCommandError);
      rpc.mockResolvedValueOnce({ data: null, error: { message: serverMsg } });
      await expect(
        gateway.command("create_class", {}, "op-1"),
      ).rejects.toThrow(expected);
    }
  });


  it("asks for a refresh when a class command's receipt was scrubbed by a privacy erasure", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { erased: true }, error: null });
    const gateway = createClassesGateway({ rpc } as unknown as SupabaseClient);
    await expect(gateway.command("add_roster", {}, "op-erased")).rejects.toThrow(
      "This change was replaced by a privacy erasure. Refresh to load the current class.",
    );
  });
  it("classifies attendance errors and strips pilot wording cleanly", async () => {
    const rpc = vi.fn();
    const gateway = createAttendanceGateway({
      rpc,
    } as unknown as SupabaseClient);

    rpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: "P0001",
        message:
          "Pilot write limit reached. Pause changes and contact the operator; use the existing attendance process.",
      },
    });
    await expect(
      gateway.command("save_draft", {}, "op-1"),
    ).rejects.toMatchObject({ kind: "rejected", message: WRITE_BUDGET_MESSAGE });

    // A receipt scrubbed by a privacy erasure asks for a refresh, not another retry.
    rpc.mockResolvedValueOnce({ data: { erased: true }, error: null });
    await expect(
      gateway.command("save_draft", {}, "op-erased"),
    ).rejects.toMatchObject({ kind: "conflict", message: ERASED_RECEIPT_MESSAGE });

    // The current server message is a rejection too, never an uncertain retry.
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "P0001", message: WRITE_BUDGET_MESSAGE },
    });
    await expect(
      gateway.command("save_draft", {}, "op-1b"),
    ).rejects.toMatchObject({ kind: "rejected", message: WRITE_BUDGET_MESSAGE });

    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "40001", message: "M3: Conflict. Draft changed." },
    });
    await expect(
      gateway.command("save_draft", {}, "op-2"),
    ).rejects.toMatchObject({ kind: "conflict" });

    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "22023", message: "M3: Pilot meeting limit reached." },
    });
    await expect(
      gateway.command("create_session", {}, "op-3"),
    ).rejects.toMatchObject({
      kind: "rejected",
      message: "Meeting limit reached.",
    });

    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "50000", message: "transient" },
    });
    await expect(
      gateway.command("publish", {}, "op-4"),
    ).rejects.toBeInstanceOf(AttendanceError);
  });
});
