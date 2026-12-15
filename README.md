# Beadles++

Mobile-first, independent attendance tool for ADNU class beadles and students. Start with [PROJECT_PLAN.md](PROJECT_PLAN.md), the central plan for both developers.

## Workspaces

- [frontend/](frontend/README.md): working React app, UI/browser tests, public assets and local build/preview configuration. The collaborator owns design/presentation; John owns domain/auth/recovery behavior.
- [backend/](backend/README.md): Supabase migrations/config/pgTAP, native API/RLS tests and recovery tools, owned by John.
- [docs/planning/](docs/planning/): shared requirements, integration contract, milestone evidence and handoffs.

One Git repository, two npm workspaces, one shared pinned toolchain/root lockfile. Developers use separate clones and feature branches. Read root and workspace AGENTS instructions before implementation. [Frontend AI initialization prompt](frontend/START_HERE.md).

## Local use

Use the tested Node 24.14.0 and npm 11.9.0. From the repository root:

```powershell
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. Copy `frontend/.env.example` to ignored `frontend/.env.local` only for an authorized environment. Missing backend configuration intentionally disables sign-in. The signed-in app has no demo identity; the public `/demo` route runs fictional classes in the browser tab and sends only optional demo feedback. Existing test-only synthetic gateways cover UI states without provider credentials.

Only the Supabase URL, publishable key and exact public origin belong in browser configuration. Never commit environments, privileged keys, database passwords, actual student records, dumps or build/test output. Auth session/PKCE uses SDK browser storage; attendance/query data does not persist offline.

## Checks

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run check:m4-build
npm run test:m3-browser
npm run test:m2-browser
npm run test:e2e
npm run test:workers
```

Build output is `frontend/dist/`. Root scripts dispatch to the appropriate workspace. `npm run preview` and `npm run preview:workers` are local previews. Browser tests use installed Chrome and synthetic endpoints, not physical Android/iPhone or hosted RLS. Do not install missing system/browser tooling without approval. Native database/recovery commands and prerequisites are in [backend setup](backend/README.md); run fixture suites sequentially against the authorized isolated local stack only.

`npm run deploy:staging` builds and deploys to an external service. The repository bootstrap does not authorize running it, hosted migrations, provider configuration or live records. No deployment automation is included.

## Current evidence and collaboration

The latest recorded staging release includes the M4 database changes and prototype frontend. The subsequent manager redesign is local. See the [Beadle pilot release plan](PROJECT_PLAN.md) for the final candidate, hosted checks, deferred device testing, and steps before recording real attendance. The [M4 assessment](docs/planning/m4-pilot-readiness-assessment.md) retains the original verification evidence.

Read [development plan revision 3](docs/planning/mvp-development-plan.md), [collaboration/Git/PR workflow](docs/planning/collaboration-plan.md), [integration contract](docs/planning/frontend-integration-contract.md) and [full frontend handoff](docs/planning/frontend-developer-handoff.md). The first baseline commit/push is explicitly authorized. Future branch pushes/PR writes need their own named or standing authorization; no routine direct main pushes, force pushes, auto-merges or deployments.

Historical handoffs preserve their original paths and evidence. PROJECT_PLAN maps old root source/config/Supabase paths to the new workspaces. `PROJECT_MEMORY.md` is the original brief, not the current scope/stack authority.
