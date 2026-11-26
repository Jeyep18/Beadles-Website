# M4-4 staging backup runbook

John owns backup custody, export, verification, and recovery decisions for the synthetic Beadle staging project. The frontend collaborator handles frontend work.

## When to back up

- Take a verified snapshot before a staging database change and after each staging session that changes attendance. Pause staging writes during export so the schema and data files describe the same state.
- Retain the latest three verified snapshots in John's approved encrypted local backup location outside the repository. Review expiry manually after verifying the replacement. John chose local-only staging custody due to equipment availability. Loss of the PC or its drive could also lose every retained snapshot.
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

## Verified staging evidence

On November 22, 2026, the post-M4 staging export restored locally. All 17 checked table digests matched the source snapshot, both hosted M4 migrations were present, and 32 foreign keys validated. The restore database was removed. The export and verification report are stored in John's restricted backup location. The pre-M4 recovery point is retained separately.

Staging proceeds with local-only custody. A provider-compatible full-project restore remains unverified. No scheduled job or expiry automation is active.
