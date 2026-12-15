import type { AttendanceData } from "./model";

export const MAX_ALLOWABLE_ABSENCES = 3;

export type AfIndicatorStatus = "within_limit" | "exceeded";

export interface AfIndicator {
  status: AfIndicatorStatus;
  absenceCount: number;
  excusedAbsenceCount: number;
  maxAllowableAbsences: number;
  exceeded: boolean;
}

export interface AfEnrollment {
  id: string;
  class_id?: string | null | undefined;
  eligible_from?: string | null | undefined;
  eligible_until?: string | null | undefined;
}

export const AF_REVIEW_DISCLAIMER =
  "Beadles++ flags a student for AF review after 4 published absences in a class, including excused absences. Late marks do not count. Your professor determines the final attendance outcome.";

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

function buildAfIndicatorFromCounts(
  absenceCount: number,
  excusedAbsenceCount: number,
): AfIndicator {
  // Universal rule: up to 3 allowable absences (including excused); 4+ meetings missed flags AF candidate.
  const exceeded = absenceCount > MAX_ALLOWABLE_ABSENCES;

  return {
    status: exceeded ? "exceeded" : "within_limit",
    absenceCount,
    excusedAbsenceCount,
    maxAllowableAbsences: MAX_ALLOWABLE_ABSENCES,
    exceeded,
  };
}

interface PreparedAfAttendance {
  eligibleSessions: {
    id: string;
    class_id: string;
    local_date: string;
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
    eligibleSessions.push({
      id: session.id,
      class_id: session.class_id,
      local_date: session.local_date,
      hasSnapshots: sessionsWithSnapshots.has(session.id),
    });
  }

  return { eligibleSessions, snapshotKeys, recordsByKey };
}

function computePreparedEnrollmentAf(
  prepared: PreparedAfAttendance,
  enrollment: AfEnrollment,
): AfIndicator {
  let absenceCount = 0;
  let excusedAbsenceCount = 0;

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
      absenceCount += 1;
      if (record.excused) {
        excusedAbsenceCount += 1;
      }
    }
  }

  return buildAfIndicatorFromCounts(absenceCount, excusedAbsenceCount);
}

export function computeEnrollmentAfIndicator({
  attendance,
  enrollment,
}: {
  attendance: AttendanceData;
  enrollment: AfEnrollment;
}): AfIndicator {
  const prepared = prepareAfAttendance(attendance);
  return computePreparedEnrollmentAf(prepared, enrollment);
}

export function computeClassAfIndicators({
  attendance,
  enrollments,
}: {
  attendance: AttendanceData;
  enrollments: readonly AfEnrollment[];
}): Map<string, AfIndicator> {
  const prepared = prepareAfAttendance(attendance);
  const results = new Map<string, AfIndicator>();
  for (const enrollment of enrollments) {
    results.set(
      enrollment.id,
      computePreparedEnrollmentAf(prepared, enrollment),
    );
  }
  return results;
}

export function computeEmptyAfIndicator(): AfIndicator {
  return buildAfIndicatorFromCounts(0, 0);
}
