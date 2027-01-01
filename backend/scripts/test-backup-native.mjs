// Backs up and restores a made-up class through the nightly backup scripts.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { gpg, run } from "./backup/database.mjs";

const container = "supabase_db_Beadle_WebApp";
const database = `beadle_backup_source_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
const migrations = new URL("../supabase/migrations/", import.meta.url);
const script = (name) => fileURLToPath(new URL(`./backup/${name}.mjs`, import.meta.url));
const password = randomBytes(24).toString("hex");
const manager = randomUUID();
const student = randomUUID();
const literal = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;

const psql = async (sql, user = "postgres") =>
  (await run("docker", ["exec", "-i", "-e", "PGPASSWORD", container, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1",
    "-h", user === "postgres" ? "/var/run/postgresql" : "127.0.0.1", "-U", user, "-d", database],
  { input: sql, env: { PGPASSWORD: user === "postgres" ? "" : password } })).toString().trim();
const command = async (area, action, input) =>
  JSON.parse(await psql(`begin; set local role authenticated; set local "request.jwt.claim.sub" to '${manager}';
    select public.${area}_command('${action}', ${literal({ ...input, operation_id: randomUUID() })}); commit;`));

let checks = 0;
const pass = (label) => console.log(`PASS ${++checks}: ${label}`);

async function createSource() {
  await psql(`
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, email_confirmed_at timestamptz,
      raw_app_meta_data jsonb, raw_user_meta_data jsonb,
      is_anonymous boolean default false, banned_until timestamptz, recovery_token text);
    create table auth.identities (user_id uuid references auth.users, provider text, identity_data jsonb);
    create table auth.sessions (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations (version text primary key);`);
  const files = (await readdir(migrations)).filter((file) => file.endsWith(".sql")).sort();
  await psql((await Promise.all(files.map((file) => readFile(new URL(file, migrations), "utf8")))).join("\n"));
  await psql(`insert into supabase_migrations.schema_migrations values ${files.map((file) => `('${file.slice(0, 14)}')`).join(",")};
    insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
      ('${manager}','backup-manager@adnu.edu.ph',now(),'{"provider":"google"}'),
      ('${student}','backup-student@adnu.edu.ph',now(),'{"provider":"google"}');
    insert into auth.identities select id,'google',jsonb_build_object('sub',id,'email',email,'email_verified',true) from auth.users;
    insert into public.pilot_beadles(user_id) values('${manager}');
    select private.set_launch_state(p_manager_access_open => true, p_app_hold => false, p_note => 'backup test');
    select private.set_class_capacity_controls(p_creation_open => true, p_note => 'backup test');
    alter role backup_reader password '${password}';`);
}

async function createClass(title) {
  const year = new Date().getUTCFullYear();
  const notice = { consent_attested: true, notice_version: await psql("select public.active_privacy_notice_version()") };
  const { id } = await command("m2", "create_class", {
    title, code: "SYN-B", section: "A", term: "Synthetic",
    term_start_month: `${year}-08`, term_end_month: `${year}-12`, ...notice,
  });
  await command("m2", "add_roster", { class_id: id, names: ["Peña, Synthetic", "Cruz, Synthetic"], ...notice });
  const meeting = await command("m3", "create_session", {
    class_id: id, local_date: `${year - 1}-11-05`, scheduled_time: "09:00", duration_minutes: 90,
  });
  await command("m3", "publish", {
    class_id: id, session_id: meeting.id, revision: meeting.session.revision,
    draft_revision: meeting.draft.revision, roster_revision: meeting.draft.roster_revision,
    marks: { ...meeting.draft.marks, [Object.keys(meeting.draft.marks)[0]]: "A" }, roster_checked: true,
  });
  return id;
}

const folder = await mkdtemp(join(tmpdir(), "beadle-backup-test-"));
const at = (name) => join(folder, name);
// Git for Windows ships a gpg that needs its home folder as /c/... instead of C:\...
const gpgHome = { GNUPGHOME: folder.replaceAll("\\", "/").replace(/^([A-Z]):/i, (_, drive) => `/${drive.toLowerCase()}`) };
await run("docker", ["exec", container, "createdb", "-U", "postgres", "-T", "template0", database]);
try {
  await createSource();
  const kept = await createClass("Kept class");
  const deleted = await createClass("Deleted class");

  await assert.rejects(psql("select count(*) from auth.sessions", "backup_reader"));
  await assert.rejects(psql("select recovery_token from auth.users", "backup_reader"));
  await assert.rejects(psql("set default_transaction_read_only = off; delete from public.enrollments", "backup_reader"));
  assert.equal(await psql("select count(*) from public.enrollments", "backup_reader"), "4");
  pass("the backup login reads class records but no sign-in tokens, and cannot write");

  await gpg(["--batch", "--passphrase", "", "--quick-generate-key", "backup-test", "default", "default", "never"], { env: gpgHome });
  await writeFile(at("key.asc"), await gpg(["--armor", "--export", "backup-test"], { env: gpgHome }));
  const env = {
    ...gpgHome,
    BACKUP_DOCKER_NETWORK: "supabase_network_Beadle_WebApp",
    BACKUP_SOURCE_URL: `postgresql://backup_reader:${password}@${container}:5432/${database}`,
  };
  await run(process.execPath, [script("create"), "--key", at("key.asc"), "--out", at("backup.gpg")], { env });
  const encrypted = await readFile(at("backup.gpg"));
  assert.equal(encrypted.includes("Synthetic"), false);
  pass("a restore-tested, encrypted backup is created");

  const erased = await psql(`select id from public.enrollments where class_id = '${kept}' order by roster_name limit 1`);
  await writeFile(at("ledger.json"), JSON.stringify({ classes: [deleted], students: [{ class_id: kept, enrollment_id: erased, user_ids: [] }] }));
  const drill = (name) => run(process.execPath, [script("drill"), "--file", at(name), "--ledger", at("ledger.json")], { env });
  assert.match((await drill("backup.gpg")).toString(), /^RESTORE OK .* 1 classes, 1 students \(0 not in this backup\)/);
  assert.equal(await psql(`select count(*) from public.classes where id in ('${kept}','${deleted}')`), "2");
  pass("the backup decrypts, restores in full and removes a class and a student deleted after it was taken");

  await writeFile(at("damaged.gpg"), encrypted.subarray(0, encrypted.length - 2000));
  await assert.rejects(drill("damaged.gpg"));
  pass("a damaged backup fails the drill");
} finally {
  await run("docker", ["exec", container, "dropdb", "-U", "postgres", "--force", database]);
  await run("docker", ["exec", container, "psql", "-Xq", "-U", "postgres", "-c",
    "do $$ begin if exists (select 1 from pg_roles where rolname = 'backup_reader') then alter role backup_reader password null; end if; end $$"]);
  await run(existsSync("C:/Program Files/Git/usr/bin/gpgconf.exe") ? "C:/Program Files/Git/usr/bin/gpgconf.exe" : "gpgconf", ["--kill", "gpg-agent"], { env: gpgHome });
  await rm(folder, { recursive: true, force: true });
}
console.log(`Nightly backup: ${checks} scenarios passed; no hosted service contacted.`);
