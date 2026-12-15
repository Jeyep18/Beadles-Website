import { useCallback, useRef, useState } from "react";
import {
  DemoFeedbackRejected,
  type DemoFeedbackSender,
} from "@/features/feedback/demo-feedback-api";

export const COMMENT_LIMIT = 500;
const UNCONFIRMED =
  "Your feedback was not confirmed. Retry to send the same response; it will only count once.";

export interface DemoFeedbackState {
  rating: number | null;
  comment: string;
  busy: boolean;
  sent: boolean;
  error: string;
  uncertain: boolean;
}

/**
 * Feedback draft owned by the demo runtime, so closing the dialog keeps it. A retry
 * of unchanged input reuses its submission ID; the server counts that ID once.
 */
export function useDemoFeedback(sender: DemoFeedbackSender | null) {
  const [state, setState] = useState<DemoFeedbackState>({
    rating: null,
    comment: "",
    busy: false,
    sent: false,
    error: "",
    uncertain: false,
  });
  const attempt = useRef<{ signature: string; submissionId: string } | null>(null);
  const sending = useRef(false);

  const update = useCallback((patch: Partial<DemoFeedbackState>) => {
    setState((prev) => ({ ...prev, error: "", ...patch }));
  }, []);

  const send = useCallback(async () => {
    if (sending.current || !sender) return;
    const comment = state.comment.trim();
    if (state.rating === null && comment.length === 0) {
      update({ error: "Choose a rating or write a comment.", uncertain: false });
      return;
    }
    if (comment.length > COMMENT_LIMIT) {
      update({ error: "Keep your comment to 500 characters or fewer.", uncertain: false });
      return;
    }
    const signature = JSON.stringify([state.rating, comment]);
    if (attempt.current?.signature !== signature) {
      attempt.current = { signature, submissionId: crypto.randomUUID() };
    }
    sending.current = true;
    update({ busy: true, uncertain: false });
    try {
      await sender.submit({ rating: state.rating, comment }, attempt.current.submissionId);
      attempt.current = null;
      setState({ rating: null, comment: "", busy: false, sent: true, error: "", uncertain: false });
    } catch (error) {
      if (error instanceof DemoFeedbackRejected) {
        attempt.current = null;
        update({ busy: false, error: error.message, uncertain: false });
      } else {
        update({ busy: false, error: UNCONFIRMED, uncertain: true });
      }
    } finally {
      sending.current = false;
    }
  }, [sender, state.comment, state.rating, update]);

  return {
    state,
    available: sender !== null,
    setRating: (rating: number | null) => update({ rating, sent: false, uncertain: false }),
    setComment: (comment: string) => update({ comment, sent: false, uncertain: false }),
    send,
    startAnother: () => update({ sent: false }),
  };
}

export type DemoFeedback = ReturnType<typeof useDemoFeedback>;
