import "@fontsource-variable/geist";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { AuthContext } from "@/features/auth/context";
import { AuthController } from "@/features/auth/controller";
import { createBackend } from "@/features/auth/gateway";
import { ClassesContext } from "@/features/classes/context";
import { createClassesGateway } from "@/features/classes/gateway";
import {
  AttendanceContext,
  createAttendanceGateway,
} from "@/features/attendance/gateway";
import { captureInviteIntent } from "@/features/classes/invite-intent";
import { readConfig } from "@/lib/config";
import { BackendClientContext } from "@/lib/backend-client-context";
import { startErrorReporting } from "@/lib/error-report";
import { initTheme } from "@/lib/theme";
import { ErrorBoundary } from "@/components/error-boundary";
import { makeRouter } from "@/app/router";
import {
  createDevPreviewGateways,
  resolveDevPreviewRole,
  type PreviewRole,
} from "@/lib/dev-preview";
import { DevPreviewCrashProbe, DevPreviewDock } from "@/lib/dev-preview-dock";
import { isDemoPath } from "@/features/demo/demo-context";
import "./styles.css";

initTheme();

const appRoot = document.getElementById("root");
if (!appRoot) throw new Error("Application root is missing.");

// The public demo is chosen before any session restore, invite capture or dev preview.
if (isDemoPath(window.location.pathname)) {
  const demoConfig = readConfig(import.meta.env, window.location.origin);
  startDemoWithRecovery(appRoot, demoConfig);
} else {
  startApp(appRoot);
}

/**
 * The demo runtime is a separate chunk. Show progress while it loads and a way
 * out if it fails (offline, or a stale deploy), instead of a blank page.
 */
function startDemoWithRecovery(root: HTMLElement, demoConfig: ReturnType<typeof readConfig>) {
  root.innerHTML =
    '<p role="status" style="margin:auto;padding:2rem;font:14px system-ui,sans-serif;opacity:.7">Loading the demo…</p>';
  import("@/features/demo/demo-runtime")
    .then(({ startDemo }) => startDemo(root, demoConfig))
    .catch(() => {
      root.innerHTML = `
        <section role="alert" style="margin:auto;max-width:28rem;padding:2rem 1rem;font:15px/1.5 system-ui,sans-serif;text-align:center">
          <h1 style="font-size:1.25rem;margin:0 0 .5rem">The demo couldn't load</h1>
          <p style="margin:0 0 1rem;opacity:.75">Check your connection, then try again.</p>
          <p style="display:flex;gap:.5rem;justify-content:center;flex-wrap:wrap;margin:0">
            <button type="button" data-retry style="min-height:44px;padding:0 1.25rem;border-radius:999px;border:0;background:#3461f5;color:#fff;font:inherit;font-weight:600;cursor:pointer">Try again</button>
            <a href="/" style="display:inline-flex;align-items:center;min-height:44px;padding:0 1.25rem;border-radius:999px;border:1px solid currentColor;color:inherit;text-decoration:none">Back to Beadles++</a>
          </p>
        </section>`;
      root
        .querySelector("[data-retry]")
        ?.addEventListener("click", () => window.location.reload());
    });
}

function startApp(root: HTMLElement) {
  const cache = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: true },
      mutations: { retry: false },
    },
  });
  const config = readConfig(import.meta.env, window.location.origin);
  if (import.meta.env.PROD && config.ok) startErrorReporting(config.value);
  captureInviteIntent(new URL(window.location.href), () =>
    window.history.replaceState(null, "", "/"),
  );

  const devPreviewRole: PreviewRole | null = import.meta.env.DEV
    ? resolveDevPreviewRole()
    : null;
  const devPreview = devPreviewRole
    ? createDevPreviewGateways(devPreviewRole)
    : null;

  const backend = !devPreview && config.ok ? createBackend(config.value) : null;
  const client = backend?.client ?? null;
  const auth = new AuthController(
    devPreview?.auth ?? backend?.auth ?? null,
    cache,
    devPreview ? undefined : config.ok ? undefined : config.message,
  );
  void auth.start(new URL(window.location.href), () =>
    window.history.replaceState(null, "", "/auth/callback"),
  );
  const router = makeRouter();
  const devPreviewCrash =
    import.meta.env.DEV &&
    (window.location.hostname === "127.0.0.1" ||
      window.location.hostname === "localhost") &&
    new URLSearchParams(window.location.search).get("preview-crash") === "1";

  createRoot(root).render(
    <ErrorBoundary>
      <QueryClientProvider client={cache}>
        <AuthContext.Provider value={auth}>
          <ClassesContext.Provider
            value={
              devPreview
                ? devPreview.classes
                : client
                  ? createClassesGateway(client)
                  : null
            }
          >
            <AttendanceContext.Provider
              value={
                devPreview
                  ? devPreview.attendance
                  : client
                    ? createAttendanceGateway(client)
                    : null
              }
            >
              {import.meta.env.DEV && devPreviewCrash ? (
                <DevPreviewCrashProbe />
              ) : (
                <BackendClientContext.Provider value={client}>
                  <RouterProvider router={router} />
                </BackendClientContext.Provider>
              )}
              {import.meta.env.DEV &&
                (window.location.hostname === "127.0.0.1" ||
                  window.location.hostname === "localhost") && (
                  <DevPreviewDock role={devPreviewRole} />
                )}
            </AttendanceContext.Provider>
          </ClassesContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    </ErrorBoundary>,
  );
  if (import.meta.hot) import.meta.hot.dispose(() => auth.dispose());
}
