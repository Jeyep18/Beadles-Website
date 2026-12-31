import {
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from "@tanstack/react-router";
import { isStaleChunkError } from "@/lib/stale-chunk";
import { AppShell } from "./app-shell";
import { SignInPage, CallbackPage } from "./pages";
import { NotFoundPage } from "./not-found-page";
import { RequireAuth } from "./require-auth";
import { AboutPage, GuidePage, PrivacyPage } from "./info-pages";
import {
  AccountPage,
  ApplyPage,
  BetaReviewPage,
  OperatorPage,
  ClassesHomePage,
  ClassPage,
  CreateClassPage,
  EditClassPage,
  FeedbackPage,
  JoinPage,
  MeetingPage,
  PageLoading,
  WorkspaceTourNotice,
  NewVersionNotice,
} from "./lazy-pages";
import { Suspense } from "react";
import { reportError } from "@/lib/error-report";

const root = createRootRoute({
  component: AppShell,
  pendingComponent: PageLoading,
  onCatch: (error) => reportError("screen", error),
  errorComponent: ({ error }) =>
    isStaleChunkError(error) ? (
      <NewVersionNotice />
    ) : (
    <section
      role="alert"
      className="mx-auto my-auto grid w-full max-w-lg gap-3 rounded-[var(--radius-outer)] border border-border bg-surface-raised p-6 shadow-raised"
    >
      <h1 className="text-xl font-semibold tracking-tight">
        Beadles++ page unavailable
      </h1>
      <p className="text-sm text-muted-foreground">
        No action has been confirmed. If you are taking attendance during class,
        record marks on your approved paper sheet or restricted spreadsheet and
        reconcile by enrollment once Beadles++ recovers.
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <a
          href="/classes"
          className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
        >
          Back to classes
        </a>
        <a
          href="/"
          className="inline-flex min-h-11 items-center rounded-full border border-border px-5 text-sm font-semibold text-foreground"
        >
          Return to Beadles++
        </a>
      </div>
    </section>
  ),
  notFoundComponent: NotFoundPage,
});

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  validateSearch: (search: Record<string, unknown>): { guide?: boolean } =>
    search.guide === true || search.guide === "1" || search.guide === 1
      ? { guide: true }
      : {},
  component: SignInPage,
});

const classes = createRoute({
  getParentRoute: () => root,
  path: "/classes",
  component: () => (
    <RequireAuth>{(auth) => <><WorkspaceTourNotice key={auth.userId} userId={auth.userId} /><ClassesHomePage userId={auth.userId} /></>}</RequireAuth>
  ),
});
const createClass = createRoute({
  getParentRoute: () => root,
  path: "/classes/new",
  component: () => (
    <RequireAuth>{(auth) => <CreateClassPage userId={auth.userId} />}</RequireAuth>
  ),
});
export type ClassView = "class" | "meetings" | "my-attendance";
const classPage = createRoute({
  getParentRoute: () => root,
  path: "/classes/$classId",
  validateSearch: (search: Record<string, unknown>): { view?: ClassView } =>
    search.view === "meetings" || search.view === "my-attendance"
      ? { view: search.view }
      : {},
  component: function ClassRoute() {
    const { classId } = classPage.useParams();
    const { view } = classPage.useSearch();
    return (
      <RequireAuth>
        {(auth) => (
          <ClassPage
            key={`${auth.userId}/${classId}`}
            userId={auth.userId}
            classId={classId}
            view={view ?? "class"}
          />
        )}
      </RequireAuth>
    );
  },
});
const editClass = createRoute({
  getParentRoute: () => root,
  path: "/classes/$classId/edit",
  component: function EditRoute() {
    const { classId } = editClass.useParams();
    return (
      <RequireAuth>
        {(auth) => <EditClassPage userId={auth.userId} classId={classId} />}
      </RequireAuth>
    );
  },
});
const meeting = createRoute({
  getParentRoute: () => root,
  path: "/classes/$classId/meetings/$sessionId",
  component: function MeetingRoute() {
    const { classId, sessionId } = meeting.useParams();
    return (
      <RequireAuth>
        {(auth) => (
          <MeetingPage
            key={`${auth.userId}/${classId}/${sessionId}`}
            userId={auth.userId}
            classId={classId}
            sessionId={sessionId}
          />
        )}
      </RequireAuth>
    );
  },
});
const join = createRoute({
  getParentRoute: () => root,
  path: "/join",
  component: () => (
    <RequireAuth>{(auth) => <JoinPage userId={auth.userId} />}</RequireAuth>
  ),
});
const account = createRoute({
  getParentRoute: () => root,
  path: "/account",
  component: () => (
    <RequireAuth>
      {(auth) => <AccountPage userId={auth.userId} email={auth.email} />}
    </RequireAuth>
  ),
});
const feedback = createRoute({
  getParentRoute: () => root,
  path: "/feedback",
  component: () => (
    <RequireAuth>
      {(auth) => <FeedbackPage key={auth.userId} email={auth.email} />}
    </RequireAuth>
  ),
});
const operator = createRoute({
  getParentRoute: () => root,
  path: "/operator",
  component: () => (
    <RequireAuth>{(auth) => <OperatorPage key={auth.userId} userId={auth.userId} />}</RequireAuth>
  ),
});
const privacy = createRoute({
  getParentRoute: () => root,
  path: "/privacy",
  component: PrivacyPage,
});
const guide = createRoute({
  getParentRoute: () => root,
  path: "/guide",
  component: GuidePage,
});
const about = createRoute({
  getParentRoute: () => root,
  path: "/about",
  component: AboutPage,
});
const apply = createRoute({
  getParentRoute: () => root,
  path: "/apply",
  component: () => (
    <Suspense fallback={<PageLoading />}>
      <ApplyPage />
    </Suspense>
  ),
});
const betaReview = createRoute({
  getParentRoute: () => root,
  path: "/beta-review/$applicationId",
  component: function BetaReviewRoute() {
    const { applicationId } = betaReview.useParams();
    return (
      <Suspense fallback={<PageLoading />}>
        <BetaReviewPage applicationId={applicationId} />
      </Suspense>
    );
  },
});
const callback = createRoute({
  getParentRoute: () => root,
  path: "/auth/callback",
  component: CallbackPage,
});

// Legacy V2 paths stay reachable so shared links and bookmarks keep working.
function legacyClassTarget(search: Record<string, unknown>) {
  const classId =
    typeof search.classId === "string" && search.classId.length <= 80
      ? search.classId
      : undefined;
  return classId
    ? redirect({ to: "/classes/$classId", params: { classId }, replace: true })
    : redirect({ to: "/classes", replace: true });
}
const legacyAccess = createRoute({
  getParentRoute: () => root,
  path: "/access",
  beforeLoad: ({ search }) => {
    throw legacyClassTarget(search as Record<string, unknown>);
  },
});
const legacyClasses = createRoute({
  getParentRoute: () => root,
  path: "/access/classes",
  beforeLoad: ({ search }) => {
    throw legacyClassTarget(search as Record<string, unknown>);
  },
});
const legacyAccount = createRoute({
  getParentRoute: () => root,
  path: "/access/account",
  beforeLoad: () => {
    throw redirect({ to: "/account", replace: true });
  },
});
const legacyHelp = createRoute({
  getParentRoute: () => root,
  path: "/help",
  beforeLoad: () => {
    throw redirect({ to: "/privacy", replace: true });
  },
});

export function makeRouter() {
  return createRouter({
    routeTree: root.addChildren([
      home,
      classes,
      createClass,
      classPage,
      editClass,
      meeting,
      join,
      account,
      feedback,
      operator,
      privacy,
      guide,
      about,
      apply,
      betaReview,
      callback,
      legacyAccess,
      legacyClasses,
      legacyAccount,
      legacyHelp,
    ]),
    defaultPreload: "intent",
    scrollRestorationBehavior: "instant",
  });
}
export type AppRouter = ReturnType<typeof makeRouter>;
declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
