import { Suspense, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/context";
import { ConsentGate } from "@/features/account/consent-gate";
import { PageLoading } from "./lazy-pages";
import { SignInPage } from "./pages";

export interface AuthedUser {
  userId: string;
  email: string;
}

/**
 * Every signed-in route renders through this wrapper: unauthenticated users see
 * sign-in, a temporary verification pause locks controls without unmounting
 * (dirty attendance drafts survive), and the privacy consent gate runs first.
 */
export function RequireAuth({
  children,
}: {
  children: (auth: AuthedUser) => ReactNode;
}) {
  const { state, controller } = useAuth();
  if (state.status !== "pending-access") return <SignInPage />;
  return (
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
      <fieldset
        disabled={Boolean(state.verificationError)}
        className="min-w-0 border-0 p-0"
      >
        <ConsentGate userId={state.userId}>
          <Suspense fallback={<PageLoading />}>
            {children({ userId: state.userId, email: state.email })}
          </Suspense>
        </ConsentGate>
      </fieldset>
    </div>
  );
}
