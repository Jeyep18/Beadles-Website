import { Button } from "@/components/ui/button";
import { useOnline } from "@/lib/use-online";
import { useAuth } from "./context";
export function GoogleSignIn() {
  const { state, controller } = useAuth();
  const online = useOnline();
  return (
    <Button
      disabled={
        !online || state.status === "loading" || state.status === "unconfigured"
      }
      onClick={() => {
        void controller.signIn();
      }}
    >
      {state.status === "loading"
        ? "Checking sign-in..."
        : "Continue with Google"}
    </Button>
  );
}
