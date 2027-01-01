import { Link } from "@tanstack/react-router";
import { CheckCircle2, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AF_REVIEW_DISCLAIMER,
  type AfIndicator,
} from "@/features/attendance/af-threshold";
import type {
  ClassesGateway,
  Enrollment,
  JoinRequest,
} from "@/features/classes/gateway";
import { cn } from "@/lib/utils";
import { JoinRequestsSection } from "./join-requests-section";

function RosterNameWithLink({ name }: { name: string }) {
  // Word joiner (U+2060) keeps the mobile verified icon on the last word's line while overflow-wrap: anywhere still breaks long words.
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

function EmptyRoster({
  classId,
  archived,
}: {
  classId: string;
  archived: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 rounded-[var(--radius-inner)] border border-dashed border-border px-4 py-6">
      <div className="grid min-w-0 flex-1 gap-2">
        <p className="text-sm font-medium text-foreground">
          No students on the class list yet
        </p>
        <p className="text-sm text-muted-foreground">
          Add students before taking attendance so marks attach to stable
          records.
        </p>
        {!archived && (
          <div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/classes/$classId/edit" params={{ classId }}>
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
  );
}

function RosterStudentRow({
  student,
  counts,
  af,
  loadedAttendance,
  archived,
  onEditStudent,
}: {
  student: Enrollment;
  counts: { A: number; L: number };
  af: AfIndicator | undefined;
  loadedAttendance: boolean;
  archived: boolean;
  onEditStudent: (student: Enrollment) => void;
}) {
  return (
    <TableRow className="border-border-subtle can-hover:hover:bg-secondary/45">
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
                <Badge variant="destructive" className="px-1.5 py-0 text-xs">
                  AF
                </Badge>
              )}
              <span
                className={cn(
                  "font-medium",
                  counts.A > 0 ? "text-absent" : "text-muted-foreground",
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
              counts.L > 0 ? "text-late" : "text-muted-foreground",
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
          <span
            role="img"
            aria-label="Account linked"
            title="Account linked"
            className="inline-flex size-8 items-center justify-center rounded-full text-present"
          >
            <CheckCircle2 aria-hidden="true" className="size-4" />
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
                onClick={() => onEditStudent(student)}
              >
                <Pencil
                  aria-hidden="true"
                  className="size-4 text-muted-foreground"
                />
              </Button>
            </TooltipTrigger>
            <TooltipContent sideOffset={6}>Edit student</TooltipContent>
          </Tooltip>
        </TableCell>
      )}
    </TableRow>
  );
}

export function ClassRosterTab({
  gateway,
  userId,
  classId,
  students,
  pendingRequests,
  studentCounts,
  afByStudent,
  hasAnyAfCandidate,
  loadedAttendance,
  archived,
  onEditStudent,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  students: Enrollment[];
  pendingRequests: JoinRequest[];
  studentCounts: Map<string, { A: number; L: number }>;
  afByStudent: Map<string, AfIndicator>;
  hasAnyAfCandidate: boolean;
  loadedAttendance: boolean;
  archived: boolean;
  onEditStudent: (student: Enrollment) => void;
}) {
  return (
    <>
      <section
        aria-label="Class list"
        className="beadle-card grid min-w-0 gap-3 overflow-hidden"
      >
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">Class list</h2>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {students.length} {students.length === 1 ? "student" : "students"}
          </span>
        </div>

        {students.length === 0 ? (
          <EmptyRoster classId={classId} archived={archived} />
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
                  {students.map((student) => (
                    <RosterStudentRow
                      key={student.id}
                      student={student}
                      counts={studentCounts.get(student.id) ?? { A: 0, L: 0 }}
                      af={afByStudent.get(student.id)}
                      loadedAttendance={loadedAttendance}
                      archived={archived}
                      onEditStudent={onEditStudent}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>

            {loadedAttendance && hasAnyAfCandidate && (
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
    </>
  );
}
