import { useContext, useEffect, useId, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, AlertTriangle, ArrowLeft, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { localToday } from "@/features/attendance/model";
import { ClassesContext } from "../context";
import type {
  ClassesGateway,
  ClassRecord,
  SchedulePattern,
  WorkspaceData,
} from "../gateway";
import { inferSemesterFromTerm } from "../home/home-helpers";
import {
  composeRosterName,
  computeDeletionDate,
  defaultSchoolYear,
  formatCalendarDate,
  formatMonthYear,
  getPrivacyContact,
  parseCourseHoursToMinutes,
  PRIVACY_NOTICE_VERSION,
  validatePatterns,
} from "../model";
import {
  classListFor,
  classRole,
  patternsFor,
  useClassesData,
} from "../queries";
import { useClassCommand } from "../use-command";
import {
  ClassDetailsFields,
  PreEntryConsentBox,
  SchedulePatternsEditor,
  StudentRowsEditor,
} from "../wizard/class-form-sections";
import {
  analyzeStudentRows,
  isRowEmpty,
  makePattern,
  makeStudentRow,
  schoolYearOptions,
  validateDetails,
  type ClassDetailsDraft,
  type EditablePattern,
  type EditableStudentRow,
} from "../wizard/wizard-helpers";

export function EditClassPage({
  userId,
  classId,
}: {
  userId: string;
  classId: string;
}) {
  const gateway = useContext(ClassesContext);
  if (!gateway) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Class setup is unavailable.
      </p>
    );
  }
  return (
    <EditClassLoader
      key={`${userId}/${classId}`}
      gateway={gateway}
      userId={userId}
      classId={classId}
    />
  );
}

function EditClassLoader({
  gateway,
  userId,
  classId,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
}) {
  const query = useClassesData(userId);
  const data = query.data;

  if (!data) {
    if (query.isError) {
      return (
        <Alert
          variant="destructive"
          role="alert"
          className="mx-auto grid max-w-2xl gap-3 p-5 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight">
                Class unavailable
              </h1>
              <AlertDescription>
                Check your connection and try again.
              </AlertDescription>
            </div>
          </div>
          <div>
            <Button type="button" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      );
    }

    return (
      <section className="mx-auto grid w-full max-w-2xl min-w-0 gap-5" aria-busy="true">
        <Skeleton className="h-11 w-48" />
        <Skeleton className="h-[420px] w-full rounded-[var(--radius-outer)]" />
        <Skeleton className="h-[240px] w-full rounded-[var(--radius-outer)]" />
        <p role="status" className="sr-only">
          Loading class settings…
        </p>
      </section>
    );
  }

  const selected = data.classes.find((row) => row.id === classId);
  if (!selected || classRole(selected, userId, data) !== "manager") {
    return (
      <section className="mx-auto grid w-full max-w-xl min-w-0 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Class unavailable</CardTitle>
            <CardDescription>
              You need beadle management access for this class to edit its
              settings.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button asChild variant="outline">
              <Link to="/classes">Back to classes</Link>
            </Button>
          </CardFooter>
        </Card>
      </section>
    );
  }

  const serverPatterns = patternsFor(data, classId);

  return (
    <EditClassBody
      gateway={gateway}
      userId={userId}
      current={selected}
      serverPatterns={serverPatterns}
      data={data}
    />
  );
}

function hydrateDetails(row: ClassRecord, today: string): ClassDetailsDraft {
  return {
    title: row.title,
    code: row.code,
    section: row.section,
    semester: row.semester ?? inferSemesterFromTerm(row.term) ?? "first",
    school_year: row.school_year ?? defaultSchoolYear(today),
  };
}

function hydratePatterns(
  serverPatterns: readonly SchedulePattern[],
): EditablePattern[] {
  if (serverPatterns.length === 0) {
    return [makePattern()];
  }
  return serverPatterns.map((p) => ({
    id: p.id,
    weekdays: [...p.weekdays],
    start_time: p.start_time.slice(0, 5),
    end_time: p.end_time.slice(0, 5),
  }));
}

function hydrateCourseHours(totalMinutes?: number | null): string {
  if (
    typeof totalMinutes !== "number" ||
    !Number.isFinite(totalMinutes) ||
    totalMinutes <= 0
  ) {
    return "";
  }
  return String(Number((totalMinutes / 60).toFixed(2)));
}

function EditClassBody({
  gateway,
  userId,
  current,
  serverPatterns,
  data,
}: {
  gateway: ClassesGateway;
  userId: string;
  current: ClassRecord;
  serverPatterns: readonly SchedulePattern[];
  data: WorkspaceData;
}) {
  const today = localToday();
  const isArchived = Boolean(current.archived_at);
  const isBetaPractice = current.record_kind === "synthetic_beta";
  const isRealRetention =
    !isBetaPractice &&
    (current.record_kind === "real" ||
      Boolean(current.delete_after) ||
      Boolean(current.term_start_month && current.term_end_month));
  const scheduledDeletionIso =
    current.delete_after ??
    (current.term_end_month
      ? computeDeletionDate(current.term_end_month)
      : null);
  const privacyContact = getPrivacyContact();

  const [details, setDetails] = useState<ClassDetailsDraft>(() =>
    hydrateDetails(current, today),
  );
  const [units, setUnits] = useState<number>(() => current.units ?? 3);
  const [courseHoursText, setCourseHoursText] = useState<string>(() =>
    hydrateCourseHours(current.total_course_minutes),
  );
  const [patterns, setPatterns] = useState<EditablePattern[]>(() =>
    hydratePatterns(serverPatterns),
  );
  const [baseRevision, setBaseRevision] = useState<number | null>(null);
  const [attemptedEdit, setAttemptedEdit] = useState(false);

  const [newRows, setNewRows] = useState<EditableStudentRow[]>(() => [
    makeStudentRow(),
  ]);
  const [consentAttested, setConsentAttested] = useState(false);
  const [attemptedRoster, setAttemptedRoster] = useState(false);

  const rosterConsentCheckboxId = useId();
  const rosterConsentErrorId = useId();
  const rosterConsentRef = useRef<HTMLButtonElement>(null);

  const editCommand = useClassCommand(gateway, userId);
  const rosterCommand = useClassCommand(gateway, userId);

  const isStaleRevision =
    baseRevision !== null && baseRevision !== current.revision;
  const hasUnsavedRoster = newRows.some((r) => !isRowEmpty(r));
  const isDirty = baseRevision !== null || hasUnsavedRoster;

  useEffect(() => {
    const warnUnload = (event: BeforeUnloadEvent) => {
      if (isDirty || editCommand.busy || rosterCommand.busy) {
        event.preventDefault();
      }
    };
    const warnNavigate = (event: Event) => {
      if (
        (isDirty || editCommand.busy || rosterCommand.busy) &&
        !window.confirm("Leave without saving your class edits?")
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warnUnload);
    window.addEventListener("beadle-attendance-navigation", warnNavigate);
    return () => {
      window.removeEventListener("beforeunload", warnUnload);
      window.removeEventListener("beadle-attendance-navigation", warnNavigate);
    };
  }, [isDirty, editCommand.busy, rosterCommand.busy]);

  const currentEnrollments = classListFor(data, current.id);
  const existingNames = currentEnrollments.map((e) => e.roster_name);

  const detailsErrors = validateDetails(details);
  const patternIssues = validatePatterns(patterns);
  const courseHoursParsed = parseCourseHoursToMinutes(courseHoursText);
  const rosterAnalysis = analyzeStudentRows(newRows, {
    existingNames,
    requireAtLeastOne: true,
  });
  const schoolYears = schoolYearOptions(today, details.school_year);
  const rosterConsentError =
    attemptedRoster && !consentAttested
      ? "Confirm that you obtained informed consent from each listed classmate before saving."
      : undefined;

  function markEditing() {
    setBaseRevision((rev) => rev ?? current.revision);
  }

  function reloadFromServer() {
    setDetails(hydrateDetails(current, today));
    setUnits(current.units ?? 3);
    setCourseHoursText(hydrateCourseHours(current.total_course_minutes));
    setPatterns(hydratePatterns(serverPatterns));
    setBaseRevision(null);
    setAttemptedEdit(false);
  }

  function handleSaveClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editCommand.busy || isArchived || isStaleRevision) return;

    setAttemptedEdit(true);
    if (
      detailsErrors.title ||
      detailsErrors.code ||
      detailsErrors.section ||
      detailsErrors.semester ||
      detailsErrors.school_year ||
      Boolean(courseHoursParsed.error) ||
      patterns.length === 0 ||
      patternIssues.length > 0
    ) {
      return;
    }

    const cleanPatterns = patterns.map(
      ({ weekdays, start_time, end_time }) => ({
        weekdays,
        start_time,
        end_time,
      }),
    );

    void editCommand.run(
      "edit_class",
      {
        class_id: current.id,
        revision: baseRevision ?? current.revision,
        title: details.title.trim(),
        code: details.code.trim(),
        section: details.section.trim(),
        semester: details.semester,
        school_year: details.school_year,
        total_course_minutes: courseHoursParsed.minutes,
        units,
        patterns: cleanPatterns,
      },
      () => {
        setBaseRevision(null);
        setAttemptedEdit(false);
      },
    );
  }

  function handleAddStudents(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rosterCommand.busy || isArchived) return;

    setAttemptedRoster(true);
    if (
      rosterAnalysis.validRows.length === 0 ||
      rosterAnalysis.rowErrors.size > 0 ||
      rosterAnalysis.overLimit
    ) {
      return;
    }
    if (!consentAttested) {
      rosterConsentRef.current?.focus();
      return;
    }

    const names = rosterAnalysis.validRows.map(composeRosterName);
    void rosterCommand.run(
      "add_roster",
      {
        class_id: current.id,
        names,
        consent_attested: true,
        notice_version: PRIVACY_NOTICE_VERSION,
      },
      () => {
        setNewRows([makeStudentRow()]);
        setConsentAttested(false);
        setAttemptedRoster(false);
      },
    );
  }

  return (
    <section className="mx-auto grid w-full max-w-2xl min-w-0 gap-6">
      <div className="grid min-w-0 gap-2">
        <div className="flex min-w-0 items-center">
          <Link
            to="/classes/$classId"
            params={{ classId: current.id }}
            className="inline-flex min-h-11 -ml-2 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to class</span>
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Edit class
            </h1>
            <p className="text-sm text-muted-foreground">
              {current.code} · {current.section}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isBetaPractice && (
              <Badge variant="secondary">Beta practice class</Badge>
            )}
            {isArchived && <Badge variant="outline">Archived</Badge>}
          </div>
        </div>
      </div>

      {isBetaPractice && (
        <Alert variant="default" role="status">
          <AlertDescription>
            Beta practice class - synthetic data path; not converted to a real
            class.
          </AlertDescription>
        </Alert>
      )}

      {isArchived && (
        <Alert variant="warning" role="status">
          <AlertDescription>
            This class is archived. Details, schedules, and enrollments are
            read-only.
          </AlertDescription>
        </Alert>
      )}

      {/* Details + Schedule editor */}
      <form onSubmit={handleSaveClass} noValidate>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Details and schedule</CardTitle>
            <CardDescription>
              Update the class information and weekly meeting times.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid gap-6">
            <ClassDetailsFields
              details={details}
              onChange={(next) => {
                markEditing();
                setDetails(next);
              }}
              schoolYears={schoolYears}
              errors={detailsErrors}
              showAllErrors={attemptedEdit}
              disabled={isArchived}
            />

            {isRealRetention && (
              <div className="grid gap-1.5 rounded-[var(--radius-inner)] border border-border bg-secondary/35 p-4 text-xs">
                <p className="text-sm font-semibold text-foreground">
                  Semester retention window
                </p>
                {current.term_start_month && current.term_end_month && (
                  <p className="text-muted-foreground tabular-nums">
                    Semester months: {formatMonthYear(current.term_start_month)}{" "}
                    to {formatMonthYear(current.term_end_month)}
                  </p>
                )}
                {scheduledDeletionIso && (
                  <p className="font-medium text-foreground tabular-nums">
                    Scheduled deletion:{" "}
                    {formatCalendarDate(scheduledDeletionIso)} (Asia/Manila)
                  </p>
                )}
                <p className="leading-relaxed text-muted-foreground">
                  To correct a mistaken semester month, contact the app owner at{" "}
                  {privacyContact.isEmail ? (
                    <a
                      href={`mailto:${privacyContact.value}`}
                      className="font-medium text-brand-text underline"
                    >
                      {privacyContact.value}
                    </a>
                  ) : (
                    <span className="font-medium text-foreground">
                      {privacyContact.value}
                    </span>
                  )}{" "}
                  (logged with an audit record).
                </p>
              </div>
            )}

            <div className="border-t border-border-subtle pt-5">
              <SchedulePatternsEditor
                units={units}
                onUnitsChange={(nextUnits) => {
                  markEditing();
                  setUnits(nextUnits);
                }}
                courseHoursText={courseHoursText}
                onCourseHoursTextChange={(nextHours) => {
                  markEditing();
                  setCourseHoursText(nextHours);
                }}
                courseHoursError={courseHoursParsed.error}
                patterns={patterns}
                onPatternsChange={(nextPatterns) => {
                  markEditing();
                  setPatterns(nextPatterns);
                }}
                showMissingDays={attemptedEdit}
                footerNote="Schedule changes apply to future meetings only. Existing meetings keep their recorded times."
                disabled={isArchived}
              />
            </div>

            {isStaleRevision && (
              <Alert variant="warning" role="alert" className="grid gap-3">
                <AlertDescription className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Class details changed in another session. Load the latest
                    details before saving.
                  </span>
                </AlertDescription>
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={reloadFromServer}
                  >
                    Load latest details
                  </Button>
                </div>
              </Alert>
            )}

            <div aria-live="polite">
              {editCommand.message && (
                <Alert
                  variant={
                    editCommand.message.startsWith("Saved.")
                      ? "success"
                      : "default"
                  }
                  role={
                    editCommand.message.startsWith("Saved.")
                      ? "status"
                      : "alert"
                  }
                >
                  <AlertDescription>
                    {editCommand.message.startsWith("Saved.")
                      ? "Class details and schedule saved."
                      : editCommand.message}
                  </AlertDescription>
                </Alert>
              )}
            </div>
          </CardContent>

          <CardFooter className="justify-end border-t border-border-subtle pt-5">
            <Button
              type="submit"
              disabled={editCommand.busy || isArchived || isStaleRevision}
              className="min-w-36"
            >
              {editCommand.busy ? "Saving…" : "Save changes"}
            </Button>
          </CardFooter>
        </Card>
      </form>

      {/* Add students section */}
      <form onSubmit={handleAddStudents} noValidate>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Add students</CardTitle>
            <CardDescription>
              Add late enrollees to the class list. Existing attendance records
              remain unchanged.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid gap-4">
            <PreEntryConsentBox compact />

            <StudentRowsEditor
              rows={newRows}
              onRowsChange={setNewRows}
              analysis={rosterAnalysis}
              showErrors={attemptedRoster}
              existingCount={existingNames.length}
              disabled={isArchived}
            />

            <div className="grid gap-1.5 rounded-[var(--radius-inner)] border border-border bg-secondary/35 p-3.5 text-sm">
              <label
                htmlFor={rosterConsentCheckboxId}
                className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-foreground select-none"
              >
                <Checkbox
                  ref={rosterConsentRef}
                  id={rosterConsentCheckboxId}
                  checked={consentAttested}
                  disabled={rosterCommand.busy || isArchived}
                  onCheckedChange={(checked) => {
                    setConsentAttested(checked === true);
                  }}
                  aria-invalid={Boolean(rosterConsentError)}
                  aria-describedby={
                    rosterConsentError ? rosterConsentErrorId : undefined
                  }
                />
                <span>
                  I shared the privacy notice and obtained informed consent from
                  each newly added classmate before entering their name.
                </span>
              </label>

              {rosterConsentError && (
                <p
                  id={rosterConsentErrorId}
                  className="flex items-center gap-1.5 text-xs font-medium text-absent"
                >
                  <AlertCircle
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{rosterConsentError}</span>
                </p>
              )}
            </div>

            <div aria-live="polite">
              {rosterCommand.message && (
                <Alert
                  variant={
                    rosterCommand.message.startsWith("Saved.")
                      ? "success"
                      : "default"
                  }
                  role={
                    rosterCommand.message.startsWith("Saved.")
                      ? "status"
                      : "alert"
                  }
                >
                  <AlertDescription>
                    {rosterCommand.message.startsWith("Saved.")
                      ? "Students added to the class list."
                      : rosterCommand.message}
                  </AlertDescription>
                </Alert>
              )}
            </div>
          </CardContent>

          <CardFooter className="justify-end border-t border-border-subtle pt-5">
            <Button
              type="submit"
              disabled={rosterCommand.busy || isArchived}
              className="min-w-36"
            >
              {rosterCommand.busy ? "Adding…" : "Add to class list"}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </section>
  );
}
