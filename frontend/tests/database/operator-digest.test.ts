// @vitest-environment node
// Real embedded PostgreSQL checks for 20261219120000_operator_digest.sql: the daily
// digest is queued only when there is something to report, at most once per Manila
// day, is claimable while applicant emails are off, and carries current counts.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const uid = (n: number) => `96000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const email = (n: number) => `synthetic-digest-${n}@adnu.edu.ph`;
const NOTICE = "synthetic-email-v1";

describe("operator digest (real embedded PostgreSQL)", () => {
  const db = new PGlite();
  const q = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
  const enqueue = async () => (await q<{ ok: boolean }>("select private.enqueue_operator_digest() as ok"))[0]!.ok;
  const digests = () => q<{ state: string }>("select state from private.beta_email_queue where kind = 'digest'");

  beforeAll(async () => {
    await db.exec(`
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
    const dir = "../backend/supabase/migrations";
    for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      await db.exec(await readFile(`${dir}/${file}`, "utf8"));
    }
    for (let n = 1; n <= 2; n++) {
      await q(
        `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
         values($1,$2,now(),'{"provider":"google"}','{}')`,
        [uid(n), email(n)],
      );
    }
    await q(
      `update private.beta_settings set operator_user_id=$1, operator_email=$2,
         email_notice_version=$3, applicant_emails_enabled=false`,
      [uid(1), email(1), NOTICE],
    );
  }, 90000);
  afterAll(async () => {
    await db.close();
  });

  it("queues nothing on a quiet day", async () => {
    expect(await enqueue()).toBe(false);
    expect(await digests()).toEqual([]);
  });

  it("counts app errors, refuses personal data and deletes reports after 30 days", async () => {
    const report = {
      source: "server", name: "m3_command", code: "57014", screen: "/classes/$",
      position: "", release: "index-abc", browser: "Chrome",
    };
    const send = (input: object) =>
      db.transaction(async (tx) => {
        await tx.exec("set local role anon");
        await tx.query("select public.report_app_error($1::jsonb)", [JSON.stringify(input)]);
      });
    await send(report);
    await send(report);
    for (const bad of [
      { name: "Dela Cruz, Juan" }, { screen: `/classes/${uid(1)}` }, { code: email(1) },
      { release: "https://app.test/join" }, { position: "Juan" }, { browser: "Juan" }, { source: undefined },
    ]) {
      const failure = await send({ ...report, ...bad }).then(() => null, (error: Error) => error);
      expect(failure?.message).toBe("Invalid error report.");
    }
    await expect(db.transaction(async (tx) => {
      await tx.exec("set local role anon");
      await tx.query("select * from private.error_reports");
    })).rejects.toThrow(/permission denied/i);

    const closeDay = () => db.exec("update private.error_reports set day = day - 1");
    expect(await q("select private.error_report_summary() summary")).toEqual([{ summary: { errorCount: 0, errors: [] } }]);
    await closeDay();
    await send(report);
    const [{ summary }] = (await q<{ summary: object }>("select private.operator_digest_summary() summary")) as [{ summary: object }];
    expect(summary).toMatchObject({
      errorCount: 2, errors: ["2x m3_command 57014 on /classes/$ (Chrome, index-abc)"],
    });
    await db.exec(`insert into private.error_reports(day,source,name,code,screen,position,release,browser)
      select day - 31, source, 'Old', code, screen, position, release, browser from private.error_reports limit 1`);
    expect(await enqueue()).toBe(true);
    expect(await q("select distinct name from private.error_reports")).toEqual([{ name: "m3_command" }]);

    await db.exec(`insert into private.error_reports(source,name,code,screen,position,release,browser)
      select 'script', 'Flood' || n, '', '/', '', 'x', 'Other' from generate_series(1, 199) n`);
    await send({ ...report, name: "OneTooMany" });
    await db.exec("delete from private.error_reports where day < (now() at time zone 'UTC')::date");
    await closeDay();
    const [flooded] = await q<{ lines: string[] }>("select private.error_report_summary()->'errors' lines");
    expect(flooded?.lines).toHaveLength(11);
    expect(flooded?.lines.at(-1)).toBe("Report limit reached. Some errors were not recorded.");
    await closeDay();
    expect(await q("select private.error_report_summary() summary")).toEqual([{ summary: { errorCount: 0, errors: [] } }]);
    expect(await q("select 1 from private.error_reports where name = 'OneTooMany'")).toEqual([]);
    await db.exec("delete from private.error_reports; delete from private.beta_email_queue where kind = 'digest'");
  });

  it("queues one digest per day when an application is pending", async () => {
    await q(
      `insert into public.beadle_applications(user_id,applicant_email,applicant_name,notice_version)
       values($1,$2,'Synthetic Digest Applicant',$3)`,
      [uid(2), email(2), NOTICE],
    );
    await q(
      `insert into private.beta_feedback(user_id,sender_email,category,rating,message,notice_version)
       values($1,$2,'general',5,'Synthetic feedback for the digest','synthetic-v1')`,
      [uid(2), email(2)],
    );
    expect(await enqueue()).toBe(true);
    expect(await enqueue()).toBe(false);
    expect(await digests()).toEqual([{ state: "pending" }]);
    await expect(
      q("insert into private.beta_email_queue(kind) values ('digest')"),
    ).rejects.toThrow(/beta_email_queue_check/);
  });

  it("claims the digest with current figures even while applicant emails are off", async () => {
    // Clear the operator alert so the digest is the next claimable job.
    await db.exec("update private.beta_email_queue set state = 'sent' where kind = 'operator'");
    const [{ job }] = (await q<{ job: Record<string, unknown> }>("select private.claim_beta_email() as job")) as [
      { job: Record<string, unknown> },
    ];
    expect(job).toMatchObject({
      kind: "digest",
      recipient: email(1),
      pendingApplications: 1,
      newApplications: 1,
      feedback: 1,
      feedbackAverage: 5,
      demoFeedback: 0,
      demoAverage: null,
      emailIssues: 0,
      applicationsOpen: false,
      managerAccessOpen: false,
      appHold: true,
    });
    expect(typeof job.date).toBe("string");
    expect(await digests()).toEqual([{ state: "sending" }]);
  });

  it("keeps the digest functions away from API roles", async () => {
    for (const role of ["anon", "authenticated"]) {
      await expect(
        db.transaction(async (tx) => {
          await tx.exec(`set local role ${role}`);
          await tx.query("select private.enqueue_operator_digest()");
        }),
      ).rejects.toThrow(/permission denied/i);
    }
  });
});
