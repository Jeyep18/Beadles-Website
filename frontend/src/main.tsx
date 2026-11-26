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
import { initTheme } from "@/lib/theme";
import { ErrorBoundary } from "@/components/error-boundary";
import { makeRouter } from "@/app/router";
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
const client = config.ok ? createBackendClient(config.value) : null;
const auth = new AuthController(
  client && config.ok ? supabaseGateway(client, config.value.origin) : null,
  cache,
  config.ok ? undefined : config.message,
);
void auth.start(new URL(window.location.href), () =>
  window.history.replaceState(null, "", "/auth/callback"),
);
const router = makeRouter();
const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing.");
createRoot(root).render(
  <ErrorBoundary>
    <QueryClientProvider client={cache}>
      <AuthContext.Provider value={auth}>
        <ClassesContext.Provider
          value={client ? createClassesGateway(client) : null}
        >
          <AttendanceContext.Provider
            value={client ? createAttendanceGateway(client) : null}
          >
            <RouterProvider router={router} />
          </AttendanceContext.Provider>
        </ClassesContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  </ErrorBoundary>,
);
if (import.meta.hot) import.meta.hot.dispose(() => auth.dispose());
