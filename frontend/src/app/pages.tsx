import { Navigate } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import {
  APPLY_PATH,
  hasApplyIntent,
} from "@/features/apply/apply-intent";
import { useAuth } from "@/features/auth/context";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { hasSeenOnboarding } from "@/features/auth/onboarding";
import { readInviteIntent } from "@/features/classes/invite-intent";
import { readReviewIntent } from "@/features/beta/review-intent";
import { LandingPage } from "./landing-page";

export function SignInPage() {
  return <LandingPage />;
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
  const applicationId = readReviewIntent();
  if (applicationId) {
    return <Navigate to="/beta-review/$applicationId" params={{ applicationId }} replace />;
  }
  if (state.status === "error" && state.timedOut) {
    return (
      <Card className="mx-auto my-auto w-full max-w-md py-5">
        <CardContent className="grid gap-4">
          <p role="alert">{state.message}</p>
          <GoogleSignIn />
        </CardContent>
      </Card>
    );
  }
  if (state.status === "pending-access") {
    if (readInviteIntent()) return <Navigate to="/join" replace />;
    if (hasApplyIntent()) return <Navigate to={APPLY_PATH} replace />;
    return <Navigate to={hasSeenOnboarding(state.userId) ? "/classes" : "/"} replace />;
  }
  return <SignInPage />;
}
