import type { ClassRecord, LaunchStatus, WorkspaceData } from "../gateway";
import { DEFAULT_CLASS_ALLOWANCE, RESPONSIBILITY_VERSION } from "../model";

export type CreateClassState =
  | "can-create"
  | "needs-acknowledgment"
  | "at-limit"
  | "suspended"
  | "creation-paused"
  | "access-paused"
  | "apply-instead";

export interface ClassAccessSummary {
  state: CreateClassState;
  /** Unarchived classes where the user is main beadle. */
  usedSlots: number;
  /** Active managed class allowance for this account. */
  classAllowance: number;
  /** True when Create a class should be offered (ready or needs one-time acknowledgment). */
  canStartCreate: boolean;
  /** True when this account has active manager access and should see class slot usage. */
  isActiveManager: boolean;
  activationOpen: boolean;
  classCreationOpen: boolean;
  capacityRequestsOpen: boolean;
}

export function countUsedClassSlots(
  userId: string,
  classes: readonly Pick<ClassRecord, "main_beadle_id" | "archived_at">[],
): number {
  let used = 0;
  for (const row of classes) {
    if (row.main_beadle_id === userId && !row.archived_at) used += 1;
  }
  return used;
}

export function formatClassSlotUsage(
  usedSlots: number,
  classAllowance: number,
): string {
  const unit = classAllowance === 1 ? "class slot" : "class slots";
  return `${usedSlots} of ${classAllowance} ${unit} used`;
}

/**
 * Resolves the caller's create-class state from workspace data and server launch switches.
 * Missing switches count as closed. Gateways without managerAccess fall back to canCreate.
 */
export function resolveCreateClassState(
  userId: string,
  data: Pick<
    WorkspaceData,
    "canCreate" | "managerAccess" | "managerAccessOpen" | "classes"
  >,
  launchStatus?: LaunchStatus,
): ClassAccessSummary {
  const usedSlots = countUsedClassSlots(userId, data.classes);
  const activationOpen = launchStatus?.activationOpen === true;
  const classCreationOpen = launchStatus?.classCreationOpen === true;
  const capacityRequestsOpen = launchStatus?.capacityRequestsOpen === true;

  if (!data.managerAccess) {
    const state: CreateClassState =
      data.managerAccessOpen === false
        ? "access-paused"
        : data.canCreate
          ? "can-create"
          : "apply-instead";
    return {
      state,
      usedSlots,
      classAllowance: DEFAULT_CLASS_ALLOWANCE,
      canStartCreate: state === "can-create",
      isActiveManager: false,
      activationOpen,
      classCreationOpen,
      capacityRequestsOpen,
    };
  }

  const { status, classAllowance, responsibilityVersion } = data.managerAccess;
  const isActiveManager =
    status === "active" && data.managerAccessOpen !== false;

  let state: CreateClassState;
  if (data.managerAccessOpen === false) {
    state = "access-paused";
  } else if (status === "suspended") {
    state = "suspended";
  } else if (status === "none") {
    if (!activationOpen) {
      state = "apply-instead";
    } else if (!classCreationOpen) {
      state = "creation-paused";
    } else {
      state = "needs-acknowledgment";
    }
  } else if (!classCreationOpen) {
    state = "creation-paused";
  } else if (usedSlots >= classAllowance) {
    state = "at-limit";
  } else if (responsibilityVersion !== RESPONSIBILITY_VERSION) {
    state = "needs-acknowledgment";
  } else {
    state = "can-create";
  }

  return {
    state,
    usedSlots,
    classAllowance,
    canStartCreate:
      state === "can-create" || state === "needs-acknowledgment",
    isActiveManager,
    activationOpen,
    classCreationOpen,
    capacityRequestsOpen,
  };
}
