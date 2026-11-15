# M4 attendance-only pilot readiness assessment

Assessed November 15, 2026, Asia/Manila, against development plan revision 2, M0 readiness, M1–M3 handoffs/acceptance records and the current implementation. This is an engineering assessment, not institutional or legal approval.

Subsequent November 15 documentation update: development plan revision 3 adds a two-developer workflow while retaining revision 2's product requirements. The [collaboration plan](collaboration-plan.md#m4-unfinished-work-register) assigns the unfinished M4 tasks; its frontend workstream does not close these gates. This assessment's original executed evidence and verdict remain unchanged.

## Verdict and scope

**Local synthetic verification passes after the fixes below. A real student pilot is NOT READY.** The M4 application and migration fixes are local only. Existing hosted staging remains the earlier M3 deployment, with the original draft-loss and queued-eligibility gaps until a separately authorized update. No live pilot or M5 evaluation was activated.

The user authorized local verification, documentation, necessary attendance-core fixes and an isolated local database recovery demonstration. No Git initialization/commit/push, hosted mutation, deployment, new provisioning, university-account test, real student record, purchase, external message, system installation or personal-memory change occurred during M4. No dependency was added or updated. Existing DeMolay containers were untouched.

`git status --short` confirms this directory is still outside Git. A pre-edit file/hash inventory was saved under the local temporary directory to protect unrelated work. This assessment does not assume earlier uncommitted files were created by M4.

## Evidence inherited, with limits

| Milestone | Evidence accepted as historical context | What it does not prove |
| --- | --- | --- |
| M0 | Synthetic 24-member fixture, checklist, fallback/comparison procedure and separate live-data gate | Class authority, an actual baseline, current governance or a backup schedule |
| M1 | Native identity assertions and deployed Google-only setup recorded in M1/M2 acceptance; user-reported Android and iPhone sign-in acceptance | Fresh M4 account tests, current school enrollment or processing authority |
| M2 | Stable roster/request mapping, native role/API/concurrency evidence and user-confirmed Android/iPhone class/invitation/join/approval tests | Correctness of later attendance recovery or M4 changes |
| M3 | Native publication/conflict/correction tests; deployed build/hash/grant/anonymous checks; user-confirmed Android Chrome attendance, student view and two-tab conflicts | Individual unreported Android edge cases, physical iPhone M3 acceptance or M4 hosted acceptance |

The user's instruction to carry iPhone testing forward remains in force. M3's whole-meeting Android/iPhone exit is not fully closed. Implementation files, screenshots, test fixtures and build success are not substitutes for that acceptance.

## Criterion-by-criterion results

PASS means the named local check was executed or the specified source/configuration was inspected. PENDING identifies the dependent environment or human evidence still missing. A local PASS does not imply a hosted or physical-device PASS.

| Criterion | Status | Actual evidence and remaining boundary |
| --- | --- | --- |
| Complete exposed-object inventory | PASS local | `check:m4-local` inspected all 15 public application tables, zero public views, five public RPCs and 16 private functions. [Inventory evidence](evidence/m4-local-security.json) |
| RLS, grants and function privilege | PASS local | RLS on all application tables; anonymous reads/direct authenticated mutations denied. Restricted invitation-hash/operator-permission reads. Public RPCs invoker-only; fixed search paths; internal implementations not client executable. Native API mutation attempts denied |
| Exact university Google eligibility | PASS local; PENDING fresh hosted/account acceptance | 24 native pgTAP identity assertions; wrong domain/provider/anonymous contexts denied. Eligibility derives from provider-owned Auth data, not editable metadata. No actual university account used by M4 |
| Current main-beadle authorization | PASS local | Enabled management and class membership checked per command. Reproduced a queued M2 join succeeding after a caller ban, then verified denial after the M4 lock/recheck fix. Disabled manager cannot replay receipts/read private drafts |
| Cross-account/class direct API isolation | PASS local | Native M2/M3 HTTP calls use distinct synthetic identities and actual PostgreSQL/PostgREST. Student reads expose only their approved enrollment; class switching and manager-as-student boundaries checked |
| Invitation and reviewed roster linking | PASS local | Native M2 requests, stale/competing approvals, revoked/expired tokens, private projections and reviewed mapping pass. No name-only authentication or registration penalty |
| Private draft visibility and confirmed recovery | PASS local | Actual API readback restores confirmed drafts; students cannot read drafts. Browser/component tests retain open unsaved edits through same-user token refresh and failed cached class refresh. Closure still loses unconfirmed disconnected edits as disclosed |
| Complete transactional publication | PASS local | Complete eligible roster required, including unregistered members. Injected record failure rolls back snapshot, marks, revision, retirement, audit and receipt. Publication is explicit; future publication denied |
| Operation retry and stale-write safety | PASS local | Same-ID retries return the prior result. Separate waiting backend PIDs establish real concurrent connections for save/publish/correction/roster/cancellation races; stale revisions conflict. Exact retries remain available at new-write quota exhaustion |
| Published correction and cancellation history | PASS local | Before/after mark, actor, reason, server time and revision retained. Cancellation preserves evidence and excludes marks from student counts. Missing rows stay Unknown; late linking reveals existing history without creating absences |
| Arrival/date boundaries | PASS local | Explicit observed arrival at 15 minutes is Present and after 15 is Late; UTC/Manila midnight and multiple same-day times checked. No clock-inferred presence, AF rule or late-to-absence conversion |
| Logout and account switching | PASS local | Existing auth generation/cache tests plus new same-user revalidation regressions. Account changes and definitive authentication/profile denial clear private state. Temporary same-account service failure retains the draft with controls and command/debounce writes locked until a successful recheck. Browser logout removes the editor/Auth store; late results cannot revive a disposed account view |
| Navigation and overlapping reconnects | PASS local | Router links and browser Back invoke the loss guard; blocked navigation retains the sheet. Newer revision checks take precedence over older successful responses. Busy/unconfirmed writes also trigger loss warnings |
| Save/error language and manual issue copy | PASS local | Form success clears when fields change. Draft/saving/publishing/conflict/connection states remain distinct. Clipboard-denial fallback and selectable details checked; no message is sent |
| Browser storage/cache boundaries | PASS source/local browser; PENDING physical browser cache review | Attendance/query data stays in memory; no persistent offline store/service worker. Auth persistence is explicit; invitation intent is bounded per-tab storage and cleared on account change/logout. HTML no-cache and code-asset immutable policy verified. Cross-origin browser back/forward cache behavior on actual phones remains unproven |
| Logs and secret exposure | PASS bounded local scan; PENDING operational hosted recheck | No application console logging or private attendance persistence; production scan finds no secret/JWT-shaped values or synthetic test records. Local logging is DDL-only, duration sampling off and error bind values disabled. Non-error bind length remains -1, so verbose logging must remain disabled. Provider logs are not certified by source inspection |
| Payload/entity limits and three-class cap | PASS local | Native tests cover forged identity, 3-class cap, 100-row roster bound, oversize input, 500-meeting cap and per-class invite cap. 24/30 kB command limits retained. No paid upgrade or expansion path added |
| Sustained successful-write growth limits | PASS local | New shared-lock budget: at most 120 new successful operations per actor per rolling minute, 8,000 receipts across the pilot, and 64 MiB conservatively accounted audit/receipt bytes with 128 KiB reserve. 100 historical invites per class. Native rate/count/invitation/expanded-byte denials pass. Does not claim network-level abuse/DDoS protection |
| Clean ordered migration replay | PASS local | All seven migrations replayed on fresh native PostgreSQL with native Auth schema bootstrap. Embedded fresh-database tests also execute the current ordered migrations |
| Database backup/restore | PASS isolated attendance drill; PENDING operational/hosted readiness | Verified populated synthetic snapshot, grants/policies/functions and own-history after native dump/restore. Actual schedule is none; off-device durable storage and provider recovery are not established. Details below |
| Production build/static host | PASS local | Strict typecheck, lint, production build, missing-asset/unknown-route 404, deep-link shell/callback preservation and scrubbing tests pass. Default unconfigured build makes no external requests. Existing chunk-size warning remains |
| Mobile controls/accessibility | PASS scripted Chromium; PENDING physical coverage | Explicit labels/text marks, control height at least 44px, field font at least 16px, keyboard focus, review focus, 200% root text sizing/no horizontal overflow and manual-copy fallback checked. No screen-reader certification; phone keyboard/landscape/text-size behavior needs actual devices |
| Android physical M3 evidence | PASS user-reported specified flows; PENDING M4 retest | User reported Chrome/Android attendance, student view and two-tab conflicts passing. Model/versions and individual unreported edge cases unknown. Local M4 fixes have not been deployed or tested on that phone |
| iPhone physical acceptance | PENDING | No M3/M4 Safari whole-meeting result. Chromium iPhone viewport emulation is not Safari/hardware evidence |
| Hosted M4 configuration and fixes | PENDING | M3 deployment record remains historical evidence. The two M4 migrations and frontend changes have not been applied/deployed; no hosted mutation occurred here |
| Real-data/governance gate | PENDING; blocks activation | No supplied authority/notice/minor/retention/incident/activation evidence. Technical tests do not supply these decisions |

## Fixes completed locally

1. Auth events now carry the session user ID to the controller. Successful same-account revalidation keeps the workspace/cache mounted. Temporary transport/5xx failure retains that verified account's open draft but locks controls and both mutation pathways, including debounce, until Recheck session succeeds. Definitive authentication/profile denial, verified account change and logout clear private state. Typed gateway errors preserve this distinction. Regressions include actual SDK TOKEN_REFRESHED broadcasts with 503 retention/zero writes and 401 private-view removal. The original same-account regression failed before the change and passed afterward.
2. A failed background class query keeps existing cached UI mounted instead of discarding the attendance reducer. A warning identifies the stale read; backend authorization/revisions still govern writes. Component regression confirms the same form node and unsaved contents survive the failure.
3. A router-level blocker now covers SPA links and history Back. Class/meeting navigation and before-unload warnings remain. Explicit sign-out warns about losing dirty/unconfirmed attendance. The guard never prevents an external sign-out/account event from clearing private state.
4. Overlapping focus/reconnect reads have a generation fence. An older success cannot replace a newer Conflict/connection result. Busy commands are included in navigation-loss warnings. Generic command forms clear old Saved feedback when edited.
5. M4 wrappers recheck eligibility after taking the existing common write lock and meter new writes. Exact receipts remain immutable and retryable. Native testing exposed compressed-JSON undercounting; the follow-up migration includes expanded JSON payload lengths in the budget. A fixed error tells the operator/user to pause and use the existing process.
6. The M2 native harness now preflights exact fixture permission emails and removes only that reserved set. It no longer uses wildcard permission cleanup. Source review found no additional concrete issue after these changes.
7. The public shell no longer claims attendance/class access are unavailable. It explains private drafts and synthetic-only use. No later feature was added.

Local migration sources:

- `supabase/migrations/20261115051251_m4_attendance_hardening.sql`
- `supabase/migrations/20261115052214_m4_log_budget_bytes.sql`

Both were created with the installed CLI and applied only to the existing isolated local Beadle stack. Existing M1–M3 migration source files remain unchanged. New scripts provide repeatable local metadata/build scans and recovery evidence; no application dependency changed.

## Checks actually completed

| Check | Result |
| --- | --- |
| `npm test` | 125 passed across 10 files, including actual embedded PostgreSQL tests and the new auth/cache/overlap/save-feedback regressions |
| `npm run test:m2-native` | 18 scenarios passed through local PostgreSQL/PostgREST |
| `npm run test:m3-native` | 22 scenarios passed, including the M4 queued-ban regression and native write/invitation/payload/meeting quota assertions |
| `supabase test db` | All 24 M1 native pgTAP assertions passed with rollback |
| `npm run check:m4-local` | 15 tables, zero views, five RPCs and 16 private functions checked; no unexpected client mutation/anonymous privilege |
| Database lint/advisor | No public/private schema errors. Only intentional no-policy INFO notices for operator approvals and mutation receipts; no local WARN/ERROR |
| Browser tests | All 46 passed on the final code: 21 attendance, 9 M2, 8 foundation and 8 local Workers checks across their configured Chromium projects. These are network-fixture/local-host tests, not physical phones |
| Lint/typecheck/build | Passed. JS 635.90 kB minified / 186.37 kB gzip; CSS 14.42 kB / 3.86 kB gzip. No phone-load-time or throughput claim |
| `node scripts/check-m4-build.mjs` | Bounded fixture/credential-pattern/source logging/storage scan passed; exact dependency pins match lockfile. Pattern scans are not exhaustive secret detection |
| Recovery | Seven-migration replay and populated snapshot restore passed; [machine-readable evidence](evidence/m4-local-recovery.json) |
| Independent final review | Read-only database/recovery and UI lifecycle reviews found no remaining concrete defect in the local fixes. Review did not replace execution |
| React Doctor | Local full scan: 75/100, ten advisory warnings, chiefly component size/control flow and pre-existing M2 patterns. Reviewed as hypotheses; no confirmed new functional issue. No Git-based before/after score claim or unrelated broad refactor |

Native test identities and any fault helpers were removed. Final primary local state was zero Auth users/classes, and zero disposable M4 databases remained. Destructive recovery actions were limited to the newly created random `beadle_m4_source_*` and `beadle_m4_restore_*` databases. No existing local or hosted database was reset.

## Database recovery evidence and operating limits

The drill uses PostgreSQL 17 tools already present in `supabase_db_Beadle_WebApp`; it installs nothing. It creates random database names from template0, bootstraps the native local Auth/extension schema without Auth data, replays all seven application migrations, and inserts only invented identities/records. The fixture covers one class, three enrollments including unregistered members, a pending join request, invitation, approved contact, three sessions, private drafts, one complete publication, an audited correction, a cancellation, 12 audit rows and 12 receipts.

The custom-format archive includes schema/data for `public`, `private`, `auth`, `extensions` and the fixture migration history. It preserves enrollment/account relationships, draft revisions/times, published snapshots, before/after audit history, receipt results, invite hashes and operator approvals. The test compares exact application/Auth-link data plus table/column/schema permissions, RLS policies and function-definition hashes after restoration. A student-role SQL query then returns only that student's one corrected Late mark/correction, no private draft, and the earlier approved contact.

Global roles/passwords, JWT signing material, provider/OAuth configuration, cloud resources, actual Storage objects and external services are excluded. Required Supabase roles already exist in the local cluster. Native Auth bootstrap uses `--no-owner` and omits provider DEFAULT ACL entries that the local postgres role cannot recreate; app objects are restored under the intended local postgres owner. Explicit public-schema usage grants are included and verified. This is a demonstrated attendance-data recovery procedure on a prepared environment, not a complete hosted Supabase/GoTrue/OAuth disaster-recovery certification. Provider-native owner/role/configuration handling needs a separately authorized staging recovery exercise before live reliance.

The first bootstrap attempts failed on managed-role ownership/default ACLs and an application trigger dependency. Those failed disposable databases were removed. The final bootstrap excludes only the M1 profile trigger until ordered M1 replay creates it, omits provider DEFAULT ACLs, and verifies the resulting app permissions. A raw ACL-null/default representation difference was normalized to effective defaults; actual grants and student behavior were checked. These were drill/harness corrections, not changes that weaken application authorization.

Measured final run, November 15:

| Measurement | Actual result |
| --- | --- |
| Snapshot marker, Asia/Manila | 13:28:17.869, conservative marker immediately before `pg_dump` |
| Backup duration | 0.200 seconds for this small fixture |
| Archive | 230,576 bytes, SHA-256 `d0c18d0b0ec1c995b32977e9d0997f2d434ba48c7539f2546e78b5f43cd32fe6` |
| Restore plus validation | 0.833 seconds, including creation of the fresh restore database and checks; source bootstrap/fixture preparation took additional time |
| Restore verified, Asia/Manila | 13:28:19.013 |
| Deliberate post-backup change | Contact revision changed at 13:28:18.180; it was absent after restore, demonstrating loss of an acknowledged write newer than the backup |
| Actual backup interval | One manual drill snapshot. No recurring backup job or interval exists |
| Actual possible loss window | All changes since the last valid retained backup. With no implemented schedule, there is no bounded operational loss window |
| Backup location | Synthetic archive remains in the local temporary directory named in the JSON evidence; this is not durable/off-device backup storage |

The custom dump is a consistent PostgreSQL snapshot, and restore can recover only contents present in that archive. Global roles are separate from `pg_dump`; object bytes are separate from Supabase database backup coverage. [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html), [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html), [Supabase backups](https://supabase.com/docs/guides/platform/backups).

The durations are measured drill results on an already running local cluster, not an SLA or a forecast for a larger database/provider outage. A full machine loss could also lose the local temporary archive. Before real use, approve the custodian, protected destination, encryption/access, retention/expiry, backup frequency and recovery environment; implement that approved process and repeat the restore. A proposed pre-meeting/post-publication/post-correction manual backup is only a proposal until an accountable person and loss window are agreed. No automatic schedule, external storage provider or paid backup feature was enabled.

## Operator, support, fallback and incidents

John is the best-effort technical operator. His responsibilities are access/security triage, release and migration review, backup age/restore checks, quotas, safe diagnostics and technical incident coordination. Main beadles own observed marks, roster eligibility, identity confirmation, deliberate publication, correction reasons and reconciliation with the required class process. Professors retain their external authority; the app does not decide disputed facts or excuses. The appropriate institution/privacy authority must name the responsible party for processing and incidents before real use.

No continuous availability or response/recovery deadline is promised. Record John's actual availability and a class-specific approved existing support contact before activation. Technical reports should use a redacted class/session reference, time, revision, safe error category and steps. Do not send roster matrices, access tokens, invite links, private callback codes or sensitive student details through public chat/logs. The app does not send support messages.

During an outage, quota denial, absent operator or uncertain publication, the beadle uses the established paper/Excel/school process and preserves permitted observations through its authorized channel. Never fill a missing mark as Present or Absent merely to reconcile totals. Do not change to personal-email login. If a publication response is uncertain, keep the operation and retry it or inspect the committed server state before creating another meeting.

After service returns, refresh membership, roster and session/draft revisions. Compare every stable enrollment against the fallback source, including unregistered people and duplicate names, rather than matching totals alone. Reapply unsaved draft edits only after checking the observation. Publish a complete eligible set once, or use an audited correction for an existing publication with a reason identifying the reconciliation. Keep discrepancy references and the required external record until the agreed retention process applies. Unresolved identity/attendance discrepancies pause progression.

For a suspected exposure or silent loss, pause affected use and expansion, use fallback, preserve the minimum permitted evidence, and restrict the implicated access through a separately authorized operator action. John investigates technical cause; the named data-responsible party decides institutional/privacy escalation, required notification and recipients with qualified advice. This assessment invents no statutory deadline or legal determination. No external notification, credential rotation, deletion or permission change was performed here. Resume only after a demonstrated fix/recheck and the relevant authority's decision.

Handover requires a named successor accepted by the responsible authority, verified operator access through each provider's normal process, a reviewed roster/ownership transfer procedure, backup custody and a restore demonstration, approved contacts and explicit removal/revocation of old access. Do not share passwords, recovery codes or whole account sessions. No ownership-transfer UI exists and none was added. If no successor/process is agreed, keep the existing recording process and do not activate app-led reliance.

## Quota monitoring and behavior before limits

The new local limits are pilot safeguards, not vendor allowance guarantees or a retention policy. Receipts and audit are not pruned automatically. Exact confirmed-operation retries bypass new-write charging but still undergo fingerprint and current authorization checks. At a limit, new writes fail with a fixed pause/operator/fallback message. No queue, new provider, paid upgrade or silent expansion is attempted.

| Boundary | Enforced limit / response |
| --- | --- |
| Classes / management | Three classes total, one per permitted main beadle |
| Roster | 100 entries per class; reviewed batches of 1–100 names, each up to 120 characters |
| Meetings | 500 per class, duration 1–720 minutes; explicit local date/time |
| Invitations | 100 stored historical invitations per class; lifetimes 1–168 hours; hash-only token storage |
| RPC input | M2 at most 24,000 bytes; M3 at most 30,000 bytes; unexpected fields rejected |
| New successful commands | 120 per actor in the trailing minute |
| Receipt count | 8,000 across the pilot |
| Mutation log byte budget | 64 MiB of conservative row-plus-expanded-result/detail accounting, reserving 128 KiB before a new write. This is not physical database allocation |

Monitor before each held pilot meeting and after unusual usage: current provider plan/allowance period, actual database size, receipt/audit count and byte budget, roster/session/invite counts, uncached/cached egress separately, Auth active users, connections, RPC failures, backup age, support time and PHP spend. Record unknown counters as unknown, never zero. Current hosted usage was not retrieved in M4, and local database size after synthetic stress does not establish hosted consumption. A failed request/read can still consume provider resources; the successful-write budget is not a request firewall.

As of November 15, the published Supabase Free page lists 500 MB database size, 50,000 MAU, 5 GB egress and 5 GB cached egress; actual account/dashboard limits must be checked before activation. Workers pricing distinguishes free static-asset requests from billable/dynamic execution; this project uses static assets and no application Worker handler. [Supabase pricing](https://supabase.com/pricing), [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).

Proposed operating thresholds, not automated alerts: review at 50% of any relevant allowance/budget, stop expansion at 75%, and pause app-led recording before 90% or whenever a remaining allowance cannot cover the next class safely. Any actual denial, unexpectedly old backup or unmanageable support load triggers fallback immediately. Keep the existing zero-base-cost approach and the user's ₱500 ceiling; no ad income, sponsor or automatic upgrade is assumed. Retention/deletion, a larger quota, paid operation or expansion needs an explicit reviewed decision.

## Real-data gate

| Required evidence | Status | Owner/action needed |
| --- | --- | --- |
| Processing authority and controller/operator roles | PENDING | Appropriate university/class/privacy authority must confirm the independent utility's permitted purpose, responsibilities and applicable arrangements. A university Google account or beadle role is not approval |
| Cloud processing, region and recipients | PENDING | Responsible party reviews actual providers/regions, terms, access and recipients; no institutional endorsement is inferred |
| Notice reaching registered and unregistered members | PENDING | Approve the notice and delivery method outside registration too, with evidence that every roster member can receive it and use the alternative process |
| Minors and refusal/nonregistration | PENDING | Resolve applicable safeguards with qualified authority, without inventing an adult-only rule or treating nonregistration as absence |
| Access and contact visibility | Technical PASS local; governance PENDING | Approve each real contact value/audience and verify mapping/authorized recipients; technical RLS does not approve collection or sharing |
| Retention and backup expiry | PENDING | Specify periods, triggers, custodian and treatment of copies/backups/logs. No legal period is invented and no automatic deletion was added |
| Correction, appeal, access and deletion requests | PENDING | Name the decision owner/channel, verification procedure and preservation obligations. The audited correction mechanism supplies technical evidence only |
| Incident responsibility and communication | PENDING | Name an accountable responsible party, appropriate advisers/recipients and feasible procedures. Best-effort technical support is not institutional incident authority |
| Operational backup, support and succession | PENDING | Approve/implement durable custody and frequency, demonstrate prepared hosted recovery and agree actual availability/fallback custodian |
| Explicit activation authorization | NOT GIVEN | Separate approval must name the class cohort, permitted records, accepted evidence and recording process. Deployment/synthetic testing did not authorize live attendance |

Missing governance evidence blocks real-data collection, including a parallel live trial. It did not block the independent technical work above. There is no legal compliance finding, consent conclusion or professor/university approval in this assessment.

## Remaining blockers and external approvals

Technical blockers before live reliance:

- M4's two migration files and frontend fixes are not hosted. Staging still has the earlier M3 gaps; local PASS results cannot be assigned to that deployment.
- Physical iPhone M3/M4 whole-meeting acceptance is pending. M4 changes also need an Android regression check and the unreported M0 edge/accessibility cases on actual phones, including Safari/keyboard/landscape/larger text, recovery and privacy.
- An operational backup schedule, protected durable/off-device copy, custodian and hosted/platform restore workflow with measured coverage/loss window are absent. The local attendance drill alone does not close full service recovery.
- Current hosted log settings, quotas/usage and browser/provider response-cache behavior have not been freshly verified for M4. Historical M3 checks remain bounded historical evidence.

Exact external actions requiring separate approval:

1. Apply only the reviewed two M4 migrations to the existing named staging Supabase project, deploy the reviewed M4 frontend to the existing Worker, then perform named hosted grant/advisor/public checks. Preserve current records and two-account audience; do not expand provisioning or permissions by implication.
2. Use only explicitly approved university accounts for authenticated hosted/M4 phone tests and record redacted device outcomes. No account session or credentials should be copied into tools/chat to bypass normal sign-in.
3. Establish the specifically approved backup destination, access/encryption/expiry and schedule; export authorized records there and perform a provider-compatible restore in a separately approved isolated environment. Do not restore over staging/production or create paid resources without named authorization.
4. Any change to logging/provider settings, access/ownership, credential revocation, deletion, paid allowance or external incident/support message needs its own named authorization. No M4 fix was published under the earlier completed M3 deployment permission.
5. Start a real-data pilot only after governance/phone/operating blockers close and the user explicitly authorizes activation for the named cohort. No M5/live activity is started by this report.

## M5 prerequisites

Before the six-held-meeting evaluation, close the blockers above or retain a clearly synthetic exercise. Confirm actual classes and managers within the three-class cap, approved roster handling/contact and all-participant notice, the professor/class's required authoritative recording process, baseline measurement method and available fallback. Use M0's per-class worksheet without fabricated savings/usage results.

The first two held meetings must compare every enrollment against the existing process and resolve discrepancies before progression. App-led meetings three through six require dependable recording/recovery, continuing authority and a recorded per-class decision. Cancellations do not advance the held-meeting count. Preserve nonregistration alternatives and count operator/support overhead. Accurate records and independently found own history are the outcomes; no adoption, time-saving, AF or institutional acceptance claim is established here.

Continue synthetic testing only until those prerequisites are met. No AF, upload, excuse, announcement, polished PDF, keyboard or face-grid work was added.
