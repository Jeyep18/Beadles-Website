import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  redirect,
} from "@tanstack/react-router";
import { AppShell } from "./app-shell";
import { SignInPage, CallbackPage } from "./pages";
import { RequireAuth } from "./require-auth";
import { AboutPage, GuidePage, PrivacyPage } from "./info-pages";
import { ClassesHomePage } from "@/features/classes/home/classes-home";
import { CreateClassPage } from "@/features/classes/wizard/create-class-page";
import { JoinPage } from "@/features/classes/join/join-page";
import { EditClassPage } from "@/features/classes/edit/edit-class-page";
import { ClassPage } from "@/features/classes/manage/class-page";
import { MeetingPage } from "@/features/attendance/meeting-page";
import { AccountPage } from "@/features/account/account-page";

const root = createRootRoute({
  component: AppShell,
  pendingComponent: () => <p role="status">Loading…</p>,
  errorComponent: () => (
    <section role="alert" className="grid gap-2">
      <h1>Page unavailable</h1>
      <p>No action has been confirmed.</p>
      <a href="/classes">Back to classes</a>
    </section>
  ),
  notFoundComponent: () => (
    <section className="grid gap-2">
      <h1>Page not found</h1>
      <Link to="/classes">Back to classes</Link>
    </section>
  ),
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
    <RequireAuth>{(auth) => <ClassesHomePage userId={auth.userId} />}</RequireAuth>
  ),
});
const createClass = createRoute({
  getParentRoute: () => root,
  path: "/classes/new",
  component: () => (
    <RequireAuth>{(auth) => <CreateClassPage userId={auth.userId} />}</RequireAuth>
  ),
});
export type ClassView = "class" | "meetings";
const classPage = createRoute({
  getParentRoute: () => root,
  path: "/classes/$classId",
  validateSearch: (search: Record<string, unknown>): { view?: ClassView } =>
    search.view === "meetings" ? { view: "meetings" } : {},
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
      privacy,
      guide,
      about,
      callback,
      legacyAccess,
      legacyClasses,
      legacyAccount,
      legacyHelp,
    ]),
    defaultPreload: "intent",
  });
}
export type AppRouter = ReturnType<typeof makeRouter>;
declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
