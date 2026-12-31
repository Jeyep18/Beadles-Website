// @vitest-environment node
// Real embedded PostgreSQL checks for 20261216120000_runtime_launch_controls.sql:
// public read-only status, owner-only switch, history, and that intake/manager gates
// the database already enforces follow the same switch.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const closedCapacity = {
  activation_open: false, class_creation_open: false, capacity_requests_open: false,
};
type Status = typeof closedCapacity & { applications_open: boolean; app_hold: boolean };

describe("runtime launch controls (real embedded PostgreSQL)", () => {
  const db = new PGlite();

  async function asRole<T>(role: "anon" | "authenticated", sql: string) {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      return (await tx.query<T>(sql)).rows;
    });
  }
  const status = async (role: "anon" | "authenticated" = "anon") =>
    (await asRole<{ s: Status }>(role, "select public.launch_status() as s"))[0]!.s;
  const state = async () =>
    (await db.query<{ s: Record<string, unknown> }>("select private.launch_state() as s")).rows[0]!.s;
  const set = async (args: string) =>
    (await db.query<{ s: Record<string, unknown> }>(`select private.set_launch_state(${args}) as s`))
      .rows[0]!.s;
  const history = async () =>
    (
      await db.query<{ setting: string; old_value: boolean; new_value: boolean; note: string | null }>(
        "select setting, old_value, new_value, note from private.launch_control_history order by id",
      )
    ).rows;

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
    for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      await db.exec(await readFile(`${dir}/${file}`, "utf8"));
    }
  }, 90000);
  afterAll(async () => {
    await db.close();
  });

  it("starts closed with the hold on, matching production", async () => {
    expect(await status()).toEqual({ ...closedCapacity, applications_open: false, app_hold: true });
    expect(await status("authenticated")).toEqual({ ...closedCapacity, applications_open: false, app_hold: true });
    expect(await state()).toMatchObject({
      applications_open: false,
      manager_access_open: false,
      app_hold: true,
      last_change: null,
    });
  });

  it("keeps the switch and history private to the database owner", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      await expect(
        asRole(role, "select private.set_launch_state(true, null, null, null)"),
      ).rejects.toThrow(/permission denied/i);
      await expect(asRole(role, "select * from private.launch_control_history")).rejects.toThrow(
        /permission denied/i,
      );
      await expect(asRole(role, "select private.launch_state()")).rejects.toThrow(
        /permission denied/i,
      );
    }
  });

  it("opens and closes each switch independently and records every real change", async () => {
    await expect(set("null, null, null, null")).rejects.toThrow(/at least one setting/i);

    const opened = await set("p_applications_open => true, p_note => 'launch day'");
    expect(opened).toMatchObject({ applications_open: true, manager_access_open: false, app_hold: true });
    expect(await status()).toEqual({ ...closedCapacity, applications_open: true, app_hold: true });
    // The existing intake gate follows the switch.
    expect(
      (await asRole<{ o: boolean }>("anon", "select public.beadle_applications_open() as o"))[0]!.o,
    ).toBe(true);

    // Repeating the same value is a no-op and adds no history row.
    await set("p_applications_open => true");
    await set("p_app_hold => false, p_manager_access_open => true");
    expect(await status()).toEqual({ ...closedCapacity, applications_open: true, app_hold: false });
    expect(
      (await db.query<{ o: boolean }>("select private.manager_access_open() as o")).rows[0]!.o,
    ).toBe(true);

    // Emergency: suspend manager access only; intake and the app stay as they are.
    await set("p_manager_access_open => false, p_note => 'pause'");
    expect(await state()).toMatchObject({
      applications_open: true,
      manager_access_open: false,
      app_hold: false,
    });

    // Recover: put everything back to the prelaunch state in one call.
    await set("false, false, true, 'restore prelaunch'");
    expect(await status()).toEqual({ ...closedCapacity, applications_open: false, app_hold: true });

    expect(await history()).toEqual([
      { setting: "applications_open", old_value: false, new_value: true, note: "launch day" },
      { setting: "manager_access_open", old_value: false, new_value: true, note: null },
      { setting: "app_hold", old_value: true, new_value: false, note: null },
      { setting: "manager_access_open", old_value: true, new_value: false, note: "pause" },
      { setting: "applications_open", old_value: true, new_value: false, note: "restore prelaunch" },
      { setting: "app_hold", old_value: false, new_value: true, note: "restore prelaunch" },
    ]);
    expect(await state()).toMatchObject({
      last_change: { setting: "app_hold", value: true, note: "restore prelaunch" },
    });
  });

  it("never disables existing beadle approvals when closing manager access", async () => {
    await db.query(
      `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
       values('97000000-0000-4000-8000-000000000001','synthetic-launch@adnu.edu.ph',now(),'{"provider":"google"}','{}')`,
    );
    await db.query(
      "insert into public.pilot_beadles(user_id) values('97000000-0000-4000-8000-000000000001')",
    );
    await set("p_manager_access_open => true");
    await set("p_manager_access_open => false");
    expect(
      (await db.query<{ n: number }>("select count(*)::int n from public.pilot_beadles where enabled"))
        .rows[0]!.n,
    ).toBe(1);
  });

  it("reports the latest change across launch and capacity history", async () => {
    await set("p_app_hold => false");
    // The embedded database clock has millisecond resolution, so back-to-back changes can tie.
    await new Promise((resolve) => setTimeout(resolve, 5));
    await db.query("select private.set_class_capacity_controls(true, true, true, 22, 'capacity')");
    expect(await state()).toMatchObject({
      last_change: {
        setting: "class_capacity", note: "capacity",
        value: { activation_open: true, creation_open: true, requests_open: true, active_class_ceiling: 22 },
      },
    });
    await set("p_app_hold => true");
    expect(await state()).toMatchObject({ last_change: { setting: "app_hold", value: true } });
  });

  it("keeps existing switches and closes all capacity gates if the row is missing", async () => {
    await db.exec("delete from private.class_capacity_controls");
    expect(await status()).toEqual({ ...closedCapacity, applications_open: false, app_hold: true });
    expect(await state()).toMatchObject({
      app_hold: true, activation_open: false, creation_open: false, requests_open: false,
      active_class_ceiling: 0,
    });
  });
});
