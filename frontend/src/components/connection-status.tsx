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
          className="mb-4 flex min-w-0 items-start gap-2.5 shadow-raised"
        >
          <WifiOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="grid min-w-0 gap-0.5">
            <span className="font-semibold">
              Offline. Sign-in and verification need a connection.
            </span>
            <span className="text-xs leading-relaxed opacity-95">
              Disconnected attendance edits stay only in this open tab and may
              be lost if closed. Switch to your approved paper or spreadsheet
              fallback sheet and reconcile by enrollment once reconnected.
            </span>
          </div>
        </Alert>
      )}
    </div>
  );
}
