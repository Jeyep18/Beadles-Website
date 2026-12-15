begin;

create table private.beadle_application_intake (
  id boolean primary key default true check (id),
  is_open boolean not null default false
);
revoke all on private.beadle_application_intake from public, anon, authenticated, service_role;
insert into private.beadle_application_intake default values;

create function public.beadle_applications_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_open from private.beadle_application_intake where id), false);
$$;
revoke all on function public.beadle_applications_open() from public;
grant execute on function public.beadle_applications_open() to anon, authenticated;

create function private.require_open_beadle_intake()
returns void
language plpgsql
set search_path = ''
as $$
declare
  intake_open boolean;
begin
  select is_open into intake_open
  from private.beadle_application_intake where id
  for share;

  if intake_open is distinct from true then
    raise exception using errcode = 'P0001', message = 'Early access applications are currently closed.';
  end if;

end;
$$;
revoke all on function private.require_open_beadle_intake() from public, anon, authenticated, service_role;

-- Preserve the existing command, including its receipt lookup before the
-- application insert. Database restores can load existing application rows.
do $migration$
declare
  implementation text := pg_get_functiondef('private.m2_command_impl(text,jsonb)'::regprocedure);
  error_handler text := pg_get_functiondef('private.m2_command_unmetered(text,jsonb)'::regprocedure);
  insert_application constant text := 'insert into public.beadle_applications(';
  application_error constant text := '''Application already submitted.''';
begin
  if cardinality(string_to_array(implementation, insert_application)) <> 2
    or cardinality(string_to_array(error_handler, application_error)) <> 2 then
    raise exception 'Unexpected class command definitions. Review application intake migration before applying.';
  end if;

  execute replace(implementation, insert_application,
    'perform private.require_open_beadle_intake();' || chr(10) || '        ' || insert_application);
  execute replace(error_handler, application_error,
    application_error || ', ''Early access applications are currently closed.''');
end;
$migration$;

commit;
