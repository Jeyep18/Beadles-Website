-- V4 Beadles++ release: global manager-access closure, single-approval beadle applications,
-- fractional units, beadle self-enrollment, reasonless excused absences, invoker class_summaries,
-- and wrapped auth.uid() RLS policy hardening.
--
-- Idempotent across both upgrade paths:
--   Path A: Canonical V3 HEAD (b69ff0b) where units is smallint (1..9) and attendance_records
--           has no excused/excuse_reason columns yet.
--   Path B: Dirty staging tree where units was already numeric(3,1) and attendance_records
--           already had excused/excuse_reason with a reason-requiring constraint.
--
-- Note: Legacy pre-V2 migration tests (m2.test.ts, m3.test.ts) deliberately skip
-- 20261122100000_v2_class_lifecycle.sql. Skip gracefully until classes.archived_at exists.
do $v4$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'classes'
      and column_name = 'archived_at'
  ) then
    raise notice 'Skipping V4 Beadles++ release migration until V2 class lifecycle (classes.archived_at) is applied.';
    return;
  end if;

  -- 1. Idempotent schema upgrades across Path A (canonical V3) and Path B (dirty staging V3).
  execute $ddl$
    alter table public.classes
      drop constraint if exists classes_units_check,
      alter column units type numeric(3,1) using units::numeric(3,1),
      add constraint classes_units_check check (units >= 0.5 and units <= 12);

    alter table public.attendance_records
      add column if not exists excused boolean not null default false,
      add column if not exists excuse_reason text;

    alter table public.attendance_records
      drop constraint if exists attendance_records_excuse_reason_check,
      add constraint attendance_records_excuse_reason_check
        check (excuse_reason is null or length(btrim(excuse_reason)) between 1 and 500);

    alter table public.attendance_records
      drop constraint if exists attendance_excuse_requires_absent,
      add constraint attendance_excuse_requires_absent
        check (not excused or mark = 'A');
  $ddl$;

  -- 2. Global manager-access config, operator helpers, and beadle applications table.
  execute $ddl$
    create table if not exists private.manager_access_config (
      id boolean primary key default true check (id),
      approvals_open boolean not null default false,
      updated_at timestamptz not null default now(),
      updated_by text
    );
    insert into private.manager_access_config (id, approvals_open)
    values (true, false)
    on conflict (id) do nothing;
    alter table private.manager_access_config enable row level security;
    revoke all on private.manager_access_config from public, anon, authenticated;
    alter table private.manager_access_config
      add column if not exists owner_preview_user_id uuid references auth.users(id) on delete set null;

    create or replace function private.manager_access_open()
    returns boolean language sql stable security definer set search_path = '' as $$
      select coalesce(
        (select approvals_open from private.manager_access_config where id = true),
        false
      );
    $$;
    revoke all on function private.manager_access_open() from public, anon, authenticated;
    grant execute on function private.manager_access_open() to authenticated;

    create or replace function private.manager_access_for_caller()
    returns boolean language sql stable security definer set search_path = '' as $$
      select private.manager_access_open() or (
        (select private.current_user_is_eligible()) and exists (
          select 1 from private.manager_access_config
          where id = true and owner_preview_user_id = (select auth.uid())
        )
      );
    $$;
    revoke all on function private.manager_access_for_caller() from public, anon, authenticated;
    grant execute on function private.manager_access_for_caller() to authenticated;

    create or replace function public.manager_access_open()
    returns boolean language sql stable security invoker set search_path = '' as $$
      select private.manager_access_for_caller();
    $$;
    revoke all on function public.manager_access_open() from public, anon, authenticated;
    grant execute on function public.manager_access_open() to authenticated;

    create table if not exists public.beadle_applications (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null unique references auth.users(id) on delete cascade,
      applicant_email text not null check (applicant_email = lower(applicant_email) and applicant_email ~ '^[^@[:space:]]+@adnu[.]edu[.]ph$'),
      applicant_name text not null check (length(btrim(applicant_name)) between 1 and 120),
      referral_source text check (referral_source is null or length(btrim(referral_source)) between 1 and 200),
      status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
      notice_version text not null check (length(btrim(notice_version)) between 1 and 40),
      submitted_at timestamptz not null default now(),
      reviewed_at timestamptz,
      decision_note text check (decision_note is null or length(btrim(decision_note)) between 1 and 500)
    );
    alter table public.beadle_applications enable row level security;
    revoke all on public.beadle_applications from public, anon, authenticated;
    grant select on public.beadle_applications to authenticated;
    drop policy if exists own_beadle_application on public.beadle_applications;
    create policy own_beadle_application on public.beadle_applications
      for select to authenticated
      using (user_id = (select auth.uid()) and (select private.current_user_is_eligible()));

    -- Unexposed operator helpers (no public/anon/authenticated execute).
    create or replace function private.set_manager_access_open(
      p_open boolean,
      p_disable_existing_approvals boolean default false
    )
    returns jsonb language plpgsql security definer set search_path = '' as $$
    declare
      next_open boolean := coalesce(p_open, false);
      disabled_count integer := 0;
    begin
      if coalesce(p_disable_existing_approvals, false) then
        update public.pilot_beadles
          set enabled = false
          where enabled = true;
        get diagnostics disabled_count = row_count;
      end if;

      insert into private.manager_access_config (id, approvals_open, updated_at, updated_by)
      values (true, next_open, now(), current_user)
      on conflict (id) do update
        set approvals_open = excluded.approvals_open,
            updated_at = excluded.updated_at,
            updated_by = excluded.updated_by;

      return jsonb_build_object(
        'approvals_open', next_open,
        'disabled_existing_approvals', disabled_count
      );
    end;
    $$;
    revoke all on function private.set_manager_access_open(boolean, boolean) from public, anon, authenticated;

    create or replace function private.review_beadle_application(
      p_application_id uuid,
      p_decision text,
      p_note text default null
    )
    returns jsonb language plpgsql security definer set search_path = '' as $$
    declare
      app public.beadle_applications%rowtype;
      clean_note text;
    begin
      if p_decision is null or p_decision not in ('approved', 'denied') then
        raise exception using errcode = '22023', message = 'Invalid review decision.';
      end if;
      clean_note := nullif(btrim(coalesce(p_note, '')), '');
      if clean_note is not null and length(clean_note) > 500 then
        raise exception using errcode = '22023', message = 'Decision note must be 500 characters or fewer.';
      end if;

      select * into app
      from public.beadle_applications
      where id = p_application_id
      for update;
      if not found then
        raise exception using errcode = '22023', message = 'Application not found.';
      end if;

      update public.beadle_applications
        set status = p_decision,
            reviewed_at = now(),
            decision_note = clean_note
        where id = p_application_id
        returning * into app;

      if p_decision = 'approved' then
        insert into public.pilot_beadles (user_id, enabled)
        values (app.user_id, true)
        on conflict (user_id) do update set enabled = true;

        insert into private.pilot_beadle_permissions (email, approved_at, claimed_by, claimed_at)
        values (app.applicant_email, now(), app.user_id, now())
        on conflict (email) do update
          set claimed_by = excluded.claimed_by,
              claimed_at = coalesce(private.pilot_beadle_permissions.claimed_at, excluded.claimed_at);
      end if;

      return jsonb_build_object(
        'id', app.id,
        'user_id', app.user_id,
        'status', app.status,
        'approvals_open', private.manager_access_open()
      );
    end;
    $$;
    revoke all on function private.review_beadle_application(uuid, text, text) from public, anon, authenticated;
  $ddl$;

  -- 3. Enforce global manager-access closure across permission activation, role checks,
  --    RLS policies, and invoker-only class_summaries().
  execute $ddl$
    create or replace function private.activate_pilot_permission()
    returns boolean language plpgsql security definer set search_path = '' as $$
    declare
      actor uuid := auth.uid();
      approved boolean;
    begin
      if actor is null or not private.current_user_is_eligible() then
        raise exception using errcode = '42501', message = 'University Google access required.';
      end if;
      if not private.manager_access_for_caller() then
        return false;
      end if;
      update private.pilot_beadle_permissions p
        set claimed_by = actor, claimed_at = coalesce(p.claimed_at, now())
        where p.email = (select lower(u.email) from auth.users u where u.id = actor)
          and p.claimed_by is null;
      approved := found or exists (
        select 1 from private.pilot_beadle_permissions
        where claimed_by = actor
          and email = (select lower(u.email) from auth.users u where u.id = actor)
      );
      if approved then
        -- Never re-enable an operator-disabled permission on a subsequent login.
        insert into public.pilot_beadles(user_id) values(actor) on conflict(user_id) do nothing;
      end if;
      return exists(select 1 from public.pilot_beadles where user_id = actor and enabled);
    end;
    $$;

    create or replace function private.m2_is_manager(p_class uuid)
    returns boolean language sql stable security definer set search_path = '' as $$
      select private.current_user_is_eligible()
        and private.manager_access_for_caller()
        and exists (
          select 1
          from public.classes c
          join public.pilot_beadles b on b.user_id = c.main_beadle_id
          where c.id = p_class
            and c.main_beadle_id = (select auth.uid())
            and b.enabled
        );
    $$;

    create or replace function private.m2_is_member(p_class uuid)
    returns boolean language sql stable security definer set search_path = '' as $$
      select private.current_user_is_eligible() and exists (
        select 1
        from public.class_memberships m
        where m.class_id = p_class
          and m.user_id = (select auth.uid())
          and m.state = 'active'
          and (m.role = 'student' or private.m2_is_manager(p_class))
      );
    $$;

    -- Harden RLS policies: wrap auth.uid() in manager_drafts and gate self-linked
    -- enrollment reads through active membership so closed managers cannot read managed classes.
    drop policy if exists manager_drafts on public.attendance_drafts;
    create policy manager_drafts on public.attendance_drafts
      for select to authenticated
      using (private.m2_is_manager(class_id) and manager_id = (select auth.uid()));

    drop policy if exists own_or_managed_enrollment on public.enrollments;
    create policy own_or_managed_enrollment on public.enrollments
      for select to authenticated
      using (
        (select private.current_user_is_eligible())
        and (
          (linked_user_id = (select auth.uid()) and private.m2_is_member(class_id))
          or private.m2_is_manager(class_id)
        )
      );

    -- Move SECURITY DEFINER class_summaries body into private schema and expose an
    -- invoker-only public wrapper. Filter memberships by (student or active manager).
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
            ),
            '[]'::jsonb
          )
      end;
    $$;
    revoke all on function private.class_summaries() from public, anon, authenticated;
    grant execute on function private.class_summaries() to authenticated;

    create or replace function public.class_summaries()
    returns jsonb language sql stable security invoker set search_path = '' as $$
      select private.class_summaries();
    $$;
    revoke all on function public.class_summaries() from public, anon, authenticated;
    grant execute on function public.class_summaries() to authenticated;
  $ddl$;

  -- 4. Update private.m2_command_impl and private.m2_command_unmetered for V4:
  --    submit_beadle_application, manager_access_open enforcement on create_class & set_contacts,
  --    fractional units (0.5..12), and optional beadle_name self-enrollment.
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
      has_history boolean;
      v_applicant_email text;
      v_applicant_name text;
      v_referral text;
    begin
      if actor is null or not private.current_user_is_eligible() then
        raise exception using errcode = '42501', message = 'University Google access required.';
      end if;
      allowed := case p_action
        when 'create_class' then array['title','code','section','term','semester','school_year','units','patterns','names','verified','beadle_name']
        when 'edit_class' then array['class_id','revision','title','code','section','term','semester','school_year','units','patterns']
        when 'archive_class' then array['class_id','revision']
        when 'rename_enrollment' then array['class_id','enrollment_id','roster_revision','roster_name']
        when 'end_enrollment' then array['class_id','enrollment_id','roster_revision','eligible_until','reason']
        when 'remove_enrollment' then array['class_id','enrollment_id','roster_revision']
        when 'add_roster' then array['class_id','names']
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

        is_v3 := (p_input ? 'semester') or (p_input ? 'school_year') or (p_input ? 'units')
          or (p_input ? 'patterns') or (p_input ? 'names') or (p_input ? 'verified');

        if not is_v3 then
          if jsonb_typeof(p_input->'term') is distinct from 'string' then
            raise exception using errcode = '22023', message = 'Class fields must be text.';
          end if;
          insert into public.classes(main_beadle_id, title, code, section, term)
            values(actor, btrim(p_input->>'title'), btrim(p_input->>'code'), btrim(p_input->>'section'), btrim(p_input->>'term'))
            returning * into c;
          cid := c.id;
          entity := c.id;
          insert into public.class_memberships(class_id, user_id, role, approved_by)
            values(cid, actor, 'main_beadle', actor);
          result := jsonb_build_object('id', cid);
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

          insert into public.classes(
            main_beadle_id, title, code, section, term, semester, school_year, units, roster_verified_at
          ) values (
            actor, btrim(p_input->>'title'), btrim(p_input->>'code'), btrim(p_input->>'section'),
            derived_term, v_semester, v_school_year, v_units, now()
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

          if v_beadle_name is not null then
            insert into public.enrollments(class_id, roster_name, linked_user_id)
              values (cid, v_beadle_name, actor);
          end if;
          insert into public.enrollments(class_id, roster_name)
            select cid, unnest(names);

          result := jsonb_build_object('id', cid);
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
            has_history := exists(
              select 1 from public.session_roster
              where class_id = cid and enrollment_id = entity
            );
            if not has_history then
              update public.join_requests
                set state = 'denied', enrollment_id = null, revision = revision + 1,
                    reviewed_by = actor, reviewed_at = now()
                where class_id = cid and enrollment_id = entity;
              delete from public.enrollments where id = entity;
              if enrollment.linked_user_id is not null then
                delete from public.class_memberships
                  where class_id = cid and user_id = enrollment.linked_user_id and role = 'student';
              end if;
              changes := jsonb_build_object('mode', 'deleted', 'roster_name', enrollment.roster_name);
            else
              manila_today := (clock_timestamp() at time zone 'Asia/Manila')::date;
              last_day := least(coalesce(enrollment.eligible_until, manila_today), manila_today - 1);
              if last_day < enrollment.eligible_from then
                last_day := enrollment.eligible_from;
              end if;
              update public.enrollments
                set removed_at = now(), eligible_until = last_day
                where id = entity;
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
          or length(btrim(p_input->>'notice_version')) not between 1 and 40 then
          raise exception using errcode = '22023', message = 'Invalid privacy notice version.';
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
          or length(btrim(p_input->>'notice_version')) not between 1 and 40 then
          raise exception using errcode = '22023', message = 'Invalid privacy notice version.';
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
      insert into public.mutation_receipts(actor_id, operation_id, operation, input_hash, result)
        values(actor, op, p_action, fingerprint, result);
      return result;
    end;
    $$;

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
        'Application already submitted.'
      ]) then
        raise exception using errcode = sqlstate, message = sqlerrm;
      end if;
      raise exception using errcode = '22023', message = 'Invalid class action input. Review the fields before retrying.';
    end;
    $$;
  $ddl$;

  -- 5. Update private.m3_command_unmetered (reasonless excuse_absence + clear on correct away from A)
  --    and public.m3_workspace (omit excuse_reason from records projection).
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
      insert into public.mutation_receipts(actor_id, operation_id, operation, input_hash, result)
        values(actor, op, 'm3_' || action, fingerprint, result);
      return result;
    exception when others then
      if left(sqlerrm, 4) = 'M3: ' then
        raise exception using errcode = sqlstate, message = sqlerrm;
      end if;
      raise exception using errcode = '22023', message = 'M3: Invalid attendance input. Review fields before retrying.';
    end;
    $$;

    create or replace function public.m3_workspace(p_class uuid) returns jsonb
    language sql stable security invoker set search_path = '' as $$
      select jsonb_build_object(
        'serverTime', statement_timestamp(),
        'sessions', coalesce((select jsonb_agg(to_jsonb(s) order by s.local_date desc, s.scheduled_time desc) from public.class_sessions s where class_id = p_class), '[]'::jsonb),
        'drafts', coalesce((select jsonb_agg(to_jsonb(d)) from public.attendance_drafts d where class_id = p_class), '[]'::jsonb),
        'records', coalesce((select jsonb_agg(to_jsonb(r) - 'excuse_reason') from public.attendance_records r where class_id = p_class), '[]'::jsonb),
        'corrections', coalesce((select jsonb_agg(to_jsonb(c) order by changed_at) from public.attendance_corrections c where class_id = p_class), '[]'::jsonb),
        'snapshots', coalesce((select jsonb_agg(to_jsonb(r)) from public.session_roster r where class_id = p_class), '[]'::jsonb),
        'contact', (select to_jsonb(c) from public.class_attendance_contacts c where class_id = p_class),
        'contacts', private.v3_class_manager_contacts(p_class),
        'patterns', coalesce((select jsonb_agg(to_jsonb(p) order by p.position, p.id) from public.class_schedule_patterns p where p.class_id = p_class), '[]'::jsonb),
        'rosterRevision', coalesce((select roster_revision from public.classes where id = p_class), 0),
        'enrollments', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', id,
              'roster_name', roster_name,
              'eligible_from', eligible_from,
              'eligible_until', eligible_until,
              'removed_at', removed_at
            )
            order by roster_name, id
          )
          from public.enrollments where class_id = p_class
        ), '[]'::jsonb)
      );
    $$;
  $ddl$;

  execute $ddl$notify pgrst, 'reload schema'$ddl$;
end;
$v4$;
