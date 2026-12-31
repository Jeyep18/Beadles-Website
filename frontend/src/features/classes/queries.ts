import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { useVerificationPaused } from "@/features/auth/context";
import { ClassesContext } from "./context";
import type { ClassesGateway, ClassRecord, LaunchStatus, WorkspaceData } from "./gateway";

export {
  countUsedClassSlots,
  formatClassSlotUsage,
  resolveCreateClassState,
  type ClassAccessSummary,
  type CreateClassState,
} from "./access/create-class-state";

/** Single shared query for the signed-in user's class projection. Key: ["classes", userId]. */
export function useClassesData(userId: string) {
  const gateway = useContext(ClassesContext);
  const paused = useVerificationPaused();
  return useQuery({
    queryKey: ["classes", userId],
    queryFn: () => (gateway as ClassesGateway).load(userId),
    enabled: Boolean(gateway) && !paused,
    retry: false,
    // Commands invalidate this query, so a quick app switch need not refetch
    // every class table again.
    staleTime: 15_000,
    refetchInterval: (current) => {
      const snapshot = current.state.data;
      if (!snapshot) return false;
      // Separate class and request reads can straddle an approval commit.
      const awaitingClass = snapshot.requests.some(
        (request) =>
          request.user_id === userId &&
          (request.state === "pending" ||
            (request.state === "approved" &&
              !snapshot.classes.some((row) => row.id === request.class_id))),
      );
      return awaitingClass ? 10_000 : false;
    },
  });
}

export type ClassRole = "manager" | "student";

/** Manager role requires both ownership and enabled beadle access. */
export function classRole(
  row: ClassRecord,
  userId: string,
  data: Pick<WorkspaceData, "canCreate">,
): ClassRole {
  return row.main_beadle_id === userId && data.canCreate ? "manager" : "student";
}

export function patternsFor(data: WorkspaceData, classId: string) {
  return (data.patterns ?? [])
    .filter((pattern) => pattern.class_id === classId)
    .sort((a, b) => a.position - b.position);
}

/** Current class list: excludes removed students. Sorted by roster name (surname first). */
export function classListFor(data: WorkspaceData, classId: string) {
  return data.enrollments
    .filter((row) => row.class_id === classId && !row.removed_at)
    .sort((a, b) =>
      a.roster_name.localeCompare(b.roster_name, "en", { sensitivity: "base" }),
    );
}

/**
 * Server launch switches, shared by the landing page, About page and workspace hold.
 * Refetches every minute and on focus so an owner change shows up without a redeploy.
 * Gateways without launchStatus (demo, older fixtures) report no hold.
 */
export function useLaunchStatus(options: { enabled?: boolean } = {}) {
  const gateway = useContext(ClassesContext);
  return useQuery({
    queryKey: ["launch-status"],
    queryFn: async (): Promise<LaunchStatus> => {
      const source = gateway as ClassesGateway;
      if (source.launchStatus) return source.launchStatus();
      return { applicationsOpen: await source.applicationsOpen(), appHold: false };
    },
    enabled: Boolean(gateway) && (options.enabled ?? true),
    retry: 1,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}
