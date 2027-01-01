import type { OperatorOverview } from "./operator-api";
import { Panel } from "./operator-panel";
import { fmt, stars } from "./operator-rules";

export function EmailIssuesPanel({
  counts,
  issues,
}: {
  counts: OperatorOverview["email_counts"];
  issues: OperatorOverview["email_issues"];
}) {
  return (
    <Panel
      title={`Email jobs needing attention (${counts.failed + counts.needs_review})`}
      description={`${counts.pending} queued or sending. Failed and needs-review jobs are not retried automatically.`}
    >
      {issues.length === 0 ? (
        <p className="text-sm text-muted-foreground">No failed emails.</p>
      ) : (
        <ul className="divide-y divide-border-subtle text-sm">
          {issues.map((e) => (
            <li key={e.id} className="grid gap-0.5 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
              <p className="font-medium">
                {e.kind} email: {e.state === "needs_review" ? "needs review" : "failed"} after {e.attempts}{" "}
                {e.attempts === 1 ? "attempt" : "attempts"}
              </p>
              {e.recipient_context ? <p className="text-muted-foreground">About: {e.recipient_context}</p> : null}
              {e.last_outcome ? <p className="text-xs text-muted-foreground">{e.last_outcome}</p> : null}
              <p className="text-xs text-muted-foreground tabular-nums">{fmt(e.updated_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function SignedInFeedbackPanel({ feedback }: { feedback: OperatorOverview["beta_feedback"] }) {
  return (
    <Panel title="Signed-in feedback" description="Latest 30 from the in-app feedback form.">
      {feedback.length === 0 ? (
        <p className="text-sm text-muted-foreground">No feedback yet.</p>
      ) : (
        <ul className="divide-y divide-border-subtle text-sm">
          {feedback.map((f) => (
            <li key={f.id} className="grid gap-1 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
              <p className="text-xs text-muted-foreground tabular-nums">
                {f.category} · {stars(f.rating)} · {f.sender_email} · {fmt(f.created_at)}
              </p>
              <p className="whitespace-pre-line">{f.message}</p>
              {f.context_note ? <p className="text-xs text-muted-foreground">Context: {f.context_note}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function DemoFeedbackPanel({ feedback }: { feedback: OperatorOverview["demo_feedback"] }) {
  return (
    <Panel title="Demo feedback" description="Latest 30 anonymous ratings and comments from /demo.">
      {feedback.length === 0 ? (
        <p className="text-sm text-muted-foreground">No demo feedback yet.</p>
      ) : (
        <ul className="divide-y divide-border-subtle text-sm">
          {feedback.map((f) => (
            <li key={f.id} className="grid gap-1 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
              <p className="text-xs text-muted-foreground tabular-nums">
                {stars(f.rating)} · {fmt(f.created_at)}
              </p>
              {f.comment ? <p className="whitespace-pre-line">{f.comment}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
