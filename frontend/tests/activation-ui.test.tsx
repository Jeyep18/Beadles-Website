import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRouter } from "@/app/router";
import { AttendanceContext, type AttendanceGateway } from "@/features/attendance/gateway";
import {
  clearApplyIntent,
  hasApplyIntent,
} from "@/features/apply/apply-intent";
import { AuthContext } from "@/features/auth/context";
import { AuthController } from "@/features/auth/controller";
import type { AuthGateway } from "@/features/auth/gateway";
import { acknowledgeTour, markOnboardingSeen } from "@/features/auth/onboarding";
import { ClassesContext } from "@/features/classes/context";
import type {
  ClassesGateway,
  ClassRecord,
  CommandResult,
  LaunchStatus,
  WorkspaceData,
} from "@/features/classes/gateway";
import {
  DEFAULT_CLASS_ALLOWANCE,
  DEFAULT_PRIVACY_CONTACT,
  PRIVACY_NOTICE_VERSION,
  RESPONSIBILITY_VERSION,
} from "@/features/classes/model";

const USER_ID = "user-activation-test";
const USER_EMAIL = "synthetic.beadle@adnu.edu.ph";

beforeAll(() => {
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
  clearApplyIntent();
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

function makeWorkspace(overrides: Partial<WorkspaceData> = {}): WorkspaceData {
  return {
    canCreate: false,
    managerAccessOpen: true,
    managerAccess: {
      status: "none",
      classAllowance: DEFAULT_CLASS_ALLOWANCE,
      activatedAt: null,
      responsibilityVersion: null,
    },
    application: null,
    classes: [],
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

const SELF_SERVICE_OPEN: LaunchStatus = {
  applicationsOpen: false,
  appHold: false,
  activationOpen: true,
  classCreationOpen: true,
  capacityRequestsOpen: false,
};

function makeAuthGateway(signedIn: boolean): AuthGateway {
  return {
    onChange: () => () => {},
    getUser: async () =>
      signedIn
        ? ({
            id: USER_ID,
            email: USER_EMAIL,
            app_metadata: { provider: "google" },
          } as User)
        : null,
    eligibleProfile: async () => signedIn,
    beginSignIn: async () => {},
    exchangeCode: async () => {},
    signOut: async () => {},
  };
}

async function renderApp({
  path,
  signedIn = true,
  authGateway,
  workspace = makeWorkspace(),
  launchStatus = SELF_SERVICE_OPEN,
  launchStatusError,
  load,
  command,
}: {
  path: string;
  signedIn?: boolean;
  authGateway?: AuthGateway;
  workspace?: WorkspaceData;
  launchStatus?: LaunchStatus;
  launchStatusError?: Error;
  load?: ClassesGateway["load"];
  command?: ClassesGateway["command"];
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const controller = new AuthController(
    authGateway ?? makeAuthGateway(signedIn),
    queryClient,
  );
  await controller.refresh();

  let currentLaunchStatus = launchStatus;
  let currentLaunchError = launchStatusError;
  const classesGateway: ClassesGateway = {
    applicationsOpen: vi.fn(async () => currentLaunchStatus.applicationsOpen),
    launchStatus: vi.fn(async () => {
      if (currentLaunchError) throw currentLaunchError;
      return currentLaunchStatus;
    }),
    load: vi.fn(load ?? (async () => workspace)),
    command: vi.fn(
      command ?? (async (): Promise<CommandResult> => ({ id: USER_ID, state: "active" })),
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
      <AuthContext.Provider value={controller}>
        <ClassesContext.Provider value={classesGateway}>
          <AttendanceContext.Provider value={attendanceGateway}>
            <RouterProvider router={router} />
          </AttendanceContext.Provider>
        </ClassesContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );

  return {
    view,
    queryClient,
    classesGateway,
    controller,
    setLaunchStatus(next: LaunchStatus) {
      currentLaunchError = undefined;
      currentLaunchStatus = next;
    },
  };
}

describe("Slice D activation and class usage UI", () => {
  describe("My Classes and sidebar states", () => {
    it("offers Create class on empty My Classes and sidebar for a new user when self-service is open", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeWorkspace(),
        launchStatus: SELF_SERVICE_OPEN,
      });

      const main = await screen.findByRole("main");
      expect(await within(main).findByText("Join a class")).toBeInTheDocument();
      expect(
        within(main).getByRole("link", { name: "Create class" }),
      ).toHaveAttribute("href", "/classes/new");
      expect(
        within(main).getByRole("link", { name: "Create a class" }),
      ).toHaveAttribute("href", "/classes/new");
      expect(
        within(main).queryByRole("link", { name: /Request beadle access/i }),
      ).not.toBeInTheDocument();

      const nav = screen.getByRole("navigation", { name: "Class navigation" });
      expect(
        within(nav).getByRole("link", { name: "Create class" }),
      ).toHaveAttribute("href", "/classes/new");
      expect(
        within(nav).getByRole("link", { name: "Join a class" }),
      ).toHaveAttribute("href", "/join");
    });

    it("shows 1 of 2 class slots used near Managing and offers Create class", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-30T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [
            makeClass("cls-101", { title: "Automata 1" }),
            makeClass("cls-102", {
              title: "Old Class",
              archived_at: "2026-12-01T00:00:00Z",
            }),
          ],
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      const main = await screen.findByRole("main");
      const managing = await within(main).findByRole("region", {
        name: "Managing",
      });
      expect(
        within(managing).getByText("1 of 2 class slots used"),
      ).toBeInTheDocument();
      expect(
        within(main).getByRole("link", { name: "Create class" }),
      ).toHaveAttribute("href", "/classes/new");
    });

    it("shows at-limit explanation without a dead button and hides Create class at 2 of 2", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-30T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [
            makeClass("cls-101", { title: "Automata 1" }),
            makeClass("cls-102", { title: "Software Engineering" }),
          ],
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      const main = await screen.findByRole("main");
      const managing = await within(main).findByRole("region", {
        name: "Managing",
      });
      expect(
        within(managing).getByText("2 of 2 class slots used"),
      ).toBeInTheDocument();
      expect(
        within(managing).getByText(/Archiving a finished class frees a slot/i),
      ).toBeInTheDocument();
      expect(
        within(main).queryByRole("link", { name: "Create class" }),
      ).not.toBeInTheDocument();
      expect(
        within(managing).queryByRole("button"),
      ).not.toBeInTheDocument();
    });

    it("shows neutral suspended notice with support contact and hides Create class", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeWorkspace({
          canCreate: false,
          managerAccess: {
            status: "suspended",
            classAllowance: 2,
            activatedAt: "2026-12-10T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [
            makeClass("cls-enrolled", {
              main_beadle_id: "other-beadle",
              title: "Discrete Structures",
            }),
          ],
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      const main = await screen.findByRole("main");
      expect(
        await within(main).findByText(
          /Class management is currently unavailable for this account/i,
        ),
      ).toBeInTheDocument();
      expect(
        within(main).getByRole("link", { name: DEFAULT_PRIVACY_CONTACT }),
      ).toHaveAttribute("href", `mailto:${DEFAULT_PRIVACY_CONTACT}`);
      expect(
        within(main).queryByRole("link", { name: "Create class" }),
      ).not.toBeInTheDocument();
    });

    it("shows creation-paused notice for active managers and hides Create class", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-10T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [makeClass("cls-101", { title: "Automata 1" })],
        }),
        launchStatus: {
          ...SELF_SERVICE_OPEN,
          classCreationOpen: false,
        },
      });

      const main = await screen.findByRole("main");
      expect(
        await within(main).findByText(/New classes are temporarily paused/i),
      ).toBeInTheDocument();
      expect(
        within(main).getByText("1 of 2 class slots used"),
      ).toBeInTheDocument();
      expect(
        within(main).queryByRole("link", { name: "Create class" }),
      ).not.toBeInTheDocument();
    });
  });

  describe("/classes/new acknowledgment, retries, blocked states, and dirty wizard", () => {
    it("acknowledges once, retries uncertain failures with the exact same operation ID, refreshes workspace, and shows the wizard", async () => {
      const user = userEvent.setup();
      let activated = false;
      let attempts = 0;

      const { classesGateway } = await renderApp({
        path: "/classes/new",
        load: async () =>
          makeWorkspace(
            activated
              ? {
                  canCreate: true,
                  managerAccess: {
                    status: "active",
                    classAllowance: 2,
                    activatedAt: "2026-12-31T08:00:00Z",
                    responsibilityVersion: RESPONSIBILITY_VERSION,
                  },
                }
              : {},
          ),
        command: async (action) => {
          if (action === "activate_manager_access") {
            attempts += 1;
            if (attempts === 1) {
              throw new Error("Transient transport failure");
            }
            activated = true;
            return { id: USER_ID, state: "active" };
          }
          return { id: "ok" };
        },
      });

      expect(
        await screen.findByRole("heading", { name: "Before you create a class" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Manage only classes you are authorized to handle/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Protect classmates’ information/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Keep attendance records accurate/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Get each classmate’s consent before entering their name/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Share attendance reports only with the professor/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /Read the privacy notice/i }),
      ).toHaveAttribute("href", "/privacy");

      const submitBtn = screen.getByRole("button", {
        name: "Continue to class setup",
      });
      expect(submitBtn).toBeDisabled();

      await user.click(screen.getByRole("checkbox"));
      expect(submitBtn).toBeEnabled();
      await user.click(submitBtn);

      // First attempt fails with uncertain failure message
      expect(await screen.findByRole("alert")).toHaveTextContent(
        /The action was not confirmed/,
      );
      const retryBtn = screen.getByRole("button", {
        name: "Retry confirmation",
      });
      await user.click(retryBtn);

      // Wizard opens after workspace refresh without navigation
      expect(await screen.findByText(/1 of 4 · Details/)).toBeInTheDocument();

      const calls = vi.mocked(classesGateway.command).mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[0]![0]).toBe("activate_manager_access");
      expect(calls[0]![1]).toEqual({
        responsibility_version: RESPONSIBILITY_VERSION,
        notice_version: PRIVACY_NOTICE_VERSION,
      });
      expect(calls[1]![2]).toBe(calls[0]![2]);
    });

    it("renders each non-creating state explanation on /classes/new", async () => {
      const cases: Array<{
        name: string;
        workspace: WorkspaceData;
        launchStatus: LaunchStatus;
        expectedHeading: RegExp;
      }> = [
        {
          name: "at-limit",
          workspace: makeWorkspace({
            canCreate: true,
            managerAccess: {
              status: "active",
              classAllowance: 2,
              activatedAt: "2026-12-30T00:00:00Z",
              responsibilityVersion: RESPONSIBILITY_VERSION,
            },
            classes: [makeClass("c1"), makeClass("c2")],
          }),
          launchStatus: SELF_SERVICE_OPEN,
          expectedHeading: /Class slot limit reached/i,
        },
        {
          name: "suspended",
          workspace: makeWorkspace({
            managerAccess: {
              status: "suspended",
              classAllowance: 2,
              activatedAt: "2026-12-30T00:00:00Z",
              responsibilityVersion: RESPONSIBILITY_VERSION,
            },
          }),
          launchStatus: SELF_SERVICE_OPEN,
          expectedHeading: /Class management is unavailable/i,
        },
        {
          name: "creation-paused",
          workspace: makeWorkspace({
            canCreate: true,
            managerAccess: {
              status: "active",
              classAllowance: 2,
              activatedAt: "2026-12-30T00:00:00Z",
              responsibilityVersion: RESPONSIBILITY_VERSION,
            },
          }),
          launchStatus: { ...SELF_SERVICE_OPEN, classCreationOpen: false },
          expectedHeading: /New classes are paused/i,
        },
        {
          name: "access-paused",
          workspace: makeWorkspace({
            managerAccessOpen: false,
          }),
          launchStatus: SELF_SERVICE_OPEN,
          expectedHeading: /Beadle access is paused/i,
        },
        {
          name: "apply-instead",
          workspace: makeWorkspace(),
          launchStatus: {
            applicationsOpen: true,
            appHold: false,
            activationOpen: false,
            classCreationOpen: true,
          },
          expectedHeading: /Beadle access required/i,
        },
      ];

      for (const testCase of cases) {
        const rendered = await renderApp({
          path: "/classes/new",
          workspace: testCase.workspace,
          launchStatus: testCase.launchStatus,
        });
        expect(
          await screen.findByRole("heading", { name: testCase.expectedHeading }),
          `state ${testCase.name}`,
        ).toBeInTheDocument();
        expect(screen.queryByLabelText("Class title")).not.toBeInTheDocument();
        rendered.view.unmount();
      }
    });

    it("keeps a dirty wizard mounted when a background refetch closes class creation", async () => {
      const user = userEvent.setup();
      const { queryClient, setLaunchStatus } = await renderApp({
        path: "/classes/new",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-30T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      const titleInput = await screen.findByLabelText("Class title");
      await user.type(titleInput, "Draft Automata Class");

      setLaunchStatus({ ...SELF_SERVICE_OPEN, classCreationOpen: false });
      await act(async () => {
        await queryClient.invalidateQueries({ queryKey: ["launch-status"] });
      });

      expect(screen.getByLabelText("Class title")).toHaveValue(
        "Draft Automata Class",
      );
      expect(
        screen.queryByRole("heading", { name: /New classes are paused/i }),
      ).not.toBeInTheDocument();
    });
  });

  describe("/apply self-service and suspended states", () => {
    it("shows the self-service path on /apply when activation is open and user has no manager row", async () => {
      await renderApp({
        path: "/apply",
        workspace: makeWorkspace(),
        launchStatus: SELF_SERVICE_OPEN,
      });

      expect(
        await screen.findByRole("heading", { name: /Class management access/i }),
      ).toBeInTheDocument();
      expect(screen.getByText(/No application needed/i)).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /Create a class/i }),
      ).toHaveAttribute("href", "/classes/new");
      await waitFor(() =>
        expect(document.title).toBe("Class management access | Beadles++"),
      );
    });

    it("lets a user with a pending application start immediately when activation is open", async () => {
      await renderApp({
        path: "/apply",
        workspace: makeWorkspace({
          application: {
            id: "app-pending-1",
            user_id: USER_ID,
            applicant_email: USER_EMAIL,
            applicant_name: "Cruz, Amihan",
            referral_source: null,
            status: "pending",
            notice_version: PRIVACY_NOTICE_VERSION,
            submitted_at: "2026-12-20T03:00:00Z",
            reviewed_at: null,
          },
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      expect(
        await screen.findByText(/do not need to wait for your pending request/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /Create a class/i }),
      ).toHaveAttribute("href", "/classes/new");
    });

    it("shows a neutral message with support contact to suspended users on /apply", async () => {
      await renderApp({
        path: "/apply",
        workspace: makeWorkspace({
          managerAccess: {
            status: "suspended",
            classAllowance: 2,
            activatedAt: "2026-12-10T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      expect(
        await screen.findByText(/Class management is unavailable/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: DEFAULT_PRIVACY_CONTACT }),
      ).toHaveAttribute("href", `mailto:${DEFAULT_PRIVACY_CONTACT}`);
      expect(
        screen.queryByRole("link", { name: /Create a class/i }),
      ).not.toBeInTheDocument();
    });

    it("shows signed-out self-service prompt on /apply when activation is open even if manual applications are closed", async () => {
      await renderApp({
        path: "/apply",
        signedIn: false,
        launchStatus: SELF_SERVICE_OPEN,
      });

      expect(
        await screen.findByRole("heading", { name: "Start managing classes" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", {
          name: /Continue with university Google account/i,
        }),
      ).toBeEnabled();
      expect(
        screen.queryByText(/Early access applications are currently closed/i),
      ).not.toBeInTheDocument();
    });
  });

  describe("PR #30 review regressions", () => {
    function setOnline(online: boolean) {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
      act(() => {
        onlineManager.setOnline(online);
        window.dispatchEvent(new Event(online ? "online" : "offline"));
      });
    }

    it("keeps gated /classes/new screens mounted while offline and preserves activation checkbox + retry operation ID across offline/online", async () => {
      const gatedCases: Array<{
        name: string;
        workspace: WorkspaceData;
        launchStatus: LaunchStatus;
        expectedHeading: RegExp;
      }> = [
        {
          name: "needs-acknowledgment",
          workspace: makeWorkspace(),
          launchStatus: SELF_SERVICE_OPEN,
          expectedHeading: /Before you create a class/i,
        },
        {
          name: "at-limit",
          workspace: makeWorkspace({
            canCreate: true,
            managerAccess: {
              status: "active",
              classAllowance: 2,
              activatedAt: "2026-12-30T00:00:00Z",
              responsibilityVersion: RESPONSIBILITY_VERSION,
            },
            classes: [makeClass("c1"), makeClass("c2")],
          }),
          launchStatus: SELF_SERVICE_OPEN,
          expectedHeading: /Class slot limit reached/i,
        },
        {
          name: "suspended",
          workspace: makeWorkspace({
            managerAccess: {
              status: "suspended",
              classAllowance: 2,
              activatedAt: "2026-12-30T00:00:00Z",
              responsibilityVersion: RESPONSIBILITY_VERSION,
            },
          }),
          launchStatus: SELF_SERVICE_OPEN,
          expectedHeading: /Class management is unavailable/i,
        },
        {
          name: "creation-paused",
          workspace: makeWorkspace({
            canCreate: true,
            managerAccess: {
              status: "active",
              classAllowance: 2,
              activatedAt: "2026-12-30T00:00:00Z",
              responsibilityVersion: RESPONSIBILITY_VERSION,
            },
          }),
          launchStatus: { ...SELF_SERVICE_OPEN, classCreationOpen: false },
          expectedHeading: /New classes are paused/i,
        },
        {
          name: "access-paused",
          workspace: makeWorkspace({ managerAccessOpen: false }),
          launchStatus: SELF_SERVICE_OPEN,
          expectedHeading: /Beadle access is paused/i,
        },
        {
          name: "apply-instead",
          workspace: makeWorkspace(),
          launchStatus: {
            applicationsOpen: true,
            appHold: false,
            activationOpen: false,
            classCreationOpen: true,
          },
          expectedHeading: /Beadle access required/i,
        },
      ];

      for (const testCase of gatedCases) {
        setOnline(true);
        const rendered = await renderApp({
          path: "/classes/new",
          workspace: testCase.workspace,
          launchStatus: testCase.launchStatus,
        });
        expect(
          await screen.findByRole("heading", { name: testCase.expectedHeading }),
          `online ${testCase.name}`,
        ).toBeInTheDocument();

        setOnline(false);
        expect(
          screen.getByRole("heading", { name: testCase.expectedHeading }),
          `offline ${testCase.name}`,
        ).toBeInTheDocument();
        expect(screen.queryByLabelText("Class title")).not.toBeInTheDocument();
        rendered.view.unmount();
      }

      // Uncertain activation failure -> offline -> online -> retry uses exact same operation ID
      setOnline(true);
      const user = userEvent.setup();
      let activated = false;
      let attempts = 0;
      const { classesGateway } = await renderApp({
        path: "/classes/new",
        load: async () =>
          makeWorkspace(
            activated
              ? {
                  canCreate: true,
                  managerAccess: {
                    status: "active",
                    classAllowance: 2,
                    activatedAt: "2026-12-31T08:00:00Z",
                    responsibilityVersion: RESPONSIBILITY_VERSION,
                  },
                }
              : {},
          ),
        command: async (action) => {
          if (action === "activate_manager_access") {
            attempts += 1;
            if (attempts === 1) throw new Error("Network drop");
            activated = true;
            return { id: USER_ID, state: "active" };
          }
          return { id: "ok" };
        },
      });

      const checkbox = await screen.findByRole("checkbox");
      await user.click(checkbox);
      await user.click(
        screen.getByRole("button", { name: "Continue to class setup" }),
      );
      expect(await screen.findByRole("alert")).toHaveTextContent(
        /The action was not confirmed/,
      );

      setOnline(false);
      expect(
        screen.getByRole("heading", { name: "Before you create a class" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("checkbox")).toBeChecked();
      expect(screen.queryByLabelText("Class title")).not.toBeInTheDocument();

      setOnline(true);
      await user.click(
        screen.getByRole("button", { name: "Retry confirmation" }),
      );
      expect(await screen.findByText(/1 of 4 · Details/)).toBeInTheDocument();
      const calls = vi.mocked(classesGateway.command).mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[1]![2]).toBe(calls[0]![2]);
    });

    it("shows honest launch-status failure with retry on /apply for both managers and non-managers", async () => {
      const user = userEvent.setup();
      // Active manager: shows link to classes + honest could-not-check message, not creation paused
      const mgr = await renderApp({
        path: "/apply",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-30T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
        }),
        launchStatusError: new Error("Launch status could not be checked."),
      });
      expect(
        await screen.findByText(/could not check/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Check again|Try again/i }),
      ).toBeEnabled();
      expect(
        screen.getByRole("link", { name: /Go to classes/i }),
      ).toHaveAttribute("href", "/classes");
      expect(screen.queryByText(/temporarily paused/i)).not.toBeInTheDocument();
      mgr.view.unmount();

      // Signed-in user without a manager row: does not silently get the manual application form
      const noRow = await renderApp({
        path: "/apply",
        workspace: makeWorkspace(),
        launchStatus: { ...SELF_SERVICE_OPEN, applicationsOpen: true },
        launchStatusError: new Error("Launch status could not be checked."),
      });
      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: /Could not check class management availability/i,
        }),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText(/Full name/i)).not.toBeInTheDocument();
      noRow.setLaunchStatus(SELF_SERVICE_OPEN);
      await user.click(screen.getByRole("button", { name: /Check again/i }));
      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: /No application needed/i,
        }),
      ).toBeInTheDocument();
      noRow.view.unmount();

      // Signed-out visitor: shows honest could-not-check message instead of manual form or closed notice
      const signedOut = await renderApp({
        path: "/apply",
        signedIn: false,
        launchStatus: { ...SELF_SERVICE_OPEN, applicationsOpen: true },
        launchStatusError: new Error("Launch status could not be checked."),
      });
      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: /Could not check class management availability/i,
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/Step 1\. Verify your @adnu\.edu\.ph account/i),
      ).not.toBeInTheDocument();
      signedOut.view.unmount();
    });

    it("keeps slot usage and at-limit explanation visible on My Classes when filters hide managed classes", async () => {
      const user = userEvent.setup();
      await renderApp({
        path: "/classes",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-30T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [
            makeClass("cls-101", { title: "Automata 1" }),
            makeClass("cls-102", { title: "Software Engineering" }),
            makeClass("cls-103", {
              main_beadle_id: "other-beadle",
              title: "Discrete Structures",
            }),
          ],
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      const main = await screen.findByRole("main");
      await within(main).findByText("Automata 1");

      // Filter by Enrolled so Managing cards are hidden
      await user.click(within(main).getByRole("button", { name: "Enrolled" }));
      expect(
        within(main).getByText("2 of 2 class slots used"),
      ).toBeInTheDocument();
      expect(
        within(main).getByText(/Archiving a finished class frees a slot/i),
      ).toBeInTheDocument();

      // Search for a non-matching query
      await user.click(within(main).getByRole("button", { name: "All" }));
      await user.type(
        within(main).getByRole("searchbox", { name: "Search classes" }),
        "zzzz-no-match",
      );
      expect(
        within(main).getByText("2 of 2 class slots used"),
      ).toBeInTheDocument();
      expect(
        within(main).getByText(/Archiving a finished class frees a slot/i),
      ).toBeInTheDocument();
    });

    it("treats changed semester, school year, term months, and units as dirty so the wizard stays mounted and warns on leave", async () => {
      const user = userEvent.setup();
      const { queryClient, setLaunchStatus } = await renderApp({
        path: "/classes/new",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-30T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      await screen.findByLabelText("Class title");
      await user.click(screen.getByRole("combobox", { name: "Semester" }));
      await user.click(screen.getByRole("option", { name: "Second semester" }));

      setLaunchStatus({ ...SELF_SERVICE_OPEN, classCreationOpen: false });
      await act(async () => {
        await queryClient.invalidateQueries({ queryKey: ["launch-status"] });
      });

      // Wizard stays mounted even though creation closed in the background
      expect(screen.getByRole("combobox", { name: "Semester" })).toHaveTextContent(
        "Second semester",
      );
      expect(
        screen.queryByRole("heading", { name: /New classes are paused/i }),
      ).not.toBeInTheDocument();

      // Leaving prompts discard confirmation
      await user.click(screen.getByRole("button", { name: "Back to classes" }));
      expect(
        await screen.findByRole("alertdialog", { name: "Discard class setup?" }),
      ).toBeInTheDocument();
    });

    it("never flashes the manual application page while a signed-out launch check loads, fails or retries", async () => {
      const user = userEvent.setup();
      const app = await renderApp({
        path: "/apply",
        signedIn: false,
        launchStatus: { ...SELF_SERVICE_OPEN, applicationsOpen: true },
        launchStatusError: new Error("Launch status could not be checked."),
      });
      expect(
        await screen.findByRole("heading", { level: 1, name: "Class management access" }),
      ).toBeInTheDocument();
      expect(await screen.findByRole("button", { name: "Check again" })).toBeEnabled();

      let finish: (status: LaunchStatus) => void = () => {};
      vi.mocked(app.classesGateway.launchStatus!).mockImplementation(
        () => new Promise((resolve) => { finish = resolve; }),
      );
      await user.click(screen.getByRole("button", { name: "Check again" }));
      expect(await screen.findByRole("button", { name: "Checking…" })).toBeDisabled();
      expect(screen.queryByText("Request beadle access")).not.toBeInTheDocument();
      act(() => finish(SELF_SERVICE_OPEN));
      expect(
        await screen.findByRole("heading", { level: 1, name: "Start managing classes" }),
      ).toBeInTheDocument();
    });

    it("shows a neutral screen with a way back during the first signed-out launch check", async () => {
      const app = await renderApp({ path: "/", signedIn: false, launchStatus: { ...SELF_SERVICE_OPEN, applicationsOpen: true } });
      app.view.unmount();
      app.queryClient.clear();
      vi.mocked(app.classesGateway.launchStatus!).mockImplementation(() => new Promise(() => {}));
      const router = makeRouter();
      router.update({ history: createMemoryHistory({ initialEntries: ["/apply"] }) });
      render(
        <QueryClientProvider client={app.queryClient}>
          <AuthContext.Provider value={app.controller}>
            <ClassesContext.Provider value={app.classesGateway}>
              <RouterProvider router={router} />
            </ClassesContext.Provider>
          </AuthContext.Provider>
        </QueryClientProvider>,
      );
      expect(await screen.findByText("Checking availability…")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Back to Beadles++" })).toBeInTheDocument();
      expect(screen.queryByText("Request beadle access")).not.toBeInTheDocument();
    });

    it("keeps the self-service page when a later launch check fails", async () => {
      const app = await renderApp({ path: "/apply", signedIn: false });
      await screen.findByRole("heading", { level: 1, name: "Start managing classes" });
      vi.mocked(app.classesGateway.launchStatus!).mockRejectedValue(new Error("offline"));
      await act(() => app.queryClient.refetchQueries({ queryKey: ["launch-status"] }));
      await waitFor(() =>
        expect(app.queryClient.getQueryState(["launch-status"])?.status).toBe("error"),
      );
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Start managing classes");
    });

    it("keeps account switching available when an auth error and a launch-status failure coincide", async () => {
      await renderApp({
        path: "/apply",
        authGateway: {
          ...makeAuthGateway(true),
          getUser: async () => {
            throw new Error("Wrong Google account.");
          },
        },
        launchStatusError: new Error("Launch status could not be checked."),
      });
      expect(await screen.findByRole("button", { name: "Check again" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Try another account" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Sign out / clear session" })).toBeEnabled();
    });

    it.each([
      ["active", null],
      ["active", "pending"],
      ["active", "denied"],
      ["suspended", null],
    ] as const)(
      "never asks an existing %s manager (application: %s) to apply during the global manager pause",
      async (status, applicationStatus) => {
        const setup = {
          workspace: makeWorkspace({
            application: applicationStatus && {
              id: "app-1",
              user_id: USER_ID,
              applicant_email: USER_EMAIL,
              applicant_name: "Synthetic Manager",
              referral_source: null,
              notice_version: PRIVACY_NOTICE_VERSION,
              status: applicationStatus,
              submitted_at: "2026-12-01T00:00:00Z",
              reviewed_at: null,
            },
            managerAccessOpen: false,
            managerAccess: {
              status,
              classAllowance: 2,
              activatedAt: "2026-12-10T00:00:00Z",
              responsibilityVersion: RESPONSIBILITY_VERSION,
            },
          }),
          launchStatus: { ...SELF_SERVICE_OPEN, applicationsOpen: true, activationOpen: false },
        };
        const apply = await renderApp({ path: "/apply", ...setup });
        expect(
          await screen.findByRole("heading", {
            level: 2,
            name: status === "active" ? "Your beadle access is paused" : "Class management is unavailable",
          }),
        ).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Class management access");
        expect(screen.queryByLabelText(/Full name/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Submit your name|manual review|not approved/i)).not.toBeInTheDocument();
        apply.view.unmount();

        await renderApp({ path: "/classes", ...setup });
        expect(
          await screen.findByText(
            status === "active" ? "Beadle manager access is currently paused" : "Class management is currently unavailable for this account",
          ),
        ).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /Request beadle access/i })).not.toBeInTheDocument();
      },
    );

    it("keeps an approved manager's stored decision reachable during the global manager pause", async () => {
      const setup = {
        workspace: makeWorkspace({
          managerAccessOpen: false,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-10T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          application: {
            id: "app-1",
            user_id: USER_ID,
            applicant_email: USER_EMAIL,
            applicant_name: "Synthetic Manager",
            referral_source: null,
            notice_version: PRIVACY_NOTICE_VERSION,
            status: "approved",
            submitted_at: "2026-12-01T00:00:00Z",
            reviewed_at: "2026-12-02T00:00:00Z",
          },
        }),
      };
      const apply = await renderApp({ path: "/apply", ...setup });
      expect(
        await screen.findByText("Your request was approved. Beadle access is currently paused."),
      ).toBeInTheDocument();
      apply.view.unmount();
      await renderApp({ path: "/classes", ...setup });
      expect(await screen.findByRole("link", { name: /View status/i })).toHaveAttribute("href", "/apply");
    });

    it("shows the suspended message (never the application form) during global manager pause on /apply", async () => {
      await renderApp({
        path: "/apply",
        workspace: makeWorkspace({
          canCreate: false,
          managerAccessOpen: false,
          managerAccess: {
            status: "suspended",
            classAllowance: 2,
            activatedAt: "2026-12-10T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
        }),
        launchStatus: {
          applicationsOpen: true,
          appHold: false,
          activationOpen: false,
          classCreationOpen: false,
        },
      });

      expect(
        await screen.findByText(/Class management is unavailable/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: DEFAULT_PRIVACY_CONTACT }),
      ).toHaveAttribute("href", `mailto:${DEFAULT_PRIVACY_CONTACT}`);
      expect(screen.queryByLabelText(/Full name/i)).not.toBeInTheDocument();
    });

    it("shows AtLimitPanel with h2 and Sign out on /apply for an active manager at limit even when activation is closed", async () => {
      await renderApp({
        path: "/apply",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-30T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [makeClass("c1"), makeClass("c2")],
        }),
        launchStatus: {
          applicationsOpen: false,
          appHold: false,
          activationOpen: false,
          classCreationOpen: true,
        },
      });

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: /Class slot limit reached/i,
        }),
      ).toBeInTheDocument();
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(
        screen.getByRole("button", { name: /Sign out/i }),
      ).toBeInTheDocument();
    });

    it("tells managers above a lowered allowance how many classes must be archived before creating another", async () => {
      await renderApp({
        path: "/classes",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-12-30T00:00:00Z",
            responsibilityVersion: RESPONSIBILITY_VERSION,
          },
          classes: [
            makeClass("c1", { title: "Class 1" }),
            makeClass("c2", { title: "Class 2" }),
            makeClass("c3", { title: "Class 3" }),
            makeClass("c4", { title: "Class 4" }),
          ],
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      const main = await screen.findByRole("main");
      expect(
        await within(main).findByText("4 of 2 class slots used"),
      ).toBeInTheDocument();
      expect(
        within(main).getByText(/Archive 3 finished classes before creating another/i),
      ).toBeInTheDocument();
    });

    it("preserves /apply intent when clicking Try another account after an auth error", async () => {
      const user = userEvent.setup();
      const beginSignIn = vi.fn(async () => undefined);
      const signOut = vi.fn(async () => undefined);
      const errorAuthGateway: AuthGateway = {
        onChange: () => () => {},
        getUser: async () => {
          throw new Error("Wrong Google account.");
        },
        eligibleProfile: async () => false,
        beginSignIn,
        exchangeCode: async () => {},
        signOut,
      };

      await renderApp({
        path: "/apply",
        authGateway: errorAuthGateway,
        launchStatus: SELF_SERVICE_OPEN,
      });

      await screen.findByRole("heading", { level: 1, name: "Start managing classes" });
      await user.click(screen.getByRole("button", { name: "Try another account" }));

      await waitFor(() => expect(beginSignIn).toHaveBeenCalledTimes(1));
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(hasApplyIntent()).toBe(true);
    });

    it("uses first-time wording without 'first class' when an active manager has null responsibilityVersion, and 'updated' wording only for an older non-null version", async () => {
      const nullVer = await renderApp({
        path: "/classes/new",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: null,
            responsibilityVersion: null,
          },
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      expect(
        await screen.findByRole("heading", { name: "Before you create a class" }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/first class/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/updated/i)).not.toBeInTheDocument();
      nullVer.view.unmount();

      await renderApp({
        path: "/classes/new",
        workspace: makeWorkspace({
          canCreate: true,
          managerAccess: {
            status: "active",
            classAllowance: 2,
            activatedAt: "2026-11-01T00:00:00Z",
            responsibilityVersion: "2026-01-01",
          },
        }),
        launchStatus: SELF_SERVICE_OPEN,
      });

      expect(
        await screen.findByRole("heading", {
          name: "Review updated responsibilities",
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { level: 2, name: "Beadle responsibilities" }),
      ).toBeInTheDocument();
    });

    it("keeps role='alert' outside aria-live and scopes inline AtLimitPanel live region to text only", async () => {
      const { AtLimitPanel } = await import("@/features/classes/access");
      const { container } = render(
        <AtLimitPanel
          variant="inline"
          usedSlots={2}
          classAllowance={2}
          requestAction={<button type="button">Request extra slots</button>}
        />,
      );
      const status = within(container).getByRole("status");
      expect(status).toHaveTextContent(/Class slot limit reached/i);
      const slot = container.querySelector('[data-slot="capacity-request-action"]');
      expect(slot).not.toBeNull();
      expect(status.contains(slot)).toBe(false);
    });
  });
});
