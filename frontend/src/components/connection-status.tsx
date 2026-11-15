import { useOnline } from "@/lib/use-online";
export function ConnectionStatus() {
  const online = useOnline();
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {online
        ? "Device online. Service availability is checked when you sign in."
        : "You are offline. Sign-in and account verification need a connection."}
    </p>
  );
}
