import {
  totals,
  type AttendanceData,
  type Meeting,
} from "@/features/attendance/model";
import type {
  ClassRecord,
  SchedulePattern,
} from "@/features/classes/gateway";
import { formatSchoolYear, semesterLabels } from "@/features/classes/model";

const sessionStateOrder: Record<Meeting["state"], number> = {
  draft: 0,
  published: 1,
  cancelled: 2,
};

export function classSubtitle(cls: ClassRecord): string {
  const term =
    cls.semester && cls.school_year
      ? `${semesterLabels[cls.semester]} ${formatSchoolYear(cls.school_year)}`
      : cls.term;
  const parts = [cls.code, cls.section, term];
  if (cls.units != null) {
    parts.push(`${cls.units} ${cls.units === 1 ? "unit" : "units"}`);
  }
  return parts.filter(Boolean).join(" · ");
}

export function compareMeetings(a: Meeting, b: Meeting): number {
  const stateDiff = sessionStateOrder[a.state] - sessionStateOrder[b.state];
  if (stateDiff !== 0) return stateDiff;
  const dateDiff = b.local_date.localeCompare(a.local_date);
  if (dateDiff !== 0) return dateDiff;
  return b.scheduled_time.localeCompare(a.scheduled_time);
}

export function meetingCounts(data: AttendanceData, session: Meeting) {
  if (session.state === "draft") {
    const draft = data.drafts.find((d) => d.session_id === session.id);
    return draft ? totals(draft.marks) : null;
  }
  if (session.state === "published") {
    const map: Record<string, "P" | "A" | "L"> = {};
    for (const record of data.records) {
      if (record.session_id === session.id) {
        map[record.enrollment_id] = record.mark;
      }
    }
    return totals(map);
  }
  return null;
}

export function publishedStudentCounts(
  attendance: AttendanceData | undefined,
): Map<string, { A: number; L: number }> {
  const map = new Map<string, { A: number; L: number }>();
  if (!attendance) return map;
  const publishedIds = new Set(
    attendance.sessions
      .filter((session) => session.state === "published")
      .map((session) => session.id),
  );
  for (const record of attendance.records) {
    if (!publishedIds.has(record.session_id)) continue;
    if (record.mark !== "A" && record.mark !== "L") continue;
    const entry = map.get(record.enrollment_id) ?? { A: 0, L: 0 };
    entry[record.mark] += 1;
    map.set(record.enrollment_id, entry);
  }
  return map;
}

export function classPatterns(
  workspacePatterns: readonly SchedulePattern[] | undefined,
  attendancePatterns: readonly SchedulePattern[] | undefined,
  classId: string,
): SchedulePattern[] {
  const fromClass = (workspacePatterns ?? [])
    .filter((pattern) => pattern.class_id === classId)
    .sort((a, b) => a.position - b.position);
  if (fromClass.length > 0) return fromClass;
  return [...(attendancePatterns ?? [])]
    .filter((pattern) => pattern.class_id === classId)
    .sort((a, b) => a.position - b.position);
}
