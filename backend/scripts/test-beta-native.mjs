import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const container = "supabase_db_Beadle_WebApp";
const database = `beadle_beta_test_${randomUUID().replaceAll("-", "")}`;
const migrations = new URL("../supabase/migrations/", import.meta.url);
const operator = "00000000-0000-4000-8000-000000000001";
const applicant = "00000000-0000-4000-8000-000000000002";
const application = "00000000-0000-4000-8000-000000000003";

function docker(args, sql = "") {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["exec", "-i", container, ...args]);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.stdin.on("error", reject);
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(stderr.trim()));
    });
    child.stdin.end(sql);
  });
}

const psql = (sql, target = database) =>
  docker(["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-U", "postgres", "-d", target], sql);
const actAs = (role, actor, sql) => `
  begin;
  set local role ${role};
  set local "request.jwt.claim.sub" to '${actor}';
  ${sql}
  commit;
`;

assert.equal(await psql("select current_database() = 'postgres' and not exists(select 1 from auth.users);", "postgres"), "t",
  "Use the isolated local Beadle stack with no pre-existing Auth users.");
await docker(["createdb", "-U", "postgres", "-T", "template0", database]);
try {
  await psql(`
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, email_confirmed_at timestamptz,
      raw_app_meta_data jsonb, raw_user_meta_data jsonb,
      is_anonymous boolean default false, banned_until timestamptz
    );
    create table auth.identities (
      user_id uuid references auth.users, provider text, identity_data jsonb
    );
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated, anon;
  `);
  const files = (await readdir(migrations)).filter((file) => file.endsWith(".sql")).sort();
  await psql((await Promise.all(files.map((file) => readFile(new URL(file, migrations), "utf8")))).join("\n"));
  await psql(`
    insert into auth.users(id,email,email_confirmed_at) values
      ('${operator}','fictional-operator@adnu.edu.ph',now()),
      ('${applicant}','fictional-applicant@adnu.edu.ph',now());
    insert into auth.identities(user_id,provider,identity_data)
      select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users;
    update private.beta_settings
      set operator_user_id='${operator}', operator_email='fictional-operator@adnu.edu.ph';
    insert into public.beadle_applications(id,user_id,applicant_email,applicant_name,notice_version)
      values ('${application}','${applicant}','fictional-applicant@adnu.edu.ph','Fictional Applicant','2026-12-02');
  `);
  const readOnly = actAs("authenticated", operator, `select public.get_beta_application('${application}');`)
    .replace("begin;", "begin read only;");
  assert.equal(JSON.parse(await psql(readOnly)).status, "pending");
  assert.equal(await psql("select count(*) from private.beta_email_queue;"), "1");
  console.log("PASS operator review GET works inside a read-only PostgreSQL transaction and defaults to operator-only alerts");

  const review = (decision) => actAs("authenticated", operator,
    `select public.decide_beta_application('${application}', '${decision}'); select pg_sleep(0.6);`);
  const race = await Promise.allSettled([psql(review("approved")), psql(review("denied"))]);
  assert.equal(race.filter((result) => result.status === "fulfilled").length, 1);
  assert.match(race.find((result) => result.status === "rejected").reason.message, /PT409.*no longer pending/);
  const state = JSON.parse(await psql(`
    select json_build_object(
      'decision', a.status,
      'enabled', exists(select 1 from public.pilot_beadles b where b.user_id=a.user_id and b.enabled),
      'claimed', exists(select 1 from private.pilot_beadle_permissions p where p.claimed_by=a.user_id),
      'jobs', (select json_agg(kind order by kind) from private.beta_email_queue where application_id=a.id)
    ) from public.beadle_applications a where a.id='${application}';
  `));
  assert.deepEqual(state, race[0].status === "fulfilled"
    ? { decision: "approved", enabled: true, claimed: true, jobs: ["operator"] }
    : { decision: "denied", enabled: false, claimed: false, jobs: ["operator"] });
  console.log("PASS concurrent approval and decline yielded one decision, operator-only queue, and consistent permissions");

  const feedback = JSON.parse(await psql(actAs("authenticated", applicant, `
    select public.submit_beta_feedback(jsonb_build_object(
      'operation_id', '${randomUUID()}',
      'category', 'bug',
      'context_note', 'Android Chrome',
      'message', 'Synthetic feedback body for native worker test.',
      'notice_version', '2026-12-02'
    ));
  `)));
  assert.equal(feedback.state, "queued");
  await psql("update private.beta_settings set email_notice_version='2026-12-02';");
  const claim = actAs("service_role", "", "select public.claim_beta_email(); select pg_sleep(0.6);");
  const jobs = (await Promise.all([psql(claim), psql(claim)])).map((row) => JSON.parse(row));
  assert.notEqual(jobs[0].id, jobs[1].id);
  assert.deepEqual(jobs.map((row) => row.kind).sort(), ["feedback", "operator"]);
  console.log("PASS concurrent workers claimed distinct operator and feedback jobs");

  const snapshotSql = actAs("anon", "", `
    select json_agg(row) from (
      select approved_testers,practice_sessions_published,improvements_shipped,updated_at
      from public.beta_progress_snapshot
    ) row;
  `);
  assert.equal(await psql(snapshotSql), "");
  await psql("update private.beta_settings set progress_started=true, practice_sessions_published=7, improvements_shipped=2; select private.refresh_beta_progress();");
  const [snapshot] = JSON.parse(await psql(snapshotSql));
  assert.deepEqual(
    [snapshot.approved_testers, snapshot.practice_sessions_published, snapshot.improvements_shipped],
    [Number(state.enabled), 7, 2],
  );
  await psql("update private.beta_settings set improvements_shipped=3; select private.refresh_beta_progress();");
  const [refreshed] = JSON.parse(await psql(snapshotSql));
  assert.ok(Date.parse(refreshed.updated_at) >= Date.parse(snapshot.updated_at));
  assert.equal(refreshed.improvements_shipped, 3);
  await assert.rejects(psql(actAs("anon", "", "update public.beta_progress_snapshot set improvements_shipped=9;")), /permission denied/);
  await assert.rejects(psql(actAs("anon", "", "select * from private.beta_settings;")), /permission denied/);
  console.log("PASS anonymous aggregate refresh and denial of writes or private settings reads");

  const schedule = await readFile(new URL("../supabase/beta-cron.sql", import.meta.url), "utf8");
  const jobsBefore = await psql("select to_regclass('cron.job') is not null;", "postgres");
  const cron = await psql(schedule.replace(/commit;\s*$/, `
    select jobname || ' ' || schedule from cron.job
    where jobname in ('beadles-beta-email', 'beadles-beta-progress') order by jobname;
    rollback;
  `), "postgres");
  assert.match(cron, /beadles-beta-email \* \* \* \* \*/);
  assert.match(cron, /beadles-beta-progress 0 18 \* \* \*/);
  assert.equal(await psql("select to_regclass('cron.job') is not null;", "postgres"), jobsBefore);
  const retentionSchedule = await readFile(new URL("../supabase/retention-cron.sql", import.meta.url), "utf8");
  const retentionCron = await psql(retentionSchedule.replace(/commit;\s*$/, `
    select jobname || ' ' || schedule from cron.job
    where jobname = 'beadles-retention-purge';
    rollback;
  `), "postgres");
  assert.match(retentionCron, /beadles-retention-purge 15 18 \* \* \*/);
  assert.equal(await psql("select to_regclass('cron.job') is not null;", "postgres"), jobsBefore);
  console.log("PASS Cron job registration (beta + V5 retention) in rolled-back transactions");

  const browser = spawnSync(process.execPath, [
    fileURLToPath(new URL("../../node_modules/@playwright/test/cli.js", import.meta.url)),
    "test", "--config", "playwright.m2.config.ts", "beta.spec.ts", "--project", "desktop-chromium",
    "-g", "refreshed native progress snapshot", "--global-timeout", "40000",
  ], {
    cwd: fileURLToPath(new URL("../../frontend/", import.meta.url)),
    env: { ...process.env, BEADLE_BETA_TEST_DATABASE: database },
    stdio: "inherit",
  });
  assert.equal(browser.status, 0, "Browser must display the refreshed native count without a rebuild.");
} finally {
  await docker(["dropdb", "-U", "postgres", database]);
}
