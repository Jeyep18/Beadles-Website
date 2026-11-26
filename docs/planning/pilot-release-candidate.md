# Beadle pilot release candidate

## V2 local candidate

John approved the V2 implementation after reporting that he and the beadles had tested V1 successfully. V2 sends signed-in users to Attendance and adds separate Classes and Account pages. It supports mixed class roles, edits to class details and roster names, enrollment end dates, and read-only archived history.

For a synthetic staging release, confirm the target, backup, current migration ledger and rollback Worker version. Apply the V2 class lifecycle migration before publishing the V2 frontend, then verify the ledger and run the staging smoke script. Test one approved main beadle who is also a student in a second class. Confirm role isolation, draft navigation, enrollment cutoffs and archive with invented records. A frontend rollback must preserve any class or roster changes already recorded.

Local verification passed lint, type checking, the production build, 127 automated tests, and 55 browser checks across class management, attendance, public routes and the local Worker. The embedded PostgreSQL suite applied the lifecycle migration over existing synthetic V1 classes, rosters and memberships. Chromium layout checks passed from 320 to 1440 pixels.

V2 staging migration, deployment and authenticated device acceptance are pending. Real-data activation follows the separate pilot decision in the project plan.

## V1 synthetic staging release

November 22, 2026, 11:57 a.m. Asia/Manila. John approved the V1 frontend deployment and public smoke checks. The existing Cloudflare Worker now serves version `1fd7cc50-faf2-4709-8cb0-8641c3b5261e` at 100%. The verified predeployment version and rollback target is `224453ab-0785-4c15-abfa-418cff7f4e4b`.

- Staging asset `index-kyssHnUr.js` matched the hosted bundle. SHA-256 `e74bdc0e557b2b13c98f3025ac5237edd6a4b03e179da1835afd928fba5688d7`.
- The live Supabase ledger contained `20261120071257` and `20261120071303`. The release required no migration.
- The public smoke passed route and asset checks, security headers and anonymous class and attendance denials. Hosted phone-sized Chromium showed the V1 sign-in screen and opened and reloaded the public Privacy notice.
- Authenticated manager/student checks, provider log and quota review, and physical-phone acceptance are pending. Confirm backup freshness before staged practice writes. Use invented records during this release.

## Previous synthetic staging release


November 22, 2026, Asia/Manila. Deployed to synthetic staging with John's approval. Public hosted checks passed. Authenticated smoke and final device checks are pending.

## Hosted result

- Deployed Worker version `224453ab-0785-4c15-abfa-418cff7f4e4b`. Cloudflare showed `2c5a8d64-1894-4f25-ab29-a145c7fced59` active immediately before deployment. Use that version as the rollback point.
- The live Supabase migration ledger contained both expected M4 entries. The deployment uploaded the reviewed frontend assets and required no migration.
- The hosted smoke script passed public routes, JavaScript hash parity, security headers and anonymous access denials. Hosted Chromium opened Privacy from the signed-out home page and showed the notice after reload.
- Authenticated manager and student checks require access to approved tester sessions. Provider log, quota and final device checks remain open.

## Candidate and verification

- Branch `backend/checkpoint-plan`, working tree based on `dc84c36a35162a76a3513f047710345d85d89a24`. The candidate includes the local manager redesign, roster acknowledgment and public Privacy notice. HEAD identifies the base commit. The staging bundle below identifies the built candidate.
- Staging JavaScript `frontend/dist/assets/index-SBsisRVs.js`, SHA-256 `32a66cd255c6d37e8beda435ed7ab55f5b69d979638ded4f70107a7025f3bfa3`. Reconfirm the bundle hash from the reviewed checkout before deploying.

| Local check | Result |
| --- | --- |
| `npm run lint` | Passed |
| `npm test` | 125 passed |
| `npm run test:m2-browser` | 9 passed. Covers synthetic class setup, roster review, privacy navigation, joining and logout |
| `npm run test:m3-browser` | 21 passed. Covers manager controls, draft recovery, navigation, publication retry, and student history |
| `npm run build` and `npm run test:workers` | Build and type check passed. Nine local Workers tests passed, including opening and reloading Privacy while signed out |
| `npm run build:staging` | Passed. Bundle contains the expected public staging origin and Supabase endpoint and a publishable-key marker. The bounded scan found no secret-key or JWT-shaped marker |
| `node node_modules/wrangler/bin/wrangler.js deploy --dry-run --config frontend/wrangler.staging.jsonc --strict --no-autoconfig` | Wrangler found seven assets and exited in dry-run mode |
| `git diff --check` | Passed |

Both builds retain the existing warning for a JavaScript chunk over 500 kB. Browser suites use local Chromium, including Android and iPhone viewport profiles. The final build still needs hosted Google sign-in, authenticated class isolation, provider and device evidence. Carry forward the reported Android manager pass on the M4 prototype.

## Deployment decision and preflight

1. John decides whether to deploy the reviewed candidate to the existing Cloudflare Worker `beadle-m1-staging`, backed by the Supabase staging project `riuqcidncnxfmlfnhrnx`. This decision covers synthetic records. Use accounts John has approved for the staged role checks. An existing Google login alone gives no manager permission.
2. In the provider dashboards, confirm the target account, active Worker version, rollback availability, Supabase project, migration ledger, configured Google callback and allowed app origin. The last recorded M4 prototype Worker version is `76772e25-c6b0-4588-a8ed-b4202df3c2a4`. The recorded hosted migration ledger entries are `20261120071257` and `20261120071303`, corresponding in order to local migration files prefixed `20261115051251` and `20261115052214`. Both were present in the verified post-M4 snapshot. Confirm actual state before shipping and resolve any drift before proceeding. [Staging backup runbook](../../backend/STAGING_BACKUP_RUNBOOK.md)
3. Check the backup against the last staged write and review capacity before the synthetic smoke. Record the snapshot time, Supabase usage and remaining application write budget using the [staging operations runbook](../../backend/STAGING_OPERATIONS_RUNBOOK.md).
4. From the repository root, run `npm run deploy:staging` within John's authorization. It rebuilds the staging assets and deploys using `frontend/wrangler.staging.jsonc`. Record the new Worker version, timestamp and asset hash.
5. If the release breaks public routes, sign-in, class isolation or attendance, pause writes and use the existing class process. Roll back the Worker to the verified preflight version through Cloudflare Workers & Pages → Deployments within the authorized release scope. Verify that the previous build serves again and reconcile any writes with the existing attendance record before resuming. Worker rollback changes the frontend deployment. Supabase recovery follows the separate backup runbook. [Cloudflare rollback procedure](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## One hosted smoke pass after deploy

- From `frontend/`, run `node scripts/check-m3-staging.mjs` against the just-built assets. It checks the deployed JavaScript hash, public routes, security headers and anonymous denials. Open [the Privacy deep link](https://beadle-m1-staging.naga-demolay-120-b0d24c.workers.dev/help#privacy) while signed out and confirm it survives a reload.
- Use an approved manager and a separate approved student or non-manager with invented names. Create a test class, link a student through an invitation and manager review, and leave one synthetic enrollment unlinked. Mark a meeting, reopen the confirmed draft, verify the student view before and after publication, and make one audited correction. Verify that the student sees only their own published record and that a separate class is inaccessible. Check sign-out and browser Back for stale private views.
- Check private API responses and the browser for unexpected caching. Inspect Cloudflare and Supabase logs for leaked tokens, names or attendance details without copying private values into evidence. Record current provider and app quota readings. Record the tested roles, device/browser, version, outcomes and any omitted steps.
- Once the final build is hosted, prioritize the deferred iPhone whole-meeting and student/non-manager checks. Revisit Android manager steps when a flow changed or a tester reports a problem.

## Beadle handoff draft

Hi! Please try Beadle before next semester using an invented class and roster. Keep your usual attendance process available while you test.

1. Open [Beadle](https://beadle-m1-staging.naga-demolay-120-b0d24c.workers.dev) in Chrome or Safari. If you open the link in Messenger, use its menu to switch to your browser before signing in with your university Google account. Message John privately if you need manager access.
2. Create a practice class with a sample subject, section and term. Read the roster rules, then paste one invented name per line. Review the names before confirming. If you're testing with a second approved account, send its invite privately and review the account-to-roster link before approving it.
3. Create a meeting. Set Present, Absent or Late for each eligible roster member. Present is the starting mark, so check each name. Wait for the draft-saved message, then choose **Review publication** and confirm the roster and marks. Try an audited correction after publishing. A linked student can check their own published history.
4. If the connection drops, leave the page open. Reopening restores the last confirmed server draft. If a publish result is unclear, check the meeting state and use the retry for that same operation if offered. Keep recording in your usual paper or spreadsheet process if the app is unavailable, then reconcile the marks before resuming.
5. Send John issues through the private channel he used to invite you. Include your phone and browser, which step failed, and what you expected. Keep class names, student details, invite links and account information out of reports. The [Privacy notice](https://beadle-m1-staging.naga-demolay-120-b0d24c.workers.dev/help#privacy) is available without an account.

## Before identifiable attendance

John can approve synthetic testing while settling the real-record decision. Before actual roster or attendance entry, confirm the processing basis, retention and deletion periods including backups, request and incident contacts, and backup and fallback responsibilities. Update the notice with those actual arrangements and deliver it through the existing class channel, with direct follow-up to anyone the channel misses. Student sign-in stays optional. Use the classes beadles actually onboard next semester. Start any authorized live pilot alongside the existing process for two meetings, then reconcile before relying on Beadle. [Project release plan](../../PROJECT_PLAN.md) · [NPC notice guidance](https://privacy.gov.ph/the-right-to-be-informed/)
