import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";

const container = "supabase_db_Beadle_WebApp";
const database = `beadle_self_service_test_${randomUUID().replaceAll("-", "")}`;
const migrations = new URL("../supabase/migrations/", import.meta.url);
const OPERATOR = 90;
const uid = (n) => `98000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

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

const psql = (sql) =>
  docker(["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database], sql);
const literal = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;

// Each transaction stays open after its command so rivals must overlap with it.
const asUser = async (n, call) =>
  JSON.parse((await psql(`
    begin;
    set local role authenticated;
    set local "request.jwt.claim.sub" to '${uid(n)}';
    select ${call};
    select pg_sleep(0.4);
    commit;
  `)).split("\n")[0]);
const command = (n, action, input, operation = randomUUID()) =>
  asUser(n, `public.m2_command('${action}', ${literal({ ...input, operation_id: operation })})`);

const succeeded = (results) => results.filter((r) => r.status === "fulfilled").map((r) => r.value);
const failures = (results) => results.filter((r) => r.status === "rejected").map((r) => r.reason.message);
const race = (calls) => Promise.allSettled(calls);
const allowance = async (n) =>
  Number(await psql(`select class_allowance from public.pilot_beadles where user_id='${uid(n)}'`));
const activeClasses = async (where = "true") =>
  Number(await psql(`select count(*) from public.classes where archived_at is null and ${where}`));

let checks = 0;
const pass = (label) => console.log(`PASS ${++checks}: ${label}`);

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

  const users = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, OPERATOR];
  await psql(`
    insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
      ${users.map((n) => `('${uid(n)}','synthetic-native-${n}@adnu.edu.ph',now(),'{"provider":"google"}')`).join(",")};
    insert into auth.identities(user_id,provider,identity_data)
      select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users;
    update private.beta_settings
      set operator_user_id='${uid(OPERATOR)}', operator_email='synthetic-native-${OPERATOR}@adnu.edu.ph';
    select private.set_manager_access_open(true);
    select private.set_class_capacity_controls(true,true,true,60,'Synthetic native test');
  `);
  const notice = await psql("select public.active_privacy_notice_version()");
  const responsibility = await psql("select private.active_responsibility_version()");
  const year = new Date().getUTCFullYear();
  const acknowledgment = { responsibility_version: responsibility, notice_version: notice };
  const activate = (n) => command(n, "activate_manager_access", acknowledgment);
  const create = (n, operation) => command(n, "create_class", {
    title: "Synthetic", code: "SYN", section: "A", term: "First semester",
    term_start_month: `${year}-08`, term_end_month: `${year}-12`,
    consent_attested: true, notice_version: notice,
  }, operation);
  const requestSlots = (n, slots) => command(n, "request_class_capacity", {
    requested_slots: slots, reason: "Synthetic extra sections", notice_version: notice,
  });
  const review = (id, granted) =>
    asUser(OPERATOR, `public.review_class_capacity('${id}',${granted},'Synthetic decision')`);
  const adjust = (n, value, expected) =>
    asUser(OPERATOR, `public.adjust_class_capacity('${uid(n)}',${value},${expected},'Synthetic change')`);

  const activations = await race([activate(1), activate(1), activate(1)]);
  assert.equal(succeeded(activations).length, 3, failures(activations).join("\n"));
  assert.equal(await psql(`select count(*) from public.pilot_beadles where user_id='${uid(1)}' and enabled`), "1");
  pass("three simultaneous activations leave one active manager");

  const operation = randomUUID();
  const replays = await race([create(1, operation), create(1, operation)]);
  assert.equal(new Set(succeeded(replays).map((r) => r.id)).size, 1, failures(replays).join("\n"));
  assert.equal(succeeded(replays).length, 2);
  assert.equal(await activeClasses(`main_beadle_id='${uid(1)}'`), 1);
  pass("a simultaneous retry of one creation returns the same class");

  const lastSlot = await race([create(1), create(1), create(1)]);
  assert.equal(succeeded(lastSlot).length, 1);
  for (const message of failures(lastSlot)) assert.match(message, /Class limit reached\./);
  assert.equal(await activeClasses(`main_beadle_id='${uid(1)}'`), 2);
  pass("three simultaneous creations for one last slot create one class");

  const requests = await race([requestSlots(1, 2), requestSlots(1, 3)]);
  assert.equal(succeeded(requests).length, 1);
  assert.match(failures(requests)[0], /Capacity request already pending\./);
  const [{ id: requestId }] = succeeded(requests);
  pass("two simultaneous slot requests leave one pending");

  const decisions = await race([review(requestId, 1), review(requestId, 0)]);
  assert.equal(succeeded(decisions).length, 1);
  assert.match(failures(decisions)[0], /no longer pending|already reviewed/i);
  const [decision] = succeeded(decisions);
  assert.equal(await allowance(1), 2 + decision.granted_slots);
  assert.equal(decision.allowance_after, 2 + decision.granted_slots);
  pass("two simultaneous decisions apply one, and the limit matches it");

  await activate(2);
  await create(2);
  await create(2);
  const { id: pendingId } = await requestSlots(2, 2);
  const updates = await race([review(pendingId, 2), adjust(2, 5, 2)]);
  const reviewed = updates[0];
  assert.equal(reviewed.status, "fulfilled", reviewed.reason?.message);
  if (updates[1].status === "rejected") {
    assert.match(updates[1].reason.message, /Class allowance changed\./);
    assert.equal(await allowance(2), 4);
  } else {
    assert.equal(await allowance(2), 7);
  }
  pass("a decision and a manual limit change never overwrite each other");

  await activate(3);
  await create(3);
  const lowering = await race([adjust(3, 1, 2), create(3)]);
  assert.equal(lowering[0].status, "fulfilled", lowering[0].reason?.message);
  if (lowering[1].status === "rejected") assert.match(lowering[1].reason.message, /Class limit reached\./);
  assert.equal(await allowance(3), 1);
  assert.equal(await activeClasses(`main_beadle_id='${uid(3)}'`), lowering[1].status === "fulfilled" ? 2 : 1);
  pass("lowering a limit during a creation removes no class and allows no extra one");

  const rivals = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  await Promise.all(rivals.map(activate));
  const ceiling = (await activeClasses()) + 3;
  await psql(`select private.set_class_capacity_controls(null,null,null,${ceiling},'Synthetic ceiling')`);
  const rush = await race(rivals.map((n) => create(n)));
  assert.equal(succeeded(rush).length, 3);
  for (const message of failures(rush)) assert.match(message, /Platform class capacity reached\./);
  assert.equal(await activeClasses(), ceiling);
  pass("ten managers racing for the last three platform slots create three classes");

  console.log(`Native PostgreSQL self-service concurrency: ${checks} scenarios passed; no hosted service contacted.`);
} finally {
  await docker(["dropdb", "-U", "postgres", "--force", database]);
}
