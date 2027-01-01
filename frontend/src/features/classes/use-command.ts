import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useVerificationPaused } from "@/features/auth/context";
import { useOnline } from "@/lib/use-online";
import { ClassCommandError, type ClassesGateway, type CommandAction, type CommandResult } from "./gateway";

// Keep command inputs (especially invite secrets) out of TanStack's mutation cache.
// An uncertain retry of the same input reuses its operation ID.
export function useClassCommand(gateway: ClassesGateway, userId: string) {
  const cache = useQueryClient();
  const connected = useOnline();
  const paused = useVerificationPaused();
  const online = connected && !paused;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const running = useRef(false);
  const alive = useRef(true);
  const attempt = useRef<{ signature: string; operationId: string } | null>(
    null,
  );
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function run(
    action: CommandAction,
    input: Record<string, unknown>,
    onConfirmed?: (result: CommandResult) => void,
  ): Promise<CommandResult | null> {
    if (!online || running.current) return null;
    running.current = true;
    setBusy(true);
    setMessage("");
    const signature = JSON.stringify([action, input]);
    if (attempt.current?.signature !== signature)
      attempt.current = { signature, operationId: crypto.randomUUID() };
    try {
      const result = await gateway.command(
        action,
        input,
        attempt.current.operationId,
      );
      if (!alive.current) return null;
      attempt.current = null;
      setMessage("Saved. The server confirmed this action.");
      onConfirmed?.(result);
      await cache.invalidateQueries({ queryKey: ["classes", userId] });
      return alive.current ? result : null;
    } catch (error) {
      if (alive.current)
        setMessage(
          error instanceof ClassCommandError
            ? error.message
            : "The action was not confirmed. Retry the same input, or refresh to check current state. Permission, invitation or revision may have changed.",
        );
      return null;
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return {
    run,
    saving: busy,
    busy: busy || !online,
    message: !online ? "Offline. Connect before making changes." : message,
  };
}
