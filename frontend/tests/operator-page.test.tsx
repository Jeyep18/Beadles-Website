import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { OperatorPage, type OperatorOverview } from "@/features/beta/operator-page";
import { BackendClientContext } from "@/lib/backend-client-context";

const at = "2026-12-15T02:00:00Z";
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
const applicant = { id: "a1", applicant_name: "Synthetic Applicant", applicant_email: "synthetic-b@adnu.edu.ph", referral_source: null, submitted_at: at };

function renderPage(rpc: (name: string, params?: unknown) => Promise<{ data: unknown; error: unknown; status: number }>) {
  const fn = vi.fn((name: string, params?: unknown) => {
    const request = {
      abortSignal: () => request,
      then: (...args: Parameters<Promise<unknown>["then"]>) => rpc(name, params).then(...args),
    };
    return request;
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <BackendClientContext.Provider value={{ rpc: fn } as unknown as SupabaseClient}>
        <OperatorPage userId="synthetic-user" />
      </BackendClientContext.Provider>
    </QueryClientProvider>,
  );
  return fn;
}

describe("operator page", () => {
  it("shows launch state, feedback and email issues read-only", async () => {
    renderPage(async () => ({ data: overview([]), error: null, status: 200 }));
    expect(await screen.findByRole("heading", { name: "Operator" })).toBeInTheDocument();
    expect(screen.getByText("On (only you can enter)")).toBeInTheDocument();
    expect(screen.getByText("No applications are waiting.")).toBeInTheDocument();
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

  it("warns before approving an account whose beadle access was disabled", async () => {
    renderPage(async () => ({ data: overview([{ ...applicant, previously_disabled: true }]), error: null, status: 200 }));
    expect(await screen.findByText(/was disabled before\. Approving turns it back on\./)).toBeInTheDocument();
  });

  it("tells non-operators the page is restricted", async () => {
    renderPage(async () => ({ data: null, error: { message: "denied" }, status: 403 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only the operator account can open this page.");
  });
});
