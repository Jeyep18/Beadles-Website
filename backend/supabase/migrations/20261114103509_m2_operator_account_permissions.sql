-- Operator-approved accounts may not yet exist in Auth. Keep that approval in an
-- unexposed table and claim it only after current verified Google eligibility.
create table private.pilot_beadle_permissions (
  email text primary key check(email=lower(email) and email ~ '^[^@[:space:]]+@adnu[.]edu[.]ph$'),
  approved_at timestamptz not null default now(),
  claimed_by uuid unique references auth.users(id),
  claimed_at timestamptz,
  check ((claimed_by is null)=(claimed_at is null))
);
alter table private.pilot_beadle_permissions enable row level security;
revoke all on private.pilot_beadle_permissions from public,anon,authenticated;

create function private.activate_pilot_permission()
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); approved boolean;
begin
  if actor is null or not private.current_user_is_eligible() then
    raise exception using errcode='42501',message='University Google access required.';
  end if;
  update private.pilot_beadle_permissions p
    set claimed_by=actor,claimed_at=coalesce(p.claimed_at,now())
    where p.email=(select lower(u.email) from auth.users u where u.id=actor)
      and (p.claimed_by is null or p.claimed_by=actor);
  approved:=found;
  if approved then
    -- Never re-enable an operator-disabled permission on a subsequent login.
    insert into public.pilot_beadles(user_id) values(actor) on conflict(user_id) do nothing;
  end if;
  return exists(select 1 from public.pilot_beadles where user_id=actor and enabled);
end;
$$;
revoke all on function private.activate_pilot_permission() from public,anon,authenticated;
grant execute on function private.activate_pilot_permission() to authenticated;
create function public.activate_pilot_permission()
returns boolean language sql security invoker set search_path='' as $$
  select private.activate_pilot_permission();
$$;
revoke all on function public.activate_pilot_permission() from public,anon,authenticated;
grant execute on function public.activate_pilot_permission() to authenticated;
notify pgrst,'reload schema';
