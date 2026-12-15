import { ActionIcon } from "@/components/ui/action-icon";
import { useActionFeedback } from "@/lib/use-action-feedback";
import { useContext, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  Clock,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type {
  ClassRecord,
  ClassesGateway,
  Enrollment,
  Invite,
  JoinRequest,
  WorkspaceData,
} from "./gateway";
import { createInviteToken, reviewRoster } from "./policy";
import { clearInviteIntent, readInviteIntent } from "./invite-intent";
import { ClassesContext } from "./context";
import { useClassCommand } from "./use-command";
import {
  ArchiveClass,
  ClassDetailsForm,
  disclosureSummaryClassName,
  RosterEntryActions,
  RosterList,
  selectFieldClassName,
} from "./record-management";
import {
  AttendanceSettings,
  AttendanceWorkspace,
} from "@/features/attendance/workspace";
import { localToday } from "@/features/attendance/model";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useVerificationPaused } from "@/features/auth/context";

function Feedback({ message }: { message: string }) {
  return message ? (
    <p role="status" className="break-words text-sm text-muted-foreground">
      {message}
    </p>
  ) : null;
}

type ClassSection = "details" | "roster" | "access";
type WorkspaceProps = {
  userId: string;
  view: "attendance" | "classes";
  classId: string | undefined;
  section: ClassSection;
  showClasses: () => void;
  openClass: (id: string, section?: ClassSection) => void;
  openAttendance: (id: string) => void;
};

function classRole(row: ClassRecord, userId: string, canManage: boolean) {
  if (row.main_beadle_id !== userId) return "Student";
  return canManage ? "Main beadle" : "Management access disabled";
}

function roleBadgeVariant(row: ClassRecord, userId: string, canManage: boolean) {
  if (row.main_beadle_id !== userId) return "secondary" as const;
  return canManage ? ("brand" as const) : ("destructive" as const);
}

function currentEnrollment(row: Enrollment, today: string) {
  return row.eligible_until === null || row.eligible_until >= today;
}

export function ClassWorkspace(props: WorkspaceProps) {
  const gateway = useContext(ClassesContext);
  if (!gateway) return <p role="status">Class setup is unavailable.</p>;
  return <Workspace key={props.userId} gateway={gateway} {...props} />;
}

function Workspace({
  gateway,
  userId,
  view,
  classId,
  section,
  showClasses,
  openClass,
  openAttendance,
}: WorkspaceProps & { gateway: ClassesGateway }) {
  const paused = useVerificationPaused();
  const switchSelectId = useId();
  const query = useQuery({
    queryKey: ["classes", userId],
    queryFn: () => gateway.load(userId),
    retry: false,
    enabled: !paused,
    refetchInterval: (current) => {
      const snapshot = current.state.data;
      if (!snapshot) return false;
      // Separate class and request reads can straddle an approval commit.
      const awaitingClass = snapshot.requests.some(
        (request) =>
          request.user_id === userId &&
          (request.state === "pending" ||
            (request.state === "approved" &&
              !snapshot.classes.some((row) => row.id === request.class_id))),
      );
      return awaitingClass ? 10_000 : false;
    },
  });
  const data = query.data;
  if (!data) {
    return query.isError ? (
      <Alert variant="destructive" role="alert" className="grid gap-3 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">
              Class access unavailable
            </h1>
            <AlertDescription>
              Check your connection and retry.
            </AlertDescription>
          </div>
        </div>
        <div>
          <Button onClick={() => void query.refetch()}>
            Retry class access
          </Button>
        </div>
      </Alert>
    ) : (
      <Card className="gap-4">
        <CardHeader>
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-7 w-56" />
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            Loading your classes...
          </p>
        </CardContent>
      </Card>
    );
  }
  const active = data.classes.filter((row) => !row.archived_at);
  const archived = data.classes.filter((row) => row.archived_at);
  const selected = classId
    ? data.classes.find((row) => row.id === classId)
    : undefined;
  const activeClass =
    selected ?? active.find((row) => row.main_beadle_id === userId) ?? active[0];
  const canCreate =
    data.canCreate && !active.some((row) => row.main_beadle_id === userId);
  const requests = data.requests.filter((row) => row.user_id === userId);
  const hasInvite = Boolean(readInviteIntent());

  return (
    <section
      className="grid min-w-0 gap-4 sm:gap-6"
      aria-label={view === "classes" ? "Your classes" : "Attendance workspace"}
    >
      {query.isError && (
        <Alert variant="warning" role="alert">
          <AlertDescription className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Class refresh failed. Showing the last confirmed access. Reconnect
              and refresh before publishing.
            </span>
          </AlertDescription>
        </Alert>
      )}
      {classId && !selected ? (
        <Card>
          <CardHeader>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {query.isFetching ? "Loading class..." : "Class unavailable"}
            </h1>
            {!query.isFetching && (
              <CardDescription>
                Choose a class you have access to or refresh the list.
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            <Button onClick={showClasses}>View classes</Button>
          </CardContent>
        </Card>
      ) : view === "attendance" ? (
        activeClass ? (
          <>
            <Card className="py-4 sm:py-5">
              <CardContent className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={roleBadgeVariant(
                        activeClass,
                        userId,
                        data.canCreate,
                      )}
                    >
                      {classRole(activeClass, userId, data.canCreate)}
                    </Badge>
                    {activeClass.archived_at && (
                      <Badge variant="outline">Archived</Badge>
                    )}
                  </div>
                  <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                    {activeClass.title}
                  </h1>
                  <p className="break-words text-sm text-muted-foreground">
                    {activeClass.code} · {activeClass.section} ·{" "}
                    {activeClass.term}
                  </p>
                </div>
                {data.classes.length > 1 && (
                  <div className="grid w-full min-w-0 gap-1.5 sm:w-72">
                    <Label htmlFor={switchSelectId}>Switch class</Label>
                    <select
                      id={switchSelectId}
                      className={selectFieldClassName}
                      value={activeClass.id}
                      onChange={(event) => openAttendance(event.target.value)}
                    >
                      {active.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.title} · {row.section} (
                          {classRole(row, userId, data.canCreate)})
                        </option>
                      ))}
                      {archived.length > 0 && (
                        <optgroup label="Archived">
                          {archived.map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.title} · {row.section}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                )}
              </CardContent>
            </Card>
            <AttendanceWorkspace
              key={activeClass.id}
              userId={userId}
              classId={activeClass.id}
              title={
                activeClass.code +
                " " +
                activeClass.section +
                " · " +
                activeClass.title
              }
              manager={data.canCreate && activeClass.main_beadle_id === userId}
              readOnly={Boolean(activeClass.archived_at)}
            />
          </>
        ) : (
          <Card className="items-center py-10 text-center">
            <CardContent className="flex max-w-md flex-col items-center gap-4">
              <div className="flex size-12 items-center justify-center rounded-full bg-brand-tint text-brand-text">
                <CalendarRange className="size-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                  Attendance
                </h1>
                <p className="text-sm text-muted-foreground">
                  {archived.length
                    ? "Open an archived class to view past attendance."
                    : "Join or create a class to view attendance."}
                </p>
              </div>
              <Button onClick={showClasses}>View classes</Button>
            </CardContent>
          </Card>
        )
      ) : selected ? (
        <ClassManagement
          key={selected.id}
          {...{
            gateway,
            userId,
            data,
            section,
            showClasses,
            openClass,
            openAttendance,
          }}
          selected={selected}
        />
      ) : (
        <>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Classes
              </h1>
              <p className="text-sm text-muted-foreground">
                Open attendance, manage your roster, or join a class with a
                private invitation.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
            >
              <RefreshCw
                className={
                  query.isFetching
                    ? "size-4 motion-safe:animate-spin"
                    : "size-4"
                }
                aria-hidden="true"
              />
              {query.isFetching ? "Refreshing classes..." : "Refresh classes"}
            </Button>
          </header>
          {active.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {active.map((row) => (
                <ClassCard
                  key={row.id}
                  {...{ row, userId, openClass, openAttendance }}
                  canManage={data.canCreate}
                />
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="flex items-center gap-3 text-sm text-muted-foreground">
                <BookOpen className="size-4 shrink-0" aria-hidden="true" />
                <span>No active classes yet.</span>
              </CardContent>
            </Card>
          )}
          {canCreate && (
            <details
              className="beadle-disclosure group"
              open={!active.length && !hasInvite}
            >
              <summary className={disclosureSummaryClassName}>
                Create a class
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <Plus className="size-4 text-primary" aria-hidden="true" />
                  <ChevronDown
                    className="size-4 motion-safe:transition-transform motion-safe:duration-150 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </span>
              </summary>
              <div className="p-4 sm:p-5">
                <ClassDetailsForm
                  {...{ gateway, userId }}
                  onCreated={(id) => openClass(id, "roster")}
                />
              </div>
            </details>
          )}
          <details
            className="beadle-disclosure group"
            open={hasInvite || (!active.length && !canCreate)}
          >
            <summary className={disclosureSummaryClassName}>
              Join a class
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <KeyRound className="size-4 text-primary" aria-hidden="true" />
                <ChevronDown
                  className="size-4 transition-transform duration-150 group-open:rotate-180"
                  aria-hidden="true"
                />
              </span>
            </summary>
            <div className="p-4 sm:p-5">
              <JoinClass {...{ gateway, userId }} />
            </div>
          </details>
          {requests.length > 0 && (
            <section
              className="flex min-w-0 flex-col gap-4 rounded-[var(--radius-outer)] bg-surface-raised p-5 text-foreground shadow-raised sm:p-6"
              aria-label="Your join requests"
            >
              <div className="space-y-1">
                <h2 className="text-lg font-semibold tracking-tight">
                  Your join requests
                </h2>
                <p className="text-sm text-muted-foreground">
                  Status updates automatically while main-beadle review is
                  pending.
                </p>
              </div>
              <ul className="divide-y divide-border-subtle">
                {requests.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
                      {row.roster_name}
                    </span>
                    {row.state === "approved" ? (
                      <Badge
                        variant="outline"
                        className="border-present/30 bg-present-surface text-present"
                      >
                        <CheckCircle2 aria-hidden="true" />
                        Approved
                      </Badge>
                    ) : row.state === "denied" ? (
                      <Badge variant="destructive">
                        Denied or closed. Contact your main beadle.
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-late/35 bg-late-surface text-late"
                      >
                        <Clock aria-hidden="true" />
                        Pending main-beadle review
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {archived.length > 0 && (
            <details className="beadle-disclosure group">
              <summary className={disclosureSummaryClassName}>
                Archived classes
                <ChevronDown
                  className="size-4 text-muted-foreground motion-safe:transition-transform motion-safe:duration-150 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
                {archived.map((row) => (
                  <ClassCard
                    key={row.id}
                    {...{ row, userId, openClass, openAttendance }}
                    canManage={data.canCreate}
                  />
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function ClassCard({
  row,
  userId,
  canManage,
  openClass,
  openAttendance,
}: Pick<WorkspaceProps, "userId" | "openClass" | "openAttendance"> & {
  row: ClassRecord;
  canManage: boolean;
}) {
  return (
    <article className="flex min-w-0 flex-col justify-between gap-4 rounded-[var(--radius-outer)] bg-surface-raised p-5 text-foreground shadow-raised sm:p-6">
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={roleBadgeVariant(row, userId, canManage)}>
            {classRole(row, userId, canManage)}
          </Badge>
          {row.archived_at && <Badge variant="outline">Archived</Badge>}
        </div>
        <h2 className="break-words text-lg font-semibold tracking-tight">
          {row.title}
        </h2>
        <p className="text-sm text-muted-foreground">
          {row.code} · {row.section} · {row.term}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant={row.archived_at ? "outline" : "default"}
          onClick={() => openAttendance(row.id)}
        >
          {row.archived_at ? "View history" : "Open attendance"}
        </Button>
        {row.main_beadle_id === userId && canManage && (
          <Button variant="outline" onClick={() => openClass(row.id)}>
            {row.archived_at ? "Class details" : "Manage class"}
          </Button>
        )}
      </div>
    </article>
  );
}

function ClassManagement({
  gateway,
  userId,
  data,
  selected,
  section,
  showClasses,
  openClass,
  openAttendance,
}: Pick<
  WorkspaceProps,
  "userId" | "section" | "showClasses" | "openClass" | "openAttendance"
> & {
  gateway: ClassesGateway;
  data: WorkspaceData;
  selected: ClassRecord;
}) {
  const classId = selected.id;
  const enrollments = data.enrollments.filter(
    (row) => row.class_id === classId,
  );
  const manager = data.canCreate && selected.main_beadle_id === userId;
  const invites = data.invites.filter((row) => row.class_id === classId);
  const requests = data.requests.filter(
    (row) => row.class_id === classId && row.state === "pending",
  );
  return (
    <>
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" className="-ml-2" onClick={showClasses}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to classes
            </Button>
            <Button variant="outline" onClick={() => openAttendance(classId)}>
              {selected.archived_at ? "View history" : "Open attendance"}
            </Button>
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={roleBadgeVariant(selected, userId, data.canCreate)}>
                {classRole(selected, userId, data.canCreate)}
              </Badge>
              {selected.archived_at && <Badge variant="outline">Archived</Badge>}
            </div>
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {selected.title}
            </h1>
            <p className="text-sm text-muted-foreground">
              {selected.code} · {selected.section} · {selected.term}
            </p>
          </div>
        </CardContent>
      </Card>
      {manager && selected.archived_at && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Archived roster</CardTitle>
          </CardHeader>
          <CardContent>
            <RosterList enrollments={enrollments} />
          </CardContent>
        </Card>
      )}
      {manager && !selected.archived_at && (
        <>
          <nav
            aria-label="Class management"
            className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-[var(--radius-outer)] bg-secondary p-1"
          >
            {(
              [
                ["details", "Details"],
                ["roster", "Roster"],
                ["access", "Invitations and requests"],
              ] as const
            ).map(([target, label]) => {
              const activeTab = section === target;
              return (
                <button
                  key={target}
                  type="button"
                  aria-current={activeTab ? "page" : undefined}
                  onClick={() => openClass(classId, target)}
                  className={
                    activeTab
                      ? "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-inner)] bg-surface-raised px-3.5 py-2 text-sm font-semibold text-foreground shadow-2xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      : "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-inner)] px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  }
                >
                  {label}
                  {target === "access" && requests.length > 0 && (
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full bg-primary"
                    />
                  )}
                </button>
              );
            })}
          </nav>
          {section === "details" && (
            <>
              <ClassDetailsForm {...{ gateway, userId }} current={selected} />
              <AttendanceSettings {...{ classId, userId }} section="contact" />
              <ArchiveClass
                key={selected.revision}
                {...{ gateway, userId, selected, showClasses }}
              />
            </>
          )}
          {section === "roster" && (
            <>
              <RosterEditor
                {...{ gateway, userId, classId, enrollments }}
                rosterRevision={selected.roster_revision}
              />
              <AttendanceSettings {...{ classId, userId }} section="dates" />
            </>
          )}
          {section === "access" && (
            <>
              <JoinRequestReview
                {...{ gateway, userId, requests }}
                enrollments={enrollments.filter((row) =>
                  currentEnrollment(row, localToday()),
                )}
              />
              <InvitePanel {...{ gateway, userId, classId, invites }} />
            </>
          )}
        </>
      )}
    </>
  );
}

function RosterEditor({
  gateway,
  userId,
  classId,
  enrollments,
  rosterRevision,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  enrollments: Enrollment[];
  rosterRevision: number;
}) {
  const [text, setText] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState("");
  const textareaId = useId();
  const action = useClassCommand(gateway, userId);
  const review = reviewRoster(text);
  const today = localToday();
  const current = enrollments.filter((row) => currentEnrollment(row, today));
  const past = enrollments.filter((row) => !currentEnrollment(row, today));
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
            Roster names
          </h2>
          <CardDescription>
            Enrollment IDs stay stable without registration. No school IDs or
            app account are required. Use one name per line.
          </CardDescription>
        </div>
        <Badge variant="brand" className="tabular-nums">
          <Users aria-hidden="true" />
          {current.length} active
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <RosterEntryActions
          {...{ gateway, userId, classId, enrollments, rosterRevision }}
        />
        <details className="beadle-disclosure group border border-border">
          <summary className={disclosureSummaryClassName}>
            Roster ({current.length})
            <ChevronDown
              className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="px-4 py-3">
            <RosterList enrollments={current} />
          </div>
        </details>
        {past.length > 0 && (
          <details className="beadle-disclosure group border border-border">
            <summary className={disclosureSummaryClassName}>
              Past enrollments ({past.length})
              <ChevronDown
                className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="px-4 py-3">
              <RosterList enrollments={past} />
            </div>
          </details>
        )}
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!acknowledged) return;
            setError(review.error ?? "");
            if (!review.error) setReviewed(true);
          }}
        >
          <div className="flex flex-col gap-2.5 rounded-[var(--radius-inner)] border border-border bg-secondary/45 p-4 text-sm">
            <h3 className="flex items-center gap-2 font-semibold text-foreground">
              <ShieldCheck
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              Before adding names
            </h3>
            <p className="text-muted-foreground">
              Confirm you may store student names here and give classmates the
              privacy notice, including anyone who will not sign in. Keep class
              list and invitation details private. Correct errors and report
              disclosures.
            </p>
            <a
              href="/privacy"
              className="inline-flex min-h-11 w-fit items-center font-medium text-brand-text underline"
              onClick={(event) => {
                if (!allowAttendanceNavigation()) event.preventDefault();
              }}
            >
              Read the privacy and data-use notice
            </a>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-medium text-foreground">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={acknowledged}
                onChange={(event) => {
                  setAcknowledged(event.target.checked);
                  setReviewed(false);
                }}
              />
              I have read and will follow the class list rules.
            </label>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={textareaId}>
              Add or paste student names
            </Label>
            <Textarea
              id={textareaId}
              rows={5}
              disabled={!acknowledged}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setReviewed(false);
                setError("");
              }}
              maxLength={12100}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="outline"
              disabled={action.busy || !acknowledged}
            >
              Review names
            </Button>
          </div>
        </form>
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {reviewed && (
          <div className="flex flex-col gap-3 rounded-[var(--radius-inner)] border border-primary/25 bg-brand-tint/45 p-4">
            <h3 className="text-sm font-semibold text-foreground tabular-nums">
              Review {review.names.length} new enrollments
            </h3>
            <ol className="list-inside list-decimal space-y-1 text-sm tabular-nums">
              {review.names.map((name, index) => (
                <li key={index} className="min-w-0 [overflow-wrap:anywhere]">{name}</li>
              ))}
            </ol>
            {review.duplicates.length > 0 && (
              <Alert variant="warning" role="note">
                <AlertDescription>
                  Repeated names: {review.duplicates.join(", ")}. Each line
                  creates a separate enrollment. Check that these are different
                  people.
                </AlertDescription>
              </Alert>
            )}
            <div>
              <Button
                disabled={action.busy || !acknowledged}
                onClick={() => {
                  if (!acknowledged) return;
                  void action
                    .run("add_roster", { class_id: classId, names: review.names })
                    .then((result) => {
                      if (result) {
                        setText("");
                        setReviewed(false);
                      }
                    });
                }}
              >
                {action.busy ? "Waiting..." : "Confirm add enrollments"}
              </Button>
            </div>
          </div>
        )}
        <Feedback message={action.message} />
      </CardContent>
    </Card>
  );
}

function JoinClass({
  gateway,
  userId,
}: {
  gateway: ClassesGateway;
  userId: string;
}) {
  const [token, setToken] = useState(() => readInviteIntent() ?? "");
  const [name, setName] = useState("");
  const fieldPrefix = useId();
  const action = useClassCommand(gateway, userId);
  return (
    <Card className="py-0">
      <form
        className="flex flex-col gap-4 p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void action
            .run("request_join", {
              token: token.trim(),
              roster_name: name.trim(),
            })
            .then((result) => {
              if (result) {
                clearInviteIntent();
                setToken("");
                setName("");
              }
            });
        }}
      >
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
            Request class access
          </h2>
          <p className="text-sm text-muted-foreground">
            Submit the name on your roster. Your main beadle verifies who you
            are and selects your enrollment. A Google display name alone does
            not establish identity. You cannot browse classmates.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={`${fieldPrefix}-token`}>
              Private invitation token
            </Label>
            <Input
              id={`${fieldPrefix}-token`}
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              required
              pattern="[a-f0-9]{64}"
              maxLength={64}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${fieldPrefix}-name`}>Your roster name</Label>
            <Input
              id={`${fieldPrefix}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={120}
              autoComplete="name"
            />
          </div>
        </div>
        <div>
          <Button type="submit" disabled={action.busy}>
            {action.busy ? "Waiting..." : "Submit access request"}
          </Button>
        </div>
        <Feedback message={action.message} />
      </form>
    </Card>
  );
}

function JoinRequestReview({
  gateway,
  userId,
  requests,
  enrollments,
}: {
  gateway: ClassesGateway;
  userId: string;
  requests: JoinRequest[];
  enrollments: Enrollment[];
}) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
          Review join requests
        </h2>
        <CardDescription>
          Confirm the person's identity through your existing class process.
          Names may repeat. Select the correct stable enrollment explicitly.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {requests.length ? (
          requests.map((request) => (
            <RequestReview
              key={`${request.id}-${request.revision}`}
              gateway={gateway}
              userId={userId}
              request={request}
              enrollments={enrollments}
            />
          ))
        ) : (
          <p className="text-sm text-muted-foreground">No pending requests.</p>
        )}
      </CardContent>
    </Card>
  );
}

function RequestReview({
  gateway,
  userId,
  request,
  enrollments,
}: {
  gateway: ClassesGateway;
  userId: string;
  request: JoinRequest;
  enrollments: Enrollment[];
}) {
  const [enrollment, setEnrollment] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const selectId = useId();
  const action = useClassCommand(gateway, userId);
  const review = (decision: "approved" | "denied") =>
    action.run("review_join", {
      request_id: request.id,
      enrollment_id: decision === "approved" ? enrollment : null,
      decision,
      revision: request.revision,
    });
  return (
    <form
      className="flex flex-col gap-4 rounded-[var(--radius-inner)] border border-border bg-card p-4 shadow-2xs sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (confirmed && enrollment) void review("approved");
      }}
    >
      <div className="space-y-1">
        <p className="min-w-0 text-sm [overflow-wrap:anywhere]">
          Claimed roster name:{" "}
          <strong className="font-semibold">{request.roster_name}</strong>
        </p>
        <p className="break-all font-mono text-xs text-muted-foreground">
          Account reference: {request.user_id}
        </p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={selectId}>Enrollment to link</Label>
        <select
          id={selectId}
          className={selectFieldClassName}
          value={enrollment}
          onChange={(event) => {
            setEnrollment(event.target.value);
            setConfirmed(false);
          }}
          required
        >
          <option value="">Choose after verifying identity</option>
          {enrollments
            .filter(
              (row) =>
                !row.linked_user_id || row.linked_user_id === request.user_id,
            )
            .map((row) => (
              <option key={row.id} value={row.id}>
                {row.roster_name} · {row.id}
              </option>
            ))}
        </select>
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
        <input
          className="mt-0.5 size-5 shrink-0 accent-primary"
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        <span>
          I independently confirmed this account belongs to the selected roster
          member.
        </span>
      </label>
      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          disabled={action.busy || !confirmed || !enrollment}
        >
          Approve account link
        </Button>
        <Button
          variant="outline"
          disabled={action.busy}
          onClick={() => {
            void review("denied");
          }}
        >
          Deny request
        </Button>
      </div>
      <Feedback message={action.message} />
    </form>
  );
}

function InvitePanel({
  gateway,
  userId,
  classId,
  invites,
}: {
  gateway: ClassesGateway;
  userId: string;
  classId: string;
  invites: Invite[];
}) {
  const action = useClassCommand(gateway, userId);
  const [hours, setHours] = useState("24");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useActionFeedback();
  const [copyMessage, setCopyMessage] = useState("");
  const pendingToken = useRef<string | null>(null);
  const hoursId = useId();
  const linkId = useId();
  return (
    <Card>
      <CardHeader>
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight sm:text-xl">
          <Link2 className="size-4 text-primary" aria-hidden="true" />
          Private join invitations
        </h2>
        <CardDescription>
          A link permits an access request only. Share it privately; it never
          grants automatic access or exposes the roster.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const token = pendingToken.current ?? createInviteToken();
            pendingToken.current = token;
            void action
              .run("create_invite", {
                class_id: classId,
                token,
                expires_hours: Number(hours),
              })
              .then((result) => {
                if (result) {
                  setLink(`${window.location.origin}/#join=${token}`);
                  pendingToken.current = null;
                }
              });
          }}
        >
          <div className="grid w-full gap-1.5 sm:w-48">
            <Label htmlFor={hoursId}>Expires after hours</Label>
            <Input
              id={hoursId}
              type="number"
              min={1}
              max={168}
              step={1}
              value={hours}
              onChange={(event) => setHours(event.target.value)}
              required
              className="tabular-nums"
            />
          </div>
          <Button type="submit" disabled={action.busy}>
            {action.busy ? "Waiting..." : "Create private invitation"}
          </Button>
        </form>
        {link && (
          <div className="flex flex-col gap-3 rounded-[var(--radius-inner)] border border-primary/25 bg-brand-tint/60 p-4">
            <div className="grid gap-1.5">
              <Label htmlFor={linkId}>
                Copy this private link before leaving
              </Label>
              <Textarea
                id={linkId}
                readOnly
                value={link}
                rows={3}
                className="font-mono"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setCopied(false);
                  if (!navigator.clipboard) {
                    setCopyMessage(
                      "Copy unavailable. Select and copy the link above.",
                    );
                    return;
                  }
                  void navigator.clipboard.writeText(link).then(
                    () => {
                      setCopied(true);
                      setCopyMessage("Copied private invitation.");
                      toast.success("Private invitation copied.");
                    },
                    () =>
                      setCopyMessage(
                        "Copy unavailable. Select and copy the link above.",
                      ),
                  );
                }}
              >
                <ActionIcon active={copied} className="size-4" />
                Copy private link
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setCopied(false);
                  setLink("");
                  setCopyMessage("");
                }}
              >
                Hide private link
              </Button>
            </div>
            <Feedback message={copyMessage} />
          </div>
        )}
        {invites.length > 0 && (
          <ul className="divide-y divide-border-subtle rounded-[var(--radius-inner)] border border-border px-4">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="tabular-nums">
                    Expires {new Date(invite.expires_at).toLocaleString()}
                  </span>
                  <Badge variant={invite.revoked_at ? "destructive" : "brand"}>
                    {invite.revoked_at ? "Revoked" : "Not revoked"}
                  </Badge>
                </div>
                {!invite.revoked_at && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={action.busy}
                    onClick={() => {
                      void action.run("revoke_invite", {
                        invite_id: invite.id,
                      });
                    }}
                  >
                    Revoke invitation
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <Feedback message={action.message} />
      </CardContent>
    </Card>
  );
}
