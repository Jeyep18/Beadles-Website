import { useContext, useEffect, useId, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearch } from "@tanstack/react-router";
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Check,
  Copy,
  LogOut,
  Monitor,
  Moon,
  Sun,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth } from "@/features/auth/context";
import { hasSeenOnboarding } from "@/features/auth/onboarding";
import { ClassesContext } from "@/features/classes/context";
import { readInviteIntent } from "@/features/classes/invite-intent";
import { ClassWorkspace } from "@/features/classes/workspace";
import { type ThemePreference, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { LandingPage } from "./landing-page";

export function SignInPage() {
  return <LandingPage />;
}

type AccessView = "attendance" | "classes" | "account";

const WORKSPACE_TABS = [
  {
    key: "attendance",
    to: "/access",
    label: "Attendance",
    icon: CalendarCheck,
  },
  {
    key: "classes",
    to: "/access/classes",
    label: "Classes",
    icon: BookOpen,
  },
  {
    key: "account",
    to: "/access/account",
    label: "Account",
    icon: User,
  },
] as const;

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  icon: typeof Monitor;
}> = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

function AccountView({
  email,
  userId,
  onSignOut,
}: {
  email: string;
  userId: string;
  onSignOut: () => void;
}) {
  const { preference, setThemePreference } = useTheme();
  const accountRefId = useId();
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyReference() {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(userId);
      setCopyStatus("copied");
      toast.success("Account reference copied.");
      copyTimerRef.current = window.setTimeout(() => {
        setCopyStatus("idle");
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setCopyStatus("manual");
      toast.error(
        "Automatic copy unavailable. Select and copy your reference above.",
      );
    }
  }

  return (
    <section
      className="grid max-w-2xl gap-5"
      aria-labelledby="account-heading"
    >
      <div className="grid gap-1">
        <h1 id="account-heading">Account</h1>
        <p className="text-sm text-muted-foreground">
          Manage your verified university account, appearance, and session.
        </p>
      </div>

      <Card className="gap-4 py-5">
        <CardHeader>
          <h2 className="text-base leading-snug font-semibold tracking-tight">
            University Google account
          </h2>
          <CardDescription>
            Verified @adnu.edu.ph identity used for class access.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/50 px-3.5 py-2.5">
            <p className="break-all text-sm font-medium text-foreground">
              {email}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={accountRefId}>Account reference</Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                id={accountRefId}
                readOnly
                value={userId}
                className="font-mono"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleCopyReference()}
                className="shrink-0"
              >
                {copyStatus === "copied" ? (
                  <Check aria-hidden="true" className="size-4 text-[var(--present)]" />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
                <span>
                  {copyStatus === "copied" ? "Copied" : "Copy reference"}
                </span>
              </Button>
            </div>
            {copyStatus === "manual" && (
              <p role="status" className="text-xs text-muted-foreground">
                Automatic copy unavailable. Select and copy your reference
                above.
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              Share your reference privately with your main beadle when they
              verify a join request.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="gap-4 py-5">
        <CardHeader>
          <h2 className="text-base leading-snug font-semibold tracking-tight">
            Appearance
          </h2>
          <CardDescription>
            Choose light, dark, or match your device appearance.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            role="group"
            aria-label="Theme appearance"
            className="grid grid-cols-3 gap-1 rounded-[var(--radius-inner)] bg-secondary p-1"
          >
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = preference === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setThemePreference(option.value)}
                  className={cn(
                    "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[calc(var(--radius-inner)-4px)] px-3 py-2 text-sm font-medium select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    active
                      ? "bg-card text-foreground shadow-raised"
                      : "text-muted-foreground can-hover:hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="gap-4 py-5">
        <CardHeader>
          <h2 className="text-base leading-snug font-semibold tracking-tight">
            Workspace links and session
          </h2>
          <CardDescription>
            Reopen the role guide, review privacy terms, or sign out.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          <Button asChild variant="outline">
            <Link to="/" search={{ guide: true }}>
              View feature guide
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/help" hash="privacy">
              Privacy notice
            </Link>
          </Button>
          <Button variant="outline" onClick={onSignOut}>
            <LogOut aria-hidden="true" className="size-4" />
            <span>Sign out</span>
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}

export function AccessPage({ view }: { view: AccessView }) {
  const { state, controller } = useAuth();
  const classes = useContext(ClassesContext);
  const search = useSearch({ strict: false });
  const navigate = useNavigate();

  if (state.status !== "pending-access") return <SignInPage />;
  if (view === "attendance" && readInviteIntent()) {
    return <Navigate to="/access/classes" replace />;
  }

  const classId = search.classId;

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <nav
        aria-label="Workspace"
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 gap-1 border-t border-border bg-card/95 px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] backdrop-blur-md",
          "lg:sticky lg:inset-x-auto lg:top-20 lg:bottom-auto lg:z-auto lg:grid-cols-1 lg:gap-1 lg:rounded-[var(--radius-outer)] lg:border-t-0 lg:bg-surface-raised lg:p-2 lg:shadow-raised lg:backdrop-blur-none",
        )}
      >
        {WORKSPACE_TABS.map(({ key, to, label, icon: Icon }) => {
          const active = view === key;
          return (
            <Link
              key={key}
              to={to}
              search={key === "classes" || !classId ? {} : { classId }}
              activeOptions={{ exact: true, includeSearch: false }}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-1 rounded-[var(--radius-inner)] px-2 py-1.5 text-xs font-medium select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                "lg:min-h-11 lg:flex-row lg:justify-start lg:gap-2.5 lg:px-3 lg:py-2 lg:text-sm",
                active
                  ? "bg-brand-tint text-brand-text lg:bg-primary lg:text-primary-foreground"
                  : "text-muted-foreground can-hover:hover:bg-secondary can-hover:hover:text-foreground",
              )}
            >
              <Icon aria-hidden="true" className="size-5 shrink-0 lg:size-4" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="grid min-w-0 gap-4">
        {state.verificationError && (
          <Alert
            role="alert"
            variant="destructive"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <p>{state.verificationError}</p>
            <Button onClick={() => void controller.refresh(state.userId)}>
              Recheck session
            </Button>
          </Alert>
        )}

        {view === "account" ? (
          <AccountView
            email={state.email}
            userId={state.userId}
            onSignOut={() => {
              if (allowAttendanceNavigation()) void controller.signOut();
            }}
          />
        ) : classes ? (
          <fieldset
            disabled={Boolean(state.verificationError)}
            className="min-w-0 border-0 p-0"
          >
            <ClassWorkspace
              key={state.userId}
              userId={state.userId}
              view={view}
              classId={classId}
              section={search.section ?? "details"}
              showClasses={() =>
                void navigate({ to: "/access/classes", search: {} })
              }
              openClass={(id, section) =>
                void navigate({
                  to: "/access/classes",
                  search: section
                    ? { classId: id, section }
                    : { classId: id },
                })
              }
              openAttendance={(id) =>
                void navigate({ to: "/access", search: { classId: id } })
              }
            />
          </fieldset>
        ) : (
          <Card className="max-w-lg py-5">
            <CardHeader>
              <h1>Class access pending</h1>
            </CardHeader>
            <CardContent>
              <Alert>
                <AlertTitle>No class access yet</AlertTitle>
                <AlertDescription>
                  No class-management permission has been granted.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export function CallbackPage() {
  const { state } = useAuth();
  if (state.status === "loading") {
    return (
      <div className="my-auto flex justify-center">
        <Card className="w-full max-w-md py-5">
          <CardContent className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin rounded-full border-2 border-primary border-t-transparent motion-reduce:animate-none"
            />
            <p role="status" className="text-sm font-medium text-foreground">
              Finishing Google sign-in...
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (state.status === "pending-access") {
    const target = hasSeenOnboarding(state.userId)
      ? readInviteIntent()
        ? "/access/classes"
        : "/access"
      : "/";
    return <Navigate to={target} replace />;
  }
  return <SignInPage />;
}

export function HelpPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-6">
      <div className="grid gap-2">
        <h1>Pilot information</h1>
        <p className="text-muted-foreground">
          Use invented names and practice marks. Keep using your class&apos;s
          existing attendance process.
        </p>
      </div>

      <section id="privacy" aria-labelledby="privacy-heading" className="scroll-mt-20">
        <Card className="gap-4 py-5 sm:py-6">
          <CardHeader>
            <h2
              id="privacy-heading"
              className="text-xl leading-snug font-semibold tracking-tight"
            >
              Privacy and data use
            </h2>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm leading-relaxed text-foreground sm:text-base">
            <p>
              John Francis Espiritu operates Beadle as an independent project.
              Beadle helps class beadles record, publish, and correct attendance
              and gives linked students access to their own published records.
            </p>
            <p>
              Student sign-in is optional. Declining it does not count as an
              absence. Rosters can include classmates who have no account.
            </p>
            <p>
              Google handles sign-in. Supabase verifies the university account
              and stores account and class links, roster names, meeting details,
              attendance marks, and correction history. Cloudflare hosts the
              app. Main beadles can view their own class roster and drafts.
              Linked students can view their own published records.
            </p>
            <p>
              This release is for testing with invented class records.
              Identifiable rosters and attendance require a confirmed processing
              basis and retention and deletion arrangements, including for
              backups. Before using real records, beadles must share the
              updated notice through the existing class channel and reach
              classmates who miss it directly.
            </p>
            <p>
              Use your class&apos;s existing private beadle contact to ask for
              access to your information, request a correction or deletion, or
              raise a privacy concern. Ask your beadle to put you in touch with
              John privately for app or account requests.
            </p>
          </CardContent>
        </Card>
      </section>

      <Button asChild variant="outline" className="w-fit">
        <Link to="/">
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>Return to sign-in</span>
        </Link>
      </Button>
    </section>
  );
}
