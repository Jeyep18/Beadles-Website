import { fileURLToPath as workspacePath } from "node:url";
import { chdir as workspaceChdir } from "node:process";
workspaceChdir(workspacePath(new URL("../../", import.meta.url)));
// Local Beadle PostgreSQL/PostgREST only. Synthetic Auth identities + local JWTs
// exercise real API roles/RLS, not Google OAuth or physical-phone acceptance.
import assert from "node:assert/strict";
import process from "node:process";
import { execFileSync, spawn } from "node:child_process";
import { createHmac, randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const DB = "supabase_db_Beadle_WebApp";
const status = JSON.parse(
  execFileSync(
    process.execPath,
    ["node_modules/supabase/dist/supabase.js", "status", "--workdir", "backend", "-o", "json"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ),
);
assert.equal(
  status.API_URL,
  "http://127.0.0.1:55421",
  "Refusing non-Beadle API",
);
assert.match(status.DB_URL, /127\.0\.0\.1:55422\//, "Refusing non-local DB");
const psql = [
  "exec",
  "-i",
  DB,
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
];
function sql(query) {
  try {
    return execFileSync("docker", psql, {
      input: query,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch {
    throw new Error("Local test SQL failed; private diagnostics withheld.");
  }
}
const uid = (n) => `77330000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ids = Array.from({ length: 8 }, (_, i) => `'${uid(i + 1)}'`).join(",");
const classWhere = `class_id in(select id from public.classes where main_beadle_id in(${ids}))`;
function openManagement() {
  sql(`select private.set_launch_state(p_manager_access_open => true, p_app_hold => false, p_note => 'native test');
    select private.set_class_capacity_controls(p_creation_open => true, p_note => 'native test');`);
}
function cleanup() {
  sql(`begin; set constraints all deferred;
    select private.set_launch_state(false, false, true, 'native test finished');
    select private.set_class_capacity_controls(p_creation_open => false, p_note => 'native test finished');
    delete from public.class_consent_attestations where ${classWhere};
    delete from public.privacy_consents where user_id in(${ids});
    drop trigger if exists m3_native_fail on public.attendance_records;
    drop function if exists private.m3_native_fail();
    delete from public.attendance_corrections where ${classWhere};
    delete from public.attendance_records where ${classWhere};
    delete from public.session_roster where ${classWhere};
    delete from public.attendance_drafts where ${classWhere};
    delete from public.class_sessions where ${classWhere};
    delete from public.class_attendance_contacts where ${classWhere};
    delete from public.audit_events where ${classWhere} or actor_id in(${ids});
    delete from public.mutation_receipts where actor_id in(${ids});
    delete from public.join_requests where ${classWhere};
    delete from public.class_invites where ${classWhere};
    delete from public.enrollments where ${classWhere};
    delete from public.class_memberships where ${classWhere};
    delete from public.classes where main_beadle_id in(${ids});
    delete from public.pilot_beadles where user_id in(${ids});
    delete from private.pilot_beadle_permissions where email in ('m3-native-1@adnu.edu.ph','m3-native-2@adnu.edu.ph');
    delete from auth.identities where user_id in(${ids});
    delete from auth.users where id in(${ids}); commit;`);
}
function jwt(user) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const head = encode({ alg: "HS256", typ: "JWT" });
  const body = encode({
    iss: "supabase",
    aud: "authenticated",
    role: "authenticated",
    sub: uid(user),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 600,
  });
  return `${head}.${body}.${createHmac("sha256", status.JWT_SECRET).update(`${head}.${body}`).digest("base64url")}`;
}
async function api(user, path, { method = "GET", body } = {}) {
  const response = await fetch(`${status.API_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: status.ANON_KEY,
      Authorization: `Bearer ${user ? jwt(user) : status.ANON_KEY}`,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  const raw = await response.text();
  return { status: response.status, body: raw ? JSON.parse(raw) : null };
}
const rpc = (
  user,
  action,
  input = {},
  operation = randomUUID(),
  milestone = "m3",
) =>
  api(user, `rpc/${milestone}_command`, {
    method: "POST",
    body: { p_action: action, p_input: { ...input, operation_id: operation } },
  });
const ok = (result) => {
  assert.equal(result.status, 200, "Expected successful local API command");
  return result.body;
};
const denied = (result) => {
  assert.ok(result.status >= 400, "Expected local API denial");
  return result.body;
};
const conflict = (result) =>
  assert.equal(
    denied(result).code,
    "40001",
    "Expected revision/operation conflict",
  );
const workspace = async (user, cid) =>
  ok(
    await api(user, "rpc/m3_workspace", {
      method: "POST",
      body: { p_class: cid },
    }),
  );
const draftInput = (cid, result) => ({
  class_id: cid,
  session_id: result.id,
  revision: result.session.revision,
  draft_revision: result.draft.revision,
  roster_revision: result.draft.roster_revision,
  marks: result.draft.marks,
});
let checks = 0;
async function check(label, fn) {
  await fn();
  console.log(`PASS ${++checks}: ${label}`);
}

async function settleRequests(requests) {
  const outcomes = await Promise.allSettled(requests);
  const failure = outcomes.find((outcome) => outcome.status === "rejected");
  if (failure) throw failure.reason;
  return outcomes.map((outcome) => outcome.value);
}

// Hold the real command lock, then verify N distinct PostgreSQL backends are
// waiting before releasing it. This proves separate connections, not Promise
// scheduling alone. The holder has a timeout and is always released in finally.
async function queued(count, run, attempts = 40, beforeRelease = () => {}) {
  const child = spawn("docker", psql, { stdio: ["pipe", "pipe", "pipe"] });
  const exited = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error("Local barrier failed")),
    );
  });
  // Attach immediately, even if readiness fails before the finally block awaits it.
  void exited.catch(() => {});
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Local barrier readiness timeout")),
      5000,
    );
    child.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("M3_LOCK_READY")) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Local barrier exited before readiness"));
    });
  });
  child.stdin.write(
    "begin; set local idle_in_transaction_session_timeout='12s'; select pg_advisory_xact_lock(7726002);\n\\echo M3_LOCK_READY\n",
  );
  let pending, failure;
  try {
    await ready;
    // Settle every request even on a barrier failure, before fixture cleanup.
    pending = Promise.resolve(run()).then(
      (value) => ({ value }),
      (error) => ({ error }),
    );
    let waiters = 0;
    for (let i = 0; i < attempts; i++) {
      waiters = Number(
        sql(
          "select count(distinct pid) from pg_locks where locktype='advisory' and objid=7726002 and not granted",
        ),
      );
      if (waiters >= count) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(
      waiters >= count,
      `Expected ${count} separate queued DB connections`,
    );
    await beforeRelease();
  } catch (error) {
    failure = error;
  } finally {
    child.stdin.end("commit;\n");
    try {
      await exited;
    } catch (error) {
      failure ??= error;
    }
  }
  const settled = await pending;
  if (failure) throw failure;
  if (settled?.error) throw settled.error;
  return settled?.value;
}
assert.equal(
  sql("select count(*) from public.classes"),
  "0",
  "Requires an empty isolated Beadle class database; never resets existing data",
);
assert.equal(
  sql("select count(*) from auth.users"),
  "0",
  "Requires no pre-existing local identities",
);
assert.equal(
  sql(
    "select count(*) from private.pilot_beadle_permissions where email in ('m3-native-1@adnu.edu.ph','m3-native-2@adnu.edu.ph')",
  ),
  "0",
  "Refusing pre-existing fixture permissions",
);
assert.equal(
  sql(
    "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='m3_native_fail'",
  ),
  "0",
  "Refusing a pre-existing fault helper",
);
assert.equal(
  sql(
    "select count(*) from supabase_migrations.schema_migrations where version='20261115035030'",
  ),
  "1",
  "Apply the pending local M3 migration first",
);
let started = false;
try {
  started = true;
  openManagement();
  const notice = sql("select public.active_privacy_notice_version()");
  const attested = { consent_attested: true, notice_version: notice };
  const year = new Date().getUTCFullYear();
  const term = { term_start_month: `${year}-08`, term_end_month: `${year}-12` };
  for (let n = 1; n <= 8; n++) {
    const email = `m3-native-${n}@${n === 7 ? "other.invalid" : "adnu.edu.ph"}`;
    sql(`insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values('${uid(n)}','authenticated','authenticated','${email}',now(),'{"provider":"google"}','{}');
      insert into auth.identities(id,provider_id,user_id,provider,identity_data) values(gen_random_uuid(),'m3-native-${n}','${uid(n)}','${n === 8 ? "email" : "google"}','{"sub":"m3-native-${n}","email":"${email}","email_verified":true}');`);
  }
  sql(
    "insert into private.pilot_beadle_permissions(email) values('m3-native-1@adnu.edu.ph'),('m3-native-2@adnu.edu.ph')",
  );
  for (const n of [1, 2])
    assert.equal(
      ok(
        await api(n, "rpc/activate_pilot_permission", {
          method: "POST",
          body: {},
        }),
      ),
      true,
    );
  const createClass = (n) =>
    rpc(
      n,
      "create_class",
      {
        title: `Synthetic native M3 ${n}`,
        code: `SYN${n}`,
        section: String(n),
        term: "Synthetic term",
        ...term,
        ...attested,
      },
      randomUUID(),
      "m2",
    );
  const cid = ok(await createClass(1)).id,
    other = ok(await createClass(2)).id;
  const fixture = JSON.parse(
    readFileSync("docs/planning/fixtures/synthetic-pilot-a.json", "utf8"),
  );
  const names = fixture.roster.map(
    (row) => `${row.surname}, ${row.given_name}`,
  );
  ok(await rpc(1, "add_roster", { class_id: cid, names, ...attested }, randomUUID(), "m2"));
  ok(
    await rpc(
      2,
      "add_roster",
      { class_id: other, names: ["Other, Synthetic", "Other, Unregistered"], ...attested },
      randomUUID(),
      "m2",
    ),
  );
  const roster = ok(
    await api(
      1,
      `enrollments?select=id,roster_name,linked_user_id&class_id=eq.${cid}`,
    ),
  );
  const eid = (i) => roster.find((row) => row.roster_name === names[i]).id;
  const otherRoster = ok(
    await api(2, `enrollments?select=id&class_id=eq.${other}`),
  );
  const token = randomBytes(32).toString("hex"),
    otherToken = randomBytes(32).toString("hex");
  for (const [user, classId, value] of [
    [1, cid, token],
    [2, other, otherToken],
  ])
    ok(
      await rpc(
        user,
        "create_invite",
        { class_id: classId, token: value, expires_hours: 1 },
        randomUUID(),
        "m2",
      ),
    );
  for (const n of [3, 4, 5, 6])
    ok(await rpc(n, "accept_privacy", { notice_version: notice }, randomUUID(), "m2"));
  async function link(student, manager, classToken, enrollment) {
    const req = ok(
      await rpc(
        student,
        "request_join",
        { token: classToken, roster_name: "Synthetic reviewed claim" },
        randomUUID(),
        "m2",
      ),
    );
    ok(
      await rpc(
        manager,
        "review_join",
        {
          request_id: req.id,
          enrollment_id: enrollment,
          decision: "approved",
          revision: 1,
        },
        randomUUID(),
        "m2",
      ),
    );
  }
  await check(
    "M2-approved linking preserves per-class roles for M3 histories",
    async () => {
      await link(3, 1, token, eid(0));
      await link(4, 1, token, eid(1));
      await link(3, 2, otherToken, otherRoster[0].id);
      assert.equal((await workspace(3, cid)).enrollments.length, 1);
      assert.equal((await workspace(3, other)).enrollments.length, 1);
    },
  );
  const sessionFields = {
    class_id: cid,
    local_date: "2026-11-05",
    scheduled_time: "00:05",
    duration_minutes: 90,
  };
  let meeting;
  await check(
    "same-operation concurrent creation on separate connections creates one private default-P draft",
    async () => {
      const operation = randomUUID();
      const results = await queued(2, () =>
        settleRequests([
          rpc(1, "create_session", sessionFields, operation),
          rpc(1, "create_session", sessionFields, operation),
        ]),
      );
      meeting = ok(results[0]);
      assert.deepEqual(ok(results[1]), meeting);
      assert.equal(
        new Date(meeting.session.scheduled_start).toISOString(),
        "2026-11-04T16:05:00.000Z",
      );
      assert.equal(Object.keys(meeting.draft.marks).length, 24);
      assert.ok(
        Object.values(meeting.draft.marks).every((mark) => mark === "P"),
      );
      const own = await workspace(3, cid);
      assert.equal(own.sessions.length, 0);
      assert.equal(own.drafts.length, 0);
      assert.equal(own.records.length, 0);
      denied(await rpc(1, "create_session", sessionFields));
    },
  );
  await check(
    "anonymous, students, wrong class/domain/provider and forged actor cannot manage attendance",
    async () => {
      const input = draftInput(cid, meeting);
      for (const user of [null, 2, 3, 6, 7, 8])
        denied(await rpc(user, "save_draft", input));
      denied(await rpc(1, "save_draft", { ...input, actor_id: uid(3) }));
      denied(
        await api(null, "rpc/m3_workspace", {
          method: "POST",
          body: { p_class: cid },
        }),
      );
      for (const user of [2, 6, 7, 8]) {
        const data = await workspace(user, cid);
        assert.equal(data.sessions.length, 0);
        assert.equal(data.records.length, 0);
        assert.equal(data.drafts.length, 0);
      }
    },
  );
  await check(
    "direct API mutation, audit tampering and internal RPC exposure are denied",
    async () => {
      for (const [table, field, value] of [
        ["class_sessions", "state", "published"],
        ["attendance_drafts", "marks", {}],
        ["session_roster", "roster_name", "Synthetic tamper"],
        ["attendance_records", "mark", "A"],
        ["attendance_corrections", "reason", "Synthetic tamper"],
        ["class_attendance_contacts", "contact", "Synthetic tamper"],
        ["audit_events", "operation", "tamper"],
        ["mutation_receipts", "operation", "tamper"],
      ]) {
        // PATCH {} is a PostgREST no-op and may return 200 without attempting SQL.
        for (const method of ["POST", "PATCH", "DELETE"]) {
          const result = await api(1, table, {
            method,
            ...(method === "DELETE" ? {} : { body: { [field]: value } }),
          });
          assert.ok(
            result.status >= 400,
            `Direct ${method} ${table} must be denied`,
          );
        }
        assert.equal(
          sql(
            `select has_table_privilege('authenticated','public.${table}','INSERT') or has_table_privilege('authenticated','public.${table}','UPDATE') or has_table_privilege('authenticated','public.${table}','DELETE')`,
          ),
          "f",
        );
      }
      denied(
        await api(1, "rpc/m3_roster", {
          method: "POST",
          body: { cid, day: "2026-11-05" },
        }),
      );
      denied(await api(1, "mutation_receipts?select=*"));
    },
  );
  await check(
    "confirmed save survives a new API read and two-tab save race rejects the stale writer",
    async () => {
      const base = draftInput(cid, meeting),
        one = { ...base, marks: { ...base.marks, [eid(1)]: "A" } },
        two = { ...base, marks: { ...base.marks, [eid(1)]: "L" } };
      const results = await queued(2, () =>
        settleRequests([rpc(1, "save_draft", one), rpc(1, "save_draft", two)]),
      );
      assert.equal(results.filter((r) => r.status === 200).length, 1);
      conflict(results.find((r) => r.status !== 200));
      meeting = ok(results.find((r) => r.status === 200));
      const fresh = (await workspace(1, cid)).drafts.find(
        (d) => d.session_id === meeting.id,
      );
      assert.equal(fresh.revision, 2);
      assert.deepEqual(fresh.marks, meeting.draft.marks);
    },
  );
  await check(
    "a discarded save response retries by operation ID without another revision or audit event",
    async () => {
      const input = {
          ...draftInput(cid, meeting),
          marks: { ...meeting.draft.marks, [eid(16)]: "A" },
        },
        operation = randomUUID();
      const accepted = ok(await rpc(1, "save_draft", input, operation));
      // Discarding the response at the caller represents an unknown transport result.
      assert.deepEqual(
        ok(await rpc(1, "save_draft", input, operation)),
        accepted,
      );
      meeting = accepted;
      assert.equal(
        sql(
          `select count(*) from public.mutation_receipts where operation_id='${operation}'`,
        ),
        "1",
      );
      conflict(
        await rpc(
          1,
          "save_draft",
          { ...input, marks: { ...input.marks, [eid(16)]: "L" } },
          operation,
        ),
      );
    },
  );
  await check(
    "roster changes race safely with publication; explicit reconciliation keeps eligible unregistered members",
    async () => {
      const stale = draftInput(cid, meeting);
      // Both serialize on the shared M2/M3 command lock; exercise an actual wait
      // for publication while a separate transaction changes roster eligibility.
      const newNames = ["Added, Synthetic"];
      ok(
        await rpc(
          1,
          "add_roster",
          { class_id: cid, names: newNames, ...attested },
          randomUUID(),
          "m2",
        ),
      );
      conflict(await rpc(1, "publish", { ...stale, roster_checked: true }));
      meeting = ok(
        await rpc(1, "reconcile_draft", {
          class_id: cid,
          session_id: meeting.id,
          revision: 1,
          draft_revision: meeting.draft.revision,
        }),
      );
      assert.equal(meeting.draft.roster.length, 25);
      const rr = (await workspace(1, cid)).rosterRevision;
      ok(
        await rpc(1, "set_eligibility", {
          class_id: cid,
          enrollment_id: eid(23),
          roster_revision: rr,
          eligible_from: "2026-11-06",
          eligible_until: null,
          reason: "Synthetic enrollment starts later",
        }),
      );
      conflict(
        await rpc(1, "publish", {
          ...draftInput(cid, meeting),
          roster_checked: true,
        }),
      );
      meeting = ok(
        await rpc(1, "reconcile_draft", {
          class_id: cid,
          session_id: meeting.id,
          revision: 1,
          draft_revision: meeting.draft.revision,
        }),
      );
      assert.equal(meeting.draft.roster.length, 24);
      assert.equal(meeting.draft.marks[eid(23)], undefined);
    },
  );
  await check(
    "incomplete/cross-class sets and unchecked review cannot publish",
    async () => {
      const base = draftInput(cid, meeting),
        missing = { ...base.marks };
      delete missing[eid(0)];
      denied(
        await rpc(1, "publish", {
          ...base,
          marks: missing,
          roster_checked: true,
        }),
      );
      denied(
        await rpc(1, "publish", {
          ...base,
          marks: { ...base.marks, [otherRoster[0].id]: "P" },
          roster_checked: true,
        }),
      );
      denied(await rpc(1, "publish", { ...base, roster_checked: false }));
      assert.equal((await workspace(1, cid)).records.length, 0);
    },
  );
  await check(
    "injected mid-publication failure rolls back snapshot, records, revision, retirement, audit and receipt",
    async () => {
      sql(`create function private.m3_native_fail() returns trigger language plpgsql set search_path='' as $$begin if new.class_id='${cid}'::uuid then raise exception 'synthetic rollback'; end if; return new; end;$$;
      revoke all on function private.m3_native_fail() from public,anon,authenticated;
      create trigger m3_native_fail before insert on public.attendance_records for each row execute function private.m3_native_fail();`);
      const audit = sql(
          `select count(*) from public.audit_events where class_id='${cid}'`,
        ),
        operation = randomUUID();
      denied(
        await rpc(
          1,
          "publish",
          { ...draftInput(cid, meeting), roster_checked: true },
          operation,
        ),
      );
      const fresh = await workspace(1, cid);
      assert.equal(fresh.records.length, 0);
      assert.equal(fresh.snapshots.length, 0);
      assert.equal(fresh.sessions.find((s) => s.id === meeting.id).revision, 1);
      assert.equal(fresh.drafts[0].retired_at, null);
      assert.equal(
        sql(`select count(*) from public.audit_events where class_id='${cid}'`),
        audit,
      );
      assert.equal(
        sql(
          `select count(*) from public.mutation_receipts where operation_id='${operation}'`,
        ),
        "0",
      );
      sql(
        "drop trigger m3_native_fail on public.attendance_records; drop function private.m3_native_fail()",
      );
    },
  );
  await check(
    "separate-connection identical publication retries create one complete set and retire the draft",
    async () => {
      const input = { ...draftInput(cid, meeting), roster_checked: true },
        operation = randomUUID();
      const results = await queued(2, () =>
        settleRequests([
          rpc(1, "publish", input, operation),
          rpc(1, "publish", input, operation),
        ]),
      );
      meeting = ok(results[0]);
      assert.deepEqual(ok(results[1]), meeting);
      assert.deepEqual(ok(await rpc(1, "publish", input, operation)), meeting);
      const fresh = await workspace(1, cid);
      assert.equal(fresh.records.length, 24);
      assert.equal(fresh.snapshots.length, 24);
      assert.equal(meeting.session.state, "published");
      assert.ok(meeting.draft.retired_at);
      assert.equal(
        sql(
          `select count(*) from public.audit_events where entity_id='${meeting.id}' and operation='m3_publish'`,
        ),
        "1",
      );
      assert.equal(
        sql(
          `select count(*) from public.mutation_receipts where operation_id='${operation}'`,
        ),
        "1",
      );
      conflict(await rpc(1, "save_draft", draftInput(cid, meeting)));
    },
  );
  await check(
    "student direct tables and invoker RPC return own published rows only, including class switching",
    async () => {
      for (const [user, enrollment] of [
        [3, eid(0)],
        [4, eid(1)],
      ]) {
        const fresh = await workspace(user, cid);
        assert.equal(fresh.drafts.length, 0);
        assert.equal(fresh.records.length, 1);
        assert.equal(fresh.snapshots.length, 1);
        assert.equal(fresh.records[0].enrollment_id, enrollment);
        assert.equal(
          ok(
            await api(
              user,
              `attendance_records?select=*&enrollment_id=neq.${enrollment}`,
            ),
          ).length,
          0,
        );
      }
      const otherMeeting = ok(
        await rpc(2, "create_session", {
          ...sessionFields,
          class_id: other,
          scheduled_time: "10:00",
        }),
      );
      ok(
        await rpc(2, "publish", {
          ...draftInput(other, otherMeeting),
          roster_checked: true,
        }),
      );
      const switched = await workspace(3, other);
      assert.equal(switched.records.length, 1);
      assert.equal(switched.records[0].class_id, other);
      assert.equal((await workspace(6, cid)).records.length, 0);
      assert.equal(ok(await api(3, "attendance_records?select=*")).length, 2);
    },
  );
  await check(
    "concurrent published corrections preserve before/after actor time reason and reject one stale revision",
    async () => {
      const base = {
        class_id: cid,
        session_id: meeting.id,
        revision: 2,
        enrollment_id: eid(16),
        reason: "Synthetic observed late arrival at minute 18",
      };
      const results = await queued(2, () =>
        settleRequests([
          rpc(1, "correct", { ...base, mark: "L" }),
          rpc(1, "correct", { ...base, mark: "P" }),
        ]),
      );
      assert.equal(results.filter((r) => r.status === 200).length, 1);
      conflict(results.find((r) => r.status !== 200));
      meeting = ok(results.find((r) => r.status === 200));
      const row = (await workspace(1, cid)).corrections[0];
      assert.equal(row.before_mark, "A");
      assert.ok(["P", "L"].includes(row.after_mark));
      assert.equal(row.actor_id, uid(1));
      assert.equal(row.reason, base.reason);
      assert.ok(row.changed_at);
      assert.equal(row.revision, 3);
      assert.equal((await workspace(3, cid)).corrections.length, 0);
      denied(await rpc(3, "correct", { ...base, revision: 3, mark: "A" }));
    },
  );
  await check(
    "late registration reveals existing own history and correction without retroactive absence creation",
    async () => {
      await link(5, 1, token, eid(16));
      const own = await workspace(5, cid);
      assert.equal(own.records.length, 1);
      assert.equal(own.corrections.length, 1);
      assert.equal(own.drafts.length, 0);
      assert.equal(own.records[0].mark, own.corrections[0].after_mark);
      assert.equal((await workspace(1, cid)).records.length, 24);
    },
  );
  await check(
    "missing rows stay missing while own snapshot remains, and cancellation excludes historical marks",
    async () => {
      sql(
        `delete from public.attendance_records where session_id='${meeting.id}' and enrollment_id='${eid(0)}'`,
      );
      const unknown = await workspace(3, cid);
      assert.equal(unknown.records.length, 0);
      assert.equal(unknown.snapshots.length, 1);
      const cancelled = ok(
        await rpc(1, "cancel", {
          class_id: cid,
          session_id: meeting.id,
          revision: 3,
          reason: "Synthetic cancellation",
        }),
      );
      assert.equal(cancelled.session.state, "cancelled");
      const own = await workspace(5, cid);
      assert.equal(own.records.length, 0);
      assert.equal(own.sessions[0].state, "cancelled");
      assert.equal(
        sql(
          `select count(*) from public.attendance_records where session_id='${meeting.id}'`,
        ),
        "23",
      );
    },
  );
  await check(
    "date boundaries, same-day distinct times, future sessions and approved contact permissions",
    async () => {
      const future = ok(
        await rpc(1, "create_session", {
          ...sessionFields,
          local_date: "2099-01-01",
          scheduled_time: "09:00",
        }),
      );
      denied(
        await rpc(1, "publish", {
          ...draftInput(cid, future),
          roster_checked: true,
        }),
      );
      ok(
        await rpc(1, "create_session", {
          ...sessionFields,
          local_date: "2099-01-01",
          scheduled_time: "10:00",
        }),
      );
      denied(
        await rpc(1, "create_session", {
          ...sessionFields,
          scheduled_time: "24:00",
        }),
      );
      denied(
        await rpc(1, "set_contact", {
          class_id: cid,
          revision: 0,
          contact: "Synthetic existing channel",
          approved: false,
        }),
      );
      ok(
        await rpc(1, "set_contact", {
          class_id: cid,
          revision: 0,
          contact: "Synthetic existing channel",
          approved: true,
        }),
      );
      assert.equal(
        (await workspace(3, cid)).contact.contact,
        "Synthetic existing channel",
      );
      assert.equal((await workspace(6, cid)).contact, null);
      assert.equal(
        (await workspace(3, cid)).sessions.some((s) => s.id === future.id),
        false,
      );
    },
  );
  await check(
    "save versus publish race on separate connections accepts exactly one current draft",
    async () => {
      const current = ok(
        await rpc(1, "create_session", {
          ...sessionFields,
          scheduled_time: "11:00",
        }),
      );
      const input = draftInput(cid, current);
      const results = await queued(2, () =>
        settleRequests([
          rpc(1, "save_draft", {
            ...input,
            marks: { ...input.marks, [eid(1)]: "A" },
          }),
          rpc(1, "publish", { ...input, roster_checked: true }),
        ]),
      );
      assert.equal(results.filter((r) => r.status === 200).length, 1);
      conflict(results.find((r) => r.status !== 200));
      const accepted = ok(results.find((r) => r.status === 200));
      const records = (await workspace(1, cid)).records.filter(
        (row) => row.session_id === current.id,
      );
      assert.equal(
        records.length,
        accepted.session.state === "published" ? 24 : 0,
      );
    },
  );
  await check(
    "roster change versus publication serializes without a mixed eligible snapshot",
    async () => {
      const current = ok(
        await rpc(1, "create_session", {
          ...sessionFields,
          scheduled_time: "12:00",
        }),
      );
      const rr = current.draft.roster_revision;
      const results = await queued(2, () =>
        settleRequests([
          rpc(1, "set_eligibility", {
            class_id: cid,
            enrollment_id: eid(22),
            roster_revision: rr,
            eligible_from: "2026-11-06",
            eligible_until: null,
            reason: "Synthetic roster race",
          }),
          rpc(1, "publish", {
            ...draftInput(cid, current),
            roster_checked: true,
          }),
        ]),
      );
      ok(results[0]);
      if (results[1].status === 200) {
        assert.equal(
          (await workspace(1, cid)).records.filter(
            (r) => r.session_id === current.id,
          ).length,
          24,
        );
        assert.equal(
          (await workspace(1, cid)).snapshots.filter(
            (r) => r.session_id === current.id,
          ).length,
          24,
        );
      } else {
        conflict(results[1]);
        assert.equal(
          (await workspace(1, cid)).records.filter(
            (r) => r.session_id === current.id,
          ).length,
          0,
        );
      }
    },
  );
  await check(
    "cancellation versus correction accepts one revision and preserves its audit trail",
    async () => {
      let current = ok(
        await rpc(1, "create_session", {
          ...sessionFields,
          scheduled_time: "13:00",
        }),
      );
      current = ok(
        await rpc(1, "publish", {
          ...draftInput(cid, current),
          roster_checked: true,
        }),
      );
      const base = {
        class_id: cid,
        session_id: current.id,
        revision: 2,
        reason: "Synthetic concurrent review",
      };
      const results = await queued(2, () =>
        settleRequests([
          rpc(1, "cancel", base),
          rpc(1, "correct", { ...base, enrollment_id: eid(1), mark: "L" }),
        ]),
      );
      assert.equal(results.filter((r) => r.status === 200).length, 1);
      conflict(results.find((r) => r.status !== 200));
      const accepted = ok(results.find((r) => r.status === 200));
      assert.equal(accepted.session.revision, 3);
    },
  );
  await check(
    "barrier failure drains in-flight API requests before returning to cleanup",
    async () => {
      const fields = { ...sessionFields, scheduled_time: "14:00" },
        operation = randomUUID();
      await assert.rejects(
        queued(
          3,
          () =>
            settleRequests([
              rpc(1, "create_session", fields, operation),
              rpc(1, "create_session", fields, operation),
            ]),
          2,
        ),
        /Expected 3 separate queued DB connections/,
      );
      assert.equal(
        sql(
          `select count(*) from public.mutation_receipts where operation_id='${operation}'`,
        ),
        "1",
      );
      assert.equal(
        sql(
          "select count(*) from pg_locks where locktype='advisory' and objid=7726002 and not granted",
        ),
        "0",
      );
    },
  );
  await check(
    "M2 rechecks caller eligibility after waiting for the command lock",
    async () => {
      const results = await queued(
        1,
        () =>
          settleRequests([
            rpc(
              6,
              "request_join",
              { token, roster_name: "Synthetic queued claim" },
              randomUUID(),
              "m2",
            ),
          ]),
        40,
        () =>
          sql(
            `update auth.users set banned_until='infinity' where id='${uid(6)}'`,
          ),
      );
      denied(results[0]);
      assert.equal(
        sql(
          `select count(*) from public.join_requests where user_id='${uid(6)}'`,
        ),
        "0",
      );
      sql(`update auth.users set banned_until=null where id='${uid(6)}'`);
    },
  );
  await check(
    "M4 quotas bound new writes while exact operation retries remain available",
    async () => {
      const input = {
        class_id: cid,
        revision: 1,
        contact: "Synthetic quota receipt",
        approved: true,
      };
      const operation = randomUUID();
      const accepted = ok(await rpc(1, "set_contact", input, operation));
      denied(
        await rpc(
          1,
          "add_roster",
          {
            class_id: cid,
            names: Array.from({ length: 101 }, () => "Synthetic excessive row"),
            ...attested,
          },
          randomUUID(),
          "m2",
        ),
      );
      denied(
        await rpc(1, "create_session", {
          ...sessionFields,
          extra: "x".repeat(30001),
        }),
      );
      // Native session-creation cap, independent of the manager's browser.
      sql(`insert into public.class_sessions(class_id,local_date,scheduled_time,scheduled_start,duration_minutes,created_by)
        select '${cid}',date '2020-01-01'+i,time '09:00',((date '2020-01-01'+i)+time '09:00') at time zone 'Asia/Manila',90,'${uid(1)}'
        from generate_series(1,500) i`);
      assert.match(
        denied(
          await rpc(1, "create_session", {
            ...sessionFields,
            scheduled_time: "15:00",
          }),
        ).message,
        /Meeting limit reached/,
      );
      sql(
        `delete from public.class_sessions where class_id='${cid}' and local_date between date '2020-01-02' and date '2020-01-01'+500`,
      );
      // Reserve synthetic recent receipts to hit the actor budget without 120 HTTP writes.
      sql(`insert into public.mutation_receipts(actor_id,operation_id,operation,input_hash,result)
        select '${uid(1)}',gen_random_uuid(),'m4_quota_seed','synthetic','{}' from generate_series(1,120)`);
      const limited = denied(
        await rpc(1, "set_contact", {
          ...input,
          revision: 2,
          contact: "Must not save",
        }),
      );
      assert.equal(limited.code, "P0001");
      assert.match(limited.message, /temporarily not accepting changes/);
      assert.deepEqual(
        ok(await rpc(1, "set_contact", input, operation)),
        accepted,
      );
      sql(
        "delete from public.mutation_receipts where operation='m4_quota_seed'",
      );
      // A class retains at most 100 historical invitations; no automatic deletion.
      sql(`insert into public.class_invites(class_id,token_hash,expires_at,created_by)
        select '${cid}',encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'),now()+interval '1 hour','${uid(1)}'
        from generate_series(1,99)`);
      const inviteLimit = denied(
        await rpc(
          1,
          "create_invite",
          {
            class_id: cid,
            token: randomBytes(32).toString("hex"),
            expires_hours: 1,
          },
          randomUUID(),
          "m2",
        ),
      );
      assert.equal(inviteLimit.code, "P0001");
      assert.match(inviteLimit.message, /invitation limit/);
      sql(`insert into public.mutation_receipts(actor_id,operation_id,operation,input_hash,result,created_at)
        select '${uid(1)}',gen_random_uuid(),'m4_quota_seed','synthetic','{}',now()-interval '23 hours' from generate_series(1,5000)`);
      const dailyLimit = denied(await rpc(1, "set_contact", { ...input, revision: 2 }));
      assert.equal(dailyLimit.code, "P0001");
      assert.match(dailyLimit.message, /temporarily not accepting changes/);
      ok(await rpc(2, "set_contact", { ...input, class_id: other, revision: 0 }));
      sql(
        "delete from public.mutation_receipts where operation='m4_quota_seed'",
      );
      // Restore expected contact revision for the remaining disabled-manager check.
      sql(`delete from public.class_attendance_contacts where class_id='${cid}';
        insert into public.class_attendance_contacts(class_id,contact,approved_by,revision) values('${cid}','Synthetic channel','${uid(1)}',1)`);
    },
  );
  await check(
    "receipt and audit storage above 256 MiB pauses writes",
    async () => {
      // TRUNCATE gives the table a new file, so ROLLBACK also returns the disk space.
      sql(`begin;
        select private.m4_check_write_budget('${uid(2)}');
        truncate public.mutation_receipts;
        alter table public.mutation_receipts alter column result set storage external;
        insert into public.mutation_receipts(actor_id,operation_id,operation,input_hash,result,created_at)
          select '${uid(1)}',gen_random_uuid(),'m4_quota_seed','synthetic',jsonb_build_object('synthetic',repeat('x',53687091)),now()-interval '2 days'
          from generate_series(1,6);
        do $$ begin
          perform private.m4_check_write_budget('${uid(2)}');
          raise exception 'storage limit did not apply';
        exception when sqlstate 'P0001' then
          if sqlerrm not like '%temporarily not accepting changes%' then raise; end if;
        end $$;
        rollback;`);
      sql(`select private.m4_check_write_budget('${uid(2)}')`);
    },
  );
  await check(
    "malformed input is redacted and disabled management cannot read drafts or replay receipts",
    async () => {
      const marker = "SYNTHETIC_PRIVATE_DIAGNOSTIC";
      const error = denied(
        await rpc(1, "create_session", {
          ...sessionFields,
          duration_minutes: marker,
        }),
      );
      assert.equal(JSON.stringify(error).includes(marker), false);
      assert.equal(error.details, null);
      assert.equal(error.hint, null);
      const operation = randomUUID();
      ok(
        await rpc(
          1,
          "set_contact",
          {
            class_id: cid,
            revision: 1,
            contact: "Synthetic channel revision 2",
            approved: true,
          },
          operation,
        ),
      );
      sql(
        `update public.pilot_beadles set enabled=false where user_id='${uid(1)}'`,
      );
      denied(
        await rpc(
          1,
          "set_contact",
          {
            class_id: cid,
            revision: 1,
            contact: "Synthetic channel revision 2",
            approved: true,
          },
          operation,
        ),
      );
      assert.equal((await workspace(1, cid)).drafts.length, 0);
    },
  );
  console.log(
    `Native M3 PostgreSQL/PostgREST: ${checks} scenarios passed. No hosted service contacted.`,
  );
} finally {
  if (started) cleanup();
  assert.equal(sql("select count(*) from public.classes"), "0");
  assert.equal(sql("select count(*) from auth.users"), "0");
  console.log(
    "Synthetic M3 native fixtures and fault trigger removed; original empty local data state restored.",
  );
}
