import { fileURLToPath as workspacePath } from "node:url";
import { chdir as workspaceChdir } from "node:process";
workspaceChdir(workspacePath(new URL("../../", import.meta.url)));
// Read-only metadata/privilege verification against the named local database.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const tables = [
  "profiles",
  "pilot_beadles",
  "classes",
  "class_memberships",
  "enrollments",
  "class_invites",
  "join_requests",
  "audit_events",
  "mutation_receipts",
  "class_sessions",
  "attendance_drafts",
  "session_roster",
  "attendance_records",
  "attendance_corrections",
  "class_attendance_contacts",
  "class_schedule_patterns",
  "beadle_contacts",
  "privacy_consents",
  "beadle_applications",
];
function query(sql) {
  return JSON.parse(
    execFileSync(
      "docker",
      [
        "exec",
        "-i",
        "supabase_db_Beadle_WebApp",
        "psql",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-X",
        "-A",
        "-t",
        "-v",
        "ON_ERROR_STOP=1",
      ],
      { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
    ).trim(),
  );
}
const evidence = query(`select jsonb_build_object(
 'tables',(select jsonb_agg(jsonb_build_object('name',c.relname,'rls',c.relrowsecurity,'anonymous_read',has_table_privilege('anon',c.oid,'SELECT'),'client_mutation',has_table_privilege('authenticated',c.oid,'INSERT') or has_table_privilege('authenticated',c.oid,'UPDATE') or has_table_privilege('authenticated',c.oid,'DELETE') or has_table_privilege('authenticated',c.oid,'TRUNCATE'),'authenticated_read',has_table_privilege('authenticated',c.oid,'SELECT')) order by c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'),
 'views',(select coalesce(jsonb_agg(viewname order by viewname),'[]') from pg_views where schemaname='public'),
 'rpc',(select jsonb_agg(jsonb_build_object('name',p.proname,'definer',p.prosecdef,'anonymous',has_function_privilege('anon',p.oid,'EXECUTE'),'authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'),'search_path',p.proconfig) order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'),
 'private_functions',(select jsonb_agg(jsonb_build_object('name',p.proname,'client_execute',has_function_privilege('authenticated',p.oid,'EXECUTE'),'anonymous',has_function_privilege('anon',p.oid,'EXECUTE'),'search_path',p.proconfig) order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'),
 'invite_hash_read',has_column_privilege('authenticated','public.class_invites','token_hash','SELECT'),
 'operator_permissions_read',has_table_privilege('authenticated','private.pilot_beadle_permissions','SELECT'),
 'logs',(select jsonb_object_agg(name,setting) from pg_settings where name in ('log_statement','log_duration','log_min_duration_statement','log_parameter_max_length','log_parameter_max_length_on_error','pgaudit.log','pgaudit.log_parameter')),
 'migrations',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
 'database_bytes',pg_database_size(current_database()))`);
assert.deepEqual(evidence.tables.map((t) => t.name).sort(), tables.sort());
assert.deepEqual(evidence.views, []);
for (const table of evidence.tables) {
  assert.equal(table.rls, true);
  assert.equal(table.anonymous_read, false);
  assert.equal(table.client_mutation, false);
}
assert.equal(evidence.invite_hash_read, false);
assert.equal(evidence.operator_permissions_read, false);
assert.deepEqual(
  evidence.rpc.map((fn) => fn.name),
  [
    "activate_pilot_permission",
    "class_summaries",
    "current_user_is_eligible",
    "m2_command",
    "m3_command",
    "m3_workspace",
    "manager_access_open",
  ],
);
for (const fn of evidence.rpc) {
  assert.equal(fn.definer, false);
  assert.equal(fn.anonymous, false);
  assert.equal(fn.authenticated, true);
  assert.ok(fn.search_path.includes('search_path=""'));
}
const callable = new Set([
  "activate_pilot_permission",
  "class_summaries",
  "current_user_is_eligible",
  "m2_command",
  "m2_is_manager",
  "m2_is_member",
  "m3_command",
  "m3_own_enrollment",
  "m3_visible_session",
  "manager_access_open",
  "manager_access_for_caller",
  "v3_class_manager_contacts",
]);
for (const fn of evidence.private_functions) {
  assert.equal(fn.anonymous, false);
  assert.equal(fn.client_execute, callable.has(fn.name));
  assert.ok(fn.search_path.includes('search_path=""'));
}
evidence.checkedAt = new Date().toISOString();
evidence.result = "PASS";
mkdirSync("docs/planning/evidence", { recursive: true });
writeFileSync(
  "docs/planning/evidence/m4-local-security.json",
  JSON.stringify(evidence, null, 2) + "\n",
);
console.log(
  `PASS ${evidence.tables.length} app tables, ${evidence.views.length} views, ${evidence.rpc.length} public RPCs and ${evidence.private_functions.length} private functions; restricted grants and search paths checked.`,
);
