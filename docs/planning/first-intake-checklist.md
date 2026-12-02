# Beadles++ first-intake launch checklist

Updated December 2, 2026 (`Asia/Manila`). Use this checklist before activating real-semester attendance for the initial group of approved ADNU classes.

Beadles++ is an independent, optional attendance tool for ADNU beadles and students that runs alongside the existing university attendance process. The course professor remains responsible for attendance decisions and final grades.

## 1. Approved beadles and manual access gate

- [ ] **Confirm global gate posture.** Verify `private.manager_access_config.approvals_open` stays `false` until database and Pages checks pass, then open it only for the authorized first-intake cohort.
- [ ] **Review beadle applications manually.** Process pending `/apply` requests via `/beta-review/<application-uuid>` (`get_beta_application` / `decide_beta_application`) or `private.review_beadle_application`, and confirm only vetted first-intake beadles are enabled in `public.pilot_beadles`.
- [ ] **Isolate legacy beta classes.** Verify pre-V5 classes in `public.classes` carry `record_kind = 'synthetic_beta'` with `null` `term_start_month`, `term_end_month`, and `delete_after`. Never convert them into `real` classes.
- [ ] **Verify prior beta permissions cannot bypass V5 controls.** Confirm even previously approved `pilot_beadles` accounts must supply `consent_attested: true`, `notice_version = '2026-12-02'`, valid `term_start_month` and `term_end_month`, and server-computed `delete_after` on `create_class` and `add_roster`.
- [ ] **Confirm beadle onboarding obligations.** Each approved first-intake beadle has the `/privacy` notice (`2026-12-02`), the shareable pre-entry consent message, instructions to record minimal outside consent proof (date shared, class channel, agreeing classmates), private professor-only PDF delivery rules, and a restricted fallback sheet ready.

## 2. Owner privacy and support contact verification

- [ ] **Verify `VITE_PRIVACY_CONTACT` in Cloudflare Pages.** Confirm `VITE_PRIVACY_CONTACT` is set in the `beadle-app` Pages production environment variables (configured to `jfrancis.espiritu@gmail.com`, or John's chosen launch address, which can be overridden before launch without code changes).
- [ ] **Confirm active inbox monitoring.** John Francis Espiritu actively monitors `jfrancis.espiritu@gmail.com` for no-account RA 10173 privacy requests, app crashes, suspected data leaks, and policy violations.
- [ ] **Confirm request handling readiness.** Owner procedures in [STAGING_OPERATIONS_RUNBOOK.md](../../backend/STAGING_OPERATIONS_RUNBOOK.md) are ready: 48-hour acknowledgment, 7-day target resolution, identity verification without exposing classmates, beadle `remove_enrollment` for future-only withdrawal, and `private.erase_student_enrollment('<class-uuid>', '<enrollment-uuid>', '<reason>')` for full RA 10173 erasure.

## 3. Database and Cloudflare Pages release order

Run these steps strictly in order under John's explicit authorization:

1. [ ] **Back up the hosted database.** Pause writes on `beadle-m1-staging` (`riuqcidncnxfmlfnhrnx`), export `schema.sql` and `data.sql` (`public,private,supabase_migrations`), verify row digests and SHA-256 hashes, store the encrypted archive off-PC, and verify an isolated local restore.
2. [ ] **Apply the V5 migration.** Run `backend/supabase/migrations/20261202120000_v5_public_launch_controls.sql` against the authorized Supabase target.
3. [ ] **Align email notice version (if automated email is active).** If `private.beta_settings.email_notice_version` is enabled for `beta-cron.sql`, update it to `'2026-12-02'`.
4. [ ] **Install the retention cron job.** Run [retention-cron.sql](../../backend/supabase/retention-cron.sql) to schedule `'beadles-retention-purge'` (`select private.purge_expired_classes(25)`) daily at `02:15 Asia/Manila` (`18:15 UTC`).
5. [ ] **Verify schema, grants, and RLS.** Confirm `public.active_privacy_notice_version()` returns `'2026-12-02'`, `private.class_is_accessible`, `public.class_consent_attestations`, `private.deleted_class_tombstones`, and `private.class_retention_log` exist, and all owner `private` functions remain revoked from `public`, `anon`, `authenticated`, and `service_role`.
6. [ ] **Deploy Cloudflare Pages.** Build and deploy `beadle-app` (`https://beadle-app.pages.dev`) with `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_APP_ORIGIN=https://beadle-app.pages.dev`, and `VITE_PRIVACY_CONTACT`. Record the deployment ID, main bundle filename, and SHA-256 hash.
7. [ ] **Run hosted synthetic smoke and isolation tests.** Complete Section 5 checks using fictional names and classes only.
8. [ ] **Open the manager access gate.** Set `private.manager_access_config.approvals_open = true` only after Sections 1 through 7 pass.

## 4. Deletion, backup rotation, and restore verification

- [ ] **Off-PC encrypted backup custody active.** Portable 7-Zip AES-256 or `age` archives are uploaded off-PC, decrypt-tested on arrival, and capped at the latest three verified snapshots.
- [ ] **Backup expiry aligned with semester deadlines.** Snapshots older than the active retention window or predating a real class's `delete_after` expiry are discarded or retired before reuse.
- [ ] **Cron schedule verified.** Confirm `'beadles-retention-purge'` is active in `cron.job` and inspect `private.class_retention_log` after its first run.
- [ ] **External tombstone UUID ledger initialized.** Encrypted off-DB tombstone list is ready outside Supabase to track any early-deleted or privacy-erased class UUIDs.
- [ ] **Restore-after-deletion rehearsal completed.** Verify on a disposable restore database that `private.class_is_accessible` blocks expired classes immediately and `private.reapply_deletion_tombstones(<external_tombstone_uuid_array>, null)` purges both expired and early-deleted classes cleanly before resuming traffic.

## 5. Hosted isolation and physical-device verification

### Role and class isolation (hosted, synthetic data only)

- [ ] **Unapproved user:** Signs in with `@adnu.edu.ph`, sees `/apply` status, cannot call `create_class`, and cannot read any class, roster, or attendance data.
- [ ] **Approved class beadle:** Creates a synthetic real class only with `consent_attested: true`, `notice_version = '2026-12-02'`, valid start/end months, and optional course hours; sees calculated `delete_after` and AF indicator.
- [ ] **Second approved beadle (different class):** Cannot read, draft, publish, edit, export, or add roster entries to the first beadle's class.
- [ ] **Linked student:** Sees privacy notice `2026-12-02` before class flow, views only their own published marks and own AF indicator (when `total_course_minutes` is set), and cannot view classmate rosters or unpublished drafts.
- [ ] **Non-member student:** Denied access to class summaries, join rosters, meeting records, and attendance totals for classes they do not belong to.

### Physical-device verification (final hosted build)

- [ ] **Android Chrome (physical phone):** Sign in, create/save draft, reload to confirm server draft recovery, publish with exact retry behavior if interrupted, check PDF roster scope and sharing notice dismissal/reopen, sign out, and test browser Back for stale private views.
- [ ] **iPhone Safari (physical phone):** Repeat full-meeting draft recovery, publication/retry, student history lookup, PDF preview/download notice, sign-out cache clear, and browser Back check.

## 6. Rollback and incident pause procedure

- [ ] **Keep frontend rollback and DB recovery separate.** Rolling back Cloudflare Pages (`beadle-app` Deployments) swaps only static assets and leaves Supabase data intact; restoring Supabase schema/data leaves Pages assets untouched. Verify migration compatibility before rolling back either layer.
- [ ] **Close manager access gate immediately on incident.** Run `update private.manager_access_config set approvals_open = false;` to pause new class creation and manager writes during investigation.
- [ ] **Disable a compromised or non-compliant beadle.** Run `update public.pilot_beadles set enabled = false where user_id = '<auth-user-uuid>' returning user_id;` and keep the disabled row in place.
- [ ] **Switch affected classes to fallback sheets.** Affected classes continue recording on the beadle/instructor restricted paper or spreadsheet fallback sheet without interruption. On recovery, refresh class state and reconcile row-by-row by stable enrollment ID before resuming app-led recording.

## 7. First two held meetings parallel comparison

- [ ] **Run Meetings 1 and 2 in parallel.** Each first-intake class records attendance in both Beadles++ and the existing university attendance process for its first two held meetings (cancelled sessions do not count toward held meetings).
- [ ] **Reconcile row-by-row by enrollment ID.** After Held Meeting 1 and again after Held Meeting 2, the beadle (and professor, as needed) reconciles every eligible enrollment by stable enrollment ID, checking unregistered classmates, accented characters (`Ñ`/`ñ`), and duplicate surnames individually rather than comparing totals alone.
- [ ] **Gate app-led use on clean reconciliation.** Move to app-led recording for Meetings 3 through 6 only after Meetings 1 and 2 reconcile cleanly and course rules allow it.
- [ ] **Keep evaluation notes non-identifying.** Continue the six-held-meeting evaluation using aggregate timings, counts, and pseudonymous notes only. Never copy student names, emails, or attendance rows into shared reports or `/feedback`.

## 8. Remaining evidence and separate authorizations required

Real-record activation remains held until the following pending items and explicit owner authorizations are completed:

- **Pending hosted and operational evidence:**
  - Hosted V5 migration ledger confirmation and `retention-cron.sql` execution evidence on `riuqcidncnxfmlfnhrnx`.
  - Final Cloudflare Pages deployment ID, bundle hash, security header check, and `VITE_PRIVACY_CONTACT` verification.
  - Native PostgreSQL, pgTAP, and V5 restore-after-deletion rehearsal evidence run against the local Docker stack and off-PC encrypted archive.
  - Hosted synthetic five-role isolation pass (unapproved user, class beadle, other beadle, linked student, non-member student).
  - Physical Android Chrome and physical iPhone Safari whole-meeting and student verification on the final hosted build.
- **Separate owner authorizations required from John:**
  - Git commit, branch push, and PR review/merge on `feat/public-launch`.
  - Hosted Supabase migration (`20261202120000_v5_public_launch_controls.sql`), `beta_settings` update (if mail enabled), and `retention-cron.sql` installation.
  - Cloudflare Pages production deployment and environment variable updates.
  - Hosted synthetic account verification and opening `private.manager_access_config.approvals_open`.
  - Explicit real-record activation decision for the initial approved ADNU cohort.
  - Publishing the public launch announcement.
