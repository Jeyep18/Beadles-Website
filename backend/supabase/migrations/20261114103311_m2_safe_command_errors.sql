-- Never return cast/constraint DETAIL or input values from privileged commands.
alter function private.m2_command(text,jsonb) rename to m2_command_impl;
revoke all on function private.m2_command_impl(text,jsonb) from public,anon,authenticated;
create function private.m2_command(p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  return private.m2_command_impl(p_action,p_input);
exception when others then
  if sqlerrm = any(array[
    'University Google access required.', 'Invalid command.', 'Unexpected command fields.',
    'Operation ID required.', 'Operation ID already used for different input.',
    'Main-beadle permission required.', 'One pilot class per main beadle.',
    'Three-class pilot limit reached.', 'Class fields must be text.',
    'Class management permission required.', 'Review 1 to 100 names, each at most 120 characters.',
    'Pilot roster limit is 100 entries.', 'Invalid invitation settings.',
    'Invitation unavailable. Ask the main beadle for a new link.', 'Enter your roster name.',
    'Account already has class access.', 'Invalid review decision.', 'Request already reviewed.',
    'Request changed. Refresh before review.', 'Requester is no longer eligible.',
    'Enrollment unavailable for linking.', 'Account already linked.',
    'Denied requests cannot link an enrollment.'
  ]) then
    raise exception using errcode=sqlstate,message=sqlerrm;
  end if;
  raise exception using errcode='22023',message='Invalid class action input. Review the fields before retrying.';
end;
$$;
revoke all on function private.m2_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.m2_command(text,jsonb) to authenticated;
-- Rebuild any cached SQL wrapper plans after the implementation rename.
create or replace function public.m2_command(p_action text,p_input jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select private.m2_command(p_action,p_input);
$$;
notify pgrst, 'reload schema';
