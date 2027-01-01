import type { OperatorCapacitySummary, OperatorOverview } from "./operator-api";
import { Panel } from "./operator-panel";
import { fmt, formatLastChangeValue, SETTING_LABELS } from "./operator-rules";

export function LaunchSwitchesPanel({
  launch,
  summary,
}: {
  launch: OperatorOverview["launch"];
  summary: OperatorCapacitySummary | undefined;
}) {
  return (
    <Panel title="Launch switches" description="Read-only. Change them in the Supabase SQL editor (see the operations runbook).">
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <Flag label="Beadle applications" on={launch.applications_open} onText="Open" offText="Closed" />
        <Flag label="Workspace hold" on={launch.app_hold} onText="On (only you can enter)" offText="Off" />
        <Flag label="New beadle access" on={launch.manager_access_open} onText="Open" offText="Paused" />
        <Flag label="Applicant emails" on={launch.applicant_emails_enabled} onText="On" offText="Off (reply manually)" />
        {typeof launch.activation_open === "boolean" ? (
          <Flag label="Self-service activation" on={launch.activation_open} onText="Open" offText="Closed" />
        ) : null}
        {typeof launch.creation_open === "boolean" ? (
          <Flag label="Class creation" on={launch.creation_open} onText="Open" offText="Closed" />
        ) : null}
        {typeof launch.requests_open === "boolean" ? (
          <Flag label="Class slot requests" on={launch.requests_open} onText="Open" offText="Closed" />
        ) : null}
        {typeof launch.active_class_ceiling === "number" ? (
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle px-3 py-2">
            <dt className="text-muted-foreground">Platform class limit</dt>
            <dd className="font-medium tabular-nums">
              {summary
                ? `${summary.active_classes} of ${launch.active_class_ceiling}`
                : `${launch.active_class_ceiling} max`}
            </dd>
          </div>
        ) : null}
      </dl>
      {launch.last_change ? (
        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
          Last change: {SETTING_LABELS[launch.last_change.setting] ?? launch.last_change.setting} →{" "}
          {formatLastChangeValue(launch.last_change.value)} on {fmt(launch.last_change.at)}
          {launch.last_change.note ? ` (${launch.last_change.note})` : ""}
        </p>
      ) : null}
    </Panel>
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
