import { useEffect, useRef, useState } from "react";
import {
  AttendanceError,
  type Action,
  type AttendanceGateway,
  type CommandResult,
} from "./gateway";
import { useOnline } from "@/lib/use-online";
import { useVerificationPaused } from "@/features/auth/context";

// One in-memory attempt per form. An uncertain transport result freezes new commands
// until the exact operation has been retried. Nothing is queued or persisted offline.
export function useAttendanceCommand(gateway: AttendanceGateway) {
  const connected = useOnline();
  const paused = useVerificationPaused();
  const online = connected && !paused;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AttendanceError | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const pending = useRef<{
    action: Action;
    input: Record<string, unknown>;
    id: string;
  } | null>(null);
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function run(
    action: Action,
    input: Record<string, unknown>,
  ): Promise<CommandResult | null> {
    if (!online || running.current) return null;
    if (
      pending.current &&
      JSON.stringify([action, input]) !==
        JSON.stringify([pending.current.action, pending.current.input])
    )
      return null;
    pending.current ??= { action, input, id: crypto.randomUUID() };
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const attempt = pending.current;
      const result = await gateway.command(
        attempt.action,
        attempt.input,
        attempt.id,
      );
      if (!alive.current) return null;
      pending.current = null;
      setUncertain(false);
      return result;
    } catch (cause) {
      if (alive.current) {
        const failure =
          cause instanceof AttendanceError
            ? cause
            : new AttendanceError(
                "connection",
                "Connection error. This action is unconfirmed. Retry the same action.",
              );
        setError(failure);
        if (failure.kind === "connection") setUncertain(true);
        else {
          pending.current = null;
          setUncertain(false);
        }
      }
      return null;
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return {
    run,
    busy,
    online,
    error,
    uncertain,
    pending,
    clearError: () => setError(null),
  };
}
