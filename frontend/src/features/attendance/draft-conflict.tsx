import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MarkBadge } from "./mark-display";
import { localTime, type Meeting } from "./model";
import type { AttendanceDraft } from "./use-attendance-draft";

export function DraftConflict({
  attendance,
  meeting,
  onClose,
}: {
  attendance: AttendanceDraft;
  meeting: Meeting;
  onClose?: (() => void) | undefined;
}) {
  const {
    confirmed,
    marks,
    command,
    comparison,
    restore,
    reconcile,
    compare,
    refresh,
  } = attendance;
  const serverRosterIds = new Set(comparison?.roster.map((row) => row.id));
  return (
    <section
      aria-label="Resolve attendance conflict"
      className="grid gap-3.5 rounded-[var(--radius-outer)] border border-absent/30 bg-surface-raised p-4 shadow-raised sm:p-5"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-absent"
        />
        <p className="text-sm leading-relaxed">
          Your draft is kept below for comparison. Review it against the
          latest server copy before discarding. Added members start Present in
          the reconciled private draft and must be checked.
        </p>
      </div>
      {comparison && (
        <div
          aria-label="Server draft comparison"
          className="grid gap-3 rounded-[var(--radius-inner)] border border-border bg-card p-3 sm:p-4"
        >
          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            Server draft revision {comparison.revision}, saved{" "}
            {localTime(comparison.saved_at)} (Manila time).{" "}
            {comparison.retired_at ? "Retired." : ""}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="py-2 pr-3">
                    Student
                  </th>
                  <th scope="col" className="px-2 py-2">
                    This page
                  </th>
                  <th scope="col" className="py-2 pl-2">
                    Server
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {comparison.roster.map((row) => {
                  const pageMark = marks[row.id];
                  const serverMark = comparison.marks[row.id];
                  return (
                    <tr key={row.id}>
                      <td className="py-2.5 pr-3 font-medium break-words">
                        <span aria-hidden="true">{row.name}</span>
                        <span className="sr-only">
                          {`${row.name}: this page ${pageMark ?? "Not in page roster"}, server ${serverMark ?? "Unknown"}`}
                        </span>
                      </td>
                      <td className="px-2 py-2.5" aria-hidden="true">
                        {pageMark ? (
                          <MarkBadge mark={pageMark} />
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Not in page roster
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2" aria-hidden="true">
                        <MarkBadge mark={serverMark ?? "Unknown"} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {confirmed.roster
            .filter((row) => !serverRosterIds.has(row.id))
            .map((row) => (
              <p key={row.id} className="min-w-0 text-sm font-medium text-absent [overflow-wrap:anywhere]">
                {row.name}: removed from server draft roster
              </p>
            ))}
        </div>
      )}
      {meeting.state !== "draft" ? (
        <div className="grid gap-2">
          {onClose && (
            <Button className="w-full sm:w-auto sm:justify-self-end" onClick={onClose}>
              Close retired draft and view committed meeting
            </Button>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              disabled={!command.online || command.busy}
              onClick={compare}
            >
              Compare latest server draft
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="w-full sm:w-auto"
              onClick={refresh}
            >
              Refresh meeting state
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2.5">
          <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
            <Button
              variant="outline"
              className="w-full sm:w-auto"
              disabled={!command.online || command.busy}
              onClick={compare}
            >
              Compare latest server draft
            </Button>
            <Button
              variant="outline"
              className="w-full sm:w-auto"
              disabled={command.busy || command.uncertain || !command.online}
              onClick={() => {
                if (
                  window.confirm(
                    "Discard this page's unsaved edits and restore the latest server draft?",
                  )
                )
                  restore();
              }}
            >
              Restore latest server draft
            </Button>
            <Button
              className="w-full sm:w-auto"
              disabled={command.busy || command.uncertain || !command.online}
              onClick={() => {
                if (
                  window.confirm(
                    "Discard unsaved edits, reconcile the latest server draft with current eligibility, then recheck every member?",
                  )
                )
                  reconcile();
              }}
            >
              Reconcile changed roster
            </Button>
          </div>
          <div className="flex justify-end border-t border-border-subtle pt-2">
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 text-xs text-muted-foreground sm:h-8 sm:min-h-0"
              onClick={refresh}
            >
              Refresh meeting state
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
