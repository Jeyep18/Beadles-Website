import { StudentDashboard } from "@/features/student/student-dashboard";
import type { ClassView } from "@/app/router";

// OWNER: Neon-B. P0 placeholder: resolve role, render manager view or StudentDashboard.
export function ClassPage({
  userId,
  classId,
}: {
  userId: string;
  classId: string;
  view: ClassView;
}) {
  return <StudentDashboard userId={userId} classId={classId} />;
}
