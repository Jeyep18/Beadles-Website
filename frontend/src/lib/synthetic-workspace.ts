// In-memory synthetic workspace shared by the local dev preview and the public /demo.
// Every call starts from a deep copy of the seed, so state lives only in this closure.

import type { User } from "@supabase/supabase-js";
import type { AuthGateway } from "@/features/auth/gateway";
import {
  ClassCommandError,
  type BeadleApplication,
  type BeadleContact,
  type CapacityRequest,
  type ClassesGateway,
  type ClassRecord,
  type ClassSummary,
  type CommandAction,
  type CommandResult as ClassCommandResult,
  type Enrollment,
  type Invite,
  type JoinRequest,
  type LaunchStatus,
  type SchedulePattern,
  type WorkspaceData,
} from "@/features/classes/gateway";
import {
  DEFAULT_CLASS_ALLOWANCE,
  MAX_CLASS_ALLOWANCE,
  PRIVACY_NOTICE_VERSION,
  RESPONSIBILITY_VERSION,
  formatSchoolYear,
  minutesOf,
  patternForDate,
  semesterLabels,
  type Modality,
  type PatternInput,
  type Semester,
} from "@/features/classes/model";
import {
  AttendanceError,
  type AttendanceGateway,
  type CommandResult as AttendanceCommandResult,
} from "@/features/attendance/gateway";
import type {
  AttendanceRecord,
  AttendanceData,
  Correction,
  Draft,
  Mark,
  Marks,
  Meeting,
} from "@/features/attendance/model";

export interface SyntheticSeed {
  classes: ClassRecord[];
  patterns: SchedulePattern[];
  enrollments: Enrollment[];
  requests: JoinRequest[];
  invites: Invite[];
  contacts: BeadleContact[];
  sessions: Meeting[];
  drafts: Draft[];
  records: AttendanceRecord[];
  corrections: Correction[];
}

export interface SyntheticOptions {
  activeUserId: string;
  activeEmail: string;
  managerAccessOpen: boolean;
  hasActiveManagerAccess: boolean;
  managerAccess?: WorkspaceData["managerAccess"];
  capacityRequests?: CapacityRequest[];
  launchStatus?: LaunchStatus;
  application: BeadleApplication | null;
  consentVersion: string | null;
  failureMode?: "offline" | "unavailable" | "uncertain-publish" | null;
  /** Class the join form requests; omit to leave join requests unassigned. */
  joinClassId?: string;
  /** Restricts class commands, e.g. for the public demo. Omit to allow all. */
  allowedClassActions?: readonly CommandAction[];
  onSignOut: () => Promise<void>;
}

export function createSyntheticWorkspace(
  seed: SyntheticSeed,
  options: SyntheticOptions,
): {
  auth: AuthGateway;
  classes: ClassesGateway;
  attendance: AttendanceGateway;
} {
  const {
    classes,
    patterns,
    enrollments,
    requests,
    invites,
    sessions,
    drafts,
    records,
    corrections,
  } = structuredClone(seed);
  let { contacts } = structuredClone(seed);
  let { application, consentVersion, managerAccess } = structuredClone({
    application: options.application,
    consentVersion: options.consentVersion,
    managerAccess: options.managerAccess,
  });
  const capacityRequests =
    options.capacityRequests !== undefined
      ? structuredClone(options.capacityRequests)
      : undefined;
  const {
    activeUserId,
    activeEmail,
    managerAccessOpen,
  } = options;
  let activeManagerAccess = options.hasActiveManagerAccess;
  const launchSwitches = options.launchStatus
    ? { ...options.launchStatus }
    : undefined;
  const failureMode = options.failureMode ?? null;

  const applicationReceipts = new Map<string, ClassCommandResult>();
  const activationReceipts = new Map<string, ClassCommandResult>();
  const capacityReceipts = new Map<string, ClassCommandResult>();
  const unconfirmedPublishIds = new Set<string>();
  const confirmedPublishReceipts = new Map<string, AttendanceCommandResult>();

  const snapshots = records.map((rec) => ({
    session_id: rec.session_id,
    enrollment_id: rec.enrollment_id,
    roster_name:
      enrollments.find((e) => e.id === rec.enrollment_id)?.roster_name ?? "",
  }));

  function canManageClass(cls: ClassRecord | undefined): boolean {
    return Boolean(cls && cls.main_beadle_id === activeUserId && activeManagerAccess);
  }

  function visibleClasses(): ClassRecord[] {
    return classes.filter((cls) => {
      if (cls.main_beadle_id === activeUserId) {
        return activeManagerAccess;
      }
      return enrollments.some(
        (e) => e.class_id === cls.id && e.linked_user_id === activeUserId,
      );
    });
  }

  function buildSummaries(list: ClassRecord[]): ClassSummary[] {
    return list.map((cls) => {
      if (canManageClass(cls)) {
        return {
          class_id: cls.id,
          role: "manager",
          student_count: enrollments.filter(
            (e) => e.class_id === cls.id && !e.removed_at,
          ).length,
          pending_requests: requests.filter(
            (r) => r.class_id === cls.id && r.state === "pending",
          ).length,
          present: null,
          absent: null,
          late: null,
        };
      }
      const own = enrollments.find(
        (e) => e.class_id === cls.id && e.linked_user_id === activeUserId,
      );
      const ownRecs = own
        ? records.filter((r) => r.enrollment_id === own.id)
        : [];
      return {
        class_id: cls.id,
        role: "student",
        student_count: null,
        pending_requests: null,
        present: ownRecs.filter((r) => r.mark === "P").length,
        absent: ownRecs.filter((r) => r.mark === "A").length,
        late: ownRecs.filter((r) => r.mark === "L").length,
      };
    });
  }

  const auth: AuthGateway = {
    onChange: () => () => {},
    getUser: async () =>
      ({
        id: activeUserId,
        email: activeEmail,
        app_metadata: { provider: "google" },
      }) as User,
    eligibleProfile: async () => true,
    beginSignIn: async () => {},
    exchangeCode: async () => {},
    signOut: options.onSignOut,
  };

  const classesGateway: ClassesGateway = {
    async applicationsOpen() {
      return launchSwitches ? launchSwitches.applicationsOpen : true;
    },
    ...(launchSwitches
      ? {
          async launchStatus(): Promise<LaunchStatus> {
            return { ...launchSwitches };
          },
        }
      : {}),
    async load(): Promise<WorkspaceData> {
      const list = visibleClasses();
      const ids = new Set(list.map((c) => c.id));
      return {
        canCreate: activeManagerAccess,
        ...(managerAccess ? { managerAccess: { ...managerAccess } } : {}),
        ...(capacityRequests !== undefined
          ? { capacityRequests: capacityRequests.map((r) => ({ ...r })) }
          : {}),
        managerAccessOpen,
        application: application ? { ...application } : null,
        classes: list.map((c) => ({ ...c })),
        enrollments: enrollments
          .filter((e) => {
            if (!ids.has(e.class_id)) return false;
            const cls = list.find((c) => c.id === e.class_id);
            if (canManageClass(cls)) return true;
            return e.linked_user_id === activeUserId;
          })
          .map((e) => ({ ...e })),
        requests: requests
          .filter(
            (r) =>
              r.user_id === activeUserId ||
              list.some((c) => c.id === r.class_id && canManageClass(c)),
          )
          .map((r) => ({ ...r })),
        invites: invites
          .filter((i) => list.some((c) => c.id === i.class_id && canManageClass(c)))
          .map((i) => ({ ...i })),
        patterns: patterns
          .filter((p) => ids.has(p.class_id))
          .map((p) => ({ ...p, weekdays: [...p.weekdays] })),
        summaries: buildSummaries(list),
        contacts: activeManagerAccess ? contacts.map((c) => ({ ...c })) : [],
        consentVersion,
      };
    },
    async command(action, input, operationId) {
      if (options.allowedClassActions && !options.allowedClassActions.includes(action)) {
        throw new ClassCommandError("This action is not available in the demo.");
      }
      if (action === "request_class_capacity") {
        const existingReceipt = capacityReceipts.get(operationId);
        if (existingReceipt) return { ...existingReceipt };
        if (!managerAccessOpen) {
          throw new ClassCommandError(
            "Beadle manager access is currently paused. Check back later.",
          );
        }
        if (managerAccess?.status === "suspended") {
          throw new ClassCommandError(
            "Your manager access is suspended. Contact the operator.",
          );
        }
        if (!activeManagerAccess) {
          throw new ClassCommandError(
            "Main-beadle permission is required. University login alone does not grant management access.",
          );
        }
        if (launchSwitches && launchSwitches.capacityRequestsOpen !== true) {
          throw new ClassCommandError(
            "Requests for more class slots are paused. Try again later.",
          );
        }
        if (input.notice_version !== PRIVACY_NOTICE_VERSION) {
          throw new ClassCommandError(
            "Please review the latest privacy notice before continuing.",
          );
        }
        const allowance =
          managerAccess?.classAllowance ?? DEFAULT_CLASS_ALLOWANCE;
        const requestedSlots = Number(input.requested_slots);
        if (
          !Number.isInteger(requestedSlots) ||
          requestedSlots < 1 ||
          requestedSlots > 8
        ) {
          throw new ClassCommandError(
            "Request between 1 and 8 additional class slots.",
          );
        }
        if (allowance + requestedSlots > MAX_CLASS_ALLOWANCE) {
          throw new ClassCommandError(
            "A manager can have up to 10 class slots.",
          );
        }
        const usedSlots = classes.filter(
          (c) => c.main_beadle_id === activeUserId && !c.archived_at,
        ).length;
        if (usedSlots < allowance) {
          throw new ClassCommandError(
            "Use your remaining class slots before requesting more.",
          );
        }
        if (capacityRequests?.some((r) => r.status === "pending")) {
          throw new ClassCommandError(
            "You already have a pending request for more class slots.",
          );
        }
        const trimmedReason =
          typeof input.reason === "string" ? input.reason.trim() : "";
        const trimmedReasonLength = [...trimmedReason].length;
        if (trimmedReasonLength < 10 || trimmedReasonLength > 500) {
          throw new ClassCommandError(
            "Enter a reason between 10 and 500 characters.",
          );
        }
        const id = `cap-${crypto.randomUUID().slice(0, 8)}`;
        const row: CapacityRequest = {
          id,
          user_id: activeUserId,
          requested_slots: requestedSlots,
          reason: trimmedReason,
          status: "pending",
          granted_slots: null,
          allowance_before: allowance,
          allowance_after: null,
          decision_note: null,
          created_at: new Date().toISOString(),
          reviewed_at: null,
          notice_version: PRIVACY_NOTICE_VERSION,
        };
        if (capacityRequests) {
          capacityRequests.unshift(row);
        }
        const result: ClassCommandResult = { id, state: "pending" };
        capacityReceipts.set(operationId, result);
        return { ...result };
      }
      if (action === "activate_manager_access") {
        const existingReceipt = activationReceipts.get(operationId);
        if (existingReceipt) return { ...existingReceipt };
        if (!managerAccessOpen) {
          throw new ClassCommandError(
            "Beadle manager access is currently paused. Check back later.",
          );
        }
        if (managerAccess?.status === "suspended") {
          throw new ClassCommandError(
            "Your manager access is suspended. Contact the operator.",
          );
        }
        if (
          managerAccess?.status === "none" &&
          launchSwitches &&
          launchSwitches.activationOpen !== true
        ) {
          throw new ClassCommandError(
            "New manager access is paused. Please try again later.",
          );
        }
        if (input.notice_version !== PRIVACY_NOTICE_VERSION) {
          throw new ClassCommandError(
            "Please review the latest privacy notice before continuing.",
          );
        }
        if (input.responsibility_version !== RESPONSIBILITY_VERSION) {
          throw new ClassCommandError(
            "Review the latest manager responsibilities before continuing.",
          );
        }
        managerAccess = {
          status: "active",
          classAllowance:
            managerAccess?.classAllowance ?? DEFAULT_CLASS_ALLOWANCE,
          activatedAt: managerAccess?.activatedAt ?? new Date().toISOString(),
          responsibilityVersion: RESPONSIBILITY_VERSION,
        };
        activeManagerAccess = managerAccessOpen;
        consentVersion = PRIVACY_NOTICE_VERSION;
        const result: ClassCommandResult = { id: activeUserId, state: "active" };
        activationReceipts.set(operationId, result);
        return { ...result };
      }
      if (action === "submit_beadle_application") {
        const existingReceipt = applicationReceipts.get(operationId);
        if (existingReceipt) return { ...existingReceipt };

        if (activeManagerAccess) {
          throw new ClassCommandError(
            "This account already has approved beadle access.",
          );
        }
        const rawName =
          typeof input.applicant_name === "string"
            ? input.applicant_name.trim()
            : "";
        if (!rawName || rawName.length > 120) {
          throw new ClassCommandError(
            "Enter your name (up to 120 characters) before submitting.",
          );
        }
        const rawReferral =
          typeof input.referral_source === "string"
            ? input.referral_source.trim()
            : "";
        if (rawReferral.length > 200) {
          throw new ClassCommandError(
            "Keep how you heard about Beadles++ to 200 characters or fewer.",
          );
        }
        if (application) {
          throw new ClassCommandError(
            "You already have a beadle beta application on file. Review your status below.",
          );
        }
        const noticeVersion =
          typeof input.notice_version === "string" && input.notice_version.trim()
            ? input.notice_version.trim()
            : PRIVACY_NOTICE_VERSION;
        const id = `app-${crypto.randomUUID().slice(0, 8)}`;
        application = {
          id,
          user_id: activeUserId,
          applicant_email: activeEmail,
          applicant_name: rawName,
          referral_source: rawReferral ? rawReferral : null,
          status: "pending",
          notice_version: noticeVersion,
          submitted_at: new Date().toISOString(),
          reviewed_at: null,
        };
        consentVersion = noticeVersion;
        const result: ClassCommandResult = { id, state: "pending" };
        applicationReceipts.set(operationId, result);
        return { ...result };
      }
      if (
        (action === "create_class" || action === "set_contacts") &&
        !managerAccessOpen
      ) {
        throw new ClassCommandError(
          "Beadle manager access is currently paused. Check back later.",
        );
      }
      if (action === "create_class") {
        if (!activeManagerAccess) {
          throw new ClassCommandError(
            "Main-beadle permission is required. University login alone does not grant management access.",
          );
        }
        if (launchSwitches && launchSwitches.classCreationOpen !== true) {
          throw new ClassCommandError(
            "New classes are paused. You can still manage existing classes.",
          );
        }
        if (managerAccess) {
          const usedSlots = classes.filter(
            (c) => c.main_beadle_id === activeUserId && !c.archived_at,
          ).length;
          if (usedSlots >= managerAccess.classAllowance) {
            throw new ClassCommandError(
              "Class limit reached. Archive a finished class before creating another.",
            );
          }
        }
        const id = `cls-${crypto.randomUUID().slice(0, 8)}`;
        const sem = (input.semester as Semester) ?? "first";
        const sy = String(input.school_year ?? "2026-2027");
        classes.push({
          id,
          main_beadle_id: activeUserId,
          title: String(input.title),
          code: String(input.code),
          section: String(input.section),
          term: `${semesterLabels[sem]} ${formatSchoolYear(sy)}`,
          semester: sem,
          school_year: sy,
          units: Number(input.units ?? 3),
          timezone: "Asia/Manila",
          archived_at: null,
          revision: 1,
          roster_revision: 1,
        });
        const pats = (input.patterns as PatternInput[]) ?? [];
        pats.forEach((p, idx) => {
          patterns.push({
            id: `pat-${crypto.randomUUID().slice(0, 8)}`,
            class_id: id,
            weekdays: [...p.weekdays],
            start_time:
              p.start_time.length === 5 ? `${p.start_time}:00` : p.start_time,
            end_time: p.end_time.length === 5 ? `${p.end_time}:00` : p.end_time,
            position: idx,
          });
        });
        const beadleName =
          typeof input.beadle_name === "string" && input.beadle_name.trim()
            ? input.beadle_name.trim()
            : null;
        if (beadleName) {
          enrollments.push({
            id: `enr-${crypto.randomUUID().slice(0, 8)}`,
            class_id: id,
            roster_name: beadleName,
            linked_user_id: activeUserId,
            eligible_from: "2026-08-01",
            eligible_until: null,
            removed_at: null,
          });
        }
        const names = (input.names as string[]) ?? [];
        names.forEach((name) => {
          enrollments.push({
            id: `enr-${crypto.randomUUID().slice(0, 8)}`,
            class_id: id,
            roster_name: name,
            linked_user_id: null,
            eligible_from: "2026-08-01",
            eligible_until: null,
            removed_at: null,
          });
        });
        return { id };
      }
      if (action === "edit_class") {
        const cls = classes.find((c) => c.id === input.class_id);
        if (!canManageClass(cls)) {
          throw new ClassCommandError(
            "Class management permission is required. Refresh to check your access.",
          );
        }
        if (cls) {
          const sem = (input.semester as Semester) ?? cls.semester ?? "first";
          const sy = String(input.school_year ?? cls.school_year ?? "2026-2027");
          cls.title = String(input.title);
          cls.code = String(input.code);
          cls.section = String(input.section);
          cls.semester = sem;
          cls.school_year = sy;
          cls.term = `${semesterLabels[sem]} ${formatSchoolYear(sy)}`;
          cls.units = Number(input.units ?? cls.units ?? 3);
          cls.revision += 1;
          if (Array.isArray(input.patterns)) {
            for (let i = patterns.length - 1; i >= 0; i--) {
              if (patterns[i]?.class_id === cls.id) patterns.splice(i, 1);
            }
            (input.patterns as PatternInput[]).forEach((p, idx) => {
              patterns.push({
                id: `pat-${crypto.randomUUID().slice(0, 8)}`,
                class_id: cls.id,
                weekdays: [...p.weekdays],
                start_time:
                  p.start_time.length === 5 ? `${p.start_time}:00` : p.start_time,
                end_time:
                  p.end_time.length === 5 ? `${p.end_time}:00` : p.end_time,
                position: idx,
              });
            });
          }
          return { id: cls.id, revision: cls.revision };
        }
      }
      if (action === "archive_class") {
        const cls = classes.find((c) => c.id === input.class_id);
        if (!canManageClass(cls)) {
          throw new ClassCommandError(
            "Class management permission is required. Refresh to check your access.",
          );
        }
        if (cls) {
          cls.archived_at = new Date().toISOString();
          cls.revision += 1;
          return { id: cls.id, revision: cls.revision };
        }
      }
      if (action === "add_roster") {
        const cls = classes.find((c) => c.id === input.class_id);
        if (!canManageClass(cls)) {
          throw new ClassCommandError(
            "Class management permission is required. Refresh to check your access.",
          );
        }
        const ids: string[] = [];
        for (const name of (input.names as string[]) ?? []) {
          const id = `enr-${crypto.randomUUID().slice(0, 8)}`;
          enrollments.push({
            id,
            class_id: String(input.class_id),
            roster_name: name,
            linked_user_id: null,
            eligible_from: "2026-08-01",
            eligible_until: null,
            removed_at: null,
          });
          ids.push(id);
        }
        if (cls) cls.roster_revision += 1;
        return { ids };
      }
      if (action === "rename_enrollment") {
        const cls = classes.find((c) => c.id === input.class_id);
        if (!canManageClass(cls)) {
          throw new ClassCommandError(
            "Class management permission is required. Refresh to check your access.",
          );
        }
        const enr = enrollments.find((e) => e.id === input.enrollment_id);
        if (enr) enr.roster_name = String(input.roster_name);
        if (cls) cls.roster_revision += 1;
        return enr ? { id: enr.id } : {};
      }
      if (action === "end_enrollment") {
        const cls = classes.find((c) => c.id === input.class_id);
        if (!canManageClass(cls)) {
          throw new ClassCommandError(
            "Class management permission is required. Refresh to check your access.",
          );
        }
        const enr = enrollments.find((e) => e.id === input.enrollment_id);
        if (enr) {
          enr.eligible_until =
            typeof input.eligible_until === "string"
              ? input.eligible_until
              : null;
        }
        if (cls) cls.roster_revision += 1;
        return enr ? { id: enr.id } : {};
      }
      if (action === "remove_enrollment") {
        const cls = classes.find((c) => c.id === input.class_id);
        if (!canManageClass(cls)) {
          throw new ClassCommandError(
            "Class management permission is required. Refresh to check your access.",
          );
        }
        const idx = enrollments.findIndex((e) => e.id === input.enrollment_id);
        if (idx >= 0) {
          const enr = enrollments[idx]!;
          const hasHistory = snapshots.some((s) => s.enrollment_id === enr.id);
          if (hasHistory) enr.removed_at = new Date().toISOString();
          else enrollments.splice(idx, 1);
        }
        if (cls) cls.roster_revision += 1;
        return { id: String(input.enrollment_id) };
      }
      if (action === "create_invite") {
        const cls = classes.find((c) => c.id === input.class_id);
        if (!canManageClass(cls)) {
          throw new ClassCommandError(
            "Class management permission is required. Refresh to check your access.",
          );
        }
        const id = `inv-${crypto.randomUUID().slice(0, 8)}`;
        const expires_at = new Date(
          Date.now() + Number(input.expires_hours ?? 168) * 3600 * 1000,
        ).toISOString();
        invites.push({
          id,
          class_id: String(input.class_id),
          expires_at,
          revoked_at: null,
        });
        return { id, expires_at };
      }
      if (action === "revoke_invite") {
        const inv = invites.find((i) => i.id === input.invite_id);
        if (inv) inv.revoked_at = new Date().toISOString();
        return inv ? { id: inv.id } : {};
      }
      if (action === "review_join") {
        const req = requests.find((r) => r.id === input.request_id);
        if (req) {
          const cls = classes.find((c) => c.id === req.class_id);
          if (!canManageClass(cls)) {
            throw new ClassCommandError(
              "Class management permission is required. Refresh to check your access.",
            );
          }
          req.state = input.decision === "approve" ? "approved" : "denied";
          req.revision += 1;
          if (input.decision === "approve" && input.enrollment_id) {
            req.enrollment_id = String(input.enrollment_id);
            const enr = enrollments.find((e) => e.id === input.enrollment_id);
            if (enr) enr.linked_user_id = req.user_id;
          }
          return { id: req.id, state: req.state };
        }
      }
      if (action === "request_join") {
        const id = `req-${crypto.randomUUID().slice(0, 8)}`;
        requests.push({
          id,
          class_id: options.joinClassId ?? "",
          user_id: activeUserId,
          roster_name: String(input.roster_name),
          state: "pending",
          revision: 1,
          enrollment_id: null,
        });
        return { id, state: "pending" };
      }
      if (action === "set_contacts") {
        if (!activeManagerAccess) {
          throw new ClassCommandError(
            "Main-beadle permission is required. University login alone does not grant management access.",
          );
        }
        const list =
          (input.contacts as Array<{
            kind: BeadleContact["kind"];
            value: string;
            visible: boolean;
          }>) ?? [];
        contacts = list.map((c, idx) => ({
          id: `cnt-${idx + 1}`,
          kind: c.kind,
          value: c.value,
          visible: c.visible,
          position: idx,
        }));
        return { id: activeUserId };
      }
      if (action === "accept_privacy") {
        consentVersion = String(input.notice_version ?? PRIVACY_NOTICE_VERSION);
        return { id: activeUserId };
      }
      return { id: activeUserId };
    },
  };

  const attendanceGateway: AttendanceGateway = {
    async load(classId): Promise<AttendanceData> {
      const cls = classes.find((c) => c.id === classId);
      const isManager = canManageClass(cls);
      const ownEnrollment =
        cls && cls.main_beadle_id !== activeUserId
          ? enrollments.find(
              (e) => e.class_id === classId && e.linked_user_id === activeUserId,
            )
          : undefined;

      if (!cls || (!isManager && !ownEnrollment)) {
        throw new AttendanceError(
          "connection",
          "Attendance could not be loaded. Check connection and class access.",
        );
      }

      const clsSessions = sessions.filter(
        (s) => s.class_id === classId && (isManager || s.state !== "draft"),
      );
      const sessionIds = new Set(clsSessions.map((s) => s.id));
      return {
        serverTime: new Date().toISOString(),
        sessions: clsSessions.map((s) => ({ ...s })),
        drafts: isManager
          ? drafts
              .filter((d) => sessionIds.has(d.session_id) && !d.retired_at)
              .map((d) => ({
                ...d,
                roster: d.roster.map((r) => ({ ...r })),
                marks: { ...d.marks },
              }))
          : [],
        records: records
          .filter(
            (r) =>
              sessionIds.has(r.session_id) &&
              (isManager || r.enrollment_id === ownEnrollment?.id),
          )
          .map(({ session_id, enrollment_id, mark, excused }) => ({
            session_id,
            enrollment_id,
            mark,
            excused: Boolean(excused),
          })),
        corrections: corrections
          .filter(
            (c) =>
              sessionIds.has(c.session_id) &&
              (isManager || c.enrollment_id === ownEnrollment?.id),
          )
          .map((c) => ({ ...c })),
        snapshots: snapshots
          .filter(
            (s) =>
              sessionIds.has(s.session_id) &&
              (isManager || s.enrollment_id === ownEnrollment?.id),
          )
          .map((s) => ({ ...s })),
        contact: null,
        contacts: contacts
          .filter((c) => c.visible)
          .map(({ kind, value }) => ({ kind, value })),
        patterns: patterns
          .filter((p) => p.class_id === classId)
          .map((p) => ({ ...p, weekdays: [...p.weekdays] })),
        rosterRevision: cls.roster_revision,
        enrollments: enrollments
          .filter(
            (e) =>
              e.class_id === classId &&
              !e.removed_at &&
              (isManager || e.linked_user_id === activeUserId),
          )
          .map(({ id, roster_name, eligible_from, eligible_until }) => ({
            id,
            roster_name,
            eligible_from,
            eligible_until,
          })),
      };
    },
    async command(action, input, operationId) {
      const cls = classes.find((c) => c.id === input.class_id);
      if (!canManageClass(cls)) {
        throw new AttendanceError(
          "rejected",
          "Main-beadle permission required.",
        );
      }

      if (failureMode === "offline") {
        throw new AttendanceError(
          "connection",
          "Offline. Connection error; this action is unconfirmed. Unsaved edits stay only in this open page.",
        );
      }

      if (failureMode === "unavailable") {
        throw new AttendanceError(
          "rejected",
          "Service temporarily unavailable. Pause changes and use the approved fallback attendance sheet.",
        );
      }

      if (action === "create_session") {
        const classId = String(input.class_id);
        const localDate = String(input.local_date);
        const modality = (input.modality as Modality) ?? "f2f";
        const clsPatterns = patterns.filter((p) => p.class_id === classId);
        const matched =
          (input.pattern_id
            ? clsPatterns.find((p) => p.id === input.pattern_id)
            : patternForDate(clsPatterns, localDate)) ?? null;
        const start = matched
          ? matched.start_time
          : String(input.start_time ?? "09:00") + ":00";
        const end = matched
          ? matched.end_time
          : String(input.end_time ?? "10:00") + ":00";
        const duration = Math.max(15, minutesOf(end) - minutesOf(start));
        const id = `ses-${crypto.randomUUID().slice(0, 8)}`;
        const session: Meeting = {
          id,
          class_id: classId,
          local_date: localDate,
          scheduled_time: start.slice(0, 8),
          scheduled_start: `${localDate}T${start.slice(0, 8)}+08:00`,
          duration_minutes: duration,
          state: "draft",
          revision: 1,
          cancellation_reason: null,
          modality,
          pattern_id: matched?.id ?? null,
        };
        sessions.unshift(session);
        const roster = enrollments
          .filter((e) => e.class_id === classId && !e.removed_at)
          .map((e) => ({ id: e.id, name: e.roster_name }));
        const marks: Marks = Object.fromEntries(roster.map((r) => [r.id, "P"]));
        const draft: Draft = {
          session_id: id,
          revision: 1,
          base_revision: 1,
          roster_revision: cls?.roster_revision ?? 1,
          roster,
          marks,
          saved_at: new Date().toISOString(),
          retired_at: null,
        };
        drafts.push(draft);
        return { id, session: { ...session }, draft: { ...draft } };
      }
      if (action === "save_draft") {
        const draft = drafts.find((d) => d.session_id === input.session_id);
        if (draft) {
          draft.marks = { ...(input.marks as Marks) };
          draft.revision += 1;
          draft.saved_at = new Date().toISOString();
          return { id: draft.session_id, draft: { ...draft } };
        }
      }
      if (action === "publish") {
        const existingPublish = confirmedPublishReceipts.get(operationId);
        if (existingPublish) {
          return {
            id: existingPublish.id,
            ...(existingPublish.session
              ? { session: { ...existingPublish.session } }
              : {}),
          };
        }
        if (
          failureMode === "uncertain-publish" &&
          !unconfirmedPublishIds.has(operationId)
        ) {
          unconfirmedPublishIds.add(operationId);
          throw new AttendanceError(
            "connection",
            "Connection error. The action is unconfirmed. Retry the same action to resolve a possibly lost response.",
          );
        }
        const session = sessions.find((s) => s.id === input.session_id);
        const draft = drafts.find((d) => d.session_id === input.session_id);
        if (session && draft && !draft.retired_at) {
          session.state = "published";
          session.revision += 1;
          draft.retired_at = new Date().toISOString();
          const marks = (input.marks as Marks) ?? draft.marks;
          for (const row of draft.roster) {
            snapshots.push({
              session_id: session.id,
              enrollment_id: row.id,
              roster_name: row.name,
            });
            records.push({
              session_id: session.id,
              enrollment_id: row.id,
              mark: marks[row.id] ?? "P",
              excused: false,
            });
          }
          const result: AttendanceCommandResult = {
            id: session.id,
            session: { ...session },
            draft: { ...draft },
          };
          confirmedPublishReceipts.set(operationId, result);
          return {
            id: result.id,
            session: { ...session },
            draft: { ...draft },
          };
        }
      }
      if (action === "correct") {
        const session = sessions.find((s) => s.id === input.session_id);
        const rec = records.find(
          (r) =>
            r.session_id === input.session_id &&
            r.enrollment_id === input.enrollment_id,
        );
        if (session && rec) {
          const reason = typeof input.reason === "string" ? input.reason.trim() : "";
          if (!reason || reason.length > 500) {
            throw new AttendanceError(
              "rejected",
              "Enter a correction reason of up to 500 characters.",
            );
          }
          if (
            input.revision !== undefined &&
            Number(input.revision) !== session.revision
          ) {
            throw new AttendanceError(
              "conflict",
              "Conflict. Refresh and compare the latest server draft, meeting and roster before continuing.",
            );
          }
          const before = rec.mark;
          const after = input.mark as Mark;
          if (after === before) {
            throw new AttendanceError(
              "rejected",
              "Choose a different attendance mark to record a correction.",
            );
          }
          rec.mark = after;
          if (after !== "A") {
            rec.excused = false;
            delete rec.excuse_reason;
          }
          session.revision += 1;
          corrections.unshift({
            id: `cor-${crypto.randomUUID().slice(0, 8)}`,
            session_id: session.id,
            enrollment_id: rec.enrollment_id,
            before_mark: before,
            after_mark: after,
            actor_id: activeUserId,
            changed_at: new Date().toISOString(),
            reason: String(input.reason),
            revision: session.revision,
          });
          return { id: session.id, session: { ...session } };
        }
      }
      if (action === "excuse_absence") {
        if ("reason" in input && input.reason !== undefined) {
          throw new AttendanceError("rejected", "Invalid attendance input.");
        }
        const session = sessions.find((s) => s.id === input.session_id);
        const rec = records.find(
          (r) =>
            r.session_id === input.session_id &&
            r.enrollment_id === input.enrollment_id,
        );
        if (!session || !rec) {
          throw new AttendanceError("rejected", "Attendance record not found.");
        }
        if (
          input.revision !== undefined &&
          Number(input.revision) !== session.revision
        ) {
          throw new AttendanceError(
            "conflict",
            "Conflict. Refresh and compare the latest server draft, meeting and roster before continuing.",
          );
        }
        if (rec.mark !== "A") {
          throw new AttendanceError(
            "rejected",
            "Only an Absent record can be marked excused.",
          );
        }
        rec.excused = Boolean(input.excused);
        delete rec.excuse_reason;
        session.revision += 1;
        return { id: session.id, session: { ...session } };
      }
      if (action === "cancel") {
        const session = sessions.find((s) => s.id === input.session_id);
        if (session) {
          session.state = "cancelled";
          session.cancellation_reason = String(input.reason);
          session.revision += 1;
          return { id: session.id, session: { ...session } };
        }
      }
      return { id: String(input.session_id ?? input.class_id ?? "ok") };
    },
  };

  return { auth, classes: classesGateway, attendance: attendanceGateway };
}
