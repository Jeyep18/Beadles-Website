import {
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { reportError } from "@/lib/error-report";
import { isStaleChunkError } from "@/lib/stale-chunk";
import { AppShell } from "@/app/app-shell";
import { NewVersionNotice } from "@/app/lazy-pages";
import { AboutPage, GuidePage, PrivacyPage } from "@/app/info-pages";
import type { ClassView } from "@/app/router";
import { MeetingPage } from "@/features/attendance/meeting-page";
import { EditClassPage } from "@/features/classes/edit/edit-class-page";
import { ClassesHomePage } from "@/features/classes/home/classes-home";
import { ClassPage } from "@/features/classes/manage/class-page";
import { DEMO_BASE_PATH } from "./demo-context";
import { DemoEntry, DemoNotFound, RequireDemoEntry } from "./demo-entry";

const root = createRootRoute({
  component: AppShell,
  notFoundComponent: DemoNotFound,
  onCatch: (error) => reportError("screen", error),
  errorComponent: ({ error }) =>
    isStaleChunkError(error) ? <NewVersionNotice /> : <DemoNotFound />,
});

const entry = createRoute({
  getParentRoute: () => root,
  path: "/",
  component: DemoEntry,
});
const classes = createRoute({
  getParentRoute: () => root,
  path: "/classes",
  component: () => (
    <RequireDemoEntry>{(userId) => <ClassesHomePage userId={userId} />}</RequireDemoEntry>
  ),
});
const classPage = createRoute({
  getParentRoute: () => root,
  path: "/classes/$classId",
  validateSearch: (search: Record<string, unknown>): { view?: ClassView } =>
    search.view === "meetings" || search.view === "my-attendance"
      ? { view: search.view }
      : {},
  component: function DemoClassRoute() {
    const { classId } = classPage.useParams();
    const { view } = classPage.useSearch();
    return (
      <RequireDemoEntry>
        {(userId) => (
          <ClassPage
            key={`${userId}/${classId}`}
            userId={userId}
            classId={classId}
            view={view ?? "class"}
          />
        )}
      </RequireDemoEntry>
    );
  },
});
const editClass = createRoute({
  getParentRoute: () => root,
  path: "/classes/$classId/edit",
  component: function DemoEditRoute() {
    const { classId } = editClass.useParams();
    return (
      <RequireDemoEntry>
        {(userId) => <EditClassPage userId={userId} classId={classId} />}
      </RequireDemoEntry>
    );
  },
});
const meeting = createRoute({
  getParentRoute: () => root,
  path: "/classes/$classId/meetings/$sessionId",
  component: function DemoMeetingRoute() {
    const { classId, sessionId } = meeting.useParams();
    return (
      <RequireDemoEntry>
        {(userId) => (
          <MeetingPage
            key={`${userId}/${classId}/${sessionId}`}
            userId={userId}
            classId={classId}
            sessionId={sessionId}
          />
        )}
      </RequireDemoEntry>
    );
  },
});
const privacy = createRoute({ getParentRoute: () => root, path: "/privacy", component: PrivacyPage });
const guide = createRoute({ getParentRoute: () => root, path: "/guide", component: GuidePage });
const about = createRoute({ getParentRoute: () => root, path: "/about", component: AboutPage });

/** Same screens as the real app under /demo; account, join and apply routes are absent. */
export function makeDemoRouter() {
  return createRouter({
    routeTree: root.addChildren([
      entry,
      classes,
      classPage,
      editClass,
      meeting,
      privacy,
      guide,
      about,
    ]),
    basepath: DEMO_BASE_PATH,
    defaultPreload: "intent",
    scrollRestorationBehavior: "instant",
  });
}
