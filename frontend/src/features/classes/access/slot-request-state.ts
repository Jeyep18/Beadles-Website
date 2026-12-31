import type { CapacityRequest } from "../gateway";
import { MAX_CLASS_ALLOWANCE } from "../model";

export const MAX_REQUEST_STEP = 8;

export type ClassSlotRequestKind =
  | "unsupported"
  | "pending"
  | "at-max"
  | "below-limit"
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
}

function sortDecisionsNewestFirst(
  requests: readonly CapacityRequest[],
): CapacityRequest[] {
  return requests
    .filter((item) => item.status !== "pending")
    .map((item, index) => ({
      item,
      index,
      ts: Date.parse(item.reviewed_at ?? item.created_at),
    }))
    .sort((a, b) => {
      const aValid = !Number.isNaN(a.ts);
      const bValid = !Number.isNaN(b.ts);
      if (aValid && bValid && b.ts !== a.ts) return b.ts - a.ts;
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

export function resolveClassSlotRequestState({
  usedSlots,
  classAllowance,
  capacityRequests,
  capacityRequestsOpen,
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
  const decisions = sortDecisionsNewestFirst(capacityRequests);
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
