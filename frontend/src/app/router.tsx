import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
} from "@tanstack/react-router";
import { AppShell } from "./app-shell";
import { SignInPage, AccessPage, CallbackPage, HelpPage } from "./pages";

const root = createRootRoute({
  component: AppShell,
  pendingComponent: () => <p role="status">Loading page...</p>,
  errorComponent: () => (
    <section role="alert">
      <h1>Page unavailable</h1>
      <p>No action has been confirmed.</p>
      <a href="/">Return to sign-in</a>
    </section>
  ),
  notFoundComponent: () => (
    <section>
      <h1>Page not found</h1>
      <Link to="/">Return to sign-in</Link>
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
function workspaceSearch(search: Record<string, unknown>): {
  classId?: string;
  section?: "details" | "roster" | "access";
} {
  const classId = typeof search.classId === "string" && search.classId.length <= 80
    ? search.classId
    : undefined;
  const section = search.section === "roster" || search.section === "access"
    ? search.section
    : undefined;
  return { ...(classId && { classId }), ...(section && { section }) };
}

const access = createRoute({
  getParentRoute: () => root,
  path: "/access",
  validateSearch: workspaceSearch,
  component: () => <AccessPage view="attendance" />,
});
const classes = createRoute({
  getParentRoute: () => root,
  path: "/access/classes",
  validateSearch: workspaceSearch,
  component: () => <AccessPage view="classes" />,
});
const account = createRoute({
  getParentRoute: () => root,
  path: "/access/account",
  validateSearch: workspaceSearch,
  component: () => <AccessPage view="account" />,
});
const callback = createRoute({
  getParentRoute: () => root,
  path: "/auth/callback",
  component: CallbackPage,
});
const help = createRoute({
  getParentRoute: () => root,
  path: "/help",
  component: HelpPage,
});
export function makeRouter() {
  return createRouter({
    routeTree: root.addChildren([home, access, classes, account, callback, help]),
    defaultPreload: "intent",
  });
}
export type AppRouter = ReturnType<typeof makeRouter>;
declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
