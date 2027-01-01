import { useEffect, useRef, useState } from "react";
import type { Decision, OperatorCapacityRequest, OperatorManager, OperatorOverview } from "./operator-api";
import { maxPartialGrant } from "./operator-rules";

export type SlotConfirm = {
  id: string;
  mode: "full" | "partial" | "decline";
  expectedAllowance: number;
  count: string;
  note: string;
  triggerKey: string;
};

export type ManagerEdit = {
  userId: string;
  expectedAllowance: number;
  limit: string;
  note: string;
  triggerKey: string;
};

type AppConfirm = {
  id: string;
  decision: Decision;
  triggerKey: string;
};

export type NoticePanel = "slots" | "managers" | "applications";
type Notice = { panel: NoticePanel; tone: "success" | "destructive"; text: string };

function staleSlotReason(confirm: SlotConfirm, next: OperatorOverview): string | null {
  const req = next.capacity_requests?.find((r) => r.id === confirm.id);
  if (!req) return "That class slot request is no longer pending. The list was refreshed.";
  if (req.class_allowance !== confirm.expectedAllowance) {
    return "That manager's class slot limit changed while you were reviewing. Review the updated limit before deciding.";
  }
  if (!req.enabled && confirm.mode !== "decline") {
    return "That manager's access was suspended while you were reviewing. Only declining is available.";
  }
  return null;
}

function staleManagerReason(edit: ManagerEdit, next: OperatorOverview): string | null {
  const mgr = next.managers?.find((m) => m.user_id === edit.userId);
  if (!mgr) return "That manager is no longer in the list. The list was refreshed.";
  if (mgr.class_allowance !== edit.expectedAllowance) {
    return "That manager's class slot limit changed while you were editing. Review the updated limit before trying again.";
  }
  return null;
}

function staleApplicationReason(confirm: AppConfirm, next: OperatorOverview): string | null {
  const app = next.pending_applications.find((a) => a.id === confirm.id);
  if (!app) return "That application is no longer pending. The list was refreshed.";
  if (confirm.decision === "approved" && app.previously_disabled) {
    return "Manager access for this account is suspended. Restore the account first (see the operations runbook).";
  }
  return null;
}

function useConfirmation<Draft>() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const latest = useRef<Draft | null>(null);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  function close() {
    latest.current = null;
    setDraft(null);
  }

  return { draft, setDraft, latest, close };
}

export function useOperatorNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  return {
    notice,
    noticeRef,
    clearNotice: () => setNotice(null),
    reportProblem: (panel: NoticePanel, text: string) => setNotice({ panel, tone: "destructive", text }),
    reportSuccess: (panel: NoticePanel, text: string) => setNotice({ panel, tone: "success", text }),
  };
}

type NoticeControls = Pick<ReturnType<typeof useOperatorNotice>, "clearNotice" | "reportProblem">;

export function useOperatorConfirmations({ clearNotice, reportProblem }: NoticeControls) {
  const slot = useConfirmation<SlotConfirm>();
  const manager = useConfirmation<ManagerEdit>();
  const application = useConfirmation<AppConfirm>();
  const inFlightRef = useRef(false);

  function closeAll() {
    slot.close();
    manager.close();
    application.close();
  }

  function reconcile(next: OperatorOverview) {
    if (inFlightRef.current) return;
    const stale = {
      slots: slot.latest.current && staleSlotReason(slot.latest.current, next),
      managers: manager.latest.current && staleManagerReason(manager.latest.current, next),
      applications: application.latest.current && staleApplicationReason(application.latest.current, next),
    };
    for (const panel of ["slots", "managers", "applications"] as const) {
      const reason = stale[panel];
      if (!reason) continue;
      closeAll();
      reportProblem(panel, reason);
    }
  }

  function startConfirmation(open: () => void) {
    const note = slot.draft?.note.trim() || manager.draft?.note.trim();
    if (note && !window.confirm("Discard the note you started?")) return;
    clearNotice();
    closeAll();
    open();
  }

  return {
    slotConfirm: slot.draft,
    managerEdit: manager.draft,
    appConfirm: application.draft,
    inFlightRef,
    reconcile,
    closeAll,
    openSlotConfirm: (req: OperatorCapacityRequest, mode: SlotConfirm["mode"]) =>
      startConfirmation(() =>
        slot.setDraft({
          id: req.id,
          mode,
          expectedAllowance: req.class_allowance,
          count: String(Math.max(1, maxPartialGrant(req))),
          note: "",
          triggerKey: `slot:${req.id}:${mode}`,
        }),
      ),
    openManagerEdit: (mgr: OperatorManager) =>
      startConfirmation(() =>
        manager.setDraft({
          userId: mgr.user_id,
          expectedAllowance: mgr.class_allowance,
          limit: String(mgr.class_allowance),
          note: "",
          triggerKey: `manager:${mgr.user_id}`,
        }),
      ),
    openAppConfirm: (id: string, decision: Decision) =>
      startConfirmation(() => application.setDraft({ id, decision, triggerKey: `app:${id}:${decision}` })),
    editSlotConfirm: (change: Partial<Pick<SlotConfirm, "count" | "note">>) =>
      slot.setDraft((prev) => (prev ? { ...prev, ...change } : prev)),
    editManagerLimit: (change: Partial<Pick<ManagerEdit, "limit" | "note">>) =>
      manager.setDraft((prev) => (prev ? { ...prev, ...change } : prev)),
  };
}

export type OperatorConfirmations = ReturnType<typeof useOperatorConfirmations>;
