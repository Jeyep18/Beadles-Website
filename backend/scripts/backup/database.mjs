import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

const IMAGE = "postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325";
const testNetwork = process.env.BACKUP_DOCKER_NETWORK;
const AUTH_COPIES = {
  users: "id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_anonymous, banned_until",
  identities: "user_id, provider, identity_data",
};

// Database errors can quote student rows, so only the error line is kept, with quoted values removed.
function safeError(stderr) {
  const lines = stderr.split("\n").filter((line) => /error|fatal|failed/i.test(line));
  return lines.slice(0, 3).join(" ").replace(/"[^"]*"|\([^)]*\)/g, "[hidden]").slice(0, 400)
    || "no error line; the rest was withheld because it may contain records";
}

const gitGpg = "C:/Program Files/Git/usr/bin/gpg.exe";
export const gpg = (args, options) => run(existsSync(gitGpg) ? gitGpg : "gpg", args, options);

export function run(command, args, { input, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: { ...process.env, ...env } });
    const output = [];
    let stderr = "";
    child.stdout.on("data", (chunk) => output.push(chunk));
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve(Buffer.concat(output))
        : reject(new Error(`${command} ${args[0]} failed with exit ${code}: ${safeError(stderr)}`)));
    child.stdin.on("error", () => { /* The exit code reports the failure. */ });
    child.stdin.end(input);
  });
}

export async function withPostgres(work) {
  const name = `beadle-backup-${randomUUID().slice(0, 12)}`;
  await run("docker", [
    "run", "-d", "--rm", "--name", name, "--tmpfs", "/backup", "--tmpfs", "/var/lib/postgresql/data",
    ...(testNetwork ? ["--network", testNetwork] : []),
    "-e", "POSTGRES_HOST_AUTH_METHOD=trust", IMAGE,
    "postgres", "-c", "listen_addresses=127.0.0.1",
  ]);
  const removeAndStop = () => {
    spawnSync("docker", ["rm", "-f", name]);
    process.exit(130);
  };
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, removeAndStop);
  try {
    await waitUntilReady(name);
    return await work(name);
  } finally {
    await run("docker", ["rm", "-f", name]);
  }
}

async function waitUntilReady(container) {
  let lastProblem;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      // The setup server listens only on the socket, so TCP means startup has finished.
      await run("docker", ["exec", container, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]);
      return;
    } catch (error) {
      lastProblem = error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error("The temporary database did not start.", { cause: lastProblem });
}

const local = (container, args, input) => run("docker", ["exec", "-i", container, ...args], { input });
const psql = async (container, sql) =>
  (await local(container, ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "restored"], sql))
    .toString().trim();

function sourceConnection(sourceUrl, caFile) {
  if (!URL.canParse(sourceUrl)) throw new Error("BACKUP_SOURCE_URL is not a valid address. Percent-encode special characters in the password.");
  const url = new URL(sourceUrl);
  const env = {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: url.pathname.slice(1),
    PGSSLMODE: testNetwork ? "disable" : "verify-full",
    PGSSLROOTCERT: caFile,
    PGCONNECT_TIMEOUT: "20",
  };
  return { env, flags: Object.keys(env).flatMap((key) => ["-e", key]) };
}

// Fingerprints cover every value, so a restore with the right row count but a wrong mark still fails.
const FINGERPRINT = `select count(*) || ':' || coalesce(md5(string_agg(md5(t::text), '' order by md5(t::text) collate "C")), '') c from %I.%I t`;
const summarySql = `select jsonb_build_object(
  'tables', (select jsonb_object_agg(n.nspname || '.' || c.relname,
      (xpath('/row/c/text()', query_to_xml(format($f$${FINGERPRINT}$f$, n.nspname, c.relname), false, true, '')))[1]::text)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private', 'supabase_migrations')
      and (c.relkind = 'r' or c.relname in ('backup_auth_users', 'backup_auth_identities'))),
  'policies', (select count(*) from pg_policies where schemaname in ('public', 'private')),
  'protectedTables', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relrowsecurity and n.nspname in ('public', 'private')),
  'latestMigration', (select max(version) from supabase_migrations.schema_migrations))`;

/** Copies the source into /backup inside the container, all from one moment in time. */
export async function exportSource(container, sourceUrl, caPem) {
  const caFile = "/backup/source-ca.crt";
  if (!caPem && !testNetwork) throw new Error("--ca is required to verify the hosted database.");
  if (caPem) await local(container, ["tee", caFile], caPem);
  const { env, flags } = sourceConnection(sourceUrl, caFile);
  const holder = spawn("docker", ["exec", "-i", ...flags, container, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1"], {
    env: { ...process.env, ...env },
  });
  const closed = new Promise((resolve) => holder.on("close", resolve));
  try {
    const [snapshot, summary] = await readLines(holder, 2, `
      begin isolation level repeatable read read only;
      set local timezone = 'UTC';
      select pg_export_snapshot();
      ${summarySql};\n`);
    const source = ["exec", ...flags, container];
    await run("docker", [
      ...source, "pg_dump", "-Fc", `--snapshot=${snapshot}`, "--schema=public", "--schema=private",
      "--schema=supabase_migrations", "-f", "/backup/app.dump",
    ], { env });
    for (const table of Object.keys(AUTH_COPIES)) {
      const copied = await run("docker", [
        ...source, "psql", "-Xq", "-v", "ON_ERROR_STOP=1", "-c", `begin isolation level repeatable read read only`,
        "-c", `set transaction snapshot '${snapshot}'`,
        "-c", `copy (select ${AUTH_COPIES[table]} from private.backup_auth_${table}) to stdout`,
      ], { env });
      await local(container, ["tee", `/backup/${table}.copy`], copied);
    }
    return { createdAt: new Date().toISOString(), ...JSON.parse(summary) };
  } finally {
    holder.stdin.end();
    await closed;
  }
}

function readLines(child, count, sql) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", () => reject(new Error(`Reading the source failed: ${safeError(stderr)}`)));
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      const lines = stdout.split("\n");
      if (lines.length > count) resolve(lines.slice(0, count));
    });
    child.stdin.on("error", () => { /* The close handler reports the failure. */ });
    child.stdin.write(sql);
  });
}

/** Restores /backup into an empty database and fails unless it matches the manifest. */
export async function restoreAndVerify(container, expected) {
  await local(container, ["createdb", "-U", "postgres", "-T", "template0", "restored"]);
  await psql(container, `
    drop schema public;
    create role anon; create role authenticated; create role service_role; create role authenticator;
    create role supabase_admin; create role supabase_auth_admin; create role backup_reader;
    create schema extensions; create schema auth;
    create table auth.users (
      id uuid primary key, email text, email_confirmed_at timestamptz,
      raw_app_meta_data jsonb, raw_user_meta_data jsonb, is_anonymous boolean, banned_until timestamptz);
    create table auth.identities (user_id uuid references auth.users, provider text, identity_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  `);
  for (const [table, columns] of Object.entries(AUTH_COPIES))
    await psql(container, `\\copy auth.${table} (${columns}) from '/backup/${table}.copy'`);
  await local(container, [
    "pg_restore", "-U", "postgres", "-d", "restored", "--no-owner", "--exit-on-error", "--single-transaction",
    "/backup/app.dump",
  ]);

  const actual = JSON.parse(await psql(container, `set timezone = 'UTC'; ${summarySql}`));
  const differences = [
    ...Object.keys({ ...expected.tables, ...actual.tables }).filter((table) => expected.tables[table] !== actual.tables[table]),
    ...["policies", "protectedTables", "latestMigration"].filter((key) => expected[key] !== actual[key]),
  ];
  if (differences.length) throw new Error(`The restored copy does not match: ${differences.join(", ")}`);
}

const archiveFiles = ["app.dump", "users.copy", "identities.copy", "manifest.json"];
export async function packArchive(container, manifest) {
  await local(container, ["tee", "/backup/manifest.json"], JSON.stringify(manifest));
  return local(container, ["tar", "-C", "/backup", "-cf", "-", ...archiveFiles]);
}
export async function unpackArchive(container, tar) {
  await local(container, ["tar", "-C", "/backup", "-xf", "-", ...archiveFiles], tar);
  return JSON.parse(await local(container, ["cat", "/backup/manifest.json"]));
}
export const restoredSql = psql;
