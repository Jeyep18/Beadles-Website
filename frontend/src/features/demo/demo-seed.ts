// Fictional public demo data. Every visitor starts from this exact seed: fixed IDs,
// fixed November 2026 dates and stable enrollment IDs. Nothing here is a real person.
import type { CommandAction, Enrollment } from "@/features/classes/gateway";
import type {
  AttendanceRecord,
  Draft,
  Mark,
  Meeting,
} from "@/features/attendance/model";
import type { SyntheticSeed } from "@/lib/synthetic-workspace";

export const DEMO_USER_ID = "d0000000-0000-4000-8000-000000000001";
// Never displayed or sent; the domain satisfies the existing account eligibility check.
export const DEMO_USER_EMAIL = "fictional.demo.beadle@adnu.edu.ph";
const OTHER_BEADLE_ID = "d0000000-0000-4000-8000-000000000002";

export const DEMO_BEADLE_CLASS_ID = "demo-cls-automata";
export const DEMO_STUDENT_CLASS_ID = "demo-cls-softeng";

/** Class commands the demo supports. Invites, joins, new classes and contacts stay off. */
export const DEMO_CLASS_ACTIONS: readonly CommandAction[] = [
  "edit_class",
  "add_roster",
  "rename_enrollment",
  "end_enrollment",
  "remove_enrollment",
  "accept_privacy",
];

const term = {
  term: "First semester 2026-2027",
  semester: "first" as const,
  school_year: "2026-2027",
  units: 3,
  timezone: "Asia/Manila",
  archived_at: null,
  revision: 1,
  roster_revision: 1,
};

function enrollment(
  id: string,
  classId: string,
  name: string,
  linked: string | null = null,
): Enrollment {
  return {
    id,
    class_id: classId,
    roster_name: name,
    linked_user_id: linked,
    eligible_from: "2026-08-01",
    eligible_until: null,
    removed_at: null,
  };
}

function meeting(
  id: string,
  classId: string,
  date: string,
  time: string,
  minutes: number,
  state: Meeting["state"],
  revision: number,
  patternId: string,
): Meeting {
  return {
    id,
    class_id: classId,
    local_date: date,
    scheduled_time: time,
    scheduled_start: `${date}T${time}+08:00`,
    duration_minutes: minutes,
    state,
    revision,
    cancellation_reason: null,
    modality: "f2f",
    pattern_id: patternId,
  };
}

const automataRoster = [
  enrollment("demo-enr-a00", DEMO_BEADLE_CLASS_ID, "Dela Cruz, Demo Beadle", DEMO_USER_ID),
  enrollment("demo-enr-a01", DEMO_BEADLE_CLASS_ID, "Aquino, Bea"),
  enrollment("demo-enr-a02", DEMO_BEADLE_CLASS_ID, "Bautista, Carlo"),
  enrollment("demo-enr-a03", DEMO_BEADLE_CLASS_ID, "Castillo, Dana"),
  enrollment("demo-enr-a04", DEMO_BEADLE_CLASS_ID, "Domingo, Eli"),
  enrollment("demo-enr-a05", DEMO_BEADLE_CLASS_ID, "Estrada, Faye"),
  enrollment("demo-enr-a06", DEMO_BEADLE_CLASS_ID, "Fernandez, Gio"),
];

const softengRoster = [
  enrollment("demo-enr-s00", DEMO_STUDENT_CLASS_ID, "Dela Cruz, Demo Beadle", DEMO_USER_ID),
  enrollment("demo-enr-s01", DEMO_STUDENT_CLASS_ID, "Garcia, Hana"),
  enrollment("demo-enr-s02", DEMO_STUDENT_CLASS_ID, "Ilagan, Ivo"),
  enrollment("demo-enr-s03", DEMO_STUDENT_CLASS_ID, "Javier, Jo"),
];

function marksFor(sessionId: string, marks: string): AttendanceRecord[] {
  return automataRoster.map((row, index) => ({
    session_id: sessionId,
    enrollment_id: row.id,
    mark: (marks[index] ?? "P") as Mark,
    excused: false,
  }));
}

function studentMarks(
  sessionId: string,
  marks: string,
  excusedIndex = -1,
): AttendanceRecord[] {
  return softengRoster.map((row, index) => ({
    session_id: sessionId,
    enrollment_id: row.id,
    mark: (marks[index] ?? "P") as Mark,
    excused: index === excusedIndex,
  }));
}

const draftMarks: Record<string, Mark> = Object.fromEntries(
  automataRoster.map((row, index) => [row.id, "PPLPAPP"[index] as Mark]),
);

const automataDraft: Draft = {
  session_id: "demo-ses-a4",
  revision: 2,
  base_revision: 1,
  roster_revision: 1,
  roster: automataRoster.map((row) => ({ id: row.id, name: row.roster_name })),
  marks: draftMarks,
  saved_at: "2026-11-25T09:20:00+08:00",
  retired_at: null,
};

// Private to the other fictional beadle; the demo student must never see it.
const softengDraft: Draft = {
  session_id: "demo-ses-s5",
  revision: 1,
  base_revision: 1,
  roster_revision: 1,
  roster: softengRoster.map((row) => ({ id: row.id, name: row.roster_name })),
  marks: Object.fromEntries(softengRoster.map((row) => [row.id, "A" as Mark])),
  saved_at: "2026-12-04T13:30:00+08:00",
  retired_at: null,
};

export function createDemoSeed(): SyntheticSeed {
  const automataRecords = [
    ...marksFor("demo-ses-a1", "PPPPAPL"),
    ...marksFor("demo-ses-a2", "PPPPPAP"),
    ...marksFor("demo-ses-a3", "PLPAPPA"),
  ];
  // One seeded excused absence; the other absences stay open for visitors to flag.
  const excused = automataRecords.find(
    (r) => r.session_id === "demo-ses-a2" && r.enrollment_id === "demo-enr-a05",
  );
  if (excused) excused.excused = true;

  return {
    classes: [
      {
        id: DEMO_BEADLE_CLASS_ID,
        main_beadle_id: DEMO_USER_ID,
        title: "Automata 1",
        code: "CSMC 313",
        section: "DEMO-A",
        ...term,
      },
      {
        id: DEMO_STUDENT_CLASS_ID,
        main_beadle_id: OTHER_BEADLE_ID,
        title: "Software Engineering",
        code: "CSMC 321",
        section: "DEMO-B",
        ...term,
      },
    ],
    patterns: [
      {
        id: "demo-pat-a",
        class_id: DEMO_BEADLE_CLASS_ID,
        weekdays: [1, 3],
        start_time: "09:00:00",
        end_time: "10:30:00",
        position: 0,
      },
      {
        id: "demo-pat-s",
        class_id: DEMO_STUDENT_CLASS_ID,
        weekdays: [5],
        start_time: "13:00:00",
        end_time: "16:00:00",
        position: 0,
      },
    ],
    enrollments: [...automataRoster, ...softengRoster],
    requests: [],
    invites: [],
    contacts: [],
    sessions: [
      meeting("demo-ses-a4", DEMO_BEADLE_CLASS_ID, "2026-11-25", "09:00:00", 90, "draft", 1, "demo-pat-a"),
      meeting("demo-ses-a3", DEMO_BEADLE_CLASS_ID, "2026-11-23", "09:00:00", 90, "published", 1, "demo-pat-a"),
      meeting("demo-ses-a2", DEMO_BEADLE_CLASS_ID, "2026-11-18", "09:00:00", 90, "published", 3, "demo-pat-a"),
      meeting("demo-ses-a1", DEMO_BEADLE_CLASS_ID, "2026-11-16", "09:00:00", 90, "published", 1, "demo-pat-a"),
      meeting("demo-ses-s5", DEMO_STUDENT_CLASS_ID, "2026-12-04", "13:00:00", 180, "draft", 1, "demo-pat-s"),
      meeting("demo-ses-s4", DEMO_STUDENT_CLASS_ID, "2026-11-27", "13:00:00", 180, "published", 1, "demo-pat-s"),
      meeting("demo-ses-s3", DEMO_STUDENT_CLASS_ID, "2026-11-20", "13:00:00", 180, "published", 1, "demo-pat-s"),
      meeting("demo-ses-s2", DEMO_STUDENT_CLASS_ID, "2026-11-13", "13:00:00", 180, "published", 1, "demo-pat-s"),
      meeting("demo-ses-s1", DEMO_STUDENT_CLASS_ID, "2026-11-06", "13:00:00", 180, "published", 1, "demo-pat-s"),
    ],
    drafts: [automataDraft, softengDraft],
    records: [
      ...automataRecords,
      ...studentMarks("demo-ses-s1", "PPPP"),
      ...studentMarks("demo-ses-s2", "LPAP"),
      ...studentMarks("demo-ses-s3", "APPL", 0),
      ...studentMarks("demo-ses-s4", "PPPA"),
    ],
    corrections: [
      {
        id: "demo-cor-1",
        session_id: "demo-ses-a2",
        enrollment_id: "demo-enr-a03",
        before_mark: "L",
        after_mark: "P",
        actor_id: DEMO_USER_ID,
        changed_at: "2026-11-18T12:05:00+08:00",
        reason: "Arrived within 15 minutes; marked Late by mistake.",
        revision: 2,
      },
    ],
  };
}
