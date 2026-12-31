import { fileURLToPath as workspacePath } from "node:url";
import { chdir as workspaceChdir } from "node:process";
workspaceChdir(workspacePath(new URL("../../", import.meta.url)));
// Native Supabase/PostgREST integration, exclusively this project's local stack.
// Synthetic Auth rows and locally signed test JWTs exercise the real API/RLS.
// This never signs a production token and does not prove Google OAuth behavior.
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
  "Refusing non-Beadle or non-local API",
);
assert.match(
  status.DB_URL,
  /127\.0\.0\.1:55422\//,
  "Refusing non-local database",
);
function sql(query) {
  try {
    return execFileSync(
      "docker",
      [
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
      ],
      { input: query, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
    ).trim();
  } catch {
    throw new Error(
      "Local test SQL failed (diagnostics withheld to protect command inputs).",
    );
  }
}
const uid = (n) => `77110000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const additionalManagers = Array.from({ length: 20 }, (_, i) => i + 11);
const managerAccounts = [1, 2, 3, 4, ...additionalManagers];
const fixtureAccounts = [5, 6, 7, 8, 9, 10, ...managerAccounts];
const ids = fixtureAccounts.map((n) => `'${uid(n)}'`).join(",");
const permissionEmails = [...managerAccounts, 5]
  .map((n) => `'m2-native-${n}@adnu.edu.ph'`)
  .join(",");
const fixtureWhere = `class_id in (select id from public.classes where main_beadle_id in (${ids}))`;
function openManagement() {
  sql(`select private.set_launch_state(p_manager_access_open => true, p_app_hold => false, p_note => 'native test');
    select private.set_class_capacity_controls(p_creation_open => true, p_active_class_ceiling => 23, p_note => 'native test');`);
}
function cleanup() {
  sql(`begin; set constraints all deferred;
    select private.set_launch_state(false, false, true, 'native test finished');
    select private.set_class_capacity_controls(false, false, false, 60, 'native test finished');
    delete from public.class_consent_attestations where ${fixtureWhere};
    delete from public.privacy_consents where user_id in (${ids});
    delete from public.audit_events where ${fixtureWhere} or actor_id in (${ids});
    delete from public.mutation_receipts where actor_id in (${ids});
    delete from public.join_requests where ${fixtureWhere};
    delete from public.class_invites where ${fixtureWhere};
    delete from public.enrollments where ${fixtureWhere};
    delete from public.class_memberships where ${fixtureWhere};
    delete from public.classes where main_beadle_id in (${ids});
    delete from public.pilot_beadles where user_id in (${ids});
    delete from private.pilot_beadle_permissions where email in (${permissionEmails});
    delete from auth.identities where user_id in (${ids});
    delete from auth.users where id in (${ids}); commit;`);
}
const jwt = (user) => {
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
};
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
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
const rpc = (user, action, input = {}, operation = randomUUID()) =>
  api(user, "rpc/m2_command", {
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
let checks = 0;
async function check(label, fn) {
  await fn();
  checks++;
  console.log(`PASS ${checks}: ${label}`);
}
assert.equal(
  sql("select count(*) from public.classes"),
  "0",
  "Native harness requires an empty isolated Beadle class database",
);
assert.equal(
  sql(`select count(*) from auth.users where id in (${ids})`),
  "0",
  "Synthetic IDs already exist; review before cleanup",
);
let started = false;
assert.equal(
  sql(
    `select count(*) from private.pilot_beadle_permissions where email in (${permissionEmails})`,
  ),
  "0",
  "Refusing existing fixture permissions",
);
try {
  started = true;
  openManagement();
  const notice = sql("select public.active_privacy_notice_version()");
  const attested = { consent_attested: true, notice_version: notice };
  const year = new Date().getUTCFullYear();
  const term = { term_start_month: `${year}-08`, term_end_month: `${year}-12` };
  for (const n of fixtureAccounts) {
    const email = `m2-native-${n}@${n === 9 ? "other.invalid" : "adnu.edu.ph"}`;
    sql(`insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
      values('${uid(n)}','authenticated','authenticated','${email}',now(),'{"provider":"google"}','{}');
      insert into auth.identities(id,provider_id,user_id,provider,identity_data)
      values(gen_random_uuid(),'m2-native-${n}','${uid(n)}','${n === 10 ? "email" : "google"}',
      '{"sub":"m2-native-${n}","email":"${email}","email_verified":true}');`);
  }
  sql(
    `insert into private.pilot_beadle_permissions(email) values ${managerAccounts.map((n) => `('m2-native-${n}@adnu.edu.ph')`).join(",")}`,
  );
  await check(
    "only approved verified accounts activate management; anonymous/wrong-provider/domain denied",
    async () => {
      for (const n of managerAccounts)
        assert.equal(
          ok(
            await api(n, "rpc/activate_pilot_permission", {
              method: "POST",
              body: {},
            }),
          ),
          true,
        );
      assert.equal(
        ok(
          await api(5, "rpc/activate_pilot_permission", {
            method: "POST",
            body: {},
          }),
        ),
        false,
      );
      for (const n of [null, 9, 10])
        denied(
          await api(n, "rpc/activate_pilot_permission", {
            method: "POST",
            body: {},
          }),
        );
      denied(
        await api(5, "pilot_beadles", {
          method: "POST",
          body: { user_id: uid(5), enabled: true },
        }),
      );
      denied(await api(5, "pilot_beadle_permissions?select=*"));
    },
  );
  const fields = (n) => ({
    title: `Synthetic native ${n}`,
    code: `SYN${n}`,
    section: `${n}`,
    term: "Synthetic term",
    ...term,
    ...attested,
  });
  await check("unallowlisted and forged-role creation fail", async () => {
    denied(await rpc(5, "create_class", fields(5)));
    denied(
      await rpc(1, "create_class", {
        ...fields(1),
        main_beadle_id: uid(5),
        role: "main_beadle",
      }),
    );
  });
  const creationOps = managerAccounts.map(() => randomUUID());
  const creation = await Promise.all(
    managerAccounts.map((n, i) =>
      rpc(n, "create_class", fields(n), creationOps[i]),
    ),
  );
  const owners = managerAccounts.filter((_, index) => creation[index].status === 200);
  assert.equal(owners.length, 23);
  const failures = creation.filter((result) => result.status >= 400);
  assert.equal(failures.length, 1);
  assert.equal(denied(failures[0]).message, "Platform class capacity reached.");
  const manager = owners[0],
    otherManager = owners[1];
  const managerIndex = managerAccounts.indexOf(manager);
  const classId = creation[managerIndex].body.id,
    otherClass = creation[managerAccounts.indexOf(otherManager)].body.id;
  await check(
    "24 concurrent manager requests produce exactly 23 classes",
    async () => {
      assert.equal(sql("select count(*) from public.classes"), "23");
      const replay = await rpc(
        manager,
        "create_class",
        fields(manager),
        creationOps[managerIndex],
      );
      assert.equal(ok(replay).id, classId);
      denied(await rpc(manager, "create_class", fields(manager)));
    },
  );
  const fixture = JSON.parse(
    readFileSync("docs/planning/fixtures/synthetic-pilot-a.json", "utf8"),
  );
  const names = fixture.roster.map((p) => `${p.surname}, ${p.given_name}`);
  ok(await rpc(manager, "add_roster", { class_id: classId, names, ...attested }));
  ok(
    await rpc(otherManager, "add_roster", {
      class_id: otherClass,
      names: ["Cruz, Same", "Cruz, Same"],
      ...attested,
    }),
  );
  const roster = ok(
    await api(
      manager,
      `enrollments?select=id,roster_name,linked_user_id&class_id=eq.${classId}`,
    ),
  );
  const selected = roster.find((e) => e.roster_name === names[16]).id;
  await check(
    "24 stable unregistered enrollments, duplicate labels, class and user isolation",
    async () => {
      assert.equal(roster.length, 24);
      assert.ok(roster.every((e) => e.linked_user_id === null));
      assert.equal(ok(await api(5, "enrollments?select=id")).length, 0);
      assert.equal(
        ok(await api(otherManager, "enrollments?select=id")).length,
        2,
      );
      assert.equal(ok(await api(5, "classes?select=id")).length, 0);
      denied(
        await rpc(manager, "add_roster", {
          class_id: otherClass,
          names: ["Forged"],
          ...attested,
        }),
      );
    },
  );
  await check(
    "all direct domain writes, audit/receipt tampering and invite-hash reads denied",
    async () => {
      for (const table of [
        "classes",
        "class_memberships",
        "enrollments",
        "class_invites",
        "join_requests",
        "audit_events",
        "mutation_receipts",
      ]) {
        denied(await api(manager, table, { method: "DELETE" }));
        denied(await api(5, table, { method: "POST", body: {} }));
      }
      denied(await api(manager, "class_invites?select=token_hash"));
      denied(await api(5, "mutation_receipts?select=*"));
    },
  );
  const token = randomBytes(32).toString("hex");
  const invite = ok(
    await rpc(manager, "create_invite", {
      class_id: classId,
      token,
      expires_hours: 1,
    }),
  );
  denied(await rpc(5, "request_join", { token, roster_name: names[16] }));
  for (const n of [5, 6, 7, 8, manager, otherManager])
    ok(await rpc(n, "accept_privacy", { notice_version: notice }));
  const requestOp = randomUUID();
  const sameRequest = await Promise.all([
    rpc(5, "request_join", { token, roster_name: names[16] }, requestOp),
    rpc(5, "request_join", { token, roster_name: names[16] }, requestOp),
  ]);
  const req5 = ok(sameRequest[0]);
  assert.deepEqual(ok(sameRequest[1]), req5);
  const req6 = ok(
    await rpc(6, "request_join", {
      token,
      roster_name: "Competing synthetic claim",
    }),
  );
  await check(
    "concurrent identical request retries create one request without roster disclosure",
    async () => {
      assert.equal(ok(await api(5, "join_requests?select=id")).length, 1);
      for (const table of [
        "classes",
        "class_memberships",
        "enrollments",
        "audit_events",
      ])
        assert.equal(ok(await api(5, `${table}?select=*`)).length, 0);
      assert.equal(ok(await api(7, "join_requests?select=id")).length, 0);
      assert.equal(
        ok(
          await rpc(5, "request_join", {
            token,
            roster_name: "Repeated claim",
          }),
        ).id,
        req5.id,
      );
      denied(
        await rpc(7, "request_join", {
          token,
          roster_name: "Forged",
          user_id: uid(5),
        }),
      );
    },
  );
  await check(
    "cross-class/student approvals and stale revisions denied",
    async () => {
      const review = {
        request_id: req5.id,
        enrollment_id: selected,
        decision: "approved",
        revision: 1,
      };
      denied(await rpc(5, "review_join", review));
      denied(await rpc(otherManager, "review_join", review));
      denied(await rpc(manager, "review_join", { ...review, revision: 99 }));
      const other = ok(await api(otherManager, "enrollments?select=id"))[0].id;
      denied(
        await rpc(manager, "review_join", { ...review, enrollment_id: other }),
      );
    },
  );
  const approvals = await Promise.all(
    [req5, req6].map((r) =>
      rpc(manager, "review_join", {
        request_id: r.id,
        enrollment_id: selected,
        decision: "approved",
        revision: 1,
      }),
    ),
  );
  const winner = approvals[0].status === 200 ? 5 : 6,
    winningReq = winner === 5 ? req5 : req6;
  await check(
    "concurrent conflicting approvals link one account to one stable enrollment",
    async () => {
      assert.equal(approvals.filter((r) => r.status === 200).length, 1);
      assert.equal(approvals.filter((r) => r.status >= 400).length, 1);
      const own = ok(await api(winner, "enrollments?select=id,linked_user_id"));
      assert.deepEqual(own, [{ id: selected, linked_user_id: uid(winner) }]);
      assert.equal(ok(await api(winner, "classes?select=id")).length, 1);
      denied(
        await api(winner, "class_memberships", {
          method: "PATCH",
          body: { role: "main_beadle" },
        }),
      );
    },
  );
  await check(
    "concurrent repeated approval is idempotent and cannot remap",
    async () => {
      const review = {
        request_id: winningReq.id,
        enrollment_id: selected,
        decision: "approved",
        revision: 1,
      };
      const op = randomUUID();
      const results = await Promise.all([
        rpc(manager, "review_join", review, op),
        rpc(manager, "review_join", review, op),
      ]);
      assert.deepEqual(ok(results[0]), ok(results[1]));
      denied(
        await rpc(manager, "review_join", {
          ...review,
          enrollment_id: roster.find((e) => e.id !== selected).id,
        }),
      );
    },
  );
  await check(
    "denied requests remain denied and cannot browse class data",
    async () => {
      const req = ok(
        await rpc(7, "request_join", {
          token,
          roster_name: "Synthetic denied",
        }),
      );
      ok(
        await rpc(manager, "review_join", {
          request_id: req.id,
          enrollment_id: null,
          decision: "denied",
          revision: 1,
        }),
      );
      assert.equal(
        ok(await rpc(7, "request_join", { token, roster_name: "Retry" })).state,
        "denied",
      );
      assert.equal(ok(await api(7, "enrollments?select=id")).length, 0);
    },
  );
  await check(
    "manager can enroll in another class with student-only access there",
    async () => {
      const req = ok(
        await rpc(otherManager, "request_join", {
          token,
          roster_name: "Synthetic manager student",
        }),
      );
      const row = roster.find((e) => e.id !== selected);
      ok(
        await rpc(manager, "review_join", {
          request_id: req.id,
          enrollment_id: row.id,
          decision: "approved",
          revision: 1,
        }),
      );
      assert.equal(ok(await api(otherManager, "classes?select=id")).length, 2);
      assert.equal(
        ok(await api(otherManager, "enrollments?select=id")).length,
        3,
      );
      denied(
        await rpc(otherManager, "add_roster", {
          class_id: classId,
          names: ["Denied"],
          ...attested,
        }),
      );
    },
  );
  await check(
    "main beadle's own enrollment link preserves main-beadle role",
    async () => {
      const req = ok(
        await rpc(manager, "request_join", {
          token,
          roster_name: "Synthetic owner",
        }),
      );
      const rows = ok(
        await api(
          manager,
          `enrollments?select=id&class_id=eq.${classId}&linked_user_id=is.null`,
        ),
      );
      ok(
        await rpc(manager, "review_join", {
          request_id: req.id,
          enrollment_id: rows[0].id,
          decision: "approved",
          revision: 1,
        }),
      );
      const own = ok(
        await api(
          manager,
          `class_memberships?select=role&class_id=eq.${classId}&user_id=eq.${uid(manager)}`,
        ),
      );
      assert.equal(own[0].role, "main_beadle");
    },
  );
  await check(
    "revoked and expired invitations reject new requests",
    async () => {
      ok(await rpc(manager, "revoke_invite", { invite_id: invite.id }));
      denied(await rpc(8, "request_join", { token, roster_name: "Revoked" }));
      const expiryToken = randomBytes(32).toString("hex");
      const expiry = ok(
        await rpc(manager, "create_invite", {
          class_id: classId,
          token: expiryToken,
          expires_hours: 1,
        }),
      );
      sql(
        `update public.class_invites set created_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' where id='${expiry.id}'`,
      );
      denied(
        await rpc(8, "request_join", {
          token: expiryToken,
          roster_name: "Expired",
        }),
      );
    },
  );
  await check(
    "expiry is checked after a separate connection releases the command lock",
    async () => {
      const expiryToken = randomBytes(32).toString("hex");
      const expiry = ok(
        await rpc(manager, "create_invite", {
          class_id: classId,
          token: expiryToken,
          expires_hours: 1,
        }),
      );
      sql(
        `update public.class_invites set expires_at=now()+interval '0.5 seconds' where id='${expiry.id}'`,
      );
      const child = spawn(
        "docker",
        [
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
        ],
        { stdio: ["pipe", "pipe", "pipe"] },
      );
      const ready = new Promise((resolve, reject) => {
        child.stdout.on("data", (data) => {
          if (data.toString().includes("LOCK_READY")) resolve();
        });
        child.on("error", () => reject(new Error("Local lock holder failed")));
        child.on("exit", (code) => {
          if (code !== 0) reject(new Error("Local lock holder failed"));
        });
      });
      child.stdin.end(
        "begin; select pg_advisory_xact_lock(7726002);\n\\echo LOCK_READY\nselect pg_sleep(1); commit;\n",
      );
      await ready;
      denied(
        await rpc(8, "request_join", {
          token: expiryToken,
          roster_name: "Queued past expiry",
        }),
      );
    },
  );
  await check(
    "malformed UUID/integer input never echoes the synthetic token in API errors",
    async () => {
      for (const result of [
        await rpc(manager, "create_invite", {
          class_id: classId,
          token,
          expires_hours: token,
        }),
        await rpc(
          manager,
          "add_roster",
          { class_id: classId, names: ["Synthetic"], ...attested },
          token,
        ),
      ]) {
        const body = denied(result);
        assert.equal(JSON.stringify(body).includes(token), false);
        assert.equal(body.details, null);
        assert.equal(body.hint, null);
      }
    },
  );
  await check(
    "audit and receipt rows contain no invitation secret",
    async () => {
      assert.equal(
        sql(
          `select count(*) from public.audit_events where details::text like '%${token}%'`,
        ),
        "0",
      );
      assert.equal(
        sql(
          `select count(*) from public.mutation_receipts where result::text like '%${token}%'`,
        ),
        "0",
      );
    },
  );
  await check(
    "an approval already claimed by another identity cannot be claimed again",
    async () => {
      sql(
        `insert into private.pilot_beadle_permissions(email,claimed_by,claimed_at) values('m2-native-5@adnu.edu.ph','${uid(8)}',now())`,
      );
      assert.equal(
        ok(
          await api(5, "rpc/activate_pilot_permission", {
            method: "POST",
            body: {},
          }),
        ),
        false,
      );
      assert.equal(
        sql(
          `select count(*) from public.pilot_beadles where user_id='${uid(5)}'`,
        ),
        "0",
      );
    },
  );
  await check(
    "operator-disabled permission is not restored by activation",
    async () => {
      sql(
        `update public.pilot_beadles set enabled=false where user_id='${uid(manager)}'`,
      );
      assert.equal(
        ok(
          await api(manager, "rpc/activate_pilot_permission", {
            method: "POST",
            body: {},
          }),
        ),
        false,
      );
      denied(
        await rpc(manager, "add_roster", {
          class_id: classId,
          names: ["Disabled"],
          ...attested,
        }),
      );
      assert.equal(
        ok(await api(manager, `enrollments?select=id&class_id=eq.${classId}`))
          .length,
        0,
      );
    },
  );
  console.log(
    `Native PostgreSQL/PostgREST: ${checks} scenarios passed; no hosted service contacted.`,
  );
} finally {
  if (started) cleanup();
  assert.equal(
    sql(`select count(*) from auth.users where id in (${ids})`),
    "0",
  );
  assert.equal(sql("select count(*) from public.classes"), "0");
  console.log(
    "Synthetic native fixtures removed; original empty class state restored.",
  );
}
