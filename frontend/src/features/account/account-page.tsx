// OWNER: Carbon-A. P0 placeholder.
export function AccountPage({ email }: { userId: string; email: string }) {
  return (
    <section className="grid gap-4">
      <h1>Account</h1>
      <p className="text-sm text-muted-foreground">{email}</p>
    </section>
  );
}
