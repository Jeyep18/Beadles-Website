-- M4 local hardening. Hosted application requires separate authorization.
-- Keep existing receipts indefinitely in this pilot; exhaustion pauses new writes.
create index receipts_actor_time on public.mutation_receipts(actor_id,created_at);
create function private.m4_check_write_budget(p_actor uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare recent bigint; total bigint; bytes bigint;
begin
  select count(*) into recent from public.mutation_receipts
    where actor_id=p_actor and created_at>clock_timestamp()-interval '1 minute';
  select count(*),coalesce(sum(pg_column_size(r)),0) into total,bytes from public.mutation_receipts r;
  select bytes+coalesce(sum(pg_column_size(a)),0) into bytes from public.audit_events a;
  if recent>=120 or total>=8000 or bytes+131072>67108864 then
    raise exception using errcode='P0001',message='Pilot write limit reached. Pause changes and contact the operator; use the existing attendance process.';
  end if;
end; $$;
revoke all on function private.m4_check_write_budget(uuid) from public,anon,authenticated;

-- Wrappers take the existing common lock before rechecking current eligibility.
-- Exact retries bypass budget charging but retain the old input/authority checks.
alter function private.m2_command(text,jsonb) rename to m2_command_unmetered;
revoke all on function private.m2_command_unmetered(text,jsonb) from public,anon,authenticated;
create function private.m2_command(p_action text,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); op uuid; cid uuid;
begin
  if actor is null or not private.current_user_is_eligible() then
    raise exception using errcode='42501',message='University Google access required.';
  end if;
  if jsonb_typeof(p_input) is distinct from 'object' or octet_length(p_input::text)>24000 then
    raise exception using errcode='22023',message='Invalid command.';
  end if;
  begin op:=(p_input->>'operation_id')::uuid;
  exception when invalid_text_representation then raise exception using errcode='22023',message='Invalid command.'; end;
  perform pg_advisory_xact_lock(7726002);
  if not private.current_user_is_eligible() then raise exception using errcode='42501',message='University Google access required.'; end if;
  if not exists(select 1 from public.mutation_receipts where actor_id=actor and operation_id=op) then
    perform private.m4_check_write_budget(actor);
    if p_action='create_invite' then
      begin cid:=(p_input->>'class_id')::uuid;
      exception when invalid_text_representation then raise exception using errcode='22023',message='Invalid command.'; end;
      if private.m2_is_manager(cid) and (select count(*) from public.class_invites where class_id=cid)>=100 then
        raise exception using errcode='P0001',message='Pilot invitation limit reached. Contact the operator; use the existing class channel.';
      end if;
    end if;
  end if;
  return private.m2_command_unmetered(p_action,p_input);
end; $$;
revoke all on function private.m2_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.m2_command(text,jsonb) to authenticated;
create or replace function public.m2_command(p_action text,p_input jsonb) returns jsonb
language sql security invoker set search_path='' as $$select private.m2_command(p_action,p_input)$$;

alter function private.m3_command(text,jsonb) rename to m3_command_unmetered;
revoke all on function private.m3_command_unmetered(text,jsonb) from public,anon,authenticated;
create function private.m3_command(action text,input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); op uuid;
begin
  if actor is null or not private.current_user_is_eligible() then raise exception using errcode='42501',message='M3: University Google access required.'; end if;
  if jsonb_typeof(input) is distinct from 'object' or octet_length(input::text)>30000 then raise exception using errcode='22023',message='M3: Invalid attendance input.'; end if;
  begin op:=(input->>'operation_id')::uuid;
  exception when invalid_text_representation then raise exception using errcode='22023',message='M3: Invalid attendance input.'; end;
  perform pg_advisory_xact_lock(7726002);
  if not private.current_user_is_eligible() then raise exception using errcode='42501',message='M3: University Google access required.'; end if;
  if not exists(select 1 from public.mutation_receipts where actor_id=actor and operation_id=op) then
    perform private.m4_check_write_budget(actor);
  end if;
  return private.m3_command_unmetered(action,input);
end; $$;
revoke all on function private.m3_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.m3_command(text,jsonb) to authenticated;
create or replace function public.m3_command(p_action text,p_input jsonb) returns jsonb
language sql security invoker set search_path='' as $$select private.m3_command(p_action,p_input)$$;
notify pgrst,'reload schema';
