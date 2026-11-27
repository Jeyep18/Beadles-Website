// OWNER: Carbon-B. P0 placeholder.
export function EditClassPage(props: { userId: string; classId: string }) {
  return (
    <section className="grid gap-4" data-class={props.classId}>
      <h1>Edit class</h1>
    </section>
  );
}
