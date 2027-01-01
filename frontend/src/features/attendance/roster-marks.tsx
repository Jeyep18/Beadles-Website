import { useState } from "react";
import { Clock, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { markLabels as labels } from "./model";
import type { AttendanceDraft } from "./use-attendance-draft";

export function RosterMarks({
  attendance,
  allowLate,
}: {
  attendance: AttendanceDraft;
  allowLate: boolean;
}) {
  const { confirmed, marks, canEdit, toggleMark } = attendance;
  const [search, setSearch] = useState("");
  const filteredRoster = confirmed.roster.filter((row) =>
    row.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  return (
    <>
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p className="hidden text-xs font-medium text-muted-foreground tabular-nums md:block">
          {search.trim().length > 0
            ? `Showing ${filteredRoster.length} of ${confirmed.roster.length} students`
            : `${confirmed.roster.length} ${confirmed.roster.length === 1 ? "student" : "students"} on class list`}
        </p>
        <div className="relative min-w-0 md:ml-auto md:w-72 lg:w-80">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search roster"
            className="h-10 rounded-full pr-10 pl-10 text-base shadow-2xs [@media(pointer:fine)]:text-sm [&::-webkit-search-cancel-button]:hidden"
            placeholder="Search student..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search.length > 0 && (
            <button
              type="button"
              aria-label="Clear roster search"
              onClick={() => setSearch("")}
              className="absolute top-1/2 right-0.5 inline-flex size-9 min-h-0 -translate-y-1/2 cursor-pointer before:absolute before:-inset-1 before:content-[''] items-center justify-center rounded-full text-muted-foreground transition-colors can-hover:hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {/* One continuous register: flat rows with dividers inside a single surface. */}
        {filteredRoster.length > 0 && (
          <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-outer)] bg-surface-raised shadow-raised">
            {filteredRoster.map((row) => {
              const current = marks[row.id] ?? "P";
              const isAbsent = current === "A";
              const isLate = current === "L";
              return (
                <div
                  key={row.id}
                  data-mark={current}
                  className={cn(
                    "attendance-row flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3.5 py-2 motion-safe:transition-colors motion-safe:duration-150 sm:flex-nowrap sm:px-4",
                    isAbsent
                      ? "bg-absent-surface/45"
                      : isLate
                        ? "bg-late-surface/45"
                        : undefined,
                  )}
                >
                  {/* An 8rem floor keeps names readable; below it the controls wrap under the name. */}
                  <div className="grid min-w-0 flex-1 basis-32 gap-0.5">
                    <span className="min-w-0 text-sm leading-snug font-medium text-foreground [overflow-wrap:anywhere] sm:text-[15px]">
                      {row.name}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-medium",
                        isAbsent
                          ? "text-absent"
                          : isLate
                            ? "text-late"
                            : "text-muted-foreground",
                      )}
                    >
                      {labels[current]}
                    </span>
                  </div>

                  <fieldset
                    aria-label={`Attendance for ${row.name}`}
                    className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5"
                    disabled={!canEdit}
                  >
                    <button
                      type="button"
                      data-mark="A"
                      aria-pressed={isAbsent}
                      onClick={() => toggleMark(row.id, "A")}
                      className={cn(
                        "inline-flex min-h-11 w-[5.75rem] cursor-pointer items-center justify-center gap-1 rounded-full border px-3 text-xs font-semibold motion-safe:transition-[background-color,border-color,color] motion-safe:duration-100 select-none motion-safe:active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50",
                        isAbsent
                          ? "border-[var(--mark-ink)] bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
                          : "border-border bg-card text-muted-foreground can-hover:hover:border-absent/40 can-hover:hover:text-absent",
                      )}
                    >
                      <X aria-hidden="true" className="size-3.5 stroke-[2.5]" />
                      <span>{labels.A}</span>
                    </button>
                    {allowLate && (
                      <button
                        type="button"
                        data-mark="L"
                        aria-pressed={isLate}
                        onClick={() => toggleMark(row.id, "L")}
                        className={cn(
                          "inline-flex min-h-11 w-[5.25rem] cursor-pointer items-center justify-center gap-1 rounded-full border px-3 text-xs font-semibold motion-safe:transition-[background-color,border-color,color] motion-safe:duration-100 select-none motion-safe:active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50",
                          isLate
                            ? "border-[var(--mark-ink)] bg-[var(--mark-ink)] text-[var(--mark-solid-ink)]"
                            : "border-border bg-card text-muted-foreground can-hover:hover:border-late/40 can-hover:hover:text-late",
                        )}
                      >
                        <Clock aria-hidden="true" className="size-3.5 stroke-[2.25]" />
                        <span>{labels.L}</span>
                      </button>
                    )}
                  </fieldset>
                </div>
              );
            })}
          </div>
        )}
        {confirmed.roster.length > 0 && filteredRoster.length === 0 && (
          <p className="min-w-0 rounded-[var(--radius-outer)] bg-surface-raised p-4 text-sm text-muted-foreground shadow-raised [overflow-wrap:anywhere]">
            No roster members match &quot;{search}&quot;.
          </p>
        )}
      </div>
    </>
  );
}
