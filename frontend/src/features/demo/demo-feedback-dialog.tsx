import { useId, type RefObject } from "react";
import { CheckCircle2, RefreshCw, Send, Shield, ExternalLink } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RatingInput } from "@/features/feedback/rating-input";
import { useOnline } from "@/lib/use-online";
import { COMMENT_LIMIT, type DemoFeedback } from "./use-demo-feedback";

export function DemoFeedbackDialog({
  open,
  onOpenChange,
  feedback,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feedback: DemoFeedback;
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const online = useOnline();
  const commentId = useId();
  const noteId = useId();
  const { state } = feedback;
  const canSend = feedback.available && online && !state.busy;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
        onCloseAutoFocus={(event) => {
          const target = returnFocus.current;
          if (target?.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Feedback on Beadles++</DialogTitle>
          <DialogDescription>
            Rate the app, tell us what we could improve, or both. Your demo
            edits stay as they are.
          </DialogDescription>
        </DialogHeader>

        {state.sent ? (
          <div className="grid gap-4">
            <Alert role="status">
              <CheckCircle2 aria-hidden="true" className="size-4" />
              <AlertDescription>
                Thanks. Your feedback was saved.
              </AlertDescription>
            </Alert>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={feedback.startAnother}>
                Send more feedback
              </Button>
              <Button type="button" onClick={() => onOpenChange(false)}>
                Back to the demo
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="grid min-w-0 gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void feedback.send();
            }}
          >
            <RatingInput
              legend="App rating"
              value={state.rating}
              disabled={state.busy}
              onChange={feedback.setRating}
            />

            <div className="grid min-w-0 gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Label htmlFor={commentId}>
                  What could we improve?{" "}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {state.comment.length}/{COMMENT_LIMIT}
                </span>
              </div>
              <Textarea
                id={commentId}
                rows={4}
                maxLength={COMMENT_LIMIT}
                disabled={state.busy}
                value={state.comment}
                aria-describedby={noteId}
                onChange={(event) => feedback.setComment(event.target.value)}
              />
            </div>

            <div
              id={noteId}
              className="grid gap-1.5 rounded-[var(--radius-inner)] border border-border-subtle bg-secondary/45 p-3 text-sm"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <Shield aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
                <span>Before you send</span>
              </span>
              <p className="leading-relaxed text-muted-foreground">
                Your response counts toward the total shown on the Beadles++
                home page. Ratings and comments stay private and may be
                emailed only to the developer. Leave out names, email addresses
                and class details. We save your rating, comment, the notice
                version and the time sent, never your demo edits. A one-way hash
                of your network address is kept for about two days to limit
                spam. Stored responses are deleted after 12 months.{" "}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-brand-text underline"
                >
                  Privacy notice
                  <span className="sr-only"> (opens in a new tab)</span>
                  <ExternalLink aria-hidden="true" className="ml-0.5 inline size-3 align-[-1px]" />
                </a>
              </p>
            </div>

            {!feedback.available ? (
              <Alert role="status">
                <AlertDescription>
                  Feedback can&apos;t be sent right now. The demo still works.
                </AlertDescription>
              </Alert>
            ) : !online ? (
              <Alert variant="warning" role="status">
                <AlertDescription>Reconnect to send feedback.</AlertDescription>
              </Alert>
            ) : null}

            {state.error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription className="[overflow-wrap:anywhere]">
                  {state.error}
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-3">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Not now
              </Button>
              <Button type="submit" disabled={!canSend}>
                {state.uncertain ? (
                  <RefreshCw aria-hidden="true" className="size-4" />
                ) : (
                  <Send aria-hidden="true" className="size-4" />
                )}
                <span>
                  {state.busy ? "Sending…" : state.uncertain ? "Retry" : "Send"}
                </span>
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
