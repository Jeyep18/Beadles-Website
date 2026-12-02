import type { ClassRecord } from "../gateway";
import {
  formatSchoolYear,
  semesterLabels,
  type Semester,
} from "../model";

export type RoleFilter = "all" | "managing" | "enrolled";
export type SemesterFilter = "all" | Semester;

export function inferSemesterFromTerm(term: string): Semester | null {
  const lower = term.toLowerCase();
  if (lower.includes("first")) return "first";
  if (lower.includes("second")) return "second";
  if (lower.includes("intersession") || lower.includes("midyear")) {
    return "intersession";
  }
  return null;
}

export function effectiveSemester(row: ClassRecord): Semester | null {
  return row.semester ?? inferSemesterFromTerm(row.term);
}

export function formatClassSemester(row: ClassRecord): string {
  const sem = row.semester;
  if (sem) {
    const label = semesterLabels[sem];
    return row.school_year
      ? `${label} · ${formatSchoolYear(row.school_year)}`
      : label;
  }
  return row.term;
}

export function matchesClassFilter(
  row: ClassRecord,
  rawSearch: string,
  semesterFilter: SemesterFilter,
): boolean {
  if (semesterFilter !== "all") {
    const rowSemester = effectiveSemester(row);
    if (rowSemester !== semesterFilter) return false;
  }

  const query = rawSearch.trim().toLocaleLowerCase();
  if (!query) return true;

  const haystack = `${row.title} ${row.code} ${row.section}`.toLocaleLowerCase();
  return haystack.includes(query);
}
