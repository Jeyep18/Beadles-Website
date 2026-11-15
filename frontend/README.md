# Frontend workspace

Owner: frontend collaborator for design/presentation; John for domain/auth/draft behavior and integration. Start with [AI initialization instructions](START_HERE.md), the [central project plan](../PROJECT_PLAN.md) and the [integration contract](../docs/planning/frontend-integration-contract.md). Read root and local AGENTS instructions.

The existing working React app is in `src/`, assets/headers/redirects in `public/`, UI/browser and embedded database contract tests in `tests/`, and test/build/staging-check tools in `scripts/`. This app consumes the backend workspace's Supabase through existing gateways. It is not a mock-only frontend scaffold.

From repository root, use Node 24.14.0/npm 11.9.0, run `npm ci` once, then `npm run dev`. Direct workspace command: `npm run dev --workspace @beadle/frontend`. Root dependencies and one root lockfile serve both workspaces. Build output goes to `frontend/dist/`; use root `npm run build` then `npm run preview` or `npm run preview:workers` for local previews.

Copy `.env.example` to ignored `.env.local` only for an authorized backend. `VITE_APP_ORIGIN` must match the actual browser origin/port. Unconfigured sign-in intentionally reports unavailable; synthetic test states are injected by tests, not a normal demo-login bypass. Only URL/publishable key belong in browser configuration. No privileged keys or actual roster records.

Root commands `lint`, `typecheck`, `test`, `build`, `test:e2e`, `test:m2-browser`, `test:m3-browser`, `test:workers`, `check:m4-build` remain available. Browser suites use installed Chrome, synthetic endpoints and distinct configuration; normal foundation tests expect the unconfigured build. Do not install missing browser/system tools without authority. Neither emulator checks nor a screenshot close Android/iPhone hardware acceptance.

`npm run deploy:staging` is a real external deployment, not a check. It is not authorized by frontend ownership or the first repository push. Local `.env.staging.local` and provider CLI state are not shared through Git.
