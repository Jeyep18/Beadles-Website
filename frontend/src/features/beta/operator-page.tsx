import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BackendClientContext } from "@/lib/backend-client-context";
import { useOnline } from "@/lib/use-online";

type Decision = "approved" | "denied";
type SlotDecisionStatus = "approved" | "partially_approved" | "declined";

export interface CapacityControlsState {
  activation_open?: boolean;
  creation_open?: boolean;
  requests_open?: boolean;
  active_class_ceiling?: number;
}

export interface OperatorManager {
  user_id: string;
  email: string;
  name: string | null;
  enabled: boolean;
  class_allowance: number;
  active_classes: number;
  activated_at: string | null;
}

export interface OperatorCapacityRequest {
  id: string;
  user_id: string;
  name: string | null;
  email: string;
  active_classes: number;
  class_allowance: number;
  enabled: boolean;
  requested_slots: number;
  reason: string;
  created_at: string;
}

export interface OperatorCapacityDecision {
  id: string;
  user_id: string;
  name: string | null;
  email: string | null;
  requested_slots: number;
  status: SlotDecisionStatus;
  granted_slots: number;
  allowance_before: number;
  allowance_after: number;
  decision_note: string | null;
  reviewed_at: string;
}

export interface OperatorCapacitySummary {
  active_managers: number;
  active_classes: number;
  suspended: number;
  pending: number;
}

export interface OperatorOverview {
  generated_at: string;
  launch: CapacityControlsState & {
    applications_open: boolean;
    manager_access_open: boolean;
    app_hold: boolean;
    applicant_emails_enabled: boolean;
    last_change: { at: string; setting: string; value: boolean | CapacityControlsState | unknown; note: string | null } | null;
  };
  pending_count: number;
  pending_applications: {
    id: string;
    applicant_name: string;
    applicant_email: string;
    referral_source: string | null;
    submitted_at: string;
    previously_disabled?: boolean;
  }[];
  recent_decisions: { id: string; applicant_name: string; applicant_email: string; status: Decision; reviewed_at: string }[];
  beta_feedback: {
    id: string;
    sender_email: string;
    category: string;
    rating: number | null;
    context_note: string | null;
    message: string;
    created_at: string;
  }[];
  demo_feedback: { id: string; rating: number | null; comment: string | null; created_at: string }[];
  email_counts: { pending: number; failed: number; needs_review: number };
  email_issues: {
    id: string;
    kind: string;
    state: string;
    attempts: number;
    last_outcome: string | null;
    updated_at: string;
    recipient_context: string | null;
  }[];
  capacity_summary?: OperatorCapacitySummary;
  managers?: OperatorManager[];
  capacity_requests?: OperatorCapacityRequest[];
  capacity_decisions?: OperatorCapacityDecision[];
}

type SlotConfirm = {
  id: string;
  mode: "full" | "partial" | "decline";
  expectedAllowance: number;
  count: string;
  note: string;
  triggerKey: string;
};

type ManagerEdit = {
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

type Notice = { panel: "slots" | "managers" | "applications"; tone: "success" | "destructive"; text: string };

class OperatorActionError extends Error {}

const MAX_CLASS_SLOTS = 10;
const MAX_NOTE_LENGTH = 500;

const when = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
const fmt = (iso: string) => when.format(new Date(iso));
const stars = (rating: number | null) => (rating ? `${rating}/5` : "No rating");
const slotWord = (n: number) => (n === 1 ? "slot" : "slots");
const parsePositiveInt = (raw: string) => (/^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN);

const APPLICATION_ERRORS = new Map<string, string>([
  ["Operator access required.", "Only the operator account can record decisions."],
  [
    "Manager access is suspended.",
    "Manager access for this account is suspended. Restore the account first (see the operations runbook).",
  ],
  ["Application is no longer pending or does not exist.", "That application was already reviewed. The list is refreshing."],
]);

const SLOT_REVIEW_ERRORS = new Map<string, string>([
  ["Operator access required.", "Only the operator account can review class slot requests."],
  ["Request already reviewed.", "That class slot request was already reviewed. The list is refreshing."],
  ["Invalid granted slots.", "Grant between 0 and the number of class slots requested."],
  ["Decision note too long.", "Keep the note to 500 characters or fewer."],
  ["Manager unavailable.", "This manager is no longer available. The list is refreshing."],
  [
    "Manager access is suspended.",
    "Manager access for this account is suspended. You can decline this request, or restore the account first (see the operations runbook).",
  ],
  ["Class allowance exceeds 10.", "A manager can have at most 10 class slots. Approve fewer slots or decline."],
]);

const LIMIT_ADJUST_ERRORS = new Map<string, string>([
  ["Operator access required.", "Only the operator account can change class slot limits."],
  ["Invalid class allowance.", "Choose a class slot limit between 1 and 10."],
  ["Decision note too long.", "Keep the note to 500 characters or fewer."],
  ["Adjustment note required.", "Enter a reason for changing this class slot limit."],
  ["Manager unavailable.", "This manager is no longer available. The list is refreshing."],
  ["Class allowance changed.", "That manager's class slot limit changed before your update. The list is refreshing."],
]);

const SETTING_LABELS: Record<string, string> = {
  applications_open: "beadle applications",
  manager_access_open: "new beadle access",
  app_hold: "workspace hold",
  class_capacity: "class slot controls",
};

function formatLastChangeValue(value: unknown): string {
  if (typeof value === "boolean") return value ? "on" : "off";
  if (typeof value === "number" || typeof value === "string") return String(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const parts: string[] = [];
    if (typeof record.activation_open === "boolean") parts.push(`activation ${record.activation_open ? "open" : "closed"}`);
    if (typeof record.creation_open === "boolean") parts.push(`class creation ${record.creation_open ? "open" : "closed"}`);
    if (typeof record.requests_open === "boolean") parts.push(`slot requests ${record.requests_open ? "open" : "closed"}`);
    if (typeof record.active_class_ceiling === "number") parts.push(`platform limit ${record.active_class_ceiling}`);
    if (parts.length > 0) return parts.join(", ");
    return Object.entries(record)
      .map(([k, v]) => `${k.replace(/_/g, " ")}: ${typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)}`)
      .join(", ");
  }
  return "updated";
}

function formatSlotDecision(d: OperatorCapacityDecision): string {
  if (d.status === "approved") {
    return `Approved (+${d.granted_slots}, limit ${d.allowance_before} → ${d.allowance_after})`;
  }
  if (d.status === "partially_approved") {
    return `Approved fewer (+${d.granted_slots} of ${d.requested_slots}, limit ${d.allowance_before} → ${d.allowance_after})`;
  }
  return `Declined (${d.requested_slots} requested, limit stayed ${d.allowance_before})`;
}

export function OperatorPage({ userId }: { userId: string }) {
  const client = useContext(BackendClientContext);
  const online = useOnline();

  const [slotConfirm, setSlotConfirm] = useState<SlotConfirm | null>(null);
  const [managerEdit, setManagerEdit] = useState<ManagerEdit | null>(null);
  const [appConfirm, setAppConfirm] = useState<AppConfirm | null>(null);

  const [notice, setNotice] = useState<Notice | null>(null);

  const slotConfirmRef = useRef<SlotConfirm | null>(null);
  const managerEditRef = useRef<ManagerEdit | null>(null);
  const appConfirmRef = useRef<AppConfirm | null>(null);
  const inFlightRef = useRef(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const restoreFocusKey = useRef<string | null>(null);
  const slotCountRef = useRef<HTMLInputElement | null>(null);
  const slotNoteRef = useRef<HTMLTextAreaElement | null>(null);
  const managerLimitRef = useRef<HTMLInputElement | null>(null);
  const appConfirmBoxRef = useRef<HTMLDivElement | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const noticeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    slotConfirmRef.current = slotConfirm;
  }, [slotConfirm]);
  useEffect(() => {
    managerEditRef.current = managerEdit;
  }, [managerEdit]);
  useEffect(() => {
    appConfirmRef.current = appConfirm;
  }, [appConfirm]);

  const slotFocusId = slotConfirm?.id ?? null;
  const slotFocusMode = slotConfirm?.mode ?? null;
  const managerFocusId = managerEdit?.userId ?? null;
  const appFocusId = appConfirm?.id ?? null;
  const appFocusDecision = appConfirm?.decision ?? null;

  useEffect(() => {
    if (slotFocusId) {
      if (slotFocusMode === "partial") slotCountRef.current?.focus();
      else slotNoteRef.current?.focus();
      return;
    }
    if (managerFocusId) {
      managerLimitRef.current?.focus();
      return;
    }
    if (appFocusId && appFocusDecision) {
      appConfirmBoxRef.current?.focus();
      return;
    }
    const key = restoreFocusKey.current;
    if (key) {
      restoreFocusKey.current = null;
      const buttons = sectionRef.current?.querySelectorAll<HTMLButtonElement>("button[data-trigger-key]");
      if (buttons) {
        for (const el of buttons) {
          if (el.dataset.triggerKey === key) {
            el.focus();
            break;
          }
        }
      }
    }
  }, [slotFocusId, slotFocusMode, managerFocusId, appFocusId, appFocusDecision]);

  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const reportProblem = (panel: Notice["panel"], text: string) => setNotice({ panel, tone: "destructive", text });
  const reportSuccess = (panel: Notice["panel"], text: string) => setNotice({ panel, tone: "success", text });

  function reconcileConfirmations(next: OperatorOverview) {
    if (inFlightRef.current) return;

    const currentSlot = slotConfirmRef.current;
    if (currentSlot) {
      const req = next.capacity_requests?.find((r) => r.id === currentSlot.id);
      if (!req) {
        slotConfirmRef.current = null;
        setSlotConfirm(null);
        reportProblem("slots", "That class slot request is no longer pending. The list was refreshed.");
      } else if (req.class_allowance !== currentSlot.expectedAllowance) {
        slotConfirmRef.current = null;
        setSlotConfirm(null);
        reportProblem("slots", "That manager's class slot limit changed while you were reviewing. Review the updated limit before deciding.");
      } else if (!req.enabled && currentSlot.mode !== "decline") {
        slotConfirmRef.current = null;
        setSlotConfirm(null);
        reportProblem("slots", "That manager's access was suspended while you were reviewing. Only declining is available.");
      }
    }

    const currentManager = managerEditRef.current;
    if (currentManager) {
      const mgr = next.managers?.find((m) => m.user_id === currentManager.userId);
      if (!mgr) {
        managerEditRef.current = null;
        setManagerEdit(null);
        reportProblem("managers", "That manager is no longer in the list. The list was refreshed.");
      } else if (mgr.class_allowance !== currentManager.expectedAllowance) {
        managerEditRef.current = null;
        setManagerEdit(null);
        reportProblem("managers", "That manager's class slot limit changed while you were editing. Review the updated limit before trying again.");
      }
    }

    const currentApp = appConfirmRef.current;
    if (currentApp) {
      const app = next.pending_applications.find((a) => a.id === currentApp.id);
      if (!app) {
        appConfirmRef.current = null;
        setAppConfirm(null);
        reportProblem("applications", "That application is no longer pending. The list was refreshed.");
      } else if (currentApp.decision === "approved" && app.previously_disabled) {
        appConfirmRef.current = null;
        setAppConfirm(null);
        reportProblem("applications", "Manager access for this account is suspended. Restore the account first (see the operations runbook).");
      }
    }
  }

  const overview = useQuery({
    queryKey: ["operator-overview", userId],
    enabled: Boolean(client),
    gcTime: 0,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      try {
        const { data, status, error } = await client!.rpc("operator_overview", {}, { get: true }).abortSignal(signal);
        if (error) {
          if (status === 401 || status === 403) {
            setAccessDenied(true);
            throw new OperatorActionError("Only the operator account can open this page.");
          }
          throw new OperatorActionError("The operator overview could not be loaded. Try again.");
        }
        const next = data as OperatorOverview;
        setAccessDenied(false);
        reconcileConfirmations(next);
        return next;
      } catch (err) {
        if (err instanceof OperatorActionError) throw err;
        throw new Error("The operator overview could not be loaded. Try again.", { cause: err });
      }
    },
  });

  const appDecision = useMutation({
    retry: false,
    mutationFn: async ({ id, decision: value }: { id: string; decision: Decision; who: string }) => {
      try {
        const { status, error } = await client!.rpc("decide_beta_application", {
          p_application_id: id,
          p_decision: value,
        });
        if (error) {
          const mapped = error.message ? APPLICATION_ERRORS.get(error.message) : undefined;
          if (mapped) throw new OperatorActionError(mapped);
          if (status === 409) {
            throw new OperatorActionError("That application was already reviewed. The list is refreshing.");
          }
          throw new OperatorActionError(
            "The decision could not be confirmed. The list is refreshing; check the current state before trying again.",
          );
        }
      } catch (err) {
        if (err instanceof OperatorActionError) throw err;
        throw new Error(
          "The decision could not be confirmed. The list is refreshing; check the current state before trying again.",
          { cause: err },
        );
      }
    },
    onSuccess: (_, { decision: value, who }) =>
      reportSuccess("applications", `${value === "approved" ? "Approved" : "Declined"} ${who}.`),
    onError: (error) => reportProblem("applications", error.message),
    onSettled: () => {
      inFlightRef.current = false;
      appConfirmRef.current = null;
      setAppConfirm(null);
      void overview.refetch();
    },
  });

  const slotDecision = useMutation({
    retry: false,
    mutationFn: async ({
      requestId,
      grantedSlots,
      note,
    }: {
      requestId: string;
      grantedSlots: number;
      note: string | null;
      who: string;
    }) => {
      try {
        const { data, status, error } = await client!.rpc("review_class_capacity", {
          p_request_id: requestId,
          p_granted_slots: grantedSlots,
          p_note: note,
        });
        if (error) {
          const mapped = error.message ? SLOT_REVIEW_ERRORS.get(error.message) : undefined;
          if (mapped) throw new OperatorActionError(mapped);
          if (status === 409) {
            throw new OperatorActionError("That class slot request changed before your decision was saved. The list is refreshing.");
          }
          throw new OperatorActionError(
            "The decision could not be confirmed. The list is refreshing; check the current state before trying again.",
          );
        }
        if (!data) throw new Error("No decision was returned.");
        return data as { granted_slots: number; allowance_after: number };
      } catch (err) {
        if (err instanceof OperatorActionError) throw err;
        throw new Error(
          "The decision could not be confirmed. The list is refreshing; check the current state before trying again.",
          { cause: err },
        );
      }
    },
    onSuccess: (result, { who }) =>
      reportSuccess(
        "slots",
        result.granted_slots > 0
          ? `Approved ${result.granted_slots} more class ${slotWord(result.granted_slots)} for ${who}. The limit is now ${result.allowance_after}.`
          : `Declined the request from ${who}. The limit stays ${result.allowance_after}.`,
      ),
    onError: (error) => reportProblem("slots", error.message),
    onSettled: () => {
      inFlightRef.current = false;
      slotConfirmRef.current = null;
      setSlotConfirm(null);
      void overview.refetch();
    },
  });

  const limitAdjust = useMutation({
    retry: false,
    mutationFn: async ({
      targetUserId,
      classAllowance,
      expectedAllowance,
      note,
    }: {
      targetUserId: string;
      classAllowance: number;
      expectedAllowance: number;
      note: string;
      who: string;
    }) => {
      try {
        const { data, status, error } = await client!.rpc("adjust_class_capacity", {
          p_user_id: targetUserId,
          p_class_allowance: classAllowance,
          p_expected_allowance: expectedAllowance,
          p_note: note,
        });
        if (error) {
          const mapped = error.message ? LIMIT_ADJUST_ERRORS.get(error.message) : undefined;
          if (mapped) throw new OperatorActionError(mapped);
          if (status === 409) {
            throw new OperatorActionError("That manager's class slot limit changed before your update. The list is refreshing.");
          }
          throw new OperatorActionError(
            "The limit change could not be confirmed. The list is refreshing; check the current limit before trying again.",
          );
        }
        if (!data) throw new Error("No limit was returned.");
        return data as { allowance_after: number };
      } catch (err) {
        if (err instanceof OperatorActionError) throw err;
        throw new Error(
          "The limit change could not be confirmed. The list is refreshing; check the current limit before trying again.",
          { cause: err },
        );
      }
    },
    onSuccess: (result, { who }) => reportSuccess("managers", `The class slot limit for ${who} is now ${result.allowance_after}.`),
    onError: (error) => reportProblem("managers", error.message),
    onSettled: () => {
      inFlightRef.current = false;
      managerEditRef.current = null;
      setManagerEdit(null);
      void overview.refetch();
    },
  });

  if (!client) return <p role="status">The operator page is unavailable here.</p>;
  if (overview.isPending) return <p role="status">Loading operator overview…</p>;
  if (overview.isError && (!overview.data || accessDenied)) {
    return (
      <section aria-labelledby="operator-heading" className="mx-auto grid w-full max-w-3xl gap-4 py-6">
        <h1 id="operator-heading" className="text-xl font-semibold tracking-tight">Operator</h1>
        <Alert role="alert" variant="destructive">{overview.error.message}</Alert>
        <Button variant="outline" className="w-fit" disabled={overview.isFetching} onClick={() => void overview.refetch()}>
          Try again
        </Button>
      </section>
    );
  }

  const o = overview.data;
  const anyPending = appDecision.isPending || slotDecision.isPending || limitAdjust.isPending;
  const canAct = online && !anyPending;
  const issues = o.email_counts.failed + o.email_counts.needs_review;
  const hasSlotControls = Boolean(o.capacity_summary && Array.isArray(o.capacity_requests) && Array.isArray(o.managers));
  const totalManagers = o.capacity_summary ? o.capacity_summary.active_managers + o.capacity_summary.suspended : 0;

  function mayDiscardDraft() {
    const draft = slotConfirm?.note.trim() || managerEdit?.note.trim();
    return !draft || window.confirm("Discard the note you started?");
  }

  function openSlotConfirm(req: OperatorCapacityRequest, mode: "full" | "partial" | "decline") {
    const maxPartial = Math.min(req.requested_slots - 1, Math.max(0, MAX_CLASS_SLOTS - req.class_allowance));
    if (!mayDiscardDraft()) return;
    setNotice(null);
    setManagerEdit(null);
    setAppConfirm(null);
    setSlotConfirm({
      id: req.id,
      mode,
      expectedAllowance: req.class_allowance,
      count: String(Math.max(1, maxPartial)),
      note: "",
      triggerKey: `slot:${req.id}:${mode}`,
    });
  }

  function cancelSlotConfirm() {
    if (slotDecision.isPending) return;
    if (slotConfirm) restoreFocusKey.current = slotConfirm.triggerKey;
    setSlotConfirm(null);
  }

  function openManagerEdit(mgr: OperatorManager) {
    if (!mayDiscardDraft()) return;
    setNotice(null);
    setSlotConfirm(null);
    setAppConfirm(null);
    setManagerEdit({
      userId: mgr.user_id,
      expectedAllowance: mgr.class_allowance,
      limit: String(mgr.class_allowance),
      note: "",
      triggerKey: `manager:${mgr.user_id}`,
    });
  }

  function cancelManagerEdit() {
    if (limitAdjust.isPending) return;
    if (managerEdit) restoreFocusKey.current = managerEdit.triggerKey;
    setManagerEdit(null);
  }

  function openAppConfirm(id: string, decision: Decision) {
    if (!mayDiscardDraft()) return;
    setNotice(null);
    setSlotConfirm(null);
    setManagerEdit(null);
    setAppConfirm({ id, decision, triggerKey: `app:${id}:${decision}` });
  }

  function cancelAppConfirm() {
    if (appDecision.isPending) return;
    if (appConfirm) restoreFocusKey.current = appConfirm.triggerKey;
    setAppConfirm(null);
  }

  function submitSlotDecision(req: OperatorCapacityRequest, confirm: SlotConfirm) {
    if (!canAct || inFlightRef.current) return;
    const maxPartial = Math.min(req.requested_slots - 1, Math.max(0, MAX_CLASS_SLOTS - req.class_allowance));
    let grantedSlots = 0;
    if (confirm.mode === "full") {
      if (!req.enabled || req.class_allowance + req.requested_slots > MAX_CLASS_SLOTS) return;
      grantedSlots = req.requested_slots;
    } else if (confirm.mode === "partial") {
      const parsed = parsePositiveInt(confirm.count);
      if (!req.enabled || !Number.isInteger(parsed) || parsed < 1 || parsed > maxPartial) return;
      grantedSlots = parsed;
    }
    if (confirm.note.length > MAX_NOTE_LENGTH) return;
    const trimmed = confirm.note.trim();
    inFlightRef.current = true;
    slotDecision.mutate({ requestId: req.id, grantedSlots, note: trimmed ? trimmed : null, who: req.name || req.email });
  }

  function submitManagerLimit(mgr: OperatorManager, edit: ManagerEdit) {
    if (!canAct || inFlightRef.current) return;
    const parsed = parsePositiveInt(edit.limit);
    const trimmed = edit.note.trim();
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_CLASS_SLOTS || parsed === mgr.class_allowance) return;
    if (!trimmed || edit.note.length > MAX_NOTE_LENGTH) return;
    inFlightRef.current = true;
    limitAdjust.mutate({
      targetUserId: mgr.user_id,
      classAllowance: parsed,
      expectedAllowance: edit.expectedAllowance,
      note: trimmed,
      who: mgr.name || mgr.email,
    });
  }

  function submitAppDecision(id: string, value: Decision, who: string) {
    if (!canAct || inFlightRef.current) return;
    inFlightRef.current = true;
    appDecision.mutate({ id, decision: value, who });
  }

  const noticeFor = (panel: Notice["panel"]) =>
    notice?.panel === panel ? (
      <Alert ref={noticeRef} tabIndex={-1} role={notice.tone === "success" ? "status" : "alert"} variant={notice.tone}>
        {notice.text}
      </Alert>
    ) : null;

  return (
    <section ref={sectionRef} aria-labelledby="operator-heading" className="mx-auto grid w-full max-w-3xl min-w-0 gap-5 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 id="operator-heading" className="text-xl font-semibold tracking-tight">Operator</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            Updated <time dateTime={o.generated_at}>{fmt(o.generated_at)}</time>
          </p>
        </div>
        <Button variant="outline" disabled={overview.isFetching || !online} onClick={() => void overview.refetch()}>
          {overview.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </div>

      {overview.isError ? (
        <Alert role="alert" variant="destructive">
          The latest refresh failed. Showing details from {fmt(o.generated_at)}.
        </Alert>
      ) : null}

      {!online ? (
        <Alert role="status" variant="warning">
          You are offline. Decisions and limit changes are disabled until your connection returns.
        </Alert>
      ) : null}

      <Panel title="Launch switches" description="Read-only. Change them in the Supabase SQL editor (see the operations runbook).">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <Flag label="Beadle applications" on={o.launch.applications_open} onText="Open" offText="Closed" />
          <Flag label="Workspace hold" on={o.launch.app_hold} onText="On (only you can enter)" offText="Off" />
          <Flag label="New beadle access" on={o.launch.manager_access_open} onText="Open" offText="Paused" />
          <Flag label="Applicant emails" on={o.launch.applicant_emails_enabled} onText="On" offText="Off (reply manually)" />
          {typeof o.launch.activation_open === "boolean" ? (
            <Flag label="Self-service activation" on={o.launch.activation_open} onText="Open" offText="Closed" />
          ) : null}
          {typeof o.launch.creation_open === "boolean" ? (
            <Flag label="Class creation" on={o.launch.creation_open} onText="Open" offText="Closed" />
          ) : null}
          {typeof o.launch.requests_open === "boolean" ? (
            <Flag label="Class slot requests" on={o.launch.requests_open} onText="Open" offText="Closed" />
          ) : null}
          {typeof o.launch.active_class_ceiling === "number" ? (
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle px-3 py-2">
              <dt className="text-muted-foreground">Platform class limit</dt>
              <dd className="font-medium tabular-nums">
                {o.capacity_summary
                  ? `${o.capacity_summary.active_classes} of ${o.launch.active_class_ceiling}`
                  : `${o.launch.active_class_ceiling} max`}
              </dd>
            </div>
          ) : null}
        </dl>
        {o.launch.last_change ? (
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            Last change: {SETTING_LABELS[o.launch.last_change.setting] ?? o.launch.last_change.setting} →{" "}
            {formatLastChangeValue(o.launch.last_change.value)} on {fmt(o.launch.last_change.at)}
            {o.launch.last_change.note ? ` (${o.launch.last_change.note})` : ""}
          </p>
        ) : null}
      </Panel>

      {hasSlotControls && o.capacity_summary && o.capacity_requests ? (
        <Panel
          title={`Class slot requests (${o.capacity_summary.pending})`}
          description="Oldest first. Decisions apply immediately and cannot be undone here."
        >
          {noticeFor("slots")}
          {o.capacity_requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">No class slot requests are waiting.</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {o.capacity_requests.map((req) => {
                const who = req.name || req.email;
                const isSuspended = !req.enabled;
                const maxFit = Math.max(0, MAX_CLASS_SLOTS - req.class_allowance);
                const wouldExceedMax = req.class_allowance + req.requested_slots > MAX_CLASS_SLOTS;
                const maxPartial = Math.min(req.requested_slots - 1, maxFit);
                const canApproveFull = !isSuspended && !wouldExceedMax;
                const canApproveFewer = !isSuspended && maxPartial >= 1;
                const active = slotConfirm?.id === req.id ? slotConfirm : null;
                const parsedCount = active?.mode === "partial" ? parsePositiveInt(active.count) : req.requested_slots;
                const validCount =
                  active?.mode !== "partial" ||
                  (Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= maxPartial);
                const validNote = !active || active.note.length <= MAX_NOTE_LENGTH;
                const countId = `slot-count-${req.id}`;
                const noteId = `slot-note-${req.id}`;

                return (
                  <li key={req.id} className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                    <div className="grid gap-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p id={`slot-who-${req.id}`} className="font-medium">{who}</p>
                        <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                          {isSuspended ? <Badge variant="destructive">Suspended</Badge> : null}
                          <span className="text-xs font-medium text-muted-foreground">
                            {req.active_classes} of {req.class_allowance} active classes
                          </span>
                        </div>
                      </div>
                      {req.name ? <p className="select-all text-muted-foreground">{req.email}</p> : null}
                      <p className="font-medium tabular-nums">
                        Requests +{req.requested_slots} {slotWord(req.requested_slots)} (new limit{" "}
                        {req.class_allowance + req.requested_slots})
                      </p>
                      <p className="whitespace-pre-line">{req.reason}</p>
                      {isSuspended ? (
                        <p className="font-medium text-destructive">
                          Manager access is suspended. Only declining is available.
                        </p>
                      ) : wouldExceedMax ? (
                        <p className="font-medium text-destructive">
                          {maxFit > 0
                            ? `Approving all ${req.requested_slots} would exceed the maximum limit of ${MAX_CLASS_SLOTS} class slots. Approve up to ${maxFit} instead, or decline.`
                            : `This manager is already at the maximum limit of ${MAX_CLASS_SLOTS} class slots. Only declining is available.`}
                        </p>
                      ) : null}
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Requested <time dateTime={req.created_at}>{fmt(req.created_at)}</time>
                      </p>
                    </div>

                    {active ? (
                      <div
                        role="group"
                        aria-labelledby={`slot-question-${req.id}`}
                        className="grid gap-3 rounded-[var(--radius-inner)] bg-muted/45 p-3"
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            cancelSlotConfirm();
                          }
                        }}
                      >
                        <p id={`slot-question-${req.id}`} className="text-sm font-medium">
                          {active.mode === "full"
                            ? `Approve +${req.requested_slots} ${slotWord(req.requested_slots)} for ${who} (new limit ${req.class_allowance + req.requested_slots})?`
                            : active.mode === "partial"
                              ? `Approve fewer class slots for ${who}?`
                              : `Decline class slot request from ${who}?`}
                        </p>
                        {active.mode === "partial" ? (
                          <div className="grid gap-1.5">
                            <Label htmlFor={countId}>
                              Additional class slots (1 to {maxPartial})
                            </Label>
                            <Input
                              id={countId}
                              ref={slotCountRef}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={maxPartial}
                              step={1}
                              value={active.count}
                              aria-invalid={!validCount}
                              aria-describedby={`${countId}-hint`}
                              className="max-w-36 tabular-nums"
                              onChange={(e) =>
                                setSlotConfirm((prev) => (prev ? { ...prev, count: e.target.value } : prev))
                              }
                            />
                            <p id={`${countId}-hint`} className="text-xs text-muted-foreground tabular-nums">
                              {validCount
                                ? `New limit: ${req.class_allowance + parsedCount} of ${MAX_CLASS_SLOTS} class slots.`
                                : `Enter a whole number from 1 to ${maxPartial}.`}
                            </p>
                          </div>
                        ) : null}
                        <div className="grid gap-1.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <Label htmlFor={noteId}>Note (optional, visible to the requester)</Label>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {active.note.length}/{MAX_NOTE_LENGTH}
                            </span>
                          </div>
                          <Textarea
                            id={noteId}
                            ref={slotNoteRef}
                            rows={2}
                            maxLength={MAX_NOTE_LENGTH}
                            value={active.note}
                            onChange={(e) =>
                              setSlotConfirm((prev) => (prev ? { ...prev, note: e.target.value } : prev))
                            }
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant={active.mode === "decline" ? "destructive" : "default"}
                            disabled={!canAct || !validCount || !validNote}
                            onClick={() => submitSlotDecision(req, active)}
                          >
                            {slotDecision.isPending
                              ? "Recording…"
                              : active.mode === "decline"
                                ? "Yes, decline"
                                : "Yes, approve"}
                          </Button>
                          <Button size="sm" variant="ghost" disabled={slotDecision.isPending} onClick={cancelSlotConfirm}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {canApproveFull ? (
                          <Button
                            data-trigger-key={`slot:${req.id}:full`}
                            aria-describedby={`slot-who-${req.id}`}
                            size="sm"
                            disabled={!canAct}
                            onClick={() => openSlotConfirm(req, "full")}
                          >
                            Approve full
                          </Button>
                        ) : null}
                        {canApproveFewer ? (
                          <Button
                            data-trigger-key={`slot:${req.id}:partial`}
                            aria-describedby={`slot-who-${req.id}`}
                            size="sm"
                            variant="secondary"
                            disabled={!canAct}
                            onClick={() => openSlotConfirm(req, "partial")}
                          >
                            Approve fewer
                          </Button>
                        ) : null}
                        <Button
                          data-trigger-key={`slot:${req.id}:decline`}
                          aria-describedby={`slot-who-${req.id}`}
                          size="sm"
                          variant="outline"
                          disabled={!canAct}
                          onClick={() => openSlotConfirm(req, "decline")}
                        >
                          Decline
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {o.capacity_summary.pending > o.capacity_requests.length ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              Showing the oldest {o.capacity_requests.length} of {o.capacity_summary.pending} pending requests. Decide these to see more.
            </p>
          ) : null}
          {o.capacity_decisions && o.capacity_decisions.length > 0 ? (
            <details className="text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">
                Recent slot decisions
              </summary>
              <ul className="mt-1 grid gap-1.5 pb-1">
                {o.capacity_decisions.map((d) => {
                  const who = d.name
                    ? `${d.name}${d.email ? ` (${d.email})` : ""}`
                    : (d.email ?? "Former manager");
                  return (
                    <li key={d.id} className="[overflow-wrap:anywhere]">
                      <span>
                        {formatSlotDecision(d)}: {who}, <span className="tabular-nums">{fmt(d.reviewed_at)}</span>
                      </span>
                      {d.decision_note ? (
                        <span className="block text-xs text-muted-foreground">Note: {d.decision_note}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </details>
          ) : null}
        </Panel>
      ) : null}

      <Panel title={`Pending applications (${o.pending_count})`} description="Oldest first. Decisions are final and cannot be undone here.">
        {noticeFor("applications")}
        {o.pending_applications.length === 0 ? (
          <p className="text-sm text-muted-foreground">No applications are waiting.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {o.pending_applications.map((app) => {
              const pendingChoice = appConfirm?.id === app.id ? appConfirm.decision : null;
              return (
                <li key={app.id} className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                  <div className="grid gap-0.5">
                    <p id={`app-who-${app.id}`} className="font-medium">{app.applicant_name}</p>
                    <p className="select-all text-muted-foreground">{app.applicant_email}</p>
                    {app.referral_source ? <p className="text-muted-foreground">Heard via: {app.referral_source}</p> : null}
                    {app.previously_disabled ? (
                      <p className="font-medium text-destructive">
                        Manager access for this account is suspended. Approving is blocked until you restore the account first (see the operations runbook).
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Submitted <time dateTime={app.submitted_at}>{fmt(app.submitted_at)}</time>
                    </p>
                  </div>
                  {pendingChoice ? (
                    <div
                      ref={appConfirmBoxRef}
                      tabIndex={-1}
                      role="group"
                      aria-labelledby={`app-question-${app.id}`}
                      className="flex flex-wrap items-center gap-2 rounded-[var(--radius-inner)] bg-muted/45 p-3 outline-none"
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.preventDefault();
                          cancelAppConfirm();
                        }
                      }}
                    >
                      <span id={`app-question-${app.id}`} className="text-sm font-medium">
                        {pendingChoice === "approved" ? `Approve ${app.applicant_name}?` : `Decline ${app.applicant_name}?`}
                      </span>
                      <Button
                        size="sm"
                        variant={pendingChoice === "approved" ? "default" : "destructive"}
                        disabled={!canAct}
                        onClick={() => submitAppDecision(app.id, pendingChoice, app.applicant_name)}
                      >
                        {appDecision.isPending ? "Recording…" : pendingChoice === "approved" ? "Yes, approve" : "Yes, decline"}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={appDecision.isPending} onClick={cancelAppConfirm}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        data-trigger-key={`app:${app.id}:approved`}
                        aria-describedby={`app-who-${app.id}`}
                        size="sm"
                        disabled={!canAct || Boolean(app.previously_disabled)}
                        onClick={() => openAppConfirm(app.id, "approved")}
                      >
                        Approve
                      </Button>
                      <Button
                        data-trigger-key={`app:${app.id}:denied`}
                        aria-describedby={`app-who-${app.id}`}
                        size="sm"
                        variant="outline"
                        disabled={!canAct}
                        onClick={() => openAppConfirm(app.id, "denied")}
                      >
                        Decline
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {o.pending_count > o.pending_applications.length ? (
          <p className="text-xs text-muted-foreground tabular-nums">
            Showing the oldest {o.pending_applications.length}. Decide these to see more.
          </p>
        ) : null}
        {o.recent_decisions.length > 0 ? (
          <details className="text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">Recent decisions</summary>
            <ul className="mt-1 grid gap-1 pb-1">
              {o.recent_decisions.map((d) => (
                <li key={d.id} className="[overflow-wrap:anywhere]">
                  {d.status === "approved" ? "Approved" : "Declined"}: {d.applicant_name} ({d.applicant_email}),{" "}
                  <span className="tabular-nums">{fmt(d.reviewed_at)}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </Panel>

      {hasSlotControls && o.capacity_summary && o.managers ? (
        <Panel
          title="Managers"
          description="Change class slot limits (1 to 10). Lowering a limit keeps existing classes and only blocks new ones. Suspending or restoring access stays SQL-only (see the operations runbook)."
        >
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <Stat label="Active managers" value={o.capacity_summary.active_managers} />
            <Stat label="Active classes" value={o.capacity_summary.active_classes} />
            <Stat label="Suspended" value={o.capacity_summary.suspended} />
            <Stat label="Pending requests" value={o.capacity_summary.pending} />
          </dl>
          {noticeFor("managers")}
          {o.managers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No managers yet.</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {o.managers.map((mgr) => {
                const who = mgr.name || mgr.email;
                const editing = managerEdit?.userId === mgr.user_id ? managerEdit : null;
                const parsedLimit = editing ? parsePositiveInt(editing.limit) : NaN;
                const limitInRange = Number.isInteger(parsedLimit) && parsedLimit >= 1 && parsedLimit <= MAX_CLASS_SLOTS;
                const validLimit = limitInRange && parsedLimit !== mgr.class_allowance;
                const validReason = Boolean(editing && editing.note.trim().length > 0 && editing.note.length <= MAX_NOTE_LENGTH);
                const limitId = `manager-limit-${mgr.user_id}`;
                const reasonId = `manager-reason-${mgr.user_id}`;

                return (
                  <li key={mgr.user_id} className="grid gap-2.5 py-3.5 text-sm first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="grid min-w-0 gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p id={`manager-who-${mgr.user_id}`} className="font-medium">{who}</p>
                          <Badge variant={mgr.enabled ? "secondary" : "destructive"}>
                            {mgr.enabled ? "Active" : "Suspended"}
                          </Badge>
                        </div>
                        {mgr.name ? <p className="select-all text-muted-foreground">{mgr.email}</p> : null}
                        <p className="text-muted-foreground tabular-nums">
                          {mgr.active_classes} of {mgr.class_allowance} active classes
                        </p>
                      </div>
                      {!editing ? (
                        <Button
                          data-trigger-key={`manager:${mgr.user_id}`}
                          aria-describedby={`manager-who-${mgr.user_id}`}
                          size="sm"
                          variant="outline"
                          disabled={!canAct}
                          onClick={() => openManagerEdit(mgr)}
                        >
                          Change limit
                        </Button>
                      ) : null}
                    </div>

                    {editing ? (
                      <div
                        role="group"
                        aria-labelledby={`manager-who-${mgr.user_id}`}
                        className="grid gap-3 rounded-[var(--radius-inner)] bg-muted/45 p-3"
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            cancelManagerEdit();
                          }
                        }}
                      >
                        <div className="grid gap-1.5">
                          <Label htmlFor={limitId}>New class slot limit (1 to {MAX_CLASS_SLOTS})</Label>
                          <Input
                            id={limitId}
                            ref={managerLimitRef}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={MAX_CLASS_SLOTS}
                            step={1}
                            value={editing.limit}
                            aria-invalid={!limitInRange}
                            aria-describedby={`${limitId}-hint`}
                            className="max-w-36 tabular-nums"
                            onChange={(e) =>
                              setManagerEdit((prev) => (prev ? { ...prev, limit: e.target.value } : prev))
                            }
                          />
                          <p id={`${limitId}-hint`} className="text-xs text-muted-foreground">
                            {limitInRange
                              ? `The current limit is ${mgr.class_allowance}. Lowering keeps existing classes and only blocks new ones.`
                              : `Enter a whole number from 1 to ${MAX_CLASS_SLOTS}.`}
                          </p>
                        </div>
                        <div className="grid gap-1.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <Label htmlFor={reasonId}>Reason (required)</Label>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {editing.note.length}/{MAX_NOTE_LENGTH}
                            </span>
                          </div>
                          <Textarea
                            id={reasonId}
                            rows={2}
                            maxLength={MAX_NOTE_LENGTH}
                            value={editing.note}
                            onChange={(e) =>
                              setManagerEdit((prev) => (prev ? { ...prev, note: e.target.value } : prev))
                            }
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            disabled={!canAct || !validLimit || !validReason}
                            onClick={() => submitManagerLimit(mgr, editing)}
                          >
                            {limitAdjust.isPending ? "Saving…" : "Save limit"}
                          </Button>
                          <Button size="sm" variant="ghost" disabled={limitAdjust.isPending} onClick={cancelManagerEdit}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {totalManagers > o.managers.length ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              Showing the first {o.managers.length} of {totalManagers} managers (sorted by email).
            </p>
          ) : null}
        </Panel>
      ) : null}

      <Panel
        title={`Email jobs needing attention (${issues})`}
        description={`${o.email_counts.pending} queued or sending. Failed and needs-review jobs are not retried automatically.`}
      >
        {o.email_issues.length === 0 ? (
          <p className="text-sm text-muted-foreground">No failed emails.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {o.email_issues.map((e) => (
              <li key={e.id} className="grid gap-0.5 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                <p className="font-medium">
                  {e.kind} email: {e.state === "needs_review" ? "needs review" : "failed"} after {e.attempts}{" "}
                  {e.attempts === 1 ? "attempt" : "attempts"}
                </p>
                {e.recipient_context ? <p className="text-muted-foreground">About: {e.recipient_context}</p> : null}
                {e.last_outcome ? <p className="text-xs text-muted-foreground">{e.last_outcome}</p> : null}
                <p className="text-xs text-muted-foreground tabular-nums">{fmt(e.updated_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Signed-in feedback" description="Latest 30 from the in-app feedback form.">
        {o.beta_feedback.length === 0 ? (
          <p className="text-sm text-muted-foreground">No feedback yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {o.beta_feedback.map((f) => (
              <li key={f.id} className="grid gap-1 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                <p className="text-xs text-muted-foreground tabular-nums">
                  {f.category} · {stars(f.rating)} · {f.sender_email} · {fmt(f.created_at)}
                </p>
                <p className="whitespace-pre-line">{f.message}</p>
                {f.context_note ? <p className="text-xs text-muted-foreground">Context: {f.context_note}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Demo feedback" description="Latest 30 anonymous ratings and comments from /demo.">
        {o.demo_feedback.length === 0 ? (
          <p className="text-sm text-muted-foreground">No demo feedback yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle text-sm">
            {o.demo_feedback.map((f) => (
              <li key={f.id} className="grid gap-1 py-3 first:pt-0 last:pb-0 [overflow-wrap:anywhere]">
                <p className="text-xs text-muted-foreground tabular-nums">
                  {stars(f.rating)} · {fmt(f.created_at)}
                </p>
                {f.comment ? <p className="whitespace-pre-line">{f.comment}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </section>
  );
}

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-3">{children}</CardContent>
    </Card>
  );
}

function Flag({ label, on, onText, offText }: { label: string; on: boolean; onText: string; offText: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] border border-border-subtle px-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{on ? onText : offText}</dd>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="grid gap-0.5 rounded-[var(--radius-inner)] border border-border-subtle px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
