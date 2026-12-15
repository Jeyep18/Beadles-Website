import { useRef, useState, type KeyboardEvent } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

const RATING_LABELS: Readonly<Record<number, string>> = {
  1: "Needs work",
  2: "Fair",
  3: "Good",
  4: "Great",
  5: "Excellent",
};

/**
 * 1-5 star rating. Selecting the current star again clears the rating.
 * Follows the radio group pattern: one tab stop, arrow keys move and select.
 */
export function RatingInput({
  value,
  onChange,
  disabled,
  legend = "Overall rating",
}: {
  value: number | null;
  onChange: (next: number | null) => void;
  disabled: boolean;
  legend?: string;
}) {
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const shown = value ?? hoverRating;
  const tabStop = value ?? 1;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, star: number) {
    // Same as other radio groups in the app: Right/Down next, Left/Up previous, wrapping.
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (star % 5) + 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? ((star + 3) % 5) + 1
          : event.key === "Home"
            ? 1
            : event.key === "End"
              ? 5
              : null;
    if (next === null) return;
    event.preventDefault();
    onChange(next);
    buttons.current[next - 1]?.focus();
  }

  return (
    <fieldset className="grid min-w-0 gap-2" disabled={disabled}>
      <legend className="sr-only">{legend} (optional)</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-2" aria-hidden="true">
        <span className="text-sm font-medium text-foreground">
          {legend}{" "}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </span>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {shown !== null
            ? `${shown} / 5 · ${RATING_LABELS[shown]}`
            : "Optional, 1 (lowest) to 5 (highest)"}
        </span>
      </div>
      <div
        role="radiogroup"
        aria-label={`${legend} from 1 to 5 stars`}
        onPointerLeave={() => setHoverRating(null)}
        className="grid w-full grid-cols-5 gap-1 min-[360px]:gap-2"
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const active = (shown ?? 0) >= star;
          const selected = value === star;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${star} ${star === 1 ? "star" : "stars"} - ${RATING_LABELS[star]}`}
              ref={(node) => {
                buttons.current[star - 1] = node;
              }}
              tabIndex={star === tabStop ? 0 : -1}
              disabled={disabled}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setHoverRating(star);
              }}
              onKeyDown={(event) => onKeyDown(event, star)}
              onClick={() => {
                setHoverRating(null);
                onChange(value === star ? null : star);
              }}
              className={cn(
                "inline-flex min-h-12 w-full min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-inner)] border transition-colors select-none motion-safe:active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                selected
                  ? "border-late/60 bg-late-surface/75 text-late"
                  : active
                    ? "border-late/35 bg-late-surface/40 text-late"
                    : "border-transparent bg-secondary/70 text-muted-foreground can-hover:hover:border-late/35 can-hover:hover:bg-late-surface/30 can-hover:hover:text-late",
              )}
            >
              <Star
                aria-hidden="true"
                className={cn(
                  "size-5 motion-safe:transition-[scale,rotate] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.2,0,0,1)] sm:size-6",
                  hoverRating === star && !selected && "motion-safe:scale-110",
                  active && "fill-current",
                  selected && active && "scale-125 motion-safe:rotate-[10deg]",
                )}
              />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
