import { useContext, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useSearch } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileClock,
  FileText,
  GraduationCap,
  Link2,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Users,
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
import { Separator } from "@/components/ui/separator";
import { APPLY_PATH, clearApplyIntent } from "@/features/apply/apply-intent";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth, useVerificationPaused } from "@/features/auth/context";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { BetaProgress } from "@/features/beta/progress";
import {
  hasSeenOnboarding,
  markOnboardingSeen,
} from "@/features/auth/onboarding";
import { ClassesContext } from "@/features/classes/context";
import type { BeadleApplicationStatus } from "@/features/classes/gateway";
import { readInviteIntent } from "@/features/classes/invite-intent";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";

type OnboardingRole = "student" | "beadle";
type RegisterMark = "P" | "A" | "L";

const REGISTER_ROWS: ReadonlyArray<{
  name: string;
  initialMark: RegisterMark;
}> = [
  { name: "Alvarez, Sofia", initialMark: "P" },
  { name: "Bautista, Miguel", initialMark: "P" },
  { name: "Cruz, Amihan", initialMark: "P" },
  { name: "Peña, Tomas", initialMark: "P" },
  { name: "Santos, Laya", initialMark: "L" },
  { name: "Reyes, Marco", initialMark: "A" },
];

const REGISTER_MARK_OPTIONS: ReadonlyArray<{
  code: RegisterMark;
  label: string;
}> = [
  { code: "P", label: "Present" },
  { code: "A", label: "Absent" },
  { code: "L", label: "Late" },
];

const FICTIONAL_ROSTER_EXAMPLE = [
  { name: "Cruz, Amihan", linked: true },
  { name: "Peña, Tomas", linked: true },
  { name: "Reyes, Marco", linked: false },
  { name: "Santos, Laya", linked: true },
] as const;

const STUDENT_FEATURES = [
  {
    title: "Join with a class code",
    detail:
      "Submit your roster name using the class code or invite link from your beadle.",
    icon: Link2,
  },
  {
    title: "Check published attendance",
    detail:
      "View your own Present, Absent, and Late marks once a meeting is published.",
    icon: Eye,
  },
  {
    title: "Reach your beadle",
    detail:
      "Copy meeting details and contact your beadle through their listed channel.",
    icon: MessageSquare,
  },
] as const;

const BEADLE_FEATURES = [
  {
    title: "Class and roster setup",
    detail:
      "Create your class, set weekly meeting times, and add your class list.",
    icon: Users,
  },
  {
    title: "Join request review",
    detail:
      "Confirm student requests before linking accounts to roster entries.",
    icon: ShieldCheck,
  },
  {
    title: "Private drafts and publishing",
    detail:
      "Mark attendance privately, review the full eligible roster, and publish.",
    icon: ClipboardCheck,
  },
  {
    title: "Audited corrections",
    detail:
      "Update published marks with a recorded reason and timestamp.",
    icon: FileClock,
  },
] as const;

const applicationStatusLabel: Record<BeadleApplicationStatus, string> = {
  pending: "Pending review",
  approved: "Approved",
  denied: "Not approved",
};

function AttendanceRegisterPreview() {
  const [marks, setMarks] = useState<Record<string, RegisterMark>>(() =>
    Object.fromEntries(
      REGISTER_ROWS.map((row) => [row.name, row.initialMark]),
    ),
  );

  const counts = REGISTER_ROWS.reduce(
    (acc, row) => {
      const current = marks[row.name] ?? row.initialMark;
      acc[current] += 1;
      return acc;
    },
    { P: 0, L: 0, A: 0 },
  );

  return (
    <aside
      aria-label="Attendance register preview"
      className="min-w-0 lg:flex lg:h-full lg:flex-col"
    >
      <Card className="min-w-0 gap-4 py-5 lg:flex lg:h-full lg:flex-1 lg:flex-col lg:gap-5 lg:py-6">
        <CardHeader className="gap-3 border-b border-border-subtle pb-4 lg:pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="brand" className="lg:px-3 lg:py-1 lg:text-[0.8125rem]">
              CSMC 101 · Section A
            </Badge>
            <span
              data-mark="P"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--mark-fill)] px-2.5 py-1 text-xs leading-none font-semibold text-[var(--mark-ink)] lg:px-3 lg:py-1.5 lg:text-[0.8125rem]"
            >
              <Check aria-hidden="true" className="size-3 stroke-[2.5] lg:size-3.5" />
              <span>Published</span>
            </span>
          </div>
          <div className="grid min-w-0 gap-0.5 lg:gap-1">
            <h2 className="text-base leading-snug font-semibold tracking-tight lg:text-xl">
              Discrete Structures
            </h2>
            <CardDescription className="tabular-nums lg:text-sm">
              Mon, Nov 23 · 9:00 AM · Face to face
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="grid min-w-0 gap-3 lg:flex lg:flex-1 lg:flex-col lg:gap-4">
          <dl
            className="hidden grid-cols-3 gap-2.5 tabular-nums lg:grid"
            aria-label="Preview attendance totals"
          >
            <div
              data-mark="P"
              className="grid gap-0.5 rounded-[var(--radius-inner)] bg-[var(--mark-fill)] px-3.5 py-2.5 text-[var(--mark-ink)]"
            >
              <dt className="text-xs font-semibold">Present</dt>
              <dd className="text-2xl leading-tight font-bold">{counts.P}</dd>
            </div>
            <div
              data-mark="A"
              className="grid gap-0.5 rounded-[var(--radius-inner)] bg-[var(--mark-fill)] px-3.5 py-2.5 text-[var(--mark-ink)]"
            >
              <dt className="text-xs font-semibold">Absent</dt>
              <dd className="text-2xl leading-tight font-bold">{counts.A}</dd>
            </div>
            <div
              data-mark="L"
              className="grid gap-0.5 rounded-[var(--radius-inner)] bg-[var(--mark-fill)] px-3.5 py-2.5 text-[var(--mark-ink)]"
            >
              <dt className="text-xs font-semibold">Late</dt>
              <dd className="text-2xl leading-tight font-bold">{counts.L}</dd>
            </div>
          </dl>

          <ul
            className="grid gap-2 lg:flex lg:flex-1 lg:flex-col lg:justify-between lg:gap-2.5"
            aria-label="Example attendance marks"
          >
            {REGISTER_ROWS.map((entry) => {
              const current = marks[entry.name] ?? entry.initialMark;
              return (
                <li
                  key={entry.name}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 px-3 py-1.5 lg:px-4 lg:py-2.5"
                >
                  <span className="min-w-0 truncate text-sm font-medium text-foreground lg:text-[0.9375rem]">
                    {entry.name}
                  </span>
                  <div
                    role="group"
                    aria-label={`Mark for ${entry.name}`}
                    className="flex shrink-0 items-center gap-1 lg:gap-1.5"
                  >
                    {REGISTER_MARK_OPTIONS.map((option) => {
                      const active = current === option.code;
                      return (
                        <button
                          key={option.code}
                          type="button"
                          data-mark={option.code}
                          aria-pressed={active}
                          aria-label={`${option.label} for ${entry.name}`}
                          onClick={() =>
                            setMarks((prev) => ({
                              ...prev,
                              [entry.name]: option.code,
                            }))
                          }
                          className={cn(
                            "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full text-xs font-semibold select-none transition-colors motion-safe:active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:text-[0.8125rem]",
                            active
                              ? "bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
                              : "border border-border bg-card text-muted-foreground can-hover:hover:bg-secondary can-hover:hover:text-foreground",
                          )}
                        >
                          {option.code}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 lg:mt-auto lg:pt-4">
            <p className="text-xs font-semibold text-foreground tabular-nums lg:text-sm">
              {counts.P} Present · {counts.L} Late · {counts.A} Absent
            </p>
            <span className="text-xs text-muted-foreground lg:text-[0.8125rem]">
              Tap P, A, or L
            </span>
          </div>
        </CardContent>
      </Card>
    </aside>
  );
}

function WorkflowShowcase() {
  return (
    <section
      aria-labelledby="workflow-heading"
      className="grid min-w-0 gap-5 pt-2 lg:gap-7"
    >
      <div className="grid min-w-0 gap-1 text-left lg:gap-1.5">
        <h2
          id="workflow-heading"
          className="text-xl leading-snug font-semibold tracking-tight sm:text-2xl lg:text-3xl"
        >
          Class workflow
        </h2>
        <p className="text-xs text-muted-foreground sm:text-sm lg:text-base">
          Fictional sample records.
        </p>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-stretch lg:gap-6">
        <div className="mx-auto w-full max-w-xl min-w-0 lg:mx-0 lg:flex lg:h-full lg:max-w-none lg:flex-col">
          <AttendanceRegisterPreview />
        </div>

        <div className="grid min-w-0 gap-4">
          <Card className="min-w-0 gap-3 py-4 lg:py-5">
            <CardHeader className="gap-0.5 lg:gap-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-brand-text lg:text-[0.8125rem]">
                <Users aria-hidden="true" className="size-3.5 shrink-0 lg:size-4" />
                <span>Rosters &amp; join codes</span>
              </div>
              <CardTitle className="text-sm font-semibold lg:text-base">
                Optional student linking
              </CardTitle>
            </CardHeader>
            <CardContent className="grid min-w-0 gap-2 text-xs lg:text-[0.8125rem]">
              <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 px-3 py-1.5 lg:px-3.5 lg:py-2">
                <span className="text-muted-foreground">Code</span>
                <span className="font-mono font-semibold tracking-wider text-foreground tabular-nums">
                  K7P-3QX
                </span>
              </div>
              <ul className="grid gap-1.5" aria-label="Fictional class roster">
                {FICTIONAL_ROSTER_EXAMPLE.map((student) => (
                  <li
                    key={student.name}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 px-3 py-1.5 lg:px-3.5 lg:py-2"
                  >
                    <span className="min-w-0 truncate font-medium text-foreground">
                      {student.name}
                    </span>
                    {student.linked ? (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-present lg:text-xs">
                        <CheckCircle2 aria-hidden="true" className="size-3 lg:size-3.5" />
                        <span>Linked</span>
                      </span>
                    ) : (
                      <span className="shrink-0 text-[11px] text-muted-foreground lg:text-xs">
                        Roster
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="min-w-0 gap-3 py-4 lg:py-5">
            <CardHeader className="gap-0.5 lg:gap-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-brand-text lg:text-[0.8125rem]">
                <Eye aria-hidden="true" className="size-3.5 shrink-0 lg:size-4" />
                <span>Student history</span>
              </div>
              <CardTitle className="text-sm font-semibold lg:text-base">
                Own published marks only
              </CardTitle>
            </CardHeader>
            <CardContent className="grid min-w-0 gap-2.5 text-xs lg:text-[0.8125rem]">
              <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums lg:gap-2">
                <div className="rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 p-2 lg:p-2.5">
                  <span className="block text-[11px] text-muted-foreground lg:text-xs">
                    Rate
                  </span>
                  <span className="text-base font-bold text-foreground lg:text-lg">
                    92%
                  </span>
                </div>
                <div className="rounded-[var(--radius-inner)] border border-absent/25 bg-absent-surface p-2 text-absent lg:p-2.5">
                  <span className="block text-[11px] lg:text-xs">Absences</span>
                  <span className="text-base font-bold lg:text-lg">1</span>
                </div>
                <div className="rounded-[var(--radius-inner)] border border-late/30 bg-late-surface p-2 text-late lg:p-2.5">
                  <span className="block text-[11px] lg:text-xs">Lates</span>
                  <span className="text-base font-bold lg:text-lg">1</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 p-2.5 lg:px-3.5 lg:py-2.5">
                <span className="font-medium text-foreground tabular-nums">
                  Nov 18 · 9:00 AM
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <Badge variant="destructive" className="text-[11px] lg:text-xs">
                    Absent
                  </Badge>
                  <Badge variant="brand" className="text-[11px] lg:text-xs">
                    Excused
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0 gap-3 py-4 lg:py-5">
            <CardHeader className="gap-0.5 lg:gap-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-brand-text lg:text-[0.8125rem]">
                <FileText aria-hidden="true" className="size-3.5 shrink-0 lg:size-4" />
                <span>PDF reports</span>
              </div>
              <CardTitle className="text-sm font-semibold lg:text-base">
                Clean instructor sheets
              </CardTitle>
            </CardHeader>
            <CardContent className="grid min-w-0 gap-2 text-xs lg:text-[0.8125rem]">
              <div className="grid gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 p-2.5 lg:p-3.5">
                <div className="flex items-center justify-between gap-1 border-b border-border-subtle pb-1.5">
                  <span className="font-semibold text-foreground">
                    CSMC 101 · Sec A
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums lg:text-xs">
                    6 meetings
                  </span>
                </div>
                <div className="grid gap-1.5 tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-foreground">
                      Cruz, Amihan
                    </span>
                    <span className="shrink-0 font-medium text-present">
                      P 6 · A 0 · L 0
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-foreground">
                      Reyes, Marco
                    </span>
                    <span className="shrink-0 font-medium text-absent">
                      P 5 · A 1 (Exc)
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

function PostSignInOnboarding({
  userId,
  email,
  verificationError,
}: {
  userId: string;
  email: string;
  verificationError: string | undefined;
}) {
  const { controller } = useAuth();
  const classes = useContext(ClassesContext);
  const paused = useVerificationPaused();
  const hasInvite = Boolean(readInviteIntent());
  const [selectedRole, setSelectedRole] = useState<OnboardingRole | null>(null);

  const beadleQuery = useQuery({
    queryKey: ["classes", userId],
    queryFn: () => {
      if (!classes) {
        return Promise.reject(
          new Error("Class permission service unavailable."),
        );
      }
      return classes.load(userId);
    },
    enabled: selectedRole === "beadle" && Boolean(classes) && !paused,
    retry: false,
  });

  const defaultTarget = hasInvite ? "/join" : "/classes";

  function handleSignOut() {
    if (allowAttendanceNavigation()) void controller.signOut();
  }

  function handleContinue() {
    markOnboardingSeen(userId);
  }

  const existingApp = beadleQuery.data?.application ?? null;
  const accessClosed = beadleQuery.data?.managerAccessOpen === false;

  return (
    <section
      className="mx-auto grid w-full max-w-3xl min-w-0 gap-6 sm:my-auto"
      aria-labelledby="onboarding-heading"
    >
      <div className="grid min-w-0 gap-2">
        <p className="text-sm font-medium text-brand-text">
          Signed in as <span className="break-all">{email}</span>
        </p>
        <h1 id="onboarding-heading">How will you use Beadles++?</h1>
        <p className="max-w-2xl text-muted-foreground">
          {hasInvite
            ? "You have a class invite ready. Choose Student to finish joining, or choose Beadle if you manage a class."
            : "Choose your role to review how Beadles++ works and open your classes."}
        </p>
      </div>

      {verificationError && (
        <Alert
          role="alert"
          variant="destructive"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <p className="min-w-0 [overflow-wrap:anywhere]">{verificationError}</p>
          <Button type="button" onClick={() => void controller.refresh(userId)}>
            Recheck session
          </Button>
        </Alert>
      )}

      <div
        className="grid min-w-0 gap-3 sm:grid-cols-2"
        role="group"
        aria-label="Choose your role"
      >
        <button
          type="button"
          aria-pressed={selectedRole === "beadle"}
          onClick={() => setSelectedRole("beadle")}
          className={cn(
            "role-choice-card min-w-0",
            selectedRole === "beadle" && "role-choice-card-active",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
              <ShieldCheck
                aria-hidden="true"
                className="size-4 text-brand-text"
              />
              <span>Beadle</span>
            </span>
            <Badge variant="secondary">Beta access</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Set up a class list, review join requests, save private drafts, and
            publish attendance.
          </p>
        </button>

        <button
          type="button"
          aria-pressed={selectedRole === "student"}
          onClick={() => setSelectedRole("student")}
          className={cn(
            "role-choice-card min-w-0",
            selectedRole === "student" && "role-choice-card-active",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
              <GraduationCap
                aria-hidden="true"
                className="size-4 text-brand-text"
              />
              <span>Student</span>
            </span>
            {hasInvite && (
              <span
                data-mark="P"
                className="mark-tone rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold"
              >
                Invite ready
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Join with your class code or invite link, check your own published
            marks, and contact your beadle.
          </p>
        </button>
      </div>

      {selectedRole === "student" && (
        <section aria-labelledby="student-intro-heading" className="min-w-0">
          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="gap-1.5">
              <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
                Student path
              </p>
              <h2
                id="student-intro-heading"
                className="text-xl leading-snug font-semibold tracking-tight"
              >
                Student workspace
              </h2>
              <CardDescription>
                Join with your class invite, check your published attendance,
                and reach your beadle about any mark.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid min-w-0 gap-4">
              <ul className="grid gap-3 sm:grid-cols-3">
                {STUDENT_FEATURES.map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <li
                      key={feature.title}
                      className="grid min-w-0 content-start gap-1.5 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 p-3.5"
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <Icon
                          aria-hidden="true"
                          className="size-4 shrink-0 text-brand-text"
                        />
                        <span>{feature.title}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {feature.detail}
                      </p>
                    </li>
                  );
                })}
              </ul>
              {hasInvite && (
                <p className="text-sm font-medium text-brand-text">
                  Your class invite is saved and ready on the next screen.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild>
                  <Link to={defaultTarget} onClick={handleContinue}>
                    {hasInvite ? "Continue to join class" : "Continue to classes"}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {selectedRole === "beadle" && (
        <>
          {!classes || beadleQuery.isError ? (
            <Alert
              variant="destructive"
              role="alert"
              className="grid gap-3 p-4 sm:p-5"
            >
              <div>
                <AlertTitle>Beadle access check unavailable</AlertTitle>
                <AlertDescription>
                  Beadle access could not be checked right now. Try again when
                  connected.
                </AlertDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                {classes && (
                  <Button
                    type="button"
                    disabled={paused || beadleQuery.isFetching}
                    onClick={() => void beadleQuery.refetch()}
                  >
                    Retry
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedRole("student")}
                >
                  Continue as student
                </Button>
              </div>
            </Alert>
          ) : beadleQuery.isPending || !beadleQuery.data ? (
            <section role="status" className="min-w-0">
              <Card className="py-5">
                <CardHeader className="gap-1.5">
                  <h2 className="text-lg leading-snug font-semibold tracking-tight">
                    Checking beadle access...
                  </h2>
                  <CardDescription>
                    Verifying whether{" "}
                    <span className="break-all font-medium text-foreground">
                      {email}
                    </span>{" "}
                    has approved beadle access.
                  </CardDescription>
                </CardHeader>
              </Card>
            </section>
          ) : !beadleQuery.data.canCreate ? (
            <Alert
              role="status"
              className="grid min-w-0 gap-3.5 bg-surface-raised p-4 shadow-raised sm:p-6"
            >
              <div className="grid min-w-0 gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <AlertTitle className="mb-0 text-lg">
                    Beadle access required
                  </AlertTitle>
                  {existingApp && (
                    <Badge
                      variant={
                        existingApp.status === "approved"
                          ? "brand"
                          : existingApp.status === "denied"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      <Clock aria-hidden="true" className="size-3" />
                      <span>{applicationStatusLabel[existingApp.status]}</span>
                    </Badge>
                  )}
                </div>
                <AlertDescription className="grid min-w-0 gap-2 text-sm text-muted-foreground">
                  {existingApp ? (
                    <p>
                      Your beadle beta application for{" "}
                      <span className="break-all font-medium text-foreground">
                        {email}
                      </span>{" "}
                      is currently{" "}
                      <span className="font-semibold text-foreground">
                        {applicationStatusLabel[
                          existingApp.status
                        ].toLocaleLowerCase()}
                      </span>
                      .
                    </p>
                  ) : (
                    <p>
                      This university account (
                      <span className="break-all font-medium text-foreground">
                        {email}
                      </span>
                      ) does not have beadle manager access yet. Submit a beadle
                      beta application for{" "}
                      <span className="font-semibold text-foreground">
                        John Francis Espiritu
                      </span>{" "}
                      to review.
                    </p>
                  )}
                  {accessClosed && (
                    <p className="rounded-[var(--radius-inner)] border border-primary/25 bg-brand-tint/35 px-3 py-2 text-foreground">
                      Live beadle manager approvals are currently closed during
                      faculty review and will open once confirmed. Student
                      classes remain open.
                    </p>
                  )}
                  <p>
                    If you are joining an existing class as a student, continue
                    as a student instead.
                  </p>
                </AlertDescription>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button asChild>
                  <Link to={APPLY_PATH} onClick={handleContinue}>
                    {existingApp
                      ? "View application status"
                      : "Apply for the beadle beta"}
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setSelectedRole("student")}
                >
                  Continue as student
                </Button>
                <Button type="button" variant="outline" onClick={handleSignOut}>
                  Use another account
                </Button>
              </div>
            </Alert>
          ) : (
            <section aria-labelledby="beadle-intro-heading" className="min-w-0">
              <Card className="min-w-0 gap-4 py-5">
                <CardHeader className="gap-1.5">
                  <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
                    Beadle access verified
                  </p>
                  <h2
                    id="beadle-intro-heading"
                    className="text-xl leading-snug font-semibold tracking-tight"
                  >
                    Beadle workspace
                  </h2>
                  <CardDescription>
                    Your account is approved for beadle access in Beadles++.
                    Create your class, record private drafts, publish
                    attendance, and log corrections.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid min-w-0 gap-4">
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {BEADLE_FEATURES.map((feature) => {
                      const Icon = feature.icon;
                      return (
                        <li
                          key={feature.title}
                          className="grid min-w-0 content-start gap-1.5 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 p-3.5"
                        >
                          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                            <Icon
                              aria-hidden="true"
                              className="size-4 shrink-0 text-brand-text"
                            />
                            <span>{feature.title}</span>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {feature.detail}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button asChild>
                      <Link to={defaultTarget} onClick={handleContinue}>
                        Continue to classes
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </section>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4 text-sm text-muted-foreground">
        <Link
          to={defaultTarget}
          onClick={handleContinue}
          className="inline-flex min-h-11 items-center gap-1.5 font-medium text-brand-text underline"
        >
          <span>Go directly to classes</span>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        <Button type="button" variant="ghost" onClick={handleSignOut}>
          <LogOut aria-hidden="true" className="size-4" />
          <span>Sign out</span>
        </Button>
      </div>
    </section>
  );
}

export function LandingPage() {
  const { state, controller } = useAuth();
  const online = useOnline();
  const search = useSearch({ strict: false });
  const forceGuide = Boolean(search.guide);

  if (state.status === "pending-access") {
    if (!forceGuide && hasSeenOnboarding(state.userId)) {
      return (
        <Navigate
          to={readInviteIntent() ? "/join" : "/classes"}
          replace
        />
      );
    }
    return (
      <PostSignInOnboarding
        key={state.userId}
        userId={state.userId}
        email={state.email}
        verificationError={state.verificationError}
      />
    );
  }

  const signInDisabled =
    !online || state.status === "loading" || state.status === "unconfigured";

  return (
    <div className="grid min-w-0 gap-14 pb-6 lg:gap-20 lg:pb-12">
      <section
        aria-labelledby="landing-heading"
        className="hero-ambient mx-auto flex min-h-[min(78dvh,36rem)] w-full max-w-xl min-w-0 flex-col items-center justify-center px-2 py-10 text-center sm:py-16 lg:min-h-[min(80dvh,42rem)] lg:max-w-3xl lg:py-20"
      >
        <div className="grid justify-items-center gap-3.5 lg:gap-5">
          <Badge
            variant="brand"
            className="lg:px-3.5 lg:py-1 lg:text-[0.8125rem]"
          >
            Closed beta
          </Badge>
          <h1
            id="landing-heading"
            className="max-w-[13ch] text-center text-[2.375rem] leading-[1.06] font-semibold tracking-tight sm:max-w-[16ch] sm:text-5xl lg:max-w-[14ch] lg:text-6xl lg:leading-[1.04] lg:tracking-[-0.035em] xl:text-[4.25rem]"
          >
            Class attendance, in one place
          </h1>
          <p className="max-w-[30ch] text-center text-sm leading-relaxed text-muted-foreground sm:max-w-md lg:max-w-xl lg:text-lg lg:leading-relaxed">
            Class management is limited to approved testers. Use fictional
            rosters and attendance during testing.
          </p>
        </div>

        <div className="mt-7 flex w-full max-w-xs flex-col items-center gap-2 lg:mt-9 lg:max-w-sm lg:gap-2.5">
          <Button
            asChild
            size="lg"
            className="group w-full max-w-[17rem] pr-5 pl-6 shadow-raised lg:min-h-[3.375rem] lg:max-w-[20rem] lg:pr-6 lg:pl-7 lg:text-base"
          >
            <Link to={APPLY_PATH}>
              <span>Apply for the beadle beta</span>
              <ArrowRight
                aria-hidden="true"
                className="size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:translate-x-0.5 lg:size-[1.125rem]"
              />
            </Link>
          </Button>

          <span
            aria-hidden="true"
            className="pt-1 text-xs text-muted-foreground/80 lg:text-sm"
          >
            or
          </span>

          <button
            type="button"
            disabled={signInDisabled}
            onClick={() => {
              clearApplyIntent();
              void controller.signIn();
            }}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full px-3 text-xs font-medium text-muted-foreground underline decoration-border underline-offset-4 transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 lg:px-4 lg:text-sm"
          >
            Continue with student sign-in
          </button>
        </div>
      </section>

      <WorkflowShowcase />
      <BetaProgress />

      <section
        id="student-sign-in"
        aria-labelledby="signin-heading"
        className="mx-auto w-full max-w-md min-w-0 scroll-mt-20 pt-2 lg:max-w-none"
      >
        <Card className="min-w-0 gap-3.5 py-5 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:gap-x-10 lg:gap-y-5 lg:p-10">
          <div className="grid min-w-0 gap-3.5 px-5 sm:px-6 lg:col-start-1 lg:row-start-1 lg:gap-5 lg:px-0">
            <div className="grid gap-1 text-center lg:gap-2 lg:text-left">
              <h2
                id="signin-heading"
                className="text-lg leading-snug font-semibold tracking-tight lg:text-3xl"
              >
                Sign in to Beadles++
              </h2>
              <CardDescription className="text-xs sm:text-sm lg:max-w-md lg:text-base">
                Use your verified @adnu.edu.ph Google account.
              </CardDescription>
            </div>

            <ul className="hidden gap-3 border-t border-border-subtle pt-5 text-sm text-muted-foreground lg:grid">
              <li className="flex items-start gap-2.5">
                <ShieldCheck
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-brand-text"
                />
                <span>
                  Class lists and private drafts stay restricted to the class
                  beadle.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Eye
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-brand-text"
                />
                <span>
                  Linked students see only their own published attendance marks.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <GraduationCap
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-brand-text"
                />
                <span>
                  Existing class attendance sheets remain available for
                  classmates who choose not to register.
                </span>
              </li>
            </ul>
          </div>

          <div className="grid min-w-0 gap-3.5 px-5 sm:px-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:rounded-[var(--radius-inner)] lg:border lg:border-border-subtle lg:bg-background/65 lg:p-6">
            {state.status === "unconfigured" && (
              <Alert className="py-3">
                <AlertTitle className="text-sm">Sign-in unavailable</AlertTitle>
                <AlertDescription className="text-xs lg:text-sm">
                  {state.message}
                </AlertDescription>
              </Alert>
            )}

            {state.status === "error" && (
              <Alert variant="destructive" role="alert" className="py-3">
                <AlertTitle className="text-sm">
                  Sign-in needs attention
                </AlertTitle>
                <AlertDescription className="text-xs [overflow-wrap:anywhere] lg:text-sm">
                  {state.message}
                </AlertDescription>
              </Alert>
            )}

            <div
              className="grid min-w-0 gap-2.5"
              onClickCapture={() => {
                clearApplyIntent();
              }}
            >
              <GoogleSignIn className="lg:min-h-12 lg:text-base" />
              {state.status === "error" && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    if (allowAttendanceNavigation()) {
                      void controller.signOut();
                    }
                  }}
                >
                  Sign out / clear session
                </Button>
              )}
            </div>

            <p className="hidden text-center text-xs leading-relaxed text-muted-foreground lg:block">
              Sign in with your verified university Google account to open your
              classes.
            </p>
          </div>

          <div className="grid min-w-0 gap-3.5 px-5 sm:px-6 lg:col-start-1 lg:row-start-2 lg:gap-2 lg:border-t lg:border-border-subtle lg:px-0 lg:pt-4">
            <Separator className="lg:hidden" />

            <div className="grid min-w-0 justify-items-center gap-2 text-center lg:justify-items-start lg:text-left">
              <p className="text-xs text-muted-foreground">
                Student sign-in is optional. Declining does not count as an
                absence.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 text-xs text-muted-foreground lg:justify-start lg:gap-x-5 lg:text-sm">
                <Link
                  to="/privacy"
                  className="inline-flex min-h-11 items-center font-medium underline decoration-border transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current lg:min-h-10"
                >
                  Privacy notice
                </Link>
                <Link
                  to="/guide"
                  className="inline-flex min-h-11 items-center font-medium underline decoration-border transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current lg:min-h-10"
                >
                  Feature guide
                </Link>
                <Link
                  to="/about"
                  className="inline-flex min-h-11 items-center font-medium underline decoration-border transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current lg:min-h-10"
                >
                  About Beadles++
                </Link>
              </div>

              <p className="text-[11px] text-muted-foreground/85 lg:text-xs">
                Student-built by John Francis Espiritu · Not an official
                university system.
              </p>
            </div>
          </div>
        </Card>
      </section>
    </div>
  );
}
