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
  component: SignInPage,
});
const access = createRoute({
  getParentRoute: () => root,
  path: "/access",
  component: AccessPage,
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
    routeTree: root.addChildren([home, access, callback, help]),
    defaultPreload: "intent",
  });
}
export type AppRouter = ReturnType<typeof makeRouter>;
declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
