import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AttendanceEditor } from "@/features/attendance/editor";
import {
  AttendanceError,
  type Action,
  type AttendanceGateway,
  type CommandResult,
} from "@/features/attendance/gateway";
import type { AttendanceData, Draft, Meeting } from "@/features/attendance/model";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";

const AMIHAN = "Cruz, Amihan";
const TOMAS = "Cruz, Tomas";
const AUTOSAVE_MS = 2000;
const openMeeting: Meeting = {
  id: "meeting", class_id: "class", local_date: "2026-11-05", scheduled_time: "09:00:00",
  scheduled_start: "2026-11-05T01:00:00Z", duration_minutes: 90, state: "draft", revision: 1,
  cancellation_reason: null,
};
const openDraft: Draft = {
  session_id: "meeting", revision: 1, base_revision: 1, roster_revision: 1,
  roster: [{ id: "a", name: AMIHAN }, { id: "b", name: TOMAS }],
  marks: { a: "P", b: "P" }, saved_at: "2026-11-05T01:20:00Z", retired_at: null,
};

function setup({ meeting = openMeeting }: { meeting?: Meeting } = {}) {
  const server = { draft: openDraft as Draft | null, session: meeting, rosterRevision: 1 };
  const snapshot = (): AttendanceData => structuredClone({
    serverTime: "2026-11-06T01:00:00Z", sessions: [server.session], drafts: server.draft ? [server.draft] : [],
    records: [], corrections: [], snapshots: [], contact: null, rosterRevision: server.rosterRevision, enrollments: [],
  });
  const load = vi.fn<AttendanceGateway["load"]>(async () => snapshot());
  const commit = (action: Action, input: Record<string, unknown>): CommandResult => {
    const current = server.draft!;
    server.draft = action === "reconcile_draft"
      ? {
          ...current, revision: current.revision + 1, roster_revision: server.rosterRevision,
          roster: [...current.roster, { id: "c", name: "Added, Synthetic" }], marks: { ...current.marks, c: "P" },
        }
      : { ...current, revision: current.revision + 1, marks: input.marks as Draft["marks"] };
    if (action === "publish") server.session = { ...server.session, state: "published", revision: 2 };
    return structuredClone({ id: "meeting", draft: server.draft, session: server.session });
  };
  const command = vi.fn<AttendanceGateway["command"]>(async (action, input) => commit(action, input));
  const onPublished = vi.fn();
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = (rosterRevision = 1) => (
    <QueryClientProvider client={cache}>
      <AttendanceEditor
        gateway={{ load, command }} userId="user" meeting={meeting} draft={openDraft}
        rosterRevision={rosterRevision} onPublished={onPublished}
      />
    </QueryClientProvider>
  );
  return { server, snapshot, load, commit, command, onPublished, view, ...render(view()) };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const markButton = (name: string, mark: "Absent" | "Late") =>
  within(screen.getByRole("group", { name: `Attendance for ${name}` })).getByRole("button", { name: mark });
const press = (name: string | RegExp, scope: Pick<typeof screen, "getByRole"> = screen) =>
  fireEvent.click(scope.getByRole("button", { name }));
const dialog = () => within(screen.getByRole("dialog"));
const expectPressed = (name: string, mark: "Absent" | "Late") =>
  expect(markButton(name, mark)).toHaveAttribute("aria-pressed", "true");

function goOffline() {
  vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
  act(() => { window.dispatchEvent(new Event("offline")); });
}
async function recheck() {
  act(() => { window.dispatchEvent(new Event("focus")); });
  await wait();
}
async function confirmPublish() {
  press("Review publication");
  fireEvent.click(dialog().getByRole("checkbox"));
  press("Publish attendance", dialog());
  await wait();
}
function leavingIsBlocked() {
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  const navigationAllowed = allowAttendanceNavigation();
  expect(unload.defaultPrevented).toBe(!navigationAllowed);
  return unload.defaultPrevented;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, "confirm").mockReturnValue(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("saves two seconds after the last edit with the complete marks and every revision", async () => {
  const { command } = setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  await wait(AUTOSAVE_MS - 1);
  fireEvent.click(markButton(AMIHAN, "Late"));
  await wait(AUTOSAVE_MS - 1);
  expect(command).not.toHaveBeenCalled();
  await wait(1);
  expect(command.mock.calls).toEqual([["save_draft", {
    class_id: "class", session_id: "meeting", revision: 1, draft_revision: 1, roster_revision: 1,
    marks: { a: "L", b: "A" },
  }, expect.any(String)]]);
  await wait(AUTOSAVE_MS * 3);
  expect(command).toHaveBeenCalledTimes(1);
});

it("locks marks while saving, then sends the next edit against the new revision", async () => {
  const { command, commit } = setup();
  await wait();
  const reply = deferred<CommandResult>();
  command.mockImplementationOnce(() => reply.promise);
  fireEvent.click(markButton(TOMAS, "Absent"));
  await wait(AUTOSAVE_MS);
  expect(screen.getByRole("status")).toHaveTextContent("Saving");
  expect(markButton(AMIHAN, "Absent")).toBeDisabled();
  await wait(AUTOSAVE_MS * 2);
  expect(command).toHaveBeenCalledTimes(1);
  reply.resolve(commit("save_draft", command.mock.calls[0]![1]));
  await wait();
  fireEvent.click(markButton(AMIHAN, "Late"));
  await wait(AUTOSAVE_MS);
  expect(command.mock.calls[1]![1]).toMatchObject({ draft_revision: 2, marks: { a: "L", b: "A" } });
  expect(command.mock.calls[1]![2]).not.toBe(command.mock.calls[0]![2]);
});

it.each<[string, (view: ReturnType<typeof setup>) => void | Promise<void>, number]>([
  ["while offline", goOffline, 0],
  ["during publication review", () => press("Review publication"), 0],
  ["while the server copy conflicts", async ({ server }) => {
    server.draft = { ...openDraft, revision: 2 };
    await recheck();
  }, 0],
  ["after the server refuses a change", async ({ command }) => {
    command.mockRejectedValueOnce(new AttendanceError("rejected", "Pause changes"));
    await wait(AUTOSAVE_MS);
  }, 1],
  ["after publication", async ({ command, server }) => {
    command.mockResolvedValueOnce({ id: "meeting", session: { ...server.session, state: "published" } });
    await confirmPublish();
  }, 1],
])("does not save automatically %s and keeps the mark on screen", async (_, prepare, sentBefore) => {
  const view = setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  await prepare(view);
  await wait(AUTOSAVE_MS * 3);
  expect(view.command).toHaveBeenCalledTimes(sentBefore);
  if (screen.queryByRole("dialog")) press("Keep editing", dialog());
  expectPressed(TOMAS, "Absent");
});

it("publishes the checked roster once and then locks the marks", async () => {
  const { command, onPublished } = setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  await confirmPublish();
  expect(command.mock.calls).toEqual([["publish", {
    class_id: "class", session_id: "meeting", revision: 1, draft_revision: 1, roster_revision: 1,
    marks: { a: "P", b: "A" }, roster_checked: true,
  }, expect.any(String)]]);
  expect(onPublished).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("status")).toHaveTextContent("Published");
  expect(markButton(TOMAS, "Absent")).toBeDisabled();
});

it("repeats an unconfirmed publish exactly and reports it published once", async () => {
  const { command, commit, onPublished } = setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  const receipt = deferred<CommandResult>();
  command.mockImplementationOnce(async (action, input) => {
    receipt.resolve(commit(action, input));
    throw new AttendanceError("connection", "Lost response");
  });
  command.mockImplementationOnce(() => receipt.promise);
  await confirmPublish();
  expect(onPublished).not.toHaveBeenCalled();
  await recheck();
  expect(screen.queryByText("Conflict")).not.toBeInTheDocument();
  press("Retry connection / same operation", dialog());
  await wait();
  expect(command).toHaveBeenCalledTimes(2);
  expect(command.mock.calls[1]).toEqual(command.mock.calls[0]);
  expect(onPublished).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Published");
});

it("continues from the confirmed revision after an unconfirmed save is repeated", async () => {
  const { command, commit } = setup();
  await wait();
  command.mockImplementationOnce(async (action, input) => {
    commit(action, input);
    throw new AttendanceError("connection", "Lost response");
  });
  command.mockImplementationOnce(async (_, input) => ({
    id: "meeting", draft: { ...openDraft, revision: 2, marks: input.marks as Draft["marks"] },
  }));
  fireEvent.click(markButton(TOMAS, "Absent"));
  await wait(AUTOSAVE_MS);
  press("Retry connection / same operation");
  await wait();
  expect(screen.getByRole("status")).toHaveTextContent(/Draft saved at/);
  expectPressed(TOMAS, "Absent");
  fireEvent.click(markButton(AMIHAN, "Absent"));
  await wait(AUTOSAVE_MS);
  expect(command.mock.calls[2]![1]).toMatchObject({ draft_revision: 2, marks: { a: "A", b: "A" } });
});

it.each<[string, (server: ReturnType<typeof setup>["server"]) => void]>([
  ["the draft was saved elsewhere", (server) => { server.draft = { ...openDraft, revision: 2 }; }],
  ["the draft was retired", (server) => { server.draft = { ...openDraft, retired_at: "2026-11-05T02:00:00Z" }; }],
  ["the draft is gone", (server) => { server.draft = null; }],
  ["the meeting changed", (server) => { server.session = { ...openMeeting, revision: 2 }; }],
  ["the meeting was published", (server) => { server.session = { ...openMeeting, state: "published" }; }],
  ["the roster changed", (server) => { server.rosterRevision = 2; }],
])("stops with the page's marks visible when %s", async (_, change) => {
  const { command, server } = setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  change(server);
  await recheck();
  await wait(AUTOSAVE_MS * 2);
  expect(screen.getByRole("status")).toHaveTextContent("Conflict");
  expectPressed(TOMAS, "Absent");
  expect(markButton(TOMAS, "Absent")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Review publication" })).toBeDisabled();
  expect(command).not.toHaveBeenCalled();
});

it("stops when a background refresh shows a newer roster", async () => {
  const { command, rerender, view } = setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  rerender(view(2));
  expect(screen.getByRole("status")).toHaveTextContent("Conflict");
  expectPressed(TOMAS, "Absent");
  expect(command).not.toHaveBeenCalled();
});

it("reconciles from the latest server draft only after the beadle agrees", async () => {
  const { command, server } = setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  server.draft = { ...openDraft, revision: 4, marks: { a: "L", b: "P" } };
  server.rosterRevision = 2;
  await recheck();
  press("Reconcile changed roster");
  await wait();
  expect(command).not.toHaveBeenCalled();
  expectPressed(TOMAS, "Absent");
  vi.mocked(window.confirm).mockReturnValue(true);
  press("Reconcile changed roster");
  await wait();
  expect(command.mock.calls).toEqual([["reconcile_draft", {
    class_id: "class", session_id: "meeting", revision: 1, draft_revision: 4,
  }, expect.any(String)]]);
  expect(screen.getByRole("status")).toHaveTextContent(/Draft saved at/);
  expectPressed(AMIHAN, "Late");
  expect(markButton(TOMAS, "Absent")).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("group", { name: "Attendance for Added, Synthetic" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
});

it.each<[string, (view: ReturnType<typeof setup>) => void, string]>([
  ["the server cannot be reached", ({ load }) => { load.mockRejectedValueOnce(new Error("offline")); }, "Server check unavailable"],
  ["the draft is gone", ({ server }) => { server.draft = null; }, "Conflict"],
])("keeps the page's marks when restoring fails because %s", async (_, breakServer, message) => {
  const view = setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  view.server.draft = { ...openDraft, revision: 2 };
  await recheck();
  vi.mocked(window.confirm).mockReturnValue(true);
  breakServer(view);
  press("Restore latest server draft");
  await wait();
  expect(screen.getByText(message)).toBeInTheDocument();
  expectPressed(TOMAS, "Absent");
  expect(view.command).not.toHaveBeenCalled();
});

it("warns before leaving while edits are unsaved, saving or unconfirmed, and not when saved", async () => {
  const { command } = setup();
  await wait();
  expect(leavingIsBlocked()).toBe(false);
  fireEvent.click(markButton(TOMAS, "Absent"));
  expect(leavingIsBlocked()).toBe(true);
  await wait(AUTOSAVE_MS);
  expect(leavingIsBlocked()).toBe(false);
  let fail!: (cause: Error) => void;
  command.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
  await confirmPublish();
  expect(leavingIsBlocked()).toBe(true);
  fail(new AttendanceError("connection", "Lost response"));
  await wait();
  expect(leavingIsBlocked()).toBe(true);
  press("Retry connection / same operation", dialog());
  await wait();
  expect(leavingIsBlocked()).toBe(false);
});

it("ignores a server check that finishes after the connection drops", async () => {
  const { load, snapshot } = setup();
  await wait();
  const reply = deferred<AttendanceData>();
  load.mockImplementationOnce(() => reply.promise);
  act(() => { window.dispatchEvent(new Event("focus")); });
  act(() => { window.dispatchEvent(new Event("offline")); });
  reply.resolve(snapshot());
  await wait();
  expect(screen.getByText("Server check unavailable")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Review publication" })).toBeDisabled();
});

it("checks again instead of reporting a conflict when a save finishes during an older check", async () => {
  const { command, commit, load, snapshot } = setup();
  await wait();
  const save = deferred<CommandResult>();
  const check = deferred<AttendanceData>();
  command.mockImplementationOnce(() => save.promise);
  load.mockImplementationOnce(() => check.promise);
  fireEvent.click(markButton(TOMAS, "Absent"));
  await wait(AUTOSAVE_MS);
  await recheck();
  const beforeSave = snapshot();
  save.resolve(commit("save_draft", command.mock.calls[0]![1]));
  await wait();
  check.resolve(beforeSave);
  await wait();
  expect(screen.getByRole("status")).toHaveTextContent(/Draft saved at/);
  expectPressed(TOMAS, "Absent");
  expect(markButton(TOMAS, "Absent")).toBeEnabled();
});

it("sends nothing more after the editor closes during a save", async () => {
  const { command, commit, load, unmount } = setup();
  await wait();
  const reply = deferred<CommandResult>();
  command.mockImplementationOnce(() => reply.promise);
  fireEvent.click(markButton(TOMAS, "Absent"));
  await wait(AUTOSAVE_MS);
  const loads = load.mock.calls.length;
  unmount();
  reply.resolve(commit("save_draft", command.mock.calls[0]![1]));
  await recheck();
  await wait(AUTOSAVE_MS * 2);
  expect(command).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(loads);
});

it("returns to Present when the same mark is pressed again and undoes one step at a time", async () => {
  setup();
  await wait();
  fireEvent.click(markButton(TOMAS, "Absent"));
  fireEvent.click(markButton(TOMAS, "Late"));
  fireEvent.click(markButton(TOMAS, "Late"));
  expect(screen.getByText("Present 2")).toBeInTheDocument();
  press("Undo");
  expectPressed(TOMAS, "Late");
  press("Undo");
  expectPressed(TOMAS, "Absent");
});

it("asks for a fresh roster check each time the review opens", async () => {
  setup();
  await wait();
  press("Review publication");
  fireEvent.click(dialog().getByRole("checkbox"));
  expect(dialog().getByRole("button", { name: "Publish attendance" })).toBeEnabled();
  press("Keep editing", dialog());
  press("Review publication");
  expect(dialog().getByRole("checkbox")).not.toBeChecked();
  expect(dialog().getByRole("button", { name: "Publish attendance" })).toBeDisabled();
});

it("offers no Late mark for async meetings", async () => {
  setup({ meeting: { ...openMeeting, modality: "async" } });
  await wait();
  expect(screen.queryByRole("button", { name: "Late" })).not.toBeInTheDocument();
  expect(markButton(TOMAS, "Absent")).toBeEnabled();
});

it("saves every student's mark while the roster is filtered", async () => {
  const { command } = setup();
  await wait();
  fireEvent.click(markButton(AMIHAN, "Late"));
  fireEvent.change(screen.getByRole("searchbox", { name: "Search roster" }), { target: { value: "tomas" } });
  expect(screen.queryByRole("group", { name: `Attendance for ${AMIHAN}` })).not.toBeInTheDocument();
  fireEvent.click(markButton(TOMAS, "Absent"));
  await wait(AUTOSAVE_MS);
  expect(command.mock.calls[0]![1]).toMatchObject({ marks: { a: "L", b: "A" } });
});
