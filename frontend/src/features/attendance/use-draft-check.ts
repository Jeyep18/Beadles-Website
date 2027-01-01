import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { AttendanceGateway } from "./gateway";
import type { AttendanceData, Draft, Meeting } from "./model";
import type { DraftState } from "./reducer";

type Gate = "ready" | "checking" | "conflict" | "connection";

/** Compares the open draft with the server on opening, focus and reconnect. */
export function useDraftCheck(
  gateway: AttendanceGateway,
  meeting: Meeting,
  latest: RefObject<DraftState>,
  pending: RefObject<unknown>,
) {
  const [gate, setGate] = useState<Gate>("checking");
  const alive = useRef(true);
  const verification = useRef(0);
  const verify = useCallback(
    async (confirmed?: Draft) => {
      const check = ++verification.current;
      setGate("checking");
      try {
        let data: AttendanceData;
        let confirmedBeforeLoad: Draft;
        do {
          confirmedBeforeLoad = latest.current.confirmed;
          data = await gateway.load(meeting.class_id);
          if (!alive.current || check !== verification.current) return;
        } while (!confirmed && latest.current.confirmed !== confirmedBeforeLoad);
        const server = data.drafts.find((d) => d.session_id === meeting.id);
        const session = data.sessions.find((s) => s.id === meeting.id);
        const current = confirmed ?? latest.current.confirmed;
        // A pending lost response must be resolved by its receipt before comparing.
        if (pending.current) {
          setGate("ready");
          return;
        }
        setGate(
          !server ||
            !session ||
            session.state !== "draft" ||
            session.revision !== current.base_revision ||
            server.revision !== current.revision ||
            server.retired_at ||
            server.roster_revision !== data.rosterRevision
            ? "conflict"
            : "ready",
        );
      } catch {
        if (alive.current && check === verification.current)
          setGate("connection");
      }
    },
    [gateway, latest, meeting.class_id, meeting.id, pending],
  );
  useEffect(() => {
    alive.current = true;
    const initialCheck = window.setTimeout(() => void verify(), 0);
    const focus = () => {
      void verify();
    };
    const offline = () => {
      ++verification.current;
      setGate("connection");
    };
    window.addEventListener("online", focus);
    window.addEventListener("focus", focus);
    window.addEventListener("offline", offline);
    return () => {
      alive.current = false;
      verification.current = -1;
      window.clearTimeout(initialCheck);
      window.removeEventListener("online", focus);
      window.removeEventListener("focus", focus);
      window.removeEventListener("offline", offline);
    };
  }, [verify]);
  return { gate, setGate, verify, alive };
}
