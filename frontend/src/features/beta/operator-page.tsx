import { useContext, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { BackendClientContext } from "@/lib/backend-client-context";
import { useOnline } from "@/lib/use-online";

type Decision = "approved" | "denied";
export interface OperatorOverview {
  generated_at: string;
  launch: {
    applications_open: boolean;
    manager_access_open: boolean;
    app_hold: boolean;
    applicant_emails_enabled: boolean;
    last_change: { at: string; setting: string; value: boolean; note: string | null } | null;
  };
  pending_count: number;
  pending_applications: {
    id: string;
    applicant_name: string;
    applicant_email: string;
    referral_source: string | null;
    submitted_at: string;
    previously_disabled?: boolean;
  }[];
  recent_decisions: { id: string; applicant_name: string; applicant_email: string; status: Decision; reviewed_at: string }[];
  beta_feedback: {
    id: string;
    sender_email: string;
    category: string;
    rating: number | null;
    context_note: string | null;
    message: string;
    created_at: string;
  }[];
  demo_feedback: { id: string; rating: number | null; comment: string | null; created_at: string }[];
  email_counts: { pending: number; failed: number; needs_review: number };
  email_issues: {
    id: string;
    kind: string;
    state: string;
    attempts: number;
    last_outcome: string | null;
    updated_at: string;
    recipient_context: string | null;
  }[];
}

const when = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
const fmt = (iso: string) => when.format(new Date(iso));
const stars = (rating: number | null) => (rating ? `${rating}/5` : "No rating");

export function OperatorPage({ userId }: { userId: string }) {
  const client = useContext(BackendClientContext);
  const online = useOnline();
  const [confirming, setConfirming] = useState<{ id: string; decision: Decision } | null>(null);
  const overview = useQuery({
    queryKey: ["operator-overview", userId],
    enabled: Boolean(client),
    gcTime: 0,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      const { data, status, error } = await client!.rpc("operator_overview", {}, { get: true }).abortSignal(signal);
      if (error) {
        if (status === 401 || status === 403) throw new Error("Only the operator account can open this page.");
        throw new Error("The operator overview could not be loaded. Try again.");
      }
      return data as OperatorOverview;
    },
  });
  const decision = useMutation({
    mutationFn: async ({ id, decision: value }: { id: string; decision: Decision }) => {
      const { status, error } = await client!.rpc("decide_beta_application", {
        p_application_id: id,
        p_decision: value,
      });
      if (error) {
        if (status === 409) throw new Error("That application was already reviewed. The list has been refreshed.");
        throw new Error("The decision could not be confirmed. Refresh before trying again.");
      }
    },
    onSettled: () => {
      setConfirming(null);
      void overview.refetch();
    },
  });

  if (!client) return <p role="status">The operator page is unavailable here.</p>;
  if (overview.isPending) return <p role="status">Loading operator overview…</p>;
  if (overview.isError) {
    return (
      <section aria-labelledby="operator-heading" className="mx-auto grid w-full max-w-3xl gap-4 py-6">
        <h1 id="operator-heading" className="text-xl font-semibold tracking-tight">Operator</h1>
        <Alert role="alert">{overview.error.message}</Alert>
        <Button variant="outline" className="w-fit" disabled={overview.isFetching} onClick={() => void overview.refetch()}>
          Try again
        </Button>
      </section>
    );
  }

  const o = overview.data;
  const canDecide = online && !overview.isFetching && !decision.isPending;
  const issues = o.email_counts.failed + o.email_counts.needs_review;

  return (
    <section aria-labelledby="operator-heading" className="mx-auto grid w-full max-w-3xl min-w-0 gap-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="operator-heading" className="text-xl font-semibold tracking-tight">Operator</h1>
          <p className="text-sm text-muted-foreground">
            Updated <time dateTime={o.generated_at}>{fmt(o.generated_at)}</time>
          </p>
        </div>
        <Button variant="outline" disabled={overview.isFetching} onClick={() => void overview.refetch()}>
          {overview.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </div>

      <Panel title="Launch switches" description="Read-only. Change them in the Supabase SQL editor (see the operations runbook).">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <Flag label="Beadle applications" on={o.launch.applications_open} onText="Open" offText="Closed" />
          <Flag label="Workspace hold" on={o.launch.app_hold} onText="On (only you can enter)" offText="Off" />
          <Flag label="New beadle access" on={o.launch.manager_access_open} onText="Open" offText="Paused" />
          <Flag label="Applicant emails" on={o.launch.applicant_emails_enabled} onText="On" offText="Off (reply manually)" />
        </dl>
        {o.launch.last_change ? (
          <p className="text-xs text-muted-foreground">
            Last change: {o.launch.last_change.setting} → {String(o.launch.last_change.value)} on{" "}
            {fmt(o.launch.last_change.at)}
            {o.launch.last_change.note ? ` (${o.launch.last_change.note})` : ""}
          </p>
        ) : null}
      </Panel>

      <Panel title={`Pending applications (${o.pending_count})`} description="Oldest first. Decisions are final and cannot be undone here.">
        {decision.isError && <Alert role="alert">{decision.error.message}</Alert>}
        {o.pending_applications.length === 0 ? (
          <p className="text-sm text-muted-foreground">No applications are waiting.</p>
        ) : (
          <ul className="grid gap-3">
            {o.pending_applications.map((app) => {
              const pendingChoice = confirming?.id === app.id ? confirming.decision : null;
              return (
                <li key={app.id} className="grid gap-2 rounded-lg border border-border p-3 text-sm [overflow-wrap:anywhere]">
                  <div>
                    <p className="font-medium">{app.applicant_name}</p>
                    <p className="select-all text-muted-foreground">{app.applicant_email}</p>
                    {app.referral_source ? <p className="text-muted-foreground">Heard via: {app.referral_source}</p> : null}
                    {app.previously_disabled ? (
                      <p className="font-medium text-destructive">
                        Beadle access for this account was disabled before. Approving turns it back on.
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      Submitted <time dateTime={app.submitted_at}>{fmt(app.submitted_at)}</time>
                    </p>
                  </div>
                  {pendingChoice ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span role="status" className="text-sm font-medium">
                        {pendingChoice === "approved" ? `Approve ${app.applicant_name}?` : `Decline ${app.applicant_name}?`}
                      </span>
                      <Button
                        size="sm"
                        variant={pendingChoice === "approved" ? "default" : "destructive"}
                        disabled={!canDecide}
                        onClick={() => decision.mutate({ id: app.id, decision: pendingChoice })}
                      >
                        {decision.isPending ? "Recording…" : pendingChoice === "approved" ? "Yes, approve" : "Yes, decline"}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={decision.isPending} onClick={() => setConfirming(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={!canDecide} onClick={() => setConfirming({ id: app.id, decision: "approved" })}>
                        Approve
                      </Button>
                      <Button size="sm" variant="outline" disabled={!canDecide} onClick={() => setConfirming({ id: app.id, decision: "denied" })}>
                        Decline
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {o.pending_count > o.pending_applications.length ? (
          <p className="text-xs text-muted-foreground">Showing the oldest {o.pending_applications.length}. Decide these to see more.</p>
        ) : null}
        {o.recent_decisions.length > 0 ? (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Recent decisions</summary>
            <ul className="mt-2 grid gap-1">
              {o.recent_decisions.map((d) => (
                <li key={d.id} className="[overflow-wrap:anywhere]">
                  {d.status === "approved" ? "Approved" : "Declined"}: {d.applicant_name} ({d.applicant_email}),{" "}
                  {fmt(d.reviewed_at)}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </Panel>

      <Panel
        title={`Email jobs needing attention (${issues})`}
        description={`${o.email_counts.pending} queued or sending. Failed and needs-review jobs are not retried automatically.`}
      >
        {o.email_issues.length === 0 ? (
          <p className="text-sm text-muted-foreground">No failed emails.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {o.email_issues.map((e) => (
              <li key={e.id} className="rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
                <p className="font-medium">
                  {e.kind} email: {e.state === "needs_review" ? "needs review" : "failed"} after {e.attempts}{" "}
                  {e.attempts === 1 ? "attempt" : "attempts"}
                </p>
                {e.recipient_context ? <p className="text-muted-foreground">About: {e.recipient_context}</p> : null}
                {e.last_outcome ? <p className="text-xs text-muted-foreground">{e.last_outcome}</p> : null}
                <p className="text-xs text-muted-foreground">{fmt(e.updated_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Signed-in feedback" description="Latest 30 from the in-app feedback form.">
        {o.beta_feedback.length === 0 ? (
          <p className="text-sm text-muted-foreground">No feedback yet.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {o.beta_feedback.map((f) => (
              <li key={f.id} className="rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
                <p className="text-xs text-muted-foreground">
                  {f.category} · {stars(f.rating)} · {f.sender_email} · {fmt(f.created_at)}
                </p>
                <p className="whitespace-pre-line">{f.message}</p>
                {f.context_note ? <p className="text-xs text-muted-foreground">Context: {f.context_note}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Demo feedback" description="Latest 30 anonymous ratings and comments from /demo.">
        {o.demo_feedback.length === 0 ? (
          <p className="text-sm text-muted-foreground">No demo feedback yet.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {o.demo_feedback.map((f) => (
              <li key={f.id} className="rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
                <p className="text-xs text-muted-foreground">
                  {stars(f.rating)} · {fmt(f.created_at)}
                </p>
                {f.comment ? <p className="whitespace-pre-line">{f.comment}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </section>
  );
}

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-3">{children}</CardContent>
    </Card>
  );
}

function Flag({ label, on, onText, offText }: { label: string; on: boolean; onText: string; offText: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{on ? onText : offText}</dd>
    </div>
  );
}
