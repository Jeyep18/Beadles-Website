import { useMemo, useRef, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { ErrorBoundary } from "@/components/error-boundary";
import { AttendanceContext } from "@/features/attendance/gateway";
import { AuthContext } from "@/features/auth/context";
import { ClassesContext } from "@/features/classes/context";
import type { DemoFeedbackSender } from "@/features/feedback/demo-feedback-api";
import {
  DemoContext,
  exitDemo,
  type DemoSession,
} from "./demo-context";
import { DemoFeedbackDialog } from "./demo-feedback-dialog";
import type { DemoRuntime } from "./demo-runtime";
import { useDemoFeedback } from "./use-demo-feedback";

function DemoSessionProvider({
  runtime,
  feedbackSender,
}: {
  runtime: DemoRuntime;
  feedbackSender: DemoFeedbackSender | null;
}) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const pdfNoticeDismissed = useRef(false);
  // The dialog opens from state, not a Radix trigger, so restore focus explicitly.
  const returnFocus = useRef<HTMLElement | null>(null);
  const feedback = useDemoFeedback(feedbackSender);

  const session = useMemo<DemoSession>(
    () => ({
      acknowledged,
      acknowledge: () => setAcknowledged(true),
      openFeedback: () => {
        returnFocus.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setFeedbackOpen(true);
      },
      exit: exitDemo,
      pdfNotice: {
        dismissed: () => pdfNoticeDismissed.current,
        setDismissed: (dismissed) => {
          pdfNoticeDismissed.current = dismissed;
        },
      },
    }),
    [acknowledged],
  );

  return (
    <DemoContext.Provider value={session}>
      <div data-demo-runtime="" className="contents">
        <RouterProvider router={runtime.router} />
      </div>
      <DemoFeedbackDialog
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        feedback={feedback}
        returnFocus={returnFocus}
      />
    </DemoContext.Provider>
  );
}

export function DemoApp({ runtime }: { runtime: DemoRuntime }) {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={runtime.cache}>
        <AuthContext.Provider value={runtime.auth}>
          <ClassesContext.Provider value={runtime.workspace.classes}>
            <AttendanceContext.Provider value={runtime.workspace.attendance}>
              <DemoSessionProvider runtime={runtime} feedbackSender={runtime.feedback} />
            </AttendanceContext.Provider>
          </ClassesContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
