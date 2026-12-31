# M4-4 staging backup runbook

John owns backup custody, export, verification, and recovery decisions for the synthetic Beadle staging project. The frontend collaborator handles frontend work.

## When to back up

- Take a verified snapshot before a staging database change and after each staging session that changes attendance. Pause staging writes during export so the schema and data files describe the same state.
- Retain the latest three verified snapshots in John's approved encrypted local backup location outside the repository. Review expiry manually after verifying the replacement. John chose local-only staging custody due to equipment availability. Loss of the PC or its drive could also lose every retained snapshot unless off-PC encrypted custody below is maintained.
- Record the snapshot time, latest hosted migration, and whether the latest known attendance changes are included. A missed backup increases the possible loss window to the age of the last usable snapshot. This manual cadence has no guaranteed recovery point.

## Export and verify

1. Confirm the target is `beadle-m1-staging` (`riuqcidncnxfmlfnhrnx`). Prepare a new timestamped subfolder on the encrypted drive with access limited to John, SYSTEM, and local administrators before writing files. Record a read-only pre-export snapshot of aggregate row counts and ordered row digests for the application tables and migration ledger.
2. From the repository root, with the pinned Supabase CLI authenticated, set `$backupDir` to that restricted subfolder. Stop if either command fails or reports an unexpected target. [Supabase backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

   ```powershell
   & .\node_modules\.bin\supabase.cmd db dump --remote=riuqcidncnxfmlfnhrnx --workdir backend --schema public,private,supabase_migrations --file (Join-Path $backupDir 'schema.sql')
   & .\node_modules\.bin\supabase.cmd db dump --remote=riuqcidncnxfmlfnhrnx --workdir backend --schema public,private,supabase_migrations --data-only --use-copy --file (Join-Path $backupDir 'data.sql')
   ```

3. Recheck the source counts and digests after the export. If they changed, repeat during a quiet window. Verify the two file hashes and store them with the snapshot time and hosted migration ledger in the restricted folder.
4. Repeat an isolated restore after each staging schema change. Use a newly generated disposable database in the approved local Beadle PostgreSQL container and the local Auth and extension schema bootstrap from [the recovery drill](scripts/test-m4-recovery.mjs). Restore the hosted schema and data with `psql` and `ON_ERROR_STOP=1`. Compare restored counts, ordered row digests, and migration history with the pre-export evidence. Add local-only Auth placeholders for the restored profile IDs and revalidate all application foreign keys after loading the data. Remove the disposable database after the check.

The snapshot covers application data and schema, including attendance, audit events, receipts, and the migration ledger. Hosted Auth accounts and sessions, provider configuration, and project secrets are outside this scope. A local application restore can verify the backup while hosted Auth and provider accounts remain a separate disaster-recovery dependency. If an incident requires recovery, pause app writes, preserve current evidence, and choose the restore target separately. Never overwrite the hosted database during a drill.

## Nightly automatic backup (replaces the weekly one once it is live)

A private GitHub repository runs [create.mjs](scripts/backup/create.mjs) every night. It copies the database through the read-only `backup_reader` login, restores the copy into a temporary database, compares a fingerprint of every table and account list, encrypts the result with John's public key and stores it as a private workflow artifact that expires after 14 days. An email arrives when a night is missed or fails.

- **Included:** all app records and the migration history, plus each account's ID, email, Google details and sign-in provider.
- **Not included:** passwords, sign-in tokens, sessions, Auth settings, function and Vault secrets, `pg_cron` schedules and the `auth.users` triggers.
- **Private key:** only John holds it. Without it, no backup can be opened, so keep a copy off the PC.

### Monthly restore drill

GitHub holds both the code and the nightly backups, so keep the backup downloaded for each drill in John's separate off-PC storage until the next one replaces it.

Download the newest backup, then run this with Docker running. It restores into a temporary database, reapplies the deletion ledger, prints the time taken and deletes everything:

```powershell
node backend/scripts/backup/drill.mjs --file <backup.gpg> --ledger <ledger.json>
```

### Rebuilding accounts in a real recovery

Create the `backup_reader` role first, because the app records include its grants. The two `.copy` files inside the archive hold the accounts; load them before the app records. Supabase Auth also needs the `provider_id` of each identity, which is `identity_data->>'sub'`. In `auth.users`, set `aud` and `role` to `authenticated`, `instance_id` to the all-zero UUID, and null token columns to empty strings. Then recreate the Vault secrets, the `auth.users` triggers and `pg_cron` schedules from the migrations and follow the [post-restore sequence](#mandatory-post-restore-sequence-before-serving-traffic). This path into a new hosted project has not been rehearsed.

## Weekly encrypted backup (current procedure)

Since December 15, 2026, one script does the export, the isolated restore check and the encryption: [backup-hosted.mjs](scripts/backup-hosted.mjs). Requirements: Docker Desktop running with the local Beadle stack (`supabase_db_Beadle_WebApp`), the `supabase` CLI logged in, and a text file that contains only the backup passphrase.

```powershell
node backend/scripts/backup-hosted.mjs --passphrase-file <path-to-passphrase-file>
```

The script runs these steps:

1. It counts the rows read-only.
2. It dumps `public`, `private` and `supabase_migrations` (schema and data), plus `auth.users` and `auth.identities`. Sessions and refresh tokens are left out.
3. It counts the rows again and stops if anything changed during the export.
4. It restores the dump into a new throwaway database in the local container. There it compares every table count and checks every foreign key for orphan rows, then drops the database.
5. It encrypts the files with GPG AES-256 and checks that the archive decrypts.
6. It deletes the plaintext files.

The script writes the result to `%LOCALAPPDATA%\BeadleRecovery\backup-<UTC>\` as `beadles-backup-<UTC>.tar.gpg`, together with a `.sha256` file and `manifest.json`. Upload the `.tar.gpg` and `.sha256` files to John's Google Drive folder `Beadles++ Backups`, and keep the latest three. To decrypt, run `gpg --decrypt beadles-backup-<UTC>.tar.gpg > backup.tar`. The passphrase is kept only in John's password manager.

First run, December 15, 2026: 36 tables compared with 0 mismatches, 46 foreign keys checked with 0 orphan rows, and the archive decryption check passed.

## Local Docker verification commands

Run native PostgreSQL, pgTAP, and isolated restore checks sequentially from the repository root against the authorized local Beadle Docker stack on API port `55421` and PostgreSQL port `55422` in container `supabase_db_Beadle_WebApp`. These suites refuse nonempty class or synthetic Auth state and never touch hosted Supabase data. Do not reset an existing shared database to make them pass.

```powershell
# Confirm the local Beadle Supabase stack is running without copying printed keys into logs
node node_modules/supabase/dist/supabase.js status --workdir backend

# Run transactional pgTAP identity and grant assertions in backend/supabase/tests
npm run test:db --workspace @beadle/backend

# Run sequential native PostgreSQL and PostgREST API, RLS, and concurrency suites
npm run test:m2-native
npm run test:m3-native

# Inspect local catalog grants, RLS policies, security-definer functions, and migration ledger
npm run check:m4-local

# Run the disposable-database upgrade, pg_dump, and pg_restore verification drill
npm run test:m4-recovery
```

## Off-PC disaster recovery

Local Windows DPAPI snapshots under `%LOCALAPPDATA%\BeadleRecovery` decrypt only under John's current Windows account on this PC. If John's PC or drive fails, follow this recovery plan from a replacement machine.

1. **Encrypted off-PC backup custody.** After each verified snapshot, package `schema.sql`, `data.sql`, and the SHA-256 manifest into a portable client-encrypted archive using 7-Zip AES-256 or `age` before uploading to John's separate off-PC encrypted storage. Keep the decryption passphrase in John's hardware-independent password manager, never inside the archive, repository, or chat logs. Test decrypting the archive on arrival so corrupted uploads are caught immediately.
2. **GitHub and provider access recovery.** Store MFA recovery codes and backup passkeys for GitHub, Cloudflare, Supabase, and Google Cloud in John's password manager and a printed offline copy. On a replacement machine, install Git and Node `24.14.0` with npm `11.9.0`, sign in to GitHub to clone `Jeyep18/Beadles-Website`, run `npm ci` from the repository root, and authenticate `supabase` and `wrangler` CLI sessions.
3. **Supabase Auth and Google OAuth configuration recovery.** SQL dumps do not export Auth secrets, Google client secrets, or dashboard settings. Maintain a private configuration sheet outside Git listing Supabase project `riuqcidncnxfmlfnhrnx`, Google-only sign-in with email, phone, anonymous, and manual-linking disabled, the `private.before_user_created` Auth hook grant, and the Google Cloud project `beadle-m1-staging` client ID. Keep the exact OAuth redirect URI inventory intact:
   - Google Cloud Console authorized redirect URI: `https://riuqcidncnxfmlfnhrnx.supabase.co/auth/v1/callback`
   - Supabase Auth site URL: `https://beadle-app.pages.dev`
   - Supabase Auth allowed redirect URL: `https://beadle-app.pages.dev/auth/callback`
   If recovering into a replacement Supabase project, register the new project's `/auth/v1/callback` URI in Google Cloud Console, paste the Google client ID and rotated client secret into Supabase Auth, re-enable `private.before_user_created`, restore `schema.sql` and `data.sql`, and remap `profiles`, `pilot_beadles`, `beadle_applications`, `class_capacity_requests.user_id`, and `enrollments.linked_user_id` if replacement Google sign-ins assign new Auth UUIDs.
4. **Cloudflare Pages settings and separating frontend rollback from database recovery.** Cloudflare Pages project `beadle-app` serves static assets at `https://beadle-app.pages.dev` using public build variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_APP_ORIGIN=https://beadle-app.pages.dev`. Rolling back Cloudflare Pages swaps only static HTML, CSS, and JavaScript files and leaves Supabase tables untouched. Restoring Supabase schema or data leaves the active Cloudflare Pages bundle untouched. On a replacement machine, pause app writes first, verify migration compatibility between the target Pages deployment and the database ledger, and run Pages rollback and Supabase database recovery as separate explicit steps.

## Verified staging evidence

On November 22, 2026, the post-M4 staging export restored locally. All 17 checked table digests matched the source snapshot, both hosted M4 migrations were present, and 32 foreign keys validated. The restore database was removed. The export and verification report are stored in John's restricted backup location. The pre-M4 recovery point is retained separately.

On November 27, 2026, two additional isolated restores verified the V3 staging release under local Windows DPAPI encryption. The pre-reset export matched all 17 checked tables and validated 32 foreign keys before applying `20261127120000_v3_class_flow.sql`, and the post-release export matched all 20 checked tables and validated 36 foreign keys while preserving seven Google accounts and four enabled beadle approvals. Both disposable restore databases were dropped after verification.

Staging currently uses local custody on John's PC. Off-PC portable encrypted custody and a provider-compatible full-project restore remain required before relying on Beadles++ for live semester records. No scheduled job or expiry automation is active.

## V5 retention, backup expiry, restore tombstones, and temporary copies

Beadles++ operates as an independent, optional attendance tool for ADNU beadles and students alongside the existing university attendance process, where the course professor remains responsible for attendance decisions and final grades. Real class records remain available through the semester and a three-month post-semester recovery window, then expire on `delete_after` (the last day of the third calendar month after `term_end_month` in `Asia/Manila` time).

### How deletion applies to backups

- Nightly backups expire after 14 days. Until they are live, keep only the latest three verified encrypted off-PC snapshots in John's portable backup location.
- Discard expired snapshots older than the active retention window, and retire or replace snapshots before reusing a backup set past any real class's `delete_after` deadline.
- Maintain a small encrypted off-DB tombstone ledger alongside the backups recording any `<class-uuid>` deleted early or erased under privacy requests (with deletion date and non-identifying reason code, never student names). If a class is purged early via `private.purge_single_class` or erased, add its UUID to that external ledger immediately so no older snapshot can resurrect it. For an individual student erasure, record the `class_id`, `enrollment_id` and `user_ids` that `private.erase_student_enrollment` returns (IDs only, never names) in a separate erasure section of the same ledger.

### Mandatory post-restore sequence before serving traffic

Never resume application traffic or scheduled jobs directly after restoring a database snapshot. Run these steps in order:

1. **Restore with writes and cron paused.** Restore `schema.sql` and `data.sql` into the target or disposable PostgreSQL database while Cloudflare Pages or application writes are paused and every application `pg_cron` schedule (`beadles-retention-purge`, `beadles-demo-feedback-purge`, `beadles-receipt-prune`, `beadles-application-feedback-purge`, `beadles-beta-email` and `beadles-operator-digest`) is paused or unscheduled.
2. **Verify immediate access-boundary blocking.** Confirm `private.class_is_accessible(id)` immediately returns `false` across RLS, `private.class_summaries()`, `m2_command`, and `m3_workspace` for every `real` class whose `delete_after <= (clock_timestamp() at time zone 'Asia/Manila')::date` or whose UUID exists in `private.deleted_class_tombstones`.
3. **Reapply external tombstones and purge expired classes.** Pass the operator's maintained off-DB UUID array of early-deleted or privacy-erased classes to:

   ```sql
   select private.reapply_deletion_tombstones(<external_tombstone_uuid_array>, null);
   ```

   This inserts the external UUIDs into `private.deleted_class_tombstones`, runs `private.purge_single_class(cid, 'tombstone_reapplied')` for each matching class in the restored snapshot, and runs `private.purge_expired_classes(100, null)` for any class whose `delete_after` has passed as of the current `Asia/Manila` date.
   Then replay recorded individual erasures from the ledger's erasure section:

   ```sql
   select private.reapply_student_erasures('<erasure_ledger_json_array>'::jsonb);
   ```

   Each entry is `{"class_id": "...", "enrollment_id": "...", "user_ids": ["..."]}`. Confirm the erased students have no rows left while their classmates' marks remain, and run `select private.purge_expired_demo_feedback();` and `select private.purge_expired_applications_and_feedback();` before the email worker resumes.
4. **Re-verify zero leaked rows before resuming traffic.** Confirm zero expired (`record_kind = 'real'` and `delete_after <= (clock_timestamp() at time zone 'Asia/Manila')::date`) or tombstoned classes remain in `public.classes`, `public.enrollments`, `public.session_roster`, `public.attendance_records`, `public.attendance_corrections`, `public.attendance_drafts`, `public.class_sessions`, `public.class_attendance_contacts`, `public.class_schedule_patterns`, `public.join_requests`, `public.class_invites`, `public.class_consent_attestations`, `public.class_memberships`, `public.audit_events`, and `public.mutation_receipts`. Check `private.class_retention_log` for any `'purge_failed'` entries before re-enabling cron and traffic.

### Temporary PDF exports and fallback copies

- Exported attendance PDFs and paper or spreadsheet fallback sheets live outside Beadles++ database backups and scheduled database deletion.
- Beadles share exported PDFs exclusively with the course professor over an agreed private channel (never in class group chats or shared drives) and delete temporary PDF copies from shared or borrowed devices immediately after delivery.
- Paper and spreadsheet fallback copies remain restricted to the assigned main beadle and the course professor, and must be disposed of securely once the three-month post-semester recovery window closes.
