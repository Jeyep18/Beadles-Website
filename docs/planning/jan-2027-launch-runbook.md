# Beadles++ January 2027 launch runbook

Updated December 31, 2026 (`Asia/Manila`). Single operational playbook for the **Jan 4** public demo & feedback campaign, **Jan 5–9** synthetic production rehearsal, **Jan 11** go/no-go decision, and **Jan 12** early-access launch. The self-service release went live on December 31, 2026 with every switch closed, so steps marked *requires the self-service release* are now available. They are not accepted until the Jan 5–9 rehearsal passes. The December 24 baseline is kept as history.

Related docs:
- [First-intake launch checklist](first-intake-checklist.md)
- [Public launch post drafts](public-launch-post-draft.md)
- [Operations runbook](../../backend/STAGING_OPERATIONS_RUNBOOK.md)
- [Backup runbook](../../backend/STAGING_BACKUP_RUNBOOK.md)

## Real-record rules

John settled these on December 2, 2026 ([decisions](decisions.md)). They apply to self-service and manual approval:

- The beadle shares the notice, gets each classmate's agreement before entering their name, keeps minimal proof and attests in the app.
- Names come from classmates who agreed. Copying an official list from a professor, portal or registrar is outside this decision and needs the university's permission first.
- Anyone who declines or withdraws stays on the regular attendance process with no penalty.
- The beadle's attestation also covers classmates under 18 (decided December 31, 2026).

| Still to settle | Owner | Affects |
| --- | --- | --- |
| The app tells beadles to enter and check names from "the official class list", which contradicts the rule above | John | Class creation and join wording |

## Live release (December 31, 2026)

| Layer | Current verified state |
| --- | --- |
| Deployed source | `28372b5` (PRs #27–#34), tag `release-2026-12-31` |
| Cloudflare Pages (`beadle-app`) | Deployment `6f43134a` · bundle `index-nsAewjlt.js` · rollback target `449be6cc` (source `75e7eb5`), only with the [notice rollback](#roll-back-the-self-service-frontend) |
| Supabase project | `beadle-m1-staging` · 27/27 migrations applied, through `20261231150000` |
| Edge Function | `beta-email` version 10 · `ACTIVE` |
| Privacy & email notice version | `2026-12-31` |
| Launch switches | `applications_open = false`, `manager_access_open = false`, `app_hold = true`, `applicant_emails_enabled = false` |
| Self-service switches | activation, creation and requests all `false` · active-class ceiling `60` |
| Release checks | Encrypted backup restored and decrypted · public pages load · one synthetic demo response stored |
| Not verified | Hosted Google sign-in, access rules between accounts, physical phones and inbox delivery on this release (Jan 5–9 rehearsal) |

Feedback limits, scheduled jobs, backup procedure and deferred items are unchanged from the table below.

## Previous baseline (December 24, 2026)

| Layer | Verified state on December 24 |
| --- | --- |
| Git `main` (deployed source) | `c7f2c71` (PRs #3–#19 merged; P0, P1 non-deferred, P2-1/2/3/5 complete) |
| Cloudflare Pages (`beadle-app`) | `https://beadle-app.pages.dev` · deployment `c94ea44c` · bundle `index-CSlRNJo3.js` (direct upload via Wrangler) · rollback target `3f85131f` |
| Supabase project | `beadle-m1-staging` (`riuqcidncnxfmlfnhrnx`) · Free plan · 23/23 migrations applied |
| Edge Function | `beta-email` version 9 · `ACTIVE` · plain text only while the sender is `onboarding@resend.dev` |
| Privacy & email notice version | `2026-12-16` (`public.active_privacy_notice_version()` and `private.beta_settings.email_notice_version`) |
| Launch switches | `applications_open = false`, `manager_access_open = false`, `app_hold = true`, `applicant_emails_enabled = false` |
| Public demo feedback limits | `30` per network / Manila day · `300` global / 24h · `25` email alerts / 24h |
| Scheduled jobs (`pg_cron`) | `beadles-beta-email`, `beadles-operator-digest` (08:00 Manila), `beadles-retention-purge` (02:15), `beadles-demo-feedback-purge` (02:30), `beadles-receipt-prune` (02:45), `beadles-application-feedback-purge` (02:50) |
| Off-PC encrypted backup | `node backend/scripts/backup-hosted.mjs --passphrase-file <file>` → Google Drive `Beadles++ Backups` (retain latest 3) |
| Local load capacity evidence | 30 concurrent saves / 20 concurrent publishes (50- and 100-student rosters + concurrent exact retries): worst-case p95 `239.8 ms` (< `1,500 ms`), 0 errors, 0 duplicates |
| Deferred items | **P1-4** custom email sending domain (needed before Jan 12 automated applicant emails) · **P2-4** per-class write lock split (revisit above ~50 concurrent writers) |

> **Important:** Run every SQL snippet below in **Supabase Dashboard → SQL Editor** on project `beadle-m1-staging` (`riuqcidncnxfmlfnhrnx`). All `private.*` functions are owner-only and unreachable from the browser API.

---

## Milestone 1 — Jan 4: Public demo & feedback campaign

**Goal:** Drive ADNU visitors to try `https://beadle-app.pages.dev/demo` without signing in and submit feedback. Applications stay closed and workspace hold stays on.

### 1. Pre-flight check (10 minutes before posting)

Run this read-only check in Supabase SQL Editor:

```sql
select private.launch_state();

select per_visitor_daily_limit, global_daily_limit, daily_email_limit
from private.demo_feedback_settings where id;

select jobname, schedule, active
from cron.job
where jobname like 'beadles-%'
order by jobname;

select state, count(*)
from private.beta_email_queue
group by state
order by state;
```

Confirm:
1. `applications_open = false`, `manager_access_open = false`, `app_hold = true`.
2. `demo_feedback_settings` returns `30 | 300 | 25`.
3. All 6 `beadles-*` cron jobs are `active = true`.
4. No unexpected `failed` or `needs_review` jobs in `private.beta_email_queue`.
5. Public URLs load cleanly on your phone: `/` (shows **Try the demo** + **Beadle applications & status**), `/demo`, `/privacy`, `/about`, `/guide`.
6. Latest weekly encrypted backup in Google Drive (`Beadles++ Backups`) is less than 7 days old.

### 2. Publish & monitor (Jan 4–11)

- Post the **Jan 4** draft from [public-launch-post-draft.md](public-launch-post-draft.md) (after your final wording review).
- Check the 08:00 Asia/Manila daily operator digest email and `/operator` for new demo feedback or failed email jobs.
- Keep Supabase Free active during the holidays (the minute `beadles-beta-email` and daily `pg_cron` jobs generate regular activity, and you can also check Supabase Dashboard → Project Health once a week).
- To verify shared campus Wi-Fi counting without reading raw IPs, run the two-day aggregate query in [STAGING_OPERATIONS_RUNBOOK.md](../../backend/STAGING_OPERATIONS_RUNBOOK.md#shared-wi-fi-and-public-demo-feedback-p1-11).

### 3. Jan 4 emergency rollback

- **Demo feedback spam from one network:** Lower the per-network limit back to `3`:
  ```sql
  update private.demo_feedback_settings
  set per_visitor_daily_limit = 3
  where id and per_visitor_daily_limit = 30
  returning per_visitor_daily_limit, global_daily_limit, daily_email_limit;
  ```
- **Broken frontend asset:** Roll back directly in **Cloudflare Dashboard → Workers & Pages → `beadle-app` → Deployments** (reverts static files only; leaves database untouched).

---

## Milestone 2 — Before Jan 12: P1-4 sending domain (for automated applicant emails)

Skip this section only if you explicitly decide to keep `applicant_emails_enabled = false` and send every approval/decline email manually from Gmail, or if you launch with self-service activation (*requires the self-service release*, where capacity-request decisions show in the app with no decision emails in this release and pending requests are counted in the 08:00 digest).

### Exact setup order

1. **Purchase a domain** (e.g., Cloudflare Registrar `.com`, ~US$10–11/yr). Keep `https://beadle-app.pages.dev` as the web app URL.
2. **Verify the domain in Resend:**
   - Add the domain in **Resend → Domains**, publish the SPF, DKIM, and DMARC DNS records, and wait until Resend shows **Verified**.
   - Turn **Open Tracking** and **Click Tracking** **OFF** on that domain.
3. **Update Edge Function secrets** in Supabase (Dashboard → Edge Functions → Secrets, or `supabase secrets set`):
   - `BETA_SENDER_ADDRESS=hello@<your-domain>` (or `BETA_SENDER_DOMAIN=<your-domain>`)
   - `BETA_FEEDBACK_INBOX=jfrancis.espiritu@gmail.com` (used for Reply-To on applicant emails)
   - Verify `BETA_APP_ORIGIN=https://beadle-app.pages.dev`, `BETA_RESEND_API_KEY`, and `BETA_CRON_SECRET` remain set.
4. **Verify queue is clear before enabling:**
   ```sql
   select kind, state, count(*)
   from private.beta_email_queue
   where state in ('pending', 'sending', 'failed', 'needs_review')
   group by kind, state;
   ```
   Stale jobs older than 7 days auto-expire as `expired_unsent` (`20261218120000_email_fixes.sql`), so historical drafts cannot send unexpectedly.
5. **Enable automated applicant emails:**
   ```sql
   update private.beta_settings
   set applicant_emails_enabled = true,
       email_notice_version = public.active_privacy_notice_version()
   where id
   returning applicant_emails_enabled, email_notice_version;
   ```
6. **Verify with one synthetic non-operator `@adnu.edu.ph` applicant** during Milestone 3 below (confirm receipt + approval/decline email lands in inbox, not spam, with correct Reply-To).

---

## Milestone 3 — Jan 5–9: Authorized synthetic rehearsal

Run one bounded synthetic rehearsal on `https://beadle-app.pages.dev` before Jan 11 (requires your explicit authorization for each hosted mutation).

### Self-service release deployment order (requires the self-service release)

**Completed December 31, 2026. Do not run it again.** Steps 1 to 5 are done; continue at step 6. The order used was:

1. Take and verify an off-PC encrypted backup (`node backend/scripts/backup-hosted.mjs --passphrase-file <path-to-passphrase-file>`) and upload to Google Drive `Beadles++ Backups`.
2. Deploy the updated `beta-email` Edge Function. It works before and after the migrations, and adds pending capacity requests to the 08:00 digest once they exist.
3. Build and check the new frontend, note the live Cloudflare Pages deployment as the rollback target, and confirm no application or feedback email is `pending` or `sending` in `private.beta_email_queue`.
4. Apply the four hosted migrations (`20261231120000` to `20261231150000`) at a quiet time. All three new owner-only switches (`activation`, `creation`, `requests`) start closed (`false`) with platform active-class ceiling `60`.
5. **Upload the new frontend to Cloudflare Pages (`beadle-app`) immediately.** Until then the old website sends notice `2026-12-16`, so demo feedback, applications, privacy acceptance and joining are rejected. Submit one demo response to confirm. If the upload fails, use the notice rollback below. Never upload the new frontend before the migrations, because signed-in pages would not load.
6. Run the synthetic rehearsal below (Jan 5–9), complete the Jan 11 go/no-go, and open switches only on Jan 12.

#### Roll back the self-service frontend

Use this only while the workspace hold is on. After launch, close the affected switch and fix forward: the old website would keep asking anyone who accepted both notices to accept again. Roll back Cloudflare Pages to the noted deployment, then immediately restore the notice that website sends:

<!-- notice-rollback -->
```sql
begin;
select private.set_class_capacity_controls(false, false, false, null, 'frontend rollback');
update private.privacy_policy_config
set active_notice_version = '2026-12-16', updated_at = now()
where id and active_notice_version = '2026-12-31';
update private.beta_settings
set email_notice_version = '2026-12-16'
where id and email_notice_version = '2026-12-31';
commit;
select public.active_privacy_notice_version();
```

Expect `2026-12-16`. Accepted notices and a paused (`null`) email setting are kept. Existing classes and attendance keep working, but new classes stay closed. To go forward again, upload the new frontend and run the same SQL with the two dates swapped. Do not rerun the migration.

> **Important (requires the self-service release):** Once self-service migrations are applied, creating new classes requires class creation to be open (`p_creation_open => true` via `private.set_class_capacity_controls`) even for manually approved beadles.

### 1. Pre-rehearsal backup

Note the current count of `real` classes first. It was `1` on December 31, 2026: John's own class with synthetic students, which stays.

Run with Docker Desktop running:

```powershell
node backend/scripts/backup-hosted.mjs --passphrase-file <path-to-passphrase-file>
```

Upload the `.tar.gpg` and `.sha256` to Google Drive `Beadles++ Backups`.

### 2. Rehearse application intake & `/operator` review

1. Open intake only (no redeploy):
   ```sql
   select private.set_launch_state(p_applications_open => true, p_note => 'rehearsal: open intake');
   ```
2. Within 60 seconds, reload `https://beadle-app.pages.dev/` in a private browser window and confirm the primary CTA switches to **Apply for early access**.
3. Sign in with a synthetic test `@adnu.edu.ph` account on `/apply`, accept the active notice (`2026-12-31` after `20261231140000_self_service_notice.sql`, or `2026-12-16` on the Dec 24 baseline), and submit an application.
4. Open `/operator` as `jfespiritu@adnu.edu.ph`:
   - Confirm the synthetic application appears under pending applications.
   - Verify a non-operator account gets `403` / denied on `/operator`.
   - Approve the application once, then confirm a second decision attempt is rejected (`409` / already decided).
   - If P1-4 is active, confirm the applicant receives the receipt and decision email.

### 3. Rehearse manager access, class creation, attendance & isolation

1. Lift workspace hold and open manager access briefly for the rehearsal:
   ```sql
   select private.set_launch_state(
     p_manager_access_open => true,
     p_app_hold => false,
     p_note => 'rehearsal: open workspace'
   );
   ```
   If the self-service migrations are applied, also open class creation:
   ```sql
   select private.set_class_capacity_controls(p_creation_open => true, p_note => 'rehearsal: manual class creation');
   ```
2. As the rehearsal beadle:
   - Create one synthetic `real` class with fictional student names, `consent_attested: true`, `notice_version = '2026-12-31'` (or `'2026-12-16'` on the Dec 24 baseline), and verify the calculated `delete_after` date.
   - Start a meeting draft, mark students, wait for **Draft saved**, reload the page, and confirm draft recovery.
   - Publish, make one audited correction, and export a PDF (verify roster scope and sharing notice).
3. Verify isolation:
   - A second beadle cannot read or write the first class.
   - A linked synthetic student sees only their own published marks and AF status.
   - An unapproved/non-member student cannot read class data.
   - Sign out and press browser **Back** to confirm private data does not persist.

### 4. Rehearse self-service activation, limits & capacity requests (requires the self-service release)

Skip this subsection if rehearsing the manual-approval fallback only.

> **Production exposure warning:** Opening self-service activation with the workspace hold off (`app_hold = false`) on `https://beadle-app.pages.dev` lets **any** real `@adnu.edu.ph` account activate — not only synthetic rehearsal accounts. Keep this window as short as possible, cap it with a small temporary ceiling, and audit new activations before closing.

1. **Run the mandatory pre-opening safety review first.** Because this rehearsal is the **first** time activation opens, complete the full denied-applicant and disabled-row review (including restoring any older `pilot_beadles` rows disabled in bulk by `private.set_manager_access_open(false, true)` that should not stay suspended) in [STAGING_OPERATIONS_RUNBOOK.md](../../backend/STAGING_OPERATIONS_RUNBOOK.md#pre-opening-denied-applicant-safety-review-requires-the-self-service-release) before setting `p_activation_open => true`.
2. **Count current active classes and set a small temporary ceiling (do not use `60`).** Run this read-only query and note `rehearsal_window_start` and `active_classes`:
   ```sql
   select now() as rehearsal_window_start,
          count(*) as active_classes
   from public.classes
   where archived_at is null
     and (delete_after is null
       or delete_after > (clock_timestamp() at time zone 'Asia/Manila')::date);
   ```
   Choose a temporary `p_active_class_ceiling` equal to `active_classes` plus only the few active classes this rehearsal will create (for example, `active_classes + 3` or `active_classes + 4`), then open the workspace and self-service switches briefly:
   ```sql
   select private.set_launch_state(
     p_applications_open => false,
     p_manager_access_open => true,
     p_app_hold => false,
     p_note => 'rehearsal: open workspace for self-service'
   );

   select private.set_class_capacity_controls(
     p_activation_open => true,
     p_creation_open => true,
     p_requests_open => true,
     p_active_class_ceiling => <active_classes + rehearsal_classes>,
     p_note => 'rehearsal: open self-service controls (temporary ceiling)'
   );
   ```
3. As a synthetic `@adnu.edu.ph` account with no `pilot_beadles` row:
   - Confirm `/` and `/about` show **Start managing classes** while activation is open, and `/privacy` shows version `2026-12-31`.
   - Confirm self-activation happens on first class creation after the one-time responsibility acknowledgment (no extra email code, no operator approval).
   - Create up to the 2-active-class default limit; confirm joined and archived classes do not count toward the limit.
   - At the limit, submit one extra-slot capacity request in the app with a required reason and confirm a second pending request is blocked.
4. On `/operator` as `jfespiritu@adnu.edu.ph`:
   - Confirm the pending request appears and verify approve, partial-approve, or decline updates the in-app status (no decision email sent; 08:00 digest counts pending requests).
   - Confirm reducing an allowance never removes existing classes.
5. Verify guards and fallback:
   - Confirm a suspended account (`pilot_beadles.enabled = false`) cannot self-activate or create classes.
   - Close activation (`p_activation_open => false`) and open intake (`select private.set_launch_state(p_applications_open => true, p_note => 'rehearsal: fallback check');`), and confirm `/apply` returns to the manual application form within 60 seconds. Keep activation closed from here.
6. **Audit unexpected activations.** With activation already closed, list all `pilot_beadles` rows activated during the rehearsal window (using the `rehearsal_window_start` timestamp from step 2):
   ```sql
   select user_id, enabled, activated_at
   from public.pilot_beadles
   where activated_at >= '<rehearsal-window-start-timestamptz>'
   order by activated_at desc;
   ```
   Confirm only the intended synthetic rehearsal account(s) activated during the window, and note or resolve any unexpected real activation before restoring pre-launch state in §5 below.

### 5. Restore pre-launch state & scrub synthetic rehearsal rows

1. Close intake, pause manager access, and restore hold:
   ```sql
   select private.set_launch_state(false, false, true, 'rehearsal complete: restore prelaunch');
   ```
   If the self-service release is deployed (*requires the self-service release*), also close all three capacity switches and reset the starting ceiling:
   ```sql
   select private.set_class_capacity_controls(false, false, false, 60, 'rehearsal complete: restore prelaunch');
   ```
2. Purge the synthetic rehearsal class(es) via `select private.purge_single_class('<class-uuid>', 'rehearsal_cleanup');`. With activation closed, re-enable the synthetic suspended account (`update public.pilot_beadles set enabled = true where user_id = '<synthetic-uid>' returning user_id;`), because the deletion procedure deliberately keeps suspended accounts. Then remove each synthetic account's rows with the account deletion procedure in [STAGING_OPERATIONS_RUNBOOK.md](../../backend/STAGING_OPERATIONS_RUNBOOK.md).
3. Verify clean baseline:
   ```sql
   select private.launch_state();
   select count(*) as real_classes from public.classes where record_kind = 'real';
   select count(*) as pending_apps from public.beadle_applications where status = 'pending';
   ```
   Expect `applications_open = false`, `manager_access_open = false`, `app_hold = true`, `real_classes` equal to the count noted before the rehearsal, `pending_apps = 0` (and activation, creation, and capacity requests closed if the self-service release is deployed).

---

## Milestone 4 — Jan 11: Final go / no-go decision

Check every row before opening applications on Jan 12:

| Gate | Green criteria | If not green |
| --- | --- | --- |
| Real-record rules | The class creation and join wording matches the [Real-record rules](#real-record-rules) | Tell each beadle not to copy official lists before they create a class |
| Encrypted backup | Fresh verified `.tar.gpg` + `.sha256` on Google Drive (< 7 days old) | Run `backup-hosted.mjs` before opening |
| Rehearsal (Phase 5) | Completed cleanly and restored to the `real` class count noted before it | Hold Jan 12 until rehearsal passes |
| Email delivery (P1-4) | Custom domain verified + test applicant received mail, **OR** explicit decision to reply manually via Gmail (`applicant_emails_enabled = false`) | Keep `applicant_emails_enabled = false` until verified |
| Google OAuth | Production publishing status active for `@adnu.edu.ph` users | Fix OAuth audience before opening |
| Supabase Free health | DB < 400 MB, egress < 4 GB/mo, combined `mutation_receipts + audit_events` < 192 MiB (75% of 256 MiB), all 6 cron jobs succeeding | Prune/vacuum or upgrade to Pro before widening |
| Self-service readiness (*requires the self-service release*) | Backup → `beta-email` → migrations → frontend upload completed and self-service rehearsal passed | Launch Jan 12 with manual approval fallback (`applications_open = true`, activation closed) as currently planned |
| Denied-applicant safety review (*requires the self-service release*) | Full review of past `denied` rows completed before activation first opened for rehearsal, and re-checked for any newer `denied` rows before Jan 12, with `pilot_beadles.enabled = false` inserted for safety/misuse denials | Do not open self-service activation until review and inserts are complete |
| Cohort / platform cap | Self-service (*requires the self-service release*): `60` active classes ceiling (25–30 beadle target × 2; adjustable by SQL without redeploy) and creation rate `allowance + 3` per account per 7 days. Manual fallback: 25–30 approved beadles | Lower ceiling or pause creation/approvals until latency and usage are reviewed |

Check current storage headroom in SQL Editor:

```sql
select
  pg_size_pretty(pg_database_size(current_database())) as db_size,
  pg_size_pretty(
    pg_total_relation_size('public.mutation_receipts')
    + pg_total_relation_size('public.audit_events')
  ) as log_budget_used;
```

---

## Milestone 5 — Jan 12: Open access & onboard first beadles

If the self-service release is ready and passes the Jan 11 go/no-go, follow **Path A (Self-service launch)**. If it is not ready by Jan 11, follow **Path B (Manual approval fallback)** as currently planned.

### Path A — Self-service launch (requires the self-service release)

#### Step 1 — Re-check newer declined applicants since rehearsal

Before opening Jan 12 activation, re-check only any `denied` applications recorded since the Milestone 3 rehearsal review (and any still missing a disabled row) using the read-only query and guarded insert template in [STAGING_OPERATIONS_RUNBOOK.md](../../backend/STAGING_OPERATIONS_RUNBOOK.md#pre-opening-denied-applicant-safety-review-requires-the-self-service-release). Insert a disabled `public.pilot_beadles` row (`enabled = false`) for anyone newly declined over a safety or misuse concern.

#### Step 2 — Open workspace and self-service switches (no redeploy)

```sql
select private.set_launch_state(
  p_applications_open => false,
  p_manager_access_open => true,
  p_app_hold => false,
  p_note => 'Jan 12 open workspace for self-service launch'
);

select private.set_class_capacity_controls(
  p_activation_open => true,
  p_creation_open => true,
  p_requests_open => true,
  p_active_class_ceiling => 60,
  p_note => 'Jan 12 open self-service class management'
);
```

- Publish the Jan 12 self-service draft from [public-launch-post-draft.md](public-launch-post-draft.md) (after your final wording review).
- Check `/operator` and the 08:00 Manila digest daily for pending extra-slot capacity requests (approve, partly approve, or decline in `/operator`; decisions show in the app with no decision emails in this release).
- Keep the weekly encrypted backup cadence (`node backend/scripts/backup-hosted.mjs --passphrase-file <file>`) once real rosters exist.

### Path B — Manual approval fallback (current baseline or when activation stays closed)

#### Stage A — Open applications (no redeploy)

1. Run in Supabase SQL Editor:
   ```sql
   select private.set_launch_state(p_applications_open => true, p_note => 'Jan 12 public early-access intake');
   ```
2. Within 60 seconds, confirm `https://beadle-app.pages.dev/` displays **Apply for early access** and `/apply` accepts new applications.
3. Publish the Jan 12 manual-approval fallback announcement ([public-launch-post-draft.md](public-launch-post-draft.md)).
4. Review incoming applications on `/operator` daily (check the 08:00 Manila digest email too). If `applicant_emails_enabled = false`, send personal approval replies from `jfespiritu@adnu.edu.ph` with the onboarding reminders (pre-entry consent notice, professor-only PDF sharing, fallback sheet, and 2-meeting parallel check).

#### Stage B — Open workspace & manager access for approved beadles (no redeploy)

Run once the first batch of vetted beadles is approved and ready to create real classes:

```sql
select private.set_launch_state(
  p_manager_access_open => true,
  p_app_hold => false,
  p_note => 'Jan 12 open workspace for approved first-intake beadles'
);
```

If the self-service migrations are already applied (*requires the self-service release*), also open class creation while keeping self-activation closed so manually approved beadles can create new classes:

```sql
select private.set_class_capacity_controls(
  p_activation_open => false,
  p_creation_open => true,
  p_requests_open => false,
  p_note => 'Jan 12 allow class creation for manually approved beadles'
);
```

- When `manager_access_open` flips `false → true` and `applicant_emails_enabled = true`, approved beadles who have not yet received a `ready` email automatically get one `access_open` email.
- Remind each participating beadle to run **Meetings 1 and 2 in parallel** with their existing attendance sheet and reconcile row-by-row by enrollment ID before moving to app-led recording for Meetings 3–6.
- Run your weekly encrypted backup (`node backend/scripts/backup-hosted.mjs --passphrase-file <file>`) every week once real rosters exist.

### Emergency pause & incident controls

Closing `manager_access_open` via `private.set_launch_state` stops existing beadles too. Closing self-service `activation` or `creation` via `private.set_class_capacity_controls` (*requires the self-service release*) does **not** stop existing beadles from managing existing classes.

| Situation | Command / action |
| --- | --- |
| Pause new applications only | `select private.set_launch_state(p_applications_open => false, p_note => 'pause intake');` |
| Pause new self-activations only (*requires the self-service release*; existing beadles keep working; `/apply` shows manual form when `applications_open = true`) | `select private.set_class_capacity_controls(p_activation_open => false, p_note => 'pause self-activation');` |
| Pause new class creation only (*requires the self-service release*; existing beadles keep managing existing classes; stops new classes for manually approved beadles too) | `select private.set_class_capacity_controls(p_creation_open => false, p_note => 'pause class creation');` |
| Pause extra-slot capacity requests only (*requires the self-service release*) | `select private.set_class_capacity_controls(p_requests_open => false, p_note => 'pause capacity requests');` |
| Adjust platform active-class ceiling without redeploy (*requires the self-service release*) | `select private.set_class_capacity_controls(p_active_class_ceiling => 60, p_note => 'adjust active class ceiling');` |
| Roll back self-service to manual approval (*requires the self-service release*; existing classes and records stay) | Close activation and requests but keep class creation open for approved beadles with `select private.set_class_capacity_controls(p_activation_open => false, p_creation_open => true, p_requests_open => false, p_note => 'rollback to manual approval');`, then reopen manual applications with `select private.set_launch_state(p_applications_open => true, p_note => 'reopen manual intake');`. Do **not** use `private.set_manager_access_open(false, true)` (bulk-disabling `pilot_beadles` now reads as suspension) |
| Pause manager writes for all beadles, including existing ones (keeps student read-only history up; approvals preserved) | `select private.set_launch_state(p_manager_access_open => false, p_note => 'emergency pause');` |
| Put entire workspace back on pre-launch hold | `select private.set_launch_state(false, false, true, 'emergency hold');` |
| Suspend one compromised/non-compliant beadle (existing row) | `update public.pilot_beadles set enabled = false where user_id = '<auth-user-uuid>' returning user_id;` |
| Preemptively suspend an account before self-activation (*requires the self-service release*; no `pilot_beadles` row yet) | `insert into public.pilot_beadles (user_id, enabled) select u.id, false from auth.users u where u.id = '<auth-user-uuid>' on conflict (user_id) do update set enabled = false returning user_id, enabled;` |
| Pause all automated email sending | `update private.beta_settings set email_notice_version = null where id;` |
| Inspect launch switch audit trail | `select * from private.launch_control_history order by id desc limit 20;` and (*requires the self-service release*) `select * from private.class_capacity_history order by id desc limit 20;` |
| Roll back frontend assets | Cloudflare Dashboard → `beadle-app` → Deployments → Rollback (does not touch DB). After the self-service release, follow [Roll back the self-service frontend](#roll-back-the-self-service-frontend) too, or demo feedback stops working |
