# Backend workspace

Owner: John. Read the [central project plan](../PROJECT_PLAN.md), [integration contract](../docs/planning/frontend-integration-contract.md), [M4 assessment](../docs/planning/m4-pilot-readiness-assessment.md) and root/local AGENTS instructions. Frontend design work normally needs no privileged backend access.

Use [backend implementation checkpoints](IMPLEMENTATION_CHECKPOINTS.md) for the current M0–M5 accounting and John's F0–F6 responsibilities. It separates finished backend behavior from remaining hosted, device, operating and collaborator-integration evidence. Repository bootstrap is complete at `dc84c36`; collaborator onboarding and final frontend acceptance are not inferred from that import. This checkpoint revision changes backend documentation only.

`supabase/config.toml`, seven ordered migrations and `supabase/tests/` contain the existing backend. `scripts/` contains actual local API/RLS/concurrency tests, metadata checks and the isolated backup/restore drill. There is no separate Express/server process. Embedded migration tests remain in `../frontend/tests/database/` and use the same migrations and shared synthetic fixtures.

Install once with root `npm ci`. After local backend operation is authorized and available, root commands are:

```powershell
npm run test:m2-native
npm run test:m3-native
npm run check:m4-local
npm run test:m4-recovery
npm run test:db --workspace @beadle/backend
```

Run fixture suites sequentially. Native scripts anchor to the repository, use the root pinned CLI with `--workdir backend`, check API `127.0.0.1:55421`/DB `55422` and refuse nonempty synthetic class/Auth state. They never target hosted data or prove Google OAuth. Do not reset a shared/existing database to satisfy prerequisites.

For direct CLI commands from root, the configuration lives under backend:

```powershell
node node_modules/supabase/dist/supabase.js status --workdir backend
```

The status command can print local keys; use it privately, never copy credentials to logs/chat/PRs. The container project ID remains `Beadle_WebApp`; moving files did not provision, rename, reset or migrate a hosted database. A new clone contains configuration, not Docker volumes or provider credentials. John must authorize/prepare a new local stack separately if unavailable; do not automatically provision it.

The recovery drill creates and cleans up its own temporary databases in the existing local Beadle container. It seeds M3, applies both M4 migrations in order, compares the synthetic records, and tests backup and restore. The archive and the new run report stay together in local temp storage. Operational backup scheduling, durable custody, and hosted recovery have separate acceptance checks. M4 remains synthetic-only until its listed gates close.
