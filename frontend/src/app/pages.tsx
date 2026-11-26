import { Link, Navigate, useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useAuth } from "@/features/auth/context";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useContext } from "react";
import { ClassesContext } from "@/features/classes/context";
import { ClassWorkspace } from "@/features/classes/workspace";
import { readInviteIntent } from "@/features/classes/invite-intent";

export function SignInPage() {
  const { state, controller } = useAuth();
  return (
    <section className="beadle-card mx-auto flex w-full max-w-lg flex-col gap-5 sm:my-auto" aria-labelledby="signin-heading">
      <div className="grid gap-2">
        <h1 id="signin-heading">Sign in to Beadle</h1>
        <p className="text-muted-foreground">Use your @adnu.edu.ph Google account. Your beadle approves class access.</p>
      </div>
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
      {state.status === "pending-access" ? (
        <Button asChild>
          <Link to={readInviteIntent() ? "/access/classes" : "/access"}>View account access</Link>
        </Button>
      ) : (
        <GoogleSignIn />
      )}
      {state.status === "error" && (
        <Button
          variant="outline"
          onClick={() => {
            if (allowAttendanceNavigation()) void controller.signOut();
          }}
        >
          Sign out / clear session
        </Button>
      )}
      <div className="grid gap-2 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">Student sign-in is optional.</p>
        <details className="beadle-disclosure">
          <summary>Opening from Messenger?</summary>
          <p className="px-4 py-3 text-sm text-muted-foreground">
            Open this link in Chrome or Safari. Start and finish sign-in in the same browser.
          </p>
        </details>
      </div>
    </section>
  );
}

type AccessView = "attendance" | "classes" | "account";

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
    <div className="grid min-w-0 gap-4">
      <nav aria-label="Workspace" className="flex flex-wrap gap-2" >
        {([
          ["attendance", "/access", "Attendance"],
          ["classes", "/access/classes", "Classes"],
          ["account", "/access/account", "Account"],
        ] as const).map(([key, to, label]) => (
          <Button key={key} asChild variant={view === key ? "default" : "outline"}>
            <Link to={to} search={key === "classes" || !classId ? {} : { classId }}
              activeOptions={{ exact: true, includeSearch: false }}>
              {label}
            </Link>
          </Button>
        ))}
      </nav>
      {state.verificationError && (
        <Alert role="alert" variant="destructive" className="flex flex-wrap items-center justify-between gap-3">
          <p>{state.verificationError}</p>
          <Button onClick={() => void controller.refresh(state.userId)}>Recheck session</Button>
        </Alert>
      )}
      {view === "account" ? (
        <section className="beadle-card grid max-w-lg gap-4">
          <h1>Account</h1>
          <dl className="grid gap-1">
            <dt className="text-sm text-muted-foreground">University Google account</dt>
            <dd className="break-all font-medium">{state.email}</dd>
          </dl>
          <label className="text-sm font-medium">
            Account reference
            <input className="beadle-field" readOnly value={state.userId} />
          </label>
          <p className="text-sm text-muted-foreground">Share your reference privately with your main beadle when they verify a join request.</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link to="/help" hash="privacy">Privacy notice</Link></Button>
            <Button variant="outline" onClick={() => {
              if (allowAttendanceNavigation()) void controller.signOut();
            }}>Sign out</Button>
          </div>
        </section>
      ) : classes ? (
        <fieldset disabled={Boolean(state.verificationError)} className="min-w-0 border-0 p-0">
          <ClassWorkspace
            key={state.userId}
            userId={state.userId}
            view={view}
            classId={classId}
            section={search.section ?? "details"}
            showClasses={() => void navigate({ to: "/access/classes", search: {} })}
            openClass={(id, section) => void navigate({ to: "/access/classes", search: section ? { classId: id, section } : { classId: id } })}
            openAttendance={(id) => void navigate({ to: "/access", search: { classId: id } })}
          />
        </fieldset>
      ) : (
        <section className="beadle-card grid max-w-lg gap-4">
          <h1>Class access pending</h1>
          <Alert>
            <AlertTitle>No class access yet</AlertTitle>
            <AlertDescription>No class-management permission has been granted.</AlertDescription>
          </Alert>
        </section>
      )}
    </div>
  );
}

export function CallbackPage() {
  const { state } = useAuth();
  if (state.status === "loading")
    return <p role="status">Finishing Google sign-in...</p>;
  if (state.status === "pending-access")
    return <Navigate to={readInviteIntent() ? "/access/classes" : "/access"} replace />;
  return <SignInPage />;
}

export function HelpPage() {
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-5">
      <div className="grid gap-2">
        <h1>Pilot information</h1>
        <p className="text-muted-foreground">
          Use invented names and practice marks. Keep using your class's existing attendance process.
        </p>
      </div>
      <section id="privacy" aria-labelledby="privacy-heading" className="beadle-card grid scroll-mt-4 gap-4">
        <h2 id="privacy-heading" className="text-xl font-semibold tracking-tight">Privacy and data use</h2>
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
          This release is for testing with invented class records. Identifiable
          rosters and attendance require a confirmed processing basis and
          retention and deletion arrangements, including for backups. Before
          using real records, beadles must share the updated notice through
          the existing class channel and reach classmates who miss it directly.
        </p>
        <p>
          Use your class's existing private beadle contact to ask for access
          to your information, request a correction or deletion, or raise a
          privacy concern. Ask your beadle to put you in touch with John
          privately for app or account requests.
        </p>
      </section>
      <Link to="/" className="inline-flex min-h-11 w-fit items-center font-medium text-primary underline">Return to sign-in</Link>
    </section>
  );
}
