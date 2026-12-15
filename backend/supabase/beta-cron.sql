-- Install only on the authorized target after applying the beta migration.
-- See retention-cron.sql for the daily V5 class-retention purge schedule.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

select cron.schedule('beadles-beta-email', '* * * * *', $job$
  select net.http_post(
    url := endpoint.decrypted_secret || '/functions/v1/beta-email',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-beta-cron-secret', token.decrypted_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  from vault.decrypted_secrets endpoint, vault.decrypted_secrets token
  where endpoint.name = 'beadles_beta_supabase_origin'
    and token.name = 'beadles_beta_cron_secret'
    and exists (select 1 from private.beta_settings where id and email_notice_version is not null);
$job$);

-- Requires 20261219120000_operator_digest.sql. 00:00 UTC is 08:00 in Asia/Manila.
-- Queues at most one operator summary per day, and only when there is something to report.
select cron.schedule('beadles-operator-digest', '0 0 * * *',
  'select private.enqueue_operator_digest()');
commit;
