-- V5 public launch controls: active privacy notice configuration, semester retention
-- metadata and consistency rules, pre-entry informed-consent attestations, class-scoped
-- receipt tracking, post-restore retention/tombstone access boundary, and owner-only
-- maintenance, purge, tombstone-reapplication, and single-student erasure routines.
--
-- PGlite-compatible (no pg_cron, pg_net, or supabase_vault). Scheduled execution lives
-- separately in backend/supabase/retention-cron.sql.
--
-- Legacy pre-V2 migration tests (m2.test.ts, m3.test.ts) deliberately omit V2/V4
-- migrations when exercising historical upgrade paths. Guard gracefully until both
-- public.classes.archived_at and public.beadle_applications exist.
do $v5$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'classes'
      and column_name = 'archived_at'
  ) or to_regclass('public.beadle_applications') is null then
    raise notice 'Skipping V5 public launch controls migration until V2/V4 prerequisites (classes.archived_at and public.beadle_applications) are applied.';
    return;
  end if;

  -- 1. Active privacy notice configuration and authenticated public/private version readers.
  --    Keep schema private and all RPCs strictly inaccessible to anon.
  execute $ddl$
    create table if not exists private.privacy_policy_config (
      id boolean primary key default true check (id),
      active_notice_version text not null default '2026-12-02'
        check (length(btrim(active_notice_version)) between 1 and 40),
      updated_at timestamptz not null default now()
    );
    insert into private.privacy_policy_config (id, active_notice_version)
    values (true, '2026-12-02')
    on conflict (id) do nothing;
    alter table private.privacy_policy_config enable row level security;
    revoke all on private.privacy_policy_config from public, anon, authenticated;

    create or replace function private.active_privacy_notice_version()
    returns text language sql stable security definer set search_path = '' as $$
      select coalesce(
        (select btrim(active_notice_version) from private.privacy_policy_config where id = true),
        '2026-12-02'
      );
    $$;
    revoke all on function private.active_privacy_notice_version() from public, anon, authenticated;
    grant execute on function private.active_privacy_notice_version() to authenticated;

    create or replace function public.active_privacy_notice_version()
    returns text language sql stable security invoker set search_path = '' as $$
      select private.active_privacy_notice_version();
    $$;
    revoke all on function public.active_privacy_notice_version() from public, anon, authenticated;
    grant execute on function public.active_privacy_notice_version() to authenticated;
  $ddl$;

  -- 2. Semester retention & course-hours columns on public.classes, pure deletion-date
  --    calculation helper, and classes_retention_consistency invariant.
  --    Existing pre-V5 classes are preserved on the 'synthetic_beta' path without
  --    fabricated semester dates; newly created classes default to 'real'.
  execute $ddl$
    create or replace function private.compute_class_delete_after(p_end_month date)
    returns date language sql immutable strict set search_path = '' as $$
      select (date_trunc('month', p_end_month::timestamp) + interval '4 months' - interval '1 day')::date;
    $$;
    revoke all on function private.compute_class_delete_after(date) from public, anon, authenticated;

    create or replace function private.parse_term_month(p_val jsonb)
    returns date language plpgsql immutable set search_path = '' as $$
    declare
      v_raw text;
      v_year integer;
      v_month integer;
    begin
      if p_val is null or jsonb_typeof(p_val) <> 'string' then
        return null;
      end if;
      v_raw := btrim(p_val #>> '{}');
      if v_raw !~ '^\d{4}-(0[1-9]|1[0-2])(-01)?$' then
        return null;
      end if;
      v_year := substring(v_raw from 1 for 4)::integer;
      v_month := substring(v_raw from 6 for 2)::integer;
      if v_year not between 2024 and 2100 then
        return null;
      end if;
      return make_date(v_year, v_month, 1);
    end;
    $$;
    revoke all on function private.parse_term_month(jsonb) from public, anon, authenticated;
  $ddl$;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'classes'
      and column_name = 'record_kind'
  ) then
    execute $ddl$
      alter table public.classes add column record_kind text;
      update public.classes set record_kind = 'synthetic_beta' where record_kind is null;
      alter table public.classes
        alter column record_kind set default 'real',
        alter column record_kind set not null;
    $ddl$;
  end if;

  execute $ddl$
    alter table public.classes
      add column if not exists term_start_month date,
      add column if not exists term_end_month date,
      add column if not exists delete_after date,
      add column if not exists total_course_minutes integer;

    alter table public.classes
      drop constraint if exists classes_record_kind_check,
      add constraint classes_record_kind_check
        check (record_kind in ('synthetic_beta', 'real')),
      drop constraint if exists classes_term_start_month_check,
      add constraint classes_term_start_month_check
        check (term_start_month is null or extract(day from term_start_month) = 1),
      drop constraint if exists classes_term_end_month_check,
      add constraint classes_term_end_month_check
        check (term_end_month is null or extract(day from term_end_month) = 1),
      drop constraint if exists classes_total_course_minutes_check,
      add constraint classes_total_course_minutes_check
        check (total_course_minutes is null or total_course_minutes between 60 and 30000),
      drop constraint if exists classes_retention_consistency,
      add constraint classes_retention_consistency check (
        (record_kind = 'synthetic_beta' and term_start_month is null and term_end_month is null and delete_after is null)
        or (
          record_kind = 'real'
          and term_start_month is not null and term_end_month is not null and delete_after is not null
          and extract(day from term_start_month) = 1 and extract(day from term_end_month) = 1
          and term_end_month >= term_start_month
          and term_end_month <= (term_start_month + interval '11 months')::date
          and delete_after = (date_trunc('month', term_end_month::timestamp) + interval '4 months' - interval '1 day')::date
        )
      );

    create index if not exists classes_real_delete_after
      on public.classes(delete_after, id)
      where record_kind = 'real';
  $ddl$;

  -- 3. Pre-entry informed-consent attestations, receipt class_id tracking, tombstones,
  --    and non-identifiable retention audit log.
  execute $ddl$
    create table if not exists public.class_consent_attestations (
      id uuid primary key default gen_random_uuid(),
      class_id uuid not null references public.classes(id),
      beadle_id uuid not null references auth.users(id),
      operation text not null check (operation in ('create_class', 'add_roster')),
      notice_version text not null check (length(btrim(notice_version)) between 1 and 40),
      roster_count integer not null check (roster_count >= 0),
      operation_id uuid not null,
      confirmed_at timestamptz not null default now()
    );
    create index if not exists class_consent_attestations_by_class
      on public.class_consent_attestations(class_id, confirmed_at);
    alter table public.class_consent_attestations enable row level security;
    revoke all on public.class_consent_attestations from public, anon, authenticated;
    grant select on public.class_consent_attestations to authenticated;

    alter table public.mutation_receipts
      add column if not exists class_id uuid;
    create index if not exists mutation_receipts_by_class
      on public.mutation_receipts(class_id)
      where class_id is not null;

    update public.mutation_receipts r
      set class_id = coalesce(
        case
          when (r.result->'session'->>'class_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            then (r.result->'session'->>'class_id')::uuid
          else null
        end,
        (
          select a.class_id
          from public.audit_events a
          where a.actor_id = r.actor_id
            and a.details->>'operation_id' = r.operation_id::text
            and a.class_id is not null
          limit 1
        ),
        (
          select c.id
          from public.classes c
          where r.operation = 'm3_set_contact'
            and (r.result->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and c.id = (r.result->>'id')::uuid
          limit 1
        ),
        (
          select e.class_id
          from public.enrollments e
          where r.operation = 'm3_set_eligibility'
            and (r.result->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            and e.id = (r.result->>'id')::uuid
          limit 1
        )
      )
      where r.class_id is null;

    create table if not exists private.deleted_class_tombstones (
      class_id uuid primary key,
      reason text not null check (length(btrim(reason)) between 1 and 500),
      scheduled_delete_after date,
      deleted_at timestamptz not null default now()
    );
    alter table private.deleted_class_tombstones enable row level security;
    revoke all on private.deleted_class_tombstones from public, anon, authenticated;

    create table if not exists private.class_retention_log (
      id uuid primary key default gen_random_uuid(),
      class_id uuid not null,
      action text not null check (action in (
        'purge_expired',
        'purge_failed',
        'owner_term_correction',
        'owner_student_erasure',
        'tombstone_reapplied'
      )),
      scheduled_delete_after date,
      details jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now()
    );
    create index if not exists class_retention_log_by_class
      on private.class_retention_log(class_id, created_at desc);
    alter table private.class_retention_log enable row level security;
    revoke all on private.class_retention_log from public, anon, authenticated;
  $ddl$;

  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute $ddl$
      revoke all on private.privacy_policy_config from service_role;
      revoke all on private.deleted_class_tombstones from service_role;
      revoke all on private.class_retention_log from service_role;
      revoke all on public.class_consent_attestations from service_role;
    $ddl$;
  end if;

  -- 4. Retention access boundary (post-restore safety): expired or tombstoned classes
  --    immediately stop being served across RLS, class_summaries, m2_command, and m3_workspace.
  execute $ddl$
    create or replace function private.class_is_accessible(p_class uuid)
    returns boolean language sql stable security definer set search_path = '' as $$
      select exists (
        select 1
        from public.classes c
        where c.id = p_class
          and (
            c.record_kind <> 'real'
            or c.delete_after > (clock_timestamp() at time zone 'Asia/Manila')::date
          )
      ) and not exists (
        select 1
        from private.deleted_class_tombstones t
        where t.class_id = p_class
      );
    $$;
    revoke all on function private.class_is_accessible(uuid) from public, anon, authenticated;
    grant execute on function private.class_is_accessible(uuid) to authenticated;

    create or replace function private.m2_is_manager(p_class uuid)
    returns boolean language sql stable security definer set search_path = '' as $$
      select private.current_user_is_eligible()
        and private.manager_access_for_caller()
        and private.class_is_accessible(p_class)
        and exists (
          select 1
          from public.classes c
          join public.pilot_beadles b on b.user_id = c.main_beadle_id
          where c.id = p_class
            and c.main_beadle_id = (select auth.uid())
            and b.enabled
        );
    $$;
    revoke all on function private.m2_is_manager(uuid) from public, anon, authenticated;
    grant execute on function private.m2_is_manager(uuid) to authenticated;

    create or replace function private.m2_is_member(p_class uuid)
    returns boolean language sql stable security definer set search_path = '' as $$
      select private.current_user_is_eligible()
        and private.class_is_accessible(p_class)
        and exists (
          select 1
          from public.class_memberships m
          where m.class_id = p_class
            and m.user_id = (select auth.uid())
            and m.state = 'active'
            and (m.role = 'student' or private.m2_is_manager(p_class))
        );
    $$;
    revoke all on function private.m2_is_member(uuid) from public, anon, authenticated;
    grant execute on function private.m2_is_member(uuid) to authenticated;

    drop policy if exists manager_attestations on public.class_consent_attestations;
    create policy manager_attestations on public.class_consent_attestations
      for select to authenticated
      using (private.m2_is_manager(class_id));

    drop policy if exists own_or_managed_membership on public.class_memberships;
    create policy own_or_managed_membership on public.class_memberships
      for select to authenticated
      using (
        (select private.current_user_is_eligible())
        and private.class_is_accessible(class_id)
        and (user_id = (select auth.uid()) or private.m2_is_manager(class_id))
      );

    drop policy if exists own_or_managed_request on public.join_requests;
    create policy own_or_managed_request on public.join_requests
      for select to authenticated
      using (
        (select private.current_user_is_eligible())
        and private.class_is_accessible(class_id)
        and (user_id = (select auth.uid()) or private.m2_is_manager(class_id))
      );

    create or replace function private.class_summaries()
    returns jsonb language sql stable security definer set search_path = '' as $$
      select case
        when (select auth.uid()) is null or not (select private.current_user_is_eligible()) then
          '[]'::jsonb
        else
          coalesce(
            (
              select jsonb_agg(
                case
                  when private.m2_is_manager(c.id) then
                    jsonb_build_object(
                      'class_id', c.id,
                      'role', 'manager',
                      'student_count', (
                        select count(*)::integer
                        from public.enrollments e
                        where e.class_id = c.id and e.removed_at is null
                      ),
                      'pending_requests', (
                        select count(*)::integer
                        from public.join_requests r
                        where r.class_id = c.id and r.state = 'pending'
                      ),
                      'present', null,
                      'absent', null,
                      'late', null
                    )
                  else
                    jsonb_build_object(
                      'class_id', c.id,
                      'role', 'student',
                      'student_count', null,
                      'pending_requests', null,
                      'present', coalesce((
                        select count(*)::integer
                        from public.attendance_records ar
                        join public.class_sessions s on s.id = ar.session_id and s.class_id = ar.class_id
                        join public.enrollments e on e.id = ar.enrollment_id and e.class_id = ar.class_id
                        where ar.class_id = c.id
                          and s.state = 'published'
                          and s.scheduled_start <= clock_timestamp()
                          and e.linked_user_id = (select auth.uid())
                          and ar.mark = 'P'
                      ), 0),
                      'absent', coalesce((
                        select count(*)::integer
                        from public.attendance_records ar
                        join public.class_sessions s on s.id = ar.session_id and s.class_id = ar.class_id
                        join public.enrollments e on e.id = ar.enrollment_id and e.class_id = ar.class_id
                        where ar.class_id = c.id
                          and s.state = 'published'
                          and s.scheduled_start <= clock_timestamp()
                          and e.linked_user_id = (select auth.uid())
                          and ar.mark = 'A'
                      ), 0),
                      'late', coalesce((
                        select count(*)::integer
                        from public.attendance_records ar
                        join public.class_sessions s on s.id = ar.session_id and s.class_id = ar.class_id
                        join public.enrollments e on e.id = ar.enrollment_id and e.class_id = ar.class_id
                        where ar.class_id = c.id
                          and s.state = 'published'
                          and s.scheduled_start <= clock_timestamp()
                          and e.linked_user_id = (select auth.uid())
                          and ar.mark = 'L'
                      ), 0)
                    )
                end
                order by c.created_at, c.id
              )
              from public.classes c
              join public.class_memberships m
                on m.class_id = c.id
                and m.user_id = (select auth.uid())
                and m.state = 'active'
                and (m.role = 'student' or private.m2_is_manager(c.id))
              where private.class_is_accessible(c.id)
            ),
            '[]'::jsonb
          )
      end;
    $$;
    revoke all on function private.class_summaries() from public, anon, authenticated;
    grant execute on function private.class_summaries() to authenticated;
  $ddl$;

  -- 5. Update private.m2_command_impl and private.m2_command_unmetered for V5 consent
  --    attestation, active notice version checks, semester retention months, optional
  --    total_course_minutes, withdrawal unlinking, and class-scoped receipts.
  execute $ddl$
    create or replace function private.m2_command_impl(p_action text, p_input jsonb)
    returns jsonb language plpgsql security definer set search_path = '' as $$
    declare
      actor uuid := auth.uid();
      op uuid;
      fingerprint text;
      receipt public.mutation_receipts%rowtype;
      c public.classes%rowtype;
      inv public.class_invites%rowtype;
      req public.join_requests%rowtype;
      enrollment public.enrollments%rowtype;
      result jsonb;
      cid uuid;
      entity uuid;
      last_day date;
      manila_today date;
      changes jsonb := '{}'::jsonb;
      names text[];
      ids uuid[];
      hours integer;
      allowed text[];
      is_v3 boolean;
      derived_term text;
      v_semester text;
      v_school_year text;
      v_units numeric(3,1);
      v_beadle_name text;
      pat_elem jsonb;
      pat_idx integer;
      pat_days smallint[];
      pat_start time;
      pat_end time;
      norm_code text;
      inv_code_hash text;
      contact_elem jsonb;
      contact_idx integer;
      contact_kind text;
      contact_value text;
      contact_visible boolean;
      v_notice text;
      v_active_notice text;
      v_start_month date;
      v_end_month date;
      v_delete_after date;
      v_has_course_minutes boolean := false;
      v_total_course_minutes integer := null;
      v_linked_user_id uuid;
      has_history boolean;
      v_applicant_email text;
      v_applicant_name text;
      v_referral text;
    begin
      if actor is null or not private.current_user_is_eligible() then
        raise exception using errcode = '42501', message = 'University Google access required.';
      end if;
      allowed := case p_action
        when 'create_class' then array[
          'title','code','section','term','semester','school_year','units','patterns',
          'names','verified','beadle_name','term_start_month','term_end_month',
          'total_course_minutes','consent_attested','notice_version'
        ]
        when 'edit_class' then array[
          'class_id','revision','title','code','section','term','semester',
          'school_year','units','patterns','total_course_minutes'
        ]
        when 'archive_class' then array['class_id','revision']
        when 'rename_enrollment' then array['class_id','enrollment_id','roster_revision','roster_name']
        when 'end_enrollment' then array['class_id','enrollment_id','roster_revision','eligible_until','reason']
        when 'remove_enrollment' then array['class_id','enrollment_id','roster_revision']
        when 'add_roster' then array['class_id','names','consent_attested','notice_version']
        when 'create_invite' then array['class_id','token','expires_hours','code']
        when 'revoke_invite' then array['invite_id']
        when 'request_join' then array['token','code','roster_name']
        when 'review_join' then array['request_id','enrollment_id','decision','revision']
        when 'set_contacts' then array['contacts']
        when 'accept_privacy' then array['notice_version']
        when 'submit_beadle_application' then array['applicant_name','referral_source','notice_version']
        else null end;
      if allowed is null or jsonb_typeof(p_input) is distinct from 'object'
        or not (p_input ? 'operation_id') or octet_length(p_input::text) > 24000 then
        raise exception using errcode = '22023', message = 'Invalid command.';
      end if;
      if exists (select 1 from jsonb_object_keys(p_input) k where k <> 'operation_id' and not k = any(allowed)) then
        raise exception using errcode = '22023', message = 'Unexpected command fields.';
      end if;
      op := (p_input->>'operation_id')::uuid;
      if op is null then raise exception using errcode = '22023', message = 'Operation ID required.'; end if;
      fingerprint := encode(sha256(convert_to((p_input - 'operation_id')::text, 'UTF8')), 'hex');

      perform pg_advisory_xact_lock(7726002);
      select * into receipt from public.mutation_receipts where actor_id = actor and operation_id = op;
      if found then
        if receipt.operation <> p_action or receipt.input_hash <> fingerprint then
          raise exception using errcode = '23505', message = 'Operation ID already used for different input.';
        end if;
        return receipt.result;
      end if;

      v_active_notice := private.active_privacy_notice_version();

      if p_action = 'create_class' then
        if not private.manager_access_for_caller() then
          raise exception using errcode = '42501', message = 'Beadle approvals are currently closed during review.';
        end if;
        if not exists(select 1 from public.pilot_beadles where user_id = actor and enabled) then
          raise exception using errcode = '42501', message = 'Main-beadle permission required.';
        end if;
        if (select count(*) from public.classes where main_beadle_id = actor and archived_at is null) >= 10 then
          raise exception using errcode = '23514', message = 'Class limit reached.';
        end if;
        if exists(select 1 from unnest(array['title','code','section']) k where jsonb_typeof(p_input->k) is distinct from 'string') then
          raise exception using errcode = '22023', message = 'Class fields must be text.';
        end if;

        -- V5 consent attestation, active notice version, semester bounds, and course hours
        -- are enforced across BOTH the V3/V4 wizard path and the legacy non-V3 path.
        if p_input->'consent_attested' is distinct from 'true'::jsonb then
          raise exception using errcode = '22023',
            message = 'Confirm that you obtained informed consent from each listed classmate before saving.';
        end if;
        if jsonb_typeof(p_input->'notice_version') is distinct from 'string'
          or btrim(p_input->>'notice_version') is distinct from v_active_notice then
          raise exception using errcode = '22023',
            message = 'Please review the latest privacy notice before continuing.';
        end if;
        v_notice := btrim(p_input->>'notice_version');

        v_start_month := private.parse_term_month(p_input->'term_start_month');
        v_end_month := private.parse_term_month(p_input->'term_end_month');
        if v_start_month is null or v_end_month is null
          or v_end_month < v_start_month
          or v_end_month > (v_start_month + interval '11 months')::date then
          raise exception using errcode = '22023',
            message = 'Enter valid semester start and end months (up to 12 months apart).';
        end if;
        v_delete_after := private.compute_class_delete_after(v_end_month);

        v_total_course_minutes := null;
        if (p_input ? 'total_course_minutes') and jsonb_typeof(p_input->'total_course_minutes') is distinct from 'null' then
          if jsonb_typeof(p_input->'total_course_minutes') is distinct from 'number'
            or not coalesce((p_input->>'total_course_minutes') ~ '^\d{1,5}$', false) then
            raise exception using errcode = '22023',
              message = 'Total course hours must be between 1 and 500 hours.';
          end if;
          v_total_course_minutes := (p_input->>'total_course_minutes')::integer;
          if v_total_course_minutes not between 60 and 30000 then
            raise exception using errcode = '22023',
              message = 'Total course hours must be between 1 and 500 hours.';
          end if;
        end if;

        is_v3 := (p_input ? 'semester') or (p_input ? 'school_year') or (p_input ? 'units')
          or (p_input ? 'patterns') or (p_input ? 'names') or (p_input ? 'verified');

        if not is_v3 then
          if jsonb_typeof(p_input->'term') is distinct from 'string' then
            raise exception using errcode = '22023', message = 'Class fields must be text.';
          end if;
          insert into public.classes(
            main_beadle_id, title, code, section, term,
            record_kind, term_start_month, term_end_month, delete_after, total_course_minutes
          ) values (
            actor, btrim(p_input->>'title'), btrim(p_input->>'code'), btrim(p_input->>'section'),
            btrim(p_input->>'term'),
            'real', v_start_month, v_end_month, v_delete_after, v_total_course_minutes
          ) returning * into c;
          cid := c.id;
          entity := c.id;
          insert into public.class_memberships(class_id, user_id, role, approved_by)
            values(cid, actor, 'main_beadle', actor);
          insert into public.class_consent_attestations(
            class_id, beadle_id, operation, notice_version, roster_count, operation_id, confirmed_at
          ) values (
            cid, actor, 'create_class', v_notice, 0, op, now()
          );
          result := jsonb_build_object('id', cid, 'delete_after', v_delete_after);
        else
          if p_input->'verified' is distinct from 'true'::jsonb then
            raise exception using errcode = '22023', message = 'Verify the class list before creating the class.';
          end if;
          if jsonb_typeof(p_input->'semester') is distinct from 'string'
            or p_input->>'semester' not in ('first', 'second', 'intersession')
            or jsonb_typeof(p_input->'school_year') is distinct from 'string'
            or not coalesce(btrim(p_input->>'school_year') ~ '^\d{4}-\d{4}$', false)
            or jsonb_typeof(p_input->'units') is distinct from 'number'
            or not coalesce((p_input->>'units') ~ '^\d{1,2}(\.\d)?$', false)
            or (p_input->>'units')::numeric < 0.5
            or (p_input->>'units')::numeric > 12 then
            raise exception using errcode = '22023', message = 'Invalid class details.';
          end if;
          v_semester := p_input->>'semester';
          v_school_year := btrim(p_input->>'school_year');
          v_units := (p_input->>'units')::numeric(3,1);
          derived_term := case v_semester
            when 'first' then 'First semester '
            when 'second' then 'Second semester '
            when 'intersession' then 'Intersession '
          end || v_school_year;

          if jsonb_typeof(p_input->'patterns') is distinct from 'array'
            or jsonb_array_length(p_input->'patterns') not between 1 and 7 then
            raise exception using errcode = '22023', message = 'Invalid schedule pattern.';
          end if;
          if jsonb_typeof(p_input->'names') is distinct from 'array'
            or jsonb_array_length(p_input->'names') not between 1 and 100
            or exists(
              select 1 from jsonb_array_elements(p_input->'names') n
              where jsonb_typeof(n) <> 'string' or length(btrim(n#>>'{}')) not between 1 and 120
            ) then
            raise exception using errcode = '22023', message = 'Review 1 to 100 names, each at most 120 characters.';
          end if;
          select array_agg(btrim(n)) into names from jsonb_array_elements_text(p_input->'names') n;

          v_beadle_name := null;
          if p_input ? 'beadle_name' and jsonb_typeof(p_input->'beadle_name') is distinct from 'null' then
            if jsonb_typeof(p_input->'beadle_name') is distinct from 'string'
              or length(btrim(p_input->>'beadle_name')) not between 1 and 120 then
              raise exception using errcode = '22023', message = 'Invalid class details.';
            end if;
            v_beadle_name := btrim(p_input->>'beadle_name');
            if cardinality(names) + 1 > 100 then
              raise exception using errcode = '23514', message = 'Class roster limit is 100 entries.';
            end if;
          end if;

          insert into public.classes(
            main_beadle_id, title, code, section, term, semester, school_year, units, roster_verified_at,
            record_kind, term_start_month, term_end_month, delete_after, total_course_minutes
          ) values (
            actor, btrim(p_input->>'title'), btrim(p_input->>'code'), btrim(p_input->>'section'),
            derived_term, v_semester, v_school_year, v_units, now(),
            'real', v_start_month, v_end_month, v_delete_after, v_total_course_minutes
          ) returning * into c;
          cid := c.id;
          entity := c.id;
          insert into public.class_memberships(class_id, user_id, role, approved_by)
            values(cid, actor, 'main_beadle', actor);

          pat_idx := 0;
          for pat_elem in select value from jsonb_array_elements(p_input->'patterns') loop
            if jsonb_typeof(pat_elem) is distinct from 'object'
              or exists(select 1 from jsonb_object_keys(pat_elem) k where k not in ('weekdays', 'start_time', 'end_time'))
              or jsonb_typeof(pat_elem->'weekdays') is distinct from 'array'
              or jsonb_array_length(pat_elem->'weekdays') < 1
              or exists(
                select 1 from jsonb_array_elements(pat_elem->'weekdays') w
                where jsonb_typeof(w) <> 'number' or not coalesce((w#>>'{}') ~ '^[1-7]$', false)
              )
              or jsonb_typeof(pat_elem->'start_time') is distinct from 'string'
              or jsonb_typeof(pat_elem->'end_time') is distinct from 'string' then
              raise exception using errcode = '22023', message = 'Invalid schedule pattern.';
            end if;
            select array_agg((w#>>'{}')::smallint) into pat_days from jsonb_array_elements(pat_elem->'weekdays') w;
            pat_start := (pat_elem->>'start_time')::time;
            pat_end := (pat_elem->>'end_time')::time;
            if pat_start is null or pat_end is null or pat_start >= '24:00'::time or pat_end >= '24:00'::time or pat_end <= pat_start then
              raise exception using errcode = '22023', message = 'Invalid schedule pattern.';
            end if;
            insert into public.class_schedule_patterns(class_id, weekdays, start_time, end_time, position)
              values(cid, pat_days, pat_start, pat_end, pat_idx::smallint);
            pat_idx := pat_idx + 1;
          end loop;

          if v_beadle_name is not null then
            insert into public.enrollments(class_id, roster_name, linked_user_id)
              values (cid, v_beadle_name, actor);
          end if;
          insert into public.enrollments(class_id, roster_name)
            select cid, unnest(names);

          insert into public.class_consent_attestations(
            class_id, beadle_id, operation, notice_version, roster_count, operation_id, confirmed_at
          ) values (
            cid,
            actor,
            'create_class',
            v_notice,
            coalesce(cardinality(names), 0) + case when v_beadle_name is not null then 1 else 0 end,
            op,
            now()
          );

          result := jsonb_build_object('id', cid, 'delete_after', v_delete_after);
        end if;

      elsif p_action in ('edit_class','archive_class','rename_enrollment','end_enrollment','remove_enrollment','add_roster','create_invite') then
        cid := (p_input->>'class_id')::uuid;
        if not private.m2_is_manager(cid) then
          raise exception using errcode = '42501', message = 'Class management permission required.';
        end if;
        select * into c from public.classes where id = cid for update;
        if c.archived_at is not null then
          raise exception using errcode = '22023', message = 'This class is archived.';
        end if;

        if p_action in ('edit_class', 'archive_class') then
          if (p_input->>'revision')::integer is distinct from c.revision then
            raise exception using errcode = '40001', message = 'Class details changed. Refresh before saving.';
          end if;
          if p_action = 'archive_class' then
            if exists(select 1 from public.class_sessions where class_id = cid and state = 'draft') then
              raise exception using errcode = '23514', message = 'Publish or cancel draft meetings before archiving.';
            end if;
            update public.classes set archived_at = now(), pilot_slot = null, revision = revision + 1
              where id = cid returning * into c;
            update public.class_invites set revoked_at = now() where class_id = cid and revoked_at is null;
            update public.join_requests
              set state = 'denied', revision = revision + 1, reviewed_at = now(), reviewed_by = actor
              where class_id = cid and state = 'pending';
          else
            if exists(select 1 from unnest(array['title','code','section']) k where jsonb_typeof(p_input->k) is distinct from 'string') then
              raise exception using errcode = '22023', message = 'Class fields must be text.';
            end if;

            v_has_course_minutes := (p_input ? 'total_course_minutes');
            if v_has_course_minutes then
              if jsonb_typeof(p_input->'total_course_minutes') = 'null' then
                v_total_course_minutes := null;
              else
                if jsonb_typeof(p_input->'total_course_minutes') is distinct from 'number'
                  or not coalesce((p_input->>'total_course_minutes') ~ '^\d{1,5}$', false) then
                  raise exception using errcode = '22023',
                    message = 'Total course hours must be between 1 and 500 hours.';
                end if;
                v_total_course_minutes := (p_input->>'total_course_minutes')::integer;
                if v_total_course_minutes not between 60 and 30000 then
                  raise exception using errcode = '22023',
                    message = 'Total course hours must be between 1 and 500 hours.';
                end if;
              end if;
            end if;

            is_v3 := (p_input ? 'semester') or (p_input ? 'school_year') or (p_input ? 'units') or (p_input ? 'patterns');
            if not is_v3 then
              if jsonb_typeof(p_input->'term') is distinct from 'string' then
                raise exception using errcode = '22023', message = 'Class fields must be text.';
              end if;
              update public.classes
                set title = btrim(p_input->>'title'),
                    code = btrim(p_input->>'code'),
                    section = btrim(p_input->>'section'),
                    term = btrim(p_input->>'term'),
                    total_course_minutes = case
                      when v_has_course_minutes then v_total_course_minutes
                      else total_course_minutes
                    end,
                    revision = revision + 1
                where id = cid returning * into c;
            else
              if jsonb_typeof(p_input->'semester') is distinct from 'string'
                or p_input->>'semester' not in ('first', 'second', 'intersession')
                or jsonb_typeof(p_input->'school_year') is distinct from 'string'
                or not coalesce(btrim(p_input->>'school_year') ~ '^\d{4}-\d{4}$', false)
                or jsonb_typeof(p_input->'units') is distinct from 'number'
                or not coalesce((p_input->>'units') ~ '^\d{1,2}(\.\d)?$', false)
                or (p_input->>'units')::numeric < 0.5
                or (p_input->>'units')::numeric > 12 then
                raise exception using errcode = '22023', message = 'Invalid class details.';
              end if;
              if jsonb_typeof(p_input->'patterns') is distinct from 'array'
                or jsonb_array_length(p_input->'patterns') not between 1 and 7 then
                raise exception using errcode = '22023', message = 'Invalid schedule pattern.';
              end if;
              v_semester := p_input->>'semester';
              v_school_year := btrim(p_input->>'school_year');
              v_units := (p_input->>'units')::numeric(3,1);
              derived_term := case v_semester
                when 'first' then 'First semester '
                when 'second' then 'Second semester '
                when 'intersession' then 'Intersession '
              end || v_school_year;

              update public.classes
                set title = btrim(p_input->>'title'),
                    code = btrim(p_input->>'code'),
                    section = btrim(p_input->>'section'),
                    term = derived_term,
                    semester = v_semester,
                    school_year = v_school_year,
                    units = v_units,
                    total_course_minutes = case
                      when v_has_course_minutes then v_total_course_minutes
                      else total_course_minutes
                    end,
                    revision = revision + 1
                where id = cid returning * into c;

              delete from public.class_schedule_patterns where class_id = cid;
              pat_idx := 0;
              for pat_elem in select value from jsonb_array_elements(p_input->'patterns') loop
                if jsonb_typeof(pat_elem) is distinct from 'object'
                  or exists(select 1 from jsonb_object_keys(pat_elem) k where k not in ('weekdays', 'start_time', 'end_time'))
                  or jsonb_typeof(pat_elem->'weekdays') is distinct from 'array'
                  or jsonb_array_length(pat_elem->'weekdays') < 1
                  or exists(
                    select 1 from jsonb_array_elements(pat_elem->'weekdays') w
                    where jsonb_typeof(w) <> 'number' or not coalesce((w#>>'{}') ~ '^[1-7]$', false)
                  )
                  or jsonb_typeof(pat_elem->'start_time') is distinct from 'string'
                  or jsonb_typeof(pat_elem->'end_time') is distinct from 'string' then
                  raise exception using errcode = '22023', message = 'Invalid schedule pattern.';
                end if;
                select array_agg((w#>>'{}')::smallint) into pat_days from jsonb_array_elements(pat_elem->'weekdays') w;
                pat_start := (pat_elem->>'start_time')::time;
                pat_end := (pat_elem->>'end_time')::time;
                if pat_start is null or pat_end is null or pat_start >= '24:00'::time or pat_end >= '24:00'::time or pat_end <= pat_start then
                  raise exception using errcode = '22023', message = 'Invalid schedule pattern.';
                end if;
                insert into public.class_schedule_patterns(class_id, weekdays, start_time, end_time, position)
                  values(cid, pat_days, pat_start, pat_end, pat_idx::smallint);
                pat_idx := pat_idx + 1;
              end loop;
            end if;
          end if;
          entity := cid;
          result := jsonb_build_object('id', cid, 'revision', c.revision);

        elsif p_action in ('rename_enrollment', 'end_enrollment', 'remove_enrollment') then
          if (p_input->>'roster_revision')::integer is distinct from c.roster_revision then
            raise exception using errcode = '40001', message = 'Roster changed. Refresh before saving.';
          end if;
          select * into enrollment from public.enrollments
            where class_id = cid and id = (p_input->>'enrollment_id')::uuid for update;
          if not found then
            raise exception using errcode = '22023', message = 'Enrollment unavailable for linking.';
          end if;
          entity := enrollment.id;
          if p_action = 'rename_enrollment' then
            if jsonb_typeof(p_input->'roster_name') is distinct from 'string'
              or length(btrim(p_input->>'roster_name')) not between 1 and 120 then
              raise exception using errcode = '22023', message = 'Enter your roster name.';
            end if;
            update public.enrollments set roster_name = btrim(p_input->>'roster_name') where id = entity;
            select roster_revision into c.roster_revision from public.classes where id = cid;
            result := jsonb_build_object('id', entity, 'revision', c.roster_revision);
          elsif p_action = 'end_enrollment' then
            last_day := (p_input->>'eligible_until')::date;
            if last_day is null or not isfinite(last_day) or last_day < enrollment.eligible_from
              or (enrollment.eligible_until is not null and last_day >= enrollment.eligible_until) then
              raise exception using errcode = '22023', message = 'Last eligible date must fall within the current enrollment dates.';
            end if;
            if jsonb_typeof(p_input->'reason') is distinct from 'string'
              or length(btrim(p_input->>'reason')) not between 1 and 500 then
              raise exception using errcode = '22023', message = 'Invalid class action input. Review the fields before retrying.';
            end if;
            update public.enrollments set eligible_until = last_day where id = entity;
            changes := jsonb_build_object(
              'before', enrollment.eligible_until, 'last_eligible_date', last_day,
              'reason', btrim(p_input->>'reason')
            );
            select roster_revision into c.roster_revision from public.classes where id = cid;
            result := jsonb_build_object('id', entity, 'revision', c.roster_revision);
          else
            if enrollment.removed_at is not null then
              raise exception using errcode = '22023', message = 'Enrollment already removed.';
            end if;
            v_linked_user_id := enrollment.linked_user_id;
            has_history := exists(
              select 1 from public.session_roster
              where class_id = cid and enrollment_id = entity
            );
            if not has_history then
              update public.join_requests
                set state = 'denied', enrollment_id = null, revision = revision + 1,
                    reviewed_by = actor, reviewed_at = now()
                where class_id = cid
                  and state <> 'denied'
                  and (
                    enrollment_id = entity
                    or (v_linked_user_id is not null and user_id = v_linked_user_id)
                  );
              delete from public.enrollments where id = entity;
              if v_linked_user_id is not null and v_linked_user_id <> c.main_beadle_id then
                delete from public.class_memberships
                  where class_id = cid and user_id = v_linked_user_id and role = 'student';
              end if;
              changes := jsonb_build_object('mode', 'deleted', 'roster_name', enrollment.roster_name);
            else
              manila_today := (clock_timestamp() at time zone 'Asia/Manila')::date;
              last_day := least(coalesce(enrollment.eligible_until, manila_today), manila_today - 1);
              if last_day < enrollment.eligible_from then
                last_day := enrollment.eligible_from;
              end if;
              update public.join_requests
                set state = 'denied', enrollment_id = null, revision = revision + 1,
                    reviewed_by = actor, reviewed_at = now()
                where class_id = cid
                  and state <> 'denied'
                  and (
                    enrollment_id = entity
                    or (v_linked_user_id is not null and user_id = v_linked_user_id)
                  );
              update public.enrollments
                set removed_at = now(),
                    eligible_until = last_day,
                    linked_user_id = null
                where id = entity;
              if v_linked_user_id is not null and v_linked_user_id <> c.main_beadle_id then
                delete from public.class_memberships
                  where class_id = cid and user_id = v_linked_user_id and role = 'student';
              end if;
              changes := jsonb_build_object(
                'mode', 'removed',
                'before_eligible_until', enrollment.eligible_until,
                'eligible_until', last_day
              );
            end if;
            select roster_revision into c.roster_revision from public.classes where id = cid;
            result := jsonb_build_object(
              'id', entity,
              'state', case when has_history then 'removed' else 'deleted' end,
              'revision', c.roster_revision
            );
          end if;

        elsif p_action = 'add_roster' then
          if p_input->'consent_attested' is distinct from 'true'::jsonb then
            raise exception using errcode = '22023',
              message = 'Confirm that you obtained informed consent from each listed classmate before saving.';
          end if;
          if jsonb_typeof(p_input->'notice_version') is distinct from 'string'
            or btrim(p_input->>'notice_version') is distinct from v_active_notice then
            raise exception using errcode = '22023',
              message = 'Please review the latest privacy notice before continuing.';
          end if;
          v_notice := btrim(p_input->>'notice_version');

          if jsonb_typeof(p_input->'names') is distinct from 'array'
            or jsonb_array_length(p_input->'names') not between 1 and 100
            or exists(select 1 from jsonb_array_elements(p_input->'names') n where jsonb_typeof(n) <> 'string' or length(btrim(n#>>'{}')) not between 1 and 120) then
            raise exception using errcode = '22023', message = 'Review 1 to 100 names, each at most 120 characters.';
          end if;
          select array_agg(btrim(n)) into names from jsonb_array_elements_text(p_input->'names') n;
          if (select count(*) from public.enrollments where class_id = cid and removed_at is null) + cardinality(names) > 100 then
            raise exception using errcode = '23514', message = 'Roster limit is 100 entries.';
          end if;
          with added as (insert into public.enrollments(class_id, roster_name) select cid, unnest(names) returning id)
            select array_agg(id) into ids from added;
          insert into public.class_consent_attestations(
            class_id, beadle_id, operation, notice_version, roster_count, operation_id, confirmed_at
          ) values (
            cid, actor, 'add_roster', v_notice, cardinality(names), op, now()
          );
          entity := cid;
          result := jsonb_build_object('ids', ids);

        else
          -- create_invite
          hours := (p_input->>'expires_hours')::integer;
          if hours is null or hours not between 1 and 168 or not coalesce((p_input->>'token') ~ '^[0-9a-f]{64}$', false) then
            raise exception using errcode = '22023', message = 'Invalid invitation settings.';
          end if;
          inv_code_hash := null;
          if (p_input ? 'code') and jsonb_typeof(p_input->'code') <> 'null' then
            if jsonb_typeof(p_input->'code') is distinct from 'string' then
              raise exception using errcode = '22023', message = 'Invalid invitation settings.';
            end if;
            norm_code := upper(regexp_replace(btrim(p_input->>'code'), '[\s-]+', '', 'g'));
            if not coalesce(norm_code ~ '^[A-Z0-9]{6}$', false) then
              raise exception using errcode = '22023', message = 'Invalid invitation settings.';
            end if;
            inv_code_hash := encode(sha256(convert_to(norm_code, 'UTF8')), 'hex');
            if exists(select 1 from public.class_invites where code_hash = inv_code_hash) then
              raise exception using errcode = '23505', message = 'Class code already in use. Generate a new code.';
            end if;
          end if;
          insert into public.class_invites(class_id, token_hash, code_hash, expires_at, created_by)
            values(cid, encode(sha256(convert_to(p_input->>'token', 'UTF8')), 'hex'), inv_code_hash, now() + make_interval(hours => hours), actor)
            returning * into inv;
          entity := inv.id;
          result := jsonb_build_object('id', inv.id, 'expires_at', inv.expires_at);
        end if;

      elsif p_action = 'revoke_invite' then
        select * into inv from public.class_invites where id = (p_input->>'invite_id')::uuid for update;
        if not found or not private.m2_is_manager(inv.class_id) then
          raise exception using errcode = '42501', message = 'Class management permission required.';
        end if;
        cid := inv.class_id;
        entity := inv.id;
        if exists(select 1 from public.classes where id = cid and archived_at is not null) then
          raise exception using errcode = '22023', message = 'This class is archived.';
        end if;
        update public.class_invites set revoked_at = coalesce(revoked_at, now()) where id = inv.id;
        result := jsonb_build_object('id', inv.id);

      elsif p_action = 'request_join' then
        if (p_input ? 'token') and jsonb_typeof(p_input->'token') <> 'null' then
          if jsonb_typeof(p_input->'token') is distinct from 'string'
            or not coalesce((p_input->>'token') ~ '^[0-9a-f]{64}$', false) then
            raise exception using errcode = '22023', message = 'Invitation unavailable. Ask the main beadle for a new link.';
          end if;
          select * into inv from public.class_invites
            where token_hash = encode(sha256(convert_to(p_input->>'token', 'UTF8')), 'hex')
              and revoked_at is null and expires_at > clock_timestamp();
        elsif (p_input ? 'code') and jsonb_typeof(p_input->'code') <> 'null' then
          if jsonb_typeof(p_input->'code') is distinct from 'string' then
            raise exception using errcode = '22023', message = 'Invitation unavailable. Ask the main beadle for a new link.';
          end if;
          norm_code := upper(regexp_replace(btrim(p_input->>'code'), '[\s-]+', '', 'g'));
          if not coalesce(norm_code ~ '^[A-Z0-9]{6}$', false) then
            raise exception using errcode = '22023', message = 'Invitation unavailable. Ask the main beadle for a new link.';
          end if;
          select * into inv from public.class_invites
            where code_hash = encode(sha256(convert_to(norm_code, 'UTF8')), 'hex')
              and revoked_at is null and expires_at > clock_timestamp();
        else
          raise exception using errcode = '22023', message = 'Invitation unavailable. Ask the main beadle for a new link.';
        end if;
        if not found then
          raise exception using errcode = '22023', message = 'Invitation unavailable. Ask the main beadle for a new link.';
        end if;
        cid := inv.class_id;
        if not private.class_is_accessible(cid) then
          raise exception using errcode = '22023', message = 'This class has reached its scheduled deletion date.';
        end if;
        if exists(select 1 from public.classes where id = cid and archived_at is not null) then
          raise exception using errcode = '22023', message = 'This class is archived.';
        end if;
        if not exists(
          select 1 from public.privacy_consents
          where user_id = actor and notice_version = v_active_notice
        ) then
          raise exception using errcode = '22023', message = 'Review the current privacy notice before joining a class.';
        end if;
        if jsonb_typeof(p_input->'roster_name') is distinct from 'string'
          or length(btrim(coalesce(p_input->>'roster_name', ''))) not between 1 and 120 then
          raise exception using errcode = '22023', message = 'Enter your roster name.';
        end if;
        select * into req from public.join_requests where class_id = cid and user_id = actor;
        if not found then
          if exists(select 1 from public.class_memberships where class_id = cid and user_id = actor and role <> 'main_beadle') then
            raise exception using errcode = '23505', message = 'Account already has class access.';
          end if;
          insert into public.join_requests(class_id, user_id, roster_name)
            values(cid, actor, btrim(p_input->>'roster_name')) returning * into req;
        end if;
        entity := req.id;
        result := jsonb_build_object('id', req.id, 'state', req.state, 'revision', req.revision);

      elsif p_action = 'review_join' then
        select * into req from public.join_requests where id = (p_input->>'request_id')::uuid for update;
        if not found or not private.m2_is_manager(req.class_id) then
          raise exception using errcode = '42501', message = 'Class management permission required.';
        end if;
        cid := req.class_id;
        entity := req.id;
        if exists(select 1 from public.classes where id = cid and archived_at is not null) then
          raise exception using errcode = '22023', message = 'This class is archived.';
        end if;
        if p_input->>'decision' is null or p_input->>'decision' not in ('approved', 'denied') then
          raise exception using errcode = '22023', message = 'Invalid review decision.';
        end if;
        if req.state <> 'pending' then
          if req.state = p_input->>'decision' and req.enrollment_id is not distinct from (p_input->>'enrollment_id')::uuid then
            result := jsonb_build_object('id', req.id, 'state', req.state, 'revision', req.revision);
          else
            raise exception using errcode = '23505', message = 'Request already reviewed.';
          end if;
        else
          if (p_input->>'revision')::integer is distinct from req.revision then
            raise exception using errcode = '40001', message = 'Request changed. Refresh before review.';
          end if;
          if p_input->>'decision' = 'approved' then
            if not exists (
              select 1 from auth.users u join auth.identities i on i.user_id = u.id and i.provider = 'google'
              where u.id = req.user_id and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)
                and lower(u.email) ~ '^[^@[:space:]]+@adnu[.]edu[.]ph$'
                and lower(i.identity_data->>'email') = lower(u.email)
                and i.identity_data->'email_verified' = 'true'::jsonb
                and (u.banned_until is null or u.banned_until <= now())
            ) then
              raise exception using errcode = '42501', message = 'Requester is no longer eligible.';
            end if;
            select * into enrollment from public.enrollments
              where class_id = cid and id = (p_input->>'enrollment_id')::uuid for update;
            if not found or enrollment.linked_user_id is not null or enrollment.removed_at is not null
              or enrollment.eligible_until < (now() at time zone 'Asia/Manila')::date then
              raise exception using errcode = '23505', message = 'Enrollment unavailable for linking.';
            end if;
            if exists(select 1 from public.enrollments where class_id = cid and linked_user_id = req.user_id) then
              raise exception using errcode = '23505', message = 'Account already linked.';
            end if;
            insert into public.class_memberships(class_id, user_id, role, approved_by)
              values(cid, req.user_id, 'student', actor)
              on conflict(class_id, user_id) do nothing;
            update public.enrollments set linked_user_id = req.user_id where id = enrollment.id;
          elsif p_input->>'enrollment_id' is not null then
            raise exception using errcode = '22023', message = 'Denied requests cannot link an enrollment.';
          end if;
          update public.join_requests
            set state = p_input->>'decision', revision = revision + 1,
                enrollment_id = case when p_input->>'decision' = 'approved' then enrollment.id else null end,
                reviewed_by = actor, reviewed_at = now()
            where id = req.id returning * into req;
          result := jsonb_build_object('id', req.id, 'state', req.state, 'revision', req.revision);
        end if;

      elsif p_action = 'set_contacts' then
        if not private.manager_access_for_caller() then
          raise exception using errcode = '42501', message = 'Beadle approvals are currently closed during review.';
        end if;
        if not exists(select 1 from public.pilot_beadles where user_id = actor and enabled) then
          raise exception using errcode = '42501', message = 'Main-beadle permission required.';
        end if;
        if jsonb_typeof(p_input->'contacts') is distinct from 'array' then
          raise exception using errcode = '22023', message = 'Invalid contact entry.';
        end if;
        if jsonb_array_length(p_input->'contacts') > 5 then
          raise exception using errcode = '23514', message = 'You can save at most 5 contacts.';
        end if;
        delete from public.beadle_contacts where user_id = actor;
        contact_idx := 0;
        for contact_elem in select value from jsonb_array_elements(p_input->'contacts') loop
          if jsonb_typeof(contact_elem) is distinct from 'object'
            or exists(select 1 from jsonb_object_keys(contact_elem) k where k not in ('kind', 'value', 'visible'))
            or jsonb_typeof(contact_elem->'kind') is distinct from 'string'
            or jsonb_typeof(contact_elem->'value') is distinct from 'string' then
            raise exception using errcode = '22023', message = 'Invalid contact entry.';
          end if;
          contact_kind := contact_elem->>'kind';
          contact_value := btrim(contact_elem->>'value');
          if contact_kind not in ('facebook', 'messenger', 'mobile', 'email', 'other')
            or length(contact_value) not between 1 and 200 then
            raise exception using errcode = '22023', message = 'Invalid contact entry.';
          end if;
          if contact_elem ? 'visible' then
            if jsonb_typeof(contact_elem->'visible') is distinct from 'boolean' then
              raise exception using errcode = '22023', message = 'Invalid contact entry.';
            end if;
            contact_visible := (contact_elem->>'visible')::boolean;
          else
            contact_visible := true;
          end if;
          insert into public.beadle_contacts(user_id, kind, value, visible, position)
            values(actor, contact_kind, contact_value, contact_visible, contact_idx::smallint);
          contact_idx := contact_idx + 1;
        end loop;
        cid := null;
        entity := actor;
        changes := jsonb_build_object('count', contact_idx);
        result := jsonb_build_object('id', actor);

      elsif p_action = 'accept_privacy' then
        if jsonb_typeof(p_input->'notice_version') is distinct from 'string'
          or btrim(p_input->>'notice_version') is distinct from v_active_notice then
          raise exception using errcode = '22023',
            message = 'Please review the latest privacy notice before continuing.';
        end if;
        v_notice := btrim(p_input->>'notice_version');
        insert into public.privacy_consents(user_id, notice_version, accepted_at)
          values(actor, v_notice, now())
          on conflict(user_id, notice_version) do nothing;
        cid := null;
        entity := actor;
        changes := jsonb_build_object('notice_version', v_notice);
        result := jsonb_build_object('id', actor, 'state', v_notice);

      elsif p_action = 'submit_beadle_application' then
        if jsonb_typeof(p_input->'applicant_name') is distinct from 'string'
          or length(btrim(p_input->>'applicant_name')) not between 1 and 120 then
          raise exception using errcode = '22023', message = 'Enter your full name.';
        end if;
        v_applicant_name := btrim(p_input->>'applicant_name');

        v_referral := null;
        if (p_input ? 'referral_source') and jsonb_typeof(p_input->'referral_source') is distinct from 'null' then
          if jsonb_typeof(p_input->'referral_source') is distinct from 'string' then
            raise exception using errcode = '22023', message = 'Referral note must be 200 characters or fewer.';
          end if;
          v_referral := nullif(btrim(p_input->>'referral_source'), '');
          if v_referral is not null and length(v_referral) > 200 then
            raise exception using errcode = '22023', message = 'Referral note must be 200 characters or fewer.';
          end if;
        end if;

        if jsonb_typeof(p_input->'notice_version') is distinct from 'string'
          or btrim(p_input->>'notice_version') is distinct from v_active_notice then
          raise exception using errcode = '22023',
            message = 'Please review the latest privacy notice before continuing.';
        end if;
        v_notice := btrim(p_input->>'notice_version');

        if exists(select 1 from public.beadle_applications where user_id = actor) then
          raise exception using errcode = '23505', message = 'Application already submitted.';
        end if;

        select lower(u.email) into v_applicant_email
        from auth.users u
        where u.id = actor;

        insert into public.beadle_applications(
          user_id, applicant_email, applicant_name, referral_source, notice_version
        ) values (
          actor, v_applicant_email, v_applicant_name, v_referral, v_notice
        ) returning id into entity;

        insert into public.privacy_consents(user_id, notice_version, accepted_at)
          values(actor, v_notice, now())
          on conflict(user_id, notice_version) do nothing;

        cid := null;
        changes := jsonb_build_object('notice_version', v_notice);
        result := jsonb_build_object('id', entity, 'state', 'pending');
      end if;

      insert into public.audit_events(class_id, actor_id, operation, entity_id, details)
        values(
          cid,
          actor,
          case when p_action = 'submit_beadle_application' then 'm2_submit_beadle_application' else p_action end,
          entity,
          jsonb_build_object('operation_id', op, 'result', result) || changes
        );
      insert into public.mutation_receipts(actor_id, operation_id, operation, input_hash, result, class_id)
        values(actor, op, p_action, fingerprint, result, cid);
      return result;
    end;
    $$;
    revoke all on function private.m2_command_impl(text, jsonb) from public, anon, authenticated;

    create or replace function private.m2_command_unmetered(p_action text, p_input jsonb)
    returns jsonb language plpgsql security definer set search_path = '' as $$
    begin
      return private.m2_command_impl(p_action, p_input);
    exception when others then
      if sqlerrm = any(array[
        'University Google access required.', 'Invalid command.', 'Unexpected command fields.',
        'Operation ID required.', 'Operation ID already used for different input.',
        'Beadle approvals are currently closed during review.',
        'Main-beadle permission required.', 'One pilot class per main beadle.',
        'Three-class pilot limit reached.', 'All 23 active class slots are in use.',
        'Class limit reached.', 'Class fields must be text.', 'Invalid class details.',
        'Verify the class list before creating the class.',
        'Invalid schedule pattern.', 'Schedule days cannot overlap.',
        'Class management permission required.', 'Review 1 to 100 names, each at most 120 characters.',
        'Pilot roster limit is 100 entries.', 'Roster limit is 100 entries.',
        'Class roster limit is 100 entries.',
        'Invalid invitation settings.', 'Class code already in use. Generate a new code.',
        'Invitation unavailable. Ask the main beadle for a new link.', 'Enter your roster name.',
        'Account already has class access.', 'Invalid review decision.', 'Request already reviewed.',
        'Request changed. Refresh before review.', 'Requester is no longer eligible.',
        'Enrollment unavailable for linking.', 'Enrollment already removed.', 'Account already linked.',
        'Denied requests cannot link an enrollment.',
        'Class details changed. Refresh before saving.',
        'This class is archived.',
        'Publish or cancel draft meetings before archiving.',
        'Roster changed. Refresh before saving.',
        'Last eligible date must fall within the current enrollment dates.',
        'You can save at most 5 contacts.', 'Invalid contact entry.',
        'Invalid privacy notice version.',
        'Enter your full name.', 'Referral note must be 200 characters or fewer.',
        'Application already submitted.',
        'Confirm that you obtained informed consent from each listed classmate before saving.',
        'Please review the latest privacy notice before continuing.',
        'Review the current privacy notice before joining a class.',
        'Enter valid semester start and end months (up to 12 months apart).',
        'Total course hours must be between 1 and 500 hours.',
        'This class has reached its scheduled deletion date.'
      ]) then
        raise exception using errcode = sqlstate, message = sqlerrm;
      end if;
      raise exception using errcode = '22023', message = 'Invalid class action input. Review the fields before retrying.';
    end;
    $$;
    revoke all on function private.m2_command_unmetered(text, jsonb) from public, anon, authenticated;
  $ddl$;

  -- 6. Update private.m3_command_unmetered to persist class_id on mutation_receipts
  --    while preserving all existing M3/M4/V3/V4 attendance guarantees.
  execute $ddl$
    create or replace function private.m3_command_unmetered(action text, input jsonb)
    returns jsonb language plpgsql security definer set search_path = '' as $$
    <<cmd>>
    declare
      actor uuid := auth.uid();
      op uuid;
      cid uuid;
      sid uuid;
      result jsonb;
      fingerprint text;
      allowed text[];
      receipt public.mutation_receipts%rowtype;
      s public.class_sessions%rowtype;
      d public.attendance_drafts%rowtype;
      pat public.class_schedule_patterns%rowtype;
      roster jsonb;
      marks jsonb;
      rr integer;
      eid uuid;
      prior_record public.attendance_records%rowtype;
      next_excused boolean;
      rev integer;
      details jsonb;
      is_v3_session boolean;
      session_date date;
      sched_time time;
      t_start time;
      t_end time;
      dur_mins integer;
      sess_modality text;
      sess_pattern_id uuid;
      iso_dow smallint;
    begin
      if actor is null or not private.current_user_is_eligible() then
        raise exception using errcode = '42501', message = 'M3: University Google access required.';
      end if;
      allowed := case action
        when 'create_session' then array['class_id','local_date','scheduled_time','duration_minutes','modality','pattern_id','start_time','end_time']
        when 'save_draft' then array['class_id','session_id','revision','draft_revision','roster_revision','marks']
        when 'reconcile_draft' then array['class_id','session_id','revision','draft_revision']
        when 'publish' then array['class_id','session_id','revision','draft_revision','roster_revision','marks','roster_checked']
        when 'correct' then array['class_id','session_id','revision','enrollment_id','mark','reason']
        when 'excuse_absence' then array['class_id','session_id','revision','enrollment_id','excused']
        when 'cancel' then array['class_id','session_id','revision','reason']
        when 'set_contact' then array['class_id','revision','contact','approved']
        when 'set_eligibility' then array['class_id','enrollment_id','roster_revision','eligible_from','eligible_until','reason']
        else null end;
      if allowed is null or jsonb_typeof(input) is distinct from 'object' or octet_length(input::text) > 30000
        or exists(select 1 from jsonb_object_keys(input) k where k <> 'operation_id' and not k = any(allowed)) then
        raise exception using errcode = '22023', message = 'M3: Invalid attendance input.';
      end if;
      op := (input->>'operation_id')::uuid;
      cid := (input->>'class_id')::uuid;
      if op is null or cid is null then
        raise exception using errcode = '22023', message = 'M3: Invalid attendance input.';
      end if;
      perform pg_advisory_xact_lock(7726002);
      if not private.m2_is_manager(cid)
        or not exists(select 1 from public.class_memberships where class_id = cid and user_id = actor and role = 'main_beadle' and state = 'active') then
        raise exception using errcode = '42501', message = 'M3: Main-beadle permission required.';
      end if;
      fingerprint := encode(sha256(convert_to((input - 'operation_id')::text, 'UTF8')), 'hex');
      select * into receipt from public.mutation_receipts where actor_id = actor and operation_id = op;
      if found then
        if receipt.operation <> 'm3_' || action or receipt.input_hash <> fingerprint then
          raise exception using errcode = '40001', message = 'M3: Conflict. Operation ID was already used.';
        end if;
        return receipt.result;
      end if;
      select roster_revision into rr from public.classes where id = cid for update;

      if action = 'set_contact' then
        select revision into rev from public.class_attendance_contacts where class_id = cid;
        if (input->>'revision')::integer is distinct from coalesce(rev, 0) then
          raise exception using errcode = '40001', message = 'M3: Conflict. Contact changed.';
        end if;
        if input->'approved' is distinct from 'true'::jsonb then
          raise exception using errcode = '22023', message = 'M3: Approve contact visibility first.';
        end if;
        insert into public.class_attendance_contacts(class_id, contact, approved_by, revision)
          values(cid, btrim(input->>'contact'), actor, coalesce(rev, 0) + 1)
          on conflict(class_id) do update
            set contact = excluded.contact, approved_by = actor, approved_at = clock_timestamp(), revision = excluded.revision;
        sid := cid;

      elsif action = 'set_eligibility' then
        if (input->>'roster_revision')::integer is distinct from rr then
          raise exception using errcode = '40001', message = 'M3: Conflict. Roster changed.';
        end if;
        if length(btrim(coalesce(input->>'reason', ''))) not between 1 and 500 then
          raise exception using errcode = '22023', message = 'M3: A reason is required.';
        end if;
        eid := (input->>'enrollment_id')::uuid;
        select jsonb_build_object('eligible_from', eligible_from, 'eligible_until', eligible_until) into details
          from public.enrollments where class_id = cid and id = eid;
        if not found then
          raise exception using errcode = '22023', message = 'M3: Enrollment unavailable.';
        end if;
        update public.enrollments
          set eligible_from = (input->>'eligible_from')::date,
              eligible_until = (input->>'eligible_until')::date
          where class_id = cid and id = eid;
        sid := eid;
        details := jsonb_build_object(
          'before', details,
          'after', jsonb_build_object('eligible_from', input->'eligible_from', 'eligible_until', input->'eligible_until'),
          'reason', input->>'reason'
        );

      elsif action = 'create_session' then
        if (select count(*) from public.class_sessions where class_id = cid) >= 500 then
          raise exception using errcode = '22023', message = 'M3: Meeting limit reached.';
        end if;
        session_date := (input->>'local_date')::date;
        if session_date is null or not isfinite(session_date) then
          raise exception using errcode = '22023', message = 'M3: Invalid meeting date.';
        end if;
        is_v3_session := (input ? 'modality') or (input ? 'pattern_id') or (input ? 'start_time') or (input ? 'end_time');
        if not is_v3_session then
          sched_time := (input->>'scheduled_time')::time;
          dur_mins := (input->>'duration_minutes')::integer;
          sess_modality := null;
          sess_pattern_id := null;
        else
          if session_date > (clock_timestamp() at time zone 'Asia/Manila')::date then
            raise exception using errcode = '22023', message = 'M3: Future dates are not allowed.';
          end if;
          sess_modality := input->>'modality';
          if sess_modality is null or sess_modality not in ('f2f', 'online_sync', 'async') then
            raise exception using errcode = '22023', message = 'M3: Choose a valid meeting modality.';
          end if;

          if (input ? 'pattern_id') and jsonb_typeof(input->'pattern_id') <> 'null' then
            select * into pat from public.class_schedule_patterns
              where id = (input->>'pattern_id')::uuid and class_id = cid;
            if not found then
              raise exception using errcode = '22023', message = 'M3: Schedule pattern not found for this class.';
            end if;
            sess_pattern_id := pat.id;
            sched_time := pat.start_time;
            dur_mins := round(extract(epoch from (pat.end_time - pat.start_time)) / 60)::integer;
          elsif ((input ? 'start_time') and jsonb_typeof(input->'start_time') <> 'null')
            or ((input ? 'end_time') and jsonb_typeof(input->'end_time') <> 'null') then
            if jsonb_typeof(input->'start_time') is distinct from 'string'
              or jsonb_typeof(input->'end_time') is distinct from 'string' then
              raise exception using errcode = '22023', message = 'M3: Start and end times are required for a make-up meeting.';
            end if;
            t_start := (input->>'start_time')::time;
            t_end := (input->>'end_time')::time;
            if t_start is null or t_end is null or t_start >= '24:00'::time or t_end >= '24:00'::time or t_end <= t_start then
              raise exception using errcode = '22023', message = 'M3: End time must be after start time.';
            end if;
            dur_mins := round(extract(epoch from (t_end - t_start)) / 60)::integer;
            if dur_mins not between 1 and 720 then
              raise exception using errcode = '22023', message = 'M3: Meeting duration must be between 1 and 720 minutes.';
            end if;
            sched_time := t_start;
            sess_pattern_id := null;
          else
            iso_dow := extract(isodow from session_date)::smallint;
            select * into pat from public.class_schedule_patterns
              where class_id = cid and iso_dow = any(weekdays)
              order by position, id limit 1;
            if not found then
              raise exception using errcode = '22023', message = 'M3: Start and end times are required for a make-up meeting.';
            end if;
            sess_pattern_id := pat.id;
            sched_time := pat.start_time;
            dur_mins := round(extract(epoch from (pat.end_time - pat.start_time)) / 60)::integer;
          end if;
        end if;

        insert into public.class_sessions(
          class_id, local_date, scheduled_time, scheduled_start, duration_minutes, created_by, modality, pattern_id
        ) values (
          cid, session_date, sched_time, (session_date + sched_time) at time zone 'Asia/Manila',
          dur_mins, actor, sess_modality, sess_pattern_id
        ) returning * into s;
        sid := s.id;
        roster := private.m3_roster(cid, s.local_date);
        if jsonb_array_length(roster) = 0 then
          raise exception using errcode = '22023', message = 'M3: Eligible roster is empty. Check enrollment dates.';
        end if;
        select jsonb_object_agg(r->>'id', 'P') into marks from jsonb_array_elements(roster) r;
        insert into public.attendance_drafts(session_id, class_id, manager_id, base_revision, roster_revision, roster, marks)
          values(sid, cid, actor, s.revision, rr, roster, marks);

      else
        sid := (input->>'session_id')::uuid;
        select * into s from public.class_sessions where id = sid and class_id = cid for update;
        if not found then
          raise exception using errcode = '42501', message = 'M3: Meeting unavailable.';
        end if;
        if (input->>'revision')::integer is distinct from s.revision then
          raise exception using errcode = '40001', message = 'M3: Conflict. Meeting changed.';
        end if;

        if action in ('save_draft', 'reconcile_draft', 'publish') then
          select * into d from public.attendance_drafts where session_id = sid for update;
          if s.state <> 'draft' or d.retired_at is not null or d.base_revision <> s.revision or d.manager_id <> actor
            or (input->>'draft_revision')::integer is distinct from d.revision then
            raise exception using errcode = '40001', message = 'M3: Conflict. Draft changed or retired.';
          end if;
          roster := private.m3_roster(cid, s.local_date);
          if action = 'reconcile_draft' then
            if jsonb_array_length(roster) = 0 then
              raise exception using errcode = '22023', message = 'M3: Eligible roster is empty. Check enrollment dates.';
            end if;
            select jsonb_object_agg(r->>'id', coalesce(d.marks->>(r->>'id'), 'P')) into marks
              from jsonb_array_elements(roster) r;
          else
            if rr <> d.roster_revision or (input->>'roster_revision')::integer is distinct from rr or roster <> d.roster then
              raise exception using errcode = '40001', message = 'M3: Conflict. Roster changed.';
            end if;
            marks := input->'marks';
          end if;
          if jsonb_typeof(marks) is distinct from 'object' or jsonb_array_length(roster) = 0 then
            raise exception using errcode = '22023', message = 'M3: Complete eligible marks are required.';
          end if;
          if (select count(*) from jsonb_object_keys(marks)) <> jsonb_array_length(roster)
            or exists(
              select 1 from jsonb_array_elements(roster) r
              where not marks ? (r->>'id')
                or jsonb_typeof(marks->(r->>'id')) is distinct from 'string'
                or marks->>(r->>'id') not in ('P', 'A', 'L')
            ) then
            raise exception using errcode = '22023', message = 'M3: Complete eligible marks are required.';
          end if;
          if s.modality = 'async' and exists(
            select 1 from jsonb_each_text(marks) kv where kv.value = 'L'
          ) then
            raise exception using errcode = '22023', message = 'M3: Late marks are not allowed for async meetings.';
          end if;
          if action = 'publish' then
            if s.scheduled_start > clock_timestamp() then
              raise exception using errcode = '22023', message = 'M3: Future meetings cannot be published.';
            end if;
            if input->'roster_checked' is distinct from 'true'::jsonb then
              raise exception using errcode = '22023', message = 'M3: Check the roster before publication.';
            end if;
            insert into public.session_roster(class_id, session_id, enrollment_id, roster_name)
              select cid, sid, (r->>'id')::uuid, r->>'name' from jsonb_array_elements(roster) r;
            insert into public.attendance_records(class_id, session_id, enrollment_id, mark, revision, actor_id)
              select cid, sid, (r->>'id')::uuid, marks->>(r->>'id'), s.revision + 1, actor
              from jsonb_array_elements(roster) r;
            update public.class_sessions set state = 'published', revision = revision + 1, published_at = clock_timestamp() where id = sid;
            update public.attendance_drafts set retired_at = clock_timestamp() where session_id = sid;
          else
            update public.attendance_drafts t
              set marks = cmd.marks, roster = cmd.roster, roster_revision = rr, revision = t.revision + 1, saved_at = clock_timestamp()
              where session_id = sid;
          end if;

        elsif action = 'correct' then
          if s.state <> 'published' then
            raise exception using errcode = '40001', message = 'M3: Conflict. Meeting is not published.';
          end if;
          eid := (input->>'enrollment_id')::uuid;
          if input->>'mark' not in ('P', 'A', 'L') or length(btrim(coalesce(input->>'reason', ''))) not between 1 and 500 then
            raise exception using errcode = '22023', message = 'M3: A mark and reason are required.';
          end if;
          if s.modality = 'async' and input->>'mark' = 'L' then
            raise exception using errcode = '22023', message = 'M3: Late marks are not allowed for async meetings.';
          end if;
          select * into prior_record from public.attendance_records where session_id = sid and enrollment_id = eid;
          if not found or prior_record.mark = input->>'mark' then
            raise exception using errcode = '22023', message = 'M3: Select an existing record and a different mark.';
          end if;
          insert into public.attendance_corrections(class_id, session_id, enrollment_id, before_mark, after_mark, actor_id, reason, revision)
            values(cid, sid, eid, prior_record.mark, input->>'mark', actor, btrim(input->>'reason'), s.revision + 1);
          update public.attendance_records
            set mark = input->>'mark',
                excused = case when input->>'mark' = 'A' then excused else false end,
                excuse_reason = case when input->>'mark' = 'A' then excuse_reason else null end,
                revision = s.revision + 1, actor_id = actor, updated_at = clock_timestamp()
            where session_id = sid and enrollment_id = eid;
          update public.class_sessions set revision = revision + 1 where id = sid;
          if prior_record.excused and input->>'mark' <> 'A' then
            details := jsonb_build_object(
              'enrollment_id', eid, 'revision', s.revision + 1,
              'before', jsonb_build_object('excused', true),
              'after', jsonb_build_object('excused', false)
            );
          end if;

        elsif action = 'excuse_absence' then
          if s.state <> 'published' then
            raise exception using errcode = '40001', message = 'M3: Conflict. Meeting is not published.';
          end if;
          if jsonb_typeof(input->'excused') is distinct from 'boolean' then
            raise exception using errcode = '22023', message = 'M3: Invalid excuse status.';
          end if;
          eid := (input->>'enrollment_id')::uuid;
          select * into prior_record from public.attendance_records where session_id = sid and enrollment_id = eid;
          if not found or prior_record.mark <> 'A' then
            raise exception using errcode = '22023', message = 'M3: Only an Absent record can be marked excused.';
          end if;
          next_excused := (input->>'excused')::boolean;
          update public.attendance_records
            set excused = next_excused,
                excuse_reason = case when next_excused then excuse_reason else null end,
                revision = s.revision + 1, actor_id = actor, updated_at = clock_timestamp()
            where session_id = sid and enrollment_id = eid;
          update public.class_sessions set revision = revision + 1 where id = sid;
          details := jsonb_build_object(
            'enrollment_id', eid, 'revision', s.revision + 1,
            'before', jsonb_build_object('excused', prior_record.excused),
            'after', jsonb_build_object('excused', next_excused)
          );

        elsif action = 'cancel' then
          if s.state = 'cancelled' then
            raise exception using errcode = '40001', message = 'M3: Conflict. Meeting already cancelled.';
          end if;
          if length(btrim(coalesce(input->>'reason', ''))) not between 1 and 500 then
            raise exception using errcode = '22023', message = 'M3: A reason is required.';
          end if;
          update public.class_sessions
            set state = 'cancelled', revision = revision + 1, cancellation_reason = btrim(input->>'reason')
            where id = sid;
          update public.attendance_drafts set retired_at = clock_timestamp() where session_id = sid;
          details := jsonb_build_object('before', s.state, 'after', 'cancelled', 'reason', input->>'reason');
        end if;
      end if;

      result := jsonb_build_object('id', sid, 'action', action);
      if action in ('create_session', 'save_draft', 'reconcile_draft', 'publish', 'correct', 'excuse_absence', 'cancel') then
        result := result || jsonb_build_object(
          'session', (select to_jsonb(t) from public.class_sessions t where id = sid),
          'draft', (select to_jsonb(t) from public.attendance_drafts t where session_id = sid)
        );
      end if;
      insert into public.audit_events(class_id, actor_id, operation, entity_id, details)
        values(cid, actor, 'm3_' || action, sid, coalesce(details, jsonb_build_object('revision', result->'session'->'revision')));
      insert into public.mutation_receipts(actor_id, operation_id, operation, input_hash, result, class_id)
        values(actor, op, 'm3_' || action, fingerprint, result, cid);
      return result;
    exception when others then
      if left(sqlerrm, 4) = 'M3: ' then
        raise exception using errcode = sqlstate, message = sqlerrm;
      end if;
      raise exception using errcode = '22023', message = 'M3: Invalid attendance input. Review fields before retrying.';
    end;
    $$;
    revoke all on function private.m3_command_unmetered(text, jsonb) from public, anon, authenticated;
  $ddl$;

  -- 7. Update private.submit_beta_feedback (preserving 1-5 star rating support from
  --    20261129120000_feedback_star_rating.sql) to enforce active_privacy_notice_version().
  if to_regclass('private.beta_feedback') is not null then
    execute $ddl$
      create or replace function private.submit_beta_feedback(p_input jsonb)
      returns jsonb language plpgsql security definer set search_path = '' as $$
      declare
        actor uuid := auth.uid();
        op uuid;
        fingerprint text;
        receipt public.mutation_receipts%rowtype;
        v_category text;
        v_rating smallint := null;
        v_rating_text text;
        v_message text;
        v_context text;
        v_notice text;
        v_email text;
        v_id uuid;
        result jsonb;
      begin
        if actor is null or not private.current_user_is_eligible() then
          raise exception using errcode = '42501', message = 'University Google access required.';
        end if;
        if jsonb_typeof(p_input) is distinct from 'object'
          or not (p_input ? 'operation_id')
          or octet_length(p_input::text) > 12000 then
          raise exception using errcode = '22023', message = 'Invalid feedback submission.';
        end if;
        if exists (
          select 1 from jsonb_object_keys(p_input) k
          where k not in ('operation_id', 'category', 'rating', 'message', 'context_note', 'notice_version')
        ) then
          raise exception using errcode = '22023', message = 'Unexpected feedback fields.';
        end if;

        begin
          op := (p_input->>'operation_id')::uuid;
        exception when invalid_text_representation then
          op := null;
        end;
        if op is null then
          raise exception using errcode = '22023', message = 'Operation ID required.';
        end if;
        fingerprint := encode(sha256(convert_to((p_input - 'operation_id')::text, 'UTF8')), 'hex');

        perform pg_advisory_xact_lock(7726002);
        select * into receipt from public.mutation_receipts where actor_id = actor and operation_id = op;
        if found then
          if receipt.operation <> 'beta_submit_feedback' or receipt.input_hash <> fingerprint then
            raise exception using errcode = '23505', message = 'Operation ID already used for different input.';
          end if;
          return receipt.result;
        end if;

        if jsonb_typeof(p_input->'category') is distinct from 'string'
          or p_input->>'category' not in ('bug', 'suggestion', 'general') then
          raise exception using errcode = '22023', message = 'Choose a feedback category.';
        end if;
        v_category := p_input->>'category';

        if (p_input ? 'rating') and jsonb_typeof(p_input->'rating') is distinct from 'null' then
          if jsonb_typeof(p_input->'rating') is distinct from 'number' then
            raise exception using errcode = '22023', message = 'Choose a rating from 1 to 5 stars.';
          end if;
          v_rating_text := p_input->>'rating';
          if v_rating_text !~ '^[1-5]$' then
            raise exception using errcode = '22023', message = 'Choose a rating from 1 to 5 stars.';
          end if;
          v_rating := v_rating_text::smallint;
        end if;

        if jsonb_typeof(p_input->'message') is distinct from 'string' then
          raise exception using errcode = '22023', message = 'Enter between 10 and 2,000 characters of feedback.';
        end if;
        v_message := btrim(p_input->>'message');
        if length(v_message) not between 10 and 2000 then
          raise exception using errcode = '22023', message = 'Enter between 10 and 2,000 characters of feedback.';
        end if;

        v_context := null;
        if (p_input ? 'context_note') and jsonb_typeof(p_input->'context_note') is distinct from 'null' then
          if jsonb_typeof(p_input->'context_note') is distinct from 'string' then
            raise exception using errcode = '22023', message = 'Keep the device or page note to 200 characters or fewer.';
          end if;
          v_context := nullif(btrim(p_input->>'context_note'), '');
          if v_context is not null and length(v_context) > 200 then
            raise exception using errcode = '22023', message = 'Keep the device or page note to 200 characters or fewer.';
          end if;
        end if;

        if jsonb_typeof(p_input->'notice_version') is distinct from 'string'
          or btrim(p_input->>'notice_version') is distinct from private.active_privacy_notice_version() then
          raise exception using errcode = '22023',
            message = 'Please review the latest privacy notice before continuing.';
        end if;
        v_notice := btrim(p_input->>'notice_version');

        if (
          select count(*) from private.beta_feedback
          where user_id = actor and created_at > now() - interval '24 hours'
        ) >= 5 then
          raise exception using errcode = '23514', message = 'Daily feedback limit reached. Please try again tomorrow.';
        end if;

        select lower(u.email) into v_email from auth.users u where u.id = actor;

        insert into private.beta_feedback (
          user_id, sender_email, category, rating, context_note, message, notice_version
        ) values (
          actor, v_email, v_category, v_rating, v_context, v_message, v_notice
        ) returning id into v_id;

        insert into private.beta_email_queue (feedback_id, kind)
        values (v_id, 'feedback');

        result := jsonb_build_object('id', v_id, 'state', 'queued');

        insert into public.audit_events (class_id, actor_id, operation, entity_id, details)
        values (
          null,
          actor,
          'beta_submit_feedback',
          v_id,
          jsonb_build_object('operation_id', op, 'category', v_category, 'rating', v_rating, 'notice_version', v_notice)
        );
        insert into public.mutation_receipts (actor_id, operation_id, operation, input_hash, result, class_id)
        values (actor, op, 'beta_submit_feedback', fingerprint, result, null);

        return result;
      end;
      $$;
      revoke all on function private.submit_beta_feedback(jsonb) from public, anon, authenticated;
      grant execute on function private.submit_beta_feedback(jsonb) to authenticated;
    $ddl$;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute 'revoke all on function private.submit_beta_feedback(jsonb) from service_role';
    end if;
  end if;

  -- 8. Owner-only maintenance, purge, tombstone-reapplication, and student-erasure functions.
  execute $ddl$
    create or replace function private.correct_class_term_months(
      p_class_id uuid,
      p_start_month date,
      p_end_month date,
      p_reason text
    )
    returns jsonb language plpgsql security definer set search_path = '' as $$
    declare
      c public.classes%rowtype;
      v_clean_reason text;
      v_before_start date;
      v_before_end date;
      v_before_delete_after date;
      v_new_delete_after date;
    begin
      if p_class_id is null then
        raise exception using errcode = '22023', message = 'Class ID is required.';
      end if;
      v_clean_reason := nullif(btrim(coalesce(p_reason, '')), '');
      if v_clean_reason is null or length(v_clean_reason) > 500 then
        raise exception using errcode = '22023', message = 'Correction reason must be between 1 and 500 characters.';
      end if;
      if p_start_month is null or p_end_month is null
        or not isfinite(p_start_month) or not isfinite(p_end_month)
        or extract(day from p_start_month) <> 1
        or extract(day from p_end_month) <> 1
        or p_end_month < p_start_month
        or p_end_month > (p_start_month + interval '11 months')::date then
        raise exception using errcode = '22023',
          message = 'Enter valid semester start and end months (up to 12 months apart).';
      end if;

      perform pg_advisory_xact_lock(7726002);

      if exists (select 1 from private.deleted_class_tombstones where class_id = p_class_id) then
        raise exception using errcode = '22023', message = 'Deleted classes cannot be modified.';
      end if;

      select * into c from public.classes where id = p_class_id for update;
      if not found then
        raise exception using errcode = '22023', message = 'Class not found.';
      end if;
      if c.record_kind <> 'real' then
        raise exception using errcode = '22023', message = 'Only real classes carry semester retention dates.';
      end if;

      v_before_start := c.term_start_month;
      v_before_end := c.term_end_month;
      v_before_delete_after := c.delete_after;
      v_new_delete_after := private.compute_class_delete_after(p_end_month);

      update public.classes
        set term_start_month = p_start_month,
            term_end_month = p_end_month,
            delete_after = v_new_delete_after,
            revision = revision + 1
        where id = p_class_id
        returning * into c;

      insert into private.class_retention_log (
        class_id, action, scheduled_delete_after, details
      ) values (
        p_class_id,
        'owner_term_correction',
        v_new_delete_after,
        jsonb_build_object(
          'before_start_month', v_before_start,
          'before_end_month', v_before_end,
          'before_delete_after', v_before_delete_after,
          'after_start_month', p_start_month,
          'after_end_month', p_end_month,
          'after_delete_after', v_new_delete_after,
          'revision', c.revision,
          'reason', v_clean_reason
        )
      );

      return jsonb_build_object(
        'class_id', p_class_id,
        'term_start_month', p_start_month,
        'term_end_month', p_end_month,
        'delete_after', v_new_delete_after,
        'revision', c.revision
      );
    end;
    $$;
    revoke all on function private.correct_class_term_months(uuid, date, date, text) from public, anon, authenticated;

    create or replace function private.purge_single_class(
      p_class_id uuid,
      p_reason text default 'scheduled_expiry'
    )
    returns jsonb language plpgsql security definer set search_path = '' as $$
    declare
      c public.classes%rowtype;
      v_clean_reason text := coalesce(nullif(btrim(p_reason), ''), 'scheduled_expiry');
      v_log_action text;
      v_scheduled date;
      n_corrections integer := 0;
      n_records integer := 0;
      n_snapshots integer := 0;
      n_drafts integer := 0;
      n_sessions integer := 0;
      n_contacts integer := 0;
      n_patterns integer := 0;
      n_join_requests integer := 0;
      n_invites integer := 0;
      n_attestations integer := 0;
      n_enrollments integer := 0;
      n_memberships integer := 0;
      n_receipts integer := 0;
      n_audits integer := 0;
      n_classes integer := 0;
      v_summary jsonb;
    begin
      if p_class_id is null then
        raise exception using errcode = '22023', message = 'Class ID is required.';
      end if;
      if length(v_clean_reason) > 500 then
        v_clean_reason := left(v_clean_reason, 500);
      end if;

      perform set_config('beadle.retention_purge', 'on', true);
      set constraints all deferred;

      select * into c from public.classes where id = p_class_id for update;
      if found then
        v_scheduled := c.delete_after;
      else
        select scheduled_delete_after into v_scheduled
        from private.deleted_class_tombstones
        where class_id = p_class_id;
      end if;

      delete from public.attendance_corrections where class_id = p_class_id;
      get diagnostics n_corrections = row_count;

      delete from public.attendance_records where class_id = p_class_id;
      get diagnostics n_records = row_count;

      delete from public.session_roster where class_id = p_class_id;
      get diagnostics n_snapshots = row_count;

      delete from public.attendance_drafts where class_id = p_class_id;
      get diagnostics n_drafts = row_count;

      delete from public.class_sessions where class_id = p_class_id;
      get diagnostics n_sessions = row_count;

      delete from public.class_attendance_contacts where class_id = p_class_id;
      get diagnostics n_contacts = row_count;

      delete from public.class_schedule_patterns where class_id = p_class_id;
      get diagnostics n_patterns = row_count;

      delete from public.join_requests where class_id = p_class_id;
      get diagnostics n_join_requests = row_count;

      delete from public.class_invites where class_id = p_class_id;
      get diagnostics n_invites = row_count;

      delete from public.class_consent_attestations where class_id = p_class_id;
      get diagnostics n_attestations = row_count;

      delete from public.enrollments where class_id = p_class_id;
      get diagnostics n_enrollments = row_count;

      delete from public.class_memberships where class_id = p_class_id;
      get diagnostics n_memberships = row_count;

      delete from public.mutation_receipts r
      where r.class_id = p_class_id
        or r.result->>'id' = p_class_id::text
        or r.result->'session'->>'class_id' = p_class_id::text
        or exists (
          select 1 from public.audit_events a
          where a.class_id = p_class_id
            and a.actor_id = r.actor_id
            and a.details->>'operation_id' = r.operation_id::text
        );
      get diagnostics n_receipts = row_count;

      delete from public.audit_events where class_id = p_class_id;
      get diagnostics n_audits = row_count;

      delete from public.classes where id = p_class_id;
      get diagnostics n_classes = row_count;

      insert into private.deleted_class_tombstones (
        class_id, reason, scheduled_delete_after, deleted_at
      ) values (
        p_class_id, v_clean_reason, v_scheduled, now()
      )
      on conflict (class_id) do update
        set reason = excluded.reason,
            scheduled_delete_after = coalesce(
              excluded.scheduled_delete_after,
              private.deleted_class_tombstones.scheduled_delete_after
            ),
            deleted_at = excluded.deleted_at;

      v_log_action := case
        when v_clean_reason = 'tombstone_reapplied' then 'tombstone_reapplied'
        else 'purge_expired'
      end;

      v_summary := jsonb_build_object(
        'reason', v_clean_reason,
        'counts', jsonb_build_object(
          'attendance_corrections', n_corrections,
          'attendance_records', n_records,
          'session_roster', n_snapshots,
          'attendance_drafts', n_drafts,
          'class_sessions', n_sessions,
          'class_attendance_contacts', n_contacts,
          'class_schedule_patterns', n_patterns,
          'join_requests', n_join_requests,
          'class_invites', n_invites,
          'class_consent_attestations', n_attestations,
          'enrollments', n_enrollments,
          'class_memberships', n_memberships,
          'audit_events', n_audits,
          'mutation_receipts', n_receipts,
          'classes', n_classes
        )
      );

      insert into private.class_retention_log (
        class_id, action, scheduled_delete_after, details
      ) values (
        p_class_id, v_log_action, v_scheduled, v_summary
      );

      return jsonb_build_object(
        'class_id', p_class_id,
        'scheduled_delete_after', v_scheduled
      ) || v_summary;
    end;
    $$;
    revoke all on function private.purge_single_class(uuid, text) from public, anon, authenticated;

    create or replace function private.purge_expired_classes(
      p_limit integer default 25,
      p_as_of_date date default null
    )
    returns jsonb language plpgsql security definer set search_path = '' as $$
    declare
      v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
      v_effective_date date := coalesce(p_as_of_date, (clock_timestamp() at time zone 'Asia/Manila')::date);
      v_attempted uuid[] := '{}'::uuid[];
      v_cid uuid;
      v_sched date;
      v_purged integer := 0;
      v_failed integer := 0;
      v_remaining integer := 0;
    begin
      while cardinality(v_attempted) < v_limit loop
        v_cid := null;
        v_sched := null;
        begin
          select c.id, c.delete_after
            into v_cid, v_sched
          from public.classes c
          where c.record_kind = 'real'
            and c.delete_after <= v_effective_date
            and not (c.id = any(v_attempted))
          order by c.delete_after, c.id
          limit 1
          for update skip locked;

          exit when not found or v_cid is null;
          v_attempted := array_append(v_attempted, v_cid);

          -- Recheck current retention deadline after acquiring row lock.
          if exists (
            select 1
            from public.classes c
            where c.id = v_cid
              and c.record_kind = 'real'
              and c.delete_after is not null
              and c.delete_after <= v_effective_date
          ) then
            perform private.purge_single_class(v_cid, 'scheduled_expiry');
            v_purged := v_purged + 1;
          end if;
        exception when others then
          if v_cid is not null and not (v_cid = any(v_attempted)) then
            v_attempted := array_append(v_attempted, v_cid);
          end if;
          v_failed := v_failed + 1;
          if v_cid is not null then
            insert into private.class_retention_log (
              class_id, action, scheduled_delete_after, details
            ) values (
              v_cid,
              'purge_failed',
              v_sched,
              jsonb_build_object(
                'sqlstate', sqlstate,
                'as_of_date', v_effective_date
              )
            );
          end if;
        end;
      end loop;

      select count(*)::integer into v_remaining
      from public.classes c
      where c.record_kind = 'real'
        and c.delete_after <= v_effective_date;

      return jsonb_build_object(
        'as_of_date', v_effective_date,
        'purged_count', v_purged,
        'failed_count', v_failed,
        'remaining_expired', v_remaining
      );
    end;
    $$;
    revoke all on function private.purge_expired_classes(integer, date) from public, anon, authenticated;

    create or replace function private.reapply_deletion_tombstones(
      p_class_ids uuid[] default null,
      p_as_of_date date default null
    )
    returns jsonb language plpgsql security definer set search_path = '' as $$
    declare
      v_cid uuid;
      v_reapplied integer := 0;
      v_expired_summary jsonb;
    begin
      if p_class_ids is not null then
        insert into private.deleted_class_tombstones (class_id, reason, deleted_at)
        select distinct cid, 'tombstone_reapplied', now()
        from unnest(p_class_ids) as cid
        where cid is not null
        on conflict (class_id) do nothing;
      end if;

      for v_cid in
        select t.class_id
        from private.deleted_class_tombstones t
        join public.classes c on c.id = t.class_id
        order by t.deleted_at, t.class_id
      loop
        perform private.purge_single_class(v_cid, 'tombstone_reapplied');
        v_reapplied := v_reapplied + 1;
      end loop;

      v_expired_summary := private.purge_expired_classes(100, p_as_of_date);

      return jsonb_build_object(
        'as_of_date', v_expired_summary->'as_of_date',
        'tombstones_reapplied', v_reapplied,
        'purged_expired_count', coalesce((v_expired_summary->>'purged_count')::integer, 0),
        'failed_count', coalesce((v_expired_summary->>'failed_count')::integer, 0),
        'remaining_expired', coalesce((v_expired_summary->>'remaining_expired')::integer, 0)
      );
    end;
    $$;
    revoke all on function private.reapply_deletion_tombstones(uuid[], date) from public, anon, authenticated;

    create or replace function private.erase_student_enrollment(
      p_class_id uuid,
      p_enrollment_id uuid,
      p_reason text
    )
    returns jsonb language plpgsql security definer set search_path = '' as $$
    declare
      c public.classes%rowtype;
      v_enrollment public.enrollments%rowtype;
      v_clean_reason text;
      n_corrections integer := 0;
      n_records integer := 0;
      n_snapshots integer := 0;
      n_drafts integer := 0;
      n_join_requests integer := 0;
      n_memberships integer := 0;
      n_enrollments integer := 0;
      n_audits integer := 0;
      n_receipts integer := 0;
      v_counts jsonb;
    begin
      if p_class_id is null or p_enrollment_id is null then
        raise exception using errcode = '22023', message = 'Class ID and enrollment ID are required.';
      end if;
      v_clean_reason := nullif(btrim(coalesce(p_reason, '')), '');
      if v_clean_reason is null or length(v_clean_reason) > 500 then
        raise exception using errcode = '22023', message = 'Erasure reason must be between 1 and 500 characters.';
      end if;

      perform pg_advisory_xact_lock(7726002);
      perform set_config('beadle.retention_purge', 'on', true);

      select * into c from public.classes where id = p_class_id for update;
      if not found then
        raise exception using errcode = '22023', message = 'Class not found.';
      end if;

      select * into v_enrollment
      from public.enrollments
      where class_id = p_class_id and id = p_enrollment_id
      for update;
      if not found then
        raise exception using errcode = '22023', message = 'Enrollment not found.';
      end if;

      delete from public.attendance_corrections
      where class_id = p_class_id and enrollment_id = p_enrollment_id;
      get diagnostics n_corrections = row_count;

      delete from public.attendance_records
      where class_id = p_class_id and enrollment_id = p_enrollment_id;
      get diagnostics n_records = row_count;

      delete from public.session_roster
      where class_id = p_class_id and enrollment_id = p_enrollment_id;
      get diagnostics n_snapshots = row_count;

      update public.attendance_drafts d
        set marks = d.marks - p_enrollment_id::text,
            roster = coalesce(
              (
                select jsonb_agg(t.elem order by t.ord)
                from jsonb_array_elements(d.roster) with ordinality as t(elem, ord)
                where t.elem->>'id' is distinct from p_enrollment_id::text
              ),
              '[]'::jsonb
            )
      where d.class_id = p_class_id
        and (
          d.marks ? p_enrollment_id::text
          or exists (
            select 1 from jsonb_array_elements(d.roster) elem
            where elem->>'id' = p_enrollment_id::text
          )
        );
      get diagnostics n_drafts = row_count;

      delete from public.join_requests
      where class_id = p_class_id
        and (
          enrollment_id = p_enrollment_id
          or (v_enrollment.linked_user_id is not null and user_id = v_enrollment.linked_user_id)
        );
      get diagnostics n_join_requests = row_count;

      delete from public.enrollments
      where class_id = p_class_id and id = p_enrollment_id;
      get diagnostics n_enrollments = row_count;

      if v_enrollment.linked_user_id is not null and v_enrollment.linked_user_id <> c.main_beadle_id then
        delete from public.class_memberships
        where class_id = p_class_id
          and user_id = v_enrollment.linked_user_id
          and role = 'student';
        get diagnostics n_memberships = row_count;
      end if;

      delete from public.audit_events
      where class_id = p_class_id
        and (
          entity_id = p_enrollment_id
          or details->>'enrollment_id' = p_enrollment_id::text
          or (details ? 'roster_name' and details->>'roster_name' = v_enrollment.roster_name)
        );
      get diagnostics n_audits = row_count;

      delete from public.mutation_receipts
      where (class_id = p_class_id or class_id is null)
        and (
          result->>'id' = p_enrollment_id::text
          or result::text like '%' || p_enrollment_id::text || '%'
        );
      get diagnostics n_receipts = row_count;

      v_counts := jsonb_build_object(
        'attendance_corrections', n_corrections,
        'attendance_records', n_records,
        'session_roster', n_snapshots,
        'attendance_drafts_scrubbed', n_drafts,
        'join_requests', n_join_requests,
        'class_memberships', n_memberships,
        'enrollments', n_enrollments,
        'audit_events', n_audits,
        'mutation_receipts', n_receipts
      );

      insert into private.class_retention_log (
        class_id, action, scheduled_delete_after, details
      ) values (
        p_class_id,
        'owner_student_erasure',
        c.delete_after,
        jsonb_build_object(
          'reason', v_clean_reason,
          'counts', v_counts
        )
      );

      return jsonb_build_object(
        'class_id', p_class_id,
        'counts', v_counts
      );
    end;
    $$;
    revoke all on function private.erase_student_enrollment(uuid, uuid, text) from public, anon, authenticated;
  $ddl$;

  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute $ddl$
      revoke all on function private.compute_class_delete_after(date) from service_role;
      revoke all on function private.parse_term_month(jsonb) from service_role;
      revoke all on function private.correct_class_term_months(uuid, date, date, text) from service_role;
      revoke all on function private.purge_single_class(uuid, text) from service_role;
      revoke all on function private.purge_expired_classes(integer, date) from service_role;
      revoke all on function private.reapply_deletion_tombstones(uuid[], date) from service_role;
      revoke all on function private.erase_student_enrollment(uuid, uuid, text) from service_role;
    $ddl$;
  end if;

  execute $ddl$notify pgrst, 'reload schema'$ddl$;
end;
$v5$;
