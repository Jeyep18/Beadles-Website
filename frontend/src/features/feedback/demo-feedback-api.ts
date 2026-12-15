import type { SupabaseClient } from "@supabase/supabase-js";
import { PRIVACY_NOTICE_VERSION } from "@/features/classes/model";

export interface DemoFeedbackMetrics {
  responses: number;
}

export interface DemoFeedbackInput {
  rating: number | null;
  comment: string;
}

/** A definite rejection: nothing was stored, so a new attempt needs a new ID. */
export class DemoFeedbackRejected extends Error {}

export interface DemoFeedbackSender {
  submit(input: DemoFeedbackInput, submissionId: string): Promise<void>;
}

const rejectionMessages = new Map<string, string>([
  ["Choose a rating or write a comment.", "Choose a rating or write a comment."],
  ["Choose a rating from 1 to 5 stars.", "Choose a rating from 1 to 5 stars."],
  [
    "Keep your comment to 500 characters or fewer.",
    "Keep your comment to 500 characters or fewer.",
  ],
  [
    "Remove email addresses from your comment.",
    "Remove email addresses from your comment before sending.",
  ],
  [
    "Please refresh to review the latest privacy notice.",
    "The privacy notice changed. Refresh the page, then send again.",
  ],
  [
    "Daily feedback limit reached. Please try again tomorrow.",
    "This network has reached its daily feedback limit. Please try again tomorrow.",
  ],
  [
    "Demo feedback is paused for today. Please try again tomorrow.",
    "Beadles++ has reached its feedback limit for the past 24 hours. Please try again later.",
  ],
]);

export function demoFeedbackPayload(input: DemoFeedbackInput, submissionId: string) {
  const comment = input.comment.trim();
  return {
    submission_id: submissionId,
    rating: input.rating,
    comment: comment.length > 0 ? comment : null,
    notice_version: PRIVACY_NOTICE_VERSION,
  };
}

/** Sends only rating, comment, notice version and the retry ID. */
export function createDemoFeedbackSender(client: SupabaseClient): DemoFeedbackSender {
  return {
    async submit(input, submissionId) {
      const { data, error } = await client.rpc("submit_demo_feedback", {
        p_input: demoFeedbackPayload(input, submissionId),
      });
      if (error) {
        const known = rejectionMessages.get(error.message);
        if (known) throw new DemoFeedbackRejected(known);
        throw new Error("Feedback was not confirmed.");
      }
      if (!data || typeof data !== "object" || (data as { state?: unknown }).state !== "accepted") {
        throw new Error("Feedback was not confirmed.");
      }
    },
  };
}

export async function loadDemoFeedbackMetrics(
  client: SupabaseClient,
  signal?: AbortSignal,
): Promise<DemoFeedbackMetrics> {
  let request = client.rpc("demo_feedback_metrics");
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (error || !data || typeof data !== "object") {
    throw new Error("Demo feedback figures are unavailable.");
  }
  const responses = Number((data as Record<string, unknown>).responses);
  if (!Number.isInteger(responses) || responses < 0) {
    throw new Error("Demo feedback figures are unavailable.");
  }
  return { responses };
}
