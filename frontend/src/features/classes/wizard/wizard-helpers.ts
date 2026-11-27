import {
  composeRosterName,
  defaultSchoolYear,
  ROSTER_LIMIT,
  validatePatterns,
  type PatternInput,
  type Semester,
  type StudentName,
  type Weekday,
} from "../model";

export type WizardStep = 1 | 2 | 3 | 4;

export const STEP_TITLES: Record<WizardStep, string> = {
  1: "Details",
  2: "Schedule",
  3: "Class list",
  4: "Confirm",
};

export interface ClassDetailsDraft {
  title: string;
  code: string;
  section: string;
  semester: Semester;
  school_year: string;
}

export interface EditablePattern {
  id: string;
  weekdays: Weekday[];
  start_time: string;
  end_time: string;
}

export interface EditableStudentRow {
  id: string;
  surname: string;
  given_name: string;
}

export function makePattern(partial?: Partial<PatternInput>): EditablePattern {
  return {
    id: crypto.randomUUID(),
    weekdays: partial?.weekdays ? [...partial.weekdays] : [],
    start_time: partial?.start_time ?? "09:00",
    end_time: partial?.end_time ?? "10:00",
  };
}

export function makeStudentRow(
  partial?: Partial<StudentName>,
): EditableStudentRow {
  return {
    id: crypto.randomUUID(),
    surname: partial?.surname ?? "",
    given_name: partial?.given_name ?? "",
  };
}

export function schoolYearOptions(
  today: string,
  current?: string | null | undefined,
): string[] {
  const base = defaultSchoolYear(today);
  const [startStr = "2026"] = base.split("-");
  const start = Number(startStr) || 2026;
  const years = new Set<string>([
    "2025-2026",
    "2026-2027",
    "2027-2028",
    `${start - 1}-${start}`,
    `${start}-${start + 1}`,
    `${start + 1}-${start + 2}`,
    `${start + 2}-${start + 3}`,
  ]);
  if (current && /^\d{4}-\d{4}$/.test(current)) {
    years.add(current);
  }
  return [...years].sort();
}

export interface DetailsErrors {
  title?: string | undefined;
  code?: string | undefined;
  section?: string | undefined;
  semester?: string | undefined;
  school_year?: string | undefined;
}

export function validateDetails(details: ClassDetailsDraft): DetailsErrors {
  const errors: DetailsErrors = {};
  if (!details.title.trim()) {
    errors.title = "Enter the class title.";
  }
  if (!details.code.trim()) {
    errors.code = "Enter the subject code.";
  }
  if (!details.section.trim()) {
    errors.section = "Enter the class section.";
  }
  if (!details.semester) {
    errors.semester = "Choose a semester.";
  }
  if (!/^\d{4}-\d{4}$/.test(details.school_year)) {
    errors.school_year = "Choose a school year.";
  }
  return errors;
}

export interface RowFieldError {
  surname?: string | undefined;
  given_name?: string | undefined;
}

export interface StudentRowsAnalysis {
  nonEmptyRows: EditableStudentRow[];
  validRows: EditableStudentRow[];
  rowErrors: Map<string, RowFieldError>;
  duplicates: string[];
  duplicateRowIds: Set<string>;
  totalCount: number;
  overLimit: boolean;
}

function hasControlChars(value: string): boolean {
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

export function isRowEmpty(row: EditableStudentRow): boolean {
  return !row.surname.trim() && !row.given_name.trim();
}

export function analyzeStudentRows(
  rows: readonly EditableStudentRow[],
  options?: {
    existingNames?: readonly string[] | undefined;
    maxTotal?: number | undefined;
    requireAtLeastOne?: boolean | undefined;
  },
): StudentRowsAnalysis {
  const maxTotal = options?.maxTotal ?? ROSTER_LIMIT;
  const requireAtLeastOne = options?.requireAtLeastOne ?? true;
  const existingNames = options?.existingNames ?? [];

  const nonEmptyRows = rows.filter((row) => !isRowEmpty(row));
  const rowErrors = new Map<string, RowFieldError>();
  const validRows: EditableStudentRow[] = [];

  if (requireAtLeastOne && nonEmptyRows.length === 0) {
    const first = rows[0];
    if (first) {
      rowErrors.set(first.id, {
        surname: "Enter at least one student's surname.",
        given_name: "Enter at least one student's given name.",
      });
    }
  }

  for (const row of nonEmptyRows) {
    const s = row.surname.trim();
    const g = row.given_name.trim();
    const err: RowFieldError = {};

    if (!s) {
      err.surname = "Enter surname.";
    } else if (hasControlChars(s)) {
      err.surname = "Remove invalid characters.";
    }

    if (!g) {
      err.given_name = "Enter given name.";
    } else if (hasControlChars(g)) {
      err.given_name = "Remove invalid characters.";
    }

    const composed = composeRosterName(row);
    if (!err.surname && !err.given_name && composed.length > 120) {
      err.given_name = "Keep full name within 120 characters.";
    }

    if (err.surname || err.given_name) {
      rowErrors.set(row.id, err);
    } else {
      validRows.push(row);
    }
  }

  const seenNormalized = new Map<string, string>();
  for (const existing of existingNames) {
    const norm = existing.normalize("NFC").toLocaleLowerCase();
    if (!seenNormalized.has(norm)) {
      seenNormalized.set(norm, existing);
    }
  }

  const duplicateNames = new Set<string>();
  const duplicateRowIds = new Set<string>();
  const firstRowByNorm = new Map<string, string>();

  for (const row of validRows) {
    const composed = composeRosterName(row);
    const norm = composed.normalize("NFC").toLocaleLowerCase();
    if (seenNormalized.has(norm)) {
      duplicateNames.add(composed);
      duplicateRowIds.add(row.id);
      const prevRowId = firstRowByNorm.get(norm);
      if (prevRowId) duplicateRowIds.add(prevRowId);
    } else {
      seenNormalized.set(norm, composed);
      firstRowByNorm.set(norm, row.id);
    }
  }

  const totalCount = existingNames.length + nonEmptyRows.length;
  const overLimit = totalCount > maxTotal;

  return {
    nonEmptyRows,
    validRows,
    rowErrors,
    duplicates: [...duplicateNames],
    duplicateRowIds,
    totalCount,
    overLimit,
  };
}

export function computeWizardProgress(params: {
  details: ClassDetailsDraft;
  units: number;
  patterns: readonly EditablePattern[];
  rows: readonly EditableStudentRow[];
  verified: boolean;
}): number {
  const detailsErrors = validateDetails(params.details);
  const patternIssues = validatePatterns(params.patterns);
  const rosterAnalysis = analyzeStudentRows(params.rows, {
    requireAtLeastOne: true,
  });

  const checks = [
    !detailsErrors.title,
    !detailsErrors.code,
    !detailsErrors.section,
    !detailsErrors.semester,
    !detailsErrors.school_year,
    params.units >= 1 && params.units <= 9,
    params.patterns.length > 0 && patternIssues.length === 0,
    rosterAnalysis.validRows.length > 0 &&
      rosterAnalysis.rowErrors.size === 0 &&
      !rosterAnalysis.overLimit,
    params.verified,
  ];

  const completed = checks.filter(Boolean).length;
  return Math.round((completed / checks.length) * 100);
}
