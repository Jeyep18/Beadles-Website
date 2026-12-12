import { useContext, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useSearch, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  GraduationCap,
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
import { useAuth } from "@/features/auth/context";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import {
  acknowledgeTour,
  hasSeenOnboarding,
  markOnboardingSeen,
} from "@/features/auth/onboarding";
import { ClassesContext } from "@/features/classes/context";
import { readInviteIntent } from "@/features/classes/invite-intent";
import { DEMO_BASE_PATH } from "@/features/demo/demo-context";
import { DemoFeedbackMetrics } from "@/features/feedback/demo-metrics";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";

import { AttendanceTour } from "./lazy-pages";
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
                    role="radiogroup"
                    aria-label={`Mark for ${entry.name}`}
                    className="flex shrink-0 items-center gap-1 lg:gap-1.5"
                  >
                    {REGISTER_MARK_OPTIONS.map((option, optionIndex) => {
                      const active = current === option.code;
                      const choose = (code: typeof option.code) =>
                        setMarks((prev) => ({ ...prev, [entry.name]: code }));
                      // One tab stop per student; arrow keys move between P, A and L.
                      const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
                        const step =
                          event.key === "ArrowRight" || event.key === "ArrowDown"
                            ? 1
                            : event.key === "ArrowLeft" || event.key === "ArrowUp"
                              ? -1
                              : 0;
                        if (!step) return;
                        event.preventDefault();
                        const count = REGISTER_MARK_OPTIONS.length;
                        const nextIndex = (optionIndex + step + count) % count;
                        choose(REGISTER_MARK_OPTIONS[nextIndex]!.code);
                        const group = event.currentTarget.parentElement;
                        (group?.children[nextIndex] as HTMLElement | undefined)?.focus();
                      };
                      return (
                        <button
                          key={option.code}
                          type="button"
                          role="radio"
                          data-mark={option.code}
                          aria-checked={active}
                          tabIndex={active ? 0 : -1}
                          aria-label={`${option.label} for ${entry.name}`}
                          onKeyDown={onKeyDown}
                          onClick={() => choose(option.code)}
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
          Fictional sample records for interactive preview.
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
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-present">
                        <CheckCircle2 aria-hidden="true" className="size-3 lg:size-3.5" />
                        <span>Linked</span>
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">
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
                  <span className="block text-xs text-muted-foreground">
                    Rate
                  </span>
                  <span className="text-base font-bold text-foreground lg:text-lg">
                    92%
                  </span>
                </div>
                <div className="rounded-[var(--radius-inner)] border border-absent/25 bg-absent-surface p-2 text-absent lg:p-2.5">
                  <span className="block text-xs">Absences</span>
                  <span className="text-base font-bold lg:text-lg">1</span>
                </div>
                <div className="rounded-[var(--radius-inner)] border border-late/30 bg-late-surface p-2 text-late lg:p-2.5">
                  <span className="block text-xs">Lates</span>
                  <span className="text-base font-bold lg:text-lg">1</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 p-2.5 lg:px-3.5 lg:py-2.5">
                <span className="font-medium text-foreground tabular-nums">
                  Nov 18 · 9:00 AM
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <Badge variant="destructive" className="text-xs">
                    Absent
                  </Badge>
                  <Badge variant="brand" className="text-xs">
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
                  <span className="text-xs text-muted-foreground tabular-nums">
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

export function LandingPage() {
  const { state, controller } = useAuth();
  const navigate = useNavigate();
  const online = useOnline();
  const search = useSearch({ strict: false });
  const forceGuide = Boolean(search.guide);
  const gateway = useContext(ClassesContext);
  // Same query as /apply, so availability copy matches the launch gate there.
  const intake = useQuery({
    queryKey: ["beadle-application-intake"],
    queryFn: () => gateway!.applicationsOpen(),
    enabled: gateway !== null && state.status !== "pending-access",
    retry: false,
  });
  const applyLabel = intake.isSuccess
    ? intake.data
      ? "Apply for beadle access"
      : "Beadle applications open soon"
    : "Beadle early access";

  if (state.status === "pending-access") {
    if (readInviteIntent()) return <Navigate to="/join" replace />;
    if (!forceGuide && hasSeenOnboarding(state.userId)) {
      return <Navigate to="/classes" replace />;
    }
    return (
      <AttendanceTour
        key={state.userId}
        onFinish={() => {
          markOnboardingSeen(state.userId);
          acknowledgeTour(state.userId);
          void navigate({ to: readInviteIntent() ? "/join" : "/classes", replace: true });
        }}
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
            Beadles++ Early Access
          </Badge>
          <h1
            id="landing-heading"
            className="max-w-[13ch] text-center text-[2.375rem] leading-[1.06] font-semibold tracking-tight sm:max-w-[16ch] sm:text-5xl lg:max-w-[14ch] lg:text-6xl lg:leading-[1.04] lg:tracking-[-0.035em] xl:text-[4.25rem]"
          >
            Class attendance, in one place
          </h1>
          <p className="max-w-[34ch] text-center text-sm leading-relaxed text-muted-foreground sm:max-w-lg lg:max-w-2xl lg:text-lg lg:leading-relaxed">
            Take attendance on your phone, correct marks, and export a PDF for
            your professor. Students can check their own published attendance.
            Beadles++ is an independent, optional tool for ADNU classes.
          </p>
        </div>

        <div className="mt-7 flex w-full max-w-xs flex-col items-center gap-2 lg:mt-9 lg:max-w-sm lg:gap-2.5">
          <Button
            asChild
            size="lg"
            className="group w-full max-w-[17rem] pr-5 pl-6 shadow-raised lg:min-h-[3.375rem] lg:max-w-[20rem] lg:pr-6 lg:pl-7 lg:text-base"
          >
            {/* A full page load: /demo runs its own isolated runtime. */}
            <a href={DEMO_BASE_PATH} aria-describedby="demo-cta-note">
              <span>Try the demo</span>
              <ArrowRight
                aria-hidden="true"
                className="size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-150 motion-safe:can-hover:group-hover:translate-x-0.5 lg:size-[1.125rem]"
              />
            </a>
          </Button>
          <span
            id="demo-cta-note"
            className="text-xs text-muted-foreground lg:text-sm"
          >
            No sign-in needed
          </span>

          <Link
            to={APPLY_PATH}
            className="mt-2 inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-brand-text underline decoration-brand-text/40 underline-offset-4 transition-colors can-hover:hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:text-[0.9375rem]"
          >
            {applyLabel}
          </Link>

          <button
            type="button"
            disabled={signInDisabled}
            onClick={() => {
              clearApplyIntent();
              void controller.signIn();
            }}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full px-3 text-xs font-medium text-muted-foreground underline decoration-border underline-offset-4 transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 lg:px-4 lg:text-sm"
          >
            Already using Beadles++? Sign in
          </button>
        </div>
      </section>

      <WorkflowShowcase />
      <DemoFeedbackMetrics />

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

              <p className="text-xs text-muted-foreground">
                Independent attendance tool by John Francis Espiritu · Not an
                official ADNU system.
              </p>
            </div>
          </div>
        </Card>
      </section>
    </div>
  );
}
