-- Read-only login for the nightly backup. It has no password, so it cannot sign in
-- until the owner sets one outside the repository. It can never read sign-in tokens.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'backup_reader') then
    create role backup_reader login bypassrls connection limit 3;
  end if;
end $$;
alter role backup_reader set default_transaction_read_only = on;

grant usage on schema public, private to backup_reader;
grant select on all tables in schema public, private to backup_reader;
grant select on all sequences in schema public, private to backup_reader;
alter default privileges in schema public, private grant select on tables to backup_reader;
alter default privileges in schema public, private grant select on sequences to backup_reader;

do $$ begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    grant usage on schema supabase_migrations to backup_reader;
    grant select on supabase_migrations.schema_migrations to backup_reader;
  end if;
end $$;

-- These views run as their owner, so the login needs no access to the auth schema.
create view private.backup_auth_users as
  select id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_anonymous, banned_until
  from auth.users;
create view private.backup_auth_identities as
  select user_id, provider, identity_data from auth.identities;
revoke all on private.backup_auth_users, private.backup_auth_identities
  from public, anon, authenticated;
grant select on private.backup_auth_users, private.backup_auth_identities to backup_reader;
