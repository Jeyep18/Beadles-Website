import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { localToday } from "@/features/attendance/model";
import { ClassesContext } from "@/features/classes/context";
import { ClassCommandError, type ClassesGateway, type ClassRecord, type CommandResult, type LaunchStatus, type WorkspaceData } from "@/features/classes/gateway";
import { DEFAULT_CLASS_ALLOWANCE, defaultSchoolYear, PRIVACY_NOTICE_VERSION, RESPONSIBILITY_VERSION, ROSTER_LIMIT } from "@/features/classes/model";
import { useClassesData, useLaunchStatus } from "@/features/classes/queries";
import { CreateClassPage } from "@/features/classes/wizard/create-class-page";
import { defaultTermMonths } from "@/features/classes/wizard/wizard-helpers";

const USER_ID = "synthetic-beadle-1";
const OPEN_LAUNCH: LaunchStatus = { applicationsOpen: false, appHold: false, activationOpen: true, classCreationOpen: true, capacityRequestsOpen: true };
const VERIFY_ERR = /Confirm that these names came from classmates who agreed/;
const CONSENT_ERR = /Confirm that you obtained informed consent/;

beforeAll(() => {
  if (typeof Element !== "undefined") {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.setPointerCapture ??= () => {};
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
  }
  if (typeof window !== "undefined" && !("ResizeObserver" in window)) vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { vi.restoreAllMocks(); setOnline(true); });
const setOnline = (online: boolean) => {
  Object.defineProperty(navigator, "onLine", { configurable: true, value: online });
  act(() => { onlineManager.setOnline(online); window.dispatchEvent(new Event(online ? "online" : "offline")); });
};

const makeClass = (id: string): ClassRecord => ({
  id, main_beadle_id: USER_ID, title: `Class ${id}`, code: "CSMC101", section: "A", term: "First semester 2026–2027",
  semester: "first", school_year: "2026-2027", units: 3, timezone: "Asia/Manila", archived_at: null, revision: 1, roster_revision: 1,
});
const makeWorkspace = (overrides: Partial<WorkspaceData> = {}): WorkspaceData => ({
  canCreate: true, managerAccessOpen: true, capacityRequests: [], application: null, classes: [],
  enrollments: [], requests: [], invites: [], patterns: [], summaries: [], contacts: [], consentVersion: PRIVACY_NOTICE_VERSION,
  managerAccess: { status: "active", classAllowance: DEFAULT_CLASS_ALLOWANCE, activatedAt: "2026-12-20T00:00:00Z", responsibilityVersion: RESPONSIBILITY_VERSION },
  ...overrides,
});

function QueryProbe() {
  const classes = useClassesData(USER_ID);
  const launch = useLaunchStatus();
  return <output aria-label="query state">{`${classes.data?.classes.length ?? 0}:${launch.data?.classCreationOpen ?? ""}:${classes.isError}`}</output>;
}

function renderWizard(options: { workspace?: WorkspaceData; launchStatus?: LaunchStatus; command?: ClassesGateway["command"]; probe?: boolean } = {}) {
  let workspace = options.workspace ?? makeWorkspace();
  let launch = options.launchStatus ?? OPEN_LAUNCH;
  let err: Error | null = null;
  const load = vi.fn(async () => { if (err) throw err; return workspace; });
  const launchStatus = vi.fn(async () => { if (err) throw err; return launch; });
  const command = vi.fn<ClassesGateway["command"]>(options.command ?? (async (): Promise<CommandResult> => ({ id: "cls-new-1" })));
  const gateway: ClassesGateway = { applicationsOpen: vi.fn(async () => launch.applicationsOpen), launchStatus, load, command };
  const root = createRootRoute({ component: () => <Outlet /> });
  const detail = createRoute({ getParentRoute: () => root, path: "/classes/$classId", component: function ClassStub() { return <p>Class {detail.useParams().classId}</p>; } });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/classes", component: () => <p>Classes home</p> }),
      createRoute({ getParentRoute: () => root, path: "/classes/new", component: () => <CreateClassPage userId={USER_ID} /> }),
      detail,
      createRoute({ getParentRoute: () => root, path: "/privacy", component: () => <p>Privacy</p> }),
    ]),
    history: createMemoryHistory({ initialEntries: ["/classes/new"] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(<QueryClientProvider client={queryClient}><ClassesContext.Provider value={gateway}>{options.probe && <QueryProbe />}<RouterProvider router={router} /></ClassesContext.Provider></QueryClientProvider>);
  return {
    view, router, queryClient, load, launchStatus, command,
    setWorkspace: (next: WorkspaceData) => { err = null; workspace = next; },
    setLaunchStatus: (next: LaunchStatus) => { err = null; launch = next; },
    setError: (next: Error | null) => { err = next; },
  };
}

type User = ReturnType<typeof userEvent.setup>;
const byLabel = (text: string) => screen.getByLabelText(text);
const setVal = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const fill = (pairs: Record<string, string>) => { for (const [k, v] of Object.entries(pairs)) setVal(byLabel(k), v); };
const setRow = (idx: number, surname: string, given: string) => { setVal(screen.getAllByLabelText("Surname")[idx]!, surname); setVal(screen.getAllByLabelText("Given name")[idx]!, given); };
const btn = (name: string | RegExp) => screen.getByRole("button", { name });
const box = (name: string | RegExp) => screen.getByRole("checkbox", { name });
const verifyBox = () => box(/I checked these names with classmates who agreed to be listed/);
const consentBox = () => box(/I shared the privacy notice and obtained affirmative informed consent/);
const choose = async (user: User, label: string, option: string) => { await user.click(screen.getByRole("combobox", { name: label })); await user.click(screen.getByRole("option", { name: option })); };
const fillStep1 = async (vals = { "Class title": "Automata 1", "Subject code": "CSMC313", Section: "ZC32Am" }) => { await screen.findByRole("heading", { name: "Create class" }); fill(vals); };
const toStep = async (user: User, target: 2 | 3 | 4, attest = false) => {
  await fillStep1();
  await user.click(btn("Continue"));
  expect(await screen.findByText("2 of 4 · Schedule")).toBeInTheDocument();
  if (target === 2) return;
  await user.click(box("Mon (M)"));
  await user.click(btn("Continue"));
  expect(await screen.findByText("3 of 4 · Class list")).toBeInTheDocument();
  if (target === 3) return;
  fill({ Surname: "Cruz", "Given name": "Amihan" });
  await user.click(btn("Continue"));
  expect(await screen.findByText("4 of 4 · Confirm")).toBeInTheDocument();
  if (attest) { await user.click(verifyBox()); await user.click(consentBox()); }
};
const fireLeaveEvents = () => {
  const unload = new Event("beforeunload", { cancelable: true }), nav = new Event("beadle-attendance-navigation", { cancelable: true });
  window.dispatchEvent(unload); window.dispatchEvent(nav);
  return { unloadPrevented: unload.defaultPrevented, navPrevented: nav.defaultPrevented };
};

describe("CreateClassPage wizard", () => {
  it.each([
    ["with beadle surname", "  Santos  ", "  Laya  ", "Santos, Laya"],
    ["without beadle surname", "   ", "Laya", undefined],
  ] as const)("sends exact create_class payload %s", async (_label, beadleSurname, beadleGiven, expectedBeadle) => {
    const user = userEvent.setup();
    const schoolYear = defaultSchoolYear(localToday());
    const term = defaultTermMonths("second", schoolYear);
    const { command } = renderWizard();
    await fillStep1({ "Class title": "  Automata 1  ", "Subject code": "  CSMC313  ", Section: "  ZC32Am  " });
    await choose(user, "Semester", "Second semester");
    await user.click(btn("Continue"));
    fill({ Units: "4.5", "End time": "10:30" });
    await user.click(box("Mon (M)"));
    await user.click(box("Wed (W)"));
    await user.click(btn("Add schedule"));
    await user.click(screen.getAllByRole("checkbox", { name: "Tue (T)" })[1]!);
    await user.click(screen.getAllByRole("checkbox", { name: "Thu (TH)" })[1]!);
    setVal(screen.getAllByLabelText("Start time")[1]!, "13:00");
    setVal(screen.getAllByLabelText("End time")[1]!, "14:30");
    await user.click(btn("Continue"));
    fill({ "Your surname": beadleSurname, "Your given name": beadleGiven, Surname: "  Cruz  ", "Given name": "  Amihan  " });
    await user.click(btn("Add student"));
    await user.click(btn("Add student"));
    setRow(2, "Reyes", "Marco");
    await user.click(btn("Continue"));
    await user.click(verifyBox()); await user.click(consentBox()); await user.click(btn("Create class"));
    await waitFor(() => expect(command).toHaveBeenCalledTimes(1));
    expect(command.mock.calls[0]![0]).toBe("create_class");
    expect(command.mock.calls[0]![1]).toEqual({
      title: "Automata 1", code: "CSMC313", section: "ZC32Am", semester: "second",
      school_year: schoolYear, term_start_month: term.term_start_month, term_end_month: term.term_end_month, units: 4.5,
      patterns: [{ weekdays: [1, 3], start_time: "09:00", end_time: "10:30" }, { weekdays: [2, 4], start_time: "13:00", end_time: "14:30" }],
      names: ["Cruz, Amihan", "Reyes, Marco"], verified: true, consent_attested: true, notice_version: PRIVACY_NOTICE_VERSION,
      ...(expectedBeadle ? { beadle_name: expectedBeadle } : {}),
    });
    expect("beadle_name" in command.mock.calls[0]![1]).toBe(Boolean(expectedBeadle));
  });

  it("requires both verification and consent checkboxes, showing each error and focusing the missing one", async () => {
    const user = userEvent.setup();
    const { command } = renderWizard();
    await toStep(user, 4);
    await user.click(btn("Create class"));
    expect(screen.getByText(VERIFY_ERR)).toBeInTheDocument(); expect(screen.getByText(CONSENT_ERR)).toBeInTheDocument(); expect(verifyBox()).toHaveFocus();
    await user.click(consentBox()); await user.click(btn("Create class"));
    expect(screen.getByText(VERIFY_ERR)).toBeInTheDocument(); expect(screen.queryByText(CONSENT_ERR)).not.toBeInTheDocument(); expect(verifyBox()).toHaveFocus();
    await user.click(consentBox()); await user.click(verifyBox()); await user.click(btn("Create class"));
    expect(screen.queryByText(VERIFY_ERR)).not.toBeInTheDocument(); expect(screen.getByText(CONSENT_ERR)).toBeInTheDocument(); expect(consentBox()).toHaveFocus();
    expect(command).not.toHaveBeenCalled();
  });

  it.each([
    ["missing title", { "Class title": "", "Subject code": "CSMC313", Section: "ZC32Am" }, false, "Enter the class title."],
    ["missing code", { "Class title": "Automata 1", "Subject code": "", Section: "ZC32Am" }, false, "Enter the subject code."],
    ["missing section", { "Class title": "Automata 1", "Subject code": "CSMC313", Section: "" }, false, "Enter the class section."],
    ["bad term months", { "Class title": "Automata 1", "Subject code": "CSMC313", Section: "ZC32Am" }, true, /Enter valid semester start and end months/],
  ] as const)("blocks step 1 Continue on %s", async (_label, vals, badTerm, errorMsg) => {
    const user = userEvent.setup();
    renderWizard();
    await fillStep1(vals);
    if (badTerm) await choose(user, "End month", "July");
    await user.click(btn("Continue"));
    expect(screen.getByText(errorMsg)).toBeInTheDocument();
    expect(screen.getByText("1 of 4 · Details")).toBeInTheDocument();
    expect(screen.queryByText("2 of 4 · Schedule")).not.toBeInTheDocument();
  });

  it.each([
    ["units 0", "0", true, false, false],
    ["units 0.25", "0.25", true, false, false],
    ["units 13", "13", true, false, false],
    ["blank units", "", true, false, false],
    ["no weekday", "3", false, false, false],
    ["overlapping schedules", "3", true, true, false],
    ["end time before start", "3", true, false, true],
  ] as const)("blocks step 2 Continue on %s", async (_label, unitsVal, pickMon, overlap, badTime) => {
    const user = userEvent.setup();
    renderWizard();
    await toStep(user, 2);
    setVal(byLabel("Units"), unitsVal);
    if (pickMon) await user.click(box("Mon (M)"));
    if (overlap) { await user.click(btn("Add schedule")); await user.click(screen.getAllByRole("checkbox", { name: "Mon (M)" })[1]!); }
    if (badTime) setVal(byLabel("End time"), "08:00");
    await user.click(btn("Continue"));
    expect(screen.getByText("2 of 4 · Schedule")).toBeInTheDocument();
    expect(screen.queryByText("3 of 4 · Class list")).not.toBeInTheDocument();
  });

  it.each([
    ["no students", false, "", "", "Enter at least one student's surname."],
    ["missing given name", true, "Reyes", "", "Enter given name."],
    ["missing surname", true, "", "Marco", "Enter surname."],
    ["name over 120 characters", true, "A".repeat(65), "B".repeat(65), "Keep full name within 120 characters."],
  ] as const)("blocks step 3 Continue on %s", async (_label, withValidRow, surname, given, errorMsg) => {
    const user = userEvent.setup();
    renderWizard();
    await toStep(user, 3);
    if (withValidRow) { fill({ Surname: "Cruz", "Given name": "Amihan" }); await user.click(btn("Add student")); }
    setRow(withValidRow ? 1 : 0, surname, given);
    await user.click(btn("Continue"));
    expect(screen.getByText(errorMsg)).toBeInTheDocument();
    expect(screen.getByText("3 of 4 · Class list")).toBeInTheDocument();
    expect(screen.queryByText("4 of 4 · Confirm")).not.toBeInTheDocument();
  });

  it("warns on duplicate student names without blocking and caps pasted rows at the roster limit", async () => {
    const user = userEvent.setup();
    renderWizard();
    await toStep(user, 3);
    fill({ Surname: "Cruz", "Given name": "Amihan" });
    await user.click(btn("Add student"));
    setRow(1, "Cruz", "Amihan");
    expect(screen.getByRole("status")).toHaveTextContent(/Duplicate name: Cruz, Amihan/);
    await user.click(btn("Continue"));
    expect(await screen.findByText("4 of 4 · Confirm")).toBeInTheDocument();
    expect(screen.getByText("2 students")).toBeInTheDocument();
    await user.click(btn("Back"));
    const many = Array.from({ length: ROSTER_LIMIT + 1 }, (_, i) => `Surname${i}, Given${i}`).join("\n");
    fireEvent.paste(screen.getAllByLabelText("Surname")[0]!, { clipboardData: { getData: () => many } });
    expect(screen.getByText(`${ROSTER_LIMIT} / ${ROSTER_LIMIT} students`)).toBeInTheDocument();
    expect(btn("Add student")).toBeDisabled();
  });

  it("counts the beadle toward the roster limit", async () => {
    const user = userEvent.setup();
    renderWizard();
    await toStep(user, 3);
    const next = btn("Continue"), ownSurname = byLabel("Your surname");
    const many = Array.from({ length: ROSTER_LIMIT }, (_, i) => `Surname${i}, Given${i}`).join("\n");
    fireEvent.paste(byLabel("Surname"), { clipboardData: { getData: () => many } });
    expect(screen.getByText(`${ROSTER_LIMIT} / ${ROSTER_LIMIT} students`)).toBeInTheDocument();
    setVal(ownSurname, "Santos");
    expect(screen.getByText(`${ROSTER_LIMIT + 1} / ${ROSTER_LIMIT} students`)).toBeInTheDocument();
    expect(screen.getByText(/Remove extra rows before continuing/)).toBeInTheDocument();
    fireEvent.click(next);
    expect(screen.getByText("3 of 4 · Class list")).toBeInTheDocument();
    setVal(ownSurname, "");
    fireEvent.click(next);
    expect(await screen.findByText("4 of 4 · Confirm")).toBeInTheDocument();
  });

  it.each([
    [1, "The class list is full, so Surname99, Given99 was not added."],
    [3, "The class list is full, so the last 3 pasted names were not added, starting with Surname99, Given99."],
  ])("names the pasted students who did not fit when %i are over", async (extra, message) => {
    const user = userEvent.setup();
    const { container } = renderWizard().view;
    await toStep(user, 3);
    setVal(byLabel("Your surname"), "Santos");
    const pasted = Array.from({ length: ROSTER_LIMIT - 1 + extra }, (_, i) => `Surname${i}, Given${i}`).join("\n");
    fireEvent.paste(byLabel("Surname"), { clipboardData: { getData: () => pasted } });
    expect(screen.getByText(`${ROSTER_LIMIT} / ${ROSTER_LIMIT} students`)).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    fireEvent.click(container.querySelector('[aria-label="Remove Surname0, Given0"]')!);
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it("preserves all typed values when navigating Back across every step", async () => {
    const user = userEvent.setup();
    renderWizard();
    await fillStep1({ "Class title": "Distributed Systems", "Subject code": "CSMC410", Section: "ZC42" });
    await choose(user, "Semester", "Second semester");
    await user.click(btn("Continue"));
    fill({ Units: "4.5", "Start time": "13:30", "End time": "15:00" });
    await user.click(box("Tue (T)"));
    await user.click(btn("Continue"));
    fill({ "Your surname": "Santos", "Your given name": "Laya", Surname: "Cruz", "Given name": "Amihan" });
    await user.click(btn("Add student"));
    setRow(1, "Reyes", "Marco");
    await user.click(btn("Continue"));
    expect(await screen.findByText("4 of 4 · Confirm")).toBeInTheDocument();
    await user.click(btn("Back"));
    expect(byLabel("Your surname")).toHaveValue("Santos");
    expect(byLabel("Your given name")).toHaveValue("Laya");
    expect(screen.getAllByLabelText("Surname").map((el) => (el as HTMLInputElement).value)).toEqual(["Cruz", "Reyes"]);
    expect(screen.getAllByLabelText("Given name").map((el) => (el as HTMLInputElement).value)).toEqual(["Amihan", "Marco"]);
    await user.click(btn("Back"));
    expect(byLabel("Units")).toHaveValue(4.5);
    expect(box("Tue (T)")).toBeChecked();
    expect(byLabel("Start time")).toHaveValue("13:30");
    expect(byLabel("End time")).toHaveValue("15:00");
    await user.click(btn("Back"));
    expect(byLabel("Class title")).toHaveValue("Distributed Systems");
    expect(byLabel("Subject code")).toHaveValue("CSMC410");
    expect(byLabel("Section")).toHaveValue("ZC42");
    expect(screen.getByRole("combobox", { name: "Semester" })).toHaveTextContent("Second semester");
  });

  it("keeps input on failed or unconfirmed submit, reuses operation id on retry, and rotates it when input changes", async () => {
    const user = userEvent.setup();
    let attempt = 0;
    const { command } = renderWizard({
      command: async () => (++attempt === 1 ? Promise.reject(new Error("network lost")) : attempt === 2 ? Promise.reject(new ClassCommandError("Class creation is paused.")) : { id: "cls-retried" }),
    });
    await toStep(user, 4, true);
    await user.click(btn("Create class"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/The action was not confirmed/i);
    expect(screen.getByText("4 of 4 · Confirm")).toBeInTheDocument();
    expect(screen.getByText("Automata 1")).toBeInTheDocument();
    await user.click(btn("Create class"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Class creation is paused.");
    expect(command.mock.calls[1]![2]).toBe(command.mock.calls[0]![2]);
    await user.click(screen.getAllByRole("button", { name: "Edit" })[0]!);
    setVal(byLabel("Class title"), "Automata 2");
    for (let i = 0; i < 3; i++) await user.click(btn("Continue"));
    await user.click(btn("Create class"));
    expect(await screen.findByText("Class cls-retried")).toBeInTheDocument();
    expect(command).toHaveBeenCalledTimes(3);
    expect(command.mock.calls[2]![2]).not.toBe(command.mock.calls[0]![2]);
  });

  it("blocks double submit and disables submit while pending", async () => {
    const user = userEvent.setup();
    let resolveCommand!: (result: CommandResult) => void;
    const { command } = renderWizard({ command: () => new Promise<CommandResult>((resolve) => { resolveCommand = resolve; }) });
    await toStep(user, 4, true);
    const submit = btn("Create class");
    await user.click(submit);
    expect(btn("Creating…")).toBeDisabled();
    fireEvent.submit(submit.closest("form")!);
    await user.click(btn("Creating…"));
    expect(command).toHaveBeenCalledTimes(1);
    resolveCommand({ id: "cls-once" });
    expect(await screen.findByText("Class cls-once")).toBeInTheDocument();
  });

  it("navigates to the new class on success without firing any leave warning", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { router } = renderWizard({ command: async () => ({ id: "cls-created-99" }) });
    let duringNav: { unloadPrevented: boolean; navPrevented: boolean } | null = null;
    router.subscribe("onBeforeNavigate", () => { duringNav = fireLeaveEvents(); });
    await toStep(user, 4, true);
    await user.click(btn("Create class"));
    expect(await screen.findByText("Class cls-created-99")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/classes/cls-created-99");
    expect(duringNav).toEqual({ unloadPrevented: false, navPrevented: false });
    expect(fireLeaveEvents()).toEqual({ unloadPrevented: false, navPrevented: false });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("leaves immediately when clean and guards leaving with discard dialog, beforeunload, and navigation confirm when dirty", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const clean = renderWizard();
    await screen.findByRole("heading", { name: "Create class" });
    expect(fireLeaveEvents()).toEqual({ unloadPrevented: false, navPrevented: false });
    expect(confirm).not.toHaveBeenCalled();
    await user.click(btn("Back to classes"));
    expect(await screen.findByText("Classes home")).toBeInTheDocument();
    clean.view.unmount();

    const dirty = renderWizard();
    await screen.findByRole("heading", { name: "Create class" });
    setVal(byLabel("Class title"), "Automata 1");
    expect(fireLeaveEvents()).toEqual({ unloadPrevented: true, navPrevented: true });
    expect(confirm).toHaveBeenCalledWith("Leave class setup? Your unsaved details will be lost.");
    confirm.mockReturnValue(true);
    expect(fireLeaveEvents()).toEqual({ unloadPrevented: true, navPrevented: false });
    await user.click(btn("Back to classes"));
    expect(screen.getByRole("alertdialog", { name: "Discard class setup?" })).toBeInTheDocument();
    await user.click(btn("Keep editing"));
    expect(byLabel("Class title")).toHaveValue("Automata 1");
    confirm.mockReturnValue(false);
    let duringDiscard: { unloadPrevented: boolean; navPrevented: boolean } | null = null;
    dirty.router.subscribe("onBeforeNavigate", () => { duringDiscard = fireLeaveEvents(); });
    await user.click(btn("Back to classes"));
    await user.click(btn("Discard setup"));
    expect(await screen.findByText("Classes home")).toBeInTheDocument();
    expect(dirty.router.state.location.pathname).toBe("/classes");
    expect(duringDiscard).toEqual({ unloadPrevented: false, navPrevented: false });
  });

  it.each([
    ["Subject code", "CSMC313", undefined],
    ["Section", "ZC32Am", undefined],
    ["Semester", undefined, "Second semester"],
    ["End month", undefined, "November"],
  ] as const)("treats a change to only %s as unsaved", async (label, text, option) => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderWizard();
    await screen.findByRole("heading", { name: "Create class" });
    expect(fireLeaveEvents()).toEqual({ unloadPrevented: false, navPrevented: false });
    if (text) setVal(byLabel(label), text);
    else await choose(user, label, option!);
    expect(fireLeaveEvents()).toEqual({ unloadPrevented: true, navPrevented: true });
    await user.click(btn("Back to classes"));
    expect(screen.getByRole("alertdialog", { name: "Discard class setup?" })).toBeInTheDocument();
  });

  it.each([
    ["a failed save", async () => Promise.reject(new Error("network lost"))],
    ["an answer without a class id", async () => ({})],
  ] as const)("still asks before leaving after %s", async (_label, command) => {
    const user = userEvent.setup();
    const { router } = renderWizard({ command });
    await toStep(user, 4, true);
    await user.click(btn("Create class"));
    await waitFor(() => expect(btn("Create class")).toBeEnabled());
    expect(router.state.location.pathname).toBe("/classes/new");
    await user.click(btn("Back to classes"));
    expect(screen.getByRole("alertdialog", { name: "Discard class setup?" })).toBeInTheDocument();
  });

  it.each([["creation paused", "0:false:false"], ["limit reached", "2:true:false"], ["refetch failure", "0:true:true"]] as const)(
    "keeps the wizard mounted and preserves typed input when a background refetch triggers %s",
    async (scenario, expectedState) => {
      const app = renderWizard({ probe: true });
      await screen.findByRole("heading", { name: "Create class" });
      setVal(byLabel("Class title"), "Automata 1");
      if (scenario === "creation paused") app.setLaunchStatus({ ...OPEN_LAUNCH, classCreationOpen: false });
      else if (scenario === "limit reached") app.setWorkspace(makeWorkspace({ classes: [makeClass("c1"), makeClass("c2")] }));
      else app.setError(new Error("connection dropped"));
      await app.queryClient.refetchQueries();
      await waitFor(() => expect(screen.getByRole("status", { name: "query state" })).toHaveTextContent(expectedState));
      expect(screen.getByRole("heading", { name: "Create class" })).toBeInTheDocument();
      expect(byLabel("Class title")).toHaveValue("Automata 1");
      expect(screen.queryByText(/Class setup unavailable|paused|limit reached/i)).not.toBeInTheDocument();
    },
  );

  it("blocks submit, preserves input, and shows the offline message when offline", async () => {
    const user = userEvent.setup();
    const { command } = renderWizard();
    await toStep(user, 4, true);
    setOnline(false);
    expect(screen.getByRole("alert")).toHaveTextContent("Offline. Connect before making changes.");
    const submit = btn("Create class");
    expect(submit).toBeDisabled();
    fireEvent.submit(submit.closest("form")!);
    expect(command).not.toHaveBeenCalled();
    expect(screen.getByText("Automata 1")).toBeInTheDocument();
    expect(screen.getByText("1 student")).toBeInTheDocument();
    setOnline(true);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(btn("Create class")).toBeEnabled();
  });

  it("moves focus to the step's first field when stepping forward and backward", async () => {
    const user = userEvent.setup();
    renderWizard();
    await screen.findByRole("heading", { name: "Create class" });
    await waitFor(() => expect(byLabel("Class title")).toHaveFocus());
    await fillStep1(); await user.click(btn("Continue")); await waitFor(() => expect(byLabel("Units")).toHaveFocus());
    await user.click(box("Mon (M)")); await user.click(btn("Continue")); await waitFor(() => expect(byLabel("Surname")).toHaveFocus());
    fill({ Surname: "Cruz", "Given name": "Amihan" }); await user.click(btn("Continue")); await waitFor(() => expect(verifyBox()).toHaveFocus());
    for (const target of ["Surname", "Units", "Class title"]) { await user.click(btn("Back")); await waitFor(() => expect(byLabel(target)).toHaveFocus()); }
  });
});
