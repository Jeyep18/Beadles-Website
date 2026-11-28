import { useContext, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BackendClientContext } from "@/lib/backend-client-context";

const figures = [
  ["approved_testers", "Approved testers"],
  ["practice_sessions_published", "Practice sessions published"],
  ["improvements_shipped", "Improvements shipped"],
] as const;
const number = new Intl.NumberFormat("en-PH");
const date = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });

const COUNT_DURATION_MS = 650;

function readDevPreviewSnapshot() {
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

  const query = useQuery({
    queryKey: ["beta-progress"],
    enabled: Boolean(client) && !previewSnapshot,
    queryFn: async ({ signal }) => {
      const { data, error } = await client!
        .from("beta_progress_snapshot")
        .select("approved_testers,practice_sessions_published,improvements_shipped,updated_at")
        .abortSignal(signal)
        .retry(false)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const data = previewSnapshot ?? query.data;
  const isLoading = !previewSnapshot && query.isLoading;
  const isError = !previewSnapshot && query.isError;

  return (
    <section
      aria-labelledby="beta-progress-heading"
      className="mx-auto grid w-full max-w-xl gap-5 py-4 lg:max-w-none lg:gap-7 lg:py-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="beta-progress-heading" className="text-lg font-semibold tracking-tight lg:text-2xl">
          Closed beta progress
        </h2>
        {data && (
          <p className="text-xs text-muted-foreground">
            Updated <time dateTime={data.updated_at}>{date.format(new Date(data.updated_at))}</time>
          </p>
        )}
      </div>
      {data ? (
        <dl className="grid divide-y divide-border-subtle lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {figures.map(([key, label]) => (
            <div
              key={key}
              className="flex items-baseline justify-between gap-4 py-3 lg:flex-col-reverse lg:items-start lg:gap-2 lg:px-8 lg:py-1 lg:first:pl-0 lg:last:pr-0"
            >
              <dt className="text-sm text-muted-foreground lg:text-[0.9375rem]">{label}</dt>
              <dd className="shrink-0 text-2xl font-semibold tracking-tight text-foreground tabular-nums lg:text-5xl lg:leading-none lg:tracking-[-0.03em]">
                <AnimatedCount value={data[key]} />
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          {isLoading
            ? "Loading beta progress…"
            : isError
              ? "Beta progress is temporarily unavailable."
              : "Beta results will appear after the first testing round."}
        </p>
      )}
    </section>
  );
}
