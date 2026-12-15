import { createContext } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AttendanceData, Draft, Meeting } from "./model";

/** Raised by the server write budget (P0001); a rejection, never a retry. */
export const ERASED_RECEIPT_MESSAGE =
  "This change was replaced by a privacy erasure. Refresh to load the current class.";

export const WRITE_BUDGET_MESSAGE =
  "Beadles++ is temporarily not accepting changes. Keep your page open, use your usual attendance process for now, and contact the operator.";

export type Action =
  | "create_session"
  | "save_draft"
  | "publish"
  | "reconcile_draft"
  | "correct"
  | "excuse_absence"
  | "cancel"
  | "set_contact"
  | "set_eligibility";
export interface CommandResult {
  id: string;
  session?: Meeting;
  draft?: Draft;
}
export interface AttendanceGateway {
  load(classId: string): Promise<AttendanceData>;
  command(
    action: Action,
    input: Record<string, unknown>,
    operationId: string,
  ): Promise<CommandResult>;
}
export class AttendanceError extends Error {
  constructor(
    public kind: "conflict" | "rejected" | "connection",
    message: string,
  ) {
    super(message);
  }
}
export const AttendanceContext = createContext<AttendanceGateway | null>(null);
export function createAttendanceGateway(
  client: SupabaseClient,
): AttendanceGateway {
  return {
    async load(classId) {
      const { data, error } = await client.rpc("m3_workspace", {
        p_class: classId,
      });
      if (
        error ||
        !data ||
        !Array.isArray(data.sessions) ||
        !Array.isArray(data.drafts) ||
        !Array.isArray(data.records) ||
        !data.serverTime
      )
        throw new AttendanceError(
          "connection",
          "Attendance could not be loaded. Check connection and class access.",
        );
      return data as AttendanceData;
    },
    async command(action, input, operationId) {
      const { data, error } = await client.rpc("m3_command", {
        p_action: action,
        p_input: { ...input, operation_id: operationId },
      });
      if (error) {
        if (
          error.code === "P0001" &&
          (error.message ===
            "Pilot write limit reached. Pause changes and contact the operator; use the existing attendance process." ||
            error.message ===
              "Write limit reached. Pause changes and contact the operator; use the existing attendance process." ||
            error.message === WRITE_BUDGET_MESSAGE)
        )
          throw new AttendanceError("rejected", WRITE_BUDGET_MESSAGE);
        if (error.code === "40001")
          throw new AttendanceError(
            "conflict",
            "Conflict. Refresh and compare the latest server draft, meeting and roster before continuing.",
          );
        if (error.message?.startsWith("M3: ")) {
          const raw = error.message.slice(4);
          throw new AttendanceError(
            "rejected",
            raw === "Pilot meeting limit reached."
              ? "Meeting limit reached."
              : raw,
          );
        }
        throw new AttendanceError(
          "connection",
          "Connection error. The action is unconfirmed. Retry the same action to resolve a possibly lost response.",
        );
      }
      // An owner privacy erasure scrubbed this operation's receipt; retrying cannot help.
      if (data && (data as { erased?: unknown }).erased === true)
        throw new AttendanceError("conflict", ERASED_RECEIPT_MESSAGE);
      if (!data || !data.id)
        throw new AttendanceError(
          "connection",
          "No server confirmation. Retry the same action.",
        );
      return data as CommandResult;
    },
  };
}
