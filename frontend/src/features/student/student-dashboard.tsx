// OWNER: Carbon-C. P0 placeholder.
export function StudentDashboard(props: { userId: string; classId: string }) {
  return (
    <section className="grid gap-4" data-class={props.classId}>
      <h1>My attendance</h1>
    </section>
  );
}
