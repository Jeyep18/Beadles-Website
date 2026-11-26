# Backend implementation checkpoints

Updated November 15, 2026, Asia/Manila. Backend-owned execution/status companion to [PROJECT_PLAN.md](../PROJECT_PLAN.md). Uses the existing M0–M5 and F0–F6 identifiers; it does not add a new feature roadmap or supersede the shared requirements. This revision changes backend documentation only. Frontend and shared root files remain unchanged at the user's direction.

## Status and evidence rules

The verified shared baseline is [dc84c36](https://github.com/Jeyep18/Beadles-Website/commit/dc84c36a35162a76a3513f047710345d85d89a24). The local HEAD and remote main matched that commit when this plan was prepared. Repository bootstrap is finished; do not initialize or import the repository again.

Completed means the named work has executed evidence. Local pass does not establish hosted, physical-device or live-data acceptance. Historical acceptance remains valid for its recorded version and cases; it does not certify a future frontend redesign. No new hosted/device checks or application tests were executed for this documentation revision.

Read these evidence authorities when closing a task:

- [Repository bootstrap checks](../docs/planning/repository-bootstrap-handoff.md), including fresh-install and post-move regression results.
- [M0 readiness](../docs/planning/m0-pilot-readiness.md), including operating facts and the physical Android/iPhone checklist.
- [M1 handoff](../docs/planning/m1-handoff.md) and [staging acceptance](../docs/planning/m1-staging-acceptance.md).
- [M2 handoff](../docs/planning/m2-handoff.md) and [staging acceptance](../docs/planning/m2-staging-acceptance.md).
- [M3 handoff](../docs/planning/m3-handoff.md) and [staging acceptance](../docs/planning/m3-staging-acceptance.md).
- [M4 assessment](../docs/planning/m4-pilot-readiness-assessment.md) and its recorded recovery/security/build evidence.

Historical handoffs contain statements such as "M3 has not started" that described their execution date. Use the later milestone evidence for current status rather than treating those historical statements as new blockers.

## Milestone accounting

| Milestone | Finished backend/behavior work | Existing frontend evidence | Remaining tasks and status |
| --- | --- | --- | --- |
| M0: pilot preparation | Decision/gate register, synthetic 24-person fixtures, comparison/fallback procedure and six-held-meeting worksheets prepared | Device checklist prepared; this alone is not device acceptance | Planning package complete. Actual cohort/process/contact/operating facts and governance evidence remain pending before dependent live use. They do not require recreating fixtures or implementing later features |
| M1: foundation and identity | Pinned stack, Google-only exact-domain backend eligibility, safe own-profile access, callback/logout behavior and native identity tests. Hosted setup and original M1 acceptance recorded | Original Android/iPhone sign-in/recovery/logout tests user-confirmed, with stated limits | Original milestone accepted. Do not rebuild authentication. M4 auth changes and a redesigned frontend need affected hosted/device regressions under their later gates |
| M2: classes and linking | Three-class/one-class-per-manager caps, stable roster independent of signup, invitations, reviewed linking, role isolation, safe errors and operation/audit infrastructure. Native and historical hosted evidence recorded | Original Android/iPhone class creation, invitation, joining and approval user-confirmed with synthetic names | Original milestone accepted. Preserve contracts during integration. M4 queued-eligibility/quota hardening is local only and still needs its authorized hosted rollout/recheck |
| M3: attendance and own history | Sessions/local dates/times, eligible snapshots, private drafts, complete atomic publication, operation retries/revisions, audited corrections, cancellations, own history and approved-contact support implemented and locally tested. M3 hosted deployment recorded | Functional UI already exists. Android Chrome attendance/student/two-tab flows user-confirmed; scripted UI checks passed | Implementation complete; device exit remains partially open. iPhone whole-meeting attendance acceptance is pending. Unreported device edge cases and M4/redesign regressions remain pending. No additional attendance feature implementation is implied |
| M4: hardening and readiness | Local security inventory, direct API/RLS/concurrency checks, recovery/auth/navigation fixes, queued eligibility checks, bounded writes and isolated backup/restore passed. Operator/fallback/quota/governance proposals documented | Current baseline scripted UI/accessibility/recovery regressions passed | Local synthetic verification complete. Hosted migration/deployment/rechecks, physical phones, operational backup/support and governance/activation remain open. Full real-pilot readiness is blocked |
| M5: six-meeting evaluation | Evaluation method prepared in M0; no actual six-meeting results | No live student evaluation evidence supplied | Not started and blocked on M4/live authority. Do not collect real attendance or fabricate baseline/outcome measurements |
| M6+: later features | Deferred specifications exist only | No later feature acceptance implied | Deferred. AF, excuses, uploads, announcements, polished PDFs, keyboard/face grid and monetization each retain separate scope/approval gates |

The existing frontend is functional. F1–F4 below track the collaborator's presentation/integration acceptance, not missing backend features. No collaborator redesign completion has been evidenced in this baseline.

## Backend participation in F0–F6

### F0: shared baseline and ownership

Status: backend/bootstrap complete; collaborator onboarding pending evidence.

Finished:

- First commit pushed to the named private repository, with separate frontend/backend npm workspaces and one root lockfile/toolchain.
- Backend migrations/scripts/pgTAP relocated without changing the migration or application-source content. Native target checks and fixture cleanup retained.
- Central plan, contracts, ownership, AI instructions, PR template and Git workflow published.
- Post-move and fresh-install checks completed as recorded below.

Remaining:

- Confirm the collaborator has authorized repository access, uses a separate clone/feature branch and records the same baseline SHA.
- Obtain their acknowledgement of the contract, file reservations and F1 plan. John need not create a second frontend/backend repository or repeat the initial import.
- CI/protection settings have not been configured. If requested, obtain named authorization and record actual enforcement separately; use recorded manual PR checks until then.

Exit: both developers confirm baseline and ownership. Existing functional work is retained. Private-repository access is not inferred from the presence of a URL or handoff prompt.

### F1: shell, identity and class access integration

Status: backend/behavior baseline complete; collaborator presentation acceptance pending.

John has already supplied exact-domain eligibility, current operator/main-beadle permissions, class projections, invitation/request/review commands and isolation tests. No new endpoint is required merely to restyle these screens.

Remaining backend work is review of any proposed interface change, shared-file reservation and targeted regression after a merged presentation slice. Preserve pending/denied states, no roster browsing by joiners, stable reviewed enrollment mapping, per-class role distinctions and logout/account-cache clearing. The collaborator owns design and evidence for the redesigned screens; this backend plan assigns them no new edits.

Exit: connected UI consumes existing gateways without a second auth/role system. A new compatible API requirement is agreed before implementing it; backend-only approval does not authorize edits in the collaborator's files.

### F2: meeting and draft integration

Status: backend/domain baseline complete; collaborator presentation acceptance pending.

Sessions, eligible default-P drafts, separate private draft state, reducer selection/clear/undo, confirmed server saves, roster revisions and observed-arrival rules already exist. Local/native tests cover the relevant behavior.

Remaining backend work is compatibility review and affected native/API checks when the presentation slice is integrated. Preserve one reducer and command/save pathway, stable enrollment IDs, class-local date/time, no default-P publication and no second autosave writer. John owns these behaviors even where their source resides in `frontend/src/`; the current user restriction permits no edits there.

Exit: the collaborator demonstrates the connected manager slice using the existing contract, with distinct save states and no dirty-editor loss. The baseline pass cannot be relabeled as acceptance of a redesigned screen.

### F3: publication, conflicts and recovery integration

Status: backend implementation and local verification complete; hosted M4 and redesigned-UI acceptance pending.

Complete atomic publication/rollback, exact operation retries, concurrent revision protection, roster reconciliation, draft retirement, correction audit and cancellation already pass native tests. M4's temporary-auth-lock, definitive-rejection cleanup and navigation/reconnect safeguards pass local tests.

Remaining: preserve the exact payload/revision/operation protocol during review, rerun affected backend scenarios after relevant changes, and close M4's separately authorized hosted/device checks. Do not build a second publication or correction flow to accommodate presentation changes.

Exit: integrated UI and backend independently pass their relevant tests. Complete eligible P/A/L review and roster confirmation remain explicit. Reopening restores only confirmed server state; disconnected unsaved edits remain open-page-only and may disappear on closure.

### F4: own published history and issue reporting integration

Status: backend implementation and isolation tests complete; collaborator presentation acceptance pending.

Own published history/class switching, cancellation exclusion, Unknown missing rows, late-linking behavior, correction history and approved issue-contact access already exist. Test-only student UI and clipboard-denial fallback evidence is recorded.

Remaining backend work is projection/permission compatibility review and affected direct API checks after integration. The collaborator supplies redesigned history/contact/manual-copy UI evidence. No draft/other-student data may be added to a projection for design convenience. Do not add an inbox, automatic message, AF calculation or retroactive signup absences.

Exit: students use the existing role-filtered contract and manually send any issue message; no new backend feature is presumed missing.

### F5: integrated regression and device acceptance

Status: baseline local regression complete; regression of the final collaborator revision and physical/hosted acceptance pending.

Post-workspace-move checks at the baseline passed: 125 automated tests, 18 M2 native scenarios, 22 M3/M4 native scenarios, 24 pgTAP assertions, 46 browser checks, lint/typecheck/build, security inventory and isolated recovery. A separate clean install passed typecheck, 125 tests and build. These are executed baseline results, not tests rerun for this plan.

Remaining:

- Record the final integrated SHA, contract changes and actual checks for each merged slice. Repeat relevant checks for new changes rather than restarting all accepted milestones.
- John runs native local fixture suites sequentially in the authorized isolated stack. Never reset existing data to make them run.
- Both review whole-meeting/reconnect/lost-response/roster-conflict/correction/cancellation and account/class-switching behavior on the integrated revision.
- Approved testers complete physical iPhone and Android regressions, including remaining M0 accessibility/background/browser-cache cases. Record device, OS/browser, build and actual outcomes or pending status.
- Hosted M4 API/auth/log/cache/quota evidence remains separate from browser mocks, synthetic native identities and physical-device UI evidence.

Exit: relevant local checks pass for the integrated revision, and required hosted/device results are documented. Missing devices or account authority stay pending rather than being replaced by screenshots or viewport emulation.

### F6: reviewed handoff and release decision

Status: initial repository/backend handoff complete; final redesign/release handoff pending.

Existing baseline handoffs, recovery coverage, known limitations, backend setup and Git/PR instructions are published. Initial commit/push authorization was consumed by the bootstrap; it is not standing deployment or future direct-main permission.

Remaining: review the collaborator's final changed-file/contract/accessibility evidence, reconcile outstanding defects, update backend-owned handoff records, and request named release authority when a concrete compatible staging release is ready. Shared plans or frontend files may be changed only within separately agreed ownership. No real-data activation or M5 is included in an integration merge.

Exit: reviewers accept the integrated result and know what remains pending. Staging release, hosted backend mutations and real-data activation each retain their applicable approval gates.

## Remaining M4 tasks assigned to John or dependent owners

Preserve the existing M4-1 through M4-7 identifiers from the [shared unfinished register](../docs/planning/collaboration-plan.md#m4-unfinished-work-register).

| Task | Backend-owned next action | Dependency / completion evidence |
| --- | --- | --- |
| M4-1: hosted M4 rollout | Prepare reviewed migration order/target mapping, compatibility and recovery plan for `20261115051251_m4_attendance_hardening.sql` and `20261115052214_m4_log_budget_bytes.sql` | Named authorization before hosted changes. Frontend deployment belongs to a coordinated release, not this backend documentation task. Record actual applied migrations and deployed build |
| M4-2: fresh hosted verification | Verify grants/RLS/direct API boundaries, current authorization/retries, logs, cache behavior and actual quota/usage on the final permitted deployment | Approved environment/accounts and named scope. Historical M3/local evidence is insufficient to close this |
| M4-3: physical-device regression | Supply test scenarios, backend observability with safe redaction and investigate demonstrated backend defects | Approved testers and final integrated build; iPhone whole-meeting result, Android M4 regression and unreported M0 cases remain pending |
| M4-4: operational backups | John owns the manual local-only staging routine. The post-M4 application snapshot restored locally on November 22, 2026. See the [staging backup runbook](STAGING_BACKUP_RUNBOOK.md) | John chose local-only custody due to equipment availability. Full-project recovery remains unverified. Revisit backup durability before any live pilot. |
| M4-5: best-effort operation | John owns the approved synthetic staging procedure. See the [staging operations runbook](STAGING_OPERATIONS_RUNBOOK.md) for demo readiness, quota checks, fallback, and reconciliation | Run the checklist before the next staging demo. Live use still requires confirmed availability, approved contacts and fallback custody, and incident ownership. |
| M4-6: governance | Present actual data flows/recipients and technical controls to the appropriate authority; track missing decisions | Evidence for processing authority, notices including unregistered members, minors/refusal, contact/access visibility, retention/deletion/correction/appeal and incident responsibility. No invented legal approval |
| M4-7: activation | Present a concrete readiness assessment after required gates close | Explicit authority for named cohort, permitted records and process. NOT GIVEN; do not begin live recording or M5 |

The isolated backup/restore implementation and demonstration are finished. Operational scheduling, durable custody and provider-compatible recovery remain unfinished. The original M4 run and post-layout run have separate evidence; their small-fixture timings are not an SLA or a larger-database forecast.

## Next work order

1. Use the existing baseline and contract while the collaborator completes onboarding/F1 planning. No new backend features are required by the frontend redesign alone.
2. Review backend contract needs and reserve shared behavior files before changes. Under the current backend-only restriction, document a frontend/shared-file need and coordinate it rather than editing that file.
3. Close independent M4 planning/operational/authority tasks where actual evidence is available. Prepare concrete rollout/restore proposals before seeking the corresponding external approval; do not execute approval-dependent operations early.
4. Integrate and verify small slices through F1–F5. Apply code fixes only when they are demonstrated, within approved scope and backend ownership.
5. Finish F6 and M4 before any authorized real-data M5 evaluation. Preserve first-two-meeting parallel reconciliation and six-held-meeting evaluation rules for that later phase.

## Recording future progress

For each checkpoint update, record task ID, owner, commit/revision, concrete result, executed check/environment, remaining dependency and next action. Link the owning evidence instead of copying a test count into every document. Distinguish local native, mocked/browser, hosted, physical-device and human/governance evidence. A completed backend row does not close the collaborator's frontend acceptance or a shared live-data gate.
