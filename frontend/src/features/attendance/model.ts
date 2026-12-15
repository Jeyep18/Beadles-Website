import type { SchedulePattern } from "@/features/classes/gateway";
import type { ContactKind, Modality } from "@/features/classes/model";

export type Mark = "P" | "A" | "L";
export const markLabels = { P: "Present", A: "Absent", L: "Late" } satisfies Record<Mark, string>;
export type Marks = Record<string, Mark>;
export interface Meeting {
  id: string;
  class_id: string;
  local_date: string;
  scheduled_time: string;
  scheduled_start: string;
  duration_minutes: number;
  state: "draft" | "published" | "cancelled";
  revision: number;
  cancellation_reason: string | null;
  /** V3. Null on legacy sessions created before the V3 migration. */
  modality?: Modality | null;
  /** V3. Null for make-up meetings and legacy sessions. */
  pattern_id?: string | null;
}
export interface RosterRow {
  id: string;
  name: string;
}
export interface Draft {
  session_id: string;
  revision: number;
  base_revision: number;
  roster_revision: number;
  roster: RosterRow[];
  marks: Marks;
  saved_at: string;
  retired_at: string | null;
}
export interface AttendanceRecord {
  session_id: string;
  enrollment_id: string;
  mark: Mark;
  /** True when the beadle verified an excuse for an Absent record. Still counts as Absent in metrics. */
  excused?: boolean;
  /** Optional legacy field; UI and exports read only the boolean excused status. */
  excuse_reason?: string | null;
}
export interface Correction {
  id: string;
  session_id: string;
  enrollment_id: string;
  before_mark: Mark;
  after_mark: Mark;
  actor_id: string;
  changed_at: string;
  reason: string;
  revision: number;
}
export interface Contact {
  contact: string;
  approved_at: string;
  revision: number;
}
export interface AttendanceData {
  serverTime: string;
  sessions: Meeting[];
  drafts: Draft[];
  records: AttendanceRecord[];
  corrections: Correction[];
  snapshots: {
    session_id: string;
    enrollment_id: string;
    roster_name: string;
  }[];
  /** Legacy per-class contact. V3 screens use `contacts`. */
  contact: Contact | null;
  /** V3: the class manager's contacts marked visible to students. */
  contacts?: { kind: ContactKind; value: string }[];
  /** V3: the class's schedule patterns. */
  patterns?: SchedulePattern[];
  rosterRevision: number;
  enrollments: {
    id: string;
    roster_name: string;
    eligible_from: string;
    eligible_until: string | null;
  }[];
}
export function totals(marks: Marks) {
  const result = { P: 0, A: 0, L: 0 };
  for (const mark of Object.values(marks)) result[mark]++;
  return result;
}
// Called only for an explicitly observed arrival, never on a clock tick.
export function observedArrival(minutes: number): Mark {
  if (!Number.isFinite(minutes) || minutes < 0)
    throw new Error("Enter nonnegative observed minutes.");
  return minutes <= 15 ? "P" : "L";
}
const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFormatter = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
export function localToday(now = new Date()) {
  return dateFormatter.format(now);
}
export function localTime(value: string) {
  return timeFormatter.format(new Date(value));
}
const clockFormatter = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  hour: "numeric",
  minute: "2-digit",
});
/** Short status time, such as "9:20 AM". Use localTime where seconds matter. */
export function localClock(value: string) {
  return clockFormatter.format(new Date(value));
}
export function issueDetails(title: string, meeting: Meeting, mark: string) {
  return `${title}\nMeeting ${meeting.id}\n${meeting.local_date} ${meeting.scheduled_time} Asia/Manila\nPublished revision ${meeting.revision}\nMy recorded attendance: ${mark}\nPlease check my attendance. My observation/details: `;
}
