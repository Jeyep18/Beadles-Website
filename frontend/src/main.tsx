import "@fontsource-variable/geist";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { AuthContext } from "@/features/auth/context";
import { AuthController } from "@/features/auth/controller";
import { createBackendClient, supabaseGateway } from "@/features/auth/gateway";
import { ClassesContext } from "@/features/classes/context";
import { createClassesGateway } from "@/features/classes/gateway";
import {
  AttendanceContext,
  createAttendanceGateway,
} from "@/features/attendance/gateway";
import { captureInviteIntent } from "@/features/classes/invite-intent";
import { readConfig } from "@/lib/config";
import { BackendClientContext } from "@/lib/backend-client-context";
import { initTheme } from "@/lib/theme";
import { ErrorBoundary } from "@/components/error-boundary";
import { makeRouter } from "@/app/router";
import {
  createDevPreviewGateways,
  resolveDevPreviewRole,
  type PreviewRole,
} from "@/lib/dev-preview";
import { DevPreviewCrashProbe, DevPreviewDock } from "@/lib/dev-preview-dock";
import "./styles.css";

initTheme();

const cache = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
});
const config = readConfig(import.meta.env, window.location.origin);
captureInviteIntent(new URL(window.location.href), () =>
  window.history.replaceState(null, "", "/"),
);

const devPreviewRole: PreviewRole | null = import.meta.env.DEV
  ? resolveDevPreviewRole()
  : null;
const devPreview = devPreviewRole
  ? createDevPreviewGateways(devPreviewRole)
  : null;

const client =
  !devPreview && config.ok ? createBackendClient(config.value) : null;
const auth = new AuthController(
  devPreview
    ? devPreview.auth
    : client && config.ok
      ? supabaseGateway(client, config.value.origin)
      : null,
  cache,
  devPreview ? undefined : config.ok ? undefined : config.message,
);
void auth.start(new URL(window.location.href), () =>
  window.history.replaceState(null, "", "/auth/callback"),
);
const router = makeRouter();
const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing.");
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
