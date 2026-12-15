import { timingSafeEqual } from "node:crypto";
import { makeEmail, type EmailConfig, type EmailJob } from "./messages.ts";

const resendEndpoint = "https://api.resend.com/emails";
const emailPattern = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/;
const domainPattern = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

function resolveSender(env: (key: string) => string | undefined): string | null {
  const direct = env("BETA_SENDER_ADDRESS")?.trim() ?? "";
  if (direct) return emailPattern.test(direct) ? direct : null;
  const domain = env("BETA_SENDER_DOMAIN")?.trim() ?? "";
  if (domain && domainPattern.test(domain)) return `beta@${domain}`;
  return null;
}

async function send(
  job: EmailJob,
  config: EmailConfig & { apiKey: string },
  request: typeof fetch,
) {
  if (job.kind !== "operator" && job.kind !== "feedback" && job.kind !== "demo_feedback" && job.kind !== "digest" && !config.feedback) {
    return { outcome: "rejected" as const };
  }
  try {
    const response = await request(resendEndpoint, {
      method: "POST",
      signal: AbortSignal.timeout(8_000),
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `beadles-beta/${job.id}`,
      },
      body: JSON.stringify(makeEmail(job, config)),
    });
    if (response.ok) {
      const result = await response.json();
      return typeof result?.id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(result.id)
        ? { outcome: "accepted", providerId: result.id }
        : { outcome: "uncertain" };
    }
    if (response.status === 409) return { outcome: "conflict" };
    if (response.status === 429) return { outcome: "rate_limited" };
    if ([400, 401, 403, 404, 422].includes(response.status)) return { outcome: "rejected" };
    return { outcome: "uncertain" };
  } catch {
    return { outcome: "uncertain" };
  }
}

export function createEmailHandler(env: (key: string) => string | undefined, request = fetch) {
  return async (incoming: Request) => {
    if (incoming.method !== "POST") return new Response(null, { status: 405 });
    const secret = new TextEncoder().encode(env("BETA_CRON_SECRET") ?? "");
    const supplied = new TextEncoder().encode(incoming.headers.get("x-beta-cron-secret") ?? "");
    if (secret.length < 32 || supplied.length !== secret.length || !timingSafeEqual(secret, supplied)) {
      return new Response(null, { status: 401 });
    }

    const origin = env("BETA_APP_ORIGIN") ?? "";
    const sender = resolveSender(env);
    const feedback = env("BETA_FEEDBACK_INBOX")?.trim() || undefined;
    const apiKey = env("BETA_RESEND_API_KEY");
    const url = env("SUPABASE_URL");
    const key = env("SUPABASE_SERVICE_ROLE_KEY");

    try {
      if (new URL(origin).origin !== origin || !origin.startsWith("https://") ||
        !sender ||
        (feedback !== undefined && !emailPattern.test(feedback)) ||
        !apiKey || !url || !key) {
        return new Response(null, { status: 503 });
      }
      async function rpc<T>(name: string, body: object): Promise<T> {
        const response = await request(`${url}/rest/v1/rpc/${name}`, {
          method: "POST",
          signal: AbortSignal.timeout(5_000),
          headers: {
            apikey: key!,
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error("Email queue unavailable");
        return await response.json() as T;
      }
      for (let count = 0; count < 3; count++) {
        const job = await rpc<EmailJob | { skipped: true } | null>("claim_beta_email", {});
        if (!job) break;
        if ("skipped" in job) continue;
        const { outcome, providerId } = await send(job, { origin, sender, feedback, apiKey }, request);
        if (!await rpc<boolean>("finish_beta_email", {
          p_id: job.id,
          p_attempt: job.attempt,
          p_outcome: outcome,
          p_provider_id: providerId ?? null,
        })) throw new Error("Email lease lost");
      }
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 503 });
    }
  };
}
