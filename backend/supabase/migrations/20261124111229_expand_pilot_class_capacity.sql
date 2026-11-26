-- Expand the existing slots on both the hosted V1 and repository V2 command paths.
-- Keep each version's authorization, locking, receipts and lifecycle behavior.
do $migration$
declare
  implementation text := pg_get_functiondef('private.m2_command_impl(text,jsonb)'::regprocedure);
  error_handler text := pg_get_functiondef('private.m2_command_unmetered(text,jsonb)'::regprocedure);
  old_slots constant text := 'generate_series(1,3)';
  old_error constant text := 'Three-class pilot limit reached.';
  new_error constant text := 'All 23 active class slots are in use.';
begin
  if cardinality(string_to_array(implementation, old_slots)) <> 2
    or cardinality(string_to_array(implementation, old_error)) <> 2
    or cardinality(string_to_array(error_handler, old_error)) <> 2 then
    raise exception 'Unexpected class command definitions. Review pilot capacity migration before applying.';
  end if;

  alter table public.classes
    drop constraint classes_pilot_slot_check,
    add constraint classes_pilot_slot_check check (pilot_slot between 1 and 23);

  execute replace(replace(implementation, old_slots, 'generate_series(1,23)'), old_error, new_error);
  execute replace(error_handler, old_error, new_error);
end;
$migration$;
