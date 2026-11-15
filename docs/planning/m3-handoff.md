# M3 local attendance handoff

Subsequent work: [M4 local readiness assessment](m4-pilot-readiness-assessment.md) now records local hardening, verification and an isolated restore drill. The M3 deployment/device evidence below remains historical; M4 fixes have not been deployed and live activation is blocked.

Prepared and updated November 15, 2026, Asia/Manila. M3 application work and native local PostgreSQL/PostgREST verification are complete. The user subsequently authorized staging deployment, which is now complete; [M3 staging acceptance](m3-staging-acceptance.md) records its migration, build, hosted checks and phone procedure. Android Chrome testing, including student view and two-tab conflicts, is user-confirmed complete. Physical iPhone M3 attendance acceptance remains pending. The full M3 exit condition in revision 2 is therefore not yet established. M4 has not started. Local-only statements below describe the original implementation and native verification scope unless superseded by that deployment record.

## Authorization and prerequisites

The user authorized local M3 application changes, migrations and tests, using synthetic records. No Git initialization, commit/push, hosted mutation, provisioning, deployment, purchase, external message, actual student record, system installation or personal-memory change occurred. No application dependency was added. The existing pinned PGlite runtime executes the database tests.

Read revision 2's M3, data, attendance, security and recovery requirements; M0 readiness and its synthetic fixture; M1/M2 handoffs, acceptance evidence, relevant implementation and tests. The referenced chat's latest result and current M2 acceptance document record user-reported successful Android/iPhone class creation, invitations, joining and approval. That evidence belongs to M2, not M3.

Before editing, `git status --short` established that this directory has no Git repository. A temporary file/hash inventory was taken instead. The initial M2 PostgreSQL/auth rerun passed 58 tests. The first `npm run test:m2-native` attempt failed because Docker's Linux engine was unavailable. The user subsequently started Docker and authorized continuing the remaining local M3 work. Native verification then passed as recorded below. No hosted fallback or engine/system installation was attempted.

## Implemented behavior

- Meetings have an explicit class-local date, scheduled start time and duration. Asia/Manila is the existing class timezone. Dates remain dates; the server converts date plus scheduled time to an instant. Distinct scheduled times allow multiple meetings per day. Future publication is rejected. Duplicate date/time creation fails unless it is the same operation retry. The server caps a class at 500 meetings as a bounded pilot safeguard, with 1–720 minutes per meeting.
- Enrollment eligibility is independent of account registration. Existing and newly entered M2 roster rows initially have an unrestricted start and no end. Main beadles can set inclusive from/through dates with a reason before publishing older meetings. A new roster row is not assumed to represent a new signup or a newly enrolled person. There is no automatic retroactive absence generation.
- The private draft captures stable enrollment IDs and names. It initializes eligible rows to Present only as an editing convenience. The mobile list offers surname-first entered labels, search, explicit P/A/L controls, separate selection, batch marks, clear selection and one-step batch Undo. Explicit observed-arrival input maps at most 15 minutes to Present and greater values to Late. No clock tick marks anyone present; no late-to-absence conversion or AF classification exists.
- One reducer owns all draft marks, batch operations, Undo and confirmed revisions. One attendance command hook owns in-memory operation IDs and retries. Changes debounce for two idle seconds. Save indicators distinguish Unsaved changes, Saving, Draft saved at server time, Publishing, Published, Conflict and connection error. The UI does not infer confirmation from the browser's online flag.
- Review shows current P/A/L totals and requires confirmation that every eligible roster member was checked against observations. Publication writes the complete eligible snapshot and marks, advances the session revision, retires the draft, writes an audit event and stores the receipt in one transaction. Totals alone do not prove individual marks correct.
- Published corrections require a different existing mark, current meeting revision, reason and explicit UI confirmation. The immutable correction row retains before/after marks, actor, server time, reason and resulting revision. Correction and session revision commit together. Cancellation retains records and a reason/audit trail while excluding cancelled marks from student totals.
- Students see only their approved linked enrollment's published history and its corrections. Class switching uses the existing M2 workspace and clears the prior class panel. Missing records display Unknown. Drafts, cancelled and future sessions cannot create student absence counts. Unregistered members receive observed marks and can reveal existing history after approved linking.
- Main beadles explicitly approve contact text for active class members. Report an attendance issue shows that contact plus selectable meeting ID/date/time/revision/details. Clipboard failure gives manual-copy instructions. Missing contact has an honest existing-channel fallback. The app sends no message and has no correction inbox.

## Recovery and conflicts

Reopening fetches the latest confirmed server draft. Attendance data, attempts and marks are not saved in localStorage, sessionStorage, IndexedDB or a service worker. M1's existing Auth storage and M2's bounded invitation intent are separate and unchanged.

Disconnected edits can remain in the open editor. They may disappear on closure or navigation; that warning stays next to status. Publication and server saves are blocked while disconnected. Before-unload and class/meeting navigation guards warn about unsaved or unconfirmed work, subject to browser support. This is not durable offline recovery.

Reconnect and window focus re-read current server session, draft and roster revisions before enabling another save/publication. Changed revisions show Conflict, retain the local marks and allow comparison with the latest server draft. Restoring or reconciling requires deliberate discard confirmation. Reconciliation retains common server marks, removes ineligible members and initializes added members to draft Present for a fresh check. It clears selection/Undo/review. No stale write is silently replayed.

A connection failure freezes the exact submitted command and operation ID until Retry same operation resolves it. Inputs stay frozen during uncertainty. Successful reconciliation retries restore the entire reconciled draft. Receipts are checked after current identity/manager authorization, so permission revocation does not permit receipt access.

The selected meeting stays pinned during background refresh. A new meeting from another device cannot replace the open editor. If another device publishes/cancels the open meeting, the local sheet remains visible as a disabled conflict for comparison until explicitly dismissed. Published or retired drafts cannot save or publish again.

## Schema and API

Local migration, created using the installed Supabase CLI: `supabase/migrations/20261115035030_m3_attendance.sql`. It has been applied in fresh ephemeral embedded test databases and, after Docker became available, to the existing isolated Beadle local stack. All five local migration history entries match the ordered source files. No hosted migration was applied. Existing M1/M2 migration sources and existing operator permissions remain unchanged.

New tables: `class_sessions`, `attendance_drafts`, `session_roster`, `attendance_records`, `attendance_corrections`, `class_attendance_contacts`. All have RLS and explicit read grants. Ordinary clients have no direct mutation privileges. Composite class-scoped foreign keys prevent cross-class records. Student policies use active membership plus their current approved enrollment link. Draft reads require current enabled main-beadle authority and the matching manager ID. Audit/receipt tables retain their existing restricted access.

`public.m3_command(p_action, p_input)` is an invoker wrapper over the fixed-search-path implementation in the unexposed private schema. Every command derives the actor from Auth, rechecks verified university Google eligibility/current class management, bounds input and rejects unexpected fields. Non-domain SQL diagnostics are translated to a fixed message without DETAIL or raw inputs. The shared M2 advisory lock serializes attendance writes with roster mutations for the capped pilot. Enrollment changes increment the class roster revision; account linking does not rewrite roster eligibility or historical snapshots.

| Action | Required fields beyond class_id and operation_id |
| --- | --- |
| create_session | local_date, scheduled_time, duration_minutes |
| save_draft | session_id, revision, draft_revision, roster_revision, complete marks object |
| reconcile_draft | session_id, revision, draft_revision |
| publish | session_id, revision, draft_revision, roster_revision, complete marks, roster_checked=true |
| correct | session_id, revision, enrollment_id, mark, reason |
| cancel | session_id, revision, reason |
| set_contact | expected contact revision, contact, approved=true |
| set_eligibility | enrollment_id, roster_revision, eligible_from, eligible_until or null, reason |

Same actor/operation/action/input returns the original receipt. Changed input with a reused ID conflicts. New writes require expected session/draft/roster revisions as applicable. A publication retires its draft atomically. Corrections preserve the original observation in the correction trail.

`public.m3_workspace(p_class)` is one SQL statement with invoker security, existing table RLS and explicit authenticated-only execution. It returns a consistent authorized snapshot of sessions, private drafts if permitted, own/managed records and corrections, roster snapshots, contact, enrollment eligibility, roster revision and server time. It does not elevate the reader or expose a global roster. Student history uses refreshed server time rather than a frozen device clock. Remote queries are keyed by account/class, refresh on focus/reconnect and every 45 foreground seconds, and remain in memory. M1 account changes/logout clear caches.

## Verification evidence

| Check | Result and limits |
| --- | --- |
| `npm test` | 119 passed in 10 files, including 23 actual embedded PostgreSQL scenarios: 14 M2 and 9 M3. Other tests cover auth, gateways, reducer and components |
| `npm run test:m2-native` | 18 passed against Beadle's actual local PostgreSQL/PostgREST stack after the M3 migration. Includes current identity, reviewed linking, role isolation, concurrent approvals and revocation prerequisites |
| `npm run test:m3-native` | 20 passed against the actual local API and database, including separate-connection races, rollback, own-only table/RPC reads, safe retries and harness failure cleanup. Synthetic data removed afterward; details below |
| Native database lint / security advisor | No schema errors in public/private. Security advisor returned only the two intentional INFO notices for RLS-enabled/no-policy `private.pilot_beadle_permissions` and `public.mutation_receipts`, both deliberately deny direct client access. No WARN or ERROR result |
| M3 SQL | Fresh ordered M1/M2/M3 migrations, actual SQL roles/grants/RLS; default drafts private, complete eligible sets including unregistered rows, changed rosters, dates, lost-response creation/save/publication retries, operation reuse, stale writes, retired drafts, correction audit, later linking, missing rows, cancellation, contact permissions, cross-user/class and invoker read isolation |
| Atomic rollback | Injected failing attendance-record trigger after snapshot insertion. Publication rejects; snapshot/records remain empty, meeting remains draft and draft remains unretired. Successful retry then creates exactly the eligible set |
| M3 reducer/UI | Inclusive 15-minute boundary, UTC/local midnight, stable-ID batch/Undo/selection, debounce and honest confirmation, focus on publication review, explicit roster check, disconnected loss/reopen, same-operation retry, reconnect conflict/comparison, lost reconciliation response, pinned meeting refresh, external retirement and server-time history freshness |
| `npm run test:m3-browser` | 9 passed against synthetic network fixtures across Pixel 7-sized, iPhone 13-sized and desktop Chromium. Complete 24-member UI publication/retry, reload recovery, disconnected warning/blocking, own-history screen, manual-copy fallback and no horizontal overflow |
| `npm run test:m2-browser` | 9 passed, preserving synthetic M2 setup/join/logout UI regression checks |
| `npm run test:e2e` / `npm run test:workers` | 8 foundation and 8 local Workers checks passed. Total browser checks across all four suites: 34 |
| Typecheck / lint / build | Passed. Production JS 632.08 kB minified / 185.27 kB gzip; CSS 14.34 kB / 3.85 kB gzip. Existing >500 kB minified chunk warning remains. No phone-load-time claim |
| Independent review | Found and resolved SQL variable qualification and UI reconciliation-retry, selected-meeting and frozen-time issues. Focused final source review found no remaining concrete issue, including new invoker RPC and external retirement handling. Source review is distinct from execution |
| React Doctor | Local full scan ran, reporting 74/100 before small formatter/lookup fixes. New performance warnings were fixed; control-flow complexity warnings were reviewed and no functional defect was inferred from them. Several other warnings concern existing M2 code. Changed-scope comparison could not run without a Git HEAD; no before/after score claim or tooling installation into the project |
| Preservation | Hash comparison shows only intended existing source/config/README changes plus generated tsbuildinfo. Local Workers tests also regenerated their disposable `.wrangler/tmp` artifacts. Planning authorities, fixtures, M1/M2 migrations, package lock and unrelated source remained unchanged. No Git repository exists before or after |

PGlite executes real PostgreSQL and the application migrations, not a mocked RLS interpreter. Its synthetic Auth tables/functions do not implement Supabase GoTrue, PostgREST or Google OAuth, and it uses one embedded connection. The subsequent native suite supplies actual PostgREST/API and separate-connection evidence for the tested cases. Browser fixtures prove UI behavior only, never RLS, hosted authorization or iPhone Safari acceptance.

## Subsequent native verification after Docker started

The continuation found Beadle's existing database, Auth, REST and gateway containers running. The Beadle database contained the four M1/M2 migrations and zero users/classes. `supabase migration up` explicitly targeted local `127.0.0.1:55422` and applied only the pending M3 migration. `migration list` then confirmed all five matching entries. The unrelated DeMolay containers were left untouched. No database reset, volume removal, hosted command or system installation occurred.

The new repeatable runner is `scripts/test-m3-native.mjs`, exposed as `npm run test:m3-native`. It refuses any API other than Beadle's `http://127.0.0.1:55421`, checks the local database target and expected migration, and requires an empty class/Auth database. It rejects pre-existing exact fixture permission rows or a pre-existing fault helper before making changes. Run it exclusively, not concurrently with another fixture suite. It reads local test keys internally without printing them, creates only synthetic Auth identities, and signs short-lived local test JWTs. Ordinary application authorization is unchanged; no demo-login path was added.

Its scenarios cover actual M2 request/review linking, manager/student/cross-class/anonymous/wrong-domain/wrong-provider boundaries, direct API writes and internal RPC denial, default private drafts, confirmed recovery reads, complete eligible publication, unregistered members, changed roster reconciliation, future and midnight dates, contacts, late linking, Unknown rows, cancellation, correction audit, redacted errors and disabled-manager receipt denial. Lost-response tests discard a successful caller response and retry the exact operation; this models an unknown caller outcome without claiming a physical network failure.

Concurrent API tests hold the shared command lock using a separate PostgreSQL session, confirm that at least two distinct backend PIDs are waiting in `pg_locks`, then release it. Tested races are identical creation/publication retries, competing saves, competing corrections, save versus publication, eligibility change versus publication, and cancellation versus correction. Accepted results remain complete; stale attempts conflict. This is direct separate-connection evidence for these cases, not a general load/throughput or physical-device claim.

The injected attendance-record failure proves snapshot rows, attendance records, session revision, draft retirement, audit and receipt all roll back. A dedicated harness-failure scenario also verifies that a failed barrier releases its lock and settles every in-flight request before returning to fixture cleanup. Independent review identified that failure-path race and an overly broad fixture-permission deletion; both were corrected. Cleanup now removes only the exact fixture permissions reserved by the preflight and test-owned records/helper. The final run passed all 20 scenarios and restored zero users/classes.

The complete 119-test suite, application lint, typecheck and build were rerun and passed. Application source and migration SQL needed no correction during this native continuation. The existing minified bundle warning remains. Earlier passing browser evidence remains applicable because this continuation changed only the native test runner, npm script and documentation.

## Remaining M3 acceptance

1. The native local Supabase/PostgREST gate is now verified for the scenarios above. Google OAuth on actual permitted accounts, native API plus physical-phone UI flows and hosted configuration are separate evidence, not inferred from synthetic JWT tests.
2. The subsequently authorized M3 hosted migration/deployment and hosted catalog/anonymous checks are complete, as recorded in [M3 staging acceptance](m3-staging-acceptance.md). No authenticated tester session was used by the agent. Android Chrome results are now user-confirmed; iPhone acceptance remains pending.
3. Android Chrome testing is user-confirmed complete, including attendance, student view and two-tab conflicts. Individual unreported edge cases are not inferred as passed. Physical iPhone Safari M3 acceptance remains pending. On an authorized synthetic M3 environment, complete a whole meeting with 24 eligible names, shared surnames/Ñ and unregistered members. Verify observation/arrival boundaries, batch/clear/Undo/search, focus, zoom/landscape/keyboard overlap, draft restart/background recovery, disconnected closure loss, two devices, lost responses, changed rosters, publish review, own class switching/history, correction/cancellation and denied clipboard copying. Record device/browser versions and actual outcomes. Chromium viewport checks do not close this gate.
4. Approved real contact values and real-data processing/notice/retention/access arrangements remain separate gates. No real roster or attendance is authorized. M4 operating/backup/restore work and all deferred features remain outside this implementation.

Local checks can be rerun with `npm test`, `npm run test:m3-native`, `npm run test:m3-browser`, `npm run typecheck`, `npm run lint` and `npm run build`. The native runner requires the isolated local stack and refuses pre-existing users/classes; it never resets them. The normal build deliberately has no demo login. Do not weaken university identity or class authorization to make a local screen appear.

Focused skills used: Supabase, forms-and-inputs, React Doctor and Unslop. Consulted the current first-party [Supabase changelog](https://supabase.com/changelog.md) and [RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security). No provider, stack or dependency change was needed.
