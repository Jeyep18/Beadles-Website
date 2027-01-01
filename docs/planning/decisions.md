# Current decisions

John's standing product and operating decisions for Beadles++. Where an older document disagrees, this file wins. Do not ask John to decide these again unless the facts behind them change.

This repository is public. Keep student or beadle names, personal accounts, backup locations, credentials and incident details out of this file.

## Decided

| Date | Decision |
| --- | --- |
| 2026-12-02 | Beadles++ launches as an independent, optional tool beside the existing attendance process, following John's faculty consultation. No separate approach to the school is a launch gate. This is a project decision, not a legal opinion. |
| 2026-12-02 | Real class lists are built from classmates who agree before their names are entered. The beadle shares the notice, collects each person's agreement, keeps minimal proof and attests in the app. Classmates need no account, and anyone who declines or withdraws stays on the regular attendance process. |
| 2026-12-02 | Class records are kept for the semester plus three months, then deleted. PDFs go only to the course professor. John handles privacy requests, crashes, leaks and policy violations. |
| 2026-12-15 | John owns the full stack, frontend and backend. The collaborator reservations and joint reviews in older plans no longer apply. |
| 2026-12-15 | Cloudflare Pages is deployed by direct upload. Pushing or merging to GitHub does not deploy. Each deployment needs John's approval. |
| 2026-12-15 | Launch state is controlled on the server with `private.set_launch_state`. Opening or pausing access needs no redeploy. |
| 2026-12-15 | Off-PC backups are encrypted before upload. John keeps the passphrase, which is never shared in chat or committed. |
| 2026-12-31 | The beadle's attestation also covers classmates under 18. There is no adults-only limit and no separate step for minors. |
| 2026-12-31 | January 12 launches with manual approval, starting with one or two beadles John knows, then 5 to 10. Self-service stays closed until John reopens it. Rehearsals run locally with made-up accounts; there is no hosted staging project. |
| 2026-12-31 | Backups move to a nightly job in a private GitHub repository, encrypted to a key only John can open and kept there for 14 days, with one copy a month stored elsewhere that replaces the previous one. This replaces the weekly backup and "latest three" once the first nightly backup passes a restore drill. |
| 2026-12-31 | Error reporting will be built in-house and sends no names, emails, class IDs, links, marks or error text. |
| 2026-12-31 | Any verified `@adnu.edu.ph` account can self-activate class management on first class creation after a one-time responsibility acknowledgment, with no extra email code or operator approval (released December 31, 2026 with activation closed). Manual approval at `/apply` stays the tested fallback when activation is closed. |
| 2026-12-31 | Active managed classes default to 2 per beadle, expandable up to 10 by requesting extra slots in the app when at the limit (reason required, one pending request per person), which John approves, partly approves, or declines in `/operator`. Joined and archived classes do not count, allowances do not expire, and reducing an allowance never removes classes. Decisions show in the app with no decision emails in this release; the 08:00 digest counts pending requests. |
| 2026-12-31 | Self-service activation, class creation, capacity requests, and the platform active-class ceiling (60 to start; creation rate `allowance + 3` per account per 7 days) are controlled server-side without redeploy via `private.set_class_capacity_controls` (all switches start closed), alongside `private.set_launch_state`. Account suspension uses `pilot_beadles.enabled = false`. |
| 2026-12-31 | If a suspended person asks for account deletion, their sign-in record (account ID, email, Google name) and suspended status are kept while the suspension applies, because `pilot_beadles.user_id` references `auth.users`. Everything else is deleted. When the suspension is lifted, the deletion is finished. |

## Deferred

| Date | Item | Resume when |
| --- | --- | --- |
| 2026-12-15 | Custom email sending domain (P1-4). Automated applicant emails stay off until it is verified. | John picks a domain. On January 1, 2027, he chose manual Gmail replies for the January 12 launch. |
| 2026-12-16 | Per-class write lock split (P2-4). Local load tests passed well under the 1.5 s target. | Concurrent writers exceed about 50, or hosted write waits approach 1 s. |

## Where current facts live

- Launch dates, live deployment, switch states and gates: [January 2027 launch runbook](jan-2027-launch-runbook.md)
- Backups and operations: [backup runbook](../../backend/STAGING_BACKUP_RUNBOOK.md) and [operations runbook](../../backend/STAGING_OPERATIONS_RUNBOOK.md)
- `PROJECT_MEMORY.md` is the original November brief, not current scope or stack.

## Keeping this current

When John makes or reverses a lasting decision, propose the edit here in the same task. Replace outdated rows instead of adding a history. Status updates and completed work belong in the runbook or Git.
