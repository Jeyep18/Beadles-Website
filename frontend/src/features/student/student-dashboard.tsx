import { useState, useSyncExternalStore } from "react";
import { startOfMonth } from "date-fns";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AF_REVIEW_DISCLAIMER,
  type AfIndicator,
} from "@/features/attendance/af-threshold";
import {
  MarkBadge,
  formatMeetingDate,
} from "@/features/attendance/mark-display";
import { localToday } from "@/features/attendance/model";
import { useAttendanceQuery } from "@/features/attendance/queries";
import {
  formatCalendarDate,
  formatMinutesAsHours,
  formatPattern,
  modalityLabels,
} from "@/features/classes/model";
import { useClassesData } from "@/features/classes/queries";
import { cn } from "@/lib/utils";
import {
  DesktopDetailPopover,
  MobileDetailDrawer,
} from "./meeting-detail-sheet";
import {
  defaultCalendarMonth,
  formatClassSubtitle,
  formatMeetingTimeRange,
  parseLocalDate,
  resolveSchedulePatterns,
  resolveStudentProjection,
  type StudentContactRow,
  type StudentMeetingEntry,
  type StudentMetrics,
} from "./model";
import {
  StudentMonthCalendar,
  type DetailSelection,
} from "./student-calendar";

const DESKTOP_SM_QUERY = "(min-width: 640px)";

function subscribeDesktopSm(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mql = window.matchMedia(DESKTOP_SM_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getDesktopSmSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia(DESKTOP_SM_QUERY).matches;
}

function useIsDesktopSm(): boolean {
  return useSyncExternalStore(subscribeDesktopSm, getDesktopSmSnapshot, () => false);
}

function MetricTilesSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
    >
      <Skeleton className="h-[4.75rem] w-full rounded-[var(--radius-outer)]" />
      <Skeleton className="h-[4.75rem] w-full rounded-[var(--radius-outer)]" />
      <Skeleton className="h-[4.75rem] w-full rounded-[var(--radius-outer)]" />
      <Skeleton className="h-[4.75rem] w-full rounded-[var(--radius-outer)]" />
    </div>
  );
}

function MetricTiles({ metrics }: { metrics: StudentMetrics }) {
  const hasAbsences = metrics.absent > 0;

  return (
    <dl
      aria-label="Your attendance summary"
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
    >
      <div className="flex h-[4.75rem] min-w-0 flex-col justify-between rounded-[var(--radius-outer)] bg-surface-raised px-3.5 py-2.5 shadow-raised">
        <dt className="truncate text-xs font-medium text-muted-foreground">
          Attendance
        </dt>
        <dd className="text-2xl leading-none font-bold tracking-tight text-foreground tabular-nums">
          {metrics.attendanceRate}
        </dd>
      </div>

      <div
        className={cn(
          "flex h-[4.75rem] min-w-0 flex-col justify-between rounded-[var(--radius-outer)] px-3.5 py-2.5",
          hasAbsences
            ? "border border-absent/35 bg-absent-surface text-absent"
            : "bg-surface-raised text-foreground shadow-raised",
        )}
      >
        <dt
          className={cn(
            "truncate text-xs font-medium",
            hasAbsences ? "text-absent" : "text-muted-foreground",
          )}
        >
          Absences
        </dt>
        <dd className="text-2xl leading-none font-bold tracking-tight tabular-nums">
          {metrics.absent}
        </dd>
      </div>

      <div className="flex h-[4.75rem] min-w-0 flex-col justify-between rounded-[var(--radius-outer)] bg-surface-raised px-3.5 py-2.5 shadow-raised">
        <dt className="truncate text-xs font-medium text-muted-foreground">
          Lates
        </dt>
        <dd className="text-2xl leading-none font-bold tracking-tight text-foreground tabular-nums">
          {metrics.late}
        </dd>
      </div>

      <div className="flex h-[4.75rem] min-w-0 flex-col justify-between rounded-[var(--radius-outer)] bg-surface-raised px-3.5 py-2.5 shadow-raised">
        <dt className="truncate text-xs font-medium text-muted-foreground">
          Meetings held
        </dt>
        <dd className="text-2xl leading-none font-bold tracking-tight text-foreground tabular-nums">
          {metrics.meetingsHeld}
        </dd>
      </div>
    </dl>
  );
}

function StudentAfIndicatorCard({ af }: { af: AfIndicator }) {
  const absenceLabel = `${formatMinutesAsHours(af.absenceMinutes)} absent${
    af.excusedAbsenceMinutes > 0
      ? ` (${formatMinutesAsHours(af.excusedAbsenceMinutes)} excused)`
      : ""
  }`;

  return (
    <section
      aria-label="AF attendance indicator"
      className={cn(
        "beadle-card grid min-w-0 gap-2",
        af.status === "exceeded" &&
          "border border-absent/35 bg-absent-surface/35",
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          AF attendance indicator
        </h2>
        {af.status === "unavailable" ? (
          <Badge variant="secondary">AF indicator unavailable</Badge>
        ) : af.status === "exceeded" ? (
          <Badge variant="destructive">Over 20% (AF review)</Badge>
        ) : (
          <Badge variant="secondary">Within 20% limit</Badge>
        )}
      </div>

      {af.status !== "unavailable" &&
      af.maxAllowedMinutes !== null &&
      af.totalCourseMinutes !== null ? (
        <p className="min-w-0 text-xs font-medium text-foreground tabular-nums [overflow-wrap:anywhere] sm:text-sm">
          {absenceLabel} · 20% limit:{" "}
          {formatMinutesAsHours(af.maxAllowedMinutes)} of{" "}
          {formatMinutesAsHours(af.totalCourseMinutes)}
        </p>
      ) : (
        <p className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere] sm:text-sm">
          <span className="font-medium text-foreground tabular-nums">
            {absenceLabel}.
          </span>{" "}
          Instructor-confirmed total course hours have not been set for this
          class yet.
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        {AF_REVIEW_DISCLAIMER}
      </p>
    </section>
  );
}

function ScannableMeetingList({
  flaggedEntries,
  allEntries,
  isDesktop,
  selection,
  onSelectEntry,
  onClearSelection,
  classTitle,
  contacts,
  legacyContact,
}: {
  flaggedEntries: readonly StudentMeetingEntry[];
  allEntries: readonly StudentMeetingEntry[];
  isDesktop: boolean;
  selection: DetailSelection | null;
  onSelectEntry: (selection: DetailSelection, entryDate: string) => void;
  onClearSelection: () => void;
  classTitle: string;
  contacts: readonly StudentContactRow[];
  legacyContact: string | null;
}) {
  const showingFlagged = flaggedEntries.length > 0;
  const rows = showingFlagged ? flaggedEntries : allEntries.slice(0, 8);
  const heading = showingFlagged ? "Absences & lates" : "Recent meetings";

  return (
    <section
      aria-label={heading}
      className="beadle-card grid min-w-0 gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          {heading}
        </h2>
        {rows.length > 0 && (
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {rows.length}
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-[var(--radius-inner)] border border-border-subtle bg-card px-3.5 py-4 text-center">
          <p className="text-sm font-medium text-foreground">
            No meetings recorded yet
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Your attendance will appear here once your beadle publishes a class
            session.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {rows.map((entry) => {
            const triggerKey = `list-${entry.meeting.id}`;
            const isSelected = selection?.triggerKey === triggerKey;
            const modalityLabel = entry.meeting.modality
              ? modalityLabels[entry.meeting.modality]
              : null;
            const subtitleParts = [
              modalityLabel,
              formatMeetingTimeRange(entry.meeting),
              entry.corrections.length > 0 ? "Corrected" : null,
            ].filter(Boolean);

            const rowButton = (
              <button
                type="button"
                aria-expanded={isSelected}
                onClick={() => {
                  if (!isDesktop) {
                    onSelectEntry(
                      {
                        triggerKey,
                        dateKey: entry.meeting.local_date,
                        entries: [entry],
                      },
                      entry.meeting.local_date,
                    );
                  }
                }}
                className={cn(
                  "flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-inner)] px-2 py-2.5 text-left select-none motion-safe:transition-[transform,background-color] motion-safe:duration-150 motion-safe:active:scale-[0.99] can-hover:hover:bg-secondary/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  isSelected && "bg-secondary/80",
                )}
              >
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate text-sm font-semibold text-foreground tabular-nums">
                    {formatMeetingDate(entry.meeting.local_date)}
                  </span>
                  <span className="truncate text-xs text-muted-foreground tabular-nums">
                    {subtitleParts.join(" · ")}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <MarkBadge mark={entry.status} />
                  {entry.excused && (
                    <Badge variant="brand" className="text-[11px]">
                      Excused
                    </Badge>
                  )}
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 text-muted-foreground"
                  />
                </span>
              </button>
            );

            return (
              <li key={entry.meeting.id} className="py-0.5 first:pt-0 last:pb-0">
                {isDesktop ? (
                  <DesktopDetailPopover
                    open={isSelected}
                    onOpenChange={(open) => {
                      if (open) {
                        onSelectEntry(
                          {
                            triggerKey,
                            dateKey: entry.meeting.local_date,
                            entries: [entry],
                          },
                          entry.meeting.local_date,
                        );
                      } else {
                        onClearSelection();
                      }
                    }}
                    dateKey={entry.meeting.local_date}
                    entries={[entry]}
                    classTitle={classTitle}
                    contacts={contacts}
                    legacyContact={legacyContact}
                    align="end"
                  >
                    {rowButton}
                  </DesktopDetailPopover>
                ) : (
                  rowButton
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function StudentDashboard({
  userId,
  classId,
  embedded = false,
}: {
  userId: string;
  classId: string;
  embedded?: boolean | undefined;
}) {
  const classesQuery = useClassesData(userId);
  const attendanceQuery = useAttendanceQuery(userId, classId);
  const isDesktop = useIsDesktopSm();

  const [customMonth, setCustomMonth] = useState<Date | null>(null);
  const [selection, setSelection] = useState<DetailSelection | null>(null);

  const classRow = classesQuery.data?.classes.find((row) => row.id === classId);
  const patterns = resolveSchedulePatterns(
    classesQuery.data,
    attendanceQuery.data,
    classId,
  );

  const isInitialLoading =
    (!classesQuery.data && classesQuery.isPending) ||
    (!attendanceQuery.data && attendanceQuery.isPending);

  const hasFatalError =
    (!classesQuery.data && classesQuery.isError) ||
    (!attendanceQuery.data && attendanceQuery.isError);

  if (classesQuery.data && !classRow) {
    return (
      <section className="grid gap-4" data-class={classId}>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/classes" aria-label="Back to classes">
              <ArrowLeft aria-hidden="true" className="size-5" />
            </Link>
          </Button>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Class unavailable
          </h1>
        </div>
        <div className="beadle-card grid gap-3">
          <p className="text-sm text-muted-foreground">
            You do not have access to this class, or it does not exist.
          </p>
          <Button variant="outline" className="justify-self-start" asChild>
            <Link to="/classes">Back to classes</Link>
          </Button>
        </div>
      </section>
    );
  }

  const classTitle = classRow?.title ?? "My attendance";
  const subtitle = classRow ? formatClassSubtitle(classRow) : "";

  const projection = attendanceQuery.data
    ? resolveStudentProjection(
        userId,
        classId,
        classesQuery.data,
        attendanceQuery.data,
        classRow?.total_course_minutes ?? null,
      )
    : null;

  const displayedMonth =
    customMonth ??
    defaultCalendarMonth(
      projection?.entries ?? [],
      attendanceQuery.data?.serverTime,
    );

  const parsedServer = attendanceQuery.data?.serverTime
    ? new Date(attendanceQuery.data.serverTime)
    : undefined;
  const todayKey =
    parsedServer && !Number.isNaN(parsedServer.getTime())
      ? localToday(parsedServer)
      : localToday();

  return (
    <section className="flex min-w-0 flex-col gap-4" data-class={classId}>
      {!embedded && (
        <header className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 shrink-0"
            asChild
          >
            <Link to="/classes" aria-label="Back to classes">
              <ArrowLeft aria-hidden="true" className="size-5" />
            </Link>
          </Button>

          <div className="grid min-w-0 gap-1 pt-1">
            {classRow ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl leading-snug font-semibold tracking-tight text-balance sm:text-2xl">
                    {classRow.title}
                  </h1>
                  {classRow.record_kind === "synthetic_beta" && (
                    <Badge variant="secondary">Beta practice</Badge>
                  )}
                  {classRow.archived_at && (
                    <Badge variant="outline">Archived</Badge>
                  )}
                </div>
                {subtitle && (
                  <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                    {subtitle}
                  </p>
                )}
                {classRow.delete_after && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Scheduled deletion:{" "}
                    {formatCalendarDate(classRow.delete_after)} (Asia/Manila)
                  </p>
                )}
              </>
            ) : (
              <div className="grid gap-1.5" aria-hidden="true">
                <Skeleton className="h-6 w-48 sm:w-64" />
                <Skeleton className="h-4 w-36 sm:w-48" />
              </div>
            )}

            {patterns.length > 0 && (
              <div
                aria-label="Class schedule"
                className="mt-0.5 flex flex-wrap gap-1.5"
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
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Refresh attendance"
          title="Refresh attendance"
          disabled={attendanceQuery.isFetching}
          onClick={() => {
            void classesQuery.refetch();
            void attendanceQuery.refetch();
          }}
        >
          <RefreshCw
            aria-hidden="true"
            className={cn(
              "size-4",
              attendanceQuery.isFetching && "motion-safe:animate-spin",
            )}
          />
        </Button>
      </header>
      )}

      {hasFatalError ? (
        <Alert variant="destructive" role="alert" className="grid gap-3">
          <p>Attendance could not be loaded right now.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => {
              void classesQuery.refetch();
              void attendanceQuery.refetch();
            }}
          >
            <RefreshCw aria-hidden="true" className="size-3.5" />
            Try again
          </Button>
        </Alert>
      ) : isInitialLoading || !projection ? (
        <>
          <p role="status" className="sr-only">
            Loading your attendance…
          </p>
          <MetricTilesSkeleton />
          <Skeleton
            aria-hidden="true"
            className="h-[23rem] w-full rounded-[var(--radius-outer)]"
          />
          <Skeleton
            aria-hidden="true"
            className="h-36 w-full rounded-[var(--radius-outer)]"
          />
        </>
      ) : (
        <>
          {attendanceQuery.isError && (
            <Alert variant="warning" role="status">
              Connection issue. Showing your last confirmed attendance.
            </Alert>
          )}

          <MetricTiles metrics={projection.metrics} />

          <StudentAfIndicatorCard af={projection.afIndicator} />

          <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] lg:items-start">
            <StudentMonthCalendar
              month={displayedMonth}
              onMonthChange={(next) => {
                setSelection(null);
                setCustomMonth(next);
              }}
              todayKey={todayKey}
              byDate={projection.byDate}
              hasUnknown={projection.hasUnknown}
              isDesktop={isDesktop}
              selection={selection}
              onSelect={(next) => setSelection(next)}
              onClearSelection={() => setSelection(null)}
              classTitle={classTitle}
              contacts={projection.contacts}
              legacyContact={projection.legacyContact}
            />

            <ScannableMeetingList
              flaggedEntries={projection.flaggedEntries}
              allEntries={projection.entries}
              isDesktop={isDesktop}
              selection={selection}
              onSelectEntry={(next, entryDate) => {
                setCustomMonth(startOfMonth(parseLocalDate(entryDate)));
                setSelection(next);
              }}
              onClearSelection={() => setSelection(null)}
              classTitle={classTitle}
              contacts={projection.contacts}
              legacyContact={projection.legacyContact}
            />
          </div>

          <MobileDetailDrawer
            open={!isDesktop && selection !== null}
            onOpenChange={(open) => {
              if (!open) setSelection(null);
            }}
            dateKey={selection?.dateKey ?? null}
            entries={selection?.entries ?? []}
            classTitle={classTitle}
            contacts={projection.contacts}
            legacyContact={projection.legacyContact}
          />
        </>
      )}
    </section>
  );
}
