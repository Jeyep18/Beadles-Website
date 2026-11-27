// OWNER: Carbon-B. P0 placeholder.
export function CreateClassPage(props: { userId: string }) {
  return (
    <section className="grid gap-4" data-user={props.userId}>
      <h1>Create class</h1>
    </section>
  );
}
