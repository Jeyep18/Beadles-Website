import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { modalityAllowsLate } from "@/features/classes/model";
import { DraftConflict } from "./draft-conflict";
import { EditorAlerts } from "./editor-alerts";
import { EditorToolbar } from "./editor-toolbar";
import { PublicationReview } from "./publication-review";
import { RosterMarks } from "./roster-marks";
import { useAttendanceDraft, type AttendanceDraftOptions } from "./use-attendance-draft";

export function AttendanceEditor({
  onClose,
  ...options
}: AttendanceDraftOptions & { onClose?: () => void }) {
  const attendance = useAttendanceDraft(options);
  const { command, gate, conflict, review, canEdit, openReview } = attendance;
  const allowLate = modalityAllowsLate(options.meeting.modality);

  return (
    <section
      className="flex min-w-0 flex-col gap-3.5"
      aria-label="Attendance editor"
    >
      <EditorToolbar attendance={attendance} allowLate={allowLate} />
      <EditorAlerts attendance={attendance} />
      {conflict && (
        <DraftConflict
          attendance={attendance}
          meeting={options.meeting}
          onClose={onClose}
        />
      )}
      <RosterMarks attendance={attendance} allowLate={allowLate} />

      <div className="grid gap-1.5 pt-1">
        <div className="flex items-start gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-surface-raised/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <p>
            {allowLate && "Mark Late for arrivals more than 15 minutes after the start. "}
            Reopening restores the last saved draft. Offline edits stay only in
            this tab and may disappear on closure.
          </p>
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <Button
          size="lg"
          className="h-12 w-full shadow-raised sm:h-11 sm:w-auto"
          disabled={!canEdit || review || gate !== "ready" || !command.online}
          onClick={openReview}
        >
          Review publication
        </Button>
      </div>

      <PublicationReview attendance={attendance} allowLate={allowLate} />
    </section>
  );
}
