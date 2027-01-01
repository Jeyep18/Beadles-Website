import { useEffect, useRef, useState, type RefObject } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { localClock, totals } from "./model";
import type { AttendanceDraft } from "./use-attendance-draft";

/**
 * True once the element has scrolled up behind the sticky app header. Without
 * IntersectionObserver (old browsers, jsdom) it stays false and the full card
 * is the only toolbar.
 */
function useScrolledPast(ref: RefObject<HTMLElement | null>) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const headerHeight =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-header-h")) ||
      56;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const top = entry.rootBounds?.top ?? headerHeight;
        setPast(!entry.isIntersecting && entry.boundingClientRect.bottom <= top);
      },
      { rootMargin: `-${Math.round(headerHeight)}px 0px 0px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return past;
}

export function EditorToolbar({
  attendance,
  allowLate,
}: {
  attendance: AttendanceDraft;
  allowLate: boolean;
}) {
  const {
    marks,
    confirmed,
    canUndo,
    command,
    gate,
    dirty,
    conflict,
    published,
    review,
    canEdit,
    undo,
  } = attendance;
  const toolbarRef = useRef<HTMLElement>(null);
  const toolbarHidden = useScrolledPast(toolbarRef);
  const counts = totals(marks);
  const status = published
    ? "Published"
    : command.busy
      ? review
        ? "Publishing"
        : "Saving"
      : conflict
        ? "Conflict"
        : !command.online || gate === "connection" || command.uncertain
          ? "Connection error. Changes are not confirmed."
          : command.error
            ? command.error.message
            : gate === "checking"
              ? "Checking server revisions"
              : dirty
                ? "Unsaved changes"
                : (
                    <>
                      Draft saved at{" "}
                      <span className="inline-block max-w-full tabular-nums">
                        {localClock(confirmed.saved_at)} (Manila time)
                      </span>
                    </>
                  );
  const statusDotClass = published
    ? "bg-present"
    : command.busy
      ? "bg-primary motion-safe:animate-pulse"
      : conflict || Boolean(command.error)
        ? "bg-absent"
        : !command.online ||
            gate === "connection" ||
            command.uncertain ||
            gate === "checking" ||
            dirty
          ? "bg-late"
          : "bg-present";

  return (
    <>
      {/* Compact pill that docks under the navbar once the full card scrolls away. */}
      <div className="sticky top-[calc(var(--app-header-h,3.5rem)+0.375rem)] z-20 -mb-3.5 h-0">
        {toolbarHidden && (
          <div className="attendance-pill app-header-pill flex min-h-14 items-center gap-2 rounded-full py-1.5 pr-1.5 pl-4">
            <span
              aria-hidden="true"
              className={cn("size-2 shrink-0 rounded-full", statusDotClass)}
            />
            <span
              aria-hidden="true"
              className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground"
            >
              {status}
            </span>
            <span
              aria-hidden="true"
              className="flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums"
            >
              <span data-mark="P" className="rounded-full bg-[var(--mark-fill)] px-2 py-0.5 text-[var(--mark-ink)]">
                P {counts.P}
              </span>
              <span data-mark="A" className="rounded-full bg-[var(--mark-fill)] px-2 py-0.5 text-[var(--mark-ink)]">
                A {counts.A}
              </span>
              {allowLate && (
                <span data-mark="L" className="rounded-full bg-[var(--mark-fill)] px-2 py-0.5 text-[var(--mark-ink)]">
                  L {counts.L}
                </span>
              )}
            </span>
            {canUndo ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Undo"
                title="Undo"
                className="size-11 shrink-0 rounded-full"
                disabled={!canEdit}
                onClick={undo}
              >
                <Undo2 aria-hidden="true" className="size-4" />
              </Button>
            ) : (
              <span aria-hidden="true" className="w-1" />
            )}
          </div>
        )}
      </div>
      <header
        ref={toolbarRef}
        className="attendance-toolbar grid gap-2 rounded-[var(--radius-outer)] bg-surface-raised px-3.5 py-3 shadow-raised sm:px-5 sm:py-3.5"
      >
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-2">
          <div className="grid min-w-0 gap-0.5">
            <h2
              id="attendance-editor"
              tabIndex={-1}
              className="text-base font-semibold tracking-tight sm:text-lg"
            >
              Mark attendance
            </h2>
            <div className="flex min-w-0 items-start gap-1.5">
              <span
                aria-hidden="true"
                className={cn("mt-1 size-2 shrink-0 rounded-full", statusDotClass)}
              />
              <p
                className="min-w-0 text-xs font-medium text-muted-foreground [overflow-wrap:anywhere] max-[360px]:min-h-[2lh]"
                role="status"
              >
                {status}
              </p>
            </div>
          </div>
          {canUndo && !toolbarHidden && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Undo"
              title="Undo"
              className="size-11 shrink-0"
              disabled={!canEdit}
              onClick={undo}
            >
              <Undo2 aria-hidden="true" className="size-4" />
            </Button>
          )}
        </div>

        <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold tabular-nums sm:text-xs">
          <span
            data-mark="P"
            className="inline-flex items-center rounded-full bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
          >
            Present {counts.P}
          </span>
          <span
            data-mark="A"
            className="inline-flex items-center rounded-full bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
          >
            Absent {counts.A}
          </span>
          {allowLate && (
            <span
              data-mark="L"
              className="inline-flex items-center rounded-full bg-[var(--mark-fill)] px-2.5 py-0.5 text-[var(--mark-ink)]"
            >
              Late {counts.L}
            </span>
          )}
          <span className="ml-auto text-xs font-medium text-muted-foreground">
            {confirmed.roster.length} eligible
          </span>
        </p>
      </header>
    </>
  );
}
