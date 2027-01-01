// @vitest-environment node
// Real embedded PostgreSQL verification for public /demo feedback: anonymous validated
// submissions, exactly-once retries, hashed visitor and global limits, aggregate-only
// public access, retention, and isolation from beta feedback and its email queue.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PRIVACY_NOTICE_VERSION as NOTICE } from "../../src/features/classes/model";


interface Metrics {
  responses: number;
}

async function initAuthSchema(target: PGlite) {
  await target.exec(`
    create role anon; create role authenticated; create role supabase_auth_admin; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,
      raw_app_meta_data jsonb,raw_user_meta_data jsonb,is_anonymous boolean default false,banned_until timestamptz);
    create table auth.identities(id uuid primary key default gen_random_uuid(),provider_id text,
      user_id uuid references auth.users,provider text,identity_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,anon;
    grant execute on function auth.uid() to authenticated,anon;
  `);
}

describe("public demo feedback (real embedded PostgreSQL)", () => {
  const db = new PGlite();

  async function as<T>(
    role: string,
    sql: string,
    params: unknown[] = [],
    ip: string | null = null,
  ): Promise<T[]> {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      await tx.query("select set_config('request.headers',$1,true)", [
        ip === null ? "" : JSON.stringify({ "cf-connecting-ip": ip }),
      ]);
      return (await tx.query<T>(sql, params)).rows;
    });
  }

  async function submit(
    input: Record<string, unknown>,
    ip: string | null = "198.51.100.1",
  ) {
    const rows = await as<{ result: { id: string; state: string } }>(
      "anon",
      "select public.submit_demo_feedback($1::jsonb) as result",
      [JSON.stringify(input)],
      ip,
    );
    return rows[0]!.result;
  }

  async function metrics(role = "anon") {
    const rows = await as<{ m: Metrics }>(role, "select public.demo_feedback_metrics() as m");
    return rows[0]!.m;
  }

  const fresh = (extra: Record<string, unknown>) => ({
    submission_id: crypto.randomUUID(),
    notice_version: NOTICE,
    ...extra,
  });

  beforeAll(async () => {
    await initAuthSchema(db);
    const dir = "../backend/supabase/migrations";
    const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files) await db.exec(await readFile(`${dir}/${file}`, "utf8"));
  }, 90000);
  afterAll(async () => db.close());

  it("reports zero responses and no average before any submission", async () => {
    const settings = await db.query("select email_notice_version from private.beta_settings where id");
    expect(settings.rows).toEqual([{ email_notice_version: null }]);
    await expect(submit(fresh({ rating: 4, notice_version: "2026-12-12" }))).rejects.toThrow("latest privacy notice");
    await expect(submit(fresh({ rating: 4, notice_version: "2026-12-16" }))).rejects.toThrow("latest privacy notice");
    await expect(submit(fresh({ rating: 4, notice_version: "2026-12-31" }))).rejects.toThrow("latest privacy notice");
    expect(await metrics()).toEqual({ responses: 0 });
    expect(await metrics("authenticated")).toEqual({ responses: 0 });
  });

  it("accepts rating-only, comment-only and combined submissions", async () => {
    expect((await submit(fresh({ rating: 4 }))).state).toBe("accepted");
    expect((await submit(fresh({ comment: "  Clear layout.  " }), "198.51.100.2")).state).toBe(
      "accepted",
    );
    expect((await submit(fresh({ rating: 5, comment: "Fast to mark." }), "198.51.100.3")).state).toBe(
      "accepted",
    );
    expect(await metrics()).toEqual({ responses: 3 });
    const stored = await db.query<{ comment: string | null }>(
      "select comment from private.demo_feedback where comment is not null order by created_at",
    );
    expect(stored.rows.map((r) => r.comment)).toEqual(["Clear layout.", "Fast to mark."]);
  });

  it("rejects invalid input without storing anything", async () => {
    const before = await metrics();
    const ip = "198.51.100.9";
    await expect(submit(fresh({}), ip)).rejects.toThrow("Choose a rating or write a comment.");
    await expect(submit(fresh({ comment: "   " }), ip)).rejects.toThrow(
      "Choose a rating or write a comment.",
    );
    await expect(submit(fresh({ rating: 6 }), ip)).rejects.toThrow("Choose a rating from 1 to 5");
    await expect(submit(fresh({ rating: "5" }), ip)).rejects.toThrow("Choose a rating from 1 to 5");
    await expect(submit(fresh({ rating: 4.5 }), ip)).rejects.toThrow("Choose a rating from 1 to 5");
    await expect(submit(fresh({ comment: "x".repeat(501) }), ip)).rejects.toThrow("500 characters");
    await expect(submit(fresh({ comment: "Mail me at someone@example.com" }), ip)).rejects.toThrow(
      "Remove email addresses",
    );
    await expect(submit(fresh({ rating: 3, user_id: "x" }), ip)).rejects.toThrow(
      "Unexpected feedback fields.",
    );
    await expect(submit(fresh({ rating: 3, notice_version: "old" }), ip)).rejects.toThrow(
      "latest privacy notice",
    );
    await expect(submit({ rating: 3, notice_version: NOTICE }, ip)).rejects.toThrow(
      "Submission ID required.",
    );
    expect(await metrics()).toEqual(before);
  });

  it("counts a retried submission once and rejects a reused ID with different input", async () => {
    const before = await metrics();
    const input = fresh({ rating: 2, comment: "Retry me." });
    const first = await submit(input, "198.51.100.20");
    const retry = await submit(input, "198.51.100.20");
    expect(retry).toEqual(first);
    await expect(submit({ ...input, rating: 3 }, "198.51.100.20")).rejects.toThrow(
      "Submission ID already used for different input.",
    );
    const after = await metrics();
    expect(after.responses).toBe(before.responses + 1);
  });

  it("limits each hashed visitor to three accepted responses per day", async () => {
    const ip = "203.0.113.7";
    const accepted = [];
    for (let n = 0; n < 3; n++) accepted.push(fresh({ rating: 3 }));
    for (const input of accepted) await submit(input, ip);
    await expect(submit(fresh({ rating: 3 }), ip)).rejects.toThrow("Daily feedback limit reached.");
    // A retry of an already accepted response still confirms after the limit.
    expect((await submit(accepted[0]!, ip)).state).toBe("accepted");
    expect((await submit(fresh({ rating: 3 }), "203.0.113.8")).state).toBe("accepted");

    const rate = await db.query<{ visitor_day_hash: string; accepted: number }>(
      "select visitor_day_hash, accepted from private.demo_feedback_rate",
    );
    expect(rate.rows.every((r) => /^[0-9a-f]{64}$/.test(r.visitor_day_hash))).toBe(true);
    expect(JSON.stringify(rate.rows)).not.toContain("203.0.113");
    expect(rate.rows.find((r) => r.accepted === 3)).toBeDefined();
  });

  it("applies only the global cap when no visitor address is available", async () => {
    for (let n = 0; n < 4; n++) await submit(fresh({ rating: 5 }), null);
    const { responses } = await metrics();
    await db.query("update private.demo_feedback_settings set global_daily_limit = $1", [
      responses,
    ]);
    await expect(submit(fresh({ rating: 5 }), null)).rejects.toThrow(
      "Demo feedback is paused for today.",
    );
    await expect(submit(fresh({ rating: 5 }), "192.0.2.50")).rejects.toThrow(
      "Demo feedback is paused for today.",
    );
    await db.query("update private.demo_feedback_settings set global_daily_limit = 300");
  });

  it("exposes only aggregates to public roles", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const table of ["demo_feedback", "demo_feedback_rate", "demo_feedback_settings"]) {
        await expect(as(role, `select * from private.${table}`)).rejects.toThrow(
          /permission denied/,
        );
      }
      await expect(as(role, "select private.purge_expired_demo_feedback()")).rejects.toThrow(
        /permission denied/,
      );
    }
    await expect(
      as("authenticated", "select public.submit_demo_feedback($1::jsonb)", [
        JSON.stringify(fresh({ rating: 4 })),
      ]),
    ).rejects.toThrow(/permission denied/);
    const keys = Object.keys(await metrics());
    // Only the count is public; ratings stay private.
    expect(keys.sort()).toEqual(["responses"]);
  });

  it("excludes and purges responses older than 12 months", async () => {
    const before = await metrics();
    await db.query(
      `insert into private.demo_feedback(submission_id,input_hash,rating,notice_version,created_at)
       values (gen_random_uuid(),'x',1,$1,now() - interval '13 months')`,
      [NOTICE],
    );
    expect(await metrics()).toEqual(before);
    const purged = await db.query<{ n: number }>(
      "select private.purge_expired_demo_feedback() as n",
    );
    expect(purged.rows[0]!.n).toBe(1);
  });

  async function queueCounts() {
    const rows = await db.query<{ feedback: number; queued: number; responses: number }>(
      `select (select count(*)::int from private.beta_feedback) as feedback,
              (select count(*)::int from private.beta_email_queue where kind = 'demo_feedback') as queued,
              (select count(*)::int from private.demo_feedback) as responses`,
    );
    return rows.rows[0]!;
  }

  async function claim() {
    return db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      return (await tx.query<{ job: Record<string, unknown> | null }>(
        "select public.claim_beta_email() as job",
      )).rows[0]!.job;
    });
  }

  it("queues one operator email per accepted response, separate from beta feedback", async () => {
    const counts = await queueCounts();
    expect(counts.feedback).toBe(0);
    // Every response accepted so far, including the retried one, queued exactly one email.
    expect(counts.queued).toBe(counts.responses);
    const shapes = await db.query<{ ok: boolean }>(
      `select bool_and(demo_feedback_id is not null and feedback_id is null and application_id is null) as ok
       from private.beta_email_queue where kind = 'demo_feedback'`,
    );
    expect(shapes.rows[0]!.ok).toBe(true);
  });

  it("stores responses past the daily email cap without emailing them", async () => {
    const before = await queueCounts();
    await db.query("update private.demo_feedback_settings set daily_email_limit = $1", [before.queued]);
    expect((await submit(fresh({ rating: 2 }), "192.0.2.77")).state).toBe("accepted");
    const after = await queueCounts();
    expect(after.responses).toBe(before.responses + 1);
    expect(after.queued).toBe(before.queued);
    await db.query("update private.demo_feedback_settings set daily_email_limit = 25");
  });

  it("claims demo emails for the operator without visitor details and keeps beta emails working", async () => {
    // Unconfigured operator settings send nothing.
    expect(await claim()).toBeNull();

    const operator = "99000000-0000-4000-8000-000000000001";
    await db.query(
      `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
       values($1,'fictional-operator@adnu.edu.ph',now(),'{"provider":"google"}','{}')`,
      [operator],
    );
    await db.query(
      `update private.beta_settings set operator_user_id = $1,
         operator_email = 'fictional-operator@adnu.edu.ph', email_notice_version = $2`,
      [operator, NOTICE],
    );

    const job = (await claim())!;
    expect(Object.keys(job).sort()).toEqual(
      ["attempt", "comment", "demoFeedbackId", "id", "kind", "rating", "recipient", "submittedAt"],
    );
    expect(job).toMatchObject({ kind: "demo_feedback", attempt: 1, recipient: "fictional-operator@adnu.edu.ph" });
    const finished = await db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      return (await tx.query<{ ok: boolean }>(
        "select public.finish_beta_email($1,1,'accepted','mock-provider-1') as ok",
        [job.id],
      )).rows[0]!.ok;
    });
    expect(finished).toBe(true);

    // Signed-in beta feedback still flows through the same queue unchanged.
    await db.query("update private.beta_email_queue set state = 'sent' where kind = 'demo_feedback'");
    const beta = await db.query<{ id: string }>(
      `insert into private.beta_feedback(user_id,sender_email,category,rating,message,notice_version)
       values($1,'fictional-operator@adnu.edu.ph','general',4,'Synthetic beta feedback.',$2) returning id`,
      [operator, NOTICE],
    );
    await db.query("insert into private.beta_email_queue(feedback_id, kind) values($1,'feedback')", [
      beta.rows[0]!.id,
    ]);
    expect(await claim()).toMatchObject({
      kind: "feedback",
      feedbackId: beta.rows[0]!.id,
      senderEmail: "fictional-operator@adnu.edu.ph",
      recipient: "fictional-operator@adnu.edu.ph",
    });
  });
});
