import { useContext, useId, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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

  if (!gateway) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Attendance service unavailable</CardTitle>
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
          <CardTitle className="text-xl">Meeting not found</CardTitle>
          <CardDescription>
            This meeting doesn’t exist or you don’t have access to it.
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
          <CardTitle className="text-xl">Manager view only</CardTitle>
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
  classTitle,
  archived,
  attendance,
  session,
  draft,
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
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

  const showDraftEditor =
    !archived &&
    Boolean(openedDraft) &&
    !(publishedLocally && session.state === "published");

  return (
    <section
      className="flex min-w-0 flex-col gap-5"
      aria-label={`${classTitle} meeting`}
    >
      <header className="beadle-card grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-2 shrink-0"
                  asChild
                  aria-label="Back to meetings"
                >
                  <Link
                    to="/classes/$classId"
                    params={{ classId }}
                    search={{ view: "meetings" }}
                  >
                    <ArrowLeft aria-hidden="true" className="size-4" />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent sideOffset={6}>Back to meetings</TooltipContent>
            </Tooltip>

            <div className="grid min-w-0 gap-1">
              <p className="text-xs font-medium text-muted-foreground [overflow-wrap:anywhere]">
                {classTitle}
              </p>
              <h1 className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">
                {formatMeetingDate(session.local_date)}
              </h1>
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-sm text-muted-foreground tabular-nums">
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
          </div>

          {!archived && session.state !== "cancelled" && (
            <Button
              variant="outline"
              size="sm"
              className="text-absent border-absent/30 can-hover:hover:bg-absent-surface can-hover:hover:text-absent"
              onClick={() => setCancelOpen(true)}
            >
              <Ban aria-hidden="true" className="size-4" />
              Cancel meeting
            </Button>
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

      <CancelMeetingDialog
        key={`cancel-${session.id}-${session.revision}-${cancelOpen ? "open" : "closed"}`}
        gateway={gateway}
        userId={userId}
        classId={classId}
        session={session}
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        onCancelled={() => setOpenedDraft(null)}
      />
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
}: {
  gateway: AttendanceGateway;
  userId: string;
  classId: string;
  attendance: AttendanceData;
  session: Meeting;
  archived: boolean;
}) {
  const [search, setSearch] = useState("");
  const [correcting, setCorrecting] = useState<{
    enrollment_id: string;
    roster_name: string;
    currentMark: Mark | "Unknown";
  } | null>(null);

  const allowLate = modalityAllowsLate(session.modality);

  const recordsByEnrollment = useMemo(() => {
    const map = new Map<string, Mark>();
    for (const record of attendance.records) {
      if (record.session_id === session.id) {
        map.set(record.enrollment_id, record.mark);
      }
    }
    return map;
  }, [attendance.records, session.id]);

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
    <div className="grid gap-5">
      <section
        aria-label="Published attendance"
        className="beadle-card grid gap-4 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">
            Published attendance
          </h2>
          <Badge variant="brand" className="tabular-nums">
            Revision {session.revision}
          </Badge>
        </div>

        {allowLate ? (
          <AttendanceTotals counts={counts} />
        ) : (
          <dl className="grid grid-cols-2 gap-2" aria-label="Attendance totals">
            {(["P", "A"] as const).map((mark) => (
              <div
                key={mark}
                data-mark={mark}
                className="grid min-w-0 content-start gap-1 rounded-[var(--radius-inner)] bg-[var(--mark-fill)] px-3 py-2.5 text-[var(--mark-ink)]"
              >
                <dt className="flex items-center gap-1.5 text-xs font-semibold">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--mark-ink)] text-[10px] font-bold text-[var(--mark-solid-ink)]"
                  >
                    {mark}
                  </span>
                  <span>{markLabels[mark]}</span>
                </dt>
                <dd className="text-2xl leading-tight font-bold tabular-nums">
                  {counts[mark]}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Filter students"
            placeholder="Search students…"
            className="pl-10"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {snapshots.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No published student rows recorded for this meeting.
          </p>
        ) : filteredSnapshots.length === 0 ? (
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
            No students match “{search}”.
          </p>
        ) : (
          <div className="-mx-4 sm:-mx-6">
            <Table>
              <TableHeader>
                <TableRow className="border-border-subtle hover:bg-transparent">
                  <TableHead className="pl-4 text-xs font-medium text-muted-foreground sm:pl-6">
                    Student
                  </TableHead>
                  <TableHead className="w-28 text-xs font-medium text-muted-foreground">
                    Mark
                  </TableHead>
                  {!archived && (
                    <TableHead className="w-14 pr-3 text-right text-xs font-medium text-muted-foreground sm:pr-5">
                      <span className="sr-only">Correct</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSnapshots.map((row) => {
                  const mark =
                    recordsByEnrollment.get(row.enrollment_id) ?? "Unknown";
                  return (
                    <TableRow
                      key={row.enrollment_id}
                      className="border-border-subtle can-hover:hover:bg-secondary/45"
                    >
                      <TableCell className="pl-4 font-medium whitespace-normal text-foreground [overflow-wrap:anywhere] sm:pl-6">
                        {row.roster_name}
                      </TableCell>
                      <TableCell>
                        <MarkBadge mark={mark} />
                      </TableCell>
                      {!archived && (
                        <TableCell className="py-1 pr-2 text-right sm:pr-4">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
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
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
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
            No corrections have been recorded for this meeting.
          </p>
        ) : (
          <ol className="grid gap-2.5 border-l-2 border-border pl-3.5">
            {corrections.map((row) => {
              const studentName =
                nameByEnrollment.get(row.enrollment_id) ?? "Student";
              return (
                <li
                  key={row.id}
                  className="grid gap-1.5 rounded-[var(--radius-inner)] border border-border-subtle bg-card px-3.5 py-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-foreground [overflow-wrap:anywhere]">
                      {studentName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <MarkBadge mark={row.before_mark} />
                      <span
                        aria-hidden="true"
                        className="text-xs text-muted-foreground"
                      >
                        →
                      </span>
                      <MarkBadge mark={row.after_mark} />
                    </div>
                  </div>
                  <p className="text-sm text-foreground [overflow-wrap:anywhere]">
                    {row.reason}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Revision {row.revision} ·{" "}
                    {new Date(row.changed_at).toLocaleString("en-PH", {
                      timeZone: "Asia/Manila",
                    })}{" "}
                    Asia/Manila
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </section>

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
    </div>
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
    if (!confirmed || !reason.trim()) return;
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
            . Before/after marks, server time, and reason are permanently
            recorded.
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
                  const checked = mark === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      data-mark={option}
                      onClick={() => setMark(option)}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-inner)] border px-2.5 py-1.5 text-sm font-medium transition-[background-color,border-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        checked
                          ? "border-[var(--mark-ink)] bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
                          : "border-border bg-card text-foreground can-hover:hover:bg-secondary",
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
                !reason.trim()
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
