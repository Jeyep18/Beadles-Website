# M4-5 staging operations

John is the best-effort operator for synthetic Beadle staging and Beadles++ pilot readiness. He owns demo readiness, backup checks, quota review, incident triage, and reconciliation. The frontend collaborator handles frontend work.

## Before a demo

1. Check the time and migration version of the latest verified [staging backup](STAGING_BACKUP_RUNBOOK.md). Confirm it covers the last staging session that changed attendance. If it does not, take and verify a fresh snapshot before relying on staging for the demo.
2. Check Supabase organization usage and the staging app's write budgets. Record the time, current values, and limits. Keep provider usage separate from the app's limits (since `20261212120000_public_launch_hardening.sql`): 120 writes per account per minute, 5,000 writes per account per rolling 24 hours, and 256 MiB of combined `mutation_receipts` and `audit_events` relation size. Receipts older than 14 days are pruned nightly.
3. Review usage at 50%, stop expanding usage at 75%, and pause app-led recording before 90% or sooner if the next session cannot fit. A quota denial, missing usable backup, or unavailable operator triggers fallback.

## If staging fails

- Pause writes if staging is unavailable, rejects a write, or shows evidence of lost data or unauthorized access. Use the existing paper or spreadsheet fallback for synthetic observations. Keep a minimal incident note with the time, safe error category, revision, and action taken.
- If a publish response is uncertain, check the meeting's server state. If published, reconcile the recorded marks against the observations and use an audited correction only when needed. If the outcome remains uncertain and the editor offers a retry, retry the same pending operation. Avoid creating a replacement meeting or initiating another publication while the first outcome is unresolved.
- Before resuming, refresh the roster and meeting state and compare observations by enrollment, including unregistered members and duplicate names. Confirm the issue is resolved and any discrepancies are reconciled. If unauthorized access or silent loss is suspected, keep staging paused and preserve minimal evidence for review.

This routine applies to synthetic staging. The live pilot requires the fallback ownership, parallel reconciliation, and authorization rules below before entering identifiable student attendance.

## Launch switch (no redeploy)

Since December 16, 2026, the launch state lives in the database, and the website picks up changes within about a minute. Run every command below in **Supabase Dashboard → SQL Editor** on project `beadle-m1-staging`. They are owner-only and can't be called through the public API.

| Goal | SQL |
| --- | --- |
| See the current state | `select private.launch_state();` |
| Open beadle applications (landing shows "Apply for early access") | `select private.set_launch_state(p_applications_open => true, p_note => 'open intake');` |
| Close new applications (existing ones stay reviewable) | `select private.set_launch_state(p_applications_open => false, p_note => 'close intake');` |
| Lift the workspace pre-launch hold | `select private.set_launch_state(p_app_hold => false, p_note => 'lift hold');` |
| Let approved beadles manage classes | `select private.set_launch_state(p_manager_access_open => true, p_note => 'open manager access');` |
| Emergency: pause manager access only | `select private.set_launch_state(p_manager_access_open => false, p_note => 'emergency pause');` |
| Return to the prelaunch state | `select private.set_launch_state(false, false, true, 'restore prelaunch');` |
| Review the change history | `select * from private.launch_control_history order by id desc limit 20;` |

How each setting behaves:

- **Settings are independent.** Leaving a setting out, or passing null, keeps its current value. Setting a value it already has does nothing and adds no history row.
- **Closing manager access never disables approved beadles.** They are paused and come back when access reopens. To revoke someone before the self-service release, `private.set_manager_access_open(false, true)` was available; once the self-service release is deployed (*requires the self-service release*), do **not** use that bulk-disable option for pauses or rollbacks, because `pilot_beadles.enabled = false` now reads as account suspension (blocking both self-activation and application approval until restored individually in SQL).
- **Authorization stays in the database.** Intake and manager access are enforced server-side. `app_hold` only controls whether the web app shows the workspace or the "temporarily unavailable" screen to non-operators.
- **It fails safe.** If the website can't read the status on first load, it shows the hold screen.

### Self-service and capacity switches (requires the self-service release)

Once the self-service release is deployed (in order: encrypted backup → `beta-email` Edge Function → hosted migrations → immediate frontend upload → Jan 5–9 synthetic rehearsal → Jan 11 go/no-go), three additional owner-only switches (`activation`, `creation`, `requests`) and the platform active-class ceiling (`60` to start) live in the database and start closed (`false`). Change any subset without redeploying via `private.set_class_capacity_controls(p_activation_open, p_creation_open, p_requests_open, p_active_class_ceiling, p_note)`; passing `null` leaves a value alone.

| Goal | SQL |
| --- | --- |
| Open self-service activation, class creation, and capacity requests (starting ceiling 60) | `select private.set_class_capacity_controls(p_activation_open => true, p_creation_open => true, p_requests_open => true, p_active_class_ceiling => 60, p_note => 'open self-service');` |
| Pause self-activation only (existing beadles keep working; `/apply` shows manual form when `applications_open = true`) | `select private.set_class_capacity_controls(p_activation_open => false, p_note => 'pause self-activation');` |
| Pause new class creation only (existing beadles keep managing existing classes; also stops manually approved beadles from creating new classes) | `select private.set_class_capacity_controls(p_creation_open => false, p_note => 'pause class creation');` |
| Pause extra-slot capacity requests only | `select private.set_class_capacity_controls(p_requests_open => false, p_note => 'pause capacity requests');` |
| Change the platform active-class ceiling without redeploy | `select private.set_class_capacity_controls(p_active_class_ceiling => 60, p_note => 'adjust ceiling');` |
| Close all three self-service switches (pre-launch / rehearsal restore) | `select private.set_class_capacity_controls(false, false, false, 60, 'restore prelaunch');` |

How `private.set_class_capacity_controls` interacts with `private.set_launch_state`:

- **`private.set_launch_state` keeps its existing scope.** It still controls `applications_open`, `manager_access_open`, and `app_hold`.
- **Closing `manager_access_open` stops existing beadles too.** Closing `activation` or `creation` does not stop existing beadles from managing existing classes.
- **New class creation needs `creation` open even for manually approved beadles.** If using the manual-approval fallback after self-service migrations are applied, keep `p_activation_open => false` and set `p_creation_open => true`.
- **Rollback to manual approval preserves data.** Close activation and requests but keep creation open with `select private.set_class_capacity_controls(p_activation_open => false, p_creation_open => true, p_requests_open => false, p_note => 'rollback to manual approval');`, then reopen manual intake with `private.set_launch_state(p_applications_open => true, ...)`. Existing classes and records stay untouched. Do **not** use `private.set_manager_access_open(false, true)` during rollback or emergency pause: bulk-disabling `pilot_beadles` rows now reads as suspension, blocking self-activation and causing application approvals to be refused with `"Manager access is suspended."`.

#### Pre-opening denied-applicant safety review (requires the self-service release)

Suspension uses `pilot_beadles.enabled = false`. In the self-service release, a disabled `pilot_beadles` row blocks self-activation, and approving an application no longer re-enables it (approval is refused with `"Manager access is suspended."`). Meanwhile, any verified `@adnu.edu.ph` account without a `public.pilot_beadles` row can self-activate once activation opens, and older rows may have been disabled in bulk by `private.set_manager_access_open(false, true)` rather than for cause. Run this full review **before activation is first opened** (starting with the Jan 5–9 rehearsal) and re-check for any newer denials before Jan 12.

1. Read-only query listing all denied applications and any existing `pilot_beadles` status:

```sql
select
  a.id as application_id,
  a.user_id,
  a.applicant_email,
  a.applicant_name,
  a.submitted_at,
  a.reviewed_at,
  a.decision_note,
  pb.enabled as pilot_beadle_enabled
from public.beadle_applications a
left join public.pilot_beadles pb on pb.user_id = a.user_id
where a.status = 'denied'
order by a.reviewed_at desc nulls last, a.submitted_at desc;
```

2. Guarded insert template for each declined applicant who must remain blocked (replace `<auth-user-uuid>` after verifying the row above; writes a row only if that UUID has a `denied` application):

```sql
insert into public.pilot_beadles (user_id, enabled)
select a.user_id, false
from public.beadle_applications a
where a.user_id = '<auth-user-uuid>'
  and a.status = 'denied'
on conflict (user_id) do update
set enabled = false
returning user_id, enabled;
```

3. Read-only query listing all existing disabled `pilot_beadles` rows (so rows disabled in bulk earlier can be distinguished from for-cause suspensions):

```sql
select
  pb.user_id,
  pb.enabled,
  u.email,
  a.status as application_status,
  a.reviewed_at as application_reviewed_at,
  a.decision_note
from public.pilot_beadles pb
left join auth.users u on u.id = pb.user_id
left join public.beadle_applications a on a.user_id = pb.user_id
where pb.enabled = false
order by pb.user_id;
```

4. Guarded single-UUID update template to deliberately restore one disabled row (for example, a row disabled in bulk rather than for cause, or before approving a cleared applicant on `/operator` once the self-service release is deployed):

```sql
update public.pilot_beadles
set enabled = true
where user_id = '<auth-user-uuid>'
  and enabled = false
returning user_id, enabled;
```

## Shared Wi-Fi and public demo feedback (P1-11)

The active campus setting (applied December 15, 2026) allows 30 accepted responses per network per Manila calendar day. The installation default is 3. The separate rolling 24-hour limits remain 300 accepted responses overall and 25 individual demo notification emails. Additional accepted feedback still appears in the dashboard. A single network could use all 25 notifications or submit another 30 responses after midnight.

Check the current settings on the authorized project before changing them. Only run the update with release approval. It takes effect on the next submission without rebuilding the site.

```sql
select per_visitor_daily_limit, global_daily_limit, daily_email_limit
from private.demo_feedback_settings where id;
```

Apply the campus setting only from the expected baseline. Expect one row with 30, 300 and 25. If no row returns, check the current values before proceeding.

```sql
update private.demo_feedback_settings
set per_visitor_daily_limit = 30
where id and per_visitor_daily_limit = 3
  and global_daily_limit = 300 and daily_email_limit = 25
returning per_visitor_daily_limit, global_daily_limit, daily_email_limit;
```

Roll back with separate authorization if needed. Existing counters and responses remain intact. Networks already at or above 3 must wait until Manila midnight for new submissions.

```sql
update private.demo_feedback_settings
set per_visitor_daily_limit = 3
where id and per_visitor_daily_limit = 30
returning per_visitor_daily_limit, global_daily_limit, daily_email_limit;
```

Compare aggregate counts for the last two Manila dates. A shortfall can indicate missing address headers. Matching counts show that requests were counted, but cannot prove that different networks had distinct addresses. The server uses Cloudflare's connecting IP, groups IPv6 addresses by /64 and applies only the global cap if the header is absent. Keep addresses, salts, hashes and response content out of reports.

```sql
with days as (
  select (now() at time zone 'Asia/Manila')::date - n as d
  from generate_series(0, 1) n
)
select d,
  (select count(*) from private.demo_feedback
   where (created_at at time zone 'Asia/Manila')::date = d) as responses,
  (select coalesce(sum(accepted), 0) from private.demo_feedback_rate where day = d) as counted,
  (select count(*) from private.demo_feedback_rate where day = d) as networks
from days order by d;
```

## Operator page

Sign in with the operator account and open `/operator` (account menu → Operator). It lists pending beadle applications with Approve/Decline (each asks for confirmation), recent decisions, failed or needs-review email jobs, the latest signed-in and demo feedback, and the current launch switches. Switches are read-only there; change them with the SQL above. Approval emails are still manual while applicant emails are off. Once deployed (*requires the self-service release*), `/operator` also lists pending extra-slot capacity requests (submitted only at a beadle's limit, with a required reason and one pending request per person) for John to approve, partly approve, or decline; decisions show in the app with no decision emails in this release.

## Daily operator digest

`beadles-operator-digest` (installed by [beta-cron.sql](supabase/beta-cron.sql)) runs `private.enqueue_operator_digest()` at 08:00 Asia/Manila. On days with something to report (pending applications, new applications or feedback in the last 24 hours, or failed/needs-review email jobs — plus pending capacity requests once the self-service migrations and updated `beta-email` function are deployed, *requires the self-service release*) it queues one `digest` email to the operator with those counts, the launch switches and a link to `/operator`. Quiet days send nothing. It uses the same queue, sender and pause control (`email_notice_version`) as the other operator emails. To stop it: `select cron.unschedule('beadles-operator-digest');`.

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
2. Confirm `/privacy` and the `/feedback` privacy notice disclose Resend, the data carried in feedback emails, that tracking is off, and that generic application alerts omit applicant personal data. Publish the current notice version (`2026-12-31` once migration `20261231140000` is applied; `2026-12-16` until then, or a newer version if copy changes again). For application and signed-in feedback jobs, the queue checks that the submission version matches `private.beta_settings.email_notice_version`. Applying the migration does not backfill historical submission jobs.
3. After separate authorization, deploy the `beta-email` Edge Function using the repo config. Store `BETA_APP_ORIGIN=https://beadle-app.pages.dev`, `BETA_SENDER_ADDRESS=onboarding@resend.dev`, `BETA_RESEND_API_KEY`, and `BETA_CRON_SECRET` in **Edge Function secrets** (add `BETA_FEEDBACK_INBOX` only if enabling applicant emails later). The function also uses the injected `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Use a random Cron secret of at least 32 bytes. Store the same value as `beadles_beta_cron_secret` in **Supabase Vault**, and the target Supabase API origin without a trailing slash as `beadles_beta_supabase_origin`. Keep these secrets out of the frontend, SQL source and chat. The function authenticates the scheduler with the dedicated secret before claiming work.
4. Run [beta-cron.sql](supabase/beta-cron.sql) as the authorized database operator to install the `beadles-beta-email` job (the retired `beadles-beta-progress` job is no longer installed; `retention-cron.sql` unschedules it). The minute job stays idle until `email_notice_version` is configured and the Vault values exist. Set `private.beta_settings.email_notice_version = public.active_privacy_notice_version()` when ready for authorized synthetic delivery. Verify the Cron run status, one synthetic application alert, and one synthetic feedback email to `jfespiritu@adnu.edu.ph` (confirming `Reply-To` works). Clear `email_notice_version` to pause new claims. An already claimed request may finish.

### Investigate failed or uncertain mail

Inspect the private queue in Supabase. Use the job UUID, attempt count, kind, state and provider ID. The worker records provider acceptance as `sent`. Mailbox delivery is verified separately. A send uses `beadles-beta/<job-uuid>` as its stable idempotency key. There are up to five attempts, with a two-minute claim lease and retry delays of one, two, four and eight minutes. Timeouts, expired leases and inconclusive responses preserve uncertainty. At 23 hours after the first claim the worker stops retrying, allowing margin under Resend's documented 24-hour idempotency window. A provider conflict or a change to the approved recipient or permission can also require operator review. If the gate closes before a ready email's first attempt, it moves to the paused template. If it closes after an attempt, the worker flags it for review to preserve the original idempotent request. [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys)

Since `20261218120000_email_fixes.sql`: a job still `pending` with no attempts 7 days after it became due is marked `failed` with outcome `expired_unsent` (it shows on `/operator`) instead of sending late. When new beadle access opens (`approvals_open` false → true) and applicant emails are on, every approved applicant with enabled access who was not already sent a `ready` email gets one `access_open` email ("Your Beadles++ beadle access is now open"); closing and reopening never queues a second one. If access closes again before it is claimed, the job is held as `needs_review` (`access_changed`). `/operator` marks pending applicants whose `pilot_beadles` row is disabled, because approval re-enables it (before the self-service release; once the self-service release is deployed, approving an application no longer re-enables a disabled row and is refused with `"Manager access is suspended."` until the row is deliberately restored in SQL first).

For `needs_review` or a failed job, reconcile against the provider and the current application and manager status before sending anything. Leave uncertain deliveries on hold until resolved. To use a manual confirmation, stop automated claims for that job and wait for any in-flight lease to settle first. After checking provider acceptance and establishing that the message needs manual handling, set the job to `manually_handled` in an operator SQL session and use the existing university email workflow with the current ready, paused or declined wording. When the browser review is unavailable, the SQL operator can still call `private.review_beadle_application(<application-uuid>, 'approved' | 'denied')` for a pending application and verify the resulting decision, gate and permission. Do not re-run a decision to retry email.

```sql
update private.beta_email_queue
set state = 'manually_handled', updated_at = now()
where id = '<job-uuid>' and state in ('pending', 'failed', 'needs_review')
returning id;
```

If the update returns no row, recheck the state before sending. If a job is stuck in `sending` past its lease, check acceptance with the provider before resolving the expired lease from the SQL Editor. Pause claims through `email_notice_version` first if the worker is still active. Record any manual send in the operator's private log. The automatic worker leaves `manually_handled` jobs alone.

The application, settings and queue are included in database backups that capture `public` and `private`. On restore, keep the scheduler and delivery disabled while reconciling outstanding jobs with the provider. An older backup can predate provider acceptance and contain an apparently unsent job. Vault/Edge configuration needs separate recovery handling.

## Closed-beta progress (retired)

Retired by `20261212120000_public_launch_hardening.sql`: the landing page no longer shows this panel, `public.beta_progress_snapshot` is no longer readable by visitors, and the nightly refresh job is unscheduled. The rest of this section is kept as historical context only.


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

V3 enforces up to 10 active classes per enabled beadle while V4 adds global approval gating via `manager_access_open()` (the earlier 23-class global slot cap was removed in V3/V4). Confirm the target migration ledger, gate state, and occupied class count before adding test accounts. Verify the current Google sign-in audience, remaining write and provider budgets, and one authorized synthetic smoke pass before onboarding the full cohort. Measure overlapping attendance writes on the target staging setup before treating an expanded cohort as ready.

## V5 public launch retention, privacy requests, and incident ownership

Beadles++ is an independent, optional attendance tool for ADNU beadles and students running alongside the existing university attendance process, where the course professor remains responsible for attendance decisions and final grades.

### Owner responsibility and privacy contact

- John Francis Espiritu (or the designated app owner) handles technical crashes, suspected data leaks, policy violations, and app-level privacy requests.
- Public privacy and support contact: `jfrancis.espiritu@gmail.com` (configured via `VITE_PRIVACY_CONTACT` in Cloudflare Pages build variables so it can be overridden before launch without code changes).
- Active privacy notice version: `2026-12-31` once migration `20261231140000` is applied; `2026-12-16` until then. The PDF sharing notice keeps its own version, `2026-12-02` (`PDF_NOTICE_VERSION`, browser-only). The privacy notice version is stored in `private.privacy_policy_config.active_notice_version` and exposed via `public.active_privacy_notice_version()`.

### Daily scheduled expiry job (`retention-cron.sql`)

- [retention-cron.sql](supabase/retention-cron.sql) schedules `private.purge_expired_classes(25)` daily at `02:15 Asia/Manila` (`18:15 UTC`) under job name `'beadles-retention-purge'`. Install it only after applying `20261202120000_v5_public_launch_controls.sql`. The same script schedules `private.purge_expired_demo_feedback()` (`beadles-demo-feedback-purge`, 02:30) and `private.prune_mutation_receipts()` (`beadles-receipt-prune`, 02:45; keeps 14 days of retry receipts), `private.purge_expired_applications_and_feedback()` (`beadles-application-feedback-purge`, 02:50; deletes access requests older than 12 months unless the account still has enabled beadle access, and in-app feedback and all capacity requests older than 12 months from submission, including pending requests and related account-level audit rows), and unschedules the retired `beadles-beta-progress` job.
- Check job runs and `private.class_retention_log` for `'purge_expired'` and `'purge_failed'` actions. Log entries store only `class_id`, `action`, `scheduled_delete_after`, and safe counts or `sqlstate` + `as_of_date`, with zero student names or attendance data.
- If a run records `'purge_failed'` or leaves `remaining_expired > 0`:
  1. Inspect the logged `sqlstate` and `class_id` in `private.class_retention_log`.
  2. Check `cron.job_run_details` for lock timeouts or statement errors.
  3. Retry safely in an operator SQL session with `select private.purge_expired_classes(25);` (or inspect a single blocked class and run `select private.purge_single_class('<class-uuid>', 'scheduled_expiry');`).
- Whenever an early class deletion or privacy erasure removes a whole class before its `delete_after` date, copy the returned `class_id` into the operator's external off-DB tombstone UUID ledger immediately so backup restores cannot reintroduce it.

### Owner-only SQL procedures (`20261202120000_v5_public_launch_controls.sql`)

All owner maintenance routines live in `private`, run with `security definer`, and have `execute` revoked from `public`, `anon`, `authenticated`, and `service_role`. Run them only from an authorized operator SQL session.

- **Correct a mistaken semester month.** If a beadle selected the wrong `term_start_month` or `term_end_month` at class creation (`edit_class` rejects term month changes in normal UI), run:

  ```sql
  select private.correct_class_term_months(
    '<class-uuid>',
    'YYYY-MM-01',
    'YYYY-MM-01',
    '<factual reason>'
  );
  ```

  This validates the 1-to-12-month span, recalculates `delete_after` via `private.compute_class_delete_after`, increments `revision`, and logs `'owner_term_correction'` in `private.class_retention_log`. Rejects `synthetic_beta` and tombstoned classes.

- **Handle an RA 10173 withdrawal, access, correction, or erasure request (with or without an account).**
  1. **Identity check and turnaround.** Verify the requester's identity before acting. For students without a Beadles++ account, confirm class code/section, full roster name, and corroborating course details through a direct private reply (or via the class beadle/professor without exposing other classmates' data). Acknowledge requests within 48 hours and target completion within 7 calendar days for routine withdrawal/erasure or correction triage.
  2. **Withdrawal for future meetings vs. full erasure.** If a classmate simply withdraws from future Beadles++ tracking and stays on the existing university attendance sheet, the class beadle uses `remove_enrollment` (`m2_command`), which sets `removed_at`, revokes join requests, clears `linked_user_id`, and removes student membership while keeping historical snapshots if already published. If the classmate requests full RA 10173 erasure (including past records) or has no account and withdraws completely, the owner runs:

     ```sql
     select private.erase_student_enrollment(
       '<class-uuid>',
       '<enrollment-uuid>',
       '<factual reason>'
       -- , '<user-uuid>'  optional: the student's account, only for a removal made before 20261212120000
     );
     ```

     It also works after `remove_enrollment`, including when the removal deleted an enrollment with no published history: removals record the unlinked account privately in `private.enrollment_unlinks`. Copy the returned `class_id`, `enrollment_id` and `user_ids` (IDs only) into the erasure section of the off-DB ledger so `private.reapply_student_erasures` can replay it after a restore.

     This scrubs the student's entries from `attendance_corrections`, `attendance_records`, `session_roster`, `attendance_drafts` (`marks` and `roster`), `join_requests`, `enrollments`, `class_memberships` (student role only), `audit_events`, and `mutation_receipts` without altering other classmates' marks, and logs `'owner_student_erasure'` with zero student PII in `private.class_retention_log`.

- **Account deletion request (privacy notice §4).** After verifying the requester, refuse while the account is the main beadle of a live class (hand the class over or let it expire first). Next, **check whether the account is suspended first** (`select enabled from public.pilot_beadles where user_id = '<uid>';`). Then run `private.erase_student_enrollment` for each class enrollment linked to the account (find already-removed enrollments with `select class_id, enrollment_id from private.enrollment_unlinks where user_id = '<uid>';` and pass the account UUID as `p_user_id` for those) and record the returned IDs in the erasure ledger. Then, in one transaction:
  - **Only after the self-service release:** delete account-level audit rows for its capacity requests and adjustments (`delete from public.audit_events where class_id is null and (entity_id in (select id from public.class_capacity_requests where user_id = '<uid>') or (operation = 'adjust_class_capacity' and entity_id = '<uid>'));`) and the account's `public.class_capacity_requests` rows. Before the self-service release, skip both capacity steps.
  - **On all releases:** delete the account's `public.beadle_applications`, `private.beta_feedback`, `public.privacy_consents`, `public.beadle_contacts`, remaining `public.join_requests` (`user_id = '<uid>'`), and account-level history (`delete from public.audit_events where class_id is null and actor_id = '<uid>'; delete from public.mutation_receipts where class_id is null and actor_id = '<uid>';`), and clear `private.pilot_beadle_permissions` (`claimed_by = null, claimed_at = null`) where `claimed_by` equals the account. Delete the account's `public.pilot_beadles` row **only if it is not suspended** (skip deleting `public.pilot_beadles` when `enabled = false` after the self-service release and notice `2026-12-31`).
  - **Suspended accounts (*requires the self-service release and notice `2026-12-31`*):** Because `public.pilot_beadles.user_id` references `auth.users(id)`, keeping a suspension requires keeping the `auth.users` sign-in record too. In the same transaction, reset the kept disabled row so it holds only the suspension: `update public.pilot_beadles set class_allowance = default, activated_at = null, responsibility_version = null where user_id = '<uid>' and enabled = false;`. Keep both the `auth.users` sign-in record (account identifier, email address and Google account name) and that disabled `public.pilot_beadles` row while the suspension applies, and skip deleting `auth.users` so deleting an account cannot undo the suspension. Record the pending deletion (user ID and date only) in the existing off-DB erasure ledger so it is not forgotten.
  - **When a suspension is lifted (review step):** When John lifts a suspension or decides it no longer applies for an account listed as a pending deletion in the off-DB erasure ledger, rerun the entire account deletion procedure above (the person could still sign in and create new records while suspended), including deleting `public.pilot_beadles`, and then run the `auth.users` reference checks and Auth admin API deletion below.
  - **Deleting `auth.users` (non-suspended accounts, or after lifting a suspension):** The bare `auth.users` row stays only while past class history references it. Before deleting it through the Auth admin API, confirm `select count(*) from public.audit_events where actor_id = '<uid>'` and the same count on `public.mutation_receipts` both return 0 (any remaining rows belong to classes not yet purged). If the Auth deletion still fails with a foreign-key error, the account is referenced by other class history (for example `classes.created_by`, `join_requests.reviewed_by` or attendance `actor_id` columns); leave the bare record until those classes are purged.
  - **Turnaround:** Reply within 15 days for every account deletion request.
- **Legacy beta classes (`record_kind = 'synthetic_beta'`).** Existing pre-V5 classes are tagged `record_kind = 'synthetic_beta'` with `null` `term_start_month`, `term_end_month`, and `delete_after` (enforced by `classes_retention_consistency`). Keep them explicitly on the synthetic practice path; never guess semester dates or silently convert them into `real` classes.

### Fallback custodian and instructor substitution continuity

- **Beadle fallback custody.** Each class's main beadle keeps an access-restricted paper or spreadsheet fallback sheet alongside Beadles++, restricted solely to the assigned beadle and the course professor.
- **Compromised or unavailable beadle.** If a beadle account is compromised, suspended, or suspected of policy violations, revoke manager access immediately in SQL:

  ```sql
  update public.pilot_beadles
  set enabled = false
  where user_id = '<auth-user-uuid>'
  returning user_id;
  ```

  Keep the disabled row in `public.pilot_beadles` so re-signing in does not re-enable it. Under the self-service release (*requires the self-service release*), to suspend an account that has not yet activated (no `pilot_beadles` row yet), insert a disabled row directly:

  ```sql
  insert into public.pilot_beadles (user_id, enabled)
  select u.id, false
  from auth.users u
  where u.id = '<auth-user-uuid>'
  on conflict (user_id) do update
  set enabled = false
  returning user_id, enabled;
  ```
- **Instructor substitution.** When the main beadle is absent or paused, the course professor records attendance on the restricted fallback sheet or designates a substitute under the class's existing process. Never share a beadle's Google session or issue temporary in-app manager grants for a single meeting.
- **Reconciliation on return.** Once the main beadle returns or a verified replacement is approved, refresh the class roster and meeting state and reconcile the fallback sheet row-by-row against Beadles++ by stable enrollment ID before resuming app-led publication.

### Capacity and first-intake guardrails

- **Manual-approval baseline / fallback:** Keep first-intake onboarding capped through the manual approval gate (`private.set_launch_state` / `private.manager_access_config.approvals_open`), 100 enrollments per class, and an initial operator target of 25–30 approved beadles. The 10-active-class default cap per beadle applies only **before** the self-service migrations; once those migrations are applied, manually approved beadles also start at 2 active managed classes (and request extra slots in the app up to 10, reviewed in `/operator`).
- **Self-service capacity guardrails (*requires the self-service release*):**
  - **Per-beadle allowance:** 2 active managed classes by default, expandable up to 10 via at-limit extra-slot requests submitted in the app and reviewed by John in `/operator` (reason required, one pending request per person). Joined and archived classes do not count, allowances do not expire, and reducing an allowance never removes existing classes.
  - **Platform active-class ceiling:** 60 active classes to start (the existing 25–30 beadle target × 2), adjusted without redeploy via `private.set_class_capacity_controls(p_active_class_ceiling => ...)`.
  - **Creation rate limit:** `allowance + 3` classes per account per 7 days.
  - **Switch isolation:** `private.set_class_capacity_controls` can pause activation, new class creation, or capacity requests independently without stopping existing beadles from managing existing classes (closing `manager_access_open` via `private.set_launch_state` stops existing beadles too).
- Monitor the write budget: 120 writes per account per minute, 5,000 per account per rolling 24 hours, and 256 MiB of combined `mutation_receipts` plus `audit_events` relation size (shared advisory lock `7726002`). Check `select pg_size_pretty(pg_total_relation_size('public.mutation_receipts') + pg_total_relation_size('public.audit_events'));` weekly. Relation size only shrinks after `VACUUM FULL`; if the size limit trips, run `select private.prune_mutation_receipts();` and then, in a maintenance window with writes paused, `vacuum full public.mutation_receipts;` before reopening writes.
- Review budget consumption after each week of the initial cohort, stop expanding approvals or raising the platform ceiling at 75%, pause app-led recording before 90%, and confirm database lock waits and latency before lifting the cap.
