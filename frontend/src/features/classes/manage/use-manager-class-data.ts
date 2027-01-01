import { useMemo } from "react";
import {
  computeClassAfIndicators,
  type AfIndicator,
} from "@/features/attendance/af-threshold";
import { useAttendanceQuery } from "@/features/attendance/queries";
import type { WorkspaceData } from "@/features/classes/gateway";
import { classListFor } from "@/features/classes/queries";
import {
  classPatterns,
  compareMeetings,
  publishedStudentCounts,
} from "./class-view-rules";

export function useManagerClassData(
  userId: string,
  classId: string,
  data: WorkspaceData,
) {
  const attendanceQuery = useAttendanceQuery(userId, classId);

  const patterns = useMemo(
    () => classPatterns(data.patterns, attendanceQuery.data?.patterns, classId),
    [data.patterns, classId, attendanceQuery.data?.patterns],
  );
  const students = useMemo(() => classListFor(data, classId), [data, classId]);
  const invites = useMemo(
    () => data.invites.filter((inv) => inv.class_id === classId),
    [data.invites, classId],
  );
  const pendingRequests = useMemo(
    () =>
      data.requests.filter(
        (req) => req.class_id === classId && req.state === "pending",
      ),
    [data.requests, classId],
  );
  const studentCounts = useMemo(
    () => publishedStudentCounts(attendanceQuery.data),
    [attendanceQuery.data],
  );
  const afByStudent = useMemo(() => {
    const att = attendanceQuery.data;
    if (!att) return new Map<string, AfIndicator>();
    return computeClassAfIndicators({
      attendance: att,
      enrollments: students,
    });
  }, [attendanceQuery.data, students]);
  const hasAnyAfCandidate = useMemo(() => {
    for (const indicator of afByStudent.values()) {
      if (indicator.exceeded) return true;
    }
    return false;
  }, [afByStudent]);
  const sortedSessions = useMemo(() => {
    const att = attendanceQuery.data;
    if (!att) return [];
    return [...att.sessions].sort(compareMeetings);
  }, [attendanceQuery.data]);
  const publishedMeetingCount = useMemo(
    () => sortedSessions.filter((s) => s.state === "published").length,
    [sortedSessions],
  );

  return {
    attendanceQuery,
    patterns,
    students,
    invites,
    pendingRequests,
    studentCounts,
    afByStudent,
    hasAnyAfCandidate,
    sortedSessions,
    publishedMeetingCount,
  };
}

export type ManagerClassData = ReturnType<typeof useManagerClassData>;
