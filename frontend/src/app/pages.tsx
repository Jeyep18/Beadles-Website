import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useAuth } from "@/features/auth/context";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useContext } from "react";
import { ClassesContext } from "@/features/classes/context";
import { ClassWorkspace } from "@/features/classes/workspace";

export function SignInPage() {
  const { state, controller } = useAuth();
  return (
    <section className="flex flex-col gap-6" aria-labelledby="signin-heading">
      <div className="flex flex-col gap-3">
        <p className="eyebrow">Closed pilot preparation</p>
        <h1 id="signin-heading">
          A clearer record,
          <br />
          one class at a time.
        </h1>
        <p className="text-muted-foreground">
          Sign in with your university Google account. Your beadle must approve
          class access before you can see class records.
        </p>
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
      {state.status === "loading" && (
        <p role="status">Verifying your session...</p>
      )}
      {state.status === "pending-access" ? (
        <>
          <p role="status">
            University sign-in verified. View your class access.
          </p>
          <Button asChild>
            <Link to="/access">View account access</Link>
          </Button>
        </>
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
      <p className="text-sm text-muted-foreground">
        Only adnu.edu.ph Google accounts are eligible. A university account does
        not grant beadle permissions.
      </p>
      <div className="flex flex-col gap-2 text-sm text-muted-foreground">
        <h2 className="text-base font-semibold text-foreground">
          Opening from Messenger?
        </h2>
        <p>
          Use Messenger's menu to open this page in Chrome or Safari, then start
          sign-in there. Keep the whole sign-in flow in that browser. If your
          university blocks the app, rollout pauses while the restriction is
          investigated.
        </p>
      </div>
    </section>
  );
}

export function AccessPage() {
  const { state, controller } = useAuth();
  const classes = useContext(ClassesContext);
  if (state.status !== "pending-access") return <SignInPage />;
  if (classes)
    return (
      <section className="flex min-w-0 flex-col gap-6">
        <h1>Your class access</h1>
        {state.verificationError && (
          <div role="alert">
            <p>{state.verificationError}</p>
            <Button onClick={() => void controller.refresh(state.userId)}>
              Recheck session
            </Button>
          </div>
        )}
        <fieldset
          disabled={Boolean(state.verificationError)}
          className="min-w-0 border-0 p-0"
        >
          <ClassWorkspace key={state.userId} userId={state.userId} />
        </fieldset>
        <Button
          variant="outline"
          onClick={() => {
            if (allowAttendanceNavigation()) void controller.signOut();
          }}
        >
          Sign out
        </Button>
      </section>
    );
  return (
    <section className="flex flex-col gap-6">
      <p className="eyebrow">Account access</p>
      <h1>
        Signed in.
        <br />
        Class access pending.
      </h1>
      <Alert>
        <AlertTitle>No class access yet</AlertTitle>
        <AlertDescription>
          University eligibility is verified. Class joining and beadle approval
          are not available in this increment. No class-management permission
          has been granted.
        </AlertDescription>
      </Alert>
      <p className="text-muted-foreground">
        There are no class records to display here. Keep using the existing
        attendance process.
      </p>
      <Button
        variant="outline"
        onClick={() => {
          if (allowAttendanceNavigation()) void controller.signOut();
        }}
      >
        Sign out
      </Button>
    </section>
  );
}
export function CallbackPage() {
  const { state } = useAuth();
  if (state.status === "loading")
    return <p role="status">Finishing Google sign-in...</p>;
  return state.status === "pending-access" ? <AccessPage /> : <SignInPage />;
}
export function HelpPage() {
  return (
    <section className="flex flex-col gap-5">
      <p className="eyebrow">Pilot information</p>
      <h1>A small, careful start.</h1>
      <p>
        This independent pilot is being prepared for up to three class groups.
        It is not an official university service.
      </p>
      <p>
        Registration is voluntary. Not registering never counts as an absence.
        Class setup and approved joining use synthetic records in this
        increment. Attendance entry and history are not available yet.
      </p>
      <p>
        Keep using your beadle's existing approved contact and attendance
        process. No ads or automatic messages are included.
      </p>
      <Link to="/">Return to sign-in</Link>
    </section>
  );
}
