// Weekly encrypted backup of the hosted Beadles++ database, with a restore drill.
//
// Reads production (read-only dumps), verifies the dump by restoring it into a
// new throwaway database inside the LOCAL Beadle Docker container, then packs
// the files into one GPG (AES-256) archive and deletes the plaintext copies.
// It never writes to the hosted project and never touches the local `postgres` DB.
//
// Usage (repository root, Docker Desktop running, `supabase` CLI logged in):
//   node backend/scripts/backup-hosted.mjs --passphrase-file <file>
// Options:
//   --out <dir>          Output folder (default %LOCALAPPDATA%\BeadleRecovery\backup-<UTC time>)
//   --reuse              Reuse dumps already in --out instead of exporting again
//   --keep-plaintext     Keep the unencrypted .sql files (not recommended)
// Upload the resulting .tar.gpg file to Google Drive afterwards.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
process.chdir(ROOT);
const REF = "riuqcidncnxfmlfnhrnx";
const PROJECT_NAME = "beadle-m1-staging";
const CONTAINER = "supabase_db_Beadle_WebApp";
const SCHEMAS = "public,private,supabase_migrations";
const AUTH_TABLES = ["users", "identities"]; // sessions/tokens are deliberately excluded

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name) => args.includes(name);
const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
const outDir =
  opt("--out") ?? join(process.env.LOCALAPPDATA ?? ROOT, "BeadleRecovery", `backup-${stamp}`);
const passFile = opt("--passphrase-file");

// Throw (not exit) so `finally` cleanup of the drill database always runs.
function fail(message) {
  throw new Error(message);
}
process.on("uncaughtException", (error) => {
  console.error(`\nBACKUP FAILED: ${error.message}`);
  process.exit(1);
});
function step(message) {
  console.log(`\n== ${message}`);
}
function run(cmd, cmdArgs, { input, quiet = false } = {}) {
  try {
    return execFileSync(cmd, cmdArgs, {
      input,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch (cause) {
    const detail = String(cause.stderr ?? cause.message).split("\n").slice(0, 6).join("\n");
    if (quiet) throw new Error(detail, { cause });
    fail(`${cmd} ${cmdArgs[0] ?? ""} failed:\n${detail}`);
  }
}
function gpgBinary() {
  for (const candidate of ["gpg", "C:/Program Files/Git/usr/bin/gpg.exe"]) {
    try {
      execFileSync(candidate, ["--version"], { stdio: "ignore" });
      return candidate;
    } catch {
      // try the next candidate
    }
  }
  fail("gpg not found. Install Git for Windows (includes gpg) or GnuPG.");
}
const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

// ---------- hosted, read-only ----------
const COUNT_SQL = `select jsonb_object_agg(schemaname||'.'||relname, n) v from (
  select schemaname, relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) c from %I.%I', schemaname, relname), false, true, '')))[1]::text::int n
  from pg_stat_user_tables
  where schemaname in ('public','private','supabase_migrations')
     or (schemaname = 'auth' and relname in (${AUTH_TABLES.map((t) => `'${t}'`).join(",")}))) x;`;

function hostedCounts() {
  const file = join(outDir, ".count.sql");
  writeFileSync(file, COUNT_SQL);
  const raw = run("supabase", ["db", "query", "--read-only", `--remote=${REF}`, "--workdir", "backend", "-f", file]);
  rmSync(file);
  const json = JSON.parse(raw.slice(raw.indexOf("{")));
  if (json.target && json.target.project_ref !== REF) fail("Unexpected Supabase target.");
  return json.rows[0].v;
}

function dump(file, extra) {
  run("supabase", ["db", "dump", `--remote=${REF}`, "--workdir", "backend", ...extra, "--file", join(outDir, file)]);
}

// Keep only COPY blocks for the auth tables we need.
function filterAuth(inFile, outFile) {
  const lines = readFileSync(inFile, "utf8").split("\n");
  const keep = [];
  let copying = false;
  let wanted = false;
  for (const line of lines) {
    if (!copying && line.startsWith("COPY ")) {
      copying = true;
      wanted = AUTH_TABLES.some((t) => line.startsWith(`COPY "auth"."${t}" `));
      if (wanted) keep.push(line);
      continue;
    }
    if (copying) {
      if (wanted) keep.push(line);
      if (line === "\\.") copying = false;
      continue;
    }
    if (line.startsWith("SET ") || line.startsWith("SELECT pg_catalog.set_config")) keep.push(line);
  }
  // users must load before identities (FK)
  writeFileSync(outFile, keep.join("\n") + "\n");
}

// ---------- local restore drill ----------
const docker = (dockerArgs, input, quiet) => run("docker", ["exec", "-i", CONTAINER, ...dockerArgs], { input, quiet });
const psql = (db, input) =>
  docker(["psql", "-U", "postgres", "-d", db, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"], input).trim();

function restoreDrill(expected) {
  const running = run("docker", ["ps", "--filter", `name=^${CONTAINER}$`, "--format", "{{.Names}}"]).trim();
  if (running !== CONTAINER) fail(`Local container ${CONTAINER} is not running. Start Docker Desktop and the local Beadle stack.`);
  const db = `beadle_backup_drill_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  docker(["createdb", "-U", "postgres", "-T", "template0", db]);
  try {
    // Native Supabase auth/extensions shell from the local stack, without app triggers.
    const bootstrap = execFileSync("docker", ["exec", CONTAINER, "pg_dump", "-U", "postgres", "-d", "postgres", "-Fc", "--schema-only", "--schema=auth", "--schema=extensions"], { maxBuffer: 256 * 1024 * 1024 });
    const list = execFileSync("docker", ["exec", "-i", CONTAINER, "pg_restore", "--list"], { input: bootstrap, encoding: "utf8" })
      .split("\n")
      .filter((l) => !/TRIGGER auth users /.test(l) && !l.includes("DEFAULT ACL"))
      .join("\n");
    const listPath = `/tmp/${db}.list`;
    docker(["tee", listPath], list);
    execFileSync("docker", ["exec", "-i", CONTAINER, "pg_restore", "-U", "postgres", "-d", db, "--no-owner", "--exit-on-error", "--single-transaction", "--use-list", listPath], { input: bootstrap, stdio: ["pipe", "ignore", "pipe"] });
    docker(["rm", "--", listPath]);
    psql(db, "drop schema if exists public cascade;");

    for (const file of ["schema.sql", "auth-data.sql", "data.sql"]) {
      psql(db, `begin;\n${readFileSync(join(outDir, file), "utf8")}\ncommit;`);
    }

    // Count from the catalog (pg_stat views lag right after a bulk load).
    const direct = JSON.parse(
      psql(
        db,
        `select coalesce(jsonb_object_agg(n.nspname||'.'||c.relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::int), '{}') from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and (n.nspname in ('public','private','supabase_migrations') or (n.nspname='auth' and c.relname in (${AUTH_TABLES.map((t) => `'${t}'`).join(",")})));`,
      ),
    );
    const mismatches = Object.keys(expected).filter((k) => direct[k] !== expected[k]);
    const orphans = Number(
      psql(
        db,
        `do $$ declare r record; n bigint; total bigint := 0; q text; begin
           for r in select con.conrelid::regclass src, con.confrelid::regclass dst,
                      (select string_agg(format('s.%I', a.attname), ',' order by k.i) from unnest(con.conkey) with ordinality k(n,i) join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.n) scols,
                      (select string_agg(format('d.%I', a.attname), ',' order by k.i) from unnest(con.confkey) with ordinality k(n,i) join pg_attribute a on a.attrelid=con.confrelid and a.attnum=k.n) dcols,
                      (select string_agg(format('s.%I is not null', a.attname), ' and ') from unnest(con.conkey) k(n) join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.n) nn_cond
                    from pg_constraint con join pg_namespace ns on ns.oid=con.connamespace
                    where con.contype='f' and ns.nspname in ('public','private') loop
             q := format('select count(*) from %s s where %s and not exists (select 1 from %s d where (%s) = (%s))', r.src, r.nn_cond, r.dst, r.dcols, r.scols);
             execute q into n; total := total + n;
           end loop;
           perform set_config('beadle.orphans', total::text, false);
         end $$; select current_setting('beadle.orphans');`,
      ).split("\n").pop(),
    );
    const fkCount = Number(psql(db, "select count(*) from pg_constraint con join pg_namespace ns on ns.oid=con.connamespace where con.contype='f' and ns.nspname in ('public','private');"));
    return { tables: Object.keys(expected).length, mismatches, orphans, fkCount };
  } finally {
    docker(["dropdb", "-U", "postgres", "--if-exists", db], undefined, true);
  }
}

// ---------- main ----------
if (!passFile || !existsSync(passFile)) fail("Pass --passphrase-file <file> containing the backup passphrase.");
mkdirSync(outDir, { recursive: true });
console.log(`Backup folder: ${outDir}`);
const gpg = gpgBinary();

let before;
if (!flag("--reuse")) {
  step(`Recording source row counts (${PROJECT_NAME}, read-only)`);
  before = hostedCounts();
  step("Exporting schema, data and auth accounts");
  dump("schema.sql", ["--schema", SCHEMAS]);
  dump("data.sql", ["--schema", SCHEMAS, "--data-only", "--use-copy"]);
  dump("auth-full.sql", ["--schema", "auth", "--data-only", "--use-copy"]);
  filterAuth(join(outDir, "auth-full.sql"), join(outDir, "auth-data.sql"));
  rmSync(join(outDir, "auth-full.sql"));
  step("Re-checking source counts");
  const after = hostedCounts();
  const changed = Object.keys(before).filter((k) => before[k] !== after[k] && !k.startsWith("private.demo_feedback_rate"));
  if (changed.length) fail(`Source changed during export (${changed.join(", ")}). Run again in a quiet moment.`);
  writeFileSync(join(outDir, "source-counts.json"), JSON.stringify(before, null, 1));
} else {
  before = JSON.parse(readFileSync(join(outDir, "source-counts.json"), "utf8"));
}
// The volatile rate table may legitimately differ; drop it from the comparison.
delete before["private.demo_feedback_rate"];

step("Restore drill in a throwaway local database");
const drill = restoreDrill(before);
console.log(`Tables compared: ${drill.tables}, mismatches: ${drill.mismatches.length}, foreign keys checked: ${drill.fkCount}, orphan rows: ${drill.orphans}`);
if (drill.mismatches.length || drill.orphans !== 0) fail(`Restore check failed. Mismatched tables: ${drill.mismatches.join(", ") || "none"}; orphans: ${drill.orphans}`);

step("Writing manifest");
const files = ["schema.sql", "data.sql", "auth-data.sql", "source-counts.json"];
const manifest = {
  project: `${PROJECT_NAME} (${REF})`,
  createdAt: new Date().toISOString(),
  restoreDrill: { ...drill, result: "passed" },
  sha256: Object.fromEntries(files.map((f) => [f, sha256(join(outDir, f))])),
  excluded: "auth sessions/refresh tokens, Vault/Edge secrets, provider dashboard settings (see STAGING_BACKUP_RUNBOOK.md)",
};
writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 1));

step("Encrypting (GPG, AES-256)");
const name = `beadles-backup-${stamp}`;
function inDir(fn) {
  const prev = process.cwd();
  process.chdir(outDir);
  try {
    return fn();
  } finally {
    process.chdir(prev);
  }
}
inDir(() => {
  run("tar", ["-cf", `${name}.tar`, ...files, "manifest.json"]);
  run(gpg, ["--batch", "--yes", "--pinentry-mode", "loopback", "--passphrase-file", passFile, "--symmetric", "--cipher-algo", "AES256", "-o", `${name}.tar.gpg`, `${name}.tar`]);
  // Prove the archive decrypts before deleting anything.
  const back = execFileSync(gpg, ["--batch", "--quiet", "--pinentry-mode", "loopback", "--passphrase-file", passFile, "--decrypt", `${name}.tar.gpg`], { maxBuffer: 512 * 1024 * 1024 });
  if (createHash("sha256").update(back).digest("hex") !== sha256(`${name}.tar`)) fail("Decryption check did not match.");
  rmSync(`${name}.tar`);
});
if (!flag("--keep-plaintext")) for (const f of files) rmSync(join(outDir, f));
writeFileSync(join(outDir, `${name}.tar.gpg.sha256`), `${sha256(join(outDir, `${name}.tar.gpg`))}  ${name}.tar.gpg\n`);

console.log(`\nBACKUP OK\nEncrypted archive: ${join(outDir, `${name}.tar.gpg`)}\nUpload it (and the .sha256 file) to Google Drive.`);
