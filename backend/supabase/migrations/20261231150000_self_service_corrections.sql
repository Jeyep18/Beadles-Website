begin;

create or replace function public.launch_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'applications_open', public.beadle_applications_open(),
    'app_hold', coalesce((select app_hold from private.launch_controls where id), true),
    'activation_open', coalesce((select activation_open from private.class_capacity_controls where id), false)
      and private.manager_access_open()
      and not coalesce((select app_hold from private.launch_controls where id), true),
    'class_creation_open', coalesce((select creation_open from private.class_capacity_controls where id), false),
    'capacity_requests_open', coalesce((select requests_open from private.class_capacity_controls where id), false)
  );
$$;

do $migration$
declare
  patch record;
  definition text := replace(pg_get_functiondef('private.m2_command_impl(text,jsonb)'::regprocedure), E'\r\n', E'\n');
begin
  for patch in select * from (values
    ($old$main_beadle_id = actor and archived_at is null) >= allowance then$old$,
      $new$main_beadle_id = actor and archived_at is null
              and (delete_after is null or delete_after > (clock_timestamp() at time zone 'Asia/Manila')::date)) >= allowance then$new$),
    ($old$main_beadle_id = actor and archived_at is null)
             < manager.class_allowance then$old$,
      $new$main_beadle_id = actor and archived_at is null
              and (delete_after is null or delete_after > (clock_timestamp() at time zone 'Asia/Manila')::date))
             < manager.class_allowance then$new$)
  ) as edits(anchor, replacement) loop
    patch.anchor := replace(patch.anchor, E'\r\n', E'\n');
    if cardinality(string_to_array(definition, patch.anchor)) <> 2 then
      raise exception 'Unexpected class count in private.m2_command_impl at %', patch.anchor;
    end if;
    definition := replace(definition, patch.anchor, patch.replacement);
  end loop;
  execute definition;
end;
$migration$;

commit;
