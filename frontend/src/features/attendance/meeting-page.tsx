// OWNER: Neon-B. P0 placeholder: hosts the existing AttendanceEditor for one meeting.
export function MeetingPage(props: {
  userId: string;
  classId: string;
  sessionId: string;
}) {
  return (
    <section className="grid gap-4" data-session={props.sessionId}>
      <h1>Meeting</h1>
    </section>
  );
}
