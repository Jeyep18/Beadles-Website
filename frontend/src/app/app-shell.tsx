import { Link, Outlet, useBlocker, useLocation } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { ConnectionStatus } from "@/components/connection-status";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { allowAttendanceNavigation } from "@/features/attendance/navigation";
import { useAuth } from "@/features/auth/context";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function AppShell() {
  useBlocker({
    shouldBlockFn: () => !allowAttendanceNavigation(),
    enableBeforeUnload: false,
  });

  const { state } = useAuth();
  const pathname = useLocation({ select: (loc) => loc.pathname });
  const { resolvedTheme, toggle } = useTheme();
  const isAuthenticatedWorkspace =
    state.status === "pending-access" && pathname.startsWith("/access");

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-border-subtle bg-card/85 backdrop-blur-md">
        <div className="page-frame flex items-center justify-between gap-3 py-1.5">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2.5 rounded-[var(--radius-inner)] px-1 font-semibold tracking-tight text-foreground transition-colors can-hover:hover:text-primary"
          >
            <span aria-hidden="true" className="brand-mark">
              B
            </span>
            <span>Beadle</span>
          </Link>

          <div className="flex items-center gap-1">
            <nav aria-label="Main navigation">
              <Link
                to="/help"
                className="inline-flex min-h-11 items-center rounded-[var(--radius-inner)] px-3 text-sm font-medium text-muted-foreground transition-colors can-hover:hover:bg-secondary can-hover:hover:text-foreground"
              >
                Pilot information
              </Link>
            </nav>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={
                resolvedTheme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              title={
                resolvedTheme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
            >
              {resolvedTheme === "dark" ? (
                <Sun aria-hidden="true" className="size-4" />
              ) : (
                <Moon aria-hidden="true" className="size-4" />
              )}
            </Button>
          </div>
        </div>
      </header>

      <main
        id="main"
        tabIndex={-1}
        className="page-frame flex min-w-0 flex-1 flex-col py-5 sm:py-8"
      >
        <ConnectionStatus />
        <Outlet />
      </main>

      <footer
        className={cn(
          "border-t border-border-subtle",
          isAuthenticatedWorkspace ? "pb-24 lg:pb-8" : "py-2",
        )}
      >
        <div className="page-frame flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm text-muted-foreground">
          <p>Synthetic pilot · Independent project</p>
          <Link
            to="/help"
            hash="privacy"
            className="inline-flex min-h-11 items-center font-medium underline decoration-border transition-colors can-hover:hover:text-foreground can-hover:hover:decoration-current"
          >
            Privacy
          </Link>
        </div>
      </footer>

      <Toaster />
    </div>
  );
}
