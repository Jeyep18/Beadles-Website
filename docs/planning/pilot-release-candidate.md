# Beadle pilot release candidate

## V3 staging preflight

The V3 candidate passed lint, the production and staging builds, 167 Vitest tests, and 14 local Worker tests. Synthetic Chromium checks covered report selection and preview at 375 px, meeting report preview at 1280 px, and saving an excuse that kept the Absent mark. The Worker checks cover direct app links, the sign-in callback, the public privacy notice and HTTP 404s for missing assets and unknown routes.

Read-only preflight confirmed Supabase project `riuqcidncnxfmlfnhrnx` and Worker `beadle-m1-staging`. The active Worker version was `3c2d4d48-4a5f-42f8-a4df-e4e0c0f2d62f`. The staging database contained four classes and one meeting. The seven older remote-only ledger entries matched the corresponding local migration SQL by name and SHA-256 after trimming outer whitespace and normalizing line endings. A disposable migration directory with those seven files copied under their hosted IDs produced a dry run listing only `20261127120000_v3_class_flow.sql`. Use the verified mapping at release time and leave the existing ledger intact.

On November 27, 2026, the hosted migration ledger confirmed `20261127120000`. The reset cleared classes, meetings, enrollments, invites, attendance records, and existing Auth sessions. It preserved seven Google accounts and four enabled beadle approvals. Local Windows user encryption protects the recovery exports. The isolated pre-reset restore matched 17 tables and validated 32 foreign keys, and the post-release restore matched 20 tables and validated 36 foreign keys.

The staging build configured `beadle-app.pages.dev` as the sign-in origin, and Cloudflare confirmed that the existing `beadle-app` Pages project serves it. Pages deployed V3 to the production branch of that project at [deployment 3befef8b](https://3befef8b.beadle-app.pages.dev). The prior Pages deployment `56e3b10d-e0bd-4a25-947d-03430221fcf5` is the frontend rollback point. The [public site](https://beadle-app.pages.dev) passed the staging smoke checks, including a hosted JavaScript hash match, direct V3 routes, Google OAuth initiation, security headers, and anonymous access denials. Completing Google sign-in and the authenticated manager and student workflows remains part of tester acceptance. Real student records remain subject to the project release gates.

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

The current closed beta uses synthetic rosters and attendance. John will consult an authorized university representative to confirm who can authorize roster transfer, who controls the data, and the Section 13 basis for this specific workflow. Document those decisions and any required processor agreement before entering identifiable records. Confirm retention and deletion across all copies, request and incident contacts, and backup and fallback responsibilities. Deliver the approved notice through the existing class channel before entry, with direct follow-up to anyone the channel misses. Student sign-in stays optional. Start any authorized live pilot alongside the existing process for two meetings, then reconcile before relying on Beadle. [Project release plan](../../PROJECT_PLAN.md) · [NPC notice guidance](https://privacy.gov.ph/the-right-to-be-informed/)

## November 28 V4 synthetic owner preview

Cloudflare Pages production deployment `034e6e2c-6cf0-415d-b619-9ef725a89da8` serves [beadle-app.pages.dev](https://beadle-app.pages.dev). Its [deployment URL](https://034e6e2c.beadle-app.pages.dev) and production URL served `/assets/index-Bmmmy92L.js` with SHA-256 `68d5390eab991cd5aa647220846e81fc022b4b4483e266cef24f82df24d1f04f`. The direct upload used an isolated copy of the working tree based on `b69ff0b`, with beta operator review, email and progress removed from the artifact and HTML set to `no-store`. The deferred source remains in the local checkout. The previous Pages deployment `3befef8b-566a-46cd-8738-2a2160a83983` is the frontend rollback point.

The hosted ledger advanced from `20261127120000` to `20261128120000`. The dry run queued only V4. John confirmed all existing class and attendance records were fictional. The migration preserved seven Auth accounts, two classes, three sessions and eight attendance rows. The encrypted pre-release backup under `%LOCALAPPDATA%/BeadleRecovery/v4-pre-release-20261128062605Z` restored with 20 matching table digests and 36 validated foreign keys. The restored V4 schema passed the catalog checks and owner gate rehearsal. Backup custody is Windows DPAPI for the current account.

The global `approvals_open` flag remains false for faculty review. The separate preview setting points to John's verified ADNU account. Hosted role-scoped reads showed one managed class for John and zero for a deferred account. One manager approval is enabled and the other three are disabled. The deferred beta migration, mail delivery and Cron configuration were excluded.

- Local release checks passed lint, TypeScript, the staging build and privacy scan, 175 Vitest checks, 24 class browser checks and 18 static browser checks. pgTAP passed 24 assertions and the native M3 suite passed 22 scenarios on local Docker. The legacy M2 suite passed 18 scenarios against a disposable PostgreSQL and PostgREST target with the 23-slot migration. The named local database has only the M4 baseline. Its V4 catalog check was repeated on the restored candidate and passed. The separate local M4 recovery drill passed.
- Hosted checks verified the production bundle, `no-store` HTML, immutable JS, expected 404s, eight anonymous API denials and Google OAuth initiation. At verification the database had 17 receipts and 21,320 receipt plus audit row bytes. A bounded Supabase log sample returned no bearer-token or secret-key patterns. Authenticated browser entry, private-response cache/log checks during a signed-in flow, and physical Android Chrome and iPhone Safari acceptance remain pending.
- GitHub `main` was unprotected and lacked the local CI workflow. Commit, PR review and branch protection remain separate GitHub actions.

## Beadles++ V4 manual Cloudflare Pages release procedure

Use this checklist for the Beadles++ V4 release. Every hosted mutation or deployment step requires John's explicit authorization.

1. **Identify the reviewed candidate and build artifact.**
   - Confirm a clean reviewed working tree and record `git rev-parse HEAD`.
   - Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build:staging`, and `npm run check:m4-build` from the repository root.
   - Record the generated `frontend/dist` artifact, the main JavaScript filename under `frontend/dist/assets/`, its SHA-256 digest, and `totalDecodedJsBytes` from `docs/planning/evidence/m4-build-scan.json`. Confirm zero dev-preview or synthetic markers shipped in `frontend/dist`.

2. **Confirm hosting, database, OAuth, and rollback targets.**
   - Cloudflare Pages project: `beadle-app`, serving production origin `https://beadle-app.pages.dev`.
   - Supabase target: `beadle-m1-staging`, reference `riuqcidncnxfmlfnhrnx`.
   - OAuth callback inventory: `https://riuqcidncnxfmlfnhrnx.supabase.co/auth/v1/callback` in Google Cloud Console, site URL `https://beadle-app.pages.dev`, and allowed redirect `https://beadle-app.pages.dev/auth/callback` in Supabase Auth.
   - Compatible previous Cloudflare Pages rollback deployment: `3befef8b` at `https://3befef8b.beadle-app.pages.dev`, with prior verified deployment `56e3b10d-e0bd-4a25-947d-03430221fcf5` retained behind it. Confirm the currently active Pages deployment ID in Cloudflare Workers & Pages before uploading V4.

3. **Take and verify a pre-release backup.**
   - Pause staging writes, export `public,private,supabase_migrations` schema and data from `riuqcidncnxfmlfnhrnx`, verify pre-export and post-export row digests plus SHA-256 file hashes, and complete an isolated local disposable-database restore check following [STAGING_BACKUP_RUNBOOK.md](../../backend/STAGING_BACKUP_RUNBOOK.md). Do not run migrations until the backup restores cleanly.

4. **Verify migration provenance and apply the reviewed V4 release migrations in order.**
   - Run this read-only provenance query against `riuqcidncnxfmlfnhrnx` to inspect every recorded version, migration name, and normalized SQL SHA-256:

     ```sql
     select
       version,
       name,
       encode(
         sha256(
           convert_to(
             regexp_replace(btrim(array_to_string(statements, E'\n')), E'\r\n', E'\n', 'g'),
             'UTF8'
           )
         ),
         'hex'
       ) as normalized_sha256
     from supabase_migrations.schema_migrations
     order by version;
     ```

   - Leave existing ledger entries intact. Confirm the seven older remote-assigned M1 through M4 ledger entries match their local SQL files by `name` and normalized SHA-256, followed by V2, capacity, and V3 before `20261128120000_v4_beadles_release.sql`:

     | Order | Local migration file | Hosted ledger version and provenance |
     | --- | --- | --- |
     | 1 | `20261113134929_m1_identity_boundary.sql` | Remote-assigned M1 ledger version named `m1_identity_boundary`, verified by normalized SHA-256 |
     | 2 | `20261114100921_m2_classes_and_joining.sql` | Hosted version `20261114114308`, `m2_classes_and_joining` |
     | 3 | `20261114103311_m2_safe_command_errors.sql` | Hosted version `20261114114309`, `m2_safe_command_errors` |
     | 4 | `20261114103509_m2_operator_account_permissions.sql` | Hosted version `20261114114335`, `m2_operator_account_permissions` |
     | 5 | `20261115035030_m3_attendance.sql` | Hosted version `20261115043304`, `m3_attendance` |
     | 6 | `20261115051251_m4_attendance_hardening.sql` | Hosted version `20261120071257`, `m4_attendance_hardening` |
     | 7 | `20261115052214_m4_log_budget_bytes.sql` | Hosted version `20261120071303`, `m4_log_budget_bytes` |
     | 8 | `20261122100000_v2_class_lifecycle.sql` | Pre-V3 `v2_class_lifecycle` entry verified in ledger |
     | 9 | `20261124111229_expand_pilot_class_capacity.sql` | Pre-V3 `expand_pilot_class_capacity` entry verified in ledger |
     | 10 | `20261127120000_v3_class_flow.sql` | Hosted version `20261127120000`, `v3_class_flow`, confirmed November 27, 2026 |
     | 11 | `20261128120000_v4_beadles_release.sql` | New Beadles++ V4 migration to apply once after dry-run confirmation |
     | 12 | `20261128120100_beta_review_and_progress.sql` | Beta email queue, operator review RPCs and snapshot. Apply after V4 for a candidate that includes these features |

   - Using a disposable overlay where the seven historical files carry their hosted version prefixes, confirm `--dry-run` lists only pending files from the approved candidate. Apply them once within John's authorization and confirm their versions in the provenance query. If the candidate includes beta review and progress, configure operator identity and Cron separately using the [staging operations runbook](../../backend/STAGING_OPERATIONS_RUNBOOK.md). Leave email disabled until the provider and application notice are approved.

5. **Deploy `frontend/dist` to Cloudflare Pages, not the legacy Worker.**
   - Do not run `npm run deploy:staging`. That legacy script deploys `frontend/wrangler.staging.jsonc` to the historical `beadle-m1-staging` Cloudflare Worker rather than the active `beadle-app` Cloudflare Pages project serving `https://beadle-app.pages.dev`.
   - After John authorizes the Pages upload, deploy the verified `frontend/dist` directory from the repository root:

     ```powershell
     npx wrangler pages deploy frontend/dist --project-name=beadle-app --branch=main
     ```

   - Record the new Cloudflare Pages deployment ID, preview URL, production timestamp, and served JavaScript SHA-256.

6. **Run post-deploy verification.**
   - **Headers and static routes.** Confirm HTTP 200 and JavaScript SHA-256 parity across `/`, `/apply`, `/privacy`, `/guide`, `/about`, and `/auth/callback`, plus HTTP 404 on unknown routes and nonexistent `.js` assets. Confirm `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy`, `Cache-Control: no-store` on HTML shells, and detached `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`.
   - **Anonymous denials.** Confirm HTTP 401 on unauthenticated requests to `classes`, `enrollments`, `beadle_applications`, `m2_command`, `m3_workspace`, `m3_command`, and `class_summaries`.
   - **Signed-in cross-role smoke.** Using authorized `@adnu.edu.ph` test accounts and synthetic class data, verify `/apply` submission and owner-only status readback, closed-gate suppression of managed classes while preserving student classes, approved beadle class creation, draft save, publication, reasonless `excuse_absence`, PDF report preview without excuse reasons, and linked student own-history isolation.
   - **Quotas, caches, and logs.** Record current `mutation_receipts` count against 8,000, receipt and audit bytes against 64 MiB, database size, and active connections. Verify private API responses are not stored in shared caches and no tokens, roster names, or attendance marks appear in Cloudflare or Supabase logs.
   - **Beta review and progress.** Verify the direct review link and Google callback, the operator-only read and decision paths, no mutation on open, anonymous aggregate access, and a refreshed snapshot on reload. Separately authorize any synthetic email delivery and check the live Cron runs, provider acceptance, inbox result, Reply-To, sender and tracking settings. Keep the manager-access and real-attendance release decisions separate.

7. **Pause, fallback, roll back, and reconcile on failure.**
   - If any check fails on routing, authentication, role isolation, or attendance writes, pause app mutations immediately and close manager access with `select private.set_manager_access_open(false, false);` when manager writes must be halted.
   - Instruct active beadles to record on their approved paper sheet or restricted spreadsheet fallback under [STAGING_OPERATIONS_RUNBOOK.md](../../backend/STAGING_OPERATIONS_RUNBOOK.md).
   - If the defect is in the frontend bundle, roll back `beadle-app` in Cloudflare Workers & Pages to `3befef8b` or the immediately preceding verified Pages deployment ID; V4's additive database objects keep V3 reads and RPC shapes compatible without rolling back SQL migrations. If database recovery is required, follow [STAGING_BACKUP_RUNBOOK.md](../../backend/STAGING_BACKUP_RUNBOOK.md) separately.
   - Reconcile any affected meetings row by row using stable enrollment IDs before reopening writes.

### Local closed-beta change inventory

- Database, worker and schedule: `backend/supabase/migrations/20261128120100_beta_review_and_progress.sql`, `beta-cron.sql`, `config.toml` and `functions/beta-email/{index,messages,worker}.ts` under `backend/supabase`.
- Frontend: `frontend/src/features/beta/{review-page,review-intent,progress}`, `src/lib/backend-client-context.ts`, `src/main.tsx`, `src/app/{app-shell,landing-page,pages,router}.tsx`, `src/features/apply/apply-page.tsx`, `src/features/auth/{controller.ts,google-sign-in.tsx}`, and `public/{_headers,_redirects}` under `frontend`.
- Verification: `backend/scripts/test-beta-native.mjs`, plus `tests/beta-email.test.ts`, `tests/database/{m2,m3,v3,v4-release}.test.ts`, `tests/m2-browser/{beta,classes}.spec.ts`, `tests/workers/static.spec.ts` and `tsconfig.json` under `frontend`.
- Shared handoff: this checklist, the [frontend integration contract](frontend-integration-contract.md) and the [staging operations runbook](../../backend/STAGING_OPERATIONS_RUNBOOK.md). The local reservation and interface changes await collaborator review.

## First-cohort manual approval confirmation email draft

Send this manually from John's `@adnu.edu.ph` Google account only after confirming that `private.review_beadle_application` recorded `status = 'approved'` and `public.pilot_beadles.enabled = true` while `manager_access_open()` is `true`. Failed, skipped, or repeated emails leave database permissions unchanged.

```text
To: <verified-applicant@adnu.edu.ph>
Subject: Beadles++ beta access approved for your @adnu.edu.ph account

Hi <Applicant Name>,

Your Beadles++ beadle beta application has been approved for <verified-applicant@adnu.edu.ph>.

1. Sign in: Open https://beadle-app.pages.dev/ in Chrome or Safari and sign in with this exact @adnu.edu.ph Google account. If you open the link inside Messenger, switch to your full browser first. This email contains no secret login token; your university Google sign-in verifies your account.
2. Parallel check and fallback: Keep your approved paper attendance sheet or restricted class spreadsheet ready at every meeting. If you join an authorized live class pilot, run your first two held meetings alongside your existing attendance sheet and reconcile every student row before relying on Beadles++. Switch to your fallback sheet right away if the app or connection is unavailable, and use Retry on the same pending publish if a response drops.
3. Excuses and reports: Supporting excuse documents stay in your usual private communication with the student and instructor; Beadles++ marks an absence as Excused without storing excuse reasons. Share exported PDF attendance reports only with your course instructor or an authorized school contact over a private channel.
4. Support: If you hit a sign-in, roster, or attendance issue, or if you asked for access by mistake, reply to this email or message John Francis Espiritu at <john-verified-email@adnu.edu.ph> / <approved-support-channel> with your phone model, browser, and the step that failed. Do not include student names, invite links, or screenshots of real rosters in bug reports.

Thank you for helping test Beadles++,
John Francis Espiritu
Beadles++ operator
```

## Faculty-review privacy wording and open school decisions

Present the two concise notice drafts and the unresolved decision table below for professor or school review before entering any identifiable student roster or attendance record.

### Draft 1: Beadle beta application privacy notice

Beadles++ collects your verified `@adnu.edu.ph` Google account identifier and email address, the full name you enter on `/apply`, any optional note on how you heard about the beta, your notice acceptance version and timestamp, and the operator's review status. John Francis Espiritu uses these details solely to verify whether you serve as a class beadle in a participating course, manage beta capacity, and contact you about access or pilot operations. Application records are stored in Supabase in Singapore with web assets served through Cloudflare Pages, restricted so other students cannot read your application, and are not used for advertising or profiling.

### Draft 2: Student attendance record privacy notice

For participating classes, Beadles++ processes each student's class roster name, enrollment eligibility dates, optional linked `@adnu.edu.ph` Google account ID and email if the student chooses to sign in, published meeting attendance marks of Present, Absent, or Late, boolean Excused flags without excuse reason text, audited mark corrections, and the beadle's visible contact channels. Classmates do not need to sign in or create an account to have attendance recorded, and non-registration never causes an absence. Supporting excuse explanations and documents stay outside Beadles++ in existing private communication with the beadle and instructor. Each linked student can view only their own published attendance, while the class's main beadle manages class records and exports attendance PDFs for the instructor. Data is hosted in Supabase in Singapore and delivered via Cloudflare Pages without third-party analytics or ads.

### Open school and faculty decisions before real student data

**Historical record from November 28, 2026.** John's December 2 decisions replaced these proposals, including the OPEN rows and the 30-day retention period. See [current decisions](decisions.md) and the [real-record rules](jan-2027-launch-runbook.md#real-record-rules). The original text is kept below:

| Decision area | Status | Specific question requiring professor or school resolution |
| --- | --- | --- |
| Authority and responsibility | OPEN | Identify who can authorize roster transfer and who acts as controller. If ADNU is the controller and John processes records under its instructions, document the arrangement in a binding agreement. |
| Processing basis under RA 10173 | OPEN | Confirm the lawful basis under Republic Act No. 10173 Sections 12 and 13 for education records, including whether specific prior consent is required from each classmate and how any student under 18 is handled |
| Notice delivery to non-signing-in classmates | OPEN | Approve the exact class channel and direct follow-up method used to deliver the privacy notice before meeting 1 to enrolled classmates who never sign in to Beadles++ |
| Access and correction contacts | PROPOSED | John is the first contact. Confirm a channel usable without sign-in, expected turnaround, professor verification of disputed marks, and the controller's escalation contact. |
| Incident responsibility | PROPOSED | John handles technical containment and immediate escalation. Confirm the controller's lead and backup and who handles required notifications to affected students and the NPC. |
| Retention across all copies | PROPOSED | Remove identifiable live pilot records within 30 days of first entry. Use a 30-day rolling expiry from creation for encrypted backups, subject to provider verification. Delete temporary PDFs within 7 days of confirmed receipt and fallback copies within 7 days of reconciliation. The professor keeps the official record under the university schedule. Verify expiry or deletion of identifiable beta copies before public release. Confirm disposal procedures and any documented holds before activation. |
| Approved PDF recipients and channels | PROPOSED | Limit the working report to the assigned beadle and course professor. Prefer a university-managed link restricted to the professor's verified account, sent by Gbox. Use Messenger for a reminder unless the university approves transfer through it. |

## CI and branch protection proposal

**Current state, December 31, 2026.** `main` requires `verify` and `browser`. `browser` now passes only when its parallel suites pass. A `database` job runs the native PostgreSQL, permission, race and recovery suites and the launch rehearsal on a disposable local stack in GitHub Actions; it is not required yet. `npm run check:m4-local` and `npm run test:beta-native` still run only on a local machine. The original proposal is kept below.

`.github/workflows/ci.yml` runs automatically on every `pull_request` and every `push` to `main` using `permissions: { contents: read }`, Node `24.14.0`, `npm ci`, fictional test fixtures, and zero deployment credentials or secrets:

- **`verify` job.** Runs `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run check:m4-build`, verifying lint rules, TypeScript types, unit/component/PGlite migration tests, production asset compilation, absence of source maps, secrets, and dev-preview markers, and decoded JS bundle size.
- **`browser` job.** Installs Playwright Chromium, runs `npm run build`, and executes `npm run test:e2e`, `npm run test:m2-browser`, `npm run test:m3-browser`, and `npm run test:workers`. Uploads `playwright-report` and `test-results` artifacts only when a step fails, with `retention-days: 7`.
- **Separate local Docker gates.** Native PostgreSQL, pgTAP, and disposable-database restore suites, namely `npm run test:db --workspace @beadle/backend`, `npm run test:m2-native`, `npm run test:m3-native`, `npm run check:m4-local`, and `npm run test:m4-recovery`, remain sequential pre-release checks against John's authorized local Docker Supabase stack rather than shared cloud runners.

**Branch protection recommendation for `main`:** Once `.github/workflows/ci.yml` lands on `main` and completes its initial green run, configure GitHub branch protection on `main` to require pull requests before merging, block force pushes, and require the `verify` status check to pass. Promote `browser` to a required status check as soon as its Chromium and Wrangler execution times prove consistent on GitHub-hosted runners. Changing GitHub repository branch-protection settings is a provider configuration action and requires John's explicit owner authorization.
