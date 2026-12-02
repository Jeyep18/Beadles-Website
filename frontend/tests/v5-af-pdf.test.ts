import { afterEach, describe, expect, it } from "vitest";
import {
  computeClassAfIndicators,
  computeEnrollmentAfIndicator,
} from "@/features/attendance/af-threshold";
import type { AttendanceData, Meeting } from "@/features/attendance/model";
import {
  buildAttendanceReport,
  dismissPdfNotice,
  generateAttendancePdfBlob,
  hasDismissedPdfNotice,
  resetPdfNoticeDismissal,
} from "@/features/attendance/report-pdf";
import type { ClassRecord } from "@/features/classes/gateway";
import {
  computeDeletionDate,
  formatCalendarDate,
  formatMinutesAsHours,
  parseCourseHoursToMinutes,
  PDF_NOTICE_VERSION,
  validateTermMonths,
} from "@/features/classes/model";

const sampleClass: ClassRecord = {
  id: "cls-1",
  main_beadle_id: "beadle-1",
  title: "Automata 1",
  code: "CSMC313",
  section: "ZC32Am",
  term: "First semester 2026-2027",
  semester: "first",
  school_year: "2026-2027",
  units: 3,
  timezone: "Asia/Manila",
  archived_at: null,
  revision: 1,
  roster_revision: 1,
  record_kind: "real",
  term_start_month: "2026-08-01",
  term_end_month: "2026-12-01",
  delete_after: "2027-03-31",
  total_course_minutes: 3240, // 54 hours -> exact 20% = 648 minutes (10.8 h)
};

function makeMeeting(overrides: Partial<Meeting>): Meeting {
  return {
    id: "sess-1",
    class_id: "cls-1",
    local_date: "2026-11-10",
    scheduled_time: "09:00:00",
    scheduled_start: "2026-11-10T01:00:00Z",
    duration_minutes: 90,
    state: "published",
    revision: 2,
    cancellation_reason: null,
    modality: "f2f",
    pattern_id: null,
    ...overrides,
  };
}

describe("V5 retention date & course-hours helpers", () => {
  it("computes December-to-March, non-leap, and leap-year deletion dates accurately", () => {
    expect(computeDeletionDate("2026-12")).toBe("2027-03-31");
    expect(computeDeletionDate("2026-11")).toBe("2027-02-28");
    expect(computeDeletionDate("2027-11")).toBe("2028-02-29");
    expect(computeDeletionDate("2026-08")).toBe("2026-11-30");
    expect(formatCalendarDate("2027-03-31")).toBe("March 31, 2027");
  });

  it("validates December-crossing semester ordering and 12-month cap", () => {
    expect(validateTermMonths("2026-08", "2026-12")).toBeNull();
    expect(validateTermMonths("2026-10", "2027-02")).toBeNull();
    expect(validateTermMonths("2026-06", "2026-06")).toBeNull();
    expect(validateTermMonths("2027-01", "2026-12")).toBeTruthy();
    expect(validateTermMonths("2026-01", "2027-02")).toBeTruthy();
  });

  it("parses optional course hours into exact integer minutes", () => {
    expect(parseCourseHoursToMinutes("")).toEqual({ minutes: null, error: null });
    expect(parseCourseHoursToMinutes("54")).toEqual({ minutes: 3240, error: null });
    expect(parseCourseHoursToMinutes("54.5")).toEqual({ minutes: 3270, error: null });
    expect(parseCourseHoursToMinutes("0.5").error).toBeTruthy();
    expect(parseCourseHoursToMinutes("501").error).toBeTruthy();
    expect(formatMinutesAsHours(648)).toBe("10.8 h");
  });
});

describe("V5 AF threshold calculation (>20% exact integer math)", () => {
  const baseEnrollment = {
    id: "enr-1",
    class_id: "cls-1",
    eligible_from: "2026-08-01",
    eligible_until: "2026-12-31",
  };

  it("handles below 20%, exact 20% (no float drift), and strictly above 20% with variable durations, Excused, Late, cancellations, drafts, future meetings, eligibility bounds, and corrections", () => {
    const sessions: Meeting[] = [
      // Eligible published absences totaling 648 minutes (exact 20% of 3240):
      makeMeeting({ id: "s1", local_date: "2026-09-01", duration_minutes: 180 }), // A (unexcused)
      makeMeeting({ id: "s2", local_date: "2026-09-08", duration_minutes: 180 }), // A (excused -> MUST count!)
      makeMeeting({ id: "s3", local_date: "2026-09-15", duration_minutes: 288 }), // A (unexcused) -> 180+180+288 = 648m = exact 20.0%
      // Non-counted meetings:
      makeMeeting({ id: "s-late", local_date: "2026-09-22", duration_minutes: 180 }), // L -> 0 absence mins
      makeMeeting({ id: "s-cancel", local_date: "2026-09-29", duration_minutes: 180, state: "cancelled" }), // cancelled
      makeMeeting({ id: "s-draft", local_date: "2026-10-06", duration_minutes: 180, state: "draft" }), // draft
      makeMeeting({
        id: "s-future",
        local_date: "2026-12-20",
        scheduled_start: "2026-12-20T01:00:00Z",
        duration_minutes: 180,
        state: "published",
      }), // future relative to serverTime
      makeMeeting({ id: "s-pre-elig", local_date: "2026-07-15", duration_minutes: 180 }), // before eligible_from
      makeMeeting({ id: "s-extra", local_date: "2026-10-13", duration_minutes: 1 }), // P initially, then corrected to A -> 649m > 20%!
    ];

    const attendance: AttendanceData = {
      serverTime: "2026-12-02T08:00:00Z",
      sessions,
      drafts: [],
      snapshots: sessions.map((s) => ({
        session_id: s.id,
        enrollment_id: "enr-1",
        roster_name: "Cruz, Amihan",
      })),
      records: [
        { session_id: "s1", enrollment_id: "enr-1", mark: "A", excused: false },
        { session_id: "s2", enrollment_id: "enr-1", mark: "A", excused: true },
        { session_id: "s3", enrollment_id: "enr-1", mark: "A", excused: false },
        { session_id: "s-late", enrollment_id: "enr-1", mark: "L", excused: false },
        { session_id: "s-cancel", enrollment_id: "enr-1", mark: "A", excused: false },
        { session_id: "s-draft", enrollment_id: "enr-1", mark: "A", excused: false },
        { session_id: "s-future", enrollment_id: "enr-1", mark: "A", excused: false },
        { session_id: "s-pre-elig", enrollment_id: "enr-1", mark: "A", excused: false },
        { session_id: "s-extra", enrollment_id: "enr-1", mark: "P", excused: false },
      ],
      corrections: [],
      contact: null,
      rosterRevision: 1,
      enrollments: [{ id: "enr-1", roster_name: "Cruz, Amihan", eligible_from: "2026-08-01", eligible_until: "2026-12-31" }],
    };

    // Exact 20.0% (648 / 3240): MUST stay within_limit!
    const exact20 = computeEnrollmentAfIndicator({
      attendance,
      enrollment: baseEnrollment,
      totalCourseMinutes: 3240,
    });
    expect(exact20.status).toBe("within_limit");
    expect(exact20.exceeded).toBe(false);
    expect(exact20.absenceMinutes).toBe(648);
    expect(exact20.excusedAbsenceMinutes).toBe(180);
    expect(exact20.maxAllowedMinutes).toBe(648);

    // Below 20%: remove s3 -> 360 mins
    const below20 = computeEnrollmentAfIndicator({
      attendance: {
        ...attendance,
        records: attendance.records.map((r) =>
          r.session_id === "s3" ? { ...r, mark: "P" } : r,
        ),
      },
      enrollment: baseEnrollment,
      totalCourseMinutes: 3240,
    });
    expect(below20.status).toBe("within_limit");
    expect(below20.absenceMinutes).toBe(360);

    // Audited correction flips s-extra (1 min) from P to A -> 649 mins > 20% -> EXCEEDED!
    const above20 = computeEnrollmentAfIndicator({
      attendance: {
        ...attendance,
        records: attendance.records.map((r) =>
          r.session_id === "s-extra" ? { ...r, mark: "A" } : r,
        ),
      },
      enrollment: baseEnrollment,
      totalCourseMinutes: 3240,
    });
    expect(above20.status).toBe("exceeded");
    expect(above20.exceeded).toBe(true);
    expect(above20.absenceMinutes).toBe(649);

    // Missing total course hours -> unavailable (never flagged exceeded)
    const unavailable = computeEnrollmentAfIndicator({
      attendance: {
        ...attendance,
        records: attendance.records.map((r) =>
          r.session_id === "s-extra" ? { ...r, mark: "A" } : r,
        ),
      },
      enrollment: baseEnrollment,
      totalCourseMinutes: null,
    });
    expect(unavailable.status).toBe("unavailable");
    expect(unavailable.exceeded).toBe(false);
    expect(unavailable.absenceMinutes).toBe(649);

    // Class map helper computes per-student cleanly
    const map = computeClassAfIndicators({
      attendance,
      enrollments: [baseEnrollment],
      totalCourseMinutes: 3240,
    });
    expect(map.get("enr-1")?.status).toBe("within_limit");
  });
});

describe("V5 PDF roster scope and pre-download notice dismissal", () => {
  afterEach(() => {
    resetPdfNoticeDismissal(undefined, PDF_NOTICE_VERSION);
    resetPdfNoticeDismissal(undefined, "2027-01-01");
  });

  it("scopes PDF strictly to selected meeting snapshots, excluding later enrollees while preserving ended historical enrollees and Ñ/ñ", async () => {
    const nov15 = makeMeeting({ id: "s-nov15", local_date: "2026-11-15" });
    const nov20 = makeMeeting({ id: "s-nov20", local_date: "2026-11-20" });
    const legacyNoSnap = makeMeeting({ id: "s-legacy", local_date: "2026-11-01" });

    const attendance: AttendanceData = {
      serverTime: "2026-12-02T08:00:00Z",
      sessions: [legacyNoSnap, nov15, nov20],
      drafts: [],
      snapshots: [
        // Nov 15 had Peña, Tomas and Ended, Early (NO Late, Enrollee!)
        { session_id: "s-nov15", enrollment_id: "enr-pena", roster_name: "Peña, Tomas" },
        { session_id: "s-nov15", enrollment_id: "enr-ended", roster_name: "Ended, Early" },
        // Nov 20 had Peña, Tomas and Late, Enrollee (Ended, Early had dropped)
        { session_id: "s-nov20", enrollment_id: "enr-pena", roster_name: "Peña, Tomas" },
        { session_id: "s-nov20", enrollment_id: "enr-late", roster_name: "Late, Enrollee" },
      ],
      records: [
        { session_id: "s-legacy", enrollment_id: "enr-pena", mark: "P", excused: false },
        { session_id: "s-nov15", enrollment_id: "enr-pena", mark: "P", excused: false },
        { session_id: "s-nov15", enrollment_id: "enr-ended", mark: "A", excused: true },
        { session_id: "s-nov20", enrollment_id: "enr-pena", mark: "L", excused: false },
        { session_id: "s-nov20", enrollment_id: "enr-late", mark: "P", excused: false },
      ],
      corrections: [],
      contact: null,
      rosterRevision: 3,
      enrollments: [
        { id: "enr-pena", roster_name: "Peña, Tomas", eligible_from: "-infinity", eligible_until: null },
        { id: "enr-late", roster_name: "Late, Enrollee", eligible_from: "2026-11-20", eligible_until: null },
        { id: "enr-brand-new", roster_name: "Unrelated, Current Roster", eligible_from: "2026-12-01", eligible_until: null },
      ],
    };

    // Single meeting (Nov 15): MUST include Peña and Ended, MUST NOT include Late or Unrelated!
    const nov15Report = buildAttendanceReport({
      cls: sampleClass,
      patterns: [],
      attendance,
      selectedSessionIds: ["s-nov15"],
      appUrl: "https://beadle-app.pages.dev",
    });
    expect(nov15Report.students.map((s) => s.name)).toEqual([
      "Ended, Early",
      "Peña, Tomas",
    ]);

    // Multi-meeting (Nov 15 + Nov 20): union of both snapshots only, still excludes Unrelated!
    const multiReport = buildAttendanceReport({
      cls: sampleClass,
      patterns: [],
      attendance,
      selectedSessionIds: ["s-nov15", "s-nov20"],
      appUrl: "https://beadle-app.pages.dev",
    });
    expect(multiReport.students.map((s) => s.name)).toEqual([
      "Ended, Early",
      "Late, Enrollee",
      "Peña, Tomas",
    ]);

    // Legacy session with zero snapshots falls back strictly to its published records (excludes Unrelated and Late)
    const legacyReport = buildAttendanceReport({
      cls: sampleClass,
      patterns: [],
      attendance,
      selectedSessionIds: ["s-legacy"],
      appUrl: "https://beadle-app.pages.dev",
    });
    expect(legacyReport.students.map((s) => s.name)).toEqual(["Peña, Tomas"]);

    // PDF binary contains WinAnsi-encoded Ñ/ñ and valid header
    const blob = generateAttendancePdfBlob(nov15Report);
    expect(blob.type).toBe("application/pdf");
    const text = await blob.text();
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("Pe\\361a, Tomas");
    expect(text).not.toContain("Late, Enrollee");
    expect(text).not.toContain("Unrelated, Current Roster");
  });

  it("persists PDF notice dismissal per user and version, and reappears on a revised notice version", () => {
    expect(hasDismissedPdfNotice("beadle-1")).toBe(false);
    dismissPdfNotice("beadle-1");
    expect(hasDismissedPdfNotice("beadle-1")).toBe(true);
    expect(hasDismissedPdfNotice("beadle-2")).toBe(false);

    // Revised notice version makes the notice eligible to appear again
    expect(hasDismissedPdfNotice("beadle-1", "2027-01-01")).toBe(false);
    resetPdfNoticeDismissal("beadle-1");
    expect(hasDismissedPdfNotice("beadle-1")).toBe(false);
  });
});
