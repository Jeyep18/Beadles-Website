import { cn } from "@/lib/utils";
import { studentStatusLabels, type StudentStatus } from "./model";

/**
 * Non-color-only shape + color glyph for calendar cells and legend:
 * - Present: filled emerald dot (bg-present)
 * - Late: half-filled/split amber dot (bg-late)
 * - Absent: ring + subtle red tint (border-absent bg-absent-surface)
 * - Cancelled: muted slash/dash
 * - Unknown: dashed neutral ring
 */
export function StatusGlyph({
  status,
  className,
}: {
  status: StudentStatus;
  className?: string | undefined;
}) {
  switch (status) {
    case "P":
      return (
        <span
          aria-hidden="true"
          className={cn(
            "inline-block size-2.5 shrink-0 rounded-full bg-present",
            className,
          )}
        />
      );
    case "L":
      return (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-2.5 shrink-0 overflow-hidden rounded-full border border-late bg-late-surface",
            className,
          )}
        >
          <span className="h-full w-1/2 bg-late" />
        </span>
      );
    case "A":
      return (
        <span
          aria-hidden="true"
          className={cn(
            "inline-block size-2.5 shrink-0 rounded-full border-2 border-absent bg-absent-surface",
            className,
          )}
        />
      );
    case "Cancelled":
      return (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-2.5 shrink-0 items-center justify-center",
            className,
          )}
        >
          <span className="h-0.5 w-2.5 -rotate-25 rounded-full bg-muted-foreground" />
        </span>
      );
    case "Unknown":
      return (
        <span
          aria-hidden="true"
          className={cn(
            "inline-block size-2.5 shrink-0 rounded-full border border-dashed border-muted-foreground bg-secondary",
            className,
          )}
        />
      );
  }
}

export function CalendarLegend({ showUnknown }: { showUnknown: boolean }) {
  const items: StudentStatus[] = showUnknown
    ? ["P", "L", "A", "Cancelled", "Unknown"]
    : ["P", "L", "A", "Cancelled"];

  return (
    <ul
      aria-label="Attendance status legend"
      className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-medium text-muted-foreground"
    >
      {items.map((status) => (
        <li key={status} className="inline-flex items-center gap-1.5">
          <StatusGlyph status={status} />
          <span>{studentStatusLabels[status]}</span>
        </li>
      ))}
    </ul>
  );
}
