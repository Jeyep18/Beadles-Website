import { Alert } from "@/components/ui/alert";
import { useOnline } from "@/lib/use-online";

export function ConnectionStatus() {
  const online = useOnline();
  return (
    <div aria-live="polite">
      {!online && (
        <Alert role="status" className="mb-4">
          Offline. Sign-in and verification need a connection.
        </Alert>
      )}
    </div>
  );
}
