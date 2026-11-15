# Frontend developer handoff

Copy the prompt below to your collaborator or their coding assistant. Send it with access to the approved baseline repository and its documents. The prompt alone cannot supply implementation files. No credentials, actual roster or personal account session should accompany it.

---

You are joining The Beadle Dashboard as the frontend developer. John owns backend, domain/feature behavior, security, operations and integration. You own frontend design and presentation. John explicitly confirmed this split and gives you autonomy over the design of the approved attendance screens, provided the resulting frontend works with the existing implementation and preserves the rules below. Routine visual/layout choices do not need repeated approval. Coordinate shared files and contract changes with John.

## Read first and establish your baseline

The repository is `https://github.com/Jeyep18/Beadles-Website.git`. John authorized the first reviewed commit/push and separation into `frontend/` and `backend/`. Confirm the published baseline commit and authorized access before starting. Read root `PROJECT_PLAN.md`, root/workspace AGENTS instructions and `frontend/START_HERE.md` first. Record your baseline SHA/branch. Do not create a competing project or overwrite remote work.

John's local path is `C:\Users\john2\Documents\Web Projects\Beadle WebApp`; use your own separate clone. Read applicable AGENTS instructions. Then read, in order:

1. `README.md` and `docs/planning/mvp-development-plan.md`, revision 3. Revision 2's attendance behavior is retained; revision 3 adds this workflow.
2. `docs/planning/collaboration-plan.md` for ownership, pending M4 tasks, checkpoints, Git/PR/release rules and action authority.
3. `docs/planning/frontend-integration-contract.md` and the actual gateway/model/reducer/controller/caller files it maps.
4. `docs/planning/m0-pilot-readiness.md` and `docs/planning/fixtures/README.md` with its synthetic JSON.
5. M1, M2 and M3 handoffs and staging acceptance notes under `docs/planning/`, followed by `m4-pilot-readiness-assessment.md`.
6. Relevant UI, state, browser and backend tests before changing their behavior. Historical `PROJECT_MEMORY.md` preserves the original broader brief; its undecided stack and later feature list are superseded by the current plan.

Summarize current implementation, intended presentation changes, reserved files, risks and checks before editing. John has approved frontend design/presentation autonomy within this scope. New features, consequential dependencies, auth/API/schema/state architecture changes and external actions require their relevant approval. If using an assistant, explicitly authorize its local implementation scope and separately authorize named commits/branch pushes/PR actions; this handoff does not execute or grant blanket external permissions.

## Product and stage

This is an independent mobile-first attendance utility for university class beadles and classmates. Beadles currently use paper, Excel, school software and manual messages. The product aims to reduce recording effort and let students independently see their own published attendance. It has no claimed university endorsement or official attendance/AF authority.

The attendance-only pilot is capped at three classes, one per permitted main beadle, typically 20–30 people each. Registration is voluntary and roster entries exist independently of accounts. A main beadle can be a student in another class. There is no co-beadle management/professor portal in this version. Exact verified `adnu.edu.ph` Google access is required by the backend; identity alone does not grant management or roster access. The beadle reviews account-to-enrollment linking instead of trusting display names.

M1–M3 are implemented. M3 is deployed to existing synthetic staging, with user-reported Android Chrome attendance/student/two-tab acceptance. Physical iPhone attendance acceptance remains pending. Local M4 fixed auth/draft recovery, navigation-loss and queued-authorization gaps, and added write limits. Those M4 fixes are NOT hosted yet. Local tests/build and a prepared synthetic database restore passed. Hosted rechecks, device regressions, durable operational backups, governance and explicit real-pilot activation remain open. Do not call the app live-ready or start M5 because the UI looks finished.

All development, demos, screenshots and fixtures use invented records. No real student data, university-account tests, deployment, paid services, external messages or provider/access configuration are authorized by frontend autonomy. Coordinate any necessary staging test account separately. No production demo-login or personal-email fallback.

## Stack and local setup

Use the existing React 19/TypeScript/Vite application, TanStack Router/Query, Tailwind 4, selected local shadcn-style controls and Supabase JS gateways. Keep exact package versions/lockfile. Node 24.14.0 and npm 11.9.0 are the tested runtime. Do not replace this with Next.js, another backend/auth service or an independent production app.

After approved baseline/access and with installed tooling:

```powershell
git clone https://github.com/Jeyep18/Beadles-Website.git
cd Beadles-Website
git switch main
git pull --ff-only origin main
git switch -c frontend/f1-shell-access
npm ci
npm run dev
```

Use the port Vite reports, normally `http://127.0.0.1:5173`. Missing public backend configuration intentionally disables sign-in. Do not weaken auth to display a page. Use existing test-only injected gateways/network fixtures for development states. `.env.example` documents URL, publishable key and exact origin. Real configuration stays ignored/local and is shared only through an approved channel. Never place a service-role key, Google secret or database password in browser code. Ask before installing missing system tooling or unapproved dependencies.

## Your frontend scope

Design a coherent, accessible mobile interface. You choose the visual direction, colors, type, layout, navigation presentation and component composition. Preserve readable contrast, visible keyboard focus, semantic controls, labels, status/alert announcements, generous touch targets, readable field text, large-text/landscape/keyboard behavior and no horizontal page overflow. Avoid presentation that hides save/error/recovery information. Do not add unrequested visual features as a substitute for completing the flows.

Build these connected flows using the existing gateways and behavior:

- Sign-in/configuration/loading/error/help, current role, logout and safe class switching.
- Class creation for permitted managers, reviewed simple/bulk roster entry, invite creation/revocation, join request and pending/denied states, manager review of stable enrollment mapping.
- Class-local meeting date and explicit scheduled time/duration; meeting picker, cancellation, eligible roster and approved issue contact/eligibility controls already implemented.
- Manager list/search, individual P/A/L, batch selection, clear and undo; draft save information; deliberate publication review; conflicts and changed-roster reconciliation; audited published corrections.
- Student own published history across approved classes, Unknown/cancelled/future handling, correction information and Report an attendance issue with approved contact and selectable/copyable meeting details.

Frontend autonomy does not include AF classification/meter, late-to-absence rules, uploads, excuses, announcements, polished PDF exports, keyboard roll-call mode, face grid, offline persistence/sync, automatic messaging or an in-app issue inbox. These are later or excluded work even if they appear in the original brief.

## Preserve these behaviors during redesign

One shared draft reducer and save/publish path already exists. Reuse it; do not create a second autosave writer. Default Present is an editing convenience, not a published fact. Drafts are main-beadle-only and must never enter student history or final totals. Publication reviews complete eligible P/A/L totals, requires explicit roster confirmation, and commits the entire set atomically. No timed publication.

Keep Unsaved changes, Saving, Draft saved at [time], Publishing, Published, Conflict and connection error distinct. Reopening restores only the last confirmed server draft. Unsaved disconnected edits stay in the open page and may disappear on closure. Block disconnected publication; recheck current revisions on reconnect/focus. Handle retired drafts, roster changes and overlapping reads. A lost response freezes that attempt until exact operation-ID/payload retry resolves it; do not generate a new ID or silently overwrite stale revisions.

Same-account token refresh or failed background refetch must preserve the mounted dirty editor. A temporary same-account Auth outage preserves it with controls/saves locked until Recheck succeeds. Definitive authentication rejection, logout and actual account changes clear private data. Preserve navigation/Back/close loss warnings and generation fences against late responses. Shared UI files contain this behavior, so coordinate before extracting/restyling them.

Mark observed attendance. The clock alone cannot infer presence. Observed arrival at or before 15 minutes is Present; later is Late. Missing rows stay Unknown. Cancelled/future meetings create no absences. Signup or nonregistration does not create retroactive absences. Keep duplicate names distinct by enrollment UUID. Corrections retain before/after marks, actor, server time, reason and revision. Never infer school policy or legal authority.

Student views contain only their own published records; pending users cannot browse the roster. Reporting an issue copies/selects details for the student to send manually through an approved existing contact. Test denied clipboard access. Clear private query/session intent appropriately on logout/account switch. Do not persist attendance or query results in browser storage, add analytics containing identities, or log invite tokens/callback codes/private payloads.

## Work sequence and acceptance checkpoints

Follow F0–F6 in `collaboration-plan.md`: shared baseline, shell/access/class setup, manager attendance, publication/recovery, student history, integrated regression, then release handoff. Deliver a small PR for each slice. Integrate with John during these checkpoints rather than completing a detached mock frontend first. A test fixture can preview design, but a checkpoint requires connection to the existing contract and preserved behavior.

You own presentation files/styles. John owns controllers, models, reducers, command hooks, API/schema/security and native tests. Reserve mixed files such as `frontend/src/app/*.tsx`, both feature workspace components and the attendance editor before editing. Prefer small agreed presentation extraction. Changing routes, package/lock files, headers or build/host configuration also needs coordination. If an API field is missing, describe the need and agree an additive contract change with John; do not invent a backend or bypass gateways.

For each slice, run applicable lint/typecheck/unit/component/build and browser tests. Useful commands:

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run test:m2-browser
npm run test:m3-browser
npm run test:workers
```

Read test configuration: foundation tests expect the ordinary unconfigured build; staging-mode builds have different configuration. Browser suites use installed Chrome and synthetic endpoints. Do not install browser binaries/system software without approval. John runs native database/RLS/API/recovery tests sequentially against the isolated local stack; never reset or target a hosted/shared database to make a test pass.

Test synthetic duplicate surnames/Ñ, unregistered entries, both roles/classes, no-data/loading/errors, batch/undo/focus, publish review, stale writes/rosters, lost responses, temporary/definitive auth failures, logout, disconnected loss warnings, saved draft reopening, correction/cancellation and clipboard denial. Use M0's physical-device checklist for Android/iPhone, including large text, landscape, keyboard overlap and browser background/return. Record hardware/OS/browser/build and actual results; viewport emulation, screenshots and passing builds cannot prove physical-device acceptance or RLS.

## Git and PR agreement

After John authorizes repository participation, work in your own `frontend/<checkpoint>-<topic>` branches from current main. Push only your branch with explicit permission for any assistant doing it. Open PRs to main, request John's review and keep them small. John coordinates merges; no routine direct main pushes, force pushes, history rewrites, automatic merges or deployments. John authorized the one-time initial baseline push; after bootstrap all feature changes use this PR workflow.

Keep package-lock, migrations, tests and current documents in the shared baseline. Never commit ignored environments, node_modules/dist, browser output, dumps, tokens or real records. Fetch regularly; merge origin/main into your feature branch to preserve published history. Resolve shared-file conflicts with their owner and rerun relevant tests. Do not discard another person's changes or whole-file-select one side blindly.

Each PR describes checkpoint, visible result, changed files/contract, synthetic screenshots, executed checks with outcomes, remaining backend/phone/hosted evidence and known risks. The other developer reviews. CI/protection are planned team controls, not configured guarantees until John separately sets them up. A merge or frontend acceptance does not authorize deployment/live records.

At each handoff report what works, which contract/baseline you used, files changed, commands actually passed, incomplete or mocked behavior, pending device/provider tests and blockers requiring John. Do not silently expand scope to M5/M6+. Your first deliverable is the F0 baseline/ownership check and a concrete F1 presentation plan, followed by implementation within the approved frontend scope.
