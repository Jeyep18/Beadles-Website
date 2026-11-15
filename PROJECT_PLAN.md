# Shared project plan

Both developers start here. Updated November 15, 2026, Asia/Manila, for the authorized first repository import. This is the central work index and ownership agreement. Detailed product requirements remain in [development plan revision 3](docs/planning/mvp-development-plan.md), retaining revision 2's attendance rules. Current acceptance evidence belongs to the milestone handoffs and [M4 assessment](docs/planning/m4-pilot-readiness-assessment.md), not the original `PROJECT_MEMORY.md` brief.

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

## Current stage and next actions

- M1–M3 implemented; existing hosted staging is M3. Android Chrome attendance/student/two-tab tests were user-reported. Physical iPhone attendance acceptance remains pending.
- M4 local synthetic verification/fixes passed. The repository includes those fixes, but they are not deployed.
- This task authorizes the first reviewed commit/push to the named private repository and the workspace organization. It does not invite a collaborator, change GitHub protections, create hosted services, deploy, or activate real data.
- After bootstrap, confirm the collaborator has repository access. No invitation is performed without the named account and permission authorization. Future assistant commits/pushes/PR writes need their own named or standing branch-scoped authorization.
- M4 still needs reviewed staging migration/deployment, fresh hosted authorization/log/cache/quota checks, iPhone and Android regression/device cases, durable backup custody/schedule/provider-compatible restore, operational ownership, governance evidence and explicit live-cohort activation. See the [unfinished register](docs/planning/collaboration-plan.md#m4-unfinished-work-register).
- M5 and later features have not started. No actual student records or university-account tests are authorized by this repository bootstrap.

## Parallel work and checkpoints

| Checkpoint | Frontend collaborator | John | Required joint result |
| --- | --- | --- | --- |
| F0 | Read instructions/contracts, establish clean clone and design plan | Publish reviewed baseline, document behavior/ownership | Same baseline commit; shared-file reservations and actual setup checks |
| F1 | Shell, access, class/roster/join/review presentation | Maintain auth/role/linking behavior | Connected screens, loading/denial/logout/class isolation preserved |
| F2 | Mobile manager list/search/batch/undo/session presentation | Preserve single reducer, draft save and revision protocol | Working slice with server-confirmed status and no remount loss |
| F3 | Publish review/conflict/recovery/correction/cancellation presentation | Verify atomicity, exact retries and audit | Complete publication and honest recovery; backend tests separate from mocks |
| F4 | Own history/class switch/contact/manual-copy UI | Verify projection and contact permissions | Students see only their own published data; copy fallback works |
| F5 | Integrated synthetic whole-meeting/device regression | Native API/RLS, migrations and recovery checks | Same commit passes affected checks; hardware/hosted tests pending if unavailable |
| F6 | Design/accessibility handoff and known issues | Final review and separately authorized release decision | Evidence accepted; M4/governance/live-data gates still explicit |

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
```

Use `frontend/.env.example` for public browser configuration; any real local environment stays ignored inside `frontend/`. Unconfigured sign-in stays unavailable. Frontend output is `frontend/dist/`. Root scripts delegate into the appropriate npm workspace. See [frontend setup](frontend/README.md) and [backend setup](backend/README.md). The root `deploy:staging` command is an external deployment and remains unauthorized here; do not run it as a check.

Backend native fixture suites run sequentially against the authorized isolated local Beadle stack, never shared/hosted data. A fresh clone does not contain Docker state, credentials or an initialized backend. Do not start/provision/reset services merely because files exist. Browser fixtures and phone-sized Chromium are not proof of RLS, Google OAuth or physical-device acceptance. Report actual evidence separately.

## Product invariants

Main-beadle-only private drafts; one shared reducer/save path; default Present is editing convenience; explicit full eligible P/A/L publication after roster confirmation; operation-ID retries and stale-write revisions; audited corrections; Unknown missing rows; no cancellation/future/nonregistration absences. Mark observed attendance: arrival at or before 15 minutes is Present, after 15 is Late. No clock inference, late-to-absence conversion or AF classification.

Reopen the latest confirmed server draft. Unsaved disconnected edits remain in the open page and may disappear on closure. No persistent offline store/queued synchronization. Preserve the temporary-auth-pause versus definitive-rejection distinction and logout/account/class isolation.

No uploads, excuses, announcements, polished PDFs, keyboard mode, face grid, automatic messages or issue inbox. Approved contact plus copy/select details supports manual issue reporting. Keep synthetic-only operation until technical, device, operating and real-data authority gates close and explicit activation is given.

## Reading map and path migration

Active frontend AI entry: [frontend/START_HERE.md](frontend/START_HERE.md). Detailed copyable context: [frontend developer handoff](docs/planning/frontend-developer-handoff.md). Backend entry: [backend/README.md](backend/README.md). Read the root and applicable folder `AGENTS.md` before work.

Historical M0–M4 handoffs retain the paths and measurements at execution time. Translate former root `src/`, `public/`, `tests/`, Vite/Playwright/Workers configs and browser scripts to `frontend/`; former root `supabase/` and native/recovery scripts to `backend/`. Shared `docs/` stays at root. Embedded migration tests remain in `frontend/tests/database/` to test the browser contract against backend migrations. Do not rewrite historical evidence as if it was originally recorded in this layout. New work must use current paths.
