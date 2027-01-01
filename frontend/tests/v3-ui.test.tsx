import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRouter } from "@/app/router";
import { ConsentGate } from "@/features/account/consent-gate";
import {
  AttendanceContext,
  AttendanceError,
  type AttendanceGateway,
} from "@/features/attendance/gateway";
import { localToday, type AttendanceData } from "@/features/attendance/model";
import { AuthContext } from "@/features/auth/context";
import { AuthController } from "@/features/auth/controller";
import type { AuthGateway } from "@/features/auth/gateway";
import { ClassesContext } from "@/features/classes/context";
import type {
  ClassesGateway,
  CommandResult,
  WorkspaceData,
} from "@/features/classes/gateway";
import { clearInviteIntent } from "@/features/classes/invite-intent";
import {
  isoWeekday,
  PRIVACY_NOTICE_VERSION,
  type Weekday,
} from "@/features/classes/model";

beforeAll(() => {
  if (typeof Element !== "undefined") {
    if (!Element.prototype.hasPointerCapture) {
      Element.prototype.hasPointerCapture = () => false;
    }
    if (!Element.prototype.setPointerCapture) {
      Element.prototype.setPointerCapture = () => {};
    }
    if (!Element.prototype.releasePointerCapture) {
      Element.prototype.releasePointerCapture = () => {};
    }
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }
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

function stubDesktopViewport(isDesktop: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("min-width") ? isDesktop : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

beforeEach(() => {
  clearInviteIntent();
  stubDesktopViewport(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function recentWeekdayDate(targetIsoDay: Weekday, daysBackOffset = 0): string {
  const [y = 2026, m = 11, d = 27] = localToday().split("-").map(Number);
  const cursor = new Date(Date.UTC(y, m - 1, d - daysBackOffset));
  for (let i = 0; i < 7; i++) {
    const iso = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}-${String(cursor.getUTCDate()).padStart(2, "0")}`;
    if (isoWeekday(iso) === targetIsoDay) return iso;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return localToday();
}

function signedInAuthGateway(
  userId: string,
  email = "beadle.synthetic@adnu.edu.ph",
): AuthGateway {
  return {
    onChange: () => () => {},
    getUser: async () =>
      ({
        id: userId,
        email,
        app_metadata: { provider: "google" },
      }) as User,
    eligibleProfile: async () => true,
    beginSignIn: async () => {},
    exchangeCode: async () => {},
    signOut: async () => {},
  };
}

function makeWorkspace(overrides: Partial<WorkspaceData> = {}): WorkspaceData {
  return {
    canCreate: true,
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

function makeAttendanceData(
  overrides: Partial<AttendanceData> = {},
): AttendanceData {
  return {
    serverTime: new Date().toISOString(),
    sessions: [],
    drafts: [],
    records: [],
    corrections: [],
    snapshots: [],
    contact: null,
    contacts: [],
    patterns: [],
    rosterRevision: 1,
    enrollments: [],
    ...overrides,
  };
}

async function renderRoute({
  path,
  userId = "user-manager",
  email = "beadle.synthetic@adnu.edu.ph",
  workspace,
  attendance,
  onClassCommand,
  onAttendanceCommand,
}: {
  path: string;
  userId?: string;
  email?: string;
  workspace: WorkspaceData;
  attendance?: AttendanceData;
  onClassCommand?: ClassesGateway["command"];
  onAttendanceCommand?: AttendanceGateway["command"];
}) {
  const authCache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const controller = new AuthController(
    signedInAuthGateway(userId, email),
    authCache,
  );
  await controller.refresh();

  const classesGateway: ClassesGateway = {
    applicationsOpen: async () => true,
    load: vi.fn(async () => workspace),
    command: vi.fn(
      onClassCommand ??
        (async (): Promise<CommandResult> => ({ id: "cmd-result-1" })),
    ),
  };

  const attendanceGateway: AttendanceGateway = {
    load: vi.fn(async () => attendance ?? makeAttendanceData()),
    command: vi.fn(
      onAttendanceCommand ??
        (async () => ({ id: "session-created-1" })),
    ),
  };

  const router = makeRouter();
  router.update({ history: createMemoryHistory({ initialEntries: [path] }) });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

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
    router,
    controller,
    classesGateway,
    attendanceGateway,
    queryClient,
  };
}

describe("V3 UI screens (synthetic mocked gateways; not hosted acceptance)", () => {
  describe("ClassesHomePage", () => {
    it("pins Managing above Enrolled and filters instantly by search and semester", async () => {
      const user = userEvent.setup();
      const workspace = makeWorkspace({
        canCreate: true,
        classes: [
          {
            id: "cls-enrolled-1",
            main_beadle_id: "other-beadle",
            title: "Discrete Mathematics",
            code: "MATH101",
            section: "ZC11",
            term: "Second semester 2026–2027",
            semester: "second",
            school_year: "2026-2027",
            units: 3,
            timezone: "Asia/Manila",
            archived_at: null,
            revision: 1,
            roster_revision: 1,
          },
          {
            id: "cls-managed-1",
            main_beadle_id: "user-manager",
            title: "Automata 1",
            code: "CSMC313",
            section: "ZC32Am",
            term: "First semester 2026–2027",
            semester: "first",
            school_year: "2026-2027",
            units: 3,
            timezone: "Asia/Manila",
            archived_at: null,
            revision: 1,
            roster_revision: 1,
          },
        ],
        patterns: [
          {
            id: "pat-1",
            class_id: "cls-managed-1",
            weekdays: [1, 3],
            start_time: "09:00:00",
            end_time: "10:30:00",
            position: 0,
          },
        ],
        summaries: [
          {
            class_id: "cls-managed-1",
            role: "manager",
            student_count: 24,
            pending_requests: 2,
            present: null,
            absent: null,
            late: null,
          },
          {
            class_id: "cls-enrolled-1",
            role: "student",
            student_count: null,
            pending_requests: null,
            present: 8,
            absent: 1,
            late: 2,
          },
        ],
      });

      await renderRoute({ path: "/classes", workspace });

      const main = await screen.findByRole("main");
      await within(main).findByText("Automata 1");

      const managingSection = within(main).getByRole("region", {
        name: "Managing",
      });
      const enrolledSection = within(main).getByRole("region", {
        name: "Enrolled",
      });

      // Managing section must appear before Enrolled section in DOM order
      expect(
        managingSection.compareDocumentPosition(enrolledSection) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      expect(within(managingSection).getByText("Automata 1")).toBeInTheDocument();
      expect(within(managingSection).getByText("24 students")).toBeInTheDocument();
      expect(within(managingSection).getByText("2 pending requests")).toBeInTheDocument();
      expect(
        within(enrolledSection).getByText("Discrete Mathematics"),
      ).toBeInTheDocument();
      expect(within(enrolledSection).getByText("Absent 1")).toBeInTheDocument();
      expect(within(enrolledSection).getByText("Late 2")).toBeInTheDocument();

      // Instant search filters immediately
      const searchInput = within(main).getByRole("searchbox", {
        name: "Search classes",
      });
      await user.type(searchInput, "CSMC313");
      expect(within(main).getByText("Automata 1")).toBeInTheDocument();
      expect(
        within(main).queryByText("Discrete Mathematics"),
      ).not.toBeInTheDocument();

      await user.click(
        within(main).getByRole("button", { name: "Clear search" }),
      );
      expect(within(main).getByText("Discrete Mathematics")).toBeInTheDocument();

      // Semester filter narrows to Second semester
      await user.click(
        within(main).getByRole("combobox", { name: "Filter by semester" }),
      );
      await user.click(screen.getByRole("option", { name: "Second" }));
      expect(within(main).queryByText("Automata 1")).not.toBeInTheDocument();
      expect(within(main).getByText("Discrete Mathematics")).toBeInTheDocument();
    });

    it("renders the inline join form in the empty state and submits request_join", async () => {
      const user = userEvent.setup();
      const workspace = makeWorkspace({ canCreate: false, classes: [] });
      const { classesGateway } = await renderRoute({
        path: "/classes",
        userId: "student-empty",
        email: "student.synthetic@adnu.edu.ph",
        workspace,
      });

      const main = await screen.findByRole("main");
      const codeInput = await within(main).findByLabelText("Class code");
      expect(within(main).getByText("Join a class")).toBeInTheDocument();

      await user.type(codeInput, "k7p-3qx");
      expect(codeInput).toHaveValue("K7P-3QX");

      await user.type(within(main).getByLabelText("Surname"), "Santos");
      await user.type(within(main).getByLabelText("Given name"), "Laya");
      await user.click(
        within(main).getByRole("button", { name: "Request to join" }),
      );

      await waitFor(() =>
        expect(classesGateway.command).toHaveBeenCalledWith(
          "request_join",
          { code: "K7P3QX", roster_name: "Santos, Laya" },
          expect.any(String),
        ),
      );
      expect(
        await within(main).findByText(/Join request sent/i),
      ).toBeInTheDocument();
    });
  });

  describe("CreateClassPage", () => {
    it("walks all 4 steps with MW + TTh schedules, overlap rejection, row add, paste split, and verification checkbox", async () => {
      const user = userEvent.setup();
      const workspace = makeWorkspace({ canCreate: true });
      const { classesGateway } = await renderRoute({
        path: "/classes/new",
        workspace,
        onClassCommand: async () => ({ id: "new-class-123" }),
      });

      // Step 1: Details
      expect(
        await screen.findByRole("heading", { name: "Create class" }),
      ).toBeInTheDocument();
      expect(screen.getByText(/1 of 4 · Details/)).toBeInTheDocument();

      // Reject advancing with blank details
      await user.click(screen.getByRole("button", { name: "Continue" }));
      expect(screen.getByText("Enter the class title.")).toBeInTheDocument();

      await user.type(screen.getByLabelText("Class title"), "Software Engineering");
      await user.type(screen.getByLabelText("Subject code"), "CSMC401");
      await user.type(screen.getByLabelText("Section"), "ZC41");
      await user.click(screen.getByRole("button", { name: "Continue" }));

      // Step 2: Schedule (MW + TTh with overlap rejection first)
      expect(await screen.findByText(/2 of 4 · Schedule/)).toBeInTheDocument();

      // Select Mon + Wed on schedule 1
      await user.click(screen.getByRole("checkbox", { name: "Mon (M)" }));
      await user.click(screen.getByRole("checkbox", { name: "Wed (W)" }));

      // Add a second schedule
      await user.click(screen.getByRole("button", { name: "Add schedule" }));
      const monCheckboxes = screen.getAllByRole("checkbox", { name: "Mon (M)" });
      expect(monCheckboxes).toHaveLength(2);

      // Overlap Mon in Schedule 2 -> should show overlap error & block Continue
      await user.click(monCheckboxes[1]!);
      expect(
        screen.getByText(/Mon cannot belong to two schedules\./),
      ).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Continue" }));
      expect(screen.getByText(/2 of 4 · Schedule/)).toBeInTheDocument();

      // Uncheck overlapping Mon and pick Tue + Thu (TTh) on schedule 2
      await user.click(monCheckboxes[1]!);
      const tueCheckboxes = screen.getAllByRole("checkbox", { name: "Tue (T)" });
      const thuCheckboxes = screen.getAllByRole("checkbox", { name: "Thu (TH)" });
      await user.click(tueCheckboxes[1]!);
      await user.click(thuCheckboxes[1]!);

      // Set distinct times on schedule 2 (13:00 - 14:30)
      const startInputs = screen.getAllByLabelText("Start time");
      const endInputs = screen.getAllByLabelText("End time");
      fireEvent.change(startInputs[1]!, { target: { value: "13:00" } });
      fireEvent.change(endInputs[1]!, { target: { value: "14:30" } });

      await user.click(screen.getByRole("button", { name: "Continue" }));

      // Step 3: Class list (individual rows, + Add student, paste split)
      expect(
        await screen.findByText(/3 of 4 · Class list/),
      ).toBeInTheDocument();

      const firstSurname = screen.getByLabelText("Surname");
      const firstGiven = screen.getByLabelText("Given name");
      await user.type(firstSurname, "Cruz");
      await user.type(firstGiven, "Amihan");

      // Click + Add student button
      await user.click(screen.getByRole("button", { name: "Add student" }));
      const surnameInputs = screen.getAllByLabelText("Surname");
      expect(surnameInputs).toHaveLength(2);

      // Paste multiple lines into the second Surname field to split into rows
      fireEvent.paste(surnameInputs[1]!, {
        clipboardData: {
          getData: () => "Reyes, Marco\nSantos, Laya",
        },
      });

      const updatedSurnames = screen.getAllByLabelText("Surname");
      const updatedGivens = screen.getAllByLabelText("Given name");
      expect(updatedSurnames).toHaveLength(3);
      expect(updatedSurnames[1]).toHaveValue("Reyes");
      expect(updatedGivens[1]).toHaveValue("Marco");
      expect(updatedSurnames[2]).toHaveValue("Santos");
      expect(updatedGivens[2]).toHaveValue("Laya");

      await user.click(screen.getByRole("button", { name: "Continue" }));

      // Step 4: Confirm with required verification checkbox
      expect(await screen.findByText(/4 of 4 · Confirm/)).toBeInTheDocument();
      expect(screen.getByText("Software Engineering")).toBeInTheDocument();
      expect(screen.getByText("3 students")).toBeInTheDocument();

      // Submitting without checking verification must fail and not call create_class
      const submitBtn = screen.getByRole("button", { name: "Create class" });
      await user.click(submitBtn);
      expect(
        screen.getByText(
          "Confirm that these names came from classmates who agreed, not a copied official list.",
        ),
      ).toBeInTheDocument();
      expect(classesGateway.command).not.toHaveBeenCalled();

      // Check verification checkbox alone must still block on informed-consent attestation
      await user.click(
        screen.getByRole("checkbox", {
          name: /I checked these names with classmates who agreed to be listed/,
        }),
      );
      await user.click(submitBtn);
      expect(classesGateway.command).not.toHaveBeenCalled();

      // Check consent attestation checkbox and submit atomic create_class
      await user.click(
        screen.getByRole("checkbox", {
          name: /I shared the privacy notice and obtained affirmative informed consent/,
        }),
      );
      await user.click(submitBtn);

      await waitFor(() =>
        expect(classesGateway.command).toHaveBeenCalledWith(
          "create_class",
          expect.objectContaining({
            title: "Software Engineering",
            code: "CSMC401",
            section: "ZC41",
            semester: "first",
            units: 3,
            verified: true,
            consent_attested: true,
            notice_version: PRIVACY_NOTICE_VERSION,
            names: ["Cruz, Amihan", "Reyes, Marco", "Santos, Laya"],
            patterns: [
              { weekdays: [1, 3], start_time: "09:00", end_time: "10:00" },
              { weekdays: [2, 4], start_time: "13:00", end_time: "14:30" },
            ],
          }),
          expect.any(String),
        ),
      );
    }, 30_000); // Types through all four wizard steps.
  });

  describe("ClassPage (manager)", () => {
    function managerFixture() {
      const monDate = recentWeekdayDate(1);
      const workspace = makeWorkspace({
        canCreate: true,
        classes: [
          {
            id: "cls-1",
            main_beadle_id: "user-manager",
            title: "Automata 1",
            code: "CSMC313",
            section: "ZC32Am",
            term: "First semester 2026–2027",
            semester: "first",
            school_year: "2026-2027",
            units: 3,
            timezone: "Asia/Manila",
            archived_at: null,
            revision: 3,
            roster_revision: 5,
          },
        ],
        patterns: [
          {
            id: "pat-mw",
            class_id: "cls-1",
            weekdays: [1, 3],
            start_time: "09:00:00",
            end_time: "10:30:00",
            position: 0,
          },
        ],
        enrollments: [
          {
            id: "enr-1",
            class_id: "cls-1",
            roster_name: "Cruz, Amihan",
            linked_user_id: "student-1",
            eligible_from: "-infinity",
            eligible_until: null,
          },
          {
            id: "enr-2",
            class_id: "cls-1",
            roster_name: "Reyes, Marco",
            linked_user_id: null,
            eligible_from: "-infinity",
            eligible_until: null,
          },
        ],
        requests: [
          {
            id: "req-1",
            class_id: "cls-1",
            user_id: "student-2",
            roster_name: "Reyes, Marco",
            state: "pending",
            revision: 1,
            enrollment_id: null,
          },
        ],
        invites: [],
      });

      const attendance = makeAttendanceData({
        sessions: [
          {
            id: "sess-pub-1",
            class_id: "cls-1",
            local_date: monDate,
            scheduled_time: "09:00:00",
            scheduled_start: `${monDate}T09:00:00+08:00`,
            duration_minutes: 90,
            state: "published",
            revision: 1,
            cancellation_reason: null,
            modality: "f2f",
            pattern_id: "pat-mw",
          },
          {
            id: "sess-pub-2",
            class_id: "cls-1",
            local_date: recentWeekdayDate(3),
            scheduled_time: "09:00:00",
            scheduled_start: `${recentWeekdayDate(3)}T09:00:00+08:00`,
            duration_minutes: 90,
            state: "published",
            revision: 1,
            cancellation_reason: null,
            modality: "online_sync",
            pattern_id: "pat-mw",
          },
        ],
        records: [
          { session_id: "sess-pub-1", enrollment_id: "enr-1", mark: "A" },
          { session_id: "sess-pub-2", enrollment_id: "enr-1", mark: "L" },
          { session_id: "sess-pub-1", enrollment_id: "enr-2", mark: "P" },
          { session_id: "sess-pub-2", enrollment_id: "enr-2", mark: "P" },
        ],
        patterns: workspace.patterns ?? [],
      });

      return { workspace, attendance };
    }

    it("retries an unconfirmed reasonless excuse with the original operation ID", async () => {
      const user = userEvent.setup();
      const { workspace, attendance } = managerFixture();
      attendance.snapshots = [
        { session_id: "sess-pub-1", enrollment_id: "enr-1", roster_name: "Cruz, Amihan" },
      ];
      const command = vi.fn<AttendanceGateway["command"]>()
        .mockRejectedValueOnce(new AttendanceError("connection", "Response lost"))
        .mockResolvedValueOnce({ id: "sess-pub-1" });
      await renderRoute({
        path: "/classes/cls-1/meetings/sess-pub-1",
        workspace,
        attendance,
        onAttendanceCommand: command,
      });

      const published = await screen.findByRole("region", { name: "Published attendance" });
      expect(within(published).getByRole("button", { name: "Create report" })).toBeVisible();
      await user.click(within(published).getByRole("button", { name: "Mark excused" }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
      const save = within(dialog).getByRole("button", { name: "Save excused" });
      await user.click(save);
      const retry = await within(dialog).findByRole("button", { name: "Retry same operation" });
      expect(save).toBeDisabled();
      await user.click(retry);

      expect(command.mock.calls[0]).toEqual([
        "excuse_absence",
        {
          class_id: "cls-1",
          session_id: "sess-pub-1",
          revision: 1,
          enrollment_id: "enr-1",
          excused: true,
        },
        expect.any(String),
      ]);
      expect(command.mock.calls[1]).toEqual(command.mock.calls[0]);
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("shows class list stats, verified icon, Edit/Remove student dialog, no Update enrollment dates, and Join requests at bottom", async () => {
      const user = userEvent.setup();
      const { workspace, attendance } = managerFixture();
      const { classesGateway } = await renderRoute({
        path: "/classes/cls-1",
        workspace,
        attendance,
      });

      expect(
        await screen.findByRole("heading", { name: "Automata 1" }),
      ).toBeInTheDocument();

      // Absent of legacy 'Update enrollment dates'
      expect(
        screen.queryByText(/Update enrollment dates/i),
      ).not.toBeInTheDocument();

      const classListSection = screen.getByRole("region", {
        name: "Class list",
      });
      const joinRequestsSection = screen.getByRole("region", {
        name: "Join requests",
      });

      // Join requests must be positioned below Class list
      expect(
        classListSection.compareDocumentPosition(joinRequestsSection) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // Verify student rows show absence/late stats and verified icon
      // Linked names keep their last word with the inline check, so match the cell.
      const cruzRow = within(classListSection)
        .getByRole("cell", { name: /^Cruz, Amihan/ })
        .closest("tr")!;
      await waitFor(() => {
        expect(within(cruzRow).getAllByText("1")).toHaveLength(2); // 1 Absence, 1 Late
      });
      expect(within(cruzRow).getByLabelText("Account linked")).toBeInTheDocument();

      const reyesRow = within(classListSection)
        .getByText("Reyes, Marco")
        .closest("tr")!;
      expect(within(reyesRow).getByText("Not linked")).toBeInTheDocument();

      // Edit student dialog -> rename_enrollment
      await user.click(
        screen.getByRole("button", { name: "Edit Cruz, Amihan" }),
      );
      const dialog = await screen.findByRole("dialog", { name: "Edit student" });
      expect(
        within(dialog).queryByText(/Update enrollment dates/i),
      ).not.toBeInTheDocument();

      const givenInput = within(dialog).getByLabelText("Given name");
      await user.clear(givenInput);
      await user.type(givenInput, "Amihan M.");
      await user.click(
        within(dialog).getByRole("button", { name: "Save changes" }),
      );

      await waitFor(() =>
        expect(classesGateway.command).toHaveBeenCalledWith(
          "rename_enrollment",
          {
            class_id: "cls-1",
            enrollment_id: "enr-1",
            roster_revision: 5,
            roster_name: "Cruz, Amihan M.",
          },
          expect.any(String),
        ),
      );

      // Edit student dialog -> Remove student -> confirmation AlertDialog -> remove_enrollment
      await user.click(
        screen.getByRole("button", { name: "Edit Reyes, Marco" }),
      );
      const editDialog2 = await screen.findByRole("dialog", {
        name: "Edit student",
      });
      await user.click(
        within(editDialog2).getByRole("button", { name: "Remove student" }),
      );
      const confirmDialog = await screen.findByRole("alertdialog", {
        name: "Remove student from class?",
      });
      await user.click(
        within(confirmDialog).getByRole("button", { name: "Remove student" }),
      );

      await waitFor(() =>
        expect(classesGateway.command).toHaveBeenCalledWith(
          "remove_enrollment",
          {
            class_id: "cls-1",
            enrollment_id: "enr-2",
            roster_revision: 5,
          },
          expect.any(String),
        ),
      );

      // Join requests at bottom -> approve matched request
      await user.click(
        within(joinRequestsSection).getByRole("button", {
          name: "Approve join request for Reyes, Marco",
        }),
      );
      await waitFor(() =>
        expect(classesGateway.command).toHaveBeenCalledWith(
          "review_join",
          {
            request_id: "req-1",
            enrollment_id: "enr-2",
            decision: "approved",
            revision: 1,
          },
          expect.any(String),
        ),
      );
    });

    it("opens Share popover, generates invite link + class code, and copies link", async () => {
      const user = userEvent.setup();
      const writeText = vi.fn(async () => {});
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText },
      });

      const { workspace, attendance } = managerFixture();
      const { classesGateway } = await renderRoute({
        path: "/classes/cls-1",
        workspace,
        attendance,
        onClassCommand: async (action) => {
          if (action === "create_invite") {
            return {
              id: "inv-new-1",
              expires_at: "2026-12-04T09:00:00+08:00",
            };
          }
          return { id: "ok" };
        },
      });

      await screen.findByRole("heading", { name: "Automata 1" });
      await user.click(screen.getByRole("button", { name: "Share class" }));

      await waitFor(() =>
        expect(classesGateway.command).toHaveBeenCalledWith(
          "create_invite",
          expect.objectContaining({
            class_id: "cls-1",
            expires_hours: 168,
            token: expect.stringMatching(/^[0-9a-f]{64}$/),
            code: expect.stringMatching(/^[A-Z2-9]{6}$/),
          }),
          expect.any(String),
        ),
      );

      const inviteCall = vi
        .mocked(classesGateway.command)
        .mock.calls.find((c) => c[0] === "create_invite");
      const rawCode = String(inviteCall?.[1].code);
      const rawToken = String(inviteCall?.[1].token);
      const formattedCode = `${rawCode.slice(0, 3)}-${rawCode.slice(3)}`;

      expect(await screen.findByText(formattedCode)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Copy link" }));
      await waitFor(() =>
        expect(writeText).toHaveBeenCalledWith(
          `${window.location.origin}/#join=${rawToken}`,
        ),
      );
      expect(
        await screen.findByRole("button", { name: "Link copied" }),
      ).toBeInTheDocument();
    });

    it("opens Take attendance sheet with date + modality, auto-matches scheduled pattern, and falls back to make-up on unscheduled day", async () => {
      const user = userEvent.setup();
      const { workspace, attendance } = managerFixture();
      const { attendanceGateway } = await renderRoute({
        path: "/classes/cls-1",
        workspace,
        attendance,
      });

      await screen.findByRole("heading", { name: "Automata 1" });
      await user.click(
        screen.getByRole("button", { name: "Take attendance" }),
      );

      const sheet = await screen.findByRole("dialog", {
        name: "Take attendance",
      });
      const dateInput = within(sheet).getByLabelText("Date");

      // Pick a scheduled Monday (<= today) -> auto-matches MW pattern (09:00-10:30)
      const scheduledMon = recentWeekdayDate(1);
      fireEvent.change(dateInput, { target: { value: scheduledMon } });

      expect(
        within(sheet).getByText(/Mon · 9:00 AM–10:30 AM/),
      ).toBeInTheDocument();
      expect(
        within(sheet).queryByText("Make-up meeting"),
      ).not.toBeInTheDocument();

      // Switch modality to Async and verify hint
      await user.click(within(sheet).getByRole("button", { name: "Async" }));
      expect(
        within(sheet).getByText("Async meetings record Present and Absent only."),
      ).toBeInTheDocument();

      // Pick an unscheduled Friday (<= today) -> make-up fallback appears
      const unscheduledFri = recentWeekdayDate(5);
      fireEvent.change(dateInput, { target: { value: unscheduledFri } });

      expect(within(sheet).getByText("Make-up meeting")).toBeInTheDocument();
      expect(
        within(sheet).getByText(/No scheduled class on Fri\./),
      ).toBeInTheDocument();

      // Switch make-up time slot to Custom start and end time and submit
      await user.click(within(sheet).getByLabelText("Time slot"));
      await user.click(
        await screen.findByRole("option", {
          name: "Custom start and end time",
        }),
      );
      fireEvent.change(within(sheet).getByLabelText("Start time"), {
        target: { value: "14:00" },
      });
      fireEvent.change(within(sheet).getByLabelText("End time"), {
        target: { value: "15:30" },
      });

      await user.click(
        within(sheet).getByRole("button", { name: "Start meeting" }),
      );

      await waitFor(() =>
        expect(attendanceGateway.command).toHaveBeenCalledWith(
          "create_session",
          {
            class_id: "cls-1",
            local_date: unscheduledFri,
            modality: "async",
            start_time: "14:00",
            end_time: "15:30",
          },
          expect.any(String),
        ),
      );
    });

    it("submits create_session with matched pattern_id on a scheduled day", async () => {
      const user = userEvent.setup();
      const { workspace, attendance } = managerFixture();
      const { attendanceGateway } = await renderRoute({
        path: "/classes/cls-1",
        workspace,
        attendance,
      });

      await screen.findByRole("heading", { name: "Automata 1" });
      await user.click(
        screen.getByRole("button", { name: "Take attendance" }),
      );

      const sheet = await screen.findByRole("dialog", {
        name: "Take attendance",
      });
      const scheduledMon = recentWeekdayDate(1);
      fireEvent.change(within(sheet).getByLabelText("Date"), {
        target: { value: scheduledMon },
      });

      await user.click(
        within(sheet).getByRole("button", { name: "Online sync" }),
      );
      await user.click(
        within(sheet).getByRole("button", { name: "Start meeting" }),
      );

      await waitFor(() =>
        expect(attendanceGateway.command).toHaveBeenCalledWith(
          "create_session",
          {
            class_id: "cls-1",
            local_date: scheduledMon,
            modality: "online_sync",
            pattern_id: "pat-mw",
          },
          expect.any(String),
        ),
      );
    });
  });

  describe("AccountPage", () => {
    it("manages typed approved contacts (Facebook/Mobile/Email) and visibility switches via set_contacts", async () => {
      const user = userEvent.setup();
      const workspace = makeWorkspace({
        canCreate: true,
        contacts: [
          {
            id: "c-fb",
            kind: "facebook",
            value: "https://facebook.com/beadle.demo",
            visible: true,
            position: 0,
          },
        ],
      });

      const { classesGateway } = await renderRoute({
        path: "/account",
        workspace,
      });

      expect(
        await screen.findByRole("heading", { name: "Approved contacts" }),
      ).toBeInTheDocument();

      // Existing Facebook contact is loaded
      expect(screen.getByDisplayValue("https://facebook.com/beadle.demo")).toBeInTheDocument();

      // Add a Mobile contact
      await user.click(screen.getByRole("button", { name: "Add contact" }));
      await user.click(screen.getByRole("combobox", { name: "Contact 2 type" }));
      await user.click(screen.getByRole("option", { name: "Mobile number" }));
      await user.type(
        screen.getByLabelText("Mobile number details for contact 2"),
        "0917 555 1234",
      );

      // Add an Email contact and toggle "Show to students" off
      await user.click(screen.getByRole("button", { name: "Add contact" }));
      await user.click(screen.getByRole("combobox", { name: "Contact 3 type" }));
      await user.click(screen.getByRole("option", { name: "Email" }));
      await user.type(
        screen.getByLabelText("Email details for contact 3"),
        "beadle@adnu.edu.ph",
      );

      // Each switch names its own channel instead of repeating one label.
      const switches = screen.getAllByRole("switch", {
        name: /^Show to students: .+ contact \d$/,
      });
      expect(
        screen.getByRole("switch", { name: "Show to students: Email contact 3" }),
      ).toBe(switches[2]);
      expect(switches).toHaveLength(3);
      await user.click(switches[2]!); // hide contact 3 from students

      await user.click(screen.getByRole("button", { name: "Save contacts" }));

      await waitFor(() =>
        expect(classesGateway.command).toHaveBeenCalledWith(
          "set_contacts",
          {
            contacts: [
              {
                kind: "facebook",
                value: "https://facebook.com/beadle.demo",
                visible: true,
              },
              {
                kind: "mobile",
                value: "0917 555 1234",
                visible: true,
              },
              {
                kind: "email",
                value: "beadle@adnu.edu.ph",
                visible: false,
              },
            ],
          },
          expect.any(String),
        ),
      );
    });
  });

  describe("StudentDashboard", () => {
    it("shows only own metrics (no class-wide leak), accessible calendar status labels, and beadle contacts on absent day click", async () => {
      const user = userEvent.setup();
      const workspace = makeWorkspace({
        canCreate: false,
        classes: [
          {
            id: "cls-stu-1",
            main_beadle_id: "manager-x",
            title: "Data Structures",
            code: "CSMC201",
            section: "ZC21",
            term: "First semester 2026–2027",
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
            id: "enr-own",
            class_id: "cls-stu-1",
            roster_name: "Cruz, Amihan",
            linked_user_id: "student-own",
            eligible_from: "-infinity",
            eligible_until: null,
          },
          {
            id: "enr-other",
            class_id: "cls-stu-1",
            roster_name: "Secret Classmate",
            linked_user_id: "student-other",
            eligible_from: "-infinity",
            eligible_until: null,
          },
        ],
      });

      const attendance = makeAttendanceData({
        serverTime: "2026-11-27T15:00:00+08:00",
        sessions: [
          {
            id: "s-present",
            class_id: "cls-stu-1",
            local_date: "2026-11-16",
            scheduled_time: "09:00:00",
            scheduled_start: "2026-11-16T09:00:00+08:00",
            duration_minutes: 90,
            state: "published",
            revision: 1,
            cancellation_reason: null,
            modality: "f2f",
          },
          {
            id: "s-absent",
            class_id: "cls-stu-1",
            local_date: "2026-11-18",
            scheduled_time: "09:00:00",
            scheduled_start: "2026-11-18T09:00:00+08:00",
            duration_minutes: 90,
            state: "published",
            revision: 2,
            cancellation_reason: null,
            modality: "f2f",
          },
          {
            id: "s-draft",
            class_id: "cls-stu-1",
            local_date: "2026-11-20",
            scheduled_time: "09:00:00",
            scheduled_start: "2026-11-20T09:00:00+08:00",
            duration_minutes: 90,
            state: "draft",
            revision: 1,
            cancellation_reason: null,
            modality: "f2f",
          },
        ],
        snapshots: [
          {
            session_id: "s-present",
            enrollment_id: "enr-own",
            roster_name: "Cruz, Amihan",
          },
          {
            session_id: "s-absent",
            enrollment_id: "enr-own",
            roster_name: "Cruz, Amihan",
          },
          {
            session_id: "s-absent",
            enrollment_id: "enr-other",
            roster_name: "Secret Classmate",
          },
        ],
        records: [
          { session_id: "s-present", enrollment_id: "enr-own", mark: "P" },
          {
            session_id: "s-absent",
            enrollment_id: "enr-own",
            mark: "A",
            excused: true,
            excuse_reason: "Supporting letter verified",
          },
          {
            session_id: "s-absent",
            enrollment_id: "enr-other",
            mark: "A",
            excused: true,
            excuse_reason: "Other student's private reason",
          },
          { session_id: "s-present", enrollment_id: "enr-other", mark: "L" },
        ],
        drafts: [
          {
            session_id: "s-draft",
            revision: 1,
            base_revision: 1,
            roster_revision: 1,
            roster: [{ id: "enr-own", name: "Cruz, Amihan" }],
            marks: { "enr-own": "A" },
            saved_at: "2026-11-20T09:10:00+08:00",
            retired_at: null,
          },
        ],
        contacts: [
          { kind: "messenger", value: "https://m.me/beadle.class" },
          { kind: "mobile", value: "09171234567" },
        ],
      });

      await renderRoute({
        path: "/classes/cls-stu-1",
        userId: "student-own",
        email: "student.synthetic@adnu.edu.ph",
        workspace,
        attendance,
      });

      expect(
        await screen.findByRole("heading", { name: "Data Structures" }),
      ).toBeInTheDocument();

      // Strict own metrics only: 1 Present, 1 Absent (50%, 1 absence, 0 lates, 2 meetings held)
      // Draft session and other student's marks must never be counted or shown
      const summary = await screen.findByLabelText("Your attendance summary");
      expect(within(summary).getByText("50%")).toBeInTheDocument();
      expect(within(summary).getByText("1")).toBeInTheDocument();
      expect(within(summary).getByText("0")).toBeInTheDocument();
      expect(within(summary).getByText("2")).toBeInTheDocument();
      expect(screen.queryByText(/Secret Classmate/)).not.toBeInTheDocument();

      // Calendar has accessible day status labels
      const presentDayBtn = screen.getByRole("button", {
        name: /Monday, November 16, 2026: Present \(9:00 AM\)/,
      });
      expect(presentDayBtn).toBeInTheDocument();

      const absentDayBtn = screen.getByRole("button", {
        name: /Wednesday, November 18, 2026: Absent \(9:00 AM\)/,
      });
      expect(absentDayBtn).toBeInTheDocument();

      // Draft date must not be an interactive meeting button
      expect(
        screen.queryByRole("button", { name: /November 20, 2026/ }),
      ).not.toBeInTheDocument();

      // Clicking absent day opens detail/contact panel showing Excused tag without reason text
      await user.click(absentDayBtn);
      expect(
        await screen.findByText("Send an excuse letter or report a mistake"),
      ).toBeInTheDocument();
      expect(screen.getAllByText("Excused").length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByText("Supporting letter verified")).not.toBeInTheDocument();
      expect(screen.queryByText("Other student's private reason")).not.toBeInTheDocument();
      expect(screen.getByText("https://m.me/beadle.class")).toBeInTheDocument();
      expect(screen.getByText("09171234567")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Copy details" }),
      ).toBeInTheDocument();
    });
  });

  describe("ConsentGate", () => {
    it.each([null, "2026-12-12", "2026-12-16", "2026-12-31"])("requires the current notice when consentVersion is %s", async (consentVersion) => {
      const user = userEvent.setup();
      const workspace = makeWorkspace({ consentVersion });
      const { classesGateway } = await renderRoute({
        path: "/classes",
        userId: "user-new-consent",
        workspace,
      });

      expect(
        await screen.findByRole("heading", { name: "Review privacy notice" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(new RegExp(PRIVACY_NOTICE_VERSION)),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Read full privacy notice" }),
      ).toHaveAttribute("href", "/privacy");

      // Protected classes screen is blocked until accepted
      expect(
        screen.queryByRole("heading", { name: "Classes" }),
      ).not.toBeInTheDocument();

      await user.click(
        screen.getByRole("button", { name: "I understand and agree" }),
      );

      await waitFor(() =>
        expect(classesGateway.command).toHaveBeenCalledWith(
          "accept_privacy",
          { notice_version: PRIVACY_NOTICE_VERSION },
          expect.any(String),
        ),
      );

      // Children become visible after acceptance
      expect(
        await screen.findByRole("heading", { name: "Classes" }),
      ).toBeInTheDocument();
    });

    it("renders children directly when consentVersion matches PRIVACY_NOTICE_VERSION", async () => {
      const cache = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const auth = new AuthController(
        signedInAuthGateway("user-consented"),
        cache,
      );
      await auth.refresh();
      const gateway: ClassesGateway = {
        applicationsOpen: async () => true,
        load: vi.fn(async () =>
          makeWorkspace({ consentVersion: PRIVACY_NOTICE_VERSION }),
        ),
        command: vi.fn(async () => ({ id: "ok" })),
      };

      render(
        <QueryClientProvider client={cache}>
          <AuthContext.Provider value={auth}>
            <ClassesContext.Provider value={gateway}>
              <ConsentGate userId="user-consented">
                <p>Protected V3 content</p>
              </ConsentGate>
            </ClassesContext.Provider>
          </AuthContext.Provider>
        </QueryClientProvider>,
      );

      expect(
        await screen.findByText("Protected V3 content"),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: "Review privacy notice" }),
      ).not.toBeInTheDocument();
    });
  });
});
