import { Link, Outlet, useBlocker } from "@tanstack/react-router";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { ConnectionStatus } from "@/components/connection-status";
export function AppShell() {
  useBlocker({
    shouldBlockFn: () => !allowAttendanceNavigation(),
    enableBeforeUnload: false,
  });
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-5">
          <Link to="/" className="font-semibold no-underline">
            The Beadle Dashboard
          </Link>
          <nav aria-label="Main navigation">
            <Link to="/help" className="text-sm">
              Pilot information
            </Link>
          </nav>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto grid max-w-5xl gap-10 px-5 py-10 sm:px-8 sm:py-16 md:grid-cols-[1.4fr_1fr]"
      >
        <div className="min-w-0">
          <Outlet />
        </div>
        <aside className="flex flex-col gap-4 border-t border-border pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
          <p className="eyebrow">Attendance pilot</p>
          <h2 className="text-xl font-semibold">
            Your class record should be easy to find.
          </h2>
          <p className="text-muted-foreground">
            Draft attendance stays private until the main beadle reviews and
            publishes it. Students can view only their own published history.
          </p>
          <ConnectionStatus />
          <p className="text-xs text-muted-foreground">
            Synthetic testing only. Keep the existing attendance process
            available.
          </p>
        </aside>
      </main>
      <footer className="mx-auto max-w-5xl px-5 pb-8 text-xs text-muted-foreground">
        Independent project · No university endorsement claimed
      </footer>
    </div>
  );
}
