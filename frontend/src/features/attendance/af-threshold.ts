import type { AttendanceData } from "./model";

export type AfIndicatorStatus = "unavailable" | "within_limit" | "exceeded";

export interface AfIndicator {
  status: AfIndicatorStatus;
  absenceMinutes: number;
  excusedAbsenceMinutes: number;
  totalCourseMinutes: number | null;
  maxAllowedMinutes: number | null;
  percentOfCourse: number | null;
  exceeded: boolean;
}

export interface AfEnrollment {
  id: string;
  class_id?: string | null | undefined;
  eligible_from?: string | null | undefined;
  eligible_until?: string | null | undefined;
}

export const AF_REVIEW_DISCLAIMER =
  "Attendance indicator for review only. The course professor decides the final grade and may lift an AF on valid grounds outside Beadles++.";

export function isEnrollmentEligibleOnDate(
  enrollment: Pick<AfEnrollment, "eligible_from" | "eligible_until">,
  localDate: string,
): boolean {
  const from = enrollment.eligible_from;
  if (from === "infinity") return false;
  const afterStart = !from || from === "-infinity" || from <= localDate;

  const until = enrollment.eligible_until;
  if (until === "-infinity") return false;
  const beforeEnd = !until || until === "infinity" || localDate <= until;

  return afterStart && beforeEnd;
}

function normalizeTotalCourseMinutes(
  value: number | null | undefined,
): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  const truncated = Math.trunc(value);
  return truncated > 0 ? truncated : null;
}

function buildAfIndicatorFromMinutes(
  absenceMinutes: number,
  excusedAbsenceMinutes: number,
  totalCourseMinutes: number | null | undefined,
): AfIndicator {
  const validTotal = normalizeTotalCourseMinutes(totalCourseMinutes);
  if (validTotal === null) {
    return {
      status: "unavailable",
      absenceMinutes,
      excusedAbsenceMinutes,
      totalCourseMinutes: null,
      maxAllowedMinutes: null,
      percentOfCourse: null,
      exceeded: false,
    };
  }

  // Exact integer math: flag AF only when absenceMinutes strictly exceeds 20% of totalCourseMinutes.
  const exceeded = absenceMinutes * 5 > validTotal;

  return {
    status: exceeded ? "exceeded" : "within_limit",
    absenceMinutes,
    excusedAbsenceMinutes,
    totalCourseMinutes: validTotal,
    maxAllowedMinutes: validTotal / 5,
    percentOfCourse: (absenceMinutes / validTotal) * 100,
    exceeded,
  };
}

interface PreparedAfAttendance {
  eligibleSessions: {
    id: string;
    class_id: string;
    local_date: string;
    durationMinutes: number;
    hasSnapshots: boolean;
  }[];
  snapshotKeys: Set<string>;
  recordsByKey: Map<string, { mark: "P" | "A" | "L"; excused: boolean }>;
}

function prepareAfAttendance(attendance: AttendanceData): PreparedAfAttendance {
  const serverNow = Date.parse(attendance.serverTime);
  const hasValidServerNow = !Number.isNaN(serverNow);

  const sessionsWithSnapshots = new Set<string>();
  const snapshotKeys = new Set<string>();
  for (const snap of attendance.snapshots) {
    sessionsWithSnapshots.add(snap.session_id);
    snapshotKeys.add(`${snap.session_id}:${snap.enrollment_id}`);
  }

  const recordsByKey = new Map<
    string,
    { mark: "P" | "A" | "L"; excused: boolean }
  >();
  for (const rec of attendance.records) {
    recordsByKey.set(`${rec.session_id}:${rec.enrollment_id}`, {
      mark: rec.mark,
      excused: Boolean(rec.mark === "A" && rec.excused),
    });
  }

  const eligibleSessions: PreparedAfAttendance["eligibleSessions"] = [];
  for (const session of attendance.sessions) {
    if (session.state !== "published") continue;
    if (hasValidServerNow) {
      const scheduledMs = Date.parse(session.scheduled_start);
      if (!Number.isNaN(scheduledMs) && scheduledMs > serverNow) {
        continue;
      }
    }
    const durationMinutes =
      Number.isFinite(session.duration_minutes) && session.duration_minutes > 0
        ? Math.trunc(session.duration_minutes)
        : 0;
    eligibleSessions.push({
      id: session.id,
      class_id: session.class_id,
      local_date: session.local_date,
      durationMinutes,
      hasSnapshots: sessionsWithSnapshots.has(session.id),
    });
  }

  return { eligibleSessions, snapshotKeys, recordsByKey };
}

function computePreparedEnrollmentAf(
  prepared: PreparedAfAttendance,
  enrollment: AfEnrollment,
  totalCourseMinutes: number | null | undefined,
): AfIndicator {
  let absenceMinutes = 0;
  let excusedAbsenceMinutes = 0;

  for (const session of prepared.eligibleSessions) {
    if (
      enrollment.class_id &&
      session.class_id &&
      enrollment.class_id !== session.class_id
    ) {
      continue;
    }
    if (!isEnrollmentEligibleOnDate(enrollment, session.local_date)) {
      continue;
    }

    const key = `${session.id}:${enrollment.id}`;
    const record = prepared.recordsByKey.get(key);
    const inSnapshot = prepared.snapshotKeys.has(key);

    if (session.hasSnapshots && !inSnapshot && !record) {
      continue;
    }

    if (record?.mark === "A") {
      absenceMinutes += session.durationMinutes;
      if (record.excused) {
        excusedAbsenceMinutes += session.durationMinutes;
      }
    }
  }

  return buildAfIndicatorFromMinutes(
    absenceMinutes,
    excusedAbsenceMinutes,
    totalCourseMinutes,
  );
}

export function computeEnrollmentAfIndicator({
  attendance,
  enrollment,
  totalCourseMinutes,
}: {
  attendance: AttendanceData;
  enrollment: AfEnrollment;
  totalCourseMinutes: number | null | undefined;
}): AfIndicator {
  const prepared = prepareAfAttendance(attendance);
  return computePreparedEnrollmentAf(prepared, enrollment, totalCourseMinutes);
}

export function computeClassAfIndicators({
  attendance,
  enrollments,
  totalCourseMinutes,
}: {
  attendance: AttendanceData;
  enrollments: readonly AfEnrollment[];
  totalCourseMinutes: number | null | undefined;
}): Map<string, AfIndicator> {
  const prepared = prepareAfAttendance(attendance);
  const result = new Map<string, AfIndicator>();
  for (const enrollment of enrollments) {
    result.set(
      enrollment.id,
      computePreparedEnrollmentAf(prepared, enrollment, totalCourseMinutes),
    );
  }
  return result;
}

export function computeEmptyAfIndicator(
  totalCourseMinutes: number | null | undefined,
): AfIndicator {
  return buildAfIndicatorFromMinutes(0, 0, totalCourseMinutes);
}
