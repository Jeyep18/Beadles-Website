import type { CapacityRequest } from "../gateway";
import { MAX_CLASS_ALLOWANCE } from "../model";

export const MAX_REQUEST_STEP = 8;

export type CapacityRequestsAvailabilityStatus = "known" | "loading" | "error";

export type ClassSlotRequestKind =
  | "unsupported"
  | "pending"
  | "at-max"
  | "below-limit"
  | "status-loading"
  | "status-error"
  | "paused"
  | "eligible";

export interface ClassSlotRequestState {
  kind: ClassSlotRequestKind;
  pendingRequest: CapacityRequest | null;
  decisions: CapacityRequest[];
  maxAdditionalSlots: number;
}

export interface ClassSlotRequestStateInput {
  usedSlots: number;
  classAllowance: number;
  capacityRequests: readonly CapacityRequest[] | undefined;
  capacityRequestsOpen: boolean;
  capacityRequestsStatus?: CapacityRequestsAvailabilityStatus;
}

export function resolveClassSlotRequestState({
  usedSlots,
  classAllowance,
  capacityRequests,
  capacityRequestsOpen,
  capacityRequestsStatus = "known",
}: ClassSlotRequestStateInput): ClassSlotRequestState {
  if (capacityRequests === undefined) {
    return {
      kind: "unsupported",
      pendingRequest: null,
      decisions: [],
      maxAdditionalSlots: 0,
    };
  }

  const pendingRequest =
    capacityRequests.find((item) => item.status === "pending") ?? null;
  const decisions = capacityRequests
    .filter((item) => item.status !== "pending")
    .sort(
      (a, b) =>
        (Date.parse(b.reviewed_at ?? "") || 0) -
        (Date.parse(a.reviewed_at ?? "") || 0),
    );
  const maxAdditionalSlots = Math.max(
    0,
    Math.min(MAX_REQUEST_STEP, MAX_CLASS_ALLOWANCE - classAllowance),
  );
  const atLimit = usedSlots >= classAllowance;

  let kind: ClassSlotRequestKind;
  if (pendingRequest) {
    kind = "pending";
  } else if (classAllowance >= MAX_CLASS_ALLOWANCE) {
    kind = "at-max";
  } else if (!atLimit) {
    kind = "below-limit";
  } else if (capacityRequestsStatus === "loading") {
    kind = "status-loading";
  } else if (capacityRequestsStatus === "error") {
    kind = "status-error";
  } else if (!capacityRequestsOpen) {
    kind = "paused";
  } else {
    kind = "eligible";
  }

  return {
    kind,
    pendingRequest,
    decisions,
    maxAdditionalSlots,
  };
}

export function canRequestMoreClassSlots(
  input: ClassSlotRequestStateInput,
): boolean {
  return resolveClassSlotRequestState(input).kind === "eligible";
}
