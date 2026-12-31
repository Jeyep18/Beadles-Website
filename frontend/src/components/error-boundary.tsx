import { RefreshCw } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { reportError } from "@/lib/error-report";

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    reportError("screen", error);
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="mx-auto flex min-h-dvh w-full max-w-xl items-center p-4 sm:p-6">
          <section className="grid w-full min-w-0 gap-4 rounded-[var(--radius-outer)] bg-surface-raised p-5 shadow-raised sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="grid min-w-0 gap-1.5">
                <Badge variant="destructive">Beadles++ · Recovery</Badge>
                <h1 className="text-2xl font-semibold tracking-tight">
                  Something went wrong
                </h1>
              </div>
              <img
                src="/mascot/kiko-error.png"
                alt=""
                width={80}
                height={80}
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
                className="size-20 shrink-0 rounded-[var(--radius-inner)] object-contain select-none"
              />
            </div>

            <div className="grid gap-2 text-sm leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">
                No unconfirmed action was saved.
              </p>
              <p>
                If you are taking class attendance right now, switch to your
                approved paper sheet or restricted spreadsheet fallback and
                finish roll call there. If the beadle is unavailable, the
                instructor substitutes on the fallback sheet.
              </p>
              <p>
                Once Beadles++ recovers, reload this page and reconcile every
                mark by enrollment row.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-end">
              <Button variant="outline" className="w-full sm:w-auto" asChild>
                <a href="/">Return to Beadles++</a>
              </Button>
              <Button
                type="button"
                className="w-full sm:w-auto"
                onClick={() => {
                  window.location.reload();
                }}
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                <span>Reload page</span>
              </Button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
