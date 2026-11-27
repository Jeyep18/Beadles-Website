import { useContext, useState } from "react";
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
type RegisterMark = "P" | "A" | "L";

const REGISTER_ROWS: ReadonlyArray<{
  name: string;
  initialMark: RegisterMark;
}> = [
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
    <aside aria-label="Attendance register preview" className="min-w-0">
      <Card className="gap-4 py-5">
        <CardHeader className="gap-3 border-b border-border-subtle pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="brand">CSMC 101 · Section A</Badge>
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
              Discrete Structures
            </h2>
            <CardDescription className="tabular-nums">
              Mon, Nov 23 · 9:00 AM · Face to face
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="grid gap-3">
          <ul className="grid gap-2" aria-label="Example attendance marks">
            {REGISTER_ROWS.map((entry) => {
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
                    aria-label={`Mark for ${entry.name}`}
                    className="flex shrink-0 items-center gap-1"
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
                            "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[calc(var(--radius-inner)-3px)] text-xs font-semibold select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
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

          <div className="grid gap-1.5 border-t border-border-subtle pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground tabular-nums">
                {counts.P} Present · {counts.L} Late · {counts.A} Absent
              </p>
              <span className="text-xs text-muted-foreground">
                Tap P, A, or L
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Beadles save private drafts before publishing. Linked students see
              only their own published marks.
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

  const defaultTarget = hasInvite ? "/join" : "/classes";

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
            ? "You have a class invite ready. Choose Student to finish joining, or choose Beadle if you manage a class."
            : "Choose your role to review how Beadle works and open your classes."}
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
            <Badge variant="secondary">Approved access</Badge>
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
                and reach your beadle about any mark.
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
                    Checking beadle access…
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
                    ) does not have beadle access yet. Contact{" "}
                    <span className="font-semibold text-foreground">
                      John Francis Espiritu
                    </span>{" "}
                    on Facebook to request beadle access.
                  </p>
                  <p>
                    If you are joining a class as a student, continue as a
                    student instead.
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
                    Your account is approved for beadle access. Create your
                    class, record private drafts, publish attendance, and log
                    corrections.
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

  return (
    <div className="my-auto grid gap-8 py-2 sm:py-6">
      <section
        aria-labelledby="landing-heading"
        className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-12"
      >
        <div className="grid min-w-0 gap-5">
          <div className="grid gap-2.5">
            <Badge variant="brand">@adnu.edu.ph · Class attendance</Badge>
            <h1 id="landing-heading">Class attendance, in one place</h1>
            <p className="max-w-xl text-base text-muted-foreground">
              Beadles record private drafts and publish confirmed marks. Linked
              students check their own attendance history.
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
                  Use your @adnu.edu.ph Google account. Your class beadle
                  approves class access.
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
                    Student sign-in is optional. Declining to register does not
                    count as an absence.
                  </p>

                  <details className="beadle-disclosure">
                    <summary className="text-sm">
                      Opening from Messenger?
                    </summary>
                    <p className="px-4 py-3 text-sm text-muted-foreground">
                      Open this link in Chrome or Safari so Google sign-in can
                      finish in the same browser.
                    </p>
                  </details>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <Link
                      to="/privacy"
                      className="inline-flex min-h-11 items-center font-medium underline decoration-border transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current"
                    >
                      Privacy notice
                    </Link>
                    <Link
                      to="/guide"
                      className="inline-flex min-h-11 items-center font-medium underline decoration-border transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current"
                    >
                      Feature guide
                    </Link>
                    <Link
                      to="/about"
                      className="inline-flex min-h-11 items-center font-medium underline decoration-border transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current"
                    >
                      About Beadle
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        </div>

        <div className="min-w-0">
          <AttendanceRegisterPreview />
        </div>
      </section>
    </div>
  );
}
