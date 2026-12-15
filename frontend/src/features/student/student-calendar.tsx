import { format } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMeetingTime } from "@/features/attendance/mark-display";
import { cn } from "@/lib/utils";
import { DesktopDetailPopover } from "./meeting-detail-sheet";
import {
  buildMonthGrid,
  primaryDayStatus,
  shiftMonth,
  studentStatusLabels,
  type StudentContactRow,
  type StudentMeetingEntry,
  type StudentStatus,
} from "./model";
import { CalendarLegend, StatusGlyph } from "./status-visuals";

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function dayStatusStyles(status: StudentStatus, selected: boolean): string {
  switch (status) {
    case "P":
      return cn(
        "border border-present/30 bg-present-surface/55 text-foreground can-hover:hover:bg-present-surface",
        selected && "ring-2 ring-present/60",
      );
    case "L":
      return cn(
        "border border-late/40 bg-late-surface/70 text-foreground can-hover:hover:bg-late-surface",
        selected && "ring-2 ring-late/60",
      );
    case "A":
      return cn(
        "border border-absent bg-absent-surface text-absent can-hover:hover:bg-absent-surface/80",
        selected && "ring-2 ring-absent/65",
      );
    case "Cancelled":
      return cn(
        "border border-dashed border-border bg-secondary/65 text-muted-foreground can-hover:hover:bg-secondary",
        selected && "ring-2 ring-border",
      );
    case "Unknown":
      return cn(
        "border border-dashed border-muted-foreground/60 bg-secondary/50 text-foreground can-hover:hover:bg-secondary",
        selected && "ring-2 ring-border",
      );
  }
}

export interface DetailSelection {
  triggerKey: string;
  dateKey: string;
  entries: readonly StudentMeetingEntry[];
}

export function StudentMonthCalendar({
  month,
  onMonthChange,
  todayKey,
  byDate,
  hasUnknown,
  isDesktop,
  selection,
  onSelect,
  onClearSelection,
  classTitle,
  contacts,
  legacyContact,
}: {
  month: Date;
  onMonthChange: (next: Date) => void;
  todayKey: string;
  byDate: ReadonlyMap<string, StudentMeetingEntry[]>;
  hasUnknown: boolean;
  isDesktop: boolean;
  selection: DetailSelection | null;
  onSelect: (next: DetailSelection) => void;
  onClearSelection: () => void;
  classTitle: string;
  contacts: readonly StudentContactRow[];
  legacyContact: string | null;
}) {
  const cells = buildMonthGrid(month, todayKey);
  const weeks: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  const monthLabel = format(month, "MMMM yyyy");

  return (
    <section
      aria-label="Monthly attendance calendar"
      className="beadle-card grid gap-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CalendarLegend showUnknown={hasUnknown} />
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Previous month"
          onClick={() => onMonthChange(shiftMonth(month, -1))}
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Button>

        <h2
          aria-live="polite"
          className="text-sm font-semibold tracking-tight text-foreground sm:text-base"
        >
          {monthLabel}
        </h2>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Next month"
          onClick={() => onMonthChange(shiftMonth(month, 1))}
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </Button>
      </div>

      {/* Keep the card aligned with its neighbors. Tighten only the date
          grid when seven 44px days and six 4px gaps no longer fit. */}
      <div role="table" aria-label={monthLabel} className="grid gap-1 @max-[364px]/calendar:-mx-2.5">
        <div role="rowgroup">
        <div role="row" className="grid grid-cols-7 gap-1 @max-[344px]/calendar:gap-x-0 sm:gap-1.5">
          {WEEKDAY_HEADERS.map((day) => (
            <div
              key={day}
              role="columnheader"
              aria-label={day}
              className="py-1 text-center text-xs font-medium text-muted-foreground select-none"
            >
              {day}
            </div>
          ))}
        </div>
        </div>

        <div role="rowgroup" className="grid gap-1 sm:gap-1.5">
          {weeks.map((week, weekIdx) => (
            <div
              key={week[0]?.dateKey ?? weekIdx}
              role="row"
              className="grid grid-cols-7 gap-1 @max-[344px]/calendar:gap-x-0 sm:gap-1.5"
            >
              {week.map((cell) => {
                const dayEntries = byDate.get(cell.dateKey);
                const fullDateLabel = format(cell.date, "EEEE, MMMM d, yyyy");

                if (!dayEntries || dayEntries.length === 0) {
                  return (
                    <div
                      key={cell.dateKey}
                      role="cell"
                      aria-label={
                        cell.isToday ? `${fullDateLabel}, Today` : fullDateLabel
                      }
                      className={cn(
                        "flex min-h-11 flex-col items-center justify-center rounded-[var(--radius-inner)] py-1 text-xs font-medium tabular-nums select-none sm:min-h-12 sm:text-sm",
                        cell.inCurrentMonth
                          ? "text-foreground/80"
                          : "text-muted-foreground/75",
                        cell.isToday && "ring-1 ring-border font-semibold",
                      )}
                    >
                      <span>{cell.dayNumber}</span>
                      <span aria-hidden="true" className="mt-1 size-2.5" />
                    </div>
                  );
                }

                const status = primaryDayStatus(dayEntries);
                const triggerKey = `cal-${cell.dateKey}`;
                const isSelected = selection?.triggerKey === triggerKey;
                const ariaSummary = dayEntries
                  .map(
                    (entry) =>
                      `${studentStatusLabels[entry.status]} (${formatMeetingTime(entry.meeting.scheduled_time)})`,
                  )
                  .join(", ");

                const dayButton = (
                  <button
                    type="button"
                    aria-label={`${fullDateLabel}: ${ariaSummary}`}
                    aria-expanded={isSelected}
                    onClick={() => {
                      if (!isDesktop) {
                        onSelect({
                          triggerKey,
                          dateKey: cell.dateKey,
                          entries: dayEntries,
                        });
                      }
                    }}
                    className={cn(
                      "relative flex min-h-11 w-full cursor-pointer flex-col items-center justify-center rounded-[var(--radius-inner)] py-1 text-xs font-semibold tabular-nums select-none motion-safe:transition-[transform,background-color,border-color,box-shadow] motion-safe:duration-150 motion-safe:active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-12 sm:text-sm",
                      dayStatusStyles(status, isSelected),
                      !cell.inCurrentMonth && "opacity-60",
                      cell.isToday && !isSelected && "ring-1 ring-primary/50",
                    )}
                  >
                    <span
                      className={cn(
                        status === "Cancelled" &&
                          "line-through decoration-muted-foreground/70",
                      )}
                    >
                      {cell.dayNumber}
                    </span>
                    <span className="mt-1 flex items-center gap-0.5">
                      <StatusGlyph status={status} />
                      {dayEntries.length > 1 && (
                        <span
                          aria-hidden="true"
                          className="text-[9px] leading-none font-bold text-muted-foreground"
                        >
                          +{dayEntries.length - 1}
                        </span>
                      )}
                    </span>
                  </button>
                );

                return (
                  <div key={cell.dateKey} role="cell" className="min-w-0">
                    {isDesktop ? (
                      <DesktopDetailPopover
                        open={isSelected}
                        onOpenChange={(open) => {
                          if (open) {
                            onSelect({
                              triggerKey,
                              dateKey: cell.dateKey,
                              entries: dayEntries,
                            });
                          } else {
                            onClearSelection();
                          }
                        }}
                        dateKey={cell.dateKey}
                        entries={dayEntries}
                        classTitle={classTitle}
                        contacts={contacts}
                        legacyContact={legacyContact}
                      >
                        {dayButton}
                      </DesktopDetailPopover>
                    ) : (
                      dayButton
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
