import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_CLASS_ALLOWANCE, PRIVACY_NOTICE_VERSION, type ContactKind, type RecordKind, type Semester, type Weekday } from "./model";

export interface ClassRecord {
  id: string;
  main_beadle_id: string;
  title: string;
  code: string;
  section: string;
  /** Legacy display string, derived server-side from semester + school year. */
  term: string;
  /** V3. Null or omitted on legacy classes created before the V3 migration. */
  semester?: Semester | null;
  /** "YYYY-YYYY". */
  school_year?: string | null;
  units?: number | null;
  timezone: string;
  archived_at: string | null;
  revision: number;
  roster_revision: number;
  record_kind?: RecordKind | null;
  term_start_month?: string | null;
  term_end_month?: string | null;
  delete_after?: string | null;
  total_course_minutes?: number | null;
}
export interface SchedulePattern {
  id: string;
  class_id: string;
  weekdays: Weekday[];
  /** "HH:MM:SS" from Postgres time. */
  start_time: string;
  end_time: string;
  position: number;
}
export interface BeadleContact {
  id: string;
  kind: ContactKind;
  value: string;
  visible: boolean;
  position: number;
}
/** Per-class summary for the classes home (one row per class the user can read). */
export interface ClassSummary {
  class_id: string;
  role: "manager" | "student";
  /** Manager only: current (non-removed) class list size. */
  student_count: number | null;
  /** Manager only: pending join requests. */
  pending_requests: number | null;
  /** Student only: own published marks. */
  present: number | null;
  absent: number | null;
  late: number | null;
}
export interface Enrollment {
  id: string;
  class_id: string;
  roster_name: string;
  linked_user_id: string | null;
  eligible_from: string;
  eligible_until: string | null;
  /** V3. Set when a beadle removes a student who already has published history. */
  removed_at?: string | null;
}
export interface JoinRequest {
  id: string;
  class_id: string;
  user_id: string;
  roster_name: string;
  state: "pending" | "approved" | "denied";
  revision: number;
  enrollment_id: string | null;
}
export interface Invite {
  id: string;
  class_id: string;
  expires_at: string;
  revoked_at: string | null;
}
export type BeadleApplicationStatus = "pending" | "approved" | "denied";
export interface BeadleApplication {
  id: string;
  user_id: string;
  applicant_email: string;
  applicant_name: string;
  referral_source: string | null;
  status: BeadleApplicationStatus;
  notice_version: string;
  submitted_at: string;
  reviewed_at: string | null;
}
export interface CapacityRequest {
  id: string;
  user_id: string;
  requested_slots: number;
  reason: string;
  status: "pending" | "approved" | "partially_approved" | "declined";
  granted_slots: number | null;
  allowance_before: number;
  allowance_after: number | null;
  decision_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  notice_version: string;
}
export interface WorkspaceData {
  capacityRequests?: CapacityRequest[];
  canCreate: boolean;
  managerAccess?: {
    status: "none" | "active" | "suspended";
    classAllowance: number;
    activatedAt: string | null;
    responsibilityVersion: string | null;
  };
  /** V4: whether operator has globally opened beadle approvals. */
  managerAccessOpen?: boolean;
  /** V4: the signed-in user's own beadle beta application, if any. */
  application?: BeadleApplication | null;
  classes: ClassRecord[];
  enrollments: Enrollment[];
  requests: JoinRequest[];
  invites: Invite[];
  /** V3 */
  patterns?: SchedulePattern[];
  summaries?: ClassSummary[];
  /** The signed-in user's own contacts (account page). */
  contacts?: BeadleContact[];
  /** Latest privacy notice version this user accepted, or null. */
  consentVersion?: string | null;
}
export type CommandAction =
  | "request_class_capacity"
  | "activate_manager_access"
  | "create_class"
  | "edit_class"
  | "archive_class"
  | "rename_enrollment"
  | "end_enrollment"
  | "remove_enrollment"
  | "add_roster"
  | "create_invite"
  | "revoke_invite"
  | "request_join"
  | "review_join"
  | "set_contacts"
  | "accept_privacy"
  | "submit_beadle_application";
export interface CommandResult {
  id?: string;
  ids?: string[];
  state?: string;
  revision?: number;
  expires_at?: string;
  delete_after?: string;
}
/** Server launch switches (public.launch_status). app_hold gates the workspace UI only. */
export interface LaunchStatus {
  applicationsOpen: boolean;
  appHold: boolean;
  activationOpen?: boolean;
  classCreationOpen?: boolean;
  capacityRequestsOpen?: boolean;
}
export interface ClassesGateway {
  applicationsOpen(): Promise<boolean>;
  /** Optional so synthetic gateways (demo, fixtures) can omit it; see useLaunchStatus. */
  launchStatus?(): Promise<LaunchStatus>;
  load(userId: string): Promise<WorkspaceData>;
  command(
    action: CommandAction,
    input: Record<string, unknown>,
    operationId: string,
  ): Promise<CommandResult>;
}
export class ClassCommandError extends Error {}
const commandMessages = new Map<string, string>([
  ...[
    "Class details changed. Refresh before saving.",
    "This class is archived.",
    "Publish or cancel draft meetings before archiving.",
    "Roster changed. Refresh before saving.",
    "Last eligible date must fall within the current enrollment dates.",
    "Enter your roster name.",
    "Review 1 to 100 names, each at most 120 characters.",
    "Verify the class list before creating the class.",
    "You can save at most 5 contacts.",
    "Confirm that you obtained informed consent from each listed classmate before saving.",
    "Please review the latest privacy notice before continuing.",
    "Review the current privacy notice before joining a class.",
    "Enter valid semester start and end months (up to 12 months apart).",
    "Total course hours must be between 1 and 500 hours.",
    "This class has reached its scheduled deletion date.",
    "Early access applications are currently closed.",
  ].map((message): [string, string] => [message, message]),
  [
    "Pilot write limit reached. Pause changes and contact the operator; use the existing attendance process.",
    "Write limit reached. Pause changes and contact the operator; use the existing attendance process.",
  ],
  [
    "Write limit reached. Pause changes and contact the operator; use the existing attendance process.",
    "Write limit reached. Pause changes and contact the operator; use the existing attendance process.",
  ],
  [
    "Beadles++ is temporarily not accepting changes. Keep your page open, use your usual attendance process for now, and contact the operator.",
    "Beadles++ is temporarily not accepting changes. Keep your page open, use your usual attendance process for now, and contact the operator.",
  ],
  [
    "Pilot invitation limit reached. Contact the operator; use the existing class channel.",
    "Invitation limit reached. Contact the operator; use the existing class channel.",
  ],
  [
    "Invitation limit reached. Contact the operator; use the existing class channel.",
    "Invitation limit reached. Contact the operator; use the existing class channel.",
  ],
  [
    "Invitation unavailable. Ask the main beadle for a new link.",
    "This invitation is invalid, expired or revoked. Ask the main beadle for a new link.",
  ],
  [
    "Class code already in use. Generate a new code.",
    "That class code is already in use. Generate a new code.",
  ],
  [
    "Main-beadle permission required.",
    "Main-beadle permission is required. University login alone does not grant management access.",
  ],
  [
    "Class management permission required.",
    "Class management permission is required. Refresh to check your access.",
  ],
  [
    "University Google access required.",
    "Sign in again with your adnu.edu.ph Google account.",
  ],
  [
    "One pilot class per main beadle.",
    "Each main beadle can manage one active class.",
  ],
  [
    "Three-class pilot limit reached.",
    "All active class slots are in use.",
  ],
  [
    "All 23 active class slots are in use.",
    "All active class slots are in use.",
  ],
  [
    "Manager activation is closed.",
    "New manager access is paused. Please try again later.",
  ],
  [
    "Manager access is suspended.",
    "Your manager access is suspended. Contact the operator.",
  ],
  [
    "Manager responsibilities have changed.",
    "Review the latest manager responsibilities before continuing.",
  ],
  [
    "Class creation is closed.",
    "New classes are paused. You can still manage existing classes.",
  ],
  [
    "Platform class capacity reached.",
    "All class slots are in use. Please try again later.",
  ],
  [
    "Weekly class creation limit reached.",
    "You have reached your seven-day class creation limit. Please try again later.",
  ],
  ["Capacity requests are closed.", "Requests for more class slots are paused. Try again later."],
  ["Invalid requested slots.", "Request between 1 and 8 additional class slots."],
  ["Invalid capacity reason.", "Enter a reason between 10 and 500 characters."],
  ["Class allowance exceeds 10.", "A manager can have up to 10 class slots."],
  ["Class slots still available.", "Use your remaining class slots before requesting more."],
  ["Capacity request already pending.", "You already have a pending request for more class slots."],
  ["Invalid granted slots.", "Grant between zero and the number of slots requested."],
  ["Decision note too long.", "Keep the decision note to 500 characters or fewer."],
  ["Manager unavailable.", "This manager is no longer available. Refresh the list."],
  ["Invalid class allowance.", "Choose a class allowance between 1 and 10."],
  ["Adjustment note required.", "Explain why you are changing this class allowance."],
  ["Class allowance changed.", "The class allowance changed. Refresh before adjusting it."],
  [
    "Class limit reached.",
    "Class limit reached. Archive a finished class before creating another.",
  ],
  [
    "Invalid class details.",
    "Check the class title, code, section, semester, school year and units.",
  ],
  [
    "Invalid schedule pattern.",
    "Check the schedule days and times before saving.",
  ],
  [
    "Schedule days cannot overlap.",
    "Schedule days cannot overlap. Assign each weekday to at most one time slot.",
  ],
  [
    "Pilot roster limit is 100 entries.",
    "The roster limit is 100 enrollments per class.",
  ],
  [
    "Roster limit is 100 entries.",
    "The roster limit is 100 enrollments per class.",
  ],
  [
    "Account already has class access.",
    "Your account already has access to this class. Refresh your classes.",
  ],
  [
    "Request already reviewed.",
    "This request was already reviewed. Refresh before continuing.",
  ],
  [
    "Request changed. Refresh before review.",
    "This request changed. Refresh before reviewing it.",
  ],
  [
    "Enrollment unavailable for linking.",
    "This enrollment is unavailable for linking. Refresh and review the correct enrollment.",
  ],
  [
    "Enrollment already removed.",
    "This student was already removed from the class list. Refresh to see the latest list.",
  ],
  [
    "Account already linked.",
    "This account already has a linked enrollment in this class.",
  ],
  [
    "Invalid contact entry.",
    "Check each contact type and value before saving.",
  ],
  [
    "Invalid privacy notice version.",
    "Privacy notice version could not be confirmed. Refresh and try again.",
  ],
  [
    "Enter your full name.",
    "Enter your name (up to 120 characters) before submitting.",
  ],
  [
    "Referral note must be 200 characters or fewer.",
    "Keep how you heard about Beadles++ to 200 characters or fewer.",
  ],
  [
    "Application already submitted.",
    "You already have a beadle application on file. Review your status below.",
  ],
  [
    "Your account already has approved beadle access.",
    "This account already has approved beadle access.",
  ],
  [
    "Beadle approvals are currently closed during review.",
    "Beadle manager access is currently paused. Check back later.",
  ],
]);
export const READ_PAGE_SIZE = 1000;
const MAX_READ_PAGES = 50;

/**
 * Fetches every row from a PostgREST table in bounded pages so reads are not
 * silently truncated at the 1,000-row API cap. Uses `id` as a deterministic
 * tiebreaker for rows inserted in the same transaction.
 */
async function selectAllRows<T extends { id: string }>(
  client: SupabaseClient,
  table: string,
  columns: string,
  orderBy: string,
): Promise<{ data: T[] | null; error: unknown }> {
  const rows: T[] = [];
  const seen = new Set<string>();
  for (let page = 0; page < MAX_READ_PAGES; page += 1) {
    const from = page * READ_PAGE_SIZE;
    const to = from + READ_PAGE_SIZE - 1;
    const { data, error } = await client
      .from(table)
      .select(columns)
      .order(orderBy)
      .order("id")
      .range(from, to);
    if (error) return { data: null, error };
    const batch = (Array.isArray(data) ? data : []) as unknown as T[];
    for (const row of batch) {
      if (!seen.has(row.id)) {
        seen.add(row.id);
        rows.push(row);
      }
    }
    if (batch.length < READ_PAGE_SIZE) {
      return { data: rows, error: null };
    }
  }
  return {
    data: null,
    error: new Error(`Read page limit reached for ${table}.`),
  };
}

export function createClassesGateway(client: SupabaseClient): ClassesGateway {
  return {
    async applicationsOpen() {
      const { data, error } = await client.rpc("beadle_applications_open");
      if (error || typeof data !== "boolean") {
        throw new Error("Application availability could not be checked.");
      }
      return data;
    },
    async launchStatus() {
      const { data, error } = await client.rpc("launch_status");
      const row = data as Record<string, unknown> | null;
      if (
        error ||
        !row ||
        typeof row.applications_open !== "boolean" ||
        typeof row.app_hold !== "boolean"
      ) {
        throw new Error("Launch status could not be checked.");
      }
      return {
        applicationsOpen: row.applications_open,
        appHold: row.app_hold,
        activationOpen: row.activation_open === true,
        classCreationOpen: row.class_creation_open === true,
        capacityRequestsOpen: row.capacity_requests_open === true,
      };
    },
    async load(userId) {
      const { data: activationData, error: activationError } = await client.rpc(
        "activate_pilot_permission",
      );
      if (activationError)
        throw new Error(
          "Class permission could not be checked. No change has been confirmed.",
        );
      const [
        permission,
        accessOpen,
        applicationRes,
        capacityRes,
        classes,
        enrollments,
        requests,
        invites,
        patterns,
        summaries,
        contacts,
        consents,
      ] = await Promise.all([
        client
          .from("pilot_beadles")
          .select("user_id,enabled,class_allowance,activated_at,responsibility_version")
          .eq("user_id", userId),
        client.rpc("manager_access_open"),
        client
          .from("beadle_applications")
          .select(
            "id,user_id,applicant_email,applicant_name,referral_source,status,notice_version,submitted_at,reviewed_at",
          )
          .eq("user_id", userId)
          .limit(1),
        client
          .from("class_capacity_requests")
          .select(
            "id,user_id,requested_slots,reason,status,granted_slots,allowance_before,allowance_after,decision_note,created_at,reviewed_at,notice_version",
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .order("id")
          .limit(10),
        selectAllRows<ClassRecord>(
          client,
          "classes",
          "id,main_beadle_id,title,code,section,term,semester,school_year,units,timezone,archived_at,revision,roster_revision,record_kind,term_start_month,term_end_month,delete_after,total_course_minutes",
          "created_at",
        ),
        selectAllRows<Enrollment>(
          client,
          "enrollments",
          "id,class_id,roster_name,linked_user_id,eligible_from,eligible_until,removed_at",
          "created_at",
        ),
        selectAllRows<JoinRequest>(
          client,
          "join_requests",
          "id,class_id,user_id,roster_name,state,revision,enrollment_id",
          "created_at",
        ),
        // Deliberately enumerate safe columns. Invitation hashes never reach the browser.
        selectAllRows<Invite>(
          client,
          "class_invites",
          "id,class_id,expires_at,revoked_at",
          "created_at",
        ),
        selectAllRows<SchedulePattern>(
          client,
          "class_schedule_patterns",
          "id,class_id,weekdays,start_time,end_time,position",
          "position",
        ),
        client.rpc("class_summaries"),
        client
          .from("beadle_contacts")
          .select("id,kind,value,visible,position")
          .eq("user_id", userId)
          .order("position"),
        client
          .from("privacy_consents")
          .select("notice_version,accepted_at")
          .eq("user_id", userId)
          .order("accepted_at", { ascending: false }),
      ]);
      if (
        [
          permission,
          accessOpen,
          applicationRes,
          capacityRes,
          classes,
          enrollments,
          requests,
          invites,
          patterns,
          summaries,
          contacts,
          consents,
        ].some((result) => result.error)
      ) {
        throw new Error(
          "Classes could not be loaded. Check your connection and try again. No change has been confirmed.",
        );
      }
      const acceptedNotices =
        (consents.data as { notice_version?: string }[] | null) ?? [];
      const consent =
        acceptedNotices.find(
          (row) => row.notice_version === PRIVACY_NOTICE_VERSION,
        ) ?? acceptedNotices[0];
      const managerAccessOpen =
        typeof accessOpen.data === "boolean" ? accessOpen.data : true;
      const manager = permission.data?.[0];
      const permissionEnabled = manager?.enabled === true;
      const canCreate =
        typeof activationData === "boolean"
          ? activationData && managerAccessOpen
          : permissionEnabled && managerAccessOpen;
      const appRow = Array.isArray(applicationRes.data)
        ? ((applicationRes.data[0] as BeadleApplication | undefined) ?? null)
        : ((applicationRes.data as BeadleApplication | null) ?? null);
      return {
        canCreate,
        managerAccess: {
          status: !manager ? "none" : permissionEnabled ? "active" : "suspended",
          classAllowance: manager?.class_allowance ?? DEFAULT_CLASS_ALLOWANCE,
          activatedAt: manager?.activated_at ?? null,
          responsibilityVersion: manager?.responsibility_version ?? null,
        },
        managerAccessOpen,
        application: appRow,
        capacityRequests: (capacityRes.data ?? []) as CapacityRequest[],
        classes: (classes.data ?? []) as ClassRecord[],
        enrollments: (enrollments.data ?? []) as Enrollment[],
        requests: (requests.data ?? []) as JoinRequest[],
        invites: (invites.data ?? []) as Invite[],
        patterns: (patterns.data ?? []) as SchedulePattern[],
        summaries: (Array.isArray(summaries.data)
          ? summaries.data
          : []) as ClassSummary[],
        contacts: (contacts.data ?? []) as BeadleContact[],
        consentVersion: consent?.notice_version ?? null,
      };
    },
    async command(action, input, operationId) {
      const { data, error } = await client.rpc("m2_command", {
        p_action: action,
        p_input: { ...input, operation_id: operationId },
      });
      if (error)
        throw new ClassCommandError(
          commandMessages.get(error.message) ??
            "The action was not confirmed. Check your connection and permission, then retry the same action or refresh to review current state.",
        );
      if (!data || typeof data !== "object")
        throw new Error(
          "The action returned no confirmation. Refresh before continuing.",
        );
      // An owner privacy erasure scrubbed this operation's receipt.
      if ((data as { erased?: unknown }).erased === true)
        throw new ClassCommandError(
          "This change was replaced by a privacy erasure. Refresh to load the current class.",
        );
      return data as CommandResult;
    },
  };
}
