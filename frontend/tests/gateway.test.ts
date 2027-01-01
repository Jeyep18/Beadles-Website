import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { supabaseGateway, AuthConnectionError } from "@/features/auth/gateway";
import {
  createClassesGateway,
  ClassCommandError,
  READ_PAGE_SIZE,
} from "@/features/classes/gateway";
import { PRIVACY_NOTICE_VERSION } from "@/features/classes/model";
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
        { notice_version: "2026-12-31", accepted_at: "2027-01-06T01:00:00Z" },
        { notice_version: PRIVACY_NOTICE_VERSION, accepted_at: "2027-01-05T01:00:00Z" },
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
      const rows = tableRows[table] ?? [];
      const response = Promise.resolve({
        data: rows,
        error: null,
      });
      const chain = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        order: vi.fn(() => chain),
        range: vi.fn((start: number, end: number) =>
          Promise.resolve({ data: rows.slice(start, end + 1), error: null }),
        ),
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
    expect(data.consentVersion).toBe(PRIVACY_NOTICE_VERSION);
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

  function makePaginatedMock(
    tableRows: Record<string, unknown[]>,
    overrides?: {
      onRange?: (
        table: string,
        start: number,
        end: number,
        callIndex: number,
      ) => { data: unknown[] | null; error: unknown } | undefined;
    },
  ) {
    const ordersByTable: Record<string, string[][]> = {};
    const rangesByTable: Record<string, [number, number][]> = {};
    const rpc = vi.fn(async (name: string) => {
      if (name === "activate_pilot_permission") return { data: true, error: null };
      if (name === "manager_access_open") return { data: true, error: null };
      if (name === "class_summaries") return { data: [], error: null };
      return { data: null, error: null };
    });
    const from = vi.fn((table: string) => {
      const rows = tableRows[table] ?? [];
      const orderCalls: string[] = [];
      const response = Promise.resolve({ data: rows, error: null });
      const chain = {
        select: vi.fn(() => chain),
        eq: vi.fn(() => chain),
        order: vi.fn((col: string) => {
          orderCalls.push(col);
          return chain;
        }),
        range: vi.fn((start: number, end: number) => {
          (ordersByTable[table] ??= []).push([...orderCalls]);
          const history = (rangesByTable[table] ??= []);
          const callIndex = history.length;
          history.push([start, end]);
          const custom = overrides?.onRange?.(table, start, end, callIndex);
          if (custom) return Promise.resolve(custom);
          return Promise.resolve({
            data: rows.slice(start, end + 1),
            error: null,
          });
        }),
        limit: vi.fn(() => response),
        then: response.then.bind(response),
      };
      return chain;
    });
    const gateway = createClassesGateway({
      rpc,
      from,
    } as unknown as SupabaseClient);
    return { gateway, ordersByTable, rangesByTable };
  }

  it("reads the public capacity switches", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: {
      applications_open: false, app_hold: false, activation_open: true,
      class_creation_open: false, capacity_requests_open: true,
    }, error: null });
    const gateway = createClassesGateway({ rpc } as unknown as SupabaseClient);
    expect(await gateway.launchStatus!()).toEqual({
      applicationsOpen: false, appHold: false, activationOpen: true,
      classCreationOpen: false, capacityRequestsOpen: true,
    });
  });

  it("loads the caller's capacity requests and maps pending conflicts", async () => {
    const rows = [{ id: "request", user_id: "u1", status: "pending" }];
    const { gateway } = makePaginatedMock({ class_capacity_requests: rows });
    expect((await gateway.load("u1")).capacityRequests).toEqual(rows);
    const rpc = vi.fn().mockResolvedValue({ error: { message: "Capacity request already pending." } });
    const commands = createClassesGateway({ rpc } as unknown as SupabaseClient);
    await expect(commands.command("request_class_capacity", {}, "op-1"))
      .rejects.toThrow("You already have a pending request for more class slots.");
  });

  it("distinguishes no approval, suspension and active approval", async () => {
    for (const status of ["none", "suspended", "active"]) {
      const { gateway } = makePaginatedMock({
        pilot_beadles: status === "none" ? [] : [{
          enabled: status === "active", class_allowance: 4,
          activated_at: "2026-12-31", responsibility_version: "2026-12-31",
        }],
      });
      expect((await gateway.load("u1")).managerAccess).toEqual({
        status, classAllowance: status === "none" ? 2 : 4,
        activatedAt: status === "none" ? null : "2026-12-31",
        responsibilityVersion: status === "none" ? null : "2026-12-31",
      });
    }
  });

  it("paginates enrollments and join requests past 1,000 rows with deterministic ordering", async () => {
    const enrollments = Array.from({ length: 2350 }, (_, i) => ({
      id: `e-${String(i).padStart(4, "0")}`,
      class_id: "c1",
      roster_name: `Student ${i}`,
      linked_user_id: null,
      eligible_from: "-infinity",
      eligible_until: null,
      removed_at: null,
    }));
    const joinRequests = Array.from({ length: 1050 }, (_, i) => ({
      id: `jr-${String(i).padStart(4, "0")}`,
      class_id: "c1",
      user_id: `u-${i}`,
      roster_name: `Requester ${i}`,
      state: "pending" as const,
      revision: 1,
      enrollment_id: null,
    }));
    const { gateway, ordersByTable, rangesByTable } = makePaginatedMock({
      pilot_beadles: [{ user_id: "u1", enabled: true }],
      enrollments,
      join_requests: joinRequests,
    });

    const data = await gateway.load("u1");

    expect(data.enrollments).toHaveLength(2350);
    expect(data.enrollments[0]?.id).toBe("e-0000");
    expect(data.enrollments[2349]?.id).toBe("e-2349");
    expect(data.requests).toHaveLength(1050);
    expect(data.requests[0]?.id).toBe("jr-0000");
    expect(data.requests[1049]?.id).toBe("jr-1049");

    expect(rangesByTable.enrollments).toEqual([
      [0, READ_PAGE_SIZE - 1],
      [READ_PAGE_SIZE, READ_PAGE_SIZE * 2 - 1],
      [READ_PAGE_SIZE * 2, READ_PAGE_SIZE * 3 - 1],
    ]);
    expect(rangesByTable.join_requests).toEqual([
      [0, READ_PAGE_SIZE - 1],
      [READ_PAGE_SIZE, READ_PAGE_SIZE * 2 - 1],
    ]);
    expect(ordersByTable.enrollments?.[0]).toEqual(["created_at", "id"]);
    expect(ordersByTable.join_requests?.[0]).toEqual(["created_at", "id"]);
    expect(ordersByTable.classes?.[0]).toEqual(["created_at", "id"]);
    expect(ordersByTable.class_invites?.[0]).toEqual(["created_at", "id"]);
    expect(ordersByTable.class_schedule_patterns?.[0]).toEqual(["position", "id"]);
  });

  it("terminates cleanly on an exact 1,000-row boundary", async () => {
    const enrollments = Array.from({ length: READ_PAGE_SIZE }, (_, i) => ({
      id: `e-${i}`,
      class_id: "c1",
      roster_name: `Student ${i}`,
      linked_user_id: null,
      eligible_from: "-infinity",
      eligible_until: null,
      removed_at: null,
    }));
    const { gateway, rangesByTable } = makePaginatedMock({
      pilot_beadles: [{ user_id: "u1", enabled: true }],
      enrollments,
    });

    const data = await gateway.load("u1");

    expect(data.enrollments).toHaveLength(READ_PAGE_SIZE);
    expect(rangesByTable.enrollments).toEqual([
      [0, READ_PAGE_SIZE - 1],
      [READ_PAGE_SIZE, READ_PAGE_SIZE * 2 - 1],
    ]);
  });

  it("deduplicates overlapping rows across page boundaries without dropping later rows", async () => {
    const page1 = Array.from({ length: READ_PAGE_SIZE }, (_, i) => ({
      id: `e-${i}`,
      class_id: "c1",
      roster_name: `Student ${i}`,
      linked_user_id: null,
      eligible_from: "-infinity",
      eligible_until: null,
      removed_at: null,
    }));
    const { gateway } = makePaginatedMock(
      { pilot_beadles: [{ user_id: "u1", enabled: true }] },
      {
        onRange: (table, _start, _end, callIndex) => {
          if (table !== "enrollments") return undefined;
          if (callIndex === 0) return { data: page1, error: null };
          return {
            data: [
              page1[READ_PAGE_SIZE - 1],
              {
                id: `e-${READ_PAGE_SIZE}`,
                class_id: "c1",
                roster_name: `Student ${READ_PAGE_SIZE}`,
                linked_user_id: null,
                eligible_from: "-infinity",
                eligible_until: null,
                removed_at: null,
              },
            ],
            error: null,
          };
        },
      },
    );

    const data = await gateway.load("u1");

    expect(data.enrollments).toHaveLength(READ_PAGE_SIZE + 1);
    expect(new Set(data.enrollments.map((row) => row.id)).size).toBe(
      READ_PAGE_SIZE + 1,
    );
  });

  it("fails closed when a later page errors or exceeds the read page cap", async () => {
    const fullPage = Array.from({ length: READ_PAGE_SIZE }, (_, i) => ({
      id: `e-${i}`,
      class_id: "c1",
      roster_name: `Student ${i}`,
      linked_user_id: null,
      eligible_from: "-infinity",
      eligible_until: null,
      removed_at: null,
    }));

    const midError = makePaginatedMock(
      { pilot_beadles: [{ user_id: "u1", enabled: true }] },
      {
        onRange: (table, _start, _end, callIndex) => {
          if (table !== "enrollments") return undefined;
          if (callIndex === 0) return { data: fullPage, error: null };
          return { data: null, error: { message: "transient error" } };
        },
      },
    );
    await expect(midError.gateway.load("u1")).rejects.toThrow(
      "Classes could not be loaded.",
    );

    const capped = makePaginatedMock(
      { pilot_beadles: [{ user_id: "u1", enabled: true }] },
      {
        onRange: (table, start) => {
          if (table !== "enrollments") return undefined;
          return {
            data: fullPage.map((row, i) => ({ ...row, id: `e-${start + i}` })),
            error: null,
          };
        },
      },
    );
    await expect(capped.gateway.load("u1")).rejects.toThrow(
      "Classes could not be loaded.",
    );
    expect(capped.rangesByTable.enrollments).toHaveLength(50);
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
      ["Manager activation is closed.", "New manager access is paused. Please try again later."],
      ["Manager access is suspended.", "Your manager access is suspended. Contact the operator."],
      ["Manager responsibilities have changed.", "Review the latest manager responsibilities before continuing."],
      ["Class creation is closed.", "New classes are paused. You can still manage existing classes."],
      ["Platform class capacity reached.", "All class slots are in use. Please try again later."],
      ["Weekly class creation limit reached.", "You have reached your seven-day class creation limit. Please try again later."],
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
