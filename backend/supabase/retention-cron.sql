-- Install only on the authorized target after applying 20261202120000_v5_public_launch_controls.sql.
begin;
create extension if not exists pg_cron;

-- 18:15 UTC is 02:15 in Asia/Manila.
select cron.schedule('beadles-retention-purge', '15 18 * * *',
  'select private.purge_expired_classes(25)');
commit;
