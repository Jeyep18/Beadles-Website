import { SelectionIndicator } from "@/components/ui/selection-indicator";
import { useContext, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { APPLY_PATH } from "@/features/apply/apply-intent";
import { cn } from "@/lib/utils";
import { ClassesContext } from "../context";
import type {
  ClassesGateway,
  ClassRecord,
  WorkspaceData,
} from "../gateway";
import { readInviteIntent } from "../invite-intent";
import { JoinClassForm, OwnJoinRequestsList } from "../join/join-form";
import { useDemo } from "@/features/demo/demo-context";
import {
  AtLimitPanel,
  ClassSlotRequestSection,
  CreationPausedNotice,
  formatClassSlotUsage,
  resolveCreateClassState,
  SuspendedAccessNotice,
} from "../access";
import { formatPattern } from "../model";
import {
  classListFor,
  classRole,
  patternsFor,
  useClassesData,
  useLaunchStatus,
} from "../queries";
import {
  formatClassSemester,
  matchesClassFilter,
  type RoleFilter,
  type SemesterFilter,
} from "./home-helpers";

const ROLE_OPTIONS: readonly { value: RoleFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "managing", label: "Managing" },
  { value: "enrolled", label: "Enrolled" },
];

export function ClassesHomePage({ userId }: { userId: string }) {
  const gateway = useContext(ClassesContext);
  if (!gateway) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Class access is unavailable.
      </p>
    );
  }
  return <ClassesHomeBody key={userId} gateway={gateway} userId={userId} />;
}

function ManagerAccessClosedBanner() {
  return (
    <Alert
      role="status"
      className="grid min-w-0 gap-1 border-primary/25 bg-brand-tint/35"
    >
      <AlertTitle className="mb-0 text-sm font-semibold text-foreground">
        Beadle manager access is currently paused
      </AlertTitle>
      <AlertDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
        Class management and new approvals are temporarily paused. Student
        classes and published attendance history remain available.
      </AlertDescription>
    </Alert>
  );
}

function BeadleBetaPrompt({ data }: { data: WorkspaceData }) {
  if (data.canCreate) return null;
  if (data.application) {
    return (
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-muted-foreground">
        <span className="min-w-0 [overflow-wrap:anywhere]">
          Beadle access request:{" "}
          <strong className="font-semibold text-foreground">
            {data.application.status === "pending"
              ? "Pending review"
              : data.application.status === "approved"
                ? "Approved"
                : "Not approved"}
          </strong>
        </span>
        <Link
          to={APPLY_PATH}
          className="inline-flex min-h-11 items-center gap-1 font-medium text-brand-text underline underline-offset-4"
        >
          <span>View status</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border-subtle pt-3 text-xs text-muted-foreground">
      <span className="min-w-0">Class beadle?</span>
      <Link
        to={APPLY_PATH}
        className="inline-flex min-h-11 items-center gap-1 font-medium text-brand-text underline underline-offset-4"
      >
        <span>Request beadle access</span>
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

function ClassesHomeBody({
  gateway,
  userId,
}: {
  gateway: ClassesGateway;
  userId: string;
}) {
  const query = useClassesData(userId);
  const demo = useDemo();
  const launchStatus = useLaunchStatus({ enabled: !demo });
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [semesterFilter, setSemesterFilter] = useState<SemesterFilter>("all");
  const [archivedOpen, setArchivedOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const data = query.data;

  if (!data) {
    if (query.isError) {
      return (
        <Alert
          variant="destructive"
          role="alert"
          className="grid min-w-0 gap-3 p-4 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 space-y-1">
              <h1 className="text-xl font-semibold tracking-tight">
                Class access unavailable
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
      <section className="grid min-w-0 gap-5" aria-busy="true">
        <div className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Classes
          </h1>
          <Skeleton className="h-11 w-32" />
        </div>
        <div className="grid min-w-0 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Skeleton className="h-11 w-full sm:min-w-52 sm:flex-1" />
          <Skeleton className="h-11 w-full sm:w-56" />
          <Skeleton className="h-11 w-full sm:w-40" />
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Skeleton className="h-[152px] w-full rounded-[var(--radius-outer)]" />
          <Skeleton className="h-[152px] w-full rounded-[var(--radius-outer)]" />
          <Skeleton className="h-[152px] w-full rounded-[var(--radius-outer)]" />
          <Skeleton className="h-[152px] w-full rounded-[var(--radius-outer)]" />
        </div>
        <p role="status" className="sr-only">
          Loading classes...
        </p>
      </section>
    );
  }

  const ownRequests = data.requests.filter((req) => req.user_id === userId);
  const hasInvite = Boolean(readInviteIntent());
  const access = resolveCreateClassState(userId, data, launchStatus.data);
  const showCreateAction = !demo && access.canStartCreate;
  const showApplyPrompt =
    !demo &&
    (access.state === "apply-instead" ||
      (access.state === "access-paused" &&
        !data.canCreate &&
        ((data.managerAccess?.status ?? "none") === "none" ||
          (data.managerAccess?.status === "active" &&
            data.application?.status === "approved"))));

  // Empty state when the user belongs to 0 classes
  if (data.classes.length === 0) {
    return (
      <section className="grid min-w-0 gap-5">
        <header className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Classes
          </h1>
          {showCreateAction && (
            <Button asChild variant="secondary" size="sm">
              <Link to="/classes/new">
                <Plus className="size-4 text-brand-text" aria-hidden="true" />
                Create class
              </Link>
            </Button>
          )}
        </header>

        {query.isError && <RefreshWarning />}
        {access.state === "access-paused" && <ManagerAccessClosedBanner />}
        {!demo && access.state === "suspended" && <SuspendedAccessNotice />}
        {!demo && access.state === "creation-paused" && (
          <CreationPausedNotice isActiveManager={access.isActiveManager} />
        )}

        <div className="grid min-h-[320px] min-w-0 content-start gap-4">
          <Card className="mx-auto w-full max-w-xl min-w-0">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div className="grid min-w-0 gap-1">
                <CardTitle className="text-lg">Join a class</CardTitle>
                <CardDescription>
                  Enter the 6-character code from your beadle and your name as
                  listed on the official class list.
                </CardDescription>
              </div>
              <img
                src="/mascot/kiko-empty.png"
                alt=""
                width={64}
                height={64}
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
                className="size-16 shrink-0 rounded-[var(--radius-inner)] object-contain select-none"
              />
            </CardHeader>
            <CardContent className="grid min-w-0 gap-4">
              {hasInvite && (
                <Alert variant="default" role="status">
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                    <span>You have an active class invitation link.</span>
                    <Link
                      to="/join"
                      className="font-semibold text-brand-text underline"
                    >
                      Continue with invitation link
                    </Link>
                  </AlertDescription>
                </Alert>
              )}

              <JoinClassForm gateway={gateway} userId={userId} compact />

              {showCreateAction ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-4 text-sm text-muted-foreground">
                  <span>Setting up attendance for a section?</span>
                  <Button asChild variant="outline" size="sm">
                    <Link to="/classes/new">Create a class</Link>
                  </Button>
                </div>
              ) : showApplyPrompt ? (
                <BeadleBetaPrompt data={data} />
              ) : null}
            </CardContent>
          </Card>

          <div className="mx-auto w-full max-w-xl min-w-0">
            <OwnJoinRequestsList requests={ownRequests} classes={data.classes} />
          </div>
        </div>
      </section>
    );
  }

  const activeClasses = data.classes.filter((row) => !row.archived_at);
  const archivedClasses = data.classes.filter((row) => Boolean(row.archived_at));

  const matchesRole = (row: ClassRecord) => {
    const role = classRole(row, userId, data);
    if (roleFilter === "managing") return role === "manager";
    if (roleFilter === "enrolled") return role === "student";
    return true;
  };

  const filteredActive = activeClasses.filter(
    (row) => matchesRole(row) && matchesClassFilter(row, search, semesterFilter),
  );
  const managing = filteredActive.filter(
    (row) => classRole(row, userId, data) === "manager",
  );
  const enrolled = filteredActive.filter(
    (row) => classRole(row, userId, data) === "student",
  );

  const filteredArchived = archivedClasses.filter(
    (row) => matchesRole(row) && matchesClassFilter(row, search, semesterFilter),
  );

  const hasFilters =
    search.trim().length > 0 ||
    roleFilter !== "all" ||
    semesterFilter !== "all";

  return (
    <section
      className={cn(
        "grid min-w-0 gap-5",
        showCreateAction && "pb-24 sm:pb-0",
      )}
    >
      <header className="flex min-h-11 min-w-0 items-center justify-between gap-2.5">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Classes
        </h1>
        {/* The public demo has no class codes or class creation. */}
        {!demo && (
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/join">Join class</Link>
            </Button>
            {showCreateAction && (
              <div className="fixed right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 sm:static sm:z-auto">
                <Button
                  asChild
                  size="sm"
                  className="size-14 p-0 shadow-modal sm:h-10 sm:w-auto sm:px-4 sm:shadow-none"
                >
                  <Link to="/classes/new" aria-label="Create class">
                    <Plus className="size-6 sm:size-4" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only">Create class</span>
                  </Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </header>

      {query.isError && <RefreshWarning />}
      {access.state === "access-paused" && <ManagerAccessClosedBanner />}
      {!demo && access.state === "suspended" && <SuspendedAccessNotice />}
      {!demo && access.state === "creation-paused" && access.isActiveManager && (
        <CreationPausedNotice isActiveManager />
      )}

      {/* Compact capsule search + filter bar */}
      <div className="grid min-w-0 gap-2 sm:flex sm:items-center sm:justify-between sm:gap-3">
        <div className="relative min-w-0 sm:flex-1 sm:max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={searchRef}
            type="search"
            enterKeyHint="search"
            aria-label="Search classes"
            placeholder="Search title, code, or section..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="h-10 rounded-full pr-10 pl-10 text-base shadow-2xs [@media(pointer:fine)]:h-10 [@media(pointer:fine)]:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {search.length > 0 && (
            <button
              type="button"
              aria-label="Clear search"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setSearch("");
                searchRef.current?.focus();
              }}
              className="absolute top-1/2 right-0.5 inline-flex size-9 min-h-0 -translate-y-1/2 cursor-pointer before:absolute before:-inset-1 before:content-[''] items-center justify-center rounded-full text-muted-foreground transition-colors can-hover:hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5 sm:flex-none sm:flex-nowrap sm:justify-end sm:gap-2">
          <div
            role="group"
            aria-label="Filter by role"
            className="inline-flex h-11 min-w-0 items-center gap-0.5 rounded-full bg-secondary/80 p-0 sm:h-10 sm:w-auto sm:flex-none sm:p-[3px]"
          >
            {ROLE_OPTIONS.map((option) => {
              const selected = roleFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setRoleFilter(option.value)}
                  className={cn(
                    "relative isolate inline-flex h-full min-h-0 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full px-3 text-xs font-medium whitespace-nowrap transition-colors before:absolute before:inset-x-0 before:-inset-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    selected
                      ? "text-foreground"
                      : "text-muted-foreground can-hover:hover:text-foreground",
                  )}
                >
                  {selected && <SelectionIndicator group="role-filter" />}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          <Select
            value={semesterFilter}
            onValueChange={(val) => setSemesterFilter(val as SemesterFilter)}
          >
            <SelectTrigger
              aria-label="Filter by semester"
              className="h-11 min-h-0 w-auto max-w-[8rem] shrink-0 gap-1.5 rounded-full border-border-subtle bg-card px-3 text-xs font-medium shadow-2xs data-[size=default]:h-11 sm:max-w-none sm:w-36 sm:data-[size=default]:h-10"
            >
              <Calendar
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <SelectValue placeholder="Term" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="all">All terms</SelectItem>
              <SelectItem value="first">First</SelectItem>
              <SelectItem value="second">Second</SelectItem>
              <SelectItem value="intersession">Intersession</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Keep slot usage and at-limit guidance visible even when search/filters hide managed classes */}
      {managing.length === 0 && access.isActiveManager && !demo && (
        <div className="grid min-w-0 gap-3">
          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            {formatClassSlotUsage(access.usedSlots, access.classAllowance)}
          </p>
          {access.state === "at-limit" && (
            <AtLimitPanel
              usedSlots={access.usedSlots}
              classAllowance={access.classAllowance}
              variant="inline"
              requestAction={
                data.capacityRequests !== undefined ? (
                  <ClassSlotRequestSection
                    gateway={gateway}
                    userId={userId}
                    usedSlots={access.usedSlots}
                    classAllowance={access.classAllowance}
                    capacityRequests={data.capacityRequests}
                    capacityRequestsOpen={access.capacityRequestsOpen}
                  />
                ) : undefined
              }
            />
          )}
        </div>
      )}

      {/* Managing section pinned on top */}
      {managing.length > 0 && (
        <section className="beadle-page-enter grid min-w-0 gap-3" aria-label="Managing">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                Managing
              </h2>
              <Badge variant="brand" className="tabular-nums">
                {managing.length}
              </Badge>
            </div>
            {access.isActiveManager && !demo && (
              <p className="text-xs font-medium text-muted-foreground tabular-nums">
                {formatClassSlotUsage(access.usedSlots, access.classAllowance)}
              </p>
            )}
          </div>
          {access.state === "at-limit" && !demo && (
            <AtLimitPanel
              usedSlots={access.usedSlots}
              classAllowance={access.classAllowance}
              variant="inline"
              requestAction={
                data.capacityRequests !== undefined ? (
                  <ClassSlotRequestSection
                    gateway={gateway}
                    userId={userId}
                    usedSlots={access.usedSlots}
                    classAllowance={access.classAllowance}
                    capacityRequests={data.capacityRequests}
                    capacityRequestsOpen={access.capacityRequestsOpen}
                  />
                ) : undefined
              }
            />
          )}
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            {managing.map((row) => (
              <ManagingClassCard key={row.id} row={row} data={data} />
            ))}
          </div>
        </section>
      )}

      {/* Enrolled section below */}
      {enrolled.length > 0 && (
        <section className="beadle-page-enter grid min-w-0 gap-3" aria-label="Enrolled">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Enrolled
            </h2>
            <Badge variant="secondary" className="tabular-nums">
              {enrolled.length}
            </Badge>
          </div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            {enrolled.map((row) => (
              <EnrolledClassCard key={row.id} row={row} data={data} />
            ))}
          </div>
        </section>
      )}

      {/* No active matches */}
      {managing.length === 0 && enrolled.length === 0 && (
        <Card className="min-h-[152px] min-w-0 justify-center">
          <CardContent className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src="/mascot/kiko-empty.png"
                alt=""
                width={56}
                height={56}
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
                className="size-14 shrink-0 rounded-[var(--radius-inner)] object-contain select-none"
              />
              <p className="min-w-0 text-sm text-muted-foreground">
                {hasFilters
                  ? "No active classes match your current search or filters."
                  : "No active classes right now."}
              </p>
            </div>
            {hasFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setRoleFilter("all");
                  setSemesterFilter("all");
                }}
              >
                Reset filters
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Subtle archived disclosure at bottom */}
      {filteredArchived.length > 0 && (
        <Collapsible
          open={archivedOpen}
          onOpenChange={setArchivedOpen}
          className="min-w-0 rounded-[var(--radius-outer)] border border-border-subtle bg-surface-raised"
        >
          <CollapsibleTrigger
            type="button"
            className="flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-outer)] px-4 py-2.5 text-left text-sm font-medium text-muted-foreground transition-colors can-hover:hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className="truncate">Archived classes</span>
              <Badge variant="secondary" className="tabular-nums">
                {filteredArchived.length}
              </Badge>
            </span>
            <ChevronDown
              className={cn(
                "size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-150",
                archivedOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="min-w-0 border-t border-border-subtle p-4">
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              {filteredArchived.map((row) =>
                classRole(row, userId, data) === "manager" ? (
                  <ManagingClassCard
                    key={row.id}
                    row={row}
                    data={data}
                    archived
                  />
                ) : (
                  <EnrolledClassCard
                    key={row.id}
                    row={row}
                    data={data}
                    archived
                  />
                ),
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      {showApplyPrompt && <BeadleBetaPrompt data={data} />}
    </section>
  );
}

function RefreshWarning() {
  return (
    <Alert variant="warning" role="alert">
      <AlertDescription className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          Could not refresh classes. Showing the last confirmed state.
        </span>
      </AlertDescription>
    </Alert>
  );
}

function ManagingClassCard({
  row,
  data,
  archived = false,
}: {
  row: ClassRecord;
  data: WorkspaceData;
  archived?: boolean | undefined;
}) {
  const summary = data.summaries?.find((s) => s.class_id === row.id);
  const patterns = patternsFor(data, row.id);
  const studentCount =
    summary?.student_count ?? classListFor(data, row.id).length;
  const pendingRequests =
    summary?.pending_requests ??
    data.requests.filter(
      (req) => req.class_id === row.id && req.state === "pending",
    ).length;

  return (
    <Link
      to="/classes/$classId"
      params={{ classId: row.id }}
      className="group flex min-w-0 flex-col justify-between gap-3.5 rounded-[var(--radius-outer)] bg-surface-raised p-4 text-foreground shadow-raised motion-safe:transition-[background-color,box-shadow,scale,translate] motion-safe:duration-150 motion-safe:active:scale-[0.99] can-hover:hover:bg-surface-overlay motion-safe:can-hover:hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
    >
      <div className="grid min-w-0 gap-2">
        <div className="flex min-w-0 items-start justify-between gap-2.5">
          <div className="grid min-w-0 gap-0.5">
            <h3 className="min-w-0 text-base leading-snug font-semibold tracking-tight [overflow-wrap:anywhere] can-hover:group-hover:text-primary">
              {row.title}
            </h3>
            <p className="min-w-0 text-xs font-medium text-muted-foreground [overflow-wrap:anywhere] sm:text-sm">
              {row.code} · {row.section}
            </p>
          </div>
          {archived ? (
            <Badge variant="outline" className="shrink-0">
              Archived
            </Badge>
          ) : (
            pendingRequests > 0 && (
              <Badge
                variant="outline"
                className="shrink-0 border-late/35 bg-late-surface text-late tabular-nums"
              >
                {pendingRequests} pending{" "}
                {pendingRequests === 1 ? "request" : "requests"}
              </Badge>
            )
          )}
        </div>

        {patterns.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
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

      {/* Wraps on narrow phones so the semester and school year are never cut off. */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border-subtle pt-2.5 text-xs text-muted-foreground">
        <span className="min-w-0 tabular-nums">
          {formatClassSemester(row)}
        </span>
        <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 font-medium tabular-nums">
          <Users className="size-3.5" aria-hidden="true" />
          <span>
            {studentCount} {studentCount === 1 ? "student" : "students"}
          </span>
          <ChevronRight
            className="size-3.5 text-muted-foreground/60 motion-safe:transition-transform motion-safe:can-hover:group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </div>
    </Link>
  );
}

function EnrolledClassCard({
  row,
  data,
  archived = false,
}: {
  row: ClassRecord;
  data: WorkspaceData;
  archived?: boolean | undefined;
}) {
  const summary = data.summaries?.find((s) => s.class_id === row.id);
  const absentCount = summary?.absent ?? 0;
  const lateCount = summary?.late ?? 0;

  return (
    <Link
      to="/classes/$classId"
      params={{ classId: row.id }}
      className="group flex min-w-0 flex-col justify-between gap-3.5 rounded-[var(--radius-outer)] bg-surface-raised p-4 text-foreground shadow-raised motion-safe:transition-[background-color,box-shadow,scale,translate] motion-safe:duration-150 motion-safe:active:scale-[0.99] can-hover:hover:bg-surface-overlay motion-safe:can-hover:hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
    >
      <div className="grid min-w-0 gap-2">
        <div className="flex min-w-0 items-start justify-between gap-2.5">
          <div className="grid min-w-0 gap-0.5">
            <h3 className="min-w-0 text-base leading-snug font-semibold tracking-tight [overflow-wrap:anywhere] can-hover:group-hover:text-primary">
              {row.title}
            </h3>
            <p className="min-w-0 text-xs font-medium text-muted-foreground [overflow-wrap:anywhere] sm:text-sm">
              {row.code} · {row.section}
            </p>
          </div>
          {archived && (
            <Badge variant="outline" className="shrink-0">
              Archived
            </Badge>
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className={cn(
              "tabular-nums",
              absentCount > 0
                ? "border-absent/30 bg-absent-surface text-absent"
                : "text-muted-foreground",
            )}
          >
            Absent {absentCount}
          </Badge>
          <Badge
            variant="outline"
            className={cn(
              "tabular-nums",
              lateCount > 0
                ? "border-late/35 bg-late-surface text-late"
                : "text-muted-foreground",
            )}
          >
            Late {lateCount}
          </Badge>
        </div>
      </div>

      <div className="flex min-w-0 items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-xs text-muted-foreground">
        <span className="min-w-0 tabular-nums">
          {formatClassSemester(row)}
        </span>
        <ChevronRight
          className="size-3.5 shrink-0 text-muted-foreground/60 motion-safe:transition-transform motion-safe:can-hover:group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </div>
    </Link>
  );
}
