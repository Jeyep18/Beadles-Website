import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  computeEmptyAfIndicator,
  computeEnrollmentAfIndicator,
  isEnrollmentEligibleOnDate,
  type AfEnrollment,
  type AfIndicator,
} from "@/features/attendance/af-threshold";
import { formatMeetingTime } from "@/features/attendance/mark-display";
import {
  localToday,
  markLabels,
  type AttendanceData,
  type Correction,
  type Mark,
  type Meeting,
} from "@/features/attendance/model";
import type {
  ClassRecord,
  Enrollment,
  SchedulePattern,
  WorkspaceData,
} from "@/features/classes/gateway";
import {
  formatSchoolYear,
  formatTime,
  minutesOf,
  semesterLabels,
  type ContactKind,
} from "@/features/classes/model";
import { patternsFor } from "@/features/classes/queries";

export type StudentStatus = Mark | "Cancelled" | "Unknown";

export interface StudentMeetingEntry {
  meeting: Meeting;
  status: StudentStatus;
  excused: boolean;
  corrections: Correction[];
  onSnapshot: boolean;
}

export interface StudentMetrics {
  attendanceRate: string;
  present: number;
  absent: number;
  late: number;
  meetingsHeld: number;
  markedMeetings: number;
}

export interface StudentContactRow {
  kind: ContactKind;
  value: string;
}

export interface StudentProjection {
  entries: StudentMeetingEntry[];
  byDate: Map<string, StudentMeetingEntry[]>;
  flaggedEntries: StudentMeetingEntry[];
  metrics: StudentMetrics;
  afIndicator: AfIndicator;
  hasUnknown: boolean;
  contacts: StudentContactRow[];
  legacyContact: string | null;
}

const STATUS_PRIORITY: Record<StudentStatus, number> = {
  A: 5,
  Unknown: 4,
  L: 3,
  P: 2,
  Cancelled: 1,
};

export const studentStatusLabels: Record<StudentStatus, string> = {
  P: markLabels.P,
  A: markLabels.A,
  L: markLabels.L,
  Cancelled: "Cancelled",
  Unknown: "Unknown",
};

function isEligibleOnDate(localDate: string, enrollments: Enrollment[]) {
  if (enrollments.length === 0) return true;
  return enrollments.some((row) => {
    const afterStart =
      !row.eligible_from ||
      row.eligible_from === "-infinity" ||
      row.eligible_from <= localDate;
    const beforeEnd =
      !row.eligible_until ||
      row.eligible_until === "infinity" ||
      localDate <= row.eligible_until;
    return afterStart && beforeEnd;
  });
}

function resolveAllowedEnrollmentIds(
  userId: string,
  classId: string,
  classesData: WorkspaceData | undefined,
  attendanceData: AttendanceData,
): { allowedIds: Set<string>; viewerEligibleFallback: boolean; linkedRows: Enrollment[] } {
  const classEnrollments = (classesData?.enrollments ?? []).filter(
    (row) => row.class_id === classId,
  );
  const linkedRows = classEnrollments.filter(
    (row) => row.linked_user_id === userId,
  );

  if (linkedRows.length > 0) {
    return {
      allowedIds: new Set(linkedRows.map((row) => row.id)),
      viewerEligibleFallback: true,
      linkedRows,
    };
  }

  // If class enrollments were loaded and none link to this user, never expose other rows.
  if (classEnrollments.length > 0) {
    return { allowedIds: new Set(), viewerEligibleFallback: false, linkedRows: [] };
  }

  if (attendanceData.enrollments.length === 1 && attendanceData.enrollments[0]) {
    return {
      allowedIds: new Set([attendanceData.enrollments[0].id]),
      viewerEligibleFallback: true,
      linkedRows: [],
    };
  }

  if (attendanceData.enrollments.length > 1) {
    return { allowedIds: new Set(), viewerEligibleFallback: false, linkedRows: [] };
  }

  const distinctIds = new Set<string>();
  for (const rec of attendanceData.records) distinctIds.add(rec.enrollment_id);
  for (const snap of attendanceData.snapshots) distinctIds.add(snap.enrollment_id);

  if (distinctIds.size <= 1) {
    return {
      allowedIds: distinctIds,
      viewerEligibleFallback: true,
      linkedRows: [],
    };
  }

  return { allowedIds: new Set(), viewerEligibleFallback: false, linkedRows: [] };
}

function resolveTotalCourseMinutesOption(
  classId: string,
  classesData: WorkspaceData | undefined,
  totalCourseMinutes?:
    | number
    | null
    | { totalCourseMinutes?: number | null | undefined },
): number | null {
  if (typeof totalCourseMinutes === "number" || totalCourseMinutes === null) {
    return totalCourseMinutes;
  }
  if (
    totalCourseMinutes &&
    typeof totalCourseMinutes === "object" &&
    "totalCourseMinutes" in totalCourseMinutes &&
    totalCourseMinutes.totalCourseMinutes !== undefined
  ) {
    return totalCourseMinutes.totalCourseMinutes ?? null;
  }
  const classRow = classesData?.classes.find((row) => row.id === classId);
  return classRow?.total_course_minutes ?? null;
}

/**
 * Computes strictly the signed-in student's own published/cancelled history.
 * Never reads drafts, other students' snapshots/marks, or class-wide counts.
 */
export function resolveStudentProjection(
  userId: string,
  classId: string,
  classesData: WorkspaceData | undefined,
  attendanceData: AttendanceData,
  totalCourseMinutes?:
    | number
    | null
    | { totalCourseMinutes?: number | null | undefined },
): StudentProjection {
  const serverNow = Date.parse(attendanceData.serverTime);
  const { allowedIds, viewerEligibleFallback, linkedRows } =
    resolveAllowedEnrollmentIds(userId, classId, classesData, attendanceData);
  const resolvedTotalCourseMinutes = resolveTotalCourseMinutesOption(
    classId,
    classesData,
    totalCourseMinutes,
  );

  const ownSnapshots = attendanceData.snapshots.filter((row) =>
    allowedIds.has(row.enrollment_id),
  );
  const ownRecords = attendanceData.records.filter((row) =>
    allowedIds.has(row.enrollment_id),
  );
  const ownCorrections = attendanceData.corrections.filter((row) =>
    allowedIds.has(row.enrollment_id),
  );

  const ownEnrollments: AfEnrollment[] = [...allowedIds].map((id) => {
    const fromLinked = linkedRows.find((row) => row.id === id);
    if (fromLinked) return fromLinked;
    const fromAttendance = attendanceData.enrollments.find(
      (row) => row.id === id,
    );
    if (fromAttendance) {
      return {
        id: fromAttendance.id,
        class_id: classId,
        eligible_from: fromAttendance.eligible_from,
        eligible_until: fromAttendance.eligible_until,
      };
    }
    return {
      id,
      class_id: classId,
      eligible_from: "-infinity",
      eligible_until: null,
    };
  });

  const ownScopedAttendance: AttendanceData = {
    ...attendanceData,
    sessions: attendanceData.sessions.filter(
      (session) => !session.class_id || session.class_id === classId,
    ),
    drafts: [],
    records: ownRecords,
    corrections: ownCorrections,
    snapshots: ownSnapshots,
  };

  let afIndicator: AfIndicator;
  if (ownEnrollments.length === 0) {
    afIndicator = computeEmptyAfIndicator(resolvedTotalCourseMinutes);
  } else if (ownEnrollments.length === 1 && ownEnrollments[0]) {
    afIndicator = computeEnrollmentAfIndicator({
      attendance: ownScopedAttendance,
      enrollment: ownEnrollments[0],
      totalCourseMinutes: resolvedTotalCourseMinutes,
    });
  } else {
    // Deduplicate per session if the student has multiple own enrollments
    const synthId = "__own_student__";
    const dedupedRecords: AttendanceData["records"] = [];
    for (const session of ownScopedAttendance.sessions) {
      const matching = ownEnrollments
        .filter((enr) => isEnrollmentEligibleOnDate(enr, session.local_date))
        .map((enr) =>
          ownRecords.find(
            (rec) => rec.session_id === session.id && rec.enrollment_id === enr.id,
          ),
        )
        .find((rec) => rec?.mark === "A");
      if (matching) {
        dedupedRecords.push({
          session_id: session.id,
          enrollment_id: synthId,
          mark: "A",
          ...(matching.excused ? { excused: true } : {}),
        });
      }
    }
    afIndicator = computeEnrollmentAfIndicator({
      attendance: {
        ...ownScopedAttendance,
        records: dedupedRecords,
        snapshots: [],
      },
      enrollment: {
        id: synthId,
        class_id: classId,
        eligible_from: "-infinity",
        eligible_until: null,
      },
      totalCourseMinutes: resolvedTotalCourseMinutes,
    });
  }

  const visibleSessions = attendanceData.sessions
    .filter((session) => {
      if (session.class_id && session.class_id !== classId) return false;
      if (session.state === "draft") return false;
      if (
        !Number.isNaN(serverNow) &&
        new Date(session.scheduled_start).getTime() > serverNow
      ) {
        return false;
      }

      const sessionHasAnySnapshot = attendanceData.snapshots.some(
        (snap) => snap.session_id === session.id,
      );
      const inOwnSnapshot = ownSnapshots.some(
        (snap) => snap.session_id === session.id,
      );
      const hasOwnRecord = ownRecords.some(
        (rec) => rec.session_id === session.id,
      );

      if (inOwnSnapshot || hasOwnRecord) return true;
      if (sessionHasAnySnapshot) return false;

      return (
        viewerEligibleFallback && isEligibleOnDate(session.local_date, linkedRows)
      );
    })
    .sort((a, b) => {
      const dateCmp = b.local_date.localeCompare(a.local_date);
      if (dateCmp !== 0) return dateCmp;
      return b.scheduled_time.localeCompare(a.scheduled_time);
    });

  let present = 0;
  let absent = 0;
  let late = 0;
  let meetingsHeld = 0;
  let hasUnknown = false;

  const entries: StudentMeetingEntry[] = visibleSessions.map((meeting) => {
    const record = ownRecords.find((row) => row.session_id === meeting.id);
    const inOwnSnapshot =
      ownSnapshots.some((row) => row.session_id === meeting.id) ||
      Boolean(record) ||
      meeting.state === "published";

    let status: StudentStatus;
    if (meeting.state === "cancelled") {
      status = "Cancelled";
    } else if (record) {
      status = record.mark;
      if (record.mark === "P") present++;
      else if (record.mark === "A") absent++;
      else if (record.mark === "L") late++;
    } else {
      status = "Unknown";
      hasUnknown = true;
    }

    if (meeting.state === "published" && inOwnSnapshot) {
      meetingsHeld++;
    }

    const corrections = ownCorrections.filter(
      (row) => row.session_id === meeting.id,
    );

    return {
      meeting,
      status,
      excused: Boolean(record?.mark === "A" && record.excused),
      corrections,
      onSnapshot: meeting.state === "published" && inOwnSnapshot,
    };
  });

  const markedMeetings = present + absent + late;
  const attendanceRate =
    markedMeetings === 0
      ? "—"
      : `${Math.round(((present + late) / markedMeetings) * 100)}%`;

  const byDate = new Map<string, StudentMeetingEntry[]>();
  // Store chronological order within a single calendar day
  for (const entry of [...entries].reverse()) {
    const key = entry.meeting.local_date;
    const list = byDate.get(key);
    if (list) list.push(entry);
    else byDate.set(key, [entry]);
  }

  const flaggedEntries = entries.filter(
    (entry) =>
      entry.status === "A" ||
      entry.status === "L" ||
      entry.status === "Unknown",
  );

  const contacts = (attendanceData.contacts ?? [])
    .map((item) => ({ kind: item.kind, value: item.value.trim() }))
    .filter((item) => item.value.length > 0);

  const legacyContactRaw = attendanceData.contact?.contact.trim() ?? "";
  const legacyContact = legacyContactRaw.length > 0 ? legacyContactRaw : null;

  return {
    entries,
    byDate,
    flaggedEntries,
    metrics: {
      attendanceRate,
      present,
      absent,
      late,
      meetingsHeld,
      markedMeetings,
    },
    afIndicator,
    hasUnknown,
    contacts,
    legacyContact,
  };
}

export function primaryDayStatus(
  dayEntries: readonly StudentMeetingEntry[],
): StudentStatus {
  const first = dayEntries[0];
  if (!first) return "Unknown";
  let best = first.status;
  for (const entry of dayEntries) {
    if (STATUS_PRIORITY[entry.status] > STATUS_PRIORITY[best]) {
      best = entry.status;
    }
  }
  return best;
}

export function needsContactPrompt(status: StudentStatus): boolean {
  return status === "A" || status === "L" || status === "Unknown";
}

export function formatClassSubtitle(cls: ClassRecord): string {
  const semesterPart = cls.semester
    ? `${semesterLabels[cls.semester]}${cls.school_year ? ` ${formatSchoolYear(cls.school_year)}` : ""}`
    : cls.term.trim();
  return [cls.code.trim(), cls.section.trim(), semesterPart]
    .filter(Boolean)
    .join(" · ");
}

export function resolveSchedulePatterns(
  classesData: WorkspaceData | undefined,
  attendanceData: AttendanceData | undefined,
  classId: string,
): SchedulePattern[] {
  const fromClasses = classesData ? patternsFor(classesData, classId) : [];
  if (fromClasses.length > 0) return fromClasses;
  return [...(attendanceData?.patterns ?? [])]
    .filter((pattern) => !pattern.class_id || pattern.class_id === classId)
    .sort((a, b) => a.position - b.position);
}

export function formatMeetingTimeRange(meeting: Meeting): string {
  const start = formatMeetingTime(meeting.scheduled_time);
  if (
    meeting.duration_minutes > 0 &&
    /^\d{1,2}:\d{2}/.test(meeting.scheduled_time.trim())
  ) {
    const endTotal =
      (minutesOf(meeting.scheduled_time) + meeting.duration_minutes) % 1440;
    const hh = String(Math.floor(endTotal / 60)).padStart(2, "0");
    const mm = String(endTotal % 60).padStart(2, "0");
    return `${start}–${formatTime(`${hh}:${mm}`)}`;
  }
  return start;
}

export function parseLocalDate(localDate: string): Date {
  const parts = localDate.split("-").map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  return new Date(year, month - 1, day);
}

export function defaultCalendarMonth(
  entries: readonly StudentMeetingEntry[],
  serverTime?: string | undefined,
): Date {
  const latest = entries[0]?.meeting.local_date;
  if (latest && /^\d{4}-\d{2}-\d{2}$/.test(latest)) {
    return startOfMonth(parseLocalDate(latest));
  }
  const parsedServer = serverTime ? new Date(serverTime) : undefined;
  const todayStr =
    parsedServer && !Number.isNaN(parsedServer.getTime())
      ? localToday(parsedServer)
      : localToday();
  return startOfMonth(parseLocalDate(todayStr));
}

export interface CalendarCell {
  date: Date;
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function buildMonthGrid(monthDate: Date, todayKey: string): CalendarCell[] {
  const monthStart = startOfMonth(monthDate);
  const monthEnd = endOfMonth(monthStart);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  return eachDayOfInterval({ start: gridStart, end: gridEnd }).map((date) => {
    const dateKey = format(date, "yyyy-MM-dd");
    return {
      date,
      dateKey,
      dayNumber: date.getDate(),
      inCurrentMonth: isSameMonth(date, monthStart),
      isToday: dateKey === todayKey,
    };
  });
}

export function shiftMonth(monthDate: Date, delta: -1 | 1): Date {
  return delta < 0 ? subMonths(monthDate, 1) : addMonths(monthDate, 1);
}

export type ContactAction =
  | { type: "link"; href: string; external: boolean }
  | { type: "copy" };

function parseSafeHttpUrl(raw: string): string | null {
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveContactAction(
  kind: ContactKind,
  rawValue: string,
): ContactAction {
  const value = rawValue.trim();
  const directUrl = parseSafeHttpUrl(value);
  if (directUrl) {
    return { type: "link", href: directUrl, external: true };
  }

  switch (kind) {
    case "mobile": {
      const cleaned = value.replace(/[^\d+]/g, "");
      if (/\d/.test(cleaned)) {
        return { type: "link", href: `tel:${cleaned}`, external: false };
      }
      return { type: "copy" };
    }
    case "email": {
      const cleaned = value.replace(/^mailto:/i, "").trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
        return { type: "link", href: `mailto:${cleaned}`, external: false };
      }
      return { type: "copy" };
    }
    case "facebook": {
      if (/^(?:www\.)?(?:facebook\.com|fb\.com)\/\S+$/i.test(value)) {
        return { type: "link", href: `https://${value}`, external: true };
      }
      if (/^@?[A-Za-z0-9.]{3,60}$/.test(value)) {
        const handle = value.replace(/^@/, "");
        return {
          type: "link",
          href: `https://www.facebook.com/${handle}`,
          external: true,
        };
      }
      return { type: "copy" };
    }
    case "messenger": {
      if (/^(?:www\.)?(?:m\.me|messenger\.com)\/\S+$/i.test(value)) {
        return { type: "link", href: `https://${value}`, external: true };
      }
      if (/^@?[A-Za-z0-9._-]{3,60}$/.test(value)) {
        const handle = value.replace(/^@/, "");
        return {
          type: "link",
          href: `https://m.me/${handle}`,
          external: true,
        };
      }
      return { type: "copy" };
    }
    case "other": {
      return { type: "copy" };
    }
  }
}
