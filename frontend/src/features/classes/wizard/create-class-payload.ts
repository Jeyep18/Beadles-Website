import {
  composeRosterName,
  PRIVACY_NOTICE_VERSION,
  type PatternInput,
  type Semester,
} from "../model";
import type {
  ClassDetailsDraft,
  EditablePattern,
  EditableStudentRow,
} from "./wizard-helpers";

export type CreateClassPayloadInput = {
  details: ClassDetailsDraft;
  units: number;
  patterns: readonly EditablePattern[];
  validRows: readonly EditableStudentRow[];
  beadleSurname: string;
  beadleGivenName: string;
};

export type CreateClassPayload = {
  title: string;
  code: string;
  section: string;
  semester: Semester;
  school_year: string;
  term_start_month: string | undefined;
  term_end_month: string | undefined;
  units: number;
  patterns: PatternInput[];
  names: string[];
  verified: true;
  consent_attested: true;
  notice_version: string;
  beadle_name?: string;
};

export function buildCreateClassPayload({
  details,
  units,
  patterns,
  validRows,
  beadleSurname,
  beadleGivenName,
}: CreateClassPayloadInput): CreateClassPayload {
  const composedNames = validRows.map(composeRosterName);
  const composedBeadleName =
    beadleSurname.trim().length > 0
      ? composeRosterName({
          surname: beadleSurname,
          given_name: beadleGivenName,
        })
      : undefined;
  const cleanPatterns = patterns.map(({ weekdays, start_time, end_time }) => ({
    weekdays,
    start_time,
    end_time,
  }));

  return {
    title: details.title.trim(),
    code: details.code.trim(),
    section: details.section.trim(),
    semester: details.semester,
    school_year: details.school_year,
    term_start_month: details.term_start_month,
    term_end_month: details.term_end_month,
    units,
    patterns: cleanPatterns,
    names: composedNames,
    verified: true,
    consent_attested: true,
    notice_version: PRIVACY_NOTICE_VERSION,
    ...(composedBeadleName ? { beadle_name: composedBeadleName } : {}),
  };
}
