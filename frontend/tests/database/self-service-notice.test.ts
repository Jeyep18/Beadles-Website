// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  PRIVACY_NOTICE_VERSION,
  RESPONSIBILITY_VERSION,
} from "../../src/features/classes/model";

const OLD_NOTICE = "2026-12-16";
const NOTICE = "2026-12-31";
const MIGRATION = "20261231140000_self_service_notice.sql";
const BACKUPS_NOTICE_MIGRATION = "20270102120000_backups_and_error_reports_notice.sql";
const MIGRATIONS_DIR = "../backend/supabase/migrations";
const uid = (n: number) => `95000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const op = () => crypto.randomUUID();

async function initAuthSchema(db: PGlite) {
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
}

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

describe("self-service privacy notice migration (real embedded PostgreSQL)", () => {
  const db = new PGlite();
  let migrationSql = "";
  let inviteToken = "";
  const year = new Date().getUTCFullYear();

  const createClass = (user: number, noticeVersion: string) =>
    m2(db, user, "create_class", {
      title: "Synthetic Notice Class",
      code: "SYN101",
      section: "A",
      term: "First semester",
      term_start_month: `${year}-08`,
      term_end_month: `${year}-12`,
      consent_attested: true,
      notice_version: noticeVersion,
    });

  beforeAll(async () => {
    await initAuthSchema(db);
    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => f < MIGRATION)) {
      await db.exec(await readFile(`${MIGRATIONS_DIR}/${file}`, "utf8"));
    }
    migrationSql = await readFile(`${MIGRATIONS_DIR}/${MIGRATION}`, "utf8");

    for (let n = 1; n <= 4; n++) {
      const email = `synthetic-notice-${n}@adnu.edu.ph`;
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

    await db.query("select private.set_manager_access_open(true)");
    await db.query("select private.set_class_capacity_controls(true, true, true, 60, 'synthetic setup')");

    await m2(db, 1, "activate_manager_access", {
      responsibility_version: RESPONSIBILITY_VERSION,
      notice_version: OLD_NOTICE,
    });
    const cls = await createClass(1, OLD_NOTICE);
    await createClass(1, OLD_NOTICE);
    inviteToken = "a".repeat(64);
    await m2(db, 1, "create_invite", { class_id: cls.id, token: inviteToken, expires_hours: 48 });
    await m2(db, 2, "accept_privacy", { notice_version: OLD_NOTICE });
  }, 90000);

  afterAll(async () => {
    await db.close();
  });

  it("fails on unexpected active or email notice baselines and rolls back cleanly", async () => {
    await db.exec("update private.privacy_policy_config set active_notice_version = '2026-12-12' where id");
    await expect(db.exec(migrationSql)).rejects.toThrow("Unexpected active privacy notice.");
    await db.exec("rollback;");
    expect(
      (await db.query<{ v: string }>("select private.active_privacy_notice_version() as v")).rows[0]!.v,
    ).toBe("2026-12-12");

    await db.exec("update private.privacy_policy_config set active_notice_version = '2026-12-16' where id");
    await db.exec("update private.beta_settings set email_notice_version = '2026-12-12' where id");
    await expect(db.exec(migrationSql)).rejects.toThrow("Unexpected email notice.");
    await db.exec("rollback;");
    expect(
      (await db.query<{ v: string }>("select private.active_privacy_notice_version() as v")).rows[0]!.v,
    ).toBe(OLD_NOTICE);
  });

  it("advances active notice, default and email notice to 2026-12-31 while keeping historical consent", async () => {
    await db.exec("update private.beta_settings set email_notice_version = '2026-12-16' where id");
    await db.exec(migrationSql);

    expect(
      (await db.query<{ v: string }>("select private.active_privacy_notice_version() as v")).rows[0]!.v,
    ).toBe(NOTICE);
    const colDefault = await db.query<{ column_default: string }>(
      `select column_default from information_schema.columns
       where table_schema = 'private' and table_name = 'privacy_policy_config'
         and column_name = 'active_notice_version'`,
    );
    expect(colDefault.rows[0]!.column_default).toContain(NOTICE);
    const email = await db.query<{ email_notice_version: string | null; applicant_emails_enabled: boolean }>(
      "select email_notice_version, applicant_emails_enabled from private.beta_settings where id",
    );
    expect(email.rows).toEqual([{ email_notice_version: NOTICE, applicant_emails_enabled: false }]);

    expect(
      await asUser<{ notice_version: string }>(db, 2, "select notice_version from public.privacy_consents"),
    ).toEqual([{ notice_version: OLD_NOTICE }]);
    await expect(
      m2(db, 2, "request_join", { token: inviteToken, roster_name: "Cruz, Amihan" }),
    ).rejects.toThrow("Review the current privacy notice before joining a class.");
    await expect(m2(db, 2, "accept_privacy", { notice_version: OLD_NOTICE })).rejects.toThrow(
      "latest privacy notice",
    );
    await m2(db, 2, "accept_privacy", { notice_version: NOTICE });
    const joined = await m2(db, 2, "request_join", { token: inviteToken, roster_name: "Cruz, Amihan" });
    expect(joined.id).toBeTruthy();
    expect(
      await asUser<{ notice_version: string }>(
        db,
        2,
        "select notice_version from public.privacy_consents order by notice_version",
      ),
    ).toEqual([{ notice_version: OLD_NOTICE }, { notice_version: NOTICE }]);
  });

  it("requires 2026-12-31 for self-service activation and class capacity requests", async () => {
    await expect(
      m2(db, 3, "activate_manager_access", {
        responsibility_version: RESPONSIBILITY_VERSION,
        notice_version: OLD_NOTICE,
      }),
    ).rejects.toThrow("latest privacy notice");
    expect(
      await m2(db, 3, "activate_manager_access", {
        responsibility_version: RESPONSIBILITY_VERSION,
        notice_version: NOTICE,
      }),
    ).toEqual({ id: uid(3), state: "active" });

    await expect(
      m2(db, 1, "request_class_capacity", {
        requested_slots: 2,
        reason: "Handling two additional laboratory sections.",
        notice_version: OLD_NOTICE,
      }),
    ).rejects.toThrow("latest privacy notice");
    expect(
      await m2(db, 1, "request_class_capacity", {
        requested_slots: 2,
        reason: "Handling two additional laboratory sections.",
        notice_version: NOTICE,
      }),
    ).toEqual({ id: expect.any(String), state: "pending" });
  });

  it("resets a suspended pilot_beadles row to hold only the suspension", async () => {
    await db.query(
      "update public.pilot_beadles set enabled = false, class_allowance = 5 where user_id = $1",
      [uid(3)],
    );
    await db.query(
      `update public.pilot_beadles
       set class_allowance = default,
           activated_at = null,
           responsibility_version = null
       where user_id = $1 and enabled = false`,
      [uid(3)],
    );
    const row = await db.query<{
      enabled: boolean;
      class_allowance: number;
      activated_at: string | null;
      responsibility_version: string | null;
    }>(
      `select enabled, class_allowance, activated_at, responsibility_version
       from public.pilot_beadles where user_id = $1`,
      [uid(3)],
    );
    expect(row.rows).toEqual([
      {
        enabled: false,
        class_allowance: 2,
        activated_at: null,
        responsibility_version: null,
      },
    ]);
    await expect(
      m2(db, 3, "activate_manager_access", {
        responsibility_version: RESPONSIBILITY_VERSION,
        notice_version: NOTICE,
      }),
    ).rejects.toThrow("Manager access is suspended.");
  });

  it("lets the runbook notice rollback restore the previous website and roll forward again", async () => {
    const runbook = await readFile("../docs/planning/jan-2027-launch-runbook.md", "utf8");
    const rollback = /<!-- notice-rollback -->\s*```sql\s*([\s\S]*?)```/.exec(runbook)![1]!;
    const active = async () => (await db.query(
      `select private.active_privacy_notice_version() as notice, email_notice_version as email
       from private.beta_settings where id`,
    )).rows;
    await db.exec(rollback);
    expect(await active()).toEqual([{ notice: OLD_NOTICE, email: OLD_NOTICE }]);
    await m2(db, 4, "accept_privacy", { notice_version: OLD_NOTICE });
    await db.exec(
      rollback.replaceAll(OLD_NOTICE, "swap").replaceAll(NOTICE, OLD_NOTICE).replaceAll("swap", NOTICE),
    );
    expect(await active()).toEqual([{ notice: NOTICE, email: NOTICE }]);
  });

  it("keeps a null email notice pause intact when the migration runs", async () => {
    const pausedDb = new PGlite();
    try {
      await initAuthSchema(pausedDb);
      const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql") && f <= MIGRATION).sort();
      for (const file of files) {
        await pausedDb.exec(await readFile(`${MIGRATIONS_DIR}/${file}`, "utf8"));
      }
      expect(
        (await pausedDb.query<{ v: string }>("select private.active_privacy_notice_version() as v")).rows[0]!.v,
      ).toBe(NOTICE);
      expect(
        (await pausedDb.query<{ email_notice_version: string | null }>(
          "select email_notice_version from private.beta_settings where id",
        )).rows,
      ).toEqual([{ email_notice_version: null }]);
    } finally {
      await pausedDb.close();
    }
  }, 90000);
});

describe("backups and error reports privacy notice migration (real embedded PostgreSQL)", () => {
  it("matches PRIVACY_NOTICE_VERSION (2027-01-02) as the active database notice", async () => {
    const db = new PGlite();
    try {
      await initAuthSchema(db);
      const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
      for (const file of files) {
        await db.exec(await readFile(`${MIGRATIONS_DIR}/${file}`, "utf8"));
      }
      const email = "synthetic-notice-2027@adnu.edu.ph";
      await db.query(
        `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
         values($1,$2,now(),'{"provider":"google"}','{}')`,
        [uid(10), email],
      );
      await db.query(
        "insert into auth.identities(user_id,provider,identity_data) values($1,'google',$2)",
        [uid(10), JSON.stringify({ email, email_verified: true })],
      );

      expect(PRIVACY_NOTICE_VERSION).toBe("2027-01-02");
      expect(RESPONSIBILITY_VERSION).toBe("2026-12-31");
      expect(
        (await asUser<{ v: string }>(db, 10, "select public.active_privacy_notice_version() as v"))[0]!.v,
      ).toBe(PRIVACY_NOTICE_VERSION);
      expect(
        (await db.query<{ v: string }>("select private.active_privacy_notice_version() as v")).rows[0]!.v,
      ).toBe(PRIVACY_NOTICE_VERSION);
      const colDefault = await db.query<{ column_default: string }>(
        `select column_default from information_schema.columns
         where table_schema = 'private' and table_name = 'privacy_policy_config'
           and column_name = 'active_notice_version'`,
      );
      expect(colDefault.rows[0]!.column_default).toContain(PRIVACY_NOTICE_VERSION);
      expect(
        (await db.query<{ email_notice_version: string | null }>(
          "select email_notice_version from private.beta_settings where id",
        )).rows,
      ).toEqual([{ email_notice_version: null }]);

      await expect(m2(db, 10, "accept_privacy", { notice_version: NOTICE })).rejects.toThrow(
        "latest privacy notice",
      );
      await m2(db, 10, "accept_privacy", { notice_version: PRIVACY_NOTICE_VERSION });
      expect(
        await asUser<{ notice_version: string }>(db, 10, "select notice_version from public.privacy_consents"),
      ).toEqual([{ notice_version: PRIVACY_NOTICE_VERSION }]);
    } finally {
      await db.close();
    }
  }, 90000);

  it("advances enabled email notice to 2027-01-02, guards baselines and supports runbook rollback", async () => {
    const db = new PGlite();
    try {
      await initAuthSchema(db);
      const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
      for (const file of files.filter((f) => f < BACKUPS_NOTICE_MIGRATION)) {
        await db.exec(await readFile(`${MIGRATIONS_DIR}/${file}`, "utf8"));
      }
      const sql = await readFile(`${MIGRATIONS_DIR}/${BACKUPS_NOTICE_MIGRATION}`, "utf8");

      await db.exec("update private.privacy_policy_config set active_notice_version = '2026-12-16' where id");
      await expect(db.exec(sql)).rejects.toThrow("Unexpected active privacy notice.");
      await db.exec("rollback;");

      await db.exec("update private.privacy_policy_config set active_notice_version = '2026-12-31' where id");
      await db.exec("update private.beta_settings set email_notice_version = '2026-12-16' where id");
      await expect(db.exec(sql)).rejects.toThrow("Unexpected email notice.");
      await db.exec("rollback;");

      await db.exec("update private.beta_settings set email_notice_version = '2026-12-31' where id");
      await db.exec(sql);
      const active = async () =>
        (await db.query(
          `select private.active_privacy_notice_version() as notice, email_notice_version as email
           from private.beta_settings where id`,
        )).rows;
      expect(await active()).toEqual([{ notice: PRIVACY_NOTICE_VERSION, email: PRIVACY_NOTICE_VERSION }]);

      const runbook = await readFile("../docs/planning/jan-2027-launch-runbook.md", "utf8");
      const rollback = /<!-- notice-rollback-2027-01-02 -->\s*```sql\s*([\s\S]*?)```/.exec(runbook)![1]!;
      await db.exec(rollback);
      expect(await active()).toEqual([{ notice: NOTICE, email: NOTICE }]);
      await db.exec(
        rollback
          .replaceAll(NOTICE, "swap")
          .replaceAll(PRIVACY_NOTICE_VERSION, NOTICE)
          .replaceAll("swap", PRIVACY_NOTICE_VERSION),
      );
      expect(await active()).toEqual([{ notice: PRIVACY_NOTICE_VERSION, email: PRIVACY_NOTICE_VERSION }]);
    } finally {
      await db.close();
    }
  }, 90000);
});
