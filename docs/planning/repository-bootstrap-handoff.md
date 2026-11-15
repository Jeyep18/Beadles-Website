# Repository bootstrap handoff

November 15, 2026, Asia/Manila. The user authorized the first reviewed commit/push to the existing private `Jeyep18/Beadles-Website` repository, separation into frontend/backend workspaces, a central plan and a collaborator AI prompt. This record describes preparation and verification; use the actual Git commit/remote ref as publication evidence.

## Included baseline

- Working React app, browser/UI/embedded migration tests, public assets and app configuration moved to `frontend/`.
- Supabase configuration, all seven unchanged migrations, pgTAP and native API/RLS/recovery tools moved to `backend/`. Existing local container project ID/ports are preserved. No hosted backend or separate API server was added.
- Root npm workspaces share the existing exact dependency pins and a single updated root lockfile. Root commands forward to the appropriate workspace. Backend tools anchor paths independently of caller cwd; direct CLI commands use the backend workdir.
- Root `PROJECT_PLAN.md` centralizes ownership, F0–F6 integration checkpoints, Git/PR rules, current commands and M4 unfinished work. Root/folder AGENTS files and READMEs route each developer to the right instructions. `frontend/START_HERE.md` is the copyable initialization prompt.
- `.gitattributes` standardizes text line endings; `.gitignore` excludes environments, tool state, generated files and recovery archives. `.github/pull_request_template.md` requests actual verification and pending evidence. No CI, branch protection, collaborator invitation or deployment automation is configured.
- Pre-import backup/inventory retained locally outside the checkout. Exact comparison verified all 37 application-source/migration files unchanged by relocation. Only test/tool/config paths and workspace/documentation wiring changed. A legacy Markdown encoding/newline issue was normalized for readable shared documentation.

## Verification executed after relocation

| Check | Result |
| --- | --- |
| Lint / typecheck / production build | PASS. Existing >500 kB JS chunk warning remains |
| `npm test` | 125 passed across 10 files, including relocated migration/fixture reads |
| `npm run test:m2-native` | 18 actual local PostgreSQL/PostgREST scenarios passed; fixture cleanup confirmed |
| `npm run test:m3-native` | 22 actual local PostgreSQL/PostgREST scenarios passed; fixture/fault-trigger cleanup confirmed |
| Backend `test:db` | 24 pgTAP assertions passed using relocated configuration |
| Browser suites | 21 M3, 9 M2, 8 foundation and 8 local Workers checks passed, 46 total |
| `npm run check:m4-local` | 15 tables, zero views, five public RPCs, 16 private functions checked |
| `npm run check:m4-build` | Bounded source/build privacy and exact dependency/lock scan passed |
| `npm run test:m4-recovery` | All seven migrations replayed in isolated synthetic databases; restored data/grants/policies/function definitions/own history matched; drill databases removed |
| Independent read-only review | No actionable findings in workspace/script paths, lockfile linkage, active docs and ignore boundaries |
| Clean install check | Only reviewed/staged project files copied to a fresh temporary directory, without ignored environment/tool state. `npm ci --offline --no-audit --no-fund`, typecheck, all 125 tests and build passed there |
| Documentation / import review | Active local links/code fences checked; staged file exclusion and bounded private-key/token pattern scan passed. No credentials/dumps/build output intentionally included |

Fresh post-relocation evidence is in [build scan](evidence/workspace-bootstrap-m4-build-scan.json), [local security scan](evidence/workspace-bootstrap-m4-local-security.json) and [recovery result](evidence/workspace-bootstrap-m4-local-recovery.json). Original M4 evidence files were preserved so its dated assessment still refers to the originally recorded run. The new recovery run measured 0.178 seconds for backup and 1.352 seconds for restore plus validation on the small synthetic fixture; no schedule, durable storage, bounded operational loss window or SLA is established.

## Limits and next developer action

The first repository push shares source, not local Docker volumes, provider sessions, ignored environment configuration or live-data authority. Existing hosting still runs M3. M4 fixes were not deployed; iPhone/Android regression, hosted checks, durable operational recovery and governance/activation remain pending in the central plan. No M5/live pilot started.

The collaborator should clone, read root/folder AGENTS instructions and `PROJECT_PLAN.md`, then initialize their AI from `frontend/START_HERE.md`. Establish baseline commit, local checks and shared-file reservations before F1. They need authorized repository access; no invitation was issued here. Subsequent feature changes use separate branches and reviewed PRs. Future assistant commit/push/PR actions require named or standing branch-scoped authorization.
