begin;

do $migration$
declare
  patch record;
  definition text;
begin
  alter table public.pilot_beadles
    add column class_allowance smallint not null default 2 check (class_allowance between 1 and 10),
    add column activated_at timestamptz,
    add column responsibility_version text;

  update public.pilot_beadles b
  set class_allowance = least(10, greatest(2, (
    select count(*) from public.classes where main_beadle_id = b.user_id and archived_at is null
  )));

  create table private.class_capacity_controls (
    id boolean primary key default true check (id),
    activation_open boolean not null default false,
    creation_open boolean not null default false,
    requests_open boolean not null default false,
    active_class_ceiling integer not null default 60 check (active_class_ceiling >= 0)
  );
  insert into private.class_capacity_controls default values;
  create table private.class_capacity_history (
    id bigint generated always as identity primary key,
    changed_at timestamptz not null default now(),
    changed_by text not null default current_user,
    old_state jsonb not null,
    new_state jsonb not null,
    note text check (length(note) <= 500)
  );
  alter table private.class_capacity_controls enable row level security;
  alter table private.class_capacity_history enable row level security;
  revoke all on private.class_capacity_controls, private.class_capacity_history
    from public, anon, authenticated, service_role;

  create function private.set_class_capacity_controls(
    p_activation_open boolean default null, p_creation_open boolean default null,
    p_requests_open boolean default null, p_active_class_ceiling integer default null,
    p_note text default null
  ) returns jsonb language plpgsql set search_path = '' as $$
  declare
    previous jsonb;
    current_state jsonb;
  begin
    select to_jsonb(c) - 'id' into strict previous
      from private.class_capacity_controls c where id for update;
    update private.class_capacity_controls c set
      activation_open = coalesce(p_activation_open, activation_open),
      creation_open = coalesce(p_creation_open, creation_open),
      requests_open = coalesce(p_requests_open, requests_open),
      active_class_ceiling = coalesce(p_active_class_ceiling, active_class_ceiling)
    where id returning to_jsonb(c) - 'id' into current_state;
    if previous <> current_state then
      insert into private.class_capacity_history(old_state, new_state, note)
      values(previous, current_state, nullif(btrim(p_note), ''));
    end if;
    return current_state;
  end;
  $$;
  revoke all on function private.set_class_capacity_controls(boolean,boolean,boolean,integer,text)
    from public, anon, authenticated, service_role;

  create or replace function public.launch_status()
  returns jsonb language sql stable security definer set search_path = '' as $$
    select jsonb_build_object(
      'applications_open', public.beadle_applications_open(),
      'app_hold', coalesce((select app_hold from private.launch_controls where id), true),
      'activation_open', coalesce((select activation_open from private.class_capacity_controls where id), false),
      'class_creation_open', coalesce((select creation_open from private.class_capacity_controls where id), false),
      'capacity_requests_open', coalesce((select requests_open from private.class_capacity_controls where id), false)
    );
  $$;

  create function private.active_responsibility_version()
  returns text language sql immutable set search_path = '' as $$
    select '2026-12-31'::text;
  $$;
  revoke all on function private.active_responsibility_version() from public, anon, authenticated, service_role;

  for patch in select * from (values
    ('private.launch_state()', $old$select jsonb_build_object(
    'applications_open',$old$,
      $new$select coalesce(
      (select to_jsonb(c) - 'id' from private.class_capacity_controls c where id),
      jsonb_build_object('activation_open', false, 'creation_open', false,
        'requests_open', false, 'active_class_ceiling', 0)
    ) || jsonb_build_object(
    'applications_open',$new$),
    ('private.launch_state()',
      'from private.launch_control_history order by id desc limit 1',
      $new$from (
         select changed_at, id, setting, to_jsonb(new_value) as new_value, note
         from private.launch_control_history
         union all
         select changed_at, id, 'class_capacity', new_state, note
         from private.class_capacity_history
       ) history order by changed_at desc, id desc, setting limit 1$new$),
    ('private.review_beadle_application(uuid,text,text)',
      'on conflict (user_id) do update set enabled = true;',
      $new$on conflict (user_id) do nothing;
    if not exists (select 1 from public.pilot_beadles where user_id = app.user_id and enabled for update) then
      raise exception using errcode = '42501', message = 'Manager access is suspended.';
    end if;$new$),
    ('private.m2_command_impl(text,jsonb)', 'allowed := case p_action',
      $new$allowed := case p_action
        when 'activate_manager_access' then array['responsibility_version','notice_version']$new$),
    ('private.m2_command_impl(text,jsonb)', $old$if p_action = 'create_class' then$old$,
      $new$if p_action = 'activate_manager_access' then
        if not private.manager_access_for_caller() then
          raise exception using errcode = '42501', message = 'Beadle approvals are currently closed during review.';
        end if;
        perform 1 from public.pilot_beadles where user_id = actor for update;
        if found then
          if not exists (select 1 from public.pilot_beadles where user_id = actor and enabled) then
            raise exception using errcode = '42501', message = 'Manager access is suspended.';
          end if;
        elsif not exists (select 1 from private.class_capacity_controls where id and activation_open for share) then
          raise exception using errcode = '42501', message = 'Manager activation is closed.';
        end if;
        if p_input->>'notice_version' is distinct from v_active_notice then
          raise exception using errcode = '22023', message = 'Please review the latest privacy notice before continuing.';
        end if;
        if p_input->>'responsibility_version' is distinct from private.active_responsibility_version() then
          raise exception using errcode = '22023', message = 'Manager responsibilities have changed.';
        end if;
        insert into public.pilot_beadles as b(user_id, activated_at, responsibility_version)
        values(actor, now(), private.active_responsibility_version())
        on conflict (user_id) do update set
          activated_at = coalesce(b.activated_at, excluded.activated_at),
          responsibility_version = excluded.responsibility_version
        where b.enabled;
        if not found then
          raise exception using errcode = '42501', message = 'Manager access is suspended.';
        end if;
        insert into public.privacy_consents(user_id, notice_version, accepted_at)
        values(actor, v_active_notice, now()) on conflict(user_id, notice_version) do nothing;
        cid := null;
        entity := actor;
        changes := jsonb_build_object('notice_version', v_active_notice,
          'responsibility_version', private.active_responsibility_version());
        result := jsonb_build_object('id', actor, 'state', 'active');

      elsif p_action = 'create_class' then$new$),
    ('private.m2_command_impl(text,jsonb)',
      $old$if not exists(select 1 from public.pilot_beadles where user_id = actor and enabled) then
          raise exception using errcode = '42501', message = 'Main-beadle permission required.';
        end if;
        if (select count(*) from public.classes where main_beadle_id = actor and archived_at is null) >= 10 then
          raise exception using errcode = '23514', message = 'Class limit reached.';
        end if;$old$,
      $new$declare
          allowance smallint;
          capacity private.class_capacity_controls%rowtype;
        begin
          select class_allowance into allowance from public.pilot_beadles
            where user_id = actor and enabled for share;
          if not found then
            raise exception using errcode = '42501', message = 'Main-beadle permission required.';
          end if;
          select * into capacity from private.class_capacity_controls where id for share;
          if capacity.creation_open is distinct from true then
            raise exception using errcode = '42501', message = 'Class creation is closed.';
          end if;
          if (select count(*) from public.classes where main_beadle_id = actor and archived_at is null) >= allowance then
            raise exception using errcode = '23514', message = 'Class limit reached.';
          end if;
          if (select count(*) from public.classes where archived_at is null
              and (delete_after is null or delete_after > (clock_timestamp() at time zone 'Asia/Manila')::date))
              >= capacity.active_class_ceiling then
            raise exception using errcode = '23514', message = 'Platform class capacity reached.';
          end if;
          if (select count(*) from public.classes where main_beadle_id = actor
              and created_at >= now() - interval '7 days') >= allowance + 3 then
            raise exception using errcode = '23514', message = 'Weekly class creation limit reached.';
          end if;
        end;$new$),
    ('private.m2_command_unmetered(text,jsonb)', $old$'Class limit reached.',$old$,
      $new$'Class limit reached.', 'Manager access is suspended.', 'Manager activation is closed.',
        'Manager responsibilities have changed.', 'Class creation is closed.',
        'Platform class capacity reached.', 'Weekly class creation limit reached.',$new$)
  ) as edits(signature, anchor, replacement) loop
    patch.anchor := replace(patch.anchor, E'\r\n', E'\n');
    definition := replace(pg_get_functiondef(patch.signature::regprocedure), E'\r\n', E'\n');
    if cardinality(string_to_array(definition, patch.anchor)) <> 2 then
      raise exception 'Unexpected definition for % at %', patch.signature, patch.anchor;
    end if;
    execute replace(definition, patch.anchor, patch.replacement);
  end loop;
end;
$migration$;

commit;
