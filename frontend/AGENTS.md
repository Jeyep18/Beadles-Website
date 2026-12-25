# Frontend workspace

Read `../PROJECT_PLAN.md`, `START_HERE.md` and `../docs/planning/frontend-integration-contract.md` before changing screens. Work in the existing app, not a parallel replacement.

John owns this workspace, including presentation and design. Preserve component identity and dirty drafts when extracting presentation.

Keep distinct save/publication/conflict/connection states and accessible focus/touch/manual-copy behavior. Never infer attendance from a clock, expose private drafts to students or add persistent offline storage. Read the contract's auth failure distinction before changing loading/error UI.

Run `npm ci` from the root only. Root scripts or `npm run <script> --workspace @beadle/frontend` run this app. Use existing synthetic gateway/component/browser fixtures. A configured backend/account test needs separate authority; no production demo login. New dependencies, routes/headers, lockfile and build/host settings require John's approval. Browser binary/system installation is not an automatic test prerequisite.
