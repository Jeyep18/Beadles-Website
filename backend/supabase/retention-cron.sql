-- Install only on the authorized target after applying 20261202120000_v5_public_launch_controls.sql.
begin;
create extension if not exists pg_cron;

-- 18:15 UTC is 02:15 in Asia/Manila.
select cron.schedule('beadles-retention-purge', '15 18 * * *',
  'select private.purge_expired_classes(25)');

-- Requires 20261211120000_public_demo_feedback.sql. 18:30 UTC is 02:30 in Asia/Manila.
select cron.schedule('beadles-demo-feedback-purge', '30 18 * * *',
  'select private.purge_expired_demo_feedback()');

-- Requires 20261212120000_public_launch_hardening.sql. 18:45 UTC is 02:45 in Asia/Manila.
-- Keeps two weeks of retry receipts so the write budget never fills with old saves.
select cron.schedule('beadles-receipt-prune', '45 18 * * *',
  'select private.prune_mutation_receipts()');

-- 18:50 UTC is 02:50 in Asia/Manila. Twelve-month retention for access requests and
-- in-app feedback, as stated in the privacy notice.
select cron.schedule('beadles-application-feedback-purge', '50 18 * * *',
  'select private.purge_expired_applications_and_feedback()');

-- The public beta progress panel was retired; stop refreshing its snapshot.
select cron.unschedule(jobid) from cron.job where jobname = 'beadles-beta-progress';
commit;
