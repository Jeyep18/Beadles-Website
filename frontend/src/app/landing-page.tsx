import { type ReactNode, useContext, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useSearch } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Eye,
  FileClock,
  GraduationCap,
  Link2,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth, useVerificationPaused } from "@/features/auth/context";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import {
  hasSeenOnboarding,
  markOnboardingSeen,
} from "@/features/auth/onboarding";
import { ClassesContext } from "@/features/classes/context";
import { readInviteIntent } from "@/features/classes/invite-intent";
import { cn } from "@/lib/utils";

type OnboardingRole = "student" | "beadle";
type SampleMark = "P" | "A" | "L";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const SAMPLE_REGISTER_ROWS: ReadonlyArray<{
  name: string;
  initialMark: SampleMark;
}> = [
  { name: "Cruz, Amihan", initialMark: "P" },
  { name: "Peña, Tomas", initialMark: "P" },
  { name: "Santos, Laya", initialMark: "L" },
  { name: "Reyes, Marco", initialMark: "A" },
];

const SAMPLE_MARK_OPTIONS: ReadonlyArray<{
  code: SampleMark;
  label: string;
}> = [
  { code: "P", label: "Present" },
  { code: "A", label: "Absent" },
  { code: "L", label: "Late" },
];

const STUDENT_FEATURES = [
  {
    title: "Join with a class invite",
    detail:
      "Submit your roster name using the private invite link from your main beadle.",
    icon: Link2,
  },
  {
    title: "Check published attendance",
    detail:
      "See your own Present, Absent, and Late marks once attendance is published.",
    icon: Eye,
  },
  {
    title: "Get help with a mark",
    detail:
      "Copy meeting details to reach your beadle through your class's approved channel.",
    icon: MessageSquare,
  },
] as const;

const BEADLE_FEATURES = [
  {
    title: "Class and roster setup",
    detail:
      "Create your class, add or paste roster names, and share private invite links.",
    icon: Users,
  },
  {
    title: "Join request review",
    detail:
      "Approve or deny student link requests against the exact roster entry.",
    icon: ShieldCheck,
  },
  {
    title: "Private drafts and publishing",
    detail:
      "Mark attendance privately, review the full eligible roster, and publish cleanly.",
    icon: ClipboardCheck,
  },
  {
    title: "Audited corrections",
    detail:
      "Record post-publication changes with a reason and visible history.",
    icon: FileClock,
  },
] as const;

const MEETING_FLOW_STEPS = [
  {
    step: "01",
    title: "Draft privately",
    detail:
      "Open a scheduled meeting and mark Present, Late, or Absent in a private draft saved only for the class beadle.",
  },
  {
    step: "02",
    title: "Review full eligible roster",
    detail:
      "Confirm every eligible roster member against observed attendance before anything reaches students.",
  },
  {
    step: "03",
    title: "Publish cleanly",
    detail:
      "Publish finalized marks in one step so linked students see only their own records and approved contact channel.",
  },
] as const;

function hasIntersectionObserver(): boolean {
  return typeof IntersectionObserver !== "undefined";
}

function RevealSection({
  id,
  "aria-labelledby": ariaLabelledBy,
  className,
  children,
}: {
  id?: string | undefined;
  "aria-labelledby": string;
  className?: string | undefined;
  children: ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();
  const canAnimateInView = !prefersReducedMotion && hasIntersectionObserver();

  if (!canAnimateInView) {
    return (
      <section
        id={id}
        aria-labelledby={ariaLabelledBy}
        className={className}
      >
        {children}
      </section>
    );
  }

  return (
    <motion.section
      id={id}
      aria-labelledby={ariaLabelledBy}
      className={className}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.38, ease: EASE_OUT }}
    >
      {children}
    </motion.section>
  );
}

function SampleAttendanceRegister() {
  const [marks, setMarks] = useState<Record<string, SampleMark>>(() =>
    Object.fromEntries(
      SAMPLE_REGISTER_ROWS.map((row) => [row.name, row.initialMark]),
    ),
  );

  const counts = SAMPLE_REGISTER_ROWS.reduce(
    (acc, row) => {
      const current = marks[row.name] ?? row.initialMark;
      acc[current] += 1;
      return acc;
    },
    { P: 0, L: 0, A: 0 },
  );

  return (
    <aside aria-label="Sample attendance register" className="min-w-0">
      <Card className="gap-4 py-5">
        <CardHeader className="gap-3 border-b border-border-subtle pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="brand">Sample register · Fictional data</Badge>
            <span
              data-mark="P"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--mark-fill)] px-2.5 py-1 text-xs leading-none font-semibold text-[var(--mark-ink)]"
            >
              <Check aria-hidden="true" className="size-3 stroke-[2.5]" />
              <span>Published</span>
            </span>
          </div>
          <div className="grid gap-0.5">
            <h2 className="text-base leading-snug font-semibold tracking-tight">
              CSMC 101 · Section A
            </h2>
            <CardDescription className="tabular-nums">
              Mon, Nov 23 · 09:00 · Asia/Manila
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="grid gap-3">
          <ul className="grid gap-2" aria-label="Sample student marks">
            {SAMPLE_REGISTER_ROWS.map((entry) => {
              const current = marks[entry.name] ?? entry.initialMark;
              return (
                <li
                  key={entry.name}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 px-3 py-1.5"
                >
                  <span className="min-w-0 truncate text-sm font-medium text-foreground">
                    {entry.name}
                  </span>
                  <div
                    role="group"
                    aria-label={`Sample mark for ${entry.name}`}
                    className="flex shrink-0 items-center gap-1"
                  >
                    {SAMPLE_MARK_OPTIONS.map((option) => {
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
                            "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[calc(var(--radius-inner)-3px)] text-xs font-semibold select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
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

          <div className="grid gap-2 border-t border-border-subtle pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground tabular-nums">
                {counts.P} Present · {counts.L} Late · {counts.A} Absent
              </p>
              <span className="text-xs text-muted-foreground">
                Tap P, A, or L
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Fictional sample. Beadles save private drafts before publishing;
              students see only their own published marks.
            </p>
          </div>
        </CardContent>
      </Card>
    </aside>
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

  const activeClasses =
    beadleQuery.data?.classes.filter((row) => !row.archived_at) ?? [];
  const beadleWorkspaceTarget =
    hasInvite || activeClasses.length === 0 ? "/access/classes" : "/access";

  function handleSignOut() {
    if (allowAttendanceNavigation()) void controller.signOut();
  }

  function handleContinue() {
    markOnboardingSeen(userId);
  }

  return (
    <section
      className="mx-auto grid w-full max-w-3xl gap-6 sm:my-auto"
      aria-labelledby="onboarding-heading"
    >
      <div className="grid gap-2">
        <p className="text-sm font-medium text-brand-text">
          Signed in as <span className="break-all">{email}</span>
        </p>
        <h1 id="onboarding-heading">How will you use Beadle?</h1>
        <p className="max-w-2xl text-muted-foreground">
          {hasInvite
            ? "You have a class invite ready. Choose Student to continue joining, or choose Beadle if you manage a class."
            : "Choose your role to see the features for your workflow and open your workspace."}
        </p>
      </div>

      {verificationError && (
        <Alert
          role="alert"
          variant="destructive"
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <p>{verificationError}</p>
          <Button onClick={() => void controller.refresh(userId)}>
            Recheck session
          </Button>
        </Alert>
      )}

      <div
        className="grid gap-3 sm:grid-cols-2"
        role="group"
        aria-label="Choose your role"
      >
        <button
          type="button"
          aria-pressed={selectedRole === "beadle"}
          onClick={() => setSelectedRole("beadle")}
          className={cn(
            "role-choice-card",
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
            <Badge variant="secondary">Verified access</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Set up a class roster, review join requests, save private drafts,
            and publish attendance.
          </p>
        </button>

        <button
          type="button"
          aria-pressed={selectedRole === "student"}
          onClick={() => setSelectedRole("student")}
          className={cn(
            "role-choice-card",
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
                Suggested · Invite ready
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Join with your class invite, check your own published marks, and get
            help with an issue.
          </p>
        </button>
      </div>

      {selectedRole === "student" && (
        <section aria-labelledby="student-intro-heading">
          <Card className="gap-4 py-5">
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
                and get help with a mark.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <ul className="grid gap-3 sm:grid-cols-3">
                {STUDENT_FEATURES.map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <li
                      key={feature.title}
                      className="grid content-start gap-1.5 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 p-3.5"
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
                  <Link to="/access/classes" onClick={handleContinue}>
                    Continue to classes
                  </Link>
                </Button>
                {!hasInvite && (
                  <Button asChild variant="outline">
                    <Link to="/access" onClick={handleContinue}>
                      Open attendance
                    </Link>
                  </Button>
                )}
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
                  We couldn&apos;t check beadle access. Try again when
                  you&apos;re connected.
                </AlertDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                {classes && (
                  <Button
                    disabled={paused || beadleQuery.isFetching}
                    onClick={() => void beadleQuery.refetch()}
                  >
                    Retry
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => setSelectedRole("student")}
                >
                  Continue as student
                </Button>
              </div>
            </Alert>
          ) : beadleQuery.isPending || !beadleQuery.data ? (
            <section role="status">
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
                    is on the approved beadles list.
                  </CardDescription>
                </CardHeader>
              </Card>
            </section>
          ) : !beadleQuery.data.canCreate ? (
            <Alert
              role="status"
              className="grid gap-3 bg-surface-raised p-4 shadow-raised sm:p-6"
            >
              <div className="grid gap-1.5">
                <AlertTitle className="text-lg">
                  Beadle access required
                </AlertTitle>
                <AlertDescription className="grid gap-2 text-sm text-muted-foreground">
                  <p>
                    This university account (
                    <span className="break-all font-medium text-foreground">
                      {email}
                    </span>
                    ) doesn&apos;t have beadle access. Contact{" "}
                    <span className="font-semibold text-foreground">
                      John Francis Espiritu
                    </span>{" "}
                    on Facebook, the Beadle developer, to request access.
                  </p>
                  <p>
                    If you are joining a class as a student, you can continue as
                    a student right away.
                  </p>
                </AlertDescription>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button onClick={() => setSelectedRole("student")}>
                  Continue as student
                </Button>
                <Button variant="outline" onClick={handleSignOut}>
                  Use another account
                </Button>
              </div>
            </Alert>
          ) : (
            <section aria-labelledby="beadle-intro-heading">
              <Card className="gap-4 py-5">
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
                    Your account is approved for beadle access. Set up your
                    class, record private drafts, publish attendance, and log
                    audited corrections.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {BEADLE_FEATURES.map((feature) => {
                      const Icon = feature.icon;
                      return (
                        <li
                          key={feature.title}
                          className="grid content-start gap-1.5 rounded-[var(--radius-inner)] border border-border-subtle bg-background/80 p-3.5"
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
                  <p className="text-sm text-muted-foreground">
                    You can also join another class as a student using a class
                    invite.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button asChild>
                      <Link to={beadleWorkspaceTarget} onClick={handleContinue}>
                        Continue to workspace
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
          to={hasInvite ? "/access/classes" : "/access"}
          onClick={handleContinue}
          className="inline-flex min-h-11 items-center gap-1.5 font-medium text-brand-text underline"
        >
          <span>Go directly to workspace</span>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        <Button variant="ghost" onClick={handleSignOut}>
          <LogOut aria-hidden="true" className="size-4" />
          <span>Sign out</span>
        </Button>
      </div>
    </section>
  );
}

export function LandingPage() {
  const { state, controller } = useAuth();
  const search = useSearch({ strict: false });
  const forceGuide = Boolean(search.guide);
  const prefersReducedMotion = useReducedMotion();

  if (state.status === "pending-access") {
    if (!forceGuide && hasSeenOnboarding(state.userId)) {
      return (
        <Navigate
          to={readInviteIntent() ? "/access/classes" : "/access"}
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

  const animateHero = !prefersReducedMotion;

  return (
    <div className="grid gap-12 pb-6 sm:gap-16 sm:pb-10">
      {/* Above the fold: Login card comes first in DOM so it leads 390x844 mobile */}
      <section
        aria-labelledby="landing-heading"
        className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:items-center lg:gap-10"
      >
        <motion.div
          className="grid min-w-0 gap-4 sm:gap-5"
          initial={animateHero ? { opacity: 0, y: 10 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={
            animateHero ? { duration: 0.34, ease: EASE_OUT } : { duration: 0 }
          }
        >
          <div className="grid gap-2.5">
            <Badge variant="brand">@adnu.edu.ph · Attendance workspace</Badge>
            <h1 id="landing-heading">Class attendance, in one place</h1>
            <p className="max-w-xl text-base text-muted-foreground">
              Beadles record and publish attendance. Students check their own
              published marks.
            </p>
          </div>

          <section aria-labelledby="signin-heading" className="min-w-0">
            <Card className="max-w-lg gap-4 py-5">
              <CardHeader className="gap-1">
                <h2
                  id="signin-heading"
                  className="text-lg leading-snug font-semibold tracking-tight"
                >
                  Sign in to Beadle
                </h2>
                <CardDescription>
                  Use your @adnu.edu.ph Google account. Your beadle approves
                  class access.
                </CardDescription>
              </CardHeader>

              <CardContent className="grid gap-4">
                {state.status === "unconfigured" && (
                  <Alert>
                    <AlertTitle>Sign-in unavailable</AlertTitle>
                    <AlertDescription>{state.message}</AlertDescription>
                  </Alert>
                )}

                {state.status === "error" && (
                  <Alert variant="destructive" role="alert">
                    <AlertTitle>Sign-in needs attention</AlertTitle>
                    <AlertDescription>{state.message}</AlertDescription>
                  </Alert>
                )}

                <div className="grid gap-2.5">
                  <GoogleSignIn />
                  {state.status === "error" && (
                    <Button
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

                <Separator />

                <div className="grid gap-2.5">
                  <p className="text-sm text-muted-foreground">
                    Student sign-in is optional.
                  </p>
                  <details className="beadle-disclosure">
                    <summary className="text-sm">
                      Opening from Messenger?
                    </summary>
                    <p className="px-4 py-3 text-sm text-muted-foreground">
                      Open this link in Chrome or Safari. Start and finish
                      sign-in in the same browser.
                    </p>
                  </details>
                </div>
              </CardContent>
            </Card>
          </section>
        </motion.div>

        <motion.div
          className="min-w-0"
          initial={animateHero ? { opacity: 0, y: 14 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={
            animateHero
              ? { duration: 0.4, delay: 0.06, ease: EASE_OUT }
              : { duration: 0 }
          }
        >
          <SampleAttendanceRegister />
        </motion.div>
      </section>

      {/* Section 2: Built for Beadles */}
      <RevealSection aria-labelledby="beadles-heading" className="grid gap-5">
        <div className="grid gap-1.5">
          <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
            Built for Beadles
          </p>
          <h2
            id="beadles-heading"
            className="text-2xl font-semibold tracking-tight"
          >
            Run roll call without leaking drafts
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
            Every step from roster import to post-publication correction stays
            scoped to your class.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {BEADLE_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} className="gap-2 py-5">
                  <CardHeader className="gap-2.5">
                  <div className="inline-flex size-9 items-center justify-center rounded-[var(--radius-inner)] bg-brand-tint text-brand-text">
                    <Icon aria-hidden="true" className="size-4" />
                  </div>
                  <h3 className="text-base leading-snug font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    {feature.detail}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </RevealSection>

      {/* Section 3: Clear for Students */}
      <RevealSection aria-labelledby="students-heading" className="grid gap-5">
        <div className="grid gap-1.5">
          <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
            Clear for Students
          </p>
          <h2
            id="students-heading"
            className="text-2xl font-semibold tracking-tight"
          >
            Your own published marks, nothing extra
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
            Classmates never browse the full class list, and unpublished drafts
            stay invisible.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {STUDENT_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} className="gap-2 py-5">
                  <CardHeader className="gap-2.5">
                  <div className="inline-flex size-9 items-center justify-center rounded-[var(--radius-inner)] bg-brand-tint text-brand-text">
                    <Icon aria-hidden="true" className="size-4" />
                  </div>
                  <h3 className="text-base leading-snug font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    {feature.detail}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </RevealSection>

      {/* Section 4: How a meeting flows + compact bottom sign-in CTA */}
      <RevealSection aria-labelledby="flow-heading" className="grid gap-6">
        <div className="grid gap-1.5">
          <p className="text-xs font-semibold tracking-wide text-brand-text uppercase">
            How a meeting flows
          </p>
          <h2
            id="flow-heading"
            className="text-2xl font-semibold tracking-tight"
          >
            Three deliberate steps per session
          </h2>
        </div>

        <ol className="grid gap-4 md:grid-cols-3">
          {MEETING_FLOW_STEPS.map((item) => (
            <li key={item.step} className="min-w-0">
              <Card className="h-full gap-2 py-5">
                <CardHeader className="gap-2">
                  <span className="inline-flex w-fit items-center rounded-[var(--radius-inner)] bg-brand-tint px-2.5 py-1 text-xs font-semibold text-brand-text tabular-nums">
                    {item.step}
                  </span>
                  <h3 className="text-base leading-snug font-semibold tracking-tight">
                    {item.title}
                  </h3>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{item.detail}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>

        <Card className="py-5">
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid gap-1">
              <h3 className="text-base font-semibold tracking-tight text-foreground">
                Ready to open your class workspace?
              </h3>
              <p className="text-sm text-muted-foreground">
                Sign in with your @adnu.edu.ph Google account to continue.
              </p>
            </div>
            <div className="w-full shrink-0 sm:w-auto">
              <GoogleSignIn
                label="Sign in with @adnu.edu.ph"
                loadingLabel="Starting sign-in..."
                className="sm:w-auto"
              />
            </div>
          </CardContent>
        </Card>
      </RevealSection>
    </div>
  );
}
