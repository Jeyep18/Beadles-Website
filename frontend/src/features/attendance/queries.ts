import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { AttendanceContext, type AttendanceGateway } from "./gateway";

/** Shared role-filtered attendance projection. Key: ["attendance", userId, classId]. */
export function useAttendanceQuery(userId: string, classId: string) {
  const gateway = useContext(AttendanceContext);
  return useQuery({
    queryKey: ["attendance", userId, classId],
    queryFn: () => (gateway as AttendanceGateway).load(classId),
    enabled: Boolean(gateway),
    retry: false,
    refetchInterval: 45000,
    refetchIntervalInBackground: false,
    refetchOnReconnect: "always",
    refetchOnWindowFocus: "always",
  });
}
