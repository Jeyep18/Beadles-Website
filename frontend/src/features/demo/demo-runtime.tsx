import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import { QueryClient } from "@tanstack/react-query";
import { AuthController } from "@/features/auth/controller";
import { PRIVACY_NOTICE_VERSION } from "@/features/classes/model";
import { createDemoFeedbackSender } from "@/features/feedback/demo-feedback-api";
import type { ConfigResult } from "@/lib/config";
import { createSyntheticWorkspace } from "@/lib/synthetic-workspace";
import { DemoApp } from "./demo-app";
import { exitDemo } from "./demo-context";
import { makeDemoRouter } from "./demo-router";
import {
  DEMO_CLASS_ACTIONS,
  DEMO_USER_EMAIL,
  DEMO_USER_ID,
  createDemoSeed,
} from "./demo-seed";

/**
 * Builds an isolated demo runtime: fresh seed, query cache, auth controller and
 * router. Nothing reads or writes the real Supabase session or browser storage.
 */
export function createDemoRuntime(config: ConfigResult) {
  const cache = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
  const workspace = createSyntheticWorkspace(createDemoSeed(), {
    activeUserId: DEMO_USER_ID,
    activeEmail: DEMO_USER_EMAIL,
    managerAccessOpen: true,
    hasActiveManagerAccess: true,
    application: null,
    consentVersion: PRIVACY_NOTICE_VERSION,
    allowedClassActions: DEMO_CLASS_ACTIONS,
    onSignOut: async () => exitDemo(),
  });
  const auth = new AuthController(workspace.auth, cache);
  // Feedback uses its own anonymous client with in-memory auth, never the saved session.
  const feedback = config.ok
    ? createDemoFeedbackSender(
        createClient(config.value.url, config.value.key, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
            storageKey: "beadle.demo-feedback",
          },
        }),
      )
    : null;
  return { cache, auth, workspace, feedback, router: makeDemoRouter() };
}

export type DemoRuntime = ReturnType<typeof createDemoRuntime>;

export function startDemo(root: HTMLElement, config: ConfigResult) {
  const runtime = createDemoRuntime(config);
  void runtime.auth.start(new URL(window.location.href), () => {});
  createRoot(root).render(<DemoApp runtime={runtime} />);
}
