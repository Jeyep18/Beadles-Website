import { describe, expect, it } from "vitest";
import type { ClassRecord, LaunchStatus, WorkspaceData } from "@/features/classes/gateway";
import {
  DEFAULT_CLASS_ALLOWANCE,
  RESPONSIBILITY_VERSION,
} from "@/features/classes/model";
import {
  countUsedClassSlots,
  formatClassSlotUsage,
  resolveCreateClassState,
} from "@/features/classes/access/create-class-state";

const USER_ID = "user-1";
const OTHER_ID = "user-2";

function makeClass(overrides: Partial<ClassRecord> = {}): ClassRecord {
  return {
    id: crypto.randomUUID(),
    main_beadle_id: USER_ID,
    title: "Automata 1",
    code: "CSMC313",
    section: "A",
    term: "First semester 2026–2027",
    timezone: "Asia/Manila",
    archived_at: null,
    revision: 1,
    roster_revision: 1,
    ...overrides,
  };
}

function makeWorkspace(overrides: Partial<WorkspaceData> = {}): WorkspaceData {
  return {
    canCreate: false,
    managerAccessOpen: true,
    managerAccess: {
      status: "none",
      classAllowance: DEFAULT_CLASS_ALLOWANCE,
      activatedAt: null,
      responsibilityVersion: null,
    },
    classes: [],
    enrollments: [],
    requests: [],
    invites: [],
    ...overrides,
  };
}

const ALL_OPEN: LaunchStatus = {
  applicationsOpen: false,
  appHold: false,
  activationOpen: true,
  classCreationOpen: true,
  capacityRequestsOpen: false,
};

describe("countUsedClassSlots", () => {
  it("counts only unarchived classes where the user is main beadle", () => {
    const classes = [
      makeClass({ main_beadle_id: USER_ID, archived_at: null }),
      makeClass({ main_beadle_id: USER_ID, archived_at: "2026-12-01T00:00:00Z" }),
      makeClass({ main_beadle_id: OTHER_ID, archived_at: null }),
      makeClass({ main_beadle_id: USER_ID, archived_at: null }),
    ];
    expect(countUsedClassSlots(USER_ID, classes)).toBe(2);
  });
});

describe("formatClassSlotUsage", () => {
  it("formats slot usage in plain text", () => {
    expect(formatClassSlotUsage(1, 2)).toBe("1 of 2 class slots used");
    expect(formatClassSlotUsage(2, 2)).toBe("2 of 2 class slots used");
    expect(formatClassSlotUsage(0, 2)).toBe("0 of 2 class slots used");
    expect(formatClassSlotUsage(1, 1)).toBe("1 of 1 class slot used");
  });
});

describe("resolveCreateClassState", () => {
  it("returns access-paused when managerAccessOpen is false, taking precedence over other states", () => {
    const suspendedPaused = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        managerAccessOpen: false,
        managerAccess: {
          status: "suspended",
          classAllowance: 2,
          activatedAt: "2026-12-01T00:00:00Z",
          responsibilityVersion: RESPONSIBILITY_VERSION,
        },
      }),
      ALL_OPEN,
    );
    expect(suspendedPaused.state).toBe("access-paused");
    expect(suspendedPaused.canStartCreate).toBe(false);
    expect(suspendedPaused.isActiveManager).toBe(false);

    const activePaused = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: false,
        managerAccessOpen: false,
        managerAccess: {
          status: "active",
          classAllowance: 2,
          activatedAt: "2026-12-01T00:00:00Z",
          responsibilityVersion: RESPONSIBILITY_VERSION,
        },
      }),
      ALL_OPEN,
    );
    expect(activePaused.state).toBe("access-paused");
    expect(activePaused.isActiveManager).toBe(false);
  });

  it("returns suspended when manager status is suspended", () => {
    const result = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        managerAccess: {
          status: "suspended",
          classAllowance: 2,
          activatedAt: "2026-12-01T00:00:00Z",
          responsibilityVersion: RESPONSIBILITY_VERSION,
        },
      }),
      ALL_OPEN,
    );
    expect(result.state).toBe("suspended");
    expect(result.canStartCreate).toBe(false);
    expect(result.isActiveManager).toBe(false);
  });

  it("returns apply-instead when status is none and activation is closed or missing", () => {
    const closed = resolveCreateClassState(
      USER_ID,
      makeWorkspace(),
      { applicationsOpen: true, appHold: false, activationOpen: false, classCreationOpen: true },
    );
    expect(closed.state).toBe("apply-instead");
    expect(closed.canStartCreate).toBe(false);

    const missing = resolveCreateClassState(
      USER_ID,
      makeWorkspace(),
      { applicationsOpen: true, appHold: false },
    );
    expect(missing.state).toBe("apply-instead");

    const undefinedLaunch = resolveCreateClassState(USER_ID, makeWorkspace(), undefined);
    expect(undefinedLaunch.state).toBe("apply-instead");
  });

  it("returns needs-acknowledgment when status is none and both activation and creation are open", () => {
    const result = resolveCreateClassState(USER_ID, makeWorkspace(), ALL_OPEN);
    expect(result.state).toBe("needs-acknowledgment");
    expect(result.canStartCreate).toBe(true);
    expect(result.isActiveManager).toBe(false);
  });

  it("returns creation-paused for never-activated users when activation is open but creation is closed", () => {
    const result = resolveCreateClassState(
      USER_ID,
      makeWorkspace(),
      { applicationsOpen: false, appHold: false, activationOpen: true, classCreationOpen: false },
    );
    expect(result.state).toBe("creation-paused");
    expect(result.canStartCreate).toBe(false);
  });

  it("returns creation-paused for active users when creation is closed, taking precedence over acknowledgment and limit", () => {
    const unacknowledged = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: true,
        managerAccess: {
          status: "active",
          classAllowance: 2,
          activatedAt: null,
          responsibilityVersion: null,
        },
      }),
      { applicationsOpen: false, appHold: false, activationOpen: true, classCreationOpen: false },
    );
    expect(unacknowledged.state).toBe("creation-paused");
    expect(unacknowledged.canStartCreate).toBe(false);
    expect(unacknowledged.isActiveManager).toBe(true);

    const missingCreationSwitch = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: true,
        managerAccess: {
          status: "active",
          classAllowance: 2,
          activatedAt: "2026-12-01T00:00:00Z",
          responsibilityVersion: RESPONSIBILITY_VERSION,
        },
      }),
      { applicationsOpen: false, appHold: false },
    );
    expect(missingCreationSwitch.state).toBe("creation-paused");
  });

  it("returns needs-acknowledgment for active users missing or outdated responsibilityVersion even while activation is closed", () => {
    const nullVersion = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: true,
        managerAccess: {
          status: "active",
          classAllowance: 2,
          activatedAt: null,
          responsibilityVersion: null,
        },
      }),
      { applicationsOpen: false, appHold: false, activationOpen: false, classCreationOpen: true },
    );
    expect(nullVersion.state).toBe("needs-acknowledgment");
    expect(nullVersion.canStartCreate).toBe(true);
    expect(nullVersion.isActiveManager).toBe(true);

    const oldVersion = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: true,
        managerAccess: {
          status: "active",
          classAllowance: 2,
          activatedAt: "2026-11-01T00:00:00Z",
          responsibilityVersion: "2026-01-01",
        },
      }),
      { applicationsOpen: false, appHold: false, activationOpen: false, classCreationOpen: true },
    );
    expect(oldVersion.state).toBe("needs-acknowledgment");
    expect(oldVersion.canStartCreate).toBe(true);
  });

  it("returns at-limit when active user has used >= classAllowance unarchived managed classes", () => {
    const atLimit = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: true,
        managerAccess: {
          status: "active",
          classAllowance: 2,
          activatedAt: "2026-12-01T00:00:00Z",
          responsibilityVersion: RESPONSIBILITY_VERSION,
        },
        classes: [makeClass(), makeClass()],
      }),
      ALL_OPEN,
    );
    expect(atLimit.state).toBe("at-limit");
    expect(atLimit.usedSlots).toBe(2);
    expect(atLimit.classAllowance).toBe(2);
    expect(atLimit.canStartCreate).toBe(false);
    expect(atLimit.isActiveManager).toBe(true);

    // At-limit also holds when allowance was reduced below current active classes.
    const overLimit = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: true,
        managerAccess: {
          status: "active",
          classAllowance: 1,
          activatedAt: "2026-12-01T00:00:00Z",
          responsibilityVersion: RESPONSIBILITY_VERSION,
        },
        classes: [makeClass(), makeClass()],
      }),
      ALL_OPEN,
    );
    expect(overLimit.state).toBe("at-limit");
    expect(overLimit.usedSlots).toBe(2);
    expect(overLimit.classAllowance).toBe(1);

    // Archiving a class frees a slot immediately.
    const afterArchive = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: true,
        managerAccess: {
          status: "active",
          classAllowance: 2,
          activatedAt: "2026-12-01T00:00:00Z",
          responsibilityVersion: RESPONSIBILITY_VERSION,
        },
        classes: [
          makeClass(),
          makeClass({ archived_at: "2026-12-20T00:00:00Z" }),
          makeClass({ main_beadle_id: OTHER_ID }),
        ],
      }),
      ALL_OPEN,
    );
    expect(afterArchive.state).toBe("can-create");
    expect(afterArchive.usedSlots).toBe(1);
    expect(afterArchive.canStartCreate).toBe(true);
  });

  it("returns can-create for an active acknowledged manager below allowance when creation is open", () => {
    const result = resolveCreateClassState(
      USER_ID,
      makeWorkspace({
        canCreate: true,
        managerAccess: {
          status: "active",
          classAllowance: 2,
          activatedAt: "2026-12-01T00:00:00Z",
          responsibilityVersion: RESPONSIBILITY_VERSION,
        },
        classes: [makeClass()],
      }),
      { applicationsOpen: false, appHold: false, activationOpen: false, classCreationOpen: true },
    );
    expect(result.state).toBe("can-create");
    expect(result.usedSlots).toBe(1);
    expect(result.classAllowance).toBe(2);
    expect(result.canStartCreate).toBe(true);
    expect(result.isActiveManager).toBe(true);
  });

  it("falls back to canCreate when managerAccess is undefined (demo and older gateways)", () => {
    const legacyManager = resolveCreateClassState(
      USER_ID,
      { canCreate: true, classes: [makeClass()] },
      undefined,
    );
    expect(legacyManager.state).toBe("can-create");
    expect(legacyManager.canStartCreate).toBe(true);
    expect(legacyManager.isActiveManager).toBe(false);

    const legacyStudent = resolveCreateClassState(
      USER_ID,
      { canCreate: false, classes: [] },
      undefined,
    );
    expect(legacyStudent.state).toBe("apply-instead");
    expect(legacyStudent.canStartCreate).toBe(false);

    const legacyPaused = resolveCreateClassState(
      USER_ID,
      { canCreate: false, managerAccessOpen: false, classes: [] },
      undefined,
    );
    expect(legacyPaused.state).toBe("access-paused");
  });
});
