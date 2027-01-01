import type { SupabaseClient } from "@supabase/supabase-js";

export type Decision = "approved" | "denied";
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

export class OperatorActionError extends Error {}
export class OperatorAccessError extends OperatorActionError {}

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

interface DecisionMessages {
  known: Map<string, string>;
  conflict: string;
  unconfirmed: string;
}

const DECISION_UNCONFIRMED =
  "The decision could not be confirmed. The list is refreshing; check the current state before trying again.";
const LIMIT_UNCONFIRMED =
  "The limit change could not be confirmed. The list is refreshing; check the current limit before trying again.";

async function recordDecision(
  client: SupabaseClient,
  name: string,
  params: Record<string, unknown>,
  messages: DecisionMessages,
): Promise<unknown> {
  try {
    const { data, status, error } = await client.rpc(name, params);
    if (!error) return data;
    const known = error.message ? messages.known.get(error.message) : undefined;
    throw new OperatorActionError(known ?? (status === 409 ? messages.conflict : messages.unconfirmed));
  } catch (err) {
    if (err instanceof OperatorActionError) throw err;
    throw new Error(messages.unconfirmed, { cause: err });
  }
}

function requireAnswer<Answer>(data: unknown, unconfirmed: string): Answer {
  if (!data) throw new Error(unconfirmed, { cause: new Error("The server returned no result.") });
  return data as Answer;
}

export async function loadOperatorOverview(client: SupabaseClient, signal: AbortSignal): Promise<OperatorOverview> {
  try {
    const { data, status, error } = await client.rpc("operator_overview", {}, { get: true }).abortSignal(signal);
    if (!error) return data as OperatorOverview;
    if (status === 401 || status === 403) {
      throw new OperatorAccessError("Only the operator account can open this page.");
    }
    throw new OperatorActionError("The operator overview could not be loaded. Try again.");
  } catch (err) {
    if (err instanceof OperatorActionError) throw err;
    throw new Error("The operator overview could not be loaded. Try again.", { cause: err });
  }
}

export interface ApplicationDecision {
  id: string;
  decision: Decision;
}

export async function decideApplication(client: SupabaseClient, { id, decision }: ApplicationDecision): Promise<void> {
  await recordDecision(
    client,
    "decide_beta_application",
    { p_application_id: id, p_decision: decision },
    {
      known: APPLICATION_ERRORS,
      conflict: "That application was already reviewed. The list is refreshing.",
      unconfirmed: DECISION_UNCONFIRMED,
    },
  );
}

export interface SlotReview {
  requestId: string;
  grantedSlots: number;
  note: string | null;
}

export async function reviewSlotRequest(client: SupabaseClient, { requestId, grantedSlots, note }: SlotReview) {
  const data = await recordDecision(
    client,
    "review_class_capacity",
    { p_request_id: requestId, p_granted_slots: grantedSlots, p_note: note },
    {
      known: SLOT_REVIEW_ERRORS,
      conflict: "That class slot request changed before your decision was saved. The list is refreshing.",
      unconfirmed: DECISION_UNCONFIRMED,
    },
  );
  return requireAnswer<{ granted_slots: number; allowance_after: number }>(data, DECISION_UNCONFIRMED);
}

export interface LimitChange {
  targetUserId: string;
  classAllowance: number;
  expectedAllowance: number;
  note: string;
}

export async function adjustClassLimit(
  client: SupabaseClient,
  { targetUserId, classAllowance, expectedAllowance, note }: LimitChange,
) {
  const data = await recordDecision(
    client,
    "adjust_class_capacity",
    {
      p_user_id: targetUserId,
      p_class_allowance: classAllowance,
      p_expected_allowance: expectedAllowance,
      p_note: note,
    },
    {
      known: LIMIT_ADJUST_ERRORS,
      conflict: "That manager's class slot limit changed before your update. The list is refreshing.",
      unconfirmed: LIMIT_UNCONFIRMED,
    },
  );
  return requireAnswer<{ allowance_after: number }>(data, LIMIT_UNCONFIRMED);
}
