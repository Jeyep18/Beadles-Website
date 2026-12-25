import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { AttendanceEditor } from "@/features/attendance/editor";
import {
  IssueContact,
  AttendanceSettings,
  StudentHistory,
  AttendanceWorkspace,
} from "@/features/attendance/workspace";
import {
  AttendanceContext,
  AttendanceError,
  type AttendanceGateway,
} from "@/features/attendance/gateway";
import type {
  AttendanceData,
  Draft,
  Meeting,
} from "@/features/attendance/model";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
const meeting: Meeting = {
  id: "s",
  class_id: "c",
  local_date: "2026-11-05",
  scheduled_time: "09:00:00",
  scheduled_start: "2026-11-05T01:00:00Z",
  duration_minutes: 90,
  state: "draft",
  revision: 1,
  cancellation_reason: null,
};
const original: Draft = {
  session_id: "s",
  revision: 1,
  base_revision: 1,
  roster_revision: 1,
  roster: [
    { id: "a", name: "Cruz, Amihan" },
    { id: "b", name: "Cruz, Tomas" },
  ],
  marks: { a: "P", b: "P" },
  saved_at: "2026-11-05T01:20:00Z",
  retired_at: null,
};
function fixture() {
  let draft = structuredClone(original);
  const data = (): AttendanceData => ({
    serverTime: "2026-11-06T01:00:00Z",
    sessions: [meeting],
    drafts: [draft],
    records: [],
    corrections: [],
    snapshots: [],
    contact: null,
    rosterRevision: 1,
    enrollments: [],
  });
  const gateway: AttendanceGateway = {
    load: vi.fn(async () => data()),
    command: vi.fn(async (action, input) => {
      if (action === "save_draft") {
        draft = {
          ...draft,
          marks: input.marks as Draft["marks"],
          revision: draft.revision + 1,
        };
        return { id: "s", draft };
      }
      return {
        id: "s",
        draft: { ...draft, retired_at: "2026-11-05T02:00:00Z" },
        session: { ...meeting, state: "published" as const, revision: 2 },
      };
    }),
  };
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = () => (
    <QueryClientProvider client={cache}>
      <AttendanceEditor
        gateway={gateway}
        userId="u"
        meeting={meeting}
        draft={original}
        rosterRevision={1}
      />
    </QueryClientProvider>
  );
  return {
    gateway,
    view,
    data,
    setDraft: (next: Draft) => {
      draft = next;
    },
  };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("ignores an older successful reconnect check after a newer conflict result", async () => {
  const f = fixture();
  render(f.view());
  await ready();
  let resolveOld: (value: AttendanceData) => void = () => {};
  vi.mocked(f.gateway.load)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
    )
    .mockResolvedValueOnce({
      ...f.data(),
      drafts: [{ ...original, revision: 2 }],
    });
  act(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("online"));
  });
  await screen.findByText("Conflict");
  await act(async () => {
    resolveOld(f.data());
  });
  expect(screen.getByText("Conflict")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Review publication" }),
  ).toBeDisabled();
});
it("clears a confirmed form message when contact fields are edited again", async () => {
  const f = fixture();
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={cache}>
      <AttendanceContext.Provider value={f.gateway}>
        <AttendanceSettings userId="u" classId="c" section="contact" />
      </AttendanceContext.Provider>
    </QueryClientProvider>,
  );
  const form = await screen.findByRole("form", { name: "Save approved contact" });
  await userEvent.type(
    within(form).getByLabelText("Existing contact channel and value"),
    "Synthetic channel",
  );
  await userEvent.click(
    within(form).getByLabelText(
      "I approve sharing this contact with active class members.",
    ),
  );
  await userEvent.click(
    within(form).getByRole("button", { name: "Save approved contact" }),
  );
  expect(
    await within(form).findByText("Saved. Server confirmed."),
  ).toBeInTheDocument();
  await userEvent.type(
    within(form).getByLabelText("Existing contact channel and value"),
    " edited",
  );
  expect(
    within(form).queryByText("Saved. Server confirmed."),
  ).not.toBeInTheDocument();
});
function attendanceMark(name: string, mark: "Absent" | "Late") {
  return within(screen.getByRole("group", { name: `Attendance for ${name}` }))
    .getByRole("button", { name: mark });
}

function expectPresent(name: string) {
  expect(attendanceMark(name, "Absent")).toHaveAttribute("aria-pressed", "false");
  expect(attendanceMark(name, "Late")).toHaveAttribute("aria-pressed", "false");
}

async function ready() {
  await screen.findByText(/Draft saved at/);
}
it("has direct per-student mark toggles, Undo and focus on publication review", async () => {
  const f = fixture();
  render(f.view());
  await ready();
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  expect(attendanceMark("Cruz, Tomas", "Absent")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expectPresent("Cruz, Amihan");
  await userEvent.click(screen.getByRole("button", { name: "Undo" }));
  expectPresent("Cruz, Tomas");
  await userEvent.click(
    screen.getByRole("button", { name: "Review publication" }),
  );
  const review = screen.getByRole("dialog", {
    name: "Review before publishing",
  });
  const publish = within(review).getByRole("button", {
    name: "Publish attendance",
  });
  expect(publish).toBeDisabled();
  await userEvent.click(within(review).getByRole("checkbox"));
  await userEvent.click(publish);
  expect(await screen.findByText("Published")).toBeInTheDocument();
  expect(f.gateway.command).toHaveBeenCalledWith(
    "publish",
    expect.objectContaining({
      marks: { a: "P", b: "P" },
      roster_checked: true,
    }),
    expect.any(String),
  );
});
it("debounces saves and displays confirmation only after the server responds", async () => {
  const f = fixture();
  render(f.view());
  await ready();
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
  expect(f.gateway.command).not.toHaveBeenCalled();
  await waitFor(() => expect(f.gateway.command).toHaveBeenCalledTimes(1), {
    timeout: 3500,
  });
  expect(await screen.findByText(/Draft saved at/)).toBeInTheDocument();
});
it("keeps disconnected edits only in the page, blocks publication and warns before navigation", async () => {
  const f = fixture();
  const view = render(f.view());
  await ready();
  vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  expect(attendanceMark("Cruz, Tomas", "Absent")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    screen.getByRole("button", { name: "Review publication" }),
  ).toBeDisabled();
  expect(screen.getByText(/may disappear on closure/)).toBeInTheDocument();
  vi.spyOn(window, "confirm").mockReturnValue(false);
  expect(allowAttendanceNavigation()).toBe(false);
  view.unmount();
  vi.restoreAllMocks();
  render(f.view());
  await ready();
  expectPresent("Cruz, Tomas");
  expect(f.gateway.command).not.toHaveBeenCalled();
});
it("retries an uncertain save with the exact operation ID and frozen input", async () => {
  const f = fixture();
  const normal = f.gateway.command;
  f.gateway.command = vi
    .fn()
    .mockRejectedValueOnce(new AttendanceError("connection", "Lost response"))
    .mockImplementation(normal);
  render(f.view());
  await ready();
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  await screen.findByText("Lost response", {}, { timeout: 3500 });
  expect(attendanceMark("Cruz, Tomas", "Absent")).toBeDisabled();
  await userEvent.click(
    screen.getByRole("button", { name: "Retry connection / same operation" }),
  );
  const calls = vi.mocked(f.gateway.command).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[0]).toEqual(calls[1]);
  await screen.findByText(/Draft saved at/);
});
it("pauses publishing after a rejection until the beadle tries again", async () => {
  const f = fixture();
  const normal = f.gateway.command;
  f.gateway.command = vi
    .fn()
    .mockRejectedValueOnce(new AttendanceError("rejected", "Pause changes"))
    .mockImplementation(normal);
  render(f.view());
  await ready();
  await userEvent.click(
    screen.getByRole("button", { name: "Review publication" }),
  );
  const review = within(screen.getByRole("dialog"));
  await userEvent.click(review.getByRole("checkbox"));
  await userEvent.click(
    review.getByRole("button", { name: "Publish attendance" }),
  );
  expect(await review.findByRole("alert")).toHaveTextContent("Pause changes");
  expect(
    review.getByRole("button", { name: "Publish attendance" }),
  ).toBeDisabled();
  await userEvent.click(review.getByRole("button", { name: "Keep editing" }));
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  await userEvent.click(
    screen.getByRole("button", { name: "Review publication" }),
  );
  const reopened = within(screen.getByRole("dialog"));
  const retry = reopened.getByRole("button", { name: "Try publishing again" });
  expect(retry).toBeDisabled();
  await userEvent.click(reopened.getByRole("checkbox"));
  await userEvent.click(retry);
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  const calls = vi.mocked(f.gateway.command).mock.calls;
  expect(calls.map(([action]) => action)).toEqual(["publish", "publish"]);
  expect(calls[1]?.[1]).toMatchObject({ marks: { a: "P", b: "A" } });
  expect(calls[1]?.[2]).not.toBe(calls[0]?.[2]);
});
async function rejectAutosave(f: ReturnType<typeof fixture>) {
  const normal = f.gateway.command;
  f.gateway.command = vi
    .fn()
    .mockRejectedValueOnce(new AttendanceError("rejected", "Pause changes"))
    .mockImplementation(normal);
  render(f.view());
  await ready();
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  await screen.findByRole("alert", {}, { timeout: 3500 });
}
it("lets the beadle save edits made after a rejected autosave", async () => {
  const f = fixture();
  await rejectAutosave(f);
  await userEvent.click(attendanceMark("Cruz, Amihan", "Late"));
  await new Promise((resolve) => setTimeout(resolve, 3000));
  expect(f.gateway.command).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole("button", { name: "Save draft again" }));
  await ready();
  const calls = vi.mocked(f.gateway.command).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[1]?.[0]).toBe("save_draft");
  expect(calls[1]?.[1]).toMatchObject({ marks: { a: "L", b: "A" } });
  expect(calls[1]?.[2]).not.toBe(calls[0]?.[2]);
  await userEvent.click(attendanceMark("Cruz, Amihan", "Absent"));
  await waitFor(() => expect(f.gateway.command).toHaveBeenCalledTimes(3), {
    timeout: 3500,
  });
});
it("keeps the warning until a save succeeds after a rejected publish", async () => {
  const f = fixture();
  const normal = f.gateway.command;
  f.gateway.command = vi
    .fn()
    .mockRejectedValueOnce(new AttendanceError("rejected", "Pause changes"))
    .mockRejectedValueOnce(new AttendanceError("rejected", "Still paused"))
    .mockImplementation(normal);
  render(f.view());
  await ready();
  await userEvent.click(
    screen.getByRole("button", { name: "Review publication" }),
  );
  const review = within(screen.getByRole("dialog"));
  await userEvent.click(review.getByRole("checkbox"));
  await userEvent.click(
    review.getByRole("button", { name: "Publish attendance" }),
  );
  await review.findByRole("alert");
  await userEvent.click(review.getByRole("button", { name: "Keep editing" }));
  expect(
    screen.queryByRole("button", { name: "Save draft again" }),
  ).not.toBeInTheDocument();
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  await userEvent.click(screen.getByRole("button", { name: "Save draft again" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Still paused"),
  );
  await userEvent.click(screen.getByRole("button", { name: "Save draft again" }));
  await ready();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(
    vi.mocked(f.gateway.command).mock.calls.map(([action]) => action),
  ).toEqual(["publish", "save_draft", "save_draft"]);
});
it("offers a reconnect when the server check fails after a rejection", async () => {
  const f = fixture();
  await rejectAutosave(f);
  vi.mocked(f.gateway.load).mockRejectedValueOnce(new Error("offline"));
  act(() => {
    window.dispatchEvent(new Event("focus"));
  });
  const review = screen.getByRole("button", { name: "Review publication" });
  await waitFor(() => expect(review).toBeDisabled());
  await screen.findByText(/Connection error/);
  expect(screen.getByRole("alert")).toHaveTextContent("Pause changes");
  expect(
    screen.getByRole("button", { name: "Save draft again" }),
  ).toBeDisabled();
  await userEvent.click(
    screen.getByRole("button", { name: "Retry connection / same operation" }),
  );
  await waitFor(() => expect(review).toBeEnabled());
  expect(attendanceMark("Cruz, Tomas", "Absent")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(f.gateway.command).toHaveBeenCalledTimes(1);
});
it("detects a changed server revision on reconnect and never silently replays stale edits", async () => {
  const f = fixture();
  render(f.view());
  await ready();
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  f.setDraft({ ...original, revision: 2, marks: { a: "L", b: "P" } });
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  expect(await screen.findByText("Conflict")).toBeInTheDocument();
  expect(f.gateway.command).not.toHaveBeenCalled();
  await userEvent.click(
    screen.getByRole("button", { name: "Compare latest server draft" }),
  );
  expect(
    await screen.findByText(/Cruz, Amihan: this page P, server L/),
  ).toBeInTheDocument();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  await userEvent.click(
    screen.getByRole("button", { name: "Restore latest server draft" }),
  );
  await ready();
  expect(attendanceMark("Cruz, Amihan", "Late")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
it("shows Unknown and excludes private/future/cancelled marks from student totals", () => {
  const data: AttendanceData = {
    serverTime: "2026-11-06T01:00:00Z",
    sessions: [
      { ...meeting, state: "published" },
      { ...meeting, id: "cancel", state: "cancelled" },
      { ...meeting, id: "draft" },
      {
        ...meeting,
        id: "future",
        state: "published",
        scheduled_start: "2099-01-01T01:00:00Z",
      },
    ],
    drafts: [original],
    records: [
      { session_id: "cancel", enrollment_id: "a", mark: "A" },
      { session_id: "future", enrollment_id: "a", mark: "A" },
    ],
    snapshots: [],
    corrections: [],
    contact: null,
    rosterRevision: 1,
    enrollments: [],
  };
  render(<StudentHistory data={data} title="Synthetic class" />);
  const totals = within(screen.getByLabelText("Attendance totals"));
  expect(totals.getAllByRole("definition").map((element) => element.textContent)).toEqual(["0", "0", "0"]);
  expect(screen.getByText("Unknown", { exact: true })).toBeInTheDocument();
  expect(screen.queryByText("Draft saved")).not.toBeInTheDocument();
});
it("offers approved contact and a selectable manual-copy fallback without sending", async () => {
  render(
    <IssueContact
      contact={{
        contact: "Synthetic existing channel",
        approved_at: "2026-11-05",
        revision: 1,
      }}
      details="Synthetic meeting s, revision 2"
    />,
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Report an attendance issue" }),
  );
  expect(
    screen.getByText(/Approved contact: Synthetic existing channel/),
  ).toBeInTheDocument();
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    configurable: true,
  });
  await userEvent.click(
    screen.getByRole("button", { name: "Copy meeting details" }),
  );
  expect(
    await screen.findByText(/Automatic copy unavailable/),
  ).toBeInTheDocument();
  const details = screen.getByLabelText("Copyable meeting details");
  await userEvent.click(details);
  expect(details).toHaveFocus();
  expect(details).toHaveValue("Synthetic meeting s, revision 2");
});
it("restores a complete reconciled roster when its committed response was lost", async () => {
  const f = fixture();
  const next = {
    ...original,
    revision: 2,
    roster_revision: 2,
    roster: [...original.roster, { id: "c", name: "Added, Synthetic" }],
    marks: { ...original.marks, c: "P" as const },
  };
  let changed = false;
  vi.mocked(f.gateway.load).mockImplementation(async () => ({
    ...f.data(),
    rosterRevision: changed ? 2 : 1,
  }));
  f.gateway.command = vi
    .fn()
    .mockRejectedValueOnce(
      new AttendanceError("connection", "Reconciliation response lost"),
    )
    .mockResolvedValue({ id: "s", draft: next });
  render(f.view());
  await ready();
  changed = true;
  act(() => window.dispatchEvent(new Event("online")));
  await screen.findByText("Conflict");
  vi.spyOn(window, "confirm").mockReturnValue(true);
  await userEvent.click(
    screen.getByRole("button", { name: "Reconcile changed roster" }),
  );
  await screen.findByText("Reconciliation response lost");
  f.setDraft(next);
  await userEvent.click(
    screen.getByRole("button", { name: "Retry connection / same operation" }),
  );
  await ready();
  expectPresent("Added, Synthetic");
  for (const count of ["Present 3", "Absent 0", "Late 0", "3 eligible"]) {
    expect(screen.getByText(count, { exact: true })).toBeInTheDocument();
  }
  const calls = vi.mocked(f.gateway.command).mock.calls;
  expect(calls[0]).toEqual(calls[1]);
});
it("pins the open meeting across background refresh while edits are unsaved", async () => {
  const f = fixture();
  let newer = false;
  const next = { ...meeting, id: "newer", local_date: "2026-11-06" };
  vi.mocked(f.gateway.load).mockImplementation(async () => ({
    ...f.data(),
    sessions: newer ? [next, meeting] : [meeting],
    drafts: [original, { ...original, session_id: "newer" }],
  }));
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={cache}>
      <AttendanceContext.Provider value={f.gateway}>
        <AttendanceWorkspace userId="u" classId="c" title="Synthetic" manager />
      </AttendanceContext.Provider>
    </QueryClientProvider>,
  );
  await ready();
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  newer = true;
  await act(async () => {
    await cache.invalidateQueries({ queryKey: ["attendance", "u", "c"] });
  });
  expect(screen.getByLabelText("Choose meeting")).toHaveValue("s");
  expect(attendanceMark("Cruz, Tomas", "Absent")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
it("uses refreshed server time rather than a frozen device clock for new publication", () => {
  const f = fixture();
  const data = {
    ...f.data(),
    sessions: [{ ...meeting, state: "published" as const }],
    records: [{ session_id: "s", enrollment_id: "a", mark: "P" as const }],
  };
  const view = render(
    <StudentHistory
      data={{ ...data, serverTime: "2026-11-04T01:00:00Z" }}
      title="Synthetic"
    />,
  );
  const totals = within(screen.getByLabelText("Attendance totals"));
  expect(totals.getAllByRole("definition").map((element) => element.textContent)).toEqual(["0", "0", "0"]);
  view.rerender(
    <StudentHistory
      data={{ ...data, serverTime: "2026-11-06T01:00:00Z" }}
      title="Synthetic"
    />,
  );
  expect(totals.getAllByRole("definition").map((element) => element.textContent)).toEqual(["1", "0", "0"]);
});
it("keeps unsaved local marks visible as a conflict when another device retires the draft", async () => {
  const f = fixture();
  let retired = false;
  vi.mocked(f.gateway.load).mockImplementation(async () => ({
    ...f.data(),
    sessions: [
      {
        ...meeting,
        state: retired ? "published" : "draft",
        revision: retired ? 2 : 1,
      },
    ],
    drafts: [
      retired ? { ...original, retired_at: "2026-11-05T02:00:00Z" } : original,
    ],
  }));
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={cache}>
      <AttendanceContext.Provider value={f.gateway}>
        <AttendanceWorkspace userId="u" classId="c" title="Synthetic" manager />
      </AttendanceContext.Provider>
    </QueryClientProvider>,
  );
  await ready();
  await userEvent.click(attendanceMark("Cruz, Tomas", "Absent"));
  retired = true;
  await act(async () => {
    await cache.invalidateQueries({ queryKey: ["attendance", "u", "c"] });
  });
  expect(await screen.findByText("Conflict")).toBeInTheDocument();
  expect(attendanceMark("Cruz, Tomas", "Absent")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(attendanceMark("Cruz, Tomas", "Absent")).toBeDisabled();
  expect(f.gateway.command).not.toHaveBeenCalled();
});
