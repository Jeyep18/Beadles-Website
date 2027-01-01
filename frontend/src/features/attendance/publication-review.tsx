import { RefreshCw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AttendanceTotals } from "./mark-display";
import { markLabels as labels, totals } from "./model";
import type { AttendanceDraft } from "./use-attendance-draft";

export function PublicationReview({
  attendance,
  allowLate,
}: {
  attendance: AttendanceDraft;
  allowLate: boolean;
}) {
  const {
    marks,
    command,
    rejected,
    review,
    checked,
    canPublish,
    setChecked,
    openReview,
    closeReview,
    publish,
    retry,
  } = attendance;
  const counts = totals(marks);
  return (
    <Sheet
      open={review}
      onOpenChange={(open) => {
        if (command.busy) return;
        if (open) openReview();
        else closeReview();
      }}
    >
      <SheetContent
        side="responsive-dialog"
        aria-label="Review publication"
        className="attendance-review gap-4"
      >
        <SheetHeader className="gap-1.5 text-left">
          <Badge variant="brand">Final review</Badge>
          <SheetTitle>Review before publishing</SheetTitle>
          <SheetDescription>
            Confirm every mark across the eligible class list before
            committing this meeting.
          </SheetDescription>
        </SheetHeader>

        {allowLate ? (
          <AttendanceTotals counts={counts} />
        ) : (
          <dl
            className="grid grid-cols-2 gap-2"
            aria-label="Attendance totals"
          >
            {(["P", "A"] as const).map((mark) => (
              <div
                key={mark}
                data-mark={mark}
                className="grid min-w-0 content-start gap-1 rounded-[var(--radius-inner)] bg-[var(--mark-fill)] px-3 py-2.5 text-[var(--mark-ink)]"
              >
                <dt className="text-xs font-semibold">{labels[mark]}</dt>
                <dd className="text-2xl leading-tight font-bold tabular-nums">
                  {counts[mark]}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-inner)] border border-border bg-card px-3.5 py-3 text-xs leading-snug font-medium select-none sm:text-sm has-[:checked]:border-primary has-[:checked]:bg-brand-tint/45">
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-primary sm:size-5"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <span>
            I checked every eligible roster member against observed
            attendance.
          </span>
        </label>

        {command.uncertain && (
          <Alert role="alert" variant="destructive" className="grid gap-2">
            <AlertDescription className="text-xs leading-relaxed">
              {command.error?.message ??
                "Connection error. Publication is unconfirmed."}
            </AlertDescription>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto sm:justify-self-start"
              disabled={!command.online || command.busy}
              onClick={retry}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Retry connection / same operation
            </Button>
          </Alert>
        )}

        {command.error && !command.uncertain && (
          <Alert role="alert" variant="destructive" className="grid gap-2">
            <AlertDescription className="text-xs leading-relaxed [overflow-wrap:anywhere]">
              {command.error.message}
            </AlertDescription>
            {rejected && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto sm:justify-self-start"
                disabled={!canPublish}
                onClick={publish}
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                Try publishing again
              </Button>
            )}
          </Alert>
        )}

        <SheetFooter className="gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            disabled={command.busy}
            onClick={closeReview}
          >
            Keep editing
          </Button>
          <Button
            type="button"
            className="w-full sm:w-auto"
            disabled={!canPublish || rejected}
            onClick={publish}
          >
            {command.busy ? "Publishing..." : "Publish attendance"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
