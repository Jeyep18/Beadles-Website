# Beadle pilot release plan

Updated November 22, 2026, Asia/Manila. The goal is a working attendance webapp John can hand to participating beadles for next semester. The pilot covers class access, roster linking, recording and publishing attendance, audited corrections, and each student's own history. This plan governs release order and authorization. The [development plan](docs/planning/mvp-development-plan.md) defines attendance behavior. Older milestone handoffs preserve the evidence from their own revisions.

## Workspaces and ownership

```text
frontend/          React application, public assets, UI/integration tests, Vite/Workers config
backend/           Supabase config/migrations/pgTAP, native API/RLS and recovery scripts
docs/planning/     Shared requirements, contracts, handoffs and acceptance evidence
PROJECT_PLAN.md    Central plan used by both developers
package.json       Shared pinned toolchain and root command entry points
package-lock.json One lockfile for both npm workspaces
```

John owns backend, feature/domain behavior, authorization/security, recovery and integration. The frontend collaborator owns frontend design and presentation with autonomy inside the attendance scope. Folders identify work areas, not security boundaries: browser auth controllers, gateways, attendance reducers and command/recovery logic still live in `frontend/src/` and remain John's behavioral ownership. Reserve mixed UI/state files before concurrent edits. Do not duplicate behavior in a second app or API server. The production backend is Supabase.

Both work in separate local clones or explicitly authorized worktrees. These two npm folders are code workspaces, not separate Git repositories. Install once from the repository root with the tested Node 24.14.0/npm 11.9.0 and `npm ci`. Dependencies are intentionally pinned centrally at root and resolved by both workspaces; do not add a second lockfile or independent install tree.

## Release baseline

- The core attendance workflow is implemented. Both M4 database migrations were applied to the existing synthetic Supabase staging project, and an M4 prototype Worker was deployed. John reported the Android manager checklist passed on that prototype. The subsequent manager redesign is local and has recorded targeted checks. Carry this evidence forward and confirm the actual hosted migration ledger and Worker version during release preflight.
- The November 22 post-M4 staging export restored successfully in a disposable local database. John already owns the manual backup and best-effort staging procedures. The current snapshots are local only and exclude hosted Auth and provider configuration. [Backup runbook](backend/STAGING_BACKUP_RUNBOOK.md) · [Operations runbook](backend/STAGING_OPERATIONS_RUNBOOK.md)
- John reports that the participating beadles agreed to use the tool. Use his next-semester pilot as the target. CSMC313 – AUTOMATA 1, section ZC32Am, was supplied for first semester 2026–2027. Treat it as the earlier draft cohort and use the class details the beadles actually onboard next semester. Exact class and calendar dates can be recorded at onboarding.

## Finish, deploy, and hand off

See the [current release candidate and beadle handoff](docs/planning/pilot-release-candidate.md) for the locally verified build, staging decision, and hosted smoke steps.

| Order | Work | Completion evidence |
| --- | --- | --- |
| 1 | Finish the release candidate from the current connected UI and M4 backend. Review the local redesign, resolve demonstrated issues in sign-in, roster linking, draft recovery, publication, correction, or student history, and add the concise Privacy section below. Keep the existing React, Cloudflare, and Supabase stack. | Identifiable revision, reviewed diff and production build. Run focused checks for changed behavior and gaps in existing evidence. |
| 2 | Prepare one release decision for John. Identify the candidate, Worker and Supabase targets, confirmed migration ledger, rollback, expected tester access, and whether real-record use is ready. John owns the app's deployment and release decisions. Use existing authorization when it covers the exact action. | John can authorize the remaining hosted actions in one decision. The two applied M4 migrations do not need replaying. Any switch from synthetic staging to real use must be explicit in that decision. |
| 3 | Deploy the final candidate within the authorized scope. Run one synthetic hosted smoke pass on the deployed revision covering sign-in and approved access, manager draft and publish, student visibility and class isolation, correction or recovery where affected, and remaining hosted cache, logs and quota checks. | Record deployed revision and actual results. Resolve a defect at the affected layer and rerun its checks. Physical device testing starts with this final hosted build. |
| 4 | Hand John the pilot URL, sign-in and roster setup steps, a short attendance walkthrough, the Privacy link, and the support and fallback instructions. Fold the deferred physical-device cases into pilot testing on the phones beadles use. | John can share the working link with beadles. Record new device evidence against the release build, prioritizing the deferred iPhone whole-meeting and student/non-manager cases as testers become available. Revisit Android manager cases only when a changed flow or reported issue warrants it. |
| 5 | Start real attendance when the privacy and operating steps below are settled and John's release decision covers real-data use. Run the first two meetings alongside the existing process, then reconcile before relying on the app. Continue the existing six-held-meeting evaluation during the pilot. | Beadles can record, publish, correct and recover attendance in normal use. Capture discrepancies, effort and usability feedback without putting identifiable records in shared reports. |

For real-use operations, extend John's existing runbooks with a contact for support and corrections, a fallback record custodian, an agreed backup cadence and loss window, and a recovery path that accounts for Auth and provider settings. Use the existing process if Beadle is unavailable and reconcile once it returns. Reuse the completed application restore evidence. Verify any new backup or recovery dependency on its own terms.

M5 is the pilot evaluation. Excuses, uploads, expanded reporting, monetization and wider rollout can follow the pilot separately.

## Self-service class management (in progress)

Approved 2026-12-31; **status: milestones 1 to 4 released on 2026-12-31 with every switch closed; acceptance pending**. John chose manual application approval at `/apply` for January 12, so self-service activation stays closed until he reopens it.

- **Scope:** Any verified `@adnu.edu.ph` account can self-activate class management on first class creation after a one-time responsibility acknowledgment (no extra email code or operator approval). Beadles start with 2 active managed classes and may request extra slots in the app (up to 10) when at their limit, for John to review in `/operator` (reason required, one pending request per person; joined and archived classes do not count; allowances do not expire; reducing an allowance never removes classes). Decisions show in the app with no decision emails in this release; the 08:00 digest counts pending requests. Platform active-class ceiling starts at 60 (existing 25–30 beadle target × 2, adjustable by SQL without redeploy) with a creation rate of `allowance + 3` classes per account per 7 days. Separate owner-only SQL switches (activation, class creation, capacity requests) start closed and are managed via `private.set_class_capacity_controls(...)` alongside `private.set_launch_state(...)`; suspension uses `pilot_beadles.enabled = false`.
- **Milestones:**
  1. **Access and limits:** self-activation with one-time responsibility acknowledgment, default 2 / max 10 active-class allowance, platform ceiling (60), creation rate (`allowance + 3` per 7 days), `private.set_class_capacity_controls(...)`, and `pilot_beadles.enabled = false` suspension.
  2. **Requests:** at-limit extra-slot request submission with required reason, one pending request per person, and in-app decision state.
  3. **Operator review:** approve, partly approve, or decline capacity requests in `/operator`, plus pending-request counts in the 08:00 operator digest.
  4. **Screens and copy:** self-service creation and acknowledgment flow, allowance/request UI, and `/apply` fallback when activation is closed.
  5. **Full verification:** local checks (done 2026-12-31, including native PostgreSQL race tests with `npm run test:self-service-native --workspace @beadle/backend`), ordered release (encrypted backup, `beta-email` function, hosted migrations, immediate frontend upload; done 2026-12-31), local rehearsal (`npm run rehearse:local --workspace @beadle/backend`), one-account production check, and January 11 go/no-go before opening switches.
- **Exclusions:** registration outside AdNU, payments, semester expiry of allowances, automatic approval of extra slots, ownership transfer, and archive restore.

## Land one Privacy section

Use one concise Privacy section accessible without signing in. Explain the actual data and purpose, applicable processing basis, who operates Beadle, recipients and hosting, retention, and how classmates can request access or corrections or raise concerns. Share the same notice through the class's existing channel before entering real records. Use a direct class communication route for anyone the channel misses. Keep the existing attendance process available for classmates who do not register. [NPC guidance on the right to be informed](https://privacy.gov.ph/the-right-to-be-informed/)

John is the sole project release approver. The pilot plan does not require an Ateneo leadership sign-off, a separate cohort approval form, or a collaborator approval as a release gate. Before identifiable attendance is entered, establish the processing basis for the actual use. Philippine law includes education information in its definition of sensitive personal information and sets separate processing conditions under Section 13. If relying on consent, use specific prior consent from the affected classmates. The beadles' agreement covers their participation, and notice tells classmates how their information is used. If the basis remains unresolved, the deployed app can still be handed to beadles for synthetic testing. [Republic Act No. 10173, §§ 3, 13 and 16](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/50253)

## Parallel work and checkpoints

| Checkpoint | Frontend collaborator | John | Required joint result |
| --- | --- | --- | --- |
| F0 | Read instructions/contracts, establish clean clone and design plan | Publish reviewed baseline, document behavior/ownership | Same baseline commit; shared-file reservations and actual setup checks |
| F1 | Shell, access, class/roster/join/review presentation | Maintain auth/role/linking behavior | Connected screens, loading/denial/logout/class isolation preserved |
| F2 | Mobile manager list/search/batch/undo/session presentation | Preserve single reducer, draft save and revision protocol | Working slice with server-confirmed status and no remount loss |
| F3 | Publish review/conflict/recovery/correction/cancellation presentation | Verify atomicity, exact retries and audit | Complete publication and honest recovery; backend tests separate from mocks |
| F4 | Own history/class switch/contact/manual-copy UI | Verify projection and contact permissions | Students see only their own published data; copy fallback works |
| F5 | Integrated synthetic whole-meeting regression | Review existing API/RLS, migration and recovery evidence | Same candidate passes affected checks. Physical device cases move to the final hosted build |
| F6 | Design/accessibility handoff and known issues | Final review, deploy within John's authorization and verify | Hosted candidate and handoff ready for beadles |

Integrate each slice during development. Prototype through existing test-only synthetic gateways, then connect to the real interfaces before closing its checkpoint. Do not defer all frontend/backend integration until both implementations are finished. See the [integration contract](docs/planning/frontend-integration-contract.md) and [collaboration plan](docs/planning/collaboration-plan.md) for the full acceptance and ownership rules.

## Git and PR workflow

One private repository: [Jeyep18/Beadles-Website](https://github.com/Jeyep18/Beadles-Website). The authorized initial commit is the single bootstrap exception to PR-first changes. After it, branch from current `main`: `frontend/<checkpoint>-<topic>` for presentation, `backend/<topic>` or `fix/<topic>` for John's work. Push your own feature branch when authorized, open a PR to `main`, request the other developer's review, and have John coordinate the merge. No routine direct main push, automatic merge, force push or deployment. No CI/protection enforcement has been configured by this task; record manual check evidence until separately configured.

```powershell
git status
git fetch origin
git switch main
git pull --ff-only origin main
git switch -c frontend/f1-shell-access
# Implement only the assigned slice. Review and commit named files when authorized.
git push -u origin frontend/f1-shell-access
```

Keep dirty work safe before switching branches. Merge `origin/main` into your feature branch to refresh published history; resolve semantic conflicts with the file owner, then rerun affected checks. PRs name the checkpoint, visible/behavior change, affected contract/files, actual test commands/results, synthetic screenshots and pending device/provider evidence. John reviews frontend behavior/security; the collaborator reviews affected presentation in John's PRs. Do not disable tests to satisfy a redesign. No deployment runs automatically on push.

## Commands and acceptance

From the repository root:

```powershell
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
npm run test:m3-browser
npm run test:m2-browser
npm run test:e2e
npm run test:workers
npm run verify:demo
```

Use `frontend/.env.example` for public browser configuration; any real local environment stays ignored inside `frontend/`. Unconfigured sign-in stays unavailable. Frontend output is `frontend/dist/`. Root scripts delegate into the appropriate npm workspace. See [frontend setup](frontend/README.md) and [backend setup](backend/README.md). The root `deploy:staging` command is an external deployment and remains unauthorized here; do not run it as a check.

Backend native fixture suites run sequentially against the authorized isolated local Beadle stack, never shared/hosted data. A fresh clone does not contain Docker state, credentials or an initialized backend. Do not start/provision/reset services merely because files exist. Browser fixtures and phone-sized Chromium are not proof of RLS, Google OAuth or physical-device acceptance. Report actual evidence separately.

## Product invariants

Main-beadle-only private drafts; one shared reducer/save path; default Present is editing convenience; explicit full eligible P/A/L publication after roster confirmation; operation-ID retries and stale-write revisions; audited corrections; Unknown missing rows; no cancellation/future/nonregistration absences. Mark observed attendance: arrival at or before 15 minutes is Present, after 15 is Late. No clock inference or late-to-absence conversion. The V5 AF candidate indicator (4+ absences, see the integration contract) is informational and never changes marks.

Reopen the latest confirmed server draft. Unsaved disconnected edits remain in the open page and may disappear on closure. No persistent offline store/queued synchronization. Preserve the temporary-auth-pause versus definitive-rejection distinction and logout/account/class isolation.

Approved contact plus copy/select details supports manual issue reporting. Use synthetic records for development, staging and hosted verification. Follow the release steps above for real attendance use.

## Reading map and path migration

Active frontend AI entry: [frontend/START_HERE.md](frontend/START_HERE.md). Detailed copyable context: [frontend developer handoff](docs/planning/frontend-developer-handoff.md). Backend entry: [backend/README.md](backend/README.md). Read the root and applicable folder `AGENTS.md` before work.

Historical M0–M4 handoffs retain the paths and measurements at execution time. Translate former root `src/`, `public/`, `tests/`, Vite/Playwright/Workers configs and browser scripts to `frontend/`; former root `supabase/` and native/recovery scripts to `backend/`. Shared `docs/` stays at root. Embedded migration tests remain in `frontend/tests/database/` to test the browser contract against backend migrations. Do not rewrite historical evidence as if it was originally recorded in this layout. New work must use current paths.
