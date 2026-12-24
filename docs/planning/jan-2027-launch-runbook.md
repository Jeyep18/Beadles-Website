# Beadles++ January 2027 launch runbook

Updated December 24, 2026 (`Asia/Manila`). Single operational playbook for the **Jan 4** public demo & feedback campaign, **Jan 5–9** synthetic production rehearsal, **Jan 11** go/no-go decision, and **Jan 12** early-access launch.

Related docs:
- [First-intake launch checklist](first-intake-checklist.md)
- [Public launch post drafts](public-launch-post-draft.md)
- [Operations runbook](../../backend/STAGING_OPERATIONS_RUNBOOK.md)
- [Backup runbook](../../backend/STAGING_BACKUP_RUNBOOK.md)

## Verified release baseline (December 24, 2026)

| Layer | Current verified state |
| --- | --- |
| Git `main` (deployed source) | `c869d12` (PRs #3–#17 merged; P0, P1 non-deferred, P2-1/2/3/5 complete) |
| Cloudflare Pages (`beadle-app`) | `https://beadle-app.pages.dev` · deployment `3f85131f` · bundle `index-CaIgFQzp.js` (unchanged; direct upload via Wrangler) · rollback target `1274c312` |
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
5. Public URLs load cleanly on your phone: `/` (shows **Try the demo** + **Application status**), `/demo`, `/privacy`, `/about`, `/guide`.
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

Skip this section only if you explicitly decide to keep `applicant_emails_enabled = false` and send every approval/decline email manually from Gmail.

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

### 1. Pre-rehearsal backup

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
3. Sign in with a synthetic test `@adnu.edu.ph` account on `/apply`, accept the `2026-12-16` notice, and submit an application.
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
2. As the rehearsal beadle:
   - Create one synthetic `real` class with fictional student names, `consent_attested: true`, `notice_version = '2026-12-16'`, and verify the calculated `delete_after` date.
   - Start a meeting draft, mark students, wait for **Draft saved**, reload the page, and confirm draft recovery.
   - Publish, make one audited correction, and export a PDF (verify roster scope and sharing notice).
3. Verify isolation:
   - A second beadle cannot read or write the first class.
   - A linked synthetic student sees only their own published marks and AF status.
   - An unapproved/non-member student cannot read class data.
   - Sign out and press browser **Back** to confirm private data does not persist.

### 4. Restore pre-launch state & scrub synthetic rehearsal rows

1. Close intake, pause manager access, and restore hold:
   ```sql
   select private.set_launch_state(false, false, true, 'rehearsal complete: restore prelaunch');
   ```
2. Purge the synthetic rehearsal class(es) via `select private.purge_single_class('<class-uuid>', 'rehearsal_cleanup');` and remove the synthetic rehearsal application/permission rows.
3. Verify clean baseline:
   ```sql
   select private.launch_state();
   select count(*) as real_classes from public.classes where record_kind = 'real';
   select count(*) as pending_apps from public.beadle_applications where status = 'pending';
   ```
   Expect `applications_open = false`, `manager_access_open = false`, `app_hold = true`, `real_classes = 0`, `pending_apps = 0`.

---

## Milestone 4 — Jan 11: Final go / no-go decision

Check every row before opening applications on Jan 12:

| Gate | Green criteria | If not green |
| --- | --- | --- |
| Encrypted backup | Fresh verified `.tar.gpg` + `.sha256` on Google Drive (< 7 days old) | Run `backup-hosted.mjs` before opening |
| Rehearsal (Phase 5) | Completed cleanly and restored to `0` real classes | Hold Jan 12 until rehearsal passes |
| Email delivery (P1-4) | Custom domain verified + test applicant received mail, **OR** explicit decision to reply manually via Gmail (`applicant_emails_enabled = false`) | Keep `applicant_emails_enabled = false` until verified |
| Google OAuth | Production publishing status active for `@adnu.edu.ph` users | Fix OAuth audience before opening |
| Supabase Free health | DB < 400 MB, egress < 4 GB/mo, combined `mutation_receipts + audit_events` < 192 MiB (75% of 256 MiB), all 6 cron jobs succeeding | Prune/vacuum or upgrade to Pro before widening |
| Cohort cap | Initial target set at 25–30 approved beadles | Stop approving new beadles at cap until latency/usage is reviewed |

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

## Milestone 5 — Jan 12: Open applications & onboard first beadles

### Stage A — Open applications (no redeploy)

1. Run in Supabase SQL Editor:
   ```sql
   select private.set_launch_state(p_applications_open => true, p_note => 'Jan 12 public early-access intake');
   ```
2. Within 60 seconds, confirm `https://beadle-app.pages.dev/` displays **Apply for early access** and `/apply` accepts new applications.
3. Publish the **Jan 12** announcement ([public-launch-post-draft.md](public-launch-post-draft.md)).
4. Review incoming applications on `/operator` daily (check the 08:00 Manila digest email too). If `applicant_emails_enabled = false`, send personal approval replies from `jfespiritu@adnu.edu.ph` with the onboarding reminders (pre-entry consent notice, professor-only PDF sharing, fallback sheet, and 2-meeting parallel check).

### Stage B — Open workspace & manager access for approved beadles (no redeploy)

Run once the first batch of vetted beadles is approved and ready to create real classes:

```sql
select private.set_launch_state(
  p_manager_access_open => true,
  p_app_hold => false,
  p_note => 'Jan 12 open workspace for approved first-intake beadles'
);
```

- When `manager_access_open` flips `false → true` and `applicant_emails_enabled = true`, approved beadles who have not yet received a `ready` email automatically get one `access_open` email.
- Remind each participating beadle to run **Meetings 1 and 2 in parallel** with their existing attendance sheet and reconcile row-by-row by enrollment ID before moving to app-led recording for Meetings 3–6.
- Run your weekly encrypted backup (`node backend/scripts/backup-hosted.mjs --passphrase-file <file>`) every week once real rosters exist.

### Emergency pause & incident controls

| Situation | Command / action |
| --- | --- |
| Pause new applications only | `select private.set_launch_state(p_applications_open => false, p_note => 'pause intake');` |
| Pause manager writes only (keeps student read-only history up; approvals preserved) | `select private.set_launch_state(p_manager_access_open => false, p_note => 'emergency pause');` |
| Put entire workspace back on pre-launch hold | `select private.set_launch_state(false, false, true, 'emergency hold');` |
| Revoke one compromised/non-compliant beadle | `update public.pilot_beadles set enabled = false where user_id = '<auth-user-uuid>' returning user_id;` |
| Pause all automated email sending | `update private.beta_settings set email_notice_version = null where id;` |
| Inspect launch switch audit trail | `select * from private.launch_control_history order by id desc limit 20;` |
| Roll back frontend assets | Cloudflare Dashboard → `beadle-app` → Deployments → Rollback (does not touch DB) |
