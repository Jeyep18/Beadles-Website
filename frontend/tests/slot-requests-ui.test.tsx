import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRouter } from "@/app/router";
import { AttendanceContext, type AttendanceGateway } from "@/features/attendance/gateway";
import { AuthContext } from "@/features/auth/context";
import { AuthController } from "@/features/auth/controller";
import type { AuthGateway } from "@/features/auth/gateway";
import { acknowledgeTour, markOnboardingSeen } from "@/features/auth/onboarding";
import { ClassesContext } from "@/features/classes/context";
import {
  ClassCommandError,
  type CapacityRequest,
  type ClassesGateway,
  type ClassRecord,
  type CommandResult,
  type LaunchStatus,
  type WorkspaceData,
} from "@/features/classes/gateway";
import {
  DEFAULT_CLASS_ALLOWANCE,
  PRIVACY_NOTICE_VERSION,
  RESPONSIBILITY_VERSION,
} from "@/features/classes/model";
import { DemoContext, type DemoSession } from "@/features/demo/demo-context";
import { ClassSlotRequestSection } from "@/features/classes/access";

const USER_ID = "user-slot-request-test";
const USER_EMAIL = "synthetic.beadle@adnu.edu.ph";

beforeAll(async () => {
  await Promise.all([
    import("@/features/classes/home/classes-home"),
    import("@/features/classes/wizard/create-class-page"),
    import("@/features/apply/apply-page"),
    import("@/features/account/account-page"),
  ]);
  if (typeof Element !== "undefined") {
    if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false;
    if (!Element.prototype.setPointerCapture) Element.prototype.setPointerCapture = () => {};
    if (!Element.prototype.releasePointerCapture) Element.prototype.releasePointerCapture = () => {};
    if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
  }
  if (typeof window !== "undefined" && !("ResizeObserver" in window)) {
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", MockResizeObserver);
  }
});

beforeEach(() => {
  markOnboardingSeen(USER_ID);
  acknowledgeTour(USER_ID);
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("min-width"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
  window.dispatchEvent(new Event("online"));
});

function setOnline(online: boolean) {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
  act(() => {
    onlineManager.setOnline(online);
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  });
}

function makeClass(id: string, overrides: Partial<ClassRecord> = {}): ClassRecord {
  return {
    id,
    main_beadle_id: USER_ID,
    title: `Class ${id}`,
    code: `CSMC${id.slice(-3)}`,
    section: "A",
    term: "First semester 2026–2027",
    semester: "first",
    school_year: "2026-2027",
    units: 3,
    timezone: "Asia/Manila",
    archived_at: null,
    revision: 1,
    roster_revision: 1,
    ...overrides,
  };
}

function makeRequest(overrides: Partial<CapacityRequest> = {}): CapacityRequest {
  return {
    id: "cap-req-1",
    user_id: USER_ID,
    requested_slots: 2,
    reason: "Handling two additional computer science sections this semester.",
    status: "pending",
    granted_slots: null,
    allowance_before: 2,
    allowance_after: null,
    decision_note: null,
    created_at: "2026-12-31T08:00:00Z",
    reviewed_at: null,
    notice_version: PRIVACY_NOTICE_VERSION,
    ...overrides,
  };
}

function makeAtLimitWorkspace(overrides: Partial<WorkspaceData> = {}): WorkspaceData {
  return {
    canCreate: true,
    managerAccessOpen: true,
    managerAccess: {
      status: "active",
      classAllowance: DEFAULT_CLASS_ALLOWANCE,
      activatedAt: "2026-12-20T00:00:00Z",
      responsibilityVersion: RESPONSIBILITY_VERSION,
    },
    capacityRequests: [],
    application: null,
    classes: [
      makeClass("cls-101", { title: "Automata 1" }),
      makeClass("cls-102", { title: "Software Engineering" }),
    ],
    enrollments: [],
    requests: [],
    invites: [],
    patterns: [],
    summaries: [],
    contacts: [],
    consentVersion: PRIVACY_NOTICE_VERSION,
    ...overrides,
  };
}

const REQUESTS_OPEN: LaunchStatus = {
  applicationsOpen: false,
  appHold: false,
  activationOpen: true,
  classCreationOpen: true,
  capacityRequestsOpen: true,
};

function makeAuthGateway(): AuthGateway {
  return {
    onChange: () => () => {},
    getUser: async () =>
      ({
        id: USER_ID,
        email: USER_EMAIL,
        app_metadata: { provider: "google" },
      }) as User,
    eligibleProfile: async () => true,
    beginSignIn: async () => {},
    exchangeCode: async () => {},
    signOut: async () => {},
  };
}

async function renderApp({
  path,
  workspace = makeAtLimitWorkspace(),
  launchStatus = REQUESTS_OPEN,
  load,
  command,
  demo = null,
}: {
  path: string;
  workspace?: WorkspaceData;
  launchStatus?: LaunchStatus;
  load?: ClassesGateway["load"];
  command?: ClassesGateway["command"];
  demo?: DemoSession | null;
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const controller = new AuthController(makeAuthGateway(), queryClient);
  await controller.refresh();

  let currentWorkspace = workspace;
  let currentLaunchStatus = launchStatus;

  const classesGateway: ClassesGateway = {
    applicationsOpen: vi.fn(async () => currentLaunchStatus.applicationsOpen),
    launchStatus: vi.fn(async () => currentLaunchStatus),
    load: vi.fn(load ?? (async () => currentWorkspace)),
    command: vi.fn(
      command ?? (async (): Promise<CommandResult> => ({ id: "cap-new-1", state: "pending" })),
    ),
  };

  const attendanceGateway: AttendanceGateway = {
    load: vi.fn(async () => ({
      serverTime: "2026-12-31T08:00:00Z",
      sessions: [],
      drafts: [],
      records: [],
      corrections: [],
      snapshots: [],
      contact: null,
      rosterRevision: 1,
      enrollments: [],
    })),
    command: vi.fn(async () => ({ id: "ok" })),
  };

  const router = makeRouter();
  router.update({ history: createMemoryHistory({ initialEntries: [path] }) });

  const view = render(
    <QueryClientProvider client={queryClient}>
      <DemoContext.Provider value={demo}>
        <AuthContext.Provider value={controller}>
          <ClassesContext.Provider value={classesGateway}>
            <AttendanceContext.Provider value={attendanceGateway}>
              <RouterProvider router={router} />
            </AttendanceContext.Provider>
          </ClassesContext.Provider>
        </AuthContext.Provider>
      </DemoContext.Provider>
    </QueryClientProvider>,
  );

  return {
    view,
    queryClient,
    classesGateway,
    setWorkspace(next: WorkspaceData) {
      currentWorkspace = next;
    },
    setLaunchStatus(next: LaunchStatus) {
      currentLaunchStatus = next;
    },
  };
}

describe("Slice E class slot request form and status", () => {
  describe("form validation, limits, trimming, payload, and focus management", () => {
    it("opens inline form, enforces limits and trimmed reason rules, manages focus, and sends exact payload", async () => {
      const user = userEvent.setup();
      let workspace = makeAtLimitWorkspace();

      const { classesGateway } = await renderApp({
        path: "/classes",
        load: async () => workspace,
        command: async (action, input) => {
          if (action === "request_class_capacity") {
            workspace = makeAtLimitWorkspace({
              capacityRequests: [
                makeRequest({
                  id: "cap-sent-1",
                  requested_slots: Number(input.requested_slots),
                  reason: String(input.reason),
                  created_at: "2026-12-31T08:00:00Z",
                }),
              ],
            });
            return { id: "cap-sent-1", state: "pending" };
          }
          return { id: "ok" };
        },
      });

      const main = await screen.findByRole("main");
      const openBtn = await within(main).findByRole("button", {
        name: "Request more class slots",
      });
      await user.click(openBtn);

      const slotsSelect = within(main).getByRole("combobox", {
        name: /How many more class slots/i,
      });
      await waitFor(() => expect(slotsSelect).toHaveFocus());
      expect(slotsSelect).toHaveTextContent(/1 more class slot/i);

      // Live region of AtLimitPanel must NOT contain the form
      const form = slotsSelect.closest("form");
      expect(form).not.toBeNull();
      const panelStatus = within(main)
        .getAllByRole("status")
        .find((el) => el.textContent?.includes("Class slot limit reached"));
      expect(panelStatus).toBeDefined();
      expect(panelStatus!.contains(form)).toBe(false);

      // Privacy guidance line is visible
      expect(
        within(main).getByText(
          "Do not include classmates' names, attendance or excuse details.",
        ),
      ).toBeInTheDocument();

      // Cancel returns focus to the trigger button
      await user.click(within(main).getByRole("button", { name: "Cancel" }));
      const triggerAgain = within(main).getByRole("button", {
        name: "Request more class slots",
      });
      await waitFor(() => expect(triggerAgain).toHaveFocus());

      // Re-open, verify options cap at min(8, 10 - 2) = 8, pick 2
      await user.click(triggerAgain);
      const select2 = within(main).getByRole("combobox", {
        name: /How many more class slots/i,
      });
      await user.click(select2);
      const options = screen.getAllByRole("option");
      expect(options).toHaveLength(8);
      await user.click(options[1]!);
      expect(select2).toHaveTextContent(/2 more class slots/i);

      // Too short after trimming
      const reasonInput = within(main).getByLabelText("Reason");
      await user.type(reasonInput, "   short   ");
      expect(within(main).getByText("5/500")).toBeInTheDocument();
      await user.click(within(main).getByRole("button", { name: "Send request" }));
      expect(
        within(main).getByText(/between 10 and 500 characters/i),
      ).toBeInTheDocument();
      expect(classesGateway.command).not.toHaveBeenCalled();

      // Too long after trimming
      await user.clear(reasonInput);
      const over500 = "a".repeat(501);
      await user.click(reasonInput);
      await user.paste(over500);
      expect(within(main).getByText("501/500")).toBeInTheDocument();
      await user.click(within(main).getByRole("button", { name: "Send request" }));
      expect(
        within(main).getByText(/between 10 and 500 characters/i),
      ).toBeInTheDocument();
      expect(classesGateway.command).not.toHaveBeenCalled();

      // Valid reason with surrounding whitespace trims cleanly
      await user.clear(reasonInput);
      await user.type(
        reasonInput,
        "   Managing two lab sections for CSMC313 this semester.   ",
      );
      await user.click(within(main).getByRole("button", { name: "Send request" }));

      const pendingText = await within(main).findByText(
        /Request for 2 more class slots sent on Dec 31, 2026\. John reviews these personally\./,
      );
      expect(pendingText).toBeInTheDocument();
      expect(within(main).queryByLabelText("Reason")).not.toBeInTheDocument();
      // Focus moves to the result container after sending
      await waitFor(() =>
        expect(
          pendingText.closest("[tabindex='-1']") === document.activeElement ||
            pendingText === document.activeElement,
        ).toBe(true),
      );

      const calls = vi.mocked(classesGateway.command).mock.calls;
      expect(calls).toHaveLength(1);
      expect(calls[0]![0]).toBe("request_class_capacity");
      expect(calls[0]![1]).toEqual({
        requested_slots: 2,
        reason: "Managing two lab sections for CSMC313 this semester.",
        notice_version: PRIVACY_NOTICE_VERSION,
      });
    });

    it("caps slot options at min(8, 10 - allowance) for higher and lower allowances", async () => {
      const user = userEvent.setup();
      // Allowance = 7 -> max 3 additional slots
      const high = await renderApp({
        path: "/classes/new",
        workspace: makeAtLimitWorkspace({
          managerAccess: {
            status: "active",
            classAllowance: 7,
            activatedAt: "2026-12-20T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: Array.from({ length: 7 }, (_, i) => makeClass(`cls-${i + 1}`)),
        }),
      });

      await user.click(
        await screen.findByRole("button", { name: "Request more class slots" }),
      );
      await user.click(
        screen.getByRole("combobox", { name: /How many more class slots/i }),
      );
      expect(screen.getAllByRole("option")).toHaveLength(3);
      high.view.unmount();

      // Allowance = 1 -> min(8, 9) = 8 additional slots
      await renderApp({
        path: "/classes/new",
        workspace: makeAtLimitWorkspace({
          managerAccess: {
            status: "active",
            classAllowance: 1,
            activatedAt: "2026-12-20T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [makeClass("cls-1")],
        }),
      });

      await user.click(
        await screen.findByRole("button", { name: "Request more class slots" }),
      );
      await user.click(
        screen.getByRole("combobox", { name: /How many more class slots/i }),
      );
      expect(screen.getAllByRole("option")).toHaveLength(8);
    });
  });

  describe("retry operation ID, offline, background refetch, and server rejection", () => {
    it("keeps the same operation ID on retry after uncertain failure and never loses typed text across offline or background refetch", async () => {
      const user = userEvent.setup();
      let attempts = 0;
      let workspace = makeAtLimitWorkspace();

      const app = await renderApp({
        path: "/classes",
        load: async () => workspace,
        command: async (action, input) => {
          if (action === "request_class_capacity") {
            attempts += 1;
            if (attempts === 1) {
              throw new Error("Network drop before confirmation");
            }
            workspace = makeAtLimitWorkspace({
              capacityRequests: [
                makeRequest({
                  id: "cap-retried-1",
                  requested_slots: Number(input.requested_slots),
                  reason: String(input.reason),
                }),
              ],
            });
            return { id: "cap-retried-1", state: "pending" };
          }
          return { id: "ok" };
        },
      });

      const main = await screen.findByRole("main");
      await user.click(
        await within(main).findByRole("button", {
          name: "Request more class slots",
        }),
      );
      const typedReason =
        "Assigned as beadle for a third lab class starting next week.";
      await user.type(within(main).getByLabelText("Reason"), typedReason);
      await user.click(within(main).getByRole("button", { name: "Send request" }));

      expect(await within(main).findByRole("alert")).toHaveTextContent(
        /The action was not confirmed/i,
      );
      expect(within(main).getByLabelText("Reason")).toHaveValue(typedReason);

      // Go offline: typed text stays intact, submit disabled
      setOnline(false);
      expect(within(main).getByLabelText("Reason")).toHaveValue(typedReason);
      expect(
        within(main).getByText(/Offline\. Connect before making changes\./i),
      ).toBeInTheDocument();
      expect(
        within(main).getByRole("button", { name: /Retry request|Send request/i }),
      ).toBeDisabled();

      // Background refetch closes requests while form is open: text still preserved!
      setOnline(true);
      app.setLaunchStatus({ ...REQUESTS_OPEN, capacityRequestsOpen: false });
      await act(async () => {
        await app.queryClient.invalidateQueries({ queryKey: ["launch-status"] });
        await app.queryClient.invalidateQueries({ queryKey: ["classes", USER_ID] });
      });
      expect(within(main).getByLabelText("Reason")).toHaveValue(typedReason);

      // Retry sends exact same operation ID and succeeds
      await user.click(
        within(main).getByRole("button", { name: "Retry request" }),
      );
      expect(
        await within(main).findByText(/Request for 1 more class slot sent on/i),
      ).toBeInTheDocument();

      const calls = vi.mocked(app.classesGateway.command).mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[1]![2]).toBe(calls[0]![2]);
      expect(calls[1]![1]).toEqual(calls[0]![1]);
    });

    it("preserves typed text on a definitive server rejection", async () => {
      const user = userEvent.setup();
      await renderApp({
        path: "/classes",
        command: async () => {
          throw new ClassCommandError(
            "Requests for more class slots are paused. Try again later.",
          );
        },
      });

      const main = await screen.findByRole("main");
      await user.click(
        await within(main).findByRole("button", {
          name: "Request more class slots",
        }),
      );
      const reason = "Handling another laboratory section for CS this term.";
      await user.type(within(main).getByLabelText("Reason"), reason);
      await user.click(within(main).getByRole("button", { name: "Send request" }));

      expect(await within(main).findByRole("alert")).toHaveTextContent(
        "Requests for more class slots are paused. Try again later.",
      );
      expect(within(main).getByLabelText("Reason")).toHaveValue(reason);
    });
  });

  describe("state rendering: pending, closed, at 10, over allowance, decisions, and older gateway", () => {
    it("shows pending state with no form or request button", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeAtLimitWorkspace({
          capacityRequests: [
            makeRequest({
              requested_slots: 3,
              created_at: "2026-12-31T08:00:00Z",
            }),
          ],
        }),
      });

      const main = await screen.findByRole("main");
      expect(
        await within(main).findByText(
          "Request for 3 more class slots sent on Dec 31, 2026. John reviews these personally.",
        ),
      ).toBeInTheDocument();
      expect(
        within(main).queryByRole("button", { name: "Request more class slots" }),
      ).not.toBeInTheDocument();
      expect(within(main).queryByLabelText("Reason")).not.toBeInTheDocument();
    });

    it("says requests are paused when capacityRequestsOpen is false with no dead button", async () => {
      await renderApp({
        path: "/classes",
        launchStatus: { ...REQUESTS_OPEN, capacityRequestsOpen: false },
      });

      const main = await screen.findByRole("main");
      expect(
        await within(main).findByText(/Requests for more class slots are paused/i),
      ).toBeInTheDocument();
      expect(
        within(main).queryByRole("button", { name: "Request more class slots" }),
      ).not.toBeInTheDocument();
    });

    it("says 10 is the maximum when allowance is 10 with no dead button", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeAtLimitWorkspace({
          managerAccess: {
            status: "active",
            classAllowance: 10,
            activatedAt: "2026-12-20T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: Array.from({ length: 10 }, (_, i) => makeClass(`cls-${i + 1}`)),
        }),
      });

      const main = await screen.findByRole("main");
      expect(
        await within(main).findByText(/10 class slots is the maximum/i),
      ).toBeInTheDocument();
      expect(
        within(main).queryByRole("button", { name: "Request more class slots" }),
      ).not.toBeInTheDocument();
    });

    it("allows a manager over a lowered allowance to request more slots", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeAtLimitWorkspace({
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-20T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [
            makeClass("c1"),
            makeClass("c2"),
            makeClass("c3"),
            makeClass("c4"),
          ],
        }),
      });

      const main = await screen.findByRole("main");
      expect(
        await within(main).findByText("4 of 2 class slots used"),
      ).toBeInTheDocument();
      expect(
        within(main).getByRole("button", { name: "Request more class slots" }),
      ).toBeEnabled();
    });

    it("shows latest decision (partly approved or declined) with plain-text note and allows a new request if still at limit", async () => {
      const partial = await renderApp({
        path: "/classes",
        workspace: makeAtLimitWorkspace({
          managerAccess: {
            status: "active",
            classAllowance: 3,
            activatedAt: "2026-12-20T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [makeClass("c1"), makeClass("c2"), makeClass("c3")],
          capacityRequests: [
            makeRequest({
              id: "cap-partial-1",
              status: "partially_approved",
              requested_slots: 3,
              granted_slots: 1,
              allowance_before: 2,
              allowance_after: 3,
              decision_note: "Granted 1 slot for now <script>alert(1)</script>.",
              reviewed_at: "2026-12-30T10:00:00Z",
            }),
          ],
        }),
      });

      const main = await screen.findByRole("main");
      expect(await within(main).findByText(/Partly approved/i)).toBeInTheDocument();
      expect(within(main).getByText(/1 of 3/i)).toBeInTheDocument();
      expect(within(main).getByText(/Dec 30, 2026/)).toBeInTheDocument();
      expect(
        within(main).getByText(
          /Granted 1 slot for now <script>alert\(1\)<\/script>\./,
        ),
      ).toBeInTheDocument();
      expect(
        within(main).getByRole("button", { name: "Request more class slots" }),
      ).toBeEnabled();
      partial.view.unmount();

      await renderApp({
        path: "/classes",
        workspace: makeAtLimitWorkspace({
          capacityRequests: [
            makeRequest({
              id: "cap-declined-1",
              status: "declined",
              requested_slots: 2,
              granted_slots: 0,
              allowance_before: 2,
              allowance_after: 2,
              decision_note: "Please archive last semester's section first.",
              reviewed_at: "2026-12-29T09:00:00Z",
            }),
          ],
        }),
      });

      const main2 = await screen.findByRole("main");
      expect(await within(main2).findByText("Declined")).toBeInTheDocument();
      expect(
        within(main2).getByText("Request for 2 more class slots declined."),
      ).toBeInTheDocument();
      expect(within(main2).getByText(/Dec 29, 2026/)).toBeInTheDocument();
      expect(
        within(main2).getByText(
          /Please archive last semester's section first\./,
        ),
      ).toBeInTheDocument();
      expect(
        within(main2).getByRole("button", { name: "Request more class slots" }),
      ).toBeEnabled();
    });

    it("mounts the shared request action on /classes/new and /apply at-limit panels", async () => {
      const onNew = await renderApp({ path: "/classes/new" });
      expect(
        await screen.findByRole("button", { name: "Request more class slots" }),
      ).toBeEnabled();
      onNew.view.unmount();

      await renderApp({ path: "/apply" });
      expect(
        await screen.findByRole("button", { name: "Request more class slots" }),
      ).toBeEnabled();
    });

    it("shows approved decision with date and plain-text note on Account page", async () => {
      await renderApp({
        path: "/account",
        workspace: makeAtLimitWorkspace({
          managerAccess: {
            status: "active",
            classAllowance: 4,
            activatedAt: "2026-12-20T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [makeClass("c1"), makeClass("c2")],
          capacityRequests: [
            makeRequest({
              id: "cap-approved-1",
              status: "approved",
              requested_slots: 2,
              granted_slots: 2,
              allowance_before: 2,
              allowance_after: 4,
              decision_note: "Approved for your two new lab sections.",
              reviewed_at: "2026-12-30T11:00:00Z",
            }),
          ],
        }),
      });

      const heading = await screen.findByRole("heading", { name: "Class slots" });
      const section = heading.closest("[data-slot='card']") as HTMLElement;
      expect(within(section).getByText("2 of 4 class slots used")).toBeInTheDocument();
      expect(within(section).getByText("Approved")).toBeInTheDocument();
      expect(
        within(section).getByText("Approved 2 more class slots."),
      ).toBeInTheDocument();
      expect(within(section).getByText(/Dec 30, 2026/)).toBeInTheDocument();
      expect(
        within(section).getByText(/Approved for your two new lab sections\./),
      ).toBeInTheDocument();
      expect(
        within(section).queryByRole("button", { name: "Request more class slots" }),
      ).not.toBeInTheDocument();
    });

    it("hides capacity request UI when capacityRequests is undefined (older gateway)", async () => {
      const olderWorkspace = makeAtLimitWorkspace();
      delete olderWorkspace.capacityRequests;

      const classesView = await renderApp({
        path: "/classes",
        workspace: olderWorkspace,
      });
      const main = await screen.findByRole("main");
      await within(main).findByText("Class slot limit reached");
      expect(
        within(main).queryByRole("button", { name: "Request more class slots" }),
      ).not.toBeInTheDocument();
      expect(
        within(main).queryByText(/Requests for more class slots/i),
      ).not.toBeInTheDocument();
      classesView.view.unmount();

      await renderApp({
        path: "/account",
        workspace: olderWorkspace,
      });
      await screen.findByRole("heading", { name: "Account" });
      expect(
        screen.queryByRole("heading", { name: "Class slots" }),
      ).not.toBeInTheDocument();
    });

    it("allows only one request form to be open per page at a time", async () => {
      const user = userEvent.setup();
      const queryClient = new QueryClient();
      const gateway: ClassesGateway = {
        applicationsOpen: async () => false,
        load: async () => makeAtLimitWorkspace(),
        command: async () => ({ id: "cap-1", state: "pending" }),
      };

      render(
        <QueryClientProvider client={queryClient}>
          <div>
            <div data-testid="first">
              <ClassSlotRequestSection
                gateway={gateway}
                userId={USER_ID}
                usedSlots={2}
                classAllowance={2}
                capacityRequests={[]}
                capacityRequestsOpen
              />
            </div>
            <div data-testid="second">
              <ClassSlotRequestSection
                gateway={gateway}
                userId={USER_ID}
                usedSlots={2}
                classAllowance={2}
                capacityRequests={[]}
                capacityRequestsOpen
              />
            </div>
          </div>
        </QueryClientProvider>,
      );

      await user.click(
        within(screen.getByTestId("first")).getByRole("button", {
          name: "Request more class slots",
        }),
      );
      expect(
        within(screen.getByTestId("first")).getByLabelText("Reason"),
      ).toBeInTheDocument();

      await user.click(
        within(screen.getByTestId("second")).getByRole("button", {
          name: "Request more class slots",
        }),
      );
      expect(
        within(screen.getByTestId("first")).queryByLabelText("Reason"),
      ).not.toBeInTheDocument();
      expect(
        within(screen.getByTestId("second")).getByLabelText("Reason"),
      ).toBeInTheDocument();
    });
  });

  describe("Account page Class slots section", () => {
    it("shows usage, newest decision expanded, earlier decisions collapsed, and request action when eligible", async () => {
      const user = userEvent.setup();
      await renderApp({
        path: "/account",
        workspace: makeAtLimitWorkspace({
          managerAccess: {
            status: "active",
            classAllowance: 3,
            activatedAt: "2026-12-20T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [makeClass("c1"), makeClass("c2"), makeClass("c3")],
          capacityRequests: [
            makeRequest({
              id: "cap-oldest",
              status: "declined",
              requested_slots: 2,
              granted_slots: 0,
              allowance_before: 2,
              allowance_after: 2,
              decision_note: "Older note from first request.",
              created_at: "2026-12-20T08:00:00Z",
              reviewed_at: "2026-12-21T08:00:00Z",
            }),
            makeRequest({
              id: "cap-newest",
              status: "approved",
              requested_slots: 1,
              granted_slots: 1,
              allowance_before: 2,
              allowance_after: 3,
              decision_note: "Approved for your second lab section.",
              created_at: "2026-12-28T08:00:00Z",
              reviewed_at: "2026-12-29T08:00:00Z",
            }),
          ],
        }),
      });

      const heading = await screen.findByRole("heading", { name: "Class slots" });
      const section = heading.closest("[data-slot='card']") as HTMLElement;
      expect(section).not.toBeNull();

      expect(within(section).getByText("3 of 3 class slots used")).toBeInTheDocument();
      // Newest decision visible immediately
      expect(
        within(section).getByText(/Approved for your second lab section\./),
      ).toBeInTheDocument();
      // Earlier decision collapsed initially
      expect(
        within(section).queryByText(/Older note from first request\./),
      ).not.toBeInTheDocument();

      // Expanding earlier decisions reveals it
      await user.click(
        within(section).getByRole("button", { name: /Earlier decisions/i }),
      );
      expect(
        await within(section).findByText(/Older note from first request\./),
      ).toBeInTheDocument();

      // Eligible to request more since at 3 of 3 (< 10) and requests open
      expect(
        within(section).getByRole("button", { name: "Request more class slots" }),
      ).toBeEnabled();
    });

    it("shows usage without a request button on Account when an active manager is below the limit", async () => {
      await renderApp({
        path: "/account",
        workspace: makeAtLimitWorkspace({
          classes: [makeClass("c1")],
          capacityRequests: [],
        }),
      });

      const heading = await screen.findByRole("heading", { name: "Class slots" });
      const section = heading.closest("[data-slot='card']") as HTMLElement;
      expect(within(section).getByText("1 of 2 class slots used")).toBeInTheDocument();
      expect(
        within(section).queryByRole("button", { name: "Request more class slots" }),
      ).not.toBeInTheDocument();
    });

    it("hides the Class slots section for non-managers, suspended managers, and the demo", async () => {
      // Non-manager
      const nonMgr = await renderApp({
        path: "/account",
        workspace: makeAtLimitWorkspace({
          canCreate: false,
          managerAccess: {
            status: "none",
            classAllowance: 2,
            activatedAt: null,
            responsibilityVersion: null,
          },
          classes: [],
        }),
      });
      await screen.findByRole("heading", { name: "Account" });
      expect(
        screen.queryByRole("heading", { name: "Class slots" }),
      ).not.toBeInTheDocument();
      nonMgr.view.unmount();

      // Suspended manager
      const suspended = await renderApp({
        path: "/account",
        workspace: makeAtLimitWorkspace({
          canCreate: false,
          managerAccess: {
            status: "suspended",
            classAllowance: 2,
            activatedAt: "2026-12-20T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [],
        }),
      });
      await screen.findByRole("heading", { name: "Account" });
      expect(
        screen.queryByRole("heading", { name: "Class slots" }),
      ).not.toBeInTheDocument();
      suspended.view.unmount();

      // Demo mode
      const demoSession: DemoSession = {
        acknowledged: true,
        acknowledge: () => {},
        openFeedback: () => {},
        exit: () => {},
        pdfNotice: { dismissed: () => false, setDismissed: () => {} },
      };
      await renderApp({
        path: "/account",
        demo: demoSession,
      });
      await screen.findByRole("heading", { name: "Account" });
      expect(
        screen.queryByRole("heading", { name: "Class slots" }),
      ).not.toBeInTheDocument();
    });
  });
});
