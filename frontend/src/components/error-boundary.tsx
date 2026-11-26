import { AlertTriangle } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main className="mx-auto flex min-h-dvh max-w-xl items-center p-6">
          <section className="w-full rounded-[var(--radius-outer)] bg-surface-raised p-6 shadow-raised">
            <div className="mb-4 inline-flex size-11 items-center justify-center rounded-[var(--radius-inner)] bg-absent-surface text-absent">
              <AlertTriangle aria-hidden="true" className="size-5" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              No action has been confirmed. Reload to try again.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button asChild>
                <a href="/">Return to sign-in</a>
              </Button>
            </div>
          </section>
        </main>
      );
    return this.props.children;
  }
}
