// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PRIVACY_NOTICE_VERSION as NOTICE, RESPONSIBILITY_VERSION } from "../../src/features/classes/model";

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

describe("class capacity requests", () => {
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
    for (const file of files) await db.exec(await readFile(`${dir}/${file}`, "utf8"));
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
    await db.query("update private.beta_settings set operator_user_id=$1, operator_email=$2",
      [uid(6), "synthetic-access-6@adnu.edu.ph"]);
    await db.query("select private.set_manager_access_open(true)");
    await controls("true,true,true,null,'Synthetic capacity test'");
    for (const user of [1,2,3,4]) {
      await activate(user);
      await create(user);
      await create(user);
    }
  }, 90000);
  afterAll(() => db.close());

  const request = (user: number, extra = {}) => m2(db, user, "request_class_capacity", {
    requested_slots: 2, reason: "  More synthetic classes  ", notice_version: NOTICE, ...extra,
  });
  const review = (id: unknown, slots: number, user = 6) =>
    asUser(db, user, "select public.review_class_capacity($1,$2,'\t Decision note\r\n') r", [id, slots]);
  const adjust = (target: number, value: number, expected: number, user = 6) =>
    asUser(db, user, "select public.adjust_class_capacity($1,$2,$3,'Synthetic change') r",
      [uid(target), value, expected]);
  const overview = async () => (await asUser(db, 6, "select public.operator_overview() r"))[0]!.r;

  it("checks personal limit, notice, reason, request switch and suspension", async () => {
    await expect(adjust(6, 4, 2)).rejects.toThrow("Manager unavailable.");
    await activate(5);
    await expect(adjust(5, 11, 2)).rejects.toThrow("Invalid class allowance.");
    await expect(asUser(db, 6, "select public.adjust_class_capacity($1,3,2,'   ')", [uid(5)]))
      .rejects.toThrow("Adjustment note required.");
    await expect(request(5)).rejects.toThrow("Class slots still available.");
    await expect(request(1, { notice_version: "old" })).rejects.toThrow(/privacy notice/);
    await expect(request(1, { reason: "short" })).rejects.toThrow("Invalid capacity reason.");
    await expect(request(1, { requested_slots: 9 })).rejects.toThrow("Invalid requested slots.");
    await db.query("select private.set_manager_access_open(false)");
    await expect(request(1)).rejects.toThrow("Beadle approvals are currently closed during review.");
    await db.query("select private.set_manager_access_open(true)");
    await controls("null,null,false,null,'Pause synthetic requests'");
    await expect(request(1)).rejects.toThrow("Capacity requests are closed.");
    await controls("null,null,true,null,'Resume synthetic requests'");
    await db.query("update public.pilot_beadles set enabled=false where user_id=$1", [uid(5)]);
    await expect(asUser(db, 6, "select public.adjust_class_capacity($1,3,2,$2)", [uid(5), "x".repeat(501)]))
      .rejects.toThrow("Decision note too long.");
    await asUser(db, 6, "select public.adjust_class_capacity($1,3,2,$2)", [uid(5), "\t Synthetic change\r\n"]);
    expect((await db.query(
      "select details->>'note' as note from public.audit_events where operation='adjust_class_capacity' and entity_id=$1",
      [uid(5)],
    )).rows).toEqual([{ note: "Synthetic change" }]);
    await expect(request(5)).rejects.toThrow("Manager access is suspended.");
    expect(await overview()).toMatchObject({
      capacity_summary: { suspended: 1 },
      managers: expect.arrayContaining([expect.objectContaining({ user_id: uid(5), enabled: false, class_allowance: 3 })]),
    });
  });

  it("keeps a single private pending request and triggers the digest without applications", async () => {
    const operation_id = op();
    const result = await request(1, { operation_id });
    expect(result).toEqual({ id: expect.any(String), state: "pending" });
    expect(await request(1, { operation_id })).toEqual(result);
    await expect(request(1)).rejects.toThrow("Capacity request already pending.");
    const read = "select * from public.class_capacity_requests";
    expect(await asUser(db, 2, read)).toEqual([]);
    expect(await asUser(db, 1, read)).toMatchObject([{ reason: "More synthetic classes", granted_slots: null }]);
    await expect(asUser(db, 1, "delete from public.class_capacity_requests")).rejects.toThrow(/permission denied/);
    expect((await db.query("select private.enqueue_operator_digest() queued")).rows).toEqual([{ queued: true }]);
    expect(await overview()).toMatchObject({
      capacity_summary: { active_managers: 4, active_classes: 8, pending: 1 },
      capacity_requests: [{ id: result.id, user_id: uid(1), name: null, active_classes: 2, class_allowance: 2 }],
    });
    await expect(review(result.id, 2, 1)).rejects.toThrow("Operator access required.");
    await expect(adjust(1, 4, 2, 1)).rejects.toThrow("Operator access required.");
    await expect(asUser(db, 6, "select public.review_class_capacity($1,1,$2)", [result.id, "x".repeat(501)]))
      .rejects.toThrow("Decision note too long.");
    await expect(review(result.id, 3)).rejects.toThrow("Invalid granted slots.");
    expect(await review(result.id, 2)).toMatchObject([{ r: { status: "approved", allowance_after: 4 } }]);
    expect(await request(1, { operation_id })).toEqual(result);
    expect(await asUser(db, 1, read)).toMatchObject([{
      status: "approved", decision_note: "Decision note", granted_slots: 2, allowance_before: 2, allowance_after: 4,
    }]);
    await expect(review(result.id, 2)).rejects.toMatchObject({ code: "PT409" });
    await create(1);
    await expect(adjust(1, 1, 2)).rejects.toMatchObject({ code: "PT409" });
    await adjust(1, 1, 4);
    await expect(create(1)).rejects.toThrow("Class limit reached.");
    expect(await overview()).toMatchObject({ capacity_summary: { active_classes: 9 } });
  });

  it("supports decline, resubmission, partial grants and ceiling checks", async () => {
    const first = await request(2);
    expect(await asUser(db, 6, "select public.review_class_capacity($1,0,$2) r", [first.id, "\t \r\n"]))
      .toMatchObject([{ r: { status: "declined", decision_note: null } }]);
    const second = await request(2);
    await adjust(2, 9, 2);
    await expect(review(second.id, 2)).rejects.toThrow("Class allowance exceeds 10.");
    await adjust(2, 2, 9);
    await review(second.id, 1);
    await create(2);
    await expect(request(2, { requested_slots: 8 })).rejects.toThrow("Class allowance exceeds 10.");
    expect(await overview()).toMatchObject({ capacity_decisions: expect.arrayContaining([
      expect.objectContaining({ id: second.id, status: "partially_approved", allowance_after: 3 }),
    ]) });
  });

  it("does not count classes past their deletion date toward the personal limit", async () => {
    await db.query("update public.pilot_beadles set enabled = true, class_allowance = 2 where user_id = $1", [uid(5)]);
    await create(5);
    await create(5);
    await expect(create(5)).rejects.toThrow("Class limit reached.");
    await db.query(
      `update public.classes set term_start_month = term_start_month - interval '3 years',
         term_end_month = term_end_month - interval '3 years',
         delete_after = private.compute_class_delete_after((term_end_month - interval '3 years')::date)
       where id = (select id from public.classes where main_beadle_id = $1 limit 1)`, [uid(5)]);
    await expect(request(5)).rejects.toThrow("Class slots still available.");
    await create(5);
    await expect(create(5)).rejects.toThrow("Class limit reached.");
  });

  it("advertises activation only while manager access is open and the workspace is not on hold", async () => {
    const advertised = async () =>
      (await db.query<{ open: boolean }>("select (public.launch_status()->>'activation_open')::boolean open")).rows[0]!.open;
    await db.query("select private.set_launch_state(p_app_hold => false)");
    expect(await advertised()).toBe(true);
    await db.query("select private.set_launch_state(p_manager_access_open => false)");
    expect(await advertised()).toBe(false);
    await db.query("select private.set_launch_state(p_manager_access_open => true, p_app_hold => true)");
    expect(await advertised()).toBe(false);
    await db.query("select private.set_launch_state(p_app_hold => false)");
    expect(await advertised()).toBe(true);
  });

  it("can decline while suspended and purges expired requests with their audits", async () => {
    const { id } = await request(3);
    await db.query("update public.pilot_beadles set enabled=false where user_id=$1", [uid(3)]);
    await expect(review(id, 1)).rejects.toThrow("Manager access is suspended.");
    await review(id, 0);
    const pending = await request(4);
    await db.query("update public.class_capacity_requests set created_at=now()-interval '13 months' where id in ($1,$2)", [id, pending.id]);
    const audits = "select details from public.audit_events where entity_id in ($1,$2)";
    const before = (await db.query(audits, [id, pending.id])).rows;
    expect(before).toHaveLength(3);
    expect(JSON.stringify(before)).not.toContain("More synthetic");
    expect((await db.query("select private.purge_expired_applications_and_feedback() r")).rows)
      .toMatchObject([{ r: { capacity_requests: 2 } }]);
    expect((await db.query(audits, [id, pending.id])).rows).toEqual([]);
  });
});
