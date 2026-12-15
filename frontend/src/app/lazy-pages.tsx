import { lazy, Suspense, type ComponentProps } from "react";

// Signed-in screens, operator review and the tour load on demand so signed-out
// visitors only download the landing and information pages.

/** Holds the page's shape while a screen's code loads, so content doesn't jump. */
export function PageLoading() {
  return (
    <div className="grid min-w-0 gap-4" aria-busy="true">
      <p role="status" className="sr-only">
        Loading…
      </p>
      <div className="h-8 w-48 max-w-full animate-pulse rounded-md bg-secondary motion-reduce:animate-none" />
      <div className="h-28 w-full animate-pulse rounded-[var(--radius-outer)] bg-secondary motion-reduce:animate-none" />
      <div className="h-28 w-full animate-pulse rounded-[var(--radius-outer)] bg-secondary/70 motion-reduce:animate-none" />
    </div>
  );
}

export const ClassesHomePage = lazy(() =>
  import("@/features/classes/home/classes-home").then((m) => ({ default: m.ClassesHomePage })),
);
export const CreateClassPage = lazy(() =>
  import("@/features/classes/wizard/create-class-page").then((m) => ({ default: m.CreateClassPage })),
);
export const JoinPage = lazy(() =>
  import("@/features/classes/join/join-page").then((m) => ({ default: m.JoinPage })),
);
export const EditClassPage = lazy(() =>
  import("@/features/classes/edit/edit-class-page").then((m) => ({ default: m.EditClassPage })),
);
export const ClassPage = lazy(() =>
  import("@/features/classes/manage/class-page").then((m) => ({ default: m.ClassPage })),
);
export const MeetingPage = lazy(() =>
  import("@/features/attendance/meeting-page").then((m) => ({ default: m.MeetingPage })),
);
export const AccountPage = lazy(() =>
  import("@/features/account/account-page").then((m) => ({ default: m.AccountPage })),
);
export const FeedbackPage = lazy(() =>
  import("@/features/feedback/feedback-page").then((m) => ({ default: m.FeedbackPage })),
);
export const BetaReviewPage = lazy(() =>
  import("@/features/beta/review-page").then((m) => ({ default: m.BetaReviewPage })),
);
export const OperatorPage = lazy(() =>
  import("@/features/beta/operator-page").then((m) => ({ default: m.OperatorPage })),
);
export const ApplyPage = lazy(() =>
  import("@/features/apply/apply-page").then((m) => ({ default: m.ApplyPage })),
);
export const WorkspaceTourNotice = lazy(() =>
  import("./workspace-tour-notice").then((m) => ({ default: m.WorkspaceTourNotice })),
);

const AttendanceTourModule = lazy(() =>
  import("./attendance-tour").then((m) => ({ default: m.AttendanceTour })),
);

export function AttendanceTour(props: ComponentProps<typeof AttendanceTourModule>) {
  return (
    <Suspense fallback={<div className="min-h-[60dvh]" aria-busy="true" />}>
      <AttendanceTourModule {...props} />
    </Suspense>
  );
}

/** Shown instead of a generic failure when a screen's code can't load (new deploy or offline). */
export function NewVersionNotice() {
  // The same import failure happens offline, where "new version" would mislead.
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return (
    <section
      role="alert"
      className="mx-auto my-auto grid w-full max-w-lg gap-3 rounded-[var(--radius-outer)] border border-border bg-surface-raised p-6 shadow-raised"
    >
      <h1 className="text-xl font-semibold tracking-tight">
        {offline ? "This screen couldn't load offline" : "A new version of Beadles++ is available"}
      </h1>
      <p className="text-sm text-muted-foreground">
        {offline
          ? "Reconnect, then reload. Anything already saved or published is kept on the server."
          : "Reload to continue. Anything already saved or published is kept on the server."}
      </p>
      <div className="pt-1">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Reload Beadles++
        </button>
      </div>
    </section>
  );
}
