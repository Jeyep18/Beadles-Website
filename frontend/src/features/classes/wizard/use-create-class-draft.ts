import { useState } from "react";
import { localToday } from "@/features/attendance/model";
import {
  computeDeletionDate,
  defaultSchoolYear,
  ROSTER_LIMIT,
  scheduleSummary,
  validatePatterns,
} from "../model";
import {
  analyzeStudentRows,
  computeWizardProgress,
  defaultTermMonths,
  isRowEmpty,
  makePattern,
  makeStudentRow,
  schoolYearOptions,
  validateDetails,
  type ClassDetailsDraft,
  type EditablePattern,
  type EditableStudentRow,
} from "./wizard-helpers";

export function useCreateClassDraft() {
  const today = localToday();
  const [initialDefaults] = useState(() => {
    const school_year = defaultSchoolYear(today);
    const { term_start_month, term_end_month } = defaultTermMonths(
      "first",
      school_year,
    );
    return {
      semester: "first" as const,
      school_year,
      term_start_month,
      term_end_month,
      units: 3,
    };
  });

  const [details, setDetails] = useState<ClassDetailsDraft>(() => ({
    title: "",
    code: "",
    section: "",
    semester: initialDefaults.semester,
    school_year: initialDefaults.school_year,
    term_start_month: initialDefaults.term_start_month,
    term_end_month: initialDefaults.term_end_month,
  }));
  const [units, setUnits] = useState(initialDefaults.units);
  const [patterns, setPatterns] = useState<EditablePattern[]>(() => [
    makePattern(),
  ]);
  const [rows, setRows] = useState<EditableStudentRow[]>(() => [
    makeStudentRow(),
  ]);
  const [beadleSurname, setBeadleSurname] = useState("");
  const [beadleGivenName, setBeadleGivenName] = useState("");
  const [verified, setVerified] = useState(false);
  const [consentAttested, setConsentAttested] = useState(false);

  const isDirty =
    details.title.trim().length > 0 ||
    details.code.trim().length > 0 ||
    details.section.trim().length > 0 ||
    details.semester !== initialDefaults.semester ||
    details.school_year !== initialDefaults.school_year ||
    details.term_start_month !== initialDefaults.term_start_month ||
    details.term_end_month !== initialDefaults.term_end_month ||
    units !== initialDefaults.units ||
    patterns.some((p) => p.weekdays.length > 0) ||
    beadleSurname.trim().length > 0 ||
    beadleGivenName.trim().length > 0 ||
    rows.some((r) => !isRowEmpty(r)) ||
    verified ||
    consentAttested;

  const detailsErrors = validateDetails(details);
  const patternIssues = validatePatterns(patterns);
  const beadleCount = beadleSurname.trim() ? 1 : 0;
  const rosterAnalysis = analyzeStudentRows(rows, {
    requireAtLeastOne: true,
    maxTotal: ROSTER_LIMIT - beadleCount,
  });
  const progressValue = computeWizardProgress({
    details,
    units,
    patterns,
    rows,
    verified,
    consentAttested,
  });
  const schoolYears = schoolYearOptions(today, details.school_year);
  const schedStats = scheduleSummary(patterns);
  const deletionDate =
    !detailsErrors.term_months && details.term_end_month
      ? computeDeletionDate(details.term_end_month)
      : null;

  function pruneEmptyRows() {
    const cleaned = rows.filter((row) => !isRowEmpty(row));
    if (cleaned.length > 0 && cleaned.length !== rows.length) {
      setRows(cleaned);
    }
  }

  return {
    details,
    setDetails,
    units,
    setUnits,
    patterns,
    setPatterns,
    rows,
    setRows,
    beadleSurname,
    setBeadleSurname,
    beadleGivenName,
    setBeadleGivenName,
    verified,
    setVerified,
    consentAttested,
    setConsentAttested,
    isDirty,
    detailsErrors,
    patternIssues,
    beadleCount,
    rosterAnalysis,
    progressValue,
    schoolYears,
    schedStats,
    deletionDate,
    pruneEmptyRows,
  };
}

export type CreateClassDraft = ReturnType<typeof useCreateClassDraft>;
