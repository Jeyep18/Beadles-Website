import { useContext, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BackendClientContext } from "@/lib/backend-client-context";
import { loadDemoFeedbackMetrics } from "./demo-feedback-api";

const number = new Intl.NumberFormat("en-PH");
const COUNT_DURATION_MS = 650;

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
      const progress = Math.min(1, (now - startTime) / COUNT_DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startValue + (value - startValue) * eased);
      if (next !== currentRef.current) {
        currentRef.current = next;
        setDisplayed(next);
      }
      if (progress < 1) frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [value, reducedMotion]);

  // Screen readers get the final value once instead of every animation frame.
  return (
    <>
      <span aria-hidden="true">{number.format(reducedMotion ? value : displayed)}</span>
      <span className="sr-only">{number.format(value)}</span>
    </>
  );
}

const figureRow =
  "flex items-baseline justify-between gap-4 py-3 lg:flex-col-reverse lg:items-start lg:gap-2 lg:px-7 lg:py-1 lg:first:pl-0 lg:last:pr-0";
const figureValue =
  "shrink-0 text-2xl font-semibold tracking-tight text-foreground tabular-nums lg:text-5xl lg:leading-none lg:tracking-[-0.03em]";

/**
 * Public count of accepted /demo feedback. Anonymous ratings can be gamed, so no
 * public average is shown. Never shows a false zero on failure.
 */
export function DemoFeedbackMetrics() {
  const client = useContext(BackendClientContext);
  const query = useQuery({
    queryKey: ["demo-feedback-metrics"],
    enabled: Boolean(client),
    queryFn: ({ signal }) => loadDemoFeedbackMetrics(client!, signal),
  });
  const data = query.data;
  const unavailable = !client || query.isError;

  return (
    <section
      aria-labelledby="demo-feedback-heading"
      className="mx-auto grid w-full max-w-xl gap-5 py-4 lg:max-w-none lg:gap-7 lg:py-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="demo-feedback-heading" className="text-lg font-semibold tracking-tight lg:text-2xl">
          Demo feedback
        </h2>
        <p className="text-xs text-muted-foreground">From public demo responses</p>
      </div>
      {data ? (
        <dl className="grid">
          <div className={figureRow}>
            <dt className="text-sm text-muted-foreground lg:text-[0.9375rem]">Demo responses</dt>
            <dd className={figureValue}>
              {data.responses === 0 ? "0" : <AnimatedCount value={data.responses} />}
            </dd>
          </div>
        </dl>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          {unavailable
            ? "Demo feedback figures are unavailable right now."
            : "Loading demo feedback…"}
        </p>
      )}
    </section>
  );
}
