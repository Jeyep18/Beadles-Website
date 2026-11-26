import { WifiOff } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { useOnline } from "@/lib/use-online";

export function ConnectionStatus() {
  const online = useOnline();
  return (
    <div aria-live="polite">
      {!online && (
        <Alert
          role="status"
          variant="warning"
          className="mb-4 flex items-center gap-2.5 shadow-raised"
        >
          <WifiOff aria-hidden="true" className="size-4 shrink-0" />
          <span>Offline. Sign-in and verification need a connection.</span>
        </Alert>
      )}
    </div>
  );
}
