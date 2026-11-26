import { Link, Outlet, useBlocker } from "@tanstack/react-router";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { ConnectionStatus } from "@/components/connection-status";

export function AppShell() {
  useBlocker({
    shouldBlockFn: () => !allowAttendanceNavigation(),
    enableBeforeUnload: false,
  });
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="border-b border-border bg-card">
        <div className="page-frame flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 font-semibold tracking-tight">
            <span aria-hidden="true" className="brand-mark">B</span>
            Beadle
          </Link>
          <nav aria-label="Main navigation">
            <Link to="/help" className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground hover:text-primary">
              Pilot information
            </Link>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="page-frame flex min-w-0 flex-1 flex-col py-6 sm:py-10">
        <ConnectionStatus />
        <Outlet />
      </main>
      <footer className="border-t border-border">
        <div className="page-frame flex flex-wrap items-center justify-between gap-x-4 text-sm text-muted-foreground">
          <p>Synthetic pilot · Independent project</p>
          <Link to="/help" hash="privacy" className="inline-flex min-h-11 items-center font-medium underline decoration-border hover:decoration-current">
            Privacy
          </Link>
        </div>
      </footer>
    </div>
  );
}
