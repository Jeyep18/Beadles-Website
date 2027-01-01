// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RESPONSIBILITY_VERSION } from "../../src/features/classes/model";

const NOTICE = "2026-12-16";

const uid = (n: number) => `96000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const op = () => crypto.randomUUID();

async function asUser<T = Record<string, unknown>>(
  db: PGlite,
  user: number,
  sql: string,
  params: unknown[] = [],
) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [uid(user)]);
    return (await tx.query<T>(sql, params)).rows;
  });
}

async function m2(db: PGlite, user: number, action: string, input: Record<string, unknown>) {
  const rows = await asUser<{ result: Record<string, unknown> }>(
    db,
    user,
    "select public.m2_command($1,$2::jsonb) as result",
    [action, JSON.stringify({ operation_id: op(), ...input })],
  );
  return rows[0]!.result;
}

describe("self-service manager access", () => {
  const db = new PGlite();
  const acknowledgment = { responsibility_version: RESPONSIBILITY_VERSION, notice_version: NOTICE };
  const activate = (user: number, extra = {}) =>
    m2(db, user, "activate_manager_access", { ...acknowledgment, ...extra });
  const year = new Date().getUTCFullYear();
  const create = (user: number) => m2(db, user, "create_class", {
    title: "Synthetic", code: "SYN", section: "A", term: "First semester",
    term_start_month: `${year}-08`, term_end_month: `${year}-12`,
    consent_attested: true, notice_version: NOTICE,
  });
  const controls = (args: string) =>
    db.query(`select private.set_class_capacity_controls(${args})`);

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

    const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    const migration = "20261231120000_self_service_access.sql";
    for (const file of files.filter((f) => f < migration)) {
      await db.exec(await readFile(`${dir}/${file}`, "utf8"));
    }
    for (let n = 1; n <= 6; n++) {
      const email = `synthetic-access-${n}@adnu.edu.ph`;
      await db.query(
        `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
         values($1,$2,now(),'{"provider":"google"}','{}')`,
        [uid(n), email],
      );
      await db.query(
        "insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)",
        [uid(n), JSON.stringify({ email, email_verified: true })],
      );
    }
    await db.query("insert into public.pilot_beadles(user_id) values($1)", [uid(1)]);
    await db.query("select private.set_manager_access_open(true)");

    for (let i = 0; i < 4; i++) await create(1);
    await db.exec(await readFile(`${dir}/${migration}`, "utf8"));
  }, 90000);
  afterAll(() => db.close());

  it("refuses new activation while closed", async () => {
    await expect(activate(2)).rejects.toThrow("Manager activation is closed.");
  });

  it("preserves the four-class allowance on acknowledgment even while closed", async () => {
    await activate(1);
    expect(await asUser(db, 1, "select class_allowance, responsibility_version from public.pilot_beadles"))
      .toEqual([{ class_allowance: 4, responsibility_version: acknowledgment.responsibility_version }]);
  });

  it("protects switches, history and approvals and publishes only booleans", async () => {
    for (const role of ["anon", "authenticated", "service_role"]) {
      for (const sql of [
        "select * from private.class_capacity_controls",
        "select * from private.class_capacity_history",
        "select private.set_class_capacity_controls(true)",
      ]) {
        await expect(db.transaction(async (tx) => {
          await tx.exec(`set local role ${role}`);
          await tx.query(sql);
        })).rejects.toThrow(/permission denied/i);
      }
    }
    await expect(asUser(db, 1, "update public.pilot_beadles set class_allowance=10")).rejects.toThrow(/permission denied/i);
    await expect(asUser(db, 2, "insert into public.pilot_beadles(user_id) values(auth.uid())")).rejects.toThrow(/permission denied/i);
    await controls("true, null, true, 6, 'open'");
    await controls("true");
    expect((await db.query("select private.launch_state() as state")).rows).toMatchObject([{
      state: { activation_open: true, creation_open: false, requests_open: true, active_class_ceiling: 6 },
    }]);
    expect((await db.query("select old_state, new_state, note from private.class_capacity_history")).rows)
      .toMatchObject([{ old_state: { active_class_ceiling: 60 }, new_state: { active_class_ceiling: 6 }, note: "open" }]);
    await db.transaction(async (tx) => {
      await tx.exec("set local role anon");
      expect((await tx.query("select public.launch_status() as s")).rows).toEqual([{ s: {
        activation_open: true, class_creation_open: false, capacity_requests_open: true,
        applications_open: false, app_hold: true,
      } }]);
    });
  });

  it("requires manager access and current versions, records consent and retries exactly once", async () => {
    await controls("true");
    await db.query("select private.set_manager_access_open(false)");
    await expect(activate(2)).rejects.toThrow("Beadle approvals are currently closed during review.");
    await db.query("select private.set_manager_access_open(true)");
    await expect(activate(2, { notice_version: "old" })).rejects.toThrow("latest privacy notice");
    await expect(activate(2, { responsibility_version: "old" })).rejects.toThrow("Manager responsibilities have changed.");
    const input = { operation_id: op() };
    const result = await activate(2, input);
    expect(result).toEqual({ id: uid(2), state: "active" });
    await controls("false");
    expect(await activate(2, input)).toEqual(result);
    expect(await asUser(db, 2, "select enabled, class_allowance, activated_at is not null as stamped from public.pilot_beadles"))
      .toEqual([{ enabled: true, class_allowance: 2, stamped: true }]);
    expect(await asUser(db, 2, "select notice_version from public.privacy_consents")).toEqual([{ notice_version: NOTICE }]);
    expect((await db.query("select operation from public.audit_events where actor_id=$1", [uid(2)])).rows)
      .toEqual([{ operation: "activate_manager_access" }]);
  });

  it("rejects an unverified identity and keeps preview subject to both switches", async () => {
    await controls("true, false");
    await db.query("update auth.users set email_confirmed_at=null where id=$1", [uid(6)]);
    await expect(activate(6)).rejects.toThrow("University Google access required.");
    await db.query("update auth.users set email_confirmed_at=now() where id=$1", [uid(6)]);
    await db.query("select private.set_manager_access_open(false)");
    await db.query("update private.manager_access_config set owner_preview_user_id=$1", [uid(6)]);
    await controls("false");
    await expect(activate(6)).rejects.toThrow("Manager activation is closed.");
    await controls("true");
    await activate(6);
    await expect(create(6)).rejects.toThrow("Class creation is closed.");
    await db.query("update private.manager_access_config set owner_preview_user_id=null");
    await db.query("select private.set_manager_access_open(true)");
  });

  it("keeps suspended managers disabled across activation, login and approval", async () => {
    await controls("true");
    await db.query("select private.set_launch_state(true)");
    const app = await m2(db, 3, "submit_beadle_application", { applicant_name: "Synthetic", notice_version: NOTICE });
    await activate(3);
    await db.query("update public.pilot_beadles set enabled=false where user_id=$1", [uid(3)]);
    await db.query("insert into private.pilot_beadle_permissions(email) select email from auth.users where id=$1", [uid(3)]);
    await expect(activate(3)).rejects.toThrow("Manager access is suspended.");
    await expect(create(3)).rejects.toThrow("Main-beadle permission required.");
    expect(await asUser(db, 3, "select public.activate_pilot_permission() as ok")).toEqual([{ ok: false }]);
    await expect(db.query("select private.review_beadle_application($1,'approved')", [app.id]))
      .rejects.toThrow("Manager access is suspended.");
    expect(await asUser(db, 3, "select enabled from public.pilot_beadles")).toEqual([{ enabled: false }]);
  });

  it("enforces personal slots before platform capacity and counts archived creations for seven days", async () => {
    await controls("true, true, null, 6");
    await activate(4);
    await activate(5);
    const first = await create(4);
    await create(4);
    await expect(create(4)).rejects.toThrow("Class limit reached.");
    await expect(create(5)).rejects.toThrow("Platform class capacity reached.");
    await controls("null, false");
    await expect(create(5)).rejects.toThrow("Class creation is closed.");
    await m2(db, 4, "edit_class", {
      class_id: first.id, revision: 1, title: "Edited", code: "SYN", section: "A", term: "First",
    });
    await m2(db, 4, "archive_class", { class_id: first.id, revision: 2 });
    await controls("null, true");
    for (let i = 0; i < 3; i++) {
      const replacement = await create(4);
      await m2(db, 4, "archive_class", { class_id: replacement.id, revision: 1 });
    }
    await expect(create(4)).rejects.toThrow("Weekly class creation limit reached.");
    await db.query("update public.classes set created_at=now()-interval '8 days' where id=$1", [first.id]);
    expect((await create(4)).id).toBeTruthy();
    await expect(create(5)).rejects.toThrow("Platform class capacity reached.");
    await db.query(`update public.classes set term_start_month='2020-01-01',
      term_end_month='2020-01-01', delete_after='2020-04-30'
      where id=(select id from public.classes where main_beadle_id=$1 limit 1)`, [uid(1)]);
    expect((await create(5)).id).toBeTruthy();
    await expect(create(1)).rejects.toThrow("Class limit reached.");
  });
});
