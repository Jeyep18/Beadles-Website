# Current decisions

John's standing product and operating decisions for Beadles++. Where an older document disagrees, this file wins. Do not ask John to decide these again unless the facts behind them change.

This repository is public. Keep student or beadle names, personal accounts, backup locations, credentials and incident details out of this file.

## Decided

| Date | Decision |
| --- | --- |
| 2026-12-15 | John owns the full stack, frontend and backend. The collaborator reservations and joint reviews in older plans no longer apply. |
| 2026-12-15 | Cloudflare Pages is deployed by direct upload. Pushing or merging to GitHub does not deploy. Each deployment needs John's approval. |
| 2026-12-15 | Launch state is controlled on the server with `private.set_launch_state`. Opening or pausing access needs no redeploy. |
| 2026-12-15 | Off-PC backups are encrypted before upload. John keeps the passphrase, which is never shared in chat or committed. |

## Deferred

| Date | Item | Resume when |
| --- | --- | --- |
| 2026-12-15 | Custom email sending domain (P1-4). Automated applicant emails stay off until it is verified. | John picks a domain. Before January 12, he either sets it up or chooses manual replies. |
| 2026-12-16 | Per-class write lock split (P2-4). Local load tests passed well under the 1.5 s target. | Concurrent writers exceed about 50, or hosted write waits approach 1 s. |

## Where current facts live

- Launch dates, live deployment, switch states and gates: [January 2027 launch runbook](jan-2027-launch-runbook.md)
- Backups and operations: [backup runbook](../../backend/STAGING_BACKUP_RUNBOOK.md) and [operations runbook](../../backend/STAGING_OPERATIONS_RUNBOOK.md)
- `PROJECT_MEMORY.md` is the original November brief, not current scope or stack.

## Keeping this current

When John makes or reverses a lasting decision, propose the edit here in the same task. Replace outdated rows instead of adding a history. Status updates and completed work belong in the runbook or Git.
