import { markLabels, type Mark } from "./model";

const marks = ["P", "A", "L"] as const;

export function MarkBadge({ mark }: { mark: Mark | "Unknown" | "Cancelled" }) {
  return (
   <span data-mark={mark} className="mark-tone w-fit rounded-md px-2.5 py-1 text-sm font-semibold">
     {mark === "Unknown" || mark === "Cancelled" ? mark : markLabels[mark]}
   </span>
  );
}

export function AttendanceTotals({ counts }: { counts: Record<Mark, number> }) {
  return (
   <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-2" aria-label="Attendance totals">
     {marks.map((mark) => (
       <div key={mark} data-mark={mark} className="mark-tone grid min-w-0 content-start gap-0.5 rounded-lg px-3 py-2">
         <dt className="break-words text-sm font-medium">{markLabels[mark]}</dt>
         <dd className="text-xl leading-tight font-semibold tabular-nums">{counts[mark]}</dd>
       </div>
      ))}
   </dl>
  );
}
