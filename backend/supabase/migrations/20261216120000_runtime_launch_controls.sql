-- Runtime launch controls (P1-5/6, 2026-12-16).
--
-- Replaces the build-time VITE_LAUNCH_HOLD with a server value so opening or closing
-- Beadles++ never needs a rebuild or redeploy. One owner-only command changes the
-- three launch switches independently and records every change:
--   applications_open      -> private.beadle_application_intake.is_open (existing gate)
--   manager_access_open    -> private.manager_access_config.approvals_open (existing gate)
--   app_hold               -> new: the workspace "pre-launch hold" screen for non-operators
--
-- Server authorization stays authoritative: intake and manager access are enforced in
-- the database as before. app_hold only controls what the web app shows.
-- Initial state preserves production exactly: hold ON, existing flags untouched.

begin;

create table private.launch_controls (
  id boolean primary key default true check (id),
  app_hold boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by text not null default current_user
);
alter table private.launch_controls enable row level security;
revoke all on private.launch_controls from public, anon, authenticated, service_role;
insert into private.launch_controls default values;

create table private.launch_control_history (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  changed_by text not null default current_user,
  setting text not null check (setting in ('applications_open', 'manager_access_open', 'app_hold')),
  old_value boolean,
  new_value boolean not null,
  note text check (note is null or length(note) <= 500)
);
alter table private.launch_control_history enable row level security;
revoke all on private.launch_control_history from public, anon, authenticated, service_role;

-- Public, read-only status for the web app (landing buttons and workspace hold).
create function public.launch_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'applications_open',
      coalesce((select is_open from private.beadle_application_intake where id), false),
    'app_hold',
      coalesce((select app_hold from private.launch_controls where id), true)
  );
$$;
revoke all on function public.launch_status() from public;
grant execute on function public.launch_status() to anon, authenticated;

-- Owner view of every switch (SQL editor only).
create function private.launch_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'applications_open',
      coalesce((select is_open from private.beadle_application_intake where id), false),
    'manager_access_open', private.manager_access_open(),
    'app_hold', coalesce((select app_hold from private.launch_controls where id), true),
    'owner_preview_enabled',
      (select owner_preview_user_id is not null from private.manager_access_config where id),
    'applicant_emails_enabled',
      coalesce((select applicant_emails_enabled from private.beta_settings where id), false),
    'last_change',
      (select jsonb_build_object('at', changed_at, 'setting', setting, 'value', new_value, 'note', note)
       from private.launch_control_history order by id desc limit 1)
  );
$$;
revoke all on function private.launch_state() from public, anon, authenticated, service_role;

-- Change any subset of switches; null means "leave as is". Returns the new state.
-- Never disables existing beadle approvals (use private.set_manager_access_open for that).
create function private.set_launch_state(
  p_applications_open boolean default null,
  p_manager_access_open boolean default null,
  p_app_hold boolean default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
  v_old boolean;
begin
  if p_applications_open is null and p_manager_access_open is null and p_app_hold is null then
    raise exception using errcode = '22023', message = 'Pass at least one setting to change.';
  end if;

  if p_applications_open is not null then
    select is_open into v_old from private.beadle_application_intake where id for update;
    if v_old is distinct from p_applications_open then
      update private.beadle_application_intake set is_open = p_applications_open where id;
      insert into private.launch_control_history (setting, old_value, new_value, note)
      values ('applications_open', v_old, p_applications_open, v_note);
    end if;
  end if;

  if p_manager_access_open is not null then
    v_old := private.manager_access_open();
    if v_old is distinct from p_manager_access_open then
      perform private.set_manager_access_open(p_manager_access_open, false);
      insert into private.launch_control_history (setting, old_value, new_value, note)
      values ('manager_access_open', v_old, p_manager_access_open, v_note);
    end if;
  end if;

  if p_app_hold is not null then
    select app_hold into v_old from private.launch_controls where id for update;
    if v_old is distinct from p_app_hold then
      update private.launch_controls
        set app_hold = p_app_hold, updated_at = now(), updated_by = current_user
        where id;
      insert into private.launch_control_history (setting, old_value, new_value, note)
      values ('app_hold', v_old, p_app_hold, v_note);
    end if;
  end if;

  return private.launch_state();
end;
$$;
revoke all on function private.set_launch_state(boolean, boolean, boolean, text)
  from public, anon, authenticated, service_role;

commit;
