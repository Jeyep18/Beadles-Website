import { fileURLToPath as workspacePath } from "node:url";
import { chdir as workspaceChdir } from "node:process";
workspaceChdir(workspacePath(new URL("../../", import.meta.url)));
// Destructive drill confined to random, newly created local databases.
// Never restores over postgres, changes provider settings, or reads hosted data.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";

const container = "supabase_db_Beadle_WebApp";
const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
const source = `beadle_m4_source_${suffix}`,
  restored = `beadle_m4_restore_${suffix}`;
const directory = mkdtempSync(join(tmpdir(), "beadle-m4-recovery-"));
const archivePath = join(directory, "attendance.dump");
function docker(args, input, binary = false) {
  try {
    return execFileSync("docker", ["exec", "-i", container, ...args], {
      input,
      encoding: binary ? undefined : "utf8",
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (cause) {
    throw new Error(
      `Local recovery command failed: ${String(cause.stderr ?? "")
        .split("\n")
        .slice(0, 4)
        .join(" ")
        .slice(0, 600)}`,
      { cause },
    );
  }
}
function sql(db, query) {
  return docker(
    [
      "psql",
      "-U",
      "postgres",
      "-d",
      db,
      "-X",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    query,
  ).trim();
}
function json(db, query) {
  return JSON.parse(sql(db, query));
}
const tables = [
  "profiles",
  "pilot_beadles",
  "classes",
  "class_memberships",
  "enrollments",
  "class_invites",
  "join_requests",
  "class_sessions",
  "attendance_drafts",
  "session_roster",
  "attendance_records",
  "attendance_corrections",
  "class_attendance_contacts",
  "audit_events",
  "mutation_receipts",
];
function snapshot(db) {
  return json(
    db,
    `select jsonb_build_object(${tables.map((table) => `'${table}',(select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]') from public.${table} t)`).join(",")},
    'operator_permissions',(select coalesce(jsonb_agg(to_jsonb(t) order by email),'[]') from private.pilot_beadle_permissions t),
    'auth_users',(select jsonb_agg(jsonb_build_object('id',id,'email',email) order by id) from auth.users),
    'auth_identities',(select jsonb_agg(jsonb_build_object('user_id',user_id,'provider',provider,'identity_data',identity_data) order by user_id) from auth.identities))`,
  );
}
function security(db) {
  return json(
    db,
    `select jsonb_build_object(
    'schema_usage',(select jsonb_agg(jsonb_build_object('name',nspname,'authenticated_usage',has_schema_privilege('authenticated',oid,'USAGE'),'anonymous_usage',has_schema_privilege('anon',oid,'USAGE'),'authenticated_create',has_schema_privilege('authenticated',oid,'CREATE')) order by nspname) from pg_namespace where nspname in ('auth','public','private')),
    'column_acl',(select jsonb_agg(jsonb_build_object('table',n.nspname||'.'||c.relname,'column',a.attname,'acl',a.attacl::text) order by n.nspname,c.relname,a.attname) from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where a.attacl is not null and n.nspname in ('public','private')),
    'tables',(select jsonb_agg(jsonb_build_object('name',n.nspname||'.'||c.relname,'rls',c.relrowsecurity,'acl',coalesce(c.relacl,acldefault('r',c.relowner))::text) order by n.nspname,c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind in ('r','v')),
    'policies',(select jsonb_agg(to_jsonb(p) order by schemaname,tablename,policyname) from pg_policies p where schemaname in ('public','private')),
    'functions',(select jsonb_agg(jsonb_build_object('name',n.nspname||'.'||p.proname,'args',pg_get_function_identity_arguments(p.oid),'definition',md5(pg_get_functiondef(p.oid)),'definer',p.prosecdef,'config',p.proconfig,'acl',p.proacl::text) order by n.nspname,p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private')))`,
  );
}
const owner = "77440000-0000-4000-8000-000000000001",
  student = "77440000-0000-4000-8000-000000000002";
const asUser = (action, input) =>
  `public.m${action.startsWith("m2:") ? "2" : "3"}_command('${action.replace("m2:", "")}', '${JSON.stringify({ ...input, operation_id: randomUUID() })}'::jsonb)`;
let createdSource = false,
  createdRestore = false;
const report = {
  startedAt: new Date().toISOString(),
  scope: "isolated local synthetic only",
  sourceDatabase: source,
  restoredDatabase: restored,
  archivePath,
  schemas: ["auth", "extensions", "public", "private", "supabase_migrations"],
  excluded: [
    "global roles/passwords",
    "Supabase provider/OAuth configuration",
    "JWT signing keys",
    "storage objects",
    "external services",
    "hosted data",
  ],
  scheduledBackupInterval: null,
};
try {
  assert.match(source, /^beadle_m4_source_[0-9a-f]{12}$/);
  assert.match(restored, /^beadle_m4_restore_[0-9a-f]{12}$/);
  assert.equal(
    sql(
      "postgres",
      `select count(*) from pg_database where datname in ('${source}','${restored}')`,
    ),
    "0",
  );
  // Source bootstrap comes from native local schema only, never Auth data.
  const bootstrap = docker(
    [
      "pg_dump",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-Fc",
      "--schema-only",
      "--schema=auth",
      "--schema=extensions",
    ],
    undefined,
    true,
  );
  // Omit only the application profile trigger from the native Auth bootstrap;
  // ordered M1 replay creates its private function and this trigger together.
  const list = docker(["pg_restore", "--list"], bootstrap);
  assert.equal(
    list
      .split("\n")
      .filter((line) => line.includes("TRIGGER auth users m1_create_profile"))
      .length,
    1,
  );
  const listPath = `/tmp/beadle_m4_${suffix}.list`;
  docker(
    ["tee", listPath],
    list
      .split("\n")
      .filter(
        (line) =>
          !line.includes("TRIGGER auth users m1_create_profile") &&
          !line.includes("DEFAULT ACL"),
      )
      .join("\n"),
  );
  docker(["createdb", "-U", "postgres", "-T", "template0", source]);
  createdSource = true;
  try {
    docker(
      [
        "pg_restore",
        "-U",
        "postgres",
        "-d",
        source,
        "--no-owner",
        "--exit-on-error",
        "--single-transaction",
        "--use-list",
        listPath,
      ],
      bootstrap,
    );
  } finally {
    docker(["rm", "--", listPath]);
  }
  sql(
    source,
    "revoke all on schema public from public; grant usage on schema public to anon,authenticated;",
  );
  const migrations = readdirSync("backend/supabase/migrations")
    .filter((file) => file.endsWith(".sql"))
    .sort();
  sql(
    source,
    "create schema supabase_migrations; create table supabase_migrations.schema_migrations(version text primary key,name text);",
  );
  const firstM4 = migrations.indexOf("20261115051251_m4_attendance_hardening.sql");
  const lastM4 = migrations.indexOf("20261115052214_m4_log_budget_bytes.sql");
  assert.ok(firstM4 > 0 && lastM4 === firstM4 + 1);
  assert.equal(migrations[firstM4 - 1], "20261115035030_m3_attendance.sql");
  const m3Migrations = migrations.slice(0, firstM4);
  const upgradeMigrations = migrations.slice(firstM4, lastM4 + 1);
  function applyMigration(file) {
    sql(source, readFileSync(join("backend/supabase/migrations", file), "utf8"));
    sql(
      source,
      `insert into supabase_migrations.schema_migrations values('${file.slice(0, 14)}','${file.slice(15, -4)}')`,
    );
  }
  for (const file of m3Migrations) applyMigration(file);
  report.m3ReplayMigrations = m3Migrations;
  for (const [id, number] of [
    [owner, 1],
    [student, 2],
  ])
    sql(
      source,
      `insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values('${id}','authenticated','authenticated','m4-recovery-${number}@adnu.edu.ph',now(),'{"provider":"google"}','{}');
    insert into auth.identities(id,provider_id,user_id,provider,identity_data) values(gen_random_uuid(),'m4-recovery-${number}','${id}','google','{"sub":"m4-recovery-${number}","email":"m4-recovery-${number}@adnu.edu.ph","email_verified":true}');`,
    );
  sql(
    source,
    `insert into public.pilot_beadles(user_id) values('${owner}'); insert into private.pilot_beadle_permissions(email,claimed_by,claimed_at) values('m4-recovery-1@adnu.edu.ph','${owner}',now());`,
  );
  // Native Auth schema and roles exist, but no GoTrue/OAuth traffic is used.
  function run(actor, action, input) {
    const output = sql(
      source,
      `begin; set local role authenticated; select set_config('request.jwt.claim.sub','${actor}',true);
      select ${asUser(action, input)}; commit;`,
    );
    return JSON.parse(output.split("\n").find((line) => line.startsWith("{")));
  }
  const cid = run(owner, "m2:create_class", {
    title: "Synthetic recovery",
    code: "SYN-R",
    section: "A",
    term: "Synthetic",
  }).id;
  run(owner, "m2:add_roster", {
    class_id: cid,
    names: [
      "Cruz, Synthetic A",
      "Cruz, Synthetic B",
      "Peña, Synthetic unregistered",
    ],
  });
  const rows = json(
    source,
    `select jsonb_agg(id order by roster_name) from public.enrollments where class_id='${cid}'`,
  );
  sql(
    source,
    `insert into public.class_memberships(class_id,user_id,role,approved_by) values('${cid}','${student}','student','${owner}'); update public.enrollments set linked_user_id='${student}' where id='${rows[0]}';`,
  );
  run(owner, "m2:create_invite", {
    class_id: cid,
    token: "b".repeat(64),
    expires_hours: 1,
  });
  run(owner, "m2:request_join", {
    token: "b".repeat(64),
    roster_name: "Synthetic pending claim",
  });
  run(owner, "set_contact", {
    class_id: cid,
    contact: "Synthetic recovery contact",
    revision: 0,
    approved: true,
  });
  const create = (time) =>
    run(owner, "create_session", {
      class_id: cid,
      local_date: "2026-11-05",
      scheduled_time: time,
      duration_minutes: 90,
    });
  const draftInput = (m) => ({
    class_id: cid,
    session_id: m.id,
    revision: m.session.revision,
    draft_revision: m.draft.revision,
    roster_revision: m.draft.roster_revision,
    marks: m.draft.marks,
  });
  let held = create("09:00");
  held = run(owner, "publish", {
    ...draftInput(held),
    marks: { ...held.draft.marks, [rows[0]]: "A" },
    roster_checked: true,
  });
  run(owner, "correct", {
    class_id: cid,
    session_id: held.id,
    revision: 2,
    enrollment_id: rows[0],
    mark: "L",
    reason: "Synthetic observed minute 16",
  });
  const draft = create("10:00");
  run(owner, "save_draft", {
    ...draftInput(draft),
    marks: { ...draft.draft.marks, [rows[1]]: "A" },
  });
  const cancelled = create("11:00");
  run(owner, "cancel", {
    class_id: cid,
    session_id: cancelled.id,
    revision: 1,
    reason: "Synthetic cancellation",
  });
  const before = snapshot(source);
  for (const file of upgradeMigrations) applyMigration(file);
  assert.deepEqual(snapshot(source), before, "M4 must preserve the populated M3 database");
  report.upgradeMigrations = upgradeMigrations;
  const beforeSecurity = security(source);
  report.rowCounts = Object.fromEntries(
    tables.map((table) => [table, before[table].length]),
  );
  report.snapshotAt = new Date().toISOString();
  const backupStart = performance.now();
  const archive = docker(
    [
      "pg_dump",
      "-U",
      "postgres",
      "-d",
      source,
      "-Fc",
      "--schema=auth",
      "--schema=extensions",
      "--schema=public",
      "--schema=private",
      "--schema=supabase_migrations",
    ],
    undefined,
    true,
  );
  writeFileSync(archivePath, archive);
  report.backupSeconds = Number(
    ((performance.now() - backupStart) / 1000).toFixed(3),
  );
  report.archiveBytes = archive.length;
  report.archiveSha256 = createHash("sha256").update(archive).digest("hex");
  // An acknowledged change after the snapshot must be absent after restore.
  run(owner, "set_contact", {
    class_id: cid,
    contact: "Synthetic post-backup change",
    revision: 1,
    approved: true,
  });
  report.postBackupChangeAt = new Date().toISOString();
  const restoreStart = performance.now();
  docker(["createdb", "-U", "postgres", "-T", "template0", restored]);
  createdRestore = true;
  // template0 supplies an empty public schema; the archive restores its ACL.
  sql(restored, "drop schema public;");
  docker(
    [
      "pg_restore",
      "-U",
      "postgres",
      "-d",
      restored,
      "--no-owner",
      "--exit-on-error",
      "--single-transaction",
    ],
    archive,
  );
  report.ownership =
    "Restored app objects owned by local postgres via --no-owner; native Auth owner remapping and omission of provider DEFAULT ACL entries are test bootstrap only. Global Supabase roles pre-exist. Source explicitly grants only anon/authenticated schema usage; archive must restore it.";
  assert.deepEqual(snapshot(restored), before);
  assert.deepEqual(security(restored), beforeSecurity);
  const own = sql(
    restored,
    `begin; set local role authenticated; select set_config('request.jwt.claim.sub','${student}',true);
    select public.m3_workspace('${cid}'); commit;`,
  )
    .split("\n")
    .find((line) => line.startsWith("{"));
  const history = JSON.parse(own);
  assert.equal(history.drafts.length, 0);
  assert.equal(history.records.length, 1);
  assert.equal(history.records[0].mark, "L");
  assert.equal(history.corrections.length, 1);
  assert.equal(history.contact.contact, "Synthetic recovery contact");
  report.restoreAndVerificationSeconds = Number(
    ((performance.now() - restoreStart) / 1000).toFixed(3),
  );
  report.restoredAt = new Date().toISOString();
  report.verified = [
    "existing synthetic M3 records unchanged after both M4 migrations",
    "exact app/Auth link data snapshot",
    "drafts/publications/corrections/cancellations",
    "audit and operation receipts",
    "operator approval",
    "RLS/policies/function and table grants",
    "student own-history SQL under authenticated role",
    "post-backup acknowledged change absent",
  ];
  report.result = "PASS";
} finally {
  // Only names generated and created by this run can be removed. No --force.
  if (createdRestore) {
    assert.match(restored, /^beadle_m4_restore_[0-9a-f]{12}$/);
    docker(["dropdb", "-U", "postgres", restored]);
  }
  if (createdSource) {
    assert.match(source, /^beadle_m4_source_[0-9a-f]{12}$/);
    docker(["dropdb", "-U", "postgres", source]);
  }
}
report.disposableDatabasesRemoved = true;
writeFileSync(
  join(directory, "m4-upgrade-recovery.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report, null, 2));
