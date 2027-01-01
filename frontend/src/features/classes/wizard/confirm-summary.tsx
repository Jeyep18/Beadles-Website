import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import {
  composeRosterName,
  formatCalendarDate,
  formatMonthYear,
  formatPattern,
  formatSchoolYear,
  semesterLabels,
} from "../model";
import type { CreateClassDraft } from "./use-create-class-draft";
import type { WizardStep } from "./wizard-helpers";

export function ConfirmSummary({
  draft,
  rosterPreviewOpen,
  onRosterPreviewOpenChange,
  onEditStep,
}: {
  draft: CreateClassDraft;
  rosterPreviewOpen: boolean;
  onRosterPreviewOpenChange: (open: boolean) => void;
  onEditStep: (step: WizardStep) => void;
}) {
  return (
    <div className="divide-y divide-border-subtle rounded-[var(--radius-inner)] border border-border bg-card">
      <div className="flex items-start justify-between gap-3 p-4">
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-xs font-medium text-muted-foreground">
            Details
          </span>
          <p className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
            {draft.details.title.trim()}
          </p>
          <p className="text-sm text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
            {draft.details.code.trim()} · {draft.details.section.trim()} ·{" "}
            {semesterLabels[draft.details.semester]}{" "}
            {formatSchoolYear(draft.details.school_year)}
          </p>
          {draft.details.term_start_month && draft.details.term_end_month && (
            <p className="text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
              Semester: {formatMonthYear(draft.details.term_start_month)}{" "}
              to {formatMonthYear(draft.details.term_end_month)}
              {draft.deletionDate
                ? ` · Scheduled deletion: ${formatCalendarDate(draft.deletionDate)} (Manila time)`
                : ""}
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={() => onEditStep(1)}
        >
          Edit
        </Button>
      </div>

      <div className="flex items-start justify-between gap-3 p-4">
        <div className="grid min-w-0 flex-1 gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Schedule
          </span>
          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            {draft.units} {draft.units === 1 ? "unit" : "units"} ·{" "}
            {draft.schedStats.meetings}{" "}
            {draft.schedStats.meetings === 1 ? "meeting" : "meetings"}
            /week · {draft.schedStats.hours} h/week
          </p>
          <div className="flex flex-wrap gap-1.5">
            {draft.patterns.map((p) => (
              <Badge
                key={p.id}
                variant="secondary"
                className="font-medium tabular-nums"
              >
                {formatPattern(p)}
              </Badge>
            ))}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={() => onEditStep(2)}
        >
          Edit
        </Button>
      </div>

      <div className="grid gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-w-0 flex-1 gap-0.5">
            <span className="text-xs font-medium text-muted-foreground">
              Class list
            </span>
            <p className="text-sm font-semibold text-foreground tabular-nums">
              {draft.rosterAnalysis.validRows.length}{" "}
              {draft.rosterAnalysis.validRows.length === 1
                ? "student"
                : "students"}
            </p>
            {draft.beadleSurname.trim().length > 0 && (
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                Plus you (linked automatically):{" "}
                <span className="font-medium text-foreground">
                  {composeRosterName({
                    surname: draft.beadleSurname,
                    given_name: draft.beadleGivenName,
                  })}
                </span>
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="shrink-0"
            onClick={() => onEditStep(3)}
          >
            Edit
          </Button>
        </div>

        <Collapsible
          open={rosterPreviewOpen}
          onOpenChange={onRosterPreviewOpenChange}
        >
          <CollapsibleTrigger
            type="button"
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-xs font-medium text-brand-text underline decoration-border can-hover:hover:decoration-current"
          >
            <span>
              {rosterPreviewOpen
                ? "Hide student names"
                : "Preview student names"}
            </span>
            <ChevronDown
              className={cn(
                "size-3.5 motion-safe:transition-transform motion-safe:duration-150",
                rosterPreviewOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-2">
            <ol className="max-h-48 list-inside list-decimal space-y-1 overflow-y-auto rounded-[var(--radius-inner)] bg-secondary/50 p-3 text-xs text-foreground tabular-nums">
              {draft.rosterAnalysis.validRows.map((row) => (
                <li
                  key={row.id}
                  className="[overflow-wrap:anywhere]"
                >
                  {composeRosterName(row)}
                </li>
              ))}
            </ol>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </div>
  );
}
