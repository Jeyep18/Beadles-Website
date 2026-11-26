import { Ban, Check, Clock, HelpCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { markLabels, type Mark } from "./model";

const marks = ["P", "A", "L"] as const;

const badgeIcons = {
  P: Check,
  A: X,
  L: Clock,
  Unknown: HelpCircle,
  Cancelled: Ban,
} as const;

const meetingDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function MarkBadge({ mark }: { mark: Mark | "Unknown" | "Cancelled" }) {
  const isMark = mark === "P" || mark === "A" || mark === "L";
  const label = isMark ? markLabels[mark] : mark;
  const Icon = badgeIcons[mark];
  return (
    <span
      data-mark={mark}
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-pill)] px-2.5 py-1 text-xs leading-none font-semibold",
        isMark
          ? "bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
          : "border border-border bg-secondary text-muted-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0 stroke-[2.5]" />
      <span>{label}</span>
    </span>
  );
}

export function AttendanceTotals({ counts }: { counts: Record<Mark, number> }) {
  return (
    <dl
      className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6.25rem),1fr))] gap-2"
      aria-label="Attendance totals"
    >
      {marks.map((mark) => (
        <div
          key={mark}
          data-mark={mark}
          className="grid min-w-0 content-start gap-1 rounded-[var(--radius-inner)] bg-[var(--mark-fill)] px-3 py-2.5 text-[var(--mark-ink)]"
        >
          <dt className="flex items-center gap-1.5 text-xs font-semibold break-words">
            <span
              aria-hidden="true"
              className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--mark-ink)] text-[10px] font-bold text-[var(--mark-solid-ink)]"
            >
              {mark}
            </span>
            <span>{markLabels[mark]}</span>
          </dt>
          <dd className="text-2xl leading-tight font-bold tabular-nums">
            {counts[mark]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function formatMeetingDate(localDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate.trim());
  if (!match) return localDate;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return localDate;
  }
  return meetingDateFormatter.format(date);
}

// eslint-disable-next-line react-refresh/only-export-components
export function formatMeetingTime(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] ? Number(match[3]) : 0;
  if (hour > 23 || minute > 59 || second > 59) {
    return hhmm;
  }
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${String(minute).padStart(2, "0")} ${period}`;
}
