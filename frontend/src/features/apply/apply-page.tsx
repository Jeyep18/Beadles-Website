import { useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  LockKeyhole,
  LogOut,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth, useVerificationPaused } from "@/features/auth/context";
import { isInAppBrowser, OPEN_IN_BROWSER } from "@/features/auth/policy";
import { acknowledgeTour, markOnboardingSeen } from "@/features/auth/onboarding";
import {
  AtLimitPanel,
  canRequestMoreClassSlots,
  ClassSlotRequestSection,
  CreationPausedCard,
  resolveCreateClassState,
  SuspendedAccessCard,
} from "@/features/classes/access";
import { ClassesContext } from "@/features/classes/context";
import {
  ClassCommandError,
  type BeadleApplication,
  type BeadleApplicationStatus,
  type ClassesGateway,
  type LaunchStatus,
} from "@/features/classes/gateway";
import { PRIVACY_NOTICE_VERSION } from "@/features/classes/model";
import { useClassesData, useLaunchStatus } from "@/features/classes/queries";
import { useOnline } from "@/lib/use-online";
import { cn } from "@/lib/utils";
import { clearApplyIntent, setApplyIntent } from "./apply-intent";

const statusHeading: Record<BeadleApplicationStatus, string> = {
  pending: "Pending review",
  approved: "Approved",
  denied: "Not approved",
};

function formatManilaTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${parsed.toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} (Manila time)`;
}

function MascotWrap({ className }: { className?: string }) {
  return (
    <img
      src="/mascot/kiko-hero.png"
      alt=""
      width={120}
      height={119}
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
      className={cn(
        "mascot-wrap-float float-right mb-1.5 ml-3.5 size-28 object-contain select-none sm:size-32",
        className,
      )}
    />
  );
}

function ApplicationPrivacySummary({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        "grid min-w-0 gap-2 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 p-3.5 text-sm",
        compact && "p-3",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <Shield aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
          <span>Application privacy notice</span>
        </span>
        <Badge variant="outline" className="tabular-nums">
          Version {PRIVACY_NOTICE_VERSION}
        </Badge>
      </div>
      <p className="leading-relaxed text-muted-foreground">
        Requesting beadle access collects your verified @adnu.edu.ph email
        address, your full name, any optional referral note you share, the
        privacy notice version, and submission and review timestamps. John
        Francis Espiritu reviews each request personally. You can check your
        application status on this page. You may also receive an update through
        your university email. Requests are deleted 12 months after
        submission unless the account still has beadle access. Do not enter
        class lists, student attendance marks, or excuse details here.
      </p>
      <div>
        <Link
          to="/privacy"
          className="inline-flex min-h-11 items-center text-xs font-semibold text-brand-text underline"
        >
          Read full privacy notice
        </Link>
      </div>
    </div>
  );
}

function FacultyReviewBanner() {
  return (
    <Alert role="status" className="grid gap-1.5 border-primary/25 bg-brand-tint/35">
      <AlertTitle className="text-sm font-semibold text-foreground">
        New beadle approvals are paused
      </AlertTitle>
      <AlertDescription className="text-sm text-muted-foreground">
        You can still check your application status here. Please continue
        using your class&apos;s regular attendance process.
      </AlertDescription>
    </Alert>
  );
}

function ApplicationIntakeNotice({
  checking,
  retry,
  onSignIn,
  timedOut,
}: {
  checking: boolean;
  retry: (() => void) | undefined;
  /** Signed-out visitors who already applied can still sign in to see their status. */
  onSignIn?: (() => void) | undefined;
  timedOut?: boolean | undefined;
}) {
  return (
    <Card className="py-5">
      <CardHeader className="gap-2">
        <LockKeyhole aria-hidden="true" className="size-5 text-brand-text" />
        <CardTitle role="status" className="text-xl">
          {checking
            ? "Checking application availability…"
            : retry
              ? "Couldn’t check applications"
              : "Early access applications are currently closed"}
        </CardTitle>
        {!checking && (
          <CardDescription>
            {retry
              ? "We couldn't check whether applications are open. Try again."
              : "Check back when the next group of beadles is invited to apply."}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {retry && <Button onClick={retry}>Check again</Button>}
        {onSignIn && !checking && !retry && (
          <Button onClick={onSignIn}>
            {timedOut ? "Try again" : "Already applied? Sign in to check status"}
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/">Back to Beadles++</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export function ApplyPage() {
  const { state, controller } = useAuth();
  const online = useOnline();
  const gateway = useContext(ClassesContext);
  const launchStatus = useLaunchStatus({ enabled: gateway !== null });
  const intake = useQuery({
    queryKey: ["beadle-application-intake"],
    queryFn: () => gateway!.applicationsOpen(),
    enabled: gateway !== null,
    retry: false,
    refetchOnMount: "always",
  });
  const activationOpen = launchStatus.data?.activationOpen === true;
  const classCreationOpen = launchStatus.data?.classCreationOpen === true;
  const launchStatusFailed =
    !launchStatus.data && launchStatus.errorUpdateCount > 0;
  const launchStatusLoading = launchStatus.isLoading && !launchStatusFailed;
  const launchStatusUnknown =
    launchStatusFailed || (gateway !== null && launchStatus.isPending);
  const intakeOpen = intake.isSuccess && intake.data;
  const intakeNotice = (
    <ApplicationIntakeNotice
      checking={intake.isLoading || launchStatusLoading}
      retry={intake.isError ? () => void intake.refetch() : undefined}
    />
  );

  if (state.status === "loading") {
    return (
      <section
        className="mx-auto my-auto grid w-full max-w-xl min-w-0 gap-4 py-4"
        aria-busy="true"
      >
        <Card className="py-5">
          <CardHeader className="gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </CardHeader>
          <CardContent className="grid gap-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
        <p role="status" className="sr-only">
          Checking sign-in...
        </p>
      </section>
    );
  }

  if (state.status === "pending-access") {
    return (
      <SignedInApplyView
        key={state.userId}
        userId={state.userId}
        email={state.email}
        verificationError={state.verificationError}
        intakeOpen={intakeOpen}
        intakeNotice={intakeNotice}
        launchStatus={launchStatus.data}
        launchStatusLoading={launchStatusLoading}
        launchStatusFailed={launchStatusFailed}
        launchStatusChecking={launchStatus.isFetching}
        onRetryLaunchStatus={() => void launchStatus.refetch()}
      />
    );
  }

  if (state.status !== "unconfigured" && isInAppBrowser(navigator.userAgent)) {
    return (
      <section className="mx-auto my-auto grid w-full max-w-xl gap-4 py-6">
        <h1 className="text-2xl font-semibold">
          {activationOpen
            ? "Start managing classes"
            : launchStatusUnknown
              ? "Class management access"
              : "Request beadle access"}
        </h1>
        <Alert><AlertDescription>{OPEN_IN_BROWSER}</AlertDescription></Alert>
        {!activationOpen && !launchStatusUnknown && !intakeOpen && intakeNotice}
      </section>
    );
  }

  const isUnconfigured = state.status === "unconfigured";

  async function handleTryAnotherAccount() {
    if (!allowAttendanceNavigation()) return;
    await controller.signOut();
    if (controller.getSnapshot().status === "signed-out") {
      await controller.signIn(setApplyIntent);
    }
  }

  function handleClearSession() {
    if (!allowAttendanceNavigation()) return;
    clearApplyIntent();
    void controller.signOut();
  }

  const accountRecovery = state.status === "error" && (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={!online}
        onClick={() => void handleTryAnotherAccount()}
      >
        Try another account
      </Button>
      <Button type="button" variant="ghost" onClick={handleClearSession}>
        Sign out / clear session
      </Button>
    </>
  );

  if (launchStatusUnknown && !launchStatusFailed && !isUnconfigured) {
    return (
      <section className="mx-auto my-auto grid w-full max-w-xl gap-4 py-6">
        <header className="grid gap-2">
          <Badge variant="brand" className="justify-self-start">
            Beadle access
          </Badge>
          <h1>Class management access</h1>
        </header>
        {state.status === "error" && <p role="alert">{state.message}</p>}
        <p role="status" className="text-sm text-muted-foreground">
          {online
            ? "Checking availability…"
            : "You are offline. Reconnect to check availability."}
        </p>
        <div className="flex flex-wrap gap-2">
          {accountRecovery}
          <Button asChild variant="ghost">
            <Link to="/">Back to Beadles++</Link>
          </Button>
        </div>
      </section>
    );
  }

  if (launchStatusFailed && !isUnconfigured) {
    return (
      <section className="mx-auto my-auto grid w-full max-w-xl gap-4 py-6">
        <header className="grid gap-2">
          <Badge variant="brand" className="justify-self-start">
            Beadle access
          </Badge>
          <h1>Class management access</h1>
        </header>
        {state.status === "error" && <p role="alert">{state.message}</p>}
        <Card className="py-5">
          <CardHeader className="gap-2">
            <ShieldAlert
              aria-hidden="true"
              className="size-5 text-destructive"
            />
            <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
              Could not check class management availability
            </h2>
            <CardDescription>
              Beadles++ could not check whether self-service activation or
              applications are open right now. Check your connection and try
              again.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={launchStatus.isFetching}
              onClick={() => void launchStatus.refetch()}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              <span>{launchStatus.isFetching ? "Checking…" : "Check again"}</span>
            </Button>
            {online && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setApplyIntent();
                  void controller.signIn();
                }}
              >
                {state.status === "error" && state.timedOut
                  ? "Try again"
                  : "Already applied? Sign in to check status"}
              </Button>
            )}
            {accountRecovery}
            <Button asChild variant="ghost">
              <Link to="/">Back to Beadles++</Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    );
  }

  if (activationOpen && !isUnconfigured) {
    return (
      <section
        aria-labelledby="apply-self-service-heading"
        className="mx-auto my-auto grid w-full max-w-xl min-w-0 gap-6 py-2 sm:py-6"
      >
        <header className="grid min-w-0 gap-3">
          <Badge variant="brand">Beadle access</Badge>
          <h1 id="apply-self-service-heading">Start managing classes</h1>
          <div className="flow-root min-w-0">
            <MascotWrap />
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              No manual application is needed. Sign in with your verified
              @adnu.edu.ph Google account, confirm your beadle responsibilities
              once, and create your first class.
            </p>
          </div>
        </header>

        <Card className="min-w-0 gap-4 py-5">
          <CardHeader className="gap-1">
            <h2 className="text-lg leading-snug font-semibold tracking-tight text-foreground">
              Sign in with your @adnu.edu.ph account
            </h2>
            <CardDescription>
              {classCreationOpen
                ? "After signing in, you can confirm your responsibilities and open class setup right away."
                : "New class creation is temporarily paused right now. You can still sign in to view your classes."}
            </CardDescription>
          </CardHeader>

          <CardContent className="grid min-w-0 gap-4">
            {state.status === "error" && (
              <Alert variant="destructive" role="alert">
                <AlertTitle>Sign-in needs attention</AlertTitle>
                <AlertDescription className="[overflow-wrap:anywhere]">
                  {state.message}
                </AlertDescription>
              </Alert>
            )}

            {!online && (
              <Alert variant="warning" role="status">
                <AlertDescription>
                  You are offline. Reconnect before starting Google sign-in.
                </AlertDescription>
              </Alert>
            )}

            <div className="grid min-w-0 gap-2.5">
              <Button
                type="button"
                size="lg"
                className="w-full min-w-0 shadow-raised"
                disabled={!online}
                onClick={() => {
                  setApplyIntent();
                  void controller.signIn();
                }}
              >
                <span className="truncate">
                  {state.status === "error" && state.timedOut
                    ? "Try again"
                    : "Continue with university Google account"}
                </span>
              </Button>

              {state.status === "error" && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-w-0 flex-1"
                    disabled={!online}
                    onClick={() => {
                      void handleTryAnotherAccount();
                    }}
                  >
                    Try another account
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-w-0 flex-1"
                    onClick={handleClearSession}
                  >
                    Sign out / clear session
                  </Button>
                </div>
              )}
            </div>

            <Separator />

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <Link
                to="/privacy"
                className="inline-flex min-h-11 items-center text-xs font-semibold text-brand-text underline"
              >
                Read privacy notice
              </Link>

              <Link
                to="/"
                onClick={() => clearApplyIntent()}
                className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted-foreground underline can-hover:hover:text-foreground"
              >
                <ArrowLeft aria-hidden="true" className="size-3.5 shrink-0" />
                <span>Back to home</span>
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>
    );
  }

  // Without backend configuration there is no intake to check; the form below
  // explains that sign-in is unavailable instead of claiming intake is closed.
  if (!intakeOpen && state.status !== "unconfigured") {
    return (
      <section className="mx-auto my-auto grid w-full max-w-xl gap-4 py-6">
        <header className="grid gap-2">
          <Badge variant="brand" className="justify-self-start">Beadles++ Early Access</Badge>
          <h1>Request beadle access</h1>
        </header>
        {state.status === "error" && <p role="alert">{state.message}</p>}
        <ApplicationIntakeNotice
          checking={intake.isLoading || launchStatusLoading}
          timedOut={state.status === "error" && state.timedOut}
          retry={intake.isError ? () => void intake.refetch() : undefined}
          onSignIn={
            online
              ? () => {
                  setApplyIntent();
                  void controller.signIn();
                }
              : undefined
          }
        />
      </section>
    );
  }

  return (
    <section
      aria-labelledby="apply-heading"
      className="mx-auto my-auto grid w-full max-w-xl min-w-0 gap-6 py-2 sm:py-6"
    >
      <header className="grid min-w-0 gap-3">
        <Badge variant="brand">Beadle access</Badge>
        <h1 id="apply-heading">Request beadle access</h1>
        <div className="flow-root min-w-0">
          <MascotWrap />
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Beadles++ is an independent, optional attendance tool for ADNU
            beadles and students that runs alongside the existing university
            attendance process, where the course professor remains the authority
            on attendance decisions and final grades. Sign in with your
            university Google account to request manual beadle approval or
            check an existing request.
          </p>
        </div>
      </header>

      <Card className="min-w-0 gap-4 py-5">
        <CardHeader className="gap-1">
          <CardTitle className="text-lg">
            Step 1. Verify your @adnu.edu.ph account
          </CardTitle>
          <CardDescription>
            Sign in with Google so approved beadle access attaches to your
            account.
          </CardDescription>
        </CardHeader>

        <CardContent className="grid min-w-0 gap-4">
          <ApplicationPrivacySummary compact />

          {isUnconfigured && (
            <Alert>
              <AlertTitle>Sign-in unavailable</AlertTitle>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          )}

          {state.status === "error" && (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Sign-in needs attention</AlertTitle>
              <AlertDescription className="[overflow-wrap:anywhere]">
                {state.message}
              </AlertDescription>
            </Alert>
          )}

          {!online && (
            <Alert variant="warning" role="status">
              <AlertDescription>
                You are offline. Reconnect before starting Google sign-in.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid min-w-0 gap-2.5">
            <Button
              type="button"
              size="lg"
              className="w-full min-w-0 shadow-raised"
              disabled={!online || isUnconfigured}
              onClick={() => {
                setApplyIntent();
                void controller.signIn();
              }}
            >
              <span className="truncate">
                {state.status === "error" && state.timedOut ? "Try again" : "Continue with university Google account"}
              </span>
            </Button>

            {state.status === "error" && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-w-0 flex-1"
                  disabled={!online || isUnconfigured}
                  onClick={() => {
                    void handleTryAnotherAccount();
                  }}
                >
                  Try another account
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-w-0 flex-1"
                  onClick={handleClearSession}
                >
                  Sign out / clear session
                </Button>
              </div>
            )}
          </div>

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <button
              type="button"
              disabled={!online || isUnconfigured}
              onClick={() => {
                clearApplyIntent();
                void controller.signIn();
              }}
              className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5 text-left font-medium text-brand-text underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              <GraduationCap aria-hidden="true" className="size-4 shrink-0" />
              <span>Student? Sign in without applying</span>
            </button>

            <Link
              to="/"
              onClick={() => clearApplyIntent()}
              className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted-foreground underline can-hover:hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5 shrink-0" />
              <span>Back to home</span>
            </Link>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

function SignedInApplyView({
  userId,
  email,
  verificationError,
  intakeOpen,
  intakeNotice,
  launchStatus,
  launchStatusLoading,
  launchStatusFailed,
  launchStatusChecking,
  onRetryLaunchStatus,
}: {
  userId: string;
  email: string;
  verificationError: string | undefined;
  intakeOpen: boolean;
  intakeNotice: ReactNode;
  launchStatus: LaunchStatus | undefined;
  launchStatusLoading: boolean;
  launchStatusFailed: boolean;
  launchStatusChecking: boolean;
  onRetryLaunchStatus: () => void;
}) {
  const { controller } = useAuth();
  const gateway = useContext(ClassesContext);
  const paused = useVerificationPaused();
  const [keepSlotRequestMounted, setKeepSlotRequestMounted] = useState(false);
  useEffect(clearApplyIntent, [userId]);
  const classesQuery = useClassesData(userId);

  function handleSignOut() {
    if (!allowAttendanceNavigation()) return;
    clearApplyIntent();
    void controller.signOut();
  }

  function handleStudentContinue() {
    clearApplyIntent();
    markOnboardingSeen(userId);
    // A first-time student has nothing "new since last visit" to be told about.
    acknowledgeTour(userId);
  }

  if (!gateway || (classesQuery.isError && !classesQuery.data)) {
    return (
      <section
        aria-labelledby="apply-unavailable-heading"
        className="mx-auto my-auto grid w-full max-w-xl min-w-0 gap-4 py-4"
      >
        <Alert variant="destructive" role="alert" className="grid gap-3 p-4 sm:p-5">
          <div className="flex items-start gap-2.5">
            <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <div className="grid min-w-0 gap-1">
              <h1
                id="apply-unavailable-heading"
                className="text-xl font-semibold tracking-tight"
              >
                Application status unavailable
              </h1>
              <AlertDescription>
                Beadles++ could not check your account status right now. Check
                your connection and try again.
              </AlertDescription>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {gateway && (
              <Button
                type="button"
                disabled={paused || classesQuery.isFetching}
                onClick={() => void classesQuery.refetch()}
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                <span>Retry</span>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link to="/classes" onClick={handleStudentContinue}>
                Continue as student
              </Link>
            </Button>
            <Button type="button" variant="ghost" onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
        </Alert>
      </section>
    );
  }

  if ((classesQuery.isPending && !classesQuery.data) || (launchStatusLoading && Boolean(classesQuery.data?.managerAccess))) {
    return (
      <section
        className="mx-auto my-auto grid w-full max-w-xl min-w-0 gap-4 py-4"
        aria-busy="true"
      >
        <Card className="py-5">
          <CardHeader className="gap-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </CardHeader>
          <CardContent className="grid gap-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
        <p role="status" className="sr-only">
          Loading beadle application status...
        </p>
      </section>
    );
  }

  const data = classesQuery.data;
  if (!data) return null;

  const accessClosed = data.managerAccessOpen === false;
  const isSuspended = data.managerAccess?.status === "suspended";
  const access = resolveCreateClassState(userId, data, launchStatus);
  const activationOpen = launchStatus?.activationOpen === true;
  const hasManagerRow = data.managerAccess
    ? data.managerAccess.status !== "none"
    : data.canCreate;

  const signOutButton = (
    <Button type="button" variant="ghost" onClick={handleSignOut}>
      <LogOut aria-hidden="true" className="size-4" />
      <span>Sign out</span>
    </Button>
  );

  let body: ReactNode;
  if (isSuspended) {
    body = (
      <SuspendedAccessCard
        headingLevel="h2"
        backLabel="Go to classes"
        onBackClick={handleStudentContinue}
        secondaryAction={signOutButton}
      />
    );
  } else if (
    keepSlotRequestMounted ||
    (!(launchStatusFailed && !accessClosed) && access.state === "at-limit")
  ) {
    body = (
      <AtLimitPanel
        usedSlots={access.usedSlots}
        classAllowance={access.classAllowance}
        variant="page"
        headingLevel="h2"
        hasPrimaryRequestAction={canRequestMoreClassSlots({
          usedSlots: access.usedSlots,
          classAllowance: access.classAllowance,
          capacityRequests: data.capacityRequests,
          capacityRequestsOpen: access.capacityRequestsOpen,
        })}
        requestAction={
          data.capacityRequests !== undefined ? (
            <ClassSlotRequestSection
              gateway={gateway}
              userId={userId}
              usedSlots={access.usedSlots}
              classAllowance={access.classAllowance}
              capacityRequests={data.capacityRequests}
              capacityRequestsOpen={access.capacityRequestsOpen}
              onKeepMountedChange={setKeepSlotRequestMounted}
            />
          ) : undefined
        }
        onBackClick={handleStudentContinue}
        secondaryAction={signOutButton}
      />
    );
  } else if (launchStatusFailed && !accessClosed) {
    if (hasManagerRow) {
      body = (
        <Card className="min-w-0 gap-4 py-5">
          <CardHeader className="gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                <span>Approved</span>
              </Badge>
            </div>
            <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
              Your beadle access is active
            </h2>
            <CardDescription>
              You can open your existing classes now. We could not check whether
              new class creation is open right now.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild>
                <Link to="/classes" onClick={handleStudentContinue}>
                  <span>Go to classes</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={launchStatusChecking}
                onClick={onRetryLaunchStatus}
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                <span>{launchStatusChecking ? "Checking…" : "Check again"}</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      );
    } else {
      body = (
        <div className="grid min-w-0 gap-4">
          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="gap-1.5">
              <ShieldAlert
                aria-hidden="true"
                className="size-5 text-destructive"
              />
              <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
                Could not check class management availability
              </h2>
              <CardDescription>
                Beadles++ could not check whether self-service activation or
                applications are open right now. Check your connection and try
                again.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={launchStatusChecking}
                  onClick={onRetryLaunchStatus}
                >
                  <RefreshCw aria-hidden="true" className="size-4" />
                  <span>{launchStatusChecking ? "Checking…" : "Check again"}</span>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/classes" onClick={handleStudentContinue}>
                    Continue as student
                  </Link>
                </Button>
              </div>
              {signOutButton}
            </CardContent>
          </Card>
          {data.application && (
            <ExistingApplicationCard
              application={data.application}
              fallbackEmail={email}
              accessClosed={accessClosed}
              onStudentContinue={handleStudentContinue}
              onSignOut={handleSignOut}
            />
          )}
        </div>
      );
    }
  } else if (access.state === "needs-acknowledgment" && !access.isActiveManager) {
    body = (
      <Card className="min-w-0 gap-4 py-5">
        <CardHeader className="gap-1.5">
          <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
            No application needed
          </h2>
          <CardDescription className="text-sm leading-relaxed">
            {data.application?.status === "pending"
              ? "Self-service class management is open, so you do not need to wait for your pending request to be reviewed. Confirm your beadle responsibilities once to create your first class."
              : "Any verified @adnu.edu.ph account can now manage classes without waiting for manual approval. Confirm your beadle responsibilities once to create your first class."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button asChild>
              <Link to="/classes/new" onClick={handleStudentContinue}>
                <span>Create a class</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/classes" onClick={handleStudentContinue}>
                Go to classes
              </Link>
            </Button>
          </div>
          <div className="flex justify-end border-t border-border-subtle pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
            >
              <LogOut aria-hidden="true" className="size-4" />
              <span>Sign out</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  } else if (access.state === "creation-paused" && !access.isActiveManager) {
    body = (
      <CreationPausedCard
        isActiveManager={false}
        headingLevel="h2"
        backLabel="Go to classes"
        onBackClick={handleStudentContinue}
        secondaryAction={signOutButton}
      />
    );
  } else if (
    access.state === "can-create" ||
    access.state === "needs-acknowledgment" ||
    access.state === "creation-paused"
  ) {
    body = (
      <Card className="min-w-0 gap-4 py-5">
        <CardHeader className="gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="brand">
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              <span>Approved</span>
            </Badge>
          </div>
          <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
            Your beadle access is active
          </h2>
          <CardDescription>
            {access.state === "creation-paused"
              ? "New class creation is temporarily paused. You can still manage your existing classes."
              : "This university account can create classes, review student join requests, save private attendance drafts, and publish session marks in Beadles++."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2.5">
          <Button asChild>
            <Link to="/classes" onClick={handleStudentContinue}>
              <span>Go to classes</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Button>
          {access.canStartCreate && (
            <Button variant="outline" asChild>
              <Link to="/classes/new" onClick={handleStudentContinue}>
                Create class
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>
    );
  } else if (
    data.managerAccess?.status === "active" &&
    data.application?.status !== "approved"
  ) {
    body = (
      <Card className="min-w-0 gap-4 py-5">
        <CardHeader className="gap-1.5">
          <h2 className="text-xl leading-snug font-semibold tracking-tight text-foreground">
            Your beadle access is paused
          </h2>
          <CardDescription>
            Class management is temporarily paused for everyone. Your classes
            and records are kept, and you do not need to apply again.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild>
            <Link to="/classes" onClick={handleStudentContinue}>
              Go to classes
            </Link>
          </Button>
          {signOutButton}
        </CardContent>
      </Card>
    );
  } else if (data.application) {
    body = (
      <ExistingApplicationCard
        application={data.application}
        fallbackEmail={email}
        accessClosed={accessClosed}
        onStudentContinue={handleStudentContinue}
        onSignOut={handleSignOut}
      />
    );
  } else if (intakeOpen) {
    body = (
      <ApplicationFormCard
        gateway={gateway}
        userId={userId}
        email={email}
        accessClosed={accessClosed}
        onStudentContinue={handleStudentContinue}
        onSignOut={handleSignOut}
      />
    );
  } else {
    body = intakeNotice;
  }

  return (
    <section
      aria-labelledby="apply-signedin-heading"
      className="mx-auto my-auto grid w-full max-w-xl min-w-0 gap-5 py-2 sm:py-6"
    >
      <header className="grid min-w-0 gap-2.5">
        <Badge variant="brand">Beadle access</Badge>
        <h1 id="apply-signedin-heading">
          {activationOpen ||
          launchStatusFailed ||
          isSuspended ||
          (hasManagerRow && accessClosed)
            ? "Class management access"
            : "Request beadle access"}
        </h1>
        <div className="flow-root min-w-0">
          <MascotWrap className="size-24 sm:size-28" />
          <p className="text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            Signed in as{" "}
            <span className="font-medium text-foreground">{email}</span>.
            {!activationOpen &&
              !launchStatusFailed &&
              !hasManagerRow &&
              intakeOpen &&
              !data.canCreate &&
              !data.application &&
              " Submit your name for manual review."}
          </p>
        </div>
      </header>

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

      {body}
    </section>
  );
}

function ExistingApplicationCard({
  application,
  fallbackEmail,
  accessClosed,
  onStudentContinue,
  onSignOut,
}: {
  application: BeadleApplication;
  fallbackEmail: string;
  accessClosed: boolean;
  onStudentContinue: () => void;
  onSignOut: () => void;
}) {
  const status = application.status;

  return (
    <Card className="min-w-0 gap-4 py-5">
      <CardHeader className="gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-xl leading-none font-semibold tracking-tight">
            {status === "approved" ? (
              <CheckCircle2
                aria-hidden="true"
                className="size-5 shrink-0 text-brand-text"
              />
            ) : status === "denied" ? (
              <AlertCircle
                aria-hidden="true"
                className="size-5 shrink-0 text-destructive"
              />
            ) : (
              <Clock
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground"
              />
            )}
            <span>{statusHeading[status]}</span>
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            Notice {application.notice_version}
          </span>
        </div>
        <CardDescription>
          {status === "pending"
            ? "Your beadle access request is on file for manual review by John Francis Espiritu."
            : status === "approved"
              ? accessClosed
                ? "Your request was approved. Beadle access is currently paused."
                : "Your request was approved. Beadle access is currently unavailable for this account."
              : "This account was not approved for beadle access. You can still join classes as a student or use your class's existing attendance process."}
        </CardDescription>
      </CardHeader>

      <CardContent className="grid min-w-0 gap-4">
        {accessClosed && <FacultyReviewBanner />}

        <dl className="grid gap-3 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/35 p-3.5 text-sm">
          <div className="grid min-w-0 gap-0.5">
            <dt className="text-xs font-medium text-muted-foreground">
              Verified email
            </dt>
            <dd className="font-medium text-foreground [overflow-wrap:anywhere]">
              {application.applicant_email || fallbackEmail}
            </dd>
          </div>
          <div className="grid min-w-0 gap-0.5">
            <dt className="text-xs font-medium text-muted-foreground">
              Submitted name
            </dt>
            <dd className="font-medium text-foreground [overflow-wrap:anywhere]">
              {application.applicant_name}
            </dd>
          </div>
          {application.referral_source && (
            <div className="grid min-w-0 gap-0.5">
              <dt className="text-xs font-medium text-muted-foreground">
                How you heard about Beadles++
              </dt>
              <dd className="text-foreground [overflow-wrap:anywhere]">
                {application.referral_source}
              </dd>
            </div>
          )}
          <div className="grid min-w-0 gap-0.5">
            <dt className="text-xs font-medium text-muted-foreground">
              Submitted
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatManilaTimestamp(application.submitted_at)}
            </dd>
          </div>
          {application.reviewed_at && (
            <div className="grid min-w-0 gap-0.5">
              <dt className="text-xs font-medium text-muted-foreground">
                Reviewed
              </dt>
              <dd className="text-foreground tabular-nums">
                {formatManilaTimestamp(application.reviewed_at)}
              </dd>
            </div>
          )}
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Button asChild>
            <Link to="/classes" onClick={onStudentContinue}>
              Continue as student
            </Link>
          </Button>
          <Button type="button" variant="ghost" onClick={onSignOut}>
            <LogOut aria-hidden="true" className="size-4" />
            <span>Sign out</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ApplicationFormCard({
  gateway,
  userId,
  email,
  accessClosed,
  onStudentContinue,
  onSignOut,
}: {
  gateway: ClassesGateway;
  userId: string;
  email: string;
  accessClosed: boolean;
  onStudentContinue: () => void;
  onSignOut: () => void;
}) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const paused = useVerificationPaused();
  const canSubmitNetwork = online && !paused;

  const emailId = useId();
  const nameId = useId();
  const nameErrorId = useId();
  const referralId = useId();
  const referralErrorId = useId();
  const noticeErrorId = useId();

  const nameInputRef = useRef<HTMLInputElement>(null);
  const referralInputRef = useRef<HTMLTextAreaElement>(null);
  const noticeCheckboxRef = useRef<HTMLInputElement>(null);
  const attemptRef = useRef<{ signature: string; operationId: string } | null>(
    null,
  );
  const submittingRef = useRef(false);

  const [applicantName, setApplicantName] = useState("");
  const [referralSource, setReferralSource] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);

  const [nameTouched, setNameTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [uncertainFailure, setUncertainFailure] = useState(false);

  const trimmedName = applicantName.trim();
  const trimmedReferral = referralSource.trim();

  const nameError =
    (nameTouched || submitAttempted) && trimmedName.length === 0
      ? "Enter your full name (1 to 120 characters)."
      : trimmedName.length > 120
        ? "Keep your name to 120 characters or fewer."
        : "";

  const referralError =
    trimmedReferral.length > 200
      ? "Keep your note to 200 characters or fewer."
      : "";

  const noticeError =
    submitAttempted && !acknowledged
      ? "Acknowledge the application privacy notice before submitting."
      : "";

  async function submitApplication() {
    if (submittingRef.current || !canSubmitNetwork) return;
    setSubmitAttempted(true);

    if (trimmedName.length === 0 || trimmedName.length > 120) {
      nameInputRef.current?.focus();
      return;
    }
    if (trimmedReferral.length > 200) {
      referralInputRef.current?.focus();
      return;
    }
    if (!acknowledged) {
      noticeCheckboxRef.current?.focus();
      return;
    }

    const input = {
      applicant_name: trimmedName,
      referral_source: trimmedReferral.length > 0 ? trimmedReferral : null,
      notice_version: PRIVACY_NOTICE_VERSION,
    };
    const signature = JSON.stringify(input);
    if (attemptRef.current?.signature !== signature) {
      attemptRef.current = {
        signature,
        operationId: crypto.randomUUID(),
      };
    }

    submittingRef.current = true;
    setBusy(true);
    setSubmitError("");
    setUncertainFailure(false);

    try {
      await gateway.command(
        "submit_beadle_application",
        input,
        attemptRef.current.operationId,
      );
      attemptRef.current = null;
      clearApplyIntent();
      await queryClient.invalidateQueries({ queryKey: ["classes", userId] });
    } catch (error) {
      if (error instanceof ClassCommandError) {
        attemptRef.current = null;
        setSubmitError(error.message);
        if (
          error.message.includes("already have a beadle application") ||
          error.message.includes("already has approved beadle access")
        ) {
          void queryClient.invalidateQueries({ queryKey: ["classes", userId] });
        }
      } else {
        setUncertainFailure(true);
        setSubmitError(
          "Your application response was not confirmed. Retry the same submission to avoid losing or duplicating your request.",
        );
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <Card className="min-w-0 gap-4 py-5">
      <CardHeader className="gap-1.5">
        <CardTitle className="text-xl">Submit your beadle request</CardTitle>
        <CardDescription>
          John Francis Espiritu reviews requests for @adnu.edu.ph classes.
          Students joining a class can skip this form.
        </CardDescription>
      </CardHeader>

      <CardContent className="grid min-w-0 gap-4">
        {accessClosed && <FacultyReviewBanner />}

        <form
          className="grid min-w-0 gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submitApplication();
          }}
        >
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={emailId}>Verified university email</Label>
            <Input
              id={emailId}
              type="email"
              value={email}
              readOnly
              className="bg-secondary/50 text-muted-foreground"
            />
          </div>

          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={nameId}>Applicant full name</Label>
            <Input
              ref={nameInputRef}
              id={nameId}
              name="applicant_name"
              type="text"
              autoComplete="name"
              maxLength={120}
              disabled={busy}
              placeholder="e.g. Juan dela Cruz"
              value={applicantName}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? nameErrorId : undefined}
              onBlur={() => setNameTouched(true)}
              onChange={(event) => {
                setApplicantName(event.target.value);
                if (submitError) setSubmitError("");
              }}
            />
            {nameError && (
              <p
                id={nameErrorId}
                role="alert"
                className="flex items-center gap-1.5 text-xs font-medium text-absent"
              >
                <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{nameError}</span>
              </p>
            )}
          </div>

          <div className="grid min-w-0 gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Label htmlFor={referralId}>
                How did you hear about Beadles++?{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </Label>
              <span className="text-xs text-muted-foreground tabular-nums">
                {referralSource.length}/200
              </span>
            </div>
            <Textarea
              ref={referralInputRef}
              id={referralId}
              name="referral_source"
              rows={2}
              maxLength={200}
              disabled={busy}
              placeholder="e.g. Classmate in CSMC 101 or department group chat"
              value={referralSource}
              aria-invalid={Boolean(referralError)}
              aria-describedby={referralError ? referralErrorId : undefined}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              onChange={(event) => {
                setReferralSource(event.target.value);
                if (submitError) setSubmitError("");
              }}
            />
            {referralError && (
              <p
                id={referralErrorId}
                role="alert"
                className="flex items-center gap-1.5 text-xs font-medium text-absent"
              >
                <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{referralError}</span>
              </p>
            )}
          </div>

          <ApplicationPrivacySummary />

          <div className="grid min-w-0 gap-1.5">
            <label className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-[var(--radius-inner)] border border-border bg-card p-3.5 text-sm leading-snug select-none has-[:checked]:border-primary has-[:checked]:bg-brand-tint/40">
              <input
                ref={noticeCheckboxRef}
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-primary"
                disabled={busy}
                checked={acknowledged}
                aria-invalid={Boolean(noticeError)}
                aria-describedby={noticeError ? noticeErrorId : undefined}
                onChange={(event) => {
                  setAcknowledged(event.target.checked);
                  if (submitError) setSubmitError("");
                }}
              />
              <span className="min-w-0 font-medium text-foreground">
                I read the application privacy notice above and agree to submit
                my verified @adnu.edu.ph email and name for manual beadle access
                review.
              </span>
            </label>
            {noticeError && (
              <p
                id={noticeErrorId}
                role="alert"
                className="flex items-center gap-1.5 text-xs font-medium text-absent"
              >
                <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{noticeError}</span>
              </p>
            )}
          </div>

          {!canSubmitNetwork && (
            <Alert variant="warning" role="status">
              <AlertDescription>
                Offline or session check paused. Reconnect before submitting
                your application.
              </AlertDescription>
            </Alert>
          )}

          {submitError && (
            <Alert variant="destructive" role="alert" className="grid gap-2.5">
              <AlertDescription className="[overflow-wrap:anywhere]">
                {submitError}
              </AlertDescription>
              {uncertainFailure && (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canSubmitNetwork || busy}
                    onClick={() => void submitApplication()}
                  >
                    <RefreshCw aria-hidden="true" className="size-3.5" />
                    <span>Retry same operation</span>
                  </Button>
                </div>
              )}
            </Alert>
          )}

          <div className="grid gap-3 pt-1">
            <div className="flex justify-end">
              <Button
                type="submit"
                size="lg"
                disabled={busy || !canSubmitNetwork}
                className="w-full sm:w-auto sm:min-w-48"
              >
                {busy ? "Submitting..." : "Submit access request"}
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
              <Button variant="outline" size="sm" asChild>
                <Link to="/classes" onClick={onStudentContinue}>
                  Continue as student
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-muted-foreground can-hover:hover:text-foreground"
                onClick={onSignOut}
              >
                <LogOut aria-hidden="true" className="size-4" />
                <span>Sign out</span>
              </Button>
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
