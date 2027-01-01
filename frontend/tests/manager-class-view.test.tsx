import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notifyManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassView } from "@/app/router";
import { AF_REVIEW_DISCLAIMER } from "@/features/attendance/af-threshold";
import { AttendanceContext, type AttendanceGateway } from "@/features/attendance/gateway";
import { localToday, type AttendanceData, type AttendanceRecord, type Meeting } from "@/features/attendance/model";
import { ClassesContext } from "@/features/classes/context";
import { ClassCommandError, type ClassesGateway, type ClassRecord, type CommandResult, type Enrollment, type JoinRequest, type SchedulePattern, type WorkspaceData } from "@/features/classes/gateway";
import { ClassPage } from "@/features/classes/manage/class-page";
import { PRIVACY_NOTICE_VERSION } from "@/features/classes/model";

type User = ReturnType<typeof userEvent.setup>;
const MANAGER_ID = "user-manager", OTHER_ID = "user-other", NOW = "2026-12-01T08:00:00Z";
const futureIso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const patternMW: SchedulePattern = { id: "pat-mw", class_id: "cls-1", weekdays: [1, 3], start_time: "09:00:00", end_time: "10:30:00", position: 0 };

beforeAll(() => {
  Object.assign(Element.prototype, { hasPointerCapture: () => false, setPointerCapture: () => {}, releasePointerCapture: () => {}, scrollIntoView: () => {} });
  if (!("ResizeObserver" in window)) vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("min-width"), media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() })));
  setOnline(true);
});
afterEach(() => { vi.restoreAllMocks(); setOnline(true); });

const setOnline = (online: boolean) => { Object.defineProperty(navigator, "onLine", { configurable: true, value: online }); window.dispatchEvent(new Event(online ? "online" : "offline")); };
function deferred<T>() { let resolve!: (value: T) => void; return { promise: new Promise<T>((res) => { resolve = res; }), resolve }; }
const refetchAndFlush = (qc: QueryClient, queryKey: readonly unknown[]) => act(async () => { await qc.refetchQueries({ queryKey }); await new Promise<void>((r) => notifyManager.schedule(r)); });
const waitGone = (fn: () => HTMLElement | null) => waitFor(() => expect(fn()).not.toBeInTheDocument());
const makeClass = (over: Partial<ClassRecord> = {}): ClassRecord => ({
  id: "cls-1", main_beadle_id: MANAGER_ID, title: "Automata 1", code: "CSMC313", section: "ZC32Am", term: "First semester 2026–2027",
  semester: "first", school_year: "2026-2027", units: 3, timezone: "Asia/Manila", archived_at: null, revision: 7, roster_revision: 5, record_kind: "real", delete_after: "2027-03-31", ...over,
});
const makeStudent = (id: string, roster_name: string, over: Partial<Enrollment> = {}): Enrollment => ({ id, class_id: "cls-1", roster_name, linked_user_id: null, eligible_from: "-infinity", eligible_until: null, removed_at: null, ...over });
const makeMeeting = (id: string, over: Partial<Meeting> = {}): Meeting => {
  const local_date = over.local_date ?? "2026-10-12", scheduled_time = over.scheduled_time ?? "09:00:00";
  return { id, class_id: "cls-1", local_date, scheduled_time, scheduled_start: `${local_date}T${scheduled_time}+08:00`, duration_minutes: 90, state: "published", revision: 1, cancellation_reason: null, modality: "f2f", pattern_id: "pat-mw", ...over };
};
const rec = (session_id: string, enrollment_id: string, mark: AttendanceRecord["mark"], excused?: boolean): AttendanceRecord => excused ? { session_id, enrollment_id, mark, excused } : { session_id, enrollment_id, mark };
const req = (id: string, roster_name: string, over: Partial<JoinRequest> = {}): JoinRequest => ({ id, class_id: "cls-1", user_id: `u-${id}`, roster_name, state: "pending", revision: 1, enrollment_id: null, ...over });
const makeWorkspace = (over: Partial<WorkspaceData> = {}): WorkspaceData => ({
  canCreate: true, managerAccessOpen: true, classes: [makeClass()], managerAccess: { status: "active", classAllowance: 2, activatedAt: NOW, responsibilityVersion: "2026-12-31" },
  enrollments: [makeStudent("enr-santos", "Santos, Laya", { linked_user_id: "student-santos" }), makeStudent("enr-abad", "Abad, Bea"), makeStudent("enr-cruz", "Cruz, Amihan")],
  requests: [], invites: [], patterns: [patternMW], summaries: [], contacts: [], consentVersion: PRIVACY_NOTICE_VERSION, ...over,
});
const makeAttendance = (over: Partial<AttendanceData> = {}): AttendanceData => ({ serverTime: NOW, sessions: [], drafts: [], records: [], corrections: [], snapshots: [], contact: null, contacts: [], patterns: [], rosterRevision: 5, enrollments: [], ...over });

function renderClassPage(opts: { userId?: string; classId?: string; initialPath?: string; workspace?: WorkspaceData; attendance?: AttendanceData; loadClasses?: () => Promise<WorkspaceData>; loadAttendance?: (id: string) => Promise<AttendanceData>; onClassCommand?: ClassesGateway["command"]; onAttendanceCommand?: AttendanceGateway["command"]; withGateway?: boolean } = {}) {
  const userId = opts.userId ?? MANAGER_ID;
  const classesGateway: ClassesGateway = { applicationsOpen: async () => true, load: vi.fn(opts.loadClasses ?? (async () => opts.workspace ?? makeWorkspace())), command: vi.fn(opts.onClassCommand ?? (async (): Promise<CommandResult> => ({ id: "cmd-1" }))) };
  const attendanceGateway: AttendanceGateway = { load: vi.fn(opts.loadAttendance ?? (async () => opts.attendance ?? makeAttendance())), command: vi.fn(opts.onAttendanceCommand ?? (async () => ({ id: "sess-new" }))) };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const root = createRootRoute({ component: () => <Outlet /> });
  const classRoute = createRoute({
    getParentRoute: () => root, path: "/classes/$classId",
    validateSearch: (s: Record<string, unknown>): { view?: ClassView } => (s.view === "meetings" || s.view === "my-attendance" ? { view: s.view } : {}),
    component: () => <ClassPage userId={userId} classId={classRoute.useParams().classId} view={classRoute.useSearch().view ?? "class"} />,
  });
  const stub = (path: string, heading: string) => createRoute({ getParentRoute: () => root, path, component: () => <h1>{heading}</h1> });
  const router = createRouter({
    routeTree: root.addChildren([stub("/classes", "Classes index"), classRoute, stub("/classes/$classId/edit", "Edit route"), stub("/classes/$classId/meetings/$sessionId", "Meeting route")]),
    history: createMemoryHistory({ initialEntries: [opts.initialPath ?? `/classes/${opts.classId ?? "cls-1"}`] }),
  });
  const inner = <RouterProvider router={router} />;
  const rendered = render(<QueryClientProvider client={queryClient}><AttendanceContext.Provider value={attendanceGateway}>{(opts.withGateway ?? true) ? <ClassesContext.Provider value={classesGateway}>{inner}</ClassesContext.Provider> : inner}</AttendanceContext.Provider></QueryClientProvider>);
  return { ...rendered, classesGateway, attendanceGateway, queryClient, router };
}

const clickBtn = (user: User, name: string | RegExp, scope: Pick<typeof screen, "getByRole"> = screen) => user.click(scope.getByRole("button", { name }));
const findTitle = (name = "Automata 1") => screen.findByRole("heading", { name });
async function openArchiveDialog(user: User) {
  await clickBtn(user, "More class actions");
  await user.click(await screen.findByRole("menuitem", { name: "Archive class" }));
  return screen.findByRole("alertdialog", { name: "Archive Automata 1?" });
}
const expectNoManagerControls = () => {
  for (const [role, name] of [["region", "Class list"], ["button", "Share class"], ["link", "Edit class"], ["button", "More class actions"], ["button", "Take attendance"]] as const) expect(screen.queryByRole(role, { name })).not.toBeInTheDocument();
};

describe("ClassPage routing, access isolation, and load states", () => {
  it("handles missing gateway, loading, load error with retry, and unknown class id", async () => {
    const user = userEvent.setup();
    const noGw = renderClassPage({ withGateway: false });
    expect(await findTitle("Class service unavailable")).toBeInTheDocument();
    noGw.unmount();
    const loading = renderClassPage({ loadClasses: () => deferred<WorkspaceData>().promise });
    expect(await screen.findByLabelText("Loading class")).toBeInTheDocument();
    expectNoManagerControls();
    loading.unmount();
    let fail = true;
    const errored = renderClassPage({ loadClasses: async () => { if (fail) throw new Error("down"); return makeWorkspace(); } });
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByRole("heading", { name: "Class unavailable" })).toBeInTheDocument();
    expect(within(alert).getByRole("link", { name: "Back to classes" })).toHaveAttribute("href", "/classes");
    fail = false;
    await clickBtn(user, "Retry", within(alert));
    expect(await findTitle()).toBeInTheDocument();
    expect(errored.classesGateway.load).toHaveBeenCalledTimes(2);
    errored.unmount();
    renderClassPage({ classId: "cls-missing" });
    expect(await findTitle("Class not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to classes" })).toHaveAttribute("href", "/classes");
  });

  it.each([
    { label: "student", userId: "student-santos", workspace: makeWorkspace({ canCreate: false, classes: [makeClass({ main_beadle_id: OTHER_ID })] }), paused: false },
    { label: "manager of another class", userId: MANAGER_ID, workspace: makeWorkspace({ canCreate: true, classes: [makeClass({ main_beadle_id: OTHER_ID }), makeClass({ id: "cls-2", main_beadle_id: MANAGER_ID })] }), paused: false },
    { label: "suspended manager", userId: MANAGER_ID, workspace: makeWorkspace({ canCreate: false, managerAccess: { status: "suspended", classAllowance: 2, activatedAt: NOW, responsibilityVersion: "2026-12-31" } }), paused: false },
    { label: "closed manager access", userId: MANAGER_ID, workspace: makeWorkspace({ canCreate: false, managerAccessOpen: false }), paused: true },
  ])("shows student view without manager controls for $label", async ({ userId, workspace, paused }) => {
    renderClassPage({ userId, workspace });
    expect(await findTitle()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh attendance" })).toBeInTheDocument();
    expectNoManagerControls();
    expect(Boolean(screen.queryByText("Beadle manager access is currently paused"))).toBe(paused);
  });

  it("renders manager metadata, schedule fallback, beta badge, paused notice, and tab navigation", async () => {
    const user = userEvent.setup();
    const { router } = renderClassPage({
      workspace: makeWorkspace({ managerAccessOpen: false, patterns: [], classes: [makeClass({ record_kind: "synthetic_beta", semester: null, school_year: null, term: "Legacy Term", units: 1 })] }),
      attendance: makeAttendance({ patterns: [{ ...patternMW, id: "p2", weekdays: [2, 4], start_time: "13:00:00", end_time: "14:00:00", position: 1 }, { ...patternMW, id: "p1", position: 0 }, { ...patternMW, id: "p3", class_id: "cls-other", position: 2 }] }),
    });
    expect(await findTitle()).toBeInTheDocument();
    for (const text of ["Beta practice", "CSMC313 · ZC32Am · Legacy Term · 1 unit", "Scheduled deletion: March 31, 2027 (Manila time)"]) expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Beadle manager access is currently paused");
    await waitFor(() => expect(within(screen.getByLabelText("Class schedule")).getAllByText(/AM|PM/).map((el) => el.textContent)).toEqual(["MW 9:00 AM–10:30 AM", "TTH 1:00 PM–2:00 PM"]));
    for (const [tab, expected] of [[/Meetings/, "?view=meetings"], [/My attendance/, "?view=my-attendance"], [/^Class/, ""]] as const) {
      await user.click(screen.getByRole("tab", { name: tab }));
      await waitFor(() => expect(router.state.location.searchStr).toBe(expected));
    }
    expect(router.history.length).toBe(1);
  });
});

describe("ManagerClassView archive, archived state, and deletion date", () => {
  it("confirms archive, cancels cleanly, deduplicates double-click, sends exact payload, and navigates on success", async () => {
    const user = userEvent.setup();
    const reply = deferred<CommandResult>();
    const { classesGateway } = renderClassPage({ onClassCommand: () => reply.promise });
    await findTitle();
    const first = await openArchiveDialog(user);
    expect(classesGateway.command).not.toHaveBeenCalled();
    await clickBtn(user, "Cancel", within(first));
    await waitGone(() => screen.queryByRole("alertdialog"));
    expect(classesGateway.command).not.toHaveBeenCalled();
    const confirm = within(await openArchiveDialog(user)).getByRole("button", { name: "Archive class" });
    await user.dblClick(confirm);
    expect(classesGateway.command).toHaveBeenCalledTimes(1);
    expect(classesGateway.command).toHaveBeenCalledWith("archive_class", { class_id: "cls-1", revision: 7 }, expect.any(String));
    expect(confirm).toBeDisabled();
    reply.resolve({ id: "cls-1" });
    expect(await findTitle("Classes index")).toBeInTheDocument();
  });

  it("shows refusal message and stays on page when archive_class is refused", async () => {
    const user = userEvent.setup();
    const { router } = renderClassPage({ onClassCommand: async () => { throw new ClassCommandError("Publish or cancel draft meetings before archiving."); } });
    await findTitle();
    const dialog = await openArchiveDialog(user);
    await clickBtn(user, "Archive class", within(dialog));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Publish or cancel draft meetings before archiving.");
    expect(router.state.location.pathname).toBe("/classes/cls-1");
  });

  it("hides/disables write controls on archived classes and keeps controls active past deletion date", async () => {
    const user = userEvent.setup();
    const archivedCls = makeClass({ archived_at: "2026-11-30T10:00:00Z" });
    const populated = renderClassPage({ workspace: makeWorkspace({ classes: [archivedCls], requests: [req("r1", "Abad, Bea")] }), attendance: makeAttendance({ sessions: [makeMeeting("s-pub")] }) });
    expect(await screen.findByText("Archived")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit class" })).toHaveAttribute("href", "/classes/cls-1/edit");
    for (const name of ["Share class", "Take attendance", "Approve join request for Abad, Bea", "Deny join request for Abad, Bea"]) expect(screen.getByRole("button", { name })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Match student for Abad, Bea" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /^Edit / })).not.toBeInTheDocument();
    await clickBtn(user, "More class actions");
    expect(await screen.findByRole("menuitem", { name: "Class archived" })).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("tab", { name: /Meetings/ }));
    expect(await screen.findByRole("button", { name: "Create report" })).toBeEnabled();
    populated.unmount();
    const emptyArchived = renderClassPage({ workspace: makeWorkspace({ classes: [archivedCls], enrollments: [] }) });
    expect(await screen.findByText("No students on the class list yet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add students" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Meetings/ }));
    expect(await screen.findByText("No meetings yet")).toBeInTheDocument();
    expect(within(screen.getByRole("tabpanel")).queryByRole("button", { name: "Take attendance" })).not.toBeInTheDocument();
    emptyArchived.unmount();
    renderClassPage({ workspace: makeWorkspace({ classes: [makeClass({ delete_after: "2025-01-15" })] }) });
    expect(await screen.findByText("Scheduled deletion: January 15, 2025 (Manila time)")).toBeInTheDocument();
    for (const name of ["Take attendance", "Share class"]) expect(screen.getByRole("button", { name })).toBeEnabled();
  });
});

describe("ManagerClassView sessions and roster", () => {
  it("orders sessions by state and time, renders counts/labels, hides async L and cancelled counts, and excludes cancelled from held count", async () => {
    const draft = (session_id: string, marks: Record<string, "P" | "A" | "L">) => ({ session_id, revision: 1, base_revision: 1, roster_revision: 5, roster: [], marks, saved_at: NOW, retired_at: null });
    const full = renderClassPage({
      initialPath: "/classes/cls-1?view=meetings",
      attendance: makeAttendance({
        sessions: [
          makeMeeting("s-cancel", { state: "cancelled", local_date: "2026-10-20" }), makeMeeting("s-pub-am", { state: "published", local_date: "2026-10-14", scheduled_time: "09:00:00" }),
          makeMeeting("s-pub-pm", { state: "published", local_date: "2026-10-14", scheduled_time: "13:30:00", modality: "online_sync" }),
          makeMeeting("s-draft-old", { state: "draft", local_date: "2026-10-10", modality: "async" }), makeMeeting("s-draft-new", { state: "draft", local_date: "2026-10-15" }),
        ],
        drafts: [draft("s-draft-new", { a: "P", b: "P", c: "A", d: "L" }), draft("s-draft-old", { a: "P", b: "A", c: "L" })],
        records: [rec("s-pub-pm", "e1", "P"), rec("s-pub-pm", "e2", "A"), rec("s-pub-pm", "e3", "L"), rec("s-pub-pm", "e4", "L"), rec("s-pub-am", "e1", "P"), rec("s-cancel", "e1", "A")],
      }),
    });
    const items = within(await screen.findByRole("list", { name: "Class meetings" })).getAllByRole("listitem");
    expect(screen.getByText("2 published meetings")).toBeInTheDocument();
    expect(items.map((el) => within(el).getByRole("link").getAttribute("href"))).toEqual([
      "/classes/cls-1/meetings/s-draft-new", "/classes/cls-1/meetings/s-draft-old", "/classes/cls-1/meetings/s-pub-pm", "/classes/cls-1/meetings/s-pub-am", "/classes/cls-1/meetings/s-cancel",
    ]);
    for (const [idx, expected, forbidden] of [
      [0, /Draft.*P 2.*A 1.*L 1/, null], [1, /Async.*Draft.*P 1.*A 1/, /^L \d/],
      [2, /Online sync.*1:30 PM.*Published.*P 1.*A 1.*L 2/, null], [3, /Face to face.*9:00 AM.*Published.*P 1.*A 0.*L 0/, null],
      [4, /Cancelled/, /^[PAL] \d/],
    ] as const) {
      expect(items[idx]).toHaveTextContent(expected);
      if (forbidden) expect(within(items[idx]!).queryByText(forbidden)).not.toBeInTheDocument();
    }
    full.unmount();
    renderClassPage({ initialPath: "/classes/cls-1?view=meetings", attendance: makeAttendance({ sessions: [makeMeeting("s-c", { state: "cancelled" }), makeMeeting("s-d", { state: "draft" })] }) });
    expect(await screen.findByRole("list", { name: "Class meetings" })).toBeInTheDocument();
    expect(screen.queryByText(/published meeting/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create report" })).not.toBeInTheDocument();
  });

  it("handles meetings error retry and empty state", async () => {
    const user = userEvent.setup();
    let fail = true;
    const { attendanceGateway } = renderClassPage({ initialPath: "/classes/cls-1?view=meetings", loadAttendance: async () => { if (fail) throw new Error("att"); return makeAttendance(); } });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Meetings could not be loaded. Check your connection and retry.");
    fail = false;
    await clickBtn(user, "Retry", within(alert));
    expect(await findTitle("No meetings yet")).toBeInTheDocument();
    expect(attendanceGateway.load).toHaveBeenCalledTimes(2);
    await clickBtn(user, "Take attendance", within(screen.getByRole("tabpanel")));
    expect(await screen.findByRole("dialog", { name: "Take attendance" })).toBeInTheDocument();
  });

  it("sorts roster, excludes removed/other-class rows, computes published-only stats and AF badge, and handles empty/pending states", async () => {
    const published = [1, 2, 3, 4].map((n) => makeMeeting(`pub-${n}`, { local_date: `2026-10-0${n}` }));
    const populated = renderClassPage({
      workspace: makeWorkspace({
        enrollments: [
          makeStudent("enr-santos", "Santos, Laya", { linked_user_id: "u-santos" }), makeStudent("enr-removed", "Bautista, Removed", { removed_at: "2026-10-15T00:00:00Z" }),
          makeStudent("enr-other", "Alvarez, Other", { class_id: "cls-other" }), makeStudent("enr-cruz", "Cruz, Amihan"), makeStudent("enr-abad", "Abad, Bea"),
        ],
        requests: [req("r1", "Abad, Bea"), req("r2", "Cruz, Amihan", { state: "approved" }), req("r3", "Other, Student", { class_id: "cls-other" })],
      }),
      attendance: makeAttendance({
        sessions: [...published, makeMeeting("draft-1", { state: "draft", local_date: "2026-10-09" }), makeMeeting("cancel-1", { state: "cancelled", local_date: "2026-10-08" })],
        records: [
          rec("pub-1", "enr-abad", "A", true), rec("pub-2", "enr-abad", "A"), rec("pub-3", "enr-abad", "A"), rec("pub-4", "enr-abad", "A"),
          rec("pub-1", "enr-cruz", "A"), rec("pub-2", "enr-cruz", "A"), rec("pub-3", "enr-cruz", "A"), rec("pub-4", "enr-cruz", "L"),
          rec("draft-1", "enr-cruz", "A"), rec("cancel-1", "enr-cruz", "L"),
        ],
      }),
    });
    const classList = await screen.findByRole("region", { name: "Class list" });
    await waitFor(() => expect(within(classList).getByText(AF_REVIEW_DISCLAIMER)).toBeInTheDocument());
    const rows = within(classList).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getAllByRole("cell").slice(0, 3).map((c) => c.textContent)).toEqual(["Abad, Bea", "AF4(1 excused)", "0"]);
    expect(within(rows[0]!).getByText("Not linked")).toBeInTheDocument();
    expect(within(rows[1]!).getAllByRole("cell").slice(0, 3).map((c) => c.textContent)).toEqual(["Cruz, Amihan", "3", "1"]);
    expect(within(rows[2]!).getAllByRole("cell")[0]).toHaveTextContent(/^Santos, Laya/);
    expect(within(rows[2]!).getByRole("img", { name: "Account linked" })).toBeInTheDocument();
    expect(screen.queryByText("Bautista, Removed")).not.toBeInTheDocument();
    expect(screen.queryByText("Alvarez, Other")).not.toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Join requests" })).getAllByRole("listitem")).toHaveLength(1);
    populated.unmount();
    const withinLimit = renderClassPage({ attendance: makeAttendance({ sessions: published, records: [rec("pub-1", "enr-abad", "A")] }) });
    const abad = within(await screen.findByRole("region", { name: "Class list" })).getAllByRole("row")[1]!;
    await waitFor(() => expect(within(abad).getAllByRole("cell")[1]).toHaveTextContent("1"));
    expect(screen.queryByText(AF_REVIEW_DISCLAIMER)).not.toBeInTheDocument();
    withinLimit.unmount();
    const empty = renderClassPage({ workspace: makeWorkspace({ enrollments: [] }) });
    expect(await screen.findByText("No students on the class list yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add students" })).toHaveAttribute("href", "/classes/cls-1/edit");
    empty.unmount();
    renderClassPage({ loadAttendance: () => deferred<AttendanceData>().promise });
    const pendingRow = within(await screen.findByRole("region", { name: "Class list" })).getAllByRole("row")[1]!;
    expect(within(pendingRow).getAllByRole("cell").slice(1, 3).map((c) => c.textContent)).toEqual(["-", "-"]);
    expect(screen.queryByText(AF_REVIEW_DISCLAIMER)).not.toBeInTheDocument();
  });

  it("opens edit dialog for the clicked non-first student and sends rename_enrollment for that student", async () => {
    const user = userEvent.setup();
    const { classesGateway } = renderClassPage();
    await findTitle();
    await clickBtn(user, "Edit Santos, Laya");
    const dialog = await screen.findByRole("dialog", { name: "Edit student" });
    expect(within(dialog).getByLabelText("Surname")).toHaveValue("Santos");
    expect(within(dialog).getByLabelText("Given name")).toHaveValue("Laya");
    await user.clear(within(dialog).getByLabelText("Given name"));
    await user.type(within(dialog).getByLabelText("Given name"), "Laya R.");
    await clickBtn(user, "Save changes", within(dialog));
    await waitFor(() => expect(classesGateway.command).toHaveBeenCalledWith(
      "rename_enrollment", { class_id: "cls-1", enrollment_id: "enr-santos", roster_revision: 5, roster_name: "Santos, Laya R." }, expect.any(String),
    ));
  });
});

describe("ManagerClassView dialogs, refresh resilience, and offline mode", () => {
  it("opens Take attendance, Share, and Report controls for this class and closes each", async () => {
    const user = userEvent.setup();
    const { classesGateway } = renderClassPage({
      workspace: makeWorkspace({ invites: [{ id: "inv-other", class_id: "cls-other", expires_at: futureIso(7), revoked_at: null }, { id: "inv-active", class_id: "cls-1", expires_at: futureIso(3), revoked_at: null }] }),
      attendance: makeAttendance({ sessions: [makeMeeting("pub-1")], records: [rec("pub-1", "enr-abad", "P")] }),
    });
    await findTitle();
    await clickBtn(user, "Take attendance");
    const sheet = await screen.findByRole("dialog", { name: "Take attendance" });
    expect(within(sheet).getByLabelText("Date")).toHaveValue(localToday());
    await clickBtn(user, "Cancel", within(sheet));
    await waitGone(() => screen.queryByRole("dialog", { name: "Take attendance" }));
    await clickBtn(user, "Share class");
    expect(await screen.findByText("An invite link is currently active")).toBeInTheDocument();
    expect(classesGateway.command).not.toHaveBeenCalled();
    await clickBtn(user, "Revoke link");
    await waitFor(() => expect(classesGateway.command).toHaveBeenCalledWith("revoke_invite", { invite_id: "inv-active" }, expect.any(String)));
    await user.keyboard("{Escape}");
    await waitGone(() => screen.queryByText("Share class access"));
    await user.click(screen.getByRole("tab", { name: /Meetings/ }));
    await user.click(await screen.findByRole("button", { name: "Create report" }));
    const report = await screen.findByRole("dialog", { name: "Create attendance report" });
    expect(within(report).getByText("1 of 1 meetings selected")).toBeInTheDocument();
    await clickBtn(user, "Preview report", within(report));
    expect(within(report).getByText("Automata 1")).toBeInTheDocument();
    await user.click(within(report).getAllByRole("button", { name: "Close" })[0]!);
    await waitGone(() => screen.queryByRole("dialog"));
  });

  it("keeps page and open dialog on failed or non-removing refetch, and closes edit dialog when student is removed", async () => {
    const user = userEvent.setup();
    let ws = makeWorkspace(), failClasses = false, failAttendance = false;
    const { queryClient } = renderClassPage({
      loadClasses: async () => { if (failClasses) throw new Error("transient"); return ws; },
      loadAttendance: async () => { if (failAttendance) throw new Error("transient"); return makeAttendance({ sessions: [makeMeeting("pub-1")] }); },
    });
    await findTitle();
    await clickBtn(user, "Edit Cruz, Amihan");
    await user.type(within(await screen.findByRole("dialog", { name: "Edit student" })).getByLabelText("Given name"), " X");
    failClasses = true;
    await refetchAndFlush(queryClient, ["classes", MANAGER_ID]);
    expect(screen.getByRole("heading", { name: "Automata 1", hidden: true })).toBeInTheDocument();
    expect(screen.queryByText("Class unavailable")).not.toBeInTheDocument();
    expect(within(screen.getByRole("dialog", { name: "Edit student" })).getByLabelText("Given name")).toHaveValue("Amihan X");
    failClasses = false;
    ws = makeWorkspace({ classes: [makeClass({ roster_revision: 6 })] });
    await refetchAndFlush(queryClient, ["classes", MANAGER_ID]);
    expect(await screen.findByText(/class list changed while you were editing/i)).toBeInTheDocument();
    ws = makeWorkspace({ enrollments: ws.enrollments.map((r) => (r.id === "enr-cruz" ? { ...r, removed_at: NOW } : r)) });
    await refetchAndFlush(queryClient, ["classes", MANAGER_ID]);
    await waitGone(() => screen.queryByRole("dialog", { name: "Edit student" }));
    await user.click(screen.getByRole("tab", { name: /Meetings/ }));
    expect(await screen.findByRole("list", { name: "Class meetings" })).toBeInTheDocument();
    failAttendance = true;
    await refetchAndFlush(queryClient, ["attendance", MANAGER_ID, "cls-1"]);
    expect(screen.getByRole("list", { name: "Class meetings" })).toBeInTheDocument();
    expect(screen.queryByText(/Meetings could not be loaded/)).not.toBeInTheDocument();
  });

  it("never claims to be saving while only offline", async () => {
    const user = userEvent.setup();
    renderClassPage();
    await findTitle();
    setOnline(false);
    await clickBtn(user, "Share class");
    expect(await screen.findByText("No active invite link yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Generate invite link" })).toBeDisabled();
    await user.keyboard("{Escape}");
    await clickBtn(user, "Edit Abad, Bea");
    const dialog = await screen.findByRole("dialog", { name: "Edit student" });
    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeDisabled();
    await clickBtn(user, "Cancel", within(dialog));
    await waitGone(() => screen.queryByRole("dialog"));
  });

  it("disables write controls and shows offline messages while offline", async () => {
    const user = userEvent.setup();
    const { classesGateway, attendanceGateway } = renderClassPage({
      workspace: makeWorkspace({ requests: [req("r1", "Abad, Bea")], invites: [{ id: "inv-1", class_id: "cls-1", expires_at: futureIso(1), revoked_at: null }] }),
    });
    await findTitle();
    setOnline(false);
    const join = screen.getByRole("region", { name: "Join requests" });
    expect(await within(join).findByRole("alert")).toHaveTextContent("Offline. Connect before making changes.");
    expect(within(join).getByRole("button", { name: "Approve join request for Abad, Bea" })).toBeDisabled();
    expect(within(join).getByRole("button", { name: "Deny join request for Abad, Bea" })).toBeDisabled();
    for (const [trigger, role, text, disabledBtn, closeBy] of [
      ["Take attendance", "status", "Offline. Connect before starting a meeting.", "Start meeting", "Cancel"],
      ["Share class", "alert", "Offline. Connect before making changes.", "Revoke link", "Escape"],
      ["Edit Abad, Bea", "alert", "Offline. Connect before making changes.", "Remove student", "Escape"],
    ] as const) {
      await clickBtn(user, trigger);
      const dlg = await screen.findByRole("dialog");
      expect(within(dlg).getByRole(role)).toHaveTextContent(text);
      expect(within(dlg).getByRole("button", { name: disabledBtn })).toBeDisabled();
      if (closeBy === "Cancel") await clickBtn(user, "Cancel", within(dlg)); else await user.keyboard("{Escape}");
    }
    const archiveDialog = await openArchiveDialog(user);
    expect(within(archiveDialog).getByRole("alert")).toHaveTextContent("Offline. Connect before making changes.");
    const archiveConfirm = within(archiveDialog).getByRole("button", { name: "Archive class" });
    expect(archiveConfirm).toBeDisabled();
    fireEvent.click(archiveConfirm);
    await clickBtn(user, "Cancel", within(archiveDialog));
    await waitGone(() => screen.queryByRole("alertdialog"));
    expect(classesGateway.command).not.toHaveBeenCalled();
    expect(attendanceGateway.command).not.toHaveBeenCalled();
  });
});
