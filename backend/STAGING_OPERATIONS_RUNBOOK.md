# M4-5 staging operations

John is the best-effort operator for synthetic Beadle staging and Beadles++ pilot readiness. He owns demo readiness, backup checks, quota review, incident triage, and reconciliation. The frontend collaborator handles frontend work.

## Before a demo

1. Check the time and migration version of the latest verified [staging backup](STAGING_BACKUP_RUNBOOK.md). Confirm it covers the last staging session that changed attendance. If it does not, take and verify a fresh snapshot before relying on staging for the demo.
2. Check Supabase organization usage and the staging app's write budgets. Record the time, current values, and limits. Keep provider usage separate from the app's limits of 8,000 receipts and 64 MiB of receipt and audit data, plus 120 writes per actor per minute. Leave enough allowance for the planned demo, including the app's 128 KiB reserve for a new write.
3. Review usage at 50%, stop expanding usage at 75%, and pause app-led recording before 90% or sooner if the next session cannot fit. A quota denial, missing usable backup, or unavailable operator triggers fallback.

## If staging fails

- Pause writes if staging is unavailable, rejects a write, or shows evidence of lost data or unauthorized access. Use the existing paper or spreadsheet fallback for synthetic observations. Keep a minimal incident note with the time, safe error category, revision, and action taken.
- If a publish response is uncertain, check the meeting's server state. If published, reconcile the recorded marks against the observations and use an audited correction only when needed. If the outcome remains uncertain and the editor offers a retry, retry the same pending operation. Avoid creating a replacement meeting or initiating another publication while the first outcome is unresolved.
- Before resuming, refresh the roster and meeting state and compare observations by enrollment, including unregistered members and duplicate names. Confirm the issue is resolved and any discrepancies are reconciled. If unauthorized access or silent loss is suspected, keep staging paused and preserve minimal evidence for review.

This routine applies to synthetic staging. The live pilot requires the fallback ownership, parallel reconciliation, and authorization rules below before entering identifiable student attendance.

## Outage fallback ownership and reconciliation

- **Beadle fallback custody.** Each class's main beadle owns and holds the approved paper attendance sheet or access-restricted spreadsheet whenever Beadles++, university sign-in, network connectivity, write budget, or operator support is unavailable. Restrict fallback sheets to the main beadle and course instructor; never post raw sheets in public or class-wide links.
- **Instructor substitution.** When the main beadle is absent or unable to record, the course instructor records attendance directly on the approved fallback sheet or designates the substitute recorder under the class's existing process. Do not share the beadle's Google session or grant temporary manager accounts in Beadles++ for a single meeting.
- **Exact operation-ID retry for uncertain publishes.** When a publish attempt loses its network response, the open editor retains the original `operation_id` and payload in memory. Retry that exact pending operation when connectivity returns, or refresh the meeting first to check whether the server already committed the publication. Never create a second meeting for the same session or submit a new publish payload while the original attempt is unresolved, and never mark everyone Present as a shortcut.
- **Row-by-row reconciliation by enrollment ID.** Once Beadles++ recovers, the main beadle refreshes the roster and meeting state and compares the fallback sheet against the app by stable enrollment ID, checking unregistered classmates, accented names, and duplicate surnames individually rather than relying on matching Present, Absent, and Late totals. Enter or publish reconciled marks once verified, and use an audited correction with a factual reason if a published mark needs adjustment.

## Authorized live pilot protocol

1. Activate real class rosters and attendance only after John issues an explicit live-data decision, privacy notices are delivered through the class channel with direct follow-up for classmates who miss it, off-PC encrypted backups are ready, and fallback custody is agreed with each beadle.
2. Run the first two held meetings in each participating class in parallel alongside the class's existing attendance process. After held meeting 1 and again after held meeting 2, reconcile every eligible enrollment between the authoritative class record and Beadles++ before advancing. Resolve discrepancies before the next meeting. Cancelled sessions stay documented and do not count toward held meetings. Switch to app-led recording for held meetings 3 through 6 only after both parallel meetings reconcile cleanly and class rules permit it.
3. Across six held meetings per class, measure and record active recording and correction time against the existing-process baseline, unaided student lookup of their own published marks among participating registered classmates, publish failures, recovery time, and beadle plus operator support minutes. Keep evaluation summaries aggregate or pseudonymous without copying student names, emails, or attendance rows into shared reports.
4. Before widening access beyond the initial approved cohort, run representative simultaneous meeting saves and publications on the target setup and inspect Supabase database connections, advisory-lock waits, RPC latency, error rates, and receipt/audit budget growth to confirm capacity headroom.

## Approval authorization and manual confirmation emails

During the November 28 synthetic owner preview, keep `private.manager_access_config.approvals_open` false. The separately configured `owner_preview_user_id` allows John's verified account to test with its enabled manager permission. Clearing `owner_preview_user_id` pauses that preview while the global gate is closed. Leave all other legacy manager permissions disabled until their fresh applications are reviewed.

- Database authorization is the sole source of beadle manager access. `private.review_beadle_application` records the decision and matching permission together. A closed gate keeps an approved tester paused. Reopen access only through the separately authorized gate operation.
- Manual approval confirmation emails stay strictly decoupled from database role authorization. John sends confirmation emails manually from his `@adnu.edu.ph` account only after verifying that the database approval succeeded.
- A failed, skipped, delayed, or repeated email never grants, blocks, or revokes manager permissions in Supabase. Link to `https://beadle-app.pages.dev/` for active access or `https://beadle-app.pages.dev/apply` for status. Keep tokens and invites out of all confirmation links.

## Closed-beta review, feedback, and automatic email

Apply the V4 application migration before `20261128120100_beta_review_and_progress.sql`. The beta settings start with review and delivery unconfigured and `applicant_emails_enabled = false`, so automated applicant replies (`receipt`, `ready`, `paused`, `declined`) stay deferred while John sends personal approval emails from Gmail. Only operator-bound alerts (generic new-application alerts and full-text `/feedback` messages) queue and send in operator-only mode. After authorizing hosted setup, verify John's Google Auth record with confirmed email `jfespiritu@adnu.edu.ph`, then set that exact email and its Auth UUID in the singleton settings row. Limit dashboard SQL access to authorized operators.

```sql
update private.beta_settings s
set operator_user_id = u.id, operator_email = lower(u.email)
from auth.users u
where s.id and lower(u.email) = 'jfespiritu@adnu.edu.ph'
  and u.email_confirmed_at is not null
  and exists (
    select 1 from auth.identities i
    where i.user_id = u.id and i.provider = 'google'
      and lower(i.identity_data ->> 'email') = lower(u.email)
      and i.identity_data -> 'email_verified' = 'true'::jsonb
  );
```

Review from the alert or open `/beta-review/<application-uuid>` directly. The link requires the designated Google account. Choose **Approve tester** or **Decline** once, copy the applicant's verified `@adnu.edu.ph` address if needed, and send the personal reply from Gmail while `applicant_emails_enabled` is `false`. The page shows the stored decision. Applicants see the decision and live access state on `/apply`. For a separately authorized revocation, disable the verified user's row in `public.pilot_beadles` with `update public.pilot_beadles set enabled = false where user_id = '<auth-user-uuid>' returning user_id;`. Keep that disabled row so sign-in does not re-enable it. A closed gate does not erase approvals or cause another email when it reopens.

In-app feedback at `/feedback` is available to all signed-in `@adnu.edu.ph` users (students and beadles), capped at 5 submissions per user per 24 hours, stored privately in `private.beta_feedback`, and queued as `'feedback'` jobs in `private.beta_email_queue`. Delivered feedback emails set `Reply-To` to the sender's verified `@adnu.edu.ph` email so John can reply straight from Gmail.

### Enable delivery after approval

1. Confirm the Resend sender setup. In operator-only mode (`applicant_emails_enabled = false`), create the Resend account under `jfespiritu@adnu.edu.ph` and use Resend's free sender `BETA_SENDER_ADDRESS=onboarding@resend.dev` (no custom domain required, because all automated recipients are `jfespiritu@adnu.edu.ph`). If enabling applicant emails later (`applicant_emails_enabled = true`), verify a custom sending domain, set `BETA_SENDER_DOMAIN` (or `BETA_SENDER_ADDRESS`) and `BETA_FEEDBACK_INBOX`, and confirm **Open Tracking** and **Click Tracking** are off. [Resend domain tracking](https://resend.com/docs/dashboard/domains/tracking)
2. Confirm `/privacy` and the `/feedback` privacy notice disclose Resend, the data carried in feedback emails, that tracking is off, and that generic application alerts omit applicant personal data. Publish notice version `2026-11-28` (or a newer version if copy changes again). The queue claims only jobs whose application or feedback row matches `private.beta_settings.email_notice_version`. Applying the migration does not backfill historical submission jobs.
3. After separate authorization, deploy the `beta-email` Edge Function using the repo config. Store `BETA_APP_ORIGIN=https://beadle-app.pages.dev`, `BETA_SENDER_ADDRESS=onboarding@resend.dev`, `BETA_RESEND_API_KEY`, and `BETA_CRON_SECRET` in **Edge Function secrets** (add `BETA_FEEDBACK_INBOX` only if enabling applicant emails later). The function also uses the injected `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Use a random Cron secret of at least 32 bytes. Store the same value as `beadles_beta_cron_secret` in **Supabase Vault**, and the target Supabase API origin without a trailing slash as `beadles_beta_supabase_origin`. Keep these secrets out of the frontend, SQL source and chat. The function authenticates the scheduler with the dedicated secret before claiming work.
4. Run [beta-cron.sql](supabase/beta-cron.sql) as the authorized database operator to install both jobs. The minute job stays idle until `email_notice_version` is configured and the Vault values exist. Set `private.beta_settings.email_notice_version = '2026-11-28'` when ready for authorized synthetic delivery. Verify the Cron run status, one synthetic application alert, and one synthetic feedback email to `jfespiritu@adnu.edu.ph` (confirming `Reply-To` works). Clear `email_notice_version` to pause new claims. An already claimed request may finish.

### Investigate failed or uncertain mail

Inspect the private queue in Supabase. Use the job UUID, attempt count, kind, state and provider ID. The worker records provider acceptance as `sent`. Mailbox delivery is verified separately. A send uses `beadles-beta/<job-uuid>` as its stable idempotency key. There are up to five attempts, with a two-minute claim lease and retry delays of one, two, four and eight minutes. Timeouts, expired leases and inconclusive responses preserve uncertainty. At 23 hours after the first claim the worker stops retrying, allowing margin under Resend's documented 24-hour idempotency window. A provider conflict or a change to the approved recipient or permission can also require operator review. If the gate closes before a ready email's first attempt, it moves to the paused template. If it closes after an attempt, the worker flags it for review to preserve the original idempotent request. [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)

For `needs_review` or a failed job, reconcile against the provider and the current application and manager status before sending anything. Leave uncertain deliveries on hold until resolved. To use a manual confirmation, stop automated claims for that job and wait for any in-flight lease to settle first. After checking provider acceptance and establishing that the message needs manual handling, set the job to `manually_handled` in an operator SQL session and use the existing university email workflow with the current ready, paused or declined wording. When the browser review is unavailable, the SQL operator can still call `private.review_beadle_application(<application-uuid>, 'approved' | 'denied')` for a pending application and verify the resulting decision, gate and permission. Do not re-run a decision to retry email.

```sql
update private.beta_email_queue
set state = 'manually_handled', updated_at = now()
where id = '<job-uuid>' and state in ('pending', 'failed', 'needs_review')
returning id;
```

If the update returns no row, recheck the state before sending. If a job is stuck in `sending` past its lease, check acceptance with the provider before resolving the expired lease from the SQL Editor. Pause claims through `email_notice_version` first if the worker is still active. Record any manual send in the operator's private log. The automatic worker leaves `manually_handled` jobs alone.

The application, settings and queue are included in database backups that capture `public` and `private`. On restore, keep the scheduler and delivery disabled while reconciling outstanding jobs with the provider. An older backup can predate provider acceptance and contain an apparently unsent job. Vault/Edge configuration needs separate recovery handling.

## Closed-beta progress

The public snapshot contains only three counts and its last successful refresh time. The closed-beta cohort is approved V4 applicants with enabled manager permissions on this project, excluding the configured operator and application UUIDs in `private.beta_settings.excluded_application_ids`. Add any demo or smoke-test application UUID to that private array before making the snapshot public. Legacy permissions without a V4 application stay outside the count. The count reflects enabled approval even while the global manager gate is paused.

Published sessions lack a reliable fictional/classification field that separates qualifying tester work from demo, seed and operator activity. Reconcile distinct published fictional sessions reported by cohort testers and enter the total manually. Set improvements shipped from released changes attributable to beta feedback. From the Supabase SQL Editor on the authorized project, edit the two totals and publish the first snapshot when the first testing round is ready:

```sql
begin;
update private.beta_settings
set practice_sessions_published = 0, -- set the reconciled total
    improvements_shipped = 0,       -- set the released total
    progress_started = true
where id;
select private.refresh_beta_progress();
commit;
```

After that, the nightly job refreshes at 02:00 Manila time (18:00 UTC). To publish an edit immediately, run the same refresh in the settings transaction. If a refresh fails, check the Cron run and retry after fixing it. The last valid publication and date stay visible. A fresh landing-page load reads the latest published counts directly from Supabase with the existing frontend configuration. [Supabase Cron scheduling](https://supabase.com/docs/guides/functions/schedule-functions)

For local acceptance, run `node backend/scripts/test-beta-native.mjs` from the repository root with the isolated Beadle Docker stack and Chrome available. It creates and cleans up its own database, checks real PostgreSQL concurrency and grants, verifies Cron registration in a rollback transaction, and reloads the frontend after refreshing that database. A test HTTP bridge supplies the real anonymous SQL result to Chromium. Hosted Data API and scheduler checks remain separate.

## Expanded synthetic pilot

The earlier capacity migration provided 23 class slots, and V3 enforces up to 10 active classes per enabled beadle while V4 adds global approval gating via `manager_access_open()`. Confirm the target migration ledger, gate state, and occupied class count before adding test accounts. Verify the current Google sign-in audience, remaining write and provider budgets, and one authorized synthetic smoke pass before onboarding the full cohort. Measure overlapping attendance writes on the target staging setup before treating an expanded cohort as ready.
