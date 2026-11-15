# Frontend workspace

Read `../PROJECT_PLAN.md`, `START_HERE.md` and `../docs/planning/frontend-integration-contract.md` before changing screens. Work in the existing app, not a parallel replacement.

Presentation/design is the collaborator's area. Auth controllers/gateways, domain models/reducers/command hooks and navigation/reconnect safeguards remain John's behavior ownership even inside this folder. Reserve `src/app/*.tsx` and feature editor/workspace components before concurrent edits. Coordinate small presentation extraction; preserve component identity and dirty drafts.

Keep distinct save/publication/conflict/connection states and accessible focus/touch/manual-copy behavior. Never infer attendance from a clock, expose private drafts to students or add persistent offline storage. Read the contract's auth failure distinction before changing loading/error UI.

Run `npm ci` from the root only. Root scripts or `npm run <script> --workspace @beadle/frontend` run this app. Use existing synthetic gateway/component/browser fixtures. A configured backend/account test needs separate authority; no production demo login. New dependencies, routes/headers, lockfile and build/host settings require coordination. Browser binary/system installation is not an automatic test prerequisite.
