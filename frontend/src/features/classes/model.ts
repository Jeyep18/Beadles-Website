// V3 class domain helpers shared by every class screen. Pure functions only.
// See docs/planning/v3-contract.md for the server contract these mirror.

export type Semester = "first" | "second" | "intersession";
export const semesterLabels = {
  first: "First semester",
  second: "Second semester",
  intersession: "Intersession",
} satisfies Record<Semester, string>;

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
export const weekdayShort = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  7: "Sun",
} satisfies Record<Weekday, string>;
/** Compact Philippine registrar style: M T W TH F S SU. */
export const weekdayLetter = {
  1: "M",
  2: "T",
  3: "W",
  4: "TH",
  5: "F",
  6: "S",
  7: "SU",
} satisfies Record<Weekday, string>;

export type Modality = "f2f" | "online_sync" | "async";
export const modalityLabels = {
  f2f: "Face to face",
  online_sync: "Online sync",
  async: "Async",
} satisfies Record<Modality, string>;
/** Async meetings record Present/Absent only (decision D3). */
export function modalityAllowsLate(modality: Modality | null | undefined) {
  return modality !== "async";
}

export type ContactKind = "facebook" | "messenger" | "mobile" | "email" | "other";
export const contactKindLabels = {
  facebook: "Facebook",
  messenger: "Messenger",
  mobile: "Mobile number",
  email: "Email",
  other: "Other",
} satisfies Record<ContactKind, string>;

export interface PatternInput {
  weekdays: Weekday[];
  /** "HH:MM" 24-hour, Asia/Manila wall time. */
  start_time: string;
  end_time: string;
}

export interface StudentName {
  surname: string;
  given_name: string;
}

export const ROSTER_LIMIT = 100;
export const CLASS_CAP_PER_BEADLE = 10;
export const PRIVACY_NOTICE_VERSION = "2026-11-28";

/** Stored roster display name. Surname first so lists sort by surname. */
export function composeRosterName({ surname, given_name }: StudentName) {
  const s = surname.trim().replace(/\s+/g, " ");
  const g = given_name.trim().replace(/\s+/g, " ");
  return g ? `${s}, ${g}` : s;
}

/** Inverse of composeRosterName. Legacy names without a comma become surname-only. */
export function splitRosterName(name: string): StudentName {
  const index = name.indexOf(",");
  if (index < 0) return { surname: name.trim(), given_name: "" };
  return {
    surname: name.slice(0, index).trim(),
    given_name: name.slice(index + 1).trim(),
  };
}

/** Parses pasted lines ("Surname, Given" or "Surname Given") into rows. */
export function parsePastedNames(text: string): StudentName[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (line.includes(",")) return splitRosterName(line);
      if (line.includes("\t")) {
        const [surname = "", ...rest] = line.split("\t");
        return { surname: surname.trim(), given_name: rest.join(" ").trim() };
      }
      return { surname: line, given_name: "" };
    });
}

export function minutesOf(time: string) {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
}

export function formatTime(time: string) {
  const total = minutesOf(time);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatPatternDays(weekdays: readonly Weekday[]) {
  return [...weekdays]
    .sort((a, b) => a - b)
    .map((day) => weekdayLetter[day])
    .join("");
}

/** "MW 9:00 AM–10:00 AM" */
export function formatPattern(pattern: PatternInput) {
  return `${formatPatternDays(pattern.weekdays)} ${formatTime(pattern.start_time)}–${formatTime(pattern.end_time)}`;
}

export function scheduleSummary(patterns: readonly PatternInput[]) {
  let meetings = 0;
  let minutes = 0;
  for (const pattern of patterns) {
    meetings += pattern.weekdays.length;
    minutes +=
      pattern.weekdays.length *
      Math.max(0, minutesOf(pattern.end_time) - minutesOf(pattern.start_time));
  }
  return { meetings, hours: Math.round((minutes / 60) * 10) / 10 };
}

export type PatternIssue =
  | { kind: "no-days"; index: number }
  | { kind: "bad-time"; index: number }
  | { kind: "overlap"; index: number; weekday: Weekday };

/** A weekday may belong to only one pattern; end must be after start. */
export function validatePatterns(patterns: readonly PatternInput[]) {
  const issues: PatternIssue[] = [];
  const seen = new Map<Weekday, number>();
  patterns.forEach((pattern, index) => {
    if (pattern.weekdays.length === 0) issues.push({ kind: "no-days", index });
    if (
      !pattern.start_time ||
      !pattern.end_time ||
      minutesOf(pattern.end_time) <= minutesOf(pattern.start_time)
    )
      issues.push({ kind: "bad-time", index });
    for (const day of pattern.weekdays) {
      if (seen.has(day)) issues.push({ kind: "overlap", index, weekday: day });
      else seen.set(day, index);
    }
  });
  return issues;
}

/** ISO weekday of a "YYYY-MM-DD" calendar date, independent of device timezone. */
export function isoWeekday(localDate: string): Weekday {
  const [y, m, d] = localDate.split("-").map(Number);
  const day = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  return (day === 0 ? 7 : day) as Weekday;
}

export function patternForDate<T extends PatternInput>(
  patterns: readonly T[],
  localDate: string,
): T | undefined {
  const weekday = isoWeekday(localDate);
  return patterns.find((pattern) => pattern.weekdays.includes(weekday));
}

/** Default school year for a Manila calendar date: June starts a new year. */
export function defaultSchoolYear(localDate: string) {
  const [y = 2026, m = 1] = localDate.split("-").map(Number);
  const start = m >= 6 ? y : y - 1;
  return `${start}-${start + 1}`;
}

export function formatSchoolYear(value: string) {
  return value.replace("-", "–");
}
