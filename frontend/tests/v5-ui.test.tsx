import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRouter } from "@/app/router";
import {
  AttendanceContext,
  type AttendanceGateway,
} from "@/features/attendance/gateway";
import type { AttendanceData } from "@/features/attendance/model";
import { AttendanceReportDialog } from "@/features/attendance/report-dialog";
import {
  resetPdfNoticeDismissal,
} from "@/features/attendance/report-pdf";
import * as reportPdfModule from "@/features/attendance/report-pdf";
import { AuthContext } from "@/features/auth/context";
import { AuthController } from "@/features/auth/controller";
import type { AuthGateway } from "@/features/auth/gateway";
import { ClassesContext } from "@/features/classes/context";
import type {
  ClassesGateway,
  ClassRecord,
  CommandResult,
  WorkspaceData,
} from "@/features/classes/gateway";
import {
  DEFAULT_PRIVACY_CONTACT,
  PDF_NOTICE_VERSION,
  PRIVACY_NOTICE_VERSION,
} from "@/features/classes/model";
import {
  DEVELOPER_GITHUB_URL,
  isLaunchHoldBypassPath,
  isLaunchHoldOperator,
} from "@/lib/launch-hold";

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
  resetPdfNoticeDismissal(undefined, PDF_NOTICE_VERSION);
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

function signedInAuthGateway(userId: string, email: string): AuthGateway {
  return {
    onChange: () => () => {},
    getUser: async () =>
      ({ id: userId, email, app_metadata: { provider: "google" } }) as User,
    eligibleProfile: async () => true,
    beginSignIn: async () => {},
    exchangeCode: async () => {},
    signOut: async () => {},
  };
}

async function renderApp({
  path,
  userId = "user-beadle",
  email = "beadle.synthetic@adnu.edu.ph",
  workspace,
  attendance,
  onClassCommand,
  launchStatus,
}: {
  launchStatus?: { applicationsOpen: boolean; appHold: boolean };
  path: string;
  userId?: string;
  email?: string;
  workspace: WorkspaceData;
  attendance?: AttendanceData;
  onClassCommand?: (action: string, input: Record<string, unknown>) => Promise<CommandResult>;
}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const controller = new AuthController(signedInAuthGateway(userId, email), queryClient);
  await controller.refresh();
  const classesGateway: ClassesGateway = {
    applicationsOpen: async () => true,
    ...(launchStatus ? { launchStatus: async () => launchStatus } : {}),
    load: vi.fn(async () => workspace),
    command: vi.fn(async (action, input) =>
      onClassCommand ? onClassCommand(action, input) : { id: "ok" },
    ),
  };
  const attendanceGateway: AttendanceGateway = {
    load: vi.fn(async () =>
      attendance ?? {
        serverTime: "2026-12-02T08:00:00Z",
        sessions: [],
        drafts: [],
        records: [],
        corrections: [],
        snapshots: [],
        contact: null,
        rosterRevision: 1,
        enrollments: [],
      },
    ),
    command: vi.fn(async () => ({ id: "ok" })),
  };
  const router = makeRouter();
  router.update({ history: createMemoryHistory({ initialEntries: [path] }) });
  const rendered = render(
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
  return { classesGateway, attendanceGateway, unmount: rendered.unmount };
}

const realClass: ClassRecord = {
  id: "cls-real",
  main_beadle_id: "user-beadle",
  title: "Automata 1",
  code: "CSMC313",
  section: "ZC32Am",
  term: "First semester 2026-2027",
  semester: "first",
  school_year: "2026-2027",
  units: 3,
  timezone: "Asia/Manila",
  archived_at: null,
  revision: 2,
  roster_revision: 1,
  record_kind: "real",
  term_start_month: "2026-08-01",
  term_end_month: "2026-12-01",
  delete_after: "2027-03-31",
  total_course_minutes: 3240,
};

describe("V5 public launch UI workflows", () => {
  it("renders finalized public-launch privacy notice with the current version, copyable consent message, and private no-account contact", async () => {
    await renderApp({
      path: "/privacy",
      workspace: {
        canCreate: false,
        classes: [],
        enrollments: [],
        requests: [],
        invites: [],
        consentVersion: PRIVACY_NOTICE_VERSION,
      },
    });
    expect(await screen.findByText(`Notice version ${PRIVACY_NOTICE_VERSION}`)).toBeInTheDocument();
    expect(screen.queryByText(/Closed beta uses fictional attendance records/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: DEFAULT_PRIVACY_CONTACT })).toHaveAttribute(
      "href",
      `mailto:${DEFAULT_PRIVACY_CONTACT}`,
    );
    expect(screen.getByRole("button", { name: /Copy.*message/i })).toBeInTheDocument();
  });

  it("shows read-only deletion date on EditClassPage and requires consent attestation when adding students", async () => {
    const user = userEvent.setup();
    const { classesGateway } = await renderApp({
      path: "/classes/cls-real/edit",
      workspace: {
        canCreate: true,
        classes: [realClass],
        enrollments: [
          {
            id: "enr-1",
            class_id: "cls-real",
            roster_name: "Cruz, Amihan",
            linked_user_id: null,
            eligible_from: "-infinity",
            eligible_until: null,
          },
        ],
        requests: [],
        invites: [],
        patterns: [
          {
            id: "pat-1",
            class_id: "cls-real",
            weekdays: [1, 3],
            start_time: "09:00:00",
            end_time: "10:30:00",
            position: 0,
          },
        ],
        consentVersion: PRIVACY_NOTICE_VERSION,
      },
    });

    expect(await screen.findByText(/March 31, 2027/)).toBeInTheDocument();
    // Adding a student without checking informed consent attestation is blocked
    await user.type(screen.getByLabelText("Surname"), "Santos");
    await user.type(screen.getByLabelText("Given name"), "Laya");
    await user.click(screen.getByRole("button", { name: "Add to class list" }));
    expect(classesGateway.command).not.toHaveBeenCalled();

    // Checking consent attestation sends add_roster with consent_attested & notice_version
    await user.click(
      screen.getByRole("checkbox", {
        name: /I shared the privacy notice and obtained informed consent/i,
      }),
    );
    await user.click(screen.getByRole("button", { name: "Add to class list" }));
    await waitFor(() =>
      expect(classesGateway.command).toHaveBeenCalledWith(
        "add_roster",
        {
          class_id: "cls-real",
          names: ["Santos, Laya"],
          consent_attested: true,
          notice_version: PRIVACY_NOTICE_VERSION,
        },
        expect.any(String),
      ),
    );
  });

  it("does not warn about unsaved edits on EditClassPage when only the connection dropped", async () => {
    await renderApp({
      path: "/classes/cls-real/edit",
      workspace: {
        canCreate: true,
        classes: [realClass],
        enrollments: [],
        requests: [],
        invites: [],
        patterns: [],
        consentVersion: PRIVACY_NOTICE_VERSION,
      },
    });
    const save = await screen.findByRole("button", { name: "Save changes" });
    const unloadIsBlocked = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    try {
      Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
      act(() => void window.dispatchEvent(new Event("offline")));
      expect(save).toBeDisabled();
      expect(save).toHaveTextContent("Save changes");
      expect(unloadIsBlocked()).toBe(false);
      fireEvent.change(screen.getByLabelText("Surname"), { target: { value: "Santos" } });
      expect(unloadIsBlocked()).toBe(true);
    } finally {
      Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
      act(() => void window.dispatchEvent(new Event("online")));
    }
  });

  it("renders synthetic_beta badge on EditClassPage without guessing retention dates", async () => {
    const betaClass: ClassRecord = {
      ...realClass,
      id: "cls-beta",
      record_kind: "synthetic_beta",
      term_start_month: null,
      term_end_month: null,
      delete_after: null,
      total_course_minutes: null,
    };
    await renderApp({
      path: "/classes/cls-beta/edit",
      workspace: {
        canCreate: true,
        classes: [betaClass],
        enrollments: [],
        requests: [],
        invites: [],
        patterns: [
          {
            id: "pat-1",
            class_id: "cls-beta",
            weekdays: [1],
            start_time: "09:00:00",
            end_time: "10:00:00",
            position: 0,
          },
        ],
        consentVersion: PRIVACY_NOTICE_VERSION,
      },
    });

    expect(await screen.findAllByText(/Beta practice class/i)).toHaveLength(2);
    expect(screen.queryByText(/March 31, 2027/)).not.toBeInTheDocument();
  });

  it("displays AF indicator on StudentDashboard only after passing 3 absences (4+ including excused)", async () => {
    const makeSession = (id: string, date: string) => ({
      id,
      class_id: "cls-real",
      local_date: date,
      scheduled_time: "09:00:00",
      scheduled_start: `${date}T01:00:00Z`,
      duration_minutes: 90,
      state: "published" as const,
      revision: 2,
      cancellation_reason: null,
      modality: "f2f" as const,
      pattern_id: null,
    });

    const fourSessions = [
      makeSession("s1", "2026-10-01"),
      makeSession("s2", "2026-10-03"),
      makeSession("s3", "2026-10-06"),
      makeSession("s4", "2026-10-08"),
    ];

    const workspace = {
      canCreate: false,
      classes: [realClass],
      enrollments: [
        {
          id: "enr-student",
          class_id: "cls-real",
          roster_name: "Cruz, Amihan",
          linked_user_id: "user-student",
          eligible_from: "-infinity",
          eligible_until: null,
        },
      ],
      requests: [],
      invites: [],
      consentVersion: PRIVACY_NOTICE_VERSION,
    };

    // 3 absences (including 1 excused): AF indicator MUST NOT be shown
    const withinLimit = await renderApp({
      path: "/classes/cls-real",
      userId: "user-student",
      email: "student.synthetic@adnu.edu.ph",
      workspace,
      attendance: {
        serverTime: "2026-12-02T08:00:00Z",
        sessions: fourSessions.slice(0, 3),
        drafts: [],
        snapshots: fourSessions.slice(0, 3).map((s) => ({
          session_id: s.id,
          enrollment_id: "enr-student",
          roster_name: "Cruz, Amihan",
        })),
        records: [
          { session_id: "s1", enrollment_id: "enr-student", mark: "A", excused: false },
          { session_id: "s2", enrollment_id: "enr-student", mark: "A", excused: true },
          { session_id: "s3", enrollment_id: "enr-student", mark: "A", excused: false },
        ],
        corrections: [],
        contact: null,
        rosterRevision: 1,
        enrollments: [
          { id: "enr-student", roster_name: "Cruz, Amihan", eligible_from: "-infinity", eligible_until: null },
        ],
      },
    });

    expect(await screen.findByText(/Scheduled deletion: March 31, 2027/)).toBeInTheDocument();
    expect(screen.queryByText(/AF candidate/i)).not.toBeInTheDocument();
    withinLimit.unmount();

    // 4 absences (including 1 excused): AF candidate indicator MUST appear
    await renderApp({
      path: "/classes/cls-real",
      userId: "user-student",
      email: "student.synthetic@adnu.edu.ph",
      workspace,
      attendance: {
        serverTime: "2026-12-02T08:00:00Z",
        sessions: fourSessions,
        drafts: [],
        snapshots: fourSessions.map((s) => ({
          session_id: s.id,
          enrollment_id: "enr-student",
          roster_name: "Cruz, Amihan",
        })),
        records: [
          { session_id: "s1", enrollment_id: "enr-student", mark: "A", excused: false },
          { session_id: "s2", enrollment_id: "enr-student", mark: "A", excused: true },
          { session_id: "s3", enrollment_id: "enr-student", mark: "A", excused: false },
          { session_id: "s4", enrollment_id: "enr-student", mark: "A", excused: false },
        ],
        corrections: [],
        contact: null,
        rosterRevision: 1,
        enrollments: [
          { id: "enr-student", roster_name: "Cruz, Amihan", eligible_from: "-infinity", eligible_until: null },
        ],
      },
    });

    expect(await screen.findByText("AF candidate (4+ absences)")).toBeInTheDocument();
    expect(screen.getByText(/4 absences recorded \(1 excused\)/)).toBeInTheDocument();
    expect(screen.getByText(/Your professor determines the final attendance outcome/)).toBeInTheDocument();
    expect(screen.queryByText(/allowable absences/i)).not.toBeInTheDocument();
  });

  it("shows pre-download PDF sharing notice, persists dismissal, and keeps notice reopenable", async () => {
    const user = userEvent.setup();
    const downloadSpy = vi
      .spyOn(reportPdfModule, "downloadAttendancePdf")
      .mockImplementation(() => {});

    const attendance: AttendanceData = {
      serverTime: "2026-12-02T08:00:00Z",
      sessions: [
        {
          id: "s1",
          class_id: "cls-real",
          local_date: "2026-11-15",
          scheduled_time: "09:00:00",
          scheduled_start: "2026-11-15T01:00:00Z",
          duration_minutes: 90,
          state: "published",
          revision: 2,
          cancellation_reason: null,
          modality: "f2f",
          pattern_id: null,
        },
      ],
      drafts: [],
      snapshots: [
        { session_id: "s1", enrollment_id: "enr-1", roster_name: "Cruz, Amihan" },
      ],
      records: [
        { session_id: "s1", enrollment_id: "enr-1", mark: "P", excused: false },
      ],
      corrections: [],
      contact: null,
      rosterRevision: 1,
      enrollments: [
        { id: "enr-1", roster_name: "Cruz, Amihan", eligible_from: "-infinity", eligible_until: null },
      ],
    };

    render(
      <AttendanceReportDialog
        open
        onOpenChange={() => {}}
        userId="beadle-pdf-test"
        cls={realClass}
        patterns={[]}
        attendance={attendance}
        singleSessionId="s1"
      />,
    );

    // First click on Download PDF opens the sharing notice step instead of downloading immediately
    await user.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(downloadSpy).not.toHaveBeenCalled();
    expect(screen.queryByText("Download started")).not.toBeInTheDocument();
    expect(screen.getByText(/Sharing and temporary copies/i)).toBeInTheDocument();

    // Check "don't show again" and confirm download
    await user.click(
      screen.getByRole("checkbox", {
        name: /Don't show this notice again for future downloads/i,
      }),
    );
    await user.click(screen.getByRole("button", { name: "Confirm and download PDF" }));
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Download PDF" })).toHaveTextContent("Download started");

    // Next click on Download PDF downloads directly without showing notice again
    await user.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(downloadSpy).toHaveBeenCalledTimes(2);

    // Sharing notice remains available to reopen anytime
    await user.click(screen.getByRole("button", { name: /Sharing notice/i }));
    expect(screen.getByText(/Sharing and temporary copies/i)).toBeInTheDocument();
  });

  it("keeps public early-access pages available during the workspace hold and allows operator bypass", async () => {
    expect(isLaunchHoldOperator("jfespiritu@adnu.edu.ph")).toBe(true);
    expect(isLaunchHoldOperator("tester@adnu.edu.ph")).toBe(false);
    expect(isLaunchHoldBypassPath("/privacy")).toBe(true);
    expect(isLaunchHoldBypassPath("/auth/callback")).toBe(true);
    expect(isLaunchHoldBypassPath("/")).toBe(true);
    expect(isLaunchHoldBypassPath("/apply")).toBe(true);
    expect(isLaunchHoldBypassPath("/classes")).toBe(false);

    const held = { applicationsOpen: false, appHold: true };
    {
      const minimalWorkspace: WorkspaceData = {
        canCreate: true,
        classes: [],
        enrollments: [],
        requests: [],
        invites: [],
        patterns: [],
        consentVersion: PRIVACY_NOTICE_VERSION,
      };
      const first = await renderApp({
        path: "/classes",
        email: "closed-beta-tester@adnu.edu.ph",
        workspace: minimalWorkspace,
        launchStatus: held,
      });
      expect(
        await screen.findByRole("heading", {
          name: /Beadles\+\+ workspace is temporarily unavailable/i,
        }),
      ).toBeInTheDocument();
      expect(screen.getByText(/closed-beta-tester@adnu\.edu\.ph/i)).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: DEFAULT_PRIVACY_CONTACT }),
      ).toHaveAttribute("href", `mailto:${DEFAULT_PRIVACY_CONTACT}`);
      expect(
        screen.getByRole("link", { name: /github\.com\/Jeyep18/i }),
      ).toHaveAttribute("href", DEVELOPER_GITHUB_URL);
      expect(
        screen.getByRole("link", { name: /Read privacy notice/i }),
      ).toBeInTheDocument();
      first.unmount();

      await renderApp({
        path: "/classes",
        email: "jfespiritu@adnu.edu.ph",
        workspace: minimalWorkspace,
        launchStatus: held,
      });
      expect(await screen.findByText(/Pre-launch hold active:/i)).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", {
          name: /Beadles\+\+ workspace is temporarily unavailable/i,
        }),
      ).not.toBeInTheDocument();
    }
  });

  it("lifts the workspace hold from the server switch without a rebuild", async () => {
    const minimalWorkspace: WorkspaceData = {
      canCreate: true,
      classes: [],
      enrollments: [],
      requests: [],
      invites: [],
      patterns: [],
      consentVersion: PRIVACY_NOTICE_VERSION,
    };
    await renderApp({
      path: "/classes",
      email: "closed-beta-tester@adnu.edu.ph",
      workspace: minimalWorkspace,
      launchStatus: { applicationsOpen: true, appHold: false },
    });
    expect(
      await screen.findByRole("heading", { level: 1 }),
    ).not.toHaveTextContent(/temporarily unavailable/i);
    expect(screen.queryByText(/Pre-launch hold active:/i)).not.toBeInTheDocument();
  });
});
