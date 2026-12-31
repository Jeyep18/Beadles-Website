// Local Vite dev-only interactive preview harness.
// Tree-shaken completely out of production builds via `import.meta.env.DEV`.
// Never activates unless `?preview=<role>` is explicitly requested on localhost/127.0.0.1.

import type { AuthGateway } from "@/features/auth/gateway";
import { markOnboardingSeen, resetPreviewTour } from "@/features/auth/onboarding";
import type {
  BeadleApplication,
  BeadleContact,
  CapacityRequest,
  ClassesGateway,
  ClassRecord,
  Enrollment,
  Invite,
  JoinRequest,
  SchedulePattern,
} from "@/features/classes/gateway";
import {
  DEFAULT_CLASS_ALLOWANCE,
  PRIVACY_NOTICE_VERSION,
  RESPONSIBILITY_VERSION,
} from "@/features/classes/model";
import type { AttendanceGateway } from "@/features/attendance/gateway";
import {
  localToday,
  type AttendanceRecord,
  type Correction,
  type Draft,
  type Marks,
  type Meeting,
} from "@/features/attendance/model";
import { createSyntheticWorkspace } from "./synthetic-workspace";

export type PreviewRole =
  | "beadle"
  | "beadle-at-limit"
  | "beadle-slot-pending"
  | "beadle-slot-partial"
  | "beadle-closed"
  | "beadle-suspended"
  | "new-user"
  | "student"
  | "applicant"
  | "applicant-pending"
  | "failure-offline"
  | "failure-unavailable"
  | "failure-uncertain-publish";

const PREVIEW_ROLES: readonly PreviewRole[] = [
  "beadle",
  "beadle-at-limit",
  "beadle-slot-pending",
  "beadle-slot-partial",
  "beadle-closed",
  "beadle-suspended",
  "new-user",
  "student",
  "applicant",
  "applicant-pending",
  "failure-offline",
  "failure-unavailable",
  "failure-uncertain-publish",
];

function isPreviewRole(value: string | null): value is PreviewRole {
  return value !== null && (PREVIEW_ROLES as readonly string[]).includes(value);
}

const STORAGE_KEY = "beadle.dev-preview-role";
const BEADLE_ID = "00000000-0000-4000-8000-000000000001";
const STUDENT_ID = "00000000-0000-4000-8000-000000000002";
const OTHER_BEADLE_ID = "00000000-0000-4000-8000-000000000003";
const APPLICANT_ID = "00000000-0000-4000-8000-000000000004";

export function resolveDevPreviewRole(): PreviewRole | null {
  if (!import.meta.env.DEV) return null;
  if (
    window.location.hostname !== "127.0.0.1" &&
    window.location.hostname !== "localhost"
  ) {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const param = params.get("preview");
  if (param === "off") {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
  if (isPreviewRole(param)) {
    sessionStorage.setItem(STORAGE_KEY, param);
    return param;
  }
  const stored = sessionStorage.getItem(STORAGE_KEY);
  return isPreviewRole(stored) ? stored : null;
}

function daysAgo(offset: number): string {
  const now = new Date();
  now.setDate(now.getDate() - offset);
  return localToday(now);
}

export function createDevPreviewGateways(role: PreviewRole): {
  auth: AuthGateway;
  classes: ClassesGateway;
  attendance: AttendanceGateway;
} {
  const isBeadleAccount =
    role === "beadle" ||
    role === "beadle-at-limit" ||
    role === "beadle-slot-pending" ||
    role === "beadle-slot-partial" ||
    role === "beadle-closed" ||
    role === "beadle-suspended" ||
    role === "failure-offline" ||
    role === "failure-unavailable" ||
    role === "failure-uncertain-publish";
  const isApplicantAccount =
    role === "applicant" ||
    role === "applicant-pending" ||
    role === "new-user";

  const activeUserId = isBeadleAccount
    ? BEADLE_ID
    : isApplicantAccount
      ? APPLICANT_ID
      : STUDENT_ID;
  const activeEmail = isBeadleAccount
    ? "beadle.demo@adnu.edu.ph"
    : role === "new-user"
      ? "newuser.demo@adnu.edu.ph"
      : isApplicantAccount
        ? "applicant.demo@adnu.edu.ph"
        : "student.demo@adnu.edu.ph";

  const managerAccessOpen =
    role !== "beadle-closed" &&
    role !== "applicant" &&
    role !== "applicant-pending";
  const isSuspended = role === "beadle-suspended";
  const isApprovedBeadle = isBeadleAccount && !isSuspended;
  const hasActiveManagerAccess = isApprovedBeadle && managerAccessOpen;
  const selfServiceOpen =
    role !== "applicant" && role !== "applicant-pending";

  const scenario = new URLSearchParams(window.location.search).get("tour");
  if (scenario === "new" || scenario === "returning") resetPreviewTour(activeUserId);
  if ((!isApplicantAccount || role === "new-user") && scenario !== "new") {
    markOnboardingSeen(activeUserId);
  }

  const application: BeadleApplication | null = isBeadleAccount
    ? {
        id: "app-demo-beadle",
        user_id: BEADLE_ID,
        applicant_email: activeEmail,
        applicant_name: "Espiritu, Demo Beadle",
        referral_source: "Pilot organizer",
        status: "approved",
        notice_version: PRIVACY_NOTICE_VERSION,
        submitted_at: `${daysAgo(10)}T09:00:00+08:00`,
        reviewed_at: `${daysAgo(9)}T14:00:00+08:00`,
      }
    : role === "applicant-pending"
      ? {
          id: "app-demo-pending",
          user_id: APPLICANT_ID,
          applicant_email: activeEmail,
          applicant_name: "Rivera, Demo Applicant",
          referral_source: "Classmate beadle referral",
          status: "pending",
          notice_version: PRIVACY_NOTICE_VERSION,
          submitted_at: `${daysAgo(1)}T11:15:00+08:00`,
          reviewed_at: null,
        }
      : null;

  const classes: ClassRecord[] = [
    {
      id: "cls-automata",
      main_beadle_id: BEADLE_ID,
      title: "Automata 1",
      code: "ITEC110",
      section: "ZC31Am",
      term: "First semester 2026-2027",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      timezone: "Asia/Manila",
      archived_at: null,
      revision: 1,
      roster_revision: 3,
    },
    {
      id: "cls-softeng",
      main_beadle_id: BEADLE_ID,
      title: "Software Engineering",
      code: "CSMC321",
      section: "ZC32Am",
      term: "First semester 2026-2027",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      timezone: "Asia/Manila",
      archived_at:
        role === "beadle-at-limit" ||
        role === "beadle-slot-pending" ||
        role === "beadle-slot-partial"
          ? null
          : `${daysAgo(20)}T12:00:00+08:00`,
      revision: 1,
      roster_revision: 1,
    },
    ...(role === "beadle-slot-partial"
      ? [
          {
            id: "cls-os",
            main_beadle_id: BEADLE_ID,
            title: "Operating Systems",
            code: "CSMC322",
            section: "ZC33Am",
            term: "First semester 2026-2027",
            semester: "first" as const,
            school_year: "2026-2027",
            units: 3,
            timezone: "Asia/Manila",
            archived_at: null,
            revision: 1,
            roster_revision: 1,
          },
        ]
      : []),
    {
      id: "cls-discrete",
      main_beadle_id: OTHER_BEADLE_ID,
      title: "Discrete Structures",
      code: "CSMC101",
      section: "ZC11Am",
      term: "First semester 2026-2027",
      semester: "first",
      school_year: "2026-2027",
      units: 3,
      timezone: "Asia/Manila",
      archived_at: null,
      revision: 1,
      roster_revision: 1,
    },
  ];

  const patterns: SchedulePattern[] = [
    {
      id: "pat-auto-mw",
      class_id: "cls-automata",
      weekdays: [1, 3],
      start_time: "09:00:00",
      end_time: "10:00:00",
      position: 0,
    },
    {
      id: "pat-auto-tth",
      class_id: "cls-automata",
      weekdays: [2, 4],
      start_time: "13:00:00",
      end_time: "14:00:00",
      position: 1,
    },
    {
      id: "pat-se-fri",
      class_id: "cls-softeng",
      weekdays: [5],
      start_time: "13:00:00",
      end_time: "16:00:00",
      position: 0,
    },
    {
      id: "pat-disc-mwf",
      class_id: "cls-discrete",
      weekdays: [1, 3, 5],
      start_time: "10:30:00",
      end_time: "11:30:00",
      position: 0,
    },
  ];

  const enrollments: Enrollment[] = [
    {
      id: "enr-beadle-auto",
      class_id: "cls-automata",
      roster_name: "Espiritu, Demo Beadle",
      linked_user_id: BEADLE_ID,
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-1",
      class_id: "cls-automata",
      roster_name: "Cruz, Amihan",
      linked_user_id: STUDENT_ID,
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-2",
      class_id: "cls-automata",
      roster_name: "Dela Rosa, Mateo",
      linked_user_id: "00000000-0000-4000-8000-000000000011",
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-3",
      class_id: "cls-automata",
      roster_name: "Peña, Tomas",
      linked_user_id: null,
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-4",
      class_id: "cls-automata",
      roster_name: "Reyes, Marco",
      linked_user_id: null,
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-5",
      class_id: "cls-automata",
      roster_name: "Santos, Laya",
      linked_user_id: "00000000-0000-4000-8000-000000000012",
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-se-1",
      class_id: "cls-softeng",
      roster_name: "Alvarez, Sofia",
      linked_user_id: "00000000-0000-4000-8000-000000000013",
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-se-2",
      class_id: "cls-softeng",
      roster_name: "Bautista, Miguel",
      linked_user_id: null,
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-disc-beadle",
      class_id: "cls-discrete",
      roster_name: "Espiritu, Demo Beadle",
      linked_user_id: BEADLE_ID,
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
    {
      id: "enr-disc-student",
      class_id: "cls-discrete",
      roster_name: "Cruz, Amihan",
      linked_user_id: STUDENT_ID,
      eligible_from: "2026-08-01",
      eligible_until: null,
      removed_at: null,
    },
  ];

  const requests: JoinRequest[] = [
    {
      id: "req-1",
      class_id: "cls-automata",
      user_id: "00000000-0000-4000-8000-000000000020",
      roster_name: "Reyes, Marco",
      state: "pending",
      revision: 1,
      enrollment_id: null,
    },
    {
      id: "req-2",
      class_id: "cls-automata",
      user_id: "00000000-0000-4000-8000-000000000021",
      roster_name: "Peña, Tomas",
      state: "pending",
      revision: 1,
      enrollment_id: null,
    },
  ];

  const invites: Invite[] = [];

  const contacts: BeadleContact[] = [
    {
      id: "cnt-1",
      kind: "facebook",
      value: "https://facebook.com/beadle.demo",
      visible: true,
      position: 0,
    },
    {
      id: "cnt-2",
      kind: "mobile",
      value: "0917 555 0142",
      visible: true,
      position: 1,
    },
    {
      id: "cnt-3",
      kind: "email",
      value: "beadle.demo@adnu.edu.ph",
      visible: true,
      position: 2,
    },
  ];

  const consentVersion: string | null =
    role === "applicant" ? null : PRIVACY_NOTICE_VERSION;

  const d1 = daysAgo(8);
  const d2 = daysAgo(5);
  const d3 = daysAgo(2);
  const d4 = daysAgo(1);

  const sessions: Meeting[] = [
    {
      id: "ses-1",
      class_id: "cls-automata",
      local_date: d1,
      scheduled_time: "09:00:00",
      scheduled_start: `${d1}T09:00:00+08:00`,
      duration_minutes: 60,
      state: "published",
      revision: 1,
      cancellation_reason: null,
      modality: "f2f",
      pattern_id: "pat-auto-mw",
    },
    {
      id: "ses-2",
      class_id: "cls-automata",
      local_date: d2,
      scheduled_time: "13:00:00",
      scheduled_start: `${d2}T13:00:00+08:00`,
      duration_minutes: 60,
      state: "published",
      revision: 1,
      cancellation_reason: null,
      modality: "online_sync",
      pattern_id: "pat-auto-tth",
    },
    {
      id: "ses-3",
      class_id: "cls-automata",
      local_date: d3,
      scheduled_time: "09:00:00",
      scheduled_start: `${d3}T09:00:00+08:00`,
      duration_minutes: 60,
      state: "published",
      revision: 2,
      cancellation_reason: null,
      modality: "f2f",
      pattern_id: "pat-auto-mw",
    },
    {
      id: "ses-4",
      class_id: "cls-discrete",
      local_date: d2,
      scheduled_time: "10:30:00",
      scheduled_start: `${d2}T10:30:00+08:00`,
      duration_minutes: 60,
      state: "published",
      revision: 1,
      cancellation_reason: null,
      modality: "f2f",
      pattern_id: "pat-disc-mwf",
    },
    {
      id: "ses-5",
      class_id: "cls-discrete",
      local_date: d4,
      scheduled_time: "10:30:00",
      scheduled_start: `${d4}T10:30:00+08:00`,
      duration_minutes: 60,
      state: "published",
      revision: 2,
      cancellation_reason: null,
      modality: "f2f",
      pattern_id: "pat-disc-mwf",
    },
  ];

  const drafts: Draft[] = [];

  if (
    role === "failure-offline" ||
    role === "failure-unavailable" ||
    role === "failure-uncertain-publish"
  ) {
    const draftRoster = enrollments
      .filter((e) => e.class_id === "cls-automata" && !e.removed_at)
      .map((e) => ({ id: e.id, name: e.roster_name }));
    const draftMarks: Marks = Object.fromEntries(
      draftRoster.map((row) => [row.id, row.id === "enr-4" ? "A" : "P"]),
    );
    sessions.unshift({
      id: "ses-draft-1",
      class_id: "cls-automata",
      local_date: d4,
      scheduled_time: "13:00:00",
      scheduled_start: `${d4}T13:00:00+08:00`,
      duration_minutes: 60,
      state: "draft",
      revision: 1,
      cancellation_reason: null,
      modality: "f2f",
      pattern_id: "pat-auto-tth",
    });
    drafts.push({
      session_id: "ses-draft-1",
      revision: 1,
      base_revision: 1,
      roster_revision: 3,
      roster: draftRoster,
      marks: draftMarks,
      saved_at: `${d4}T13:10:00+08:00`,
      retired_at: null,
    });
  }

  const records: AttendanceRecord[] = [
    { session_id: "ses-1", enrollment_id: "enr-beadle-auto", mark: "P", excused: false },
    { session_id: "ses-2", enrollment_id: "enr-beadle-auto", mark: "L", excused: false },
    { session_id: "ses-3", enrollment_id: "enr-beadle-auto", mark: "A", excused: false },
    { session_id: "ses-1", enrollment_id: "enr-1", mark: "P", excused: false },
    { session_id: "ses-1", enrollment_id: "enr-2", mark: "P", excused: false },
    { session_id: "ses-1", enrollment_id: "enr-3", mark: "L", excused: false },
    { session_id: "ses-1", enrollment_id: "enr-4", mark: "A", excused: false },
    { session_id: "ses-1", enrollment_id: "enr-5", mark: "P", excused: false },
    { session_id: "ses-2", enrollment_id: "enr-1", mark: "L", excused: false },
    { session_id: "ses-2", enrollment_id: "enr-2", mark: "P", excused: false },
    { session_id: "ses-2", enrollment_id: "enr-3", mark: "P", excused: false },
    { session_id: "ses-2", enrollment_id: "enr-4", mark: "P", excused: false },
    { session_id: "ses-2", enrollment_id: "enr-5", mark: "A", excused: false },
    { session_id: "ses-3", enrollment_id: "enr-1", mark: "A", excused: true },
    { session_id: "ses-3", enrollment_id: "enr-2", mark: "P", excused: false },
    { session_id: "ses-3", enrollment_id: "enr-3", mark: "P", excused: false },
    { session_id: "ses-3", enrollment_id: "enr-4", mark: "L", excused: false },
    { session_id: "ses-3", enrollment_id: "enr-5", mark: "P", excused: false },
    { session_id: "ses-4", enrollment_id: "enr-disc-beadle", mark: "P", excused: false },
    { session_id: "ses-4", enrollment_id: "enr-disc-student", mark: "P", excused: false },
    { session_id: "ses-5", enrollment_id: "enr-disc-beadle", mark: "A", excused: true },
    { session_id: "ses-5", enrollment_id: "enr-disc-student", mark: "A", excused: true },
  ];

  const corrections: Correction[] = [];

  const capacityRequests: CapacityRequest[] =
    role === "beadle-slot-pending"
      ? [
          {
            id: "cap-demo-pending",
            user_id: BEADLE_ID,
            requested_slots: 2,
            reason:
              "Assigned as beadle for two additional laboratory sections this semester.",
            status: "pending",
            granted_slots: null,
            allowance_before: DEFAULT_CLASS_ALLOWANCE,
            allowance_after: null,
            decision_note: null,
            created_at: `${daysAgo(0)}T09:30:00+08:00`,
            reviewed_at: null,
            notice_version: PRIVACY_NOTICE_VERSION,
          },
        ]
      : role === "beadle-slot-partial"
        ? [
            {
              id: "cap-demo-partial",
              user_id: BEADLE_ID,
              requested_slots: 3,
              reason:
                "Handling three sections for CS laboratory subjects this semester.",
              status: "partially_approved",
              granted_slots: 1,
              allowance_before: 2,
              allowance_after: 3,
              decision_note:
                "Added 1 class slot for now. Send another request once your fourth section is confirmed.",
              created_at: `${daysAgo(3)}T08:15:00+08:00`,
              reviewed_at: `${daysAgo(1)}T14:20:00+08:00`,
              notice_version: PRIVACY_NOTICE_VERSION,
            },
            {
              id: "cap-demo-declined",
              user_id: BEADLE_ID,
              requested_slots: 2,
              reason: "Requesting extra slots ahead of midterms.",
              status: "declined",
              granted_slots: 0,
              allowance_before: 2,
              allowance_after: 2,
              decision_note: "Please archive last semester's finished section first.",
              created_at: `${daysAgo(14)}T10:00:00+08:00`,
              reviewed_at: `${daysAgo(12)}T16:00:00+08:00`,
              notice_version: PRIVACY_NOTICE_VERSION,
            },
          ]
        : [];

  return createSyntheticWorkspace(
    {
      classes,
      patterns,
      enrollments,
      requests,
      invites,
      contacts,
      sessions,
      drafts,
      records,
      corrections,
    },
    {
      activeUserId,
      activeEmail,
      managerAccessOpen,
      hasActiveManagerAccess,
      managerAccess: isSuspended
        ? {
            status: "suspended",
            classAllowance: DEFAULT_CLASS_ALLOWANCE,
            activatedAt: `${daysAgo(15)}T09:00:00+08:00`,
            responsibilityVersion: RESPONSIBILITY_VERSION,
          }
        : isBeadleAccount
          ? {
              status: "active",
              classAllowance:
                role === "beadle-slot-partial" ? 3 : DEFAULT_CLASS_ALLOWANCE,
              activatedAt: `${daysAgo(15)}T09:00:00+08:00`,
              responsibilityVersion: RESPONSIBILITY_VERSION,
            }
          : {
              status: "none",
              classAllowance: DEFAULT_CLASS_ALLOWANCE,
              activatedAt: null,
              responsibilityVersion: null,
            },
      capacityRequests,
      launchStatus: {
        applicationsOpen: !selfServiceOpen,
        appHold: false,
        activationOpen: selfServiceOpen,
        classCreationOpen: selfServiceOpen,
        capacityRequestsOpen: selfServiceOpen,
      },
      application,
      consentVersion,
      failureMode:
        role === "failure-offline"
          ? "offline"
          : role === "failure-unavailable"
            ? "unavailable"
            : role === "failure-uncertain-publish"
              ? "uncertain-publish"
              : null,
      joinClassId: "cls-softeng",
      onSignOut: async () => {
        sessionStorage.removeItem(STORAGE_KEY);
        window.location.href = "/";
      },
    },
  );
}
