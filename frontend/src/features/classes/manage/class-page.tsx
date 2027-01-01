import { AnimatePresence } from "motion/react";
import { useContext, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, ClipboardList, Users } from "lucide-react";
import type { ClassView } from "@/app/router";
import { SelectionIndicator } from "@/components/ui/selection-indicator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AttendanceReportDialog } from "@/features/attendance/report-dialog";
import { ClassesContext } from "@/features/classes/context";
import type {
  ClassRecord,
  ClassesGateway,
  Enrollment,
  WorkspaceData,
} from "@/features/classes/gateway";
import { classRole, useClassesData } from "@/features/classes/queries";
import { StudentDashboard } from "@/features/student/student-dashboard";
import { usePageTitle } from "@/lib/page-title";
import { ArchiveClassDialog } from "./archive-class-dialog";
import { ClassHeader } from "./class-header";
import { ClassMeetingsTab } from "./class-meetings-tab";
import {
  ClassLoadErrorState,
  ClassLoadingState,
  ClassNotFoundState,
  ClassServiceUnavailableState,
  ManagerAccessClosedNotice,
} from "./class-page-states";
import { ClassRosterTab } from "./class-roster-tab";
import { StudentEditDialog } from "./student-edit-dialog";
import { TakeAttendanceSheet } from "./take-attendance-sheet";
import { useManagerClassData } from "./use-manager-class-data";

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
  usePageTitle(
    query.data?.classes.find((row) => row.id === classId)?.title ?? null,
  );

  if (!gateway) return <ClassServiceUnavailableState />;
  if (query.isPending && !query.data) return <ClassLoadingState />;
  if (query.isError && !query.data) {
    return <ClassLoadErrorState onRetry={() => void query.refetch()} />;
  }

  const data = query.data;
  const cls = data?.classes.find((row) => row.id === classId);
  if (!data || !cls) return <ClassNotFoundState />;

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
  const {
    attendanceQuery,
    patterns,
    students,
    invites,
    pendingRequests,
    studentCounts,
    afByStudent,
    hasAnyAfCandidate,
    sortedSessions,
    publishedMeetingCount,
  } = useManagerClassData(userId, cls.id, data);

  const [takeSheetOpen, setTakeSheetOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Enrollment | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const archived = Boolean(cls.archived_at);
  const accessClosed = data.managerAccessOpen === false;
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

      <ClassHeader
        gateway={gateway}
        userId={userId}
        cls={cls}
        patterns={patterns}
        invites={invites}
        archived={archived}
        onTakeAttendance={() => setTakeSheetOpen(true)}
        onArchive={() => setArchiveOpen(true)}
      />

      <Tabs value={view} onValueChange={handleViewChange} className="min-w-0">
        <ClassViewTabsList
          view={view}
          studentCount={students.length}
          pendingRequestCount={pendingRequests.length}
          meetingCount={attendanceQuery.data ? sortedSessions.length : null}
        />

        <TabsContent value="class" className="grid min-w-0 gap-4 pt-1">
          <ClassRosterTab
            gateway={gateway}
            userId={userId}
            classId={cls.id}
            students={students}
            pendingRequests={pendingRequests}
            studentCounts={studentCounts}
            afByStudent={afByStudent}
            hasAnyAfCandidate={hasAnyAfCandidate}
            loadedAttendance={Boolean(attendanceQuery.data)}
            archived={archived}
            onEditStudent={setEditingStudent}
          />
        </TabsContent>

        <TabsContent value="meetings" className="grid min-w-0 gap-3 pt-1">
          <ClassMeetingsTab
            classId={cls.id}
            attendanceQuery={attendanceQuery}
            sortedSessions={sortedSessions}
            publishedMeetingCount={publishedMeetingCount}
            archived={archived}
            onOpenReport={() => setReportOpen(true)}
            onTakeAttendance={() => setTakeSheetOpen(true)}
          />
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

      <ArchiveClassDialog
        gateway={gateway}
        userId={userId}
        cls={cls}
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
      />
    </section>
  );
}

function ClassViewTabsList({
  view,
  studentCount,
  pendingRequestCount,
  meetingCount,
}: {
  view: ClassView;
  studentCount: number;
  pendingRequestCount: number;
  meetingCount: number | null;
}) {
  return (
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
        <span className="truncate sm:overflow-visible sm:text-clip">Class</span>
        <span
          aria-hidden="true"
          className="text-xs text-muted-foreground tabular-nums"
        >
          {studentCount}
        </span>
        <span className="sr-only">({studentCount} students)</span>
        {pendingRequestCount > 0 && (
          <>
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-primary"
            />
            <span className="sr-only">
              ({pendingRequestCount} pending join requests)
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
        {meetingCount !== null && (
          <>
            <span
              aria-hidden="true"
              className="text-xs text-muted-foreground tabular-nums"
            >
              {meetingCount}
            </span>
            <span className="sr-only">({meetingCount} meetings)</span>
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
  );
}
