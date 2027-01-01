import { AlertCircle, AlertTriangle, RefreshCw, WifiOff } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { localTime } from "./model";
import type { AttendanceDraft } from "./use-attendance-draft";

export function EditorAlerts({ attendance }: { attendance: AttendanceDraft }) {
  const {
    confirmed,
    command,
    gate,
    dirty,
    rejected,
    review,
    canEdit,
    saveDraft,
    retry,
  } = attendance;
  return (
    <>
      {!command.online && !command.uncertain && (
        <Alert
          role="status"
          variant="warning"
          className="grid min-w-0 gap-2 shadow-raised"
        >
          <div className="flex items-start gap-2.5">
            <WifiOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div className="grid min-w-0 gap-1">
              <AlertTitle className="mb-0 text-sm font-semibold">
                Offline. Disconnected edits stay only in this open tab
              </AlertTitle>
              <AlertDescription className="grid gap-1 text-xs leading-relaxed">
                <p>
                  Last confirmed server save: revision {confirmed.revision}{" "}
                  at {localTime(confirmed.saved_at)} (Manila time).
                  Disconnected edits remain only in this open tab and may be
                  lost if closed.
                </p>
                <p>
                  Switch to your approved paper or restricted spreadsheet
                  fallback sheet now if offline continues, then reconcile marks
                  by enrollment once reconnected.
                </p>
              </AlertDescription>
            </div>
          </div>
        </Alert>
      )}
      {command.online &&
        gate === "connection" &&
        !command.uncertain &&
        (!command.error || rejected) && (
          <Alert
            role="status"
            variant="warning"
            className="grid min-w-0 gap-2.5 shadow-raised"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <div className="grid min-w-0 gap-1">
                <AlertTitle className="mb-0 text-sm font-semibold">
                  Server check unavailable
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed">
                  Beadles++ could not reach the server to verify the latest
                  meeting revision. Retry below, or use your approved paper or
                  spreadsheet fallback sheet (with the instructor substituting if
                  the beadle is unavailable) and reconcile by enrollment later.
                </AlertDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              disabled={!command.online || command.busy}
              onClick={retry}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Retry connection / same operation
            </Button>
          </Alert>
        )}
      {command.uncertain && (
        <Alert
          role="alert"
          variant="destructive"
          className="grid min-w-0 gap-3 shadow-raised"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div className="grid min-w-0 gap-1">
              <AlertTitle className="mb-0 text-sm font-semibold">
                Unconfirmed {review ? "publication" : "save"}
              </AlertTitle>
              <AlertDescription className="grid gap-1 text-xs leading-relaxed">
                {command.error && (
                  <p className="font-medium [overflow-wrap:anywhere]">
                    {command.error.message}
                  </p>
                )}
                <p className="tabular-nums">
                  Last confirmed server save: revision {confirmed.revision}{" "}
                  at {localTime(confirmed.saved_at)} (Manila time).
                </p>
                <p>
                  Retry the same operation below to keep the original operation
                  ID and payload. Do not create a duplicate meeting. If service
                  stays unavailable, record on your paper or spreadsheet
                  fallback sheet and reconcile by enrollment once recovered.
                </p>
              </AlertDescription>
            </div>
          </div>
          <Button
            type="button"
            className="self-start"
            disabled={!command.online || command.busy}
            onClick={retry}
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            Retry connection / same operation
          </Button>
        </Alert>
      )}
      {command.error && !command.uncertain && (
        <Alert
          role="alert"
          variant="destructive"
          className="grid min-w-0 gap-2 shadow-raised"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div className="grid min-w-0 gap-1">
              <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                {command.error.message}
              </span>
              {rejected && (
                <p className="text-xs leading-relaxed opacity-95">
                  Pause writes in Beadles++ and switch to your approved paper or
                  restricted spreadsheet fallback sheet. If the beadle is
                  unavailable, the instructor substitutes on the fallback sheet.
                  Reconcile marks by enrollment after recovery.
                </p>
              )}
            </div>
          </div>
          {rejected && dirty && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto sm:justify-self-start"
              disabled={!canEdit || gate !== "ready" || !command.online}
              onClick={saveDraft}
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Save draft again
            </Button>
          )}
        </Alert>
      )}
    </>
  );
}
