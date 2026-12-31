import { useCallback, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link, Navigate, useSearch, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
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
import { clearApplyIntent } from "@/features/apply/apply-intent";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth } from "@/features/auth/context";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import {
  acknowledgeTour,
  hasSeenOnboarding,
  markOnboardingSeen,
} from "@/features/auth/onboarding";
import { readInviteIntent } from "@/features/classes/invite-intent";
import { DEMO_BASE_PATH } from "@/features/demo/demo-context";
import { useLaunchStatus } from "@/features/classes/queries";
import { DemoFeedbackMetrics } from "@/features/feedback/demo-metrics";
import { cn } from "@/lib/utils";

import { KikoRive } from "./kiko-rive";
import { AttendanceTour } from "./lazy-pages";
type RegisterMark = "P" | "A" | "L";

const PREVIEW_STUDENT = "Cruz, Amihan";
const REGISTER_ROWS: ReadonlyArray<{
  name: string;
  initialMark: RegisterMark;
}> = [
  { name: PREVIEW_STUDENT, initialMark: "P" },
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

  const studentMark = REGISTER_MARK_OPTIONS.find(
    (option) => option.code === marks[PREVIEW_STUDENT],
  );
  const cardRef = useRef<HTMLDivElement>(null);
  const kikoPressLate = useCallback(
    () => setMarks((prev) => ({ ...prev, [PREVIEW_STUDENT]: "L" })),
    [],
  );

  return (
    <aside aria-label="Attendance register preview" className="min-w-0">
      {/* Positioned wrapper so Kiko can peek from behind the card's right edge. */}
      <div ref={cardRef} className="relative">
      <KikoRive containerRef={cardRef} targetSelector="[data-kiko-target]" onPress={kikoPressLate} />
      <Card className="gap-0 py-0">
        <CardHeader className="gap-2 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="brand">Sample register</Badge>
            <span className="text-xs font-medium text-muted-foreground">CSMC 101 · Section A</span>
          </div>
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Discrete Structures</h2>
            <CardDescription className="tabular-nums">
              Mon, Nov 23 · 9:00 AM · Face to face
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="min-w-0 px-4 sm:px-6">
          <p className="pb-2 text-xs font-medium text-muted-foreground">
            P for present, A for absent, L for late
          </p>
          <ul
            className="grid"
            aria-label="Example attendance marks"
          >
            {REGISTER_ROWS.map((entry) => {
              const current = marks[entry.name] ?? entry.initialMark;
              return (
                <li
                  key={entry.name}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-1 py-2 sm:py-3"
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
                          data-kiko-target={entry.name === PREVIEW_STUDENT && option.code === "L" ? "" : undefined}
                          aria-checked={active}
                          tabIndex={active ? 0 : -1}
                          aria-label={`${option.label} for ${entry.name}`}
                          onKeyDown={onKeyDown}
                          onClick={() => choose(option.code)}
                          className={cn(
                            "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full text-xs font-semibold select-none transition-colors motion-safe:active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:text-[0.8125rem]",
                            active
                              ? "bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
                              : "bg-secondary text-muted-foreground can-hover:hover:bg-border can-hover:hover:text-foreground",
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

        </CardContent>
        <div className="m-2 mt-1 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-inner)] bg-secondary/60 px-3 py-3 sm:px-4">
          <div className="grid gap-0.5">
            <p className="text-sm font-semibold">What Amihan would see</p>
            <p className="text-xs text-muted-foreground">Nov 23 · After publication</p>
          </div>
          <span
            role="status"
            aria-label="Amihan’s sample mark"
            aria-live="polite"
            data-mark={studentMark?.code}
            className="rounded-full bg-[var(--mark-fill)] px-3 py-1 text-sm font-semibold text-[var(--mark-ink)]"
          >
            {studentMark?.label}
          </span>
        </div>
      </Card>
      </div>
    </aside>
  );
}

/** Decorative grid behind the landing page, with a static glow behind the register. */
function GridBackdrop() {
  return (
    <div aria-hidden="true" className="landing-backdrop">
      <div className="landing-backdrop-glow" />
      <div className="landing-backdrop-grid" />
    </div>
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
          Sample class
        </h2>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <Card className="min-w-0 gap-3 py-4 lg:py-5">
          <CardHeader className="gap-0.5 lg:gap-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-brand-text lg:text-[0.8125rem]">
              <Users aria-hidden="true" className="size-3.5 shrink-0 lg:size-4" />
              <span>Rosters &amp; join codes</span>
            </div>
            <CardTitle className="text-sm font-semibold lg:text-base">
              Link students to the roster
            </CardTitle>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-2 text-xs lg:text-[0.8125rem]">
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] bg-secondary/65 px-3 py-1.5 lg:px-3.5 lg:py-2">
              <span className="text-muted-foreground">Code</span>
              <span className="font-mono font-semibold tracking-wider text-foreground tabular-nums">
                K7P-3QX
              </span>
            </div>
            <ul className="grid gap-1.5" aria-label="Fictional class roster">
              {FICTIONAL_ROSTER_EXAMPLE.map((student) => (
                <li
                  key={student.name}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-[var(--radius-inner)] bg-background/80 px-3 py-1.5 lg:px-3.5 lg:py-2"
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
              Students see only their published marks
            </CardTitle>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-2.5 text-xs lg:text-[0.8125rem]">
            <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums lg:gap-2">
              <div className="rounded-[var(--radius-inner)] bg-background/80 p-2 lg:p-2.5">
                <span className="block text-xs text-muted-foreground">
                  Rate
                </span>
                <span className="text-base font-bold text-foreground lg:text-lg">
                  92%
                </span>
              </div>
              <div className="rounded-[var(--radius-inner)] bg-absent-surface p-2 text-absent lg:p-2.5">
                <span className="block text-xs">Absences</span>
                <span className="text-base font-bold lg:text-lg">1</span>
              </div>
              <div className="rounded-[var(--radius-inner)] bg-late-surface p-2 text-late lg:p-2.5">
                <span className="block text-xs">Lates</span>
                <span className="text-base font-bold lg:text-lg">1</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[var(--radius-inner)] bg-background/80 p-2.5 lg:px-3.5 lg:py-2.5">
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
              Attendance report for the professor
            </CardTitle>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-2 text-xs lg:text-[0.8125rem]">
            <div className="grid gap-2 rounded-[var(--radius-inner)] bg-background/80 p-2.5 lg:p-3.5">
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
    </section>
  );
}

export function LandingPage() {
  const { state, controller } = useAuth();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const forceGuide = Boolean(search.guide);
  // Buttons follow the server launch switches, so opening activation or applications needs no redeploy.
  const launch = useLaunchStatus({ enabled: state.status !== "pending-access" });
  const activationOpen = launch.data?.activationOpen === true;
  const applicationsOpen = launch.data?.applicationsOpen === true;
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

  return (
    <div className="grid min-w-0 gap-14 pb-6 lg:gap-20 lg:pb-12">
      <GridBackdrop />
      <section
        aria-labelledby="landing-heading"
        className="relative z-[1] mx-auto grid w-full max-w-xl min-w-0 items-center gap-6 pt-4 sm:pt-8 lg:max-w-none lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)] lg:gap-12 lg:py-10"
      >
        <div className="grid min-w-0 justify-items-center gap-4 text-center lg:justify-items-start lg:gap-5 lg:text-left">
          <div className="grid gap-4 lg:gap-5">
            <h1
              id="landing-heading"
              className="text-[clamp(2rem,9vw,3rem)] leading-[1.06] font-semibold tracking-[-0.035em] lg:text-[clamp(2.75rem,4.3vw,3.5rem)]"
            >
              <span className="landing-reveal landing-reveal-lead block">Take attendance.</span>{" "}
              <span
                className="landing-reveal landing-reveal-lead block text-brand-text"
                style={{ "--delay": "160ms" } as CSSProperties}
              >
                Check your mark.
              </span>
            </h1>
            <p
              className="landing-reveal mx-auto max-w-[42ch] text-base leading-relaxed text-pretty text-muted-foreground lg:mx-0 lg:text-lg"
              style={{ "--delay": "420ms" } as CSSProperties}
            >
              Beadles record attendance and export reports. Students check their own records.
            </p>
          </div>

          <div
            className="landing-reveal flex w-full flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center lg:mt-2 lg:justify-start"
            style={{ "--delay": "540ms" } as CSSProperties}
          >
            {activationOpen ? (
              <>
                <Button asChild size="lg" className="group w-full sm:w-auto">
                  <Link to="/apply" onClick={() => clearApplyIntent()}>
                    Start managing classes
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:can-hover:group-hover:translate-x-0.5"
                    />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="secondary" className="w-full sm:w-auto">
                  {/* A full page load keeps the demo runtime isolated. */}
                  <a href={DEMO_BASE_PATH} aria-describedby="demo-cta-note">
                    Try the demo
                  </a>
                </Button>
              </>
            ) : applicationsOpen ? (
              <>
                <Button asChild size="lg" className="group w-full sm:w-auto">
                  <Link to="/apply" onClick={() => clearApplyIntent()}>
                    Apply for early access
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:can-hover:group-hover:translate-x-0.5"
                    />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="secondary" className="w-full sm:w-auto">
                  {/* A full page load keeps the demo runtime isolated. */}
                  <a href={DEMO_BASE_PATH} aria-describedby="demo-cta-note">
                    Try the demo
                  </a>
                </Button>
              </>
            ) : (
              <>
                <Button asChild size="lg" className="group w-full sm:w-auto">
                  {/* A full page load keeps the demo runtime isolated. */}
                  <a href={DEMO_BASE_PATH} aria-describedby="demo-cta-note">
                    Try the demo
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:can-hover:group-hover:translate-x-0.5"
                    />
                  </a>
                </Button>
                <Button asChild size="lg" variant="secondary" className="w-full sm:w-auto">
                  <Link to="/apply">Beadle applications &amp; status</Link>
                </Button>
              </>
            )}
            <span id="demo-cta-note" className="sr-only">No sign-in needed</span>
          </div>
          {activationOpen && (
            <p
              className="landing-reveal text-sm leading-relaxed text-muted-foreground"
              style={{ "--delay": "600ms" } as CSSProperties}
            >
              Sign in with your @adnu.edu.ph account to create a class. Joining as a student?{" "}
              <a
                href="#student-sign-in"
                className="relative font-medium text-brand-text underline decoration-brand-text/40 transition-colors before:absolute before:-inset-x-1 before:-inset-y-3 can-hover:hover:decoration-current"
              >
                Student sign-in
              </a>
            </p>
          )}
        </div>
        <div
          className="landing-reveal min-w-0"
          style={{ "--delay": "680ms", "--rise": "24px" } as CSSProperties}
        >
          <AttendanceRegisterPreview />
        </div>
      </section>

      <div className="landing-scroll-reveal relative z-[1] min-w-0">
        <WorkflowShowcase />
      </div>
      <div className="landing-scroll-reveal relative z-[1] min-w-0">
        <DemoFeedbackMetrics />
      </div>

      <section
        id="student-sign-in"
        aria-labelledby="signin-heading"
        className="landing-scroll-reveal relative z-[1] mx-auto w-full max-w-md min-w-0 scroll-mt-20 pt-2 lg:max-w-none"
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
                {launch.data?.appHold
                  ? "Workspace access is currently paused. You can still try the demo without signing in or check your beadle application status."
                  : "Use your verified @adnu.edu.ph Google account."}
              </CardDescription>
            </div>

            <ul className="hidden gap-3 pt-1 text-sm text-muted-foreground lg:grid">
              <li className="flex items-start gap-2.5">
                <ShieldCheck
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-brand-text"
                />
                <span>
                  Only class beadles can see the roster and drafts.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Eye
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-brand-text"
                />
                <span>
                  Linked students see only their own published marks.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <GraduationCap
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-brand-text"
                />
                <span>
                  Students without accounts can use the existing attendance sheet.
                </span>
              </li>
            </ul>
          </div>

          <div className="grid min-w-0 gap-3.5 px-5 sm:px-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:rounded-[var(--radius-inner)] lg:bg-background/65 lg:p-6">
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

          </div>

          <div className="grid min-w-0 gap-3.5 px-5 sm:px-6 lg:col-start-1 lg:row-start-2 lg:gap-2 lg:px-0 lg:pt-1">
            <Separator className="lg:hidden" />

            <div className="grid min-w-0 justify-items-center gap-2 text-center lg:justify-items-start lg:text-left">
              <p className="text-xs text-muted-foreground">
                Beadles++ is an independent, optional tool for ADNU classes.
              </p>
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
