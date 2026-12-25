# Shared repository instructions

Read `docs/planning/decisions.md` first. It holds John's current decisions and overrides older documents, including `PROJECT_PLAN.md`. When John makes or reverses a lasting decision, propose an update to it.

Read `PROJECT_PLAN.md` before implementation. It names checkpoints, current commands and live-data gates. Read the applicable workspace instructions next. Product details remain in `docs/planning/mvp-development-plan.md`; interface work also requires `docs/planning/frontend-integration-contract.md` and existing callers/tests.

John owns the full stack: frontend, backend, security and integration. Use one existing reducer and command pathway.

Keep one root install/lockfile and the existing stack. Do not add unrelated features, replace auth/state architecture or change the API/schema without the relevant approval. New contracts need John's review. Preserve stable enrollment IDs and role/class isolation.

Use synthetic records only. Preserve publication/retry/revision/correction guarantees and the documented disconnected-loss warning. M4 hosted/device/operational/governance gates remain pending. Never treat a build, mocked endpoint or viewport emulation as hosted RLS/device acceptance.

Inspect Git state and protect existing work. Run targeted checks, broaden for affected behavior, and review the diff before finishing. Report actual commands/results and pending evidence. Record checkpoint/contract changes in shared docs without altering historical acceptance claims.

Use feature branches and PRs after bootstrap. Commits/pushes/PR writes require named or standing authorization; no routine direct main push, force push, automatic merge, deployment, hosted mutation, real-account test, paid operation or external message by implication. Do not commit environments, credentials, dumps, private records or generated build/test output. This repository does not grant institution/privacy authority.
