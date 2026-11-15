import { createContext, useContext, useSyncExternalStore } from "react";
import type { AuthController } from "./controller";
export const AuthContext = createContext<AuthController | null>(null);
const noSubscription = () => () => {};
const noState = () => null;
export function useVerificationPaused() {
  const controller = useContext(AuthContext);
  const state = useSyncExternalStore(
    controller?.subscribe ?? noSubscription,
    controller?.getSnapshot ?? noState,
  );
  return state?.status === "pending-access" && Boolean(state.verificationError);
}
export function useAuth() {
  const controller = useContext(AuthContext);
  if (!controller) throw new Error("Auth provider is missing.");
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  return { state, controller };
}
