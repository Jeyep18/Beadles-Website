import { useEffect, useId, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  composeRosterName,
  computeDeletionDate,
  formatCalendarDate,
  formatMonthYear,
  parsePastedNames,
  PRE_ENTRY_CONSENT_MESSAGE,
  ROSTER_LIMIT,
  scheduleSummary,
  semesterLabels,
  validatePatterns,
  WEEKDAYS,
  weekdayLetter,
  weekdayShort,
  type Semester,
  type Weekday,
} from "../model";
import {
  defaultTermMonths,
  isRowEmpty,
  makePattern,
  makeStudentRow,
  termYearOptions,
  type ClassDetailsDraft,
  type DetailsErrors,
  type EditablePattern,
  type EditableStudentRow,
  type StudentRowsAnalysis,
} from "./wizard-helpers";

function FieldError({ id, message }: { id: string; message?: string | undefined }) {
  if (!message) return null;
  return (
    <p
      id={id}
      className="flex items-center gap-1.5 text-xs font-medium text-absent"
    >
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

const MONTH_OPTIONS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
] as const;

function splitYearMonth(
  value: string | undefined,
  fallback: string,
): { year: string; month: string } {
  const source = value && /^\d{4}-\d{2}/.test(value) ? value : fallback;
  const [year = "2026", month = "08"] = source.split("-");
  return { year, month: month.slice(0, 2) };
}

export function ClassDetailsFields({
  details,
  onChange,
  schoolYears,
  errors,
  showAllErrors,
  firstFieldRef,
  showTermMonths,
  disabled = false,
}: {
  details: ClassDetailsDraft;
  onChange: (next: ClassDetailsDraft) => void;
  schoolYears: readonly string[];
  errors: DetailsErrors;
  showAllErrors: boolean;
  firstFieldRef?: React.RefObject<HTMLInputElement | null> | undefined;
  showTermMonths?: boolean | undefined;
  disabled?: boolean | undefined;
}) {
  const idPrefix = useId();
  const [touched, setTouched] = useState<{
    title?: boolean | undefined;
    code?: boolean | undefined;
    section?: boolean | undefined;
  }>({});

  const titleError = (showAllErrors || touched.title) ? errors.title : undefined;
  const codeError = (showAllErrors || touched.code) ? errors.code : undefined;
  const sectionError =
    (showAllErrors || touched.section) ? errors.section : undefined;

  const hasTermMonths =
    showTermMonths ??
    (details.term_start_month !== undefined ||
      details.term_end_month !== undefined);
  const currentDefaults = defaultTermMonths(
    details.semester,
    details.school_year,
  );
  const startParts = splitYearMonth(
    details.term_start_month,
    currentDefaults.term_start_month,
  );
  const endParts = splitYearMonth(
    details.term_end_month,
    currentDefaults.term_end_month,
  );
  const yearChoices = termYearOptions(schoolYears, [
    details.term_start_month,
    details.term_end_month,
  ]);
  const termEndMonth =
    details.term_end_month ?? currentDefaults.term_end_month;
  const deletionDate =
    hasTermMonths && !errors.term_months
      ? computeDeletionDate(termEndMonth)
      : null;

  const titleId = `${idPrefix}-title`;
  const titleErrorId = `${idPrefix}-title-error`;
  const codeId = `${idPrefix}-code`;
  const codeErrorId = `${idPrefix}-code-error`;
  const sectionId = `${idPrefix}-section`;
  const sectionErrorId = `${idPrefix}-section-error`;
  const semesterId = `${idPrefix}-semester`;
  const schoolYearId = `${idPrefix}-school-year`;
  const startMonthId = `${idPrefix}-start-month`;
  const startYearId = `${idPrefix}-start-year`;
  const endMonthId = `${idPrefix}-end-month`;
  const endYearId = `${idPrefix}-end-year`;
  const termMonthsErrorId = `${idPrefix}-term-months-error`;

  function handleSemesterChange(nextSemester: Semester) {
    if (!hasTermMonths) {
      onChange({ ...details, semester: nextSemester });
      return;
    }
    const matchesPrevDefault =
      details.term_start_month === currentDefaults.term_start_month &&
      details.term_end_month === currentDefaults.term_end_month;
    if (matchesPrevDefault) {
      const nextDefaults = defaultTermMonths(nextSemester, details.school_year);
      onChange({
        ...details,
        semester: nextSemester,
        ...nextDefaults,
      });
      return;
    }
    onChange({ ...details, semester: nextSemester });
  }

  function handleSchoolYearChange(nextSchoolYear: string) {
    if (!hasTermMonths) {
      onChange({ ...details, school_year: nextSchoolYear });
      return;
    }
    const matchesPrevDefault =
      details.term_start_month === currentDefaults.term_start_month &&
      details.term_end_month === currentDefaults.term_end_month;
    if (matchesPrevDefault) {
      const nextDefaults = defaultTermMonths(details.semester, nextSchoolYear);
      onChange({
        ...details,
        school_year: nextSchoolYear,
        ...nextDefaults,
      });
      return;
    }
    onChange({ ...details, school_year: nextSchoolYear });
  }

  return (
    <div className="grid gap-4">
      {/* 1. Class title */}
      <div className="grid gap-1.5">
        <Label htmlFor={titleId}>Class title</Label>
        <Input
          ref={firstFieldRef}
          id={titleId}
          name="title"
          value={details.title}
          onChange={(event) =>
            onChange({ ...details, title: event.target.value })
          }
          onBlur={() =>
            setTouched((prev) => (prev.title ? prev : { ...prev, title: true }))
          }
          placeholder="e.g. Automata 1"
          maxLength={120}
          autoComplete="off"
          enterKeyHint="next"
          disabled={disabled}
          aria-invalid={Boolean(titleError)}
          aria-describedby={titleError ? titleErrorId : undefined}
        />
        <FieldError id={titleErrorId} message={titleError} />
      </div>

      {/* 2. Subject code & 3. Section */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={codeId}>Subject code</Label>
          <Input
            id={codeId}
            name="code"
            value={details.code}
            onChange={(event) =>
              onChange({ ...details, code: event.target.value })
            }
            onBlur={() =>
              setTouched((prev) => (prev.code ? prev : { ...prev, code: true }))
            }
            placeholder="e.g. ITEC110"
            maxLength={40}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="next"
            disabled={disabled}
            aria-invalid={Boolean(codeError)}
            aria-describedby={codeError ? codeErrorId : undefined}
          />
          <FieldError id={codeErrorId} message={codeError} />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor={sectionId}>Section</Label>
          <Input
            id={sectionId}
            name="section"
            value={details.section}
            onChange={(event) =>
              onChange({ ...details, section: event.target.value })
            }
            onBlur={() =>
              setTouched((prev) =>
                prev.section ? prev : { ...prev, section: true },
              )
            }
            placeholder="e.g. ZC31Am"
            maxLength={40}
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="next"
            disabled={disabled}
            aria-invalid={Boolean(sectionError)}
            aria-describedby={sectionError ? sectionErrorId : undefined}
          />
          <FieldError id={sectionErrorId} message={sectionError} />
        </div>
      </div>

      {/* 4. Semester dropdown & 5. School year select */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={semesterId}>Semester</Label>
          <Select
            value={details.semester}
            onValueChange={(val) => handleSemesterChange(val as Semester)}
            disabled={disabled}
          >
            <SelectTrigger
              id={semesterId}
              className="min-h-11 w-full rounded-[var(--radius-inner)] border-input bg-card px-3.5 text-base shadow-2xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {(Object.keys(semesterLabels) as Semester[]).map((sem) => (
                <SelectItem key={sem} value={sem} className="min-h-10">
                  {semesterLabels[sem]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor={schoolYearId}>School year</Label>
          <Select
            value={details.school_year}
            onValueChange={handleSchoolYearChange}
            disabled={disabled}
          >
            <SelectTrigger
              id={schoolYearId}
              className="min-h-11 w-full rounded-[var(--radius-inner)] border-input bg-card px-3.5 text-base tabular-nums shadow-2xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {schoolYears.map((yr) => (
                <SelectItem
                  key={yr}
                  value={yr}
                  className="min-h-10 tabular-nums"
                >
                  {yr}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* 6. Semester start and end months + live retention preview */}
      {hasTermMonths && (
        <div className="grid gap-3 rounded-[var(--radius-inner)] border border-border bg-secondary/35 p-4">
          <div className="grid gap-0.5">
            <p className="text-sm font-semibold text-foreground">
              Semester months and data retention
            </p>
            <p className="text-xs text-muted-foreground">
              Choose the actual start and end month of this class term (up to 12
              months apart).
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="grid gap-1.5" disabled={disabled}>
              <legend className="text-xs font-medium text-muted-foreground">
                Start month and year
              </legend>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <div>
                  <Label htmlFor={startMonthId} className="sr-only">
                    Start month
                  </Label>
                  <Select
                    value={startParts.month}
                    onValueChange={(month) =>
                      onChange({
                        ...details,
                        term_start_month: `${startParts.year}-${month}`,
                      })
                    }
                    disabled={disabled}
                  >
                    <SelectTrigger
                      id={startMonthId}
                      aria-label="Start month"
                      aria-invalid={Boolean(errors.term_months)}
                      aria-describedby={
                        errors.term_months ? termMonthsErrorId : undefined
                      }
                      className="min-h-11 w-full rounded-[var(--radius-inner)] border-input bg-card px-3 text-sm shadow-2xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {MONTH_OPTIONS.map((m) => (
                        <SelectItem
                          key={m.value}
                          value={m.value}
                          className="min-h-10"
                        >
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor={startYearId} className="sr-only">
                    Start year
                  </Label>
                  <Select
                    value={startParts.year}
                    onValueChange={(year) =>
                      onChange({
                        ...details,
                        term_start_month: `${year}-${startParts.month}`,
                      })
                    }
                    disabled={disabled}
                  >
                    <SelectTrigger
                      id={startYearId}
                      aria-label="Start year"
                      aria-invalid={Boolean(errors.term_months)}
                      aria-describedby={
                        errors.term_months ? termMonthsErrorId : undefined
                      }
                      className="min-h-11 w-24 rounded-[var(--radius-inner)] border-input bg-card px-3 text-sm tabular-nums shadow-2xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {yearChoices.map((yr) => (
                        <SelectItem
                          key={yr}
                          value={yr}
                          className="min-h-10 tabular-nums"
                        >
                          {yr}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </fieldset>

            <fieldset className="grid gap-1.5" disabled={disabled}>
              <legend className="text-xs font-medium text-muted-foreground">
                End month and year
              </legend>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <div>
                  <Label htmlFor={endMonthId} className="sr-only">
                    End month
                  </Label>
                  <Select
                    value={endParts.month}
                    onValueChange={(month) =>
                      onChange({
                        ...details,
                        term_end_month: `${endParts.year}-${month}`,
                      })
                    }
                    disabled={disabled}
                  >
                    <SelectTrigger
                      id={endMonthId}
                      aria-label="End month"
                      aria-invalid={Boolean(errors.term_months)}
                      aria-describedby={
                        errors.term_months ? termMonthsErrorId : undefined
                      }
                      className="min-h-11 w-full rounded-[var(--radius-inner)] border-input bg-card px-3 text-sm shadow-2xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {MONTH_OPTIONS.map((m) => (
                        <SelectItem
                          key={m.value}
                          value={m.value}
                          className="min-h-10"
                        >
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor={endYearId} className="sr-only">
                    End year
                  </Label>
                  <Select
                    value={endParts.year}
                    onValueChange={(year) =>
                      onChange({
                        ...details,
                        term_end_month: `${year}-${endParts.month}`,
                      })
                    }
                    disabled={disabled}
                  >
                    <SelectTrigger
                      id={endYearId}
                      aria-label="End year"
                      aria-invalid={Boolean(errors.term_months)}
                      aria-describedby={
                        errors.term_months ? termMonthsErrorId : undefined
                      }
                      className="min-h-11 w-24 rounded-[var(--radius-inner)] border-input bg-card px-3 text-sm tabular-nums shadow-2xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {yearChoices.map((yr) => (
                        <SelectItem
                          key={yr}
                          value={yr}
                          className="min-h-10 tabular-nums"
                        >
                          {yr}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </fieldset>
          </div>

          {errors.term_months && (
            <FieldError id={termMonthsErrorId} message={errors.term_months} />
          )}

          {deletionDate && (
            <div
              role="status"
              className="grid gap-1 rounded-[var(--radius-inner)] border border-border-subtle bg-card px-3.5 py-2.5 text-xs"
            >
              <p className="font-semibold text-foreground tabular-nums">
                Scheduled deletion: {formatCalendarDate(deletionDate)}{" "}
                (Asia/Manila)
              </p>
              <p className="leading-relaxed text-muted-foreground">
                Class records stay available during the 3-month post-semester
                recovery window after {formatMonthYear(termEndMonth)} until
                scheduled deletion.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SchedulePatternsEditor({
  units,
  onUnitsChange,
  courseHoursText,
  onCourseHoursTextChange,
  courseHoursError,
  patterns,
  onPatternsChange,
  showMissingDays,
  firstFieldRef,
  footerNote,
  disabled = false,
}: {
  units: number;
  onUnitsChange: (units: number) => void;
  courseHoursText?: string | undefined;
  onCourseHoursTextChange?: ((value: string) => void) | undefined;
  courseHoursError?: string | null | undefined;
  patterns: readonly EditablePattern[];
  onPatternsChange: (patterns: EditablePattern[]) => void;
  showMissingDays: boolean;
  firstFieldRef?: React.RefObject<HTMLInputElement | null> | undefined;
  footerNote?: string | undefined;
  disabled?: boolean | undefined;
}) {
  const idPrefix = useId();
  const unitsId = `${idPrefix}-units`;
  const unitsErrorId = `${idPrefix}-units-err`;
  const courseHoursId = `${idPrefix}-course-hours`;
  const courseHoursHelpId = `${idPrefix}-course-hours-help`;
  const courseHoursErrorId = `${idPrefix}-course-hours-err`;
  const [unitsText, setUnitsText] = useState(() =>
    Number.isFinite(units) && units > 0 ? String(units) : "",
  );

  const issues = validatePatterns(patterns);
  const summary = scheduleSummary(patterns);
  const unitsInvalid =
    !Number.isFinite(units) || units < 0.5 || units > 12;

  function toggleWeekday(patternIndex: number, day: Weekday) {
    const next = patterns.map((pattern, idx) => {
      if (idx !== patternIndex) return pattern;
      const exists = pattern.weekdays.includes(day);
      const weekdays = exists
        ? pattern.weekdays.filter((d) => d !== day)
        : [...pattern.weekdays, day].sort((a, b) => a - b);
      return { ...pattern, weekdays };
    });
    onPatternsChange(next);
  }

  function updatePatternTime(
    patternIndex: number,
    field: "start_time" | "end_time",
    value: string,
  ) {
    const next = patterns.map((pattern, idx) =>
      idx === patternIndex ? { ...pattern, [field]: value } : pattern,
    );
    onPatternsChange(next);
  }

  function removePattern(patternIndex: number) {
    if (patterns.length <= 1) return;
    onPatternsChange(patterns.filter((_, idx) => idx !== patternIndex));
  }

  function addPattern() {
    onPatternsChange([...patterns, makePattern()]);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid w-full gap-1.5 sm:w-44">
          <Label htmlFor={unitsId}>Units</Label>
          <Input
            ref={firstFieldRef}
            id={unitsId}
            type="number"
            inputMode="decimal"
            step="0.5"
            min="0.5"
            max="12"
            placeholder="e.g. 3 or 1.5"
            value={unitsText}
            disabled={disabled}
            aria-invalid={showMissingDays && unitsInvalid ? true : undefined}
            aria-describedby={
              showMissingDays && unitsInvalid ? unitsErrorId : undefined
            }
            onChange={(event) => {
              const raw = event.target.value;
              setUnitsText(raw);
              if (raw.trim() === "") {
                onUnitsChange(Number.NaN);
                return;
              }
              const parsed = Number(raw);
              if (Number.isFinite(parsed)) {
                onUnitsChange(Math.round(parsed * 10) / 10);
              }
            }}
            className="text-base tabular-nums [@media(pointer:fine)]:text-sm"
          />
          {showMissingDays && unitsInvalid && (
            <p id={unitsErrorId} className="text-xs text-destructive">
              Enter units between 0.5 and 12 (e.g. 1.5 or 3).
            </p>
          )}
        </div>

        <p className="text-sm font-medium text-muted-foreground tabular-nums">
          {Number.isFinite(units) && units > 0
            ? `${units} ${units === 1 ? "unit" : "units"}`
            : "0 units"}{" "}
          · {summary.meetings}{" "}
          {summary.meetings === 1 ? "meeting" : "meetings"}/week ·{" "}
          {summary.hours} h/week
        </p>
      </div>

      {onCourseHoursTextChange && (
        <div className="grid gap-1.5 rounded-[var(--radius-inner)] border border-border bg-secondary/35 p-4">
          <Label htmlFor={courseHoursId}>
            Total course hours (instructor-confirmed)
          </Label>
          <Input
            id={courseHoursId}
            type="text"
            inputMode="decimal"
            placeholder="e.g. 54"
            value={courseHoursText ?? ""}
            disabled={disabled}
            onChange={(event) => onCourseHoursTextChange(event.target.value)}
            aria-invalid={Boolean(courseHoursError)}
            aria-describedby={
              courseHoursError
                ? `${courseHoursHelpId} ${courseHoursErrorId}`
                : courseHoursHelpId
            }
            className="text-base tabular-nums sm:max-w-52 [@media(pointer:fine)]:text-sm"
          />
          <p
            id={courseHoursHelpId}
            className="text-xs leading-relaxed text-muted-foreground"
          >
            Used for the 20% AF attendance indicator. Leave blank if not yet
            confirmed by the professor; the indicator will show as unavailable
            until set.
          </p>
          <FieldError
            id={courseHoursErrorId}
            message={courseHoursError ?? undefined}
          />
        </div>
      )}

      <div className="grid gap-3">
        {patterns.map((pattern, index) => {
          const patternIssues = issues.filter((i) => i.index === index);
          const overlapDays = new Set(
            patternIssues
              .filter((i) => i.kind === "overlap")
              .map((i) => i.weekday),
          );
          const hasBadTime = patternIssues.some((i) => i.kind === "bad-time");
          const hasNoDays =
            showMissingDays && patternIssues.some((i) => i.kind === "no-days");

          const startId = `${idPrefix}-start-${pattern.id}`;
          const endId = `${idPrefix}-end-${pattern.id}`;
          const timeErrorId = `${idPrefix}-time-err-${pattern.id}`;

          return (
            <div
              key={pattern.id}
              className="grid gap-3.5 rounded-[var(--radius-inner)] border border-border bg-card p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  {patterns.length > 1
                    ? `Schedule ${index + 1}`
                    : "Meeting schedule"}
                </span>
                {patterns.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={disabled}
                    aria-label={`Remove schedule ${index + 1}`}
                    onClick={() => removePattern(index)}
                  >
                    <Trash2 className="size-4 text-muted-foreground" aria-hidden="true" />
                  </Button>
                )}
              </div>

              <fieldset className="grid gap-2" disabled={disabled}>
                <legend className="text-xs font-medium text-muted-foreground">
                  Weekdays
                </legend>
                <div className="grid grid-cols-7 gap-1 pt-0.5 sm:gap-1.5">
                  {WEEKDAYS.map((day) => {
                    const checked = pattern.weekdays.includes(day);
                    const isOverlap = overlapDays.has(day);
                    return (
                      <label
                        key={day}
                        className={cn(
                          "relative inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center rounded-full border px-0 text-xs font-semibold transition-colors select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring sm:min-h-11 sm:text-sm",
                          disabled && "pointer-events-none opacity-50",
                          checked
                            ? isOverlap
                              ? "border-absent bg-absent-surface text-absent"
                              : "border-primary bg-primary text-primary-foreground"
                            : "border-input bg-card text-foreground can-hover:hover:bg-secondary",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={checked}
                          disabled={disabled}
                          aria-label={`${weekdayShort[day]} (${weekdayLetter[day]})`}
                          onChange={() => toggleWeekday(index, day)}
                        />
                        <span aria-hidden="true">{weekdayLetter[day]}</span>
                      </label>
                    );
                  })}
                </div>
                {hasNoDays && (
                  <FieldError
                    id={`${idPrefix}-days-err-${pattern.id}`}
                    message="Select at least one weekday."
                  />
                )}
                {overlapDays.size > 0 && (
                  <FieldError
                    id={`${idPrefix}-overlap-err-${pattern.id}`}
                    message={`${[...overlapDays]
                      .map((d) => weekdayShort[d])
                      .join(", ")} cannot belong to two schedules.`}
                  />
                )}
              </fieldset>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div className="grid min-w-0 gap-1">
                  <Label htmlFor={startId} className="text-xs">
                    Start time
                  </Label>
                  <Input
                    id={startId}
                    type="time"
                    value={pattern.start_time}
                    disabled={disabled}
                    onChange={(event) =>
                      updatePatternTime(index, "start_time", event.target.value)
                    }
                    className="h-10 px-2.5 text-base tabular-nums sm:h-11 sm:px-3 [@media(pointer:fine)]:text-sm"
                    aria-invalid={hasBadTime}
                    aria-describedby={hasBadTime ? timeErrorId : undefined}
                  />
                </div>
                <div className="grid min-w-0 gap-1">
                  <Label htmlFor={endId} className="text-xs">
                    End time
                  </Label>
                  <Input
                    id={endId}
                    type="time"
                    value={pattern.end_time}
                    disabled={disabled}
                    onChange={(event) =>
                      updatePatternTime(index, "end_time", event.target.value)
                    }
                    className="h-10 px-2.5 text-base tabular-nums sm:h-11 sm:px-3 [@media(pointer:fine)]:text-sm"
                    aria-invalid={hasBadTime}
                    aria-describedby={hasBadTime ? timeErrorId : undefined}
                  />
                </div>
              </div>

              {hasBadTime && (
                <FieldError
                  id={timeErrorId}
                  message="End time must be after start time."
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || patterns.length >= 7}
          onClick={addPattern}
        >
          <Plus className="size-4" aria-hidden="true" />
          Add schedule
        </Button>

        {footerNote && (
          <p className="text-xs text-muted-foreground">{footerNote}</p>
        )}
      </div>
    </div>
  );
}

export function StudentRowsEditor({
  rows,
  onRowsChange,
  analysis,
  showErrors,
  firstFieldRef,
  existingCount = 0,
  disabled = false,
}: {
  rows: readonly EditableStudentRow[];
  onRowsChange: (rows: EditableStudentRow[]) => void;
  analysis: StudentRowsAnalysis;
  showErrors: boolean;
  firstFieldRef?: React.RefObject<HTMLInputElement | null> | undefined;
  existingCount?: number | undefined;
  disabled?: boolean | undefined;
}) {
  const idPrefix = useId();
  const surnameRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const givenRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusSurnameId = useRef<string | null>(null);
  const [touchedRows, setTouchedRows] = useState<Set<string>>(new Set());

  useEffect(() => {
    const targetId = pendingFocusSurnameId.current;
    if (!targetId) return;
    pendingFocusSurnameId.current = null;
    surnameRefs.current.get(targetId)?.focus();
  }, [rows]);

  const maxNewRows = Math.max(1, ROSTER_LIMIT - existingCount);
  const displayedCount = existingCount + analysis.nonEmptyRows.length;

  function markTouched(rowId: string) {
    setTouchedRows((prev) => {
      if (prev.has(rowId)) return prev;
      const next = new Set(prev);
      next.add(rowId);
      return next;
    });
  }

  function updateRow(
    index: number,
    patch: Partial<Pick<EditableStudentRow, "surname" | "given_name">>,
  ) {
    onRowsChange(
      rows.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  }

  function addRowAfter(index: number) {
    if (rows.length >= maxNewRows) return;
    const created = makeStudentRow();
    pendingFocusSurnameId.current = created.id;
    const next = [
      ...rows.slice(0, index + 1),
      created,
      ...rows.slice(index + 1),
    ];
    onRowsChange(next);
  }

  function removeRow(index: number) {
    if (rows.length <= 1) {
      const only = rows[0];
      if (only) {
        onRowsChange([{ id: only.id, surname: "", given_name: "" }]);
        pendingFocusSurnameId.current = only.id;
      }
      return;
    }
    onRowsChange(rows.filter((_, idx) => idx !== index));
  }

  function handlePasteSurname(
    event: React.ClipboardEvent<HTMLInputElement>,
    index: number,
  ) {
    const text = event.clipboardData.getData("text");
    const row = rows[index];
    if (!row) return;

    const isMultiOrStructured =
      /\r?\n|\t/.test(text) || (!row.given_name.trim() && text.includes(","));
    if (!isMultiOrStructured) return;

    const input = event.currentTarget;
    const start = input.selectionStart ?? row.surname.length;
    const end = input.selectionEnd ?? row.surname.length;
    const mergedText =
      row.surname.slice(0, start) + text + row.surname.slice(end);

    const parsed = parsePastedNames(mergedText);
    if (parsed.length === 0) return;

    event.preventDefault();

    const availableSlots = Math.max(
      1,
      maxNewRows - (rows.length - 1),
    );
    const limited = parsed.slice(0, availableSlots);
    const first = limited[0];
    if (!first) return;

    const updatedCurrent: EditableStudentRow = {
      id: row.id,
      surname: first.surname,
      given_name: row.given_name.trim() ? row.given_name : first.given_name,
    };

    const insertedRows = limited
      .slice(1)
      .map((item) => makeStudentRow(item));

    const next = [
      ...rows.slice(0, index),
      updatedCurrent,
      ...insertedRows,
      ...rows.slice(index + 1),
    ];
    onRowsChange(next);

    const lastInserted = insertedRows[insertedRows.length - 1];
    if (lastInserted) {
      pendingFocusSurnameId.current = lastInserted.id;
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Tip: paste multiple lines into any Surname field to split into rows
          automatically.
        </p>
        <Badge
          variant={analysis.overLimit ? "destructive" : "secondary"}
          className="tabular-nums"
        >
          {displayedCount} / {ROSTER_LIMIT} students
        </Badge>
      </div>

      <div className="grid gap-2.5">
        {rows.map((row, index) => {
          const rowErr = analysis.rowErrors.get(row.id);
          const showRowErr = showErrors || touchedRows.has(row.id);
          const surnameError = showRowErr ? rowErr?.surname : undefined;
          const givenError = showRowErr ? rowErr?.given_name : undefined;
          const isDuplicate = analysis.duplicateRowIds.has(row.id);
          const composed = !isRowEmpty(row) ? composeRosterName(row) : "";

          const surnameId = `${idPrefix}-surname-${row.id}`;
          const surnameErrId = `${idPrefix}-surname-err-${row.id}`;
          const givenId = `${idPrefix}-given-${row.id}`;
          const givenErrId = `${idPrefix}-given-err-${row.id}`;

          return (
            <div
              key={row.id}
              className={cn(
                "grid gap-2 rounded-[var(--radius-inner)] border p-3 sm:border-0 sm:p-0",
                isDuplicate
                  ? "border-late/45 bg-late-surface/35 sm:rounded-[var(--radius-inner)] sm:border sm:p-2.5"
                  : "border-border-subtle bg-card/60 sm:bg-transparent",
              )}
            >
              <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-[1fr_1fr_auto]">
                <div className="grid gap-1">
                  <Label
                    htmlFor={surnameId}
                    className={index > 0 ? "sm:sr-only" : undefined}
                  >
                    Surname
                  </Label>
                  <Input
                    ref={(node) => {
                      if (node) {
                        surnameRefs.current.set(row.id, node);
                      } else {
                        surnameRefs.current.delete(row.id);
                      }
                      if (index === 0 && firstFieldRef) {
                        firstFieldRef.current = node;
                      }
                    }}
                    id={surnameId}
                    value={row.surname}
                    disabled={disabled}
                    placeholder="Dela Cruz"
                    maxLength={80}
                    autoComplete="off"
                    enterKeyHint="next"
                    onPaste={(event) => handlePasteSurname(event, index)}
                    onChange={(event) =>
                      updateRow(index, { surname: event.target.value })
                    }
                    onBlur={() => markTouched(row.id)}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        givenRefs.current.get(row.id)?.focus();
                      }
                    }}
                    aria-invalid={Boolean(surnameError)}
                    aria-describedby={surnameError ? surnameErrId : undefined}
                  />
                  <FieldError id={surnameErrId} message={surnameError} />
                </div>

                <div className="grid gap-1">
                  <Label
                    htmlFor={givenId}
                    className={index > 0 ? "sm:sr-only" : undefined}
                  >
                    Given name
                  </Label>
                  <Input
                    ref={(node) => {
                      if (node) {
                        givenRefs.current.set(row.id, node);
                      } else {
                        givenRefs.current.delete(row.id);
                      }
                    }}
                    id={givenId}
                    value={row.given_name}
                    disabled={disabled}
                    placeholder="Juan"
                    maxLength={80}
                    autoComplete="off"
                    enterKeyHint="next"
                    onChange={(event) =>
                      updateRow(index, { given_name: event.target.value })
                    }
                    onBlur={() => markTouched(row.id)}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        addRowAfter(index);
                      }
                    }}
                    aria-invalid={Boolean(givenError)}
                    aria-describedby={givenError ? givenErrId : undefined}
                  />
                  <FieldError id={givenErrId} message={givenError} />
                </div>

                <div className={cn("flex justify-end", index === 0 && "sm:pt-6")}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={
                      disabled || (rows.length === 1 && isRowEmpty(row))
                    }
                    aria-label={
                      composed
                        ? `Remove ${composed}`
                        : `Remove student row ${index + 1}`
                    }
                    onClick={() => removeRow(index)}
                  >
                    <X className="size-4 text-muted-foreground" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || rows.length >= maxNewRows}
          onClick={() => addRowAfter(rows.length - 1)}
        >
          <Plus className="size-4" aria-hidden="true" />
          Add student
        </Button>
      </div>

      {analysis.duplicates.length > 0 && (
        <Alert variant="warning" role="status">
          <AlertDescription className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Duplicate {analysis.duplicates.length === 1 ? "name" : "names"}:{" "}
              {analysis.duplicates.join("; ")}. Keep both rows only if two
              students share the same name.
            </span>
          </AlertDescription>
        </Alert>
      )}

      {analysis.overLimit && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            Each class supports up to {ROSTER_LIMIT} students. Remove extra rows
            before continuing.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

export function PreEntryConsentBox({
  compact = false,
}: {
  compact?: boolean | undefined;
}) {
  const [copied, setCopied] = useState(false);
  const [showText, setShowText] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);
  const messageBoxRef = useRef<HTMLTextAreaElement>(null);
  const messageFieldId = useId();
  const headingId = useId();

  useEffect(() => {
    return () => {
      window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function handleCopyMessage() {
    if (!navigator.clipboard) {
      setCopyFailed(true);
      setShowText(true);
      window.setTimeout(() => messageBoxRef.current?.select(), 0);
      return;
    }
    try {
      await navigator.clipboard.writeText(PRE_ENTRY_CONSENT_MESSAGE);
      setCopyFailed(false);
      setCopied(true);
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyFailed(true);
      setShowText(true);
      window.setTimeout(() => messageBoxRef.current?.select(), 0);
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-3 rounded-[var(--radius-inner)] border border-border bg-secondary/40 p-4 text-sm"
    >
      <div className="grid gap-1">
        <h3 id={headingId} className="text-sm font-semibold text-foreground">
          Before entering names: collect classmate consent
        </h3>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Share the{" "}
          <Link
            to="/privacy"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-brand-text underline"
          >
            privacy notice
          </Link>{" "}
          in your class channel and get each classmate&apos;s affirmative
          agreement before entering their name. Anyone who declines stays on the
          existing class attendance sheet with no penalty.
        </p>
        {!compact && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Keep only minimal proof outside Beadles++, such as the date, class
            channel used, and poll or reply record.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleCopyMessage()}
        >
          {copied ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
          <span>{copied ? "Copied message" : "Copy consent message"}</span>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={showText}
          aria-controls={messageFieldId}
          onClick={() => setShowText((prev) => !prev)}
        >
          <span>{showText ? "Hide message" : "View message"}</span>
          <ChevronDown
            className={cn(
              "size-3.5 motion-safe:transition-transform motion-safe:duration-150",
              showText && "rotate-180",
            )}
            aria-hidden="true"
          />
        </Button>
      </div>

      {showText && (
        <div className="grid gap-1.5">
          <Label htmlFor={messageFieldId} className="text-xs">
            {copyFailed
              ? "Clipboard is unavailable. Select and copy the message below:"
              : "Reusable class channel message"}
          </Label>
          <Textarea
            ref={messageBoxRef}
            id={messageFieldId}
            readOnly
            rows={4}
            value={PRE_ENTRY_CONSENT_MESSAGE}
            onFocus={(event) => event.currentTarget.select()}
            className="text-xs leading-relaxed sm:text-sm"
          />
        </div>
      )}
    </section>
  );
}
