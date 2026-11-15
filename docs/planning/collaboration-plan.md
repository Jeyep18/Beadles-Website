# Two-developer collaboration plan

Updated November 15, 2026, Asia/Manila. The user authorized the first reviewed repository commit/push and workspace organization after the earlier documentation-only task. Read root [PROJECT_PLAN.md](../../PROJECT_PLAN.md) first. Product requirements and M4 gates are unchanged.

## Current baseline and repository

- Local project: `C:\Users\john2\Documents\Web Projects\Beadle WebApp`. This task initializes its Git checkout and imports the reviewed local baseline into the existing private [Jeyep18/Beadles-Website](https://github.com/Jeyep18/Beadles-Website). Remote branches were rechecked empty before preparation; publication is verified through the actual remote ref, not inferred from this document.
- Source workspaces are `frontend/` and `backend/`, with one root install/lockfile and shared docs. Use separate clones/feature branches for each developer. Folders are not independent Git repositories.
- Initial commit/push is authorized. Collaborator invitations, CI/protection configuration, deployment and live-data activation are not included. Access still needs the collaborator's named account/permission approval.
- Import includes M1–M4 local code, migrations, tests, lockfile and current documentation. Existing hosted staging is older M3. Historical `PROJECT_MEMORY.md` is superseded where the current plan differs.

## Responsibilities and autonomy

| Area | Primary owner | Coordination rule |
| --- | --- | --- |
| Frontend visual system, layout, responsive screens, typography, controls, interaction presentation and accessibility | Frontend collaborator | Full design autonomy within approved scope and tested behavioral requirements. Routine visual choices need no John approval |
| Domain behavior, auth lifecycle, draft reducer, operation/revision protocol, cache isolation and reconnect recovery | John | Preserve a single implementation; coordinate any component extraction needed by the frontend |
| Supabase schema/migrations, API, RLS/grants, quotas, native tests and recovery | John | Frontend consumes documented gateways; request contract changes before building dependencies |
| Integration and final acceptance | John leads, both verify | Collaborator wires presentation to existing behavior with John reviewing state/recovery boundaries |
| Releases, operating procedures and live-data decisions | John coordinates, appropriate authority approves | Frontend ownership provides no deployment, institutional or real-data authority |

John will continue implementing features and their behavior. He will avoid parallel presentation edits in screens assigned to the collaborator. If a feature needs temporary functional UI, agree the file/slice first and keep it small. The collaborator may freely improve the approved screens' design; new product features, providers, auth/state rewrites, consequential dependencies or architecture need an explicit joint decision and the relevant user approval.

Use the existing React/TypeScript/Vite app. Do not independently rebuild a second production frontend or new backend and plan to connect them only after completion. Isolated synthetic previews are fine during design. Each slice must connect to the same gateway/reducer before its checkpoint closes.

## File ownership and shared files

Frontend owns `frontend/src/styles.css`, presentational work in `frontend/src/components/`, and new presentation files it creates. John owns `backend/supabase/`, backend/native/recovery scripts, `frontend/src/lib/config.ts`, auth controller/gateway/policy, class gateway/policy/invite intent, attendance gateway/model/reducer/navigation/use-command and their behavior tests.

Existing `frontend/src/app/*.tsx`, `frontend/src/features/classes/workspace.tsx`, `frontend/src/features/attendance/{editor,workspace}.tsx` and auth context contain both rendering and critical state logic. They are shared files, not safe styling-only modules. Reserve each shared file or slice with the other developer before editing. The first frontend PR should propose any small extraction into presentation components while preserving controller/reducer ownership and tests. No large refactor is a prerequisite to design work.

Routing, `frontend/src/main.tsx`, query setup, headers/redirects, package manifests/lockfile, build/host config and planning contracts require coordinated review. One branch owns each concurrent shared-file edit. Tests follow the owning change; neither developer deletes acceptance checks to make a new UI pass. Reconcile semantic behavior as well as textual Git conflicts. File ownership is a team agreement; no CODEOWNERS enforcement has been configured.

## M4 unfinished work register

The [M4 assessment](m4-pilot-readiness-assessment.md) is the detailed evidence authority. Local synthetic verification passed. The following remain unfinished, rather than being implied by that pass:

| ID | Pending work | Owner / closure evidence |
| --- | --- | --- |
| M4-1 | Apply the two reviewed M4 migrations and deploy the M4 frontend to existing synthetic staging | John, after named authorization. Record migration mapping/build identity, safe rollout/recovery plan and actual hosted checks; preserve current records and test audience |
| M4-2 | Fresh hosted grant/RLS/API isolation, authentication/account switching, logs, response/browser-cache behavior and actual quota/usage checks | John plus approved testers. Test the final deployed revision; report exact scope and failures. Existing local fixtures do not close this |
| M4-3 | Physical iPhone whole-meeting attendance acceptance, plus Android regression and unreported M0 phone/accessibility cases | Both/testers on explicitly permitted accounts. Record device/OS/browser/version, build, role, cases and outcomes. Earlier Android Chrome attendance/student/two-tab reports remain valid only for the tested M3 version |
| M4-4 | Operational durable backup custody, frequency/expiry, measured loss window and provider-compatible recovery | John and approved custodian. Local prepared-cluster synthetic restore passed; no durable off-device schedule or hosted full-service restore exists |
| M4-5 | Actual support availability, approved contacts, fallback custody/reconciliation, quota monitoring and handover responsibilities | John and class/authority owners. Written proposals exist; record named acceptance and a feasible operating process. No automatic paid upgrade |
| M4-6 | Real-data authority, notice including unregistered members, minors/refusal safeguards, contact/access audiences, retention/deletion/correction and incident responsibility | Appropriate responsible authority with John. Supply actual decisions/evidence; do not infer institutional or legal approval |
| M4-7 | Explicit activation decision for named cohort after applicable gates | User and responsible authority. Not given. No real attendance collection or M5 meeting evaluation yet |

For M4-3 use M0's full device checklist, including normal browser/Messenger recovery, Google eligibility/logout, reviewed linking, stable roster identities, class switching, large text/landscape/keyboard, tap/focus, complete publication, copy fallback, reconnect/background/closure warnings, conflicts and corrections/cancellation. Recheck these after a frontend redesign. Viewport emulation cannot close physical-device tasks.

The observed local backup/restore covered prepared attendance data and selected identity/link data, with roles/credentials/provider configuration excluded. Restore plus validation measured 0.833 seconds on a tiny synthetic fixture. There is no scheduled backup interval or bounded operational loss window and no SLA. Keep those distinctions when briefing the collaborator.

## Frontend checkpoints

These checkpoints are a parallel presentation workstream, not M5 and not permission for later features. Each PR identifies its baseline commit, file reservation, contract assumptions and actual evidence. Do not merge placeholder data into normal application behavior.

| Checkpoint | Deliverable | Exit evidence |
| --- | --- | --- |
| F0: shared baseline | Approved import, collaborator access, clean clone, local setup, ownership reservations and contract acknowledgement | Both use the same recorded commit; lint/typecheck/tests/build baseline recorded. Missing tooling is reported rather than installed without authority |
| F1: shell and access | Responsive tokens/layout, sign-in/config/loading/error/help, class switching, request/approval/roster screens | Existing auth/class gateways connected; pending/denied/student/manager states and focus/logout/isolation regressions pass |
| F2: manager attendance | Session picker/creation, list/search, batch select/clear/undo and live draft status | Existing single reducer and two-second save path used. Synthetic gateway and local integration show no remount loss, no second writer, no clock-inferred presence |
| F3: review and recovery | P/A/L review, roster confirmation, publish, conflicts/roster reconciliation, cancellation and audited correction presentation | Lost response retries same operation, disconnected publication blocked, latest confirmed recovery and retired draft handling preserved. Native transaction tests remain separate required evidence |
| F4: student history | Own published history/class switching, correction information, approved issue contact and manual-copy fallback | Draft/other-person data absent; Unknown/cancelled/future handling correct; denied clipboard path works without sending a message |
| F5: integrated regression | Whole synthetic meeting through final connected UI, auth refresh/rejection, offline/reconnect, two tabs, roster changes, correction and cancellation | Both review same commit. Full affected browser/component suites plus John-run native tests pass; physical Android/iPhone outcomes recorded separately or pending |
| F6: release handoff | Final review, screenshots of synthetic records, accessibility/device results, known issues and changed-file map | Accepted contract and regression evidence, no unresolved exposure/loss issue; John decides a separately authorized staging release. M4/live gates remain explicit |

Use small PRs at each checkpoint and integrate working slices while both tracks continue. A screen may be visually complete and still fail F5. No schedule or guaranteed performance improvement is assumed.

## Initial repository import, authorized bootstrap

John explicitly authorized the initial import/commit/push to the named repository and the workspace organization. This is the one-time bootstrap procedure, not continuing direct-main authorization. A local pre-import backup preserves the previous layout. Because the remote was confirmed empty and the existing project had no Git repository, the authorized bootstrap initializes this folder rather than creating a second working copy.

1. Recheck remote branches/contents and local Git state. Confirm the target remains the intended private repository and inspect any new remote work. Never initialize over an existing checkout or overwrite a populated remote.
2. Preserve a local workspace backup/inventory. Preserve existing ignored configuration and Docker state. The first bootstrap uses the existing folder with a pre-import backup; any subsequent import should use a separate directory. If the remote now has commits, start from its branch and reconcile through a normal PR rather than creating an unrelated history.
3. For this confirmed-empty remote, initialize the existing reviewed workspace on main and add the exact approved origin. Include only reviewed frontend/backend source/docs/tests/config and the root lockfile, including `.gitignore`. Exclude `.env*` except `.env.example`, node_modules, dist, `.wrangler`, test/browser output, Supabase temp/branches, database dumps, credentials, tokens and any private records. Review docs/evidence for account identities/local paths before approved sharing; private GitHub is still an external recipient.
4. On the initial checkout, use `main`, stage named reviewed paths, inspect `git status`, `git diff --cached --stat` and the full staged diff; scan for secrets and unexpected binary/dump files. Verify `.env.staging.local` is ignored. Confirm only intended files are staged. Do not use blind `git add .`.
5. Run the agreed local baseline checks. With explicit commit/push authorization, create the first baseline commit and push `main` to this exact origin. An empty repository has no base for an initial PR; this single bootstrap push is the documented exception. Record the commit SHA. Future implementation goes through PRs.
6. Separately authorize/invite the named collaborator with minimum needed access. Agree protection/rules and CI, check what the repository plan supports, then configure only approved settings. Do not assume branch restrictions, reviews or checks are enforced because this document requests them. Do not attach deployment automation without authorization.

Example normal clone after the baseline is published, executed by each developer in their own workspace:

```powershell
git clone https://github.com/Jeyep18/Beadles-Website.git
cd Beadles-Website
git switch main
git pull --ff-only origin main
git switch -c frontend/f1-shell-access
npm ci
```

Use the tested Node 24.14.0/npm 11.9.0; obtain approval before installing missing system tooling. No administrator/provider credential is needed for presentation work. Normal sign-in without backend configuration intentionally stays unavailable. Tests supply isolated synthetic gateways, not a production demo-login bypass.

## Daily Git, push and PR rules

After the owner authorizes repository participation and named branch pushes, frontend uses `frontend/<checkpoint>-<topic>`; John uses `backend/<topic>` or `fix/<topic>`. Each developer works in a separate clone or authorized worktree and pushes only their own branch. Keep `main` releasable, with no routine direct pushes, force pushes, shared working branch, reset of another person's work or unrelated cleanup. Opening a PR does not deploy.

Before starting: check `git status`, fetch `origin`, fast-forward clean local `main`, branch from the recorded baseline and reserve shared files. Preserve dirty work before switching branches. Commit scoped files with a clear behavior/design description; never commit private environment files or test identity tokens. A human's Git workflow does not automatically authorize an AI tool to commit or push; give the tool an explicit standing branch-scoped authorization or a named instruction.

Before pushing, run relevant checks and inspect the complete diff. Then, when authorized:

```powershell
git push -u origin frontend/f1-shell-access
```

Open a PR targeting `main`. Its description records checkpoint, problem/result, screenshots for changed layouts using synthetic data, contract/state changes, tests actually run, pending phone/backend evidence, and risks. No automatic merge. The other developer reviews: John checks behavior/security/integration in frontend PRs; the collaborator reviews affected presentation/contract behavior in John's PRs. John coordinates final merge after approval and required checks. Small linked contract and consumer PRs may merge in dependency order only while retaining compatibility.

Refresh long-lived branches using `git fetch origin` then `git merge origin/main` on the feature branch. This preserves published history. Resolve shared-file conflicts with their owner; rerun affected tests and review behavior after resolving. Do not accept whole files from one side merely to remove markers. Rebase/force updates, branch deletion and history rewriting require explicit authorization. For regression on main, prefer a reviewed revert/fix PR. Deployment rollback and database recovery are separately controlled operations.

Recommended required checks before merge: lint, typecheck, unit/component/database suite and production build; relevant foundation/M2/M3/Workers browser suites for UI/routing/state changes. SQL/auth/contract changes also need John-run native local API/RLS/transaction checks and migration replay/recovery when affected. CI must never receive hosted service-role secrets just to run synthetic tests. No CI workflow or branch protection was created by this plan. Until configured, reviewers record manual check evidence in the PR; do not label checks as required/enforced on GitHub.

## Contract changes and review gate

Use [frontend integration contract](frontend-integration-contract.md). Existing tested code is the executable baseline; any mismatch is surfaced and resolved with John. For changes, record old/new fields, types/nullability, errors, revision/operation semantics, affected screens and compatibility tests in a small contract PR. John owns migrations/new RPC behavior; frontend owns connected consumption. Prefer additive compatible changes. No direct table mutation or independently invented API is a shortcut around the contract.

Do not mark later roadmap work active because a second developer is available. Close M4 blockers independently of design progress. M5 remains behind authority/device/recovery/activation gates; M6+ features each require their own authorization.
