import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { BackendClientContext } from "@/lib/backend-client-context";

const figures = [
  ["approved_testers", "Approved testers"],
  ["practice_sessions_published", "Practice sessions published"],
  ["improvements_shipped", "Improvements shipped"],
] as const;
const number = new Intl.NumberFormat("en-PH");
const date = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });

export function BetaProgress() {
  const client = useContext(BackendClientContext);
  const { data, isError, isLoading } = useQuery({
    queryKey: ["beta-progress"],
    enabled: Boolean(client),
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

  return (
    <section aria-labelledby="beta-progress-heading" className="mx-auto grid w-full max-w-xl gap-4 border-y border-border py-5 lg:max-w-none lg:py-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="beta-progress-heading" className="text-lg font-semibold tracking-tight lg:text-2xl">Closed beta progress</h2>
        {data && (
          <p className="text-xs text-muted-foreground">
            Updated <time dateTime={data.updated_at}>{date.format(new Date(data.updated_at))}</time>
          </p>
        )}
      </div>
      {data ? (
        <dl className="grid divide-y divide-border-subtle lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {figures.map(([key, label]) => (
            <div key={key} className="flex items-baseline justify-between gap-4 py-2.5 lg:flex-col lg:gap-1 lg:px-6 lg:first:pl-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="shrink-0 text-xl font-semibold tabular-nums lg:text-3xl">{number.format(data[key])}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          {isLoading ? "Loading beta progress…" : isError ? "Beta progress is temporarily unavailable." : "Beta results will appear after the first testing round."}
        </p>
      )}
    </section>
  );
}
