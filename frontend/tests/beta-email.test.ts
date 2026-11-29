// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  makeEmail,
  type ApplicationEmailJob,
  type EmailJob,
  type FeedbackEmailJob,
} from "../../backend/supabase/functions/beta-email/messages";
import { createEmailHandler } from "../../backend/supabase/functions/beta-email/worker";

const domainConfig = {
  origin: "https://beta.example.test",
  sender: "beta@mail.example.test",
  feedback: "feedback@example.test",
};
const freeSenderConfig = {
  origin: "https://beta.example.test",
  sender: "onboarding@resend.dev",
};
const job: ApplicationEmailJob = {
  id: "00000000-0000-4000-8000-000000000007",
  attempt: 1,
  applicationId: "00000000-0000-4000-8000-000000000001",
  kind: "receipt",
  recipient: "fictional-tester@adnu.edu.ph",
  firstName: "<Amihan&>",
};
const feedbackJob: FeedbackEmailJob = {
  id: "00000000-0000-4000-8000-000000000009",
  attempt: 1,
  kind: "feedback",
  feedbackId: "00000000-0000-4000-8000-000000000010",
  recipient: "jfespiritu@adnu.edu.ph",
  senderEmail: "fictional-student@adnu.edu.ph",
  category: "bug",
  rating: 5,
  contextNote: "Chrome on Android <test>",
  message: "Line 1 <script>alert(1)</script>\nLine 2 & details",
  submittedAt: "2026-11-28T03:00:00Z",
};
const env: Record<string, string> = {
  BETA_APP_ORIGIN: domainConfig.origin,
  BETA_SENDER_DOMAIN: "mail.example.test",
  BETA_FEEDBACK_INBOX: domainConfig.feedback,
  BETA_RESEND_API_KEY: "mock-provider-only",
  BETA_CRON_SECRET: "fictional-cron-secret-for-local-tests",
  SUPABASE_URL: "https://supabase.example.test",
  SUPABASE_SERVICE_ROLE_KEY: "mock-service-role",
};
const operatorOnlyEnv: Record<string, string> = {
  BETA_APP_ORIGIN: freeSenderConfig.origin,
  BETA_SENDER_ADDRESS: freeSenderConfig.sender,
  BETA_RESEND_API_KEY: "mock-provider-only",
  BETA_CRON_SECRET: "fictional-cron-secret-for-local-tests",
  SUPABASE_URL: "https://supabase.example.test",
  SUPABASE_SERVICE_ROLE_KEY: "mock-service-role",
};
function trigger(secret = env.BETA_CRON_SECRET!) {
  return new Request("https://example.test/functions/v1/beta-email", {
    method: "POST",
    headers: { "x-beta-cron-secret": secret },
  });
}

describe("beta email", () => {
  it.each([
    ["operator", "New Beadles++ beta application", "Review application", `/beta-review/${job.applicationId}`, "waiting for your review"],
    ["receipt", "We received your Beadles++ beta application", "Check application status", "/apply", "awaiting review"],
    ["ready", "Your Beadles++ closed beta access is ready", "Open Beadles++", "/", "Keep actual class attendance in your usual system."],
    ["paused", "Your Beadles++ application was approved", "Check beta access", "/apply", "Manager access is currently paused."],
    ["declined", "Update on your Beadles++ beta application", "View application status", "/apply", "was not approved for the current beta cohort"],
  ] as const)("renders the %s subject, body, envelope and single link", (kind, subject, action, path, copy) => {
    const recipient = kind === "operator" ? "fictional-operator@adnu.edu.ph" : job.recipient;
    const email = makeEmail({ ...job, kind, recipient }, domainConfig);
    expect(email.from).toBe("Beadles++ <beta@mail.example.test>");
    expect(email.to).toEqual([recipient]);
    expect(email.reply_to).toBe(kind === "operator" ? undefined : domainConfig.feedback);
    expect(email.subject).toBe(subject);
    expect(email.text).toContain(`${action}\n${domainConfig.origin}${path}`);
    expect(email.text).toContain(copy);
    expect(email.html).toContain(copy);
    expect(email.html.match(/href=/g)).toHaveLength(1);
    expect(email.html).toContain(`href="${domainConfig.origin}${path}">${action}</a>`);
    expect(email.html).not.toContain(job.firstName);
    if (kind === "operator") {
      expect(email.text).toContain("Hi John,");
      expect(email.text).not.toContain(job.firstName);
      expect(email.text).not.toContain(job.recipient);
    } else {
      expect(email.html).toContain("&lt;Amihan&amp;&gt;");
      expect(email.text).not.toContain(job.applicationId);
    }
    if (kind === "ready") {
      expect(email.text).toContain("creating a class with a fictional roster, saving and reopening a draft, publishing a practice session, and previewing a PDF");
      expect(email.text).toContain("Please leave student names, real records, and invite links out of your reply.");
    }
  });

  it("renders full-text feedback email with free sender, escaped HTML, and sender reply-to", () => {
    const email = makeEmail(feedbackJob, freeSenderConfig);
    expect(email.from).toBe("Beadles++ <onboarding@resend.dev>");
    expect(email.to).toEqual(["jfespiritu@adnu.edu.ph"]);
    expect(email.reply_to).toBe("fictional-student@adnu.edu.ph");
    expect(email.subject).toBe("New Beadles++ feedback (Bug report)");
    expect(email.subject).not.toContain(feedbackJob.senderEmail);
    expect(email.subject).not.toContain("Line 1");
    expect(email.text).toContain("Category: Bug report");
    expect(email.text).toContain("Rating: 5 / 5 (★★★★★)");
    expect(email.text).toContain("From: fictional-student@adnu.edu.ph");
    expect(email.text).toContain("Device or page: Chrome on Android <test>");
    expect(email.text).toContain(feedbackJob.message);
    expect(email.text).toContain(`Open Beadles++\n${freeSenderConfig.origin}/`);
    expect(email.html).toContain("Chrome on Android &lt;test&gt;");
    expect(email.html).toContain("Line 1 &lt;script&gt;alert(1)&lt;/script&gt;<br>Line 2 &amp; details");
    expect(email.html).not.toContain("<script>");
    expect(email.html.match(/href=/g)).toHaveLength(1);
  });

  it("rejects unauthorized and unconfigured calls before touching the queue", async () => {
    const handler = createEmailHandler((key) => key === "BETA_SENDER_DOMAIN" ? undefined : env[key], () => {
      throw new Error("No fetch expected");
    });
    expect((await handler(trigger("bad"))).status).toBe(401);
    expect((await handler(trigger())).status).toBe(503);
  });

  it("sends operator alert and feedback jobs with BETA_SENDER_ADDRESS=onboarding@resend.dev without BETA_FEEDBACK_INBOX", async () => {
    const queue: EmailJob[] = [
      { ...job, kind: "operator", recipient: "jfespiritu@adnu.edu.ph", firstName: null },
      feedbackJob,
    ];
    const sent: Array<{ from: string; to: string[]; reply_to?: string; subject: string }> = [];
    const outcomes: unknown[] = [];
    const handler = createEmailHandler((key) => operatorOnlyEnv[key], async (input, init) => {
      const url = String(input);
      if (url.endsWith("/claim_beta_email")) {
        return Response.json(queue.shift() ?? null);
      }
      if (url.endsWith("/finish_beta_email")) {
        outcomes.push(JSON.parse(String(init?.body)));
        return Response.json(true);
      }
      expect(url).toBe("https://api.resend.com/emails");
      sent.push(JSON.parse(String(init?.body)));
      return Response.json({ id: `mock-${sent.length}` }, { status: 200 });
    });

    expect((await handler(trigger())).status).toBe(204);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({
      from: "Beadles++ <onboarding@resend.dev>",
      to: ["jfespiritu@adnu.edu.ph"],
      subject: "New Beadles++ beta application",
    });
    expect(sent[0]!.reply_to).toBeUndefined();
    expect(sent[1]).toMatchObject({
      from: "Beadles++ <onboarding@resend.dev>",
      to: ["jfespiritu@adnu.edu.ph"],
      reply_to: "fictional-student@adnu.edu.ph",
      subject: "New Beadles++ feedback (Bug report)",
    });
    expect(outcomes).toEqual([
      { p_id: job.id, p_attempt: 1, p_outcome: "accepted", p_provider_id: "mock-1" },
      { p_id: feedbackJob.id, p_attempt: 1, p_outcome: "accepted", p_provider_id: "mock-2" },
    ]);
  });

  it("reuses the send key and payload after a transient failure and a timed-out acceptance", async () => {
    let claim: EmailJob | null = job;
    const attempts: string[] = [];
    const payloads: unknown[] = [];
    const outcomes: unknown[] = [];
    const providerResults = [429, "timeout", 200, 409];
    const handler = createEmailHandler((key) => env[key], async (input, init) => {
      const url = String(input);
      if (url.endsWith("/claim_beta_email")) {
        const claimed = claim;
        claim = null;
        return Response.json(claimed);
      }
      if (url.endsWith("/finish_beta_email")) {
        outcomes.push(JSON.parse(String(init?.body)));
        return Response.json(true);
      }
      expect(url).toBe("https://api.resend.com/emails");
      attempts.push(new Headers(init?.headers).get("Idempotency-Key")!);
      payloads.push(JSON.parse(String(init?.body)));
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      const result = providerResults.shift();
      if (result === "timeout") throw new DOMException("Synthetic timeout", "TimeoutError");
      return Response.json({ id: "mock-message-id" }, { status: Number(result) });
    });
    for (const attempt of [1, 2, 3, 4]) {
      claim = { ...job, attempt };
      expect((await handler(trigger())).status).toBe(204);
    }
    expect(attempts).toEqual(Array(4).fill(`beadles-beta/${job.id}`));
    expect(payloads).toEqual(Array(4).fill(makeEmail(job, domainConfig)));
    expect(outcomes).toEqual([
      { p_id: job.id, p_attempt: 1, p_outcome: "rate_limited", p_provider_id: null },
      { p_id: job.id, p_attempt: 2, p_outcome: "uncertain", p_provider_id: null },
      { p_id: job.id, p_attempt: 3, p_outcome: "accepted", p_provider_id: "mock-message-id" },
      { p_id: job.id, p_attempt: 4, p_outcome: "conflict", p_provider_id: null },
    ]);
  });
});
