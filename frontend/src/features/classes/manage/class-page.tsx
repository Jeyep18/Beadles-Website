import { AnimatePresence } from "motion/react";
import { SelectionIndicator } from "@/components/ui/selection-indicator";
import { useContext, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Archive,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileText,
  MoreHorizontal,
  Pencil,
  ShieldAlert,
  Users,
} from "lucide-react";
import type { ClassView } from "@/app/router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AF_REVIEW_DISCLAIMER,
  computeClassAfIndicators,
  type AfIndicator,
} from "@/features/attendance/af-threshold";
import {
  formatMeetingDate,
  formatMeetingTime,
} from "@/features/attendance/mark-display";
import {
  totals,
  type AttendanceData,
  type Meeting,
} from "@/features/attendance/model";
import { useAttendanceQuery } from "@/features/attendance/queries";
import { AttendanceReportDialog } from "@/features/attendance/report-dialog";
import { ClassesContext } from "@/features/classes/context";
import type {
  ClassRecord,
  ClassesGateway,
  Enrollment,
  WorkspaceData,
} from "@/features/classes/gateway";
import {
  formatCalendarDate,
  formatPattern,
  formatSchoolYear,
  modalityAllowsLate,
  modalityLabels,
  semesterLabels,
} from "@/features/classes/model";
import {
  classListFor,
  classRole,
  patternsFor,
  useClassesData,
} from "@/features/classes/queries";
import { useClassCommand } from "@/features/classes/use-command";
import { StudentDashboard } from "@/features/student/student-dashboard";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/lib/page-title";
import { JoinRequestsSection } from "./join-requests-section";
import { ShareInvitePopover } from "./share-invite-popover";
import { StudentEditDialog } from "./student-edit-dialog";
import { TakeAttendanceSheet } from "./take-attendance-sheet";

const sessionStateOrder: Record<Meeting["state"], number> = {
  draft: 0,
  published: 1,
  cancelled: 2,
};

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

function classSubtitle(cls: ClassRecord): string {
  const term =
    cls.semester && cls.school_year
      ? `${semesterLabels[cls.semester]} ${formatSchoolYear(cls.school_year)}`
      : cls.term;
  const parts = [cls.code, cls.section, term];
  if (cls.units != null) {
    parts.push(`${cls.units} ${cls.units === 1 ? "unit" : "units"}`);
  }
  return parts.filter(Boolean).join(" · ");
}

function compareMeetings(a: Meeting, b: Meeting): number {
  const stateDiff = sessionStateOrder[a.state] - sessionStateOrder[b.state];
  if (stateDiff !== 0) return stateDiff;
  const dateDiff = b.local_date.localeCompare(a.local_date);
  if (dateDiff !== 0) return dateDiff;
  return b.scheduled_time.localeCompare(a.scheduled_time);
}

function meetingCounts(data: AttendanceData, session: Meeting) {
  if (session.state === "draft") {
    const draft = data.drafts.find((d) => d.session_id === session.id);
    return draft ? totals(draft.marks) : null;
  }
  if (session.state === "published") {
    const map: Record<string, "P" | "A" | "L"> = {};
    for (const record of data.records) {
      if (record.session_id === session.id) {
        map[record.enrollment_id] = record.mark;
      }
    }
    return totals(map);
  }
  return null;
}

function ManagerAccessClosedNotice() {
  return (
    <Alert
      role="status"
      className="grid min-w-0 gap-1 border-primary/25 bg-brand-tint/35"
    >
      <AlertTitle className="mb-0 text-sm font-semibold text-foreground">
        Beadle manager access is currently paused
      </AlertTitle>
      <AlertDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
        Class management controls are temporarily paused. Student attendance
        history remains available.
      </AlertDescription>
    </Alert>
  );
}

/**
 * Phones drop the Verified column so Edit stays visible, so the linked check sits
 * after the name. It stays on the same line as the last word when the name wraps.
 */
function RosterNameWithLink({ name }: { name: string }) {
  // A word joiner (U+2060) keeps the check on the last word's line; the cell's
  // overflow-wrap: anywhere still lets a very long word break at 320 px.
  return (
    <>
      {name}
      {"\u2060"}
      <span className="ml-1 inline-flex align-[-2px] text-present sm:hidden">
        <CheckCircle2 aria-hidden="true" className="size-3.5" />
        <span className="sr-only">Account linked</span>
      </span>
    </>
  );
}

export function ClassPage({
  userId,
  classId,
  view,
}: {
  userId: string;
  classId: string;
  view: ClassView;
}) {
  const gateway = useContext(ClassesContext);
  const query = useClassesData(userId);
  usePageTitle(query.data?.classes.find((row) => row.id === classId)?.title ?? null);

  if (!gateway) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Class service unavailable</h1>
          </CardTitle>
          <CardDescription>
            Check your configuration and reload the page.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (query.isPending && !query.data) {
    return (
      <section className="grid min-w-0 gap-4" aria-label="Loading class">
        <Card>
          <CardHeader>
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Skeleton className="h-11 w-40" />
            <Skeleton className="size-11" />
            <Skeleton className="size-11" />
            <Skeleton className="size-11" />
          </CardContent>
        </Card>
        <Skeleton className="h-12 w-full rounded-[var(--radius-inner)]" />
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

  if (query.isError && !query.data) {
    return (
      <Alert
        variant="destructive"
        role="alert"
        className="grid min-w-0 gap-3 p-4 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">
              Class unavailable
            </h1>
            <AlertDescription>
              Check your connection and retry loading this class.
            </AlertDescription>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void query.refetch()}>
            Retry
          </Button>
          <Button variant="outline" asChild>
            <Link to="/classes">Back to classes</Link>
          </Button>
        </div>
      </Alert>
    );
  }

  const data = query.data;
  const cls = data?.classes.find((row) => row.id === classId);

  if (!data || !cls) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            <h1>Class not found</h1>
          </CardTitle>
          <CardDescription>
            This class does not exist or you do not have access to it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link to="/classes">Back to classes</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const accessClosed = data.managerAccessOpen === false;

  if (classRole(cls, userId, data) === "student") {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        {accessClosed && <ManagerAccessClosedNotice />}
        <StudentDashboard userId={userId} classId={classId} />
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={500} skipDelayDuration={300}>
      <ManagerClassView
        gateway={gateway}
        userId={userId}
        cls={cls}
        data={data}
        view={view}
      />
    </TooltipProvider>
  );
}

function ManagerClassView({
  gateway,
  userId,
  cls,
  data,
  view,
}: {
  gateway: ClassesGateway;
  userId: string;
  cls: ClassRecord;
  data: WorkspaceData;
  view: ClassView;
}) {
  const navigate = useNavigate();
  const attendanceQuery = useAttendanceQuery(userId, cls.id);
  const archiveAction = useClassCommand(gateway, userId);

  const [takeSheetOpen, setTakeSheetOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Enrollment | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const archived = Boolean(cls.archived_at);
  const accessClosed = data.managerAccessOpen === false;
  const patterns = useMemo(() => {
    const fromClass = patternsFor(data, cls.id);
    if (fromClass.length > 0) return fromClass;
    return [...(attendanceQuery.data?.patterns ?? [])]
      .filter((pattern) => pattern.class_id === cls.id)
      .sort((a, b) => a.position - b.position);
  }, [data, cls.id, attendanceQuery.data?.patterns]);
  const students = useMemo(() => classListFor(data, cls.id), [data, cls.id]);
  const invites = useMemo(
    () => data.invites.filter((inv) => inv.class_id === cls.id),
    [data.invites, cls.id],
  );
  const pendingRequests = useMemo(
    () =>
      data.requests.filter(
        (req) => req.class_id === cls.id && req.state === "pending",
      ),
    [data.requests, cls.id],
  );

  // Published absences & lates per student (only published meetings count)
  const studentCounts = useMemo(() => {
    const map = new Map<string, { A: number; L: number }>();
    const att = attendanceQuery.data;
    if (!att) return map;
    const publishedIds = new Set(
      att.sessions
        .filter((session) => session.state === "published")
        .map((session) => session.id),
    );
    for (const record of att.records) {
      if (!publishedIds.has(record.session_id)) continue;
      if (record.mark !== "A" && record.mark !== "L") continue;
      const entry = map.get(record.enrollment_id) ?? { A: 0, L: 0 };
      entry[record.mark] += 1;
      map.set(record.enrollment_id, entry);
    }
    return map;
  }, [attendanceQuery.data]);

  const afByStudent = useMemo(() => {
    const att = attendanceQuery.data;
    if (!att) return new Map<string, AfIndicator>();
    return computeClassAfIndicators({
      attendance: att,
      enrollments: students,
    });
  }, [attendanceQuery.data, students]);

  const hasAnyAfCandidate = useMemo(() => {
    for (const indicator of afByStudent.values()) {
      if (indicator.exceeded) return true;
    }
    return false;
  }, [afByStudent]);

  const sortedSessions = useMemo(() => {
    const att = attendanceQuery.data;
    if (!att) return [];
    return [...att.sessions].sort(compareMeetings);
  }, [attendanceQuery.data]);

  // Keep editingStudent synced with the latest enrollment object
  const activeEditingStudent = editingStudent
    ? (students.find((s) => s.id === editingStudent.id) ?? null)
    : null;

  function handleViewChange(next: string) {
    const nextView: ClassView =
      next === "meetings"
        ? "meetings"
        : next === "my-attendance"
          ? "my-attendance"
          : "class";
    void navigate({
      to: "/classes/$classId",
      params: { classId: cls.id },
      search: nextView === "class" ? {} : { view: nextView },
      replace: true,
    });
  }

  async function handleArchive() {
    const result = await archiveAction.run("archive_class", {
      class_id: cls.id,
      revision: cls.revision,
    });
    if (result) {
      setArchiveOpen(false);
      await navigate({ to: "/classes" });
    }
  }

  const publishedMeetingCount = sortedSessions.filter(
    (s) => s.state === "published",
  ).length;

  return (
    <section
      className="flex min-w-0 flex-col gap-5 pb-24 sm:pb-0"
      aria-label={cls.title}
    >
      <div className="flex min-w-0 items-center">
        <Link
          to="/classes"
          className="inline-flex min-h-11 -ml-2 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Classes
        </Link>
      </div>

      {accessClosed && <ManagerAccessClosedNotice />}

      <header className="beadle-card grid min-w-0 gap-4">
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="grid min-w-0 gap-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="min-w-0 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">
                {cls.title}
              </h1>
              {cls.record_kind === "synthetic_beta" && (
                <Badge variant="secondary">Beta practice</Badge>
              )}
              {archived && <Badge variant="outline">Archived</Badge>}
            </div>
            <p className="min-w-0 text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {classSubtitle(cls)}
            </p>
            {patterns.length > 0 && (
              <div
                className="flex min-w-0 flex-wrap items-center gap-1.5 pt-1"
                aria-label="Class schedule"
              >
                {patterns.map((pattern) => (
                  <Badge
                    key={pattern.id}
                    variant="secondary"
                    className="font-medium tabular-nums"
                  >
                    {formatPattern(pattern)}
                  </Badge>
                ))}
              </div>
            )}
            {cls.delete_after && (
              <p className="min-w-0 text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
                Scheduled deletion: {formatCalendarDate(cls.delete_after)}{" "}
                (Manila time)
              </p>
            )}
          </div>

          <div className="flex min-w-0 items-center justify-end gap-1.5 sm:shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  asChild
                  aria-label="Edit class"
                >
                  <Link
                    to="/classes/$classId/edit"
                    params={{ classId: cls.id }}
                  >
                    <Pencil aria-hidden="true" className="size-4" />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent sideOffset={6}>Edit class</TooltipContent>
            </Tooltip>

            <ShareInvitePopover
              gateway={gateway}
              userId={userId}
              classId={cls.id}
              invites={invites}
              disabled={archived}
            />

            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="More class actions"
                    >
                      <MoreHorizontal aria-hidden="true" className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent sideOffset={6}>More actions</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  variant="destructive"
                  disabled={archived}
                  onSelect={() => setArchiveOpen(true)}
                >
                  <Archive aria-hidden="true" className="size-4" />
                  {archived ? "Class archived" : "Archive class"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 sm:pointer-events-auto sm:static sm:z-auto">
              <Button
                type="button"
                disabled={archived}
                onClick={() => setTakeSheetOpen(true)}
                className="pointer-events-auto h-12 w-full px-5 shadow-modal sm:h-11 sm:w-auto sm:px-4 sm:shadow-none"
              >
                <CalendarPlus aria-hidden="true" className="size-4 shrink-0" />
                <span>Take attendance</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <Tabs value={view} onValueChange={handleViewChange} className="min-w-0">
        <TabsList className="grid w-full min-w-0 grid-cols-3 sm:inline-flex sm:w-fit">
          <TabsTrigger
            value="class"
            className="relative isolate data-[state=active]:bg-transparent data-[state=active]:shadow-none min-w-0 gap-1 px-1 text-xs font-medium min-[360px]:px-1.5 sm:flex-none sm:gap-2 sm:px-4 sm:text-sm"
          >
            {view === "class" && <SelectionIndicator group="class-view" />}
            <Users
              aria-hidden="true"
              className="hidden size-4 shrink-0 sm:inline"
            />
            <span className="truncate sm:overflow-visible sm:text-clip">
              Class
            </span>
            <span aria-hidden="true" className="text-xs text-muted-foreground tabular-nums">
              {students.length}
            </span>
            <span className="sr-only">({students.length} students)</span>
            {pendingRequests.length > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full bg-primary"
                />
                <span className="sr-only">
                  ({pendingRequests.length} pending join requests)
                </span>
              </>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="meetings"
            className="relative isolate data-[state=active]:bg-transparent data-[state=active]:shadow-none min-w-0 gap-1 px-1 text-xs font-medium min-[360px]:px-1.5 sm:flex-none sm:gap-2 sm:px-4 sm:text-sm"
          >
            {view === "meetings" && <SelectionIndicator group="class-view" />}
            <ClipboardList
              aria-hidden="true"
              className="hidden size-4 shrink-0 sm:inline"
            />
            <span className="truncate sm:overflow-visible sm:text-clip">
              Meetings
            </span>
            {attendanceQuery.data && (
              <>
                <span aria-hidden="true" className="text-xs text-muted-foreground tabular-nums">
                  {sortedSessions.length}
                </span>
                <span className="sr-only">({sortedSessions.length} meetings)</span>
              </>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="my-attendance"
            className="relative isolate data-[state=active]:bg-transparent data-[state=active]:shadow-none min-w-0 gap-1 px-1 text-xs font-medium min-[360px]:px-1.5 sm:flex-none sm:gap-2 sm:px-4 sm:text-sm"
          >
            {view === "my-attendance" && <SelectionIndicator group="class-view" />}
            <CheckCircle2
              aria-hidden="true"
              className="hidden size-4 shrink-0 sm:inline"
            />
            {/* The visible text is the accessible name, so voice control can say what it sees. */}
            <span className="truncate sm:overflow-visible sm:text-clip">
              <span className="min-[360px]:hidden">Mine</span>
              <span className="hidden min-[360px]:inline">My attendance</span>
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="class" className="grid min-w-0 gap-4 pt-1">
          <section
            aria-label="Class list"
            className="beadle-card grid min-w-0 gap-3 overflow-hidden"
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold tracking-tight">
                Class list
              </h2>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {students.length}{" "}
                {students.length === 1 ? "student" : "students"}
              </span>
            </div>

            {students.length === 0 ? (
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-[var(--radius-inner)] border border-dashed border-border px-4 py-6">
                <div className="grid min-w-0 flex-1 gap-2">
                  <p className="text-sm font-medium text-foreground">
                    No students on the class list yet
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Add students before taking attendance so marks attach to
                    stable records.
                  </p>
                  {!archived && (
                    <div>
                      <Button variant="outline" size="sm" asChild>
                        <Link
                          to="/classes/$classId/edit"
                          params={{ classId: cls.id }}
                        >
                          Add students
                        </Link>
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
              </div>
            ) : (
              <>
                <div className="-mx-4 min-w-0 sm:-mx-6">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border-subtle can-hover:hover:bg-transparent">
                        <TableHead className="min-w-[6rem] pl-3.5 text-xs font-medium text-muted-foreground sm:min-w-[7.5rem] sm:pl-6">
                          Student
                        </TableHead>
                        <TableHead className="px-1.5 text-right text-xs font-medium text-muted-foreground sm:w-24 sm:px-2">
                          Absences
                        </TableHead>
                        <TableHead className="px-1.5 text-right text-xs font-medium text-muted-foreground sm:w-16 sm:px-2">
                          Lates
                        </TableHead>
                        <TableHead className="hidden px-1.5 text-center text-xs font-medium text-muted-foreground sm:table-cell sm:w-16 sm:px-2">
                          Verified
                        </TableHead>
                        {!archived && (
                          <TableHead className="w-12 pr-2 text-right text-xs font-medium text-muted-foreground sm:w-14 sm:pr-5">
                            <span className="sr-only">Actions</span>
                          </TableHead>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {students.map((student) => {
                        const counts = studentCounts.get(student.id) ?? {
                          A: 0,
                          L: 0,
                        };
                        const af = afByStudent.get(student.id);
                        const loadedAttendance = Boolean(attendanceQuery.data);
                        return (
                          <TableRow
                            key={student.id}
                            className="border-border-subtle can-hover:hover:bg-secondary/45"
                          >
                            <TableCell className="min-w-[6rem] max-w-[11rem] pl-3.5 font-medium whitespace-normal [overflow-wrap:anywhere] text-foreground sm:min-w-[7.5rem] sm:max-w-none sm:pl-6">
                              {student.linked_user_id ? (
                                <RosterNameWithLink name={student.roster_name} />
                              ) : (
                                student.roster_name
                              )}
                            </TableCell>
                            <TableCell className="px-1.5 text-right tabular-nums sm:px-2">
                              {loadedAttendance ? (
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    {af?.exceeded && (
                                      <Badge
                                        variant="destructive"
                                        className="px-1.5 py-0 text-xs"
                                      >
                                        AF
                                      </Badge>
                                    )}
                                    <span
                                      className={cn(
                                        "font-medium",
                                        counts.A > 0
                                          ? "text-absent"
                                          : "text-muted-foreground",
                                      )}
                                    >
                                      {counts.A}
                                    </span>
                                  </div>
                                  {af?.exceeded && af.excusedAbsenceCount > 0 && (
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                      ({af.excusedAbsenceCount} excused)
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="px-1.5 text-right tabular-nums sm:px-2">
                              {loadedAttendance ? (
                                <span
                                  className={cn(
                                    "font-medium",
                                    counts.L > 0
                                      ? "text-late"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {counts.L}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="hidden px-1.5 text-center sm:table-cell sm:px-2">
                              {student.linked_user_id ? (
                                // Status only: not focusable, so a long roster adds no empty tab stops.
                                <span
                                  role="img"
                                  aria-label="Account linked"
                                  title="Account linked"
                                  className="inline-flex size-8 items-center justify-center rounded-full text-present"
                                >
                                  <CheckCircle2
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                </span>
                              ) : (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="text-sm text-muted-foreground/60"
                                  >
                                    -
                                  </span>
                                  <span className="sr-only">Not linked</span>
                                </>
                              )}
                            </TableCell>
                            {!archived && (
                              <TableCell className="py-1 pr-2 text-right sm:pr-4">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Edit ${student.roster_name}`}
                                      onClick={() => setEditingStudent(student)}
                                    >
                                      <Pencil
                                        aria-hidden="true"
                                        className="size-4 text-muted-foreground"
                                      />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent sideOffset={6}>
                                    Edit student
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

                {Boolean(attendanceQuery.data) && hasAnyAfCandidate && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {AF_REVIEW_DISCLAIMER}
                  </p>
                )}
              </>
            )}
          </section>

          <JoinRequestsSection
            gateway={gateway}
            userId={userId}
            requests={pendingRequests}
            students={students}
            disabled={archived}
          />
        </TabsContent>

        <TabsContent value="meetings" className="grid min-w-0 gap-3 pt-1">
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
                onClick={() => setReportOpen(true)}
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
                  Start a meeting to record attendance for today or a previous
                  class day.
                </p>
                {!archived && (
                  <div>
                    <Button
                      type="button"
                      className="mt-1"
                      onClick={() => setTakeSheetOpen(true)}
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
              {sortedSessions.map((session) => {
                const counts = attendanceQuery.data
                  ? meetingCounts(attendanceQuery.data, session)
                  : null;
                const showLate = modalityAllowsLate(session.modality);
                return (
                  <li key={session.id} className="min-w-0">
                    <Link
                      to="/classes/$classId/meetings/$sessionId"
                      params={{ classId: cls.id, sessionId: session.id }}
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
                              <span className="font-medium text-present">
                                P {counts.P}
                              </span>
                              <span className="font-medium text-absent">
                                A {counts.A}
                              </span>
                              {showLate && (
                                <span className="font-medium text-late">
                                  L {counts.L}
                                </span>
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
              })}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="my-attendance" className="grid min-w-0 gap-4 pt-1">
          <StudentDashboard userId={userId} classId={cls.id} embedded />
        </TabsContent>
      </Tabs>

      <TakeAttendanceSheet
        userId={userId}
        classId={cls.id}
        patterns={patterns}
        open={takeSheetOpen}
        onOpenChange={setTakeSheetOpen}
      />

      <AnimatePresence>
        {attendanceQuery.data && reportOpen && (
          <AttendanceReportDialog
            key="report"
            open={reportOpen}
            onOpenChange={setReportOpen}
            userId={userId}
            cls={cls}
            patterns={patterns}
            attendance={attendanceQuery.data}
          />
        )}

        {activeEditingStudent && (
          <StudentEditDialog
            key={activeEditingStudent.id}
            gateway={gateway}
            userId={userId}
            classId={cls.id}
            student={activeEditingStudent}
            rosterRevision={cls.roster_revision}
            open={Boolean(activeEditingStudent)}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) setEditingStudent(null);
            }}
          />
        )}
      </AnimatePresence>

      <AlertDialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {cls.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              Publish or cancel any draft meetings first. Archiving closes
              invite links and join requests while keeping published attendance
              available as read-only history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {archiveAction.message &&
            !archiveAction.message.startsWith("Saved.") && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{archiveAction.message}</AlertDescription>
              </Alert>
            )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiveAction.saving}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={archiveAction.busy}
              onClick={(event) => {
                event.preventDefault();
                void handleArchive();
              }}
            >
              {archiveAction.saving ? "Archiving..." : "Archive class"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
