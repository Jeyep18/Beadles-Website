import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "@/features/auth/context";
import type { AuthController } from "@/features/auth/controller";
import { OperatorPage, type OperatorOverview } from "@/features/beta/operator-page";
import { BetaReviewPage } from "@/features/beta/review-page";
import { BackendClientContext } from "@/lib/backend-client-context";

const at = "2026-12-15T02:00:00Z";
const applicationId = "00000000-0000-4000-8000-000000000012";

function overview(pending: OperatorOverview["pending_applications"]): OperatorOverview {
  return {
    generated_at: at,
    launch: {
      applications_open: false,
      manager_access_open: false,
      app_hold: true,
      applicant_emails_enabled: false,
      last_change: null,
    },
    pending_count: pending.length,
    pending_applications: pending,
    recent_decisions: [],
    beta_feedback: [
      { id: "f1", sender_email: "synthetic-a@adnu.edu.ph", category: "bug", rating: 4, context_note: null, message: "Synthetic feedback body", created_at: at },
    ],
    demo_feedback: [{ id: "d1", rating: 5, comment: "Synthetic demo comment", created_at: at }],
    email_counts: { pending: 0, failed: 1, needs_review: 0 },
    email_issues: [
      { id: "e1", kind: "operator", state: "failed", attempts: 3, last_outcome: "synthetic error", updated_at: at, recipient_context: "synthetic-b@adnu.edu.ph" },
    ],
  };
}

const applicant = {
  id: "a1",
  applicant_name: "Synthetic Applicant",
  applicant_email: "synthetic-b@adnu.edu.ph",
  referral_source: null,
  submitted_at: at,
};

type RpcResult = { data: unknown; error: { message?: string } | null; status: number };

function makeClient(rpc: (name: string, params?: unknown) => Promise<RpcResult>) {
  const fn = vi.fn((name: string, params?: unknown) => {
    const request = {
      abortSignal: () => request,
      then: (...args: Parameters<Promise<unknown>["then"]>) => rpc(name, params).then(...args),
    };
    return request;
  });
  return { fn, client: { rpc: fn } as unknown as SupabaseClient };
}

function renderPage(rpc: (name: string, params?: unknown) => Promise<RpcResult>) {
  const { fn, client } = makeClient(rpc);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <BackendClientContext.Provider value={client}>
        <OperatorPage userId="synthetic-user" />
      </BackendClientContext.Provider>
    </QueryClientProvider>,
  );
  return fn;
}

function renderBetaReview(rpc: (name: string, params?: unknown) => Promise<RpcResult>) {
  const { fn, client } = makeClient(rpc);
  const snapshot = { status: "pending-access" as const, userId: "synthetic-op", email: "operator@adnu.edu.ph" };
  const auth = {
    subscribe: () => () => {},
    getSnapshot: () => snapshot,
    refresh: vi.fn(),
    signOut: vi.fn(),
  } as unknown as AuthController;
  const rootRoute = createRootRoute({
    component: () => <BetaReviewPage applicationId={applicationId} />,
  });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}>
        <BackendClientContext.Provider value={client}>
          <RouterProvider router={router} />
        </BackendClientContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return fn;
}

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  window.dispatchEvent(new Event("online"));
});

describe("operator page", () => {
  it("loads cleanly on an older database shape without new panels or switches", async () => {
    renderPage(async () => ({ data: overview([]), error: null, status: 200 }));
    expect(await screen.findByRole("heading", { name: "Operator" })).toBeInTheDocument();
    expect(screen.getByText("On (only you can enter)")).toBeInTheDocument();
    expect(screen.getByText("No applications are waiting.")).toBeInTheDocument();
    expect(screen.queryByText(/Class slot requests|Managers/)).toBeNull();
    expect(screen.getByText("Synthetic feedback body")).toBeInTheDocument();
    expect(screen.getByText("Synthetic demo comment")).toBeInTheDocument();
    expect(screen.getByText(/operator email: failed after 3 attempts/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /open|close/i })).not.toBeInTheDocument();
  });

  it("asks for confirmation before approving and then refreshes", async () => {
    const user = userEvent.setup();
    let decided = false;
    const rpc = renderPage(async (name) => {
      if (name === "decide_beta_application") {
        decided = true;
        return { data: null, error: null, status: 204 };
      }
      return { data: overview(decided ? [] : [applicant]), error: null, status: 200 };
    });
    const item = (await screen.findByText("Synthetic Applicant")).closest("li")!;
    await user.click(within(item).getByRole("button", { name: "Approve" }));
    expect(rpc).not.toHaveBeenCalledWith("decide_beta_application", expect.anything());
    await user.click(within(item).getByRole("button", { name: "Yes, approve" }));
    expect(rpc).toHaveBeenCalledWith("decide_beta_application", { p_application_id: "a1", p_decision: "approved" });
    expect(await screen.findByText("No applications are waiting.")).toBeInTheDocument();
  });

  it("blocks approval of an account whose beadle access was disabled", async () => {
    renderPage(async () => ({ data: overview([{ ...applicant, previously_disabled: true }]), error: null, status: 200 }));
    expect(await screen.findByText(/restore.*runbook/i)).toBeInTheDocument();
    expect(screen.queryByText(/turns it back on/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Decline" })).toBeEnabled();
  });

  it("explains a suspended manager refusal on /operator instead of could not be confirmed", async () => {
    const user = userEvent.setup();
    const rpc = renderPage(async (name) => {
      if (name === "decide_beta_application") {
        return { data: null, status: 403, error: { message: "Manager access is suspended." } };
      }
      return { data: overview([applicant]), error: null, status: 200 };
    });
    await user.click(await screen.findByRole("button", { name: "Approve" }));
    await user.click(screen.getByRole("button", { name: "Yes, approve" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/restore.*runbook/i);
    expect(alert).not.toHaveTextContent(/could not be confirmed/i);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
  });

  it("tells non-operators the page is restricted", async () => {
    renderPage(async () => ({ data: null, error: { message: "denied" }, status: 403 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only the operator account can open this page.");
  });
});

describe("beta review page", () => {
  it("explains a suspended manager refusal on /beta-review instead of could not be confirmed", async () => {
    const user = userEvent.setup();
    const rpc = renderBetaReview(async (name) => {
      if (name === "get_beta_application") {
        return {
          data: {
            applicant_name: "Synthetic Applicant",
            applicant_email: "synthetic-b@adnu.edu.ph",
            referral_source: null,
            submitted_at: at,
            status: "pending",
          },
          error: null,
          status: 200,
        };
      }
      return { data: null, status: 403, error: { message: "Manager access is suspended." } };
    });
    await user.click(await screen.findByRole("button", { name: "Approve beadle" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/restore.*runbook/i);
    expect(alert).not.toHaveTextContent(/could not be confirmed/i);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
  });
});

const manager = {
  user_id: "m1",
  email: "synthetic@adnu.edu.ph",
  name: null as string | null,
  enabled: true,
  class_allowance: 2,
  active_classes: 2,
};
const request = {
  ...manager,
  id: "r1",
  requested_slots: 3,
  reason: "Three additional sections",
  created_at: at,
};
const controls = {
  activation_open: true,
  creation_open: false,
  requests_open: true,
  active_class_ceiling: 60,
};

function slots(
  row = request,
  overrides: Partial<OperatorOverview> = {},
): OperatorOverview {
  const base = overview([]);
  return {
    ...base,
    launch: {
      ...base.launch,
      ...controls,
      last_change: { at, setting: "class_capacity", value: controls, note: "Synthetic note" },
    },
    managers: [{ ...manager, activated_at: null }],
    capacity_requests: [row],
    capacity_decisions: [],
    capacity_summary: { active_managers: 1, active_classes: 2, suspended: 0, pending: 1 },
    ...overrides,
  };
}

const ok = (data: unknown): RpcResult => ({ data, error: null, status: 200 });
const button = (name: string) => screen.findByRole("button", { name });

describe("class slots", () => {
  it("places Class slot requests above Pending applications and avoids the word capacity", async () => {
    renderPage(async () => ok(slots()));
    const slotHeading = await screen.findByRole("heading", { name: "Class slot requests (1)" });
    const appHeading = screen.getByRole("heading", { name: "Pending applications (0)" });
    expect(slotHeading.compareDocumentPosition(appHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/capacity/i)).toBeNull();
  });

  it.each([
    ["Approve full", 3],
    ["Approve fewer", 2],
    ["Decline", 0],
  ] as const)("confirms %s with exact RPC arguments", async (action, grant) => {
    const user = userEvent.setup();
    const rpc = renderPage(async () => ok(slots()));
    await user.click(await button(action));
    expect(screen.getByText(/2 of 60/)).toBeInTheDocument();
    expect(screen.getByText(/Last change.*activation open/i)).toBeInTheDocument();
    expect(screen.queryByText(/object Object/)).toBeNull();
    const note = screen.getByRole("textbox", { name: /visible to the requester/i });
    expect(note).toHaveAttribute("maxlength", "500");
    if (grant === 2) {
      const count = screen.getByRole("spinbutton");
      expect(count).toHaveFocus();
      expect(count).toHaveAttribute("min", "1");
      expect(count).toHaveAttribute("max", "2");
      await user.clear(count);
      await user.type(count, "3");
      expect(await button("Yes, approve")).toBeDisabled();
      await user.clear(count);
      await user.type(count, "2");
    }
    if (grant) await user.type(note, "  Spring term ");
    await user.click(await button(grant ? "Yes, approve" : "Yes, decline"));
    expect(rpc).toHaveBeenCalledWith("review_class_capacity", {
      p_request_id: "r1",
      p_granted_slots: grant,
      p_note: grant ? "Spring term" : null,
    });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
  });

  it("hides Approve fewer when only 1 class slot is requested", async () => {
    renderPage(async () => ok(slots({ ...request, requested_slots: 1 })));
    expect(await button("Approve full")).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Approve fewer" })).toBeNull();
    expect(screen.getByRole("button", { name: "Decline" })).toBeEnabled();
  });

  it("requires a reason and checks the displayed limit when lowering it", async () => {
    const user = userEvent.setup();
    const rpc = renderPage(async () => ok(slots()));
    expect(await screen.findByText(/keeps existing classes/i)).toBeInTheDocument();
    expect(screen.getByText(/SQL-only/i)).toBeInTheDocument();
    await user.click(await button("Change limit"));
    const limit = screen.getByRole("spinbutton");
    expect(limit).toHaveFocus();
    expect(limit).toHaveAttribute("min", "1");
    expect(limit).toHaveAttribute("max", "10");
    await user.clear(limit);
    await user.type(limit, "1");
    expect(await button("Save limit")).toBeDisabled();
    await user.type(screen.getByRole("textbox"), "  New assignment ");
    await user.click(await button("Save limit"));
    expect(rpc).toHaveBeenCalledWith("adjust_class_capacity", {
      p_user_id: "m1",
      p_class_allowance: 1,
      p_expected_allowance: 2,
      p_note: "New assignment",
    });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
  });

  it("only offers grants that fit under 10", async () => {
    const user = userEvent.setup();
    renderPage(async () => ok(slots({ ...request, class_allowance: 9 })));
    expect(await screen.findByText(/maximum.*10/i)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Approve full" })).toBeNull();
    await user.click(await button("Approve fewer"));
    expect(screen.getByRole("spinbutton")).toHaveAttribute("max", "1");
  });

  it("offers decline only when manager is already at the 10-slot maximum", async () => {
    renderPage(async () => ok(slots({ ...request, class_allowance: 10, requested_slots: 2 })));
    expect(await screen.findByText(/maximum.*10/i)).toBeVisible();
    expect(screen.queryByRole("button", { name: /approve/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Decline" })).toBeEnabled();
  });

  it("only allows declining a suspended manager's request", async () => {
    renderPage(async () => ok(slots({ ...request, enabled: false })));
    expect(await screen.findByText(/Manager access is suspended/i)).toBeVisible();
    expect(screen.getByRole("button", { name: "Decline" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /approve/i })).toBeNull();
  });

  it("renders recent slot decisions collapsed and reports truncation at 200", async () => {
    const user = userEvent.setup();
    renderPage(async () =>
      ok(
        slots(request, {
          capacity_summary: { active_managers: 190, active_classes: 35, suspended: 25, pending: 205 },
          capacity_decisions: [
            {
              id: "d1",
              user_id: "m2",
              name: "Synthetic Beadle",
              email: "beadle2@adnu.edu.ph",
              requested_slots: 3,
              status: "partially_approved",
              granted_slots: 2,
              allowance_before: 2,
              allowance_after: 4,
              decision_note: "Start with two more",
              reviewed_at: at,
            },
          ],
        }),
      ),
    );
    expect(await screen.findByText(/Showing the oldest 1 of 205/i)).toBeInTheDocument();
    expect(screen.getByText(/Showing the first 1 of 215/i)).toBeInTheDocument();
    const summary = screen.getByText("Recent slot decisions");
    const details = summary.closest("details")!;
    expect(details).not.toHaveAttribute("open");
    await user.click(summary);
    expect(details).toHaveAttribute("open");
    expect(within(details).getByText(/Synthetic Beadle/)).toBeVisible();
    expect(within(details).getByText(/Start with two more/)).toBeVisible();
  });

  it.each(["removed", "changed"])("keeps the note across refresh until the request is %s", async (change) => {
    const user = userEvent.setup();
    let data = slots();
    renderPage(async () => ok(data));
    await user.click(await button("Approve full"));
    await user.type(screen.getByRole("textbox"), "Draft");
    data = { ...slots(), capacity_requests: [{ ...request, id: "other", user_id: "other" }, request] };
    await user.click(await button("Refresh"));
    expect(await screen.findByDisplayValue("Draft")).toBeVisible();
    expect(within(screen.getByDisplayValue("Draft").closest("li")!).getByText("Yes, approve")).toBeVisible();
    data = change === "removed" ? { ...slots(), capacity_requests: [] } : slots({ ...request, class_allowance: 4 });
    await user.click(await button("Refresh"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer|limit changed/i);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("keeps manager limit edit across refresh and closes if allowance changes", async () => {
    const user = userEvent.setup();
    let data = slots();
    renderPage(async () => ok(data));
    await user.click(await button("Change limit"));
    await user.type(screen.getByRole("textbox"), "Half typed reason");
    await user.click(await button("Refresh"));
    expect(await screen.findByDisplayValue("Half typed reason")).toBeVisible();
    data = { ...slots(), managers: [{ ...manager, class_allowance: 5, activated_at: null }] };
    await user.click(await button("Refresh"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/limit changed/i);
    expect(screen.queryByDisplayValue("Half typed reason")).toBeNull();
  });

  it("returns focus to the trigger button when cancelling a confirmation", async () => {
    const user = userEvent.setup();
    renderPage(async () => ok(slots()));
    await user.click(await button("Approve fewer"));
    expect(screen.getByRole("spinbutton")).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Approve fewer" })).toHaveFocus();
  });

  it.each(["Request already reviewed.", "Manager access is suspended.", "raw_sql_leak", "lost"])(
    "maps %s and refreshes once without auto-retry on slot decision",
    async (message) => {
      const user = userEvent.setup();
      const rpc = renderPage(async (name) => {
        if (name === "operator_overview") return ok(slots());
        if (message === "lost") throw new Error("private detail");
        const status = message === "Request already reviewed." ? 409 : message === "Manager access is suspended." ? 403 : 500;
        return { data: null, status, error: { message } };
      });
      await user.click(await button("Decline"));
      await user.click(await button("Yes, decline"));
      const alert = await screen.findByRole("alert");
      expect(alert).not.toHaveTextContent(/raw_sql_leak|private detail/);
      if (message === "Request already reviewed.") expect(alert).toHaveTextContent(/already reviewed/i);
      else if (message === "Manager access is suspended.") expect(alert).toHaveTextContent(/suspended/i);
      else expect(alert).toHaveTextContent(/could not be confirmed/i);
      await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    },
  );

  it.each(["Class allowance changed.", "Manager unavailable.", "raw_sql_leak"])(
    "maps %s and refreshes once without auto-retry on limit change",
    async (message) => {
      const user = userEvent.setup();
      const rpc = renderPage(async (name) => {
        if (name === "operator_overview") return ok(slots());
        return { data: null, status: message === "raw_sql_leak" ? 500 : 409, error: { message } };
      });
      await user.click(await button("Change limit"));
      const limit = screen.getByRole("spinbutton");
      await user.clear(limit);
      await user.type(limit, "4");
      await user.type(screen.getByRole("textbox"), "Department load");
      await user.click(await button("Save limit"));
      const alert = await screen.findByRole("alert");
      expect(alert).not.toHaveTextContent(/raw_sql_leak/);
      if (message === "Class allowance changed.") expect(alert).toHaveTextContent(/limit changed/i);
      else if (message === "Manager unavailable.") expect(alert).toHaveTextContent(/no longer available/i);
      else expect(alert).toHaveTextContent(/could not be confirmed/i);
      await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    },
  );

  it("disables actions while offline and prevents double submit", async () => {
    const user = userEvent.setup();
    let resolveRpc: ((v: RpcResult) => void) | null = null;
    const rpc = renderPage(async (name) => {
      if (name === "operator_overview") return ok(slots());
      return new Promise<RpcResult>((resolve) => {
        resolveRpc = resolve;
      });
    });

    await user.click(await button("Approve full"));
    const confirmBtn = screen.getByRole("button", { name: "Yes, approve" });
    await user.click(confirmBtn);
    await user.click(confirmBtn);
    expect(rpc.mock.calls.filter(([n]) => n === "review_class_capacity")).toHaveLength(1);
    resolveRpc!(ok({ id: "r1", status: "approved", granted_slots: 3, allowance_before: 2, allowance_after: 5, decision_note: null, reviewed_at: at }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));

    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    window.dispatchEvent(new Event("offline"));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Approve full" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Change limit" })).toBeDisabled();
    });
  });

  const reviewed = (granted: number, after: number) =>
    ok({ id: "r1", status: "approved", granted_slots: granted, allowance_before: 2, allowance_after: after });

  it("announces the server's resulting limit and focuses it after a decision", async () => {
    const user = userEvent.setup();
    renderPage(async (name) => (name === "operator_overview" ? ok(slots()) : reviewed(3, 6)));
    await user.click(await button("Approve full"));
    await user.click(await button("Yes, approve"));
    const result = await screen.findByText(/limit is now 6/i);
    expect(result).toHaveAttribute("role", "status");
    expect(result).toHaveFocus();
  });

  it("focuses a decision error and clears it when another action opens", async () => {
    const user = userEvent.setup();
    renderPage(async (name) =>
      name === "operator_overview" ? ok(slots()) : { data: null, status: 409, error: { message: "Request already reviewed." } },
    );
    await user.click(await button("Decline"));
    await user.click(await button("Yes, decline"));
    expect(await screen.findByRole("alert")).toHaveFocus();
    await user.click(await button("Change limit"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the page, draft and unconfirmed-decision message when a refresh fails", async () => {
    const user = userEvent.setup();
    let failing = false;
    renderPage(async (name) => {
      if (failing) throw new Error("offline");
      return name === "operator_overview" ? ok(slots()) : reviewed(3, 5);
    });
    await user.click(await button("Decline"));
    await user.type(screen.getByRole("textbox"), "Half typed");
    failing = true;
    await user.click(await button("Refresh"));
    expect(await screen.findByText(/latest refresh failed/i)).toBeVisible();
    expect(screen.getByRole("textbox")).toHaveValue("Half typed");
    await user.click(await button("Yes, decline"));
    expect(await screen.findByText(/could not be confirmed/i)).toBeVisible();
  });

  it("hides loaded details once operator access is refused", async () => {
    const user = userEvent.setup();
    let answer: () => RpcResult = () => ok(slots());
    renderPage(async () => answer());
    await button("Refresh");
    answer = () => ({ data: null, status: 403, error: { message: "denied" } });
    await user.click(await button("Refresh"));
    expect(await screen.findByText("Only the operator account can open this page.")).toBeVisible();
    expect(screen.queryByText("Three additional sections")).toBeNull();
    answer = () => {
      throw new Error("offline");
    };
    await user.click(await button("Try again"));
    expect(await screen.findByText(/could not be loaded/i)).toBeVisible();
    expect(screen.queryByText("Three additional sections")).toBeNull();
    answer = () => ok(slots());
    await user.click(await button("Try again"));
    expect(await screen.findByText("Three additional sections")).toBeVisible();
  });

  it("asks before another action discards a typed note", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage(async () => ok(slots()));
    await user.click(await button("Decline"));
    await user.type(screen.getByRole("textbox"), "Half typed");
    await user.click(await button("Change limit"));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByRole("textbox")).toHaveValue("Half typed");
    confirm.mockReturnValue(true);
    await user.click(await button("Change limit"));
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it.each([
    ["Decline", true],
    ["Approve full", false],
  ] as const)("on suspension during %s, keeps the draft: %s", async (action, kept) => {
    const user = userEvent.setup();
    let data = slots();
    renderPage(async () => ok(data));
    await user.click(await button(action));
    await user.type(screen.getByRole("textbox"), "Half typed");
    data = slots({ ...request, enabled: false });
    await user.click(await button("Refresh"));
    expect(await screen.findByText(/Only declining is available\.$/, { selector: "p" })).toBeVisible();
    expect(screen.queryByDisplayValue("Half typed") !== null).toBe(kept);
  });

  it("treats an empty success response as unconfirmed", async () => {
    const user = userEvent.setup();
    renderPage(async (name) => (name === "operator_overview" ? ok(slots()) : ok(null)));
    await user.click(await button("Decline"));
    await user.click(await button("Yes, decline"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be confirmed/i);
  });

  it("does not mark an unchanged limit as invalid", async () => {
    const user = userEvent.setup();
    renderPage(async () => ok(slots()));
    await user.click(await button("Change limit"));
    const limit = screen.getByRole("spinbutton");
    expect(limit).toHaveAttribute("aria-invalid", "false");
    await user.clear(limit);
    expect(limit).toHaveAttribute("aria-invalid", "true");
    expect(limit).toHaveAccessibleDescription(/whole number from 1 to 10/i);
  });
});
