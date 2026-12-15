import { act, configure, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryHistory } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAttendanceReport, generateAttendancePdfBlob } from "@/features/attendance/report-pdf";
import { DEMO_REPORT_WATERMARK } from "@/features/demo/demo-context";
import { DemoApp } from "@/features/demo/demo-app";
import { createDemoRuntime } from "@/features/demo/demo-runtime";
import {
  DEMO_BEADLE_CLASS_ID,
  DEMO_STUDENT_CLASS_ID,
  DEMO_USER_ID,
} from "@/features/demo/demo-seed";
import { useDemoFeedback } from "@/features/demo/use-demo-feedback";
import {
  DemoFeedbackRejected,
  createDemoFeedbackSender,
  demoFeedbackPayload,
  type DemoFeedbackSender,
} from "@/features/feedback/demo-feedback-api";
import { DemoFeedbackMetrics } from "@/features/feedback/demo-metrics";
import { BackendClientContext } from "@/lib/backend-client-context";

// The demo renders the full tour and shell; allow for slower parallel runs.
configure({ asyncUtilTimeout: 5000 });

const noConfig = { ok: false as const, message: "Not configured in tests." };
const op = () => crypto.randomUUID();

function newRuntime(path = "/demo", feedback: DemoFeedbackSender | null = null) {
  const runtime = createDemoRuntime(noConfig);
  runtime.feedback = feedback;
  runtime.router.update({ history: createMemoryHistory({ initialEntries: [path] }) });
  void runtime.auth.start(new URL(`http://localhost${path}`), () => {});
  return runtime;
}

describe("demo workspace isolation", () => {
  it("starts every visitor from the same seed and keeps edits per runtime", async () => {
    const first = newRuntime();
    const second = newRuntime();
    const seed = await first.workspace.classes.load(DEMO_USER_ID);
    expect(await second.workspace.classes.load(DEMO_USER_ID)).toEqual(seed);
    expect(seed.classes.map((c) => `${c.code} · ${c.title}`)).toEqual([
      "CSMC 313 · Automata 1",
      "CSMC 321 · Software Engineering",
    ]);

    await first.workspace.classes.command(
      "edit_class",
      { class_id: DEMO_BEADLE_CLASS_ID, title: "Automata 1 (edited)", code: "CSMC 313", section: "DEMO-A" },
      op(),
    );
    await first.workspace.attendance.command(
      "excuse_absence",
      { class_id: DEMO_BEADLE_CLASS_ID, session_id: "demo-ses-a1", enrollment_id: "demo-enr-a04", excused: true },
      op(),
    );

    const edited = await first.workspace.classes.load(DEMO_USER_ID);
    expect(edited.classes[0]!.title).toBe("Automata 1 (edited)");
    expect(await second.workspace.classes.load(DEMO_USER_ID)).toEqual(seed);
    // A refresh or re-entry builds a new runtime from the untouched seed.
    expect(await newRuntime().workspace.classes.load(DEMO_USER_ID)).toEqual(seed);
  });

  it("enforces student limits in the gateway, not only the UI", async () => {
    const { workspace } = newRuntime();
    const own = await workspace.attendance.load(DEMO_STUDENT_CLASS_ID);
    expect(own.drafts).toEqual([]);
    expect(own.sessions.every((s) => s.state === "published")).toBe(true);
    expect(new Set(own.records.map((r) => r.enrollment_id))).toEqual(new Set(["demo-enr-s00"]));
    expect(own.enrollments.map((e) => e.id)).toEqual(["demo-enr-s00"]);
    expect(own.records.some((r) => r.excused)).toBe(true);

    await expect(
      workspace.attendance.command(
        "correct",
        { class_id: DEMO_STUDENT_CLASS_ID, session_id: "demo-ses-s1", enrollment_id: "demo-enr-s00", mark: "A", reason: "x" },
        op(),
      ),
    ).rejects.toThrow("Main-beadle permission required.");
    await expect(
      workspace.classes.command(
        "edit_class",
        { class_id: DEMO_STUDENT_CLASS_ID, title: "X", code: "X", section: "X" },
        op(),
      ),
    ).rejects.toThrow("Class management permission is required.");
    await expect(
      workspace.classes.command("create_invite", { class_id: DEMO_BEADLE_CLASS_ID }, op()),
    ).rejects.toThrow("not available in the demo");
  });

  it("publishes, corrects with a reason and prints corrected totals in a watermarked PDF", async () => {
    const { workspace } = newRuntime();
    const before = await workspace.attendance.load(DEMO_BEADLE_CLASS_ID);
    const draft = before.drafts.find((d) => d.session_id === "demo-ses-a4")!;
    await workspace.attendance.command(
      "publish",
      { class_id: DEMO_BEADLE_CLASS_ID, session_id: "demo-ses-a4", marks: draft.marks },
      op(),
    );
    await expect(
      workspace.attendance.command(
        "correct",
        { class_id: DEMO_BEADLE_CLASS_ID, session_id: "demo-ses-a4", enrollment_id: "demo-enr-a04", mark: "P", reason: " " },
        op(),
      ),
    ).rejects.toThrow("correction reason");
    await workspace.attendance.command(
      "correct",
      { class_id: DEMO_BEADLE_CLASS_ID, session_id: "demo-ses-a4", enrollment_id: "demo-enr-a04", mark: "P", reason: "Seen arriving on time." },
      op(),
    );

    const after = await workspace.attendance.load(DEMO_BEADLE_CLASS_ID);
    const session = after.sessions.find((s) => s.id === "demo-ses-a4")!;
    expect(session.state).toBe("published");
    expect(after.corrections[0]).toMatchObject({
      session_id: "demo-ses-a4",
      before_mark: "A",
      after_mark: "P",
      reason: "Seen arriving on time.",
    });
    const cls = (await workspace.classes.load(DEMO_USER_ID)).classes[0]!;
    const report = buildAttendanceReport({
      cls,
      patterns: after.patterns ?? [],
      attendance: after,
      selectedSessionIds: ["demo-ses-a4"],
      appUrl: "https://example.invalid",
      watermark: DEMO_REPORT_WATERMARK,
    });
    // Draft PPLPAPP with Domingo corrected from A to P.
    expect(report.totals).toEqual({ P: 6, A: 0, L: 1 });
    const text = await generateAttendancePdfBlob(report).text();
    expect(text).toContain("Demo \\267 synthetic records \\267 Revision");
    expect(text).toContain(`Revision ${session.revision}`);
  });
});

describe("demo feedback retries", () => {
  it.each([
    ["Daily feedback limit reached. Please try again tomorrow.", "This network has reached its daily feedback limit. Please try again tomorrow."],
    ["Demo feedback is paused for today. Please try again tomorrow.", "Beadles++ has reached its feedback limit for the past 24 hours. Please try again later."],
  ])("explains the correct limit for %s", async (message, explanation) => {
    const rpc = vi.fn().mockResolvedValue({ error: { message } });
    const sender = createDemoFeedbackSender({ rpc } as unknown as SupabaseClient);
    await expect(sender.submit({ rating: 4, comment: "" }, crypto.randomUUID()))
      .rejects.toThrow(explanation);
  });

  it("retries an unconfirmed submission with the same ID and allows rating-only input", async () => {
    const ids: string[] = [];
    const submit = vi
      .fn<DemoFeedbackSender["submit"]>()
      .mockImplementationOnce(async (_input, id) => {
        ids.push(id);
        throw new Error("network");
      })
      .mockImplementationOnce(async (_input, id) => {
        ids.push(id);
      });
    const { result } = renderHook(() => useDemoFeedback({ submit }));
    act(() => result.current.setRating(4));
    await act(() => result.current.send());
    expect(result.current.state.uncertain).toBe(true);
    await act(() => result.current.send());
    expect(result.current.state.sent).toBe(true);
    expect(ids[0]).toBe(ids[1]);
    expect(submit.mock.calls[0]![0]).toEqual({ rating: 4, comment: "" });
    expect(demoFeedbackPayload({ rating: 4, comment: "  " }, ids[0]!)).toEqual({
      submission_id: ids[0],
      rating: 4,
      comment: null,
      notice_version: expect.any(String),
    });
  });

  it("uses a new ID after a definite rejection and requires a rating or comment", async () => {
    const ids: string[] = [];
    const submit = vi
      .fn<DemoFeedbackSender["submit"]>()
      .mockImplementationOnce(async (_input, id) => {
        ids.push(id);
        throw new DemoFeedbackRejected("Remove email addresses from your comment before sending.");
      })
      .mockImplementationOnce(async (_input, id) => {
        ids.push(id);
      });
    const { result } = renderHook(() => useDemoFeedback({ submit }));
    await act(() => result.current.send());
    expect(result.current.state.error).toBe("Choose a rating or write a comment.");
    expect(submit).not.toHaveBeenCalled();
    act(() => result.current.setComment("Mail a@b.co"));
    await act(() => result.current.send());
    expect(result.current.state.error).toContain("Remove email addresses");
    await act(() => result.current.send());
    expect(ids[0]).not.toBe(ids[1]);
  });
});

describe("demo UI", () => {
  const writes: string[] = [];
  beforeEach(() => {
    writes.length = 0;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (key: string) {
      writes.push(key);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("keeps onboarding position and the draft feedback while the dialog opens and closes", async () => {
    const user = userEvent.setup();
    const submit = vi.fn<DemoFeedbackSender["submit"]>().mockResolvedValue(undefined);
    render(<DemoApp runtime={newRuntime("/demo", { submit })} />);

    const banner = await screen.findByRole("region", { name: "Feedback announcement" });
    expect(within(banner).getByText("Demo edits reset on refresh.")).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Next" }));
    const progress = screen.getByRole("progressbar", { name: "Tour progress" });
    expect(progress).toHaveAttribute("aria-valuenow", "2");

    await user.click(within(banner).getByRole("button", { name: "Leave feedback" }));
    const dialog = await screen.findByRole("dialog", { name: "Feedback on Beadles++" });
    expect(within(dialog).getByText(/Ratings and comments stay private/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("radio", { name: /3 stars/ }));
    await user.click(within(dialog).getByRole("button", { name: "Not now" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("progressbar", { name: "Tour progress" })).toHaveAttribute(
      "aria-valuenow",
      "2",
    );

    await user.click(within(banner).getByRole("button", { name: "Leave feedback" }));
    const reopened = await screen.findByRole("dialog");
    expect(within(reopened).getByRole("radio", { name: /3 stars/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await user.click(within(reopened).getByRole("button", { name: "Send" }));
    expect(await within(reopened).findByText(/Your feedback was saved/)).toBeInTheDocument();
    expect(submit).toHaveBeenCalledWith({ rating: 3, comment: "" }, expect.any(String));
    expect(writes.filter((key) => key !== "beadle-theme")).toEqual([]);
  });

  it("requires the unchecked acknowledgment and resumes a deep link after it", async () => {
    const user = userEvent.setup();
    render(
      <DemoApp runtime={newRuntime(`/demo/classes/${DEMO_STUDENT_CLASS_ID}?view=my-attendance`)} />,
    );
    await user.click(await screen.findByRole("button", { name: "Skip" }));
    const checkbox = await screen.findByRole("checkbox", { name: /All names and attendance records here are fictional/ });
    expect(checkbox).not.toBeChecked();
    const enter = screen.getByRole("button", { name: "Open the demo classes" });
    expect(enter).toBeDisabled();
    await user.click(checkbox);
    await user.click(enter);
    expect(await screen.findByRole("button", { name: /Exit demo/ })).toBeInTheDocument();
    expect(await screen.findAllByText(/Software Engineering/)).not.toHaveLength(0);
    expect(screen.queryByRole("link", { name: "Join class" })).not.toBeInTheDocument();
    expect(writes.filter((key) => key !== "beadle-theme")).toEqual([]);
  });

  it("links from demo About to application status without promising open intake", async () => {
    render(<DemoApp runtime={newRuntime("/demo/about")} />);
    expect(await screen.findByRole("link", { name: "Beadle applications & status" }))
      .toHaveAttribute("href", "/apply");
  });

  it("works when feedback storage is unavailable", async () => {
    const user = userEvent.setup();
    render(<DemoApp runtime={newRuntime("/demo", null)} />);
    await user.click(await screen.findByRole("button", { name: "Leave feedback" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/can't be sent right now/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Send" })).toBeDisabled();
    await user.click(within(dialog).getByRole("button", { name: "Not now" }));
    await user.click(await screen.findByRole("button", { name: "Skip" }));
    await user.click(await screen.findByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Open the demo classes" }));
    expect(await screen.findAllByText(/Automata 1/)).not.toHaveLength(0);
  });
});

describe("landing demo feedback figures", () => {
  function showMetrics(rpc: () => Promise<{ data: unknown; error: unknown }>) {
    const request = { abortSignal: () => request, then: (...args: Parameters<Promise<unknown>["then"]>) => rpc().then(...args) };
    const client = { rpc: vi.fn(() => request) } as unknown as SupabaseClient;
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <BackendClientContext.Provider value={client}>
          <DemoFeedbackMetrics />
        </BackendClientContext.Provider>
      </QueryClientProvider>,
    );
    return client;
  }

  it("shows zero responses and no ratings yet", async () => {
    const client = showMetrics(async () => ({ data: { responses: 0 }, error: null }));
    expect(await screen.findByText("Demo responses")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Demo feedback" })).toBeInTheDocument();
    expect(client.rpc).toHaveBeenCalledWith("demo_feedback_metrics");
  });

  it("shows the response count and no public average", async () => {
    showMetrics(async () => ({ data: { responses: 14 }, error: null }));
    expect(await screen.findByText("Demo responses")).toBeInTheDocument();
    expect(screen.queryByText(/Average app rating/)).not.toBeInTheDocument();
  });

  it("shows an unavailable state rather than a false zero", async () => {
    showMetrics(async () => ({ data: null, error: { message: "down" } }));
    expect(await screen.findByText("Demo response count unavailable.")).toBeInTheDocument();
    expect(screen.queryByText("Demo responses")).not.toBeInTheDocument();
  });
});
