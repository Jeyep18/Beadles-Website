import { useContext, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ChevronDown,
  Plus,
  Search,
  ShieldAlert,
  Users,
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
import { cn } from "@/lib/utils";
import { ClassesContext } from "../context";
import type {
  ClassesGateway,
  ClassRecord,
  WorkspaceData,
} from "../gateway";
import { readInviteIntent } from "../invite-intent";
import { JoinClassForm, OwnJoinRequestsList } from "../join/join-form";
import { formatPattern } from "../model";
import {
  classListFor,
  classRole,
  patternsFor,
  useClassesData,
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

function ClassesHomeBody({
  gateway,
  userId,
}: {
  gateway: ClassesGateway;
  userId: string;
}) {
  const query = useClassesData(userId);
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
          className="grid gap-3 p-5 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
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
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Classes
          </h1>
          <Skeleton className="h-11 w-32" />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Skeleton className="h-11 min-w-52 flex-1" />
          <Skeleton className="h-11 w-56" />
          <Skeleton className="h-11 w-40" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-[152px] w-full rounded-[var(--radius-outer)]" />
          <Skeleton className="h-[152px] w-full rounded-[var(--radius-outer)]" />
          <Skeleton className="h-[152px] w-full rounded-[var(--radius-outer)]" />
          <Skeleton className="h-[152px] w-full rounded-[var(--radius-outer)]" />
        </div>
        <p role="status" className="sr-only">
          Loading classes…
        </p>
      </section>
    );
  }

  const ownRequests = data.requests.filter((req) => req.user_id === userId);
  const hasInvite = Boolean(readInviteIntent());

  // Empty state when the user belongs to 0 classes
  if (data.classes.length === 0) {
    return (
      <section className="grid min-w-0 gap-5">
        <header className="flex min-h-11 flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Classes
          </h1>
          {data.canCreate && (
            <Button asChild size="sm">
              <Link to="/classes/new">
                <Plus className="size-4" aria-hidden="true" />
                Create class
              </Link>
            </Button>
          )}
        </header>

        {query.isError && <RefreshWarning />}

        <div className="grid min-h-[320px] content-start gap-5">
          <Card className="mx-auto w-full max-w-xl">
            <CardHeader>
              <CardTitle className="text-lg">Join a class</CardTitle>
              <CardDescription>
                Enter the 6-character code from your beadle and your name as
                listed on the official class list.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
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

              {data.canCreate && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-4 text-sm text-muted-foreground">
                  <span>Setting up attendance for a section?</span>
                  <Button asChild variant="outline" size="sm">
                    <Link to="/classes/new">Create a class</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="mx-auto w-full max-w-xl">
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
    <section className="grid min-w-0 gap-5">
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Classes
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/join">Join class</Link>
          </Button>
          {data.canCreate && (
            <Button asChild size="sm">
              <Link to="/classes/new">
                <Plus className="size-4" aria-hidden="true" />
                Create class
              </Link>
            </Button>
          )}
        </div>
      </header>

      {query.isError && <RefreshWarning />}

      {/* Compact top filter row */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-52 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={searchRef}
            type="search"
            enterKeyHint="search"
            aria-label="Search classes"
            placeholder="Search title, code, or section…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="pr-11 pl-10 [&::-webkit-search-cancel-button]:hidden"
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
              className="absolute top-1/2 right-0 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[var(--radius-inner)] text-muted-foreground transition-colors can-hover:hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter by role"
          className="inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-[var(--radius-inner)] border border-border bg-secondary p-1"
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
                  "relative inline-flex min-h-9 cursor-pointer items-center justify-center rounded-[calc(var(--radius-inner)-3px)] px-3 text-sm font-medium transition-colors before:absolute before:inset-x-0 before:-inset-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  selected
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground can-hover:hover:text-foreground",
                )}
              >
                {option.label}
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
            className="min-h-11 w-full rounded-[var(--radius-inner)] border-input bg-card px-3.5 text-base shadow-2xs sm:w-44"
          >
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="all" className="min-h-10">
              All semesters
            </SelectItem>
            <SelectItem value="first" className="min-h-10">
              First
            </SelectItem>
            <SelectItem value="second" className="min-h-10">
              Second
            </SelectItem>
            <SelectItem value="intersession" className="min-h-10">
              Intersession
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Managing section pinned on top */}
      {managing.length > 0 && (
        <section className="grid min-w-0 gap-3" aria-label="Managing">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Managing
            </h2>
            <Badge variant="brand" className="tabular-nums">
              {managing.length}
            </Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {managing.map((row) => (
              <ManagingClassCard key={row.id} row={row} data={data} />
            ))}
          </div>
        </section>
      )}

      {/* Enrolled section below */}
      {enrolled.length > 0 && (
        <section className="grid min-w-0 gap-3" aria-label="Enrolled">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Enrolled
            </h2>
            <Badge variant="secondary" className="tabular-nums">
              {enrolled.length}
            </Badge>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {enrolled.map((row) => (
              <EnrolledClassCard key={row.id} row={row} data={data} />
            ))}
          </div>
        </section>
      )}

      {/* No active matches */}
      {managing.length === 0 && enrolled.length === 0 && (
        <Card className="min-h-[152px] justify-center">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {hasFilters
                ? "No active classes match your current search or filters."
                : "No active classes right now."}
            </p>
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
          className="rounded-[var(--radius-outer)] border border-border-subtle bg-surface-raised"
        >
          <CollapsibleTrigger
            type="button"
            className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-outer)] px-4 py-2.5 text-left text-sm font-medium text-muted-foreground transition-colors can-hover:hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="inline-flex items-center gap-2">
              <span>Archived classes</span>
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
          <CollapsibleContent className="border-t border-border-subtle p-4">
            <div className="grid gap-3 sm:grid-cols-2">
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
      className="group flex min-h-[152px] min-w-0 flex-col justify-between gap-3 rounded-[var(--radius-outer)] bg-surface-raised p-5 text-foreground shadow-raised motion-safe:transition-[background-color,box-shadow,transform] motion-safe:duration-150 motion-safe:active:scale-[0.99] can-hover:hover:bg-surface-overlay focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="grid gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-base leading-snug font-semibold tracking-tight [overflow-wrap:anywhere] can-hover:group-hover:text-primary">
            {row.title}
          </h3>
          {archived ? (
            <Badge variant="outline">Archived</Badge>
          ) : (
            pendingRequests > 0 && (
              <Badge
                variant="outline"
                className="border-late/35 bg-late-surface text-late tabular-nums"
              >
                {pendingRequests} pending{" "}
                {pendingRequests === 1 ? "request" : "requests"}
              </Badge>
            )
          )}
        </div>

        <p className="text-sm text-muted-foreground">
          {row.code} · {row.section}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatClassSemester(row)}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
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

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground tabular-nums">
          <Users className="size-3.5" aria-hidden="true" />
          {studentCount} {studentCount === 1 ? "student" : "students"}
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
      className="group flex min-h-[152px] min-w-0 flex-col justify-between gap-3 rounded-[var(--radius-outer)] bg-surface-raised p-5 text-foreground shadow-raised motion-safe:transition-[background-color,box-shadow,transform] motion-safe:duration-150 motion-safe:active:scale-[0.99] can-hover:hover:bg-surface-overlay focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="grid gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-base leading-snug font-semibold tracking-tight [overflow-wrap:anywhere] can-hover:group-hover:text-primary">
            {row.title}
          </h3>
          {archived && <Badge variant="outline">Archived</Badge>}
        </div>

        <p className="text-sm text-muted-foreground">
          {row.code} · {row.section}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatClassSemester(row)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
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
    </Link>
  );
}
