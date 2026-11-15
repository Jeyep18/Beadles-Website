import { Component, type ReactNode } from "react";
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
        <main className="mx-auto max-w-xl p-6">
          <h1>Something went wrong</h1>
          <p>No action has been confirmed. Reload to try again.</p>
          <a href="/">Return to sign-in</a>
        </main>
      );
    return this.props.children;
  }
}
