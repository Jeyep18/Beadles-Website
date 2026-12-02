import { useContext, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { BackendClientContext } from "@/lib/backend-client-context";
import { cn } from "@/lib/utils";

interface BetaProgressSnapshot {
  approved_testers: number;
  practice_sessions_published: number;
  improvements_shipped: number;
  feedback_rating_avg?: number | null;
  feedback_rating_count?: number;
  updated_at: string;
}

const figures = [
  ["approved_testers", "Approved beadles"],
  ["practice_sessions_published", "Sessions published"],
  ["improvements_shipped", "Improvements shipped"],
] as const;
const number = new Intl.NumberFormat("en-PH");
const ratingNumber = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const date = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });

const COUNT_DURATION_MS = 650;

function readDevPreviewSnapshot(): BetaProgressSnapshot | null {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  const localHost =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";
  if (!localHost) return null;
  if (new URLSearchParams(window.location.search).get("preview-metrics") !== "1") {
    return null;
  }
  return {
    approved_testers: 14,
    practice_sessions_published: 48,
    improvements_shipped: 12,
    feedback_rating_avg: 4.8,
    feedback_rating_count: 11,
    updated_at: "2026-11-28T07:37:59.000Z",
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function AnimatedCount({ value }: { value: number }) {
  const reducedMotion =
    prefersReducedMotion() ||
    typeof window === "undefined" ||
    typeof window.requestAnimationFrame !== "function";
  const [displayed, setDisplayed] = useState(0);
  const currentRef = useRef(0);

  useEffect(() => {
    if (reducedMotion) return;
    const startValue = currentRef.current;
    if (startValue === value) return;
    let frameId = 0;
    const startTime = window.performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / COUNT_DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startValue + (value - startValue) * eased);
      if (next !== currentRef.current) {
        currentRef.current = next;
        setDisplayed(next);
      }
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = value;
        setDisplayed(value);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [value, reducedMotion]);

  return <>{number.format(reducedMotion ? value : displayed)}</>;
}

export function BetaProgress() {
  const client = useContext(BackendClientContext);
  const previewSnapshot = readDevPreviewSnapshot();

  const query = useQuery<BetaProgressSnapshot | null>({
    queryKey: ["beta-progress"],
    enabled: Boolean(client) && !previewSnapshot,
    queryFn: async ({ signal }) => {
      const full = await client!
        .from("beta_progress_snapshot")
        .select(
          "approved_testers,practice_sessions_published,improvements_shipped,feedback_rating_avg,feedback_rating_count,updated_at",
        )
        .abortSignal(signal)
        .retry(false)
        .maybeSingle();
      if (!full.error) return full.data as BetaProgressSnapshot | null;

      // Graceful fallback if the hosted database has not applied the rating columns yet.
      const legacy = await client!
        .from("beta_progress_snapshot")
        .select("approved_testers,practice_sessions_published,improvements_shipped,updated_at")
        .abortSignal(signal)
        .retry(false)
        .maybeSingle();
      if (legacy.error) throw legacy.error;
      return legacy.data as BetaProgressSnapshot | null;
    },
  });

  const data = previewSnapshot ?? query.data;
  const isLoading = !previewSnapshot && query.isLoading;
  const isError = !previewSnapshot && query.isError;
  const ratingCount = Number(data?.feedback_rating_count ?? 0);
  const ratingAvg =
    data?.feedback_rating_avg !== null && data?.feedback_rating_avg !== undefined
      ? Number(data.feedback_rating_avg)
      : null;
  const showRating = ratingCount > 0 && ratingAvg !== null && Number.isFinite(ratingAvg);

  return (
    <section
      aria-labelledby="beta-progress-heading"
      className="mx-auto grid w-full max-w-xl gap-5 py-4 lg:max-w-none lg:gap-7 lg:py-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="beta-progress-heading" className="text-lg font-semibold tracking-tight lg:text-2xl">
          Community activity
        </h2>
        {data && (
          <p className="text-xs text-muted-foreground">
            Updated <time dateTime={data.updated_at}>{date.format(new Date(data.updated_at))}</time>
          </p>
        )}
      </div>
      {data ? (
        <dl
          className={cn(
            "grid divide-y divide-border-subtle lg:divide-x lg:divide-y-0",
            showRating ? "lg:grid-cols-4" : "lg:grid-cols-3",
          )}
        >
          {figures.map(([key, label]) => (
            <div
              key={key}
              className="flex items-baseline justify-between gap-4 py-3 lg:flex-col-reverse lg:items-start lg:gap-2 lg:px-7 lg:py-1 lg:first:pl-0 lg:last:pr-0"
            >
              <dt className="text-sm text-muted-foreground lg:text-[0.9375rem]">{label}</dt>
              <dd className="shrink-0 text-2xl font-semibold tracking-tight text-foreground tabular-nums lg:text-5xl lg:leading-none lg:tracking-[-0.03em]">
                <AnimatedCount value={data[key]} />
              </dd>
            </div>
          ))}

          {showRating && (
            <div className="flex items-baseline justify-between gap-4 py-3 lg:flex-col-reverse lg:items-start lg:gap-2 lg:px-7 lg:py-1 lg:last:pr-0">
              <dt className="text-sm text-muted-foreground lg:text-[0.9375rem]">
                Average feedback rating{" "}
                <span className="text-xs tabular-nums">
                  ({number.format(ratingCount)}{" "}
                  {ratingCount === 1 ? "rating" : "ratings"})
                </span>
              </dt>
              <dd className="inline-flex shrink-0 items-center gap-1.5 text-2xl font-semibold tracking-tight text-foreground tabular-nums lg:text-5xl lg:leading-none lg:tracking-[-0.03em]">
                <Star
                  aria-hidden="true"
                  className="size-5 fill-late text-late lg:size-8"
                />
                <span>{ratingNumber.format(ratingAvg)}</span>
                <span className="text-base font-medium text-muted-foreground lg:text-xl">
                  / 5
                </span>
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          {isLoading
            ? "Loading community activity…"
            : isError
              ? "Community activity is temporarily unavailable."
              : "Community activity will appear after the first classes publish attendance."}
        </p>
      )}
    </section>
  );
}
