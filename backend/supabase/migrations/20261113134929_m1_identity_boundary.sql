-- M1 only. Apply to an isolated authorized environment, never a shared database blindly.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, supabase_auth_admin;

-- Fixed pilot-domain configuration is server-owned code. Expanding it requires review.
create function private.before_user_created(event jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  if (event #>> '{user,app_metadata,provider}') is distinct from 'google'
     or not coalesce(lower(event #>> '{user,email}') ~ '^[^@[:space:]]+@adnu[.]edu[.]ph$', false)
     -- This value is provider-derived at the creation-hook boundary only.
     or (event #> '{user,user_metadata,email_verified}') is distinct from 'true'::jsonb
     or (event #> '{user,is_anonymous}') = 'true'::jsonb then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Use your adnu.edu.ph Google account.'));
  end if;
  return '{}'::jsonb;
end;
$$;
revoke all on function private.before_user_created(jsonb) from public, anon, authenticated;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;

-- Necessary definer access is limited to the current caller's provider-owned Auth records.
-- user_metadata is editable and is never consulted here. There is no user-id argument.
create function private.current_user_is_eligible()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    join auth.identities i on i.user_id = u.id and i.provider = 'google'
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous, false)
      and lower(u.email) ~ '^[^@[:space:]]+@adnu[.]edu[.]ph$'
      and lower(i.identity_data ->> 'email') = lower(u.email)
      and (i.identity_data -> 'email_verified') = 'true'::jsonb
      and (u.banned_until is null or u.banned_until <= now())
  );
$$;
revoke all on function private.current_user_is_eligible() from public, anon, authenticated;
grant execute on function private.current_user_is_eligible() to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
create policy own_eligible_profile on public.profiles for select to authenticated
using (id = (select auth.uid()) and (select private.current_user_is_eligible()));
-- No client INSERT/UPDATE/DELETE, roles, class allowlist or class permissions in M1.

create function private.create_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- OAuth identity and confirmation can be inserted later in the same Auth transaction.
  -- This trigger only creates the minimal profile. RLS checks eligibility at read time.
  insert into public.profiles(id) values (new.id);
  return new;
end;
$$;
revoke all on function private.create_profile() from public, anon, authenticated;
create trigger m1_create_profile after insert on auth.users
for each row execute function private.create_profile();
-- Existing accounts are still filtered by current Auth identity, not a creation-only check.
insert into public.profiles(id) select id from auth.users on conflict (id) do nothing;

create function public.current_user_is_eligible()
returns boolean language sql stable security invoker set search_path = '' as $$
  select private.current_user_is_eligible();
$$;
revoke all on function public.current_user_is_eligible() from public, anon, authenticated;
grant execute on function public.current_user_is_eligible() to authenticated;
