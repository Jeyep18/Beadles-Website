import { ActionIcon } from "@/components/ui/action-icon";
import { useActionFeedback } from "@/lib/use-action-feedback";
import { useContext, useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { useAuth } from "@/features/auth/context";
import { clearApplyIntent } from "@/features/apply/apply-intent";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { BackendClientContext } from "@/lib/backend-client-context";
import { useOnline } from "@/lib/use-online";
import { clearReviewIntent, isApplicationId, setReviewIntent } from "./review-intent";

type Decision = "approved" | "denied";
type Application = {
  applicant_name: string;
  applicant_email: string;
  referral_source?: string | null;
  submitted_at: string;
  status: "pending" | Decision;
};

const statusLabels = { pending: "Pending", approved: "Approved", denied: "Declined" };
const date = new Intl.DateTimeFormat("en-PH", { dateStyle: "long", timeZone: "Asia/Manila" });
class ReviewDecisionError extends Error {}

export function BetaReviewPage({ applicationId }: { applicationId: string }) {
  const { state, controller } = useAuth();

  return (
    <section aria-labelledby="beta-review-heading" className="mx-auto my-auto w-full max-w-lg min-w-0 py-6">
      <Card className="gap-4">
        <CardHeader>
          <h1 id="beta-review-heading" className="text-xl font-semibold tracking-tight">Review beadle application</h1>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-4">
          {!isApplicationId(applicationId) ? (
            <p role="status">This application link is invalid.</p>
          ) : state.status === "pending-access" ? (
            state.verificationError ? (
              <>
                <Alert role="alert">Your session could not be verified.</Alert>
                <Button onClick={() => void controller.refresh(state.userId)}>Recheck session</Button>
              </>
            ) : (
              <ReviewApplication
                key={`${state.userId}/${applicationId}`}
                applicationId={applicationId}
                userId={state.userId}
              />
            )
          ) : (
            <>
              <CardDescription>Sign in with your operator Google account to review this application.</CardDescription>
              {state.status === "error" || state.status === "unconfigured" ? (
                <p role="alert" className="text-sm text-muted-foreground">{state.message}</p>
              ) : null}
              <GoogleSignIn beforeSignIn={() => setReviewIntent(applicationId)} />
            </>
          )}
          <Button asChild variant="ghost" className="min-h-11 w-fit">
            <Link to="/">Back to Beadles++</Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}

function ReviewApplication({ applicationId, userId }: { applicationId: string; userId: string }) {
  const client = useContext(BackendClientContext);
  const [copiedEmail, setCopiedEmail] = useActionFeedback();
  useEffect(() => {
    clearReviewIntent();
    clearApplyIntent();
  }, []);
  const online = useOnline();
  const { controller } = useAuth();
  const params = { p_application_id: applicationId };
  const application = useQuery({
    queryKey: ["beta-application", userId, applicationId],
    enabled: Boolean(client),
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const { data, status, error } = await client!.rpc("get_beta_application", params, { get: true }).abortSignal(signal);
      if (error) {
        if (status === 401 || status === 403) throw new Error("Only the operator can review applications.");
        if (status === 404) throw new Error("This application could not be found.");
        throw new Error("The application could not be loaded. Try again.");
      }
      return data as Application;
    },
  });
  const decision = useMutation({
    retry: false,
    mutationFn: async (value: Decision) => {
      try {
        const { status, error } = await client!.rpc("decide_beta_application", { ...params, p_decision: value });
        if (error) {
          if (error.message === "Manager access is suspended.") {
            throw new ReviewDecisionError(
              "Manager access for this account is suspended. Restore the account first (see the operations runbook).",
            );
          }
          if (status === 409) throw new ReviewDecisionError("This application has already been reviewed.");
          if (status === 401 || status === 403) {
            throw new ReviewDecisionError("Only the operator can review applications.");
          }
          throw new ReviewDecisionError(
            "The decision could not be confirmed. Reload the application before trying again.",
          );
        }
      } catch (err) {
        if (err instanceof ReviewDecisionError) throw err;
        throw new Error("The decision could not be confirmed. Reload the application before trying again.", { cause: err });
      }
    },
    onSettled: () => application.refetch(),
  });

  if (!client) return <p role="status">Application review is unavailable here.</p>;
  if (application.isPending) return <p role="status">Loading application…</p>;
  if (application.isError) {
    return (
      <>
        <Alert role="alert">{application.error.message}</Alert>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={application.isFetching} onClick={() => void application.refetch()}>Reload application</Button>
          <Button variant="outline" onClick={() => void controller.signOut()}>Sign out</Button>
        </div>
      </>
    );
  }

  const { applicant_name, applicant_email, referral_source, submitted_at, status } = application.data;
  const canDecide = online && !application.isFetching && !decision.isPending;

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText(applicant_email);
      setCopiedEmail(true);
    } catch {
      setCopiedEmail(false);
    }
  }

  return (
    <>
      <dl className="grid gap-3 text-sm [overflow-wrap:anywhere]">
        <div>
          <dt className="text-muted-foreground">Applicant</dt>
          <dd className="font-medium">{applicant_name}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Verified email</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <span className="select-all">{applicant_email}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 px-3 text-xs sm:h-8 sm:min-h-0 sm:px-2.5"
              onClick={() => void handleCopyEmail()}
            >
              <ActionIcon active={copiedEmail} />
              <span>{copiedEmail ? "Copied" : "Copy email"}</span>
            </Button>
          </dd>
        </div>
        {referral_source ? (
          <div>
            <dt className="text-muted-foreground">How they heard about Beadles++</dt>
            <dd>{referral_source}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-muted-foreground">Submitted</dt>
          <dd><time dateTime={submitted_at}>{date.format(new Date(submitted_at))}</time></dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Decision</dt>
          <dd role="status" className="font-medium">{statusLabels[status]}</dd>
        </div>
      </dl>
      {decision.isPending && <p role="status" className="text-sm text-muted-foreground">Recording decision…</p>}
      {decision.isError && <Alert role="alert">{decision.error.message}</Alert>}
      {status === "pending" ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <Button disabled={!canDecide} onClick={() => decision.mutate("approved")}>Approve beadle</Button>
          <Button variant="outline" disabled={!canDecide} onClick={() => decision.mutate("denied")}>Decline</Button>
        </div>
      ) : (
        <p className="border-t border-border pt-3 text-xs text-muted-foreground">
          {status === "approved"
            ? "Permission is recorded in Supabase. Send your personal approval email from your @adnu.edu.ph Gmail if automatic applicant replies are off."
            : "Decision recorded in Supabase. Send any follow-up manually from your @adnu.edu.ph Gmail if automatic applicant replies are off."}
        </p>
      )}
    </>
  );
}
