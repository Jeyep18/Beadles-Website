import { AnimatePresence } from "motion/react";
import { useContext, useId, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
  FileText,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  modalityAllowsLate,
  modalityLabels,
} from "@/features/classes/model";
import { classRole, useClassesData } from "@/features/classes/queries";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/lib/page-title";
import { AttendanceEditor } from "./editor";
import { AttendanceContext, type AttendanceGateway } from "./gateway";
import {
  AttendanceTotals,
  MarkBadge,
  formatMeetingDate,
  formatMeetingTime,
} from "./mark-display";
import {
  markLabels,
  totals,
  type AttendanceData,
  type Draft,
  type Mark,
  type Meeting,
} from "./model";
import { allowAttendanceNavigation } from "./navigation";
import { useAttendanceQuery } from "./queries";
import { AttendanceReportDialog } from "./report-dialog";
import type { ClassRecord, SchedulePattern } from "@/features/classes/gateway";
import { patternsFor } from "@/features/classes/queries";
import { useAttendanceCommand } from "./use-command";

const sessionStateLabels: Record<Meeting["state"], string> = {
  draft: "Draft",
  published: "Published",
  cancelled: "Cancelled",
};

const markIcons: Record<Mark, typeof Check> = {
  P: Check,
  A: X,
  L: Clock,
};

export function MeetingPage({
  userId,
  classId,
  sessionId,
}: {
  userId: string;
  classId: string;
  sessionId: string;
}) {
  const gateway = useContext(AttendanceContext);
  const classesQuery = useClassesData(userId);
  const attendanceQuery = useAttendanceQuery(userId, classId);
  const titleClass = classesQuery.data?.classes.find((row) => row.id === classId)?.title;
  const titleDate = attendanceQuery.data?.sessions.find((row) => row.id === sessionId)?.local_date;
  usePageTitle(titleClass ? `${titleDate ? `${titleDate} meeting · ` : ""}${titleClass}` : null);

  if (!gateway) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Attendance service unavailable</h1>
          </CardTitle>
          <CardDescription>
            Check your configuration and reload the page.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const loading =
    (classesQuery.isPending && !classesQuery.data) ||
    (attendanceQuery.isPending && !attendanceQuery.data);

  if (loading) {
    return (
      <section className="grid gap-4" aria-label="Loading meeting">
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </CardHeader>
        </Card>
        <Card>
          <CardContent className="grid gap-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
      </section>
    );
  }

  if (
    (classesQuery.isError && !classesQuery.data) ||
    (attendanceQuery.isError && !attendanceQuery.data)
  ) {
    return (
      <Alert variant="destructive" role="alert" className="grid gap-3 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">
              Meeting unavailable
            </h1>
            <AlertDescription>
              Check your connection and retry loading this meeting.
            </AlertDescription>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              void classesQuery.refetch();
              void attendanceQuery.refetch();
            }}
          >
            Retry
          </Button>
          <Button variant="outline" asChild>
            <Link
              to="/classes/$classId"
              params={{ classId }}
              search={{ view: "meetings" }}
            >
              Back to meetings
            </Link>
          </Button>
        </div>
      </Alert>
    );
  }

  const classesData = classesQuery.data;
  const attendance = attendanceQuery.data;
  const cls = classesData?.classes.find((row) => row.id === classId);
  const session = attendance?.sessions.find((row) => row.id === sessionId);

  if (!classesData || !cls || !attendance || !session) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            <h1>Meeting not found</h1>
          </CardTitle>
          <CardDescription>
            This meeting does not exist or you do not have access to it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link
              to="/classes/$classId"
              params={{ classId }}
              search={{ view: "meetings" }}
            >
              Back to meetings
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (classRole(cls, userId, classesData) !== "manager") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            <h1>Manager view only</h1>
          </CardTitle>
          <CardDescription>
            View your published attendance history from the class page.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link to="/classes/$classId" params={{ classId }}>
              Back to class
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const draft = attendance.drafts.find((row) => row.session_id === session.id);

  return (
    <TooltipProvider delayDuration={500} skipDelayDuration={300}>
      <MeetingContent
        gateway={gateway}
        userId={userId}
        classId={classId}
        cls={cls}
        patterns={patternsFor(classesData, cls.id)}
        classTitle={cls.title}
        archived={Boolean(cls.archived_at)}
        attendance={attendance}
        session={session}
        draft={draft ?? null}
      />
    </TooltipProvider>
  );
}

function MeetingContent({
  gateway,
  userId,
  classId,
  cls,
  patterns,
  classTitle,
  archived,
  attendance,
  session,
  draft,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  cls: ClassRecord;
  patterns: readonly SchedulePattern[];
  classTitle: string;
  archived: boolean;
  attendance: AttendanceData;
  session: Meeting;
  draft: Draft | null;
}) {
  // Keep an opened draft mounted if another device publishes or cancels it,
  // preserving local marks for conflict comparison until dismissed.
  const [openedDraft, setOpenedDraft] = useState<Draft | null>(() =>
    session.state === "draft" ? draft : null,
  );
  const [publishedLocally, setPublishedLocally] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const showDraftEditor =
    !archived &&
    Boolean(openedDraft) &&
    !(publishedLocally && session.state === "published");

  return (
    <section
      className="flex min-w-0 flex-col gap-4 sm:gap-5"
      aria-label={`${classTitle} meeting`}
    >
      <div className="flex min-w-0 items-center">
        <Link
          to="/classes/$classId"
          params={{ classId }}
          search={{ view: "meetings" }}
          aria-label="Back to meetings"
          className="inline-flex min-h-11 -ml-2 max-w-full items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
          <span className="truncate">{classTitle}</span>
        </Link>
      </div>

      <header className="beadle-card grid gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="grid min-w-0 gap-1.5">
            <h1 className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
              {formatMeetingDate(session.local_date)}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular-nums sm:text-sm">
              <span>
                {formatMeetingTime(session.scheduled_time)} ·{" "}
                {session.duration_minutes} min
              </span>
              {session.modality && (
                <Badge variant="secondary" className="font-medium">
                  {modalityLabels[session.modality]}
                </Badge>
              )}
              <Badge
                variant={
                  session.state === "cancelled"
                    ? "destructive"
                    : session.state === "published"
                      ? "default"
                      : "brand"
                }
              >
                {sessionStateLabels[session.state]}
              </Badge>
            </div>
          </div>

          {!archived && session.state !== "cancelled" && (
            <div className="flex justify-end sm:shrink-0">
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11 px-3 text-xs font-medium text-absent/90 can-hover:hover:bg-absent-surface can-hover:hover:text-absent"
                onClick={() => setCancelOpen(true)}
              >
                <Ban aria-hidden="true" className="size-3.5" />
                Cancel meeting
              </Button>
            </div>
          )}
        </div>
      </header>

      {showDraftEditor && openedDraft && (
        <AttendanceEditor
          gateway={gateway}
          userId={userId}
          meeting={session}
          draft={draft ?? openedDraft}
          rosterRevision={attendance.rosterRevision}
          onPublished={() => setPublishedLocally(true)}
          onClose={() => {
            if (allowAttendanceNavigation()) setOpenedDraft(null);
          }}
        />
      )}

      {session.state === "draft" && !showDraftEditor && (
        <Alert variant="warning" role="status">
          <AlertDescription>
            {archived
              ? "This class is archived. Draft meetings can no longer be edited."
              : "No active draft was found for this meeting. Refresh to check the latest state."}
          </AlertDescription>
        </Alert>
      )}

      {session.state === "published" && !showDraftEditor && (
        <PublishedMeetingSection
          gateway={gateway}
          userId={userId}
          classId={classId}
          attendance={attendance}
          session={session}
          archived={archived}
          onCreateReport={() => setReportOpen(true)}
        />
      )}

      {session.state === "cancelled" && !showDraftEditor && (
        <Card className="border border-absent/25">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-absent">
              <Ban aria-hidden="true" className="size-4 shrink-0" />
              Meeting cancelled
            </CardTitle>
            <CardDescription>
              Attendance from a cancelled meeting is excluded from student
              totals.
            </CardDescription>
          </CardHeader>
          {session.cancellation_reason && (
            <CardContent>
              <div className="rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 px-3.5 py-3 text-sm text-foreground [overflow-wrap:anywhere]">
                <span className="block text-xs font-medium text-muted-foreground">
                  Reason
                </span>
                <p className="mt-1">{session.cancellation_reason}</p>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      <AnimatePresence>
        {reportOpen && (
          <AttendanceReportDialog
            key="report"
            open={reportOpen}
            onOpenChange={setReportOpen}
            userId={userId}
            cls={cls}
            patterns={patterns}
            attendance={attendance}
            singleSessionId={session.id}
          />
        )}
        {cancelOpen && (
          <CancelMeetingDialog
            key={`cancel-${session.id}-${session.revision}`}
            gateway={gateway}
            userId={userId}
            classId={classId}
            session={session}
            open={cancelOpen}
            onOpenChange={setCancelOpen}
            onCancelled={() => setOpenedDraft(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function PublishedMeetingSection({
  gateway,
  userId,
  classId,
  attendance,
  session,
  archived,
  onCreateReport,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  attendance: AttendanceData;
  session: Meeting;
  archived: boolean;
  onCreateReport: () => void;
}) {
  const [search, setSearch] = useState("");
  const [correcting, setCorrecting] = useState<{
    enrollment_id: string;
    roster_name: string;
    currentMark: Mark | "Unknown";
  } | null>(null);
  const [excusing, setExcusing] = useState<{
    enrollment_id: string;
    roster_name: string;
    excused: boolean;
  } | null>(null);

  const allowLate = modalityAllowsLate(session.modality);

  const recordDetailsByEnrollment = useMemo(() => {
    const map = new Map<string, { mark: Mark; excused: boolean }>();
    for (const record of attendance.records) {
      if (record.session_id === session.id) {
        map.set(record.enrollment_id, {
          mark: record.mark,
          excused: Boolean(record.mark === "A" && record.excused),
        });
      }
    }
    return map;
  }, [attendance.records, session.id]);

  const recordsByEnrollment = useMemo(() => {
    const map = new Map<string, Mark>();
    for (const [id, detail] of recordDetailsByEnrollment.entries()) {
      map.set(id, detail.mark);
    }
    return map;
  }, [recordDetailsByEnrollment]);

  const snapshots = useMemo(
    () =>
      attendance.snapshots
        .filter((row) => row.session_id === session.id)
        .sort((a, b) =>
          a.roster_name.localeCompare(b.roster_name, "en", {
            sensitivity: "base",
          }),
        ),
    [attendance.snapshots, session.id],
  );

  const counts = useMemo(
    () => totals(Object.fromEntries(recordsByEnrollment.entries())),
    [recordsByEnrollment],
  );

  const filteredSnapshots = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    if (!needle) return snapshots;
    return snapshots.filter((row) =>
      row.roster_name.toLocaleLowerCase().includes(needle),
    );
  }, [snapshots, search]);

  const corrections = useMemo(
    () => attendance.corrections.filter((row) => row.session_id === session.id),
    [attendance.corrections, session.id],
  );

  const nameByEnrollment = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of attendance.enrollments) {
      map.set(row.id, row.roster_name);
    }
    for (const row of snapshots) {
      map.set(row.enrollment_id, row.roster_name);
    }
    return map;
  }, [attendance.enrollments, snapshots]);

  return (
    <div className="grid min-w-0 gap-5">
      <section
        aria-label="Published attendance"
        className="beadle-card grid min-w-0 gap-4 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight">
              Published attendance
            </h2>
            <Badge variant="brand" className="shrink-0 tabular-nums">
              Revision {session.revision}
            </Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto shrink-0"
            onClick={onCreateReport}
          >
            <FileText aria-hidden="true" className="size-4" />
            Create report
          </Button>
        </div>

        {allowLate ? (
          <AttendanceTotals counts={counts} />
        ) : (
          <dl className="grid grid-cols-2 gap-2" aria-label="Attendance totals">
            {(["P", "A"] as const).map((mark) => (
              <div
                key={mark}
                data-mark={mark}
                className="grid min-w-0 content-start gap-1 rounded-[var(--radius-inner)] bg-[var(--mark-fill)] px-2.5 py-2 text-[var(--mark-ink)] sm:px-3 sm:py-2.5"
              >
                <dt className="text-xs font-semibold sm:text-xs">
                  {markLabels[mark]}
                </dt>
                <dd className="text-xl leading-tight font-bold tabular-nums sm:text-2xl">
                  {counts[mark]}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <p className="hidden text-xs font-medium text-muted-foreground tabular-nums md:block">
            {search.trim().length > 0
              ? `Showing ${filteredSnapshots.length} of ${snapshots.length} students`
              : `${snapshots.length} ${snapshots.length === 1 ? "student" : "students"} recorded`}
          </p>
          <div className="relative min-w-0 md:ml-auto md:w-72 lg:w-80">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Filter students"
              placeholder="Search students..."
              className="h-10 rounded-full pr-10 pl-10 text-base shadow-2xs [@media(pointer:fine)]:text-sm [&::-webkit-search-cancel-button]:hidden"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search.length > 0 && (
              <button
                type="button"
                aria-label="Clear student search"
                onClick={() => setSearch("")}
                className="absolute top-1/2 right-0.5 inline-flex size-9 min-h-0 -translate-y-1/2 cursor-pointer before:absolute before:-inset-1 before:content-[''] items-center justify-center rounded-full text-muted-foreground transition-colors can-hover:hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {snapshots.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This meeting has no published marks.
          </p>
        ) : filteredSnapshots.length === 0 ? (
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
            No students match &quot;{search}&quot;.
          </p>
        ) : (
          <div className="-mx-4 border-t border-border-subtle sm:-mx-6">
            <div
              aria-hidden="true"
              className={cn(
                "hidden border-b border-border-subtle bg-secondary/25 px-6 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase md:grid md:items-center md:gap-3",
                archived
                  ? "md:grid-cols-[minmax(0,1fr)_7.5rem_6.5rem]"
                  : "md:grid-cols-[minmax(0,1fr)_7.5rem_12.5rem_2.5rem]",
              )}
            >
              <span>Student</span>
              <span>Status</span>
              <span>Excuse</span>
              {!archived && <span className="text-right">Edit</span>}
            </div>

            <ul
              aria-label="Published student marks"
              className="divide-y divide-border-subtle"
            >
              {filteredSnapshots.map((row) => {
                const detail = recordDetailsByEnrollment.get(row.enrollment_id);
                const mark = detail?.mark ?? "Unknown";
                const isExcused = Boolean(detail?.excused);
                return (
                  <li
                    key={row.enrollment_id}
                    className={cn(
                      "flex min-w-0 flex-wrap items-center justify-between gap-x-2.5 gap-y-2 px-4 py-2.5 transition-colors can-hover:hover:bg-secondary/45 sm:px-6 sm:py-3 md:grid md:items-center md:gap-3",
                      archived
                        ? "md:grid-cols-[minmax(0,1fr)_7.5rem_6.5rem]"
                        : "md:grid-cols-[minmax(0,1fr)_7.5rem_12.5rem_2.5rem]",
                    )}
                  >
                    <span className="min-w-0 basis-[calc(100%-3.5rem)] grow text-sm leading-snug font-medium break-words text-foreground md:basis-auto md:grow-0">
                      {row.roster_name}
                    </span>

                    {/* Phones: name and pencil share the first line; marks and excuse wrap below. */}
                    <div className="flex shrink-0 items-center max-md:order-3 md:justify-start">
                      <MarkBadge mark={mark} />
                    </div>

                    {(isExcused || (!archived && mark === "A")) ? (
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5 max-md:order-3 md:min-w-0 md:flex-nowrap md:gap-2">
                        {isExcused && (
                          <Badge variant="brand" className="shrink-0 text-xs">
                            Excused
                          </Badge>
                        )}
                        {!archived && mark === "A" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-11 px-3 text-xs md:h-9 md:min-h-0"
                            onClick={() =>
                              setExcusing({
                                enrollment_id: row.enrollment_id,
                                roster_name: row.roster_name,
                                excused: isExcused,
                              })
                            }
                          >
                            {isExcused ? "Edit excuse" : "Mark excused"}
                          </Button>
                        )}
                      </div>
                    ) : (
                      <div aria-hidden="true" className="hidden md:block" />
                    )}

                    {!archived && (
                      <div className="ml-auto flex shrink-0 justify-end max-md:order-2 md:ml-0">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-11 shrink-0 md:size-10 md:min-h-0"
                              aria-label={`Correct attendance for ${row.roster_name}`}
                              onClick={() =>
                                setCorrecting({
                                  enrollment_id: row.enrollment_id,
                                  roster_name: row.roster_name,
                                  currentMark: mark,
                                })
                              }
                            >
                              <Pencil
                                aria-hidden="true"
                                className="size-4 text-muted-foreground"
                              />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent sideOffset={6}>
                            Correct mark
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <section
        aria-label="Correction history"
        className="beadle-card grid gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">
            Correction history
          </h2>
          {corrections.length > 0 && (
            <Badge variant="secondary" className="tabular-nums">
              {corrections.length}
            </Badge>
          )}
        </div>

        {corrections.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No corrections yet.
          </p>
        ) : (
          <ol
            className={cn(
              "grid gap-2.5",
              corrections.length > 1 && "md:grid-cols-2",
            )}
          >
            {corrections.map((row) => {
              const studentName =
                nameByEnrollment.get(row.enrollment_id) ?? "Student";
              return (
                <li
                  key={row.id}
                  className="grid gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-card p-3.5 text-sm"
                >
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-semibold text-foreground">
                      {studentName}
                    </span>
                    <Badge
                      variant="secondary"
                      className="shrink-0 text-xs tabular-nums"
                    >
                      Rev {row.revision}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <MarkBadge mark={row.before_mark} />
                    <span
                      aria-hidden="true"
                      className="text-xs text-muted-foreground"
                    >
                      →
                    </span>
                    <MarkBadge mark={row.after_mark} />
                  </div>

                  <p className="rounded-[calc(var(--radius-inner)-3px)] bg-secondary/45 px-2.5 py-2 text-xs leading-relaxed text-foreground/90 [overflow-wrap:anywhere] sm:text-sm">
                    {row.reason}
                  </p>

                  <p className="text-xs text-muted-foreground tabular-nums">
                    {new Date(row.changed_at).toLocaleString("en-PH", {
                      timeZone: "Asia/Manila",
                    })}{" "}
                    (Manila time)
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <AnimatePresence>
        {correcting && (
          <CorrectionDialog
            key={`${correcting.enrollment_id}-${session.revision}`}
            gateway={gateway}
            userId={userId}
            classId={classId}
            session={session}
            student={correcting}
            allowLate={allowLate}
            open={Boolean(correcting)}
            onOpenChange={(open) => {
              if (!open) setCorrecting(null);
            }}
          />
        )}

        {excusing && (
          <ExcuseAbsenceDialog
            key={`excuse-${excusing.enrollment_id}-${session.revision}`}
            gateway={gateway}
            userId={userId}
            classId={classId}
            session={session}
            student={excusing}
            open={Boolean(excusing)}
            onOpenChange={(open) => {
              if (!open) setExcusing(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function ExcuseAbsenceDialog({
  gateway,
  userId,
  classId,
  session,
  student,
  open,
  onOpenChange,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  session: Meeting;
  student: {
    enrollment_id: string;
    roster_name: string;
    excused: boolean;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const cache = useQueryClient();
  const cmd = useAttendanceCommand(gateway);

  function handleExcuseChange(excused: boolean) {
    if (cmd.uncertain) return;
    void submitExcuse({
      class_id: classId,
      session_id: session.id,
      revision: session.revision,
      enrollment_id: student.enrollment_id,
      excused,
    });
  }

  async function submitExcuse(input: Record<string, unknown>) {
    const result = await cmd.run("excuse_absence", input);
    if (result) {
      void cache.invalidateQueries({
        queryKey: ["attendance", userId, classId],
      });
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !cmd.busy && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {student.excused
              ? "Manage excused absence"
              : "Mark absence as excused"}
          </DialogTitle>
          <DialogDescription>
            {student.roster_name} remains counted as Absent in attendance
            totals, with an Excused status tag once you verify their excuse.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 p-3.5 text-sm leading-relaxed text-muted-foreground">
            Keep excuse explanations and supporting documents in your existing
            private conversation with the student and instructor. Beadles++
            stores only the Excused status on the Absent mark.
          </div>

          {!cmd.online && (
            <Alert variant="warning" role="status">
              <AlertDescription>
                Offline. Reconnect before updating the excused status.
              </AlertDescription>
            </Alert>
          )}

          {cmd.error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{cmd.error.message}</AlertDescription>
            </Alert>
          )}

          {cmd.uncertain && (
            <Button
              type="button"
              variant="outline"
              disabled={!cmd.online || cmd.busy}
              onClick={() => {
                const attempt = cmd.pending.current;
                if (attempt) void submitExcuse(attempt.input);
              }}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Retry same operation
            </Button>
          )}

          <DialogFooter className="flex-row flex-wrap items-center justify-between gap-2 sm:justify-between">
            {student.excused ? (
              <Button
                type="button"
                variant="outline"
                disabled={cmd.busy || cmd.uncertain || !cmd.online}
                onClick={() => handleExcuseChange(false)}
                className="border-absent/30 text-absent can-hover:hover:bg-absent-surface"
              >
                Remove excused tag
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={cmd.busy}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              {!student.excused && (
                <Button
                  type="button"
                  disabled={cmd.busy || cmd.uncertain || !cmd.online}
                  onClick={() => handleExcuseChange(true)}
                >
                  {cmd.busy ? "Saving..." : "Save excused"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CorrectionDialog({
  gateway,
  userId,
  classId,
  session,
  student,
  allowLate,
  open,
  onOpenChange,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  session: Meeting;
  student: {
    enrollment_id: string;
    roster_name: string;
    currentMark: Mark | "Unknown";
  };
  allowLate: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const cache = useQueryClient();
  const cmd = useAttendanceCommand(gateway);
  const fieldId = useId();
  const availableMarks: readonly Mark[] = allowLate
    ? ["P", "A", "L"]
    : ["P", "A"];

  const defaultNextMark: Mark =
    student.currentMark === "P"
      ? "A"
      : student.currentMark === "A"
        ? "P"
        : "P";
  const [mark, setMark] = useState<Mark>(defaultNextMark);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const isSameMark =
    student.currentMark !== "Unknown" && mark === student.currentMark;

  async function submitCorrection(input: Record<string, unknown>) {
    const result = await cmd.run("correct", input);
    if (result) {
      await cache.invalidateQueries({
        queryKey: ["attendance", userId, classId],
      });
      onOpenChange(false);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!confirmed || !reason.trim() || isSameMark) return;
    void submitCorrection({
      class_id: classId,
      session_id: session.id,
      revision: session.revision,
      enrollment_id: student.enrollment_id,
      mark,
      reason: reason.trim(),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Correct attendance</DialogTitle>
          <DialogDescription>
            Audited change for{" "}
            <strong className="font-medium text-foreground">
              {student.roster_name}
            </strong>
            . Before and after marks, server time, and reason stay with the
            class record until the class&apos;s scheduled post-semester
            deletion.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 px-3.5 py-2.5 text-sm">
            <span className="text-muted-foreground">Current mark</span>
            <MarkBadge mark={student.currentMark} />
          </div>

          <fieldset
            disabled={cmd.busy || cmd.uncertain}
            className="grid gap-4"
          >
            <div className="grid gap-1.5">
              <span
                id={`${fieldId}-mark-label`}
                className="text-sm font-medium text-foreground"
              >
                Corrected mark
              </span>
              <div
                role="radiogroup"
                aria-labelledby={`${fieldId}-mark-label`}
                className={cn(
                  "grid gap-1.5",
                  allowLate ? "grid-cols-3" : "grid-cols-2",
                )}
              >
                {availableMarks.map((option) => {
                  const Icon = markIcons[option];
                  const isCurrent = student.currentMark === option;
                  const checked = mark === option && !isCurrent;
                  // Radio group pattern: one tab stop; arrows move between the marks that can be chosen.
                  const choices = availableMarks.filter((m) => m !== student.currentMark);
                  const tabStop = choices.includes(mark) ? mark : choices[0];
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      disabled={isCurrent}
                      tabIndex={option === tabStop ? 0 : -1}
                      data-mark={option}
                      onClick={() => {
                        if (!isCurrent) setMark(option);
                      }}
                      onKeyDown={(event) => {
                        const step =
                          event.key === "ArrowRight" || event.key === "ArrowDown"
                            ? 1
                            : event.key === "ArrowLeft" || event.key === "ArrowUp"
                              ? -1
                              : 0;
                        if (!step || choices.length === 0) return;
                        event.preventDefault();
                        const at = choices.indexOf(option);
                        const next = choices[(at + step + choices.length) % choices.length]!;
                        setMark(next);
                        event.currentTarget.parentElement
                          ?.querySelector<HTMLElement>(`[data-mark="${next}"]`)
                          ?.focus();
                      }}
                      className={cn(
                        "flex min-h-11 items-center justify-center gap-1.5 rounded-full border px-2.5 py-1.5 text-sm font-medium transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        isCurrent
                          ? "cursor-not-allowed border-border-subtle bg-secondary/45 text-muted-foreground/50 line-through"
                          : checked
                            ? "cursor-pointer border-[var(--mark-ink)] bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
                            : "cursor-pointer border-border bg-card text-foreground can-hover:hover:bg-secondary",
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        className="size-3.5 shrink-0 stroke-[2.5]"
                      />
                      {markLabels[option]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={`${fieldId}-reason`}>Reason</Label>
              <Textarea
                id={`${fieldId}-reason`}
                rows={3}
                maxLength={500}
                required
                placeholder="Explain why this published mark is being corrected…"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Keep reasons brief and factual. Do not include medical details
                or private documents.
              </p>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-inner)] border border-border-subtle bg-card px-3 py-2 text-sm font-medium select-none">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                required
              />
              I reviewed this published correction.
            </label>
          </fieldset>

          {!cmd.online && (
            <Alert variant="warning" role="status">
              Offline. Connect before saving a correction.
            </Alert>
          )}
          {cmd.error && (
            <Alert variant="destructive" role="alert">
              {cmd.error.message}
            </Alert>
          )}
          {cmd.uncertain && (
            <Button
              variant="outline"
              disabled={!cmd.online || cmd.busy}
              onClick={() => {
                if (cmd.pending.current) {
                  void submitCorrection(cmd.pending.current.input);
                }
              }}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Retry same operation
            </Button>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={cmd.busy}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                !cmd.online ||
                cmd.busy ||
                cmd.uncertain ||
                !confirmed ||
                !reason.trim() ||
                isSameMark
              }
            >
              {cmd.busy ? "Saving…" : "Save correction"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CancelMeetingDialog({
  gateway,
  userId,
  classId,
  session,
  open,
  onOpenChange,
  onCancelled,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  session: Meeting;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCancelled: () => void;
}) {
  const cache = useQueryClient();
  const cmd = useAttendanceCommand(gateway);
  const fieldId = useId();
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  async function submitCancel(input: Record<string, unknown>) {
    const result = await cmd.run("cancel", input);
    if (result) {
      await cache.invalidateQueries({
        queryKey: ["attendance", userId, classId],
      });
      onCancelled();
      onOpenChange(false);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!confirmed || !reason.trim()) return;
    void submitCancel({
      class_id: classId,
      session_id: session.id,
      revision: session.revision,
      reason: reason.trim(),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel this meeting?</DialogTitle>
          <DialogDescription>
            Cancelled meetings are excluded from student attendance totals.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-4" onSubmit={handleSubmit}>
          <fieldset
            disabled={cmd.busy || cmd.uncertain}
            className="grid gap-4"
          >
            <div className="grid gap-1.5">
              <Label htmlFor={`${fieldId}-cancel-reason`}>
                Cancellation reason
              </Label>
              <Textarea
                id={`${fieldId}-cancel-reason`}
                rows={3}
                maxLength={500}
                required
                placeholder="e.g. Class suspended due to weather…"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-inner)] border border-absent/25 bg-absent-surface/50 px-3 py-2 text-sm font-medium select-none">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                required
              />
              Cancel this meeting and exclude its marks from totals.
            </label>
          </fieldset>

          {!cmd.online && (
            <Alert variant="warning" role="status">
              Offline. Connect before cancelling this meeting.
            </Alert>
          )}
          {cmd.error && (
            <Alert variant="destructive" role="alert">
              {cmd.error.message}
            </Alert>
          )}
          {cmd.uncertain && (
            <Button
              variant="outline"
              disabled={!cmd.online || cmd.busy}
              onClick={() => {
                if (cmd.pending.current) {
                  void submitCancel(cmd.pending.current.input);
                }
              }}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Retry same operation
            </Button>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={cmd.busy}
              onClick={() => onOpenChange(false)}
            >
              Keep meeting
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={
                !cmd.online ||
                cmd.busy ||
                cmd.uncertain ||
                !confirmed ||
                !reason.trim()
              }
            >
              {cmd.busy ? "Cancelling…" : "Confirm cancellation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
