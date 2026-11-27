import { Navigate } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/features/auth/context";
import { hasSeenOnboarding } from "@/features/auth/onboarding";
import { readInviteIntent } from "@/features/classes/invite-intent";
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
              Finishing Google sign-in…
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (state.status === "pending-access") {
    const target = hasSeenOnboarding(state.userId)
      ? readInviteIntent()
        ? "/join"
        : "/classes"
      : "/";
    return <Navigate to={target} replace />;
  }
  return <SignInPage />;
}
