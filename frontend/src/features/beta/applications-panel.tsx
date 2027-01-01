import { Button } from "@/components/ui/button";
import type { OperatorOverview } from "./operator-api";
import { Panel, PanelNotice } from "./operator-panel";
import { fmt } from "./operator-rules";
import type { OperatorDesk } from "./use-operator-desk";

type PendingApplication = OperatorOverview["pending_applications"][number];

export function ApplicationsPanel({ desk, overview }: { desk: OperatorDesk; overview: OperatorOverview }) {
  return (
    <Panel title={`Pending applications (${overview.pending_count})`} description="Oldest first. Decisions are final and cannot be undone here.">
      <PanelNotice desk={desk} panel="applications" />
      {overview.pending_applications.length === 0 ? (
        <p className="text-sm text-muted-foreground">No applications are waiting.</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {overview.pending_applications.map((app) => (
            <Application key={app.id} desk={desk} app={app} />
          ))}
        </ul>
      )}
      {overview.pending_count > overview.pending_applications.length ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          Showing the oldest {overview.pending_applications.length}. Decide these to see more.
        </p>
      ) : null}
      {overview.recent_decisions.length > 0 ? (
        <details className="text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">Recent decisions</summary>
          <ul className="mt-1 grid gap-1 pb-1">
            {overview.recent_decisions.map((d) => (
              <li key={d.id} className="[overflow-wrap:anywhere]">
                {d.status === "approved" ? "Approved" : "Declined"}: {d.applicant_name} ({d.applicant_email}),{" "}
                <span className="tabular-nums">{fmt(d.reviewed_at)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Panel>
  );
}

function Application({ desk, app }: { desk: OperatorDesk; app: PendingApplication }) {
  const { appConfirm, openAppConfirm } = desk.confirmations;
  const { appConfirmBoxRef, cancelConfirmation } = desk.focus;
  const { canAct, recording, submitAppDecision } = desk.decisions;
  const pendingChoice = appConfirm?.id === app.id ? appConfirm.decision : null;

  return (
    <li className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
      <div className="grid gap-0.5">
        <p id={`app-who-${app.id}`} className="font-medium">{app.applicant_name}</p>
        <p className="select-all text-muted-foreground">{app.applicant_email}</p>
        {app.referral_source ? <p className="text-muted-foreground">Heard via: {app.referral_source}</p> : null}
        {app.previously_disabled ? (
          <p className="font-medium text-destructive">
            Manager access for this account is suspended. Approving is blocked until you restore the account first (see the operations runbook).
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground tabular-nums">
          Submitted <time dateTime={app.submitted_at}>{fmt(app.submitted_at)}</time>
        </p>
      </div>
      {pendingChoice ? (
        <div
          ref={appConfirmBoxRef}
          tabIndex={-1}
          role="group"
          aria-labelledby={`app-question-${app.id}`}
          className="flex flex-wrap items-center gap-2 rounded-[var(--radius-inner)] bg-muted/45 p-3 outline-none"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              cancelConfirmation();
            }
          }}
        >
          <span id={`app-question-${app.id}`} className="text-sm font-medium">
            {pendingChoice === "approved" ? `Approve ${app.applicant_name}?` : `Decline ${app.applicant_name}?`}
          </span>
          <Button
            size="sm"
            variant={pendingChoice === "approved" ? "default" : "destructive"}
            disabled={!canAct}
            onClick={() => submitAppDecision(app.id, pendingChoice, app.applicant_name)}
          >
            {recording ? "Recording…" : pendingChoice === "approved" ? "Yes, approve" : "Yes, decline"}
          </Button>
          <Button size="sm" variant="ghost" disabled={recording} onClick={cancelConfirmation}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            data-trigger-key={`app:${app.id}:approved`}
            aria-describedby={`app-who-${app.id}`}
            size="sm"
            disabled={!canAct || Boolean(app.previously_disabled)}
            onClick={() => openAppConfirm(app.id, "approved")}
          >
            Approve
          </Button>
          <Button
            data-trigger-key={`app:${app.id}:denied`}
            aria-describedby={`app-who-${app.id}`}
            size="sm"
            variant="outline"
            disabled={!canAct}
            onClick={() => openAppConfirm(app.id, "denied")}
          >
            Decline
          </Button>
        </div>
      )}
    </li>
  );
}
