import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  exceedsMaxSlots,
  fmt,
  formatLastChangeValue,
  formatSlotDecision,
  MAX_CLASS_SLOTS,
  MAX_NOTE_LENGTH,
  maxPartialGrant,
  parsePositiveInt,
  SETTING_LABELS,
  slotsThatFit,
  slotWord,
  stars,
} from "./operator-rules";
import type { NoticePanel } from "./use-operator-confirmations";
import { useOperatorDesk } from "./use-operator-desk";

export function OperatorPage({ userId }: { userId: string }) {
  const { available, online, accessDenied, overview, notices, confirmations, focus, decisions } = useOperatorDesk(userId);
  const { slotConfirm, managerEdit, appConfirm } = confirmations;
  const { openSlotConfirm, openManagerEdit, openAppConfirm, editSlotConfirm, editManagerLimit } = confirmations;
  const { sectionRef, slotCountRef, slotNoteRef, managerLimitRef, appConfirmBoxRef, cancelConfirmation } = focus;
  const { canAct, recording, submitSlotDecision, submitManagerLimit, submitAppDecision } = decisions;
  const { notice, noticeRef } = notices;

  if (!available) return <p role="status">The operator page is unavailable here.</p>;
  if (overview.isPending) return <p role="status">Loading operator overview…</p>;
  if (overview.isError && (!overview.data || accessDenied)) {
    return (
      <section aria-labelledby="operator-heading" className="mx-auto grid w-full max-w-3xl gap-4 py-6">
        <h1 id="operator-heading" className="text-xl font-semibold tracking-tight">Operator</h1>
        <Alert role="alert" variant="destructive">{overview.error.message}</Alert>
        <Button variant="outline" className="w-fit" disabled={overview.isFetching} onClick={() => void overview.refetch()}>
          Try again
        </Button>
      </section>
    );
  }

  const o = overview.data;
  const issues = o.email_counts.failed + o.email_counts.needs_review;
  const hasSlotControls = Boolean(o.capacity_summary && Array.isArray(o.capacity_requests) && Array.isArray(o.managers));
  const totalManagers = o.capacity_summary ? o.capacity_summary.active_managers + o.capacity_summary.suspended : 0;

  const noticeFor = (panel: NoticePanel) =>
    notice?.panel === panel ? (
      <Alert ref={noticeRef} tabIndex={-1} role={notice.tone === "success" ? "status" : "alert"} variant={notice.tone}>
        {notice.text}
      </Alert>
    ) : null;

  return (
    <section ref={sectionRef} aria-labelledby="operator-heading" className="mx-auto grid w-full max-w-3xl min-w-0 gap-5 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 id="operator-heading" className="text-xl font-semibold tracking-tight">Operator</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            Updated <time dateTime={o.generated_at}>{fmt(o.generated_at)}</time>
          </p>
        </div>
        <Button variant="outline" disabled={overview.isFetching || !online} onClick={() => void overview.refetch()}>
          {overview.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </div>

      {overview.isError ? (
        <Alert role="alert" variant="destructive">
          The latest refresh failed. Showing details from {fmt(o.generated_at)}.
        </Alert>
      ) : null}

      {!online ? (
        <Alert role="status" variant="warning">
          You are offline. Decisions and limit changes are disabled until your connection returns.
        </Alert>
      ) : null}

      <Panel title="Launch switches" description="Read-only. Change them in the Supabase SQL editor (see the operations runbook).">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <Flag label="Beadle applications" on={o.launch.applications_open} onText="Open" offText="Closed" />
          <Flag label="Workspace hold" on={o.launch.app_hold} onText="On (only you can enter)" offText="Off" />
          <Flag label="New beadle access" on={o.launch.manager_access_open} onText="Open" offText="Paused" />
          <Flag label="Applicant emails" on={o.launch.applicant_emails_enabled} onText="On" offText="Off (reply manually)" />
          {typeof o.launch.activation_open === "boolean" ? (
            <Flag label="Self-service activation" on={o.launch.activation_open} onText="Open" offText="Closed" />
          ) : null}
          {typeof o.launch.creation_open === "boolean" ? (
            <Flag label="Class creation" on={o.launch.creation_open} onText="Open" offText="Closed" />
          ) : null}
          {typeof o.launch.requests_open === "boolean" ? (
            <Flag label="Class slot requests" on={o.launch.requests_open} onText="Open" offText="Closed" />
          ) : null}
          {typeof o.launch.active_class_ceiling === "number" ? (
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle px-3 py-2">
              <dt className="text-muted-foreground">Platform class limit</dt>
              <dd className="font-medium tabular-nums">
                {o.capacity_summary
                  ? `${o.capacity_summary.active_classes} of ${o.launch.active_class_ceiling}`
                  : `${o.launch.active_class_ceiling} max`}
              </dd>
            </div>
          ) : null}
        </dl>
        {o.launch.last_change ? (
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            Last change: {SETTING_LABELS[o.launch.last_change.setting] ?? o.launch.last_change.setting} →{" "}
            {formatLastChangeValue(o.launch.last_change.value)} on {fmt(o.launch.last_change.at)}
            {o.launch.last_change.note ? ` (${o.launch.last_change.note})` : ""}
          </p>
        ) : null}
      </Panel>

      {hasSlotControls && o.capacity_summary && o.capacity_requests ? (
        <Panel
          title={`Class slot requests (${o.capacity_summary.pending})`}
          description="Oldest first. Decisions apply immediately and cannot be undone here."
        >
          {noticeFor("slots")}
          {o.capacity_requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No class slot requests are waiting.</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {o.capacity_requests.map((req) => {
                const who = req.name || req.email;
                const isSuspended = !req.enabled;
                const maxFit = slotsThatFit(req);
                const wouldExceedMax = exceedsMaxSlots(req);
                const maxPartial = maxPartialGrant(req);
                const canApproveFull = !isSuspended && !wouldExceedMax;
                const canApproveFewer = !isSuspended && maxPartial >= 1;
                const active = slotConfirm?.id === req.id ? slotConfirm : null;
                const parsedCount = active?.mode === "partial" ? parsePositiveInt(active.count) : req.requested_slots;
                const validCount =
                  active?.mode !== "partial" ||
                  (Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= maxPartial);
                const validNote = !active || active.note.length <= MAX_NOTE_LENGTH;
                const countId = `slot-count-${req.id}`;
                const noteId = `slot-note-${req.id}`;

                return (
                  <li key={req.id} className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                    <div className="grid gap-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p id={`slot-who-${req.id}`} className="font-medium">{who}</p>
                        <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                          {isSuspended ? <Badge variant="destructive">Suspended</Badge> : null}
                          <span className="text-xs font-medium text-muted-foreground">
                            {req.active_classes} of {req.class_allowance} active classes
                          </span>
                        </div>
                      </div>
                      {req.name ? <p className="select-all text-muted-foreground">{req.email}</p> : null}
                      <p className="font-medium tabular-nums">
                        Requests +{req.requested_slots} {slotWord(req.requested_slots)} (new limit{" "}
                        {req.class_allowance + req.requested_slots})
                      </p>
                      <p className="whitespace-pre-line">{req.reason}</p>
                      {isSuspended ? (
                        <p className="font-medium text-destructive">
                          Manager access is suspended. Only declining is available.
                        </p>
                      ) : wouldExceedMax ? (
                        <p className="font-medium text-destructive">
                          {maxFit > 0
                            ? `Approving all ${req.requested_slots} would exceed the maximum limit of ${MAX_CLASS_SLOTS} class slots. Approve up to ${maxFit} instead, or decline.`
                            : `This manager is already at the maximum limit of ${MAX_CLASS_SLOTS} class slots. Only declining is available.`}
                        </p>
                      ) : null}
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Requested <time dateTime={req.created_at}>{fmt(req.created_at)}</time>
                      </p>
                    </div>

                    {active ? (
                      <div
                        role="group"
                        aria-labelledby={`slot-question-${req.id}`}
                        className="grid gap-3 rounded-[var(--radius-inner)] bg-muted/45 p-3"
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            cancelConfirmation();
                          }
                        }}
                      >
                        <p id={`slot-question-${req.id}`} className="text-sm font-medium">
                          {active.mode === "full"
                            ? `Approve +${req.requested_slots} ${slotWord(req.requested_slots)} for ${who} (new limit ${req.class_allowance + req.requested_slots})?`
                            : active.mode === "partial"
                              ? `Approve fewer class slots for ${who}?`
                              : `Decline class slot request from ${who}?`}
                        </p>
                        {active.mode === "partial" ? (
                          <div className="grid gap-1.5">
                            <Label htmlFor={countId}>
                              Additional class slots (1 to {maxPartial})
                            </Label>
                            <Input
                              id={countId}
                              ref={slotCountRef}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={maxPartial}
                              step={1}
                              value={active.count}
                              aria-invalid={!validCount}
                              aria-describedby={`${countId}-hint`}
                              className="max-w-36 tabular-nums"
                              onChange={(e) => editSlotConfirm({ count: e.target.value })}
                            />
                            <p id={`${countId}-hint`} className="text-xs text-muted-foreground tabular-nums">
                              {validCount
                                ? `New limit: ${req.class_allowance + parsedCount} of ${MAX_CLASS_SLOTS} class slots.`
                                : `Enter a whole number from 1 to ${maxPartial}.`}
                            </p>
                          </div>
                        ) : null}
                        <div className="grid gap-1.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <Label htmlFor={noteId}>Note (optional, visible to the requester)</Label>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {active.note.length}/{MAX_NOTE_LENGTH}
                            </span>
                          </div>
                          <Textarea
                            id={noteId}
                            ref={slotNoteRef}
                            rows={2}
                            maxLength={MAX_NOTE_LENGTH}
                            value={active.note}
                            onChange={(e) => editSlotConfirm({ note: e.target.value })}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant={active.mode === "decline" ? "destructive" : "default"}
                            disabled={!canAct || !validCount || !validNote}
                            onClick={() => submitSlotDecision(req, active)}
                          >
                            {recording
                              ? "Recording…"
                              : active.mode === "decline"
                                ? "Yes, decline"
                                : "Yes, approve"}
                          </Button>
                          <Button size="sm" variant="ghost" disabled={recording} onClick={cancelConfirmation}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {canApproveFull ? (
                          <Button
                            data-trigger-key={`slot:${req.id}:full`}
                            aria-describedby={`slot-who-${req.id}`}
                            size="sm"
                            disabled={!canAct}
                            onClick={() => openSlotConfirm(req, "full")}
                          >
                            Approve full
                          </Button>
                        ) : null}
                        {canApproveFewer ? (
                          <Button
                            data-trigger-key={`slot:${req.id}:partial`}
                            aria-describedby={`slot-who-${req.id}`}
                            size="sm"
                            variant="secondary"
                            disabled={!canAct}
                            onClick={() => openSlotConfirm(req, "partial")}
                          >
                            Approve fewer
                          </Button>
                        ) : null}
                        <Button
                          data-trigger-key={`slot:${req.id}:decline`}
                          aria-describedby={`slot-who-${req.id}`}
                          size="sm"
                          variant="outline"
                          disabled={!canAct}
                          onClick={() => openSlotConfirm(req, "decline")}
                        >
                          Decline
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {o.capacity_summary.pending > o.capacity_requests.length ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              Showing the oldest {o.capacity_requests.length} of {o.capacity_summary.pending} pending requests. Decide these to see more.
            </p>
          ) : null}
          {o.capacity_decisions && o.capacity_decisions.length > 0 ? (
            <details className="text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">
                Recent slot decisions
              </summary>
              <ul className="mt-1 grid gap-1.5 pb-1">
                {o.capacity_decisions.map((d) => {
                  const who = d.name
                    ? `${d.name}${d.email ? ` (${d.email})` : ""}`
                    : (d.email ?? "Former manager");
                  return (
                    <li key={d.id} className="[overflow-wrap:anywhere]">
                      <span>
                        {formatSlotDecision(d)}: {who}, <span className="tabular-nums">{fmt(d.reviewed_at)}</span>
                      </span>
                      {d.decision_note ? (
                        <span className="block text-xs text-muted-foreground">Note: {d.decision_note}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </details>
          ) : null}
        </Panel>
      ) : null}

      <Panel title={`Pending applications (${o.pending_count})`} description="Oldest first. Decisions are final and cannot be undone here.">
        {noticeFor("applications")}
        {o.pending_applications.length === 0 ? (
          <p className="text-sm text-muted-foreground">No applications are waiting.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {o.pending_applications.map((app) => {
              const pendingChoice = appConfirm?.id === app.id ? appConfirm.decision : null;
              return (
                <li key={app.id} className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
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
            })}
          </ul>
        )}
        {o.pending_count > o.pending_applications.length ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            Showing the oldest {o.pending_applications.length}. Decide these to see more.
          </p>
        ) : null}
        {o.recent_decisions.length > 0 ? (
          <details className="text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">Recent decisions</summary>
            <ul className="mt-1 grid gap-1 pb-1">
              {o.recent_decisions.map((d) => (
                <li key={d.id} className="[overflow-wrap:anywhere]">
                  {d.status === "approved" ? "Approved" : "Declined"}: {d.applicant_name} ({d.applicant_email}),{" "}
                  <span className="tabular-nums">{fmt(d.reviewed_at)}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </Panel>

      {hasSlotControls && o.capacity_summary && o.managers ? (
        <Panel
          title="Managers"
          description="Change class slot limits (1 to 10). Lowering a limit keeps existing classes and only blocks new ones. Suspending or restoring access stays SQL-only (see the operations runbook)."
        >
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <Stat label="Active managers" value={o.capacity_summary.active_managers} />
            <Stat label="Active classes" value={o.capacity_summary.active_classes} />
            <Stat label="Suspended" value={o.capacity_summary.suspended} />
            <Stat label="Pending requests" value={o.capacity_summary.pending} />
          </dl>
          {noticeFor("managers")}
          {o.managers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No managers yet.</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {o.managers.map((mgr) => {
                const who = mgr.name || mgr.email;
                const editing = managerEdit?.userId === mgr.user_id ? managerEdit : null;
                const parsedLimit = editing ? parsePositiveInt(editing.limit) : NaN;
                const limitInRange = Number.isInteger(parsedLimit) && parsedLimit >= 1 && parsedLimit <= MAX_CLASS_SLOTS;
                const validLimit = limitInRange && parsedLimit !== mgr.class_allowance;
                const validReason = Boolean(editing && editing.note.trim().length > 0 && editing.note.length <= MAX_NOTE_LENGTH);
                const limitId = `manager-limit-${mgr.user_id}`;
                const reasonId = `manager-reason-${mgr.user_id}`;

                return (
                  <li key={mgr.user_id} className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="grid min-w-0 gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p id={`manager-who-${mgr.user_id}`} className="font-medium">{who}</p>
                          <Badge variant={mgr.enabled ? "secondary" : "destructive"}>
                            {mgr.enabled ? "Active" : "Suspended"}
                          </Badge>
                        </div>
                        {mgr.name ? <p className="select-all text-muted-foreground">{mgr.email}</p> : null}
                        <p className="text-muted-foreground tabular-nums">
                          {mgr.active_classes} of {mgr.class_allowance} active classes
                        </p>
                      </div>
                      {!editing ? (
                        <Button
                          data-trigger-key={`manager:${mgr.user_id}`}
                          aria-describedby={`manager-who-${mgr.user_id}`}
                          size="sm"
                          variant="outline"
                          disabled={!canAct}
                          onClick={() => openManagerEdit(mgr)}
                        >
                          Change limit
                        </Button>
                      ) : null}
                    </div>

                    {editing ? (
                      <div
                        role="group"
                        aria-labelledby={`manager-who-${mgr.user_id}`}
                        className="grid gap-3 rounded-[var(--radius-inner)] bg-muted/45 p-3"
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            cancelConfirmation();
                          }
                        }}
                      >
                        <div className="grid gap-1.5">
                          <Label htmlFor={limitId}>New class slot limit (1 to {MAX_CLASS_SLOTS})</Label>
                          <Input
                            id={limitId}
                            ref={managerLimitRef}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={MAX_CLASS_SLOTS}
                            step={1}
                            value={editing.limit}
                            aria-invalid={!limitInRange}
                            aria-describedby={`${limitId}-hint`}
                            className="max-w-36 tabular-nums"
                            onChange={(e) => editManagerLimit({ limit: e.target.value })}
                          />
                          <p id={`${limitId}-hint`} className="text-xs text-muted-foreground">
                            {limitInRange
                              ? `The current limit is ${mgr.class_allowance}. Lowering keeps existing classes and only blocks new ones.`
                              : `Enter a whole number from 1 to ${MAX_CLASS_SLOTS}.`}
                          </p>
                        </div>
                        <div className="grid gap-1.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <Label htmlFor={reasonId}>Reason (required)</Label>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {editing.note.length}/{MAX_NOTE_LENGTH}
                            </span>
                          </div>
                          <Textarea
                            id={reasonId}
                            rows={2}
                            maxLength={MAX_NOTE_LENGTH}
                            value={editing.note}
                            onChange={(e) => editManagerLimit({ note: e.target.value })}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            disabled={!canAct || !validLimit || !validReason}
                            onClick={() => submitManagerLimit(mgr, editing)}
                          >
                            {recording ? "Saving…" : "Save limit"}
                          </Button>
                          <Button size="sm" variant="ghost" disabled={recording} onClick={cancelConfirmation}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {totalManagers > o.managers.length ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              Showing the first {o.managers.length} of {totalManagers} managers (sorted by email).
            </p>
          ) : null}
        </Panel>
      ) : null}

      <Panel
        title={`Email jobs needing attention (${issues})`}
        description={`${o.email_counts.pending} queued or sending. Failed and needs-review jobs are not retried automatically.`}
      >
        {o.email_issues.length === 0 ? (
          <p className="text-sm text-muted-foreground">No failed emails.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {o.email_issues.map((e) => (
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

      <Panel title="Signed-in feedback" description="Latest 30 from the in-app feedback form.">
        {o.beta_feedback.length === 0 ? (
          <p className="text-sm text-muted-foreground">No feedback yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {o.beta_feedback.map((f) => (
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

      <Panel title="Demo feedback" description="Latest 30 anonymous ratings and comments from /demo.">
        {o.demo_feedback.length === 0 ? (
          <p className="text-sm text-muted-foreground">No demo feedback yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {o.demo_feedback.map((f) => (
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
    <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle px-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{on ? onText : offText}</dd>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="grid gap-0.5 rounded-[var(--radius-inner)] border border-border-subtle px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
