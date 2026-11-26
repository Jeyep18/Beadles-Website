# M4-5 staging operations

John is the best-effort operator for synthetic Beadle staging. He owns demo readiness, backup checks, quota review, incident triage, and reconciliation. The frontend collaborator handles frontend work.

## Before a demo

1. Check the time and migration version of the latest verified [staging backup](STAGING_BACKUP_RUNBOOK.md). Confirm it covers the last staging session that changed attendance. If it does not, take and verify a fresh snapshot before relying on staging for the demo.
2. Check Supabase organization usage and the staging app's write budgets. Record the time, current values, and limits. Keep provider usage separate from the app's limits of 8,000 receipts and 64 MiB of receipt and audit data. Leave enough allowance for the planned demo, including the app's 128 KiB reserve for a new write.
3. Review usage at 50%, stop expanding usage at 75%, and pause app-led recording before 90% or sooner if the next session cannot fit. A quota denial, missing usable backup, or unavailable operator triggers fallback.

## If staging fails

- Pause writes if staging is unavailable, rejects a write, or shows evidence of lost data or unauthorized access. Use the existing paper or spreadsheet fallback for synthetic observations. Keep a minimal incident note with the time, safe error category, revision, and action taken.
- If a publish response is uncertain, check the meeting's server state. If published, reconcile the recorded marks against the observations and use an audited correction only when needed. If the outcome remains uncertain and the editor offers a retry, retry the same pending operation. Avoid creating a replacement meeting or initiating another publication while the first outcome is unresolved.
- Before resuming, refresh the roster and meeting state and compare observations by enrollment, including unregistered members and duplicate names. Confirm the issue is resolved and any discrepancies are reconciled. If unauthorized access or silent loss is suspected, keep staging paused and preserve minimal evidence for review.

This routine applies to synthetic staging. The live pilot still needs confirmed operator availability, approved contacts and fallback custody, incident responsibilities, and authorization to activate.

## Expanded synthetic pilot

The capacity migration provides 23 class slots, including room for 20 additional approved managers when all three original slots are in use. Confirm the target migration ledger and occupied slot count before adding test accounts. Verify the current Google sign-in audience, remaining write and provider budgets, and one authorized synthetic smoke pass before onboarding the full cohort. The native M2 suite checks that 24 concurrent creation requests admit exactly 23 distinct approved managers. Measure overlapping attendance writes on the target staging setup before treating the expanded cohort as ready.
