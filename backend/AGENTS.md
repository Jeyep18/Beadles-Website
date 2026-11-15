# Backend workspace

Read `../PROJECT_PLAN.md`, `README.md`, the current M4 assessment and the relevant migrations/native tests before changes. John owns this workspace. Coordinate interface changes with the frontend owner and update the shared integration contract first.

Supabase is the backend; do not introduce another API/auth service. Keep migrations ordered and append new compatible migrations rather than rewriting applied history. Preserve RLS/grants, exact verified domain, current manager authorization, operation receipts, revision conflicts, complete publication and correction audit.

Run local tests only against the named authorized isolated Beadle stack. Native fixture suites refuse preexisting users/classes; do not reset a database to satisfy them. Run them sequentially. Keep the existing target checks and exact fixture cleanup. Recovery scripts may touch only their newly created random drill databases.

Root native scripts anchor paths to the repository and pass `--workdir backend` to the CLI. For direct CLI use from root, specify `--workdir backend`; check the actual target before any mutation. No hosted migration, provisioning, reset, credential/access change or deployment is implied by a local task. Never print keys or commit local Supabase state/backups.
