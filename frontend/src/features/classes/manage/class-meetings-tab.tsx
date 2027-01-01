import { Link } from "@tanstack/react-router";
import { CalendarPlus, ChevronRight, FileText } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatMeetingDate,
  formatMeetingTime,
} from "@/features/attendance/mark-display";
import type { Meeting } from "@/features/attendance/model";
import { modalityAllowsLate, modalityLabels } from "@/features/classes/model";
import { cn } from "@/lib/utils";
import { meetingCounts } from "./class-view-rules";
import type { ManagerClassData } from "./use-manager-class-data";

const sessionDotClass: Record<Meeting["state"], string> = {
  draft: "bg-primary",
  published: "bg-present",
  cancelled: "bg-absent",
};

const sessionStateLabels: Record<Meeting["state"], string> = {
  draft: "Draft",
  published: "Published",
  cancelled: "Cancelled",
};

function MeetingListItem({
  classId,
  session,
  counts,
}: {
  classId: string;
  session: Meeting;
  counts: ReturnType<typeof meetingCounts>;
}) {
  const showLate = modalityAllowsLate(session.modality);
  return (
    <li className="min-w-0">
      <Link
        to="/classes/$classId/meetings/$sessionId"
        params={{ classId, sessionId: session.id }}
        className="flex min-h-16 min-w-0 items-center justify-between gap-2.5 rounded-[var(--radius-outer)] bg-surface-raised px-3.5 py-3 shadow-raised transition-[background-color,box-shadow] duration-150 can-hover:hover:bg-surface-overlay focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5 sm:py-3.5"
      >
        <div className="grid min-w-0 gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span
              aria-hidden="true"
              className={cn(
                "size-2 shrink-0 rounded-full",
                sessionDotClass[session.state],
              )}
            />
            <span className="min-w-0 text-sm font-semibold text-foreground tabular-nums [overflow-wrap:anywhere] sm:text-base">
              {formatMeetingDate(session.local_date)}
            </span>
            {session.modality && (
              <Badge variant="secondary" className="font-medium">
                {modalityLabels[session.modality]}
              </Badge>
            )}
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
            <span>{formatMeetingTime(session.scheduled_time)}</span>
            <span aria-hidden="true">·</span>
            <span>{sessionStateLabels[session.state]}</span>
            {counts && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-present">P {counts.P}</span>
                <span className="font-medium text-absent">A {counts.A}</span>
                {showLate && (
                  <span className="font-medium text-late">L {counts.L}</span>
                )}
              </>
            )}
          </div>
        </div>

        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  );
}

export function ClassMeetingsTab({
  classId,
  attendanceQuery,
  sortedSessions,
  publishedMeetingCount,
  archived,
  onOpenReport,
  onTakeAttendance,
}: {
  classId: string;
  attendanceQuery: ManagerClassData["attendanceQuery"];
  sortedSessions: Meeting[];
  publishedMeetingCount: number;
  archived: boolean;
  onOpenReport: () => void;
  onTakeAttendance: () => void;
}) {
  return (
    <>
      {publishedMeetingCount > 0 && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            {publishedMeetingCount} published{" "}
            {publishedMeetingCount === 1 ? "meeting" : "meetings"}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenReport}
          >
            <FileText aria-hidden="true" className="size-4" />
            <span>Create report</span>
          </Button>
        </div>
      )}
      {attendanceQuery.isPending && !attendanceQuery.data ? (
        <Card>
          <CardContent className="grid gap-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </CardContent>
        </Card>
      ) : attendanceQuery.isError && !attendanceQuery.data ? (
        <Alert variant="destructive" role="alert" className="grid gap-3">
          <AlertDescription>
            Meetings could not be loaded. Check your connection and retry.
          </AlertDescription>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void attendanceQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        </Alert>
      ) : sortedSessions.length === 0 ? (
        <section className="beadle-card flex min-w-0 flex-wrap items-start justify-between gap-3 py-6">
          <div className="grid min-w-0 flex-1 gap-2">
            <h2 className="text-base font-semibold tracking-tight">
              No meetings yet
            </h2>
            <p className="text-sm text-muted-foreground">
              Start a meeting to record attendance for today or a previous class
              day.
            </p>
            {!archived && (
              <div>
                <Button
                  type="button"
                  className="mt-1"
                  onClick={onTakeAttendance}
                >
                  <CalendarPlus aria-hidden="true" className="size-4" />
                  Take attendance
                </Button>
              </div>
            )}
          </div>
          <img
            src="/mascot/kiko-empty.png"
            alt=""
            width={60}
            height={60}
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
            className="size-[3.75rem] shrink-0 rounded-[var(--radius-inner)] object-contain select-none"
          />
        </section>
      ) : (
        <ul className="grid min-w-0 gap-2.5" aria-label="Class meetings">
          {sortedSessions.map((session) => (
            <MeetingListItem
              key={session.id}
              classId={classId}
              session={session}
              counts={
                attendanceQuery.data
                  ? meetingCounts(attendanceQuery.data, session)
                  : null
              }
            />
          ))}
        </ul>
      )}
    </>
  );
}
