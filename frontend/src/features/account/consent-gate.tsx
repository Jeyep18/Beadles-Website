import type { ReactNode } from "react";

// OWNER: Carbon-A. P0 placeholder: passes through until the consent screen lands.
export function ConsentGate({
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  return <>{children}</>;
}
