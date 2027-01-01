import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { OperatorCapacitySummary, OperatorManager } from "./operator-api";
import { Panel, PanelNotice } from "./operator-panel";
import { MAX_CLASS_SLOTS, MAX_NOTE_LENGTH, parsePositiveInt } from "./operator-rules";
import type { ManagerEdit } from "./use-operator-confirmations";
import type { OperatorDesk } from "./use-operator-desk";

export function ManagersPanel({
  desk,
  summary,
  managers,
}: {
  desk: OperatorDesk;
  summary: OperatorCapacitySummary;
  managers: OperatorManager[];
}) {
  const totalManagers = summary.active_managers + summary.suspended;

  return (
    <Panel
      title="Managers"
      description="Change class slot limits (1 to 10). Lowering a limit keeps existing classes and only blocks new ones. Suspending or restoring access stays SQL-only (see the operations runbook)."
    >
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <Stat label="Active managers" value={summary.active_managers} />
        <Stat label="Active classes" value={summary.active_classes} />
        <Stat label="Suspended" value={summary.suspended} />
        <Stat label="Pending requests" value={summary.pending} />
      </dl>
      <PanelNotice desk={desk} panel="managers" />
      {managers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No managers yet.</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {managers.map((mgr) => (
            <Manager key={mgr.user_id} desk={desk} mgr={mgr} />
          ))}
        </ul>
      )}
      {totalManagers > managers.length ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          Showing the first {managers.length} of {totalManagers} managers (sorted by email).
        </p>
      ) : null}
    </Panel>
  );
}

function Manager({ desk, mgr }: { desk: OperatorDesk; mgr: OperatorManager }) {
  const { managerEdit, openManagerEdit } = desk.confirmations;
  const { canAct } = desk.decisions;
  const who = mgr.name || mgr.email;
  const editing = managerEdit?.userId === mgr.user_id ? managerEdit : null;

  return (
    <li className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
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
      {editing ? <ManagerLimitForm desk={desk} mgr={mgr} edit={editing} /> : null}
    </li>
  );
}

function ManagerLimitForm({ desk, mgr, edit }: { desk: OperatorDesk; mgr: OperatorManager; edit: ManagerEdit }) {
  const { managerLimitRef, cancelConfirmation } = desk.focus;
  const { canAct, recording, submitManagerLimit } = desk.decisions;
  const { editManagerLimit } = desk.confirmations;
  const parsedLimit = parsePositiveInt(edit.limit);
  const limitInRange = parsedLimit >= 1 && parsedLimit <= MAX_CLASS_SLOTS;
  const validLimit = limitInRange && parsedLimit !== mgr.class_allowance;
  const validReason = edit.note.trim().length > 0 && edit.note.length <= MAX_NOTE_LENGTH;
  const limitId = `manager-limit-${mgr.user_id}`;
  const reasonId = `manager-reason-${mgr.user_id}`;

  return (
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
          value={edit.limit}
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
            {edit.note.length}/{MAX_NOTE_LENGTH}
          </span>
        </div>
        <Textarea
          id={reasonId}
          rows={2}
          maxLength={MAX_NOTE_LENGTH}
          value={edit.note}
          onChange={(e) => editManagerLimit({ note: e.target.value })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={!canAct || !validLimit || !validReason}
          onClick={() => submitManagerLimit(mgr, edit)}
        >
          {recording ? "Saving…" : "Save limit"}
        </Button>
        <Button size="sm" variant="ghost" disabled={recording} onClick={cancelConfirmation}>
          Cancel
        </Button>
      </div>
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
