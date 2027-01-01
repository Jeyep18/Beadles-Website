import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { OperatorCapacityDecision, OperatorCapacityRequest, OperatorCapacitySummary } from "./operator-api";
import { Panel, PanelNotice } from "./operator-panel";
import { exceedsMaxSlots, fmt, formatSlotDecision, MAX_CLASS_SLOTS, maxPartialGrant, slotsThatFit, slotWord } from "./operator-rules";
import { SlotRequestForm } from "./slot-request-form";
import type { OperatorDesk } from "./use-operator-desk";

export function SlotRequestsPanel({
  desk,
  summary,
  requests,
  decisions,
}: {
  desk: OperatorDesk;
  summary: OperatorCapacitySummary;
  requests: OperatorCapacityRequest[];
  decisions: OperatorCapacityDecision[];
}) {
  return (
    <Panel
      title={`Class slot requests (${summary.pending})`}
      description="Oldest first. Decisions apply immediately and cannot be undone here."
    >
      <PanelNotice desk={desk} panel="slots" />
      {requests.length === 0 ? (
        <p className="text-sm text-muted-foreground">No class slot requests are waiting.</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {requests.map((req) => (
            <SlotRequest key={req.id} desk={desk} req={req} />
          ))}
        </ul>
      )}
      {summary.pending > requests.length ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          Showing the oldest {requests.length} of {summary.pending} pending requests. Decide these to see more.
        </p>
      ) : null}
      {decisions.length > 0 ? <RecentSlotDecisions decisions={decisions} /> : null}
    </Panel>
  );
}

function SlotRequest({ desk, req }: { desk: OperatorDesk; req: OperatorCapacityRequest }) {
  const { slotConfirm, openSlotConfirm } = desk.confirmations;
  const { canAct } = desk.decisions;
  const who = req.name || req.email;
  const isSuspended = !req.enabled;
  const maxFit = slotsThatFit(req);
  const wouldExceedMax = exceedsMaxSlots(req);
  const canApproveFull = !isSuspended && !wouldExceedMax;
  const canApproveFewer = !isSuspended && maxPartialGrant(req) >= 1;

  return (
    <li className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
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

      {slotConfirm?.id === req.id ? (
        <SlotRequestForm desk={desk} req={req} confirm={slotConfirm} />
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
}

function RecentSlotDecisions({ decisions }: { decisions: OperatorCapacityDecision[] }) {
  return (
    <details className="text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">
        Recent slot decisions
      </summary>
      <ul className="mt-1 grid gap-1.5 pb-1">
        {decisions.map((d) => {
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
  );
}
