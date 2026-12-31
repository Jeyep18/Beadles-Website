import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
  workspace = makeWorkspace(),
  launchStatus = SELF_SERVICE_OPEN,
  load,
  command,
}: {
  path: string;
  signedIn?: boolean;
  workspace?: WorkspaceData;
  launchStatus?: LaunchStatus;
  load?: ClassesGateway["load"];
  command?: ClassesGateway["command"];
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const controller = new AuthController(makeAuthGateway(signedIn), queryClient);
  await controller.refresh();

  let currentLaunchStatus = launchStatus;
  const classesGateway: ClassesGateway = {
    applicationsOpen: vi.fn(async () => currentLaunchStatus.applicationsOpen),
    launchStatus: vi.fn(async () => currentLaunchStatus),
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
    setLaunchStatus(next: LaunchStatus) {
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
});
