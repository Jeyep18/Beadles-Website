# M3 staging deployment and phone acceptance

Subsequent work: [M4 local readiness assessment](m4-pilot-readiness-assessment.md) identifies and fixes recovery/authorization gaps locally. Staging remains this M3 version until a separately authorized update; those local fixes are not claimed as hosted evidence.

Updated November 15, 2026, Asia/Manila. M3 is deployed for synthetic testing. Android Chrome testing is complete as reported by the user, including student view and two-tab conflicts. Physical iPhone acceptance remains pending. M4 has not started.

## Authorization and preserved state

The user explicitly requested deployment so they could begin testing. This authorized the reviewed M3 migration on the existing Beadle staging Supabase project and publication to the existing Cloudflare Worker. Earlier restrictions on real student records, new providers/provisioning, paid operations, external messages, Git operations, system installation and personal memory remain in force.

Preflight found the expected four M1/M2 hosted migrations, no M3 tables/columns, and a healthy existing project. Aggregate counts were one class, five enrollments, two approved test-account entries and one activated enabled manager. Only schema and aggregate counts were inspected; roster names and account identifiers were not retrieved. The existing class, enrollments and account approval counts were unchanged after deployment. No hosted meeting, draft, attendance record, correction or contact was created by the agent.

The two accounts approved for earlier staging tests remain the audience. No allowlist, Google OAuth client, scope, audience setting or login method was changed. A permitted manager whose approval has not yet activated still follows the existing sign-in/permission activation flow. Do not add testers without authorization.

## Deployed artifacts

- App: [open Beadle staging](https://beadle-m1-staging.naga-demolay-120-b0d24c.workers.dev).
- Existing Supabase project: `riuqcidncnxfmlfnhrnx`, observed ACTIVE_HEALTHY before deployment.
- Hosted migration: `20261115043304`, named `m3_attendance`. The connected tool assigned this hosted version. Source remains `supabase/migrations/20261115035030_m3_attendance.sql`, the same reviewed/native-tested SQL.
- Existing Worker: `beadle-m1-staging`. Its name is historical; the deployed behavior is M3.
- Worker version: `683a33ac-8b8a-41b3-900d-809cb41bf5b7`.
- Staging JavaScript: `index-Yqwp90Yl.js`, 632.30 kB minified / 185.44 kB gzip. CSS: `index-BV8EJTjX.css`, 14.34 kB / 3.85 kB gzip. Existing bundle-size warning remains.
- Previous M2 Worker version: `d06cf848-f158-46be-9db0-6cdc2bc85c71`. The additive M3 schema preserves M2 compatibility. If needed, restore that frontend version without deleting attendance data; a destructive schema rollback is not part of this deployment.

`npm run build:staging` and lint passed. Wrangler deployed the existing static-asset configuration with strict conflict checking and automatic configuration disabled. No new hosting product, domain or dependency was introduced.

## Hosted verification actually performed

`node scripts/check-m3-staging.mjs` passed. It reuses the M2 public smoke checks and adds M3 checks. It reads only public staging configuration, uses no authenticated user session and creates no class data.

- All four public routes return 200; missing JavaScript returns 404.
- Hosted JavaScript SHA-256 equals the local staging artifact.
- Existing M2 tables/RPCs continue to deny anonymous access.
- All six new M3 tables deny anonymous reads with HTTP 401. Both `m3_workspace` and `m3_command` deny anonymous execution with HTTP 401.
- No-referrer, nosniff, frame denial and CSP frame-ancestor protection are present on the hosted application.
- Catalog inspection confirmed RLS on all six M3 tables, authenticated read grants and no direct authenticated INSERT/UPDATE/DELETE grants. Anonymous table reads are not granted. Public RPCs remain invoker-only and authenticated-only. The internal roster and trigger functions are not client executable; the controlled private command retains its intended narrowly granted execution.
- Counts after verification were one existing class, five existing enrollments, two approvals and one activated enabled manager, with zero M3 sessions/drafts/records/corrections/contacts. Later tester activity may change those counts legitimately.

The hosted security advisor returned the same baseline notices as before deployment: two intentional INFO notices for RLS-enabled/no-policy operator approvals and receipts, plus the existing WARN for disabled leaked-password protection. Those tables deliberately deny direct client access; no permissive policy was added. Password login was disabled in the previously verified Google-only setup, and no auth setting was changed here. See [RLS notice](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) and [password-protection notice](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No additional M3 schema/authorization advisor finding appeared.

Actual authenticated cross-user/class and concurrent backend verification is the local 20-scenario native suite described in [M3 handoff](m3-handoff.md). Hosted catalog and anonymous checks do not replace a signed-in phone test, Google OAuth round trip or physical Safari acceptance. Existing provider-logging limitations documented in M2 remain applicable; no verbose RPC logging was enabled.

## Phone acceptance procedure

Use Android Chrome and iPhone Safari. Record device model, OS/browser version, date, role and pass/fail for each group. Use only the two approved accounts and fictional names/attendance. Each account can be a manager in its own class and an approved student in the other class. Use the existing M2 invitation/review flow if a student link is needed.

1. Reload the staging page, sign in normally, and open account/class access. Confirm Attendance appears. Check both portrait and landscape, larger text, keyboard overlap, touch controls and sign-out/account switching. There must be no previous account's private data after switching.
2. In a synthetic class, check the eligible roster, including unregistered members, duplicate surnames and accented names. For a full list exercise use about 24 fictional members. Confirm a class-local date and explicit scheduled time. Use a past scheduled time for a synthetic publication test; future publication must fail.
3. Open the private draft. Use search, P/A/L, row selection, batch marks, clear selection and Undo. Confirm only selected stable rows change. Explicit observed arrival of 15 minutes gives Present and 16 gives Late. Default Present is not proof of attendance.
4. Wait for Draft saved with its time. Reload, close/reopen and background/resume the browser; the confirmed marks must return. While disconnected, make another edit, check the loss warning and blocked publication. Close without a confirmed save, reconnect and reopen; expect only the last confirmed server draft.
5. Open the same manager account in another tab/device. Save a change in one and attempt a stale change in the other. Expect Conflict, a latest-server comparison and deliberate restore/reconciliation. Changing enrollment eligibility or adding a roster member must require reconciliation before publication. If one device publishes/cancels, the other cannot overwrite its retired draft.
6. Review P/A/L totals and names. Publish stays blocked until the roster-check confirmation is selected. After publication, refresh to read back the committed marks. The other approved account, acting as a linked student, must see its own published mark, never the private draft or classmates' records. Switch classes and check the correct history.
7. Correct a published mark with a reason and confirmation. Check the student's updated history and retained before/after value, actor, time and reason. Cancel a separate synthetic meeting and confirm its marks are excluded from student totals. Future/cancelled sessions must not generate absences. Unregistered members still receive observed marks; approving a later signup reveals existing history without creating new absence records.
8. Save synthetic approved issue-contact text. From the student view open Report an attendance issue. Verify the contact and meeting details, clipboard copying, and selecting/copying manually if automatic copy is denied. No message should be sent automatically.

Lost-response idempotency and atomic failure injection are already covered locally. Any naturally interrupted phone request must show honest uncertainty and use Retry same operation; report a duplicate, silent overwrite or false Saved/Published indication as a failure. Do not inject destructive faults into hosted data or run the local native fixture runner against staging.

## User-reported Android results

On November 15, the user reported completing testing on an Android phone using Google Chrome. They had reported that the attendance section worked and explicitly confirmed testing student view and two-tab conflicts. These flows passed as reported by the user; they were not agent-observed phone sessions.

Device model, Android/Chrome versions and separate outcomes for every checklist edge case were not supplied. This record does not infer individual results for disconnected closure, clipboard denial or other unitemized cases from the general completion statement.

Physical iPhone testing remains pending at the user's direction. M3's complete device acceptance gate therefore remains open. This Android report does not authorize M4 or live student records.
