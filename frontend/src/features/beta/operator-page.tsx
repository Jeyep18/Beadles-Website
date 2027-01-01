import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApplicationsPanel } from "./applications-panel";
import { LaunchSwitchesPanel } from "./launch-switches-panel";
import { ManagersPanel } from "./managers-panel";
import { DemoFeedbackPanel, EmailIssuesPanel, SignedInFeedbackPanel } from "./operator-inbox-panels";
import { fmt } from "./operator-rules";
import { SlotRequestsPanel } from "./slot-requests-panel";
import { useOperatorDesk } from "./use-operator-desk";

export function OperatorPage({ userId }: { userId: string }) {
  const desk = useOperatorDesk(userId);
  const { available, online, accessDenied, overview } = desk;
  const { sectionRef } = desk.focus;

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
  const { capacity_summary: summary, capacity_requests: requests, managers } = o;
  const slotControls = summary && requests && managers ? { summary, requests, managers } : null;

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

      <LaunchSwitchesPanel launch={o.launch} summary={summary} />
      {slotControls ? (
        <SlotRequestsPanel
          desk={desk}
          summary={slotControls.summary}
          requests={slotControls.requests}
          decisions={o.capacity_decisions ?? []}
        />
      ) : null}
      <ApplicationsPanel desk={desk} overview={o} />
      {slotControls ? (
        <ManagersPanel desk={desk} summary={slotControls.summary} managers={slotControls.managers} />
      ) : null}
      <EmailIssuesPanel counts={o.email_counts} issues={o.email_issues} />
      <SignedInFeedbackPanel feedback={o.beta_feedback} />
      <DemoFeedbackPanel feedback={o.demo_feedback} />
    </section>
  );
}
