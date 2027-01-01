import { useMutation } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adjustClassLimit,
  decideApplication,
  reviewSlotRequest,
  type ApplicationDecision,
  type Decision,
  type LimitChange,
  type OperatorCapacityRequest,
  type OperatorManager,
  type SlotReview,
} from "./operator-api";
import {
  exceedsMaxSlots,
  MAX_CLASS_SLOTS,
  MAX_NOTE_LENGTH,
  maxPartialGrant,
  parsePositiveInt,
  slotWord,
} from "./operator-rules";
import type {
  ManagerEdit,
  NoticePanel,
  OperatorConfirmations,
  SlotConfirm,
  useOperatorNotice,
} from "./use-operator-confirmations";

type Named<Command> = Command & { who: string };

interface OperatorDecisionsOptions {
  client: SupabaseClient | null;
  online: boolean;
  confirmations: Pick<OperatorConfirmations, "inFlightRef" | "closeAll">;
  notices: Pick<ReturnType<typeof useOperatorNotice>, "reportProblem" | "reportSuccess">;
  refresh: () => void;
}

function grantFor(req: OperatorCapacityRequest, confirm: SlotConfirm): number | null {
  if (confirm.mode === "decline") return 0;
  if (!req.enabled) return null;
  if (confirm.mode === "full") return exceedsMaxSlots(req) ? null : req.requested_slots;
  const count = parsePositiveInt(confirm.count);
  return count >= 1 && count <= maxPartialGrant(req) ? count : null;
}

export function useOperatorDecisions({
  client,
  online,
  confirmations: { inFlightRef, closeAll },
  notices: { reportProblem, reportSuccess },
  refresh,
}: OperatorDecisionsOptions) {
  const outcome = (panel: NoticePanel) => ({
    retry: false,
    onError: (error: Error) => reportProblem(panel, error.message),
    onSettled: () => {
      inFlightRef.current = false;
      closeAll();
      refresh();
    },
  });

  const application = useMutation({
    ...outcome("applications"),
    mutationFn: (command: Named<ApplicationDecision>) => decideApplication(client!, command),
    onSuccess: (_, { decision, who }) =>
      reportSuccess("applications", `${decision === "approved" ? "Approved" : "Declined"} ${who}.`),
  });

  const slotReview = useMutation({
    ...outcome("slots"),
    mutationFn: (command: Named<SlotReview>) => reviewSlotRequest(client!, command),
    onSuccess: ({ granted_slots: granted, allowance_after: limit }, { who }) =>
      reportSuccess(
        "slots",
        granted > 0
          ? `Approved ${granted} more class ${slotWord(granted)} for ${who}. The limit is now ${limit}.`
          : `Declined the request from ${who}. The limit stays ${limit}.`,
      ),
  });

  const limitChange = useMutation({
    ...outcome("managers"),
    mutationFn: (command: Named<LimitChange>) => adjustClassLimit(client!, command),
    onSuccess: ({ allowance_after: limit }, { who }) =>
      reportSuccess("managers", `The class slot limit for ${who} is now ${limit}.`),
  });

  const recording = application.isPending || slotReview.isPending || limitChange.isPending;
  const canAct = online && !recording;

  function submit(send: () => void) {
    if (!canAct || inFlightRef.current) return;
    inFlightRef.current = true;
    send();
  }

  function submitSlotDecision(req: OperatorCapacityRequest, confirm: SlotConfirm) {
    const grantedSlots = grantFor(req, confirm);
    if (grantedSlots === null || confirm.note.length > MAX_NOTE_LENGTH) return;
    const note = confirm.note.trim() || null;
    submit(() => slotReview.mutate({ requestId: req.id, grantedSlots, note, who: req.name || req.email }));
  }

  function submitManagerLimit(mgr: OperatorManager, edit: ManagerEdit) {
    const classAllowance = parsePositiveInt(edit.limit);
    const note = edit.note.trim();
    const validLimit =
      classAllowance >= 1 && classAllowance <= MAX_CLASS_SLOTS && classAllowance !== mgr.class_allowance;
    if (!validLimit || !note || edit.note.length > MAX_NOTE_LENGTH) return;
    submit(() =>
      limitChange.mutate({
        targetUserId: mgr.user_id,
        classAllowance,
        expectedAllowance: edit.expectedAllowance,
        note,
        who: mgr.name || mgr.email,
      }),
    );
  }

  function submitAppDecision(id: string, decision: Decision, who: string) {
    submit(() => application.mutate({ id, decision, who }));
  }

  return { canAct, recording, submitSlotDecision, submitManagerLimit, submitAppDecision };
}
