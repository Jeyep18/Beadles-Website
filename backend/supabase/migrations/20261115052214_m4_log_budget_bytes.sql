-- Count expanded payload bytes as well as row metadata. pg_column_size(row)
-- alone can undercount TOAST/compressed JSON in native PostgreSQL.
create or replace function private.m4_check_write_budget(p_actor uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare recent bigint; total bigint; bytes bigint;
begin
  select count(*) into recent from public.mutation_receipts
    where actor_id=p_actor and created_at>clock_timestamp()-interval '1 minute';
  select count(*),coalesce(sum(pg_column_size(r)+octet_length(r.result::text)),0)
    into total,bytes from public.mutation_receipts r;
  select bytes+coalesce(sum(pg_column_size(a)+octet_length(a.details::text)),0)
    into bytes from public.audit_events a;
  if recent>=120 or total>=8000 or bytes+131072>67108864 then
    raise exception using errcode='P0001',message='Pilot write limit reached. Pause changes and contact the operator; use the existing attendance process.';
  end if;
end; $$;
revoke all on function private.m4_check_write_budget(uuid) from public,anon,authenticated;
