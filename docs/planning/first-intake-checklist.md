# Beadles++ first-intake launch checklist

Updated December 16, 2026 (`Asia/Manila`). Use this checklist alongside the step-by-step [January 2027 launch runbook](jan-2027-launch-runbook.md) before activating real-semester attendance for the initial group of approved ADNU classes.

Beadles++ is an independent, optional attendance tool for ADNU beadles and students that runs alongside the existing university attendance process. The course professor remains responsible for attendance decisions and final grades.

## Baseline already verified (December 16, 2026)

- **Code & Pages baseline:** `main` at `5d045d7`, Cloudflare Pages `beadle-app` (`https://beadle-app.pages.dev`) deployment `1274c312`, bundle `index-CaIgFQzp.js` (passed `check:m4-build`). Since December 24, 2026, the live deployment is `c94ea44c` (source `c7f2c71`, bundle `index-CSlRNJo3.js`) and `3f85131f` is the rollback target. Public `/`, `/demo`, `/privacy`, `/about`, and `/guide` are indexable; `/demo/*` and private/operator routes stay `noindex, nofollow`.
- **Database baseline:** Supabase project `beadle-m1-staging` (`riuqcidncnxfmlfnhrnx`), 23/23 migrations applied through `20261220120000_launch_copy_notice.sql`, active notice version `2026-12-16` (`public.active_privacy_notice_version()` and `private.beta_settings.email_notice_version`), 0 real classes remaining, legacy approvals reset.
- **Runtime launch switches & operator tooling:** `private.launch_state()` / `private.set_launch_state(...)` live (no redeploy needed), `/operator` dashboard live and owner-guarded, `beadles-operator-digest` scheduled daily at 08:00 Asia/Manila, demo feedback campus limit raised to `30 / 300 / 25`.
- **Backups & load evidence:** Off-PC GPG-encrypted backup + disposable local restore drill verified via `backend/scripts/backup-hosted.mjs` and uploaded to Google Drive (`Beadles++ Backups`). Local Docker load tests (30 concurrent saves / 20 concurrent publishes at 50- and 100-student rosters + concurrent exact retries) passed with worst-case p95 `239.8 ms` (< `1,500 ms` target), 0 errors, and 0 duplicate/missing rows.
- **Device & browser evidence:** Physical phone regression passed on deployment `1274c312`.

## 1. Approved beadles and manual access gate

- [ ] **Confirm pre-launch switch posture before rehearsal/opening.** Verify `select private.launch_state();` shows `applications_open = false`, `manager_access_open = false`, and `app_hold = true` until you intentionally open each stage.
- [ ] **Review beadle applications manually on `/operator`.** Process pending `/apply` requests via `/operator` (or `/beta-review/<application-uuid>`) after inline confirmation. Watch for the `previously_disabled` warning before approving any previously revoked account. Keep initial intake within the 25–30 approved beadle target.
- [ ] **Isolate legacy synthetic classes.** Confirm remaining pre-launch synthetic classes in `public.classes` stay `record_kind = 'synthetic_beta'` with `null` `term_start_month`, `term_end_month`, and `delete_after`. Never convert them into `real` classes.
- [ ] **Verify V5 attestation enforcement.** Confirm every `real` class creation and later `add_roster` requires `consent_attested: true`, `notice_version = '2026-12-16'`, valid `term_start_month` / `term_end_month`, and server-computed `delete_after`.
- [ ] **Confirm beadle onboarding obligations.** Each approved first-intake beadle has the `/privacy` notice (`2026-12-16`), the shareable pre-entry consent message, instructions to record minimal outside consent proof (date shared, class channel, agreeing classmates), private professor-only PDF delivery rules, and a restricted fallback sheet ready.

## 2. Owner privacy contact and email delivery (P1-4)

- [x] **Public privacy and support contact live.** `jfrancis.espiritu@gmail.com` is configured and actively monitored for no-account RA 10173 privacy requests, app crashes, suspected data leaks, and policy violations.
- [x] **Request handling procedures documented.** [STAGING_OPERATIONS_RUNBOOK.md](../../backend/STAGING_OPERATIONS_RUNBOOK.md) covers 48-hour acknowledgment, 7-day target resolution, identity checks without exposing classmates, beadle `remove_enrollment` for future-only withdrawal, `private.erase_student_enrollment(...)` for full RA 10173 erasure, and account deletion.
- [ ] **Decide P1-4 email posture before Jan 12.** Either verify a custom sending domain in Resend + set `BETA_SENDER_ADDRESS` & `BETA_FEEDBACK_INBOX` + test delivery to a non-operator address before setting `applicant_emails_enabled = true`, **or** explicitly keep `applicant_emails_enabled = false` and send personal approval/decline emails from Gmail after reviewing on `/operator`.

## 3. Backup custody, cron schedules, and restore readiness

- [ ] **Confirm weekly encrypted backup is fresh (< 7 days old).** Run `node backend/scripts/backup-hosted.mjs --passphrase-file <file>` with Docker running, upload `.tar.gpg` and `.sha256` to Google Drive (`Beadles++ Backups`), and retain the latest three snapshots.
- [ ] **Verify all 6 `pg_cron` jobs are active and succeeding.** Inspect `cron.job` and `cron.job_run_details` for `beadles-beta-email`, `beadles-operator-digest`, `beadles-retention-purge`, `beadles-demo-feedback-purge`, `beadles-receipt-prune`, and `beadles-application-feedback-purge`.
- [ ] **Keep off-DB tombstone & erasure ledger ready.** Record any early-deleted `class_id` or `erase_student_enrollment` IDs (IDs only, never student names) outside Supabase so [the mandatory post-restore sequence](../../backend/STAGING_BACKUP_RUNBOOK.md#mandatory-post-restore-sequence-before-serving-traffic) can replay them if a restore is ever needed.

## 4. Hosted synthetic rehearsal (Phase 5, target Jan 5–9)

Run once against `https://beadle-app.pages.dev` with synthetic accounts and fictional names only (see [jan-2027-launch-runbook.md](jan-2027-launch-runbook.md#milestone-3--jan-59-authorized-synthetic-rehearsal)):

- [ ] **Unapproved user:** Signs in with `@adnu.edu.ph`, sees `/apply` status, cannot call `create_class`, and cannot read any class, roster, or attendance data.
- [ ] **Application + `/operator` review:** Opens applications via `private.set_launch_state(p_applications_open => true)`, submits a synthetic application, confirms `/operator` lists it, approves/declines once (second decision returns `409`), and verifies email delivery (if P1-4 enabled).
- [ ] **Approved beadle & class isolation:** Creates a synthetic `real` class with `consent_attested: true` and `notice_version = '2026-12-16'`, saves/reloads draft, publishes, exports PDF, and confirms a second beadle cannot read or write the first class.
- [ ] **Linked student & non-member student:** Linked student sees the `2026-12-16` notice and only their own published marks/AF status; non-member student is denied access.
- [ ] **Clean restore to pre-launch state:** Restores `private.set_launch_state(false, false, true, 'restore prelaunch')`, purges synthetic rehearsal records, and verifies `0` real classes remain.

## 5. Rollback and incident pause procedure

- [ ] **Emergency pause without redeploy:** Run `select private.set_launch_state(p_manager_access_open => false, p_note => 'emergency pause');` to pause manager writes immediately, or `select private.set_launch_state(false, false, true, 'emergency hold');` to return the entire site to pre-launch hold within 60 seconds.
- [ ] **Disable a single compromised or non-compliant beadle:** Run `update public.pilot_beadles set enabled = false where user_id = '<auth-user-uuid>' returning user_id;` and keep the disabled row in place.
- [ ] **Keep frontend rollback and DB recovery separate.** Rolling back Cloudflare Pages (`beadle-app` Deployments) swaps static assets only; restoring Supabase leaves Pages assets untouched.
- [ ] **Switch affected classes to fallback sheets.** Affected classes continue on the beadle/instructor restricted paper or spreadsheet fallback sheet and reconcile row-by-row by stable enrollment ID on recovery.

## 6. First two held meetings parallel comparison

- [ ] **Run Meetings 1 and 2 in parallel.** Each first-intake class records attendance in both Beadles++ and the existing university attendance process for its first two held meetings (cancelled sessions do not count).
- [ ] **Reconcile row-by-row by enrollment ID.** After Held Meeting 1 and Held Meeting 2, reconcile every eligible enrollment individually (checking unregistered classmates, `Ñ`/`ñ`, and duplicate surnames).
- [ ] **Gate app-led use on clean reconciliation.** Move to app-led recording for Meetings 3–6 only after Meetings 1 and 2 reconcile cleanly and course rules allow it.
- [ ] **Keep evaluation notes non-identifying.** Record timings, counts, and usability notes without copying student names, emails, or attendance rows into shared reports or `/feedback`.

## 7. Owner authorizations still required before real-record activation

- [ ] **Jan 4:** Approve publishing the Jan 4 demo & feedback campaign post ([public-launch-post-draft.md](public-launch-post-draft.md)).
- [ ] **P1-4 (if enabling automated applicant emails):** Approve domain purchase (~US$10–11/yr), Resend DNS setup, Edge Function secrets, and flipping `applicant_emails_enabled = true`.
- [ ] **Phase 5 (Jan 5–9):** Authorize running the synthetic rehearsal on production and cleaning up its test rows.
- [ ] **Jan 11–12:** Issue explicit go/no-go approval, open `applications_open` (and later `manager_access_open` + `app_hold = false`) via `private.set_launch_state(...)`, and publish the Jan 12 announcement.
