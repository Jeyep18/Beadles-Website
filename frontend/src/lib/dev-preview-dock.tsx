// Local Vite dev-only interactive preview dock.
// Imported only inside `import.meta.env.DEV` checks so production builds tree-shake it completely.

import type { PreviewRole } from "./dev-preview";

export function DevPreviewCrashProbe(): never {
  throw new Error("Synthetic local preview crash");
}

const LINKS: ReadonlyArray<{
  role: PreviewRole | "off";
  label: string;
  href: string;
}> = [
  { role: "off", label: "Landing", href: "/?preview=off" },
  { role: "new-user", label: "New user", href: "/classes?preview=new-user" },
  { role: "beadle", label: "Beadle (1/2)", href: "/classes?preview=beadle" },
  {
    role: "beadle-at-limit",
    label: "Beadle (2/2)",
    href: "/classes?preview=beadle-at-limit",
  },
  {
    role: "beadle-slot-pending",
    label: "Slot pending",
    href: "/classes?preview=beadle-slot-pending",
  },
  {
    role: "beadle-slot-partial",
    label: "Slot partial",
    href: "/classes?preview=beadle-slot-partial",
  },
  {
    role: "beadle-suspended",
    label: "Suspended",
    href: "/classes?preview=beadle-suspended",
  },
  {
    role: "beadle-closed",
    label: "Beadle (closed)",
    href: "/classes?preview=beadle-closed",
  },
  { role: "student", label: "Student", href: "/classes?preview=student" },
  { role: "applicant", label: "Apply form", href: "/apply?preview=applicant" },
  {
    role: "applicant-pending",
    label: "Pending apply",
    href: "/apply?preview=applicant-pending",
  },
  {
    role: "failure-offline",
    label: "Err: offline",
    href: "/classes/cls-automata?view=meetings&preview=failure-offline",
  },
  {
    role: "failure-unavailable",
    label: "Err: unavailable",
    href: "/classes/cls-automata?view=meetings&preview=failure-unavailable",
  },
  {
    role: "failure-uncertain-publish",
    label: "Err: retry publish",
    href: "/classes/cls-automata?view=meetings&preview=failure-uncertain-publish",
  },
];

export function DevPreviewDock({ role }: { role: PreviewRole | null }) {
  return (
    <details
      aria-label="Local preview switcher"
      className="[body:has(.roll-tour)_&]:hidden fixed bottom-20 left-3 z-50 max-w-[calc(100vw-1.5rem)] rounded-[var(--radius-outer)] border border-border bg-card/95 p-2 text-xs shadow-modal backdrop-blur-md sm:bottom-3"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-1.5 py-0.5 font-semibold text-foreground select-none">
        <span className="inline-block size-2 rounded-full bg-brand-text" />
        <span>
          {role ? `Preview: ${role}` : "Local preview modes"}
        </span>
      </summary>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {LINKS.map((item) => {
          const active = item.role === "off" ? !role : role === item.role;
          return (
            <a
              key={item.href}
              href={item.href}
              className={
                active
                  ? "rounded-full bg-primary px-2.5 py-1 font-semibold text-primary-foreground"
                  : "rounded-full border border-border-subtle px-2.5 py-1 font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
              }
            >
              {item.label}
            </a>
          );
        })}
        <a
          href="/?preview=beadle&preview-crash=1"
          className="rounded-full border border-border-subtle px-2.5 py-1 font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          Err: full-page
        </a>
        <a
          href="/not-a-real-route?preview=off"
          className="rounded-full border border-border-subtle px-2.5 py-1 font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          404
        </a>
      </div>
    </details>
  );
}
